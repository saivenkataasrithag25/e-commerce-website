require("dotenv").config();

const bcrypt = require("bcryptjs");
const connectDB = require("./config/db");
const User = require("./models/User");

async function createFirstAdmin() {
    try {
        const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
        if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
            throw new Error("Temporarily set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD before running npm run create-admin.");
        }
        if (ADMIN_PASSWORD.length < 12) {
            throw new Error("Admin password must be at least 12 characters.");
        }

        await connectDB();
        const existingAdmin = await User.findOne({ role: "admin" });
        if (existingAdmin) {
            throw new Error("An admin account already exists. Admin self-registration is disabled.");
        }

        const email = ADMIN_EMAIL.trim().toLowerCase();
        const duplicate = await User.findOne({ email });
        if (duplicate) throw new Error("This email already belongs to a customer. Use a different email.");

        const password = await bcrypt.hash(ADMIN_PASSWORD, 12);
        const admin = await User.create({
            name: ADMIN_NAME.trim(),
            email,
            password,
            role: "admin"
        });

        console.log(`Admin account created: ${admin.email}`);
    } catch (error) {
        console.error("Admin creation failed:", error.message);
        process.exitCode = 1;
    } finally {
        const mongoose = require("mongoose");
        await mongoose.disconnect().catch(() => {});
    }
}

createFirstAdmin();
