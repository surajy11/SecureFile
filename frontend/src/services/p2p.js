/*
 * Browser-to-browser file transfer over WebRTC (RTCDataChannel).
 *
 * - The SecureFile server only relays tiny signaling messages (/ws).
 * - File bytes go straight from sender to receiver, encrypted by WebRTC DTLS.
 * - Nothing is stored on any server.
 * - Receivers on Chrome/Edge stream straight to disk (no size cap).
 *   Other browsers fall back to buffering in memory.
 */

import { sha256 } from "@noble/hashes/sha2.js";

export const CHUNK_SIZE = 64 * 1024;          // size of each data channel message
const READ_BLOCK = 1024 * 1024;               // bytes read from disk at a time
const HIGH_WATER = 8 * 1024 * 1024;           // pause sending above this buffered amount
const LOW_WATER = 1024 * 1024;                // resume sending below this

const RTC_CONFIG = {
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

const toHex = (bytes) =>
    Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export const canStreamToDisk = () =>
    typeof window !== "undefined" &&
    typeof window.showSaveFilePicker === "function";

export function formatBytes(bytes) {
    if (!bytes) return "0 B";

    const units = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        units.length - 1
    );

    const value = bytes / Math.pow(1024, i);

    return `${value.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

export const formatSpeed = (bytesPerSecond) =>
    `${formatBytes(bytesPerSecond)}/s`;

const openSocket = () =>
    new Promise((resolve, reject) => {
        const protocol =
            window.location.protocol === "https:" ? "wss" : "ws";

        const ws = new WebSocket(
            `${protocol}://${window.location.host}/ws`
        );

        ws.onopen = () => resolve(ws);

        ws.onerror = () =>
            reject(new Error("Could not reach the signaling server"));
    });

function triggerDownload(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ------------------------------------------------------------------ */
/* Shared base: signaling socket + RTCPeerConnection                   */
/* ------------------------------------------------------------------ */

class PeerSession {
    constructor(handlers = {}) {
        this.handlers = handlers;
        this.ws = null;
        this.pc = null;
        this.dc = null;
        this.queue = Promise.resolve();
        this.closed = false;
        this.finished = false;
    }

    emit(name, ...args) {
        this.handlers[name]?.(...args);
    }

    async openSignaling() {
        this.ws = await openSocket();

        // Handle messages strictly one after another so an ICE candidate
        // never overtakes the offer/answer it belongs to.
        this.ws.onmessage = (event) => {
            let msg;

            try {
                msg = JSON.parse(event.data);
            } catch {
                return;
            }

            this.queue = this.queue
                .then(() => this.onSignalMessage(msg))
                .catch((err) =>
                    this.fail(err?.message || "Connection failed")
                );
        };

        this.ws.onclose = () => {
            if (!this.closed && !this.finished && !this.dc) {
                this.fail("Lost connection to the signaling server");
            }
        };
    }

    sendSignal(data) {
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: "signal", data }));
        }
    }

    createPeer() {
        this.pc = new RTCPeerConnection(RTC_CONFIG);

        this.pc.onicecandidate = (event) => {
            if (event.candidate) {
                this.sendSignal({ candidate: event.candidate });
            }
        };

        this.pc.onconnectionstatechange = () => {
            if (this.pc?.connectionState === "failed") {
                this.fail(
                    "Direct connection failed. Both devices must be able " +
                    "to reach each other (same Wi-Fi / LAN works best)."
                );
            }
        };
    }

    async handleSignal(data) {
        if (!this.pc) return;

        if (data.sdp) {
            await this.pc.setRemoteDescription(data.sdp);

            if (data.sdp.type === "offer") {
                const answer = await this.pc.createAnswer();
                await this.pc.setLocalDescription(answer);
                this.sendSignal({ sdp: this.pc.localDescription });
            }
        } else if (data.candidate) {
            try {
                await this.pc.addIceCandidate(data.candidate);
            } catch {
                /* a late candidate after teardown is harmless */
            }
        }
    }

    fail(message) {
        if (this.finished || this.closed) return;

        this.finished = true;
        this.emit("onError", message);
        this.close();
    }

    close() {
        this.closed = true;

        try { this.dc?.close(); } catch { /* ignore */ }
        try { this.pc?.close(); } catch { /* ignore */ }
        try { this.ws?.close(); } catch { /* ignore */ }
    }
}

/* ------------------------------------------------------------------ */
/* Sender                                                              */
/* ------------------------------------------------------------------ */

export class FileSender extends PeerSession {
    constructor(files, handlers) {
        super(handlers);

        this.files = files;
        this.sending = false;
        this.completed = new Set();
    }

