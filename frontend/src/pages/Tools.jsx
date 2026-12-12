import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { formatBytes } from "../services/p2p";
import { CloseIcon, FileIcon } from "../components/Icons";

/* ---------------------------- helpers ---------------------------- */

const saveBlob = (blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 10000);
};

const baseName = (name) => name.replace(/\.[^.]+$/, "");

// pdf-lib is only downloaded when someone actually uses a PDF tool
const loadPdfLib = () => import("pdf-lib");

const friendlyPdfError = (err, fileName) =>
    new Error(
        `Could not read "${fileName}". Password-protected or damaged PDFs are not supported.` +
        (err?.message ? "" : "")
    );

// "1-3, 5, 8-" -> zero based page indexes
function parseRanges(input, total) {
    const pages = [];

    for (const part of input.split(",").map((p) => p.trim()).filter(Boolean)) {
        const range = part.match(/^(\d+)?\s*-\s*(\d+)?$/);

        if (range && (range[1] || range[2])) {
            const start = range[1] ? Number(range[1]) : 1;
            const end = range[2] ? Number(range[2]) : total;

            if (start < 1 || end > total || start > end) {
                throw new Error(`"${part}" is outside pages 1 to ${total}`);
            }

            for (let i = start; i <= end; i++) pages.push(i - 1);
        } else if (/^\d+$/.test(part)) {
            const page = Number(part);

            if (page < 1 || page > total) {
                throw new Error(`Page ${page} does not exist (1 to ${total})`);
            }

            pages.push(page - 1);
        } else {
            throw new Error(`Cannot understand "${part}". Try 1-3, 5`);
        }
    }

    if (!pages.length) throw new Error("Enter at least one page");

    return pages;
}

async function readErrorMessage(err, fallback) {
    const data = err.response?.data;

    // Blob responses hide the JSON message inside the blob
    if (data instanceof Blob) {
        try {
            return JSON.parse(await data.text()).message || fallback;
        } catch {
            return fallback;
        }
    }

    return data?.message || fallback;
}

/* ------------------------- shared pieces ------------------------- */

function OrderedFiles({ files, onMove, onRemove }) {
    if (!files.length) return null;

    return (
        <ul className="file-rows">
            {files.map((file, index) => (
                <li key={`${file.name}-${index}`}>
                    <FileIcon className="muted" />

                    <div className="file-row-main">
                        <span className="file-row-name">{file.name}</span>
                        <span className="muted small">
                            {index + 1}. {formatBytes(file.size)}
                        </span>
                    </div>

                    <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${file.name} up`}
                        disabled={index === 0}
                        onClick={() => onMove(index, -1)}
                    >
                        ↑
                    </button>

                    <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${file.name} down`}
                        disabled={index === files.length - 1}
                        onClick={() => onMove(index, 1)}
                    >
                        ↓
                    </button>

                    <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => onRemove(index)}
                    >
                        <CloseIcon width={16} height={16} />
                    </button>
                </li>
            ))}
        </ul>
    );
}

function useFileList() {
    const [files, setFiles] = useState([]);

    return {
        files,
        add: (list) => setFiles((prev) => [...prev, ...Array.from(list)]),
        remove: (i) => setFiles((prev) => prev.filter((_, n) => n !== i)),
        move: (i, dir) =>
            setFiles((prev) => {
                const next = [...prev];
                const j = i + dir;

                if (j < 0 || j >= next.length) return prev;

                [next[i], next[j]] = [next[j], next[i]];

                return next;
            }),
        clear: () => setFiles([])
    };
}

function ToolCard({ title, text, badge, children }) {
    return (
        <article className="tool">
            <header>
                <h3>{title}</h3>
                {badge && <span className="tag">{badge}</span>}
            </header>

            <p className="muted">{text}</p>

            {children}
        </article>
    );
}

function Feedback({ error, message }) {
    return (
        <>
            {error && <p className="alert" role="alert">{error}</p>}
            {message && <p className="alert ok-alert">{message}</p>}
        </>
    );
}

/* ------------------- server side: document converter ------------------- */

