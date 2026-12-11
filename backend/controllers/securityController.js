
import AuditLog from "../models/AuditLog.js";

// GET RECENT AUDIT LOGS
export const getAuditLogs = async (req, res) => {
    try {
        const logs = await AuditLog.find({
            type: "audit"
        })
        .populate("actorId", "name email")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

        res.status(200).json({
            count: logs.length,
            logs
        });

    } catch (error) {
        console.error("Audit logs error:", error);

        res.status(500).json({
            message: "Could not retrieve audit logs"
        });
    }
};

// GET SECURITY ALERTS
export const getSecurityAlerts = async (req, res) => {
    try {
        const alerts = await AuditLog.find({
            type: "alert"
        })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

        res.status(200).json({
            count: alerts.length,
            alerts
        });

    } catch (error) {
        console.error("Security alerts error:", error);

        res.status(500).json({
            message: "Could not retrieve security alerts"
        });
    }
};

// SECURITY DASHBOARD SUMMARY
export const getSecuritySummary = async (req, res) => {
    try {
        const [
            totalEvents,
            successfulLogins,
            failedLogins,
            totalUploads,
            totalDownloads,
            totalAlerts,
            highAlerts
        ] = await Promise.all([
            AuditLog.countDocuments({ type: "audit" }),

            AuditLog.countDocuments({
                type: "audit",
                action: "LOGIN_SUCCESS"
            }),

            AuditLog.countDocuments({
                type: "audit",
                action: "LOGIN_FAILURE"
            }),

            AuditLog.countDocuments({
                type: "audit",
                action: "FILE_UPLOAD"
            }),

            AuditLog.countDocuments({
                type: "audit",
                action: {
                    $in: ["FILE_DOWNLOAD", "SHARED_FILE_DOWNLOAD"]
                }
            }),

            AuditLog.countDocuments({ type: "alert" }),

            AuditLog.countDocuments({
                type: "alert",
                severity: {
                    $in: ["high", "critical"]
                }
            })
        ]);

        res.status(200).json({
            summary: {
                totalEvents,
                successfulLogins,
                failedLogins,
                totalUploads,
                totalDownloads,
                totalAlerts,
                highAlerts
            }
        });

    } catch (error) {
        console.error("Security summary error:", error);

        res.status(500).json({
            message: "Could not retrieve security summary"
        });
    }
};
