const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
const CF = require('../app/js/core.js');

const entries = [
  {
    id: 'squat-heavy-single',
    date: '2026-12-01',
    strength: [{
      exercise: '深蹲',
      items: [{ weight: 140, reps: 1, sets: 1 }],
    }],
  },
  {
    id: 'squat-volume',
    date: '2026-12-08',
    strength: [{
      exercise: '深蹲',
      items: [{ weight: 120, reps: 10, sets: 1 }],
    }],
  },
];

test('动作序列保留记录 ID、实际最大重量组和总次数', () => {
  const series = CF.exerciseSeries(entries, '深蹲');

  assert.equal(series.length, 2);
  assert.equal(series[0].id, 'squat-heavy-single');
  assert.equal(series[0].topWeight, 140);
  assert.equal(series[0].topReps, 1);
  assert.equal(series[1].topWeight, 120);
  assert.equal(series[1].topReps, 10);
  assert.equal(series[1].repsTotal, 10);
  assert.equal(series[1].e1rm, 160);
});

test('PR 列表区分实际最大重量日期与最佳估算 1RM 组', () => {
  const pr = CF.prList(entries).find((item) => item.exercise === '深蹲');

  assert.equal(pr.topWeight, 140);
  assert.equal(pr.topReps, 1);
  assert.equal(pr.topDate, '2026-12-01');
  assert.equal(pr.bestWeight, 120);
  assert.equal(pr.bestReps, 10);
  assert.equal(pr.bestDate, '2026-12-08');
  assert.equal(pr.e1rm, 160);
});
