/* 按天文件格式的读写：App 内部仍用 entry（列表/统计都吃它），落盘和同步用 day doc */
(function (global) {
  'use strict';

  const Day = {};

  const pad = (n) => String(n).padStart(2, '0');

  Day.pathFor = function (base, date) {
    const root = String(base || 'data/workouts').replace(/\/+$/, '');
    return `${root}/${date.slice(0, 4)}/${date.slice(5, 7)}/${date}.json`;
  };

  Day.monthOf = (date) => date.slice(0, 7);
  Day.monthPath = (base, month) => `${String(base || 'data/workouts').replace(/\/+$/, '')}/${month.slice(0, 4)}/${month.slice(5, 7)}/_index.json`;
  Day.rootPath = (base) => `${String(base || 'data/workouts').replace(/\/+$/, '')}/index.json`;
  Day.tombstonePath = (base) => `${String(base || 'data/workouts').replace(/\/+$/, '')}/tombstones.json`;

  function imageKey(img) {
    if (!img) return '';
    if (typeof img === 'string') return img;
    return img.id || img.path || img.sha || img.name || '';
  }

  function mergeImages(prevImages, entryImages) {
    const map = new Map();
    [...(prevImages || []), ...(entryImages || [])].forEach((img) => {
      const key = imageKey(img);
      if (!key) return;
      const old = map.get(key);
      if (old && typeof old === 'object' && typeof img === 'object') {
        map.set(key, { ...old, ...img });
      } else if (!old || typeof img === 'object') {
        map.set(key, img);
      }
    });
    return [...map.values()];
  }
  Day.mergeImages = mergeImages;

  /* ---------- entry → day doc ---------- */
  Day.rawLines = function (entry) {
    const lines = [];
    if (entry.strengthSec) lines.push(`- 力量时长：${Math.round(entry.strengthSec / 60)} 分钟`);
    (entry.strength || []).forEach((s) => {
      const items = (s.items || []).map((i) => `${i.weight === 0 ? '自重' : `${i.weight} kg`}×${i.reps}×${i.sets}`).join('，');
      lines.push(`- ${s.exercise}：${items}${s.note ? `（${s.note}）` : ''}`);
    });
    (entry.cardio || []).forEach((c) => {
      const bits = [];
      if (c.distanceKm != null) bits.push(`${c.distanceKm} km`);
      if (c.sec != null) bits.push(`${Math.round(c.sec / 60)} 分钟`);
      if (c.paceSec != null && global.CF?.fmtPace) bits.push(`平均配速 ${global.CF.fmtPace(c.paceSec)}`);
      if (c.bestPaceSec != null && global.CF?.fmtPace) bits.push(`最佳配速 ${global.CF.fmtPace(c.bestPaceSec)}`);
      if (c.hrAvg != null) bits.push(`平均心率 ${c.hrAvg}`);
      if (c.hrMax != null) bits.push(`最大心率 ${c.hrMax}`);
      if (c.hrMin != null) bits.push(`最小心率 ${c.hrMin}`);
      if (c.cadenceSpm != null) bits.push(`步频 ${c.cadenceSpm} spm`);
      if (c.elevationGainM != null) bits.push(`累计爬升 ${c.elevationGainM} m`);
      if (c.powerAvgW != null) bits.push(`平均功率 ${c.powerAvgW} W`);
      (c.extraMetrics || []).forEach((m) => {
        if (m && m.label && m.value != null) bits.push(`${m.label} ${m.value}${m.unit ? ` ${m.unit}` : ''}`);
      });
      if (Array.isArray(c.splits) && c.splits.length) bits.push(`分段 ${c.splits.length} 段`);
      if (c.kcal != null) bits.push(`${Math.round(c.kcal)} kcal`);
      lines.push(`- ${c.kind}：${bits.join('，')}${c.note ? `（${c.note}）` : ''}`);
    });
    const b = entry.body || {};
    if (b.weight != null) lines.push(`- 体重：${b.weight} kg`);
    if (b.bodyfat != null) lines.push(`- 体脂：${b.bodyfat}%`);
    (entry.notes || []).forEach((n) => lines.push(`- ${n}`));
    (entry.rawTexts || []).forEach((n) => lines.push(`- 原始描述：${String(n).replace(/\s+/g, ' ')}`));
    return lines;
  };

  Day.entryToDoc = function (entry, prev) {
    const date = entry.date;
    const sessions = [];

    const strength = (entry.strength || []).filter((s) => s && s.exercise && (s.items || []).length);
    if (strength.length) {
      sessions.push({
        id: `${date}-strength`,
        kind: 'strength',
        sec: entry.strengthSec != null ? Number(entry.strengthSec) : null,
        strength: strength.map((s) => ({
          exercise: s.exercise,
          group: s.group || '其他',
          perSide: !!s.perSide,
          sets: (s.items || []).map((i) => ({
            weight: Number(i.weight) || 0,
            reps: Number(i.reps) || 0,
            sets: Number(i.sets) || 0,
            note: i.note || '',
          })),
          note: s.note || '',
        })),
      });
    }

    const cardio = (entry.cardio || []).filter((c) => c && c.kind);
    if (cardio.length) {
      sessions.push({
        id: `${date}-cardio`,
        kind: 'cardio',
        cardio: cardio.map((c) => (global.CF?.normalizeCardio ? global.CF.normalizeCardio(c) : {
          kind: c.kind,
          distanceKm: c.distanceKm != null ? Number(c.distanceKm) : null,
          sec: c.sec != null ? Number(c.sec) : null,
          paceSec: c.paceSec != null ? Number(c.paceSec) : null,
          hrAvg: c.hrAvg != null ? Number(c.hrAvg) : null,
          hrMax: c.hrMax != null ? Number(c.hrMax) : null,
          kcal: c.kcal != null ? Number(c.kcal) : null,
          note: c.note || '',
        })),
      });
    }

    const doc = {
      schema: 1,
      date,
      source: (prev && prev.source) || { file: 'app', heading: `## ${date}`, raw: Day.rawLines(entry) },
      sessions,
      body: entry.body || {},
      notes: entry.notes || [],
      rawTexts: entry.rawTexts || [],
      aiPending: !!entry.aiPending,
      aiProcessedAt: entry.aiProcessedAt || '',
      cardioEnrichVersion: Number(entry.cardioEnrichVersion || 0),
      images: mergeImages(prev && prev.images, entry.images),
      updatedAt: entry.editedAt || new Date().toISOString(),
    };
    if (prev && prev.fixes && prev.fixes.length) doc.fixes = prev.fixes;
    if (prev && prev.review && prev.review.length) doc.review = prev.review;
    if (prev && prev.unattributed && prev.unattributed.length) doc.unattributed = prev.unattributed;
    return doc;
  };

  /* ---------- day doc → entry ---------- */
  Day.docToEntry = function (doc) {
    const strength = [];
    const cardio = [];
    let strengthSec = null;
    (doc.sessions || []).forEach((s) => {
      if (s.kind === 'strength' && s.sec != null && Number.isFinite(Number(s.sec))) {
        strengthSec = Number(s.sec);
      }
      (s.strength || []).forEach((ex) => {
        strength.push({
          exercise: ex.exercise,
          group: ex.group || '其他',
          perSide: !!ex.perSide,
          items: (ex.sets || []).map((st) => ({
            weight: Number(st.weight) || 0,
            reps: Number(st.reps) || 0,
            sets: Number(st.sets) || 0,
            note: st.note || '',
          })),
          note: ex.note || '',
        });
      });
      (s.cardio || []).forEach((c) => {
        cardio.push(global.CF?.normalizeCardio ? global.CF.normalizeCardio(c) : {
          kind: c.kind,
          distanceKm: c.distanceKm != null ? Number(c.distanceKm) : null,
          sec: c.sec != null ? Number(c.sec) : null,
          paceSec: c.paceSec != null ? Number(c.paceSec) : null,
          hrAvg: c.hrAvg != null ? Number(c.hrAvg) : null,
          hrMax: c.hrMax != null ? Number(c.hrMax) : null,
          kcal: c.kcal != null ? Number(c.kcal) : null,
          note: c.note || '',
        });
      });
    });
    return {
      id: `d-${doc.date}`,
      date: doc.date,
      strengthSec,
      strength,
      cardio,
      body: doc.body || {},
      notes: doc.notes || [],
      rawTexts: Array.isArray(doc.rawTexts)
        ? doc.rawTexts
        : (typeof doc.rawText === 'string' ? [doc.rawText] : []),
      aiPending: !!doc.aiPending,
      aiProcessedAt: doc.aiProcessedAt || '',
      cardioEnrichVersion: Number(doc.cardioEnrichVersion || 0),
      images: Array.isArray(doc.images) ? doc.images : [],
      source: (doc.source && doc.source.heading) || '',
      editedAt: doc.updatedAt || '',
      _doc: doc,
    };
  };

  /* ---------- 统计（与 scripts/rebuild_index.py 口径一致） ---------- */
  Day.dayTotals = function (doc) {
    let sets = 0;
    let tonnage = 0;
    let km = 0;
    let sec = 0;
    (doc.sessions || []).forEach((s) => {
      (s.strength || []).forEach((ex) => {
        const mult = ex.perSide ? 2 : 1;
        (ex.sets || []).forEach((st) => {
          sets += st.sets || 0;
          tonnage += (st.weight || 0) * (st.reps || 0) * (st.sets || 0) * mult;
        });
      });
      (s.cardio || []).forEach((c) => {
        km += c.distanceKm || 0;
        sec += c.sec || 0;
      });
    });
    return {
      date: doc.date,
      strength: (doc.sessions || []).reduce((n, s) => n + (s.strength || []).length, 0),
      sets,
      tonnage: Math.round(tonnage * 10) / 10,
      cardio: (doc.sessions || []).reduce((n, s) => n + (s.cardio || []).length, 0),
      cardioKm: Math.round(km * 100) / 100,
      cardioSec: sec,
      body: !!(doc.body && Object.keys(doc.body).length),
      images: (doc.images || []).length,
      review: (doc.review || []).length,
    };
  };

  Day.aggregate = function (days) {
    return {
      days: days.length,
      sets: days.reduce((n, d) => n + d.sets, 0),
      tonnage: Math.round(days.reduce((n, d) => n + d.tonnage, 0) * 10) / 10,
      cardioKm: Math.round(days.reduce((n, d) => n + d.cardioKm, 0) * 100) / 100,
      cardioSec: days.reduce((n, d) => n + d.cardioSec, 0),
      bodyDays: days.filter((d) => d.body).length,
      images: days.reduce((n, d) => n + d.images, 0),
    };
  };

  Day.buildIndexes = function (docs) {
    const byMonth = {};
    // 同一天只算一次：先到先得（调用方按日期排序传入，天文件优先于 raw 副本）
    const seen = new Set();
    docs.filter((doc) => doc && doc.date).filter((doc) => {
      if (seen.has(doc.date)) return false;
      seen.add(doc.date);
      return true;
    }).forEach((doc) => {
      const m = Day.monthOf(doc.date);
      if (!byMonth[m]) byMonth[m] = [];
      byMonth[m].push(Day.dayTotals(doc));
    });
    Object.keys(byMonth).forEach((m) => byMonth[m].sort((a, b) => (a.date < b.date ? -1 : 1)));
    const months = Object.keys(byMonth).sort().map((m) => ({
      month: m,
      ...Day.aggregate(byMonth[m]),
    }));
    return { byMonth, months };
  };

  global.CFDay = Day;
})(window);