    async start() {
        await this.openSignaling();
        this.ws.send(JSON.stringify({ type: "create" }));
    }

    async onSignalMessage(msg) {
        switch (msg.type) {
            case "created":
                this.emit("onCode", msg.code);
                break;
            case "peer-joined":
                await this.beginOffer();
                break;
            case "signal":
                await this.handleSignal(msg.data);
                break;
            case "peer-left":
                // an open direct channel does not need the server any more
                if (this.dc?.readyState === "open") break;
                this.fail("The receiver disconnected.");
                break;
            case "expired":
                this.fail("Share code expired. Please start again.");
                break;
            case "error":
                this.fail(msg.message);
                break;
            default:
                break;
        }
    }

    async beginOffer() {
        this.emit("onStatus", "Receiver found. Opening a direct connection...");

        this.createPeer();

        this.dc = this.pc.createDataChannel("files", { ordered: true });
        this.dc.binaryType = "arraybuffer";
        this.dc.bufferedAmountLowThreshold = LOW_WATER;

        this.dc.onopen = () => {
            this.emit("onConnected");

            this.dc.send(
                JSON.stringify({
                    t: "meta",
                    files: this.files.map((file) => ({
                        name: file.name,
                        size: file.size,
                        type: file.type
                    }))
                })
            );
        };

        this.dc.onmessage = (event) => this.onControl(event.data);
        this.dc.onclose = () => this.fail("The receiver disconnected.");

        const offer = await this.pc.createOffer();
        await this.pc.setLocalDescription(offer);

        this.sendSignal({ sdp: this.pc.localDescription });
    }

    onControl(data) {
        if (typeof data !== "string") return;

        let msg;

        try {
            msg = JSON.parse(data);
        } catch {
            return;
        }

        const validIndex =
            Number.isInteger(msg.index) &&
            msg.index >= 0 &&
            msg.index < this.files.length;

        if (msg.t === "request" && validIndex) {
            this.sendFile(msg.index).catch((err) =>
                this.fail(err?.message || "Transfer failed")
            );
        }

        if (msg.t === "saved" && validIndex) {
            this.completed.add(msg.index);
            this.emit("onFileComplete", msg.index);

            if (this.completed.size === this.files.length) {
                this.finished = true;
            }
        }
    }

    waitForDrain(dc) {
        return new Promise((resolve) => {
            const done = () => {
                dc.removeEventListener("bufferedamountlow", done);
                dc.removeEventListener("close", done);
                resolve();
            };

            dc.addEventListener("bufferedamountlow", done);
            dc.addEventListener("close", done);
        });
    }

    async sendFile(index) {
        const file = this.files[index];
        const dc = this.dc;

        if (!file || this.sending) return;

        this.sending = true;

        dc.send(JSON.stringify({ t: "file-start", index }));

        const startedAt = performance.now();
        const hasher = sha256.create();
        let offset = 0;
        let lastEmit = 0;

        while (offset < file.size) {
            const block = await file
                .slice(offset, offset + READ_BLOCK)
                .arrayBuffer();

            // Running checksum so the receiver can verify the whole file
            hasher.update(new Uint8Array(block));

            for (let i = 0; i < block.byteLength; i += CHUNK_SIZE) {
                if (dc.readyState !== "open") {
                    throw new Error("The receiver disconnected.");
                }

                // Backpressure: never flood the data channel buffer
                if (dc.bufferedAmount > HIGH_WATER) {
                    await this.waitForDrain(dc);
                }

                dc.send(
                    new Uint8Array(
                        block,
                        i,
                        Math.min(CHUNK_SIZE, block.byteLength - i)
                    )
                );
            }

            offset += block.byteLength;

            const now = performance.now();

            if (now - lastEmit > 120) {
                lastEmit = now;

                const delivered = Math.max(0, offset - dc.bufferedAmount);

                this.emit("onProgress", {
                    index,
                    done: delivered,
                    total: file.size,
                    speed: delivered / ((now - startedAt) / 1000)
                });
            }
        }

        dc.send(
            JSON.stringify({
                t: "file-end",
                index,
                sha256: toHex(hasher.digest())
            })
        );

        this.sending = false;
    }
}

/* ------------------------------------------------------------------ */
/* Receiver                                                            */
/* ------------------------------------------------------------------ */

export class FileReceiver extends PeerSession {
    constructor(code, handlers) {
        super(handlers);

        this.code = code.trim().toUpperCase();
        this.files = [];
        this.current = null;
        this.savedCount = 0;
    }

