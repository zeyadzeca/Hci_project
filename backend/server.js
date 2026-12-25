const express = require("express");
const cors = require("cors");
const { connectDB, closeDB } = require("./config/db");
const env = require("./config/environment");
const { securityHeaders } = require("./middleware/security");
const { notFound, errorHandler } = require("./middleware/error");
const routes = require("./routes");
const recurring = require("./services/recurringService");

if (!env.jwtSecret) {
  console.error("JWT_SECRET is required.");
  process.exit(1);
}

const app = express();
const origins = env.clientOrigin.split(",").map((x) => x.trim());
app.use(securityHeaders);
app.use(cors({ origin: origins, credentials: true }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", async (req, res, next) => {
  try {
    const p = await connectDB();
    await p.request().query("SELECT 1 AS databaseConnected");
    res.json({ status: "ok", api: "connected", database: "connected", databaseType: "Microsoft SQL Server" });
  } catch (err) {
    next(err);
  }
});

app.use("/api", routes);
app.use(notFound);
app.use(errorHandler);

const port = env.port;
let server;
let jobTimer;

(async () => {
  try {
    await connectDB();
    server = app.listen(port, () => console.log(`FINORA API listening on http://localhost:${port}`));
    jobTimer = recurring.start(env.recurringIntervalMs);
  } catch (e) {
    console.error("API startup failed:", e.message);
    process.exitCode = 1;
  }
})();

async function shutdown() {
  if (jobTimer) clearInterval(jobTimer);
  if (server) server.close();
  await closeDB();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

module.exports = app;
