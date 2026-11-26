const express = require("express");
const { verifyToken } = require("../middleware/auth");
const { asyncHandler, sendError } = require("../utils/http");

const router = express.Router();
router.use(verifyToken);

// The ImgBB key stays on the server. The browser sends a base64 image only.
router.post(
  "/image",
  asyncHandler(async (req, res) => {
    const apiKey = process.env.IMGBB_API_KEY;

    if (!apiKey) {
      return sendError(res, 500, "Image upload is not configured. Please set IMGBB_API_KEY.");
    }

    const { image } = req.body;

    const match =
      typeof image === "string"
        ? image.match(/^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/)
        : null;

    if (!match) {
      return sendError(res, 400, "Please choose a PNG, JPEG, WebP or GIF image.");
    }

    const base64 = match[2].replace(/\s/g, "");
    const bytes = Buffer.from(base64, "base64");

    if (bytes.length === 0) {
      return sendError(res, 400, "The image file is empty.");
    }

    if (bytes.length > 4 * 1024 * 1024) {
      return sendError(res, 400, "Image must be smaller than 4 MB.");
    }

    const form = new URLSearchParams();
    form.append("key", apiKey);
    form.append("image", base64 || "");

    const response = await fetch("https://api.imgbb.com/1/upload", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return sendError(res, 502, "Image upload failed. Please try another image.");
    }

    const result = await response.json();

    if (!result.success || typeof result.data?.url !== "string") {
      return sendError(res, 400, "Image upload failed. Please try another image.");
    }

    res.json({ url: result.data.url });
  })
);

module.exports = router;
