const express = require("express");
const auth = require("../middleware/auth");
const finance = require("../controllers/financeController");

function records(kind) {
  const router = express.Router();
  const c = finance[kind];
  router.use(auth);
  router.get("/", c.list);
  router.get("/:id", c.get);
  router.post("/", c.create);
  router.put("/:id", c.update);
  router.delete("/:id", c.remove);
  return router;
}

const categories = express.Router();
categories.get("/", auth, finance.categories);
const budgets = express.Router();
budgets.use(auth);
budgets.get("/", finance.budgets.list);
budgets.post("/", finance.budgets.create);
budgets.put("/:id", finance.budgets.update);
budgets.delete("/:id", finance.budgets.remove);

module.exports = { expenses: records("expenses"), income: records("income"), categories, budgets };
