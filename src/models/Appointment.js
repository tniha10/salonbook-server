const mongoose = require("mongoose");

const appointmentSchema = new mongoose.Schema(
  {
    serviceId: { type: String, required: true },
    customerId: { type: String, required: true },
    appointmentDate: { type: String, required: true },
    timeSlot: { type: String, required: true },
    message: { type: String, default: "" },
    servicePrice: { type: Number, required: true },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "paid"],
      default: "unpaid",
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "pending",
    },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

// One active booking per date and time slot. Cancelled bookings release the slot.
appointmentSchema.index(
  { appointmentDate: 1, timeSlot: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ["pending", "confirmed"] } } }
);

module.exports = mongoose.model("Appointment", appointmentSchema, "appointments");
