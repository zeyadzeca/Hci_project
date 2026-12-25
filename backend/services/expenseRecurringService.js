const { connectDB } = require("../config/db");
const { sql, requiredText, validAmount, dateOnly, findCategory, badRequest } = require("../utils/helpers");

function parseId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) badRequest("Invalid schedule id.");
  return id;
}

function parseUpdate(body = {}) {
  return {
    name: requiredText(body.name, "Name", 150),
    category: requiredText(body.category, "Category", 80),
    amount: validAmount(body.amount),
    endDate: body.endDate ? dateOnly(body.endDate) : null,
  };
}

async function update(uid, id, body) {
  const scheduleId = parseId(id);
  const data = parseUpdate(body);
  const p = await connectDB();

  const current = await p
    .request()
    .input("id", sql.BigInt, scheduleId)
    .input("uid", sql.BigInt, uid)
    .query(
      `SELECT CONVERT(char(10), StartDate, 23) startDate FROM dbo.RecurringExpenses
       WHERE RecurringExpenseID=@id AND UserID=@uid`
    );
  if (!current.recordset[0]) {
    const e = new Error("Recurring schedule not found.");
    e.status = 404;
    throw e;
  }
  if (data.endDate && data.endDate < current.recordset[0].startDate) {
    badRequest("The end date must not be before the start date.");
  }

  const categoryId = await findCategory(p, uid, data.category, "EXPENSE");
  await p
    .request()
    .input("id", sql.BigInt, scheduleId)
    .input("uid", sql.BigInt, uid)
    .input("cat", sql.BigInt, categoryId)
    .input("title", sql.NVarChar(150), data.name)
    .input("amount", sql.Decimal(19, 2), data.amount)
    .input("end", sql.Date, data.endDate)
    .query(
      `UPDATE dbo.RecurringExpenses
       SET CategoryID=@cat, Title=@title, Amount=@amount, EndDate=@end, UpdatedAt=SYSUTCDATETIME()
       WHERE RecurringExpenseID=@id AND UserID=@uid`
    );
  return { id: scheduleId, ...data };
}


async function createFromExpense(uid, id, body = {}) {
  const scheduleId = parseId(id);
  const frequency = String(body.frequency || "MONTHLY").toUpperCase();
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(frequency)) badRequest("Invalid recurring frequency.");
  const endDate = body.endDate ? dateOnly(body.endDate) : null;
  const p = await connectDB();
  const current = await p.request()
    .input("id", sql.BigInt, scheduleId)
    .input("uid", sql.BigInt, uid)
    .query(`SELECT CategoryID, Title, Amount, CONVERT(char(10), ExpenseDate, 23) startDate
            FROM dbo.Expenses WHERE ExpenseID=@id AND UserID=@uid`);
  const row = current.recordset[0];
  if (!row) {
    const e = new Error("Expense not found.");
    e.status = 404;
    throw e;
  }
  if (endDate && endDate < row.startDate) badRequest("The end date must not be before the expense date.");
  const exists = await p.request().input("id", sql.BigInt, scheduleId).input("uid", sql.BigInt, uid)
    .query(`SELECT RecurringExpenseID FROM dbo.RecurringExpenses WHERE UserID=@uid AND Title=(SELECT Title FROM dbo.Expenses WHERE ExpenseID=@id AND UserID=@uid) AND CategoryID=(SELECT CategoryID FROM dbo.Expenses WHERE ExpenseID=@id AND UserID=@uid) AND IsActive=1`);
  if (exists.recordset.length) {
    const e = new Error("An active recurring schedule with this expense name and category already exists.");
    e.status = 409;
    throw e;
  }
  const created = await p.request()
    .input("uid", sql.BigInt, uid)
    .input("cat", sql.BigInt, row.CategoryID)
    .input("title", sql.NVarChar(150), row.Title)
    .input("amount", sql.Decimal(19, 2), row.Amount)
    .input("freq", sql.VarChar(10), frequency)
    .input("start", sql.Date, row.startDate)
    .input("end", sql.Date, endDate)
    .input("next", sql.Date, row.startDate)
    .query(`INSERT dbo.RecurringExpenses(UserID,CategoryID,Title,Amount,Frequency,IntervalValue,StartDate,EndDate,NextOccurrence,IsActive)
            OUTPUT INSERTED.RecurringExpenseID id
            VALUES(@uid,@cat,@title,@amount,@freq,1,@start,@end,@next,1)`);
  const recurringId = created.recordset[0].id;
  await p.request()
    .input("expenseId", sql.BigInt, scheduleId)
    .input("uid", sql.BigInt, uid)
    .input("recurringId", sql.BigInt, recurringId)
    .query(`UPDATE dbo.Expenses SET RecurringExpenseID=@recurringId, UpdatedAt=SYSUTCDATETIME()
            WHERE ExpenseID=@expenseId AND UserID=@uid`);
  return { id: recurringId, name: row.Title, frequency, startDate: row.startDate, endDate, active: true };
}

module.exports = { update, createFromExpense, parseUpdate, parseId };