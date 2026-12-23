const test = require('node:test');
const assert = require('node:assert/strict');
const CF = require('../app/js/core.js');

test('训练日以每天 04:00 为分界，凌晨记录归到前一天', () => {
  assert.equal(CF.DAY_START_HOUR, 4);
  assert.equal(CF.localDayISO(new Date(2026, 11, 24, 0, 0, 0)), '2026-12-23');
  assert.equal(CF.localDayISO(new Date(2026, 11, 24, 3, 59, 59)), '2026-12-23');
  assert.equal(CF.localDayISO(new Date(2026, 11, 24, 4, 0, 0)), '2026-12-24');
  assert.equal(CF.localDayISO(new Date(2026, 11, 24, 12, 0, 0)), '2026-12-24');
  assert.equal(CF.localDayISO('not-a-date'), '');
});

test('建议过期判断与训练日边界保持一致', () => {
  const beforeDawn = new Date(2026, 11, 24, 2, 30, 0);
  const morning = new Date(2026, 11, 24, 9, 0, 0);
  assert.equal(CF.toLocalDateISO(beforeDawn.toISOString()), '2026-12-23');
  assert.equal(CF.toLocalDateISO(morning.toISOString()), '2026-12-24');
  assert.equal(CF.toLocalDateISO(''), '');
});