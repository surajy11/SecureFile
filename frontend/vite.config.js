import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync } from "fs";

// The local backend uses HTTPS only when the certificates exist
const backend = existsSync(new URL("../backend/certs/securelan-key.pem", import.meta.url))
  ? "https://127.0.0.1:5000"
  : "http://127.0.0.1:5000";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/ws": {
        target: backend,
        ws: true,
        changeOrigin: true,
        secure: false
      },
      "/api": {
        target: backend,
        changeOrigin: true,
        secure: false
      }
    }
  }
});
