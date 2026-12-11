
import mongoose from "mongoose";

const fileShareSchema = new mongoose.Schema(
    {
        fileId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "File",
            required: true
        },

        ownerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        recipientId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        permission: {
            type: String,
            enum: ["view_only", "view_download"],
            required: true
        },

        isActive: {
            type: Boolean,
            default: true
        },

        // Optional share controls
        expiresAt: {
            type: Date,
            default: null
        },

        maxDownloads: {
            type: Number,
            default: null,
            min: 1
        },

        downloadCount: {
            type: Number,
            default: 0
        },

        hasPassword: {
            type: Boolean,
            default: false
        },

        // bcrypt hash, never returned unless explicitly selected
        passwordHash: {
            type: String,
            default: null,
            select: false
        }
    },
    {
        timestamps: true
    }
);

// One share record per file-recipient pair
fileShareSchema.index(
    { fileId: 1, recipientId: 1 },
    { unique: true }
);

const FileShare = mongoose.model("FileShare", fileShareSchema);

export default FileShare;
