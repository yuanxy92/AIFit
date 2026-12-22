(function (global) {
  const CF = global.CF;
  const H = global.CFHarness;

  function clampInt(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function isoDate(value, fallback) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? String(value) : fallback;
  }

  function compactNotes(entry, limit = 3) {
    return (entry.notes || [])
      .filter((n) => !/^\[.*\]\((?:images|data)\//.test(String(n || '')))
      .slice(0, limit);
  }

  function compactWorkout(entry) {
    const stats = CF.entryStats(entry);
    return {
      日期: entry.date,
      类型: [stats.hasStrength ? '力量' : '', stats.hasCardio ? '有氧' : '', entry.body && Object.keys(entry.body).length ? '身体' : ''].filter(Boolean),
      力量: (entry.strength || []).map((s) => ({
        动作: s.exercise,
        组次: (s.items || []).map((it) => CF.formatSetBrief(it, s.exercise)),
        备注: s.note || undefined,
      })),
      有氧: (entry.cardio || []).map((c) => ({
        项目: c.kind,
        距离km: c.distanceKm || undefined,
        分钟: c.sec ? Math.round(c.sec / 60) : undefined,
        平均心率: c.hrAvg || undefined,
        最大心率: c.hrMax || undefined,
        平均配速: c.paceSec || undefined,
        步频: c.cadenceSpm || undefined,
        爬升m: c.elevationGainM || undefined,
        热量kcal: c.kcal ? Math.round(c.kcal) : undefined,
      })),
      身体: entry.body && Object.keys(entry.body).length ? entry.body : undefined,
      备注: compactNotes(entry, 2),
      图片数: (entry.images || []).length || undefined,
    };
  }

  function matchTokens(entry, tokens) {
    if (!tokens.length) return true;
    const haystack = [
      entry.date,
      ...(entry.notes || []),
      ...(entry.rawTexts || []),
      ...(entry.strength || []).flatMap((s) => [s.exercise, s.note || '']),
      ...(entry.cardio || []).map((c) => c.kind || ''),
      entry.body?.weight ? `体重 ${entry.body.weight}` : '',
      entry.body?.bodyfat ? `体脂 ${entry.body.bodyfat}` : '',
    ].join(' ').toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  }

  function createTools(source) {
    const getEntries = typeof source === 'function' ? source : () => (Array.isArray(source) ? source : []);
    if (!H || !H.defineTool) throw new Error('nanoharness 运行时尚未加载');
    const entries = () => (Array.isArray(getEntries()) ? getEntries() : []);

    return [
      H.defineTool({
        name: 'get_training_summary',
        description: '获取指定日期区间的训练概览：次数、力量容量、有氧量、心率、PR 和体重。适合回答趋势、周计划执行、训练量对比问题。默认返回最近 30 天。',
        schema: {
          type: 'object',
          properties: {
            from: { type: 'string', description: '开始日期 YYYY-MM-DD（含）' },
            to: { type: 'string', description: '结束日期 YYYY-MM-DD（含）' },
            days: { type: 'integer', description: '不传 from 时使用的最近天数，默认 30，最大 365' },
          },
          additionalProperties: false,
        },
        run(input = {}) {
          const list = entries();
          const today = CF.todayISO();
          const to = isoDate(input.to, today);
          const days = clampInt(input.days, 1, 365, 30);
          const from = isoDate(input.from, CF.addDays(to, -days + 1));
          const span = Math.max(1, Math.round((CF.parseISO(to) - CF.parseISO(from)) / 86400000) + 1);
          const agg = CF.rangeStats(list, from, to);
          const prev = CF.rangeStats(list, CF.addDays(from, -span), CF.addDays(from, -1));
          const prs = CF.prList(list).slice(0, 10).map((p) => ({
            动作: p.exercise,
            最佳重量: p.topWeight || p.bestWeight || null,
            最佳次数: p.topReps || p.bestReps || null,
            估算1RM: p.e1rm || null,
            最好日期: p.topDate || p.bestDate || null,
            训练次数: p.sessions,
          }));
          const body = CF.bodySeries(list).filter((p) => p.date >= from && p.date <= to);
          const latestBody = body.length ? body[body.length - 1] : null;
          return {
            区间: `${from} ~ ${to}`,
            统计: CF.statsBrief(agg, prev, { from, to }),
            最近体重: latestBody ? { 日期: latestBody.date, kg: latestBody.weight, 体脂: latestBody.bodyfat } : null,
            主要动作PR: prs,
            记录总数: list.length,
            数据截止日期: list.reduce((max, e) => (e.date > max ? e.date : max), '') || null,
          };
        },
      }),

      H.defineTool({
        name: 'search_workouts',
        description: '按日期范围、训练类型、动作名或关键词搜索具体训练记录，返回精简后的记录列表。用于回答“某天练了什么”“最近跑步/硬拉情况”“上月某动作”等问题。',
        schema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: '关键词，空格分隔时需全部匹配；可含动作名、有氧项目或备注词' },
            type: { type: 'string', enum: ['all', 'strength', 'cardio', 'body'], description: '按记录内容过滤，默认 all' },
            exercise: { type: 'string', description: '只匹配包含该力量动作的记录（支持常见别名）' },
            from: { type: 'string', description: '开始日期 YYYY-MM-DD（含）' },
            to: { type: 'string', description: '结束日期 YYYY-MM-DD（含）' },
            limit: { type: 'integer', description: '最多返回多少条，默认 8，最大 20' },
          },
          additionalProperties: false,
        },
        run(input = {}) {
          const list = entries();
          const limit = clampInt(input.limit, 1, 20, 8);
          const tokens = String(input.query || '').toLowerCase().split(/\s+/).filter(Boolean);
          const exerciseHit = input.exercise ? CF.detectExercise(String(input.exercise))?.n || String(input.exercise) : '';
          const type = ['all', 'strength', 'cardio', 'body'].includes(input.type) ? input.type : 'all';
          const matched = list.filter((e) => {
            if (input.from && e.date < input.from) return false;
            if (input.to && e.date > input.to) return false;
            if (type === 'strength' && !(e.strength || []).length) return false;
            if (type === 'cardio' && !(e.cardio || []).length) return false;
            if (type === 'body' && !(e.body && Object.keys(e.body).length)) return false;
            if (exerciseHit) {
              const hit = (e.strength || []).some((s) => s.exercise === exerciseHit || CF.detectExercise(s.exercise)?.n === exerciseHit);
              if (!hit) return false;
            }
            return matchTokens(e, tokens);
          }).sort((a, b) => (a.date < b.date ? 1 : -1));
          return {
            查询: { query: input.query || '', type, exercise: exerciseHit || null, from: input.from || null, to: input.to || null },
            总匹配: matched.length,
            返回: Math.min(limit, matched.length),
            记录: matched.slice(0, limit).reverse().map(compactWorkout),
          };
        },
      }),

      H.defineTool({
        name: 'get_workout',
        description: '读取某个日期的完整训练记录，包括每个力量动作的组次、有氧明细、身体数据、备注和图片数量。',
        schema: {
          type: 'object',
          required: ['date'],
          properties: {
            date: { type: 'string', description: '日期 YYYY-MM-DD' },
          },
          additionalProperties: false,
        },
        run(input = {}) {
          const date = isoDate(input.date, '');
          if (!date) return { found: false, error: 'date 必须是 YYYY-MM-DD' };
          const entry = entries().find((e) => e.date === date);
          if (!entry) return { found: false, date };
          return { found: true, date, 记录: CF.trainingEntryBrief(entry), 图片数: (entry.images || []).length || 0 };
        },
      }),

      H.defineTool({
        name: 'get_exercise_history',
        description: '读取某个力量动作的历史表现和最近几次具体组次，用于分析进步、平台期、PR 或给出下次重量建议。支持“硬拉/卧推/深蹲/引体”等常见动作名称。',
        schema: {
          type: 'object',
          required: ['exercise'],
          properties: {
            exercise: { type: 'string', description: '动作名称，如硬拉、卧推、深蹲、引体向上' },
            limit: { type: 'integer', description: '最近返回次数，默认 8，最大 20' },
          },
          additionalProperties: false,
        },
        run(input = {}) {
          const raw = String(input.exercise || '').trim();
          if (!raw) return { error: 'exercise 不能为空' };
          const list = entries();
          const canonical = CF.detectExercise(raw)?.n || raw;
          // 记录里可能保留旧写法（如“硬拉”与“传统硬拉”并存），优先选择实际出现最多的名称。
          const names = new Map();
          list.forEach((e) => (e.strength || []).forEach((s) => {
            if (s.exercise === raw || s.exercise === canonical || CF.detectExercise(s.exercise)?.n === canonical) {
              names.set(s.exercise, (names.get(s.exercise) || 0) + 1);
            }
          }));
          const actual = names.has(raw) ? raw : (names.has(canonical) ? canonical : [...names.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || canonical);
          const series = CF.exerciseSeries(list, actual);
          const limit = clampInt(input.limit, 1, 20, 8);
          const recent = series.slice(-limit).reverse().map((p) => {
            const entry = list.find((e) => e.date === p.date);
            const session = (entry?.strength || []).find((s) => s.exercise === actual);
            return {
              日期: p.date,
              组次: session ? (session.items || []).map((it) => CF.formatSetBrief(it, session.exercise)) : [],
              最好组: p.topWeight ? `${p.topWeight}kg×${p.topReps}×${p.topSets || 1}` : `${p.topReps}次×${p.topSets || 1}`,
              估算1RM: p.e1rm || null,
              备注: session?.note || undefined,
            };
          });
          let best = null;
          series.forEach((p) => {
            if (!best || p.e1rm > (best.e1rm || 0)) best = p;
          });
          return {
            动作: actual,
            标准动作: canonical,
            查询动作: raw,
            历史次数: series.length,
            最佳表现: best ? { 日期: best.date, 重量kg: best.topWeight || best.weight || 0, 次数: best.topReps || best.reps || 0, 估算1RM: best.e1rm || null } : null,
            最近记录: recent,
          };
        },
      }),

      H.defineTool({
        name: 'get_body_metrics',
        description: '读取体重、体脂随时间的变化，包含最新值、区间变化和最近若干条记录。',
        schema: {
          type: 'object',
          properties: {
            from: { type: 'string', description: '开始日期 YYYY-MM-DD（含），默认最近 90 天' },
            to: { type: 'string', description: '结束日期 YYYY-MM-DD（含）' },
            limit: { type: 'integer', description: '最多返回最近多少条，默认 12，最大 30' },
          },
          additionalProperties: false,
        },
        run(input = {}) {
          const list = entries();
          const to = isoDate(input.to, CF.todayISO());
          const from = isoDate(input.from, CF.addDays(to, -89));
          const limit = clampInt(input.limit, 1, 30, 12);
          const all = CF.bodySeries(list).filter((p) => p.date >= from && p.date <= to);
          const latest = all.length ? all[all.length - 1] : null;
          const first = all.length ? all[0] : null;
          return {
            区间: `${from} ~ ${to}`,
            记录数: all.length,
            最新: latest ? { 日期: latest.date, kg: latest.weight, 体脂: latest.bodyfat } : null,
            变化: first && latest ? {
              体重kg: Math.round((latest.weight - first.weight) * 10) / 10,
              体脂: first.bodyfat != null && latest.bodyfat != null
                ? Math.round((latest.bodyfat - first.bodyfat) * 10) / 10 : null,
            } : null,
            最近记录: all.slice(-limit).map((p) => ({ 日期: p.date, kg: p.weight, 体脂: p.bodyfat })),
          };
        },
      }),
    ];
  }

  global.CFAgentTools = { createTools, compactWorkout };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.CFAgentTools;
})(typeof window !== 'undefined' ? window : globalThis);