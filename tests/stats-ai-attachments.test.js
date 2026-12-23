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

test('力量时长仅部分记录时明确标记不完整，不把已记录分钟当成总时长', () => {
  const entries = [
    { date: '2026-12-18', strength: [{ exercise: '前蹲', items: [{ weight: 40, reps: 5, sets: 3 }] }], cardio: [] },
    { date: '2026-12-19', strength: [{ exercise: '卧推', items: [{ weight: 75, reps: 5, sets: 3 }] }], cardio: [] },
    { date: '2026-12-21', strengthSec: 2400, strength: [{ exercise: '卧推', items: [{ weight: 60, reps: 8, sets: 4 }] }], cardio: [] },
  ];

  const agg = CF.rangeStats(entries, '2026-12-17', '2026-12-23');
  assert.equal(agg.strengthSessions, 3);
  assert.equal(agg.strengthTimedSessions, 1);

  const brief = CF.statsBrief(agg, null, { from: '2026-12-17', to: '2026-12-23' });
  assert.equal(brief.力量训练天数, 3);
  assert.equal(brief.力量分钟, null);
  assert.equal(brief.已记录力量分钟, 40);
  assert.equal(brief.力量时长已记录次数, 1);
  assert.equal(brief.力量时长缺失次数, 2);
  assert.equal(brief.力量时长不完整, true);
  assert.match(brief.力量时长说明, /1\/3/);
  assert.match(brief.力量时长说明, /不能把 40 分钟当作力量训练总时长/);

  assert.equal(CF.trainingEntryBrief(entries[0]).力量时长未记录, true);
  assert.equal(CF.trainingEntryBrief(entries[2]).力量时长未记录, undefined);
});

test('力量时长全部记录或全部缺失时给出对应口径', () => {
  const complete = [{ date: '2026-12-21', strengthSec: 2400, strength: [{ exercise: '卧推', items: [{ weight: 60, reps: 8, sets: 4 }] }] }];
  const completeBrief = CF.statsBrief(CF.rangeStats(complete, '2026-12-21', '2026-12-21'), null, { from: '2026-12-21', to: '2026-12-21' });
  assert.equal(completeBrief.力量分钟, 40);
  assert.equal(completeBrief.已记录力量分钟, 40);
  assert.equal(completeBrief.力量时长已记录次数, 1);
  assert.equal(completeBrief.力量时长不完整, undefined);
  assert.equal(completeBrief.力量时长说明, undefined);

  const missing = [{ date: '2026-12-18', strength: [{ exercise: '深蹲', items: [{ weight: 80, reps: 8, sets: 4 }] }] }];
  const missingBrief = CF.statsBrief(CF.rangeStats(missing, '2026-12-18', '2026-12-18'), null, { from: '2026-12-18', to: '2026-12-18' });
  assert.equal(missingBrief.力量分钟, null);
  assert.equal(missingBrief.已记录力量分钟, 0);
  assert.equal(missingBrief.力量时长已记录次数, 0);
  assert.equal(missingBrief.力量时长不完整, true);
  assert.match(missingBrief.力量时长说明, /均未记录时长/);
});

test('备注中的“力量训练时长...约 N 分钟”可解析为截图估算时长', () => {
  const entry = {
    date: '2026-12-21',
    strength: [{ exercise: '卧推', items: [{ weight: 60, reps: 8, sets: 4 }] }],
    notes: ['力量训练时长按截图心率图横轴终点估算约 40 分钟'],
  };
  const stats = CF.entryStats(entry);
  assert.equal(stats.strengthSec, 2400);
  assert.equal(stats.strengthSecEstimated, true);
});

test('今日重点数据指纹随训练时长与有氧数据变化', () => {
  const base = [
    {
      date: '2026-12-18',
      strengthSec: 2700,
      strength: [{ exercise: '深蹲', items: [{ weight: 80, reps: 8, sets: 4 }] }],
      cardio: [],
      notes: [],
    },
    {
      date: '2026-12-21',
      strengthSec: 2520,
      strength: [{ exercise: '卧推', items: [{ weight: 60, reps: 8, sets: 4 }] }],
      cardio: [{ kind: '跑步', distanceKm: 5, sec: 1800 }],
      notes: ['状态不错'],
    },
  ];
  const a = CF.heroInsightStamp(base, '2026-12-15', '2026-12-21', '增肌', '膝盖注意');
  const same = CF.heroInsightStamp(base.map((e) => ({ ...e })), '2026-12-15', '2026-12-21', '增肌', '膝盖注意');
  assert.equal(a, same);

  const noSec = [{ ...base[0], strengthSec: null }, base[1]];
  assert.notEqual(a, CF.heroInsightStamp(noSec, '2026-12-15', '2026-12-21', '增肌', '膝盖注意'));

  const moreCardio = [base[0], { ...base[1], cardio: [{ kind: '跑步', distanceKm: 8, sec: 2700 }] }];
  assert.notEqual(a, CF.heroInsightStamp(moreCardio, '2026-12-15', '2026-12-21', '增肌', '膝盖注意'));

  assert.notEqual(a, CF.heroInsightStamp(base, '2026-12-15', '2026-12-21', '减脂', '膝盖注意'));
});
