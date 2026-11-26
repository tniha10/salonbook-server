const express = require("express");
const User = require("../models/User");
const { verifyToken, requireRole } = require("../middleware/auth");
const { asyncHandler, sendError } = require("../utils/http");

const router = express.Router();

router.use(verifyToken);

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    image: user.image,
    phone: user.phone || "",
    role: user.role || "customer",
    isBlocked: Boolean(user.isBlocked),
  };
}

// The logged-in user can only edit these three fields. Role and isBlocked are
// deliberately ignored, even if they are sent in the request body.
router.get(
  "/me",
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).lean();
    res.json({ user: publicUser(user) });
  })
);

router.patch(
  "/me",
  asyncHandler(async (req, res) => {
    const update = {};

    if (typeof req.body.name === "string" && req.body.name.trim()) {
      update.name = req.body.name.trim();
    }

    if (typeof req.body.phone === "string") {
      update.phone = req.body.phone.trim();
    }

    if (typeof req.body.image === "string" && req.body.image.trim()) {
      update.image = req.body.image.trim();
    }

    const user = await User.findByIdAndUpdate(req.user.id, update, { new: true }).lean();
    res.json({ user: publicUser(user) });
  })
);

router.get(
  "/admin",
  requireRole("admin"),
  asyncHandler(async (_, res) => {
    const users = await User.find({ role: "customer" }).sort({ createdAt: -1 }).lean();
    res.json({ users: users.map(publicUser) });
  })
);

router.get(
  "/admin/:id",
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id).lean();
    if (!user) return sendError(res, 404, "User not found.");

    res.json({ user: publicUser(user) });
  })
);

router.patch(
  "/admin/:id/block",
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    if (typeof req.body.isBlocked !== "boolean") {
      return sendError(res, 400, "isBlocked must be true or false.");
    }

    const user = await User.findById(req.params.id);
    if (!user) return sendError(res, 404, "User not found.");
    if (user.role === "admin") {
      return sendError(res, 400, "Admin accounts cannot be blocked.");
    }

    user.isBlocked = req.body.isBlocked;
    await user.save();

    res.json({ user: publicUser(user) });
  })
);

module.exports = router;
