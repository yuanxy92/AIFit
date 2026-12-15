/* AIFit — 界面与状态管理 */
(function () {
  // APK（WebView 里 assets 通过 https://appassets.androidplatform.net 提供）没有本地转发服务，AI 与 GitHub 都直连
  const APK_MODE = location.host === 'appassets.androidplatform.net';
  'use strict';
  const CF = window.CF;
  const AI = window.CFAI;
  const Charts = window.CFCharts;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const STORAGE_KEY = 'crossfit.app.data.v1';

  const DEFAULT_SETTINGS = {
    phase: '训练记录',
    weeklyGoal: 4,
    targetWeight: '',
    raceDate: '',
    parseMode: 'api',
    sync: {
      owner: '', repo: '', branch: 'main', path: 'data/workouts',
      token: '', useProxy: true, autoPull: true, autoPush: true,
      lastPullAt: '', lastPushAt: '', lastSha: '',
    },
    ai: { preset: 'deepseek', base: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: '', useProxy: true },
  };

  const state = {
    entries: [],
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    tab: 'log',
    period: 28,
    draft: null,
    draftImages: [],
    editingId: null,
    aiBusy: false,
    tombs: {},
    appliedFixes: [],
    daySha: {},
    dayHash: {},
    idxHash: {},
    entryHash: {},
    idxCanon: {},
    idxSha: {},
    syncBusy: false,
  };

  // ---------- 存储 ----------
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (raw) {
      try {
        const data = JSON.parse(raw);
        state.entries = (data.entries || []).map(normalizeEntry);
        state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
        const rawAi = (data.settings || {}).ai || {};
        if (rawAi.text || rawAi.vision) {
          const legacy = (rawAi.text && rawAi.text.apiKey ? rawAi.text : rawAi.vision) || rawAi.text || {};
          state.settings.ai = Object.assign({}, DEFAULT_SETTINGS.ai, {
            preset: legacy.preset || 'custom',
            base: legacy.base || '',
            model: legacy.model || '',
            apiKey: legacy.apiKey || '',
            useProxy: legacy.useProxy !== false,
          });
        } else {
          state.settings.ai = Object.assign({}, DEFAULT_SETTINGS.ai, rawAi);
        }
        // 老配置里的 deepseek-chat 换成本账号可用的多模态模型
        if (state.settings.ai.preset === 'deepseek' && (!state.settings.ai.model || state.settings.ai.model === 'deepseek-chat')) {
          state.settings.ai.model = 'deepseek-flash';
          state.settings.ai.canVision = true;
          setTimeout(save, 0);
        }
        state.settings.sync = Object.assign({}, DEFAULT_SETTINGS.sync, (data.settings || {}).sync || {});
        state.tombs = data.tombstones || {};
        state.daySha = data.daySha || {};
        state.dayHash = data.dayHash || {};
        state.idxHash = data.idxHash || {};
        state.entryHash = data.entryHash || {};
        state.idxCanon = data.idxCanon || {};
        state.idxSha = data.idxSha || {};
        state.appliedFixes = Array.isArray(data.appliedFixes) ? data.appliedFixes : [];
        // 旧版本存的是 app-sync.json 单文件路径，切到按天目录
        if (/\.json$/i.test(state.settings.sync.path || '')) {
          state.settings.sync.path = String(state.settings.sync.path).replace(/\/?[^/]+\.json$/i, '') || 'data/workouts';
        }
        if (applyDataFixes()) save();
        return;
      } catch (e) { console.warn('本地数据损坏，尝试重新载入种子数据', e); }
    }
    const seed = window.__SEED__;
    if (seed && seed.entries) {
      state.entries = seed.entries.map(normalizeEntry);
      state.appliedFixes = [];
      applyDataFixes();
      save();
      toast(`已导入历史记录 ${state.entries.length} 天`);
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        settings: state.settings,
        entries: state.entries,
        tombstones: state.tombs,
        appliedFixes: state.appliedFixes,
        daySha: state.daySha,
        dayHash: state.dayHash,
        idxHash: state.idxHash,
        entryHash: state.entryHash,
        idxCanon: state.idxCanon,
        idxSha: state.idxSha,
      }));
    } catch (e) {
      toast('保存失败：浏览器存储空间可能不足');
      console.error(e);
    }
  }

  function normalizeEntry(e) {
    const out = {
      id: e.id || `e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: e.date,
      strength: (e.strength || []).map((s) => ({
        exercise: s.exercise,
        group: s.group || (CF.detectExercise(s.exercise) || {}).g || '其他',
        perSide: !!s.perSide,
        items: (s.items || []).map((i) => ({
          weight: Number(i.weight) || 0,
          reps: Number(i.reps) || 0,
          sets: Number(i.sets) || 0,
          note: i.note || '',
        })),
        note: s.note || '',
      })),
      cardio: (e.cardio || []).map((c) => ({
        kind: c.kind || '其他有氧',
        distanceKm: c.distanceKm != null ? Number(c.distanceKm) : null,
        sec: c.sec != null ? Number(c.sec) : null,
        paceSec: c.paceSec != null ? Number(c.paceSec) : null,
        hrAvg: c.hrAvg != null ? Number(c.hrAvg) : null,
        hrMax: c.hrMax != null ? Number(c.hrMax) : null,
        kcal: c.kcal != null ? Number(c.kcal) : null,
        note: c.note || '',
      })),
      body: Object.assign({}, e.body || {}),
      notes: Array.isArray(e.notes) ? e.notes.slice(0, 12) : [],
      images: (Array.isArray(e.images) ? e.images : []).map((x) => (
        typeof x === 'string' ? { path: x, name: x.split('/').pop() || x } : x
      )),
      source: e.source || '',
      editedAt: e.editedAt || '',
    };
    if (e._doc) out._doc = e._doc;
    return out;
  }

  // 已确认的历史数据修正：只在本机执行一次，并随保存后的推送同步到 GitHub。
  function applyDataFixes() {
    let changed = false;
    const fixId = '2026-12-14-drop-duplicate-outdoor-run';
    if (state.appliedFixes.includes(fixId)) return false;

    for (const entry of state.entries) {
      if (entry.date !== '2026-12-14' || !Array.isArray(entry.cardio)) continue;
      const before = entry.cardio.length;
      entry.cardio = entry.cardio.filter((c) => {
        const duplicateOutdoorRun = String(c.kind || '').includes('户外跑')
          && Number(c.distanceKm) === 5
          && Number(c.paceSec) === 480;
        return !duplicateOutdoorRun;
      });
      if (entry.cardio.length !== before) {
        entry.editedAt = new Date().toISOString();
        changed = true;
      }
    }

    state.appliedFixes.push(fixId);
    return true;
  }

  // ---------- 图片存储（IndexedDB） ----------
  const imgDB = {
    db: null,
    open() {
      return new Promise((resolve, reject) => {
        if (this.db) return resolve(this.db);
        const req = indexedDB.open('crossfit-images', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('images', { keyPath: 'id' });
        req.onsuccess = () => { this.db = req.result; resolve(this.db); };
        req.onerror = () => reject(req.error);
      });
    },
    async put(id, blob, name) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('images', 'readwrite');
        tx.objectStore('images').put({ id, blob, name, createdAt: Date.now() });
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    },
    async del(id) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('images', 'readwrite');
        tx.objectStore('images').delete(id);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    },
    async get(id) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('images', 'readonly');
        const req = tx.objectStore('images').get(id);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
  };

  // ---------- 通用 UI ----------
  let toastTimer = null;
  function toast(msg) {
    const box = $('#toast');
    box.textContent = msg;
    box.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('show'), 2600);
  }

  let confirmResolver = null;
  function onConfirmKey(ev) {
    if (ev.key === 'Escape') closeConfirm(false);
    if (ev.key === 'Enter') closeConfirm(true);
  }
  function closeConfirm(result) {
    const mask = $('#confirmMask');
    if (!mask || mask.hidden) return;
    mask.hidden = true;
    document.removeEventListener('keydown', onConfirmKey);
    const resolver = confirmResolver;
    confirmResolver = null;
    if (resolver) resolver(result);
  }
  function askConfirm({ title = '确认操作', message = '', okText = '确认', danger = true } = {}) {
    return new Promise((resolve) => {
      if (confirmResolver) closeConfirm(false);
      confirmResolver = resolve;
      $('#confirmTitle').textContent = title;
      $('#confirmMessage').textContent = message;
      const ok = $('#confirmOk');
      ok.textContent = okText;
      ok.className = danger ? 'btn danger' : 'btn primary';
      $('#confirmMask').hidden = false;
      document.addEventListener('keydown', onConfirmKey);
      setTimeout(() => ok.focus(), 0);
    });
  }
  $('#confirmCancel').onclick = () => closeConfirm(false);
  $('#confirmOk').onclick = () => closeConfirm(true);
  $('#confirmMask').addEventListener('click', (ev) => {
    if (ev.target === $('#confirmMask')) closeConfirm(false);
  });

  const mmss = (sec) => {
    if (sec == null || sec === '') return '';
    const s = Math.round(Number(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  function parseMmss(v) {
    if (v == null || v === '') return null;
    const str = String(v).trim();
    if (/^\d+(\.\d+)?$/.test(str)) return Math.round(Number(str) * 60); // 纯数字按分钟
    const m = str.match(/^(\d+):(\d{1,2})$/);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    const h = str.match(/^(\d+):(\d{1,2}):(\d{1,2})$/);
    if (h) return Number(h[1]) * 3600 + Number(h[2]) * 60 + Number(h[3]);
    return null;
  }

  function emptyDraft(date) {
    return { date: date || CF.todayISO(), strength: [], cardio: [], body: {}, notes: [] };
  }

  function renderShotStrip() {
    const box = $('#shotStrip');
    if (!box) return;
    box.innerHTML = state.draftImages.map((img) => `
      <div class="shot" data-id="${img.id}">
        <img src="${img.dataUrl}" alt="${esc(img.name || '训练截图')}" title="点击放大" />
        <button type="button" class="shot-x" data-id="${img.id}" title="移除">×</button>
      </div>`).join('');
    box.querySelectorAll('.shot img').forEach((el) => {
      el.onclick = () => openLightbox(el.src);
    });
    box.querySelectorAll('.shot-x').forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        const id = b.dataset.id;
        state.draftImages = state.draftImages.filter((i) => i.id !== id);
        imgDB.del(id).catch(() => {});
        renderShotStrip();
      };
    });
  }

  function renderDraft() {
    const d = state.draft;
    const box = $('#parsePreview');
    if (!d) { box.innerHTML = ''; renderShotStrip(); return; }
    renderShotStrip();
    const hasAny = d.strength.length || d.cardio.length || Object.keys(d.body).length;
    if (!hasAny && !state.draftImages.length) {
      box.innerHTML = '<div class="hint">写一段训练描述或选择截图，再点“AI 解析文字和截图”；结果会在这里逐项核对。</div>';
      return;
    }
    let html = '<div class="draft">';
    if (d.strength.length) {
      html += '<div class="draft-sec"><div class="draft-title">力量训练</div>';
      d.strength.forEach((s, si) => {
        html += `<div class="drow"><input class="ex-input" data-si="${si}" value="${esc(s.exercise)}" list="exList" /><div class="drow-sets">`;
        s.items.forEach((it, ii) => {
          html += `<span class="set-group">
            <input type="number" step="0.5" min="0" data-si="${si}" data-ii="${ii}" data-f="weight" value="${it.weight}" title="重量 kg（自重填 0）" />
            <span class="x">kg ×</span>
            <input type="number" min="1" data-si="${si}" data-ii="${ii}" data-f="reps" value="${it.reps}" title="次数" />
            <span class="x">次 ×</span>
            <input type="number" min="1" data-si="${si}" data-ii="${ii}" data-f="sets" value="${it.sets}" title="组数" />
            <span class="x">组</span>
          </span>`;
        });
        html += `</div><button class="icon-btn" data-act="del-strength" data-si="${si}" title="删除">✕</button></div>`;
      });
      html += '<button class="mini-btn" data-act="add-strength">+ 加动作</button></div>';
    }
    if (d.cardio.length) {
      html += '<div class="draft-sec"><div class="draft-title">有氧训练</div>';
      d.cardio.forEach((c, ci) => {
        html += `<div class="drow cardio-row">
          <select data-act="cardio-kind" data-ci="${ci}">${CF.CARDIO.map((k) => `<option value="${k.k}" ${c.kind === k.k ? 'selected' : ''}>${k.k}</option>`).join('')}</select>
          <span class="set-group">
            <input type="number" step="0.01" data-ci="${ci}" data-f="distanceKm" value="${c.distanceKm == null ? '' : c.distanceKm}" placeholder="km" title="距离 km" />
            <span class="x">km</span>
            <input data-ci="${ci}" data-f="sec" value="${c.sec ? mmss(c.sec) : ''}" placeholder="分:秒" title="时长（mm:ss 或分钟数）" />
            <input type="number" data-ci="${ci}" data-f="hrAvg" value="${c.hrAvg == null ? '' : c.hrAvg}" placeholder="心率" title="平均心率" />
          </span>
          <button class="icon-btn" data-act="del-cardio" data-ci="${ci}" title="删除">✕</button></div>`;
      });
      html += '<button class="mini-btn" data-act="add-cardio">+ 加有氧</button></div>';
    }
    if (Object.keys(d.body).length) {
      html += `<div class="draft-sec"><div class="draft-title">身体数据</div><div class="body-row">
        <label>体重 <input type="number" step="0.1" data-f="weight" data-b="1" value="${d.body.weight || ''}" /></label>
        <label>体脂 <input type="number" step="0.1" data-f="bodyfat" data-b="1" value="${d.body.bodyfat || ''}" /></label>
        <label>腰围 <input type="number" step="0.1" data-f="waist" data-b="1" value="${d.body.waist || ''}" /></label>
      </div></div>`;
    }
    const clean = d.strength.length || d.cardio.length || Object.keys(d.body).length;
    if (!clean) html += '<div class="hint">点上方“AI 解析文字和截图”生成结构化记录；也可以直接保存截图和备注，或手动填写。</div>';
    html += '</div>';
    box.innerHTML = html;
  }

  // ---------- 首页 ----------
  function renderHero() {
    const today = CF.todayISO();
    const week = CF.rangeStats(state.entries, CF.weekStart(today), today);
    const last7 = CF.rangeStats(state.entries, CF.addDays(today, -6), today);
    const streak = CF.streak(state.entries);
    const cards = [
      { label: '本周训练', value: `${week.sessions}`, unit: '次', sub: `目标 ${state.settings.weeklyGoal} 次` },
      { label: '本周力量容量', value: CF.fmtTonnage(week.tonnage), unit: '', sub: `${week.sets} 组` },
      { label: '近 7 天有氧', value: `${Math.round(last7.cardioSec / 60)}`, unit: '分钟', sub: `${CF.round(last7.cardioKm, 1)} km` },
      { label: streak.current ? '连续训练' : '连续休息', value: `${streak.current || streak.restDays}`, unit: '天', sub: streak.current ? '注意安排休息' : '回归先做适应课' },
    ];
    $('#heroCards').innerHTML = cards.map((c) => `
      <div class="hero-card">
        <div class="hero-label">${c.label}</div>
        <div class="hero-value">${c.value}<span class="unit">${c.unit}</span></div>
        <div class="hero-sub">${c.sub}</div>
      </div>`).join('');
  }

  function summaryChips(e) {
    const st = CF.entryStats(e);
    const chips = [];
    if (st.hasStrength) chips.push(`<span class="chip strength">力量 ${e.strength.length} 个动作 · ${CF.fmtTonnage(st.tonnage)}</span>`);
    if (st.hasCardio) {
      const parts = e.cardio.map((c) => `${c.kind}${c.distanceKm ? ` ${c.distanceKm}km` : ''}${c.sec ? ` ${Math.round(c.sec / 60)}′` : ''}`).join(' / ');
      chips.push(`<span class="chip cardio">有氧 ${parts}</span>`);
    }
    if (st.hasBody) {
      const b = e.body;
      const seg = [];
      if (b.weight) seg.push(`${b.weight}kg`);
      if (b.bodyfat) seg.push(`体脂 ${b.bodyfat}%`);
      if (seg.length) chips.push(`<span class="chip body">${seg.join(' · ')}</span>`);
    }
    if (e.images && e.images.length) chips.push(`<span class="chip ghost">${e.images.length} 图</span>`);
    return chips.join('');
  }

  function renderEntryList() {
    const list = [...state.entries].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 40);
    if (!list.length) { $('#entryList').innerHTML = '<div class="hint">还没有记录。</div>'; return; }
    $('#entryList').innerHTML = list.map((e) => `
      <details class="entry" data-id="${e.id}">
        <summary>
          <span class="entry-date">${e.date.slice(5)} <em>周${CF.weekdayCn(e.date)}</em></span>
          <span class="entry-chips">${summaryChips(e)}</span>
        </summary>
        <div class="entry-body">${entryDetailHtml(e)}</div>
        <div class="entry-actions">
          <button class="mini-btn" data-act="edit-entry" data-id="${e.id}">编辑</button>
          <button class="mini-btn danger" data-act="del-entry" data-id="${e.id}">删除</button>
        </div>
      </details>`).join('');
  }

  function entryDetailHtml(e) {
    let html = '';
    if (e.strength.length) {
      html += '<table class="mini-table"><thead><tr><th>动作</th><th>组次</th><th>容量</th></tr></thead><tbody>';
      e.strength.forEach((s) => {
        const ton = s.items.reduce((a, i) => a + i.weight * i.reps * i.sets, 0);
        const txt = s.items.map((i) => (i.weight ? `${i.weight}×${i.reps}×${i.sets}` : `${i.reps}×${i.sets}`)).join('，');
        html += `<tr><td>${esc(s.exercise)}</td><td>${txt}</td><td>${ton ? Math.round(ton) + ' kg' : '—'}</td></tr>`;
      });
      html += '</tbody></table>';
    }
    if (e.cardio.length) {
      html += '<table class="mini-table"><thead><tr><th>项目</th><th>距离</th><th>时长</th><th>心率</th></tr></thead><tbody>';
      e.cardio.forEach((c) => {
        html += `<tr><td>${esc(c.kind)}</td><td>${c.distanceKm ? c.distanceKm + ' km' : '—'}</td><td>${c.sec ? CF.fmtDurCn(c.sec) : '—'}</td><td>${c.hrAvg ? c.hrAvg + ' bpm' : '—'}</td></tr>`;
      });
      html += '</tbody></table>';
    }
    if (e.body && Object.keys(e.body).length) {
      const b = e.body;
      const parts = [];
      if (b.weight) parts.push(`体重 ${b.weight} kg`);
      if (b.bodyfat) parts.push(`体脂 ${b.bodyfat}%`);
      if (b.skeletal) parts.push(`骨骼肌 ${b.skeletal} kg`);
      if (b.waist) parts.push(`腰围 ${b.waist} cm`);
      html += `<div class="note-line">${parts.join(' · ')}</div>`;
    }
    if (e.notes.length) html += e.notes.map((n) => `<div class="note-line">${esc(n)}</div>`).join('');
    if (e.images && e.images.length) html += `<div class="thumbs small" data-images="${e.id}"></div>`;
    return html;
  }

  const imageUrlCache = new Map();
  const imageInflight = new Map();
  let lastAIInputText = null;

  function imageCacheKey(img) {
    return img.id || img.path || img.name || '';
  }

  async function resolveImageUrl(img) {
    const key = imageCacheKey(img);
    if (!key) return null;
    if (imageUrlCache.has(key)) return imageUrlCache.get(key);

    let blob = null;
    if (img.id) {
      const rec = await imgDB.get(img.id);
      blob = rec && rec.blob;
    }

    if (!blob && img.path && syncReadable()) {
      let job = imageInflight.get(img.path);
      if (!job) {
        job = CFSync.imageGet(syncCfg(), img.path)
          .then(async (got) => {
            const cacheId = img.id || `remote:${img.path}`;
            try { await imgDB.put(cacheId, got.blob, img.name || img.path.split('/').pop()); } catch (_) {}
            return got.blob;
          })
          .finally(() => imageInflight.delete(img.path));
        imageInflight.set(img.path, job);
      }
      try { blob = await job; } catch (_) { blob = null; }
    }

    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    imageUrlCache.set(key, url);
    return url;
  }

  async function hydrateImages(root) {
    const boxes = $$('[data-images]', root);
    for (const box of boxes) {
      if (box.dataset.hydrated === '1') continue;
      const entry = state.entries.find((e) => e.id === box.dataset.images);
      if (!entry || !entry.images.length) continue;
      box.dataset.hydrated = '1';
      for (const img of entry.images) {
        const div = document.createElement('div');
        div.className = 'thumb';
        const label = img.name || (img.path || '截图');
        div.innerHTML = `<img alt="${esc(label)}" title="点击放大" />`;
        box.appendChild(div);
        try {
          const url = await resolveImageUrl(img);
          const el = div.querySelector('img');
          if (url && el) {
            el.src = url;
            el.onclick = (ev) => { ev.stopPropagation(); openLightbox(url); };
          } else {
            div.classList.add('missing');
          }
        } catch (_) {
          div.classList.add('missing');
        }
      }
    }
  }

  function openLightbox(src) {
    const mask = $('#lightbox');
    const img = $('#lightboxImg');
    if (!mask || !img || !src) return;
    img.src = src;
    mask.hidden = false;
  }

  function closeLightbox() {
    const mask = $('#lightbox');
    const img = $('#lightboxImg');
    if (!mask) return;
    mask.hidden = true;
    if (img) img.src = '';
  }

  // ---------- 统计 ----------
  function periodRange() {
    const today = CF.todayISO();
    if (state.period === 'all') {
      const first = state.entries.reduce((a, e) => (!a || e.date < a ? e.date : a), '');
      return { from: first || CF.addDays(today, -27), to: today };
    }
    return { from: CF.addDays(today, -(state.period - 1)), to: today };
  }

  function renderStats() {
    const { from, to } = periodRange();
    const agg = CF.rangeStats(state.entries, from, to);
    const prevAgg = CF.rangeStats(state.entries, CF.addDays(from, -agg.days), CF.addDays(from, -1));
    const body = CF.bodySeries(state.entries.filter((e) => e.date >= from && e.date <= to));
    const bodyAll = CF.bodySeries(state.entries);
    const weightNow = bodyAll.length ? bodyAll[bodyAll.length - 1].weight : null;
    const weightDelta = body.length >= 2 ? body[body.length - 1].weight - body[0].weight : null;

    const kpis = [
      { k: '训练次数', v: agg.sessions, sub: `力量 ${agg.strengthSessions} · 有氧 ${agg.cardioSessions}`, delta: agg.sessions - prevAgg.sessions },
      { k: '力量容量', v: CF.fmtTonnage(agg.tonnage), sub: `${agg.sets} 组 / ${agg.reps} 次`, delta: prevAgg.tonnage ? Math.round(((agg.tonnage - prevAgg.tonnage) / prevAgg.tonnage) * 100) : null, pct: true },
      { k: '有氧时长', v: `${Math.round(agg.cardioSec / 60)} 分`, sub: `${CF.round(agg.cardioKm, 1)} km`, delta: prevAgg.cardioSec ? Math.round(((agg.cardioSec - prevAgg.cardioSec) / prevAgg.cardioSec) * 100) : null, pct: true },
      { k: '体重', v: weightNow ? `${weightNow} kg` : '—', sub: weightDelta == null ? '记录不足' : `区间 ${weightDelta > 0 ? '+' : ''}${weightDelta.toFixed(1)} kg` },
    ];
    $('#kpiGrid').innerHTML = kpis.map((x) => `
      <div class="kpi">
        <div class="kpi-k">${x.k}</div>
        <div class="kpi-v">${x.v}</div>
        <div class="kpi-sub">${x.sub}${x.delta != null ? `<span class="delta ${x.delta >= 0 ? 'up' : 'down'}">${x.delta >= 0 ? '+' : ''}${x.delta}${x.pct ? '%' : ''}</span>` : ''}</div>
      </div>`).join('');

    const weeks = CF.weeklySeries(state.entries, state.period === 'all' ? 52 : Math.max(4, Math.ceil(state.period / 7)), to);
    Charts.bars($('#chartSessions'), {
      data: weeks.map((w) => ({ label: w.weekStart.slice(5), value: w.sessions, title: `${w.sessions} 次`, color: w.sessions >= Number(state.settings.weeklyGoal) ? '#4ade80' : '#64748b' })),
      height: 170, yFmt: (v) => String(Math.round(v)),
    });
    Charts.bars($('#chartTonnage'), {
      data: weeks.map((w) => ({ label: w.weekStart.slice(5), value: CF.round(w.tonnage / 1000, 1), title: `${CF.fmtTonnage(w.tonnage)}`, color: '#60a5fa' })),
      height: 170, yFmt: (v) => `${v}t`,
    });

    // 动作 e1RM
    const exList = CF.allExercises(state.entries).slice(0, 14);
    const sel = $('#exSelect');
    if (!exList.length) {
      sel.innerHTML = '';
      $('#chartEx').innerHTML = '<div class="chart-empty">还没有力量记录</div>';
    } else {
      const cur = sel.value && exList.some((e) => e.exercise === sel.value) ? sel.value : exList[0].exercise;
      sel.innerHTML = exList.map((e) => `<option value="${esc(e.exercise)}" ${e.exercise === cur ? 'selected' : ''}>${esc(e.exercise)}（${e.sessions} 次）</option>`).join('');
      const series = CF.exerciseSeries(state.entries, cur);
      const weighted = series.some((p) => p.e1rm > 0);
      Charts.line($('#chartEx'), {
        height: 210,
        area: true,
        series: [{ name: cur, color: '#f472b6', points: series.map((p) => ({ x: p.date, y: weighted ? Math.round(p.e1rm) : p.repsTotal, label: `${p.date} ${weighted ? Math.round(p.e1rm) + ' kg（估算 1RM）' : '总量 ' + p.repsTotal + ' 次'}` })) }],
        yFmt: (v) => `${Math.round(v)}`,
        xFmt: (x) => x.slice(5),
      });
      $('#chartEx').insertAdjacentHTML('beforeend', `<div class="chart-note">${weighted ? '估算 1RM（Epley 公式；自重动作按体重＋负重折算），只用于看趋势，不等于实际极限。' : '自重动作按每次训练的完成次数合计显示。'}</div>`);
    }

    // 跑步
    const runs = CF.runSeries(state.entries).filter((r) => r.date >= from && r.date <= to);
    if (runs.length) {
      Charts.line($('#chartPace'), {
        height: 180,
        yInvert: true,
        series: [{ name: '配速', color: '#34d399', points: runs.map((r) => ({ x: r.date, y: Math.round(r.pace), label: `${r.date} ${CF.fmtPace(r.pace)} ${r.km}km` })) }],
        yFmt: (v) => CF.fmtPace(v).replace('/km', ''),
        xFmt: (x) => x.slice(5),
      });
      const hrPts = runs.filter((r) => r.hr);
      if (hrPts.length) {
        Charts.line($('#chartHr'), {
          height: 160,
          series: [{ name: '心率', color: '#fb923c', points: hrPts.map((r) => ({ x: r.date, y: r.hr, label: `${r.date} 平均 ${r.hr} bpm` })) }],
          yFmt: (v) => `${Math.round(v)}`,
          xFmt: (x) => x.slice(5),
        });
      } else $('#chartHr').innerHTML = '<div class="chart-empty">暂无心率数据</div>';
    } else {
      $('#chartPace').innerHTML = '<div class="chart-empty">区间内没有跑步记录</div>';
      $('#chartHr').innerHTML = '';
    }

    // 体重
    const weightSeries = bodyAll.filter((p) => p.date >= from);
    if (weightSeries.length >= 2) {
      Charts.line($('#chartWeight'), {
        height: 180,
        area: true,
        series: [{ name: '体重', color: '#a78bfa', points: weightSeries.map((p) => ({ x: p.date, y: p.weight, label: `${p.date} ${p.weight} kg` })) }],
        yFmt: (v) => `${round1(v)}`,
        xFmt: (x) => x.slice(5),
      });
    } else {
      $('#chartWeight').innerHTML = '<div class="chart-empty">体重记录少于 2 次，先在记录里补一条体重</div>';
    }

    // PR 表
    const prs = CF.prList(state.entries).filter((p) => p.sessions >= 2);
    $('#prTable').innerHTML = prs.length ? `
      <table class="mini-table"><thead><tr><th>动作</th><th>最好单组</th><th>估算 1RM</th><th>日期</th><th>次数</th></tr></thead><tbody>
      ${prs.map((p) => `<tr><td>${esc(p.exercise)}</td><td>${p.bestWeight ? `${p.bestWeight} kg × ${p.bestReps}` : `${p.bestReps} 次`}</td><td>${p.e1rm || '—'}${p.e1rm ? ' kg' : ''}</td><td class="dim">${p.bestDate || '—'}</td><td class="dim">${p.sessions}</td></tr>`).join('')}
      </tbody></table>` : '<div class="hint">力量记录还不够。</div>';

    // 有氧分布
    const kinds = Object.entries(agg.kinds).sort((a, b) => b[1].sec - a[1].sec);
    $('#cardioTable').innerHTML = kinds.length ? `
      <table class="mini-table"><thead><tr><th>项目</th><th>次数</th><th>总时长</th><th>总距离</th></tr></thead><tbody>
      ${kinds.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.count}</td><td>${Math.round(v.sec / 60)} 分</td><td>${v.km ? CF.round(v.km, 1) + ' km' : '—'}</td></tr>`).join('')}
      </tbody></table>` : '<div class="hint">区间内没有有氧记录。</div>';
  }

  const round1 = (v) => (Number.isInteger(v) ? String(v) : Number(v).toFixed(1));

  // ---------- 建议 ----------
  function renderAdvice() {
    const list = CF.insights(state.entries, state.settings);
    const icon = { warn: '⚠️', good: '✅', info: '📌' };
    $('#insightList').innerHTML = list.length ? list.map((i) => `
      <div class="insight ${i.level}">
        <div class="insight-head">${icon[i.level] || '•'} ${esc(i.title)}</div>
        <div class="insight-body">${esc(i.detail)}</div>
      </div>`).join('') : '<div class="hint">记录还比较少，先补几条训练再来。</div>';
  }

  async function runAI() {
    if (state.aiBusy) return;
    const cfg = aiCfg();
    if (!cfg.apiKey && !/localhost|127\.0\.0\.1/.test(cfg.base || '')) {
      toast('先在设置里填模型的 API Key');
      switchTab('settings');
      return;
    }
    state.aiBusy = true;
    $('#aiStatus').textContent = '分析中…';
    $('#btnAI').disabled = true;
    try {
      const ctx = CF.buildAIContext(state.entries, state.settings, state.period === 'all' ? 92 : Math.max(28, state.period));
      const q = $('#aiQuestion').value.trim();
      const out = await AI.analyze(cfg, ctx, q);
      $('#aiOutput').innerHTML = renderMarkdownLite(out);
      $('#aiStatus').textContent = '';
    } catch (e) {
      $('#aiStatus').textContent = '';
      $('#aiOutput').innerHTML = `<div class="error">调用失败：${esc(e.message)}</div>
        <div class="hint">常见原因：Key 无效、模型名不对、服务端未开启跨域（可在设置里打开“通过本地代理转发”）。</div>`;
    } finally {
      state.aiBusy = false;
      $('#btnAI').disabled = false;
    }
  }

  function renderMarkdownLite(md) {
    const lines = String(md || '').split(/\n/);
    let out = '';
    let inList = false;
    lines.forEach((raw) => {
      const line = raw.trim();
      if (!line) { if (inList) { out += '</ul>'; inList = false; } return; }
      if (/^#{1,4}\s/.test(line)) {
        if (inList) { out += '</ul>'; inList = false; }
        out += `<h4>${esc(line.replace(/^#{1,4}\s*/, ''))}</h4>`;
      } else if (/^[-*•]\s|^\d+[.、]\s/.test(line)) {
        if (!inList) { out += '<ul>'; inList = true; }
        out += `<li>${inline(line.replace(/^([-*•]|\d+[.、])\s*/, ''))}</li>`;
      } else {
        if (inList) { out += '</ul>'; inList = false; }
        out += `<p>${inline(line)}</p>`;
      }
    });
    if (inList) out += '</ul>';
    return out;
  }
  function inline(t) {
    return esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>');
  }

  // ---------- 设置 ----------
  function aiCfg() {
    const cfg = state.settings.ai || {};
    const preset = AI.presets[cfg.preset] || {};
    return {
      base: cfg.base,
      model: cfg.model,
      apiKey: cfg.apiKey,
      preset: cfg.preset,
      canVision: cfg.preset === 'custom' ? true : preset.canVision !== false,
      useProxy: cfg.useProxy !== false,
      proxyBase: (!APK_MODE && location.protocol.startsWith('http')) ? location.origin : '',
    };
  }

  function renderSettings() {
    const s = state.settings;
    const y = s.sync || {};
    $('#syncOwner').value = y.owner || '';
    $('#syncRepo').value = y.repo || '';
    $('#syncBranch').value = y.branch || 'main';
    $('#syncPath').value = y.path || '';
    $('#syncToken').value = y.token || '';
    $('#syncProxy').checked = y.useProxy !== false;
    $('#syncAutoPull').checked = y.autoPull !== false;
    $('#syncAutoPush').checked = y.autoPush !== false;
    if (y.owner && y.repo && y.token) {
      const bits = [];
      if (y.lastPullAt) bits.push(`上次拉取 ${y.lastPullAt.slice(5, 16).replace('T', ' ')}`);
      if (y.lastPushAt) bits.push(`上次提交 ${y.lastPushAt.slice(5, 16).replace('T', ' ')}${y.lastSha ? ` (${y.lastSha})` : ''}`);
      $('#syncStatus').textContent = bits.join(' · ');
      $('#syncBadge').textContent = '已配置';
    } else {
      $('#syncStatus').textContent = '';
      $('#syncBadge').textContent = '未配置';
    }
    const c = s.ai || {};
    const p = AI.presets[c.preset] || {};
    $('#aiPreset').innerHTML = Object.entries(AI.presets).map(([k, v]) => `<option value="${k}" ${c.preset === k ? 'selected' : ''}>${v.label}</option>`).join('');
    $('#aiBase').value = c.base || '';
    $('#aiModel').value = c.model || '';
    $('#aiKey').value = c.apiKey || '';
    $('#aiProxy').checked = c.useProxy !== false;
    $('#aiHint').textContent = p.hint || '';
    $('#aiCap').textContent = !c.model ? '未配置' : (c.preset === 'custom' || p.canVision !== false ? '支持读图' : '仅文本');
    $('#dataStats').textContent = `${state.entries.length} 天记录 · ${state.entries.reduce((a, e) => a + e.strength.length, 0)} 个力量动作 · ${state.entries.reduce((a, e) => a + e.cardio.length, 0)} 条有氧`;
  }

  function persistSettings() {
    const prevSync = state.settings.sync || {};
    state.settings.sync = {
      ...prevSync,
      owner: $('#syncOwner').value.trim(),
      repo: $('#syncRepo').value.trim(),
      branch: $('#syncBranch').value.trim() || 'main',
      path: $('#syncPath').value.trim(),
      token: $('#syncToken').value.trim(),
      useProxy: $('#syncProxy').checked,
      autoPull: $('#syncAutoPull').checked,
      autoPush: $('#syncAutoPush').checked,
    };
    state.settings.ai = {
      preset: $('#aiPreset').value,
      base: $('#aiBase').value.trim(),
      model: $('#aiModel').value.trim(),
      apiKey: $('#aiKey').value.trim(),
      useProxy: $('#aiProxy').checked,
    };
    save();
  }

  // ---------- 导航 ----------
  function switchTab(tab) {
    state.tab = tab;
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));
    if (tab === 'log') { renderHero(); renderEntryList(); hydrateImages($('#view-log')); }
    if (tab === 'stats') renderStats();
    if (tab === 'advice') renderAdvice();
    if (tab === 'settings') renderSettings();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- 交互 ----------
  function bind() {
    $$('.tab').forEach((b) => b.onclick = () => switchTab(b.dataset.tab));

    $('#entryDate').value = CF.todayISO();
    $('#btnToday').onclick = () => { $('#entryDate').value = CF.todayISO(); };

    $('#fileInput').onchange = async (ev) => {
      const files = Array.from(ev.target.files || []);
      let added = 0;
      for (const f of files) {
        if (!f.type.startsWith('image/')) continue;
        const duplicate = state.draftImages.some((img) => img.name === f.name && img.size === f.size && img.lastModified === f.lastModified);
        if (duplicate) continue;
        const dataUrl = await downscaleImage(f);
        const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await imgDB.put(id, dataUrl.blob, f.name);
        state.draftImages.push({ id, name: f.name, size: f.size, lastModified: f.lastModified, dataUrl: dataUrl.url });
        added += 1;
      }
      state.draft = state.draft || emptyDraft($('#entryDate').value);
      renderDraft();
      ev.target.value = '';
      if (added) {
        $('#aiParseStatus').textContent = `已加入 ${added} 张截图，补充文字后点 AI 解析`;
        toast(`已加入 ${added} 张截图`);
      }
    };

    $('#btnAIParse').onclick = runAIParse;

    $('#btnSave').onclick = saveEntry;
    $('#btnClear').onclick = () => {
      state.draft = emptyDraft($('#entryDate').value);
      state.draftImages = [];
      state.editingId = null;
      lastAIInputText = null;
      $('#entryText').value = '';
      $('#aiParseStatus').textContent = '';
      renderDraft();
    };

    // 草稿编辑（事件委托）
    $('#parsePreview').addEventListener('input', (ev) => {
      const t = ev.target;
      const d = state.draft;
      if (!d) return;
      if (t.dataset.b === '1') {
        const v = t.value === '' ? null : Number(t.value);
        if (v == null) delete d.body[t.dataset.f]; else d.body[t.dataset.f] = v;
        return;
      }
      if (t.dataset.si != null && t.dataset.f && t.dataset.ii != null) {
        const it = d.strength[Number(t.dataset.si)].items[Number(t.dataset.ii)];
        it[t.dataset.f] = Number(t.value) || 0;
        return;
      }
      if (t.classList.contains('ex-input')) {
        d.strength[Number(t.dataset.si)].exercise = t.value;
        d.strength[Number(t.dataset.si)].group = (CF.detectExercise(t.value) || {}).g || '其他';
        return;
      }
      if (t.dataset.ci != null && t.dataset.f) {
        const c = d.cardio[Number(t.dataset.ci)];
        const f = t.dataset.f;
        if (f === 'sec') c.sec = parseMmss(t.value);
        else if (f === 'kind') c.kind = t.value;
        else c[f] = t.value === '' ? null : Number(t.value);
        if (c.distanceKm && c.sec) c.paceSec = Math.round(c.sec / c.distanceKm);
      }
    });
    $('#parsePreview').addEventListener('change', (ev) => {
      if (ev.target.dataset.act === 'cardio-kind') {
        state.draft.cardio[Number(ev.target.dataset.ci)].kind = ev.target.value;
      }
    });
    $('#parsePreview').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      const d = state.draft;
      if (act === 'del-strength') d.strength.splice(Number(b.dataset.si), 1);
      if (act === 'del-cardio') d.cardio.splice(Number(b.dataset.ci), 1);
      if (act === 'add-strength') d.strength.push({ exercise: '平板卧推', group: '胸', items: [{ weight: 60, reps: 8, sets: 4 }], note: '' });
      if (act === 'add-cardio') d.cardio.push({ kind: '跑步机', distanceKm: null, sec: null, paceSec: null, hrAvg: null, hrMax: null, kcal: null, note: '' });
      if (act === 'del-image') state.draftImages.splice(Number(b.dataset.i), 1);
      renderDraft();
    });

    // 记录列表操作
    $('#entryList').addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-act]');
      if (!b) return;
      const id = b.dataset.id;
      const entry = state.entries.find((e) => e.id === id);
      if (!entry) return;
      if (b.dataset.act === 'del-entry') {
        const parts = [];
        if ((entry.strength || []).length) parts.push(`${entry.strength.length} 个力量动作`);
        if ((entry.cardio || []).length) parts.push(`${entry.cardio.length} 项有氧`);
        if ((entry.notes || []).length) parts.push(`${entry.notes.length} 条备注`);
        if ((entry.images || []).length) parts.push(`${entry.images.length} 张截图`);
        const detail = parts.length ? `包含${parts.join('、')}。` : '';
        const ok = await askConfirm({
          title: `删除 ${entry.date} 的记录？`,
          message: `${detail}删除后不能在本机恢复；若已开启 GitHub 同步，下次提交会同步删除对应日期文件。`,
          okText: '确认删除',
        });
        if (!ok) return;

        for (const img of entry.images || []) {
          const key = imageCacheKey(img);
          const cachedUrl = key && imageUrlCache.get(key);
          if (cachedUrl) {
            URL.revokeObjectURL(cachedUrl);
            imageUrlCache.delete(key);
          }
          try { await imgDB.del(img.id || `remote:${img.path}`); } catch (_) { /* 缓存清理失败不阻塞删除 */ }
        }
        state.entries = state.entries.filter((e) => e.id !== id);
        state.tombs[entry.date] = new Date().toISOString();
        if (state.editingId === id) {
          state.editingId = null;
          state.draft = emptyDraft($('#entryDate').value);
          state.draftImages = [];
          $('#entryText').value = '';
          renderDraft();
        }
        save();
        schedulePush();
        renderEntryList();
        renderHero();
        toast('已删除');
      }
      if (b.dataset.act === 'edit-entry') {
        state.draft = JSON.parse(JSON.stringify(entry));
        state.editingId = id;
        state.draftImages = [];
        lastAIInputText = null;
        $('#entryDate').value = entry.date;
        $('#entryText').value = (entry.notes || []).join('\n');
        $('#aiParseStatus').textContent = '';
        renderDraft();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        toast('已载入到上方编辑区');
      }
    });

    // 统计
    $$('#periodChips .chip-btn').forEach((b) => b.onclick = () => {
      state.period = b.dataset.period === 'all' ? 'all' : Number(b.dataset.period);
      $$('#periodChips .chip-btn').forEach((x) => x.classList.toggle('active', x === b));
      renderStats();
    });
    $('#exSelect').onchange = () => renderStats();

    // 建议
    $('#btnAI').onclick = runAI;
    $('#lightbox').onclick = closeLightbox;

    // 设置
    $('#aiPreset').onchange = () => {
      const p = AI.presets[$('#aiPreset').value] || {};
      $('#aiBase').value = p.base || '';
      $('#aiModel').value = p.model || '';
      $('#aiHint').textContent = p.hint || '';
      persistSettings();
      renderSettings();
    };
    ['aiBase', 'aiModel', 'aiKey', 'aiProxy'].forEach((id) => { $(`#${id}`).onchange = persistSettings; });


    ['syncOwner', 'syncRepo', 'syncBranch', 'syncPath', 'syncToken', 'syncProxy', 'syncAutoPull', 'syncAutoPush'].forEach((id) => { $(`#${id}`).onchange = persistSettings; });

    $('#btnSyncTest').onclick = async () => {
      persistSettings();
      const y = state.settings.sync || {};
      if (!y.owner || !y.repo) { syncStatus('先填仓库 owner 和仓库名', 'bad'); return; }
      syncStatus('连接中…');
      try {
        const r = await CFSync.test(syncCfg());
        syncStatus(`${r.fullName}${r.private ? '（私有）' : '（公开）'} · 默认分支 ${r.defaultBranch} · ${r.canPush ? '有写权限' : '只读，检查 Token 权限'}`, r.canPush ? 'good' : 'bad');
      } catch (e) { syncStatus(`连接失败：${e.message}`, 'bad'); }
    };
    $('#btnSyncPull').onclick = () => { persistSettings(); doPull(false); };
    $('#btnSyncPush').onclick = () => { persistSettings(); doPush(false); };

    $('#btnTestAi').onclick = async () => {
      persistSettings();
      const out = $('#testAiOut');
      const cfg = aiCfg();
      if (!cfg.model) { out.textContent = '先填模型名'; return; }
      out.textContent = '测试中…';
      try {
        const r = await AI.test(cfg);
        out.textContent = `连接正常：${r}`;
      } catch (e) { out.textContent = `失败：${e.message}`; }
    };

    $('#btnExportConfig').onclick = () => {
      const cfg = { version: 1, ai: state.settings.ai, sync: state.settings.sync };
      download(new Blob([JSON.stringify(cfg, null, 1)], { type: 'application/json' }), `aifit-config-${CF.todayISO()}.json`);
      toast('配置已导出，文件里含 Key 和 Token，注意保管');
    };
    $('#btnImportConfig').onchange = async (ev) => {
      const f = ev.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (data.ai) state.settings.ai = Object.assign({}, state.settings.ai, data.ai);
        if (data.sync) state.settings.sync = Object.assign({}, state.settings.sync, data.sync);
        save();
        renderSettings();
        toast('配置已恢复');
      } catch (e) {
        toast(`导入失败：${e.message}`);
      }
      ev.target.value = '';
    };
    $('#btnExportJson').onclick = () => {
      const blob = new Blob([JSON.stringify({ version: 1, settings: state.settings, entries: state.entries }, null, 1)], { type: 'application/json' });
      download(blob, `crossfit-backup-${CF.todayISO()}.json`);
    };
    $('#btnExportMd').onclick = () => {
      const md = CF.exportMarkdown(state.entries);
      download(new Blob([md], { type: 'text/markdown' }), `training-log-${CF.todayISO()}.md`);
    };
    $('#btnExportCsv').onclick = () => {
      const rows = [['date', 'type', 'name', 'weight', 'reps', 'sets', 'tonnage', 'distance_km', 'duration_sec', 'hr_avg', 'hr_max', 'kcal', 'body_weight', 'bodyfat']];
      state.entries.forEach((e) => {
        (e.strength || []).forEach((s) => s.items.forEach((i) => rows.push([e.date, 'strength', s.exercise, i.weight, i.reps, i.sets, i.weight * i.reps * i.sets, '', '', '', '', '', '', ''])));
        (e.cardio || []).forEach((c) => rows.push([e.date, 'cardio', c.kind, '', '', '', '', c.distanceKm || '', c.sec || '', c.hrAvg || '', c.hrMax || '', c.kcal || '', '', '']));
        if (e.body && Object.keys(e.body).length) rows.push([e.date, 'body', 'body', '', '', '', '', '', '', '', '', '', e.body.weight || '', e.body.bodyfat || '']);
      });
      const csv = rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\n');
      download(new Blob(['\ufeff' + csv], { type: 'text/csv' }), `training-data-${CF.todayISO()}.csv`);
    };
    $('#btnImport').onchange = async (ev) => {
      const f = ev.target.files[0];
      if (!f) return;
      try {
        const text = await f.text();
        const data = JSON.parse(text);
        if (!Array.isArray(data.entries)) throw new Error('文件里没有 entries');
        const ok = await askConfirm({
          title: '导入备份并覆盖当前数据？',
          message: `文件中包含 ${data.entries.length} 天记录，当前本机记录会被替换。建议先导出一份当前备份。`,
          okText: '覆盖导入',
        });
        if (!ok) return;
        state.entries = data.entries.map(normalizeEntry);
        if (data.settings) state.settings = Object.assign(state.settings, data.settings);
        save();
        renderSettings(); renderHero(); renderEntryList();
        toast('导入完成');
      } catch (e) { toast(`导入失败：${e.message}`); }
      ev.target.value = '';
    };
    $('#btnReset').onclick = async () => {
      const ok = await askConfirm({
        title: '清空全部本地记录？',
        message: '会删除本机所有训练日记录；如已配置 GitHub 同步，远端文件不会立即被批量删除。建议先导出 JSON 备份。',
        okText: '全部清空',
      });
      if (!ok) return;
      state.entries = [];
      save();
      renderHero(); renderEntryList(); renderSettings();
      toast('已清空');
    };
    $('#btnReseed').onclick = async () => {
      if (!window.__SEED__) { toast('没有内置种子数据'); return; }
      const ok = await askConfirm({
        title: '重新导入内置历史记录？',
        message: '会用 TRAINING_LOG.md 的解析结果覆盖当前本机数据，建议先导出 JSON 备份。',
        okText: '覆盖导入',
      });
      if (!ok) return;
      state.entries = window.__SEED__.entries.map(normalizeEntry);
      save();
      renderHero(); renderEntryList(); renderSettings();
      toast('已重新导入历史记录');
    };
  }

  async function runAIParse() {
    if (state.aiBusy) return;
    const text = ($('#entryText').value || '').trim();
    if (!state.draftImages.length && !text) {
      toast('先写一段训练描述，或选择截图');
      return;
    }

    const cfg = aiCfg();
    const ready = !!cfg.model && (!!cfg.apiKey || /localhost|127\.0\.0\.1/.test(cfg.base || ''));
    if (!ready) {
      toast('先到设置里配好模型和 Key');
      switchTab('settings');
      return;
    }
    if (state.draftImages.length && cfg.canVision === false) {
      toast('当前模型不支持图片，请换成多模态模型');
      switchTab('settings');
      return;
    }

    const hasStructured = state.draft && (
      state.draft.strength.length || state.draft.cardio.length || Object.keys(state.draft.body || {}).length
    );
    if (hasStructured) {
      const ok = await askConfirm({
        title: '重新解析并替换草稿？',
        message: '当前草稿里已有解析结果，继续会替换力量、有氧和身体数据；已选截图不会删除。',
        okText: '重新解析',
      });
      if (!ok) return;
    }

    const btn = $('#btnAIParse');
    const oldText = btn ? btn.textContent : '';
    state.aiBusy = true;
    if (btn) { btn.disabled = true; btn.textContent = 'AI 解析中…'; }
    $('#aiParseStatus').className = 'status';
    $('#aiParseStatus').textContent = state.draftImages.length
      ? '正在结合文字和截图解析，推理模型可能需要几十秒…'
      : '正在整理文字记录…';

    try {
      const json = await AI.extractTraining(cfg, {
        text,
        images: state.draftImages.map((i) => i.dataUrl),
      });
      if (json.empty) throw new Error('没有识别到训练数据，请补充距离、组次或截图');
      const parsed = draftFromAI(json, $('#entryDate').value);
      state.draft = parsed;
      $('#entryDate').value = parsed.date;
      lastAIInputText = text;
      renderDraft();
      $('#aiParseStatus').className = 'status good';
      $('#aiParseStatus').textContent = '解析完成，请核对数字后保存';
      toast('AI 解析完成');
    } catch (e) {
      $('#aiParseStatus').className = 'status bad';
      $('#aiParseStatus').textContent = `解析失败：${e.message}`;
      toast(`解析失败：${e.message}`);
    } finally {
      state.aiBusy = false;
      if (btn) { btn.disabled = false; btn.textContent = oldText; }
    }
  }

  function draftFromAI(json, fallbackDate) {
    const parsed = emptyDraft(fallbackDate || $('#entryDate').value);
    if (json.date && /^\d{4}-\d{2}-\d{2}$/.test(json.date)) parsed.date = json.date;
    (json.strength || []).forEach((s) => {
      const ex = CF.detectExercise(s.exercise) || { n: s.exercise, g: '其他' };
      const items = (s.sets || [])
        .map((i) => ({
          weight: Number(i.weight) || 0,
          reps: Number(i.reps) || 0,
          sets: Number(i.sets) || 0,
          note: i.note || '',
        }))
        .filter((i) => i.reps > 0 && i.sets > 0);
      if (items.length) {
        parsed.strength.push({
          exercise: ex.n,
          group: ex.g,
          perSide: !!s.perSide,
          items,
          note: s.note || '',
        });
      } else if (s.exercise) {
        parsed.notes.push(`${s.exercise}：${s.note || '截图中未给重量/次数'}`);
      }
    });
    (json.cardio || []).forEach((c) => {
      if (!c.distanceKm && !c.sec && !c.hrAvg) return;
      parsed.cardio.push({
        kind: c.kind || '其他有氧',
        distanceKm: c.distanceKm != null ? Number(c.distanceKm) : null,
        sec: c.sec != null ? Number(c.sec) : null,
        paceSec: c.distanceKm && c.sec ? Math.round(c.sec / c.distanceKm) : null,
        hrAvg: c.hrAvg != null ? Number(c.hrAvg) : null,
        hrMax: c.hrMax != null ? Number(c.hrMax) : null,
        kcal: c.kcal != null ? Number(c.kcal) : null,
        note: c.note || '',
      });
    });
    const body = json.body || json.bodydata || {};
    ['weight', 'bodyfat', 'waist'].forEach((k) => {
      if (body[k] != null && Number.isFinite(Number(body[k]))) parsed.body[k] = Number(body[k]);
    });
    const aiNotes = Array.isArray(json.notes)
      ? json.notes
      : (json.note ? [json.note] : []);
    aiNotes.map((n) => String(n || '').trim()).filter(Boolean).slice(0, 12).forEach((n) => {
      parsed.notes.push(n.slice(0, 300));
    });
    return parsed;
  }

  function mergeDraft(base, add) {
    const out = base;
    (add.strength || []).forEach((s) => {
      const hit = out.strength.find((x) => x.exercise === s.exercise);
      if (hit) hit.items.push(...s.items);
      else out.strength.push(s);
    });
    (add.cardio || []).forEach((c) => {
      const hit = out.cardio.find((x) => x.kind === c.kind);
      if (hit) {
        ['distanceKm', 'sec', 'paceSec', 'hrAvg', 'hrMax', 'kcal'].forEach((k) => { if (hit[k] == null && c[k] != null) hit[k] = c[k]; });
      } else out.cardio.push(c);
    });
    Object.assign(out.body, add.body || {});
    (add.notes || []).forEach((n) => { if (out.notes.length < 12) out.notes.push(n); });
    return out;
  }

  function saveEntry() {
    const d = state.draft;
    if (!d) { toast('没有可保存的内容'); return; }
    const date = $('#entryDate').value || CF.todayISO();
    d.date = date;
    const typed = ($('#entryText').value || '').trim();
    const textConsumedByAI = lastAIInputText !== null && typed === lastAIInputText;
    if (typed && !textConsumedByAI && !(d.notes || []).includes(typed)) {
      d.notes = [...(d.notes || []), typed].slice(0, 12);
    }
    const hasContent = d.strength.length || d.cardio.length || Object.keys(d.body).length || state.draftImages.length || d.notes.length;
    if (!hasContent) { toast('内容还是空的'); return; }
    const images = state.draftImages.map((i) => ({ id: i.id, name: i.name }));

    let target = null;
    if (state.editingId) target = state.entries.find((e) => e.id === state.editingId);
    if (!target) target = state.entries.find((e) => e.date === date);

    if (target) {
      target.date = date;
      target.strength = mergeStrength(target.strength, d.strength);
      target.cardio = mergeCardio(target.cardio, d.cardio);
      target.body = Object.assign({}, target.body, d.body);
      target.notes = [...new Set([...(target.notes || []), ...(d.notes || [])])].slice(0, 12);
      target.images = [...(target.images || []), ...images];
      target.editedAt = new Date().toISOString();
    } else {
      state.entries.push(normalizeEntry({
        date, strength: d.strength, cardio: d.cardio, body: d.body, notes: d.notes, images,
        id: `e-${Date.now()}`, editedAt: new Date().toISOString(),
      }));
    }
    save();
    state.draft = emptyDraft(date);
    state.draftImages = [];
    state.editingId = null;
    lastAIInputText = null;
    $('#entryText').value = '';
    $('#aiParseStatus').textContent = '';
    renderDraft();
    renderHero();
    renderEntryList();
    hydrateImages($('#view-log'));
    toast(target ? '已合并到当日记录' : '已保存');
    schedulePush();
  }

  function mergeStrength(a, b) {
    const out = JSON.parse(JSON.stringify(a || []));
    (b || []).forEach((s) => {
      const hit = out.find((x) => x.exercise === s.exercise);
      if (hit) hit.items.push(...JSON.parse(JSON.stringify(s.items)));
      else out.push(JSON.parse(JSON.stringify(s)));
    });
    return out;
  }
  function mergeCardio(a, b) {
    const out = JSON.parse(JSON.stringify(a || []));
    (b || []).forEach((c) => {
      const hit = out.find((x) => x.kind === c.kind);
      if (hit) {
        ['distanceKm', 'sec', 'paceSec', 'hrAvg', 'hrMax', 'kcal'].forEach((k) => { if (hit[k] == null && c[k] != null) hit[k] = c[k]; });
      } else out.push(JSON.parse(JSON.stringify(c)));
    });
    return out;
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  async function downscaleImage(file) {
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = dataUrl;
    });
    const max = 1600;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    if (scale === 1 && file.size < 900 * 1024) return { url: dataUrl, blob: dataURLtoBlob(dataUrl) };
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL('image/jpeg', 0.86);
    return { url: out, blob: dataURLtoBlob(out) };
  }
  function dataURLtoBlob(dataUrl) {
    const [head, b64] = dataUrl.split(',');
    const mime = head.match(/:(.*?);/)[1];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  // ---------- GitHub 同步 ----------
  function syncCfg() { return state.settings.sync || {}; }

  function syncReadable() {
    const c = syncCfg();
    return !!(c.owner && c.repo && c.path && window.CFSync);
  }

  function syncReady() {
    return syncReadable() && !!syncCfg().token;
  }

  function syncStatus(text, kind) {
    const el = $('#syncStatus');
    if (!el) return;
    el.textContent = text || '';
    el.className = `status${kind ? ` ${kind}` : ''}`;
  }

  function setSyncBusyUI(busy, mode) {
    ['#btnSyncTest', '#btnSyncPull', '#btnSyncPush'].forEach((id) => {
      const el = $(id);
      if (el) el.disabled = !!busy;
    });
    const pull = $('#btnSyncPull');
    const push = $('#btnSyncPush');
    if (pull) pull.textContent = busy && mode === 'pull' ? '拉取中…' : '拉取';
    if (push) push.textContent = busy && mode === 'push' ? '提交中…' : '提交';
  }

  function applyMerged(merged) {
    state.entries = merged.entries.map(normalizeEntry);
    state.tombs = merged.tombstones || {};
    save();
    renderHero();
    renderEntryList();
    renderSettings();
    hydrateImages($('#view-log'));
  }

  function hashStr(text) {
    let h = 5381;
    for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return String(h >>> 0);
  }

  // 忽略时间戳/来源后的规范化 JSON，用于判断索引是否真的变了
  function canon(text) {
    try {
      const o = JSON.parse(text);
      if (o && typeof o === 'object') { delete o.generatedAt; delete o.source; }
      const sort = (v) => {
        if (Array.isArray(v)) return v.map(sort);
        if (v && typeof v === 'object') {
          return Object.keys(v).sort().reduce((acc, k) => { acc[k] = sort(v[k]); return acc; }, {});
        }
        return v;
      };
      return JSON.stringify(sort(o));
    } catch (e) { return text; }
  }

  // 条目内容指纹：不含 _doc，用于判断“这一天自上次同步后有没有被改过”
  function entryFp(e) {
    return hashStr(JSON.stringify({
      date: e.date,
      strength: (e.strength || []).map((x) => ({ exercise: x.exercise, group: x.group, perSide: !!x.perSide, items: x.items, note: x.note })),
      cardio: e.cardio || [],
      body: e.body || {},
      notes: e.notes || [],
      images: (e.images || []).map((x) => (typeof x === 'string' ? x : {
        id: x.id || '', path: x.path || '', name: x.name || '', sha: x.sha || '',
      })),
    }));
  }

  async function doPull(silent) {
    if (!syncReadable()) {
      if (!silent) { toast('先到设置里填好仓库和 Token'); switchTab('settings'); }
      return;
    }
    if (state.syncBusy) {
      if (!silent) toast('正在同步，请稍候');
      return;
    }
    state.syncBusy = true;
    if (!silent) {
      setSyncBusyUI(true, 'pull');
      syncStatus('正在连接 GitHub 并获取文件列表…');
    }
    try {
      const base = CFSync.dayBase(syncCfg());
      const tree = await CFSync.tree(syncCfg());
      const files = CFSync.dayMap(tree, base);
      const treeSha = {};
      tree.forEach((n) => { if (n.type === 'blob') treeSha[n.path] = n.sha; });
      const paths = Object.keys(files);
      const pending = paths.filter((p) => state.daySha[p] !== files[p]);
      const remoteEntries = [];

      for (let i = 0; i < pending.length; i += 1) {
        const path = pending[i];
        if (!silent) syncStatus(`正在读取变更记录 ${i + 1}/${pending.length}…`);
        const got = await CFSync.dayGet(syncCfg(), path);
        if (!got) continue;
        let doc = null;
        try { doc = JSON.parse(got.text); } catch (e) { continue; }
        if (!doc || !doc.date) continue;
        const entry = CFDay.docToEntry(doc);
        entry._doc = doc;
        remoteEntries.push(entry);
        state.entryHash[doc.date] = entryFp(entry);
        state.daySha[path] = got.sha;
        state.dayHash[path] = hashStr(got.text);
      }

      const merged = CFSync.merge(
        { entries: state.entries, tombstones: state.tombs },
        { entries: remoteEntries, tombstones: {} }
      );
      const d = CFSync.diff(state.entries, merged.entries);
      applyMerged(merged);

      // 远端索引也读一遍：内容一致就不再写，避免每次提交都改 generatedAt
      try {
        const monthsSet = Array.from(new Set(state.entries.map((e) => e.date.slice(0, 7)))).sort();
        const docs = state.entries.map((e) => CFDay.entryToDoc(e, e._doc));
        const { byMonth, months } = CFDay.buildIndexes(docs);
        const localTexts = {};
        monthsSet.forEach((m) => {
          localTexts[CFDay.monthPath(base, m)] = JSON.stringify({ schema: 1, month: m, days: byMonth[m] || [], totals: CFDay.aggregate(byMonth[m] || []) }, null, 1);
        });
        if (months.length) {
          localTexts[CFDay.rootPath(base)] = JSON.stringify({ schema: 1, generatedAt: new Date().toISOString(), source: 'app', months }, null, 1);
        }
        for (const p of Object.keys(localTexts)) {
          const remoteSha = treeSha[p];
          if (remoteSha && state.idxSha[p] === remoteSha && state.idxCanon[p]) continue;
          const got = await CFSync.dayGet(syncCfg(), p);
          if (!got) continue;
          state.idxSha[p] = got.sha;
          const remoteCanon = got.text ? canon(got.text) : null;
          const localCanon = canon(localTexts[p]);
          if (remoteCanon) state.idxCanon[p] = remoteCanon;
          if (remoteCanon && remoteCanon === localCanon) state.idxHash[p] = hashStr(localCanon);
        }
      } catch (e) { /* 索引读不到不影响拉取 */ }
      const c = syncCfg();
      c.lastPullAt = new Date().toISOString();
      save();

      const msg = paths.length
        ? (pending.length
          ? `增量读取 ${pending.length}/${paths.length} 个变更文件；合并后共 ${merged.entries.length} 天（新增 ${d.added}、更新 ${d.changed}${d.removed ? `、删除 ${d.removed}` : ''}）`
          : `已是最新：远端 ${paths.length} 天，无变更文件`)
        : '远端还没有按天文件，首次提交会创建';
      syncStatus(msg, 'good');
      if (!silent) toast(msg);
      state.syncBusy = false;
      setSyncBusyUI(false);
      if (!paths.length) await doPush(true);
    } catch (e) {
      syncStatus(`拉取失败：${e.message}`, 'bad');
      if (!silent) toast(`拉取失败：${e.message}`);
    } finally {
      state.syncBusy = false;
      setSyncBusyUI(false);
    }
  }

  function imageExt(img, blob) {
    const type = String((blob && blob.type) || '').toLowerCase();
    if (type.includes('png')) return 'png';
    if (type.includes('webp')) return 'webp';
    if (type.includes('gif')) return 'gif';
    if (type.includes('heic') || type.includes('heif')) return 'heic';
    const m = /\.([a-z0-9]{2,4})$/i.exec((img && img.name) || '');
    if (m) return m[1].toLowerCase().replace('jpeg', 'jpg');
    return 'jpg';
  }

  async function uploadEntryImages(entry) {
    const cfg = syncCfg();
    const base = CFSync.dayBase(cfg);
    for (const img of entry.images || []) {
      if (!img || typeof img === 'string' || img.path) continue;

      let blob = null;
      if (img.id) {
        const rec = await imgDB.get(img.id);
        blob = rec && rec.blob;
      }
      if (!blob && img.dataUrl) blob = dataURLtoBlob(img.dataUrl);
      if (!blob) throw new Error(`截图 ${img.name || img.id || ''} 不在本机，无法上传`);
      if (blob.size > 950 * 1024) {
        throw new Error(`截图 ${img.name || ''} 压缩后仍超过 GitHub API 单文件 1 MB 限制`);
      }

      const path = CFSync.imagePath(base, entry.date, img.id, imageExt(img, blob));
      const content = CFSync.bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
      const message = `上传截图 ${entry.date}${img.name ? ` ${img.name}` : ''}`;
      let res;
      try {
        res = await CFSync.imagePut(cfg, path, content, null, message);
      } catch (e) {
        if (![409, 422].includes(e.status)) throw e;
        const cur = await CFSync.imageGet(cfg, path);
        res = await CFSync.imagePut(cfg, path, content, cur.sha, message);
      }

      img.path = path;
      img.sha = res.sha;
      img.size = blob.size;
      img.contentType = blob.type;
      img.uploadedAt = new Date().toISOString();
    }
  }

  async function doPush(silent, retried) {
    if (!syncReady()) {
      if (!silent) { toast('先到设置里填好仓库和 Token'); switchTab('settings'); }
      return;
    }
    if (state.syncBusy) {
      if (!silent) toast('正在同步，请稍候');
      return;
    }
    state.syncBusy = true;
    if (!silent) {
      setSyncBusyUI(true, 'push');
      syncStatus('正在准备提交，先获取远端文件状态…');
    }
    const base = CFSync.dayBase(syncCfg());
    const docs = [];
    let pushed = 0;
    let lastCommit = '';
    try {
      // 一次 Git tree 拿到所有天文件 SHA；未变更的天不再请求文件内容。
      const remoteTree = await CFSync.tree(syncCfg());
      const remotes = CFSync.dayMap(remoteTree, base);
      for (let i = 0; i < state.entries.length; i += 1) {
        const entry = state.entries[i];
        const path = CFDay.pathFor(base, entry.date);
        const beforeFp = entryFp(entry);
        const unchanged = !!(
          state.daySha[path]
          && remotes[path]
          && state.daySha[path] === remotes[path]
          && state.entryHash[entry.date] === beforeFp
        );

        // 没改过且远端 SHA 一致：不读文件、不上传、不提交；索引仍需该天的摘要 doc。
        if (unchanged) {
          docs.push(CFDay.entryToDoc(entry, entry._doc));
          continue;
        }

        // 只有真正要提交时才取远端原文当基底，避免重建时覆盖 images/source。
        if (!entry._doc && remotes[path]) {
          const got = await CFSync.dayGet(syncCfg(), path);
          if (got && got.text) {
            try {
              const remoteDoc = JSON.parse(got.text);
              if (remoteDoc && remoteDoc.date === entry.date) {
                entry._doc = remoteDoc;
                state.daySha[path] = got.sha || remotes[path];
              }
            } catch (e) { /* 坏文件就当没有 */ }
          }
        }

        if (!silent) syncStatus(`正在处理第 ${i + 1}/${state.entries.length} 天：上传截图并写入记录…`);
        await uploadEntryImages(entry);
        const fp = entryFp(entry);

        const prev = entry._doc;
        const doc = CFDay.entryToDoc(entry, prev);
        const text = JSON.stringify(doc, null, 1);
        docs.push(doc);
        entry._doc = doc;

        if (!silent) syncStatus(`正在提交 ${doc.date}…`);
        let res;
        try {
          res = await CFSync.dayPut(syncCfg(), path, text, state.daySha[path], `训练记录 ${doc.date}`);
        } catch (e) {
          if (e.status !== 409) throw e;
          const cur = await CFSync.dayGet(syncCfg(), path);
          res = await CFSync.dayPut(syncCfg(), path, text, cur && cur.sha, `训练记录 ${doc.date}`);
        }
        state.daySha[path] = res.sha;
        state.dayHash[path] = hashStr(text);
        state.entryHash[entry.date] = fp;
        lastCommit = String(res.commit || '').slice(0, 7) || lastCommit;
        pushed += 1;
      }

      // 本地删掉的天：有墓碑就删远端文件
      const dates = new Set(state.entries.map((e) => e.date));
      let deleted = 0;
      for (const path of Object.keys(state.daySha)) {
        const date = path.slice(-15, -5);
        if (dates.has(date) || !state.tombs[date] || !state.daySha[path]) continue;
        await CFSync.dayDelete(syncCfg(), path, state.daySha[path], `删除训练记录 ${date}`);
        delete state.daySha[path];
        delete state.dayHash[path];
        deleted += 1;
      }

      // 索引：只有内容变了才写
      const { byMonth, months } = CFDay.buildIndexes(docs);
      let idx = 0;
      for (const month of Object.keys(byMonth)) {
        const mPath = CFDay.monthPath(base, month);
        const text = JSON.stringify({ schema: 1, month, days: byMonth[month], totals: CFDay.aggregate(byMonth[month]) }, null, 1);
        const mc = canon(text);
        const h = hashStr(mc);
        if (state.idxHash[mPath] === h || state.idxCanon[mPath] === mc) continue;
        if (!silent) syncStatus(`正在更新 ${month} 月索引…`);
        const res = await CFSync.dayPutFresh(syncCfg(), mPath, text, `索引 ${month}`);
        state.idxHash[mPath] = h;
        state.idxCanon[mPath] = mc;
        state.idxSha[mPath] = res.sha;
        lastCommit = String(res.commit || '').slice(0, 7) || lastCommit;
        idx += 1;
      }
      if (months.length) {
        const rPath = CFDay.rootPath(base);
        const text = JSON.stringify({ schema: 1, generatedAt: new Date().toISOString(), source: 'app', months }, null, 1);
        const rc = canon(text);
        const h = hashStr(rc);
        if (state.idxCanon[rPath] === rc) { /* 只有时间戳变了，不写 */ } else if (state.idxHash[rPath] !== h) {
          if (!silent) syncStatus('正在更新总索引…');
          const res = await CFSync.dayPutFresh(syncCfg(), rPath, text, '索引：全部月份');
          state.idxHash[rPath] = h;
          state.idxCanon[rPath] = rc;
          state.idxSha[rPath] = res.sha;
          lastCommit = String(res.commit || '').slice(0, 7) || lastCommit;
          idx += 1;
        }
      }

      const c = syncCfg();
      c.lastPushAt = new Date().toISOString();
      if (lastCommit) c.lastSha = lastCommit;
      save();

      const parts = [`提交 ${pushed} 天`];
      if (deleted) parts.push(`删除 ${deleted} 天`);
      if (idx) parts.push(`更新索引 ${idx} 个`);
      if (!pushed && !deleted && !idx) parts.push('无变化');
      const msg = `${parts.join(' · ')}${lastCommit ? ` · commit ${lastCommit}` : ''}`;
      syncStatus(msg, 'good');
      if (!silent) toast(msg);
    } catch (e) {
      if (e.status === 409 && !retried) {
        state.syncBusy = false;
        setSyncBusyUI(false);
        return doPush(silent, true);
      }
      syncStatus(`提交失败：${e.message}`, 'bad');
      if (!silent) toast(`提交失败：${e.message}`);
    } finally {
      state.syncBusy = false;
      setSyncBusyUI(false);
    }
  }

  const schedulePush = debounce(() => {
    if (syncCfg().autoPush && syncReady()) doPush(true);
  }, 1500);

  // ---------- 启动 ----------
  function init() {
    load();
    bind();
    state.draft = emptyDraft(CF.todayISO());
    $('#entryDate').value = CF.todayISO();
    $('#exList').innerHTML = CF.EXERCISES.map((e) => `<option value="${e.n}"></option>`).join('');
    renderDraft();
    if (window.CFSync && !APK_MODE && location.protocol.startsWith('http')) window.CFSync.proxyBase = location.origin;
    switchTab('log');
    if (syncReadable() && syncCfg().autoPull) setTimeout(() => doPull(true), 700);
    window.addEventListener('resize', debounce(() => { if (state.tab === 'stats') renderStats(); }, 250));
    if (!APK_MODE && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    }
  }

  function debounce(fn, ms) {
    let t;
    return () => { clearTimeout(t); t = setTimeout(fn, ms); };
  }

  document.addEventListener('DOMContentLoaded', init);
})();