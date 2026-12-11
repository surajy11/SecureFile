import { useEffect, useRef, useState } from "react";
import {
    FileReceiver,
    canStreamToDisk,
    formatBytes,
    formatSpeed
} from "../services/p2p";
import { CheckIcon, DownloadIcon, FileIcon } from "./Icons";

export default function ReceivePanel({ initialCode = "" }) {
    const receiverRef = useRef(null);

    const [code, setCode] = useState(initialCode.toUpperCase());
    const [phase, setPhase] = useState("idle"); // idle | connecting | connected | error
    const [status, setStatus] = useState("");
    const [files, setFiles] = useState([]);
    const [progress, setProgress] = useState({});
    const [saved, setSaved] = useState([]);
    const [hashes, setHashes] = useState({});
    const [activeIndex, setActiveIndex] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => () => receiverRef.current?.close(), []);

    const reset = () => {
        receiverRef.current?.close();
        receiverRef.current = null;

        setPhase("idle");
        setStatus("");
        setFiles([]);
        setProgress({});
        setSaved([]);
        setHashes({});
        setActiveIndex(null);
        setError("");
    };

    const connect = async (e) => {
        e.preventDefault();

        if (code.length !== 6) {
            setError("Enter the 6 character code");
            return;
        }

        setError("");
        setPhase("connecting");
        setStatus("Contacting the sender...");

        const receiver = new FileReceiver(code, {
            onStatus: setStatus,
            onConnected: () => setPhase("connected"),
            onFiles: setFiles,
            onProgress: (p) =>
                setProgress((prev) => ({ ...prev, [p.index]: p })),
            onFileComplete: (index, hash) => {
                setSaved((prev) => [...prev, index]);
                setHashes((prev) => ({ ...prev, [index]: hash }));
                setActiveIndex(null);
            },
            onError: (message) => {
                setError(message);
                setPhase("error");
                setActiveIndex(null);
            }
        });

        receiverRef.current = receiver;

        try {
            await receiver.start();
        } catch (err) {
            setError(err.message);
            setPhase("error");
        }
    };

    const save = async (index) => {
        try {
            const started = await receiverRef.current?.save(index);

            if (started) setActiveIndex(index);
        } catch (err) {
            setError(err.message || "Could not start the download");
        }
    };

    const allSaved = files.length > 0 && saved.length === files.length;

    return (
        <div className="panel">
            {(phase === "idle" || phase === "error") && (
                <form onSubmit={connect}>
                    <label className="field-label" htmlFor="code-input">
                        Enter the code from the sender
                    </label>

                    <input
                        id="code-input"
                        className="code-input"
                        value={code}
                        maxLength={6}
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        placeholder="ABC123"
                        onChange={(e) =>
                            setCode(
                                e.target.value
                                    .toUpperCase()
                                    .replace(/[^A-Z0-9]/g, "")
                            )
                        }
                    />

                    <button
                        type="submit"
                        className="btn-primary wide"
                        disabled={code.length !== 6}
                    >
                        Connect
                    </button>
                </form>
            )}

            {phase === "connecting" && (
                <>
                    <p className="status">{status}</p>

                    <button type="button" className="btn-ghost wide" onClick={reset}>
                        Cancel
                    </button>
                </>
            )}

            {phase === "connected" && (
                <>
                    <p className="status">Connected directly to the sender.</p>

                    <ul className="file-rows">
                        {files.map((file, index) => {
                            const p = progress[index];
                            const isSaved = saved.includes(index);
                            const pct = isSaved
                                ? 100
                                : p
                                    ? Math.min(100, (p.done / (p.total || 1)) * 100)
                                    : 0;

                            return (
                                <li key={`${file.name}-${index}`}>
                                    <FileIcon className="muted" />

                                    <div className="file-row-main">
                                        <span className="file-row-name">
                                            {file.name}
                                        </span>

                                        <span className="muted small">
                                            {isSaved
                                                ? `Saved · SHA-256 verified (${(hashes[index] || "").slice(0, 12)}...)`
                                                : activeIndex === index && p
                                                    ? `${Math.round(pct)}% · ${formatSpeed(p.speed)}`
                                                    : formatBytes(file.size)}
                                        </span>

                                        {(activeIndex === index || isSaved) && (
                                            <div className="bar">
                                                <div style={{ width: `${pct}%` }} />
                                            </div>
                                        )}
                                    </div>

                                    {isSaved ? (
                                        <CheckIcon className="ok" />
                                    ) : (
                                        <button
                                            type="button"
                                            className="btn-primary small-btn"
                                            disabled={activeIndex !== null}
                                            onClick={() => save(index)}
                                        >
                                            <DownloadIcon width={16} height={16} />
                                            Save
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>

                    {!canStreamToDisk() && (
                        <p className="notice">
                            This browser keeps the whole file in memory before
                            saving it. For very large files use Chrome or Edge,
                            which write straight to disk.
                        </p>
                    )}

                    {allSaved ? (
                        <p className="alert ok-alert">All files saved.</p>
                    ) : (
                        <p className="notice">
                            Keep both tabs open until every file is saved.
                        </p>
                    )}

                    <button type="button" className="btn-ghost wide" onClick={reset}>
                        {allSaved ? "Receive more" : "Disconnect"}
                    </button>
                </>
            )}

            {error && <p className="alert" role="alert">{error}</p>}
        </div>
    );
}
