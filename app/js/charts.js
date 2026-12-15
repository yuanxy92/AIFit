/* 轻量 SVG 图表：折线 / 柱状，无依赖 */
(function (global) {
  'use strict';

  const CH = {};
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function niceTicks(min, max, count) {
    if (min === max) { min -= 1; max += 1; }
    const span = max - min;
    const step0 = span / Math.max(1, count);
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const norm = step0 / mag;
    let step;
    if (norm <= 1) step = 1; else if (norm <= 2) step = 2; else if (norm <= 2.5) step = 2.5;
    else if (norm <= 5) step = 5; else step = 10;
    step *= mag;
    const lo = Math.floor(min / step) * step;
    const hi = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step * 0.001; v += step) ticks.push(Number(v.toFixed(6)));
    return { ticks, lo, hi };
  }

  function setup(el, height) {
    const w = Math.max(280, el.clientWidth || 320);
    const pad = { l: 46, r: 14, t: 18, b: 28 };
    const iw = w - pad.l - pad.r;
    const ih = height - pad.t - pad.b;
    return { w, h: height, pad, iw, ih };
  }

  CH.line = function (el, opt) {
    const { w, h, pad, iw, ih } = setup(el, opt.height || 200);
    const series = (opt.series || []).filter((s) => s.points && s.points.length);
    if (!series.length) { el.innerHTML = '<div class="chart-empty">暂无数据</div>'; return; }

    const xs = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort();
    const xIndex = new Map(xs.map((x, i) => [x, i]));
    const allY = series.flatMap((s) => s.points.map((p) => p.y)).filter((v) => v != null && !Number.isNaN(v));
    if (!allY.length) { el.innerHTML = '<div class="chart-empty">暂无数据</div>'; return; }

    const min = Math.min(...allY);
    const max = Math.max(...allY);
    const t = niceTicks(opt.zeroBase ? Math.min(0, min) : min, max, 4);
    const yScale = (v) => {
      if (opt.yInvert) return pad.t + ((v - t.lo) / (t.hi - t.lo)) * ih;
      return pad.t + ih - ((v - t.lo) / (t.hi - t.lo)) * ih;
    };
    const xScale = (x) => (xs.length === 1 ? pad.l + iw / 2 : pad.l + (xIndex.get(x) / (xs.length - 1)) * iw);
    const yFmt = opt.yFmt || ((v) => String(Math.round(v)));

    let svg = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" class="chart">`;
    t.ticks.forEach((v) => {
      const y = yScale(v);
      if (y < pad.t - 1 || y > h - pad.b + 1) return;
      svg += `<line x1="${pad.l}" y1="${y}" x2="${w - pad.r}" y2="${y}" class="grid"/>`;
      svg += `<text x="${pad.l - 8}" y="${y + 4}" class="axis y" text-anchor="end">${esc(yFmt(v))}</text>`;
    });

    const maxLabels = Math.max(2, Math.floor(iw / 58));
    const stepL = Math.max(1, Math.ceil(xs.length / maxLabels));
    xs.forEach((x, i) => {
      if (i % stepL !== 0 && i !== xs.length - 1) return;
      const px = xScale(x);
      svg += `<text x="${px}" y="${h - pad.b + 16}" class="axis" text-anchor="middle">${esc(opt.xFmt ? opt.xFmt(x) : x)}</text>`;
    });

    series.forEach((s, si) => {
      const pts = s.points.filter((p) => p.y != null).map((p) => [xScale(p.x), yScale(p.y), p]);
      if (!pts.length) return;
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      if (opt.area && si === 0) {
        const area = `${d} L${pts[pts.length - 1][0].toFixed(1)},${pad.t + ih} L${pts[0][0].toFixed(1)},${pad.t + ih} Z`;
        svg += `<path d="${area}" fill="${s.color}" opacity="0.12"/>`;
      }
      svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
      pts.forEach((p) => {
        svg += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="${s.color}"><title>${esc(p[2].label || `${p[2].x}: ${yFmt(p[2].y)}`)}</title></circle>`;
      });
    });
    svg += '</svg>';
    el.innerHTML = svg;
  };

  CH.bars = function (el, opt) {
    const { w, h, pad, iw, ih } = setup(el, opt.height || 180);
    const data = (opt.data || []).filter((d) => d);
    if (!data.length) { el.innerHTML = '<div class="chart-empty">暂无数据</div>'; return; }
    const vals = data.map((d) => d.value || 0);
    const t = niceTicks(0, Math.max(...vals, 1), 4);
    const yScale = (v) => pad.t + ih - ((v - t.lo) / (t.hi - t.lo)) * ih;
    const bw = iw / data.length;
    const barW = Math.min(28, bw * 0.62);
    const yFmt = opt.yFmt || ((v) => String(Math.round(v)));

    let svg = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" class="chart">`;
    t.ticks.forEach((v) => {
      const y = yScale(v);
      if (y < pad.t - 1 || y > h - pad.b + 1) return;
      svg += `<line x1="${pad.l}" y1="${y}" x2="${w - pad.r}" y2="${y}" class="grid"/>`;
      svg += `<text x="${pad.l - 8}" y="${y + 4}" class="axis" text-anchor="end">${esc(yFmt(v))}</text>`;
    });
    const stepL = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(iw / 46))));
    data.forEach((d, i) => {
      const cx = pad.l + bw * (i + 0.5);
      const y = yScale(d.value || 0);
      const hgt = Math.max(1, pad.t + ih - y);
      const color = d.color || opt.color || '#4ade80';
      svg += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${hgt.toFixed(1)}" rx="4" fill="${color}" opacity="${d.dim ? 0.35 : 0.9}"><title>${esc(d.label + '：' + (d.title || yFmt(d.value)))}</title></rect>`;
      if (i % stepL === 0 || i === data.length - 1) {
        svg += `<text x="${cx}" y="${h - pad.b + 16}" class="axis" text-anchor="middle">${esc(d.label)}</text>`;
      }
    });
    svg += '</svg>';
    el.innerHTML = svg;
  };

  global.CFCharts = CH;
})(typeof window !== 'undefined' ? window : globalThis);