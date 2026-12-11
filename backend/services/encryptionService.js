import crypto from "crypto";

const getEncryptionKey = () => {
    const secret = process.env.AES_SECRET;

    if (!secret || !/^[a-fA-F0-9]{64}$/.test(secret)) {
        throw new Error("AES_SECRET must be a 64-character hexadecimal key");
    }

    return Buffer.from(secret, "hex");
};

export const encryptFile = (buffer) => {
    const iv = crypto.randomBytes(12);

    const cipher = crypto.createCipheriv(
        "aes-256-gcm",
        getEncryptionKey(),
        iv
    );

    const encrypted = Buffer.concat([
        cipher.update(buffer),
        cipher.final()
    ]);

    const authTag = cipher.getAuthTag();

    return {
        encrypted,
        iv: iv.toString("hex"),
        authTag: authTag.toString("hex")
    };
};

export const decryptFile = (encrypted, iv, authTag) => {
    const decipher = crypto.createDecipheriv(
        "aes-256-gcm",
        getEncryptionKey(),
        Buffer.from(iv, "hex")
    );

    decipher.setAuthTag(Buffer.from(authTag, "hex"));

    return Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
    ]);
};