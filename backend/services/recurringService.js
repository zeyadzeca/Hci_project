const { dateOnly, addInterval, dateFilter } = require("../utils/helpers");
const repo = require("../repositories/recurringRepository");
const { withTransaction } = require("../repositories/db");

async function processDue() {
  let run;
  try {
    run = await repo.startRun();
  } catch (err) {
    if (String(err.message || "").includes("Invalid object name")) {
      console.warn("RecurringJobRuns table missing. Apply database/migrations/001_password_reset_and_job_runs.sql");
      return 0;
    }
    throw err;
  }
  const runId = run.recordset[0].id;
  let generated = 0;
  try {
    generated += await processKind("expenses");
    generated += await processKind("income");
    await repo.finishRun(runId, generated);
    return generated;
  } catch (err) {
    await repo.failRun(runId, String(err.message || err).slice(0, 1000));
    throw err;
  }
}

async function processKind(kind) {
  const due = await repo.due(kind);
  let generated = 0;
  for (const row of due.recordset) {
    let next = dateOnly(row.NextOccurrence);
    const end = row.EndDate ? dateOnly(row.EndDate) : null;
    const today = new Date().toISOString().slice(0, 10);
    let guard = 0;
    while (next <= today && guard < 400) {
      if (end && next > end) break;
      try {
        const occurred = next;
        const step = await withTransaction(async (tx) => {
          const exists = await repo.occurrenceExists(kind, row.id, occurred, tx);
          if (!exists.recordset[0]) await repo.insertGenerated(kind, row, occurred, tx);
          const advanced = addInterval(occurred, row.Frequency, row.IntervalValue);
          await repo.advance(kind, row.id, advanced, end && advanced > end ? 0 : 1, tx);
          return { created: !exists.recordset[0], advanced };
        });
        if (step.created) generated += 1;
        next = step.advanced;
      } catch (err) {
        if (err.number === 2627 || err.number === 2601) next = addInterval(next, row.Frequency, row.IntervalValue);
        else throw err;
      }
      guard += 1;
    }
  }
  return generated;
}

function start(intervalMs = 60 * 1000) {
  const tick = async () => {
    try { await processDue(); } catch (err) { console.error("Recurring job failed:", err.message); }
  };
  tick();
  return setInterval(tick, intervalMs);
}

async function list(uid, query) {
  return (await repo.list(uid, dateFilter(query || {}))).recordset;
}

async function setActive(uid, kind, id, active) {
  if (typeof active !== "boolean") {
    const e = new Error("Active must be a boolean.");
    e.status = 400;
    throw e;
  }
  repo.config(kind);
  const r = await repo.setActive(kind, uid, id, active);
  if (!r.rowsAffected[0]) {
    const e = new Error("Recurring schedule not found.");
    e.status = 404;
    throw e;
  }
  return { id: Number(id), active };
}


async function update(uid, kind, id, body = {}) {
  repo.config(kind);
  const { requiredText, validAmount, dateOnly, badRequest } = require("../utils/helpers");
  const title = requiredText(body.name, "Name");
  const amount = validAmount(body.amount);
  const frequency = String(body.frequency || "").toUpperCase();
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(frequency)) badRequest("Invalid recurring frequency.");
  const next = dateOnly(body.nextOccurrence);
  const endDate = body.endDate ? dateOnly(body.endDate) : null;
  if (endDate && endDate < next) badRequest("The recurring end date must not be before the next occurrence.");
  const r = await repo.update(kind, uid, id, { title, amount, frequency, endDate, next });
  if (!r.rowsAffected[0]) {
    const e = new Error("Recurring schedule not found.");
    e.status = 404;
    throw e;
  }
  return { id: Number(id) };
}

async function history() {
  try {
    return (await repo.runs()).recordset;
  } catch (err) {
    if (String(err.message || "").includes("Invalid object name")) return [];
    throw err;
  }
}

module.exports = { processDue, start, list, setActive, update, history };