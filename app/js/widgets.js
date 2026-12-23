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

  // ---------- 内置挂件：跑步专项（半马） ----------
  Widgets.register({
    id: 'running-focus',
    name: '跑步专项',
    description: '半马等价预测、目标配速与心率区间，适合备赛期按需添加。',
    icon: '🏃',
    defaultEnabled: false,
    render(ctx) {
      const data = ctx.runningFocus || (global.CF && global.CF.runningFocus
        ? global.CF.runningFocus(ctx.entries || [], { goal: ctx.goal || '', today: ctx.today })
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
      const hrNote = data.observedHrMax
        ? `心率区间按记录中最高心率 ${data.observedHrMax} bpm 估算，仅作训练参考。`
        : '记录里还没有心率数据，补充后显示心率区间。';
      return `<div class="running-focus">
        <div class="run-focus-hero">
          <div>
            <span class="run-focus-label">半马等价预测</span>
            <strong class="run-focus-time">${esc(data.predictedHalfText)}</strong>
          </div>
          <div class="run-focus-meta">
            基于 ${esc(data.basis.date)} ${esc(data.basis.kind)} ${esc(data.basis.km)} km · 配速 ${esc(global.CF.fmtPace(data.basis.pace))}
          </div>
          ${target}
        </div>
        <div class="run-focus-grid">${paceRows}</div>
        ${zones ? `<div class="run-focus-zones"><div class="run-focus-subhead">心率区间</div><div class="run-zone-grid">${zones}</div></div>` : ''}
        <div class="widget-foot">
          <span class="tip">${esc(hrNote)} 预测按 Riegel 公式由近期 3 km 以上跑步折算，仅供参考。</span>
          <button type="button" class="mini-btn" data-widget-ask="running-focus">问 AI 训练建议</button>
        </div>
      </div>`;
    },
  });

  global.CFWidgets = Widgets;
})(typeof window !== 'undefined' ? window : globalThis);