
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import File from "../models/File.js";
import User from "../models/User.js";
import FileShare from "../models/FileShare.js";

import { readDecryptedFile } from "../services/fileService.js";
import { recordAudit } from "../services/auditService.js";

const MAX_EXPIRY_HOURS = 24 * 90;
const MAX_DOWNLOAD_LIMIT = 1000;

// Validates the optional expiry / download limit / password fields
const buildShareOptions = async (body, permission) => {
    const options = {
        expiresAt: null,
        maxDownloads: null,
        hasPassword: false,
        passwordHash: null
    };

    const { expiresInHours, maxDownloads, password } = body;

    if (
        expiresInHours !== undefined &&
        expiresInHours !== null &&
        expiresInHours !== ""
    ) {
        const hours = Number(expiresInHours);

        if (!Number.isFinite(hours) || hours < 1 || hours > MAX_EXPIRY_HOURS) {
            return { error: "Expiry must be between 1 hour and 90 days" };
        }

        options.expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
    }

    // Download limit and password only make sense when downloads are allowed
    if (permission === "view_download") {
        if (
            maxDownloads !== undefined &&
            maxDownloads !== null &&
            maxDownloads !== ""
        ) {
            const limit = Number(maxDownloads);

            if (
                !Number.isInteger(limit) ||
                limit < 1 ||
                limit > MAX_DOWNLOAD_LIMIT
            ) {
                return {
                    error: `Download limit must be a whole number from 1 to ${MAX_DOWNLOAD_LIMIT}`
                };
            }

            options.maxDownloads = limit;
        }

        if (password !== undefined && password !== null && password !== "") {
            if (
                typeof password !== "string" ||
                password.length < 4 ||
                password.length > 64
            ) {
                return {
                    error: "Share password must be 4 to 64 characters"
                };
            }

            options.passwordHash = await bcrypt.hash(password, 12);
            options.hasPassword = true;
        }
    }

    return { options };
};

// Revert a claimed download if the file could not be delivered
const releaseDownload = async (shareId) => {
    await FileShare.updateOne(
        { _id: shareId, downloadCount: { $gt: 0 } },
        { $inc: { downloadCount: -1 } }
    ).catch(() => {});
};

const notExpired = () => ({
    $or: [
        { expiresAt: null },
        { expiresAt: { $gt: new Date() } }
    ]
});

// SHARE A FILE
export const shareFile = async (req, res) => {
    try {
        const { email, permission } = req.body;
        const fileId = req.params.id;
        const ownerId = req.user.id;

        if (!mongoose.isValidObjectId(fileId)) {
            return res.status(400).json({
                message: "Invalid file ID"
            });
        }

        if (!email || !["view_only", "view_download"].includes(permission)) {
            return res.status(400).json({
                message: "Valid recipient email and permission are required"
            });
        }

        // Confirm that the logged-in user owns this file
        const file = await File.findOne({
            _id: fileId,
            ownerId
        });

        if (!file) {
            return res.status(404).json({
                message: "File not found or access denied"
            });
        }

        // Find recipient using registered email
        const recipient = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (!recipient) {
            return res.status(404).json({
                message: "Recipient account not found"
            });
        }

        if (recipient._id.toString() === ownerId.toString()) {
            return res.status(400).json({
                message: "You cannot share a file with yourself"
            });
        }

        const { options, error: optionsError } =
            await buildShareOptions(req.body, permission);

        if (optionsError) {
            return res.status(400).json({
                message: optionsError
            });
        }

        // Create new share or reactivate/update existing share
        const share = await FileShare.findOneAndUpdate(
            {
                fileId: file._id,
                recipientId: recipient._id
            },
            {
                $set: {
                    ownerId,
                    permission,
                    isActive: true,
                    downloadCount: 0,
                    ...options
                }
            },
            {
                new: true,
                upsert: true,
                runValidators: true,
                setDefaultsOnInsert: true
            }
        );

        // AUDIT LOG: FILE SHARE
        await recordAudit(req, {
            action: "FILE_SHARE",
            resourceId: file._id,
            message: "Owner shared a file with another student",
            metadata: {
                recipientEmail: recipient.email,
                permission: share.permission,
                expiresAt: share.expiresAt,
                maxDownloads: share.maxDownloads,
                passwordProtected: share.hasPassword
            }
        });

        res.status(201).json({
            message: "File shared successfully",
            share: {
                id: share._id,
                fileId: file._id,
                recipient: recipient.email,
                permission: share.permission,
                expiresAt: share.expiresAt,
                maxDownloads: share.maxDownloads,
                hasPassword: share.hasPassword
            }
        });

    } catch (error) {
        console.error("Share file error:", error);

        res.status(500).json({
            message: "Could not share file"
        });
    }
};


