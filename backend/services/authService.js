const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const env = require("../config/environment");
const users = require("../repositories/userRepository");
const { withTransaction } = require("../repositories/db");

const issueToken = (id) => jwt.sign({ sub: String(id) }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

function mapUser(u) {
  return { id: u.UserID ?? u.id, name: u.FullName ?? u.name, email: u.Email ?? u.email };
}

function invalid(message, status = 400) {
  const e = new Error(message);
  e.status = status;
  throw e;
}

async function register({ fullName, email, password }) {
  if (!fullName?.trim() || fullName.trim().length > 100 || !email?.trim() || email.trim().length > 254 || !/^.+@.+\..+$/.test(email) || !password || password.length < 8 || password.length > 128) {
    invalid("Enter a valid name, email, and password between 8 and 128 characters.");
  }
  const hash = await bcrypt.hash(password, 12);
  try {
    const r = await users.insertUser(fullName.trim(), email.trim().toLowerCase(), hash);
    const u = r.recordset[0];
    return { token: issueToken(u.UserID), user: mapUser(u) };
  } catch (err) {
    if (err.number === 2601 || err.number === 2627) invalid("An account with this email already exists.", 409);
    throw err;
  }
}

async function login({ email, password }) {
  if (!email || !password || email.length > 254 || password.length > 128) invalid("Valid email and password are required.");
  const r = await users.findAuthByEmail(email.trim().toLowerCase());
  const u = r.recordset[0];
  if (!u || !(await bcrypt.compare(password, u.PasswordHash))) invalid("Invalid email or password.", 401);
  return { token: issueToken(u.UserID), user: mapUser(u) };
}

async function me(uid) {
  const r = await users.findMe(uid);
  if (!r.recordset[0]) invalid("User not found.", 404);
  return r.recordset[0];
}

async function forgotPassword() {
  if (!env.smtpHost || !env.smtpFrom) {
    invalid("Password reset is unavailable because no secure email delivery provider is configured.", 503);
  }
  invalid("Password reset delivery is not implemented for the configured provider.", 503);
}

async function resetPassword({ token, password }) {
  if (!token || !password || password.length < 8 || password.length > 128) {
    invalid("A valid token and a password between 8 and 128 characters are required.");
  }
  const tokenHash = crypto.createHash("sha256").update(String(token)).digest("hex");
  return withTransaction(async (tx) => {
    const found = await users.findResetToken(tokenHash, tx);
    if (!found.recordset[0]) invalid("Reset token is invalid or expired.");
    const hash = await bcrypt.hash(password, 12);
    await users.setPassword(found.recordset[0].UserID, hash, tx);
    await users.consumeResetToken(found.recordset[0].TokenID, tx);
    return { message: "Password updated. You can sign in with the new password." };
  });
}

module.exports = { register, login, me, forgotPassword, resetPassword, issueToken };
