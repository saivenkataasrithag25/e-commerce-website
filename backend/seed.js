require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("./config/db");
const Product = require("./models/Product");

const products = [
  {
    name: "Wireless Headphones",
    description: "Premium wireless headphones with immersive sound and comfortable ear cushions.",
    price: 2499,
    category: "Electronics",
    image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=700",
    stock: 15,
    featured: true
  },
  {
    name: "Smart Watch",
    description: "Modern smartwatch with fitness tracking and an elegant design.",
    price: 3299,
    category: "Electronics",
    image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700",
    stock: 12,
    featured: true
  },
  {
    name: "Classic Sneakers",
    description: "Comfortable everyday sneakers with a clean minimalist design.",
    price: 1899,
    category: "Fashion",
    image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=700",
    stock: 20,
    featured: true
  },
  {
    name: "Leather Handbag",
    description: "Elegant everyday handbag with a spacious interior.",
    price: 2799,
    category: "Fashion",
    image: "https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=700",
    stock: 10,
    featured: false
  },
  {
    name: "Ceramic Vase",
    description: "Minimal ceramic vase for contemporary home interiors.",
    price: 899,
    category: "Home & Living",
    image: "https://images.unsplash.com/photo-1578500494198-246f612d3b3d?w=700",
    stock: 18,
    featured: true
  },
  {
    name: "Table Lamp",
    description: "Beautiful ambient table lamp for your bedroom or workspace.",
    price: 1499,
    category: "Home & Living",
    image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=700",
    stock: 9,
    featured: false
  },
  {
    name: "Minimal Watch",
    description: "A timeless accessory for everyday styling.",
    price: 1999,
    category: "Accessories",
    image: "https://images.unsplash.com/photo-1524805444758-089113d48a6d?w=700",
    stock: 14,
    featured: false
  },
  {
    name: "Travel Backpack",
    description: "Functional backpack with spacious compartments for daily use.",
    price: 1599,
    category: "Accessories",
    image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=700",
    stock: 16,
    featured: true
  }
];

const seedProducts = async () => {
  try {
    await connectDB();

    for (const product of products) {
      await Product.updateOne(
        { name: product.name },
        { $set: product },
        { upsert: true, runValidators: true }
      );
    }

    console.log("Sample products inserted or updated. Existing unrelated products were preserved.");

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error("Seeding failed:", error.message);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedProducts();
