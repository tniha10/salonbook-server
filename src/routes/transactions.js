const express = require("express");
const Transaction = require("../models/Transaction");
const Appointment = require("../models/Appointment");
const Service = require("../models/Service");
const User = require("../models/User");
const { verifyToken, requireRole } = require("../middleware/auth");
const { asyncHandler } = require("../utils/http");

const router = express.Router();
router.use(verifyToken, requireRole("admin"));

// Read-only: admins can never edit payment records.
router.get(
  "/",
  asyncHandler(async (_, res) => {
    const transactions = await Transaction.find().sort({ createdAt: -1 }).lean();

    const items = await Promise.all(
      transactions.map(async (transaction) => {
        const appointment = await Appointment.findById(transaction.appointmentId).lean();
        const customer = await User.findById(transaction.customerId).lean();
        const service = appointment
          ? await Service.findById(appointment.serviceId).lean()
          : null;

        return {
          id: String(transaction._id),
          customerName: customer?.name || "Customer",
          customerEmail: customer?.email || "",
          serviceName: service?.serviceName || "Service",
          appointmentDate: appointment?.appointmentDate || "",
          appointmentTime: appointment?.timeSlot || "",
          amount: transaction.amount,
          currency: transaction.currency,
          stripeSessionId: transaction.stripeSessionId,
          status: transaction.status,
          createdAt: transaction.createdAt,
        };
      })
    );

    res.json({ transactions: items });
  })
);

module.exports = router;
