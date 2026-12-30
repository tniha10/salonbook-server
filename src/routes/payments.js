const express = require("express");
const Stripe = require("stripe");
const Appointment = require("../models/Appointment");
const Service = require("../models/Service");
const Transaction = require("../models/Transaction");
const { verifyToken, requireRole } = require("../middleware/auth");
const { asyncHandler, sendError } = require("../utils/http");

const router = express.Router();

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error("STRIPE_SECRET_KEY is not configured on the server.");
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

// CLIENT_URL may contain more than one CORS origin. Stripe needs one origin.
function getClientUrl() {
  return (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")[0]
    .trim()
    .replace(/\/$/, "");
}

router.use(verifyToken, requireRole("customer"));

// Creates a Stripe Checkout session. It does not change any payment status.
router.post(
  "/checkout",
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findOne({
      _id: req.body.appointmentId,
      customerId: req.user.id,
    });

    if (!appointment) return sendError(res, 404, "Appointment not found.");
    if (appointment.status !== "confirmed") {
      return sendError(res, 400, "Only confirmed appointments can be paid for.");
    }
    if (appointment.paymentStatus === "paid") {
      return sendError(res, 400, "This appointment is already paid.");
    }

    const service = await Service.findById(appointment.serviceId).lean();
    if (!service) return sendError(res, 404, "Service not found.");

    const clientUrl = getClientUrl();
    const stripe = getStripe();

    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: service.serviceName,
                description: `Appointment on ${appointment.appointmentDate} at ${appointment.timeSlot}`,
              },
              unit_amount: Math.round(appointment.servicePrice * 100),
            },
            quantity: 1,
          },
        ],
        metadata: {
          appointmentId: String(appointment._id),
          customerId: req.user.id,
        },
        payment_intent_data: {
          metadata: {
            appointmentId: String(appointment._id),
            customerId: req.user.id,
          },
        },
        success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/payment/cancel?appointment_id=${appointment._id}`,
      },
      { timeout: 10000 }
    );

    res.json({ url: session.url });
  })
);

// Used by the success page. This only reads Stripe; only the webhook writes.
router.get(
  "/session/:id",
  asyncHandler(async (req, res) => {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.retrieve(req.params.id, {
      timeout: 10000,
    });

    if (session.metadata?.customerId !== req.user.id) {
      return sendError(res, 403, "You are not allowed to view this payment.");
    }

    res.json({
      id: session.id,
      paymentStatus: session.payment_status,
      status: session.status,
      amountTotal: session.amount_total,
      currency: session.currency,
    });
  })
);

router.get(
  "/me",
  asyncHandler(async (req, res) => {
    const transactions = await Transaction.find({ customerId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    const items = await Promise.all(
      transactions.map(async (transaction) => {
        const appointment = await Appointment.findById(transaction.appointmentId).lean();
        const service = appointment
          ? await Service.findById(appointment.serviceId).lean()
          : null;

        return {
          id: String(transaction._id),
          stripeSessionId: transaction.stripeSessionId,
          amount: transaction.amount,
          currency: transaction.currency,
          status: transaction.status,
          createdAt: transaction.createdAt,
          appointmentDate: appointment?.appointmentDate || "",
          serviceName: service?.serviceName || "Service",
        };
      })
    );

    res.json({ transactions: items });
  })
);

async function getWebhookAppointment(session, res) {
  const appointmentId = session.metadata?.appointmentId;

  if (!appointmentId) {
    sendError(res, 400, "Stripe session is missing appointment metadata.");
    return null;
  }

  const appointment = await Appointment.findById(appointmentId);

  if (!appointment) {
    sendError(res, 404, "Appointment for this Stripe session was not found.");
    return null;
  }

  if (
    session.metadata?.customerId &&
    session.metadata.customerId !== appointment.customerId
  ) {
    sendError(res, 400, "Stripe session customer does not match the appointment.");
    return null;
  }

  return appointment;
}

async function refundSession(stripe, session) {
  try {
    await stripe.refunds.create(
      { payment_intent: session.payment_intent },
      { idempotencyKey: `refund-${session.id}` }
    );
  } catch (error) {
    // Stripe can send the same event again after the refund is already done.
    if (error.code !== "charge_already_refunded") throw error;
  }
}

// This handler is mounted separately with express.raw() BEFORE express.json().
async function handleWebhook(req, res) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!secret) {
    return res.status(500).json({ message: "STRIPE_WEBHOOK_SECRET is not configured." });
  }

  const stripe = getStripe();
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], secret);
  } catch (error) {
    return res.status(400).json({ message: `Invalid Stripe signature: ${error.message}` });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object;

    if (session.payment_status === "paid") {
      const appointment = await getWebhookAppointment(session, res);
      if (!appointment) return null;

      if (appointment.status === "cancelled" && appointment.paymentStatus !== "paid") {
        // Cancelled while the customer was on Checkout: return the money.
        await refundSession(stripe, session);
        await Transaction.updateOne(
          { stripeSessionId: session.id },
          {
            $setOnInsert: {
              appointmentId: String(appointment._id),
              customerId: appointment.customerId,
              amount:
                session.amount_total != null
                  ? session.amount_total / 100
                  : appointment.servicePrice,
              currency: session.currency || "usd",
              status: "failed",
              createdAt: new Date(),
            },
          },
          { upsert: true }
        );
      } else if (appointment.paymentStatus !== "paid") {
        await Transaction.updateOne(
          { stripeSessionId: session.id },
          {
            $setOnInsert: {
              appointmentId: String(appointment._id),
              customerId: appointment.customerId,
              amount:
                session.amount_total != null
                  ? session.amount_total / 100
                  : appointment.servicePrice,
              currency: session.currency || "usd",
              status: "paid",
              createdAt: new Date(),
            },
          },
          { upsert: true }
        );

        appointment.paymentStatus = "paid";
        await appointment.save();
      }
    }
  }

  if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    const session = event.data.object;
    const appointment = await getWebhookAppointment(session, res);
    if (!appointment) return null;

    if (appointment.paymentStatus !== "paid") {
      await Transaction.updateOne(
        { stripeSessionId: session.id },
        {
          $setOnInsert: {
            appointmentId: String(appointment._id),
            customerId: appointment.customerId,
            amount:
              session.amount_total != null
                ? session.amount_total / 100
                : appointment.servicePrice,
            currency: session.currency || "usd",
            status: "failed",
            createdAt: new Date(),
          },
        },
        { upsert: true }
      );
    }
  }

  return res.json({ received: true });
}

module.exports = { router, handleWebhook };
