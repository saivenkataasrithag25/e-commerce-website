const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { body, validationResult } = require("express-validator");
const User = require("../models/User");
const { protect } = require("../middleware/auth");

const router = express.Router();
const COOKIE_NAME = "northstarToken";

const cookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000
});

function setSession(user, res) {
    const token = jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: "7d" });
    res.cookie(COOKIE_NAME, token, cookieOptions());
}

function publicUser(user) {
    return { id: user._id, name: user.name, email: user.email, role: user.role };
}

function validationError(req, res, next) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array()[0].msg });
    }
    next();
}

router.post("/register", [
    body("name").isString().trim().isLength({ min: 2, max: 60 }).withMessage("Name must be 2 to 60 characters."),
    body("email").isEmail().normalizeEmail().withMessage("Enter a valid email address."),
    body("password").isString().isLength({ min: 8, max: 72 }).withMessage("Password must be 8 to 72 characters.")
], validationError, async (req, res) => {
    try {
        const name = req.body.name.trim();
        const email = req.body.email.toLowerCase();
        const existing = await User.findOne({ email });
        if (existing) return res.status(409).json({ success: false, message: "An account with this email already exists." });

        const password = await bcrypt.hash(req.body.password, 12);
        const user = await User.create({ name, email, password, role: "customer" });
        setSession(user, res);
        res.status(201).json({ success: true, message: "Account created successfully.", user: publicUser(user) });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ success: false, message: "An account with this email already exists." });
        nextError(res, error, "Unable to create your account.");
    }
});

router.post("/login", [
    body("email").isEmail().normalizeEmail().withMessage("Enter a valid email address."),
    body("password").isString().notEmpty().withMessage("Password is required.")
], validationError, async (req, res) => {
    try {
        const user = await User.findOne({ email: req.body.email.toLowerCase() }).select("+password");
        if (!user || !(await bcrypt.compare(req.body.password, user.password))) {
            return res.status(401).json({ success: false, message: "Invalid email or password." });
        }
        setSession(user, res);
        res.json({ success: true, message: "Login successful.", user: publicUser(user) });
    } catch (error) {
        nextError(res, error, "Unable to log in.");
    }
});

router.post("/logout", (req, res) => {
    res.clearCookie(COOKIE_NAME, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/"
    });
    res.json({ success: true, message: "Logged out successfully." });
});

router.get("/me", protect, (req, res) => {
    res.json({ success: true, user: req.user });
});

function nextError(res, error, message) {
    console.error(message, error);
    res.status(500).json({ success: false, message });
}

module.exports = router;
