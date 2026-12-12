
import express from "express";

import {
    uploadFile,
    getMyFiles,
    downloadFile,
    deleteFile
} from "../controllers/fileController.js";

import {
    shareFile,
    getSharedWithMe,
    getMyShares,
    downloadSharedFile,
    revokeFileAccess
} from "../controllers/shareController.js";

import { protect } from "../middleware/authMiddleware.js";
import { upload } from "../middleware/uploadMiddleware.js";

const router = express.Router();

// All file and sharing routes require login
router.use(protect);

// FILE MANAGEMENT
router.post("/upload", upload.single("file"), uploadFile);
router.get("/", getMyFiles);

// SHARING LISTS
router.get("/shared-with-me", getSharedWithMe);
router.get("/shared-by-me", getMyShares);

// SHARED FILE DOWNLOAD
router.get("/shared/:shareId/download", downloadSharedFile);

// SHARE A FILE
router.post("/:id/share", shareFile);

// REVOKE ACCESS
router.delete("/:id/share/:shareId", revokeFileAccess);

// ORIGINAL FILE DOWNLOAD AND DELETE
router.get("/:id/download", downloadFile);
router.delete("/:id", deleteFile);

export default router;
