const API = "/api";

let products = [];
let cart = JSON.parse(localStorage.getItem("northstarCart")) || [];

let currentUser = null;

let selectedCategory = "All";
let searchText = "";
let sortType = "featured";
let accountMode = "login";

// DOM elements
const productGrid = document.getElementById("productGrid");
const cartDrawer = document.getElementById("cartDrawer");
const overlay = document.getElementById("overlay");

const accountModal = document.getElementById("accountModal");
const checkoutModal = document.getElementById("checkoutModal");
const ordersModal = document.getElementById("ordersModal");
const productModal = document.getElementById("productModal");

// API helper
async function apiRequest(endpoint, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    const response = await fetch(`${API}${endpoint}`, {
        ...options,
        headers,
        credentials: "include"
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// Currency formatting
function formatPrice(price) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(price);
}

// Load products
async function loadProducts() {
    try {
        productGrid.innerHTML =
            '<p class="loading">Loading products...</p>';

        const params = new URLSearchParams();

        if (selectedCategory !== "All") {
            params.set("category", selectedCategory);
        }

        if (searchText) {
            params.set("search", searchText);
        }

        params.set("sort", sortType);

        products = await apiRequest(
            `/products?${params.toString()}`
        );

        renderProducts();

    } catch (error) {
        productGrid.innerHTML =
            `<p class="empty-state">${error.message}</p>`;
    }
}

// Render products
function renderProducts() {
    if (!products.length) {
        productGrid.innerHTML =
            '<p class="empty-state">No products found.</p>';
        return;
    }

    productGrid.innerHTML = products.map(product => `
        <article class="product-card">

            <div class="product-image">

                <img
                    src="${escapeHTML(product.image)}"
                    alt="${escapeHTML(product.name)}"
                    loading="lazy"
                >

                ${product.featured
                    ? '<span class="product-badge">FEATURED</span>'
                    : ''
                }

                <button
                    class="quick-add"
                    data-add="${product._id}"
                    ${product.stock < 1 ? "disabled" : ""}
                >
                    ${product.stock < 1 ? "OUT OF STOCK" : "ADD TO BAG +"}
                </button>

            </div>

            <div class="product-info">

                <span class="category">
                    ${escapeHTML(product.category)}
                </span>

                <h3>${escapeHTML(product.name)}</h3>

                <strong>${formatPrice(product.price)}</strong>

                <button
                    class="details-btn"
                    data-details="${product._id}"
                >
                    View Details
                </button>

            </div>

        </article>
    `).join("");
}

// Basic HTML escaping for text inserted into HTML.
function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

// Product event delegation
productGrid.addEventListener("click", event => {
    const addButton = event.target.closest("[data-add]");
    const detailsButton = event.target.closest("[data-details]");

    if (addButton) {
        addToCart(addButton.dataset.add);
    }

    if (detailsButton) {
        showProductDetails(detailsButton.dataset.details);
    }
});

// Product details
function showProductDetails(id) {
    const product = products.find(item => item._id === id);

    if (!product) return;

    document.getElementById("productDetailsContent").innerHTML = `
        <img
            src="${escapeHTML(product.image)}"
            alt="${escapeHTML(product.name)}"
        >

        <span class="eyebrow">
            ${escapeHTML(product.category)}
        </span>

        <h3>${escapeHTML(product.name)}</h3>

        <strong>${formatPrice(product.price)}</strong>

        <p>${escapeHTML(product.description)}</p>

        <p>Available stock: ${product.stock}</p>

        <button
            class="primary-btn"
            id="detailsAddButton"
            ${product.stock < 1 ? "disabled" : ""}
        >
            ${product.stock < 1 ? "Out of Stock" : "Add to Bag"}
        </button>
    `;

    productModal.classList.add("active");

    document.getElementById("detailsAddButton")
        .addEventListener("click", () => {
            addToCart(product._id);
            productModal.classList.remove("active");
        });
}

// Cart storage
function saveCart() {
    localStorage.setItem(
        "northstarCart",
        JSON.stringify(cart)
    );

    renderCart();
}

// Add product to cart
function addToCart(id) {
    const product = products.find(item => item._id === id);

    if (!product || product.stock < 1) return;

    const existingItem = cart.find(item => item.id === id);

    if (existingItem) {
        if (existingItem.quantity >= product.stock) {
            alert("Maximum available stock reached.");
            return;
        }

        existingItem.quantity++;
    } else {
        cart.push({
            id: product._id,
            name: product.name,
            price: product.price,
            image: product.image,
            quantity: 1
        });
    }

    saveCart();

    alert("Product added to your bag!");
}

// Render cart
function renderCart() {
    const count = cart.reduce(
        (total, item) => total + item.quantity,
        0
    );

    const subtotal = cart.reduce(
        (total, item) =>
            total + item.price * item.quantity,
        0
    );

    document.getElementById("cartCount").textContent = count;

    document.getElementById("cartSubtotal").textContent =
        formatPrice(subtotal);

    const cartItems = document.getElementById("cartItems");

    if (!cart.length) {
        cartItems.innerHTML =
            '<p class="empty-state">Your bag is currently empty.</p>';
        return;
    }

    cartItems.innerHTML = cart.map(item => `
        <div class="cart-item">

            <img
                src="${escapeHTML(item.image)}"
                alt="${escapeHTML(item.name)}"
            >

            <div>

                <h4>${escapeHTML(item.name)}</h4>

                <p>${formatPrice(item.price)}</p>

                <div class="quantity-controls">

                    <button data-decrease="${item.id}">−</button>

                    <span>${item.quantity}</span>

                    <button data-increase="${item.id}">+</button>

                </div>

                <button
                    class="remove-btn"
                    data-remove="${item.id}"
                >
                    Remove
                </button>

            </div>

        </div>
    `).join("");
}

// Cart controls
document.getElementById("cartItems")
    .addEventListener("click", event => {

        const decrease = event.target.closest("[data-decrease]");
        const increase = event.target.closest("[data-increase]");
        const remove = event.target.closest("[data-remove]");

        if (decrease) {
            changeQuantity(decrease.dataset.decrease, -1);
        }

        if (increase) {
            changeQuantity(increase.dataset.increase, 1);
        }

        if (remove) {
            cart = cart.filter(
                item => item.id !== remove.dataset.remove
            );

            saveCart();
        }
    });

function changeQuantity(id, amount) {
    const item = cart.find(item => item.id === id);

    if (!item) return;

    const product = products.find(product => product._id === id);

    const maxStock = product ? product.stock : item.quantity;

    if (amount > 0 && item.quantity >= maxStock) {
        alert("Maximum available stock reached.");
        return;
    }

    item.quantity += amount;

    if (item.quantity <= 0) {
        cart = cart.filter(item => item.id !== id);
    }

    saveCart();
}

// Category filters
document.querySelectorAll(".filter-btn").forEach(button => {
    button.addEventListener("click", () => {

        document.querySelectorAll(".filter-btn")
            .forEach(btn => btn.classList.remove("active"));

        button.classList.add("active");

        selectedCategory = button.dataset.category;

        loadProducts();
    });
});

// Category cards
document.querySelectorAll(".category-card").forEach(button => {
    button.addEventListener("click", () => {

        selectedCategory = button.dataset.category;

        document.querySelectorAll(".filter-btn")
            .forEach(btn => {
                btn.classList.toggle(
                    "active",
                    btn.dataset.category === selectedCategory
                );
            });

        loadProducts();

        document.getElementById("products")
            .scrollIntoView({ behavior: "smooth" });
    });
});

// Search
document.getElementById("searchToggle")
    .addEventListener("click", () => {
        document.getElementById("searchPanel")
            .classList.toggle("active");

        document.getElementById("searchInput").focus();
    });

function performSearch() {
    searchText = document.getElementById("searchInput")
        .value.trim();

    loadProducts();

    document.getElementById("products")
        .scrollIntoView({ behavior: "smooth" });
}

document.getElementById("searchButton")
    .addEventListener("click", performSearch);

document.getElementById("searchInput")
    .addEventListener("keydown", event => {
        if (event.key === "Enter") {
            performSearch();
        }
    });

// Sorting
document.getElementById("sortSelect")
    .addEventListener("change", event => {
        sortType = event.target.value;
        loadProducts();
    });

// Mobile menu
document.getElementById("menuToggle")
    .addEventListener("click", () => {
        document.getElementById("navLinks")
            .classList.toggle("active");
    });

document.querySelectorAll(".nav-links a").forEach(link => {
    link.addEventListener("click", () => {
        document.getElementById("navLinks")
            .classList.remove("active");
    });
});

// Cart drawer
function openCart() {
    cartDrawer.classList.add("active");
    overlay.classList.add("active");
}

function closeCart() {
    cartDrawer.classList.remove("active");
    overlay.classList.remove("active");
}

document.getElementById("cartToggle")
    .addEventListener("click", openCart);

document.getElementById("closeCart")
    .addEventListener("click", closeCart);

overlay.addEventListener("click", closeCart);

// Account modal
function openAccount() {
    accountModal.classList.add("active");
}

document.getElementById("accountBtn")
    .addEventListener("click", openAccount);

document.getElementById("closeAccount")
    .addEventListener("click", () => {
        accountModal.classList.remove("active");
    });

// Login / Register switch
document.getElementById("switchAccount")
    .addEventListener("click", () => {

        accountMode =
            accountMode === "login" ? "register" : "login";

        const register = accountMode === "register";

        document.getElementById("accountTitle").textContent =
            register ? "Create Account" : "Welcome Back";

        document.getElementById("accountDescription").textContent =
            register
                ? "Join NORTHSTAR and discover more."
                : "Login to continue shopping.";

        document.getElementById("accountName").hidden = !register;

        document.getElementById("accountName").required = register;

        document.getElementById("accountPassword").autocomplete =
            register ? "new-password" : "current-password";

        document.getElementById("switchText").textContent =
            register
                ? "Already have an account?"
                : "Don't have an account?";

        document.getElementById("switchAccount").textContent =
            register ? "Login" : "Register";

        document.getElementById("accountMessage").textContent = "";
    });

// Authentication form
document.getElementById("accountForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        const message = document.getElementById("accountMessage");

        const name = document.getElementById("accountName").value.trim();

        const email = document.getElementById("accountEmail").value.trim();

        const password = document.getElementById("accountPassword").value;

        const endpoint = accountMode === "register"
            ? "/auth/register"
            : "/auth/login";

        const body = accountMode === "register"
            ? { name, email, password }
            : { email, password };

        try {
            const data = await apiRequest(endpoint, {
                method: "POST",
                body: JSON.stringify(body)
            });

            currentUser = data.user;
            updateAccountControls();

            message.style.color = "green";
            message.textContent = data.message;

            setTimeout(() => {
                accountModal.classList.remove("active");
                event.target.reset();
                message.textContent = "";
            }, 800);

        } catch (error) {
            message.style.color = "#b04b4b";
            message.textContent = error.message;
        }
    });

// Checkout
document.getElementById("checkoutBtn")
    .addEventListener("click", () => {

        if (!cart.length) {
            alert("Your shopping bag is empty.");
            return;
        }

        if (!currentUser) {
            closeCart();
            openAccount();
            alert("Please login before checkout.");
            return;
        }

        closeCart();

        document.getElementById("checkoutMessage").textContent = "";

        checkoutModal.classList.add("active");
    });

document.getElementById("closeCheckout")
    .addEventListener("click", () => {
        checkoutModal.classList.remove("active");
    });

// Place order
document.getElementById("checkoutForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        const message = document.getElementById("checkoutMessage");

        const submitButton = event.target.querySelector(
            'button[type="submit"]'
        );

        submitButton.disabled = true;
        submitButton.textContent = "Placing order...";

        const shippingAddress = {
            fullName: document.getElementById("shippingName").value.trim(),
            phone: document.getElementById("shippingPhone").value.trim(),
            address: document.getElementById("shippingAddress").value.trim(),
            city: document.getElementById("shippingCity").value.trim(),
            postalCode: document.getElementById("shippingPostal").value.trim()
        };

        const items = cart.map(item => ({
            product: item.id,
            quantity: item.quantity
        }));

        try {

            const paymentMethod = document.getElementById("paymentMethod").value;

            if (paymentMethod === "Razorpay") {
                const created = await apiRequest("/orders/razorpay/create", {
                    method: "POST",
                    body: JSON.stringify({ items, shippingAddress })
                });

                const razorpay = new Razorpay({
                    key: created.keyId,
                    amount: created.amount,
                    currency: created.currency,
                    name: created.storeName,
                    description: "NORTHSTAR purchase",
                    order_id: created.razorpayOrderId,
                    prefill: { name: shippingAddress.fullName, contact: shippingAddress.phone, email: currentUser.email },
                    theme: { color: "#a67c52" },
                    handler: async function (paymentResponse) {
                        try {
                            const verified = await apiRequest("/orders/razorpay/verify", {
                                method: "POST",
                                body: JSON.stringify({ ...paymentResponse, orderId: created.orderId })
                            });
                            cart = [];
                            saveCart();
                            message.style.color = "green";
                            message.textContent = `Payment successful. Order ID: ${verified.order._id}`;
                            event.target.reset();
                            loadProducts();
                        } catch (verificationError) {
                            message.style.color = "#b04b4b";
                            message.textContent = verificationError.message;
                        }
                        submitButton.disabled = false;
                        submitButton.textContent = "Continue";
                    },
                    modal: {
                        ondismiss: async () => {
                            try {
                                await apiRequest("/orders/razorpay/cancel", {
                                    method: "POST",
                                    body: JSON.stringify({ orderId: created.orderId })
                                });
                            } catch (cancelError) {
                                console.warn("Could not release payment reservation:", cancelError);
                            }
                            submitButton.disabled = false;
                            submitButton.textContent = "Continue";
                            message.textContent = "Payment window closed. You can try checkout again.";
                            loadProducts();
                        }
                    }
                });
                razorpay.on("payment.failed", async () => {
                    try {
                        await apiRequest("/orders/razorpay/cancel", {
                            method: "POST",
                            body: JSON.stringify({ orderId: created.orderId })
                        });
                    } catch (cancelError) {
                        console.warn("Could not release payment reservation:", cancelError);
                    }
                    message.style.color = "#b04b4b";
                    message.textContent = "Payment failed. Please try again.";
                    loadProducts();
                });
                razorpay.open();
                submitButton.textContent = "Payment window opened";
                return;
            }

            const data = await apiRequest("/orders", {
                method: "POST",
                body: JSON.stringify({ items, shippingAddress, paymentMethod: "Cash on Delivery" })
            });

            cart = [];
            saveCart();
            message.style.color = "green";
            message.textContent = `Order placed successfully! Order ID: ${data.order._id}`;
            event.target.reset();
            loadProducts();

        } catch (error) {
            message.style.color = "#b04b4b";
            message.textContent = error.message;

        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Place Order";
        }
    });

