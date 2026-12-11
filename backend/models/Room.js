import mongoose from "mongoose";

// Short-lived P2P signaling room. Holds connection messages only, never files.
const roomSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },
    joined: { type: Boolean, default: false },
    closed: { type: Boolean, default: false },
    senderInbox: { type: [mongoose.Schema.Types.Mixed], default: [] },
    receiverInbox: { type: [mongoose.Schema.Types.Mixed], default: [] },
    // MongoDB deletes the room automatically after this time
    expiresAt: { type: Date, required: true, index: { expires: 0 } }
});

export default mongoose.model("Room", roomSchema);