function ConvertTool({ mode, title, text, accept, outputExt, badge, disabled }) {
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const convert = async () => {
        setError("");
        setMessage("");

        if (!file) {
            setError("Choose a file first");
            return;
        }

        if (file.size > 4 * 1024 * 1024) {
            setError("File is too large (maximum 4 MB)");
            return;
        }

        const formData = new FormData();
        formData.append("file", file);

        try {
            setBusy(true);

            const response = await api.post(`/convert/${mode}`, formData, {
                responseType: "blob",
                timeout: 120000
            });

            saveBlob(response.data, `${baseName(file.name)}.${outputExt}`);
            setMessage("Done. Your converted file was downloaded.");
            setFile(null);
        } catch (err) {
            setError(await readErrorMessage(err, "Conversion failed"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <ToolCard title={title} text={text} badge={badge}>
            <input
                type="file"
                accept={accept}
                disabled={disabled || busy}
                key={message || "picker"}
                onChange={(e) => setFile(e.target.files[0] || null)}
                aria-label={`Choose a file for ${title}`}
            />

            <button
                type="button"
                className="btn-primary"
                disabled={disabled || busy || !file}
                onClick={convert}
            >
                {busy ? "Converting..." : "Convert and download"}
            </button>

            <Feedback error={error} message={message} />
        </ToolCard>
    );
}

/* --------------------- browser side: PDF tools --------------------- */

function MergeTool() {
    const list = useFileList();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const merge = async () => {
        setError("");
        setMessage("");

        try {
            setBusy(true);

            const { PDFDocument } = await loadPdfLib();
            const output = await PDFDocument.create();

            for (const file of list.files) {
                let source;

                try {
                    source = await PDFDocument.load(await file.arrayBuffer());
                } catch (err) {
                    throw friendlyPdfError(err, file.name);
                }

                const pages = await output.copyPages(
                    source,
                    source.getPageIndices()
                );

                pages.forEach((page) => output.addPage(page));
            }

            const bytes = await output.save();

            saveBlob(new Blob([bytes], { type: "application/pdf" }), "merged.pdf");
            setMessage(`Merged ${list.files.length} PDFs into merged.pdf`);
            list.clear();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <ToolCard
            title="Merge PDFs"
            text="Combine several PDF files into one, in the order you choose."
        >
            <input
                type="file"
                accept="application/pdf,.pdf"
                multiple
                key={list.files.length}
                onChange={(e) => list.add(e.target.files)}
                aria-label="Add PDF files to merge"
            />

            <OrderedFiles files={list.files} onMove={list.move} onRemove={list.remove} />

            <button
                type="button"
                className="btn-primary"
                disabled={busy || list.files.length < 2}
                onClick={merge}
            >
                {busy ? "Merging..." : "Merge and download"}
            </button>

            <Feedback error={error} message={message} />
        </ToolCard>
    );
}

function ExtractTool() {
    const [file, setFile] = useState(null);
    const [pageCount, setPageCount] = useState(0);
    const [ranges, setRanges] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const pick = async (selected) => {
        setError("");
        setMessage("");
        setPageCount(0);
        setFile(selected || null);

        if (!selected) return;

        try {
            const { PDFDocument } = await loadPdfLib();
            const doc = await PDFDocument.load(await selected.arrayBuffer());

            setPageCount(doc.getPageCount());
        } catch (err) {
            setFile(null);
            setError(friendlyPdfError(err, selected.name).message);
        }
    };

    const extract = async () => {
        setError("");
        setMessage("");

        try {
            setBusy(true);

            const indexes = parseRanges(ranges, pageCount);
            const { PDFDocument } = await loadPdfLib();

            const source = await PDFDocument.load(await file.arrayBuffer());
            const output = await PDFDocument.create();
            const pages = await output.copyPages(source, indexes);

            pages.forEach((page) => output.addPage(page));

            const bytes = await output.save();

            saveBlob(
                new Blob([bytes], { type: "application/pdf" }),
                `${baseName(file.name)}-pages.pdf`
            );

            setMessage(`Saved ${indexes.length} page(s)`);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <ToolCard
            title="Extract or split pages"
            text="Keep only the pages you need, for example 1-3, 5, 8-"
        >
            <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => pick(e.target.files[0])}
                aria-label="Choose a PDF to extract pages from"
            />

            {pageCount > 0 && (
                <>
                    <p className="muted small">
                        {file.name} has {pageCount} page{pageCount === 1 ? "" : "s"}.
                    </p>

                    <input
                        type="text"
                        value={ranges}
                        placeholder="Pages, e.g. 1-3, 5"
                        onChange={(e) => setRanges(e.target.value)}
                        aria-label="Pages to keep"
                    />
                </>
            )}

            <button
                type="button"
                className="btn-primary"
                disabled={busy || !pageCount || !ranges.trim()}
                onClick={extract}
            >
                {busy ? "Working..." : "Extract and download"}
            </button>

            <Feedback error={error} message={message} />
        </ToolCard>
    );
}

function ImagesTool() {
    const list = useFileList();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const build = async () => {
        setError("");
        setMessage("");

        try {
            setBusy(true);

            const { PDFDocument } = await loadPdfLib();
            const output = await PDFDocument.create();

            for (const file of list.files) {
                const bytes = new Uint8Array(await file.arrayBuffer());

                const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
                const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8;

                if (!isPng && !isJpg) {
                    throw new Error(`"${file.name}" is not a JPG or PNG image`);
                }

                const image = isPng
                    ? await output.embedPng(bytes)
                    : await output.embedJpg(bytes);

                // One page per image, shrunk if it is larger than A4
                const scale = Math.min(
                    1,
                    842 / Math.max(image.width, image.height)
                );

                const width = image.width * scale;
                const height = image.height * scale;

                const page = output.addPage([width, height]);

                page.drawImage(image, { x: 0, y: 0, width, height });
            }

            const bytes = await output.save();

            saveBlob(new Blob([bytes], { type: "application/pdf" }), "images.pdf");
            setMessage(`Created images.pdf with ${list.files.length} page(s)`);
            list.clear();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <ToolCard
            title="Images to PDF"
            text="Turn JPG and PNG images into one PDF, one image per page."
        >
            <input
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                multiple
                key={list.files.length}
                onChange={(e) => list.add(e.target.files)}
                aria-label="Add images"
            />

            <OrderedFiles files={list.files} onMove={list.move} onRemove={list.remove} />

            <button
                type="button"
                className="btn-primary"
                disabled={busy || !list.files.length}
                onClick={build}
            >
                {busy ? "Creating..." : "Create PDF"}
            </button>

            <Feedback error={error} message={message} />
        </ToolCard>
    );
}

/* ------------------------------ page ------------------------------ */

export default function Tools() {
    const { user } = useAuth();

    // null = not checked yet, true / false = server answered
    const [available, setAvailable] = useState(null);

    useEffect(() => {
        if (!user) return;

        api
            .get("/convert/status")
            .then((res) => setAvailable(Boolean(res.data.available)))
            .catch(() => setAvailable(false));
    }, [user]);

    const convertersOff = !user || available === false;

    return (
        <div className="tools-page">
            <header className="section-head">
                <span className="eyebrow">Document tools</span>
                <h2>Convert and edit documents</h2>
                <p className="muted">
                    Convert Word and PDF files on the SecureFile server, or edit
                    PDFs privately inside your browser.
                </p>
            </header>

            <h3 className="tools-heading">Convert documents</h3>

            {!user && (
                <p className="notice">
                    Converters are for signed-in users.{" "}
                    <Link to="/login" className="link">Login</Link> or{" "}
                    <Link to="/register" className="link">create an account</Link>.
                </p>
            )}

            {user && available === false && (
                <p className="alert" role="alert">
                    Word and PDF conversion is not available on this server.
                    The PDF tools below still work in your browser.
                </p>
            )}

            <div className="tool-grid">
                <ConvertTool
                    mode="docx-to-pdf"
                    title="Word to PDF"
                    text="Converts .docx, .doc, .odt and .rtf files to PDF."
                    accept=".docx,.doc,.odt,.rtf"
                    outputExt="pdf"
                    disabled={convertersOff}
                />

                <ConvertTool
                    mode="pdf-to-docx"
                    title="PDF to Word"
                    badge="Beta"
                    text="Best for simple text PDFs. Complex layouts, tables and scanned pages may not convert cleanly."
                    accept=".pdf,application/pdf"
                    outputExt="docx"
                    disabled={convertersOff}
                />
            </div>

            <p className="muted small tools-note">
                Uploaded files are converted in temporary storage and deleted
                straight away. Conversions are recorded in the audit log.
            </p>

            <h3 className="tools-heading">PDF tools in your browser</h3>

            <p className="muted small tools-note">
                These run entirely on your device. Your files are never uploaded.
            </p>

            <div className="tool-grid">
                <MergeTool />
                <ExtractTool />
                <ImagesTool />
            </div>
        </div>
    );
}
