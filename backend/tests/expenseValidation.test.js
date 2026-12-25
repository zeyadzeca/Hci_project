const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCategory, parseId } = require('../services/expenseCategoryService');
const { parseUpdate } = require('../services/expenseRecurringService');

test('parseCategory trims the name and validates the color', () => {
  assert.deepEqual(parseCategory({ name: '  Coffee  ', color: '#A1B2C3' }), { name: 'Coffee', color: '#A1B2C3' });
  assert.deepEqual(parseCategory({ name: 'Gym' }), { name: 'Gym', color: null });
  assert.throws(() => parseCategory({ name: '   ' }), /required/);
  assert.throws(() => parseCategory({ name: 'x'.repeat(81) }), /too long/);
  assert.throws(() => parseCategory({ name: 'Gym', color: 'red' }), /Color/);
});

test('parseId rejects anything that is not a positive integer', () => {
  assert.equal(parseId('12'), 12);
  assert.throws(() => parseId('abc'), /Invalid/);
  assert.throws(() => parseId('0'), /Invalid/);
  assert.throws(() => parseId('1; DROP TABLE'), /Invalid/);
});

test('parseUpdate validates schedule edits', () => {
  const ok = parseUpdate({ name: 'Rent', category: 'Housing', amount: '5000.50', endDate: '2027-06-30' });
  assert.deepEqual(ok, { name: 'Rent', category: 'Housing', amount: 5000.5, endDate: '2027-06-30' });
  assert.equal(parseUpdate({ name: 'Rent', category: 'Housing', amount: 10 }).endDate, null);
  assert.throws(() => parseUpdate({ name: 'Rent', category: 'Housing', amount: -5 }), /positive/);
  assert.throws(() => parseUpdate({ name: 'Rent', category: 'Housing', amount: 1.234 }), /two decimal/);
  assert.throws(() => parseUpdate({ name: '', category: 'Housing', amount: 5 }), /required/);
  assert.throws(() => parseUpdate({ name: 'Rent', category: 'Housing', amount: 5, endDate: '2027-02-30' }), /valid date/);
});