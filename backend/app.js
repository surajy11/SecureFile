import http from "http";
import https from "https";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";

import connectDB from "./config/database.js";
import authRoutes from "./routes/authRoutes.js";
import fileRoutes from "./routes/fileRoutes.js";
import securityRoutes from "./routes/securityRoutes.js";
import convertRoutes from "./routes/convertRoutes.js";
import { attachSignaling } from "./services/signalingService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.join(__dirname, ".env"), quiet: true });

const app = express();

// Vercel sits in front of the app as one proxy (real client IP for rate limits and logs)
if (process.env.VERCEL) app.set("trust proxy", 1);

app.use(helmet());

app.use(cors({
    origin: process.env.CLIENT_URL || false,
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "x-share-password"]
}));

app.use(express.json({ limit: "1mb" }));

app.get("/api/health", async (req, res) => {
    const uri = (process.env.MONGO_URI || "").trim();
    const result = {
        message: "Welcome to SecureFile API",
        status: "Running",
        mongoUriSet: Boolean(uri),
        mongoUriScheme: uri.split("://")[0] || null,
        jwtSecretSet: Boolean(process.env.JWT_SECRET),
        aesSecretValid: /^[a-fA-F0-9]{64}$/.test(process.env.AES_SECRET || "")
    };

    try {
        await connectDB();
        result.database = "connected";
    } catch (error) {
        result.database = "failed";
        // Reason only, with any connection string removed
        result.databaseError = String(error.message).replace(/mongodb(\+srv)?:\/\/\S+/gi, "[uri]");
    }

    res.json(result);
});

// Connect to MongoDB before any API route (the connection is reused)
app.use("/api", async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (error) {
        console.error("MongoDB Connection Failed:", error.message);
        res.status(503).json({ message: "Database unavailable. Try again shortly." });
    }
});

app.use("/api/auth", authRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/security", securityRoutes);
app.use("/api/convert", convertRoutes);

app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        const message = err.code === "LIMIT_FILE_SIZE"
            ? "File is too large (maximum 4 MB)"
            : err.message;
        return res.status(400).json({ message });
    }

    if (err.message?.startsWith("Only PDF")) {
        return res.status(400).json({ message: err.message });
    }

    console.error(err);
    res.status(500).json({ message: "Internal server error" });
});

// Local HTTPS if you have the certificates, otherwise HTTP (Vercel adds HTTPS itself)
const keyPath = path.join(__dirname, "certs", "securelan-key.pem");
const certPath = path.join(__dirname, "certs", "securelan-cert.pem");
export const useHttps =
    !process.env.VERCEL && fs.existsSync(keyPath) && fs.existsSync(certPath);

const server = useHttps
    ? https.createServer(
        { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) },
        app
    )
    : http.createServer(app);

attachSignaling(server);

export { app };
export default server;
