const test = require('node:test');
const assert = require('node:assert/strict');
const CF = require('../app/js/core.js');

function isoOffset(days) {
  return CF.addDays(CF.todayISO(), days);
}

function strengthEntry(date, exercise, weight, reps, sets) {
  return {
    id: `e-${date}-${exercise}`,
    date,
    strength: [{ exercise, group: '腿', items: [{ weight, reps, sets }] }],
    cardio: [],
    notes: [],
    images: [],
  };
}

test('备份校验会拒绝缺少 entries 和错误日期的文件，并提示密钥风险', () => {
  const bad = CF.validateBackup({ entries: [{ date: '2026/12/01' }] });
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(' '), /有效日期/);

  const risky = CF.validateBackup({
    entries: [{ date: '2026-12-01', strength: [], cardio: [], notes: [], images: [] }],
    settings: { ai: { apiKey: 'secret' } },
  });
  assert.equal(risky.ok, true);
  assert.match(risky.warnings.join(' '), /API Key/);
});

test('删除进入回收站，恢复到同一天时合并组次和图片', () => {
  const date = isoOffset(-1);
  const oldEntry = {
    ...strengthEntry(date, '硬拉', 140, 5, 1),
    images: [{ id: 'img-1', path: `images/${date}.jpg` }],
    notes: ['旧备注'],
  };
  const current = strengthEntry(date, '深蹲', 120, 5, 5);
  const removed = CF.moveEntryToTrash([current], [], oldEntry, '2026-12-16T00:00:00Z');
  assert.equal(removed.entries.length, 1);
  assert.equal(removed.trash.length, 1);
  assert.equal(removed.trash[0].deletedAt != null, true);

  const restored = CF.restoreTrashEntry(removed.entries, removed.trash, oldEntry.id);
  assert.equal(restored.mergedWith, current.id);
  assert.equal(restored.entries.length, 1);
  const merged = restored.entries[0];
  assert.deepEqual(merged.strength.map((s) => s.exercise).sort(), ['深蹲', '硬拉']);
  assert.equal(merged.images.length, 1);
  assert.ok(merged.notes.includes('旧备注'));
});

test('本地召回能定位最近一次硬拉和指定日期范围', () => {
  const entries = [
    strengthEntry(isoOffset(-20), '硬拉', 130, 5, 1),
    strengthEntry(isoOffset(-3), '硬拉', 142, 3, 1),
    {
      id: 'run',
      date: isoOffset(-1),
      strength: [],
      cardio: [{ kind: '户外跑', distanceKm: 10, sec: 3600, hrAvg: 148 }],
      notes: [],
      images: [],
    },
  ];

  const latest = CF.recallTraining(entries, '上次硬拉多少', { today: CF.todayISO() });
  assert.equal(latest.latestSet.exercise, '传统硬拉');
  assert.equal(latest.latestSet.date, isoOffset(-3));
  assert.equal(latest.latestSet.sets[0].weight, 142);

  const runs = CF.recallTraining(entries, '最近7天跑步', { today: CF.todayISO() });
  assert.ok(runs.dates.includes(isoOffset(-1)));
});

test('快捷录入返回最近动作，训练分析输出负荷和提示结构', () => {
  const entries = [
    strengthEntry(isoOffset(-2), '硬拉', 140, 5, 5),
    strengthEntry(isoOffset(-1), '卧推', 75, 3, 3),
  ];
  const suggestions = CF.quickFillSuggestions(entries);
  assert.ok(suggestions.some((x) => x.exercise === '硬拉'));
  assert.equal(suggestions[0].items[0].weight, 75);

  const analysis = CF.analyzeTraining(entries, {}, 28);
  assert.equal(analysis.current.sessions, 2);
  assert.ok(Array.isArray(analysis.tips));
  assert.ok(Array.isArray(analysis.timeline));
  assert.equal(analysis.timeline.length, 8);
  assert.ok(analysis.load);
});

test('历史图片修复计划能识别大图压缩、重复展示图和缺失缩略图', () => {
  const largeLegacy = CF.imageRepairInfo({ blob: { size: 3_000_000, type: 'image/jpeg' } });
  assert.ok(largeLegacy.reasons.includes('compress'));
  assert.ok(largeLegacy.reasons.includes('thumbnail'));

  const duplicated = CF.imageRepairInfo({
    blob: { size: 3_000_000, type: 'image/jpeg' },
    uploadBlob: { size: 800_000, type: 'image/jpeg' },
    thumbBlob: { size: 40_000, type: 'image/jpeg' },
  });
  assert.ok(duplicated.reasons.includes('compact-display'));
  assert.equal(duplicated.duplicateBytes, 2_200_000);

  const smallGif = CF.imageRepairInfo({ blob: { size: 2_000_000, type: 'image/gif' } });
  assert.equal(smallGif.reasons.includes('compress'), false);
});

test('未同步日期和待提交远端路径的图片不能作为缓存清理', () => {
  const dirty = new Set(['2026-12-15']);
  const pending = new Set(['data/workouts/images/pending.jpg']);
  assert.equal(CF.canClearImageCache({}, {}), false);
  assert.equal(CF.canClearImageCache({ path: 'data/workouts/images/a.jpg' }, {}), true);
  assert.equal(CF.canClearImageCache(
    { path: 'data/workouts/images/a.jpg', date: '2026-12-15' },
    { dirtyDates: dirty },
  ), false);
  assert.equal(CF.canClearImageCache(
    { path: 'data/workouts/images/pending.jpg' },
    { pendingPaths: pending },
  ), false);
  assert.equal(CF.canClearImageCache(
    { path: 'data/workouts/images/a.jpg', date: '2026-11-01' },
    { dirtyDates: dirty, pendingPaths: pending },
  ), true);
});
