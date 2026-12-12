import express from "express";
import multer from "multer";
import rateLimit from "express-rate-limit";

import {
    convertFile,
    converterStatus
} from "../controllers/convertController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// Files are processed in memory, then handed to the converter
const convertUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 4 * 1024 * 1024,
        files: 1
    }
});

// Conversions are CPU heavy, so cap how often one client can start them
const convertLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 15,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        message: "Too many conversions. Please wait a few minutes."
    }
});

// All conversion routes require login
router.use(protect);

router.get("/status", converterStatus);

router.post(
    "/docx-to-pdf",
    convertLimiter,
    convertUpload.single("file"),
    convertFile("docx-to-pdf")
);

router.post(
    "/pdf-to-docx",
    convertLimiter,
    convertUpload.single("file"),
    convertFile("pdf-to-docx")
);

export default router;
