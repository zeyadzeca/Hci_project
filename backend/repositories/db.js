const { sql, connectDB } = require("../config/db");

function bind(request, inputs = []) {
  for (const [name, type, value] of inputs) request.input(name, type, value);
  return request;
}

async function query(text, inputs = [], executor) {
  const db = executor || (await connectDB());
  return bind(db.request(), inputs).query(text);
}

async function withTransaction(work) {
  const pool = await connectDB();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const result = await work(tx);
    await tx.commit();
    return result;
  } catch (err) {
    try { await tx.rollback(); } catch { /* already finished */ }
    throw err;
  }
}

module.exports = { sql, query, withTransaction, connectDB };
