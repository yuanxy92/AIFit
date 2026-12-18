const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
const CF = require('../app/js/core.js');

const entries = [
  {
    id: 'e1',
    date: '2026-12-01',
    strength: [{ exercise: '平板卧推', items: [{ weight: 60, reps: 8, sets: 4 }] }],
    cardio: [],
    notes: ['肩胛有点紧'],
    rawTexts: ['今天状态一般'],
  },
  {
    id: 'e2',
    date: '2026-12-08',
    strength: [{
      exercise: '平板卧推',
      items: [{ weight: 60, reps: 8, sets: 4 }, { weight: 65, reps: 6, sets: 3 }],
    }],
    cardio: [],
    notes: [],
  },
  {
    id: 'e3',
    date: '2026-12-15',
    strength: [{ exercise: '平板卧推', items: [{ weight: 70, reps: 5, sets: 2 }] }],
    cardio: [{ kind: '户外跑', distanceKm: 5, sec: 2500, note: '低心率慢跑' }],
    notes: [],
  },
];

test('记录搜索按动作、备注、有氧和日期范围过滤', () => {
  assert.deepEqual(CF.filterEntries(entries, { query: '卧推' }).map((e) => e.id), ['e1', 'e2', 'e3']);
  assert.deepEqual(CF.filterEntries(entries, { query: '低心率' }).map((e) => e.id), ['e3']);
  assert.deepEqual(CF.filterEntries(entries, { query: '户外跑' }).map((e) => e.id), ['e3']);
  assert.deepEqual(CF.filterEntries(entries, { query: '肩胛' }).map((e) => e.id), ['e1']);
  assert.deepEqual(CF.filterEntries(entries, { query: '卧推 70' }).map((e) => e.id), ['e3']);
  assert.deepEqual(CF.filterEntries(entries, { from: '2026-12-05', to: '2026-12-10' }).map((e) => e.id), ['e2']);
  assert.deepEqual(CF.filterEntries(entries, { query: '不存在' }), []);
});

test('记录筛选支持力量、有氧、身体和有图类型', () => {
  const list = [
    { id: 's', date: '2026-12-10', strength: [{ exercise: '深蹲', items: [{ weight: 100, reps: 5, sets: 3 }] }], cardio: [], body: {} },
    { id: 'c', date: '2026-12-11', strength: [], cardio: [{ kind: '户外跑', distanceKm: 5 }], body: {} },
    { id: 'b', date: '2026-12-12', strength: [], cardio: [], body: { weight: 77 } },
    { id: 'i', date: '2026-12-13', strength: [], cardio: [], body: {}, images: [{ id: 'img1' }] },
  ];
  assert.deepEqual(CF.filterEntries(list, { type: 'strength' }).map((e) => e.id), ['s']);
  assert.deepEqual(CF.filterEntries(list, { type: 'cardio' }).map((e) => e.id), ['c']);
  assert.deepEqual(CF.filterEntries(list, { type: 'body' }).map((e) => e.id), ['b']);
  assert.deepEqual(CF.filterEntries(list, { type: 'image' }).map((e) => e.id), ['i']);
  assert.deepEqual(CF.filterEntries(list, { type: 'all', from: '2026-12-11', to: '2026-12-12' }).map((e) => e.id), ['c', 'b']);
});

test('记录搜索匹配大小写不敏感的英文别名与日期', () => {
  const list = [
    { id: 'a', date: '2026-12-10', strength: [{ exercise: '深蹲', items: [{ weight: 100, reps: 5, sets: 3 }] }], cardio: [], notes: ['Squat day'] },
  ];
  assert.deepEqual(CF.filterEntries(list, { query: 'squat' }).map((e) => e.id), ['a']);
  assert.deepEqual(CF.filterEntries(list, { query: '2026-12-10' }).map((e) => e.id), ['a']);
});

test('记录动作时返回当前日期前的最近一次与不含当前编辑项的历史最佳', () => {
  const info = CF.exerciseLastPerformance(entries, '卧推', {
    beforeDate: '2026-12-15',
    excludeId: 'e3',
  });

  assert.equal(info.exercise, '平板卧推');
  assert.equal(info.last.date, '2026-12-08');
  assert.deepEqual(info.last.items, [
    { weight: 60, reps: 8, sets: 4 },
    { weight: 65, reps: 6, sets: 3 },
  ]);
  assert.equal(info.best.date, '2026-12-08');
  assert.equal(Math.round(info.best.e1rm), 78);
});

test('历史最佳包含全部历史，上次只取编辑日期之前', () => {
  const info = CF.exerciseLastPerformance(entries, '平板卧推', {
    beforeDate: '2026-12-05',
  });

  assert.equal(info.last.date, '2026-12-01');
  assert.equal(info.best.date, '2026-12-15');
  assert.equal(info.best.weight, 70);
  assert.equal(info.best.reps, 5);
});

test('动作别名按同一规范动作匹配历史', () => {
  const list = [
    { id: 'a', date: '2026-12-01', strength: [{ exercise: '杠铃深蹲', items: [{ weight: 100, reps: 5, sets: 3 }] }] },
    { id: 'b', date: '2026-12-08', strength: [{ exercise: '深蹲', items: [{ weight: 110, reps: 5, sets: 3 }] }] },
  ];
  const info = CF.exerciseLastPerformance(list, '深蹲', { beforeDate: '2026-12-15' });
  assert.equal(info.last.date, '2026-12-08');
  assert.equal(info.best.date, '2026-12-08');
  assert.equal(info.best.weight, 110);
});

test('没有同动作历史时返回 null', () => {
  assert.equal(CF.exerciseLastPerformance(entries, '相扑硬拉', { beforeDate: '2026-12-15' }), null);
  assert.equal(CF.exerciseLastPerformance(entries, '', {}), null);
});