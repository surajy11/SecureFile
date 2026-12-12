// Used only for running on your own computer. Vercel uses api/server.js.
import path from "path";
import express from "express";
import { fileURLToPath } from "url";

import server, { app, useHttps } from "./app.js";
import connectDB from "./config/database.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(__dirname, "../frontend/dist");
const PORT = process.env.PORT || 5000;

// Serve the built React app locally
app.use(express.static(dist));
app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api")) {
        return res.sendFile(path.join(dist, "index.html"));
    }
    next();
});

try {
    await connectDB();
    console.log("MongoDB Connected Successfully");

    server.listen(PORT, "0.0.0.0", () => {
        console.log(`SecureFile running at ${useHttps ? "https" : "http"}://localhost:${PORT}`);
    });
} catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
}
