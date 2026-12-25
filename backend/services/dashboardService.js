const { dateFilter, money } = require("../utils/helpers");
const repo = require("../repositories/dashboardRepository");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function trendLabel(r) {
  if (r.day) return `Day ${r.day}`;
  if (r.year && r.month) return `${MONTHS[r.month - 1]} ${r.year}`;
  return String(r.bucket ?? "");
}

async function summary(uid, query) {
  const f = dateFilter(query);
  const row = (await repo.summary(uid, f)).recordset[0];
  const monthlyIncome = money(row.periodIncome);
  const monthlyExpenses = money(row.periodExpenses);
  return {
    monthlyIncome,
    monthlyExpenses,
    netSavings: money(monthlyIncome - monthlyExpenses),
    totalBalance: money(money(row.totalIncome) - money(row.totalExpenses)),
    period: { month: f.month, year: f.year },
  };
}

async function trends(uid, query) {
  const f = dateFilter(query);
  const rows = await repo.trends(uid, f);
  return rows.recordset.map((x) => ({
    label: trendLabel(x),
    year: x.year ?? f.year ?? null,
    month: x.month ?? f.month ?? null,
    day: x.day ?? null,
    income: money(x.income),
    expenses: money(x.expenses),
  }));
}

async function spendingByCategory(uid, query) {
  const f = dateFilter(query);
  const rows = await repo.spending(uid, f);
  return rows.recordset.map((x) => ({ category: x.category, amount: money(x.amount) }));
}

async function recentTransactions(uid, query) {
  const limit = Math.min(20, Math.max(1, Number(query.limit) || 8));
  const f = dateFilter(query);
  return (await repo.recent(uid, limit, f)).recordset;
}

module.exports = { summary, trends, spendingByCategory, recentTransactions };
