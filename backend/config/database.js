import mongoose from "mongoose";

let connection = null;

// One shared connection, reused between requests on Vercel
const connectDB = () => {
    if (!connection) {
        // Tolerate spaces or quotes pasted around the value in Vercel
        const uri = (process.env.MONGO_URI || "").trim().replace(/^["']|["']$/g, "");

        if (!uri) {
            return Promise.reject(new Error("MONGO_URI is not set"));
        }

        connection = mongoose
            .connect(uri, { serverSelectionTimeoutMS: 8000 })
            .catch((error) => {
                connection = null; // retry on the next request
                throw error;
            });
    }

    return connection;
};

export default connectDB;
