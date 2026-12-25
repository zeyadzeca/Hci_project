const hits = new Map();

function rateLimit({ windowMs = 15 * 60 * 1000, max = 20 } = {}) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = hits.get(key) || [];
    const recent = bucket.filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({ message: "Too many attempts. Please try again later." });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

module.exports = { rateLimit };
