const { createRemoteJWKSet, jwtVerify } = require("jose");
const User = require("../models/User");
const { sendError } = require("../utils/http");

// Better Auth signs the JWT. This server only verifies it with the public keys
// from the client's /api/auth/jwks endpoint.
const authBaseUrl = (process.env.AUTH_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const jwks = createRemoteJWKSet(new URL(`${authBaseUrl}/api/auth/jwks`));

async function verifyToken(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return sendError(res, 401, "Please sign in to continue.");
  }

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: authBaseUrl,
      audience: authBaseUrl,
    });

    const userId = payload.sub || payload.id;
    const user = await User.findById(userId).lean();

    if (!user) {
      return sendError(res, 401, "Your account could not be found.");
    }

    if (user.isBlocked) {
      return sendError(res, 403, "Your account has been blocked. Please contact the salon.");
    }

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      image: user.image,
      phone: user.phone || "",
      role: user.role || "customer",
    };

    return next();
  } catch (error) {
    return sendError(res, 401, "Your session is invalid or has expired. Please sign in again.");
  }
}

function requireRole(...roles) {
  return function (req, res, next) {
    if (!req.user || !roles.includes(req.user.role)) {
      return sendError(res, 403, "You do not have permission to do this.");
    }
    return next();
  };
}

module.exports = { verifyToken, requireRole };
