const { asyncRoute, userId } = require("../utils/helpers");
const { badRequest } = require("../utils/helpers");
const authService = require("../services/authService");

const register = asyncRoute(async (req, res) => {
  res.status(201).json(await authService.register(req.body || {}));
});
const login = asyncRoute(async (req, res) => res.json(await authService.login(req.body || {})));
const logout = (_req, res) => res.json({ message: "Signed out." });
const me = asyncRoute(async (req, res) => res.json(await authService.me(userId(req))));
const forgotPassword = asyncRoute(async (req, res) => res.json(await authService.forgotPassword(req.body?.email)));
const resetPassword = asyncRoute(async (req, res) => res.json(await authService.resetPassword(req.body || {})));

function authBody(req) {
  const body = req.body || {};
  if (!body.email || !body.password) badRequest("Valid email and password are required.");
}

module.exports = { register, login, logout, me, forgotPassword, resetPassword, authBody };
