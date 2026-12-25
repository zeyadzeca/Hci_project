const { asyncRoute, userId } = require("../utils/helpers");
const dashboard = require("../services/dashboardService");

const summary = asyncRoute(async (req, res) => res.json(await dashboard.summary(userId(req), req.query)));
const trends = asyncRoute(async (req, res) => res.json(await dashboard.trends(userId(req), req.query)));
const spending = asyncRoute(async (req, res) => res.json(await dashboard.spendingByCategory(userId(req), req.query)));
const recent = asyncRoute(async (req, res) => res.json(await dashboard.recentTransactions(userId(req), req.query)));

module.exports = { summary, trends, spending, recent };
