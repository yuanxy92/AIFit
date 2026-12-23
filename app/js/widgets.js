/* AIFit 挂件注册表：轻量、按需启用的统计页专项卡片。
   每个挂件只声明 id / name / description / render(ctx)，由 app.js 统一渲染和开关。 */
(function (global) {
  'use strict';

  const defs = [];
  const Widgets = {};

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  Widgets.register = function (def) {
    if (!def || !def.id || !def.name || typeof def.render !== 'function') {
      throw new Error('挂件需要 id、name 与 render');
    }
    if (defs.some((d) => d.id === def.id)) return defs.find((d) => d.id === def.id);
    defs.push({
      id: String(def.id),
      name: String(def.name),
      description: String(def.description || ''),
      icon: String(def.icon || ''),
      defaultEnabled: !!def.defaultEnabled,
      render: def.render,
    });
    return defs[defs.length - 1];
  };

  Widgets.list = function () { return defs.slice(); };
  Widgets.get = function (id) { return defs.find((d) => d.id === id) || null; };

  Widgets.defaultIds = function () {
    return defs.filter((d) => d.defaultEnabled).map((d) => d.id);
  };

  Widgets.enabledIds = function (settings) {
    const saved = settings && Array.isArray(settings.widgets) ? settings.widgets : null;
    const ids = saved || Widgets.defaultIds();
    return ids.filter((id) => defs.some((d) => d.id === id));
  };

  Widgets.isEnabled = function (id, settings) {
    return Widgets.enabledIds(settings).includes(id);
  };

  Widgets.render = function (id, ctx) {
    const def = Widgets.get(id);
    if (!def) return '';
    try {
      return def.render(ctx || {}) || '';
    } catch (e) {
      return `<div class="hint">挂件加载失败：${esc(e && e.message ? e.message : e)}</div>`;
    }
  };

  // ---------- 内置挂件：半马跑步 ----------
  function runningTrendBlock(trend, fmtDur, diffDays) {
    if (!trend || !Array.isArray(trend.points) || !trend.points.length) return '';
    const pts = trend.points;
    const delta = trend.deltaSec;
    let deltaText = '';
    if (delta != null) {
      const span = Math.max(1, Math.round(diffDays(trend.last.date, trend.first.date) / 7));
      const word = delta < 0 ? '快' : (delta > 0 ? '慢' : '持平');
      deltaText = delta === 0 ? `较 ${span} 周前持平` : `较 ${span} 周前${word} ${fmtDur(Math.abs(delta))}`;
    }
    let chart = '<div class="run-trend-empty">记录满两周后显示预测曲线。</div>';
    if (pts.length >= 2) {
      const w = 320;
      const h = 78;
      const x0 = 8;
      const x1 = w - 8;
      const yTop = 10;
      const yBottom = 54;
      const secs = pts.map((p) => p.sec);
      const min = Math.min(...secs);
      const max = Math.max(...secs);
      const span = max - min || 1;
      const x = (i) => x0 + ((x1 - x0) * i) / (pts.length - 1);
      const y = (sec) => yTop + ((sec - min) / span) * (yBottom - yTop);
      const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.sec).toFixed(1)}`).join(' ');
      const dots = pts.map((p, i) => `<circle class="run-trend-dot" cx="${x(i).toFixed(1)}" cy="${y(p.sec).toFixed(1)}" r="${i === pts.length - 1 ? 3.2 : 2.2}"></circle>`).join('');
      chart = `<svg class="run-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="半马预测趋势">
        <path class="run-trend-line" d="${d}"></path>${dots}
        <text class="run-trend-label" x="${x0}" y="${h - 8}" text-anchor="start">${esc(String(trend.first.date).slice(5))} ${esc(trend.first.text)}</text>
        <text class="run-trend-label" x="${x1}" y="${h - 8}" text-anchor="end">${esc(String(trend.last.date).slice(5))} ${esc(trend.last.text)}</text>
      </svg>`;
    }
    const pbBits = [];
    if (trend.best5k) pbBits.push(`<span>5 km <b>${esc(trend.best5k.text)}</b></span>`);
    if (trend.best10k) pbBits.push(`<span>10 km <b>${esc(trend.best10k.text)}</b></span>`);
    return `<div class="run-trend">
      <div class="run-trend-head">
        <span class="run-focus-label">半马预测趋势</span>
        ${deltaText ? `<span class="run-trend-delta">${esc(deltaText)}</span>` : ''}
      </div>
      ${chart}
      ${pbBits.length ? `<div class="run-pb-row">${pbBits.join('')}</div>` : ''}
    </div>`;
  }

  function runningPlanBlock(plan) {
    if (!plan || !Array.isArray(plan.sessions)) return '';
    const rows = plan.sessions.map((s) => `
      <div class="run-plan-row${s.done ? ' done' : ''}">
        <span class="run-plan-check" aria-label="${s.done ? '已完成' : '未完成'}">${s.done ? '✓' : '○'}</span>
        <div class="run-plan-copy">
          <b>${esc(s.label)}</b>
          <small>${esc(s.target)}</small>
        </div>
      </div>`).join('');
    const raceLine = plan.hasRace
      ? `${esc(plan.phaseLabel)} · 距比赛 ${plan.daysLeft} 天`
      : esc(plan.phaseLabel);
    return `<div class="run-plan">
      <div class="run-plan-head">
        <div>
          <span class="run-focus-label">半马备赛计划</span>
          <b class="run-plan-phase">${raceLine}</b>
        </div>
        <label class="run-plan-date-label">比赛日期
          <input type="date" data-running-plan-date value="${esc(plan.raceDate || '')}" aria-label="比赛日期" />
        </label>
      </div>
      <div class="run-plan-note">${esc(plan.phaseNote)}</div>
      <div class="run-plan-progress">
        <span>本周完成 ${plan.completed}/${plan.total}</span>
        <div class="run-plan-bar"><i style="width:${plan.progress}%"></i></div>
        <span>跑量 ${plan.weekRunsKm} km · 力量 ${plan.weekStrengthCount} 次</span>
      </div>
      <div class="run-plan-list">${rows}</div>
    </div>`;
  }

  Widgets.register({
    id: 'running-focus',
    name: '半马跑步',
    description: '半马等价预测、备赛计划、趋势、目标配速和心率区间，适合半马备赛期按需添加。',
    icon: '🏃',
    defaultEnabled: false,
    render(ctx) {
      const data = ctx.runningFocus || (global.CF && global.CF.runningFocus
        ? global.CF.runningFocus(ctx.entries || [], {
          goal: ctx.goal || '', raceDate: ctx.raceDate || '',
          weeklyGoal: ctx.weeklyGoal, today: ctx.today,
        })
        : null);
      if (!data || !data.hasData) {
        return `<div class="running-focus-empty">
          <span>${esc((data && data.reason) || '记录几次跑步后，这里会显示半马预测和配速区间。')}</span>
          ${ctx.aiAvailable ? `<button type="button" class="mini-btn" data-widget-ask="running-focus">问 AI 怎么练</button>` : ''}
        </div>`;
      }
      const paceRows = (data.paceRows || []).map((p) => `
        <div class="run-pace-row">
          <span class="run-pace-label">${esc(p.label)}</span>
          <b>${esc(p.range)}</b>
          <small>${esc(p.note || '')}</small>
        </div>`).join('');
      const zones = (data.hrZones || []).map((z) => `
        <div class="run-zone">
          <span>${esc(z.label)}</span>
          <b>${esc(z.range)}</b>
          <small>${esc(z.pct || '')}</small>
        </div>`).join('');
      const target = data.targetHalfSec
        ? `<div class="run-focus-target">目标半马 <b>${esc(data.targetHalfText)}</b> · 目标配速 <b>${esc(global.CF.fmtPace(data.targetPace))}</b></div>`
        : '';
      const basisRuns = Array.isArray(data.basisRuns) ? data.basisRuns : [];
      const multi = basisRuns.length > 1;
      const kmList = basisRuns.map((r) => Number(r.km) || 0).filter((v) => v > 0);
      const kmMin = kmList.length ? Math.min(...kmList) : 0;
      const kmMax = kmList.length ? Math.max(...kmList) : 0;
      const kmRange = kmMin === kmMax ? `${kmMin} km` : `${kmMin}–${kmMax} km`;
      const meta = multi
        ? `综合近 90 天 ${basisRuns.length} 次跑步 · ${kmRange}`
        : `基于 ${esc(data.basis.date)} ${esc(data.basis.kind)} ${esc(data.basis.km)} km · 配速 ${esc(global.CF.fmtPace(data.basis.pace))}`;
      const sourceChips = multi
        ? basisRuns.map((r) => `<span class="run-focus-source">${esc(String(r.date || '').slice(5))} ${esc(r.kind)} ${esc(r.km)} km ${esc(global.CF.fmtPace(r.pace))}</span>`).join('')
        : '';
      const sources = multi
        ? `<div class="run-focus-sources">
            <div class="run-focus-sources-title">参考记录</div>
            <div class="run-focus-source-list">${sourceChips}</div>
          </div>`
        : '';
      const hrNote = data.observedHrMax
        ? `心率区间按记录中最高心率 ${data.observedHrMax} bpm 估算，仅作训练参考。`
        : '记录里还没有心率数据，补充后显示心率区间。';
      const formulaNote = multi
        ? `预测综合近 90 天表现最好的 ${basisRuns.length} 次 3 km 以上跑步，按 Riegel 公式折算并按距离与时间加权，仅供参考。`
        : '预测按 Riegel 公式由近期 3 km 以上跑步折算，仅供参考。';
      const trendBlock = runningTrendBlock(data.trend, global.CF.fmtDur, global.CF.diffDays);
      const planBlock = runningPlanBlock(data.plan);
      return `<div class="running-focus">
        <div class="run-focus-hero">
          <div>
            <span class="run-focus-label">半马等价预测</span>
            <strong class="run-focus-time">${esc(data.predictedHalfText)}</strong>
          </div>
          <div class="run-focus-meta">${meta}</div>
          ${target}
        </div>
        ${trendBlock}
        ${planBlock}
        ${sources}
        <div class="run-focus-grid">${paceRows}</div>
        ${zones ? `<div class="run-focus-zones"><div class="run-focus-subhead">心率区间</div><div class="run-zone-grid">${zones}</div></div>` : ''}
        <div class="widget-foot">
          <span class="tip">${esc(hrNote)} ${esc(formulaNote)}</span>
          <button type="button" class="mini-btn" data-widget-ask="running-focus">问 AI 训练建议</button>
        </div>
      </div>`;
    },
  });

  global.CFWidgets = Widgets;
})(typeof window !== 'undefined' ? window : globalThis);