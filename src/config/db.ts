
import dotenv from "dotenv";
import { MongoClient, Db } from "mongodb";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || "bechedaw";

if (!MONGODB_URI) {
  throw new Error("Please define MONGODB_URI in your .env file");
}

const client = new MongoClient(MONGODB_URI);

let db: Db;

export const connectDB = async (): Promise<Db> => {
  try {
    await client.connect();

    db = client.db(DB_NAME);

    await db.command({ ping: 1 });

    console.log(`MongoDB connected successfully: ${DB_NAME}`);

    return db;
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    process.exit(1);
  }
};

export const getDB = (): Db => {
  if (!db) {
    throw new Error("Database is not connected yet");
  }

  return db;
};
