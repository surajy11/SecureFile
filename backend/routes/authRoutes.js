import express from "express";
import rateLimit from "express-rate-limit";

import { register, login } from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        message: "Too many login attempts. Try again later."
    }
});

router.post("/register", register);
router.post("/login", loginLimiter, login);

router.get("/me", protect, (req, res) => {
    res.json({
        message: "Authenticated successfully",
        user: req.user
    });
});

export default router;