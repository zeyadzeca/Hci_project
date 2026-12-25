function env(name, fallback) {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
}

module.exports = {
  port: Number(env("PORT", 5000)),
  nodeEnv: env("NODE_ENV", "development"),
  jwtSecret: env("JWT_SECRET", ""),
  jwtExpiresIn: env("JWT_EXPIRES_IN", "7d"),
  clientOrigin: env("CLIENT_ORIGIN", "http://localhost:4200"),
  dbConnectionString: env("DB_CONNECTION_STRING", ""),
  recurringIntervalMs: Number(env("RECURRING_INTERVAL_MS", 60000)),
  smtpHost: env("SMTP_HOST", ""),
  smtpFrom: env("SMTP_FROM", ""),
};
