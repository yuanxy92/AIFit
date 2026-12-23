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
  assert.equal(rf.basisCount, 1);
  assert.equal(rf.basisRuns.length, 1);
  assert.ok(rf.predictedHalfSec > 6000 && rf.predictedHalfSec < 7200);
  assert.equal(rf.targetHalfSec, 6600);
  assert.equal(rf.paceRows.length, 4);
  assert.equal(rf.hrZones.length, 4);
  assert.equal(rf.observedHrMax, 190);
  assert.equal(rf.targetHalfText, '1:50:00');
});

test('runningFocus 综合多次近期跑步，而不是只参考单次 10 km', () => {
  const entries = [
    { date: '2026-12-05', cardio: [{ kind: '户外跑', distanceKm: 10, sec: 3822, hrMax: 194 }] },
    { date: '2026-12-12', cardio: [{ kind: '户外跑', distanceKm: 5.03, sec: 2086 }] },
    { date: '2026-12-17', cardio: [{ kind: '户外跑', distanceKm: 5.04, sec: 2115 }] },
    { date: '2026-12-19', cardio: [{ kind: '跑步机', distanceKm: 5.05, sec: 2343 }] },
    { date: '2026-12-22', cardio: [{ kind: '户外跑', distanceKm: 4.2, sec: 1824 }] },
  ];
  const single = CF.runningFocus([entries[0]], { today: '2026-12-23' });
  const rf = CF.runningFocus(entries, { today: '2026-12-23' });
  assert.equal(rf.hasData, true);
  assert.equal(rf.basisCount, 5);
  assert.equal(rf.basisRuns.length, 5);
  assert.equal(rf.basis.date, '2026-12-05');
  assert.ok(rf.predictedHalfSec > single.predictedHalfSec);
  assert.ok(rf.predictedHalfSec < 11000);
  const html = CFWidgets.render('running-focus', { entries, today: '2026-12-23' });
  assert.match(html, /综合近 90 天 5 次跑步/);
  assert.match(html, /参考记录/);
  assert.match(html, /12-05 户外跑 10 km/);
});

test('runningFocus 生成备赛计划并跟踪本周完成情况', () => {
  const entries = [
    { date: '2026-11-21', cardio: [{ kind: '户外跑', distanceKm: 10.03, sec: 4536 }] },
    { date: '2026-12-05', cardio: [{ kind: '户外跑', distanceKm: 10, sec: 3822, hrMax: 194 }] },
    { date: '2026-12-12', cardio: [{ kind: '户外跑', distanceKm: 5.03, sec: 2086 }] },
    { date: '2026-12-17', cardio: [{ kind: '户外跑', distanceKm: 5.04, sec: 2115 }] },
    { date: '2026-12-21', strength: [{ exercise: '深蹲', items: [{ weight: 100, reps: 5, sets: 3 }] }], cardio: [] },
    { date: '2026-12-22', cardio: [{ kind: '户外跑', distanceKm: 4.2, sec: 1824 }] },
  ];
  const rf = CF.runningFocus(entries, { today: '2026-12-23', raceDate: '2027-02-01', goal: '半马跑进 1:50' });
  assert.equal(rf.plan.hasRace, true);
  assert.equal(rf.plan.daysLeft, 40);
  assert.equal(rf.plan.phaseLabel, '强化期');
  assert.equal(rf.plan.sessions.length, 4);
  assert.equal(rf.plan.completed, 2);
  assert.equal(rf.plan.sessions.find((s) => s.id === 'quality').done, true);
  assert.equal(rf.plan.sessions.find((s) => s.id === 'strength').done, true);
  assert.equal(rf.plan.weekRunsKm, 4.2);
  assert.equal(rf.plan.weekStrengthCount, 1);

  const taper = CF.runningFocus(entries, { today: '2026-12-23', raceDate: '2027-01-05' });
  assert.equal(taper.plan.phaseLabel, '减量期');
  assert.ok(taper.plan.longKm < rf.plan.longKm);

  const html = CFWidgets.render('running-focus', {
    entries, today: '2026-12-23', raceDate: '2027-02-01', goal: '半马跑进 1:50', weeklyGoal: 4,
  });
  assert.match(html, /半马备赛计划/);
  assert.match(html, /比赛日期/);
  assert.match(html, /data-running-plan-date/);
  assert.match(html, /本周完成 2\/4/);
});

test('runningTrend 返回每周预测曲线与 5 km、10 km 最好成绩', () => {
  const entries = [
    { date: '2026-11-21', cardio: [{ kind: '户外跑', distanceKm: 10.03, sec: 4536 }] },
    { date: '2026-12-05', cardio: [{ kind: '户外跑', distanceKm: 10, sec: 3822, hrMax: 194 }] },
    { date: '2026-12-12', cardio: [{ kind: '户外跑', distanceKm: 5.03, sec: 2086 }] },
    { date: '2026-12-17', cardio: [{ kind: '户外跑', distanceKm: 5.04, sec: 2115 }] },
    { date: '2026-12-22', cardio: [{ kind: '户外跑', distanceKm: 4.2, sec: 1824 }] },
  ];
  const rf = CF.runningFocus(entries, { today: '2026-12-23', raceDate: '2027-02-01' });
  assert.ok(rf.trend.points.length >= 2);
  assert.equal(rf.trend.last.sec, rf.predictedHalfSec);
  assert.ok(rf.trend.deltaSec != null);
  assert.ok(rf.trend.best5k && rf.trend.best5k.text === '34:33');
  assert.ok(rf.trend.best10k && rf.trend.best10k.text === '1:03:42');
  const html = CFWidgets.render('running-focus', {
    entries, today: '2026-12-23', raceDate: '2027-02-01', weeklyGoal: 4,
  });
  assert.match(html, /半马预测趋势/);
  assert.match(html, /run-trend-svg/);
  assert.match(html, /5 km <b>/);
  assert.match(html, /10 km <b>/);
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
