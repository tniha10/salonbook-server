const dns = require("node:dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { connectToDatabase } = require("./config/db");
const { publicRouter, adminRouter: adminServicesRouter } = require("./routes/services");
const {
  customerRouter: customerAppointmentsRouter,
  adminRouter: adminAppointmentsRouter,
} = require("./routes/appointments");
const usersRouter = require("./routes/users");
const uploadsRouter = require("./routes/uploads");
const { router: paymentsRouter, handleWebhook } = require("./routes/payments");
const adminTransactionsRouter = require("./routes/transactions");
const { customerRouter: customerStatsRouter, adminRouter: adminStatsRouter } = require("./routes/stats");

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((url) => url.trim().replace(/\/$/, ""));

app.disable("x-powered-by");
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ""))) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
  })
);

// Make sure the database is connected before handling any API request.
app.use("/api", async (_, res, next) => {
  try {
    await connectToDatabase();
    next();
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    res.status(503).json({ message: "Database is not connected." });
  }
});

app.get("/api/health", (_, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ message: "Database is not connected." });
  }

  return res.json({ message: "BeautyNest API is running." });
});

// Stripe needs the raw body to verify its signature, so this route is mounted
// before express.json().
app.post("/api/payments/webhook", express.raw({ type: "application/json" }), handleWebhook);

app.use(express.json({ limit: "6mb" }));

app.use("/api/services", publicRouter);
app.use("/api/appointments", customerAppointmentsRouter);
app.use("/api/admin/services", adminServicesRouter);
app.use("/api/admin/appointments", adminAppointmentsRouter);
app.use("/api/admin/transactions", adminTransactionsRouter);
app.use("/api/admin/stats", adminStatsRouter);
app.use("/api/customer/stats", customerStatsRouter);
app.use("/api/users", usersRouter);
app.use("/api/uploads", uploadsRouter);
app.use("/api/payments", paymentsRouter);

app.use("/api", (_, res) => res.status(404).json({ message: "API route not found." }));

app.use((error, _, res, __) => {
  console.error(error);

  if (error.message === "Origin not allowed by CORS") {
    return res.status(403).json({ message: error.message });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({ message: error.message });
  }

  if (error.name === "CastError") {
    return res.status(400).json({ message: "Invalid ID in request." });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({ message: "The request body is too large." });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ message: "The request body is not valid JSON." });
  }

  if (error.status && error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ message: error.message });
  }

  return res.status(500).json({ message: "Something went wrong. Please try again." });
});

app.listen(PORT, () => {
  console.log(`BeautyNest server running on port ${PORT}`);
});
