/* 轻量 SVG 图表：折线 / 柱状，无依赖，支持悬停与触摸提示 */
(function (global) {
  'use strict';

  const CH = {};
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cssColor = (name, fallback) => {
    try {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
    } catch (e) {
      return fallback;
    }
  };

  function niceTicks(min, max, count, minStep = 0) {
    if (min === max) { min -= 1; max += 1; }
    const span = max - min;
    const step0 = span / Math.max(1, count);
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const norm = step0 / mag;
    let step;
    if (norm <= 1) step = 1; else if (norm <= 2) step = 2; else if (norm <= 2.5) step = 2.5;
    else if (norm <= 5) step = 5; else step = 10;
    step = Math.max(step * mag, minStep);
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

  function getTip(el) {
    let tip = el.querySelector('.chart-tip');
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'chart-tip';
      tip.hidden = true;
      el.appendChild(tip);
    }
    return tip;
  }

  function showTip(el, clientX, clientY, model) {
    if (!model) return;
    const tip = getTip(el);
    tip.replaceChildren();

    const title = document.createElement('div');
    title.className = 'chart-tip-title';
    title.textContent = model.title || '';
    tip.appendChild(title);

    (model.lines || []).filter(Boolean).forEach((line) => {
      const row = document.createElement('div');
      row.className = 'chart-tip-row';
      if (typeof line === 'object') {
        if (line.color) {
          const dot = document.createElement('i');
          dot.className = 'chart-tip-dot';
          dot.style.background = line.color;
          row.appendChild(dot);
        }
        const text = document.createElement('span');
        text.textContent = line.text || '';
        row.appendChild(text);
      } else {
        row.textContent = String(line);
      }
      tip.appendChild(row);
    });

    tip.hidden = false;
    const box = el.getBoundingClientRect();
    const tw = tip.offsetWidth || 140;
    const th = tip.offsetHeight || 60;
    let x = clientX - box.left + 12;
    let y = clientY - box.top - th - 10;
    if (x + tw > box.width - 6) x = clientX - box.left - tw - 12;
    x = Math.max(6, Math.min(x, box.width - tw - 6));
    if (y < 4) y = clientY - box.top + 14;
    y = Math.max(4, Math.min(y, box.height - th - 4));
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }

  function hideTip(el) {
    const tip = el.querySelector('.chart-tip');
    if (tip) tip.hidden = true;
  }

  function bindChartPointer(el, svg, findIndex, renderAt) {
    if (el._chartAC) el._chartAC.abort();
    const ac = new AbortController();
    el._chartAC = ac;
    let pinned = false;

    const eventPoint = (ev) => {
      const rect = svg.getBoundingClientRect();
      return {
        x: ((ev.clientX - rect.left) / Math.max(1, rect.width)) * svg.viewBox.baseVal.width,
        y: ((ev.clientY - rect.top) / Math.max(1, rect.height)) * svg.viewBox.baseVal.height,
        clientX: ev.clientX,
        clientY: ev.clientY,
      };
    };

    const update = (ev) => {
      const p = eventPoint(ev);
      const i = findIndex(p.x, p.y);
      if (i == null || i < 0) return;
      renderAt(i, ev.clientX, ev.clientY);
    };

    svg.addEventListener('pointermove', (ev) => {
      if (ev.pointerType !== 'mouse' && ev.buttons === 0) return;
      update(ev);
    }, { signal: ac.signal });

    svg.addEventListener('pointerdown', (ev) => {
      pinned = true;
      try { svg.setPointerCapture(ev.pointerId); } catch (_) {}
      update(ev);
    }, { signal: ac.signal });

    svg.addEventListener('pointerup', (ev) => {
      if (ev.pointerType === 'mouse') pinned = false;
      update(ev);
    }, { signal: ac.signal });

    svg.addEventListener('pointerleave', () => {
      if (!pinned) {
        hideTip(el);
        renderAt(null);
      }
    }, { signal: ac.signal });

    window.addEventListener('pointerdown', (ev) => {
      if (!el.contains(ev.target)) {
        pinned = false;
        hideTip(el);
        renderAt(null);
      }
    }, { signal: ac.signal });

    window.addEventListener('scroll', () => {
      pinned = false;
      hideTip(el);
      renderAt(null);
    }, { signal: ac.signal, capture: true, passive: true });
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
    const t = niceTicks(opt.zeroBase ? Math.min(0, min) : min, max, 4, opt.integerY ? 1 : 0);
    const yScale = (v) => {
      if (opt.yInvert) return pad.t + ((v - t.lo) / (t.hi - t.lo)) * ih;
      return pad.t + ih - ((v - t.lo) / (t.hi - t.lo)) * ih;
    };
    const xScale = (x) => (xs.length === 1 ? pad.l + iw / 2 : pad.l + (xIndex.get(x) / (xs.length - 1)) * iw);
    const yFmt = opt.yFmt || ((v) => String(Math.round(v)));
    const xTipFmt = opt.xTipFmt || ((x) => x);

    const byX = xs.map(() => []);
    let svg = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" class="chart chart-interactive">`;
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

    series.forEach((s) => {
      const pts = s.points.filter((p) => p.y != null).map((p) => [xScale(p.x), yScale(p.y), p]);
      if (!pts.length) return;
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      if (opt.area) {
        const area = `${d} L${pts[pts.length - 1][0].toFixed(1)},${pad.t + ih} L${pts[0][0].toFixed(1)},${pad.t + ih} Z`;
        svg += `<path d="${area}" fill="${s.color}" opacity="0.12"/>`;
      }
      svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
      pts.forEach(([px, py, p]) => {
        const xi = xIndex.get(p.x);
        byX[xi].push({ color: s.color, px, py, p, name: s.name });
        svg += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3" fill="${s.color}" class="line-dot"></circle>`;
      });
    });

    svg += `<g class="chart-overlay" hidden>
      <line class="chart-guide" y1="${pad.t}" y2="${pad.t + ih}"></line>
      <g class="chart-overlay-dots"></g>
    </g>`;
    svg += '</svg>';
    el.innerHTML = svg;

    const svgEl = el.querySelector('svg');
    const overlay = svgEl.querySelector('.chart-overlay');
    const guide = svgEl.querySelector('.chart-guide');
    const dots = svgEl.querySelector('.chart-overlay-dots');

    const findIndex = (x) => {
      if (xs.length === 1) return 0;
      const ratio = (x - pad.l) / iw;
      return Math.max(0, Math.min(xs.length - 1, Math.round(ratio * (xs.length - 1))));
    };

    const renderAt = (i, clientX, clientY) => {
      if (i == null || !byX[i]?.length) {
        overlay.hidden = true;
        dots.replaceChildren();
        hideTip(el);
        return;
      }
      const x = xs[i];
      const px = xScale(x);
      guide.setAttribute('x1', px);
      guide.setAttribute('x2', px);
      dots.innerHTML = byX[i].map((q) =>
        `<circle cx="${q.px.toFixed(1)}" cy="${q.py.toFixed(1)}" r="5.2" fill="${q.color}" stroke="${cssColor('--chart-dot-stroke', '#000000')}" stroke-width="2"></circle>`
      ).join('');
      overlay.hidden = false;

      const lines = [];
      byX[i].forEach((q) => {
        const rawLines = Array.isArray(q.p.tipLines) && q.p.tipLines.length
          ? q.p.tipLines
          : [q.p.label || `${q.p.x}: ${yFmt(q.p.y)}`];
        rawLines.forEach((text, idx) => {
          lines.push({ color: idx === 0 ? q.color : undefined, text: q.name && byX[i].length > 1 && idx === 0 ? `${q.name}：${text}` : text });
        });
      });
      showTip(el, clientX, clientY, { title: xTipFmt(x), lines });
    };

    bindChartPointer(el, svgEl, findIndex, renderAt);
  };

  CH.bars = function (el, opt) {
    const { w, h, pad, iw, ih } = setup(el, opt.height || 180);
    const data = (opt.data || []).filter(Boolean);
    if (!data.length) { el.innerHTML = '<div class="chart-empty">暂无数据</div>'; return; }
    const valueOf = (d) => Array.isArray(d.segments)
      ? d.segments.reduce((sum, s) => sum + (Number(s.value) || 0), 0)
      : (d.value || 0);
    const vals = data.map(valueOf);
    const t = niceTicks(0, Math.max(...vals, 1), 4, opt.integerY ? 1 : 0);
    const yScale = (v) => pad.t + ih - ((v - t.lo) / (t.hi - t.lo)) * ih;
    const bw = iw / data.length;
    const barW = Math.min(28, bw * 0.62);
    const yFmt = opt.yFmt || ((v) => String(Math.round(v)));

    let svg = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" class="chart chart-interactive">`;
    t.ticks.forEach((v) => {
      const y = yScale(v);
      if (y < pad.t - 1 || y > h - pad.b + 1) return;
      svg += `<line x1="${pad.l}" y1="${y}" x2="${w - pad.r}" y2="${y}" class="grid"/>`;
      svg += `<text x="${pad.l - 8}" y="${y + 4}" class="axis" text-anchor="end">${esc(yFmt(v))}</text>`;
    });
    const stepL = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(iw / 46))));
    data.forEach((d, i) => {
      const cx = pad.l + bw * (i + 0.5);
      const x = (cx - barW / 2).toFixed(1);
      if (Array.isArray(d.segments)) {
        let acc = 0;
        d.segments.forEach((seg) => {
          const value = Number(seg.value) || 0;
          if (value <= 0) return;
          const yTop = yScale(acc + value);
          const yBottom = yScale(acc);
          const hgt = Math.max(1, yBottom - yTop);
          svg += `<rect class="bar-shape" data-i="${i}" x="${x}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${hgt.toFixed(1)}" rx="2" fill="${seg.color || opt.color || cssColor('--chart-green', '#30d158')}" opacity="${d.dim ? 0.35 : 0.9}"></rect>`;
          acc += value;
        });
      } else {
        const y = yScale(d.value || 0);
        const hgt = Math.max(1, pad.t + ih - y);
        const color = d.color || opt.color || cssColor('--chart-green', '#30d158');
        svg += `<rect class="bar-shape" data-i="${i}" x="${x}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${hgt.toFixed(1)}" rx="4" fill="${color}" opacity="${d.dim ? 0.35 : 0.9}"></rect>`;
      }
      svg += `<rect class="chart-hit" data-i="${i}" x="${(pad.l + bw * i).toFixed(1)}" y="${pad.t}" width="${bw.toFixed(1)}" height="${ih}" rx="6"></rect>`;
      if (i % stepL === 0 || i === data.length - 1) {
        svg += `<text x="${cx}" y="${h - pad.b + 16}" class="axis" text-anchor="middle">${esc(d.label)}</text>`;
      }
    });
    svg += '</svg>';
    el.innerHTML = svg;

    const svgEl = el.querySelector('svg');
    const shapes = Array.from(svgEl.querySelectorAll('.bar-shape'));
    const findIndex = (x) => {
      const i = Math.floor((x - pad.l) / bw);
      return i >= 0 && i < data.length ? i : null;
    };
    const renderAt = (i, clientX, clientY) => {
      shapes.forEach((node, idx) => node.classList.toggle('active', idx === i));
      if (i == null || !data[i]) {
        hideTip(el);
        return;
      }
      const d = data[i];
      showTip(el, clientX, clientY, {
        title: d.tipTitle || d.label,
        lines: d.tipLines || [d.tip || d.title || yFmt(d.value)],
      });
    };
    bindChartPointer(el, svgEl, findIndex, renderAt);
  };

  CH.combo = function (el, opt) {
    const base = setup(el, opt.height || 210);
    const pad = { ...base.pad, l: 44, r: 50 };
    const iw = base.w - pad.l - pad.r;
    const ih = base.h - pad.t - pad.b;
    const w = base.w;
    const h = base.h;
    const xs = opt.xs || [];
    if (!xs.length) { el.innerHTML = '<div class="chart-empty">暂无数据</div>'; return; }

    const barValues = (opt.bars?.values || []).map((v) => Number(v) || 0);
    const lineValues = (opt.line?.values || []).map((v) => (v == null || Number.isNaN(Number(v)) ? null : Number(v)));
    const leftTicks = niceTicks(0, Math.max(...barValues, 1), 4);
    const validLine = lineValues.filter((v) => v != null);
    const rightTicks = validLine.length
      ? niceTicks(Math.min(...validLine), Math.max(...validLine), 4)
      : { ticks: [], lo: 0, hi: 1 };

    const yLeft = (v) => pad.t + ih - ((v - leftTicks.lo) / (leftTicks.hi - leftTicks.lo)) * ih;
    const yRight = (v) => {
      const ratio = (v - rightTicks.lo) / (rightTicks.hi - rightTicks.lo);
      return opt.line?.invert ? pad.t + ratio * ih : pad.t + ih - ratio * ih;
    };
    const xScale = (x, i) => (xs.length === 1 ? pad.l + iw / 2 : pad.l + (i / (xs.length - 1)) * iw);
    const leftFmt = opt.bars?.yFmt || ((v) => String(Math.round(v)));
    const rightFmt = opt.line?.yFmt || ((v) => String(Math.round(v)));
    const bw = iw / xs.length;
    const barW = Math.min(22, bw * 0.48);

    let svg = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" class="chart chart-interactive">`;
    leftTicks.ticks.forEach((v) => {
      const y = yLeft(v);
      if (y < pad.t - 1 || y > h - pad.b + 1) return;
      svg += `<line x1="${pad.l}" y1="${y}" x2="${w - pad.r}" y2="${y}" class="grid"/>`;
      svg += `<text x="${pad.l - 7}" y="${y + 4}" class="axis" text-anchor="end">${esc(leftFmt(v))}</text>`;
    });
    rightTicks.ticks.forEach((v) => {
      const y = yRight(v);
      if (y < pad.t - 1 || y > h - pad.b + 1) return;
      svg += `<text x="${w - pad.r + 7}" y="${y + 4}" class="axis combo-right-axis" text-anchor="start">${esc(rightFmt(v))}</text>`;
    });

    const maxLabels = Math.max(2, Math.floor(iw / 54));
    const stepL = Math.max(1, Math.ceil(xs.length / maxLabels));
    xs.forEach((x, i) => {
      if (i % stepL !== 0 && i !== xs.length - 1) return;
      svg += `<text x="${xScale(x, i)}" y="${h - pad.b + 16}" class="axis" text-anchor="middle">${esc(opt.xFmt ? opt.xFmt(x, i) : x)}</text>`;
    });

    const barColor = opt.bars?.color || cssColor('--chart-bar', 'rgba(10,132,255,.38)');
    xs.forEach((x, i) => {
      const value = barValues[i] || 0;
      const cx = xScale(x, i);
      const y = yLeft(value);
      const height = Math.max(1, pad.t + ih - y);
      svg += `<rect class="combo-bar bar-shape" data-i="${i}" x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${height.toFixed(1)}" rx="4" fill="${barColor}"></rect>`;
      svg += `<rect class="chart-hit" data-i="${i}" x="${(pad.l + bw * i).toFixed(1)}" y="${pad.t}" width="${bw.toFixed(1)}" height="${ih}"></rect>`;
    });

    if (opt.line && validLine.length) {
      let d = '';
      let drawing = false;
      xs.forEach((x, i) => {
        const v = lineValues[i];
        if (v == null) { drawing = false; return; }
        const px = xScale(x, i);
        const py = yRight(v);
        d += `${drawing ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)} `;
        drawing = true;
      });
      svg += `<path d="${d}" fill="none" stroke="${opt.line.color || cssColor('--chart-green', '#30d158')}" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>`;
      xs.forEach((x, i) => {
        if (lineValues[i] == null) return;
        svg += `<circle class="line-dot" cx="${xScale(x, i).toFixed(1)}" cy="${yRight(lineValues[i]).toFixed(1)}" r="3.1" fill="${opt.line.color || cssColor('--chart-green', '#30d158')}"></circle>`;
      });
    }

    svg += `<g class="chart-overlay" hidden>
      <line class="chart-guide" y1="${pad.t}" y2="${pad.t + ih}"></line>
      <circle class="combo-active-dot" r="5.4" fill="${opt.line?.color || cssColor('--chart-green', '#30d158')}" stroke="${cssColor('--chart-dot-stroke', '#000000')}" stroke-width="2"></circle>
    </g>`;
    svg += '</svg>';
    el.innerHTML = svg;

    const svgEl = el.querySelector('svg');
    const bars = Array.from(svgEl.querySelectorAll('.combo-bar'));
    const overlay = svgEl.querySelector('.chart-overlay');
    const guide = svgEl.querySelector('.chart-guide');
    const dot = svgEl.querySelector('.combo-active-dot');

    const findIndex = (x) => {
      const i = xs.length === 1 ? 0 : Math.round(((x - pad.l) / iw) * (xs.length - 1));
      return i >= 0 && i < xs.length ? i : null;
    };

    const renderAt = (i, clientX, clientY) => {
      bars.forEach((node, idx) => node.classList.toggle('active', idx === i));
      if (i == null) {
        overlay.hidden = true;
        hideTip(el);
        return;
      }
      const px = xScale(xs[i], i);
      guide.setAttribute('x1', px);
      guide.setAttribute('x2', px);
      if (lineValues[i] != null) {
        dot.setAttribute('cx', px);
        dot.setAttribute('cy', yRight(lineValues[i]));
        dot.style.display = '';
      } else {
        dot.style.display = 'none';
      }
      overlay.hidden = false;
      const model = opt.tipModel ? opt.tipModel(i) : { title: xs[i], lines: [] };
      showTip(el, clientX, clientY, model);
    };

    bindChartPointer(el, svgEl, findIndex, renderAt);
  };

  global.CFCharts = CH;
})(typeof window !== 'undefined' ? window : globalThis);
