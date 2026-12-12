import { spawn } from "child_process";
import { existsSync } from "fs";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { pathToFileURL } from "url";

/*
 * Document conversion through LibreOffice running in headless mode.
 * Needs LibreOffice installed on the machine that runs this backend.
 * Set SOFFICE_PATH in .env if it is installed somewhere unusual.
 *
 * Safety measures:
 *  - no shell: arguments are passed as an array
 *  - every job gets its own temp folder and its own LibreOffice profile
 *  - jobs time out after 60 seconds and the whole process tree is killed
 *  - at most 2 conversions run at once, extra requests wait in a short queue
 *  - temp files are always deleted
 */

const CONVERT_TIMEOUT_MS = 60 * 1000;
const MAX_PARALLEL = 2;
const MAX_QUEUE = 10;

export class ConversionError extends Error {
    constructor(message, status = 500) {
        super(message);
        this.status = status;
    }
}

const candidatePaths = () => [
    process.env.SOFFICE_PATH,
    "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
    "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
    "/usr/bin/soffice",
    "/usr/local/bin/soffice",
    "/Applications/LibreOffice.app/Contents/MacOS/soffice",
    "soffice"
].filter(Boolean);

const killTree = (child) => {
    if (process.platform === "win32") {
        spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
            windowsHide: true
        });
    } else {
        child.kill("SIGKILL");
    }
};

const run = (command, args, timeoutMs) =>
    new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            windowsHide: true,
            stdio: ["ignore", "ignore", "ignore"]
        });

        const timer = setTimeout(() => {
            killTree(child);
            reject(new ConversionError("Conversion timed out", 504));
        }, timeoutMs);

        child.on("error", (error) => {
            clearTimeout(timer);
            reject(error);
        });

        child.on("close", (code) => {
            clearTimeout(timer);

            if (code === 0) resolve();
            else reject(new Error(`Converter exited with code ${code}`));
        });
    });

let sofficeLookup = null;

const findSoffice = () => {
    if (sofficeLookup) return sofficeLookup;

    sofficeLookup = (async () => {
        for (const candidate of candidatePaths()) {
            // Absolute paths must exist; bare "soffice" is looked up on PATH
            if (path.isAbsolute(candidate) && !existsSync(candidate)) continue;

            try {
                await run(candidate, ["--version"], 30 * 1000);
                return candidate;
            } catch {
                /* try the next candidate */
            }
        }

        return null;
    })();

    // Do not cache a negative result forever: retry on the next request
    sofficeLookup.then((found) => {
        if (!found) sofficeLookup = null;
    });

    return sofficeLookup;
};

export const isConverterAvailable = async () =>
    Boolean(await findSoffice());

// Simple concurrency limiter
let active = 0;
const waiting = [];

const acquire = () =>
    new Promise((resolve, reject) => {
        if (active < MAX_PARALLEL) {
            active += 1;
            resolve();
        } else if (waiting.length >= MAX_QUEUE) {
            reject(
                new ConversionError(
                    "The converter is busy. Please try again in a moment.",
                    503
                )
            );
        } else {
            waiting.push(resolve);
        }
    });

const release = () => {
    const next = waiting.shift();

    if (next) next();
    else active -= 1;
};

/*
 * mode "docx-to-pdf": inputExt is docx, doc, odt or rtf
 * mode "pdf-to-docx": inputExt is pdf
 */
export const convertDocument = async ({ buffer, inputExt, mode }) => {
    const soffice = await findSoffice();

    if (!soffice) {
        throw new ConversionError(
            "The document converter (LibreOffice) is not installed on the server",
            503
        );
    }

    await acquire();

    const workDir = await fs.mkdtemp(
        path.join(os.tmpdir(), "securefile-convert-")
    );

    try {
        const inputPath = path.join(workDir, `input.${inputExt}`);
        const outDir = path.join(workDir, "out");
        const profileDir = path.join(workDir, "profile");

        await fs.mkdir(outDir);
        await fs.writeFile(inputPath, buffer);

        const args = [
            "--headless",
            "--norestore",
            "--nolockcheck",
            "--nodefault",
            "--nofirststartwizard",
            `-env:UserInstallation=${pathToFileURL(profileDir).href}`
        ];

        if (mode === "pdf-to-docx") {
            args.push(
                "--infilter=writer_pdf_import",
                "--convert-to",
                "docx:MS Word 2007 XML"
            );
        } else {
            args.push("--convert-to", "pdf:writer_pdf_Export");
        }

        args.push("--outdir", outDir, inputPath);

        await run(soffice, args, CONVERT_TIMEOUT_MS);

        const outputName =
            mode === "pdf-to-docx" ? "input.docx" : "input.pdf";

        try {
            return await fs.readFile(path.join(outDir, outputName));
        } catch {
            throw new ConversionError(
                "The file could not be converted. It may be damaged or protected.",
                422
            );
        }
    } catch (error) {
        if (error instanceof ConversionError) throw error;

        throw new ConversionError("Conversion failed", 500);
    } finally {
        release();

        await fs
            .rm(workDir, { recursive: true, force: true })
            .catch(() => {});
    }
};
