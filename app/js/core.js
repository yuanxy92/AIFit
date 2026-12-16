/* AIFit — 核心逻辑：文本解析、统计、规则建议、导出
   无依赖，浏览器与 node 均可加载。 */
(function (global) {
  'use strict';

  const CF = {};

  // ---------- 基础工具 ----------
  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseISO = (s) => {
    const [y, m, d] = String(s).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const addDays = (iso, n) => {
    const d = parseISO(iso);
    d.setDate(d.getDate() + n);
    return toISO(d);
  };
  const diffDays = (a, b) => Math.round((parseISO(a) - parseISO(b)) / 86400000);
  const weekStart = (iso) => {
    const d = parseISO(iso);
    const wd = (d.getDay() + 6) % 7; // 周一为一周起点
    d.setDate(d.getDate() - wd);
    return toISO(d);
  };
  const todayISO = () => toISO(new Date());
  const round = (v, n = 1) => {
    const p = Math.pow(10, n);
    return Math.round(v * p) / p;
  };
  const fmtNum = (v, n = 1) => {
    if (v == null || Number.isNaN(v)) return '—';
    const r = round(v, n);
    return Number.isInteger(r) ? String(r) : r.toFixed(n);
  };
  const fmtDur = (sec) => {
    if (!sec) return '—';
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h) return `${h}:${pad(m)}:${pad(s)}`;
    return `${m}:${pad(s)}`;
  };
  const fmtDurCn = (sec) => {
    if (!sec) return '—';
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h) return `${h} 小时 ${m} 分`;
    if (m) return `${m} 分 ${s} 秒`;
    return `${s} 秒`;
  };
  const fmtPace = (secPerKm) => {
    if (!secPerKm) return '—';
    const m = Math.floor(secPerKm / 60);
    const s = Math.round(secPerKm % 60);
    return `${m}'${pad(s)}"/km`;
  };
  const fmtTonnage = (kg) => {
    if (!kg) return '0 kg';
    if (kg >= 1000) return `${fmtNum(kg / 1000, 1)} t`;
    return `${Math.round(kg)} kg`;
  };
  const weekdayCn = (iso) => '日一二三四五六'[parseISO(iso).getDay()];

  Object.assign(CF, {
    toISO, parseISO, addDays, diffDays, weekStart, todayISO, round, fmtNum,
    fmtDur, fmtDurCn, fmtPace, fmtTonnage, weekdayCn, pad,
  });

  // ---------- 动作库 ----------
  CF.EXERCISES = [
    { n: '平板卧推', g: '胸', al: ['平板卧推', '杠铃平板卧推', '平板推胸', '卧推', 'bench press', 'bench'] },
    { n: '上斜卧推', g: '胸', al: ['上斜卧推', '上斜杠铃卧推', '上斜哑铃卧推', '上斜推胸', '上斜'] },
    { n: '窄距卧推', g: '胸', al: ['窄距卧推'] },
    { n: '器械夹胸', g: '胸', al: ['夹胸', '飞鸟', '蝴蝶机'] },
    { n: '俯卧撑', g: '胸', al: ['俯卧撑', 'push-up', 'pushup'] },
    { n: '深蹲', g: '腿', al: ['杠铃深蹲', '深蹲', 'squat'] },
    { n: '前蹲', g: '腿', al: ['前蹲', 'front squat'] },
    { n: '保加利亚蹲', g: '腿', al: ['保加利亚蹲', '保加利亚单腿蹲', '保加利亚'] },
    { n: '坐姿蹬腿', g: '腿', al: ['坐姿蹬腿', '蹬腿', '腿举'] },
    { n: '俯卧腿弯举', g: '腿', al: ['俯卧腿弯举', '腿弯举'] },
    { n: '腿屈伸', g: '腿', al: ['腿屈伸'] },
    { n: '罗马尼亚硬拉', g: '腿', al: ['罗马尼亚硬拉', 'RDL', '直腿硬拉'] },
    { n: '传统硬拉', g: '腿', al: ['传统硬拉', '硬拉', 'deadlift'] },
    { n: '相扑硬拉', g: '腿', al: ['相扑硬拉'] },
    { n: '高翻', g: '举重', al: ['高翻', 'clean'] },
    { n: '引体向上', g: '背', al: ['引体向上', '自重引体', '引体', 'pull-up', 'pullup'] },
    { n: '负重引体', g: '背', al: ['负重引体', '加重引体', 'weighted pull-up'] },
    { n: '对握引体', g: '背', al: ['对握引体', '反握引体', 'chin-up'] },
    { n: '高位下拉', g: '背', al: ['高位下拉', '下拉'] },
    { n: '杠铃划船', g: '背', al: ['杠铃划船', '俯身划船'] },
    { n: '单臂哑铃划船', g: '背', al: ['单臂哑铃划船', '单臂划船'] },
    { n: '哑铃划船', g: '背', al: ['哑铃划船'] },
    { n: '坐姿划船', g: '背', al: ['坐姿划船', '器械划船'] },
    { n: '杠铃实力推', g: '肩', al: ['杠铃实力推', '实力推', '站姿推举', '站姿推举'] },
    { n: '哑铃推举', g: '肩', al: ['哑铃推举', '哑铃推肩', '推肩', '坐姿推举'] },
    { n: '侧平举', g: '肩', al: ['侧平举'] },
    { n: '前平举', g: '肩', al: ['前平举'] },
    { n: '绳索臂屈伸', g: '臂', al: ['绳索臂屈伸', '臂屈伸', '三头下压'] },
    { n: '哑铃弯举', g: '臂', al: ['哑铃弯举', '杠铃弯举', '弯举'] },
    { n: '平板支撑', g: '核心', al: ['平板支撑', 'plank'] },
    { n: '卷腹', g: '核心', al: ['卷腹'] },
  ];

  const ALIAS_INDEX = (() => {
    const list = [];
    CF.EXERCISES.forEach((ex) => ex.al.forEach((a) => list.push({ a: a.toLowerCase(), ex })));
    return list.sort((x, y) => y.a.length - x.a.length);
  })();

  CF.detectExercise = function (text) {
    const low = String(text).toLowerCase();
    for (const it of ALIAS_INDEX) {
      if (low.includes(it.a)) return it.ex;
    }
    return null;
  };

  CF.CARDIO = [
    { k: '户外跑', al: ['户外跑', '户外慢跑', '户外跑步', '路跑', '跑山'] },
    { k: '跑步机', al: ['跑步机', '室内跑', 'treadmill'] },
    { k: '单车', al: ['室内单车', '单车', '骑行', '自行车', '动感单车'] },
    { k: '划船机', al: ['划船机', '划船', '水阻'] },
    { k: '椭圆机', al: ['椭圆机', '椭圆'] },
    { k: '跳绳', al: ['跳绳', '双摇'] },
    { k: '爬楼机', al: ['爬楼机', '爬梯'] },
    { k: '椭圆/其他', al: ['有氧操', '开合跳'] },
  ];
  CF.detectCardio = function (text) {
    for (const c of CF.CARDIO) {
      if (c.al.some((a) => text.includes(a))) return c.k;
    }
    return null;
  };

  // ---------- 文本解析 ----------
  const NUM = '(\\d+(?:\\.\\d+)?)';

  function parseDuration(text) {
    let m = text.match(/(\d+)\s*(?:小时|h)\s*(\d+)?\s*分?/);
    if (m) return Number(m[1]) * 3600 + (m[2] ? Number(m[2]) * 60 : 0);
    m = text.match(/(\d+)\s*分(?:钟)?\s*(\d+)?\s*秒/);
    if (m) return Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0);
    m = text.match(/(\d+)\s*(?:分钟|min)(?![a-z])/);
    if (m) return Number(m[1]) * 60;
    return null;
  }

  function parseSets(text) {
    const out = [];
    // 组数 × 次数 / 次数 × 组数（显式带单位）
    let m2 = text.match(/(\d+)\s*组\s*[×xX*]\s*(\d+)\s*(?:次|个)/);
    if (m2) {
      const w0 = text.match(new RegExp(`${NUM}\\s*(?:kg|公斤)`));
      return [{ weight: w0 ? Number(w0[1]) : 0, reps: Number(m2[2]), sets: Number(m2[1]) }];
    }
    // 重量 × 次数 × 组数
    const reTriple = new RegExp(`${NUM}\\s*(?:kg|公斤)?\\s*[×xX*]\\s*(\\d+)\\s*(?:次|rep)?\\s*[×xX*]\\s*(\\d+)\\s*(?:组|set)?`, 'g');
    let m;
    while ((m = reTriple.exec(text))) {
      out.push({ weight: Number(m[1]), reps: Number(m[2]), sets: Number(m[3]) });
    }
    if (out.length) return out;
    // 次数 × 组数
    const reRepsSets = text.match(/(\d+)\s*次\s*[×xX*]\s*(\d+)\s*组/);
    if (reRepsSets) {
      return [{ weight: 0, reps: Number(reRepsSets[1]), sets: Number(reRepsSets[2]) }];
    }
    // 重量 + 组/次（两个数字）
    const weightM = text.match(new RegExp(`${NUM}\\s*(?:kg|公斤)`));
    const pair = text.match(/(\d+)\s*[×xX*]\s*(\d+)/);
    if (pair) {
      const a = Number(pair[1]);
      const b = Number(pair[2]);
      const weight = weightM ? Number(weightM[1]) : 0;
      return [{ weight, reps: Math.max(a, b), sets: Math.min(a, b) }];
    }
    // 完成 6、5、5、5 次
    const listM = text.match(/(?:完成|次数)?\s*((?:\d+\s*[、,]\s*)+\d+)\s*次/);
    if (listM) {
      const nums = listM[1].split(/[、,]/).map((x) => parseInt(x.trim(), 10)).filter((x) => x > 0 && x <= 100);
      if (nums.length) {
        const weight = weightM ? Number(weightM[1]) : 0;
        return [{ weight, reps: Math.round(nums.reduce((a, b) => a + b, 0) / nums.length), sets: nums.length }];
      }
    }
    // 约 5 组，共 40 次
    const gM = text.match(/(\d+)\s*组/);
    const totalM = text.match(/(?:共)?约?\s*(\d+)\s*次/);
    const perSet = text.match(/(\d+)\s*次\s*\/\s*组/);
    if (gM && (totalM || perSet)) {
      const sets = Number(gM[1]);
      let reps = perSet ? Number(perSet[1]) : Math.round(Number(totalM[1]) / sets);
      if (!reps || reps < 1) reps = 1;
      return [{ weight: weightM ? Number(weightM[1]) : 0, reps, sets }];
    }
    return out;
  }

  function parseCardioLine(text, kind) {
    const item = {
      kind,
      distanceKm: null, sec: null, paceSec: null,
      hrAvg: null, hrMax: null, kcal: null, note: '',
    };
    let m = text.match(new RegExp(`${NUM}\\s*(?:km|公里)`));
    if (m) item.distanceKm = Number(m[1]);
    item.sec = parseDuration(text);
    m = text.match(/(\d+)\s*['′’]\s*(\d{1,2})\s*(?:"|″|”)?\s*\/?\s*(?:km|公里)?/);
    if (m) item.paceSec = Number(m[1]) * 60 + Number(m[2]);
    m = text.match(/平均\s*\/?\s*最高?\s*心率\s*(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (m) { item.hrAvg = Number(m[1]); item.hrMax = Number(m[2]); }
    else {
      m = text.match(/(?:平均)?心率\s*(\d{2,3})/);
      if (m) item.hrAvg = Number(m[1]);
      m = text.match(/最高心率\s*(\d{2,3})/);
      if (m) item.hrMax = Number(m[1]);
    }
    m = text.match(new RegExp(`${NUM}\\s*(?:kcal|千卡|大卡)`));
    if (m) item.kcal = Number(m[1]);
    if (!item.paceSec && item.distanceKm && item.sec) {
      item.paceSec = Math.round(item.sec / item.distanceKm);
    }
    return item;
  }

  function parseBodyLine(text) {
    const body = {};
    let m = text.match(/(?<!目标)(?<!控制)体重\s*[:：]?\s*(\d+(?:\.\d+)?)/);
    if (m) body.weight = Number(m[1]);
    m = text.match(/体脂(?:率)?\s*[:：]?\s*(\d+(?:\.\d+)?)\s*%?/);
    if (m) body.bodyfat = Number(m[1]);
    m = text.match(/骨骼肌\s*[:：]?\s*(\d+(?:\.\d+)?)/);
    if (m) body.skeletal = Number(m[1]);
    m = text.match(/腰围\s*[:：]?\s*(\d+(?:\.\d+)?)/);
    if (m) body.waist = Number(m[1]);
    m = text.match(/臀围\s*[:：]?\s*(\d+(?:\.\d+)?)/);
    if (m) body.hip = Number(m[1]);
    return body;
  }

  /* 把一段自由文本解析成结构化条目 */
  CF.parseTrainingText = function (text, fallbackDate) {
    const res = { date: fallbackDate || todayISO(), strength: [], cardio: [], body: {}, notes: [] };
    const lines = String(text || '').split(/[\n\r]+/).map((s) => s.trim()).filter(Boolean);

    for (const raw of lines) {
      let line = raw.replace(/^[-*•]\s*/, '');
      const excl = line.match(/^([^\d，,。；;:：]{2,12})[：:]\s*(.+)$/);
      let headName = null;
      if (excl) { headName = excl[1].trim(); line = excl[2]; }

      const ex = headName ? CF.detectExercise(headName) : CF.detectExercise(line);
      const cardioKind = CF.detectCardio(headName || line);

      // 有氧：先判定，避免“跑步机 5km”被当成力量
      if (cardioKind && (CF.detectCardio(line) || !ex || /km|公里|分|秒|配速|心率/.test(line))) {
        const item = parseCardioLine(line, cardioKind);
        if (item.distanceKm || item.sec) {
          const same = res.cardio.find((c) => c.kind === item.kind);
          if (same) {
            ['distanceKm', 'sec', 'paceSec', 'hrAvg', 'hrMax', 'kcal'].forEach((k) => {
              if (same[k] == null && item[k] != null) same[k] = item[k];
            });
          } else res.cardio.push(item);
          continue;
        }
      }

      if (ex) {
        const sets = parseSets(line);
        if (sets.length) {
          const found = res.strength.find((s) => s.exercise === ex.n);
          const target = found || { exercise: ex.n, group: ex.g, items: [], note: '' };
          sets.forEach((s) => target.items.push(s));
          if (!found) res.strength.push(target);
          continue;
        }
        // 只有次数，没有重量/组数
        const repM = line.match(/(\d+)\s*(?:次|个)/g);
        if (repM) {
          const nums = repM.map((x) => parseInt(x, 10)).filter((n) => n > 0 && n <= 200);
          if (nums.length) {
            const total = nums.reduce((a, b) => a + b, 0);
            const found = res.strength.find((s) => s.exercise === ex.n);
            const target = found || { exercise: ex.n, group: ex.g, items: [], note: '' };
            target.items.push({ weight: 0, reps: Math.round(total / nums.length), sets: nums.length });
            if (!found) res.strength.push(target);
            continue;
          }
        }
      }

      const body = parseBodyLine(line);
      if (Object.keys(body).length) { Object.assign(res.body, body); continue; }
      res.notes.push(raw.trim());
    }

    // 同一动作合并重复行
    res.strength.forEach((s) => {
      s.items = s.items.filter((i) => i.reps > 0 && i.sets > 0);
    });
    res.strength = res.strength.filter((s) => s.items.length);
    return res;
  };

  // ---------- 指标 ----------
  CF.e1rm = (weight, reps) => {
    if (!weight || !reps) return 0;
    if (reps === 1) return weight;
    return weight * (1 + reps / 30); // Epley
  };

  CF.entryStats = function (entry) {
    let tonnage = 0, sets = 0, reps = 0;
    const groups = {};
    (entry.strength || []).forEach((s) => {
      (s.items || []).forEach((it) => {
        sets += it.sets || 0;
        reps += (it.sets || 0) * (it.reps || 0);
        tonnage += (it.weight || 0) * (it.sets || 0) * (it.reps || 0);
      });
      const g = s.group || (CF.detectExercise(s.exercise) || {}).g || '其他';
      groups[g] = (groups[g] || 0) + 1;
    });
    let cardioSec = 0, cardioKm = 0;
    (entry.cardio || []).forEach((c) => {
      cardioSec += c.sec || 0;
      cardioKm += c.distanceKm || 0;
    });
    let strengthSec = Number(entry.strengthSec) || 0;
    let strengthSecEstimated = false;
    const hasStrength = (entry.strength || []).length > 0;
    if (!strengthSec && hasStrength) {
      const noteText = (entry.notes || []).join('\n');
      const timeline = noteText.match(/力量训练记录[\s\S]{0,320}?时间轴约?\s*(\d+(?:\.\d+)?)\s*分钟/);
      if (timeline) {
        strengthSec = Math.round(Number(timeline[1]) * 60);
        strengthSecEstimated = true;
      }
    }
    return {
      tonnage, sets, reps, groups, cardioSec, cardioKm, strengthSec, strengthSecEstimated,
      totalSec: strengthSec + cardioSec,
      hasStrength,
      hasCardio: (entry.cardio || []).length > 0,
      hasBody: !!(entry.body && Object.keys(entry.body).length),
    };
  };

  const inRange = (iso, from, to) => iso >= from && iso <= to;

  /* 区间汇总 */
  CF.rangeStats = function (entries, from, to) {
    const list = entries.filter((e) => inRange(e.date, from, to));
    const agg = {
      from, to, days: diffDays(to, from) + 1,
      sessions: 0, strengthSessions: 0, cardioSessions: 0,
      tonnage: 0, sets: 0, reps: 0,
      strengthSec: 0, strengthEstimatedSec: 0, cardioSec: 0, totalSec: 0, cardioKm: 0,
      hrWeighted: 0, hrWeight: 0,
      groups: {}, kinds: {}, entries: list,
    };
    list.forEach((e) => {
      const s = CF.entryStats(e);
      if (s.hasStrength || s.hasCardio) agg.sessions += 1;
      if (s.hasStrength) agg.strengthSessions += 1;
      if (s.hasCardio) agg.cardioSessions += 1;
      agg.tonnage += s.tonnage;
      agg.sets += s.sets;
      agg.reps += s.reps;
      agg.strengthSec += s.strengthSec;
      if (s.strengthSecEstimated) agg.strengthEstimatedSec += s.strengthSec;
      agg.cardioSec += s.cardioSec;
      agg.totalSec += s.totalSec;
      agg.cardioKm += s.cardioKm;
      Object.keys(s.groups).forEach((g) => { agg.groups[g] = (agg.groups[g] || 0) + 1; });
      (e.cardio || []).forEach((c) => {
        agg.kinds[c.kind] = agg.kinds[c.kind] || { sec: 0, km: 0, count: 0 };
        agg.kinds[c.kind].sec += c.sec || 0;
        agg.kinds[c.kind].km += c.distanceKm || 0;
        agg.kinds[c.kind].count += 1;
        if (c.hrAvg && c.sec) { agg.hrWeighted += c.hrAvg * c.sec; agg.hrWeight += c.sec; }
      });
    });
    agg.avgHR = agg.hrWeight ? Math.round(agg.hrWeighted / agg.hrWeight) : null;
    agg.weeks = agg.days / 7;
    agg.sessionsPerWeek = round(agg.sessions / agg.weeks, 2);
    return agg;
  };

  /* 按周聚合 */
  CF.weeklySeries = function (entries, weekCount, endISO) {
    const end = weekStart(endISO || todayISO());
    const out = [];
    for (let i = weekCount - 1; i >= 0; i -= 1) {
      const ws = addDays(end, -7 * i);
      const we = addDays(ws, 6);
      const agg = CF.rangeStats(entries, ws, we);
      out.push({ weekStart: ws, weekEnd: we, sessions: agg.sessions, tonnage: agg.tonnage, strengthSec: agg.strengthSec, cardioSec: agg.cardioSec, totalSec: agg.totalSec, cardioKm: agg.cardioKm, sets: agg.sets });
    }
    return out;
  };

  /* 某日期时已知的体重（用于自重动作估算） */
  CF.bodyWeightAt = function (entries, date) {
    const list = (entries || []).filter((e) => e.body && e.body.weight).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!list.length) return null;
    let pick = null;
    list.forEach((e) => { if (e.date <= date) pick = e.body.weight; });
    return pick || list[0].body.weight || null;
  };

  /* 单动作历史 */
  CF.exerciseSeries = function (entries, exercise) {
    const pts = [];
    const selfLoad = (entries || []).some((e) => (e.strength || []).some((x) => x.exercise === exercise && (x.items || []).some((it) => !(it.weight > 0))));
    entries.forEach((e) => {
      const s = (e.strength || []).find((x) => x.exercise === exercise);
      if (!s) return;
      let best = { e1rm: 0, weight: 0, reps: 0, sets: 0, tonnage: 0, repsTotal: 0 };
      const bw = CF.bodyWeightAt(entries, e.date);
      s.items.forEach((it) => {
        const load = selfLoad ? ((bw || 0) + (it.weight || 0)) : (it.weight || 0);
        const e1 = CF.e1rm(load, it.reps);
        if (e1 > best.e1rm) best = { e1rm: e1, weight: it.weight, reps: it.reps, sets: it.sets, tonnage: best.tonnage, repsTotal: best.repsTotal };
        best.tonnage += (it.weight || 0) * (it.sets || 0) * (it.reps || 0);
        best.repsTotal += (it.sets || 0) * (it.reps || 0);
      });
      pts.push({ date: e.date, ...best });
    });
    return pts.sort((a, b) => (a.date < b.date ? -1 : 1));
  };

  CF.allExercises = function (entries) {
    const map = {};
    entries.forEach((e) => (e.strength || []).forEach((s) => {
      map[s.exercise] = map[s.exercise] || { exercise: s.exercise, sessions: 0, group: s.group };
      map[s.exercise].sessions += 1;
    }));
    return Object.values(map).sort((a, b) => b.sessions - a.sessions);
  };

  /* PR 列表 */
  CF.prList = function (entries, daysBack) {
    const from = daysBack ? addDays(todayISO(), -daysBack) : null;
    return CF.allExercises(entries).map((item) => {
      const series = CF.exerciseSeries(entries, item.exercise);
      const weighted = series.filter((p) => p.weight > 0);
      const best = (weighted.length ? weighted : series).reduce((a, b) => (b.e1rm > a.e1rm || (!a.e1rm && b.repsTotal > (a.repsTotal || 0)) ? b : a), {});
      const recent = series.filter((p) => !from || p.date >= from);
      const prev = series.slice(0, -1);
      let delta = null;
      if (recent.length && prev.length) {
        const last = recent[recent.length - 1];
        const before = prev[prev.length - 1];
        if (last.e1rm && before.e1rm) delta = round(((last.e1rm - before.e1rm) / before.e1rm) * 100, 1);
      }
      return {
        exercise: item.exercise, group: item.group, sessions: item.sessions,
        bestWeight: best.weight || 0, bestReps: best.reps || 0,
        e1rm: round(best.e1rm || 0, 1), bestDate: best.date || null,
        last: series.length ? series[series.length - 1] : null, delta,
      };
    });
  };

  /* 有氧效率：按周平均配速与心率 */
  CF.RUN_KINDS = ['户外跑', '跑步机'];
  CF.runSeries = function (entries, kindFilter) {
    const pts = [];
    const filter = kindFilter === undefined ? CF.RUN_KINDS : kindFilter;
    entries.forEach((e) => (e.cardio || []).forEach((c) => {
      if (filter && !filter.includes(c.kind)) return;
      if (!c.distanceKm || !c.sec) return;
      pts.push({ date: e.date, kind: c.kind, km: c.distanceKm, sec: c.sec, pace: c.sec / c.distanceKm, hr: c.hrAvg, kcal: c.kcal });
    }));
    return pts.sort((a, b) => (a.date < b.date ? -1 : 1));
  };

  /* 体重序列 */
  CF.bodySeries = function (entries) {
    const pts = [];
    entries.forEach((e) => {
      if (!e.body) return;
      if (e.body.weight) pts.push({ date: e.date, weight: e.body.weight, bodyfat: e.body.bodyfat || null });
    });
    return pts.sort((a, b) => (a.date < b.date ? -1 : 1));
  };

  /* 连续训练天数 / 周 */
  CF.streak = function (entries) {
    const dates = new Set(entries.map((e) => e.date));
    let cur = 0;
    let d = todayISO();
    if (!dates.has(d)) d = addDays(d, -1);
    while (dates.has(d)) { cur += 1; d = addDays(d, -1); }
    let restDays = 0;
    d = todayISO();
    while (!dates.has(d) && restDays < 30) { restDays += 1; d = addDays(d, -1); }
    return { current: cur, restDays };
  };

  // ---------- 规则建议 ----------
  CF.insights = function (entries, settings) {
    const out = [];
    const today = todayISO();
    const st = settings || {};
    const goalFreq = Number(st.weeklyGoal) || 4;

    const cur28 = CF.rangeStats(entries, addDays(today, -27), today);
    const prev28 = CF.rangeStats(entries, addDays(today, -55), addDays(today, -28));
    const cur7 = CF.rangeStats(entries, addDays(today, -6), today);
    const prev7 = CF.rangeStats(entries, addDays(today, -13), addDays(today, -7));

    const push = (level, title, detail) => out.push({ level, title, detail });

    // 1. 频次
    if (!cur28.sessions) {
      push('warn', '近 4 周没有记录', '如果训练在进行但没有记录，先把截图或文字补进来，统计才会准。');
    } else {
      const gap = goalFreq - cur28.sessionsPerWeek;
      if (gap > 0.8) {
        push('warn', '训练频次低于目标', `近 28 天日均 ${cur28.sessionsPerWeek.toFixed(2)} 次/周，目标 ${goalFreq} 次/周，还差约 ${gap.toFixed(1)} 次/周。`);
      } else if (cur28.sessionsPerWeek > goalFreq + 1.5) {
        push('warn', '频次偏高，注意恢复', `近 28 天 ${cur28.sessionsPerWeek.toFixed(2)} 次/周，明显高于目标 ${goalFreq} 次/周。`);
      } else {
        push('good', '训练频次达标', `近 28 天 ${cur28.sessionsPerWeek.toFixed(2)} 次/周，目标 ${goalFreq} 次/周。`);
      }
    }

    // 1.5 近 4 周 vs 前 4 周
    if (prev28.sessions && cur28.sessions) {
      const dt = prev28.tonnage ? ((cur28.tonnage - prev28.tonnage) / prev28.tonnage) * 100 : 0;
      push('info', '近 4 周与前 4 周对比',
        `训练 ${prev28.sessions} → ${cur28.sessions} 次；力量容量 ${fmtTonnage(prev28.tonnage)} → ${fmtTonnage(cur28.tonnage)}（${dt > 0 ? '+' : ''}${dt.toFixed(0)}%）；有氧 ${Math.round(prev28.cardioSec / 60)} → ${Math.round(cur28.cardioSec / 60)} 分钟。`);
    }

    // 2. 力量容量周环比
    if (prev7.tonnage > 0 && cur7.tonnage > 0) {
      const chg = ((cur7.tonnage - prev7.tonnage) / prev7.tonnage) * 100;
      if (chg > 30) push('warn', '本周力量容量跳增', `本周 ${fmtTonnage(cur7.tonnage)}，较上周 ${fmtTonnage(prev7.tonnage)} 增加 ${chg.toFixed(0)}%，单周涨幅超过 30% 通常伴随疲劳累积，建议下周稳住或略降。`);
      else if (chg < -30) push('info', '本周力量容量明显回落', `本周 ${fmtTonnage(cur7.tonnage)}，较上周下降 ${Math.abs(chg).toFixed(0)}%。若是减量安排属正常，否则检查是否缺记录。`);
    }

    // 3. 动作停滞
    const prs = CF.prList(entries);
    prs.filter((p) => p.sessions >= 4).slice(0, 8).forEach((p) => {
      const series = CF.exerciseSeries(entries, p.exercise).filter((x) => x.e1rm > 0);
      if (series.length < 4) return;
      const last4 = series.slice(-4);
      const first = last4[0].e1rm;
      const last = last4[last4.length - 1].e1rm;
      const span = diffDays(last4[last4.length - 1].date, last4[0].date);
      if (span >= 21 && first > 0 && Math.abs((last - first) / first) < 0.02) {
        push('info', `${p.exercise} 进入平台期`, `近 ${span} 天 4 次训练估算 1RM 基本持平（${Math.round(last)} kg 左右）。可考虑改变组次结构（如 5×5 换成 3×3 或加一次高强度单组）。`);
      }
    });

    // 4. 有氧效率
    const runs28 = CF.runSeries(cur28.entries);
    const runsPrev = CF.runSeries(prev28.entries);
    if (runs28.length >= 2 && runsPrev.length >= 2) {
      const avgPace = (arr) => arr.reduce((a, r) => a + r.pace * r.km, 0) / arr.reduce((a, r) => a + r.km, 0);
      const hrArr = (arr) => arr.filter((r) => r.hr);
      const p1 = avgPace(runs28);
      const p0 = avgPace(runsPrev);
      const h1 = hrArr(runs28);
      const h0 = hrArr(runsPrev);
      const hr1 = h1.length ? h1.reduce((a, r) => a + r.hr, 0) / h1.length : null;
      const hr0 = h0.length ? h0.reduce((a, r) => a + r.hr, 0) / h0.length : null;
      let detail = `近 28 天有氧 ${runs28.length} 次，加权平均配速 ${fmtPace(p1)}；前 28 天 ${fmtPace(p0)}。`;
      if (hr1 && hr0) detail += ` 平均心率 ${hr1.toFixed(0)} → 前 28 天 ${hr0.toFixed(0)} bpm。`;
      if (p1 < p0 - 8 && hr1 && hr0 && hr1 > hr0 + 3) {
        push('warn', '配速变快但心率更高', `${detail} 速度提升伴随心率抬升，注意是否处于疲劳或睡眠不足状态。`);
      } else if (p1 < p0 - 8) {
        push('good', '有氧配速在进步', `${detail} 同强度下速度提升，有氧基础在建立。`);
      } else {
        push('info', '有氧强度分布', detail);
      }
    }

    // 4.5 长距离有氧
    const longRuns = CF.runSeries(cur28.entries).filter((r) => r.km >= 8);
    if (longRuns.length) {
      const best = longRuns.reduce((a, b) => (b.km > a.km ? b : a));
      push('good', '有长距离刺激', `近 28 天有 ${longRuns.length} 次 8 km 以上跑步，最长 ${best.km} km（${best.date}，配速 ${fmtPace(best.pace)}）。耐力基础在这类课里累积，注意跑后 48 小时内别再加下肢大重量。`);
    }

    // 5. 连续训练与休息
    const streak = CF.streak(entries);
    if (streak.current >= 5) push('warn', `已连续训练 ${streak.current} 天`, '连续 5 天以上没有完整休息日，建议安排 1 天低强度或完全休息，尤其是下肢高容量之后。');
    if (streak.restDays >= 4) push('info', `已连续 ${streak.restDays} 天没有训练记录`, '若因恢复或出差，回归时先做一次中等强度适应课，避免直接冲重量。');

    // 6. 肌群间隔
    const lastByGroup = {};
    [...entries].sort((a, b) => (a.date < b.date ? -1 : 1)).forEach((e) => {
      const gs = new Set((e.strength || []).map((s) => s.group || '其他'));
      gs.forEach((g) => { lastByGroup[g] = e.date; });
    });
    const legs = lastByGroup['腿'];
    if (legs && diffDays(today, legs) <= 1) {
      push('info', '下肢刚练完', `最近一次腿部训练在 ${legs}（${diffDays(today, legs)} 天前）。下肢大重量后 48 小时内再上强度会影响质量，间隔开更好。`);
    }

    // 7. 体重 / 目标
    const body = CF.bodySeries(entries);
    if (body.length >= 2) {
      const first = body[0];
      const last = body[body.length - 1];
      const days = diffDays(last.date, first.date);
      const chg = last.weight - first.weight;
      let detail = `${first.date} ${first.weight} kg → ${last.date} ${last.weight} kg，${days > 0 ? `${days} 天变化 ${chg > 0 ? '+' : ''}${chg.toFixed(1)} kg（约 ${(chg / (days / 7)).toFixed(2)} kg/周）` : '同一天内多次测量'}。`;
      const target = Number(st.targetWeight);
      if (target) {
        const togo = last.weight - target;
        detail += ` 距目标 ${target} kg 还有 ${togo.toFixed(1)} kg。`;
        if (days >= 14 && chg / (days / 7) < -1.0) detail += ' 减重速度超过每周 1 kg，容易掉肌肉，建议放慢并保证蛋白摄入。';
      }
      push('info', '体重趋势', detail);
    }

    // 8. 比赛倒计时
    if (st.raceDate) {
      const left = diffDays(st.raceDate, today);
      if (left >= 0 && left <= 21) {
        push('warn', `距比赛 ${left} 天`, '进入减量期：力量训练保留强度、砍掉约 1/3～1/2 容量；有氧以短而轻为主，赛前 3 天只做唤醒。');
      }
    }

    // 9. 结构比例
    if (cur28.sessions >= 3) {
      const ratio = cur28.tonnage ? cur28.cardioSec / 60 : 0;
      if (ratio < 30) push('info', '有氧偏少', `近 28 天有氧合计 ${Math.round(cur28.cardioSec / 60)} 分钟。若目标含减脂或耐力，建议每周至少 2 次 30 分钟以上低强度有氧。`);
    }

    const rank = { warn: 0, good: 1, info: 2 };
    return out.sort((a, b) => rank[a.level] - rank[b.level]);
  };

  // ---------- 导出 ----------
  CF.exportMarkdown = function (entries) {
    const lines = [];
    const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : 1));
    sorted.forEach((e) => {
      const d = parseISO(e.date);
      lines.push(`## ${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`, '');
      if (e.strength && e.strength.length) {
        lines.push('**力量训练**', '');
        e.strength.forEach((s) => {
          const parts = s.items.map((it) => (it.weight ? `${it.weight} kg × ${it.reps} × ${it.sets}` : `${it.reps} 次 × ${it.sets} 组`));
          const tonnage = s.items.reduce((a, it) => a + (it.weight || 0) * it.reps * it.sets, 0);
          const reps = s.items.reduce((a, it) => a + it.reps * it.sets, 0);
          lines.push(`- ${s.exercise}：${parts.join('，')}，共 ${reps} 次${tonnage ? `，训练量 ${Math.round(tonnage)} kg` : ''}。`);
        });
        lines.push('');
      }
      if (e.cardio && e.cardio.length) {
        lines.push('**有氧训练**', '');
        e.cardio.forEach((c) => {
          const seg = [];
          if (c.distanceKm) seg.push(`${c.distanceKm} km`);
          if (c.sec) seg.push(fmtDurCn(c.sec));
          if (c.paceSec) seg.push(`平均配速 ${fmtPace(c.paceSec)}`);
          if (c.hrAvg) seg.push(`平均心率 ${c.hrAvg} bpm`);
          if (c.hrMax) seg.push(`最高心率 ${c.hrMax} bpm`);
          if (c.kcal) seg.push(`${Math.round(c.kcal)} kcal`);
          lines.push(`- ${c.kind}：${seg.join('，')}。`);
        });
        lines.push('');
      }
      if (e.body && Object.keys(e.body).length) {
        lines.push('**身体数据**', '');
        const b = e.body;
        if (b.weight) lines.push(`- 体重：${b.weight} kg`);
        if (b.bodyfat) lines.push(`- 体脂率：${b.bodyfat}%`);
        if (b.skeletal) lines.push(`- 骨骼肌：${b.skeletal} kg`);
        if (b.waist) lines.push(`- 腰围：${b.waist} cm`);
        lines.push('');
      }
      if (e.notes && e.notes.length) {
        e.notes
          .filter((n) => !/^\[.*\]\(images\//.test(n) && !/^\[.*\]\(data\//.test(n))
          .forEach((n) => lines.push(`- ${n}`));
        lines.push('');
      }
    });
    return lines.join('\n');
  };

  /* 给 AI 的紧凑摘要 */
  CF.buildAIContext = function (entries, settings, days, query) {
    days = days || 28;
    const today = todayISO();
    const from = addDays(today, -days + 1);
    const cur = CF.rangeStats(entries, from, today);
    const prev = CF.rangeStats(entries, addDays(from, -days), addDays(from, -1));
    const weeks = CF.weeklySeries(entries, Math.ceil(days / 7) + 3, today);
    const prs = CF.prList(entries).slice(0, 12);
    const body = CF.bodySeries(entries).slice(-8);
    const formatEntry = (e) => {
      const dayStats = CF.entryStats(e);
      return {
        日期: e.date,
        力量分钟: dayStats.strengthSec ? Math.round(dayStats.strengthSec / 60) : null,
        力量时长为截图估算: dayStats.strengthSecEstimated || undefined,
        力量: (e.strength || []).map((s) => `${s.exercise} ${s.items.map((i) => (i.weight ? `${i.weight}kg×${i.reps}×${i.sets}` : `${i.reps}×${i.sets}`)).join('/')}`),
        有氧: (e.cardio || []).map((c) => `${c.kind} ${c.distanceKm ? c.distanceKm + 'km ' : ''}${c.sec ? Math.round(c.sec / 60) + 'min' : ''}${c.hrAvg ? ' HR' + c.hrAvg : ''}`),
        身体: e.body,
        备注: (e.notes || []).slice(0, 2),
      };
    };
    const recent = [...entries].filter((e) => e.date >= addDays(today, -13)).sort((a, b) => (a.date < b.date ? -1 : 1));

    const q = String(query || '').trim();
    let relevant = [];
    if (q) {
      const dateSet = new Set();
      const ranges = [];
      const addValidDate = (y, m, d) => {
        const iso = `${y}-${pad(m)}-${pad(d)}`;
        if (m < 1 || m > 12 || d < 1 || d > 31 || toISO(parseISO(iso)) !== iso) return;
        dateSet.add(iso);
      };
      let match;
      const fullRe = /(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/g;
      while ((match = fullRe.exec(q))) addValidDate(Number(match[1]), Number(match[2]), Number(match[3]));
      const mdRe = /(?:^|[^\d])(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/g;
      while ((match = mdRe.exec(q))) {
        const m = Number(match[1]);
        const d = Number(match[2]);
        let y = Number(today.slice(0, 4));
        let iso = `${y}-${pad(m)}-${pad(d)}`;
        if (iso > addDays(today, 7)) y -= 1;
        addValidDate(y, m, d);
      }
      if (/前天/.test(q)) dateSet.add(addDays(today, -2));
      if (/昨天|昨日/.test(q)) dateSet.add(addDays(today, -1));
      if (/今天|今日/.test(q)) dateSet.add(today);
      if (/上周|上星期/.test(q)) {
        const ws = weekStart(today);
        ranges.push([addDays(ws, -7), addDays(ws, -1)]);
      }
      if (/本周|这周|这星期/.test(q)) ranges.push([weekStart(today), today]);

      const aliases = ['卧推', '硬拉', '深蹲', '引体', '划船', '推举', '推肩', '下拉', '腿弯举', '臂屈伸', '高翻', '高抓', '挺举', '跑步', '慢跑', '单车', '骑行', '划船机', '椭圆机', '跳绳', '游泳'];
      const keywords = new Set(aliases.filter((word) => q.includes(word)));
      if ([...keywords].some((word) => word === '跑步' || word === '慢跑')) keywords.add('跑');
      if ([...keywords].some((word) => word === '单车' || word === '骑行')) keywords.add('骑车');
      const keywordList = [...keywords];
      const recentDates = new Set(recent.map((e) => e.date));
      const inRange = (date) => [...ranges].some(([start, end]) => date >= start && date <= end);
      const keywordHit = (e) => {
        if (!keywordList.length) return false;
        const hay = [
          ...(e.strength || []).map((s) => `${s.exercise} ${(s.items || []).map((i) => `${i.weight || ''} ${i.reps || ''} ${i.sets || ''}`).join(' ')}`),
          ...(e.cardio || []).map((c) => `${c.kind || ''} ${c.distanceKm || ''} ${c.sec || ''}`),
          ...(e.notes || []),
        ].join(' ');
        return keywordList.some((word) => hay.includes(word));
      };
      relevant = entries
        .filter((e) => !recentDates.has(e.date))
        .filter((e) => dateSet.has(e.date) || inRange(e.date) || keywordHit(e))
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        .slice(0, 8)
        .sort((a, b) => (a.date < b.date ? -1 : 1));
    }

    return {
      概况: {
        统计区间: `${from} ~ ${today}`,
        训练次数: cur.sessions,
        周均次数: cur.sessionsPerWeek,
        力量容量kg: Math.round(cur.tonnage),
        力量组数: cur.sets,
        力量分钟: Math.round(cur.strengthSec / 60),
        总训练分钟: Math.round(cur.totalSec / 60),
        有氧分钟: Math.round(cur.cardioSec / 60),
        有氧公里: round(cur.cardioKm, 1),
        有氧平均心率: cur.avgHR,
        上一周期对比: {
          训练次数: prev.sessions, 力量容量kg: Math.round(prev.tonnage), 有氧分钟: Math.round(prev.cardioSec / 60),
        },
      },
      目标: {
        周训练次数: settings && settings.weeklyGoal,
        目标体重: settings && settings.targetWeight,
        比赛日期: settings && settings.raceDate,
        阶段: settings && settings.phase,
      },
      按周: weeks.map((w) => ({ 周: w.weekStart, 次数: w.sessions, 容量t: round(w.tonnage / 1000, 1), 有氧分: Math.round(w.cardioSec / 60) })),
      主要动作: prs.map((p) => ({ 动作: p.exercise, 估算1RM: p.e1rm, 最好成绩: p.bestWeight ? `${p.bestWeight}kg×${p.bestReps}` : `${p.bestReps}次`, 日期: p.bestDate, 训练次数: p.sessions })),
      体重: body.map((b) => ({ 日期: b.date, kg: b.weight, 体脂: b.bodyfat })),
      最近训练: recent.map(formatEntry),
      ...(relevant.length ? { 按问题检索的历史记录: relevant.map(formatEntry) } : {}),
    };
  };

  // 只比较 Git tree SHA 与本机同步指纹，不读取文件正文；用于“检查远端”分组。
  CF.classifyRemoteSync = function (input = {}) {
    const remote = input.remote || {};
    const tombstones = input.tombstones || {};
    const days = Array.isArray(input.days) ? input.days : [];
    const localDates = new Set(days.map((item) => item.date));
    const result = {
      localAhead: [],
      diverged: [],
      remoteAhead: [],
      unknown: [],
      remoteOnly: [],
      pendingDeletes: [],
    };

    days.forEach((item) => {
      if (!item || !item.date || !item.path) return;
      const remoteSha = remote[item.path];
      if (!remoteSha) return;
      const knownSha = item.knownSha || '';

      if (item.dirty && knownSha && remoteSha !== knownSha) {
        result.diverged.push(item.date);
      } else if (item.dirty) {
        result.localAhead.push(item.date);
      } else if (knownSha && remoteSha !== knownSha) {
        result.remoteAhead.push(item.date);
      } else if (!knownSha) {
        result.unknown.push(item.date);
      }
    });

    Object.keys(remote).forEach((path) => {
      const date = String(path).slice(-15, -5);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || localDates.has(date)) return;
      if (tombstones[date]) result.pendingDeletes.push(date);
      else result.remoteOnly.push(date);
    });

    Object.keys(result).forEach((key) => result[key].sort());
    return result;
  };

  CF.formatBytes = function (bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
    return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
  };

  // 同步诊断只汇总状态，不直接发起网络请求；错误信息由调用方从最近操作中传入。
  CF.buildSyncDiagnostics = function (input = {}) {
    const cfg = input.config || {};
    const sync = input.sync || {};
    const local = input.local || {};
    const images = input.images || {};
    const queued = !!input.queued;
    const busy = !!input.busy;

    const checks = [];
    const add = (id, label, detail, tone = 'muted') => checks.push({ id, label, detail, tone });

    const hasRepo = !!(cfg.owner && cfg.repo && cfg.path);
    if (!cfg.owner || !cfg.repo) {
      add('repo', '仓库配置', '还没有填写 GitHub owner 和仓库名。', 'error');
    } else if (!cfg.path) {
      add('repo', '数据目录', '数据目录为空，建议使用默认的 data/workouts。', 'warning');
    } else {
      add('repo', '仓库配置', `${cfg.owner}/${cfg.repo} · ${cfg.branch || 'main'} · ${cfg.path}`, 'ok');
    }

    if (!cfg.token) {
      add('token', '访问 Token', '未填写 Token：可拉取公开仓库，但不能提交或访问私有仓库。', 'warning');
    } else {
      add('token', '访问 Token', '已保存在本机；不会在诊断结果中显示。', 'ok');
    }

    if (sync.lastPullError) {
      add('pull', '最近拉取', sync.lastPullError, 'error');
    } else if (sync.lastPullAt) {
      const s = sync.lastPullSummary;
      const suffix = s
        ? `（远端 ${s.remoteDays || 0} 天${s.fetched ? `，读取 ${s.fetched} 个变更` : ''}；新增 ${s.added || 0}、更新 ${s.changed || 0}、删除 ${s.removed || 0}）`
        : '';
      add('pull', '最近拉取', `${sync.lastPullAt}${suffix}`, 'ok');
    } else if (hasRepo) {
      add('pull', '最近拉取', '尚未记录成功拉取；建议先点“拉取”核对远端数据。', 'warning');
    }

    if (sync.lastPushError) {
      add('push', '最近提交', sync.lastPushError, 'error');
    } else if (sync.lastPushAt) {
      const s = sync.lastPushSummary;
      const bits = [];
      if (s) {
        if (s.days) bits.push(`${s.days} 天`);
        if (s.images) bits.push(`${s.images} 张图`);
        if (s.deletes) bits.push(`删除 ${s.deletes} 天`);
        if (s.indexes) bits.push(`索引 ${s.indexes} 个`);
        if (!bits.length) bits.push('无内容变化');
      }
      add('push', '最近提交', `${sync.lastPushAt}${sync.lastSha ? ` · ${String(sync.lastSha).slice(0, 7)}` : ''}${bits.length ? `（${bits.join('，')}）` : ''}`, 'ok');
    } else if (cfg.token) {
      add('push', '最近提交', '尚未记录成功提交；保存记录后会按设置自动推送。', 'muted');
    }

    const dirtyDays = Number(local.dirtyDays) || 0;
    if (dirtyDays > 0) {
      add('dirty', '本机待核对', `${dirtyDays} 天缺少最新同步指纹或内容有变化；下次提交前会先合并远端。`, 'warning');
    } else if (Number(local.days) > 0) {
      add('dirty', '本机记录', `${local.days} 天记录的本机指纹与上次同步状态一致。`, 'ok');
    }

    const imageRefs = Number(images.refs) || 0;
    const pendingImages = Number(images.pending) || 0;
    const missingImages = Number(images.missingLocal) || 0;
    const legacyImages = Number(images.legacyPaths) || 0;
    const remoteImages = Number(images.withPath) || 0;
    const imageBits = [];
    if (remoteImages) imageBits.push(`${remoteImages} 张已有远端路径`);
    if (images.uncachedRemote) imageBits.push(`${images.uncachedRemote} 张未缓存到本机`);
    if (legacyImages) imageBits.push(`${legacyImages} 张使用旧 images/ 路径，可按需从远端读取`);
    if (images.localBytes) imageBits.push(`本机缓存约 ${CF.formatBytes(images.localBytes)}`);

    if (missingImages > 0) {
      const missingNames = Array.isArray(images.missingItems)
        ? images.missingItems.slice(0, 3).map((item) => `${item.date ? `${item.date} ` : ''}${item.name || '未命名图片'}`).join('、')
        : '';
      add(
        'images',
        '截图文件',
        `${missingImages} 张待上传截图缺少本机文件，也没有远端路径；请重新添加原图。${missingNames ? `（${missingNames}）` : ''}`,
        'error'
      );
    } else if (pendingImages > 0) {
      add('images', '截图文件', `${pendingImages} 张截图等待上传，提交训练记录时会自动处理。${imageBits.length ? `（${imageBits.join('，')}）` : ''}`, 'warning');
    } else if (imageRefs > 0) {
      add('images', '截图文件', `${imageRefs} 个图片引用已关联保存。${imageBits.length ? `（${imageBits.join('，')}）` : ''}`, 'ok');
    }

    if (busy || queued) {
      add('queue', '同步队列', busy ? '当前有同步任务正在执行。' : '同步任务正在排队，将在当前任务结束后继续。', 'muted');
    } else if (cfg.autoPull === false || cfg.autoPush === false) {
      const off = [];
      if (cfg.autoPull === false) off.push('自动拉取');
      if (cfg.autoPush === false) off.push('自动提交');
      add('automation', '自动同步', `${off.join('、')}已关闭，需要时可手动拉取或提交。`, 'muted');
    }

    const toneRank = { error: 3, warning: 2, muted: 1, ok: 0 };
    const status = checks.some((c) => c.tone === 'error')
      ? 'error'
      : checks.some((c) => c.tone === 'warning')
        ? 'warning'
        : 'ok';

    return {
      status,
      summary: status === 'error'
        ? '存在需要处理的同步问题'
        : status === 'warning'
          ? '可以使用，但有几项需要留意'
          : '同步配置和本机状态正常',
      stats: [
        { label: '记录天数', value: Number(local.days) || 0 },
        { label: '待核对', value: dirtyDays },
        { label: '图片引用', value: imageRefs },
        { label: '待传图片', value: pendingImages },
      ],
      checks,
    };
  };

  // ---------- 1.5.0-beta：备份校验、回收站与合并 ----------
  CF.validateBackup = function (data) {
    const errors = [];
    const warnings = [];
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, errors: ['备份文件不是有效的 JSON 对象'], warnings, entryCount: 0, imageRefs: 0 };
    }
    if (!Array.isArray(data.entries)) {
      errors.push('备份中缺少 entries 数组');
      return { ok: false, errors, warnings, entryCount: 0, imageRefs: 0 };
    }

    const dateSet = new Set();
    let imageRefs = 0;
    data.entries.forEach((entry, index) => {
      const where = `第 ${index + 1} 条记录`;
      if (!entry || typeof entry !== 'object') {
        errors.push(`${where}不是对象`);
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(entry.date || ''))) {
        errors.push(`${where}缺少有效日期（YYYY-MM-DD）`);
      } else if (dateSet.has(entry.date)) {
        warnings.push(`${entry.date} 存在多条记录，导入后需要按日期合并`);
      } else {
        dateSet.add(entry.date);
      }
      ['strength', 'cardio', 'notes', 'images'].forEach((key) => {
        if (entry[key] != null && !Array.isArray(entry[key])) {
          errors.push(`${entry.date || where} 的 ${key} 字段不是数组`);
        }
      });
      imageRefs += Array.isArray(entry.images) ? entry.images.length : 0;
    });

    if (data.settings && typeof data.settings !== 'object') {
      errors.push('settings 字段格式不正确');
    }
    if (imageRefs > 0 && !data.images) {
      warnings.push(`包含 ${imageRefs} 个图片引用；图片二进制通常单独保存在本机或 GitHub，JSON 备份不包含原图。`);
    }
    if (data.settings?.ai?.apiKey || data.settings?.sync?.token) {
      warnings.push('备份中可能包含 API Key 或 GitHub Token，请勿外发。');
    }

    return {
      ok: errors.length === 0,
      errors,
      warnings,
      entryCount: data.entries.length,
      imageRefs,
      version: data.version || null,
      exportedAt: data.exportedAt || null,
    };
  };

  CF.mergeDayEntries = function (base, incoming) {
    const target = JSON.parse(JSON.stringify(base || {}));
    const add = incoming || {};
    target.id = target.id || add.id || `e-${Date.now()}`;
    target.date = target.date || add.date;
    target.strength = Array.isArray(target.strength) ? target.strength : [];
    target.cardio = Array.isArray(target.cardio) ? target.cardio : [];
    target.notes = Array.isArray(target.notes) ? target.notes : [];
    target.images = Array.isArray(target.images) ? target.images : [];
    target.body = Object.assign({}, target.body || {}, add.body || {});
    target.strengthSec = [target.strengthSec, add.strengthSec].some((v) => v != null)
      ? (Number(target.strengthSec) || 0) + (Number(add.strengthSec) || 0)
      : null;

    (add.strength || []).forEach((s) => {
      const hit = target.strength.find((x) => x.exercise === s.exercise);
      if (hit) hit.items = (hit.items || []).concat(JSON.parse(JSON.stringify(s.items || [])));
      else target.strength.push(JSON.parse(JSON.stringify(s)));
    });
    (add.cardio || []).forEach((c) => {
      const hit = target.cardio.find((x) => x.kind === c.kind);
      if (!hit) {
        target.cardio.push(JSON.parse(JSON.stringify(c)));
        return;
      }
      ['distanceKm', 'sec', 'paceSec', 'hrAvg', 'hrMax', 'kcal'].forEach((k) => {
        if (hit[k] == null && c[k] != null) hit[k] = c[k];
      });
      if (c.note && !String(hit.note || '').includes(c.note)) {
        hit.note = [hit.note, c.note].filter(Boolean).join('；');
      }
    });
    target.notes = [...new Set([...target.notes, ...(add.notes || [])])].slice(0, 12);
    const imageKeys = new Set(target.images.map((x) => (typeof x === 'string' ? x : (x.id || x.path || x.name))));
    (add.images || []).forEach((img) => {
      const key = typeof img === 'string' ? img : (img.id || img.path || img.name);
      if (!imageKeys.has(key)) target.images.push(img);
    });
    target.editedAt = new Date().toISOString();
    return target;
  };

  CF.moveEntryToTrash = function (entries, trash, entry, deletedAt) {
    if (!entry || !entry.id) return { entries: entries || [], trash: trash || [] };
    const item = {
      ...JSON.parse(JSON.stringify(entry)),
      deletedAt: deletedAt || new Date().toISOString(),
      originalDate: entry.originalDate || entry.date,
    };
    return {
      entries: (entries || []).filter((e) => e.id !== entry.id),
      trash: [item, ...(trash || []).filter((e) => e.id !== entry.id)].slice(0, 100),
    };
  };

  CF.restoreTrashEntry = function (entries, trash, id) {
    const item = (trash || []).find((e) => e.id === id);
    if (!item) return { entries: entries || [], trash: trash || [], restored: null, mergedWith: null };
    const restored = JSON.parse(JSON.stringify(item));
    delete restored.deletedAt;
    delete restored.originalDate;
    const remainingTrash = (trash || []).filter((e) => e.id !== id);
    const sameDate = (entries || []).find((e) => e.date === restored.date && e.id !== restored.id);
    if (sameDate) {
      const merged = CF.mergeDayEntries(sameDate, restored);
      return {
        entries: (entries || []).map((e) => (e.id === sameDate.id ? merged : e)),
        trash: remainingTrash,
        restored: merged,
        mergedWith: sameDate.id,
      };
    }
    return {
      entries: [...(entries || []), restored],
      trash: remainingTrash,
      restored,
      mergedWith: null,
    };
  };

  // ---------- 1.5.1：本地查询召回 ----------
  CF.parseTrainingQuery = function (query, today) {
    const base = today || CF.todayISO();
    const q = String(query || '');
    const dates = new Set();
    const ranges = [];
    let match;

    const addValid = (y, m, d) => {
      const iso = `${y}-${pad(m)}-${pad(d)}`;
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && toISO(parseISO(iso)) === iso) dates.add(iso);
    };
    const fullRe = /(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/g;
    while ((match = fullRe.exec(q))) addValid(+match[1], +match[2], +match[3]);
    const mdRe = /(?:^|[^\d])(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/g;
    while ((match = mdRe.exec(q))) {
      const m = +match[1], d = +match[2];
      let y = +base.slice(0, 4);
      const iso = `${y}-${pad(m)}-${pad(d)}`;
      if (iso > addDays(base, 7)) y -= 1;
      addValid(y, m, d);
    }

    if (/前天/.test(q)) dates.add(addDays(base, -2));
    if (/昨天|昨日/.test(q)) dates.add(addDays(base, -1));
    if (/今天|今日/.test(q)) dates.add(base);

    if (/上周|上星期/.test(q)) {
      const ws = weekStart(base);
      ranges.push([addDays(ws, -7), addDays(ws, -1)]);
    }
    if (/本周|这周|这星期/.test(q)) ranges.push([weekStart(base), base]);
    const lastNDays = q.match(/(?:最近|近)\s*(\d+)\s*天/);
    if (lastNDays) ranges.push([addDays(base, -(+lastNDays[1] - 1)), base]);
    const lastNWeeks = q.match(/(?:最近|近)\s*(\d+)\s*(?:周|星期)/);
    if (lastNWeeks) ranges.push([addDays(base, -7 * (+lastNWeeks[1] - 1)), base]);
    if (/上个月|上月/.test(q)) {
      const d = parseISO(base);
      const firstThis = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
      const lastPrev = addDays(firstThis, -1);
      const firstPrev = `${lastPrev.slice(0, 7)}-01`;
      ranges.push([firstPrev, lastPrev]);
    }

    return { dates: [...dates].sort(), ranges };
  };

  CF.recallTraining = function (entries, query, options = {}) {
    const today = options.today || CF.todayISO();
    const q = String(query || '').trim();
    const parsed = CF.parseTrainingQuery(q, today);
    const exerciseHit = CF.detectExercise(q);
    const cardioWords = [
      ['跑步', /跑步|慢跑|跑了|跑\d|公里/, (kind) => /跑/.test(kind)],
      ['骑行', /单车|骑行|骑车|自行车/, (kind) => /单车|骑行|自行车/.test(kind)],
      ['划船机', /划船/, (kind) => /划船/.test(kind)],
      ['游泳', /游泳/, (kind) => /游泳/.test(kind)],
      ['跳绳', /跳绳|双摇/, (kind) => /跳绳/.test(kind)],
    ];
    const cardioHits = cardioWords.filter(([, re]) => re.test(q));
    const wantsLatest = /上次|最近一次|最高|最大|PR|pr|多少/.test(q);
    const inAnyRange = (date) => parsed.ranges.some(([from, to]) => date >= from && date <= to);
    const sameExercise = (name) => {
      if (!exerciseHit) return false;
      if (name === exerciseHit.n) return true;
      const detected = CF.detectExercise(name);
      return detected?.n === exerciseHit.n;
    };

    const matched = (entries || []).filter((e) => {
      if (parsed.dates.includes(e.date) || inAnyRange(e.date)) return true;
      if (exerciseHit) {
        return (e.strength || []).some((s) => sameExercise(s.exercise));
      }
      if (cardioHits.length) {
        return (e.cardio || []).some((c) => cardioHits.some(([, , matchKind]) => matchKind(String(c.kind || ''))));
      }
      if (/体重|体脂/.test(q)) return !!(e.body && (e.body.weight || e.body.bodyfat));
      return false;
    });

    matched.sort((a, b) => (a.date < b.date ? 1 : -1));
    const limit = options.limit || (wantsLatest ? 5 : 10);
    const selected = matched.slice(0, limit).sort((a, b) => (a.date < b.date ? -1 : 1));
    const facts = selected.map((e) => ({
      date: e.date,
      strength: (e.strength || []).map((s) => ({
        exercise: s.exercise,
        sets: (s.items || []).map((i) => (i.weight ? `${i.weight}kg×${i.reps}×${i.sets}` : `${i.reps}×${i.sets}`)),
      })),
      cardio: (e.cardio || []).map((c) => ({
        kind: c.kind, distanceKm: c.distanceKm, minutes: c.sec ? Math.round(c.sec / 60) : null, hrAvg: c.hrAvg,
      })),
      body: e.body || {},
      notes: (e.notes || []).slice(0, 2),
    }));

    let latestSet = null;
    if (exerciseHit) {
      const latestEntry = matched.find((e) => (e.strength || []).some((s) => sameExercise(s.exercise)));
      const session = latestEntry?.strength?.find((s) => sameExercise(s.exercise));
      if (session) {
        latestSet = {
          exercise: exerciseHit.n,
          date: latestEntry.date,
          perSide: !!session.perSide,
          sets: session.items || [],
          note: session.note || '',
        };
      }
    }

    return {
      query: q,
      dates: selected.map((e) => e.date),
      totalMatched: matched.length,
      facts,
      latestSet,
      intent: {
        wantsLatest,
        exercise: exerciseHit?.n || null,
        cardio: cardioHits,
        dateFilter: parsed.dates.length > 0 || parsed.ranges.length > 0,
      },
    };
  };

  // ---------- 1.5.2：快捷录入与基础分析 ----------
  CF.quickFillSuggestions = function (entries, limit = 6) {
    const byExercise = new Map();
    (entries || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).forEach((e) => {
      (e.strength || []).forEach((s) => {
        if (!byExercise.has(s.exercise)) {
          byExercise.set(s.exercise, { exercise: s.exercise, date: e.date, perSide: !!s.perSide, items: s.items || [] });
        }
      });
    });
    return [...byExercise.values()].slice(0, limit);
  };

  CF.recentDayTemplates = function (entries, limit = 5) {
    const map = new Map();
    (entries || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).forEach((e) => {
      const signature = [
        ...(e.strength || []).map((s) => `力量:${s.exercise}`),
        ...(e.cardio || []).map((c) => `有氧:${c.kind}`),
      ].sort().join('|');
      if (!signature || map.has(signature)) return;
      map.set(signature, {
        signature,
        lastDate: e.date,
        exercises: (e.strength || []).map((s) => s.exercise),
        cardio: (e.cardio || []).map((c) => c.kind),
        entryId: e.id,
      });
    });
    return [...map.values()].slice(0, limit);
  };

  CF.noteSuggestions = function (entries, limit = 8) {
    const counts = new Map();
    (entries || []).forEach((e) => (e.notes || []).forEach((n) => {
      const text = String(n || '').trim();
      if (text.length < 3 || /^https?:|!\[|\]\(/.test(text)) return;
      counts.set(text, (counts.get(text) || 0) + 1);
    }));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([text, count]) => ({ text, count }));
  };

  CF.analyzeTraining = function (entries, settings, days = 28) {
    const today = CF.todayISO();
    const from = addDays(today, -days + 1);
    const cur = CF.rangeStats(entries, from, today);
    const prev = CF.rangeStats(entries, addDays(from, -days), addDays(from, -1));
    const last7 = CF.rangeStats(entries, addDays(today, -6), today);
    const base28 = CF.rangeStats(entries, addDays(today, -34), addDays(today, -7));
    const chronicWeeklyTonnage = base28.tonnage / 4;
    const acuteWeeklyTonnage = last7.tonnage;
    const loadRatio = chronicWeeklyTonnage > 0 ? round(acuteWeeklyTonnage / chronicWeeklyTonnage, 2) : null;
    const streak = CF.streak(entries);

    const plateaus = [];
    CF.allExercises(entries).slice(0, 20).forEach(({ exercise }) => {
      const series = CF.exerciseSeries(entries, exercise).filter((p) => p.e1rm > 0);
      if (series.length < 3) return;
      const last = series[series.length - 1];
      const priorBest = series.slice(0, -1).reduce((m, p) => Math.max(m, p.e1rm), 0);
      const bestDate = series.slice(0, -1).find((p) => p.e1rm === priorBest)?.date;
      const gap = bestDate ? diffDays(last.date, bestDate) : 0;
      if (gap >= 21 && last.e1rm <= priorBest * 1.02) {
        plateaus.push({ exercise, days: gap, bestE1rm: Math.round(priorBest), date: last.date });
      }
    });

    const body = CF.bodySeries(entries);
    const firstBody = body.find((p) => p.date >= from) || null;
    const lastBody = body[body.length - 1] || null;
    const bodyDelta = firstBody && lastBody && firstBody.date !== lastBody.date
      ? {
        from: firstBody.date,
        to: lastBody.date,
        weight: lastBody.weight != null && firstBody.weight != null ? round(lastBody.weight - firstBody.weight, 1) : null,
        bodyfat: lastBody.bodyfat != null && firstBody.bodyfat != null ? round(lastBody.bodyfat - firstBody.bodyfat, 1) : null,
      }
      : null;

    const tips = [];
    if (cur.sessions === 0) tips.push('当前周期还没有训练记录，先补记一次训练，分析才会逐步准确。');
    if (loadRatio != null && loadRatio >= 1.5) tips.push(`最近 7 天力量容量约为前 4 周周均的 ${loadRatio} 倍，注意睡眠和疲劳，避免连续大幅加量。`);
    if (loadRatio != null && loadRatio <= 0.55 && cur.sessions > 0) tips.push('最近一周训练量明显低于前期；如果是主动减量则正常，否则可从恢复上次频率开始。');
    if (streak.restDays >= 4) tips.push(`最近已约 ${streak.restDays} 天没有训练记录，恢复时优先降低首组重量或缩短有氧距离。`);
    if (plateaus.length) tips.push(`${plateaus.slice(0, 3).map((p) => p.exercise).join('、')} 近期估算 1RM 变化不大，可检查组次安排、恢复和动作质量。`);
    if (bodyDelta?.weight != null && bodyDelta.weight < -1 && cur.sessionsPerWeek < 2) {
      tips.push('体重下降同时训练频率偏低，注意蛋白质和力量训练，减少掉肌肉风险。');
    }

    const timeline = CF.weeklySeries(entries, 8).map((week) => {
      const weekBody = [...body].reverse().find((p) => p.date <= week.weekEnd);
      return {
        weekStart: week.weekStart,
        sessions: week.sessions,
        cardioMinutes: Math.round(week.cardioSec / 60),
        tonnage: Math.round(week.tonnage),
        weight: weekBody?.weight ?? null,
        bodyfat: weekBody?.bodyfat ?? null,
      };
    });

    return {
      timeline,
      range: { from, to: today, days },
      current: {
        sessions: cur.sessions,
        sessionsPerWeek: cur.sessionsPerWeek,
        tonnage: Math.round(cur.tonnage),
        sets: cur.sets,
        cardioMinutes: Math.round(cur.cardioSec / 60),
        cardioKm: round(cur.cardioKm, 1),
        avgHR: cur.avgHR,
      },
      previous: {
        sessions: prev.sessions,
        tonnage: Math.round(prev.tonnage),
        cardioMinutes: Math.round(prev.cardioSec / 60),
      },
      load: { acuteWeeklyTonnage: Math.round(acuteWeeklyTonnage), chronicWeeklyTonnage: Math.round(chronicWeeklyTonnage), ratio: loadRatio },
      recovery: { currentStreak: streak.current, restDays: streak.restDays },
      plateaus: plateaus.slice(0, 5),
      body: bodyDelta,
      tips,
    };
  };

  // ---------- 1.5.0-rc：图片缓存策略 ----------
  CF.canClearImageCache = function (image, options = {}) {
    if (!image) return false;
    const path = typeof image === 'string' ? image : image.path;
    if (!path) return false;
    const date = image.date || options.date || (typeof path === 'string' ? path.match(/(\d{4}-\d{2}-\d{2})\.json$/)?.[1] : '');
    if (date && options.dirtyDates instanceof Set && options.dirtyDates.has(date)) return false;
    if (options.pendingPaths instanceof Set && options.pendingPaths.has(path)) return false;
    return true;
  };

  CF.imageStorageSummary = function (records = [], refs = []) {
    let blobBytes = 0;
    let uploadBytes = 0;
    let thumbBytes = 0;
    let withThumb = 0;
    records.forEach((r) => {
      blobBytes += r.blob?.size || 0;
      uploadBytes += r.uploadBlob?.size || 0;
      thumbBytes += r.thumbBlob?.size || 0;
      if (r.thumbBlob) withThumb += 1;
    });
    return { count: records.length, blobBytes, uploadBytes, thumbBytes, withThumb, refs: refs.length };
  };

  CF.imageRepairInfo = function (record, options = {}) {
    const empty = {
      candidate: false,
      reasons: [],
      sourceBytes: 0,
      displayBytes: 0,
      uploadBytes: 0,
      thumbBytes: 0,
      duplicateBytes: 0,
    };
    if (!record || typeof record !== 'object') return empty;

    const display = record.blob || null;
    const upload = record.uploadBlob || null;
    const thumb = record.thumbBlob || null;
    const source = upload || display;
    const sourceBytes = source?.size || 0;
    const displayBytes = display?.size || 0;
    const uploadBytes = upload?.size || 0;
    const thumbBytes = thumb?.size || 0;
    const uploadLimit = options.uploadBytes || 900 * 1024;
    const thumbLimit = options.thumbBytes || 250 * 1024;
    const animated = /image\/gif/i.test(source?.type || record.contentType || '');
    const reasons = [];
    let duplicateBytes = 0;

    if (!animated && !upload && sourceBytes > uploadLimit) reasons.push('compress');
    if (
      display && upload && display !== upload
      && displayBytes > uploadBytes * 1.15
      && displayBytes - uploadBytes > 200 * 1024
    ) {
      reasons.push('compact-display');
      duplicateBytes = displayBytes - uploadBytes;
    }
    if (!thumb && sourceBytes > thumbLimit) reasons.push('thumbnail');

    return {
      candidate: reasons.length > 0,
      reasons,
      sourceBytes,
      displayBytes,
      uploadBytes,
      thumbBytes,
      duplicateBytes,
    };
  };

  // 导出
  if (typeof module !== 'undefined' && module.exports) module.exports = CF;
  global.CF = CF;
})(typeof window !== 'undefined' ? window : globalThis);