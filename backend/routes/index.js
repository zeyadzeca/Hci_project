const express = require("express");
const authRoutes = require("./authRoutes");
const dashboardRoutes = require("./dashboardRoutes");
const finance = require("./financeRoutes");
const resources = require("./resourceRoutes");

const router = express.Router();
router.use("/auth", authRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/expenses", finance.expenses);
router.use("/income", finance.income);
router.use("/categories", finance.categories);
router.use("/budgets", finance.budgets);
router.use("/goals", resources.goals);
router.use("/reports", resources.reports);
router.use("/settings", resources.settings);
router.use("/profile", resources.profile);
router.use("/notifications", resources.notifications);
router.use("/recurring", resources.recurring);

router.use(require("./expenseRoutes"));

module.exports = router;
