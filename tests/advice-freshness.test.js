const test = require('node:test');
const assert = require('node:assert/strict');
const CF = require('../app/js/core.js');

test('建议是否过期按本地自然日判断', () => {
  const today = CF.todayISO();
  const yesterday = CF.addDays(today, -1);
  const todayNoon = new Date(`${today}T12:00:00`);
  const yesterdayNoon = new Date(`${yesterday}T12:00:00`);

  assert.equal(CF.toLocalDateISO(todayNoon.toISOString()), today);
  assert.equal(CF.toLocalDateISO(yesterdayNoon.toISOString()), yesterday);
  assert.equal(CF.toLocalDateISO(''), '');
  assert.equal(CF.toLocalDateISO('not-a-date'), '');
  assert.notEqual(CF.toLocalDateISO(yesterdayNoon.toISOString()), CF.todayISO());
});
