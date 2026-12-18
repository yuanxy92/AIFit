const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
const CF = require('../app/js/core.js');
require('../app/js/dayfile.js');

test('有氧指标标准化会保留心率、配速、设备扩展指标并去重', () => {
  const c = CF.normalizeCardio({
    kind: '室内跑',
    distanceKm: '3.2',
    sec: '1980',
    hrAvg: '150',
    hrMax: 160,
    hrMin: 121,
    cadenceSpm: '153',
    elevationGainM: '12.5',
    powerAvgW: '210',
    bestPaceSec: '417',
    extraMetrics: [
      { label: '平均步幅', value: '1.04', unit: 'm' },
      { label: '平均步幅', value: 1.04, unit: 'm' },
      { label: '无效指标', value: '--' },
    ],
  });

  assert.equal(c.distanceKm, 3.2);
  assert.equal(c.hrMin, 121);
  assert.equal(c.cadenceSpm, 153);
  assert.equal(c.elevationGainM, 12.5);
  assert.equal(c.bestPaceSec, 417);
  assert.deepEqual(c.extraMetrics, [{ label: '平均步幅', value: 1.04, unit: 'm' }]);
});

test('文本解析不会把最大心率、最大步频或最快配速误当成平均值', () => {
  const parsed = CF.parseTrainingText(
    '室内跑步 10分钟 最大心率160 平均步频153 最大步频164 最快配速6\'57"',
    '2026-12-17',
  );
  const run = parsed.cardio[0];

  assert.equal(run.hrAvg, null);
  assert.equal(run.hrMax, 160);
  assert.equal(run.cadenceSpm, 153);
  assert.equal(run.bestPaceSec, 417);
  assert.equal(run.paceSec, null);
});

test('文本解析可读取完整心率、步频、爬升、功率和配速', () => {
  const parsed = CF.parseTrainingText(
    '室内跑步 5km 30分钟 平均心率150 最大心率160 最小心率121 平均步频153 累计爬升18m 平均功率210W 平均配速8\'13" 最快配速6\'57" 220kcal',
    '2026-12-17',
  );
  const run = parsed.cardio[0];

  assert.equal(run.distanceKm, 5);
  assert.equal(run.hrAvg, 150);
  assert.equal(run.hrMax, 160);
  assert.equal(run.hrMin, 121);
  assert.equal(run.cadenceSpm, 153);
  assert.equal(run.elevationGainM, 18);
  assert.equal(run.powerAvgW, 210);
  assert.equal(run.paceSec, 493);
  assert.equal(run.bestPaceSec, 417);
  assert.equal(run.kcal, 220);
});

test('同日合并会补齐缺失指标并合并不同的扩展指标', () => {
  const hit = CF.normalizeCardio({ kind: '室内跑', hrAvg: 150 });
  const source = CF.normalizeCardio({
    kind: '室内跑',
    hrMax: 160,
    hrMin: 121,
    extraMetrics: [{ label: '触地时间', value: 331, unit: 'ms' }],
  });

  CF.mergeCardioInto(hit, source);

  assert.equal(hit.hrAvg, 150);
  assert.equal(hit.hrMax, 160);
  assert.equal(hit.hrMin, 121);
  assert.deepEqual(hit.extraMetrics, [{ label: '触地时间', value: 331, unit: 'ms' }]);
});

