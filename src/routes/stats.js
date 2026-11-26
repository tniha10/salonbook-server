const express = require("express");
const Appointment = require("../models/Appointment");
const Service = require("../models/Service");
const Transaction = require("../models/Transaction");
const User = require("../models/User");
const { verifyToken, requireRole } = require("../middleware/auth");
const { asyncHandler } = require("../utils/http");

const customerRouter = express.Router();
const adminRouter = express.Router();

customerRouter.use(verifyToken, requireRole("customer"));
adminRouter.use(verifyToken, requireRole("admin"));

customerRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const all = await Appointment.countDocuments({ customerId: req.user.id });
    const pending = await Appointment.countDocuments({ customerId: req.user.id, status: "pending" });
    const confirmed = await Appointment.countDocuments({ customerId: req.user.id, status: "confirmed" });
    const cancelled = await Appointment.countDocuments({ customerId: req.user.id, status: "cancelled" });

    res.json({ total: all, pending, confirmed, cancelled });
  })
);

adminRouter.get(
  "/",
  asyncHandler(async (_, res) => {
    const customers = await User.countDocuments({ role: "customer" });
    const activeServices = await Service.countDocuments({ status: "active" });
    const appointments = await Appointment.countDocuments();
    const pending = await Appointment.countDocuments({ status: "pending" });
    const confirmed = await Appointment.countDocuments({ status: "confirmed" });
    const successfulPayments = await Transaction.countDocuments({ status: "paid" });

    res.json({
      customers,
      activeServices,
      appointments,
      pending,
      confirmed,
      successfulPayments,
    });
  })
);

module.exports = { customerRouter, adminRouter };
