const express = require("express");
const mongoose = require("mongoose");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const Order = require("../models/Order");
const Product = require("../models/Product");
const { protect, adminOnly } = require("../middleware/auth");

const router = express.Router();

function razorpayClient() {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
        throw new Error("Razorpay test credentials are not configured in .env.");
    }
    return new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
    });
}

function validateShipping(address) {
    if (!address || typeof address !== "object") return "Shipping details are required.";
    const fields = ["fullName", "phone", "address", "city", "postalCode"];
    for (const field of fields) {
        if (typeof address[field] !== "string" || !address[field].trim()) return `Please provide ${field}.`;
        if (address[field].length > 250) return "Shipping details are too long.";
    }
    if (!/^[6-9]\d{9}$/.test(address.phone.trim())) return "Enter a valid 10-digit Indian mobile number.";
    if (!/^\d{6}$/.test(address.postalCode.trim())) return "Enter a valid 6-digit postal code.";
    return null;
}

async function prepareOrderItems(items, session) {
    if (!Array.isArray(items) || items.length < 1 || items.length > 30) {
        throw Object.assign(new Error("Your cart must contain between 1 and 30 products."), { status: 400 });
    }

    const quantities = new Map();
    for (const item of items) {
        if (!mongoose.isValidObjectId(item.product) || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 50) {
            throw Object.assign(new Error("Invalid product or quantity in your cart."), { status: 400 });
        }
        const id = String(item.product);
        quantities.set(id, (quantities.get(id) || 0) + Number(item.quantity));
    }

    const orderItems = [];
    let totalAmount = 0;

    for (const [id, quantity] of quantities) {
        const product = await Product.findById(id).session(session);
        if (!product) throw Object.assign(new Error("A product in your cart no longer exists."), { status: 409 });
        if (product.stock < quantity) throw Object.assign(new Error(`${product.name} does not have enough stock.`), { status: 409 });

        orderItems.push({
            product: product._id,
            name: product.name,
            price: product.price,
            quantity,
            image: product.image
        });
        totalAmount += product.price * quantity;
    }

    return { orderItems, totalAmount };
}

async function reserveAndCreateOrder({ userId, items, shippingAddress, paymentMethod, razorpayOrderId = null, expectedTotal = null }) {
    const session = await mongoose.startSession();
    let createdOrder;

    try {
        await session.withTransaction(async () => {
            const { orderItems, totalAmount } = await prepareOrderItems(items, session);
            if (expectedTotal !== null && Math.round(totalAmount * 100) !== Math.round(expectedTotal * 100)) {
                throw Object.assign(new Error("Product prices changed. Please refresh your cart and try again."), { status: 409 });
            }

            for (const item of orderItems) {
                const result = await Product.updateOne(
                    { _id: item.product, stock: { $gte: item.quantity } },
                    { $inc: { stock: -item.quantity } },
                    { session }
                );
                if (result.modifiedCount !== 1) {
                    throw Object.assign(new Error(`Stock changed for ${item.name}. Please try again.`), { status: 409 });
                }
            }

            const created = await Order.create([{
                user: userId,
                items: orderItems,
                shippingAddress,
                totalAmount,
                paymentMethod,
                paymentStatus: "Pending",
                razorpayOrderId,
                status: "Placed"
            }], { session });

            createdOrder = created[0];
        });
        return createdOrder;
    } finally {
        await session.endSession();
    }
}


// Release inventory reserved by abandoned Razorpay checkouts after 20 minutes.
// The state change and stock restoration occur in the same transaction.
async function releaseExpiredPaymentReservations() {
    const cutoff = new Date(Date.now() - 20 * 60 * 1000);
    const expired = await Order.find({
        paymentMethod: "Razorpay",
        paymentStatus: "Pending",
        status: { $ne: "Cancelled" },
        createdAt: { $lt: cutoff }
    }).select("_id");

    for (const candidate of expired) {
        const session = await mongoose.startSession();
        try {
            await session.withTransaction(async () => {
                const order = await Order.findOneAndUpdate({
                    _id: candidate._id,
                    paymentMethod: "Razorpay",
                    paymentStatus: "Pending",
                    status: { $ne: "Cancelled" }
                }, {
                    $set: { paymentStatus: "Failed", status: "Cancelled" }
                }, { new: true, session });

                if (!order) return;
                for (const item of order.items) {
                    await Product.updateOne(
                        { _id: item.product },
                        { $inc: { stock: item.quantity } },
                        { session }
                    );
                }
            });
        } finally {
            await session.endSession();
        }
    }
}

// COD order and stock reservation are committed atomically.
router.post("/", protect, async (req, res) => {
    const shippingIssue = validateShipping(req.body.shippingAddress);
    if (shippingIssue) return res.status(400).json({ success: false, message: shippingIssue });
    if (req.body.paymentMethod !== "Cash on Delivery") {
        return res.status(400).json({ success: false, message: "Use the Razorpay order endpoint for online payment." });
    }

    try {
        const order = await reserveAndCreateOrder({
            userId: req.user.id,
            items: req.body.items,
            shippingAddress: req.body.shippingAddress,
            paymentMethod: "Cash on Delivery"
        });
        res.status(201).json({ success: true, message: "Order placed successfully.", order });
    } catch (error) {
        console.error("COD order error:", error);
        res.status(error.status || 500).json({ success: false, message: error.message || "Unable to place your order." });
    }
});

