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
  // 训练日以每天 04:00 为切换点：凌晨 0–4 点的记录仍归到前一天。
  const DAY_START_HOUR = 4;
  const localDayISO = (value) => {
    const d = value instanceof Date ? new Date(value.getTime()) : new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    d.setHours(d.getHours() - DAY_START_HOUR);
    return toISO(d);
  };
  const todayISO = () => localDayISO(new Date());
  CF.toLocalDateISO = (value) => {
    if (!value) return '';
    return localDayISO(value);
  };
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
    DAY_START_HOUR, localDayISO,
  });

  // ---------- 动作库 ----------
  CF.EXERCISES = [
    { n: '平板卧推', g: '胸', al: ['平板卧推', '杠铃平板卧推', '平板推胸', '卧推', 'bench press', 'bench'] },
    { n: '上斜卧推', g: '胸', al: ['上斜卧推', '上斜杠铃卧推', '上斜哑铃卧推', '上斜推胸', '上斜'] },
    { n: '窄距卧推', g: '胸', al: ['窄距卧推'] },
    { n: '器械夹胸', g: '胸', al: ['器械夹胸', '夹胸', '蝴蝶机', 'pec deck'] },
    { n: '哑铃飞鸟', g: '胸', al: ['哑铃飞鸟', '平板哑铃飞鸟', '平板飞鸟'] },
    { n: '俯身哑铃飞鸟', g: '肩', al: ['俯身哑铃飞鸟', '俯卧哑铃飞鸟', '俯身飞鸟', '反向飞鸟', 'rear delt fly'] },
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
    { n: '双杠臂屈伸', g: '臂', al: ['双杠臂屈伸', '双杠撑', 'dips', 'dip'] },
    { n: '绳索臂屈伸', g: '臂', al: ['绳索臂屈伸', '绳索下压', '三头下压'] },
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
    const low = String(text || '').trim().toLowerCase();
    if (!low) return null;
    const exact = ALIAS_INDEX.find((it) => it.a === low);
    if (exact) return exact.ex;
    for (const it of ALIAS_INDEX) {
      if (low.includes(it.a)) return it.ex;
    }
    return null;
  };

  // 可自重、也可额外加负重的动作：weight 0 表示纯自重，>0 表示自重之外额外负重
  const BODYWEIGHT_CAPABLE = new Set([
    '引体向上', '负重引体', '对握引体', '双杠臂屈伸', '俯卧撑', '平板支撑', '卷腹',
  ]);

  CF.isBodyweightExercise = function (name) {
    const raw = String(name || '').trim();
    if (!raw) return false;
    const ex = CF.detectExercise(raw);
    return BODYWEIGHT_CAPABLE.has(ex ? ex.n : raw);
  };

  CF.formatLoadText = function (weight, exercise, options = {}) {
    const w = Number(weight) || 0;
    const unit = options.unit === false ? '' : ' kg';
    const num = Number.isInteger(w) ? String(w) : String(round(w, 1));
    if (CF.isBodyweightExercise(exercise)) {
      if (w > 0) return options.compact ? `自重+${num}${unit}` : `自重 + ${num}${unit}`;
      return '自重';
    }
    if (w > 0) return `${num}${unit}`;
    return options.fallback != null ? options.fallback : '自重';
  };

  CF.formatSetBrief = function (item, exercise) {
    const it = item || {};
    const w = Number(it.weight) || 0;
    const bw = CF.isBodyweightExercise(exercise);
    if (bw) return `${w > 0 ? `自重+${round(w, 1)}kg` : '自重'}×${it.reps}×${it.sets}`;
    return w ? `${round(w, 1)}kg×${it.reps}×${it.sets}` : `${it.reps}×${it.sets}`;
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

  CF.CARDIO_NUMBER_KEYS = [
    'distanceKm', 'sec', 'paceSec', 'bestPaceSec',
    'hrAvg', 'hrMax', 'hrMin', 'cadenceSpm',
    'elevationGainM', 'powerAvgW', 'kcal',
  ];

  CF.normalizeCardioMetric = function (m = {}) {
    const label = String(m.label || m.name || '').trim().slice(0, 40);
    const value = Number(m.value);
    if (!label || !Number.isFinite(value)) return null;
    return {
      label,
      value,
      unit: String(m.unit || '').trim().slice(0, 16),
    };
  };

  CF.normalizeCardioMetrics = function (metrics) {
    if (!Array.isArray(metrics)) return [];
    const seen = new Set();
    return metrics.map(CF.normalizeCardioMetric).filter(Boolean).filter((m) => {
      const key = `${m.label}|${m.unit}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 24);
  };

  CF.mergeCardioMetrics = function (a = [], b = []) {
    const out = CF.normalizeCardioMetrics(a);
    const seen = new Set(out.map((m) => `${m.label}|${m.unit}`));
    CF.normalizeCardioMetrics(b).forEach((m) => {
      const key = `${m.label}|${m.unit}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(m);
      }
    });
    return out;
  };

  CF.normalizeCardioSplit = function (s = {}) {
    if (!s || typeof s !== 'object') return null;
    const num = (v) => {
      if (v == null || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? n : null;
    };
    const out = {};
    const label = String(s.label || s.name || '').trim().slice(0, 24);
    if (label) out.label = label;
    const distanceKm = num(s.distanceKm != null ? s.distanceKm : (s.km != null ? s.km : s.distance));
    if (distanceKm != null && distanceKm > 0) out.distanceKm = distanceKm;
    const sec = num(s.sec != null ? s.sec : (s.seconds != null ? s.seconds : s.durationSec));
    if (sec != null) out.sec = Math.round(sec);
    let paceSec = num(s.paceSec != null ? s.paceSec : s.pace);
    if (paceSec == null && out.sec != null && out.distanceKm) paceSec = Math.round(out.sec / out.distanceKm);
    if (paceSec != null) out.paceSec = Math.round(paceSec);
    const hrAvg = num(s.hrAvg != null ? s.hrAvg : s.hr);
    if (hrAvg != null) out.hrAvg = Math.round(hrAvg);
    const elevation = num(s.elevationGainM != null ? s.elevationGainM : s.elevation);
    if (elevation != null) out.elevationGainM = elevation;
    const cadence = num(s.cadenceSpm != null ? s.cadenceSpm : s.cadence);
    if (cadence != null) out.cadenceSpm = Math.round(cadence);
    if (out.sec == null && out.paceSec == null && out.distanceKm == null) return null;
    return out;
  };

  CF.normalizeCardioSplits = function (splits) {
    if (!Array.isArray(splits)) return [];
    return splits.map(CF.normalizeCardioSplit).filter(Boolean).slice(0, 60);
  };

  CF.mergeCardioInto = function (hit, source) {
    CF.CARDIO_NUMBER_KEYS.forEach((key) => {
      if ((hit[key] == null || hit[key] === '') && source[key] != null) hit[key] = source[key];
    });
    const metrics = CF.mergeCardioMetrics(hit.extraMetrics, source.extraMetrics);
    if (metrics.length) hit.extraMetrics = metrics;
    if (!Array.isArray(hit.splits) || !hit.splits.length) {
      const splits = CF.normalizeCardioSplits(source.splits);
      if (splits.length) hit.splits = splits;
    }
    if (!hit.note && source.note) hit.note = source.note;
    return hit;
  };

  CF.normalizeCardio = function (c = {}) {
    const out = { kind: c.kind || '其他有氧', note: c.note || '' };
    CF.CARDIO_NUMBER_KEYS.forEach((key) => {
      const v = c[key];
      out[key] = v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
    });
    const extraMetrics = CF.normalizeCardioMetrics(c.extraMetrics);
    if (extraMetrics.length) out.extraMetrics = extraMetrics;
    const splits = CF.normalizeCardioSplits(c.splits);
    if (splits.length) out.splits = splits;
    return out;
  };

  CF.entryHasStructuredData = function (entry = {}) {
    if (Number(entry.strengthSec) > 0) return true;
    if (Object.keys(entry.body || {}).some((key) => Number.isFinite(Number(entry.body[key])))) {
      return true;
    }
    if ((entry.strength || []).some((s) => (
      String(s.exercise || '').trim()
      || String(s.note || '').trim()
      || (s.items || []).some((i) => (
        Number(i.weight) > 0 || Number(i.reps) > 0 || Number(i.sets) > 0
      ))
    ))) return true;
    return (entry.cardio || []).some((c) => (
      CF.CARDIO_NUMBER_KEYS.some((key) => Number(c[key]) > 0)
      || (Array.isArray(c.extraMetrics) && c.extraMetrics.length)
      || (Array.isArray(c.splits) && c.splits.length)
    ));
  };

  CF.entryHasRawSource = function (entry = {}) {
    if (Array.isArray(entry.rawTexts) && entry.rawTexts.some((n) => String(n || '').trim())) return true;
    if (typeof entry.rawText === 'string' && entry.rawText.trim()) return true;
    return Array.isArray(entry.images) && entry.images.length > 0;
  };

  // 新版本显式暂存的记录以 aiPending 为准；同时兼容旧版本只留下原文/截图、
  // 尚未形成任何结构化训练数据的记录。
  CF.inferAIPending = function (entry = {}) {
    if (entry.aiPending) return true;
    if (entry.aiProcessedAt) return false;
    return CF.entryHasRawSource(entry) && !CF.entryHasStructuredData(entry);
  };

  CF.CARDIO_ENRICH_VERSION = 1;

  CF.isRunningCardio = function (cardio = {}) {
    return /跑/.test(String(cardio.kind || ''));
  };

  CF.cardioNeedsEnrichment = function (cardio = {}) {
    if (!CF.isRunningCardio(cardio)) return false;
    const extraCount = Array.isArray(cardio.extraMetrics) ? cardio.extraMetrics.length : 0;
    const missingCoreCount = [
      cardio.hrMin,
      cardio.cadenceSpm,
      cardio.bestPaceSec,
    ].filter((v) => v == null).length;
    return extraCount < 3 && missingCoreCount >= 2;
  };

  CF.entryCanEnrichCardio = function (entry = {}) {
    if (!entry || entry.deletedAt) return false;
    if (Number(entry.cardioEnrichVersion || 0) >= CF.CARDIO_ENRICH_VERSION) return false;
    if (!CF.entryHasRawSource(entry)) return false;
    return (entry.cardio || []).some(CF.cardioNeedsEnrichment);
  };

  // 超长截图发给视觉模型前的切分计划。坐标使用原图像素，输出尺寸限制在常见模型边长内。
  CF.aiImageSlicePlan = function (width, height, options = {}) {
    const originalWidth = Math.max(1, Math.round(Number(width) || 1));
    const originalHeight = Math.max(1, Math.round(Number(height) || 1));
    const maxWidth = options.maxWidth || 2000;
    const maxSliceHeight = options.maxSliceHeight || 4096;
    const overlap = options.overlap || 160;
    const maxSlices = options.maxSlices || 12;
    const scale = Math.min(
      1,
      maxWidth / originalWidth,
      (maxSliceHeight * maxSlices) / originalHeight,
    );
    const viewWidth = Math.max(1, Math.round(originalWidth * scale));
    const viewHeight = Math.max(1, Math.round(originalHeight * scale));

    if (viewHeight <= maxSliceHeight) {
      return [{
        sx: 0, sy: 0, sw: originalWidth, sh: originalHeight,
        dw: viewWidth, dh: viewHeight, index: 1, count: 1,
      }];
    }

    const targetHeight = Math.min(
      maxSliceHeight,
      Math.max(2400, Math.ceil(viewHeight / maxSlices)),
    );
    const step = Math.max(1, targetHeight - overlap);
    const rects = [];
    let y = 0;

    while (y < viewHeight) {
      let bottom = Math.min(viewHeight, y + targetHeight);
      // 尾部只剩很窄一条时并入上一段，避免产生无意义碎片。
      if (bottom < viewHeight && viewHeight - bottom < overlap) bottom = viewHeight;

      const sy = Math.floor(y / scale);
      const ey = bottom >= viewHeight
        ? originalHeight
        : Math.min(originalHeight, Math.ceil(bottom / scale));
      const sh = Math.max(1, ey - sy);
      rects.push({
        sx: 0,
        sy,
        sw: originalWidth,
        sh,
        dw: viewWidth,
        dh: Math.max(1, Math.round(sh * scale)),
        index: rects.length + 1,
        count: 0,
      });

      if (bottom >= viewHeight) break;
      y = bottom - overlap;
    }

    rects.forEach((rect) => { rect.count = rects.length; });
    return rects;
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
    const item = CF.normalizeCardio({ kind });
    let m = text.match(new RegExp(`${NUM}\\s*(?:km|公里)`));
    if (m) item.distanceKm = Number(m[1]);
    item.sec = parseDuration(text);
    const paceRe = /(平均配速|最快配速|最佳配速|配速)?\s*(\d{1,2})\s*['′’]\s*(\d{1,2})\s*(?:"|″|”)?/g;
    let paceMatch;
    while ((paceMatch = paceRe.exec(text))) {
      const paceSec = Number(paceMatch[2]) * 60 + Number(paceMatch[3]);
      if (/最快|最佳/.test(paceMatch[1] || '')) {
        if (item.bestPaceSec == null) item.bestPaceSec = paceSec;
      } else if (item.paceSec == null) {
        item.paceSec = paceSec;
      }
    }
    m = text.match(/平均\s*\/?\s*最高?\s*心率\s*(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (m) { item.hrAvg = Number(m[1]); item.hrMax = Number(m[2]); }
    else {
      m = text.match(/平均心率\s*(\d{2,3})/)
        || text.match(/(?<!最大)(?<!最高)(?<!最低)(?<!最小)(?<!平均)心率\s*(\d{2,3})/);
      if (m) item.hrAvg = Number(m[1]);
      m = text.match(/(?:最大|最高)心率\s*(\d{2,3})/);
      if (m) item.hrMax = Number(m[1]);
      m = text.match(/(?:最小|最低)心率\s*(\d{2,3})/);
      if (m) item.hrMin = Number(m[1]);
    }
    m = text.match(/平均步频\s*(\d{2,3})/)
      || text.match(/(?<!最大)(?<!最高)(?<!平均)步频\s*(\d{2,3})(?:\s*(?:步|spm))?/i);
    if (m) item.cadenceSpm = Number(m[1]);
    m = text.match(/(?:累计)?爬升\s*(\d+(?:\.\d+)?)\s*(?:m|米)/);
    if (m) item.elevationGainM = Number(m[1]);
    m = text.match(/平均功率\s*(\d+(?:\.\d+)?)/i)
      || text.match(/(?<!最大)(?<!最高)(?<!平均)功率\s*(\d+(?:\.\d+)?)\s*(?:W|瓦)/i);
    if (m) item.powerAvgW = Number(m[1]);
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
            CF.mergeCardioInto(same, item);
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
      const timeline = noteText.match(/力量训练记录[\s\S]{0,320}?时间轴约?\s*(\d+(?:\.\d+)?)\s*分钟/)
        || noteText.match(/力量训练时长[^\n。]{0,80}?约?\s*(\d+(?:\.\d+)?)\s*分钟/);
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
      strengthSec: 0, strengthEstimatedSec: 0, strengthTimedSessions: 0, cardioSec: 0, totalSec: 0, cardioKm: 0,
      kcal: 0, elevationGainM: 0, hrMax: null, hrMin: null, bestPaceSec: null,
      hrWeighted: 0, hrWeight: 0,
      groups: {}, kinds: {}, entries: list,
    };
    list.forEach((e) => {
      const s = CF.entryStats(e);
      if (s.hasStrength || s.hasCardio) agg.sessions += 1;
      if (s.hasStrength) agg.strengthSessions += 1;
      if (s.hasStrength && s.strengthSec > 0) agg.strengthTimedSessions += 1;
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
        agg.kcal += Number(c.kcal) || 0;
        agg.elevationGainM += Number(c.elevationGainM) || 0;
        if (Number(c.hrMax) > 0) agg.hrMax = agg.hrMax == null ? c.hrMax : Math.max(agg.hrMax, c.hrMax);
        if (Number(c.hrMin) > 0) agg.hrMin = agg.hrMin == null ? c.hrMin : Math.min(agg.hrMin, c.hrMin);
        if (Number(c.bestPaceSec) > 0) {
          agg.bestPaceSec = agg.bestPaceSec == null ? c.bestPaceSec : Math.min(agg.bestPaceSec, c.bestPaceSec);
        }
        if (c.hrAvg && c.sec) { agg.hrWeighted += c.hrAvg * c.sec; agg.hrWeight += c.sec; }
      });
    });
    agg.avgHR = agg.hrWeight ? Math.round(agg.hrWeighted / agg.hrWeight) : null;
    agg.kcal = Math.round(agg.kcal);
    agg.elevationGainM = Math.round(agg.elevationGainM);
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
      let bestE1 = 0;
      let e1BestSet = null;
      let topSet = null;
      let tonnage = 0;
      let repsTotal = 0;
      const bw = CF.bodyWeightAt(entries, e.date);
      s.items.forEach((it) => {
        const weight = Number(it.weight) || 0;
        const reps = Number(it.reps) || 0;
        const sets = Number(it.sets) || 0;
        const setCount = sets || 1;
        const load = selfLoad ? ((bw || 0) + weight) : weight;
        const e1 = CF.e1rm(load, reps);
        if (e1 > bestE1) {
          bestE1 = e1;
          e1BestSet = { weight, reps, sets };
        }
        const topVolume = reps * setCount;
        if (!topSet
          || weight > topSet.weight
          || (weight === topSet.weight && topVolume > topSet.reps * (topSet.sets || 1))) {
          topSet = { weight, reps, sets };
        }
        tonnage += weight * sets * reps;
        repsTotal += sets * reps;
      });
      pts.push({
        date: e.date,
        id: e.id || null,
        e1rm: bestE1,
        weight: e1BestSet?.weight || 0,
        reps: e1BestSet?.reps || 0,
        sets: e1BestSet?.sets || 0,
        topWeight: topSet?.weight || 0,
        topReps: topSet?.reps || 0,
        topSets: topSet?.sets || 0,
        tonnage,
        repsTotal,
      });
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

  /* 记录搜索：匹配动作、有氧、备注、原始描述与日期；关键词按空格拆分后需全部命中 */
  /* 编辑已有记录：用草稿完整替换结构化字段，不能与旧值合并，否则改名/改组次会产生重复。 */
  CF.replaceEntryFromDraft = function (target, draft, options = {}) {
    const clone = (value) => JSON.parse(JSON.stringify(value == null ? null : value));
    const d = draft || {};
    target.date = options.date || d.date || target.date;
    target.strength = clone(Array.isArray(d.strength) ? d.strength : []);
    target.cardio = clone(Array.isArray(d.cardio) ? d.cardio : []);
    target.body = clone(d.body && typeof d.body === 'object' ? d.body : {});
    target.strengthSec = d.strengthSec != null && Number.isFinite(Number(d.strengthSec))
      ? Number(d.strengthSec)
      : null;
    target.notes = Array.isArray(d.notes)
      ? d.notes.map((n) => String(n || '').trim()).filter(Boolean).slice(0, 12)
      : [];
    if (Array.isArray(d.rawTexts)) {
      target.rawTexts = d.rawTexts
        .filter((x) => typeof x === 'string' && x.trim())
        .slice(-12);
    }
    const incomingImages = Array.isArray(options.images) ? options.images : [];
    if (incomingImages.length) {
      const current = Array.isArray(target.images) ? target.images : [];
      const keyOf = (img) => (img && (img.id || img.path || img.sha || img.name)) || '';
      const seen = new Set(current.map(keyOf).filter(Boolean));
      target.images = [
        ...current,
        ...incomingImages.filter((img) => {
          const key = keyOf(img);
          return !key || !seen.has(key);
        }),
      ];
    }
    if (options.rawSaveRequested) {
      target.aiPending = true;
    } else if (d.aiProcessedAt) {
      target.aiPending = false;
      target.aiProcessedAt = d.aiProcessedAt;
      if ((d.cardio || []).length) target.cardioEnrichVersion = CF.CARDIO_ENRICH_VERSION;
    }
    target.editedAt = options.now || new Date().toISOString();
    return target;
  };

  CF.filterEntries = function (entries, filter = {}) {
    const tokens = String(filter.query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const from = String(filter.from || '').trim();
    const to = String(filter.to || '').trim();
    const type = String(filter.type || 'all');
    return (entries || []).filter((e) => {
      if (!e) return false;
      if (from && e.date < from) return false;
      if (to && e.date > to) return false;
      if (type === 'strength' && !(e.strength || []).length) return false;
      if (type === 'cardio' && !(e.cardio || []).length) return false;
      if (type === 'body' && !Object.keys(e.body || {}).length) return false;
      if (type === 'image' && !(e.images || []).length) return false;
      if (!tokens.length) return true;
      const parts = [e.date || '', e.title || ''];
      (e.strength || []).forEach((s) => {
        parts.push(s.exercise || '', s.note || '');
        (s.items || []).forEach((it) => parts.push(
          it.note || '',
          it.weight ? String(it.weight) : '',
          it.reps ? String(it.reps) : '',
          it.sets ? String(it.sets) : ''
        ));
      });
      (e.cardio || []).forEach((c) => {
        parts.push(
          c.kind || '',
          c.note || '',
          c.distanceKm ? String(c.distanceKm) : '',
          c.hrAvg ? String(c.hrAvg) : ''
        );
        (c.splits || []).forEach((sp) => parts.push(sp.label || ''));
        (c.extraMetrics || []).forEach((m) => parts.push(m.label || '', m.value == null ? '' : String(m.value)));
      });
      (e.notes || []).forEach((n) => parts.push(n));
      (e.rawTexts || []).forEach((n) => parts.push(n));
      const hay = parts.join(' ').toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  };

  /* 记录某个动作时的上下文：当前日期之前的最近一次，以及不含当前编辑记录的历史最佳 */
  CF.exerciseLastPerformance = function (entries, exercise, options = {}) {
    const raw = String(exercise || '').trim();
    if (!raw) return null;
    const canonical = (CF.detectExercise(raw) || {}).n || raw;
    const excludeId = options.excludeId || '';
    const beforeDate = options.beforeDate || '';
    const canonicalOf = (name) => (CF.detectExercise(name) || {}).n || String(name || '').trim();
    const pool = (entries || [])
      .filter((e) => e && e.id !== excludeId)
      .map((e) => ({
        ...e,
        strength: (e.strength || []).map((s) => (
          canonicalOf(s.exercise) === canonical ? { ...s, exercise: canonical } : s
        )),
      }));
    const allSeries = CF.exerciseSeries(pool, canonical);
    if (!allSeries.length) return null;
    const prior = beforeDate ? allSeries.filter((p) => p.date < beforeDate) : allSeries;
    const lastPoint = prior.length ? prior[prior.length - 1] : null;
    let last = null;
    if (lastPoint) {
      const entry = pool.find((e) => e.date === lastPoint.date
        && (e.strength || []).some((s) => s.exercise === canonical));
      const group = (entry?.strength || []).find((s) => s.exercise === canonical);
      last = {
        date: lastPoint.date,
        items: (group?.items || []).map((it) => ({
          weight: Number(it.weight) || 0,
          reps: Number(it.reps) || 0,
          sets: Number(it.sets) || 0,
        })),
        topWeight: lastPoint.topWeight,
        topReps: lastPoint.topReps,
        topSets: lastPoint.topSets,
        repsTotal: lastPoint.repsTotal,
        e1rm: lastPoint.e1rm,
      };
    }
    const bestPoint = allSeries.reduce((best, p) => {
      if (!best) return p;
      if ((p.e1rm || 0) > (best.e1rm || 0)) return p;
      if ((p.e1rm || 0) === (best.e1rm || 0) && (p.repsTotal || 0) > (best.repsTotal || 0)) return p;
      return best;
    }, null);
    const best = bestPoint ? {
      date: bestPoint.date,
      weight: bestPoint.weight || 0,
      reps: bestPoint.reps || 0,
      sets: bestPoint.sets || 0,
      topWeight: bestPoint.topWeight || 0,
      topReps: bestPoint.topReps || 0,
      topSets: bestPoint.topSets || 0,
      repsTotal: bestPoint.repsTotal || 0,
      e1rm: bestPoint.e1rm || 0,
    } : null;
    return { exercise: canonical, last, best };
  };

  /* PR 列表 */
  CF.prList = function (entries, daysBack) {
    const from = daysBack ? addDays(todayISO(), -daysBack) : null;
    return CF.allExercises(entries).map((item) => {
      const series = CF.exerciseSeries(entries, item.exercise);
      const weighted = series.filter((p) => (p.topWeight || p.weight) > 0);
      const best = (weighted.length ? weighted : series).reduce((a, b) => (b.e1rm > a.e1rm || (!a.e1rm && b.repsTotal > (a.repsTotal || 0)) ? b : a), {});
      const topWeightBest = weighted.reduce((acc, p) => {
        const candidate = {
          weight: p.topWeight || 0,
          reps: p.topReps || 0,
          sets: p.topSets || 0,
          date: p.date,
        };
        if (!acc.date
          || candidate.weight > acc.weight
          || (candidate.weight === acc.weight
            && candidate.reps * (candidate.sets || 1) > acc.reps * (acc.sets || 1))) {
          return candidate;
        }
        return acc;
      }, {});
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
        bestWeight: best.weight || 0, bestReps: best.reps || 0, bestSets: best.sets || 0,
        topWeight: topWeightBest.weight || 0,
        topReps: topWeightBest.reps || 0,
        topSets: topWeightBest.sets || 0,
        topDate: topWeightBest.date || null,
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
      pts.push({
        date: e.date, kind: c.kind, km: c.distanceKm, sec: c.sec, pace: c.sec / c.distanceKm,
        hr: c.hrAvg, hrMax: c.hrMax || null, hrMin: c.hrMin || null,
        cadenceSpm: c.cadenceSpm || null, elevationGainM: c.elevationGainM || null,
        powerAvgW: c.powerAvgW || null, bestPaceSec: c.bestPaceSec || null, kcal: c.kcal || null,
      });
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
  CF.streak = function (entries, asOf) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(String(asOf || '')) ? asOf : todayISO();
    const dates = new Set(entries.map((e) => e.date));
    let cur = 0;
    let d = base;
    if (!dates.has(d)) d = addDays(d, -1);
    while (dates.has(d)) { cur += 1; d = addDays(d, -1); }
    let restDays = 0;
    d = base;
    while (!dates.has(d) && restDays < 30) { restDays += 1; d = addDays(d, -1); }
    return { current: cur, restDays };
  };

  /* 训练负荷与恢复：纯本地规则计算，不依赖模型或穿戴设备 */
  CF.trainingLoad = function (entries, options = {}) {
    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(options.today || '')) ? options.today : todayISO();
    const list = (entries || []).filter((e) => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '')) && e.date <= today && !e.deletedAt);
    const loadOf = (entry) => {
      const st = CF.entryStats(entry);
      const strengthActual = st.strengthSec / 60;
      // 力量记录常常没有时长，用组数粗估（2.5 分钟/组），并在结果里标记含估算。
      const strengthEstimated = !st.strengthSec && st.sets ? st.sets * 2.5 : 0;
      const strengthMin = strengthActual || strengthEstimated;
      const cardioMin = st.cardioSec / 60;
      return { minutes: strengthMin + cardioMin, estimated: strengthEstimated > 0 };
    };
    const sumRange = (from, to) => {
      let minutes = 0;
      let sessions = 0;
      let estimated = false;
      list.forEach((e) => {
        if (e.date < from || e.date > to) return;
        const st = CF.entryStats(e);
        if (!st.hasStrength && !st.hasCardio) return;
        const load = loadOf(e);
        minutes += load.minutes;
        sessions += 1;
        estimated = estimated || load.estimated;
      });
      return { minutes: round(minutes, 1), sessions, estimated };
    };

    const earliest = list.reduce((min, e) => (!min || e.date < min ? e.date : min), '');
    const windowStart = addDays(today, -27);
    const coveredFrom = earliest && earliest > windowStart ? earliest : windowStart;
    const coveredDays = earliest ? diffDays(today, coveredFrom) + 1 : 0;
    const acute7 = sumRange(addDays(today, -6), today);
    const sum28 = sumRange(coveredFrom, today);
    const chronicWeekly = coveredDays >= 7 && sum28.minutes > 0 ? sum28.minutes / (coveredDays / 7) : null;
    const ratio = chronicWeekly && acute7.minutes > 0 ? acute7.minutes / chronicWeekly : null;
    let status = '数据不足';
    let tone = 'empty';
    if (ratio != null) {
      if (ratio < 0.8) { status = '偏低'; tone = 'low'; }
      else if (ratio <= 1.3) { status = '合理'; tone = 'good'; }
      else if (ratio <= 1.5) { status = '偏高'; tone = 'warn'; }
      else { status = '明显偏高'; tone = 'danger'; }
    }

    const groupSets = {};
    const from48 = addDays(today, -1);
    list.forEach((e) => {
      if (e.date < from48 || e.date > today) return;
      (e.strength || []).forEach((s) => {
        const g = s.group || (CF.detectExercise(s.exercise) || {}).g || '其他';
        const items = Array.isArray(s.items) ? s.items : [];
        const sets = items.reduce((n, it) => n + (Number(it.sets) || 0), 0) || items.length;
        if (sets > 0) groupSets[g] = (groupSets[g] || 0) + sets;
      });
    });
    const groups48h = Object.entries(groupSets)
      .map(([name, sets]) => ({
        name,
        sets,
        level: sets >= 10 ? 'high' : sets >= 5 ? 'mid' : 'low',
        label: sets >= 10 ? '高' : sets >= 5 ? '中' : '低',
      }))
      .sort((a, b) => b.sets - a.sets);

    const runDrift = [];
    list.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).forEach((e) => {
      (e.cardio || []).forEach((c) => {
        if (!/跑/.test(String(c.kind || ''))) return;
        const splits = (Array.isArray(c.splits) ? c.splits : []).filter((s) => {
          const km = Number(s.distanceKm);
          const sec = Number(s.sec) || (Number(s.paceSec) && km ? Number(s.paceSec) * km : 0);
          return km > 0 && sec > 0 && Number(s.hrAvg) > 0;
        }).map((s) => {
          const km = Number(s.distanceKm);
          const sec = Number(s.sec) || Number(s.paceSec) * km;
          return { km, sec, hr: Number(s.hrAvg) };
        });
        if (splits.length < 2) return;
        const half = Math.max(1, Math.floor(splits.length / 2));
        const summarize = (arr) => {
          const km = arr.reduce((n, s) => n + s.km, 0);
          const sec = arr.reduce((n, s) => n + s.sec, 0);
          const hrSec = arr.reduce((n, s) => n + s.hr * s.sec, 0);
          return km > 0 && sec > 0 ? { pace: sec / km, hr: hrSec / sec } : null;
        };
        const first = summarize(splits.slice(0, half));
        const second = summarize(splits.slice(half));
        if (!first || !second || !first.hr || !second.hr) return;
        runDrift.push({
          date: e.date,
          kind: c.kind,
          km: round(splits.reduce((n, s) => n + s.km, 0), 2),
          paceFadePct: round((second.pace / first.pace - 1) * 100, 1),
          hrDriftPct: round((second.hr / first.hr - 1) * 100, 1),
        });
      });
    });

    return {
      today,
      historyDays: coveredDays,
      acuteMinutes: acute7.minutes,
      chronicWeeklyMinutes: chronicWeekly != null ? round(chronicWeekly, 1) : null,
      ratio: ratio != null ? round(ratio, 2) : null,
      status,
      tone,
      estimated: acute7.estimated || sum28.estimated,
      sessions7: acute7.sessions,
      sessions28: sum28.sessions,
      streak: CF.streak(list, today),
      groups48h,
      runDrift: runDrift.slice(-3).reverse(),
    };
  };

  /* 复盘周期：本周（周一到今天）/ 本月（1 号到今天），训练日 04:00 切换 */
  CF.reportPeriod = function (mode, today) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(String(today || '')) ? today : todayISO();
    if (mode === 'month') {
      const ym = base.slice(0, 7);
      return {
        mode: 'month', from: `${ym}-01`, to: base, key: ym,
        title: `${base.slice(0, 4)} 年 ${Number(base.slice(5, 7))} 月训练月报`,
        label: `${ym}-01 ~ ${base}`,
      };
    }
    const from = weekStart(base);
    const d = parseISO(base);
    const wd = d.getDay() || 7;
    const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (4 - wd));
    const isoYear = thursday.getFullYear();
    const jan1 = new Date(isoYear, 0, 1);
    const isoWeek = Math.ceil((((thursday - jan1) / 86400000) + 1) / 7);
    const ww = pad(isoWeek);
    return {
      mode: 'week', from, to: base, key: `${isoYear}-W${ww}`,
      title: `${isoYear} 年第 ${isoWeek} 周训练周报`,
      label: `${from} ~ ${base}`,
    };
  };


  function buildRunningPlan(entries, options) {
    const today = options.today;
    const rawRace = /^\d{4}-\d{2}-\d{2}$/.test(String(options.raceDate || '')) ? String(options.raceDate) : '';
    const daysLeft = rawRace ? diffDays(rawRace, today) : null;
    const hasRace = !!(rawRace && daysLeft >= 0);
    const halfPace = options.halfPace || (options.predictedHalfSec / 21.0975) || 420;
    const targetPace = options.targetHalfSec ? options.targetHalfSec / 21.0975 : null;
    const range = (fast, slow) => `${fmtPace(Math.round(fast))}–${fmtPace(Math.round(slow))}`;

    let phase = 'base';
    let phaseLabel = '通用周';
    let phaseNote = '填写比赛日期后，会按距离比赛的时间调整阶段和跑量。';
    if (hasRace) {
      if (daysLeft <= 6) {
        phase = 'race'; phaseLabel = '比赛周';
        phaseNote = '以轻松跑和唤醒为主，赛前 2 天避免下肢力量。';
      } else if (daysLeft <= 14) {
        phase = 'taper'; phaseLabel = '减量期';
        phaseNote = '跑量逐步下调，保留少量节奏刺激，保证恢复。';
      } else if (daysLeft <= 28) {
        phase = 'peak'; phaseLabel = '专项期';
        phaseNote = '稳住专项配速和长距离，不额外加量。';
      } else if (daysLeft <= 56) {
        phase = 'build'; phaseLabel = '强化期';
        phaseNote = '长距离与节奏跑并重，周跑量小幅递增。';
      } else {
        phase = 'base'; phaseLabel = '基础期';
        phaseNote = '以轻松跑和有氧基础为主，逐步延长长距离。';
      }
    }

    const recent = CF.runSeries(entries || []).filter((r) => r.date <= today && r.date >= addDays(today, -28));
    const maxRecentKm = recent.reduce((m, r) => Math.max(m, r.km), 0);
    let longKm = Math.max(6, Math.min(18, Math.round((maxRecentKm || 8) * 10) / 10));
    if (phase === 'taper') longKm = Math.max(5, Math.round(longKm * 0.6 * 10) / 10);

    const qualityPace = range(Math.max(180, halfPace - 10), Math.max(180, halfPace + 5));
    const easyPace = range(halfPace + 60, halfPace + 90);
    const longPace = range(halfPace + 30, halfPace + 60);
    const sessions = [];
    if (phase === 'race') {
      sessions.push(
        { id: 'quality', label: '赛前唤醒', target: '20 分钟轻松跑 + 4×20 秒加速', note: '保持脚感即可', done: false },
        { id: 'easy', label: '轻松跑', target: `20–30 分钟 @ ${easyPace}`, note: '能完整说话', done: false },
        { id: 'long', label: '比赛日', target: `21.1 km @ ${fmtPace(targetPace ? Math.round(targetPace) : Math.round(halfPace))}`, note: '按体感稳定出发', done: false },
      );
    } else {
      const qualityTarget = phase === 'taper'
        ? `4–5 km · 10 分钟节奏跑 @ ${qualityPace}`
        : phase === 'peak'
          ? `6–8 km · 3×8 分钟节奏跑 @ ${qualityPace}`
          : phase === 'build'
            ? `8–10 km · 2×10 分钟节奏跑 @ ${qualityPace}`
            : `6–8 km · 20 分钟节奏跑 @ ${qualityPace}`;
      const qualityNote = phase === 'taper' ? '保持刺激，不追速度' : '阈值附近，留有余力';
      const strengthTarget = phase === 'taper' || phase === 'peak'
        ? '1 次轻量 · 20–30 分钟（核心/臀腿）'
        : '1 次 · 30–40 分钟（下肢/核心）';
      sessions.push(
        { id: 'quality', label: '质量跑', target: qualityTarget, note: qualityNote, done: false },
        { id: 'easy', label: '轻松跑', target: `30–40 分钟 @ ${easyPace}`, note: '能完整说话', done: false },
        { id: 'long', label: '长距离', target: `${longKm} km @ ${longPace}`, note: '慢跑为主，不冲刺', done: false },
        { id: 'strength', label: '力量训练', target: strengthTarget, note: '避开长距离前后 48 小时', done: false },
      );
    }

    const ws = weekStart(today);
    const weekEntries = (entries || []).filter((e) => e.date >= ws && e.date <= today);
    const weekRuns = CF.runSeries(weekEntries);
    const weekStrength = weekEntries.filter((e) => (e.strength || []).length > 0).length;
    let runPool = weekRuns.slice();

    const longSession = sessions.find((s) => s.id === 'long');
    if (longSession) {
      let idx = -1;
      let bestKm = 0;
      runPool.forEach((r, i) => { if (r.km > bestKm) { bestKm = r.km; idx = i; } });
      const threshold = phase === 'race' ? 20 : Math.max(5, longKm * 0.7);
      if (idx >= 0 && runPool[idx].km >= threshold) {
        longSession.done = true;
        runPool.splice(idx, 1);
      }
    }
    const qualitySession = sessions.find((s) => s.id === 'quality');
    if (qualitySession) {
      let idx = -1;
      runPool.forEach((r, i) => {
        if (r.km >= 2.5 && r.pace <= halfPace + 45 && (idx < 0 || r.pace < runPool[idx].pace)) idx = i;
      });
      if (idx < 0 && phase === 'race' && runPool.length) idx = 0;
      if (idx >= 0) {
        qualitySession.done = true;
        runPool.splice(idx, 1);
      }
    }
    const easySession = sessions.find((s) => s.id === 'easy');
    if (easySession && runPool.length) easySession.done = true;
    const strengthSession = sessions.find((s) => s.id === 'strength');
    if (strengthSession) strengthSession.done = weekStrength >= 1;

    const completed = sessions.filter((s) => s.done).length;
    return {
      hasRace,
      raceDate: rawRace,
      daysLeft: hasRace ? daysLeft : null,
      weeksLeft: hasRace ? Math.ceil(daysLeft / 7) : null,
      phase,
      phaseLabel,
      phaseNote,
      targetHalfText: options.targetHalfSec ? fmtDur(options.targetHalfSec) : '',
      longKm: round(longKm, 1),
      weekStart: ws,
      weekRunsKm: round(weekRuns.reduce((sum, r) => sum + r.km, 0), 1),
      weekRunCount: weekRuns.length,
      weekStrengthCount: weekStrength,
      completed,
      total: sessions.length,
      progress: sessions.length ? Math.round(completed / sessions.length * 100) : 0,
      sessions,
    };
  }

  CF.runningTrend = function (entries, options = {}) {
    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(options.today || '')) ? options.today : todayISO();
    const weeks = Math.max(2, Math.min(12, Number(options.weeks) || 8));
    const points = [];
    const ws = weekStart(today);
    for (let k = weeks - 1; k >= 0; k--) {
      const asOf = k === 0 ? today : addDays(ws, -7 * k + 6);
      const r = CF.runningFocus(entries || [], {
        today: asOf,
        goal: options.goal || '',
        raceDate: options.raceDate || '',
        weeklyGoal: options.weeklyGoal,
        _baseOnly: true,
      });
      if (r && r.hasData) {
        points.push({ date: asOf, sec: r.predictedHalfSec, text: r.predictedHalfText, pace: r.predictedPace });
      }
    }
    const first = points[0] || null;
    const last = points[points.length - 1] || null;
    const latestRuns = CF.runSeries(entries || []).filter((r) => r.date <= today && r.km > 0 && r.sec > 0);
    const pbAt = (distance, minKm, maxKm = Infinity) => {
      const eligible = latestRuns
        .filter((r) => r.km >= minKm && r.km <= maxKm)
        .map((r) => ({ ...r, secAt: r.sec * Math.pow(distance / r.km, 1.06) }));
      if (!eligible.length) return null;
      const best = eligible.reduce((a, b) => (b.secAt < a.secAt ? b : a));
      const sec = Math.round(best.secAt);
      return { date: best.date, kind: best.kind, km: round(best.km, 2), sec, text: fmtDur(sec), pace: Math.round(sec / distance) };
    };
    return {
      weeks,
      points,
      first,
      last,
      deltaSec: points.length > 1 ? last.sec - first.sec : null,
      best5k: pbAt(5, 4.5, 6),
      best10k: pbAt(10, 8, 12),
    };
  };

  /* 半马跑步挂件（挂件/Agent 共用）：基于近 90 天 3 km 以上跑步做半马等价预测与配速/心率区间 */
  CF.runningFocus = function (entries, options = {}) {
    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(options.today || '')) ? options.today : todayISO();
    const runs = CF.runSeries(entries || []).filter((r) => r.date <= today);
    if (!runs.length) {
      return { hasData: false, runsCount: 0, reason: '还没有跑步记录，先记录一次户外跑或跑步机。' };
    }
    const recent = runs.filter((r) => r.date >= addDays(today, -90));
    const pool = recent.length ? recent : runs;
    const candidates = pool
      .filter((r) => r.km >= 3 && r.sec > 0)
      .map((r) => ({ ...r, halfSec: r.sec * Math.pow(21.0975 / r.km, 1.06) }));
    if (!candidates.length) {
      return {
        hasData: false, runsCount: pool.length,
        reason: '近 90 天还没有 3 km 以上的跑步记录，暂时无法做半马预测。',
      };
    }
    // 综合近期最强的多次跑步，避免只看单次 10 km；按距离与时间衰减加权。
    const ranked = candidates.slice().sort((a, b) => (a.halfSec - b.halfSec || (a.date < b.date ? 1 : -1)));
    const best = ranked[0];
    const selected = ranked.slice(0, 5).map((r) => {
      const daysAgo = Math.max(0, diffDays(today, r.date));
      const weight = Math.exp(-daysAgo / 45) * Math.min(1, r.km / 10);
      return { ...r, daysAgo, weight };
    });
    const weightSum = selected.reduce((sum, r) => sum + r.weight, 0);
    const predictedHalfSec = Math.round(selected.reduce((sum, r) => sum + r.halfSec * r.weight, 0) / (weightSum || 1));
    const halfPace = predictedHalfSec / 21.0975;
    const range = (fast, slow) => `${fmtPace(Math.round(fast))}–${fmtPace(Math.round(slow))}`;
    const paceRows = [
      { label: '轻松跑', range: range(halfPace + 60, halfPace + 90), note: '能完整说话' },
      { label: '长距离', range: range(halfPace + 30, halfPace + 60), note: '半马专项耐力' },
      { label: '节奏跑', range: range(Math.max(180, halfPace - 15), Math.max(180, halfPace - 5)), note: '阈值附近' },
      { label: '间歇跑', range: range(Math.max(150, halfPace - 40), Math.max(150, halfPace - 25)), note: '短组高质量' },
    ];
    let hrMax = 0;
    (entries || []).forEach((e) => (e.cardio || []).forEach((c) => {
      const v = Number(c.hrMax);
      if (v > hrMax) hrMax = v;
    }));
    const hrZones = hrMax ? [
      { label: '轻松', range: `${Math.round(hrMax * 0.60)}–${Math.round(hrMax * 0.70)} bpm`, pct: '60–70%' },
      { label: '马拉松', range: `${Math.round(hrMax * 0.75)}–${Math.round(hrMax * 0.80)} bpm`, pct: '75–80%' },
      { label: '节奏', range: `${Math.round(hrMax * 0.85)}–${Math.round(hrMax * 0.88)} bpm`, pct: '85–88%' },
      { label: '间歇', range: `${Math.round(hrMax * 0.90)}–${Math.round(hrMax * 0.95)} bpm`, pct: '90–95%' },
    ] : [];
    let targetHalfSec = null;
    const goal = String(options.goal || '');
    const m = goal.match(/半马[^0-9]{0,8}(\d):(\d{2})(?::(\d{2}))?/);
    if (m) {
      const h = Number(m[1]);
      const mi = Number(m[2]);
      const sec = m[3] ? Number(m[3]) : 0;
      const total = h * 3600 + mi * 60 + sec;
      if (total > 3000 && total < 14400) targetHalfSec = total;
    }
    const basisRuns = selected
      .slice()
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .map((r) => ({
        date: r.date, kind: r.kind, km: round(r.km, 2), sec: r.sec,
        pace: Math.round(r.pace), halfSec: Math.round(r.halfSec), weight: round(r.weight, 2),
      }));
    const result = {
      hasData: true,
      runsCount: pool.length,
      basisCount: basisRuns.length,
      basis: {
        date: best.date, kind: best.kind, km: round(best.km, 2),
        sec: best.sec, pace: Math.round(best.pace),
      },
      basisRuns,
      predictedHalfSec,
      predictedHalfText: fmtDur(predictedHalfSec),
      predictedPace: Math.round(halfPace),
      targetHalfSec,
      targetHalfText: targetHalfSec ? fmtDur(targetHalfSec) : '',
      targetPace: targetHalfSec ? Math.round(targetHalfSec / 21.0975) : null,
      paceRows,
      hrZones,
      observedHrMax: hrMax || null,
      reason: '',
    };
    if (!options._baseOnly) {
      result.plan = buildRunningPlan(entries || [], {
        today,
        raceDate: options.raceDate || '',
        targetHalfSec,
        predictedHalfSec,
        halfPace,
        weeklyGoal: options.weeklyGoal,
      });
      result.trend = CF.runningTrend(entries || [], {
        today,
        goal,
        raceDate: options.raceDate || '',
        weeklyGoal: options.weeklyGoal,
      });
    }
    return result;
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
          const parts = s.items.map((it) => {
            const w = Number(it.weight) || 0;
            if (CF.isBodyweightExercise(s.exercise)) return `${CF.formatLoadText(w, s.exercise)} × ${it.reps} × ${it.sets}`;
            return w ? `${w} kg × ${it.reps} × ${it.sets}` : `${it.reps} 次 × ${it.sets} 组`;
          });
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
          if (c.bestPaceSec) seg.push(`最佳配速 ${fmtPace(c.bestPaceSec)}`);
          if (c.hrAvg) seg.push(`平均心率 ${c.hrAvg} bpm`);
          if (c.hrMax) seg.push(`最高心率 ${c.hrMax} bpm`);
          if (c.hrMin) seg.push(`最低心率 ${c.hrMin} bpm`);
          if (c.cadenceSpm) seg.push(`步频 ${c.cadenceSpm} spm`);
          if (c.elevationGainM) seg.push(`累计爬升 ${c.elevationGainM} m`);
          if (c.powerAvgW) seg.push(`平均功率 ${c.powerAvgW} W`);
          (c.extraMetrics || []).forEach((m) => {
            if (m && m.label && m.value != null) seg.push(`${m.label} ${m.value}${m.unit ? ` ${m.unit}` : ''}`);
          });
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
      }
      if (Array.isArray(e.rawTexts)) {
        e.rawTexts.slice(-1).forEach((n) => lines.push(`- 原始描述：${n}`));
      }
      if ((e.notes && e.notes.length) || (e.rawTexts && e.rawTexts.length)) lines.push('');
    });
    return lines.join('\n');
  };

  CF.trainingEntryBrief = function (e) {
    const dayStats = CF.entryStats(e);
    const hasStrength = (e.strength || []).length > 0;
    return {
      日期: e.date,
      力量分钟: dayStats.strengthSec ? Math.round(dayStats.strengthSec / 60) : null,
      力量时长为截图估算: dayStats.strengthSecEstimated || undefined,
      ...(hasStrength && !dayStats.strengthSec ? { 力量时长未记录: true } : {}),
      力量: (e.strength || []).map((s) => ({
        动作: s.exercise,
        组次: (s.items || []).map((i) => CF.formatSetBrief(i, s.exercise)),
      })),
      有氧: (e.cardio || []).map((c) => ({
        项目: c.kind,
        距离km: c.distanceKm || null,
        时长秒: c.sec || null,
        平均心率: c.hrAvg || null,
        最大心率: c.hrMax || null,
        最小心率: c.hrMin || null,
        平均配速秒每km: c.paceSec || null,
        最快配速秒每km: c.bestPaceSec || null,
        步频spm: c.cadenceSpm || null,
        爬升m: c.elevationGainM || null,
        功率W: c.powerAvgW || null,
        热量kcal: c.kcal || null,
        扩展指标: Array.isArray(c.extraMetrics) ? c.extraMetrics : undefined,
        分段: Array.isArray(c.splits) && c.splits.length ? c.splits : undefined,
      })),
      身体: e.body && Object.keys(e.body).length ? e.body : undefined,
      备注: (e.notes || []).filter((n) => !/^\[.*\]\((?:images|data)\//.test(n)).slice(0, 4),
      原始描述: Array.isArray(e.rawTexts) && e.rawTexts.length ? e.rawTexts.slice(-2) : undefined,
      待AI整理: e.aiPending || undefined,
      图片数: (e.images || []).length || undefined,
    };
  };

  function strengthDurationMeta(agg) {
    const sessions = Number(agg && agg.strengthSessions) || 0;
    const timed = Math.max(0, Number(agg && agg.strengthTimedSessions) || 0);
    const missing = Math.max(0, sessions - timed);
    const totalMin = Math.round(((agg && agg.strengthSec) || 0) / 60);
    if (!sessions) return { timed, missing: 0, incomplete: false, note: '', totalMin };
    if (!missing) return { timed, missing: 0, incomplete: false, note: '', totalMin };
    const note = !timed
      ? `${sessions} 次力量训练均未记录时长，不能把 0 当作实际训练时长`
      : `仅 ${timed}/${sessions} 次力量训练记录了时长（已记录合计约 ${totalMin} 分钟），另有 ${missing} 次未记录；不能把 ${totalMin} 分钟当作力量训练总时长`;
    return { timed, missing, incomplete: true, note, totalMin };
  }

  CF.heroInsightStamp = function (entries, from, to, goalText, coachMemory) {
    const list = (entries || [])
      .filter((e) => e && !e.deletedAt && e.date >= from && e.date <= to)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    const days = list.map((e) => {
      const st = CF.entryStats(e);
      return [
        e.date,
        st.strengthSec || 0,
        st.strengthSecEstimated ? 1 : 0,
        st.sets,
        st.reps,
        Math.round(st.tonnage),
        st.cardioSec || 0,
        Math.round(st.cardioKm * 100),
        e.date === to ? (e.notes || []).join('|') : '',
        e.date === to ? (e.rawTexts || []).join('|').slice(-240) : '',
        e.date === to ? (e.aiPending ? 1 : 0) : 0,
      ];
    });
    const raw = JSON.stringify({ days, goalText: goalText || '', coachMemory: coachMemory || '' });
    let h = 5381;
    for (let i = 0; i < raw.length; i += 1) h = ((h << 5) + h + raw.charCodeAt(i)) | 0;
    return String(h >>> 0);
  };

  CF.coachConversationLabels = function (conversations) {
    const list = (Array.isArray(conversations) ? conversations : [])
      .filter((c) => c && typeof c === 'object' && String(c.id || '').trim())
      .slice()
      .sort((a, b) => {
        const ta = Date.parse(String(a.createdAt || '')) || 0;
        const tb = Date.parse(String(b.createdAt || '')) || 0;
        if (ta !== tb) return ta - tb;
        const ia = String(a.id);
        const ib = String(b.id);
        return ia < ib ? -1 : (ia > ib ? 1 : 0);
      });
    const labels = {};
    list.forEach((c, index) => {
      labels[String(c.id)] = `对话 ${index + 1}`;
    });
    return labels;
  };

  CF.cleanCoachConversationTitle = function (raw, maxChars = 8) {
    let s = String(raw == null ? '' : raw)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean) || '';
    s = s.replace(/^(标题|对话标题|名称)[\s:：]+/i, '');
    s = s.replace(/^[\s"'“”‘’《》〈〉【】\[\]（）()]+|[\s"'“”‘’《》〈〉【】\[\]（）()]+$/g, '');
    s = s.replace(/[，。！？、；：.,!?;:]/g, ' ').replace(/\s+/g, ' ').trim();
    const limit = Math.max(2, Number(maxChars) || 8);
    return Array.from(s).slice(0, limit).join('');
  };

  CF.parseCoachRenameCommand = function (text) {
    let s = String(text == null ? '' : text).trim();
    if (!s || s.length > 80) return '';
    s = s.replace(/[。！!？?]+$/g, '').trim();
    const patterns = [
      /^(?:请|帮我|麻烦)?\s*(?:把|将)?\s*(?:这个|当前|本)?\s*(?:对话|会话)?\s*(?:的)?\s*标题\s*(?:改成|改为|换成|设为|设置成|定为|改作|叫作|叫)\s*(.+)$/i,
      /^(?:请|帮我|麻烦)?\s*(?:把|将)?\s*(?:这个|当前|本)?\s*(?:对话|会话)\s*(?:标题)?\s*(?:改名|重命名|起名|命名)(?:为|成|叫|作)?\s*(.+)$/i,
      /^(?:对话)?\s*(?:标题|名字|名称)\s*(?:改成|改为|换成|设为|设置成|定为)\s*(.+)$/i,
      /^(?:请|帮我|麻烦)?\s*改(?:个|下)?\s*标题\s*(?:为|成|叫|：|:)?\s*(.+)$/i,
      /^(?:这个|当前|本)?\s*对话\s*(?:以后|之后)?\s*(?:就)?叫\s*(.+)$/i,
    ];
    let raw = '';
    for (const re of patterns) {
      const m = s.match(re);
      if (m) { raw = m[1]; break; }
    }
    if (!raw) return '';
    raw = raw.replace(/^(?:叫|为|成)\s*/, '');
    raw = raw.replace(/^[「“"'《【\[]+|[」”"'》】\]]+$/g, '');
    raw = raw.replace(/(?:吧|谢谢|麻烦了|就行|就好)\s*$/g, '').trim();
    if (!raw || /[?？]|什么|怎么|如何|为什么|吗|呢|哪个|哪种/.test(raw)) return '';
    const title = CF.cleanCoachConversationTitle(raw, 8);
    return Array.from(title).length >= 2 ? title : '';
  };

  CF.normalizeCoachState = function (input, maxMessages = 40) {
    const src = input && typeof input === 'object' ? input : null;
    if (!src) return null;
    const limit = Math.max(1, Number(maxMessages) || 40);
    const normMessages = (list) => (Array.isArray(list) ? list : [])
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && !m.pending && String(m.content || '').trim())
      .slice(-limit)
      .map((m) => {
        const out = { role: m.role, content: String(m.content) };
        if (m.ts) out.ts = String(m.ts);
        if (Array.isArray(m.attachments) && m.attachments.length) {
          out.attachments = m.attachments.map((a) => ({ type: a?.type || 'file', title: String(a?.title || '') }));
        }
        if (m.feedback) out.feedback = String(m.feedback);
        if (m.warning) out.warning = String(m.warning);
        if (m.error) out.error = true;
        if (m.errorCategory) out.errorCategory = String(m.errorCategory);
        if (Array.isArray(m.citations) && m.citations.length) out.citations = m.citations.map(String);
        if (m.diagnostics) out.diagnostics = String(m.diagnostics);
        if (Array.isArray(m.toolCards) && m.toolCards.length) out.toolCards = m.toolCards;
        if (Array.isArray(m.proposals) && m.proposals.length) out.proposals = m.proposals;
        return out;
      });

    const conversations = [];
    let legacyClearedAt = '';
    if (Array.isArray(src.conversations)) {
      src.conversations.forEach((c) => {
        if (!c || typeof c !== 'object') return;
        const id = String(c.id || '').trim();
        if (!id) return;
        const messages = normMessages(c.messages);
        conversations.push({
          id,
          title: String(c.title || ''),
          aiTitle: String(c.aiTitle || '').trim(),
          messages,
          createdAt: String(c.createdAt || '') || messages[0]?.ts || '',
          updatedAt: String(c.updatedAt || '') || messages[messages.length - 1]?.ts || '',
        });
      });
    } else if (Array.isArray(src.messages)) {
      // 兼容旧版单对话结构
      const messages = normMessages(src.messages);
      const oldUpdatedAt = String(src.updatedAt || '').trim();
      if (messages.length) {
        conversations.push({
          id: 'legacy',
          title: '',
          aiTitle: '',
          messages,
          createdAt: messages[0]?.ts || oldUpdatedAt || '',
          updatedAt: oldUpdatedAt || messages[messages.length - 1]?.ts || '',
        });
      } else if (oldUpdatedAt) {
        legacyClearedAt = oldUpdatedAt;
      }
    }

    const deleted = {};
    if (src.deleted && typeof src.deleted === 'object') {
      Object.keys(src.deleted).forEach((k) => {
        const t = String(src.deleted[k] || '').trim();
        if (k && t) deleted[k] = t;
      });
    }
    if (legacyClearedAt && !deleted.legacy) deleted.legacy = legacyClearedAt;
    const deletedAt = (id) => Date.parse(deleted[id] || '') || 0;
    const kept = conversations
      .filter((c) => !(deleted[c.id] && deletedAt(c.id) >= (Date.parse(c.updatedAt) || 0)))
      .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
    const updatedAt = String(src.updatedAt || '').trim();
    const hasDeleted = Object.keys(deleted).length > 0;
    if (!kept.length && !hasDeleted && !updatedAt) return null;
    const wanted = String(src.activeId || '').trim();
    const activeId = kept.some((c) => c.id === wanted) ? wanted : (kept[0]?.id || '');
    const effort = src.effort === 'fast' || src.effort === 'max' ? src.effort : 'high';
    return {
      effort,
      activeId,
      conversations: kept,
      deleted,
      updatedAt: updatedAt || kept[0]?.updatedAt || '',
    };
  };

  CF.mergeCoachState = function (local, remote, maxMessages = 40) {
    const a = CF.normalizeCoachState(local, maxMessages);
    const b = CF.normalizeCoachState(remote, maxMessages);
    if (!a) return b;
    if (!b) return a;
    const timeOf = (v) => Date.parse(String(v || '')) || 0;
    const deleted = { ...a.deleted };
    Object.keys(b.deleted || {}).forEach((id) => {
      if (timeOf(b.deleted[id]) > timeOf(deleted[id])) deleted[id] = b.deleted[id];
    });
    const map = {};
    [a, b].forEach((st) => {
      (st.conversations || []).forEach((c) => {
        const prev = map[c.id];
        if (!prev || timeOf(c.updatedAt) > timeOf(prev.updatedAt)) map[c.id] = c;
      });
    });
    const alive = Object.keys(map)
      .map((id) => map[id])
      .filter((c) => !(deleted[c.id] && timeOf(deleted[c.id]) >= timeOf(c.updatedAt)))
      .sort((x, y) => timeOf(y.updatedAt) - timeOf(x.updatedAt));
    const newer = timeOf(b.updatedAt) > timeOf(a.updatedAt) ? b : a;
    const older = newer === b ? a : b;
    const activeId = alive.some((c) => c.id === newer.activeId)
      ? newer.activeId
      : (alive.some((c) => c.id === older.activeId) ? older.activeId : (alive[0]?.id || ''));
    const delKeys = Object.keys(deleted)
      .sort((x, y) => timeOf(deleted[y]) - timeOf(deleted[x]))
      .slice(0, 100);
    const trimmedDeleted = {};
    delKeys.forEach((id) => { trimmedDeleted[id] = deleted[id]; });
    return {
      effort: newer.effort || older.effort || 'high',
      activeId,
      conversations: alive.slice(0, 50),
      deleted: trimmedDeleted,
      updatedAt: newer.updatedAt || older.updatedAt || '',
    };
  };

  const PROFILE_FIELDS = ['goalText', 'coachMemory', 'prescriptionMinutes', 'weeklyGoal', 'targetWeight', 'raceDate'];
  const PROFILE_DEFAULTS = {
    goalText: '',
    coachMemory: '',
    prescriptionMinutes: 45,
    weeklyGoal: 4,
    targetWeight: '',
    raceDate: '',
  };

  function cleanProfileField(field, value) {
    if (field === 'goalText') return String(value == null ? '' : value).trim().slice(0, 500);
    if (field === 'coachMemory') return String(value == null ? '' : value).trim().slice(0, 800);
    if (field === 'prescriptionMinutes') {
      const n = Math.round(Number(value));
      if (!Number.isFinite(n) || n <= 0) return 45;
      return Math.min(240, Math.max(5, n));
    }
    if (field === 'weeklyGoal') {
      const n = Math.round(Number(value));
      if (!Number.isFinite(n) || n <= 0) return 4;
      return Math.min(21, Math.max(1, n));
    }
    if (field === 'targetWeight') {
      const raw = String(value == null ? '' : value).trim();
      if (!raw) return '';
      const n = Number(raw);
      return Number.isFinite(n) && n > 0 && n < 500 ? String(Math.round(n * 10) / 10) : '';
    }
    if (field === 'raceDate') {
      const raw = String(value == null ? '' : value).trim();
      return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
    }
    return value;
  }

  function profileFieldEmpty(field, value) {
    const def = PROFILE_DEFAULTS[field];
    if (typeof def === 'number') return Number(value) === def;
    return !String(value || '').trim();
  }

  CF.normalizeProfileState = function (src) {
    if (!src || typeof src !== 'object') return null;
    const rawTimes = src.fieldUpdatedAt && typeof src.fieldUpdatedAt === 'object' ? src.fieldUpdatedAt : {};
    const baseTime = String(src.updatedAt || '').trim();
    const out = { fields: {}, times: {}, has: {}, meaningful: false };
    PROFILE_FIELDS.forEach((field) => {
      if (!Object.prototype.hasOwnProperty.call(src, field)) return;
      const value = cleanProfileField(field, src[field]);
      const time = String(rawTimes[field] || baseTime || '').trim();
      out.fields[field] = value;
      out.times[field] = time;
      out.has[field] = true;
      if (!profileFieldEmpty(field, value) || time) out.meaningful = true;
    });
    return out.meaningful ? out : null;
  };

  /* 训练目标、教练长期备忘、处方可用时间：按字段更新时间合并，清除操作也能跨端生效 */
  CF.mergeProfileState = function (local, remote) {
    const L = CF.normalizeProfileState(local);
    const R = CF.normalizeProfileState(remote);
    if (!L && !R) return null;
    const values = {};
    const times = {};
    PROFILE_FIELDS.forEach((field) => {
      const lv = L && L.has[field] ? L.fields[field] : undefined;
      const rv = R && R.has[field] ? R.fields[field] : undefined;
      const lt = L ? (L.times[field] || '') : '';
      const rt = R ? (R.times[field] || '') : '';
      let pickLocal = true;
      if (lv === undefined && rv === undefined) {
        values[field] = undefined;
        times[field] = '';
        return;
      }
      if (lv === undefined) pickLocal = false;
      else if (rv === undefined) pickLocal = true;
      else {
        const lTime = Date.parse(lt) || 0;
        const rTime = Date.parse(rt) || 0;
        if (lTime !== rTime) pickLocal = lTime > rTime;
        else if (!lTime) {
          const lEmpty = profileFieldEmpty(field, lv);
          const rEmpty = profileFieldEmpty(field, rv);
          if (lEmpty !== rEmpty) pickLocal = !lEmpty;
        }
      }
      values[field] = pickLocal ? lv : rv;
      times[field] = pickLocal ? lt : rt;
    });
    const out = { fieldUpdatedAt: {} };
    PROFILE_FIELDS.forEach((field) => {
      out[field] = values[field] === undefined ? PROFILE_DEFAULTS[field] : values[field];
      out.fieldUpdatedAt[field] = times[field] || '';
    });
    out.updatedAt = PROFILE_FIELDS.map((f) => out.fieldUpdatedAt[f]).filter(Boolean).sort().pop() || '';
    return out;
  };

  CF.mergeAiState = function (local, remote) {
    const L = local && typeof local === 'object' ? local : {};
    const R = remote && typeof remote === 'object' ? remote : {};
    const timeOf = (x) => Date.parse(String((x && x.updatedAt) || '')) || 0;
    const pick = (key) => {
      const a = L[key] && typeof L[key] === 'object' ? L[key] : null;
      const b = R[key] && typeof R[key] === 'object' ? R[key] : null;
      if (!a) return b;
      if (!b) return a;
      return timeOf(b) > timeOf(a) ? b : a;
    };
    const out = {
      schema: 1,
      heroInsight: pick('heroInsight'),
      advice: pick('advice'),
      prescription: pick('prescription'),
      coach: CF.mergeCoachState(L.coach, R.coach),
      profile: CF.mergeProfileState(L.profile, R.profile),
    };
    if (!out.profile) delete out.profile;
    return out;
  };

  CF.statsBrief = function (agg, prevAgg, range) {
    if (!agg) return null;
    const pct = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);
    const strengthDur = strengthDurationMeta(agg);
    return {
      区间: range ? `${range.from} ~ ${range.to}` : `${agg.from} ~ ${agg.to}`,
      天数: agg.days,
      训练次数: agg.sessions,
      力量训练天数: agg.strengthSessions,
      有氧训练天数: agg.cardioSessions,
      周均次数: agg.sessionsPerWeek,
      总分钟: Math.round(agg.totalSec / 60),
      力量分钟: strengthDur.incomplete ? null : strengthDur.totalMin,
      已记录力量分钟: strengthDur.totalMin,
      力量时长已记录次数: strengthDur.timed,
      ...(strengthDur.incomplete ? {
        力量时长不完整: true,
        力量时长缺失次数: strengthDur.missing,
        力量时长说明: strengthDur.note,
      } : {}),
      有氧分钟: Math.round(agg.cardioSec / 60),
      力量容量kg: Math.round(agg.tonnage),
      力量组数: agg.sets,
      力量总次数: agg.reps,
      有氧距离km: round(agg.cardioKm, 1),
      平均心率: agg.avgHR,
      最大心率: agg.hrMax,
      最小心率: agg.hrMin,
      热量kcal: agg.kcal || null,
      累计爬升m: agg.elevationGainM || null,
      最快配速秒每km: agg.bestPaceSec || null,
      有氧项目: Object.fromEntries(Object.entries(agg.kinds || {}).map(([k, v]) => [k, {
        次数: v.count, 分钟: Math.round(v.sec / 60), 距离km: round(v.km, 1),
      }])),
      对比上一周期: prevAgg ? {
        训练次数变化: agg.sessions - prevAgg.sessions,
        容量变化百分比: pct(agg.tonnage, prevAgg.tonnage),
        有氧分钟变化百分比: pct(agg.cardioSec, prevAgg.cardioSec),
        有氧距离变化百分比: pct(agg.cardioKm, prevAgg.cardioKm),
      } : undefined,
    };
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
    const formatEntry = CF.trainingEntryBrief;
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

    const sd = strengthDurationMeta(cur);
      return {
      概况: {
        统计区间: `${from} ~ ${today}`,
        训练次数: cur.sessions,
        力量训练天数: cur.strengthSessions,
        周均次数: cur.sessionsPerWeek,
        力量容量kg: Math.round(cur.tonnage),
        力量组数: cur.sets,
        力量分钟: sd.incomplete ? null : Math.round(cur.strengthSec / 60),
        已记录力量分钟: Math.round(cur.strengthSec / 60),
        力量时长已记录次数: sd.timed,
        ...(sd.incomplete ? { 力量时长不完整: true, 力量时长缺失次数: sd.missing, 力量时长说明: sd.note } : {}),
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
      add('dirty', '本机待同步', `${dirtyDays} 天尚未首次提交，或在最近同步后有修改；下次提交前会先合并远端。`, 'warning');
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
    if (images.uncachedRemote) imageBits.push(`${images.uncachedRemote} 张本机没有原图，可从 GitHub 下载`);
    if (legacyImages) imageBits.push(`${legacyImages} 张使用旧 images/ 路径，可按需从远端读取`);
    if (images.localBytes) imageBits.push(`当前设备图片约占用 ${CF.formatBytes(images.localBytes)}`);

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
        { label: '待同步', value: dirtyDays },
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
      CF.mergeCardioInto(hit, c);
      if (c.note && !String(hit.note || '').includes(c.note)) {
        hit.note = [hit.note, c.note].filter(Boolean).join('；');
      }
    });
    target.notes = [...new Set([...target.notes, ...(add.notes || [])])].slice(0, 12);
    target.rawTexts = [...new Set([
      ...(Array.isArray(target.rawTexts) ? target.rawTexts : []),
      ...(Array.isArray(add.rawTexts) ? add.rawTexts : []),
    ])].slice(-12);
    const imageKeys = new Set(target.images.map((x) => (typeof x === 'string' ? x : (x.id || x.path || x.name))));
    (add.images || []).forEach((img) => {
      const key = typeof img === 'string' ? img : (img.id || img.path || img.name);
      if (!imageKeys.has(key)) target.images.push(img);
    });
    target.aiProcessedAt = [target.aiProcessedAt, add.aiProcessedAt]
      .filter(Boolean)
      .sort()
      .pop() || '';
    target.aiPending = !target.aiProcessedAt && (
      !!target.aiPending
      || !!add.aiPending
      || CF.inferAIPending(target)
    );
    target.cardioEnrichVersion = Math.max(
      Number(target.cardioEnrichVersion || 0),
      Number(add.cardioEnrichVersion || 0),
    );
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
        sets: (s.items || []).map((i) => CF.formatSetBrief(i, s.exercise)),
      })),
      cardio: (e.cardio || []).map((c) => ({
        kind: c.kind,
        distanceKm: c.distanceKm,
        minutes: c.sec ? Math.round(c.sec / 60) : null,
        paceSec: c.paceSec,
        bestPaceSec: c.bestPaceSec,
        hrAvg: c.hrAvg,
        hrMax: c.hrMax,
        hrMin: c.hrMin,
        cadenceSpm: c.cadenceSpm,
        elevationGainM: c.elevationGainM,
        powerAvgW: c.powerAvgW,
        kcal: c.kcal,
        extraMetrics: c.extraMetrics || [],
        splits: Array.isArray(c.splits) && c.splits.length ? c.splits : undefined,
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

  CF.adviceMetrics = function (entries, settings = {}) {
    const today = todayISO();
    const analysis = CF.analyzeTraining(entries, settings, 28);
    const last7 = CF.rangeStats(entries, addDays(today, -6), today);
    const previous7 = CF.rangeStats(entries, addDays(today, -13), addDays(today, -7));
    const base28 = CF.rangeStats(entries, addDays(today, -34), addDays(today, -7));
    const loadIndex = (s) => (s.totalSec / 60) + (s.tonnage / 1000) + (s.cardioKm * 2);
    const acuteLoad = round(loadIndex(last7), 1);
    const chronicLoad = round(loadIndex(base28) / 4, 1);
    const baselineReliable = base28.sessions >= 4 && chronicLoad >= 20;
    const loadRatio = chronicLoad > 0 ? round(acuteLoad / chronicLoad, 2) : null;

    return {
      generatedAt: new Date().toISOString(),
      range: analysis.range,
      metrics: {
        sessions7: last7.sessions,
        sessionsPrev7: previous7.sessions,
        activeDays28: analysis.current.sessions,
        restDays: analysis.recovery.restDays,
        loadRatio: baselineReliable ? loadRatio : null,
        rawLoadRatio: loadRatio,
        baselineReliable,
        acuteLoad,
        chronicLoad,
        cardioMinutes7: Math.round(last7.cardioSec / 60),
        tonnage7: Math.round(last7.tonnage),
      },
      analysis,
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