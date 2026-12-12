import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import mongoose from "mongoose";

import { encryptFile, decryptFile } from "./encryptionService.js";

// Encrypted files live in MongoDB (GridFS): Vercel has no permanent disk.
const bucket = () =>
    new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
        bucketName: "secure_storage"
    });

// Files uploaded by the old version are still read from this folder locally
const legacyDirectory = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../secure_storage"
);

export const saveEncryptedFile = async (buffer) => {
    const storageKey = crypto.randomUUID() + ".enc";
    const { encrypted, iv, authTag } = encryptFile(buffer);

    await new Promise((resolve, reject) => {
        const stream = bucket().openUploadStream(storageKey);
        stream.on("error", reject);
        stream.on("finish", resolve);
        stream.end(encrypted);
    });

    return { storageKey, iv, authTag };
};

const readEncrypted = async (storageKey) => {
    const [found] = await bucket().find({ filename: storageKey }).toArray();

    if (!found) return fs.readFile(path.join(legacyDirectory, storageKey));

    const chunks = [];
    for await (const chunk of bucket().openDownloadStream(found._id)) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
};

export const readDecryptedFile = async (storageKey, iv, authTag) =>
    decryptFile(await readEncrypted(storageKey), iv, authTag);

export const deleteStoredFile = async (storageKey) => {
    const found = await bucket().find({ filename: storageKey }).toArray();

    if (found.length) {
        for (const file of found) await bucket().delete(file._id);
        return;
    }

    await fs.unlink(path.join(legacyDirectory, storageKey)).catch((error) => {
        if (!["ENOENT", "EROFS"].includes(error.code)) throw error;
    });
};
