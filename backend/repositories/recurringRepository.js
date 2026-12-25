const { sql, query } = require("./db");

const TABLES = {
  expenses: { table: "dbo.RecurringExpenses", id: "RecurringExpenseID", tx: "dbo.Expenses", date: "ExpenseDate" },
  income: { table: "dbo.RecurringIncome", id: "RecurringIncomeID", tx: "dbo.Income", date: "IncomeDate" },
};

function config(kind) {
  const cfg = TABLES[kind];
  if (!cfg) {
    const e = new Error("Recurring schedule not found.");
    e.status = 404;
    throw e;
  }
  return cfg;
}

function startRun() {
  return query("INSERT dbo.RecurringJobRuns(JobName,Status) OUTPUT INSERTED.RunID id VALUES('recurring-transactions','RUNNING')");
}

function finishRun(id, count) {
  return query(
    "UPDATE dbo.RecurringJobRuns SET Status='SUCCESS', FinishedAt=SYSUTCDATETIME(), GeneratedCount=@count WHERE RunID=@id",
    [
      ["id", sql.BigInt, id],
      ["count", sql.Int, count],
    ]
  );
}

function failRun(id, message) {
  return query(
    "UPDATE dbo.RecurringJobRuns SET Status='FAILED', FinishedAt=SYSUTCDATETIME(), ErrorMessage=@msg WHERE RunID=@id",
    [
      ["id", sql.BigInt, id],
      ["msg", sql.NVarChar(1000), message],
    ]
  );
}

function due(kind) {
  const cfg = config(kind);
  return query(
    `SELECT ${cfg.id} id, UserID, CategoryID, Title, Amount, Frequency, IntervalValue, EndDate, NextOccurrence
     FROM ${cfg.table} WHERE IsActive=1 AND NextOccurrence <= CAST(SYSUTCDATETIME() AS date)`
  );
}

function occurrenceExists(kind, id, date, executor) {
  const cfg = config(kind);
  return query(
    `SELECT 1 x FROM ${cfg.tx} WHERE ${cfg.id}=@rid AND ${cfg.date}=@d`,
    [
      ["rid", sql.BigInt, id],
      ["d", sql.Date, date],
    ],
    executor
  );
}

function insertGenerated(kind, row, date, executor) {
  const cfg = config(kind);
  return query(
    `INSERT ${cfg.tx}(UserID,CategoryID,${cfg.id},Title,Amount,${cfg.date}) VALUES(@uid,@cat,@rid,@title,@amount,@d)`,
    [
      ["uid", sql.BigInt, row.UserID],
      ["cat", sql.BigInt, row.CategoryID],
      ["rid", sql.BigInt, row.id],
      ["title", sql.NVarChar(150), row.Title],
      ["amount", sql.Decimal(19, 2), row.Amount],
      ["d", sql.Date, date],
    ],
    executor
  );
}

function advance(kind, id, next, active, executor) {
  const cfg = config(kind);
  return query(
    `UPDATE ${cfg.table} SET NextOccurrence=@next, IsActive=@active, UpdatedAt=SYSUTCDATETIME() WHERE ${cfg.id}=@id`,
    [
      ["id", sql.BigInt, id],
      ["next", sql.Date, next],
      ["active", sql.Bit, active],
    ],
    executor
  );
}

function list(uid, f) {
  const inputs = [
    ["uid", sql.BigInt, uid],
    ["gfrom", sql.Date, f?.from || null],
    ["gto", sql.Date, f?.to || null],
    ["gmonth", sql.TinyInt, f?.monthOnly ? f.month : null],
  ];
  const pred = `(@gfrom IS NULL OR s.NextOccurrence >= @gfrom)
       AND (@gto IS NULL OR s.NextOccurrence <= @gto)
       AND (@gmonth IS NULL OR MONTH(s.NextOccurrence)=@gmonth)`;
  return query(
    `SELECT s.RecurringExpenseID id, 'expenses' kind, s.Title name, c.CategoryName category,
            s.Amount amount, s.Frequency frequency, s.IntervalValue interval,
            s.StartDate startDate, s.EndDate endDate, s.NextOccurrence nextOccurrence, s.IsActive active
     FROM dbo.RecurringExpenses s JOIN dbo.Categories c ON c.CategoryID=s.CategoryID
     WHERE s.UserID=@uid AND ${pred}
     UNION ALL
     SELECT s.RecurringIncomeID, 'income', s.Title, c.CategoryName,
            s.Amount, s.Frequency, s.IntervalValue, s.StartDate, s.EndDate, s.NextOccurrence, s.IsActive
     FROM dbo.RecurringIncome s JOIN dbo.Categories c ON c.CategoryID=s.CategoryID
     WHERE s.UserID=@uid AND ${pred}
     ORDER BY nextOccurrence, name`,
    inputs
  );
}

function setActive(kind, uid, id, active) {
  const cfg = config(kind);
  return query(
    `UPDATE ${cfg.table} SET IsActive=@active, UpdatedAt=SYSUTCDATETIME() WHERE ${cfg.id}=@id AND UserID=@uid`,
    [
      ["uid", sql.BigInt, uid],
      ["id", sql.BigInt, id],
      ["active", sql.Bit, active],
    ]
  );
}


function update(kind, uid, id, row) {
  const cfg = config(kind);
  return query(
    `UPDATE ${cfg.table}
     SET Title=@title, Amount=@amount, Frequency=@freq, EndDate=@end, NextOccurrence=@next, UpdatedAt=SYSUTCDATETIME()
     WHERE ${cfg.id}=@id AND UserID=@uid`,
    [
      ["uid", sql.BigInt, uid],
      ["id", sql.BigInt, id],
      ["title", sql.NVarChar(150), row.title],
      ["amount", sql.Decimal(19, 2), row.amount],
      ["freq", sql.VarChar(10), row.frequency],
      ["end", sql.Date, row.endDate],
      ["next", sql.Date, row.next],
    ]
  );
}

function runs() {
  return query(
    `SELECT TOP 20 RunID id, StartedAt startedAt, FinishedAt finishedAt, Status status, GeneratedCount generatedCount, ErrorMessage errorMessage
     FROM dbo.RecurringJobRuns ORDER BY RunID DESC`
  );
}

module.exports = {
  config, startRun, finishRun, failRun, due, occurrenceExists, insertGenerated, advance, list, setActive, update, runs,
};