// Order history
document.getElementById("ordersBtn")
    .addEventListener("click", openOrders);

document.getElementById("closeOrders")
    .addEventListener("click", () => {
        ordersModal.classList.remove("active");
    });

async function openOrders() {
    if (!currentUser) {
        openAccount();
        alert("Please login to view your orders.");
        return;
    }

    ordersModal.classList.add("active");

    const ordersList = document.getElementById("ordersList");

    ordersList.innerHTML = "<p>Loading your orders...</p>";

    try {
        const orders = await apiRequest("/orders/my-orders");

        if (!orders.length) {
            ordersList.innerHTML =
                "<p>You haven't placed any orders yet.</p>";
            return;
        }

        ordersList.innerHTML = orders.map(order => `
            <div class="order-card">

                <h3>Order #${escapeHTML(order._id.slice(-8))}</h3>

                <p>
                    Date:
                    ${new Date(order.createdAt).toLocaleDateString("en-IN")}
                </p>

                <p>
                    Items:
                    ${order.items.reduce(
                        (total, item) => total + item.quantity, 0
                    )}
                </p>

                <p>
                    Total:
                    <strong>${formatPrice(order.totalAmount)}</strong>
                </p>

                <p>
                    Status:
                    <span class="order-status">
                        ${escapeHTML(order.status)}
                    </span>
                </p>

            </div>
        `).join("");

    } catch (error) {
        ordersList.innerHTML = `<p>${escapeHTML(error.message)}</p>`;

        if (error.message.toLowerCase().includes("token")) {
            logout();
        }
    }
}