test('按天 JSON 往返和 Markdown 摘要保留新增指标', () => {
  const entry = {
    date: '2026-12-17',
    strength: [],
    cardio: [{
      kind: '室内跑',
      distanceKm: 3.2,
      sec: 1980,
      hrAvg: 150,
      hrMax: 160,
      hrMin: 121,
      cadenceSpm: 153,
      bestPaceSec: 417,
      extraMetrics: [{ label: '触地时间', value: 331, unit: 'ms' }],
    }],
    notes: [],
    rawTexts: ['今天前掌内侧有点磨，后程比前半程更累。'],
    aiPending: true,
    images: [],
  };

  const doc = global.CFDay.entryToDoc(entry);
  const back = global.CFDay.docToEntry(doc);
  const run = back.cardio[0];

  assert.equal(run.hrMin, 121);
  assert.equal(run.cadenceSpm, 153);
  assert.equal(run.bestPaceSec, 417);
  assert.deepEqual(run.extraMetrics, [{ label: '触地时间', value: 331, unit: 'ms' }]);
  assert.deepEqual(back.rawTexts, ['今天前掌内侧有点磨，后程比前半程更累。']);
  assert.equal(back.aiPending, true);
  assert.equal(CF.trainingEntryBrief(back).待AI整理, true);
  assert.equal(CF.trainingEntryBrief(back).原始描述[0], '今天前掌内侧有点磨，后程比前半程更累。');

  const markdown = global.CFDay.rawLines(entry).join('\n');
  assert.match(markdown, /最小心率 121/);
  assert.match(markdown, /步频 153/);
  assert.match(markdown, /最佳配速 6'57/);
  assert.match(markdown, /触地时间 331 ms/);
  assert.match(markdown, /原始描述：今天前掌内侧/);
});

test('旧版只有截图或原文、没有结构化指标的记录会识别为待 AI 整理', () => {
  assert.equal(CF.inferAIPending({ images: [{ id: 'img-1' }] }), true);
  assert.equal(CF.inferAIPending({ rawTexts: ['今天跑了一段，具体数据在截图里'] }), true);
  assert.equal(CF.inferAIPending({
    rawTexts: ['5km 30分钟'],
    cardio: [{ kind: '室内跑', distanceKm: 5, sec: 1800 }],
  }), false);
  assert.equal(CF.inferAIPending({
    rawTexts: ['已经由 AI 整理'],
    aiProcessedAt: '2026-12-17T12:00:00.000Z',
  }), false);
});

test('超长截图切分后每段都在模型安全边长内，并保留相邻重叠', () => {
  const rects = CF.aiImageSlicePlan(1264, 18000);

  assert.ok(rects.length >= 4);
  rects.forEach((rect) => {
    assert.equal(rect.sw, 1264);
    assert.ok(rect.sh <= 4096);
    assert.ok(rect.dw <= 2000);
    assert.ok(rect.dh <= 4096);
    assert.ok(rect.sy >= 0 && rect.sy + rect.sh <= 18000);
  });
  for (let i = 1; i < rects.length; i += 1) {
    assert.ok(rects[i].sy < rects[i - 1].sy + rects[i - 1].sh);
  }
});

test('常见长截图会按安全高度分段', () => {
  const rects = CF.aiImageSlicePlan(1264, 7673);
  assert.ok(rects.length >= 2);
  assert.equal(rects[0].count, rects.length);
  rects.forEach((rect) => assert.ok(rect.dh <= 4096));
});

test('历史跑步记录只在缺少关键指标且有原始来源时提示补全', () => {
  const source = { images: [{ id: 'img-1' }] };
  const sparseRun = { kind: '户外跑', distanceKm: 5, sec: 1800 };
  const richRun = {
    kind: '户外跑',
    hrMin: 121,
    cadenceSpm: 153,
    bestPaceSec: 417,
    extraMetrics: [
      { label: '触地时间', value: 279, unit: 'ms' },
      { label: '垂直振幅', value: 10, unit: 'cm' },
      { label: '左侧平衡', value: 49.2, unit: '%' },
    ],
  };

  assert.equal(CF.entryCanEnrichCardio({ ...source, cardio: [sparseRun] }), true);
  assert.equal(CF.entryCanEnrichCardio({ ...source, cardio: [richRun] }), false);
  assert.equal(CF.entryCanEnrichCardio({
    ...source,
    cardio: [{
      kind: '户外跑',
      hrAvg: 161,
      hrMax: 169,
      paceSec: 420,
      cadenceSpm: 166,
      extraMetrics: richRun.extraMetrics.concat([
        { label: '平均速度', value: 8.58, unit: 'km/h' },
        { label: '触地平衡', value: 50, unit: '%' },
      ]),
    }],
  }), false);
  assert.equal(CF.entryCanEnrichCardio({
    ...source,
    cardio: [sparseRun],
    cardioEnrichVersion: CF.CARDIO_ENRICH_VERSION,
  }), false);
  assert.equal(CF.entryCanEnrichCardio({ cardio: [sparseRun] }), false);
  assert.equal(CF.entryCanEnrichCardio({
    ...source,
    cardio: [{ kind: '力量训练' }],
  }), false);
});

test('跑步补全版本会随按天文档和同日合并保留', () => {
  const entry = {
    date: '2026-12-17',
    cardioEnrichVersion: 1,
    cardio: [],
    notes: [],
    images: [],
  };
  const back = global.CFDay.docToEntry(global.CFDay.entryToDoc(entry));
  assert.equal(back.cardioEnrichVersion, 1);

  const merged = CF.mergeDayEntries(
    { date: '2026-12-17', cardioEnrichVersion: 0 },
    { date: '2026-12-17', cardioEnrichVersion: 1 },
  );
  assert.equal(merged.cardioEnrichVersion, 1);
});

test('同日合并保留原始描述，并在 AI 整理完成后清除待整理状态', () => {
  const merged = CF.mergeDayEntries(
    {
      date: '2026-12-17',
      notes: [],
      rawTexts: ['截图里有心率和配速'],
      images: [{ id: 'img-1' }],
      aiPending: true,
    },
    {
      date: '2026-12-17',
      notes: ['室内跑 5km'],
      cardio: [{ kind: '室内跑', distanceKm: 5, sec: 1800 }],
      aiPending: false,
      aiProcessedAt: '2026-12-17T12:30:00.000Z',
    },
  );

  assert.deepEqual(merged.rawTexts, ['截图里有心率和配速']);
  assert.equal(merged.aiPending, false);
  assert.equal(merged.aiProcessedAt, '2026-12-17T12:30:00.000Z');
  assert.equal(merged.cardio[0].distanceKm, 5);
});
