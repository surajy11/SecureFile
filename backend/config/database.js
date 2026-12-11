import mongoose from "mongoose";

let connection = null;

// One shared connection, reused between requests on Vercel
const connectDB = () => {
    if (!connection) {
        if (!process.env.MONGO_URI) {
            return Promise.reject(new Error("MONGO_URI is not set"));
        }

        connection = mongoose
            .connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 })
            .catch((error) => {
                connection = null; // retry on the next request
                throw error;
            });
    }

    return connection;
};

export default connectDB;
