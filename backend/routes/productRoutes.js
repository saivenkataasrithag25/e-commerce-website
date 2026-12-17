const express = require("express");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const { protect, adminOnly } = require("../middleware/auth");

const router = express.Router();

function validateProduct(body) {
    const { name, description, price, category, image, stock } = body;
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 120) return "Product name must be 2 to 120 characters.";
    if (typeof description !== "string" || !description.trim() || description.length > 2000) return "A valid product description is required.";
    if (!Number.isFinite(Number(price)) || Number(price) < 0) return "Enter a valid non-negative price.";
    if (typeof category !== "string" || !category.trim() || category.length > 60) return "A valid category is required.";
    if (typeof image !== "string" || !/^https?:\/\//i.test(image.trim())) return "Image must be a valid HTTP or HTTPS URL.";
    if (stock !== undefined && (!Number.isInteger(Number(stock)) || Number(stock) < 0)) return "Stock must be a non-negative whole number.";
    return null;
}

router.get("/", async (req, res) => {
    try {
        const { category, search, sort } = req.query;
        const filter = {};
        if (category && category !== "All") filter.category = category;
        if (search) filter.name = { $regex: String(search).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
        let query = Product.find(filter);
        if (sort === "low") query = query.sort({ price: 1 });
        else if (sort === "high") query = query.sort({ price: -1 });
        else if (sort === "newest") query = query.sort({ createdAt: -1 });
        else query = query.sort({ featured: -1, createdAt: -1 });
        res.json(await query.limit(100).lean());
    } catch (error) {
        res.status(500).json({ success: false, message: "Unable to fetch products." });
    }
});

router.get("/:id", async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid product ID." });
    const product = await Product.findById(req.params.id).lean();
    if (!product) return res.status(404).json({ success: false, message: "Product not found." });
    res.json(product);
});

router.post("/", protect, adminOnly, async (req, res) => {
    const issue = validateProduct(req.body);
    if (issue) return res.status(400).json({ success: false, message: issue });
    try {
        const product = await Product.create({
            name: req.body.name.trim(),
            description: req.body.description.trim(),
            price: Number(req.body.price),
            category: req.body.category.trim(),
            image: req.body.image.trim(),
            stock: req.body.stock === undefined ? 10 : Number(req.body.stock),
            featured: req.body.featured === true || req.body.featured === "true"
        });
        res.status(201).json({ success: true, product });
    } catch (error) {
        res.status(400).json({ success: false, message: "Unable to create product." });
    }
});

router.put("/:id", protect, adminOnly, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid product ID." });
    const issue = validateProduct(req.body);
    if (issue) return res.status(400).json({ success: false, message: issue });
    try {
        const product = await Product.findByIdAndUpdate(req.params.id, {
            name: req.body.name.trim(),
            description: req.body.description.trim(),
            price: Number(req.body.price),
            category: req.body.category.trim(),
            image: req.body.image.trim(),
            stock: Number(req.body.stock),
            featured: req.body.featured === true || req.body.featured === "true"
        }, { new: true, runValidators: true });
        if (!product) return res.status(404).json({ success: false, message: "Product not found." });
        res.json({ success: true, product });
    } catch (error) {
        res.status(400).json({ success: false, message: "Unable to update product." });
    }
});

router.delete("/:id", protect, adminOnly, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid product ID." });
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: "Product not found." });
    res.json({ success: true, message: "Product deleted." });
});

module.exports = router;
