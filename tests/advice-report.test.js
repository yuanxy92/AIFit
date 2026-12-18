const test = require('node:test');
const assert = require('node:assert/strict');

const CF = require('../app/js/core.js');

test('AI 建议上下文只提供客观指标，不生成本地规则建议', () => {
  const report = CF.adviceMetrics([], { weeklyGoal: 4 });
  assert.equal(report.metrics.activeDays28, 0);
  assert.equal(report.metrics.sessions7, 0);
  assert.equal(report.metrics.loadRatio, null);
  assert.equal(report.actions, undefined);
  assert.equal(report.factors, undefined);
});

test('近期训练会汇总训练量、有氧时长和容量指标', () => {
  const today = CF.todayISO();
  const entries = [
    {
      date: CF.addDays(today, -2),
      strength: [{ exercise: '硬拉', group: '背', items: [{ weight: 142, reps: 3, sets: 5 }] }],
      cardio: [{ kind: '户外跑', distanceKm: 12, sec: 3600 }],
    },
    {
      date: CF.addDays(today, -1),
      strength: [{ exercise: '深蹲', group: '腿', items: [{ weight: 125, reps: 5, sets: 5 }] }],
      cardio: [{ kind: '骑行', distanceKm: 35, sec: 6600 }],
    },
  ];

  const report = CF.adviceMetrics(entries, { weeklyGoal: 4 });
  assert.equal(report.metrics.sessions7, 2);
  assert.equal(report.metrics.cardioMinutes7, 170);
  assert.ok(report.metrics.tonnage7 > 5000);
  assert.equal(report.metrics.baselineReliable, false);
});
