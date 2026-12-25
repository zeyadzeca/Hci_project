const { connectDB } = require("../config/db");
const { sql, dateOnly, badRequest } = require("../utils/helpers");

function parseId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) badRequest("Invalid income id.");
  return id;
}

async function createFromIncome(uid, id, body = {}) {
  const incomeId = parseId(id);
  const frequency = String(body.frequency || "MONTHLY").toUpperCase();
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(frequency)) badRequest("Invalid recurring frequency.");
  const endDate = body.endDate ? dateOnly(body.endDate) : null;
  const p = await connectDB();

  const current = await p.request()
    .input("id", sql.BigInt, incomeId)
    .input("uid", sql.BigInt, uid)
    .query(`SELECT CategoryID, Title, Amount, CONVERT(char(10), IncomeDate, 23) startDate,
                   RecurringIncomeID
            FROM dbo.Income WHERE IncomeID=@id AND UserID=@uid`);
  const row = current.recordset[0];
  if (!row) {
    const e = new Error("Income record not found.");
    e.status = 404;
    throw e;
  }
  if (row.RecurringIncomeID) {
    const e = new Error("This income is already linked to a recurring schedule.");
    e.status = 409;
    throw e;
  }
  if (endDate && endDate < row.startDate) badRequest("The end date must not be before the income date.");

  const created = await p.request()
    .input("uid", sql.BigInt, uid)
    .input("cat", sql.BigInt, row.CategoryID)
    .input("title", sql.NVarChar(150), row.Title)
    .input("amount", sql.Decimal(19, 2), row.Amount)
    .input("freq", sql.VarChar(10), frequency)
    .input("start", sql.Date, row.startDate)
    .input("end", sql.Date, endDate)
    .input("next", sql.Date, row.startDate)
    .query(`INSERT dbo.RecurringIncome(UserID,CategoryID,Title,Amount,Frequency,IntervalValue,StartDate,EndDate,NextOccurrence,IsActive)
            OUTPUT INSERTED.RecurringIncomeID id
            VALUES(@uid,@cat,@title,@amount,@freq,1,@start,@end,@next,1)`);

  const recurringId = created.recordset[0].id;
  await p.request()
    .input("incomeId", sql.BigInt, incomeId)
    .input("uid", sql.BigInt, uid)
    .input("recurringId", sql.BigInt, recurringId)
    .query(`UPDATE dbo.Income SET RecurringIncomeID=@recurringId, UpdatedAt=SYSUTCDATETIME()
            WHERE IncomeID=@incomeId AND UserID=@uid`);

  return { id: recurringId, name: row.Title, frequency, startDate: row.startDate, endDate, active: true };
}

module.exports = { createFromIncome, parseId };