// GET FILES SHARED WITH LOGGED-IN USER
export const getSharedWithMe = async (req, res) => {
    try {
        const shares = await FileShare.find({
            recipientId: req.user.id,
            isActive: true,
            ...notExpired()
        })
        .populate({
            path: "fileId",
            select: "originalName size mimeType createdAt ownerId",
            populate: {
                path: "ownerId",
                select: "name email"
            }
        })
        .sort({ createdAt: -1 });

        const sharedFiles = shares
            .filter(share => share.fileId && share.fileId.ownerId)
            .map(share => ({
                shareId: share._id,
                fileId: share.fileId._id,
                name: share.fileId.originalName,
                size: share.fileId.size,
                mimeType: share.fileId.mimeType,
                permission: share.permission,
                sharedAt: share.createdAt,
                expiresAt: share.expiresAt,
                hasPassword: share.hasPassword,
                downloadsLeft: share.maxDownloads
                    ? Math.max(0, share.maxDownloads - share.downloadCount)
                    : null,
                owner: {
                    name: share.fileId.ownerId.name,
                    email: share.fileId.ownerId.email
                }
            }));

        res.status(200).json({
            count: sharedFiles.length,
            files: sharedFiles
        });

    } catch (error) {
        console.error("Shared files error:", error);

        res.status(500).json({
            message: "Could not retrieve shared files"
        });
    }
};


// DOWNLOAD A FILE SHARED WITH THE LOGGED-IN USER
export const downloadSharedFile = async (req, res) => {
    let claimedShareId = null;

    try {
        if (!mongoose.isValidObjectId(req.params.shareId)) {
            return res.status(400).json({
                message: "Invalid share ID"
            });
        }

        const share = await FileShare.findOne({
            _id: req.params.shareId,
            recipientId: req.user.id,
            permission: "view_download",
            isActive: true
        }).select("+passwordHash");

        if (!share) {
            // AUDIT LOG: UNAUTHORIZED ACCESS
            await recordAudit(req, {
                action: "ACCESS_DENIED",
                success: false,
                message: "User attempted an unauthorized shared-file download",
                metadata: {
                    shareId: req.params.shareId
                }
            });

            return res.status(404).json({
                message: "Shared file not found or download not permitted"
            });
        }

        // EXPIRY CHECK
        if (share.expiresAt && share.expiresAt <= new Date()) {
            await recordAudit(req, {
                action: "SHARE_UNAVAILABLE",
                success: false,
                resourceId: share.fileId,
                message: "Recipient tried to use an expired share",
                metadata: { shareId: share._id, reason: "expired" }
            });

            return res.status(410).json({
                message: "This share has expired"
            });
        }

        // PASSWORD CHECK (sent in the x-share-password header)
        if (share.hasPassword) {
            const supplied = req.get("x-share-password") || "";

            if (!supplied) {
                return res.status(401).json({
                    message: "This file is password protected",
                    passwordRequired: true
                });
            }

            const passwordOk = await bcrypt.compare(
                supplied,
                share.passwordHash || ""
            );

            if (!passwordOk) {
                // Wrong passwords count towards anomaly detection
                await recordAudit(req, {
                    action: "ACCESS_DENIED",
                    success: false,
                    resourceId: share.fileId,
                    message: "Incorrect password for a protected shared file",
                    metadata: { shareId: share._id }
                });

                return res.status(401).json({
                    message: "Incorrect share password",
                    passwordRequired: true
                });
            }
        }

        // DOWNLOAD LIMIT (atomic, so parallel requests cannot exceed it)
        const claimed = await FileShare.findOneAndUpdate(
            {
                _id: share._id,
                isActive: true,
                $or: [
                    { maxDownloads: null },
                    { $expr: { $lt: ["$downloadCount", "$maxDownloads"] } }
                ]
            },
            { $inc: { downloadCount: 1 } },
            { new: true }
        );

        if (!claimed) {
            await recordAudit(req, {
                action: "SHARE_UNAVAILABLE",
                success: false,
                resourceId: share.fileId,
                message: "Recipient reached the download limit of a share",
                metadata: { shareId: share._id, reason: "download_limit" }
            });

            return res.status(403).json({
                message: "Download limit reached for this share"
            });
        }

        claimedShareId = claimed._id;

        // Confirm file still exists and belongs to the recorded owner
        const file = await File.findOne({
            _id: share.fileId,
            ownerId: share.ownerId
        });

        if (!file) {
            await releaseDownload(claimedShareId);

            return res.status(404).json({
                message: "Shared file is no longer available"
            });
        }

        const decryptedBuffer = await readDecryptedFile(
            file.storageKey,
            file.iv,
            file.authTag
        );

        // AUDIT LOG: SUCCESSFUL SHARED DOWNLOAD
        await recordAudit(req, {
            action: "SHARED_FILE_DOWNLOAD",
            resourceId: file._id,
            message: "Recipient downloaded a shared file",
            metadata: {
                shareId: share._id,
                downloadsUsed: claimed.downloadCount,
                downloadLimit: claimed.maxDownloads
            }
        });

        const safeName = file.originalName.replace(
            /[\r\n"\\]/g,
            "_"
        );

        res.setHeader("Content-Type", file.mimeType);
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${safeName}"`
        );
        res.setHeader("X-Content-Type-Options", "nosniff");

        res.send(decryptedBuffer);

    } catch (error) {
        if (claimedShareId) {
            await releaseDownload(claimedShareId);
        }

        console.error("Shared download error:", error);

        res.status(500).json({
            message: "Shared file download failed"
        });
    }
};


