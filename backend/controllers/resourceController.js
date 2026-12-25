const { asyncRoute, userId } = require("../utils/helpers");
const goals = require("../services/goalService");
const reports = require("../services/reportService");
const settings = require("../services/settingsService");
const notifications = require("../services/notificationService");
const recurring = require("../services/recurringService");

const goal = {
  list: asyncRoute(async (req, res) => res.json(await goals.list(userId(req)))),
  contributions: asyncRoute(async (req, res) => res.json(await goals.contributions(userId(req), req.params.id, req.query))),
  get: asyncRoute(async (req, res) => res.json(await goals.get(userId(req), req.params.id))),
  create: asyncRoute(async (req, res) => res.status(201).json(await goals.save(userId(req), req.body))),
  update: asyncRoute(async (req, res) => res.json(await goals.save(userId(req), req.body, req.params.id))),
  remove: asyncRoute(async (req, res) => {
    await goals.remove(userId(req), req.params.id);
    res.status(204).end();
  }),
  contribute: asyncRoute(async (req, res) => res.status(201).json(await goals.contribute(userId(req), req.params.id, req.body || {}))),
};

const report = {
  overview: asyncRoute(async (req, res) => res.json(await reports.overview(userId(req), req.query))),
  cashFlow: asyncRoute(async (req, res) => res.json(await reports.cashFlow(userId(req), req.query))),
  categories: asyncRoute(async (req, res) => res.json(await reports.categories(userId(req), req.query))),
  budgets: asyncRoute(async (req, res) => res.json(await reports.budgetPerformance(userId(req), req.query))),
  savings: asyncRoute(async (req, res) => res.json(await reports.savings(userId(req)))),
  csv: asyncRoute(async (req, res) => {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=\"finora-report.csv\"");
    res.send(await reports.toCsv(userId(req), req.query));
  }),
  html: asyncRoute(async (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=\"finora-report.html\"");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(await reports.toHtml(userId(req), req.query));
  }),
};

const setting = {
  profile: asyncRoute(async (req, res) => res.json(await settings.profile(userId(req)))),
  updateProfile: asyncRoute(async (req, res) => res.json(await settings.updateProfile(userId(req), req.body || {}))),
  password: asyncRoute(async (req, res) => res.json(await settings.updatePassword(userId(req), req.body || {}))),
  preferences: asyncRoute(async (req, res) => res.json(await settings.updatePreferences(userId(req), req.body || {}))),
  legacyProfile: asyncRoute(async (req, res) => {
    await settings.updateProfile(userId(req), req.body || {});
    await settings.updatePreferences(userId(req), req.body || {});
    res.json({ message: "Profile updated." });
  }),
};

const notification = {
  list: asyncRoute(async (req, res) => res.json(await notifications.list(userId(req)))),
  readAll: asyncRoute(async (req, res) => {
    await notifications.markAll(userId(req));
    res.json({ message: "All notifications marked as read." });
  }),
  read: asyncRoute(async (req, res) => {
    await notifications.markRead(userId(req), req.params.id);
    res.json({ message: "Marked as read." });
  }),
  remove: asyncRoute(async (req, res) => {
    await notifications.remove(userId(req), req.params.id);
    res.status(204).end();
  }),
};

const schedule = {
  list: asyncRoute(async (req, res) => res.json(await recurring.list(userId(req), req.query))),
  history: asyncRoute(async (req, res) => res.json(await recurring.history())),
  setActive: asyncRoute(async (req, res) => res.json(await recurring.setActive(userId(req), req.params.kind, req.params.id, req.body?.active))),
  update: asyncRoute(async (req, res) => res.json(await recurring.update(userId(req), req.params.kind, req.params.id, req.body || {}))),
};

module.exports = { goal, report, setting, notification, schedule };
