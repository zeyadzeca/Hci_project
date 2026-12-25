const categories = require("../repositories/categoryRepository");
const records = require("../repositories/recordRepository");
const budgets = require("../repositories/budgetRepository");
const notifications = require("../repositories/notificationRepository");
const { withTransaction, connectDB } = require("../repositories/db");
const { validAmount, dateOnly, requiredText, optionalText, period, dateFilter, addInterval, badRequest } = require("../utils/helpers");

async function categoryId(uid, name, type) {
  const r = await categories.findOwned(uid, name, type);
  if (!r.recordset[0]) badRequest("Invalid category for this transaction.");
  return r.recordset[0].CategoryID;
}

async function listCategories(uid, type) {
  return (await categories.list(uid, type)).recordset;
}

function notFound(message) {
  const e = new Error(message);
  e.status = 404;
  throw e;
}

function filters(uid, query) {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 50));
  const search = query.search ? optionalText(query.search, "Search", 150) : null;
  const from = query.from ? dateOnly(query.from) : null;
  const to = query.to ? dateOnly(query.to) : null;
  if (from && to && from > to) badRequest("The start date must not be after the end date.");
  const g = dateFilter(query);
  return {
    uid,
    gfrom: g.from,
    gto: g.to,
    gmonth: g.monthOnly ? g.month : null,
    search,
    searchLike: search ? `%${search}%` : null,
    category: query.category || null,
    from,
    to,
    offset: (page - 1) * pageSize,
    limit: pageSize,
    sort: ["date", "amount", "name"].includes(query.sort) ? query.sort : "date",
    direction: String(query.direction).toUpperCase() === "ASC" ? "ASC" : "DESC",
    page,
    pageSize,
  };
}

async function listRecords(uid, kind, query) {
  const f = filters(uid, query);
  const items = await records.list(kind, f);
  const total = await records.totals(kind, f);
  return { items: items.recordset, total: total.recordset[0].total, sum: total.recordset[0].monthlyTotal, page: f.page, pageSize: f.pageSize };
}

async function getRecord(uid, kind, id) {
  const r = await records.get(kind, uid, id);
  if (!r.recordset[0]) notFound(kind === "expense" ? "Expense not found." : "Income record not found.");
  return r.recordset[0];
}

async function saveRecord(uid, kind, body = {}, id) {
  const type = kind === "expense" ? "EXPENSE" : "INCOME";
  const cat = await categoryId(uid, body.category, type);
  const title = requiredText(body.name, "Name");
  const amount = validAmount(body.amount);
  const date = dateOnly(body.date);
  const notes = optionalText(body.note, "Note", 1000);
  const frequency = String(body.frequency || "").toUpperCase();
  const recurring = !id && body.recurring === true;
  if (recurring && !["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(frequency)) badRequest("Invalid recurring frequency.");
  const endDate = body.endDate ? dateOnly(body.endDate) : null;
  if (recurring && endDate && endDate < date) badRequest("The recurring end date must not be before its start date.");
  const row = { id, uid, categoryId: cat, title, amount, date, notes };

  if (recurring) {
    id = await withTransaction(async (tx) => {
      const inserted = await records.insert(kind, row, tx);
      await records.insertSchedule(kind, { ...row, frequency, endDate, next: addInterval(date, frequency) }, tx);
      return inserted.recordset[0].id;
    });
  } else if (id) {
    const updated = await records.update(kind, row);
    if (!updated.rowsAffected[0]) notFound(kind === "expense" ? "Expense not found." : "Income record not found.");
  } else {
    id = (await records.insert(kind, row)).recordset[0].id;
  }
  if (kind === "expense") await checkBudgetAlerts(await connectDB(), uid, cat, date);
  return { id };
}

async function deleteRecord(uid, kind, id) {
  const r = await records.remove(kind, uid, id);
  if (!r.rowsAffected[0]) notFound(kind === "expense" ? "Expense not found." : "Income record not found.");
}

async function listBudgets(uid, query) {
  const g = dateFilter(query);
  const r = await budgets.list(uid, g.month, g.year);
  return r.recordset.map((b) => {
    const remaining = Number(b.limit) - Number(b.spent);
    const utilization = Number(b.limit) ? (Number(b.spent) / Number(b.limit)) * 100 : 0;
    return { ...b, remaining, utilization, warning: utilization >= 80 };
  });
}

async function saveBudget(uid, body = {}, id) {
  const cat = await categoryId(uid, body.category, "EXPENSE");
  const amount = validAmount(body.limit);
  const { month, year } = period(body);
  try {
    if (id) {
      const r = await budgets.update(uid, id, cat, amount);
      if (!r.rowsAffected[0]) notFound("Budget not found.");
      return { id: Number(id) };
    }
    const r = await budgets.insert(uid, cat, amount, month, year);
    return { id: r.recordset[0].id };
  } catch (err) {
    if (err.number === 2627 || err.number === 2601) {
      const e = new Error("A budget already exists for this category and month.");
      e.status = 409;
      throw e;
    }
    throw err;
  }
}

async function deleteBudget(uid, id) {
  const r = await budgets.remove(uid, id);
  if (!r.rowsAffected[0]) notFound("Budget not found.");
}

async function checkBudgetAlerts(executor, userId, categoryId, transactionDate) {
  const date = new Date(`${transactionDate || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const r = await budgets.usage(executor, userId, categoryId, date.getUTCMonth() + 1, date.getUTCFullYear());
  const row = r.recordset[0];
  if (!row || !Number(row.BudgetAmount)) return;
  const pct = (Number(row.spent) / Number(row.BudgetAmount)) * 100;
  if (pct >= 100) {
    await notifications.insert(executor, userId, "Budget exceeded", `${row.CategoryName} is over the monthly limit.`, "BUDGET_EXCEEDED", "BUDGET", row.BudgetID);
  } else if (pct >= 80) {
    await notifications.insert(executor, userId, "Budget warning", `${row.CategoryName} has used ${pct.toFixed(0)}% of the monthly limit.`, "BUDGET_WARNING", "BUDGET", row.BudgetID);
  }
}

module.exports = { categories: listCategories, listRecords, getRecord, saveRecord, deleteRecord, listBudgets, saveBudget, deleteBudget, checkBudgetAlerts };
