const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const CF = require('../app/js/core.js');
global.CF = CF;
require('../app/js/widgets.js');
const CFWidgets = global.CFWidgets;

test('reportPeriod 按 04:00 训练日计算本周与本月范围', () => {
  const week = CF.reportPeriod('week', '2026-12-23');
  assert.equal(week.from, '2026-12-21');
  assert.equal(week.to, '2026-12-23');
  assert.equal(week.key, '2026-W52');
  assert.equal(week.title, '2026 年第 52 周训练周报');

  const month = CF.reportPeriod('month', '2026-12-23');
  assert.equal(month.from, '2026-12-01');
  assert.equal(month.to, '2026-12-23');
  assert.equal(month.key, '2026-12');
  assert.equal(month.title, '2026 年 12 月训练月报');

  // 跨年周按 ISO 周年
  const cross = CF.reportPeriod('week', '2027-01-01');
  assert.equal(cross.from, '2026-12-28');
  assert.equal(cross.key, '2026-W53');
});

test('runningFocus 根据近期跑步估算半马等价成绩并给出配速/心率区间', () => {
  const entries = [{
    date: '2026-12-20',
    cardio: [{ kind: '户外跑', distanceKm: 10, sec: 3000, hrMax: 190 }],
  }];
  const rf = CF.runningFocus(entries, { today: '2026-12-23', goal: '半马跑进 1:50' });
  assert.equal(rf.hasData, true);
  assert.equal(rf.basis.km, 10);
  assert.ok(rf.predictedHalfSec > 6000 && rf.predictedHalfSec < 7200);
  assert.equal(rf.targetHalfSec, 6600);
  assert.equal(rf.paceRows.length, 4);
  assert.equal(rf.hrZones.length, 4);
  assert.equal(rf.observedHrMax, 190);
  assert.equal(rf.targetHalfText, '1:50:00');
});

test('runningFocus 没有 3 km 记录时返回可读提示', () => {
  const rf = CF.runningFocus([{ date: '2026-12-20', cardio: [{ kind: '户外跑', distanceKm: 2, sec: 700 }] }], { today: '2026-12-23' });
  assert.equal(rf.hasData, false);
  assert.match(rf.reason, /3 km/);

  const empty = CF.runningFocus([], { today: '2026-12-23' });
  assert.equal(empty.hasData, false);
  assert.ok(empty.reason);
});

test('挂件注册表默认不启用半马跑步，可按需添加并渲染', () => {
  const list = CFWidgets.list();
  assert.ok(list.some((w) => w.id === 'running-focus' && w.name === '半马跑步'));
  assert.deepEqual(CFWidgets.enabledIds({ widgets: [] }), []);
  assert.deepEqual(CFWidgets.enabledIds({ widgets: ['running-focus'] }), ['running-focus']);
  const html = CFWidgets.render('running-focus', {
    entries: [{ date: '2026-12-20', cardio: [{ kind: '户外跑', distanceKm: 10, sec: 3000, hrMax: 190 }] }],
    goal: '半马跑进 1:50',
    today: '2026-12-23',
  });
  assert.match(html, /半马等价预测/);
  assert.match(html, /心率区间/);
  assert.match(html, /data-widget-ask="running-focus"/);
});
