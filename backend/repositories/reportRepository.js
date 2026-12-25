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

function pred(col) {
  return `(@gfrom IS NULL OR ${col} >= @gfrom) AND (@gto IS NULL OR ${col} <= @gto) AND (@gmonth IS NULL OR MONTH(${col})=@gmonth)`;
}

function totals(uid, f) {
  return query(
    `SELECT
       COALESCE((SELECT SUM(Amount) FROM dbo.Income WHERE UserID=@uid AND ${pred("IncomeDate")}),0) income,
       COALESCE((SELECT SUM(Amount) FROM dbo.Expenses WHERE UserID=@uid AND ${pred("ExpenseDate")}),0) expenses`,
    inputs(uid, f)
  );
}

function cashFlow(uid, year) {
  return query(
    `SELECT years.[year] AS year, m.month AS month,
            COALESCE((SELECT SUM(Amount) FROM dbo.Income WHERE UserID=@uid AND YEAR(IncomeDate)=years.[year] AND MONTH(IncomeDate)=m.month),0) income,
            COALESCE((SELECT SUM(Amount) FROM dbo.Expenses WHERE UserID=@uid AND YEAR(ExpenseDate)=years.[year] AND MONTH(ExpenseDate)=m.month),0) expenses
     FROM (SELECT DISTINCT YEAR(d) AS [year] FROM (
             SELECT IncomeDate AS d FROM dbo.Income WHERE UserID=@uid
             UNION ALL SELECT ExpenseDate AS d FROM dbo.Expenses WHERE UserID=@uid
           ) dates) years
     CROSS JOIN (SELECT 1 month UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
                 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12) m
     WHERE (@year IS NULL OR years.[year]=@year)
     ORDER BY years.[year], m.month`,
    [
      ["uid", sql.BigInt, uid],
      ["year", sql.SmallInt, year],
    ]
  );
}

function categories(uid, f) {
  return query(
    `SELECT c.CategoryName category, COALESCE(SUM(e.Amount),0) amount
     FROM dbo.Expenses e JOIN dbo.Categories c ON c.CategoryID=e.CategoryID
     WHERE e.UserID=@uid AND ${pred("e.ExpenseDate")}
     GROUP BY c.CategoryName ORDER BY amount DESC`,
    inputs(uid, f)
  );
}

function budgets(uid, month, year) {
  return query(
    `SELECT c.CategoryName category, b.BudgetAmount budget, b.BudgetMonth month, b.BudgetYear year,
            COALESCE((SELECT SUM(e.Amount) FROM dbo.Expenses e WHERE e.UserID=b.UserID AND e.CategoryID=b.CategoryID AND YEAR(e.ExpenseDate)=b.BudgetYear AND MONTH(e.ExpenseDate)=b.BudgetMonth),0) spent
     FROM dbo.Budgets b JOIN dbo.Categories c ON c.CategoryID=b.CategoryID
     WHERE b.UserID=@uid
       AND (@month IS NULL OR b.BudgetMonth=@month)
       AND (@year IS NULL OR b.BudgetYear=@year)`,
    [
      ["uid", sql.BigInt, uid],
      ["month", sql.TinyInt, month],
      ["year", sql.SmallInt, year],
    ]
  );
}

function savings(uid) {
  return query(
    `SELECT g.Title name, g.TargetAmount target,
            COALESCE((SELECT SUM(gc.Amount) FROM dbo.GoalContributions gc WHERE gc.GoalID=g.GoalID AND gc.UserID=g.UserID),0) saved,
            g.GoalStatus status
     FROM dbo.Goals g WHERE g.UserID=@uid`,
    [["uid", sql.BigInt, uid]]
  );
}

module.exports = { totals, cashFlow, categories, budgets, savings };
