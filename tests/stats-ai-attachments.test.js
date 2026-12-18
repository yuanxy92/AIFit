const test = require('node:test');
const assert = require('node:assert/strict');

const CF = require('../app/js/core.js');

test('区间统计汇总心率极值、热量、爬升和最快配速', () => {
  const entries = [
    {
      date: '2026-12-16',
      strength: [],
      cardio: [{
        kind: '跑步', distanceKm: 5, sec: 2500, hrAvg: 150, hrMax: 168, hrMin: 132,
        kcal: 420, elevationGainM: 36, bestPaceSec: 285,
      }],
    },
    {
      date: '2026-12-17',
      strength: [],
      cardio: [{
        kind: '骑行', distanceKm: 20, sec: 3600, hrAvg: 135, hrMax: 155, hrMin: 120,
        kcal: 610, elevationGainM: 120,
      }],
    },
  ];

  const agg = CF.rangeStats(entries, '2026-12-16', '2026-12-17');
  assert.equal(agg.sessions, 2);
  assert.equal(agg.hrMax, 168);
  assert.equal(agg.hrMin, 120);
  assert.equal(agg.kcal, 1030);
  assert.equal(agg.elevationGainM, 156);
  assert.equal(agg.bestPaceSec, 285);
  assert.ok(agg.avgHR > 135 && agg.avgHR < 150);

  const brief = CF.statsBrief(agg, null, { from: '2026-12-16', to: '2026-12-17' });
  assert.equal(brief.最大心率, 168);
  assert.equal(brief.最小心率, 120);
  assert.equal(brief.热量kcal, 1030);
  assert.equal(brief.累计爬升m, 156);
  assert.equal(brief.最快配速秒每km, 285);
  assert.equal(brief.有氧项目.跑步.距离km, 5);
});

test('训练附件摘要保留新增有氧指标且不包含图片二进制信息', () => {
  const brief = CF.trainingEntryBrief({
    date: '2026-12-16',
    strength: [{ exercise: '硬拉', items: [{ weight: 140, reps: 3, sets: 5 }] }],
    cardio: [{
      kind: '跑步', distanceKm: 8, sec: 4000, hrAvg: 151, hrMax: 160, hrMin: 139,
      bestPaceSec: 417, cadenceSpm: 153, elevationGainM: 42, powerAvgW: 245,
      extraMetrics: [{ label: '触地时间', value: 331, unit: 'ms' }],
    }],
    body: { weight: 77 },
    notes: ['状态不错'],
    images: [{ id: 'img-1', path: 'data/workouts/images/a.jpg' }],
  });

  assert.equal(brief.日期, '2026-12-16');
  assert.deepEqual(brief.力量[0].组次, ['140kg×3×5']);
  assert.equal(brief.有氧[0].最大心率, 160);
  assert.equal(brief.有氧[0].最小心率, 139);
  assert.equal(brief.有氧[0].步频spm, 153);
  assert.equal(brief.有氧[0].扩展指标[0].label, '触地时间');
  assert.equal(brief.图片数, 1);
  assert.equal(JSON.stringify(brief).includes('data:image'), false);
});
