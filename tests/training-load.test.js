const test = require('node:test');
const assert = require('node:assert/strict');

const CF = require('../app/js/core.js');

function dayOffset(base, offset) {
  return CF.addDays(base, offset);
}

test('急慢性负荷比按覆盖天数折算周均', () => {
  const today = '2026-12-23';
  const entries = [];
  // 近 7 天 3 次，每次 10 组（估算 25 分钟）；其余 21 天 12 次，共 375 分钟，周均 93.75。
  [0, -2, -4].forEach((off) => {
    entries.push({
      date: dayOffset(today, off),
      strength: [{ exercise: '深蹲', group: '腿', items: [{ weight: 100, reps: 5, sets: 10 }] }],
      cardio: [], body: {}, notes: [], rawTexts: [],
    });
  });
  [-7, -9, -11, -13, -15, -17, -19, -21, -23, -25, -26, -27].forEach((off) => {
    entries.push({
      date: dayOffset(today, off),
      strength: [{ exercise: '卧推', group: '胸', items: [{ weight: 70, reps: 5, sets: 10 }] }],
      cardio: [], body: {}, notes: [], rawTexts: [],
    });
  });

  const load = CF.trainingLoad(entries, { today });
  assert.equal(load.acuteMinutes, 75);
  assert.equal(load.chronicWeeklyMinutes, 93.8);
  assert.equal(load.ratio, 0.8);
  assert.equal(load.status, '合理');
  assert.equal(load.tone, 'good');
  assert.equal(load.historyDays, 28);
  assert.equal(load.estimated, true);
});

test('近两天肌群组数与跑步分段漂移', () => {
  const today = '2026-12-23';
  const entries = [
    {
      date: today,
      strength: [{ exercise: '深蹲', group: '腿', items: [{ weight: 100, reps: 5, sets: 5 }] }],
      cardio: [{
        kind: '户外跑', distanceKm: 4, sec: 1260,
        splits: [
          { distanceKm: 1, sec: 300, hrAvg: 140 },
          { distanceKm: 1, sec: 300, hrAvg: 140 },
          { distanceKm: 1, sec: 330, hrAvg: 154 },
          { distanceKm: 1, sec: 330, hrAvg: 154 },
        ],
      }],
      body: {}, notes: [], rawTexts: [],
    },
    {
      date: dayOffset(today, -1),
      strength: [
        { exercise: '深蹲', group: '腿', items: [{ weight: 100, reps: 5, sets: 4 }] },
        { exercise: '卧推', group: '胸', items: [{ weight: 75, reps: 5, sets: 6 }] },
      ],
      cardio: [], body: {}, notes: [], rawTexts: [],
    },
  ];

  const load = CF.trainingLoad(entries, { today });
  assert.deepEqual(load.groups48h.map((g) => [g.name, g.sets, g.level]), [
    ['腿', 9, 'mid'],
    ['胸', 6, 'mid'],
  ]);
  assert.equal(load.runDrift.length, 1);
  assert.equal(load.runDrift[0].paceFadePct, 10);
  assert.equal(load.runDrift[0].hrDriftPct, 10);
});