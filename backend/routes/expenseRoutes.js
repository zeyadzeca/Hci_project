const express = require("express");
const auth = require("../middleware/auth");
const { asyncRoute, userId } = require("../utils/helpers");
const categories = require("../services/expenseCategoryService");
const schedules = require("../services/expenseRecurringService");
const incomeSchedules = require("../services/incomeRecurringService");

const router = express.Router();

router.get("/expense-categories", auth, asyncRoute(async (req, res) => res.json(await categories.list(userId(req)))));
router.post("/expense-categories", auth, asyncRoute(async (req, res) => res.status(201).json(await categories.create(userId(req), req.body || {}))));
router.put("/expense-categories/:id", auth, asyncRoute(async (req, res) => res.json(await categories.update(userId(req), req.params.id, req.body || {}))));
router.delete("/expense-categories/:id", auth, asyncRoute(async (req, res) => res.json(await categories.remove(userId(req), req.params.id))));

router.put("/recurring/expenses/:id", auth, asyncRoute(async (req, res) => res.json(await schedules.update(userId(req), req.params.id, req.body || {}))));
router.post("/expenses/:id/recurring", auth, asyncRoute(async (req, res) => res.status(201).json(await schedules.createFromExpense(userId(req), req.params.id, req.body || {}))));
router.post("/income/:id/recurring", auth, asyncRoute(async (req, res) => res.status(201).json(await incomeSchedules.createFromIncome(userId(req), req.params.id, req.body || {}))));

module.exports = router;