// Logout
async function logout() {
    try { await apiRequest("/auth/logout", { method: "POST" }); }
    catch (error) { console.warn(error); }
    currentUser = null;
    updateAccountControls();
    alert("You have logged out.");
}

// Modal background closing
[
    accountModal,
    checkoutModal,
    ordersModal,
    productModal
].forEach(modal => {
    modal.addEventListener("click", event => {
        if (event.target === modal) {
            modal.classList.remove("active");
        }
    });
});

// Initialize application
function updateAccountControls() {
    const logoutButton = document.getElementById("logoutBtn");
    const adminButton = document.getElementById("adminDashboardBtn");
    const accountButton = document.getElementById("accountBtn");
    if (logoutButton) logoutButton.hidden = !currentUser;
    if (adminButton) adminButton.hidden = currentUser?.role !== "admin";
    if (accountButton) {
        accountButton.textContent = currentUser ? `Hi, ${currentUser.name.split(" ")[0]}` : "♙";
        accountButton.title = currentUser ? currentUser.email : "Account";
    }
}

document.getElementById("logoutBtn")?.addEventListener("click", logout);

async function initializeApp() {
    renderCart();
    try {
        const result = await apiRequest("/auth/me");
        currentUser = result.user;
    } catch { currentUser = null; }
    updateAccountControls();
    await loadProducts();
}

initializeApp();

document.getElementById("closeProduct")?.addEventListener("click", () => productModal.classList.remove("active"));
