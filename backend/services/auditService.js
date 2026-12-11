
import AuditLog from "../models/AuditLog.js";

const MINUTE = 60 * 1000;

export const recordAudit = async (req, event) => {
    try {
        const log = await AuditLog.create({
            type: "audit",
            action: event.action,
            actorId: req.user?.id || null,
            resourceId: event.resourceId || null,
            ip: req.ip || "unknown",
            userAgent: req.get("user-agent") || "unknown",
            success: event.success ?? true,
            severity: "info",
            message: event.message,
            metadata: event.metadata || {}
        });

        // Run detection after saving the event
        await detectThreats(log);

    } catch (error) {
        // Logging failure must not crash the main application
        console.error("Audit logging error:", error.message);
    }
};

const createAlert = async (log, action, severity, message) => {
    // Avoid creating repeated identical alerts every request.
    const recentAlert = await AuditLog.findOne({
        type: "alert",
        action,
        ip: log.ip,
        createdAt: {
            $gte: new Date(Date.now() - 5 * MINUTE)
        }
    });

    if (recentAlert) return;

    await AuditLog.create({
        type: "alert",
        action,
        actorId: log.actorId,
        ip: log.ip,
        userAgent: log.userAgent,
        success: false,
        severity,
        message,
        metadata: {
            detectedFrom: log.action,
            detectedAt: new Date()
        }
    });
};

const detectThreats = async (log) => {
    const now = Date.now();

    // RULE 1: Repeated failed logins
    if (log.action === "LOGIN_FAILURE") {
        const count = await AuditLog.countDocuments({
            type: "audit",
            action: "LOGIN_FAILURE",
            ip: log.ip,
            createdAt: {
                $gte: new Date(now - 10 * MINUTE)
            }
        });

        if (count >= 5) {
            await createAlert(
                log,
                "BRUTE_FORCE",
                "high",
                "Possible brute-force login attack detected"
            );
        }
    }

    // RULE 2: Repeated unauthorized access
    if (log.action === "ACCESS_DENIED") {
        const count = await AuditLog.countDocuments({
            type: "audit",
            action: "ACCESS_DENIED",
            ip: log.ip,
            createdAt: {
                $gte: new Date(now - 5 * MINUTE)
            }
        });

        if (count >= 5) {
            await createAlert(
                log,
                "ACCESS_PROBING",
                "high",
                "Repeated unauthorized file access attempts detected"
            );
        }
    }

    // RULE 3: Unusually frequent downloads
    if (log.action === "FILE_DOWNLOAD" && log.actorId) {
        const count = await AuditLog.countDocuments({
            type: "audit",
            action: "FILE_DOWNLOAD",
            actorId: log.actorId,
            createdAt: {
                $gte: new Date(now - MINUTE)
            }
        });

        if (count >= 20) {
            await createAlert(
                log,
                "BULK_DOWNLOAD",
                "medium",
                "Unusually frequent file downloads detected"
            );
        }
    }
};
