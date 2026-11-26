const mongoose = require("mongoose");

// Better Auth owns this collection. This model is read-only except for the
// small profile fields and the admin block/unblock action.
const userSchema = new mongoose.Schema(
  {
    // Better Auth generates string IDs by default.
    _id: { type: String },
    name: String,
    email: String,
    image: String,
    phone: String,
    role: { type: String, enum: ["customer", "admin"], default: "customer" },
    isBlocked: { type: Boolean, default: false },
  },
  { collection: "users", strict: false, versionKey: false }
);

module.exports = mongoose.model("User", userSchema);
