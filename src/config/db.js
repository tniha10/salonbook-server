const mongoose = require("mongoose");

let connecting = null;

async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is not configured on the server.");
  }

  if (!connecting) {
    connecting = mongoose
      .connect(uri, {
        dbName: process.env.MONGODB_DB_NAME || undefined,
        serverSelectionTimeoutMS: 10000,
      })
      .finally(() => {
        connecting = null;
      });
  }

  await connecting;
  return mongoose.connection;
}

module.exports = { connectToDatabase };
