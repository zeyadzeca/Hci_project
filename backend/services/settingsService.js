const bcrypt = require("bcrypt");
const users = require("../repositories/userRepository");
const { badRequest } = require("../utils/helpers");

async function profile(uid) {
  const r = await users.findProfile(uid);
  if (!r.recordset[0]) {
    const e = new Error("User not found.");
    e.status = 404;
    throw e;
  }
  return r.recordset[0];
}

async function updateProfile(uid, body) {
  const name = body.fullName?.trim() || body.name?.trim();
  const email = body.email?.trim().toLowerCase();
  if ((body.fullName !== undefined || body.name !== undefined) && (!name || name.length > 100)) badRequest("Enter a name of up to 100 characters.");
  if (body.email !== undefined && (!email || email.length > 254 || !/^.+@.+\..+$/.test(email))) badRequest("Enter a valid email address.");
  try {
    await users.updateProfile(uid, name || null, email || null);
  } catch (err) {
    if (err.number === 2627 || err.number === 2601) {
      const e = new Error("An account with this email already exists.");
      e.status = 409;
      throw e;
    }
    throw err;
  }
  return { message: "Profile updated." };
}

async function updatePreferences(uid, body) {
  if (body.currency !== undefined && body.currency !== "EGP") badRequest("Only EGP is currently supported.");
  if (body.theme !== undefined && !["light", "dark", "system"].includes(body.theme)) badRequest("Invalid theme.");
  if (body.language !== undefined && !["en", "ar"].includes(body.language)) badRequest("Invalid language.");
  if (body.notificationsEnabled !== undefined && typeof body.notificationsEnabled !== "boolean") badRequest("NotificationsEnabled must be a boolean.");
  await users.updatePreferences(
    uid,
    body.currency || "EGP",
    body.theme || "light",
    body.language || "en",
    body.notificationsEnabled === false ? 0 : 1
  );
  return { message: "Preferences updated." };
}

async function updatePassword(uid, body) {
  if (!body.currentPassword || body.currentPassword.length > 128 || !body.newPassword || body.newPassword.length < 8 || body.newPassword.length > 128) {
    const e = new Error("Current password and a new password between 8 and 128 characters are required.");
    e.status = 400;
    throw e;
  }
  const r = await users.passwordHash(uid);
  if (!r.recordset[0] || !(await bcrypt.compare(body.currentPassword, r.recordset[0].PasswordHash))) {
    const e = new Error("Current password is incorrect.");
    e.status = 400;
    throw e;
  }
  await users.setPassword(uid, await bcrypt.hash(body.newPassword, 12));
  return { message: "Password updated." };
}

module.exports = { profile, updateProfile, updatePreferences, updatePassword };
