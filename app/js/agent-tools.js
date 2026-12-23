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

  function createTools(source, options = {}) {
    const getEntries = typeof source === 'function' ? source : () => (Array.isArray(source) ? source : []);
    if (!H || !H.defineTool) throw new Error('nanoharness 运行时尚未加载');
    const entries = () => (Array.isArray(getEntries()) ? getEntries() : []);
    const getProfile = typeof options.getProfile === 'function' ? options.getProfile : () => '';
    const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => ({});
    const propose = typeof options.propose === 'function' ? options.propose : null;

    function pendingProposal(input) {
      if (!propose) throw new Error('当前为只读模式，不能生成修改提案');
      const action = propose(input);
      return {
        status: 'pending_confirmation',
        action_id: action.id,
        preview: input.preview,
        message: '已生成变更预览，尚未写入。请向用户说明要修改的内容，并提醒点击确认后才会保存；不要声称已经保存成功。',
      };
    }

    function cleanNumber(value, min = 0, max = 100000) {
      if (value == null || value === '') return null;
      const n = Number(value);
      if (!Number.isFinite(n) || n < min || n > max) return null;
      return n;
    }

    function cleanStrength(list) {
      if (!Array.isArray(list)) return [];
      return list.map((s) => {
        const exercise = String(s?.exercise || '').trim().slice(0, 40);
        if (!exercise) return null;
        const items = (Array.isArray(s.items) ? s.items : []).map((it) => ({
          weight: cleanNumber(it?.weight, 0, 2000) || 0,
          reps: clampInt(it?.reps, 0, 1000, 0),
          sets: clampInt(it?.sets, 0, 100, 0),
          note: String(it?.note || '').trim().slice(0, 120),
        })).filter((it) => it.weight > 0 || it.reps > 0 || it.sets > 0 || it.note);
        if (!items.length) return null;
        return {
          exercise,
          group: (CF.detectExercise(exercise) || {}).g || '其他',
          items,
          note: String(s.note || '').trim().slice(0, 200),
        };
      }).filter(Boolean);
    }

    function cleanCardio(list) {
      if (!Array.isArray(list)) return [];
      return list.map((c) => {
        const kind = String(c?.kind || '').trim().slice(0, 30);
        if (!kind) return null;
        return CF.normalizeCardio({
          ...c,
          kind,
          note: String(c.note || '').trim().slice(0, 200),
        });
      }).filter(Boolean);
    }

    function setLine(it, exercise) {
      try {
        return CF.formatSetBrief(it, exercise);
      } catch (_) {
        return `${it.weight || 0}kg×${it.reps || 0}×${it.sets || 0}`;
      }
    }

    function workoutPreview(date, payload, existing) {
      const lines = [`日期：${date}${existing ? '（会合并到已有记录）' : '（会新建记录）'}`];
      if (payload.mode === 'replace') lines.push('模式：覆盖当天的力量/有氧/身体/备注');
      payload.strength.forEach((s) => {
        lines.push(`力量 · ${s.exercise}：${s.items.map((it) => setLine(it, s.exercise)).join('、')}`);
      });
      payload.cardio.forEach((c) => {
        const parts = [c.distanceKm ? `${c.distanceKm} km` : '', c.sec ? `${Math.round(c.sec / 60)} 分钟` : '', c.hrAvg ? `均心率 ${c.hrAvg}` : ''].filter(Boolean);
        lines.push(`有氧 · ${c.kind}${parts.length ? `：${parts.join(' / ')}` : ''}`);
      });
      const bodyParts = [];
      if (payload.body.weight != null) bodyParts.push(`体重 ${payload.body.weight} kg`);
      if (payload.body.bodyfat != null) bodyParts.push(`体脂 ${payload.body.bodyfat}%`);
      if (bodyParts.length) lines.push(`身体：${bodyParts.join('，')}`);
      if (payload.notes.length) lines.push(`备注：${payload.notes.join('；')}`);
      if (payload.rawText) lines.push(`原文：${payload.rawText}`);
      return lines;
    }

    function cleanPayload(input = {}) {
      const date = isoDate(input.date, '');
      if (!date) throw new Error('date 必须是 YYYY-MM-DD');
      const strength = cleanStrength(input.strength);
      const cardio = cleanCardio(input.cardio);
      const body = {};
      const weight = cleanNumber(input.body?.weight, 20, 400);
      const bodyfat = cleanNumber(input.body?.bodyfat, 2, 70);
      if (weight != null) body.weight = weight;
      if (bodyfat != null) body.bodyfat = bodyfat;
      const notes = Array.isArray(input.notes)
        ? input.notes.map((n) => String(n || '').trim().slice(0, 500)).filter(Boolean).slice(0, 12)
        : [];
      const rawText = String(input.rawText || '').trim().slice(0, 1000);
      const mode = input.mode === 'replace' ? 'replace' : 'merge';
      if (!strength.length && !cardio.length && !Object.keys(body).length && !notes.length && !rawText) {
        throw new Error('没有可写入的训练内容');
      }
      return { date, mode, strength, cardio, body, notes, rawText };
    }

    const readTools = [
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

      H.defineTool({
        name: 'get_training_load',
        description: '读取近期训练负荷与恢复情况：7 天/28 天急慢性负荷比、最近两天各肌群组数、连续训练天数和最近跑步分段配速/心率漂移。适合回答“今天该不该练”“最近恢复得怎么样”“是不是练太多”。',
        schema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        run() {
          const load = CF.trainingLoad(entries(), { today: CF.todayISO() });
          return {
            日期: load.today,
            急慢性负荷: {
              近7天分钟: load.acuteMinutes,
              周均分钟: load.chronicWeeklyMinutes,
              比值: load.ratio,
              判断: load.status,
              覆盖天数: load.historyDays,
              含估算: load.estimated,
            },
            近两天肌群: load.groups48h.map((g) => ({ 肌群: g.name, 组数: g.sets, 程度: g.label })),
            连续训练天数: load.streak.current,
            连续休息天数: load.streak.restDays,
            最近跑步分段漂移: load.runDrift.map((d) => ({
              日期: d.date,
              项目: d.kind,
              距离km: d.km,
              配速下降pct: d.paceFadePct,
              心率漂移pct: d.hrDriftPct,
            })),
          };
        },
      }),

      H.defineTool({
        name: 'get_running_focus',
        description: '读取半马跑步挂件分析：综合近 90 天多次 3 km 以上跑步估算半马等价成绩、目标配速、备赛计划、预测趋势与配速/心率区间。适合回答“半马能跑多少”“目标配速是多少”“本周怎么练”“半马跑步挂件怎么看”。计划和预测仅供参考，没有记录的数据不要编造。',
        schema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        run() {
          const st = getSettings() || {};
          const rf = CF.runningFocus(entries(), {
            today: CF.todayISO(),
            raceDate: st.raceDate || '',
            weeklyGoal: st.weeklyGoal,
          });
          if (!rf.hasData) return { hasData: false, 说明: rf.reason };
          const basisRuns = Array.isArray(rf.basisRuns) ? rf.basisRuns : [];
          return {
            hasData: true,
            参考次数: rf.basisCount || basisRuns.length || 1,
            参考记录: basisRuns.map((r) => ({
              日期: r.date,
              项目: r.kind,
              距离km: r.km,
              配速: CF.fmtPace(r.pace),
              半马等价: CF.fmtDur(r.halfSec),
            })),
            基准: {
              日期: rf.basis.date,
              项目: rf.basis.kind,
              距离km: rf.basis.km,
              配速秒: rf.basis.pace,
              配速: CF.fmtPace(rf.basis.pace),
            },
            半马等价预测: rf.predictedHalfText,
            半马预测配速: { 秒: rf.predictedPace, 文本: CF.fmtPace(rf.predictedPace) },
            目标半马: rf.targetHalfText || null,
            目标配速: rf.targetPace ? CF.fmtPace(rf.targetPace) : null,
            配速区间: rf.paceRows,
            心率区间: rf.hrZones,
            记录最高心率: rf.observedHrMax,
            备赛计划: rf.plan ? {
              比赛日期: rf.plan.raceDate || null,
              阶段: rf.plan.phaseLabel,
              倒计时天: rf.plan.daysLeft,
              本周完成: `${rf.plan.completed}/${rf.plan.total}`,
              本周跑量km: rf.plan.weekRunsKm,
              本周力量次数: rf.plan.weekStrengthCount,
              本周安排: rf.plan.sessions.map((s) => ({ 内容: s.label, 目标: s.target, 已完成: s.done })),
            } : null,
            预测趋势: rf.trend && rf.trend.points.length > 1 ? {
              周数: Math.max(1, Math.round(CF.diffDays(rf.trend.last.date, rf.trend.first.date) / 7)),
              起点: { 日期: rf.trend.first.date, 半马: rf.trend.first.text },
              当前: { 日期: rf.trend.last.date, 半马: rf.trend.last.text },
              变化秒: rf.trend.deltaSec,
              '5km最好': rf.trend.best5k ? { 成绩: rf.trend.best5k.text, 日期: rf.trend.best5k.date } : null,
              '10km最好': rf.trend.best10k ? { 成绩: rf.trend.best10k.text, 日期: rf.trend.best10k.date } : null,
            } : null,
            说明: '综合近 90 天表现最好的最多 5 次 3 km 以上跑步，按 Riegel 公式折算并按距离与时间加权；备赛计划按比赛日期和当前跑量估算，仅供参考；心率区间按记录中最高心率估算。',
          };
        },
      }),
    ];

    const writeTools = [
      H.defineTool({
        name: 'propose_workout_update',
        description: '生成一条训练记录的新增或修改提案（不会直接写入，需用户在界面确认）。当用户明确要求记录、补充、修改某天的训练/跑步/体重备注时使用。调用前先用 get_workout 查看当天已有记录，避免重复；不确定日期先问用户。',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['date'],
          properties: {
            date: { type: 'string', description: '日期 YYYY-MM-DD' },
            mode: { type: 'string', enum: ['merge', 'replace'], description: 'merge 合并追加到当天（默认）；replace 覆盖当天的力量/有氧/身体/备注字段' },
            reason: { type: 'string', description: '一句话说明这次修改的内容，显示在确认卡片上' },
            strength: {
              type: 'array',
              description: '力量动作列表',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['exercise'],
                properties: {
                  exercise: { type: 'string' },
                  note: { type: 'string' },
                  items: {
                    type: 'array',
                    items: {
                      type: 'object',
                      additionalProperties: false,
                      properties: {
                        weight: { type: 'number' },
                        reps: { type: 'integer' },
                        sets: { type: 'integer' },
                        note: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
            cardio: {
              type: 'array',
              description: '有氧记录列表',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['kind'],
                properties: {
                  kind: { type: 'string', description: '如 户外跑、跑步机、骑行' },
                  distanceKm: { type: 'number' },
                  sec: { type: 'integer', description: '时长（秒）' },
                  hrAvg: { type: 'number' },
                  hrMax: { type: 'number' },
                  paceSec: { type: 'number', description: '平均配速（秒/公里）' },
                  cadenceSpm: { type: 'number' },
                  elevationGainM: { type: 'number' },
                  kcal: { type: 'number' },
                  note: { type: 'string' },
                },
              },
            },
            body: {
              type: 'object',
              additionalProperties: false,
              properties: {
                weight: { type: 'number', description: '体重 kg' },
                bodyfat: { type: 'number', description: '体脂率 %' },
              },
            },
            notes: { type: 'array', items: { type: 'string' }, description: '要追加的备注' },
            rawText: { type: 'string', description: '用户原话（可选）' },
          },
        },
        run(input = {}) {
          const payload = cleanPayload(input);
          const existing = entries().find((e) => e.date === payload.date);
          const title = existing ? `更新 ${payload.date} 的训练记录` : `新增 ${payload.date} 的训练记录`;
          return pendingProposal({
            type: 'workout_update',
            title,
            summary: String(input.reason || '').trim() || '按对话内容更新训练记录',
            preview: workoutPreview(payload.date, payload, existing),
            payload,
          });
        },
      }),

      H.defineTool({
        name: 'propose_workout_note',
        description: '给某天已有训练记录追加或替换备注，生成待确认提案（不会直接写入）。仅当用户明确要求补充/修改备注时使用。',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['date', 'note'],
          properties: {
            date: { type: 'string', description: '日期 YYYY-MM-DD' },
            note: { type: 'string', description: '备注内容' },
            mode: { type: 'string', enum: ['append', 'replace'], description: 'append 追加（默认）；replace 替换当天全部备注' },
          },
        },
        run(input = {}) {
          const date = isoDate(input.date, '');
          const note = String(input.note || '').trim().slice(0, 500);
          if (!date) return { error: 'date 必须是 YYYY-MM-DD' };
          if (!note) return { error: 'note 不能为空' };
          const existing = entries().find((e) => e.date === date);
          if (!existing) return { error: `${date} 还没有训练记录，请先用 propose_workout_update 创建记录` };
          const mode = input.mode === 'replace' ? 'replace' : 'append';
          const before = (existing.notes || []).filter((n) => !/^\[.*\]\((?:images|data)\//.test(String(n || '')));
          const preview = mode === 'replace'
            ? [`日期：${date}：替换原有 ${before.length} 条备注`, `新备注：${note}`]
            : [`日期：${date}：追加备注`, `备注：${note}`];
          return pendingProposal({
            type: 'workout_note',
            title: `${date} ${mode === 'replace' ? '替换备注' : '追加备注'}`,
            summary: note.length > 60 ? `${note.slice(0, 60)}…` : note,
            preview,
            payload: { date, note, mode },
          });
        },
      }),

      H.defineTool({
        name: 'propose_body_metrics',
        description: '记录或更新某天的体重/体脂，生成待确认提案（不会直接写入）。仅当用户明确要求记录身体数据时使用。',
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            date: { type: 'string', description: '日期 YYYY-MM-DD，不传为今天' },
            weight: { type: 'number', description: '体重 kg' },
            bodyfat: { type: 'number', description: '体脂率 %' },
          },
        },
        run(input = {}) {
          const date = isoDate(input.date, CF.todayISO());
          const weight = cleanNumber(input.weight, 20, 400);
          const bodyfat = cleanNumber(input.bodyfat, 2, 70);
          if (weight == null && bodyfat == null) return { error: '至少提供 weight 或 bodyfat' };
          const existing = entries().find((e) => e.date === date);
          const old = existing?.body || {};
          const preview = [`日期：${date}${existing ? '（合并到已有记录）' : '（会新建记录）'}`];
          if (weight != null) preview.push(`体重：${old.weight != null ? `${old.weight} kg → ` : ''}${weight} kg`);
          if (bodyfat != null) preview.push(`体脂：${old.bodyfat != null ? `${old.bodyfat}% → ` : ''}${bodyfat}%`);
          return pendingProposal({
            type: 'body_metrics',
            title: `${date} 身体数据`,
            summary: [weight != null ? `体重 ${weight} kg` : '', bodyfat != null ? `体脂 ${bodyfat}%` : ''].filter(Boolean).join(' · '),
            preview,
            payload: { date, body: { ...(weight != null ? { weight } : {}), ...(bodyfat != null ? { bodyfat } : {}) } },
          });
        },
      }),

      H.defineTool({
        name: 'propose_advice',
        description: '把一段训练建议/计划保存为今天的 AI 建议（练后分析），生成待确认提案。仅当用户明确要求保存为今日建议时使用。',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['text'],
          properties: {
            text: { type: 'string', description: '完整的建议正文，可使用简短 Markdown' },
            reason: { type: 'string', description: '一句话说明来源' },
          },
        },
        run(input = {}) {
          const text = String(input.text || '').trim().slice(0, 6000);
          if (!text) return { error: 'text 不能为空' };
          const preview = [text.length > 240 ? `${text.slice(0, 240)}…` : text];
          return pendingProposal({
            type: 'advice',
            title: '保存为今日 AI 建议',
            summary: String(input.reason || '').trim() || '替换建议页的练后分析',
            preview,
            payload: { text },
          });
        },
      }),

      H.defineTool({
        name: 'propose_coach_memory',
        description: '更新教练长期备忘（轻量记忆，如伤病、长期目标、时间限制、偏好），生成待确认提案。只有用户明确说“记住/以后记住/更新我的教练备忘”等长期偏好时才使用。',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['text'],
          properties: {
            text: { type: 'string', description: '要记住的长期信息，简短明确' },
            mode: { type: 'string', enum: ['append', 'replace'], description: 'append 追加一条（默认）；replace 整体替换' },
          },
        },
        run(input = {}) {
          const text = String(input.text || '').trim().slice(0, 600);
          if (!text) return { error: 'text 不能为空' };
          const before = String(getProfile() || '').trim();
          const mode = input.mode === 'replace' ? 'replace' : 'append';
          const preview = mode === 'replace'
            ? [`替换原有教练备忘：${before || '（空）'}`, `新备忘：${text}`]
            : [...(before ? [`现有备忘：${before}`] : []), `追加：${text}`];
          return pendingProposal({
            type: 'coach_memory',
            title: mode === 'replace' ? '更新教练长期备忘' : '追加教练长期备忘',
            summary: text.length > 60 ? `${text.slice(0, 60)}…` : text,
            preview,
            payload: { text, mode },
          });
        },
      }),
    ];

    return options.readOnly ? readTools : readTools.concat(writeTools);
  }

  global.CFAgentTools = { createTools, compactWorkout };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.CFAgentTools;
})(typeof window !== 'undefined' ? window : globalThis);