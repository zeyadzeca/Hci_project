const { sql, query } = require("./db");

const spentSql = `COALESCE((SELECT SUM(e.Amount) FROM dbo.Expenses e
  WHERE e.UserID=b.UserID AND e.CategoryID=b.CategoryID
    AND YEAR(e.ExpenseDate)=b.BudgetYear AND MONTH(e.ExpenseDate)=b.BudgetMonth),0)`;

function list(uid, month, year) {
  return query(
    `SELECT b.BudgetID id, c.CategoryName category, b.BudgetAmount [limit], b.BudgetMonth month, b.BudgetYear year, ${spentSql} spent
     FROM dbo.Budgets b JOIN dbo.Categories c ON c.CategoryID=b.CategoryID
     WHERE b.UserID=@uid
       AND (@month IS NULL OR b.BudgetMonth=@month)
       AND (@year IS NULL OR b.BudgetYear=@year)
     ORDER BY b.BudgetYear DESC, b.BudgetMonth DESC, c.CategoryName ASC`,
    [
      ["uid", sql.BigInt, uid],
      ["month", sql.TinyInt, month],
      ["year", sql.SmallInt, year],
    ]
  );
}

function update(uid, id, categoryId, amount) {
  return query(
    "UPDATE dbo.Budgets SET CategoryID=@cat,BudgetAmount=@amount,UpdatedAt=SYSUTCDATETIME() WHERE BudgetID=@id AND UserID=@uid",
    [
      ["id", sql.BigInt, id],
      ["uid", sql.BigInt, uid],
      ["cat", sql.BigInt, categoryId],
      ["amount", sql.Decimal(19, 2), amount],
    ]
  );
}

function insert(uid, categoryId, amount, month, year) {
  return query(
    "INSERT dbo.Budgets(UserID,CategoryID,BudgetAmount,BudgetMonth,BudgetYear) OUTPUT INSERTED.BudgetID id VALUES(@uid,@cat,@amount,@month,@year)",
    [
      ["uid", sql.BigInt, uid],
      ["cat", sql.BigInt, categoryId],
      ["amount", sql.Decimal(19, 2), amount],
      ["month", sql.TinyInt, month],
      ["year", sql.SmallInt, year],
    ]
  );
}

function remove(uid, id) {
  return query("DELETE dbo.Budgets WHERE BudgetID=@id AND UserID=@uid", [
    ["id", sql.BigInt, id],
    ["uid", sql.BigInt, uid],
  ]);
}

function usage(executor, uid, categoryId, month, year) {
  return query(
    `SELECT b.BudgetID, b.BudgetAmount, c.CategoryName, ${spentSql} spent
     FROM dbo.Budgets b JOIN dbo.Categories c ON c.CategoryID=b.CategoryID
     WHERE b.UserID=@uid AND b.CategoryID=@cat AND b.BudgetMonth=@month AND b.BudgetYear=@year`,
    [
      ["uid", sql.BigInt, uid],
      ["cat", sql.BigInt, categoryId],
      ["month", sql.TinyInt, month],
      ["year", sql.SmallInt, year],
    ],
    executor
  );
}

module.exports = { list, update, insert, remove, usage };
