function sendError(res, status, message) {
  return res.status(status).json({ message });
}

// Small helper so route functions do not need try/catch on every request.
function asyncHandler(fn) {
  return function (req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = { sendError, asyncHandler };
