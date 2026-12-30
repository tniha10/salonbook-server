const express = require("express");
const mongoose = require("mongoose");
const Appointment = require("../models/Appointment");
const Service = require("../models/Service");
const User = require("../models/User");
const { verifyToken, requireRole } = require("../middleware/auth");
const { asyncHandler, sendError } = require("../utils/http");
const { TIME_SLOTS } = require("../utils/constants");

const customerRouter = express.Router();
const adminRouter = express.Router();

customerRouter.use(verifyToken, requireRole("customer"));
adminRouter.use(verifyToken, requireRole("admin"));

// The salon is in Dhaka, but the hosting server may use another time zone.
function salonNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type).value;

  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

function slotMinutes(slot) {
  const [time, period] = slot.split(" ");
  const [hour, minute] = time.split(":").map(Number);
  return ((hour % 12) + (period === "PM" ? 12 : 0)) * 60 + minute;
}

function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;

  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function checkId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return sendError(res, 400, "This is not a valid appointment ID.");
  }
  return next();
}

async function activeSlotTaken(appointmentDate, timeSlot, excludeId) {
  const query = {
    appointmentDate,
    timeSlot,
    status: { $in: ["pending", "confirmed"] },
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  return Appointment.findOne(query).lean();
}

async function withService(appointment) {
  const service = await Service.findById(appointment.serviceId).lean();

  return {
    id: String(appointment._id),
    serviceId: appointment.serviceId,
    customerId: appointment.customerId,
    appointmentDate: appointment.appointmentDate,
    timeSlot: appointment.timeSlot,
    message: appointment.message,
    servicePrice: appointment.servicePrice,
    paymentStatus: appointment.paymentStatus,
    status: appointment.status,
    createdAt: appointment.createdAt,
    service: service
      ? {
          id: String(service._id),
          serviceName: service.serviceName,
          category: service.category,
          image: service.image,
          duration: service.duration,
        }
      : null,
  };
}

async function withCustomer(appointment) {
  const data = await withService(appointment);
  const customer = await User.findById(appointment.customerId).lean();

  data.customer = customer
    ? { name: customer.name, email: customer.email, image: customer.image }
    : null;

  return data;
}

customerRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const { serviceId, appointmentDate, timeSlot, message } = req.body;

    if (!mongoose.isValidObjectId(serviceId)) {
      return sendError(res, 400, "This is not a valid service ID.");
    }

    const now = salonNow();
    if (!validDate(appointmentDate) || appointmentDate < now.date) {
      return sendError(res, 400, "Please choose a valid future appointment date.");
    }

    if (!TIME_SLOTS.includes(timeSlot)) {
      return sendError(res, 400, "Please choose a time slot from the list.");
    }

    if (appointmentDate === now.date && slotMinutes(timeSlot) <= now.minutes) {
      return sendError(res, 400, "This time slot has already passed. Please choose another.");
    }

    const service = await Service.findById(serviceId).lean();
    if (!service) return sendError(res, 404, "Service not found.");
    if (service.status !== "active") {
      return sendError(res, 400, "This service is not available for booking.");
    }

    if (await activeSlotTaken(appointmentDate, timeSlot)) {
      return sendError(res, 409, "That date and time slot is already booked. Please choose another one.");
    }

    let appointment;

    try {
      appointment = await Appointment.create({
        serviceId: String(service._id),
        customerId: req.user.id,
        appointmentDate,
        timeSlot,
        message: message || "",
        servicePrice: service.price,
        status: "pending",
        paymentStatus: "unpaid",
      });
    } catch (error) {
      if (error.code === 11000) {
        return sendError(res, 409, "That date and time slot is already booked. Please choose another one.");
      }
      throw error;
    }

    res.status(201).json({ appointment: await withService(appointment) });
  })
);

customerRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const appointments = await Appointment.find({ customerId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    res.json({ appointments: await Promise.all(appointments.map(withService)) });
  })
);

customerRouter.get(
  "/me/:id",
  checkId,
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      customerId: req.user.id,
    }).lean();

    if (!appointment) return sendError(res, 404, "Appointment not found.");

    res.json({ appointment: await withService(appointment) });
  })
);

customerRouter.patch(
  "/me/:id/cancel",
  checkId,
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      customerId: req.user.id,
    });

    if (!appointment) return sendError(res, 404, "Appointment not found.");
    if (appointment.status !== "pending") {
      return sendError(res, 400, "Only pending appointments can be cancelled.");
    }

    appointment.status = "cancelled";
    await appointment.save();

    res.json({ appointment: await withService(appointment) });
  })
);

adminRouter.get(
  "/",
  asyncHandler(async (_, res) => {
    const appointments = await Appointment.find().sort({ createdAt: -1 }).lean();
    res.json({ appointments: await Promise.all(appointments.map(withCustomer)) });
  })
);

adminRouter.get(
  "/:id",
  checkId,
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findById(req.params.id).lean();
    if (!appointment) return sendError(res, 404, "Appointment not found.");

    res.json({ appointment: await withCustomer(appointment) });
  })
);

adminRouter.patch(
  "/:id/confirm",
  checkId,
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) return sendError(res, 404, "Appointment not found.");
    if (appointment.status !== "pending") {
      return sendError(res, 400, "Only pending appointments can be confirmed.");
    }

    if (await activeSlotTaken(appointment.appointmentDate, appointment.timeSlot, appointment._id)) {
      return sendError(res, 409, "Another active appointment already uses this time slot.");
    }

    appointment.status = "confirmed";
    await appointment.save();

    res.json({ appointment: await withCustomer(appointment) });
  })
);

adminRouter.patch(
  "/:id/cancel",
  checkId,
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) return sendError(res, 404, "Appointment not found.");
    if (!["pending", "confirmed"].includes(appointment.status)) {
      return sendError(res, 400, "This appointment cannot be cancelled.");
    }

    appointment.status = "cancelled";
    await appointment.save();

    res.json({ appointment: await withCustomer(appointment) });
  })
);

module.exports = { customerRouter, adminRouter };
