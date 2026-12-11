
import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: ["audit", "alert"],
            default: "audit",
            required: true
        },

        action: {
            type: String,
            required: true
        },

        actorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        resourceId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        ip: {
            type: String,
            default: "unknown"
        },

        userAgent: {
            type: String,
            default: "unknown"
        },

        success: {
            type: Boolean,
            default: true
        },

        severity: {
            type: String,
            enum: ["info", "medium", "high", "critical"],
            default: "info"
        },

        message: {
            type: String,
            required: true
        },

        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        }
    },
    {
        timestamps: true
    }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ action: 1, ip: 1, createdAt: -1 });
auditLogSchema.index({ type: 1, severity: 1, createdAt: -1 });

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;
