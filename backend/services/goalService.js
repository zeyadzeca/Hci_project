const goals = require("../repositories/goalRepository");
const notifications = require("../repositories/notificationRepository");
const { withTransaction, connectDB } = require("../repositories/db");
const { validAmount, dateOnly, requiredText, optionalText, badRequest, dateFilter } = require("../utils/helpers");

function map(g) {
  return { ...g, progress: Number(g.target) ? Math.min(100, (Number(g.saved) / Number(g.target)) * 100) : 0 };
}

function missing() {
  const e = new Error("Goal not found.");
  e.status = 404;
  throw e;
}

async function list(uid) {
  return (await goals.list(uid)).recordset.map(map);
}

async function get(uid, id) {
  const g = (await list(uid)).find((x) => Number(x.id) === Number(id));
  if (!g) missing();
  return g;
}

async function save(uid, body = {}, id) {
  const title = requiredText(body.name, "Goal name", 120);
  const target = validAmount(body.target);
  const deadline = body.deadline ? dateOnly(body.deadline) : null;
  const description = optionalText(body.description, "Description", 1000);
  const status = ["ACTIVE", "COMPLETED", "PAUSED"].includes(body.status) ? body.status : "ACTIVE";
  if (id) {
    const existing = await get(uid, id);
    if (target < Number(existing.saved)) badRequest("Target cannot be lower than the amount already saved.");
    const r = await goals.update(uid, id, { title, target, deadline, description, status });
    if (!r.rowsAffected[0]) missing();
    return { id: Number(id) };
  }
  const r = await goals.insert(uid, { title, target, deadline, description });
  return { id: r.recordset[0].id };
}

async function remove(uid, id) {
  await withTransaction(async (tx) => {
    await goals.deleteContributions(uid, id, tx);
    const r = await goals.remove(uid, id, tx);
    if (!r.rowsAffected[0]) missing();
  });
}

async function contribute(uid, id, body) {
  const amount = validAmount(body.amount);
  const date = dateOnly(body.date);
  const notes = optionalText(body.note, "Note", 500);
  const result = await withTransaction(async (tx) => {
    const g = await goals.lockActive(uid, id, tx);
    if (!g.recordset[0]) {
      const e = new Error("Active goal not found.");
      e.status = 404;
      throw e;
    }
    const saved = Number(g.recordset[0].saved);
    const target = Number(g.recordset[0].TargetAmount);
    if (saved + amount > target) badRequest("Contribution exceeds the remaining goal amount.");
    await goals.insertContribution(uid, id, { amount, date, notes }, tx);
    const completed = saved + amount >= target;
    if (completed) await goals.complete(uid, id, tx);
    return { completed, title: g.recordset[0].Title };
  });
  if (result.completed) {
    await notifications.insert(await connectDB(), uid, "Goal achieved", `${result.title} is fully funded.`, "GOAL_ACHIEVED", "GOAL", Number(id));
  }
  return { message: "Contribution saved." };
}

async function contributions(uid, id, query) {
  const owner = await goals.owner(uid, id);
  if (!owner.recordset[0]) missing();
  return (await goals.contributions(uid, id, dateFilter(query || {}))).recordset;
}

module.exports = { list, get, save, remove, contribute, contributions };
