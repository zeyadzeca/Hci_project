/**
 * Live API tests against a running FINORA backend.
 * Usage: node --env-file=.env scripts/api-test.js
 */
const base = `http://localhost:${process.env.PORT || 5000}/api`;
const stamp = Date.now();
const email = `qa.${stamp}@finora.test`;
const password = 'Password123!';
const fail = [];
const pass = [];

async function req(method, path, body, token) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

function assert(name, ok, detail) {
  if (ok) pass.push(name);
  else fail.push(`${name}${detail ? ': ' + detail : ''}`);
}

(async () => {
  const health = await req('GET', '/health');
  assert('health', health.status === 200 && health.json.database === 'connected', JSON.stringify(health.json));

  const badLogin = await req('POST', '/auth/login', { email, password: 'wrong' });
  assert('invalid login', badLogin.status === 401);

  const unauth = await req('GET', '/auth/me');
  assert('unauth me', unauth.status === 401);

  const reg = await req('POST', '/auth/register', { fullName: 'QA User', email, password });
  assert('register', reg.status === 201 && reg.json.token, JSON.stringify(reg.json));
  const token = reg.json.token;

  const dup = await req('POST', '/auth/register', { fullName: 'QA User', email, password });
  assert('duplicate register', dup.status === 409);

  const login = await req('POST', '/auth/login', { email, password });
  assert('login', login.status === 200 && login.json.token);

  const me = await req('GET', '/auth/me', null, token);
  assert('me', me.status === 200 && me.json.email === email);

  const other = await req('POST', '/auth/register', {
    fullName: 'Other User',
    email: `other.${stamp}@finora.test`,
    password,
  });
  const otherToken = other.json.token;

  const cats = await req('GET', '/categories', null, token);
  const expenseCat = (cats.json || []).find((c) => c.type === 'EXPENSE');
  const incomeCat = (cats.json || []).find((c) => c.type === 'INCOME');
  assert('categories', expenseCat && incomeCat);

  const inc = await req('POST', '/income', { name: 'Salary', category: incomeCat.name, amount: 10000, date: '2026-12-01' }, token);
  assert('create income', inc.status === 201, JSON.stringify(inc.json));
  const exp = await req('POST', '/expenses', { name: 'Groceries', category: expenseCat.name, amount: 250, date: '2026-12-02', note: 'Food' }, token);
  assert('create expense', exp.status === 201);

  const bud = await req('POST', '/budgets', { category: expenseCat.name, limit: 1000, month: 12, year: 2026 }, token);
  assert('create budget', bud.status === 201, JSON.stringify(bud.json));
  const budDup = await req('POST', '/budgets', { category: expenseCat.name, limit: 500, month: 12, year: 2026 }, token);
  assert('duplicate budget', budDup.status === 409);

  const dash = await req('GET', '/dashboard/summary?month=12&year=2026', null, token);
  assert('dashboard income', dash.status === 200 && Number(dash.json.monthlyIncome) === 10000, JSON.stringify(dash.json));
  assert('dashboard expenses', Number(dash.json.monthlyExpenses) === 250, JSON.stringify(dash.json));

  const cross = await req('PUT', `/expenses/${exp.json.id}`, { name: 'Hack', category: expenseCat.name, amount: 1, date: '2026-12-02' }, otherToken);
  assert('cross-user expense blocked', cross.status === 404);

  const goal = await req('POST', '/goals', { name: 'Emergency', target: 500, deadline: '2027-01-01' }, token);
  assert('create goal', goal.status === 201);
  const contrib = await req('POST', `/goals/${goal.json.id}/contributions`, { amount: 100, date: '2026-12-03' }, token);
  assert('goal contribution', contrib.status === 201);
  const goals = await req('GET', '/goals', null, token);
  const g = (goals.json || []).find((x) => x.id === goal.json.id);
  assert('goal saved amount', g && Number(g.saved) === 100, JSON.stringify(g));

  const report = await req('GET', '/reports/overview?from=2026-12-01&to=2026-12-31', null, token);
  assert('reports', report.status === 200 && Number(report.json.income) === 10000);

  const notes = await req('GET', '/notifications', null, token);
  assert('notifications', notes.status === 200 && Array.isArray(notes.json.items));

  const weak = await req('POST', '/auth/register', { fullName: 'Weak', email: `weak.${stamp}@finora.test`, password: 'short' });
  assert('weak password rejected', weak.status === 400);
  const badToken = await req('GET', '/auth/me', null, 'not-a-jwt');
  assert('malformed JWT rejected', badToken.status === 401);
  const badAmount = await req('POST', '/expenses', { name: 'Invalid', category: expenseCat.name, amount: 1.234, date: '2026-12-02' }, token);
  assert('invalid amount precision rejected', badAmount.status === 400);
  const badDate = await req('POST', '/expenses', { name: 'Invalid', category: expenseCat.name, amount: 1, date: '2026-02-30' }, token);
  assert('invalid calendar date rejected', badDate.status === 400);
  const wrongCategory = await req('POST', '/expenses', { name: 'Invalid', category: incomeCat.name, amount: 1, date: '2026-12-02' }, token);
  assert('category type enforced', wrongCategory.status === 400);
  const forgot = await req('POST', '/auth/forgot-password', { email });
  assert('password reset blocked without delivery', forgot.status === 503);

  const expUpdate = await req('PUT', `/expenses/${exp.json.id}`, { name: 'Groceries updated', category: expenseCat.name, amount: 300, date: '2026-12-02', note: 'Edited' }, token);
  assert('update expense', expUpdate.status === 200);
  const filtered = await req('GET', '/expenses?search=updated&sort=amount&direction=ASC&page=1&pageSize=5', null, token);
  assert('expense search and sorting', filtered.status === 200 && filtered.json.total === 1 && Number(filtered.json.items[0].amount) === 300);
  const budUpdate = await req('PUT', `/budgets/${bud.json.id}`, { category: expenseCat.name, limit: 1200, month: 12, year: 2026 }, token);
  assert('update budget', budUpdate.status === 200);
  const budgets = await req('GET', '/budgets?month=12&year=2026', null, token);
  assert('budget actual spending and remaining', Number(budgets.json[0].spent) === 300 && Number(budgets.json[0].remaining) === 900);

  // Global period filter: month-only, year-only, both, all-time
  const dashMonth = await req('GET', '/dashboard/summary?month=12', null, token);
  assert('month-only summary', dashMonth.status === 200 && Number(dashMonth.json.monthlyIncome) === 10000 && Number(dashMonth.json.monthlyExpenses) === 300, JSON.stringify(dashMonth.json));
  const dashEmptyMonth = await req('GET', '/dashboard/summary?month=11', null, token);
  assert('empty month summary', Number(dashEmptyMonth.json.monthlyIncome) === 0 && Number(dashEmptyMonth.json.monthlyExpenses) === 0);
  const dashYear = await req('GET', '/dashboard/summary?year=2026', null, token);
  assert('year-only summary', Number(dashYear.json.monthlyIncome) === 10000 && Number(dashYear.json.monthlyExpenses) === 300);
  const dashEmptyYear = await req('GET', '/dashboard/summary?year=2025', null, token);
  assert('empty year summary', Number(dashEmptyYear.json.monthlyIncome) === 0);
  const dashAll = await req('GET', '/dashboard/summary', null, token);
  assert('all-time summary', Number(dashAll.json.monthlyIncome) === 10000 && Number(dashAll.json.monthlyExpenses) === 300 && Number(dashAll.json.totalBalance) === 9700, JSON.stringify(dashAll.json));
  const dashBad = await req('GET', '/dashboard/summary?month=13', null, token);
  assert('invalid month rejected', dashBad.status === 400);
  const expMonth = await req('GET', '/expenses?month=12', null, token);
  assert('records month filter', expMonth.status === 200 && expMonth.json.total === 1 && Number(expMonth.json.sum) === 300, JSON.stringify(expMonth.json.total));
  const expYear = await req('GET', '/expenses?year=2025', null, token);
  assert('records empty year filter', expYear.json.total === 0);
  const expAll = await req('GET', '/expenses', null, token);
  assert('records all-time default', expAll.json.total === 1);
  const spendMonth = await req('GET', '/dashboard/spending-by-category?month=12', null, token);
  assert('spending month filter', spendMonth.json.length === 1 && Number(spendMonth.json[0].amount) === 300);
  const recentMonth = await req('GET', '/dashboard/recent-transactions?month=11', null, token);
  assert('recent month filter', recentMonth.json.length === 0);
  const contribMonth = await req('GET', `/goals/${goal.json.id}/contributions?month=12&year=2026`, null, token);
  assert('contributions period filter', contribMonth.json.length === 1);
  const contribEmpty = await req('GET', `/goals/${goal.json.id}/contributions?month=11`, null, token);
  assert('contributions empty period', contribEmpty.json.length === 0);
  const budAll = await req('GET', '/budgets', null, token);
  assert('budgets all-time list', budAll.status === 200 && budAll.json.length === 1);
  const budYear = await req('GET', '/budgets?year=2025', null, token);
  assert('budgets empty year', budYear.json.length === 0);
  const repMonth = await req('GET', '/reports/overview?month=12', null, token);
  assert('report month-only', Number(repMonth.json.income) === 10000 && repMonth.json.label.includes('Dec'), JSON.stringify(repMonth.json));
  const repAll = await req('GET', '/reports/overview', null, token);
  assert('report all-time', Number(repAll.json.income) === 10000 && repAll.json.label === 'All time');
  const repCats = await req('GET', '/reports/categories?month=11', null, token);
  assert('report categories empty period', repCats.json.length === 0);

  const excess = await req('POST', `/goals/${goal.json.id}/contributions`, { amount: 401, date: '2026-12-03' }, token);
  assert('excess goal contribution rejected', excess.status === 400);
  const complete = await req('POST', `/goals/${goal.json.id}/contributions`, { amount: 400, date: '2026-12-04' }, token);
  assert('goal completion contribution', complete.status === 201);
  const history = await req('GET', `/goals/${goal.json.id}/contributions`, null, token);
  assert('goal contribution history', history.status === 200 && history.json.length === 2);
  const completedGoals = await req('GET', '/goals', null, token);
  assert('goal completed status', completedGoals.json.find((x) => x.id === goal.json.id)?.status === 'COMPLETED');
  const crossGoal = await req('GET', `/goals/${goal.json.id}`, null, otherToken);
  assert('cross-user goal blocked', crossGoal.status === 404);

  const otherBudget = await req('POST', '/budgets', { category: expenseCat.name, limit: 100, month: 12, year: 2026 }, otherToken);
  const alertExpense = await req('POST', '/expenses', { name: 'Alert test', category: expenseCat.name, amount: 90, date: '2026-12-02' }, otherToken);
  const otherNotes = await req('GET', '/notifications', null, otherToken);
  const warning = otherNotes.json.items.find((n) => n.type === 'BUDGET_WARNING');
  assert('budget warning notification', Boolean(warning));
  const repeatExpense = await req('POST', '/expenses', { name: 'Alert repeat', category: expenseCat.name, amount: 1, date: '2026-12-03' }, otherToken);
  const deduped = await req('GET', '/notifications', null, otherToken);
  assert('unread budget alerts deduplicated', deduped.json.items.filter((n) => n.type === 'BUDGET_WARNING').length === 1);
  const crossNotice = await req('PATCH', `/notifications/${warning?.id}/read`, {}, token);
  assert('cross-user notification blocked', crossNotice.status === 404);
  const mark = await req('PATCH', `/notifications/${warning?.id}/read`, {}, otherToken);
  assert('mark notification read', mark.status === 200);
  const markAll = await req('PATCH', '/notifications/read-all', {}, otherToken);
  assert('mark all notifications read', markAll.status === 200);
  const disable = await req('PUT', '/settings/preferences', { currency: 'EGP', theme: 'light', language: 'en', notificationsEnabled: false }, otherToken);
  assert('update notification preference', disable.status === 200);
  const mutedExpense = await req('POST', '/expenses', { name: 'Muted alert', category: expenseCat.name, amount: 20, date: '2026-12-04' }, otherToken);
  const mutedNotes = await req('GET', '/notifications', null, otherToken);
  assert('disabled notifications not generated', !mutedNotes.json.items.some((n) => n.type === 'BUDGET_EXCEEDED'));
  if (warning) await req('DELETE', `/notifications/${warning.id}`, null, otherToken);
  const profile = await req('PUT', '/settings/profile', { fullName: 'Other QA Updated', email: `other.${stamp}@finora.test` }, otherToken);
  assert('update profile', profile.status === 200);

  const recurringStart = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  const recurringCreate = await req('POST', '/expenses', { name: `Recurring QA ${stamp}`, category: expenseCat.name, amount: 7, date: recurringStart, recurring: true, frequency: 'DAILY' }, token);
  assert('create recurring schedule', recurringCreate.status === 201);
  const schedules = await req('GET', '/recurring', null, token);
  const schedule = schedules.json.find((x) => x.name === `Recurring QA ${stamp}`);
  assert('recurring next occurrence skips initial record', schedule && String(schedule.nextOccurrence).slice(0, 10) > recurringStart);
  const recurringService = require('../services/recurringService');
  await recurringService.processDue();
  await recurringService.processDue();
  const { connectDB } = require('../config/db');
  const { sql } = require('../utils/helpers');
  const pool = await connectDB();
  const generated = await pool.request().input('rid', sql.BigInt, schedule.id).query('SELECT COUNT(*) count FROM dbo.Expenses WHERE RecurringExpenseID=@rid');
  assert('missed recurring occurrences generated idempotently', generated.recordset[0].count === 3, JSON.stringify(generated.recordset));
  const pause = await req('PATCH', `/recurring/expenses/${schedule.id}`, { active: false }, token);
  assert('pause recurring schedule', pause.status === 200 && pause.json.active === false);
  const crossSchedule = await req('PATCH', `/recurring/expenses/${schedule.id}`, { active: true }, otherToken);
  assert('cross-user recurring schedule blocked', crossSchedule.status === 404);
  await req('DELETE', `/recurring/expenses/${schedule.id}`, null, token);
  const generatedRecords = await req('GET', `/expenses?search=${encodeURIComponent(`Recurring QA ${stamp}`)}&pageSize=100`, null, token);
  for (const item of generatedRecords.json.items) await req('DELETE', `/expenses/${item.id}`, null, token);
  await pool.request().input('rid', sql.BigInt, schedule.id).query('DELETE dbo.RecurringExpenses WHERE RecurringExpenseID=@rid');
  await pool.close();

  await req('DELETE', `/expenses/${alertExpense.json.id}`, null, otherToken);
  await req('DELETE', `/expenses/${repeatExpense.json.id}`, null, otherToken);
  await req('DELETE', `/expenses/${mutedExpense.json.id}`, null, otherToken);
  await req('DELETE', `/budgets/${otherBudget.json.id}`, null, otherToken);
  await req('DELETE', `/expenses/${exp.json.id}`, null, token);
  await req('DELETE', `/income/${inc.json.id}`, null, token);
  await req('DELETE', `/budgets/${bud.json.id}`, null, token);
  await req('DELETE', `/goals/${goal.json.id}`, null, token);

  console.log(`Passed: ${pass.length}`);
  pass.forEach((n) => console.log('  OK', n));
  if (fail.length) {
    console.log(`Failed: ${fail.length}`);
    fail.forEach((n) => console.log('  FAIL', n));
    process.exitCode = 1;
  } else {
    console.log('All API tests passed.');
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
