const { sql, query } = require("./db");

// f = { month, year, from, to, monthOnly } from utils/helpers.dateFilter
function inputs(uid, f) {
  return [
    ["uid", sql.BigInt, uid],
    ["gfrom", sql.Date, f.from],
    ["gto", sql.Date, f.to],
    ["gmonth", sql.TinyInt, f.monthOnly ? f.month : null],
  ];
}

// Sargable range for month+year / year-only; MONTH() match for month-only; none for all-time.
function pred(col) {
  return `(@gfrom IS NULL OR ${col} >= @gfrom) AND (@gto IS NULL OR ${col} <= @gto) AND (@gmonth IS NULL OR MONTH(${col})=@gmonth)`;
}

function summary(uid, f) {
  return query(
    `SELECT
       COALESCE((SELECT SUM(Amount) FROM dbo.Income WHERE UserID=@uid AND ${pred("IncomeDate")}),0) periodIncome,
       COALESCE((SELECT SUM(Amount) FROM dbo.Income WHERE UserID=@uid),0) totalIncome,
       COALESCE((SELECT SUM(Amount) FROM dbo.Expenses WHERE UserID=@uid AND ${pred("ExpenseDate")}),0) periodExpenses,
       COALESCE((SELECT SUM(Amount) FROM dbo.Expenses WHERE UserID=@uid),0) totalExpenses`,
    inputs(uid, f)
  );
}

function trends(uid, f) {
  if (f.monthOnly) {
    // Same month number across every available year.
    return query(
      `SELECT yr year, mo month, 0 day,
              COALESCE(SUM(CASE WHEN src='i' THEN amt END),0) income,
              COALESCE(SUM(CASE WHEN src='e' THEN amt END),0) expenses
       FROM (
         SELECT 'i' src, YEAR(IncomeDate) yr, MONTH(IncomeDate) mo, Amount amt FROM dbo.Income
         WHERE UserID=@uid AND MONTH(IncomeDate)=@gmonth
         UNION ALL
         SELECT 'e', YEAR(ExpenseDate), MONTH(ExpenseDate), Amount FROM dbo.Expenses
         WHERE UserID=@uid AND MONTH(ExpenseDate)=@gmonth
       ) x GROUP BY yr, mo ORDER BY yr, mo`,
      inputs(uid, f)
    );
  }
  if (f.month && f.year) {
    // Daily breakdown inside the selected month.
    return query(
      `SELECT d day,
              COALESCE(SUM(CASE WHEN src='i' THEN amt END),0) income,
              COALESCE(SUM(CASE WHEN src='e' THEN amt END),0) expenses
       FROM (
         SELECT 'i' src, DAY(IncomeDate) d, Amount amt FROM dbo.Income
         WHERE UserID=@uid AND IncomeDate BETWEEN @gfrom AND @gto
         UNION ALL
         SELECT 'e', DAY(ExpenseDate), Amount FROM dbo.Expenses
         WHERE UserID=@uid AND ExpenseDate BETWEEN @gfrom AND @gto
       ) x GROUP BY d ORDER BY d`,
      inputs(uid, f)
    );
  }
  if (f.year) {
    // Monthly breakdown inside the selected year.
    return query(
      `SELECT m.n month, 0 day,
              COALESCE((SELECT SUM(Amount) FROM dbo.Income WHERE UserID=@uid AND YEAR(IncomeDate)=@year AND MONTH(IncomeDate)=m.n),0) income,
              COALESCE((SELECT SUM(Amount) FROM dbo.Expenses WHERE UserID=@uid AND YEAR(ExpenseDate)=@year AND MONTH(ExpenseDate)=m.n),0) expenses
       FROM (SELECT 1 n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
             UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12) m
       ORDER BY m.n`,
      [...inputs(uid, f), ["year", sql.SmallInt, f.year]]
    );
  }
  // All time: trailing 12 months.
  const now = new Date();
  const month = now.getUTCMonth() + 1;
  const year = now.getUTCFullYear();
  return query(
    `WITH months AS (
       SELECT 0 n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5
         UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11
     ),
     periods AS (
       SELECT YEAR(DATEADD(MONTH, -n, DATEFROMPARTS(@year,@month,1))) y,
              MONTH(DATEADD(MONTH, -n, DATEFROMPARTS(@year,@month,1))) m
       FROM months
     )
     SELECT p.y year, p.m month, 0 day,
            COALESCE((SELECT SUM(Amount) FROM dbo.Income i WHERE i.UserID=@uid AND YEAR(i.IncomeDate)=p.y AND MONTH(i.IncomeDate)=p.m),0) income,
            COALESCE((SELECT SUM(Amount) FROM dbo.Expenses e WHERE e.UserID=@uid AND YEAR(e.ExpenseDate)=p.y AND MONTH(e.ExpenseDate)=p.m),0) expenses
     FROM periods p ORDER BY p.y, p.m`,
    [...inputs(uid, f), ["month", sql.TinyInt, month], ["year", sql.SmallInt, year]]
  );
}

function spending(uid, f) {
  return query(
    `SELECT c.CategoryName category, COALESCE(SUM(e.Amount),0) amount
     FROM dbo.Expenses e JOIN dbo.Categories c ON c.CategoryID=e.CategoryID
     WHERE e.UserID=@uid AND ${pred("e.ExpenseDate")}
     GROUP BY c.CategoryName HAVING SUM(e.Amount) > 0 ORDER BY amount DESC`,
    inputs(uid, f)
  );
}

function recent(uid, limit, f) {
  return query(
    `SELECT TOP (@limit) * FROM (
       SELECT e.ExpenseID id, e.Title name, c.CategoryName category, e.Amount amount, e.ExpenseDate date, 'expense' kind
       FROM dbo.Expenses e JOIN dbo.Categories c ON c.CategoryID=e.CategoryID
       WHERE e.UserID=@uid AND ${pred("e.ExpenseDate")}
       UNION ALL
       SELECT i.IncomeID, i.Title, c.CategoryName, i.Amount, i.IncomeDate, 'income'
       FROM dbo.Income i JOIN dbo.Categories c ON c.CategoryID=i.CategoryID
       WHERE i.UserID=@uid AND ${pred("i.IncomeDate")}
     ) t ORDER BY date DESC, id DESC`,
    [...inputs(uid, f), ["limit", sql.Int, limit]]
  );
}

module.exports = { summary, trends, spending, recent };
