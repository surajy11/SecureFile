import { WebSocketServer } from "ws";
import crypto from "crypto";
import connectDB from "../config/database.js";
import Room from "../models/Room.js";

/*
 * SecureFile P2P signaling. Only tiny JSON messages pass through here.
 *
 * On Vercel the sender and receiver may reach different server instances,
 * so messages go through MongoDB and each connection polls its own inbox.
 */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
// Vercel closes a connection after 300s, so codes expire a bit earlier there
const ROOM_TTL_MS = process.env.VERCEL ? 280 * 1000 : 10 * 60 * 1000;
const ROOM_KEEP_MS = 15 * 60 * 1000; // lifetime once both sides are connected
const POLL_MS = 800;
const MAX_BAD_JOINS = 5;

const send = (ws, payload) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(payload));
};

const generateCode = () =>
    Array.from({ length: CODE_LENGTH }, () =>
        ALPHABET[crypto.randomInt(ALPHABET.length)]
    ).join("");

const inboxOf = (role) => (role === "sender" ? "senderInbox" : "receiverInbox");
const otherRole = (role) => (role === "sender" ? "receiver" : "sender");

const stopPolling = (ws) => {
    clearTimeout(ws.pollTimer);
    clearTimeout(ws.expiryTimer);
    ws.pollTimer = null;
};

const startPolling = (ws) => {
    const field = inboxOf(ws.role);

    const poll = async () => {
        try {
            // Take all waiting messages and empty the inbox in one step
            const room = await Room.findOneAndUpdate(
                { code: ws.roomCode, [`${field}.0`]: { $exists: true } },
                { $set: { [field]: [] } },
                { returnDocument: "before" }
            ).lean();

            for (const message of room?.[field] || []) {
                if (message.type === "peer-joined") clearTimeout(ws.expiryTimer);
                send(ws, message);
            }
        } catch (error) {
            console.error("Signaling poll error:", error.message);
        }

        if (ws.pollTimer && ws.readyState === ws.OPEN) {
            ws.pollTimer = setTimeout(poll, POLL_MS);
        }
    };

    ws.pollTimer = setTimeout(poll, POLL_MS);
};

const createRoom = async (ws) => {
    if (ws.roomCode) return;

    const code = generateCode();

    await Room.create({ code, expiresAt: new Date(Date.now() + ROOM_TTL_MS) });

    ws.roomCode = code;
    ws.role = "sender";
    send(ws, { type: "created", code });
    startPolling(ws);

    ws.expiryTimer = setTimeout(async () => {
        const removed = await Room.findOneAndDelete({ code, joined: false })
            .catch(() => null);

        if (removed) {
            send(ws, { type: "expired" });
            stopPolling(ws);
            ws.roomCode = null;
        }
    }, ROOM_TTL_MS);
};

const joinRoom = async (ws, rawCode) => {
    if (ws.roomCode) return;

    const code = String(rawCode || "").trim().toUpperCase();

    const room = await Room.findOneAndUpdate(
        { code, joined: false, closed: false, expiresAt: { $gt: new Date() } },
        {
            $set: { joined: true, expiresAt: new Date(Date.now() + ROOM_KEEP_MS) },
            $push: { senderInbox: { type: "peer-joined" } }
        }
    );

    if (!room) {
        send(ws, { type: "error", message: "Invalid or expired code" });

        ws.badJoins += 1;
        if (ws.badJoins >= MAX_BAD_JOINS) ws.close(1008, "Too many attempts");
        return;
    }

    ws.roomCode = code;
    ws.role = "receiver";
    send(ws, { type: "joined" });
    startPolling(ws);
};

const relaySignal = async (ws, data) => {
    if (!ws.roomCode || typeof data !== "object" || data === null) return;

    await Room.updateOne(
        { code: ws.roomCode, joined: true },
        { $push: { [inboxOf(otherRole(ws.role))]: { type: "signal", data } } }
    );
};

const leaveRoom = async (ws) => {
    stopPolling(ws);
    if (!ws.roomCode) return;

    await Room.updateOne(
        { code: ws.roomCode },
        {
            $set: { closed: true },
            $push: { [inboxOf(otherRole(ws.role))]: { type: "peer-left" } }
        }
    );
    ws.roomCode = null;
};

export const attachSignaling = (server) => {
    const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });

    wss.on("connection", (ws) => {
        ws.isAlive = true;
        ws.roomCode = null;
        ws.role = null;
        ws.badJoins = 0;

        // Handle one message at a time so they stay in order
        let queue = Promise.resolve();
        const enqueue = (task) => {
            queue = queue.then(task).catch((error) => {
                console.error("Signaling error:", error.message);
                send(ws, { type: "error", message: "Signaling server error" });
            });
        };

        ws.on("pong", () => {
            ws.isAlive = true;
        });

        ws.on("message", (raw) => {
            let msg;

            try {
                msg = JSON.parse(raw.toString());
            } catch {
                return;
            }

            enqueue(async () => {
                await connectDB();

                if (msg.type === "create") await createRoom(ws);
                if (msg.type === "join") await joinRoom(ws, msg.code);
                if (msg.type === "signal") await relaySignal(ws, msg.data);
            });
        });

        ws.on("close", () => enqueue(() => leaveRoom(ws)));
        ws.on("error", () => ws.terminate());
    });

    const heartbeat = setInterval(() => {
        wss.clients.forEach((ws) => {
            if (!ws.isAlive) return ws.terminate();

            ws.isAlive = false;
            ws.ping();
        });
    }, 30000);
    heartbeat.unref();

    wss.on("close", () => clearInterval(heartbeat));

    return wss;
};
