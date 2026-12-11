import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { FileSender, formatBytes, formatSpeed } from "../services/p2p";
import { CheckIcon, CloseIcon, FileIcon, UploadIcon } from "./Icons";

export default function SendPanel() {
    const inputRef = useRef(null);
    const senderRef = useRef(null);

    const [files, setFiles] = useState([]);
    const [agreed, setAgreed] = useState(false);
    const [dragging, setDragging] = useState(false);

    const [phase, setPhase] = useState("select"); // select | waiting | connected | error
    const [code, setCode] = useState("");
    const [status, setStatus] = useState("");
    const [progress, setProgress] = useState({});
    const [completed, setCompleted] = useState([]);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState(false);
    const [qr, setQr] = useState("");

    useEffect(() => () => senderRef.current?.close(), []);

    const addFiles = (list) => {
        setFiles((prev) => [...prev, ...Array.from(list)]);
    };

    const removeFile = (index) => {
        setFiles((prev) => prev.filter((_, i) => i !== index));
    };

    const totalSize = files.reduce((sum, file) => sum + file.size, 0);
    const allDone = files.length > 0 && completed.length === files.length;

    const reset = () => {
        senderRef.current?.close();
        senderRef.current = null;

        setPhase("select");
        setCode("");
        setQr("");
        setStatus("");
        setProgress({});
        setCompleted([]);
        setError("");
    };

    const start = async () => {
        setError("");

        const sender = new FileSender(files, {
            onCode: (value) => {
                setCode(value);
                setStatus("Waiting for the receiver to join...");
                setPhase("waiting");
            },
            onStatus: setStatus,
            onConnected: () => {
                setStatus("Connected directly to the receiver.");
                setPhase("connected");
            },
            onProgress: (p) =>
                setProgress((prev) => ({ ...prev, [p.index]: p })),
            onFileComplete: (index) =>
                setCompleted((prev) =>
                    prev.includes(index) ? prev : [...prev, index]
                ),
            onError: (message) => {
                setError(message);
                setPhase("error");
            }
        });

        senderRef.current = sender;

        try {
            await sender.start();
        } catch (err) {
            setError(err.message);
            setPhase("error");
        }
    };

    const shareLink = `${window.location.origin}/?code=${code}`;

    // The QR opens this exact address, so it only works for other devices
    // when SecureFile was opened using the server's LAN address.
    const isLocalhost = ["localhost", "127.0.0.1", "[::1]"].includes(
        window.location.hostname
    );

    useEffect(() => {
        if (!code) return;

        let cancelled = false;

        QRCode.toDataURL(`${window.location.origin}/?code=${code}`, {
            width: 176,
            margin: 1,
            errorCorrectionLevel: "M"
        })
            .then((url) => {
                if (!cancelled) setQr(url);
            })
            .catch(() => {
                if (!cancelled) setQr("");
            });

        return () => {
            cancelled = true;
        };
    }, [code]);

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(shareLink);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            window.prompt("Copy this link", shareLink);
        }
    };

    const fileState = (index, file) => {
        if (completed.includes(index)) return { label: "Delivered", pct: 100 };

        const p = progress[index];

        if (p) {
            const pct = Math.min(100, (p.done / (p.total || 1)) * 100);
            return {
                label: `${Math.round(pct)}% · ${formatSpeed(p.speed)}`,
                pct
            };
        }

        return {
            label: phase === "connected"
                ? "Waiting for the receiver to accept"
                : formatBytes(file.size),
            pct: 0
        };
    };

    const started = phase !== "select";

    return (
        <div className="panel">
            {!started && (
                <div
                    className={`dropzone ${dragging ? "dragging" : ""}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => inputRef.current?.click()}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            inputRef.current?.click();
                        }
                    }}
                    onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        addFiles(e.dataTransfer.files);
                    }}
                >
                    <input
                        ref={inputRef}
                        type="file"
                        multiple
                        hidden
                        onChange={(e) => {
                            addFiles(e.target.files);
                            e.target.value = "";
                        }}
                    />

                    <span className="dropzone-icon">
                        <UploadIcon width={28} height={28} />
                    </span>

                    <strong>Drop files here or click to select</strong>

                    <small>
                        No size limit · Encrypted in transit · Never stored on a server
                    </small>
                </div>
            )}

            {files.length > 0 && (
                <ul className="file-rows">
                    {files.map((file, index) => {
                        const state = started
                            ? fileState(index, file)
                            : null;

                        return (
                            <li key={`${file.name}-${index}`}>
                                <FileIcon className="muted" />

                                <div className="file-row-main">
                                    <span className="file-row-name">
                                        {file.name}
                                    </span>

                                    <span className="muted small">
                                        {started
                                            ? state.label
                                            : formatBytes(file.size)}
                                        {started && completed.includes(index) &&
                                            " · checksum verified by receiver"}
                                    </span>

                                    {started && (
                                        <div className="bar">
                                            <div style={{ width: `${state.pct}%` }} />
                                        </div>
                                    )}
                                </div>

                                {!started && (
                                    <button
                                        type="button"
                                        className="icon-btn"
                                        aria-label={`Remove ${file.name}`}
                                        onClick={() => removeFile(index)}
                                    >
                                        <CloseIcon width={16} height={16} />
                                    </button>
                                )}

                                {started && completed.includes(index) && (
                                    <CheckIcon className="ok" />
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            {!started && (
                <>
                    <label className="agree">
                        <input
                            type="checkbox"
                            checked={agreed}
                            onChange={(e) => setAgreed(e.target.checked)}
                        />
                        <span>I have the right to share these files.</span>
                    </label>

                    <button
                        type="button"
                        className="btn-primary wide"
                        disabled={!files.length || !agreed}
                        onClick={start}
                    >
                        Create share code
                        {files.length > 0 && ` · ${formatBytes(totalSize)}`}
                    </button>
                </>
            )}

            {(phase === "waiting" || phase === "connected") && !allDone && (
                <>
                    <div className="code-box">
                        <span className="muted small">
                            Give this code to the receiver
                        </span>

                        <div className="code" aria-label="Share code">
                            {code}
                        </div>

                        {qr && (
                            <img
                                className="qr"
                                src={qr}
                                width={176}
                                height={176}
                                alt={`QR code that opens the receive page with code ${code}`}
                            />
                        )}

                        <span className="muted small">
                            Or scan with the receiver's phone
                        </span>

                        <button
                            type="button"
                            className="btn-ghost"
                            onClick={copyLink}
                        >
                            {copied ? "Link copied" : "Copy link"}
                        </button>

                        {isLocalhost && (
                            <p className="notice">
                                You opened SecureFile as {window.location.hostname}.
                                Other devices cannot reach that address, so
                                open the site using the server's LAN IP
                                (for example https://192.168.x.x:5173) before
                                sharing the QR code or link.
                            </p>
                        )}
                    </div>

                    <p className="status">{status}</p>

                    <p className="notice">
                        Keep both tabs open. Closing either one, or losing the
                        connection, stops the transfer.
                    </p>
                </>
            )}

            {allDone && (
                <p className="alert ok-alert">
                    All files were delivered directly to the receiver.
                </p>
            )}

            {phase === "error" && (
                <p className="alert" role="alert">{error}</p>
            )}

            {started && (
                <button type="button" className="btn-ghost wide" onClick={reset}>
                    {allDone || phase === "error" ? "Send more files" : "Cancel"}
                </button>
            )}
        </div>
    );
}