// Create Razorpay payment order, reserve stock and create local pending order.
router.post("/razorpay/create", protect, async (req, res) => {
    const shippingIssue = validateShipping(req.body.shippingAddress);
    if (shippingIssue) return res.status(400).json({ success: false, message: shippingIssue });

    try {
        await releaseExpiredPaymentReservations();
        const session = await mongoose.startSession();
        let pricing;
        try {
            await session.withTransaction(async () => {
                pricing = await prepareOrderItems(req.body.items, session);
            });
        } finally {
            await session.endSession();
        }

        const razorpay = razorpayClient();
        const gatewayOrder = await razorpay.orders.create({
            amount: Math.round(pricing.totalAmount * 100),
            currency: "INR",
            receipt: `ns_${Date.now()}`
        });

        const order = await reserveAndCreateOrder({
            userId: req.user.id,
            items: req.body.items,
            shippingAddress: req.body.shippingAddress,
            paymentMethod: "Razorpay",
            razorpayOrderId: gatewayOrder.id,
            expectedTotal: pricing.totalAmount
        });

        res.status(201).json({
            success: true,
            orderId: order._id,
            razorpayOrderId: gatewayOrder.id,
            amount: gatewayOrder.amount,
            currency: gatewayOrder.currency,
            keyId: process.env.RAZORPAY_KEY_ID,
            storeName: "NORTHSTAR"
        });
    } catch (error) {
        console.error("Razorpay order creation error:", error);
        res.status(error.status || 500).json({ success: false, message: error.message || "Unable to start Razorpay checkout." });
    }
});

// Verify the Razorpay signature on the server before marking an order paid.
router.post("/razorpay/verify", protect, async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;
    if (![razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId].every(value => typeof value === "string" && value.length < 300)) {
        return res.status(400).json({ success: false, message: "Payment verification details are incomplete." });
    }
    if (!mongoose.isValidObjectId(orderId)) return res.status(400).json({ success: false, message: "Invalid order reference." });

    try {
        const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest("hex");

        const expectedBuffer = Buffer.from(expected, "utf8");
        const receivedBuffer = Buffer.from(razorpay_signature, "utf8");
        if (expectedBuffer.length !== receivedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)) {
            return res.status(400).json({ success: false, message: "Payment signature verification failed." });
        }

        const order = await Order.findOneAndUpdate({
            _id: orderId,
            user: req.user.id,
            paymentMethod: "Razorpay",
            razorpayOrderId: razorpay_order_id,
            paymentStatus: "Pending"
        }, {
            $set: { paymentStatus: "Paid", razorpayPaymentId: razorpay_payment_id }
        }, { new: true });

        if (!order) return res.status(409).json({ success: false, message: "Order was not found or has already been processed." });
        res.json({ success: true, message: "Payment verified successfully.", order });
    } catch (error) {
        console.error("Payment verification error:", error);
        res.status(500).json({ success: false, message: "Unable to verify payment." });
    }
});

router.get("/my-orders", protect, async (req, res) => {
    try {
        await releaseExpiredPaymentReservations();
        const orders = await Order.find({ user: req.user.id }).sort({ createdAt: -1 }).lean();
        res.json(orders);
    } catch (error) {
        res.status(500).json({ success: false, message: "Unable to fetch orders." });
    }
});

// Admin order list and status management.
router.get("/admin/all", protect, adminOnly, async (req, res) => {
    const orders = await Order.find().populate("user", "name email").sort({ createdAt: -1 }).lean();
    res.json(orders);
});

router.patch("/admin/:id/status", protect, adminOnly, async (req, res) => {
    const allowed = ["Placed", "Processing", "Shipped", "Delivered", "Cancelled"];
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid order ID." });
    if (!allowed.includes(req.body.status)) return res.status(400).json({ success: false, message: "Invalid order status." });

    const session = await mongoose.startSession();
    let updatedOrder = null;
    try {
        await session.withTransaction(async () => {
            const before = await Order.findById(req.params.id).session(session);
            if (!before) return;
            if (before.status === "Cancelled") {
                updatedOrder = before;
                return;
            }
            before.status = req.body.status;
            await before.save({ session });
            if (req.body.status === "Cancelled") {
                for (const item of before.items) {
                    await Product.updateOne(
                        { _id: item.product },
                        { $inc: { stock: item.quantity } },
                        { session }
                    );
                }
            }
            updatedOrder = before;
        });
        if (!updatedOrder) return res.status(404).json({ success: false, message: "Order not found." });
        res.json({ success: true, order: updatedOrder });
    } catch (error) {
        console.error("Admin order update error:", error);
        res.status(500).json({ success: false, message: "Unable to update order status." });
    } finally {
        await session.endSession();
    }
});

module.exports = router;
