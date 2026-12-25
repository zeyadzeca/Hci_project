function notFound(_req, res) {
  res.status(404).json({ message: "Route not found" });
}

function errorHandler(err, _req, res, _next) {
  console.error(err.status ? err.message : err.message || err);
  const status = err.status || (err.number === 2627 || err.number === 2601 ? 409 : 500);
  const message =
    status === 409
      ? err.publicMessage || "A matching record already exists."
      : err.status
        ? err.message
        : "Internal server error";
  res.status(status).json({ message });
}

module.exports = { notFound, errorHandler };
