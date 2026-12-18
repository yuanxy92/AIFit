const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
const CF = require('../app/js/core.js');
require('../app/js/dayfile.js');

test('跑步分段明细会标准化数值、推导配速并丢弃空分段', () => {
  const c = CF.normalizeCardio({
    kind: '户外跑',
    distanceKm: 5,
    sec: 1800,
    splits: [
      { label: '第 1 公里', distanceKm: '1', sec: '415', hrAvg: '152' },
      { distanceKm: 0.5, sec: 210 },
      { label: '曲线', hrAvg: null, sec: null, paceSec: null, distanceKm: null },
      { label: '第 3 公里', paceSec: '430', hrAvg: 164.4 },
    ],
  });

  assert.equal(c.splits.length, 3);
  assert.deepEqual(c.splits[0], {
    label: '第 1 公里',
    distanceKm: 1,
    sec: 415,
    paceSec: 415,
    hrAvg: 152,
  });
  assert.equal(c.splits[1].distanceKm, 0.5);
  assert.equal(c.splits[1].paceSec, 420);
  assert.equal(c.splits[2].label, '第 3 公里');
  assert.equal(c.splits[2].hrAvg, 164);
  assert.equal(c.splits[2].paceSec, 430);
});

test('分段明细超过 60 段时只保留前 60 段', () => {
  const many = Array.from({ length: 80 }, (_, i) => ({ distanceKm: 1, sec: 400 + i }));
  const c = CF.normalizeCardio({ kind: '户外跑', splits: many });
  assert.equal(c.splits.length, 60);
  assert.equal(c.splits[59].sec, 459);
});

test('同日合并只补齐缺失的分段明细，不覆盖已有分段', () => {
  const hit = CF.normalizeCardio({ kind: '户外跑', hrAvg: 150 });
  const source = CF.normalizeCardio({
    kind: '户外跑',
    splits: [{ label: '第 1 公里', distanceKm: 1, sec: 420, hrAvg: 151 }],
  });
  CF.mergeCardioInto(hit, source);
  assert.equal(hit.splits.length, 1);

  CF.mergeCardioInto(hit, CF.normalizeCardio({
    kind: '户外跑',
    splits: [{ label: '第 2 公里', distanceKm: 1, sec: 410 }],
  }));
  assert.equal(hit.splits.length, 1);
  assert.equal(hit.splits[0].label, '第 1 公里');
});

test('按天文档往返保留分段明细，并出现在 Markdown 摘要中', () => {
  const entry = {
    date: '2026-12-18',
    strength: [],
    cardio: [{
      kind: '户外跑',
      distanceKm: 3,
      sec: 1260,
      hrAvg: 152,
      splits: [
        { label: '第 1 公里', distanceKm: 1, sec: 415, paceSec: 415, hrAvg: 149 },
        { label: '第 2 公里', distanceKm: 1, sec: 420, paceSec: 420, hrAvg: 154 },
        { label: '第 3 公里', distanceKm: 1, sec: 425, paceSec: 425, hrAvg: 155 },
      ],
    }],
    notes: [],
    rawTexts: [],
    images: [],
  };

  const doc = global.CFDay.entryToDoc(entry);
  const back = global.CFDay.docToEntry(doc);
  assert.equal(back.cardio[0].splits.length, 3);
  assert.equal(back.cardio[0].splits[1].paceSec, 420);
  assert.match(global.CFDay.rawLines(entry).join('\n'), /分段 3 段/);
});

test('只有分段明细分段时也视为已有结构化数据', () => {
  assert.equal(CF.entryHasStructuredData({
    cardio: [{ kind: '户外跑', splits: [{ distanceKm: 1, sec: 420 }] }],
  }), true);
});