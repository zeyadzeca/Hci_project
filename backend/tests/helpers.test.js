const test = require('node:test');
const assert = require('node:assert/strict');
const { addInterval, dateOnly, validAmount, period } = require('../utils/helpers');

test('dateOnly accepts real ISO calendar dates', () => {
  assert.equal(dateOnly('2028-02-29'), '2028-02-29');
  assert.equal(dateOnly(new Date('2026-12-11T00:00:00Z')), '2026-12-11');
  assert.throws(() => dateOnly('2027-02-29'), /valid date/);
  assert.throws(() => dateOnly('not-a-date'), /valid date/);
});

test('validAmount accepts decimal money and rejects invalid precision', () => {
  assert.equal(validAmount('125.50'), 125.5);
  assert.throws(() => validAmount('1.234'), /two decimal/);
  assert.throws(() => validAmount(0), /positive/);
  assert.throws(() => validAmount('1e3'), /positive/);
});

test('period rejects fractional and out-of-range values', () => {
  assert.deepEqual(period({ month: '12', year: '2026' }), { month: 12, year: 2026 });
  assert.throws(() => period({ month: 1.5, year: 2026 }), /Invalid/);
  assert.throws(() => period({ month: 13, year: 2026 }), /Invalid/);
});

test('addInterval supports all recurring frequencies in UTC', () => {
  assert.equal(addInterval('2026-12-13', 'DAILY'), '2026-12-14');
  assert.equal(addInterval('2026-12-13', 'WEEKLY'), '2026-12-20');
  assert.equal(addInterval('2026-12-13', 'MONTHLY'), '2027-01-13');
  assert.equal(addInterval('2026-12-13', 'YEARLY'), '2027-12-13');
});
