const { asyncRoute, userId } = require("../utils/helpers");
const finance = require("../services/financeService");

function recordController(kind) {
  return {
    list: asyncRoute(async (req, res) => res.json(await finance.listRecords(userId(req), kind, req.query))),
    get: asyncRoute(async (req, res) => res.json(await finance.getRecord(userId(req), kind, req.params.id))),
    create: asyncRoute(async (req, res) => res.status(201).json(await finance.saveRecord(userId(req), kind, req.body))),
    update: asyncRoute(async (req, res) => res.json(await finance.saveRecord(userId(req), kind, req.body, req.params.id))),
    remove: asyncRoute(async (req, res) => {
      await finance.deleteRecord(userId(req), kind, req.params.id);
      res.status(204).end();
    }),
  };
}

const categories = asyncRoute(async (req, res) => res.json(await finance.categories(userId(req), req.query.type)));
const list = asyncRoute(async (req, res) => res.json(await finance.listBudgets(userId(req), req.query)));
const create = asyncRoute(async (req, res) => res.status(201).json(await finance.saveBudget(userId(req), req.body)));
const update = asyncRoute(async (req, res) => res.json(await finance.saveBudget(userId(req), req.body, req.params.id)));
const remove = asyncRoute(async (req, res) => {
  await finance.deleteBudget(userId(req), req.params.id);
  res.status(204).end();
});

module.exports = {
  expenses: recordController("expense"),
  income: recordController("income"),
  categories,
  budgets: { list, create, update, remove },
};
