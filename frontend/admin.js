const api = "/api";
let editingProductId = null;

async function request(url, options = {}) {
    const response = await fetch(`${api}${url}`, {
        ...options,
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Request failed.");
    return data;
}

function escapeText(value = "") {
    return String(value).replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
}

function money(value) {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
}

async function requireAdmin() {
    try {
        const result = await request("/auth/me");
        if (result.user.role !== "admin") throw new Error("This page is available to administrators only.");
        document.getElementById("adminWelcome").textContent = `Signed in as ${result.user.name} (${result.user.email})`;
        await Promise.all([loadAdminProducts(), loadAdminOrders()]);
    } catch (error) {
        document.querySelector(".admin-page").innerHTML = `
            <section class="admin-panel">
                <h2>Administrator access required</h2>
                <p>${escapeText(error.message)}</p>
                <a class="primary-btn" href="/">Return to NORTHSTAR</a>
                <a class="secondary-btn" href="/#home">Login from store</a>
            </section>`;
    }
}

async function loadAdminProducts() {
    const products = await request("/products");
    const container = document.getElementById("adminProducts");
    if (!products.length) {
        container.textContent = "No products found.";
        return;
    }
    container.innerHTML = products.map(product => `
        <article class="admin-row">
            <img src="${escapeText(product.image)}" alt="">
            <div>
                <strong>${escapeText(product.name)}</strong>
                <p>${escapeText(product.category)} · ${money(product.price)} · Stock: ${product.stock}</p>
            </div>
            <div class="admin-actions">
                <button data-edit="${product._id}">Edit</button>
                <button data-delete="${product._id}">Delete</button>
            </div>
        </article>
    `).join("");
}

function clearProductForm() {
    editingProductId = null;
    document.getElementById("productForm").reset();
    document.getElementById("productFormTitle").textContent = "Add a product";
    document.getElementById("saveProductBtn").textContent = "Add Product";
    document.getElementById("cancelEditBtn").hidden = true;
}

document.getElementById("productForm").addEventListener("submit", async event => {
    event.preventDefault();
    const payload = {
        name: document.getElementById("productName").value.trim(),
        category: document.getElementById("productCategory").value.trim(),
        price: Number(document.getElementById("productPrice").value),
        stock: Number(document.getElementById("productStock").value),
        image: document.getElementById("productImage").value.trim(),
        description: document.getElementById("productDescription").value.trim(),
        featured: document.getElementById("productFeatured").checked
    };
    const message = document.getElementById("productMessage");
    try {
        const url = editingProductId ? `/products/${editingProductId}` : "/products";
        await request(url, { method: editingProductId ? "PUT" : "POST", body: JSON.stringify(payload) });
        message.textContent = editingProductId ? "Product updated." : "Product added.";
        message.style.color = "green";
        clearProductForm();
        await loadAdminProducts();
    } catch (error) {
        message.textContent = error.message;
        message.style.color = "#a34444";
    }
});

document.getElementById("adminProducts").addEventListener("click", async event => {
    const edit = event.target.closest("[data-edit]");
    const remove = event.target.closest("[data-delete]");
    try {
        if (edit) {
            const products = await request("/products");
            const product = products.find(item => item._id === edit.dataset.edit);
            if (!product) return;
            editingProductId = product._id;
            document.getElementById("productName").value = product.name;
            document.getElementById("productCategory").value = product.category;
            document.getElementById("productPrice").value = product.price;
            document.getElementById("productStock").value = product.stock;
            document.getElementById("productImage").value = product.image;
            document.getElementById("productDescription").value = product.description;
            document.getElementById("productFeatured").checked = product.featured;
            document.getElementById("productFormTitle").textContent = "Edit product";
            document.getElementById("saveProductBtn").textContent = "Save Changes";
            document.getElementById("cancelEditBtn").hidden = false;
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
        if (remove && confirm("Delete this product from NORTHSTAR?")) {
            await request(`/products/${remove.dataset.delete}`, { method: "DELETE" });
            await loadAdminProducts();
        }
    } catch (error) {
        alert(error.message);
    }
});

document.getElementById("cancelEditBtn").addEventListener("click", clearProductForm);

async function loadAdminOrders() {
    const orders = await request("/orders/admin/all");
    const container = document.getElementById("adminOrders");
    if (!orders.length) {
        container.textContent = "No customer orders yet.";
        return;
    }
    const statuses = ["Placed", "Processing", "Shipped", "Delivered", "Cancelled"];
    container.innerHTML = `<table class="admin-table">
        <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Payment</th><th>Payment status</th><th>Order status</th></tr></thead>
        <tbody>${orders.map(order => `<tr>
            <td>#${escapeText(order._id.slice(-8))}<br><small>${new Date(order.createdAt).toLocaleDateString("en-IN")}</small></td>
            <td>${escapeText(order.user?.name || "Customer")}<br>${escapeText(order.user?.email || "")}</td>
            <td>${money(order.totalAmount)}</td>
            <td>${escapeText(order.paymentMethod)}</td>
            <td>${escapeText(order.paymentStatus)}</td>
            <td><select data-order-status="${order._id}">${statuses.map(status => `<option ${status === order.status ? "selected" : ""}>${status}</option>`).join("")}</select></td>
        </tr>`).join("")}</tbody></table>`;
}

document.getElementById("adminOrders").addEventListener("change", async event => {
    const select = event.target.closest("[data-order-status]");
    if (!select) return;
    try {
        await request(`/orders/admin/${select.dataset.orderStatus}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status: select.value })
        });
        document.getElementById("ordersMessage").textContent = "Order status updated.";
    } catch (error) {
        document.getElementById("ordersMessage").textContent = error.message;
    }
});

document.querySelectorAll("[data-tab]").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll("[data-tab]").forEach(tab => tab.classList.toggle("active", tab === button));
        const products = button.dataset.tab === "products";
        document.getElementById("productsPanel").hidden = !products;
        document.getElementById("ordersPanel").hidden = products;
    });
});

document.getElementById("adminLogout").addEventListener("click", async () => {
    try { await request("/auth/logout", { method: "POST" }); } catch {}
    window.location.href = "/";
});

requireAdmin();
