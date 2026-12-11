
import { recordAudit } from "../services/auditService.js";

import File from "../models/File.js";
import FileShare from "../models/FileShare.js";

import {
    saveEncryptedFile,
    readDecryptedFile,
    deleteStoredFile
} from "../services/fileService.js";

// UPLOAD FILE
export const uploadFile = async (req, res) => {
    let savedFile = null;

    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Please select a file"
            });
        }

        savedFile = await saveEncryptedFile(req.file.buffer);

        const file = await File.create({
            originalName: req.file.originalname,
            storageKey: savedFile.storageKey,
            ownerId: req.user.id,
            mimeType: req.file.mimetype,
            size: req.file.size,
            iv: savedFile.iv,
            authTag: savedFile.authTag
        });

        // AUDIT LOG
        await recordAudit(req, {
            action: "FILE_UPLOAD",
            resourceId: file._id,
            message: "User uploaded and encrypted a file",
            metadata: {
                fileName: file.originalName,
                fileSize: file.size
            }
        });

        res.status(201).json({
            message: "File uploaded and encrypted successfully",
            file: {
                id: file._id,
                name: file.originalName,
                size: file.size,
                mimeType: file.mimeType,
                uploadedAt: file.createdAt
            }
        });

    } catch (error) {
        if (savedFile) {
            await deleteStoredFile(savedFile.storageKey).catch(() => {});
        }

        console.error("Upload error:", error.message);

        res.status(500).json({
            message: "File upload failed"
        });
    }
};


// GET MY FILES
export const getMyFiles = async (req, res) => {
    try {
        const files = await File.find({
            ownerId: req.user.id
        })
        .select("-iv -authTag -storageKey")
        .sort({ createdAt: -1 });

        // AUDIT LOG
        await recordAudit(req, {
            action: "FILE_LIST",
            message: "User viewed their file list"
        });

        res.status(200).json({
            count: files.length,
            files: files.map(file => ({
                id: file._id,
                name: file.originalName,
                size: file.size,
                mimeType: file.mimeType,
                uploadedAt: file.createdAt
            }))
        });

    } catch (error) {
        console.error("Get files error:", error.message);

        res.status(500).json({
            message: "Could not retrieve files"
        });
    }
};


// DOWNLOAD FILE
export const downloadFile = async (req, res) => {
    try {
        const file = await File.findOne({
            _id: req.params.id,
            ownerId: req.user.id
        });

        if (!file) {

            // AUDIT LOG: UNAUTHORIZED ACCESS
            await recordAudit(req, {
                action: "ACCESS_DENIED",
                success: false,
                message: "User attempted to access a file they do not own",
                metadata: {
                    requestedFileId: req.params.id
                }
            });

            return res.status(404).json({
                message: "File not found or access denied"
            });
        }

        const decryptedBuffer = await readDecryptedFile(
            file.storageKey,
            file.iv,
            file.authTag
        );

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

        // AUDIT LOG
        await recordAudit(req, {
            action: "FILE_DOWNLOAD",
            resourceId: file._id,
            message: "User downloaded their own file",
            metadata: {
                fileName: file.originalName
            }
        });

        res.send(decryptedBuffer);

    } catch (error) {
        console.error("Download error:", error.message);

        res.status(500).json({
            message: "File download failed"
        });
    }
};


// DELETE FILE
export const deleteFile = async (req, res) => {
    try {
        const file = await File.findOne({
            _id: req.params.id,
            ownerId: req.user.id
        });

        if (!file) {

            // AUDIT LOG: UNAUTHORIZED ACCESS
            await recordAudit(req, {
                action: "ACCESS_DENIED",
                success: false,
                message: "User attempted to delete a file they do not own",
                metadata: {
                    requestedFileId: req.params.id
                }
            });

            return res.status(404).json({
                message: "File not found or access denied"
            });
        }

        // Delete encrypted file from storage first
        await deleteStoredFile(file.storageKey);

        // Delete all sharing records for this file
        await FileShare.deleteMany({
            fileId: file._id
        });

        // Delete metadata with ownership verification
        await File.deleteOne({
            _id: file._id,
            ownerId: req.user.id
        });

        // AUDIT LOG
        await recordAudit(req, {
            action: "FILE_DELETE",
            resourceId: file._id,
            message: "User deleted their file",
            metadata: {
                fileName: file.originalName
            }
        });

        res.status(200).json({
            message: "File deleted successfully"
        });

    } catch (error) {
        console.error("Delete error:", error.message);

        res.status(500).json({
            message: "File deletion failed"
        });
    }
};
