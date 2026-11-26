const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    appointmentId: { type: String, required: true },
    customerId: { type: String, required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: "usd" },
    stripeSessionId: { type: String, required: true, unique: true },
    status: { type: String, enum: ["paid", "failed"], required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

module.exports = mongoose.model("Transaction", transactionSchema, "transactions");
