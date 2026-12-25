const { sql, query } = require("./db");

const KINDS = {
  expense: {
    table: "dbo.Expenses",
    dateCol: "ExpenseDate",
    idCol: "ExpenseID",
    recur: "RecurringExpenseID",
    schedule: "dbo.RecurringExpenses",
  },
  income: {
    table: "dbo.Income",
    dateCol: "IncomeDate",
    idCol: "IncomeID",
    recur: "RecurringIncomeID",
    schedule: "dbo.RecurringIncome",
  },
};

function kindOf(kind) {
  const cfg = KINDS[kind];
  if (!cfg) {
    const e = new Error("Invalid record type.");
    e.status = 400;
    throw e;
  }
  return cfg;
}

const SORTS = { date: "date", amount: "amount", name: "name" };

function list(kind, filters) {
  const cfg = kindOf(kind);
  const sort = SORTS[filters.sort] || "date";
  const direction = filters.direction === "ASC" ? "ASC" : "DESC";
  const orderCol = sort === "date" ? `t.${cfg.dateCol}` : sort === "amount" ? "t.Amount" : "t.Title";
  return query(
    `SELECT t.${cfg.idCol} id, t.Title name, c.CategoryName category, t.Amount amount, t.${cfg.dateCol} date,
            t.Notes note, CAST(CASE WHEN t.${cfg.recur} IS NULL THEN 0 ELSE 1 END AS bit) recurring
     FROM ${cfg.table} t
     JOIN dbo.Categories c ON c.CategoryID=t.CategoryID
     WHERE t.UserID=@uid
       AND (@search IS NULL OR t.Title LIKE @searchLike OR c.CategoryName LIKE @searchLike)
       AND (@category IS NULL OR c.CategoryName=@category)
       AND (@from IS NULL OR t.${cfg.dateCol} >= @from)
       AND (@to IS NULL OR t.${cfg.dateCol} <= @to)
       AND (@gfrom IS NULL OR t.${cfg.dateCol} >= @gfrom)
       AND (@gto IS NULL OR t.${cfg.dateCol} <= @gto)
       AND (@gmonth IS NULL OR MONTH(t.${cfg.dateCol})=@gmonth)
     ORDER BY ${orderCol} ${direction}, t.${cfg.idCol} DESC
     OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    recordInputs(filters)
  );
}

function totals(kind, filters) {
  const cfg = kindOf(kind);
  return query(
    `SELECT COUNT(*) total, COALESCE(SUM(t.Amount),0) monthlyTotal
     FROM ${cfg.table} t JOIN dbo.Categories c ON c.CategoryID=t.CategoryID
     WHERE t.UserID=@uid
       AND (@search IS NULL OR t.Title LIKE @searchLike OR c.CategoryName LIKE @searchLike)
       AND (@category IS NULL OR c.CategoryName=@category)
       AND (@from IS NULL OR t.${cfg.dateCol} >= @from)
       AND (@to IS NULL OR t.${cfg.dateCol} <= @to)
       AND (@gfrom IS NULL OR t.${cfg.dateCol} >= @gfrom)
       AND (@gto IS NULL OR t.${cfg.dateCol} <= @gto)
       AND (@gmonth IS NULL OR MONTH(t.${cfg.dateCol})=@gmonth)`,
    recordInputs(filters).filter(([name]) => name !== "offset" && name !== "limit")
  );
}

function recordInputs(filters) {
  return [
    ["uid", sql.BigInt, filters.uid],
    ["search", sql.NVarChar(150), filters.search],
    ["searchLike", sql.NVarChar(170), filters.searchLike],
    ["category", sql.NVarChar(80), filters.category],
    ["from", sql.Date, filters.from],
    ["to", sql.Date, filters.to],
    ["gfrom", sql.Date, filters.gfrom],
    ["gto", sql.Date, filters.gto],
    ["gmonth", sql.TinyInt, filters.gmonth],
    ["offset", sql.Int, filters.offset],
    ["limit", sql.Int, filters.limit],
  ];
}

function get(kind, uid, id) {
  const cfg = kindOf(kind);
  return query(
    `SELECT t.${cfg.idCol} id, t.Title name, c.CategoryName category, t.Amount amount, t.${cfg.dateCol} date, t.Notes note
     FROM ${cfg.table} t JOIN dbo.Categories c ON c.CategoryID=t.CategoryID
     WHERE t.${cfg.idCol}=@id AND t.UserID=@uid`,
    [
      ["uid", sql.BigInt, uid],
      ["id", sql.BigInt, id],
    ]
  );
}

function update(kind, row, executor) {
  const cfg = kindOf(kind);
  return query(
    `UPDATE ${cfg.table} SET CategoryID=@cat,Title=@title,Amount=@amount,${cfg.dateCol}=@date,Notes=@notes,UpdatedAt=SYSUTCDATETIME()
     WHERE ${cfg.idCol}=@id AND UserID=@uid`,
    rowInputs(row),
    executor
  );
}

function insert(kind, row, executor) {
  const cfg = kindOf(kind);
  return query(
    `INSERT ${cfg.table}(UserID,CategoryID,Title,Amount,${cfg.dateCol},Notes) OUTPUT INSERTED.${cfg.idCol} id VALUES(@uid,@cat,@title,@amount,@date,@notes)`,
    rowInputs(row).filter(([name]) => name !== "id"),
    executor
  );
}

function remove(kind, uid, id) {
  const cfg = kindOf(kind);
  return query(`DELETE ${cfg.table} WHERE ${cfg.idCol}=@id AND UserID=@uid`, [
    ["id", sql.BigInt, id],
    ["uid", sql.BigInt, uid],
  ]);
}

function rowInputs(row) {
  return [
    ["id", sql.BigInt, row.id],
    ["uid", sql.BigInt, row.uid],
    ["cat", sql.BigInt, row.categoryId],
    ["title", sql.NVarChar(150), row.title],
    ["amount", sql.Decimal(19, 2), row.amount],
    ["date", sql.Date, row.date],
    ["notes", sql.NVarChar(1000), row.notes],
  ];
}

function insertSchedule(kind, row, executor) {
  const cfg = kindOf(kind);
  return query(
    `INSERT ${cfg.schedule}(UserID,CategoryID,Title,Amount,Frequency,StartDate,EndDate,NextOccurrence)
     VALUES(@uid,@cat,@title,@amount,@freq,@start,@end,@next)`,
    [
      ["uid", sql.BigInt, row.uid],
      ["cat", sql.BigInt, row.categoryId],
      ["title", sql.NVarChar(150), row.title],
      ["amount", sql.Decimal(19, 2), row.amount],
      ["freq", sql.VarChar(10), row.frequency],
      ["start", sql.Date, row.date],
      ["end", sql.Date, row.endDate],
      ["next", sql.Date, row.next],
    ],
    executor
  );
}

module.exports = { list, totals, get, update, insert, remove, insertSchedule };
