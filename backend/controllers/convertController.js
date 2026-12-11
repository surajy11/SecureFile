import path from "path";

import { recordAudit } from "../services/auditService.js";
import {
    ConversionError,
    convertDocument,
    isConverterAvailable
} from "../services/convertService.js";

// Allowed input types per conversion, checked by extension AND file header
const MODES = {
    "docx-to-pdf": {
        extensions: ["docx", "doc", "odt", "rtf"],
        outputExt: "pdf",
        outputType: "application/pdf"
    },
    "pdf-to-docx": {
        extensions: ["pdf"],
        outputExt: "docx",
        outputType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    }
};

const startsWith = (buffer, bytes) =>
    bytes.every((value, i) => buffer[i] === value);

const headerMatches = (buffer, ext) => {
    if (ext === "docx" || ext === "odt") {
        return startsWith(buffer, [0x50, 0x4b, 0x03, 0x04]); // PK zip
    }

    if (ext === "doc") {
        return startsWith(buffer, [0xd0, 0xcf, 0x11, 0xe0]); // OLE2
    }

    if (ext === "rtf") {
        return startsWith(buffer, [0x7b, 0x5c, 0x72, 0x74, 0x66]); // {\rtf
    }

    if (ext === "pdf") {
        return startsWith(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    }

    return false;
};

export const converterStatus = async (req, res) => {
    res.json({
        available: await isConverterAvailable()
    });
};

export const convertFile = (mode) => async (req, res) => {
    const config = MODES[mode];

    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Please select a file"
            });
        }

        const parsed = path.parse(req.file.originalname);
        const ext = parsed.ext.replace(".", "").toLowerCase();

        if (!config.extensions.includes(ext)) {
            return res.status(400).json({
                message: `This conversion accepts: ${config.extensions
                    .map((e) => "." + e)
                    .join(", ")}`
            });
        }

        if (!headerMatches(req.file.buffer, ext)) {
            return res.status(400).json({
                message: "The file content does not match its extension"
            });
        }

        const output = await convertDocument({
            buffer: req.file.buffer,
            inputExt: ext,
            mode
        });

        // Keep only safe characters in the download name
        const baseName =
            parsed.name.replace(/[^\w.\- ]+/g, "_").slice(0, 100) ||
            "document";

        const outputName = `${baseName}.${config.outputExt}`;

        await recordAudit(req, {
            action: "FILE_CONVERT",
            message: "User converted a document",
            metadata: {
                conversion: mode,
                inputName: req.file.originalname,
                inputSize: req.file.size,
                outputSize: output.length
            }
        });

        res.setHeader("Content-Type", config.outputType);
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${outputName}"; filename*=UTF-8''${encodeURIComponent(outputName)}`
        );
        res.setHeader("X-Content-Type-Options", "nosniff");

        res.send(output);

    } catch (error) {
        const status =
            error instanceof ConversionError ? error.status : 500;

        await recordAudit(req, {
            action: "FILE_CONVERT",
            success: false,
            message: "Document conversion failed",
            metadata: {
                conversion: mode,
                reason: error.message
            }
        });

        if (status === 500) {
            console.error("Convert error:", error.message);
        }

        res.status(status).json({
            message:
                status === 500
                    ? "Conversion failed"
                    : error.message
        });
    }
};
