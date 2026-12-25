const sql = require("mssql/msnodesqlv8");

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const userId = (req) => Number(req.userId);

function badRequest(message) {
  const e = new Error(message);
  e.status = 400;
  throw e;
}

function dateOnly(value) {
  if (!value) return new Date().toISOString().slice(0, 10);
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const date = String(value).slice(0, 10);
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    badRequest("Enter a valid date in YYYY-MM-DD format.");
  }
  return date;
}

function validAmount(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 9999999999999999 || !/^\d+(\.\d{1,2})?$/.test(String(v))) {
    badRequest("Amount must be a positive number with at most two decimal places.");
  }
  return n;
}

function requiredText(value, field, max = 150) {
  const text = String(value || "").trim();
  if (!text) {
    const e = new Error(`${field} is required.`);
    e.status = 400;
    throw e;
  }
  if (text.length > max) {
    const e = new Error(`${field} is too long.`);
    e.status = 400;
    throw e;
  }
  return text;
}

function optionalText(value, field, max = 1000) {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value).trim();
  if (text.length > max) badRequest(`${field} is too long.`);
  return text || null;
}

function period(query) {
  const now = new Date();
  const month = query.month === undefined ? now.getMonth() + 1 : Number(query.month);
  const year = query.year === undefined ? now.getFullYear() : Number(query.year);
  if (!Number.isInteger(month) || !Number.isInteger(year) || month < 1 || month > 12 || year < 2000 || year > 2100) {
    badRequest("Invalid month or year.");
  }
  return { month, year };
}

const pad2 = (n) => String(n).padStart(2, "0");

// Optional global period filter. month/year are each independently optional;
// both absent means no date restriction. Month+year and year-only produce a
// sargable [from,to] range; month-only is matched with MONTH(date)=@gmonth.
function dateFilter(query = {}) {
  const hasMonth = query.month !== undefined && query.month !== null && query.month !== "";
  const hasYear = query.year !== undefined && query.year !== null && query.year !== "";
  if (!hasMonth && !hasYear) return { month: null, year: null, from: null, to: null, monthOnly: false };
  const month = hasMonth ? Number(query.month) : null;
  const year = hasYear ? Number(query.year) : null;
  if ((month !== null && (!Number.isInteger(month) || month < 1 || month > 12)) ||
      (year !== null && (!Number.isInteger(year) || year < 2000 || year > 2100))) {
    badRequest("Invalid month or year.");
  }
  let from = null;
  let to = null;
  if (month && year) {
    from = `${year}-${pad2(month)}-01`;
    to = `${year}-${pad2(month)}-${pad2(new Date(Date.UTC(year, month, 0)).getUTCDate())}`;
  } else if (year) {
    from = `${year}-01-01`;
    to = `${year}-12-31`;
  }
  return { month, year, from, to, monthOnly: !!month && !year };
}

function addInterval(dateStr, frequency, intervalValue = 1) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const n = Math.max(1, Number(intervalValue) || 1);
  if (frequency === "DAILY") d.setUTCDate(d.getUTCDate() + n);
  else if (frequency === "WEEKLY") d.setUTCDate(d.getUTCDate() + 7 * n);
  else if (frequency === "MONTHLY") d.setUTCMonth(d.getUTCMonth() + n);
  else if (frequency === "YEARLY") d.setUTCFullYear(d.getUTCFullYear() + n);
  else {
    const e = new Error("Invalid frequency.");
    e.status = 400;
    throw e;
  }
  return d.toISOString().slice(0, 10);
}

function money(v) {
  return Number(Number(v || 0).toFixed(2));
}

async function findCategory(p, user, name, type) {
  const r = await p
    .request()
    .input("user", sql.BigInt, user)
    .input("name", sql.NVarChar(80), name)
    .input("type", sql.VarChar(10), type)
    .query(
      `SELECT TOP 1 CategoryID FROM dbo.Categories
       WHERE CategoryType=@type AND IsActive=1 AND CategoryName=@name AND (UserID=@user OR UserID IS NULL)
       ORDER BY CASE WHEN UserID=@user THEN 0 ELSE 1 END`
    );
  if (!r.recordset[0]) {
    const e = new Error("Invalid category for this transaction.");
    e.status = 400;
    throw e;
  }
  return r.recordset[0].CategoryID;
}

module.exports = {
  sql,
  asyncRoute,
  userId,
  dateOnly,
  validAmount,
  requiredText,
  optionalText,
  badRequest,
  period,
  dateFilter,
  addInterval,
  money,
  findCategory,
};
