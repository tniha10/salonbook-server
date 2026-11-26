const express = require("express");
const mongoose = require("mongoose");
const Service = require("../models/Service");
const { verifyToken, requireRole } = require("../middleware/auth");
const { asyncHandler, sendError } = require("../utils/http");

const publicRouter = express.Router();
const adminRouter = express.Router();

function escapeText(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function validateServiceInput(body, isCreate) {
  const textFields = ["serviceName", "category", "description"];

  for (const field of textFields) {
    if (typeof body[field] !== "string" || !body[field].trim()) {
      return "Service name, category and description are required.";
    }
  }

  const price = Number(body.price);
  const duration = Number(body.duration);

  if (!Number.isFinite(price) || price <= 0) {
    return "Price must be a positive number.";
  }

  if (!Number.isFinite(duration) || duration <= 0) {
    return "Duration must be a positive number.";
  }

  if (isCreate && (typeof body.image !== "string" || !body.image.trim())) {
    return "Please upload a service image.";
  }

  if (body.status && !["active", "inactive"].includes(body.status)) {
    return "Status must be active or inactive.";
  }

  return null;
}

// Public: active services only.
publicRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = { status: "active" };

    if (req.query.search) {
      query.serviceName = { $regex: escapeText(req.query.search), $options: "i" };
    }

    if (req.query.category) {
      query.category = req.query.category;
    }

    const sort =
      req.query.sort === "price_asc"
        ? { price: 1 }
        : req.query.sort === "price_desc"
        ? { price: -1 }
        : { createdAt: -1 };

    const services = await Service.find(query).sort(sort).lean();
    res.json({ services });
  })
);

publicRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, 400, "This is not a valid service ID.");
    }

    const service = await Service.findById(req.params.id).lean();

    if (!service) {
      return sendError(res, 404, "Service not found.");
    }

    res.json({ service });
  })
);

// Admin: all services, including inactive ones.
adminRouter.use(verifyToken, requireRole("admin"));

adminRouter.get(
  "/",
  asyncHandler(async (_, res) => {
    const services = await Service.find().sort({ createdAt: -1 }).lean();
    res.json({ services });
  })
);

adminRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, 400, "This is not a valid service ID.");
    }

    const service = await Service.findById(req.params.id).lean();
    if (!service) return sendError(res, 404, "Service not found.");

    res.json({ service });
  })
);

adminRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const error = validateServiceInput(req.body, true);
    if (error) return sendError(res, 400, error);

    const service = await Service.create({
      serviceName: req.body.serviceName.trim(),
      category: req.body.category.trim(),
      description: req.body.description.trim(),
      price: Number(req.body.price),
      duration: Number(req.body.duration),
      image: req.body.image,
      status: req.body.status || "active",
    });

    res.status(201).json({ service });
  })
);

adminRouter.put(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, 400, "This is not a valid service ID.");
    }

    const error = validateServiceInput(req.body, false);
    if (error) return sendError(res, 400, error);

    const update = {
      serviceName: req.body.serviceName.trim(),
      category: req.body.category.trim(),
      description: req.body.description.trim(),
      price: Number(req.body.price),
      duration: Number(req.body.duration),
      status: req.body.status || "active",
    };

    if (req.body.image) {
      update.image = req.body.image;
    }

    const service = await Service.findByIdAndUpdate(req.params.id, update, {
      new: true,
      runValidators: true,
    });

    if (!service) return sendError(res, 404, "Service not found.");

    res.json({ service });
  })
);

adminRouter.patch(
  "/:id/status",
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, 400, "This is not a valid service ID.");
    }

    if (!["active", "inactive"].includes(req.body.status)) {
      return sendError(res, 400, "Status must be active or inactive.");
    }

    const service = await Service.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true }
    );

    if (!service) return sendError(res, 404, "Service not found.");

    res.json({ service });
  })
);

adminRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, 400, "This is not a valid service ID.");
    }

    const service = await Service.findByIdAndDelete(req.params.id);
    if (!service) return sendError(res, 404, "Service not found.");

    res.json({ message: "Service deleted." });
  })
);

module.exports = { publicRouter, adminRouter };
