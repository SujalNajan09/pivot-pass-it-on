// db.js
// Persistence layer. Backed by MongoDB Atlas (free tier) instead of a local
// file, so data survives redeploys/restarts and is shared across everyone
// using the app. Keeps the same synchronous-style get()/save() interface
// the rest of the server already uses, so no route code has to change.
const { MongoClient } = require("mongodb");

const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.MONGODB_DB_NAME || "pivot";
const DOC_ID = "pivot_data";

const DEFAULT_DATA = {
  users: [],
  listings: [],
  conversations: [],
  messages: [],
  reviews: [],
  saved: [],
  notifications: [],
  universities: [],
  resources: []
};

let cache = JSON.parse(JSON.stringify(DEFAULT_DATA));
let collection = null;
let writeQueued = false;
let pendingWrite = null;

async function init() {
  if (!MONGODB_URI) {
    console.warn(
      "\n  ⚠ No MONGODB_URI set — falling back to in-memory data. " +
      "Nothing will be saved between restarts.\n"
    );
    return;
  }
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  collection = client.db(DB_NAME).collection("app_data");

  const existing = await collection.findOne({ _id: DOC_ID });
  if (existing) {
    const { _id, ...data } = existing;
    Object.keys(DEFAULT_DATA).forEach((key) => {
      cache[key] = Array.isArray(data[key]) ? data[key] : [];
    });
  } else {
    await collection.insertOne({ _id: DOC_ID, ...DEFAULT_DATA });
  }
  console.log("  Connected to MongoDB Atlas — data will persist.");
}

function persist() {
  if (!collection) return; // no DB configured; nothing to write
  if (writeQueued) {
    pendingWrite = true;
    return;
  }
  writeQueued = true;
  setImmediate(async () => {
    try {
      await collection.updateOne(
        { _id: DOC_ID },
        { $set: cache },
        { upsert: true }
      );
    } catch (e) {
      console.error("Mongo save failed:", e.message);
    }
    writeQueued = false;
    if (pendingWrite) {
      pendingWrite = false;
      persist();
    }
  });
}

const db = {
  init,
  get: () => cache,
  save: () => persist(),
  reset: () => {
    cache = JSON.parse(JSON.stringify(DEFAULT_DATA));
    persist();
  }
};

module.exports = db;