    async start() {
        await this.openSignaling();

        this.ws.send(JSON.stringify({ type: "join", code: this.code }));
    }

    async onSignalMessage(msg) {
        switch (msg.type) {
            case "joined":
                this.emit("onStatus", "Code accepted. Connecting to the sender...");
                this.createPeer();
                this.pc.ondatachannel = (event) =>
                    this.setupChannel(event.channel);
                break;
            case "signal":
                await this.handleSignal(msg.data);
                break;
            case "peer-left":
                if (this.dc?.readyState === "open") break;
                this.fail("The sender closed their tab or lost connection.");
                break;
            case "error":
                this.fail(msg.message);
                break;
            default:
                break;
        }
    }

    setupChannel(dc) {
        this.dc = dc;
        dc.binaryType = "arraybuffer";

        dc.onmessage = (event) => {
            if (typeof event.data === "string") {
                this.onControl(event.data);
            } else {
                this.onChunk(event.data);
            }
        };

        dc.onclose = () =>
            this.fail("The sender closed their tab or lost connection.");
    }

    onControl(data) {
        let msg;

        try {
            msg = JSON.parse(data);
        } catch {
            return;
        }

        if (msg.t === "meta" && Array.isArray(msg.files)) {
            this.files = msg.files;
            this.emit("onConnected");
            this.emit("onFiles", this.files);
        }

        if (msg.t === "file-end") {
            this.finishFile(msg.sha256).catch((err) =>
                this.fail(err?.message || "Could not save the file")
            );
        }
    }

    /*
     * Must be called from a click handler: the browser only allows the
     * save dialog after a user gesture.
     */
    async save(index) {
        const meta = this.files[index];

        if (!meta || this.current || !this.dc) return false;

        let writable = null;

        if (canStreamToDisk()) {
            try {
                const handle = await window.showSaveFilePicker({
                    suggestedName: meta.name
                });

                writable = await handle.createWritable();
            } catch (err) {
                if (err.name === "AbortError") return false;
                throw err;
            }
        }

        this.current = {
            index,
            received: 0,
            writable,
            chunks: writable ? null : [],
            chain: Promise.resolve(),
            hasher: sha256.create(),
            error: null,
            startedAt: performance.now(),
            lastEmit: 0
        };

        this.dc.send(JSON.stringify({ t: "request", index }));

        return true;
    }

    onChunk(buffer) {
        const cur = this.current;

        if (!cur) return;

        cur.received += buffer.byteLength;
        cur.hasher.update(new Uint8Array(buffer));

        if (cur.writable) {
            // Keep writes strictly ordered
            cur.chain = cur.chain
                .then(() => cur.writable.write(buffer))
                .catch((err) => {
                    cur.error = err;
                });
        } else {
            cur.chunks.push(buffer);
        }

        const now = performance.now();

        if (now - cur.lastEmit > 120) {
            cur.lastEmit = now;

            this.emit("onProgress", {
                index: cur.index,
                done: cur.received,
                total: this.files[cur.index].size,
                speed: cur.received / ((now - cur.startedAt) / 1000)
            });
        }
    }

    async finishFile(expectedHash) {
        const cur = this.current;

        if (!cur) return;

        await cur.chain;

        const meta = this.files[cur.index];
        const actualHash = toHex(cur.hasher.digest());

        try {
            if (cur.error) throw cur.error;

            if (cur.received !== meta.size) {
                throw new Error("the file arrived incomplete");
            }

            // Integrity check BEFORE the file is finalised on disk
            if (expectedHash && expectedHash !== actualHash) {
                throw new Error(
                    "checksum mismatch, the file was damaged in transit"
                );
            }

            if (cur.writable) {
                await cur.writable.close();
            } else {
                triggerDownload(
                    new Blob(cur.chunks, {
                        type: meta.type || "application/octet-stream"
                    }),
                    meta.name
                );
            }
        } catch (err) {
            try { await cur.writable?.abort(); } catch { /* ignore */ }

            this.current = null;

            this.fail(`Could not save "${meta.name}": ${err.message}`);
            return;
        }

        this.current = null;
        this.savedCount += 1;

        this.emit("onProgress", {
            index: cur.index,
            done: meta.size,
            total: meta.size,
            speed: 0
        });

        this.emit("onFileComplete", cur.index, actualHash);

        this.dc?.send(JSON.stringify({ t: "saved", index: cur.index }));

        if (this.savedCount === this.files.length) {
            this.finished = true;
        }
    }

    close() {
        try { this.current?.writable?.abort(); } catch { /* ignore */ }

        super.close();
    }
}
