import express from "express";

import {
    getAuditLogs,
    getSecurityAlerts,
    getSecuritySummary
} from "../controllers/securityController.js";

import {
    protect,
    adminOnly
} from "../middleware/authMiddleware.js";

const router = express.Router();

// Every security dashboard endpoint requires admin access
router.use(protect, adminOnly);

router.get("/logs", getAuditLogs);
router.get("/alerts", getSecurityAlerts);
router.get("/summary", getSecuritySummary);

export default router;