const { dateFilter, money, dateOnly, badRequest } = require("../utils/helpers");
const repo = require("../repositories/reportRepository");
const { csvRow, htmlEscape } = require("../utils/export");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Explicit from/to local range wins; otherwise the global month/year period applies.
function filter(query) {
  if (query.from && query.to) {
    const from = dateOnly(query.from);
    const to = dateOnly(query.to);
    if (from > to) badRequest("The start date must not be after the end date.");
    return { month: null, year: null, from, to, monthOnly: false, custom: true };
  }
  return { ...dateFilter(query), custom: false };
}

function periodLabel(f) {
  if (f.custom) return `${f.from} to ${f.to}`;
  if (f.month && f.year) return `${MONTHS[f.month - 1]} ${f.year}`;
  if (f.year) return `Year ${f.year}`;
  if (f.month) return `${MONTHS[f.month - 1]} (all years)`;
  return "All time";
}

async function overview(uid, query) {
  const f = filter(query);
  const row = (await repo.totals(uid, f)).recordset[0];
  const income = money(row.income);
  const expenses = money(row.expenses);
  return { from: f.from, to: f.to, label: periodLabel(f), income, expenses, net: money(income - expenses), savingsRate: income ? money((income - expenses) * 100 / income) : 0 };
}

async function cashFlow(uid, query) {
  const f = dateFilter(query);
  const rows = await repo.cashFlow(uid, f.year);
  return rows.recordset.map((x) => ({
    year: x.year,
    month: x.month,
    label: `${MONTHS[x.month - 1]} ${x.year}`,
    income: money(x.income),
    expenses: money(x.expenses),
    net: money(x.income - x.expenses),
  }));
}

async function categories(uid, query) {
  const f = filter(query);
  const rows = await repo.categories(uid, f);
  return rows.recordset.map((x) => ({ category: x.category, amount: money(x.amount) }));
}

async function budgetPerformance(uid, query) {
  const f = dateFilter(query);
  const rows = await repo.budgets(uid, f.month, f.year);
  return rows.recordset.map((x) => ({
    category: x.category,
    month: x.month,
    year: x.year,
    budget: money(x.budget),
    spent: money(x.spent),
    variance: money(x.budget - x.spent),
  }));
}

async function savings(uid) {
  const rows = await repo.savings(uid);
  return rows.recordset.map((x) => ({
    name: x.name,
    target: money(x.target),
    saved: money(x.saved),
    progress: Number(x.target) ? money((Number(x.saved) / Number(x.target)) * 100) : 0,
    status: x.status,
  }));
}

async function toCsv(uid, query) {
  const [view, cats, budget] = await Promise.all([overview(uid, query), categories(uid, query), budgetPerformance(uid, query)]);
  const lines = [csvRow(["Type", "Label", "Amount"])];
  lines.push(csvRow(["Period", view.label, ""]));
  lines.push(csvRow(["Overview", "Income", view.income]), csvRow(["Overview", "Expenses", view.expenses]), csvRow(["Overview", "Net", view.net]));
  cats.forEach((c) => lines.push(csvRow(["Category", c.category, c.amount])));
  budget.forEach((b) => lines.push(csvRow(["Budget", `${b.category} ${b.month}/${b.year}`, `${b.spent}/${b.budget}`])));
  return `﻿${lines.join("\r\n")}`;
}

async function toHtml(uid, query) {
  const [view, cats, budget] = await Promise.all([overview(uid, query), categories(uid, query), budgetPerformance(uid, query)]);
  const catItems = cats.map((c) => `<li>${htmlEscape(c.category)}: ${htmlEscape(c.amount)} EGP</li>`).join("");
  const budgetItems = budget.map((b) => `<li>${htmlEscape(b.category)} (${b.month}/${b.year}): ${htmlEscape(b.spent)} / ${htmlEscape(b.budget)} EGP</li>`).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>FINORA Report</title></head><body>
    <h1>FINORA financial report</h1>
    <p>Period: ${htmlEscape(view.label)}</p>
    <p>Income ${htmlEscape(view.income)} EGP · Expenses ${htmlEscape(view.expenses)} EGP · Net ${htmlEscape(view.net)} EGP</p>
    <h2>Categories</h2><ul>${catItems}</ul>
    <h2>Budgets</h2><ul>${budgetItems}</ul>
    </body></html>`;
}

module.exports = { overview, cashFlow, categories, budgetPerformance, savings, toCsv, toHtml };