// REVOKE ACCESS TO A FILE
export const revokeFileAccess = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.shareId)) {
            return res.status(400).json({
                message: "Invalid share ID"
            });
        }

        const share = await FileShare.findOneAndUpdate(
            {
                _id: req.params.shareId,
                ownerId: req.user.id,
                isActive: true
            },
            {
                $set: {
                    isActive: false
                }
            },
            {
                new: true
            }
        );

        if (!share) {
            return res.status(404).json({
                message: "Share not found or access already revoked"
            });
        }

        // AUDIT LOG: SHARE REVOKED
        await recordAudit(req, {
            action: "SHARE_REVOKED",
            resourceId: share.fileId,
            message: "Owner revoked shared-file access",
            metadata: {
                shareId: share._id
            }
        });

        res.status(200).json({
            message: "File access revoked successfully"
        });

    } catch (error) {
        console.error("Revoke access error:", error);

        res.status(500).json({
            message: "Could not revoke file access"
        });
    }
};


// GET FILES SHARED BY LOGGED-IN USER
export const getMyShares = async (req, res) => {
    try {
        const shares = await FileShare.find({
            ownerId: req.user.id
        })
        .populate("fileId", "originalName")
        .populate("recipientId", "name email")
        .sort({ createdAt: -1 });

        const result = shares
            .filter(share => share.fileId && share.recipientId)
            .map(share => ({
                id: share._id,
                fileId: share.fileId._id,
                fileName: share.fileId.originalName,
                recipientName: share.recipientId.name,
                recipientEmail: share.recipientId.email,
                permission: share.permission,
                isActive: share.isActive,
                sharedAt: share.createdAt,
                expiresAt: share.expiresAt,
                isExpired: Boolean(
                    share.expiresAt && share.expiresAt <= new Date()
                ),
                maxDownloads: share.maxDownloads,
                downloadCount: share.downloadCount,
                hasPassword: share.hasPassword
            }));

        res.status(200).json({
            count: result.length,
            shares: result
        });

    } catch (error) {
        console.error("My shares error:", error);

        res.status(500).json({
            message: "Could not retrieve your shares"
        });
    }
};
