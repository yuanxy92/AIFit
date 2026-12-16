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
  const themeColor = (name, fallback) => {
    try {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
    } catch (e) {
      return fallback;
    }
  };

  const STORAGE_KEY = 'crossfit.app.data.v1';
  const ACCENT_THEMES = ['green', 'blue', 'orange', 'purple', 'pink'];
  const PALETTE_THEMES = [
    { id: 'sand', accent: 'orange' },
    { id: 'mist', accent: 'blue' },
    { id: 'mint', accent: 'green' },
    { id: 'lavender', accent: 'purple' },
    { id: 'rose', accent: 'pink' },
  ];

  const DEFAULT_SETTINGS = {
    phase: '训练记录',
    theme: 'dark',
    palette: 'sand',
    accent: 'orange',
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
    period: 30,
    runMetric: 'pace',
    draft: null,
    draftImages: [],
    editingId: null,
    aiBusy: false,
    tombs: {},
    appliedFixes: [],
    trash: [],
    daySha: {},
    dayHash: {},
    idxHash: {},
    entryHash: {},
    idxCanon: {},
    idxSha: {},
    syncBusy: false,
    imageDiagnostics: null,
    remoteDiagnostics: null,
    remoteScanBusy: false,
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
        state.trash = Array.isArray(data.trash) ? data.trash.map(normalizeEntry) : [];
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
        trash: state.trash,
        daySha: state.daySha,
        dayHash: state.dayHash,
        idxHash: state.idxHash,
        entryHash: state.entryHash,
        idxCanon: state.idxCanon,
        idxSha: state.idxSha,
      }));
      return true;
    } catch (e) {
      console.error('本地保存失败', e);
      return false;
    }
  }

  function applyTheme() {
    const mode = state.settings.theme || 'dark';
    const accent = ACCENT_THEMES.includes(state.settings.accent) ? state.settings.accent : 'orange';
    const palette = PALETTE_THEMES.some((item) => item.id === state.settings.palette) ? state.settings.palette : 'sand';
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const dark = mode === 'dark' || (mode === 'system' && prefersDark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.accent = accent;
    document.documentElement.dataset.palette = palette;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const metaColor = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
      meta.content = metaColor || (dark ? '#171310' : '#f7f2ec');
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
      strengthSec: e.strengthSec != null && Number.isFinite(Number(e.strengthSec)) ? Number(e.strengthSec) : null,
      body: Object.assign({}, e.body || {}),
      notes: Array.isArray(e.notes) ? e.notes.slice(0, 12) : [],
      images: (Array.isArray(e.images) ? e.images : []).map((x) => (
        typeof x === 'string' ? { path: x, name: x.split('/').pop() || x } : x
      )),
      source: e.source || '',
      editedAt: e.editedAt || '',
    };
    if (e._doc) out._doc = e._doc;
    if (e.deletedAt) out.deletedAt = e.deletedAt;
    if (e.originalDate) out.originalDate = e.originalDate;
    return out;
  }

  // 公开版本不包含针对个人历史记录的一次性迁移。
  function applyDataFixes() {
    return false;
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
    async put(id, blob, name, extra = {}) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('images', 'readwrite');
        tx.objectStore('images').put({
          id,
          blob,
          name,
          createdAt: Date.now(),
          ...extra,
        });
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
    async all() {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('images', 'readonly');
        const req = tx.objectStore('images').getAll();
        req.onsuccess = () => resolve(req.result || []);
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

  let undoTimer = null;
  let undoAction = null;
  function showUndo(message, action, duration = 8000) {
    const bar = $('#undoBar');
    if (!bar) { toast(message); return; }
    undoAction = typeof action === 'function' ? action : null;
    $('#undoMessage').textContent = message;
    $('#undoBtn').style.display = undoAction ? '' : 'none';
    bar.hidden = false;
    bar.classList.add('show');
    clearTimeout(undoTimer);
    undoTimer = setTimeout(hideUndo, duration);
  }
  function hideUndo() {
    const bar = $('#undoBar');
    if (!bar) return;
    bar.hidden = true;
    bar.classList.remove('show');
    clearTimeout(undoTimer);
    undoAction = null;
  }
  async function runUndo() {
    const action = undoAction;
    hideUndo();
    if (action) await action();
  }

  const SNAPSHOT_KEY = 'crossfit.app.snapshots.v1';
  function persistSnapshot(reason) {
    try {
      const raw = localStorage.getItem(SNAPSHOT_KEY);
      const list = raw ? JSON.parse(raw) : [];
      list.unshift({
        at: new Date().toISOString(),
        reason: reason || 'before-change',
        entries: JSON.parse(JSON.stringify(state.entries)),
        tombstones: JSON.parse(JSON.stringify(state.tombs)),
        trash: JSON.parse(JSON.stringify(state.trash || [])),
      });
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(list.slice(0, 5)));
    } catch (e) {
      console.warn('自动快照保存失败', e);
    }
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
  $('#undoBtn')?.addEventListener('click', runUndo);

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
    return { date: date || CF.todayISO(), strengthSec: null, strength: [], cardio: [], body: {}, notes: [] };
  }

  function renderShotStrip() {
    const box = $('#shotStrip');
    if (!box) return;
    box.innerHTML = state.draftImages.map((img) => `
      <div class="shot" data-id="${img.id}">
        <img src="${img.previewUrl || img.dataUrl}" alt="${esc(img.name || '训练截图')}" title="点击放大" />
        <button type="button" class="shot-x" data-id="${img.id}" title="移除">×</button>
      </div>`).join('');
    box.querySelectorAll('.shot-x').forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        const id = b.dataset.id;
        const removed = state.draftImages.find((i) => i.id === id);
        state.draftImages = state.draftImages.filter((i) => i.id !== id);
        if (removed?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(removed.previewUrl);
        imgDB.del(id).catch(() => {});
        renderShotStrip();
      };
    });
  }

  function renderDraft() {
    const d = state.draft;
    const box = $('#parsePreview');
    if (!d) { box.innerHTML = ''; renderShotStrip(); updateSaveButton(); return; }
    renderShotStrip();
    const hasAny = d.strength.length || d.cardio.length || Object.keys(d.body).length;
    if (!hasAny && !state.draftImages.length) {
      box.innerHTML = '<div class="hint">写一段训练描述或选择截图后直接保存，AI 会自动整理；结果会在这里展示并可继续修改。</div>';
      updateSaveButton();
      return;
    }
    let html = '<div class="draft">';
    if (d.strength.length) {
      html += `<div class="draft-sec"><div class="draft-head-row"><div class="draft-title">力量训练</div>
        <label class="duration-edit">时长
          <input type="number" min="0" step="1" data-f="strengthMin" value="${d.strengthSec ? Math.round(d.strengthSec / 60) : ''}" placeholder="分" />
        </label></div>`;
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
    if (!clean) html += '<div class="hint">保存时会自动整理成结构化记录；也可以只保存截图和备注，或手动填写。</div>';
    html += '</div>';
    box.innerHTML = html;
    updateSaveButton();
  }

  function currentInputSignature() {
    const text = ($('#entryText')?.value || '').trim();
    const images = state.draftImages.map((i) => i.id || `${i.name}:${i.size}:${i.lastModified}`).join('|');
    return `${text}::${images}`;
  }

  function hasStructuredDraft() {
    return !!(state.draft && (
      state.draft.strength.length || state.draft.cardio.length || Object.keys(state.draft.body || {}).length
    ));
  }

  function dateDiffDays(a, b) {
    const ta = Date.parse(`${a}T00:00:00`);
    const tb = Date.parse(`${b}T00:00:00`);
    if (!Number.isFinite(ta) || !Number.isFinite(tb)) return 0;
    return Math.round((tb - ta) / 86400000);
  }

  function updateSaveButton(busyText) {
    const btn = $('#btnSave');
    if (!btn) return;
    if (busyText) {
      btn.disabled = true;
      btn.textContent = busyText;
      return;
    }
    btn.disabled = !!state.aiBusy || saveInFlight;
    if (state.aiBusy) {
      btn.textContent = 'AI 解析中…';
      return;
    }
    if (saveInFlight) {
      btn.textContent = '保存中…';
      return;
    }
    const sig = currentInputSignature();
    const canAutoAI = !structuredTouched
      && (!!($('#entryText')?.value || '').trim() || state.draftImages.length)
      && (!hasStructuredDraft() || sig !== lastAIInputSig);
    btn.textContent = canAutoAI ? 'AI 解析并保存' : '保存记录';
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

  function renderEntryList(options = {}) {
    const sorted = [...state.entries].sort((a, b) => (a.date < b.date ? 1 : -1));
    let list = sorted.slice(0, 40);
    if (options.focusDate && !list.some((e) => e.date === options.focusDate)) {
      const focus = sorted.find((e) => e.date === options.focusDate);
      if (focus) list = sorted.filter((e, index) => index < 40 || e.date === options.focusDate);
    }
    if (!list.length) { $('#entryList').innerHTML = '<div class="hint">还没有记录。</div>'; return; }
    $('#entryList').innerHTML = list.map((e) => `
      <details class="entry${options.openId === e.id ? ' just-saved' : ''}" data-id="${e.id}"${options.openId === e.id ? ' open' : ''}>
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
    if (options.openId) {
      const node = $('#entryList').querySelector(`[data-id="${options.openId}"]`);
      if (node) {
        setTimeout(() => node.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
        setTimeout(() => node.classList.remove('just-saved'), 2600);
      }
    }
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
  const fullImageUrlCache = new Map();
  const imageInflight = new Map();
  let lastAIInputText = null;
  let lastAIInputSig = null;
  let lastDateEvidence = '';
  let structuredTouched = false;
  let saveInFlight = false;
  let autoPushQueued = false;

  function imageCacheKey(img) {
    return img.id || img.path || img.name || '';
  }

  async function resolveImageUrl(img, options = {}) {
    const full = !!options.full;
    const cache = full ? fullImageUrlCache : imageUrlCache;
    const key = `${full ? 'full:' : 'thumb:'}${imageCacheKey(img)}`;
    if (!key) return null;
    if (cache.has(key)) return cache.get(key);

    let blob = null;
    if (img.id) {
      const rec = await imgDB.get(img.id);
      blob = full ? (rec?.uploadBlob || rec?.blob) : (rec?.thumbBlob || rec?.blob);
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
    cache.set(key, url);
    return url;
  }

  async function hydrateImages(root) {
    const boxes = $$('[data-images]', root);
    for (const box of boxes) {
      if (box.dataset.hydrated === '1') continue;
      const entry = state.entries.find((e) => e.id === box.dataset.images);
      if (!entry || !entry.images.length) continue;
      box.dataset.hydrated = '1';
      for (let index = 0; index < entry.images.length; index += 1) {
        const img = entry.images[index];
        const div = document.createElement('div');
        div.className = 'thumb';
        div.dataset.index = String(index);
        const label = img.name || (img.path || '截图');
        div.innerHTML = `<img alt="${esc(label)}" title="点击放大" />`;
        box.appendChild(div);
        try {
          const url = await resolveImageUrl(img);
          const el = div.querySelector('img');
          if (url && el) {
            el.src = url;
            div.dataset.url = url;
          } else {
            div.classList.add('missing');
          }
        } catch (_) {
          div.classList.add('missing');
        }
      }
    }
  }

  const lightboxView = { zoom: 1, baseWidth: 0 };
  const LIGHTBOX_MAX_ZOOM = 6;

  function lightboxAvailableSize() {
    const viewport = $('#lbViewport');
    if (!viewport) return { width: 0, height: 0 };
    const style = getComputedStyle(viewport);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    return {
      width: Math.max(1, viewport.clientWidth - padX),
      height: Math.max(1, viewport.clientHeight - padY),
    };
  }

  function computeLightboxBaseWidth() {
    const img = $('#lightboxImg');
    const { width, height } = lightboxAvailableSize();
    if (!img || !img.naturalWidth || !width || !height) return 0;
    const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
    // 超长截图按宽度排版并纵向滚动；普通图片仍完整适配屏幕。
    const fit = aspect >= 2.2
      ? Math.min(width / img.naturalWidth, 1)
      : Math.min(width / img.naturalWidth, height / img.naturalHeight, 1);
    return Math.max(1, Math.round(img.naturalWidth * fit));
  }

  function applyLightboxSize() {
    const img = $('#lightboxImg');
    const label = $('#lbScale');
    if (!img || !lightboxView.baseWidth) return;
    const displayWidth = Math.max(1, Math.round(lightboxView.baseWidth * lightboxView.zoom));
    img.style.width = `${displayWidth}px`;
    img.classList.toggle('is-zoomed', lightboxView.zoom > 1.05);
    if (label) label.textContent = `${Math.round(lightboxView.zoom * 100)}%`;
  }

  function resetLightbox(alignTop = false) {
    lightboxView.zoom = 1;
    lightboxView.baseWidth = computeLightboxBaseWidth();
    applyLightboxSize();
    const viewport = $('#lbViewport');
    if (viewport && alignTop) viewport.scrollTo({ left: 0, top: 0 });
  }

  /* 超长截图按宽度排版并使用原生滚动，避免 transform 放大小尺寸光栅层导致模糊。 */
  function fitLightboxImage() {
    resetLightbox(true);
  }

  function lightboxNaturalZoom() {
    const img = $('#lightboxImg');
    if (!img || !img.naturalWidth || !lightboxView.baseWidth) return LIGHTBOX_MAX_ZOOM;
    return Math.min(LIGHTBOX_MAX_ZOOM, Math.max(2.5, img.naturalWidth / lightboxView.baseWidth));
  }

  function zoomLightboxTo(nextZoom, center) {
    const img = $('#lightboxImg');
    const viewport = $('#lbViewport');
    if (!img || !viewport || !lightboxView.baseWidth) return;
    const oldZoom = lightboxView.zoom;
    nextZoom = Math.min(LIGHTBOX_MAX_ZOOM, Math.max(1, nextZoom));
    if (Math.abs(nextZoom - oldZoom) < 0.001) return;

    const rect = viewport.getBoundingClientRect();
    const cssX = center ? center.clientX - rect.left : rect.width / 2;
    const cssY = center ? center.clientY - rect.top : rect.height / 2;
    const contentX = viewport.scrollLeft + cssX - img.offsetLeft;
    const contentY = viewport.scrollTop + cssY - img.offsetTop;
    const oldWidth = img.clientWidth;

    lightboxView.zoom = nextZoom;
    applyLightboxSize();

    const ratio = Math.max(0.01, img.clientWidth / Math.max(1, oldWidth));
    viewport.scrollLeft = img.offsetLeft + contentX * ratio - cssX;
    viewport.scrollTop = img.offsetTop + contentY * ratio - cssY;
  }

  function openLightbox(src) {
    const mask = $('#lightbox');
    const img = $('#lightboxImg');
    if (!mask || !img || !src) return;
    mask.hidden = false;
    lightboxView.zoom = 1;
    lightboxView.baseWidth = 0;
    img.style.width = '';
    img.onload = () => fitLightboxImage();
    img.src = src;
    if (img.complete && img.naturalWidth) fitLightboxImage();
  }

  function closeLightbox() {
    const mask = $('#lightbox');
    const img = $('#lightboxImg');
    if (!mask) return;
    mask.hidden = true;
    if (img) {
      img.onload = null;
      img.src = '';
      img.style.width = '';
    }
    lightboxView.zoom = 1;
    lightboxView.baseWidth = 0;
  }

  function bindLightboxGestures() {
    const mask = $('#lightbox');
    const viewport = $('#lbViewport');
    if (!mask || !viewport || mask.dataset.bound === '1') return;
    mask.dataset.bound = '1';

    const pointers = new Map();
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;
    let startScrollTop = 0;
    let moved = false;
    let pinchStartDistance = 0;
    let pinchStartZoom = 1;

    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    viewport.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('.lb-bar')) return;
      ev.preventDefault();
      viewport.setPointerCapture(ev.pointerId);
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      moved = false;
      viewport.classList.add('dragging');

      if (pointers.size === 1) {
        startX = ev.clientX;
        startY = ev.clientY;
        startScrollLeft = viewport.scrollLeft;
        startScrollTop = viewport.scrollTop;
      } else if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        pinchStartDistance = distance(a, b) || 1;
        pinchStartZoom = lightboxView.zoom;
      }
    });

    viewport.addEventListener('pointermove', (ev) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        const ratio = distance(a, b) / pinchStartDistance;
        zoomLightboxTo(pinchStartZoom * ratio, { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
        moved = true;
        return;
      }

      if (pointers.size === 1) {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
        viewport.scrollLeft = startScrollLeft - dx;
        viewport.scrollTop = startScrollTop - dy;
      }
    });

    const endPointer = (ev) => {
      pointers.delete(ev.pointerId);
      if (!pointers.size) viewport.classList.remove('dragging');
      if (pointers.size === 1) {
        const [p] = Array.from(pointers.values());
        startX = p.x;
        startY = p.y;
        startScrollLeft = viewport.scrollLeft;
        startScrollTop = viewport.scrollTop;
      }
    };
    viewport.addEventListener('pointerup', endPointer);
    viewport.addEventListener('pointercancel', endPointer);

    viewport.addEventListener('click', (ev) => {
      if (moved) return;
      if (ev.target === viewport || ev.target.id === 'lightboxImg') {
        // 单击图片不关闭，避免放大拖动后误触；只有点图片外的黑色区域关闭。
        if (ev.target === viewport) closeLightbox();
      }
    });
    viewport.addEventListener('dblclick', (ev) => {
      if (ev.target.id !== 'lightboxImg') return;
      if (lightboxView.zoom > 1.05) resetLightbox(true);
      else zoomLightboxTo(lightboxNaturalZoom(), ev);
    });
    viewport.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.12 : 0.89;
      zoomLightboxTo(lightboxView.zoom * factor, ev);
    }, { passive: false });

    $('#lbZoomIn')?.addEventListener('click', () => zoomLightboxTo(lightboxView.zoom * 1.25));
    $('#lbZoomOut')?.addEventListener('click', () => zoomLightboxTo(lightboxView.zoom / 1.25));
    $('#lbReset')?.addEventListener('click', () => resetLightbox(true));
    $('#lbClose')?.addEventListener('click', closeLightbox);
    window.addEventListener('resize', () => {
      lightboxView.baseWidth = computeLightboxBaseWidth();
      applyLightboxSize();
    });
  }

  // ---------- 统计 ----------
  function periodRange() {
    const today = CF.todayISO();
    if (state.period === 1) state.period = 7;
    if (state.period === 'all') {
      const first = state.entries.reduce((a, e) => (!a || e.date < a ? e.date : a), '');
      return { from: first || CF.addDays(today, -27), to: today };
    }
    return { from: CF.addDays(today, -(state.period - 1)), to: today };
  }

  function fmtDurationHM(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.round((sec % 3600) / 60);
    if (h && m) return `${h}小时${m}分`;
    if (h) return `${h}小时`;
    if (m) return `${m}分`;
    return '0分';
  }

  function mondayOfISO(iso) {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addMonthsISO(iso, count) {
    const d = new Date(`${iso}T00:00:00`);
    const day = d.getDate();
    d.setMonth(d.getMonth() + count);
    if (d.getDate() < day) d.setDate(0);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }

  function chartBucketUnit(days) {
    if (days > 730) return 'year';
    if (days > 60) return 'month';
    if (days > 14) return 'week';
    return 'day';
  }

  function bucketStart(iso, unit) {
    if (unit === 'week') return mondayOfISO(iso);
    if (unit === 'month') return `${iso.slice(0, 8)}01`;
    if (unit === 'year') return `${iso.slice(0, 4)}-01-01`;
    return iso;
  }

  function nextBucketStart(iso, unit) {
    if (unit === 'week') return CF.addDays(iso, 7);
    if (unit === 'month') return addMonthsISO(iso, 1);
    if (unit === 'year') return `${Number(iso.slice(0, 4)) + 1}-01-01`;
    return CF.addDays(iso, 1);
  }

  function bucketLabel(iso, unit) {
    if (unit === 'year') return iso.slice(0, 4);
    if (unit === 'month') return `${Number(iso.slice(5, 7))}月`;
    return iso.slice(5);
  }

  function bucketSeries(entries, from, to, unit) {
    const out = [];
    let start = bucketStart(from, unit);
    let guard = 0;
    while (start <= to && guard < 600) {
      const next = nextBucketStart(start, unit);
      const end = CF.addDays(next, -1);
      const clippedFrom = start < from ? from : start;
      const clippedTo = end > to ? to : end;
      const agg = CF.rangeStats(entries, clippedFrom, clippedTo);
      out.push({
        start,
        end,
        rangeStart: clippedFrom,
        rangeEnd: clippedTo,
        label: bucketLabel(start, unit),
        sessions: agg.sessions,
        strengthSessions: agg.strengthSessions,
        cardioSessions: agg.cardioSessions,
        tonnage: agg.tonnage,
        strengthSec: agg.strengthSec,
        cardioSec: agg.cardioSec,
        totalSec: agg.totalSec,
      });
      start = next;
      guard += 1;
    }
    return out;
  }

  function renderQuickFill() {
    const box = $('#quickFill');
    if (!box) return;
    const exercises = CF.quickFillSuggestions(state.entries, 5);
    const templates = CF.recentDayTemplates(state.entries, 2);
    const notes = CF.noteSuggestions(state.entries, 2);
    const parts = [];
    exercises.forEach((item) => {
      parts.push(`<button type="button" data-qf="exercise" data-name="${esc(item.exercise)}">复制上次 · ${esc(item.exercise)}</button>`);
    });
    templates.forEach((tpl) => {
      parts.push(`<button type="button" data-qf="day" data-id="${esc(tpl.entryId)}">复用 ${esc(tpl.lastDate.slice(5))} 训练模板</button>`);
    });
    notes.forEach((item) => {
      parts.push(`<button type="button" data-qf="note" data-text="${esc(item.text)}">＋ ${esc(item.text.slice(0, 14))}${item.text.length > 14 ? '…' : ''}</button>`);
    });
    box.innerHTML = parts.join('');
  }

  function handleQuickFillClick(ev) {
    const btn = ev.target.closest('[data-qf]');
    if (!btn) return;
    const type = btn.dataset.qf;
    const date = $('#entryDate').value || CF.todayISO();
    if (!state.draft) state.draft = emptyDraft(date);

    if (type === 'exercise') {
      const suggestion = CF.quickFillSuggestions(state.entries, 20).find((x) => x.exercise === btn.dataset.name);
      if (!suggestion) return;
      state.draft.strength.push({
        exercise: suggestion.exercise,
        group: CF.detectExercise(suggestion.exercise)?.g || '其他',
        perSide: suggestion.perSide,
        items: JSON.parse(JSON.stringify(suggestion.items)),
        note: '',
      });
      structuredTouched = true;
      renderDraft();
      toast(`已复制 ${suggestion.date} 的 ${suggestion.exercise} 组次`);
      return;
    }

    if (type === 'day') {
      const source = state.entries.find((e) => e.id === btn.dataset.id);
      if (!source) return;
      state.draft = {
        ...emptyDraft(date),
        strengthSec: source.strengthSec || null,
        strength: JSON.parse(JSON.stringify(source.strength || [])),
        cardio: JSON.parse(JSON.stringify(source.cardio || [])),
      };
      structuredTouched = true;
      renderDraft();
      toast(`已复用 ${source.date} 的动作模板`);
      return;
    }

    if (type === 'note') {
      const input = $('#entryText');
      const text = btn.dataset.text || '';
      input.value = input.value ? `${input.value.replace(/\s*$/, '')}\n${text}` : text;
      input.focus();
    }
  }

  function renderAnalysis() {
    const box = $('#analysisBody');
    if (!box) return;
    const a = CF.analyzeTraining(state.entries, state.settings, 28);
    $('#analysisRange').textContent = `${a.range.from.slice(5)} ~ ${a.range.to.slice(5)}`;
    const loadText = a.load.ratio == null ? '—' : `${a.load.ratio.toFixed(2)}×`;
    const bodyText = a.body?.weight != null
      ? `体重 ${a.body.weight > 0 ? '+' : ''}${a.body.weight} kg${a.body.bodyfat != null ? `，体脂 ${a.body.bodyfat > 0 ? '+' : ''}${a.body.bodyfat}%` : ''}`
      : '区间内至少记录两次体重后显示变化';
    const items = [
      { v: `${a.current.sessionsPerWeek}`, k: `次/周 · 共 ${a.current.sessions} 次` },
      { v: CF.fmtTonnage(a.current.tonnage), k: `力量容量 · ${a.current.sets} 组` },
      { v: `${a.current.cardioMinutes}`, k: `有氧分钟 · ${a.current.cardioKm} km` },
      { v: loadText, k: '近 7 天 / 前 4 周周均容量' },
      { v: `${a.recovery.restDays}`, k: `距上次训练休息天数（连续 ${a.recovery.currentStreak} 天）` },
      { v: a.plateaus.length ? `${a.plateaus.length} 项` : '正常', k: a.plateaus.slice(0, 2).map((p) => p.exercise).join('、') || '暂无明显平台期' },
    ];
    const timelineRows = a.timeline.slice(-6).map((w) => `<tr>
      <td>${esc(w.weekStart.slice(5))}</td>
      <td>${w.sessions}</td>
      <td>${w.tonnage ? CF.fmtTonnage(w.tonnage) : '—'}</td>
      <td>${w.cardioMinutes}</td>
      <td>${w.weight == null ? '—' : `${w.weight}${w.bodyfat != null ? ` / ${w.bodyfat}%` : ''}`}</td>
    </tr>`).join('');
    box.innerHTML = `
      <div class="analysis-grid">${items.map((x) => `<div class="analysis-item"><b>${esc(x.v)}</b><span>${esc(x.k)}</span></div>`).join('')}</div>
      <div class="table-scroll"><table class="analysis-table">
        <thead><tr><th>周起</th><th>次数</th><th>容量</th><th>有氧分</th><th>体重/体脂</th></tr></thead>
        <tbody>${timelineRows}</tbody>
      </table></div>
      <div class="note-line">${esc(bodyText)}</div>
      ${a.tips.length ? `<ul class="analysis-tips">${a.tips.map((tip) => `<li>${esc(tip)}</li>`).join('')}</ul>` : '<p class="tip">继续保持规律记录，分析会随数据积累更稳定。</p>'}
    `;
  }

  function renderStats() {
    const { from, to } = periodRange();
    const agg = CF.rangeStats(state.entries, from, to);
    const prevAgg = CF.rangeStats(state.entries, CF.addDays(from, -agg.days), CF.addDays(from, -1));
    const firstDate = state.entries.reduce((a, e) => (!a || e.date < a ? e.date : a), '');
    const allAgg = firstDate ? CF.rangeStats(state.entries, firstDate, CF.todayISO()) : agg;
    const body = CF.bodySeries(state.entries.filter((e) => e.date >= from && e.date <= to));
    const bodyAll = CF.bodySeries(state.entries);
    const weightNow = bodyAll.length ? bodyAll[bodyAll.length - 1].weight : null;
    const weightDelta = body.length >= 2 ? body[body.length - 1].weight - body[0].weight : null;
    const showPeriodCompare = state.period !== 365 && state.period !== 'all';

    $('#totalGrid').innerHTML = [
      { k: '总次数', v: `${allAgg.sessions}`, sub: `力量 ${allAgg.strengthSessions} · 有氧 ${allAgg.cardioSessions}` },
      { k: '总时间', v: fmtDurationHM(allAgg.totalSec), sub: '力量 + 有氧' },
      { k: '力量时间', v: fmtDurationHM(allAgg.strengthSec), sub: `${allAgg.sets} 组${allAgg.strengthEstimatedSec ? ' · 含截图估算' : ''}` },
      { k: '有氧时间', v: fmtDurationHM(allAgg.cardioSec), sub: `${CF.round(allAgg.cardioKm, 1)} km` },
    ].map((x) => `
      <div class="total-item">
        <div class="total-k">${x.k}</div>
        <div class="total-v">${x.v}</div>
        <div class="total-sub">${x.sub}</div>
      </div>`).join('');

    const kpis = [
      { k: '训练次数', v: agg.sessions, sub: `力量 ${agg.strengthSessions} · 有氧 ${agg.cardioSessions}`, delta: showPeriodCompare ? agg.sessions - prevAgg.sessions : null },
      { k: '总时长', v: fmtDurationHM(agg.totalSec), sub: `力量 ${fmtDurationHM(agg.strengthSec)} · 有氧 ${fmtDurationHM(agg.cardioSec)}` },
      { k: '力量时长', v: fmtDurationHM(agg.strengthSec), sub: `${agg.sets} 组 / ${agg.reps} 次${agg.strengthEstimatedSec ? ' · 含估算' : ''}` },
      { k: '有氧时长', v: fmtDurationHM(agg.cardioSec), sub: `${CF.round(agg.cardioKm, 1)} km`, delta: showPeriodCompare && prevAgg.cardioSec ? Math.round(((agg.cardioSec - prevAgg.cardioSec) / prevAgg.cardioSec) * 100) : null, pct: true },
      { k: '力量容量', v: CF.fmtTonnage(agg.tonnage), sub: `${agg.sets} 组 / ${agg.reps} 次`, delta: showPeriodCompare && prevAgg.tonnage ? Math.round(((agg.tonnage - prevAgg.tonnage) / prevAgg.tonnage) * 100) : null, pct: true },
      { k: '体重', v: weightNow ? `${weightNow} kg` : '—', sub: weightDelta == null ? '可在下方记录' : `区间 ${weightDelta > 0 ? '+' : ''}${weightDelta.toFixed(1)} kg` },
    ];
    $('#kpiGrid').innerHTML = kpis.map((x) => `
      <div class="kpi">
        <div class="kpi-k">${x.k}</div>
        <div class="kpi-v">${x.v}</div>
        <div class="kpi-sub">${x.sub}${x.delta != null ? `<span class="delta ${x.delta >= 0 ? 'up' : 'down'}">${x.delta >= 0 ? '+' : ''}${x.delta}${x.pct ? '%' : ''}</span>` : ''}</div>
      </div>`).join('');

    $$('#periodChips .chip-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.period === String(state.period));
    });
    renderAnalysis();

    const unit = chartBucketUnit(agg.days);
    const buckets = bucketSeries(state.entries, from, to, unit);
    const rangeTitle = (w) => `${w.rangeStart.slice(5).replace('-', '/')}–${w.rangeEnd.slice(5).replace('-', '/')}`;
    Charts.bars($('#chartSessions'), {
      data: buckets.map((w) => ({
        label: w.label,
        value: w.sessions,
        color: w.sessions >= Number(state.settings.weeklyGoal)
          ? themeColor('--chart-green', '#30d158')
          : themeColor('--chart-gray', '#48484a'),
        tipTitle: rangeTitle(w),
        tipLines: [
          `训练 ${w.sessions} 次`,
          `力量 ${w.strengthSessions} 天 · 有氧 ${w.cardioSessions} 天`,
          w.totalSec ? `总时长 ${fmtDurationHM(w.totalSec)}` : '暂无时长记录',
        ],
      })),
      height: 170, yFmt: (v) => String(Math.round(v)),
    });
    Charts.bars($('#chartTonnage'), {
      data: buckets.map((w) => ({
        label: w.label,
        value: CF.round(w.tonnage / 1000, 1),
        color: themeColor('--chart-blue', '#0a84ff'),
        tipTitle: rangeTitle(w),
        tipLines: [
          `容量 ${CF.fmtTonnage(w.tonnage)}`,
          `力量 ${fmtDurationHM(w.strengthSec)}`,
          `有氧 ${fmtDurationHM(w.cardioSec)}`,
        ],
      })),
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
        series: [{ name: cur, color: themeColor('--chart-pink', '#ff375f'), points: series.map((p) => ({
          x: p.date,
          y: weighted ? Math.round(p.e1rm) : p.repsTotal,
          label: `${p.date} ${weighted ? Math.round(p.e1rm) + ' kg（估算 1RM）' : '总量 ' + p.repsTotal + ' 次'}`,
          tipLines: [weighted ? `${Math.round(p.e1rm)} kg 估算 1RM` : `总量 ${p.repsTotal} 次`],
        })) }],
        yFmt: (v) => `${Math.round(v)}`,
        xFmt: (x) => x.slice(5),
        xTipFmt: (x) => x,
      });
    }

    // 跑步：距离柱 + 可切换指标线
    const runs = CF.runSeries(state.entries).filter((r) => r.date >= from && r.date <= to);
    const runSummaryEl = $('#runSummary');
    const runNoteEl = $('#runChartNote');
    const runMetricButtons = $$('#runMetricChips [data-run-metric]');
    const hasRunHR = runs.some((r) => r.hr);
    let runMetric = state.runMetric || 'pace';
    if ((runMetric === 'hr' || runMetric === 'efficiency') && !hasRunHR) runMetric = 'pace';

    runMetricButtons.forEach((btn) => {
      const metric = btn.dataset.runMetric;
      btn.classList.toggle('active', metric === runMetric);
      btn.disabled = (metric === 'hr' || metric === 'efficiency') && !hasRunHR;
    });

    if (!runs.length) {
      runSummaryEl.innerHTML = '';
      runNoteEl.textContent = '有距离和时长的跑步记录会显示在这里。';
      $('#chartRun').innerHTML = '<div class="chart-empty">区间内没有跑步记录</div>';
    } else {
      const runKm = runs.reduce((sum, r) => sum + r.km, 0);
      const runSec = runs.reduce((sum, r) => sum + r.sec, 0);
      const hrRuns = runs.filter((r) => r.hr);
      const avgHr = hrRuns.length ? Math.round(hrRuns.reduce((sum, r) => sum + r.hr, 0) / hrRuns.length) : null;
      const avgPace = runKm ? runSec / runKm : null;
      runSummaryEl.innerHTML = [
        { v: `${runKm.toFixed(1)} km`, k: `${runs.length} 次跑步` },
        { v: fmtDurationHM(runSec), k: '总时长' },
        { v: avgPace ? CF.fmtPace(avgPace).replace('/km', '') : '—', k: '加权平均配速' },
        { v: avgHr ? `${avgHr} bpm` : '—', k: '平均心率' },
      ].map((x) => `<div class="run-stat"><b>${x.v}</b><span>${x.k}</span></div>`).join('');

      const metricConfig = {
        pace: {
          color: themeColor('--chart-accent', '#30d158'),
          invert: true,
          note: '柱为距离，线为配速（越快越靠上）；点按数据点可看时长、心率和距离。',
          value: (r) => r.pace,
          fmt: (v) => CF.fmtPace(v).replace('/km', ''),
        },
        hr: {
          color: themeColor('--chart-red', '#ff453a'),
          invert: false,
          note: '柱为距离，线为平均心率；缺少心率的跑步不会连线。',
          value: (r) => r.hr || null,
          fmt: (v) => `${Math.round(v)}`,
        },
        duration: {
          color: themeColor('--chart-blue', '#0a84ff'),
          invert: false,
          note: '柱为距离，线为单次时长；点按数据点可看配速和心率。',
          value: (r) => r.sec / 60,
          fmt: (v) => `${Math.round(v)}分`,
        },
        efficiency: {
          color: themeColor('--chart-purple', '#bf5af2'),
          invert: false,
          note: '每搏距离 = 每分钟前进距离 ÷ 平均心率（m/次）。只用于观察同类跑步的长期趋势，会受配速、坡度、疲劳和设备误差影响。',
          value: (r) => (r.hr ? (60000 / r.pace) / r.hr : null),
          fmt: (v) => `${Number(v).toFixed(2)}m`,
        },
      }[runMetric];
      runNoteEl.textContent = metricConfig.note;

      Charts.combo($('#chartRun'), {
        height: 220,
        xs: runs.map((r) => r.date),
        bars: {
          name: '距离',
          color: themeColor('--chart-bar', 'rgba(10,132,255,.38)'),
          values: runs.map((r) => r.km),
          yFmt: (v) => `${Math.round(v)}`,
        },
        line: {
          name: runMetric,
          color: metricConfig.color,
          invert: metricConfig.invert,
          values: runs.map(metricConfig.value),
          yFmt: metricConfig.fmt,
        },
        xFmt: (x) => x.slice(5),
        tipModel: (i) => {
          const r = runs[i];
          const efficiency = r.hr ? (60000 / r.pace) / r.hr : null;
          return {
            title: `${r.date} · ${r.kind || '跑步'}`,
            lines: [
              `${r.km.toFixed(2)} km · ${fmtDurationHM(r.sec)}`,
              `配速 ${CF.fmtPace(r.pace)}`,
              r.hr ? `平均心率 ${r.hr} bpm` : '暂无心率',
              efficiency ? `每搏距离 ${efficiency.toFixed(2)} m/次` : null,
              r.kcal ? `${Math.round(r.kcal)} kcal` : null,
            ],
          };
        },
      });
    }

    // 体重
    if (!$('#weightDate').value) $('#weightDate').value = to;
    const weightSeries = bodyAll.filter((p) => p.date >= from && p.date <= to);
    if (weightSeries.length >= 1) {
      Charts.line($('#chartWeight'), {
        height: 180,
        area: true,
        series: [{ name: '体重', color: themeColor('--chart-orange', '#ff9f0a'), points: weightSeries.map((p) => ({
          x: p.date,
          y: p.weight,
          label: `${p.date} ${p.weight} kg`,
          tipLines: [`${p.weight} kg`, p.bodyfat ? `体脂 ${p.bodyfat}%` : null],
        })) }],
        yFmt: (v) => `${round1(v)}`,
        xFmt: (x) => x.slice(5),
        xTipFmt: (x) => x,
      });
    } else {
      $('#chartWeight').innerHTML = '<div class="chart-empty">当前范围还没有体重记录，可在上方直接记录。</div>';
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

  function saveWeightFromForm() {
    const date = $('#weightDate').value || CF.todayISO();
    const weightRaw = $('#weightInput').value;
    const fatRaw = $('#weightFatInput').value;
    const weight = weightRaw === '' ? null : Number(weightRaw);
    const bodyfat = fatRaw === '' ? null : Number(fatRaw);

    if (weight == null && bodyfat == null) {
      toast('请填写体重或体脂');
      return;
    }
    if ((weight != null && (!Number.isFinite(weight) || weight <= 0))
      || (bodyfat != null && (!Number.isFinite(bodyfat) || bodyfat <= 0))) {
      toast('请检查输入数字');
      return;
    }

    const body = {};
    if (weight != null) body.weight = weight;
    if (bodyfat != null) body.bodyfat = bodyfat;
    const now = new Date().toISOString();
    let target = state.entries.find((e) => e.date === date);

    if (target) {
      target.body = Object.assign({}, target.body, body);
      target.editedAt = now;
    } else {
      target = normalizeEntry({
        id: `e-${Date.now()}`,
        date,
        strengthSec: null,
        strength: [],
        cardio: [],
        body,
        notes: [],
        images: [],
        editedAt: now,
      });
      state.entries.push(target);
    }

    save();
    schedulePush();
    $('#weightInput').value = '';
    $('#weightFatInput').value = '';
    renderStats();
    renderEntryList();
    renderHero();
    toast('体重已记录');
  }

  const round1 = (v) => (Number.isInteger(v) ? String(v) : Number(v).toFixed(1));

  // ---------- AI 教练 ----------
  const COACH_CACHE_KEY = 'crossfit.coach.v2';
  const COACH_LEGACY_KEY = 'crossfit.coach.v1';
  const COACH_MAX_MESSAGES = 40;
  let coachMessages = [];
  let coachEffort = 'high';
  let coachRunning = false;
  let coachAbort = null;
  let coachTimer = null;
  let coachDeadline = null;
  let coachStartedAt = 0;
  let coachLastRender = 0;

  function coachElapsed(startedAt) {
    return `${Math.max(1, Math.round((Date.now() - startedAt) / 1000))}s`;
  }

  function loadCoachConversation() {
    if (coachMessages.length) return;
    try {
      const saved = JSON.parse(localStorage.getItem(COACH_CACHE_KEY) || 'null');
      if (Array.isArray(saved?.messages)) {
        coachMessages = saved.messages
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim())
          .slice(-COACH_MAX_MESSAGES);
        coachEffort = saved.effort || 'high';
        return;
      }
      const legacy = JSON.parse(localStorage.getItem(COACH_LEGACY_KEY) || 'null');
      if (legacy?.output) {
        coachMessages = [];
        if (legacy.question) coachMessages.push({ role: 'user', content: legacy.question, ts: null });
        coachMessages.push({ role: 'assistant', content: legacy.output, ts: null });
      }
    } catch (_) { /* 缓存损坏时使用空会话 */ }
  }

  function saveCoachConversation() {
    try {
      localStorage.setItem(COACH_CACHE_KEY, JSON.stringify({
        version: 2,
        effort: coachEffort,
        messages: coachMessages.slice(-COACH_MAX_MESSAGES),
        updatedAt: new Date().toISOString(),
      }));
    } catch (_) { /* 存储满不影响当前会话 */ }
  }

  function coachContextOptions(question) {
    return CF.buildAIContext(
      state.entries,
      state.settings,
      state.period === 'all' ? 92 : Math.max(28, state.period),
      question,
    );
  }

  function coachSystemPrompt() {
    // 保持系统前缀稳定；动态训练数据放在每轮 user message，减少多轮对话前缀变化。
    return `你是 AIFit 内置的力量与耐力教练，有 10 年训练指导经验，也懂基础运动生理学。用户长期记录硬拉、卧推、深蹲、引体、跑步、单车等训练。

回答要求：
1. 依据每轮提供的真实训练 JSON 和检索记录回答，引用具体日期、重量、次数、容量、配速、心率或时长；数据没有的内容不要编造。
2. 涉及历史数据时，在回答末尾用“参考日期：YYYY-MM-DD、YYYY-MM-DD”列出实际使用的日期；没有使用具体日期则不要编造。
3. 连续对话中结合上文，不要每次重复同一套模板；用户追问时直接细化上一轮方案。
4. 建议要可执行：明确频率、动作、组数次数、强度或进度；数据不足时说明还缺什么。
5. 中文、直接、少客套；可用短列表和小标题。涉及疼痛、胸闷、眩晕等风险时，提示停止训练并寻求专业医疗评估。
6. 不替代医生诊断，不把主观不适直接归因于确定疾病。`;
  }

  function coachQuestionWithContext(question) {
    const ctx = coachContextOptions(question);
    const recall = CF.recallTraining(state.entries, question);
    const relevant = ctx['按问题检索的历史记录'] || [];
    if (!relevant.length && !recall.facts.length) return question;
    return `<training_summary>
${JSON.stringify(ctx, null, 1)}
</training_summary>

<retrieved_facts>
${JSON.stringify({ dates: recall.dates, latestSet: recall.latestSet, facts: recall.facts }, null, 1)}
</retrieved_facts>

<user_question>
${question}
</user_question>`;
  }

  function classifyCoachError(error) {
    const message = String(error?.message || error || '');
    if (/401|403|unauthorized|forbidden|api key|token|鉴权|权限/i.test(message)) {
      return { category: '鉴权或权限', hint: '检查 API Key、模型权限或服务商账户状态。' };
    }
    if (/404|model|模型|not found/i.test(message)) {
      return { category: '模型或接口地址', hint: '检查 API Base、模型名以及账号是否已开通该模型。' };
    }
    if (/429|quota|balance|余额|额度|rate limit/i.test(message)) {
      return { category: '额度或限流', hint: '检查账户余额、调用频率限制，或稍后重试。' };
    }
    if (/Failed to fetch|NetworkError|load failed|CORS|跨域|proxy|代理/i.test(message)) {
      return { category: '网络或跨域代理', hint: '检查网络；网页版可开启本地代理，Android/WebView 需确认服务允许直连。' };
    }
    if (/abort|timeout|超时/i.test(message)) {
      return { category: '超时或手动停止', hint: '可重试，或把思考强度切到快速。' };
    }
    return { category: '请求失败', hint: '可重试；若持续失败，查看模型服务商返回的具体错误。' };
  }

  function coachWelcomeHTML() {
    return `<div class="coach-empty">
      可以直接追问，例如“把刚才的跑步安排细化到每天”“我这周硬拉后疲劳，训练怎么调”。<br>
      教练会保留本轮上下文，并结合你的训练记录回答。
    </div>`;
  }

  function coachMessageHTML(msg, index) {
    const role = msg.role === 'user' ? '我' : 'AI 教练';
    const body = msg.role === 'user'
      ? esc(msg.content)
      : renderMarkdownLite(msg.content || '');
    const warning = msg.warning ? `<div class="coach-warning">${esc(msg.warning)}</div>` : '';
    const citations = Array.isArray(msg.citations) && msg.citations.length
      ? `<div class="coach-citations">参考日期：${msg.citations.slice(0, 10).map(esc).join('、')}</div>`
      : '';
    const diag = msg.diagnostics ? `<div class="coach-diagnostics">${esc(msg.diagnostics)}</div>` : '';
    const feedback = msg.role === 'assistant' && !msg.pending ? `
      <div class="coach-actions">
        <button type="button" class="mini-btn" data-coach-act="retry" data-index="${index}">重试</button>
        <button type="button" class="mini-btn ${msg.feedback === 'up' ? 'primary' : ''}" data-coach-act="helpful" data-index="${index}" data-value="up">有用</button>
        <button type="button" class="mini-btn ${msg.feedback === 'down' ? 'primary' : ''}" data-coach-act="helpful" data-index="${index}" data-value="down">不准</button>
      </div>` : '';
    const edit = msg.role === 'user' ? `
      <div class="coach-actions"><button type="button" class="mini-btn" data-coach-act="edit" data-index="${index}">编辑后重发</button></div>` : '';
    return `<div class="coach-msg ${msg.role}" data-index="${index}">
      <div class="coach-role">${role}</div>
      <div class="coach-bubble ${msg.error ? 'error' : ''}">${body}${warning}${citations}${diag}${feedback}${edit}</div>
    </div>`;
  }

  function scrollCoachToBottom(force = false) {
    const thread = $('#coachThread');
    if (!thread) return;
    const nearBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 120;
    if (force || nearBottom) thread.scrollTop = thread.scrollHeight;
  }

  function renderCoach() {
    const thread = $('#coachThread');
    if (!thread) return;
    if (!coachMessages.length) {
      thread.innerHTML = coachWelcomeHTML();
      return;
    }
    thread.innerHTML = coachMessages.map((msg, index) => coachMessageHTML(msg, index)).join('');
    scrollCoachToBottom(true);
  }

  function updateCoachBubble(index, force = false) {
    const thread = $('#coachThread');
    const msg = coachMessages[index];
    if (!thread || !msg) return;
    const bubble = thread.querySelectorAll('.coach-bubble')[index];
    if (!bubble) {
      renderCoach();
      return;
    }
    const now = performance.now();
    if (!force && now - coachLastRender < 120) return;
    coachLastRender = now;
    bubble.innerHTML = renderMarkdownLite(msg.content || '')
      + (msg.warning ? `<div class="coach-warning">${esc(msg.warning)}</div>` : '');
    scrollCoachToBottom();
  }

  function setCoachStatus(text, kind = '') {
    const status = $('#aiStatus');
    if (!status) return;
    status.className = `status ${kind}`.trim();
    status.textContent = text || '';
  }

  function setCoachRunningUI(running) {
    const btn = $('#btnAI');
    const input = $('#aiQuestion');
    if (!btn) return;
    btn.disabled = false;
    btn.textContent = running ? '停止' : '发送';
    if (input) input.disabled = false;
  }

  function renderAdvice() {
    loadCoachConversation();
    const effort = $('#coachEffort');
    if (effort) effort.value = coachEffort;
    const cfg = aiCfg();
    const hint = $('#coachModelHint');
    if (hint) {
      const effortLabel = coachEffort === 'fast' ? '快速（关闭思考）' : coachEffort === 'max' ? '深度 max' : '标准 high';
      hint.textContent = cfg.model
        ? `当前模型：${cfg.model} · ${effortLabel}${cfg.useProxy && cfg.proxyBase ? ' · 本地代理' : ''}`
        : '请先在设置中配置模型。';
    }
    renderCoach();
  }

  async function sendCoachMessage(text, options = {}) {
    if (coachRunning) {
      coachAbort?.abort();
      return;
    }
    if (state.aiBusy) {
      toast('截图解析还在进行，请稍候');
      return;
    }

    const cfg = aiCfg();
    if (!cfg.apiKey && !/localhost|127\.0\.0\.1/.test(cfg.base || '')) {
      toast('先在设置里填模型的 API Key');
      switchTab('settings');
      return;
    }

    const retryUserIndex = Number.isInteger(options.retryUserIndex) ? options.retryUserIndex : null;
    const retryUser = retryUserIndex != null ? coachMessages[retryUserIndex] : null;
    const question = String((retryUser?.content ?? text) || $('#aiQuestion')?.value || '').trim();
    if (!question) {
      $('#aiQuestion')?.focus();
      return;
    }

    if (retryUserIndex == null) {
      $('#aiQuestion').value = '';
      autoGrowCoachInput();
      coachMessages.push({ role: 'user', content: question, ts: new Date().toISOString() });
    }
    const assistantIndex = coachMessages.length;
    coachMessages.push({ role: 'assistant', content: '', ts: new Date().toISOString(), pending: true });
    saveCoachConversation();
    renderCoach();

    const startedAt = Date.now();
    coachStartedAt = startedAt;
    coachLastRender = 0;
    let content = '';
    let reasoning = '';
    let warning = '';
    let usage = null;
    const recall = CF.recallTraining(state.entries, question);

    coachRunning = true;
    coachAbort = new AbortController();
    setCoachRunningUI(true);
    setCoachStatus('正在连接模型…');
    const bubble = $('#coachThread')?.querySelectorAll('.coach-bubble')[assistantIndex];
    bubble?.classList.add('streaming');

    coachTimer = setInterval(() => {
      if (content) setCoachStatus(`正在生成… ${coachElapsed(startedAt)}`);
      else if (reasoning) setCoachStatus(`模型正在思考… ${coachElapsed(startedAt)}`);
      else setCoachStatus(`等待响应… ${coachElapsed(startedAt)}`);
    }, 500);
    coachDeadline = setTimeout(() => coachAbort?.abort(), 300000);

    const persistAssistant = (extra = {}) => {
      const msg = coachMessages[assistantIndex];
      if (!msg) return;
      msg.content = content.trim();
      msg.pending = false;
      Object.assign(msg, extra);
      if (!msg.content) coachMessages.splice(assistantIndex, 1);
      saveCoachConversation();
    };

    try {
      const apiMessages = coachMessages
        .slice(0, assistantIndex)
        .filter((m) => (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim() && !m.error)
        .slice(-COACH_MAX_MESSAGES)
        .map((m) => ({ role: m.role, content: m.apiContent || m.content }));
      const lastMessage = apiMessages[apiMessages.length - 1];
      const userMessage = coachMessages[assistantIndex - 1];
      if (lastMessage?.role === 'user' && userMessage) {
        const apiContent = coachQuestionWithContext(question);
        userMessage.apiContent = apiContent === question ? '' : apiContent;
        if (userMessage.apiContent) {
          lastMessage.content = apiContent;
          saveCoachConversation();
        }
      }

      const finalText = await AI.chatStream(cfg, {
        system: coachSystemPrompt(),
        messages: apiMessages,
        effort: coachEffort,
        signal: coachAbort.signal,
        onReasoning: (text) => { reasoning = text; },
        onDelta: (full) => {
          content = full;
          const msg = coachMessages[assistantIndex];
          if (msg) {
            msg.content = content;
            updateCoachBubble(assistantIndex);
          }
        },
        onWarning: (text) => { warning = text; },
        onUsage: (data) => { usage = data; },
      });

      content = finalText || content;
      const hitTokens = Number(usage?.prompt_cache_hit_tokens ?? usage?.prompt_tokens_details?.cached_tokens);
      const missTokens = Number(usage?.prompt_cache_miss_tokens);
      const promptTokens = Number(usage?.prompt_tokens);
      const cacheTotal = Number.isFinite(missTokens) ? hitTokens + missTokens : promptTokens;
      const cacheText = Number.isFinite(hitTokens) && cacheTotal > 0
        ? `缓存命中 ${hitTokens}/${cacheTotal} tokens`
        : '';
      const doneMsg = coachMessages[assistantIndex];
      doneMsg.content = content;
      doneMsg.pending = false;
      doneMsg.warning = warning;
      doneMsg.error = false;
      doneMsg.citations = recall.dates;
      doneMsg.diagnostics = [
        cfg.model || '未知模型',
        `${coachEffort} 思考`,
        `召回 ${recall.dates.length} 天`,
        Number.isFinite(promptTokens) ? `输入 ${promptTokens} tokens` : '',
        cacheText,
      ].filter(Boolean).join(' · ');
      saveCoachConversation();
      updateCoachBubble(assistantIndex, true);
      $('#coachThread')?.querySelectorAll('.coach-bubble')[assistantIndex]?.classList.remove('streaming');
      setCoachStatus(`已完成 · ${coachElapsed(startedAt)}${cacheText ? ` · ${cacheText}` : ''}`, 'good');
    } catch (e) {
      const stopped = e?.name === 'AbortError';
      const classified = classifyCoachError(e);
      const msg = coachMessages[assistantIndex];
      if (msg) {
        msg.pending = false;
        msg.error = !stopped;
        msg.errorCategory = stopped ? '已停止' : classified.category;
        msg.warning = stopped
          ? '已手动停止，保留已生成的部分内容。'
          : `${classified.category}：${e.message || '请求失败'}。${classified.hint}`;
        if (content.trim()) msg.content = content.trim();
        msg.citations = recall.dates;
      }
      saveCoachConversation();
      renderCoach();
      setCoachStatus(stopped ? '已停止' : `${classified.category}，可重试`, stopped ? '' : 'bad');
      if (!stopped) toast(classified.hint);
    } finally {
      clearInterval(coachTimer);
      clearTimeout(coachDeadline);
      coachTimer = null;
      coachDeadline = null;
      coachAbort = null;
      coachRunning = false;
      setCoachRunningUI(false);
      renderCoach();
    }
  }

  function resetCoachConversation() {
    if (coachRunning) coachAbort?.abort();
    coachMessages = [];
    localStorage.removeItem(COACH_CACHE_KEY);
    setCoachStatus('');
    renderCoach();
    $('#aiQuestion')?.focus();
  }

  async function handleCoachAction(ev) {
    const btn = ev.target.closest('[data-coach-act]');
    if (!btn || coachRunning) return;
    const index = Number(btn.dataset.index);
    const action = btn.dataset.coachAct;
    const msg = coachMessages[index];
    if (!msg) return;

    if (action === 'feedback') {
      msg.feedback = btn.dataset.value;
      saveCoachConversation();
      renderCoach();
      toast(btn.dataset.value === 'up' ? '已记录：这条回答有帮助' : '已记录：后续会优先补充依据和可执行细节');
      return;
    }

    if (action === 'edit') {
      const input = $('#aiQuestion');
      if (!input) return;
      input.value = msg.content || '';
      autoGrowCoachInput();
      coachMessages.splice(index);
      saveCoachConversation();
      renderCoach();
      input.focus();
      return;
    }

    if (action === 'retry') {
      let userIndex = index - 1;
      while (userIndex >= 0 && coachMessages[userIndex]?.role !== 'user') userIndex -= 1;
      if (userIndex < 0) return;
      coachMessages.splice(index, 1);
      saveCoachConversation();
      renderCoach();
      await sendCoachMessage(null, { retryUserIndex: userIndex });
    }
  }

  function autoGrowCoachInput() {
    const input = $('#aiQuestion');
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.max(58, Math.min(180, input.scrollHeight))}px`;
  }

  function runAI() {
    if (coachRunning) {
      coachAbort?.abort();
      return;
    }
    sendCoachMessage($('#aiQuestion')?.value || '');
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
    const themeMode = s.theme || 'dark';
    const accentMode = ACCENT_THEMES.includes(s.accent) ? s.accent : 'orange';
    const paletteMode = PALETTE_THEMES.some((item) => item.id === s.palette) ? s.palette : 'sand';
    $$('#palettePicker [data-palette]').forEach((btn) => {
      const active = btn.dataset.palette === paletteMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    $$('#themeMode [data-theme]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === themeMode);
      btn.setAttribute('aria-pressed', btn.dataset.theme === themeMode ? 'true' : 'false');
    });
    $$('#accentPicker [data-accent]').forEach((btn) => {
      const active = btn.dataset.accent === accentMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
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
    const reseedButton = $('#btnReseed');
    if (reseedButton) {
      reseedButton.style.display = window.__SEED__?.entries?.length ? '' : 'none';
    }
    renderTrash();
    renderSnapshots();
    renderQuickFill();
    renderSyncDoctor();
    if (!state.imageDiagnostics) scanImageDiagnostics();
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
  function renderCurrentView() {
    if (state.tab === 'log') { renderHero(); renderQuickFill(); renderEntryList(); hydrateImages($('#view-log')); }
    if (state.tab === 'stats') renderStats();
    if (state.tab === 'advice') renderAdvice();
    if (state.tab === 'settings') renderSettings();
  }

  function switchTab(tab) {
    state.tab = tab;
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));
    document.body.classList.toggle('coach-open', tab === 'advice');
    renderCurrentView();
    syncCoachViewport();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function syncCoachViewport() {
    const vv = window.visualViewport;
    const height = vv ? vv.height : window.innerHeight;
    document.documentElement.style.setProperty('--app-height', `${Math.round(height)}px`);

    const active = document.activeElement;
    const typing = !!active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT');
    const keyboardOpen = state.tab === 'advice'
      && typing
      && window.innerHeight - height > 72;
    document.body.classList.toggle('keyboard-open', keyboardOpen);

    if (keyboardOpen) {
      requestAnimationFrame(() => scrollCoachToBottom(true));
    }
  }

  function renderTrash() {
    const box = $('#trashList');
    if (!box) return;
    const trash = state.trash || [];
    const tombs = Object.entries(state.tombs || {}).sort((a, b) => (a[0] < b[0] ? 1 : -1));
    $('#trashSummary').textContent = trash.length
      ? `${trash.length} 天记录在本机回收站；删除图片会保留在本机缓存中，恢复记录时仍可查看。`
      : '回收站为空。删除的日期会先保留在这里，提交同步后其他设备也会按删除标记处理。';

    const trashHtml = trash.length ? trash.slice(0, 30).map((e) => {
      const bits = [];
      if (e.strength?.length) bits.push(`${e.strength.length} 个动作`);
      if (e.cardio?.length) bits.push(`${e.cardio.length} 项有氧`);
      if (e.images?.length) bits.push(`${e.images.length} 张图`);
      return `<div class="trash-item">
        <div><b>${esc(e.date)}</b><span>${esc(bits.join(' · ') || '仅备注/图片')}</span></div>
        <div class="btn-row">
          <button class="mini-btn primary" data-trash-act="restore" data-id="${e.id}">恢复</button>
          <button class="mini-btn danger" data-trash-act="purge" data-id="${e.id}">彻底删除</button>
        </div>
      </div>`;
    }).join('') : '<div class="hint">没有可恢复的删除副本。</div>';

    const tombHtml = tombs.length ? `<div class="tomb-list">
      <div class="accent-head">已同步删除标记（${tombs.length}）</div>
      ${tombs.slice(0, 20).map(([date, at]) => {
        const copy = trash.find((e) => e.originalDate === date || e.date === date);
        return `<div class="tomb-item"><span>${esc(date)}</span><em>${esc(String(at || '').slice(0, 16).replace('T', ' '))}</em>${copy ? `<button class="mini-btn" data-trash-act="restore" data-id="${copy.id}">恢复副本</button>` : '<span class="dim">远端历史可找回</span>'}</div>`;
      }).join('')}
    </div>` : '';

    box.innerHTML = trashHtml + tombHtml;
  }

  async function handleTrashAction(ev) {
    const btn = ev.target.closest('[data-trash-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    const item = state.trash.find((e) => e.id === id);
    if (!item) return;

    if (btn.dataset.trashAct === 'restore') {
      const result = CF.restoreTrashEntry(state.entries, state.trash, id);
      state.entries = result.entries;
      state.trash = result.trash;
      if (state.tombs[item.date]) delete state.tombs[item.date];
      const restored = state.entries.find((e) => e.id === result.restored?.id) || result.restored;
      if (restored) restored.editedAt = new Date().toISOString();
      save();
      schedulePush();
      renderTrash();
      renderHero();
      renderEntryList();
      renderStats();
      toast(result.mergedWith ? `已合并恢复到 ${item.date}` : `已恢复 ${item.date}`);
      return;
    }

    const ok = await askConfirm({
      title: `彻底删除 ${item.date}？`,
      message: '将删除本机回收站副本和已缓存图片；若之前已经同步删除，远端仓库当前版本也不会保留该日期文件。此操作不可撤销。',
      okText: '彻底删除',
    });
    if (!ok) return;
    for (const img of item.images || []) {
      try { await imgDB.del(img.id || `remote:${img.path}`); } catch (_) { /* 忽略不存在的缓存 */ }
    }
    state.trash = state.trash.filter((e) => e.id !== id);
    save();
    renderTrash();
    toast('已彻底删除');
  }

  function readSnapshots() {
    try {
      const raw = localStorage.getItem(SNAPSHOT_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function formatSnapshotTime(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value || '未知时间');
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function renderSnapshots() {
    const box = $('#snapshotList');
    if (!box) return;
    const list = readSnapshots();
    $('#snapshotSummary').textContent = list.length
      ? `本机保留最近 ${list.length} 份快照；恢复前会再保存当前状态，图片二进制不在快照内。`
      : '暂无自动快照。保存、删除、清空、导入或恢复记录时会自动生成。';
    box.innerHTML = list.length ? list.map((snap, index) => `
      <div class="trash-item">
        <div>
          <b>${esc(formatSnapshotTime(snap.at))}</b>
          <span>${esc(snap.reason || '自动快照')} · ${Array.isArray(snap.entries) ? snap.entries.length : 0} 天记录${Array.isArray(snap.trash) ? ` · 回收站 ${snap.trash.length} 天` : ''}</span>
        </div>
        <div class="btn-row">
          <button class="mini-btn primary" data-snapshot-act="restore" data-index="${index}">恢复</button>
        </div>
      </div>`).join('') : '<div class="hint">没有可恢复的快照。</div>';
  }

  async function handleSnapshotAction(ev) {
    const btn = ev.target.closest('[data-snapshot-act]');
    if (!btn || btn.dataset.snapshotAct !== 'restore') return;
    const index = Number(btn.dataset.index);
    const snap = readSnapshots()[index];
    if (!snap || !Array.isArray(snap.entries)) {
      toast('快照不存在或已损坏');
      return;
    }

    const ok = await askConfirm({
      title: `恢复 ${formatSnapshotTime(snap.at)} 的快照？`,
      message: '当前训练记录、删除标记和回收站会被快照内容替换；恢复前会自动再保存一份当前状态，之后仍可恢复。已缓存图片不会被删除。',
      okText: '恢复快照',
      danger: false,
    });
    if (!ok) return;

    const beforeEntries = JSON.parse(JSON.stringify(state.entries));
    const beforeTombs = JSON.parse(JSON.stringify(state.tombs || {}));
    const beforeTrash = JSON.parse(JSON.stringify(state.trash || []));
    persistSnapshot('恢复快照前');

    state.entries = snap.entries.map(normalizeEntry);
    state.tombs = snap.tombstones && typeof snap.tombstones === 'object' ? snap.tombstones : {};
    if (Array.isArray(snap.trash)) state.trash = snap.trash.map(normalizeEntry);
    save();
    schedulePush();
    renderSnapshots();
    renderTrash();
    renderHero();
    renderEntryList();
    renderStats();
    renderQuickFill();
    showUndo('已恢复快照，可撤销本次恢复', () => {
      state.entries = beforeEntries;
      state.tombs = beforeTombs;
      state.trash = beforeTrash;
      save();
      schedulePush();
      renderSnapshots();
      renderTrash();
      renderHero();
      renderEntryList();
      renderStats();
      renderQuickFill();
      toast('已撤销快照恢复');
    }, 10000);
    toast('快照已恢复');
  }

  // ---------- 交互 ----------
  function bind() {
    $$('.tab').forEach((b) => b.onclick = () => switchTab(b.dataset.tab));
    $('#trashList')?.addEventListener('click', handleTrashAction);
    $('#snapshotList')?.addEventListener('click', handleSnapshotAction);
    $('#quickFill')?.addEventListener('click', handleQuickFillClick);
    $('#coachThread')?.addEventListener('click', handleCoachAction);

    $$('#themeMode [data-theme]').forEach((btn) => {
      btn.onclick = () => {
        state.settings.theme = btn.dataset.theme;
        applyTheme();
        save();
        renderSettings();
        renderCurrentView();
      };
    });
    $$('#palettePicker [data-palette]').forEach((btn) => {
      btn.onclick = () => {
        const palette = PALETTE_THEMES.find((item) => item.id === btn.dataset.palette);
        state.settings.palette = btn.dataset.palette;
        if (palette) state.settings.accent = palette.accent;
        applyTheme();
        save();
        renderSettings();
        renderCurrentView();
      };
    });
    $$('#accentPicker [data-accent]').forEach((btn) => {
      btn.onclick = () => {
        state.settings.accent = btn.dataset.accent;
        applyTheme();
        save();
        renderSettings();
        renderCurrentView();
      };
    });
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if ((state.settings.theme || 'dark') === 'system') {
          applyTheme();
          renderCurrentView();
        }
      });
    }

    $('#entryDate').value = CF.todayISO();
    $('#btnToday').onclick = () => { $('#entryDate').value = CF.todayISO(); };

    $('#fileInput').onchange = async (ev) => {
      const files = Array.from(ev.target.files || []);
      let added = 0;
      for (const f of files) {
        if (!f.type.startsWith('image/')) continue;
        const duplicate = state.draftImages.some((img) => img.name === f.name && img.size === f.size && img.lastModified === f.lastModified);
        if (duplicate) continue;
        const prepared = await prepareImageForStorage(f);
        const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        try {
          await imgDB.put(id, prepared.displayBlob, f.name, {
            uploadBlob: prepared.uploadBlob,
            thumbBlob: prepared.thumbBlob,
          });
        } catch (dbError) {
          console.warn('图片写入 IndexedDB 失败', dbError);
          toast('本机图片空间不足，本次仅在当前页面保留预览；请先同步或清理旧截图。');
        }
        state.draftImages.push({
          id,
          name: f.name,
          size: f.size,
          lastModified: f.lastModified,
          previewUrl: URL.createObjectURL(prepared.thumbBlob || prepared.displayBlob),
        });
        added += 1;
      }
      state.draft = state.draft || emptyDraft($('#entryDate').value);
      renderDraft();
      ev.target.value = '';
      if (added) {
        $('#aiParseStatus').textContent = `已加入 ${added} 张截图，保存时自动整理`;
        toast(`已加入 ${added} 张截图`);
      }
      updateSaveButton();
    };

    $('#btnSave').onclick = handleSaveClick;
    $('#btnClear').onclick = () => {
      state.draft = emptyDraft($('#entryDate').value);
      state.draftImages = [];
      state.editingId = null;
      lastAIInputText = null;
      lastAIInputSig = null;
      structuredTouched = false;
      $('#entryText').value = '';
      $('#aiParseStatus').textContent = '';
      renderDraft();
      updateSaveButton();
    };
    $('#entryText').addEventListener('input', () => updateSaveButton());

    // 草稿编辑（事件委托）
    $('#parsePreview').addEventListener('input', (ev) => {
      const t = ev.target;
      const d = state.draft;
      if (!d) return;
      structuredTouched = true;
      updateSaveButton();
      if (t.dataset.f === 'strengthMin') {
        d.strengthSec = t.value === '' ? null : Math.max(0, Number(t.value) || 0) * 60;
        return;
      }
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
      if (act !== 'del-image') structuredTouched = true;
      renderDraft();
      updateSaveButton();
    });

    // 记录列表操作
    $('#entryList').addEventListener('click', async (ev) => {
      if (ev.target.closest('.thumb')) return;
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
          message: `${detail}删除后会进入本机回收站，可短期撤销或在设置中恢复；若已开启 GitHub 同步，下次提交会同步删除对应日期文件。`,
          okText: '确认删除',
        });
        if (!ok) return;

        const beforeEntries = JSON.parse(JSON.stringify(state.entries));
        const beforeTombs = JSON.parse(JSON.stringify(state.tombs));
        persistSnapshot(`删除 ${entry.date}`);
        for (const img of entry.images || []) {
          const key = imageCacheKey(img);
          const thumbCacheKey = `thumb:${key}`;
          const cachedUrl = key && imageUrlCache.get(thumbCacheKey);
          if (cachedUrl) {
            URL.revokeObjectURL(cachedUrl);
            imageUrlCache.delete(thumbCacheKey);
          }
          const fullCacheKey = `full:${key}`;
          const fullUrl = key && fullImageUrlCache.get(fullCacheKey);
          if (fullUrl) {
            URL.revokeObjectURL(fullUrl);
            fullImageUrlCache.delete(fullCacheKey);
          }
        }
        const moved = CF.moveEntryToTrash(state.entries, state.trash, entry);
        state.entries = moved.entries;
        state.trash = moved.trash;
        state.tombs[entry.date] = new Date().toISOString();
        if (state.editingId === id) {
          state.editingId = null;
          state.draft = emptyDraft($('#entryDate').value);
          state.draftImages = [];
          lastAIInputText = null;
          lastAIInputSig = null;
          structuredTouched = false;
          $('#entryText').value = '';
          renderDraft();
          updateSaveButton();
        }
        save();
        schedulePush();
        renderEntryList();
        renderHero();
        renderTrash();
        showUndo(`已删除 ${entry.date}，可在 8 秒内撤销`, async () => {
          state.entries = beforeEntries;
          state.tombs = beforeTombs;
          state.trash = state.trash.filter((x) => x.id !== id);
          save();
          schedulePush();
          renderEntryList();
          renderHero();
          renderTrash();
          toast('已撤销删除');
        });
      }
      if (b.dataset.act === 'edit-entry') {
        state.draft = JSON.parse(JSON.stringify(entry));
        state.editingId = id;
        state.draftImages = [];
        lastAIInputText = null;
        lastAIInputSig = null;
        structuredTouched = true;
        $('#entryDate').value = entry.date;
        $('#entryText').value = (entry.notes || []).join('\n');
        $('#aiParseStatus').textContent = '正在编辑已有记录，修改后直接保存即可。';
        renderDraft();
        updateSaveButton();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        toast('已载入到上方编辑区');
      }
    });

    $('#shotStrip').addEventListener('click', (ev) => {
      const img = ev.target.closest('img');
      if (img && img.src) {
        ev.preventDefault();
        ev.stopPropagation();
        openLightbox(img.src);
      }
    });
    $('#entryList').addEventListener('click', async (ev) => {
      const thumb = ev.target.closest('.thumb');
      if (!thumb || thumb.classList.contains('missing')) return;
      const box = thumb.closest('[data-images]');
      const index = Number(thumb.dataset.index);
      const entry = box ? state.entries.find((e) => e.id === box.dataset.images) : null;
      const image = entry?.images?.[index];
      if (!image) return;

      ev.preventDefault();
      ev.stopPropagation();
      toast('正在加载原图…');
      let url = null;
      try {
        url = await resolveImageUrl(image, { full: true });
      } catch (_) {
        url = null;
      }
      if (url) openLightbox(url);
      else toast('原图暂不可用，可先在同步诊断中从远端缓存或重新上传');
    });

    // 统计
    $$('#periodChips .chip-btn').forEach((b) => b.onclick = () => {
      state.period = b.dataset.period === 'all' ? 'all' : Number(b.dataset.period);
      $$('#periodChips .chip-btn').forEach((x) => x.classList.toggle('active', x === b));
      renderStats();
    });
    $('#runMetricChips')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-run-metric]');
      if (!btn || btn.disabled) return;
      state.runMetric = btn.dataset.runMetric;
      renderStats();
    });
    $('#exSelect').onchange = () => renderStats();
    $('#btnSaveWeight').onclick = saveWeightFromForm;
    $('#weightInput')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') saveWeightFromForm();
    });
    $('#weightFatInput')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') saveWeightFromForm();
    });

    // AI 教练
    $('#btnAI').onclick = runAI;
    $('#aiQuestion')?.addEventListener('input', autoGrowCoachInput);
    $('#aiQuestion')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        runAI();
      }
    });
    $('#coachEffort')?.addEventListener('change', (ev) => {
      coachEffort = ev.target.value || 'high';
      saveCoachConversation();
      renderAdvice();
    });
    $('#btnCoachReset')?.addEventListener('click', resetCoachConversation);
    $('#coachChips')?.addEventListener('click', (ev) => {
      const chip = ev.target.closest('.chip-btn[data-q]');
      if (!chip || coachRunning) return;
      sendCoachMessage(chip.dataset.q);
    });
    bindLightboxGestures();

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
    $('#btnScanImages')?.addEventListener('click', () => { scanImageDiagnostics(); });
    $('#btnRemoteCheck')?.addEventListener('click', () => { scanRemoteDiagnostics(); });
    $('#doctorDetails')?.addEventListener('click', handleDoctorAction);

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
        applyTheme();
        save();
        renderSettings();
        toast('配置已恢复');
      } catch (e) {
        toast(`导入失败：${e.message}`);
      }
      ev.target.value = '';
    };
    $('#btnExportJson').onclick = () => {
      const imageCount = state.entries.reduce((n, e) => n + (e.images?.length || 0), 0);
      const payload = {
        app: 'AIFit',
        version: 2,
        exportedAt: new Date().toISOString(),
        imageCount,
        settings: state.settings,
        entries: state.entries,
        tombstones: state.tombs,
        trash: state.trash,
      };
      const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
      download(blob, `aifit-backup-${CF.todayISO()}.json`);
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
        const validation = CF.validateBackup(data);
        if (!validation.ok) {
          throw new Error(validation.errors.join('；') || '备份结构校验失败');
        }
        const warnText = validation.warnings.length ? `\n注意：${validation.warnings.join('；')}` : '';
        const ok = await askConfirm({
          title: '导入备份并覆盖当前数据？',
          message: `文件中包含 ${validation.entryCount} 天记录、${validation.imageRefs} 个图片引用，当前本机记录会被替换。导入前会自动保留本机快照。${warnText}`,
          okText: '覆盖导入',
        });
        if (!ok) return;
        persistSnapshot('导入备份前');
        const beforeEntries = JSON.parse(JSON.stringify(state.entries));
        state.entries = data.entries.map(normalizeEntry);
        state.tombs = data.tombstones && typeof data.tombstones === 'object' ? data.tombstones : {};
        state.trash = Array.isArray(data.trash) ? data.trash.map(normalizeEntry) : [];
        if (data.settings) state.settings = Object.assign(state.settings, data.settings);
        applyTheme();
        save();
        renderSettings(); renderHero(); renderEntryList(); renderTrash();
        showUndo('备份已导入，可撤销覆盖', () => {
          state.entries = beforeEntries;
          save();
          renderSettings(); renderHero(); renderEntryList(); renderTrash();
        }, 10000);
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
      persistSnapshot('清空全部记录前');
      const beforeEntries = JSON.parse(JSON.stringify(state.entries));
      const deletedAt = new Date().toISOString();
      state.trash = [
        ...state.entries.map((entry) => ({ ...JSON.parse(JSON.stringify(entry)), deletedAt, originalDate: entry.date })),
        ...state.trash,
      ].slice(0, 500);
      state.entries = [];
      save();
      renderHero(); renderEntryList(); renderSettings(); renderTrash();
      showUndo('已清空本机记录，可撤销或到回收站恢复', () => {
        state.entries = beforeEntries;
        state.trash = state.trash.filter((x) => !beforeEntries.some((e) => e.id === x.id));
        save();
        renderHero(); renderEntryList(); renderSettings(); renderTrash();
      }, 10000);
      toast('已清空');
    };
    $('#btnClearImageCache').onclick = clearSyncedImageCache;
    $('#btnRepairImages').onclick = repairHistoricalImages;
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

  async function handleSaveClick() {
    if (state.aiBusy || saveInFlight) return;
    const text = ($('#entryText').value || '').trim();
    const hasInput = !!(text || state.draftImages.length);
    const cfg = aiCfg();
    const aiReady = !!cfg.model && (!!cfg.apiKey || /localhost|127\.0\.0\.1/.test(cfg.base || ''))
      && (!state.draftImages.length || cfg.canVision !== false);
    const sig = currentInputSignature();
    const needAI = aiReady && hasInput && !structuredTouched
      && (!hasStructuredDraft() || sig !== lastAIInputSig);

    if (needAI) {
      const dateBeforeAI = $('#entryDate').value || CF.todayISO();
      const result = await runAIParse();
      if (result === 'cancelled') return;
      if (result) {
        const aiDate = $('#entryDate').value;
        if (aiDate && Math.abs(dateDiffDays(dateBeforeAI, aiDate)) > 7) {
          const confirmed = await askConfirm({
            title: '确认保存日期',
            message: `AI 识别到的日期是 ${aiDate}，与当前选择的 ${dateBeforeAI} 相差较大。${lastDateEvidence ? `识别依据：${lastDateEvidence}。` : ''}确认按 ${aiDate} 保存？取消后草稿仍保留，可手动修改日期。`,
            okText: `按 ${aiDate} 保存`,
            danger: false,
          });
          if (!confirmed) {
            $('#entryDate').value = dateBeforeAI;
            if (state.draft) state.draft.date = dateBeforeAI;
            $('#aiParseStatus').className = 'status';
            $('#aiParseStatus').textContent = '已暂停保存，请确认日期后再点保存。';
            return;
          }
        }
      }
      if (!result) {
        const saveAnyway = await askConfirm({
          title: 'AI 整理未完成',
          message: '可以先把文字和截图原样保存，之后再编辑；是否继续？',
          okText: '原样保存',
        });
        if (!saveAnyway) return;
      }
    }

    saveInFlight = true;
    updateSaveButton('保存中…');
    try {
      saveEntry();
    } finally {
      saveInFlight = false;
      updateSaveButton();
    }
  }

  async function runAIParse() {
    if (state.aiBusy) return false;
    const text = ($('#entryText').value || '').trim();
    if (!state.draftImages.length && !text) {
      toast('先写一段训练描述，或选择截图');
      return false;
    }

    const cfg = aiCfg();
    const ready = !!cfg.model && (!!cfg.apiKey || /localhost|127\.0\.0\.1/.test(cfg.base || ''));
    if (!ready) {
      $('#aiParseStatus').className = 'status bad';
      $('#aiParseStatus').textContent = '未配置 AI Key，将按原文和截图保存。';
      return false;
    }
    if (state.draftImages.length && cfg.canVision === false) {
      $('#aiParseStatus').className = 'status bad';
      $('#aiParseStatus').textContent = '当前模型不支持图片，将按原文和截图保存。';
      return false;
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
      if (!ok) return 'cancelled';
    }

    state.aiBusy = true;
    updateSaveButton('AI 解析中…');
    $('#aiParseStatus').className = 'status';
    $('#aiParseStatus').textContent = state.draftImages.length
      ? '正在结合文字和截图解析，推理模型可能需要几十秒…'
      : '正在整理文字记录…';

    try {
      const json = await AI.extractTraining(cfg, {
        text,
        selectedDate: $('#entryDate').value || CF.todayISO(),
        images: await Promise.all(state.draftImages.map((i) => draftImageDataUrl(i))),
      });
      lastDateEvidence = String(json.dateReason || json.dateEvidence || json.dateSource || '').slice(0, 160);
      if (json.empty) throw new Error('没有识别到训练数据，请补充距离、组次或截图');
      const parsed = draftFromAI(json, $('#entryDate').value);
      state.draft = parsed;
      $('#entryDate').value = parsed.date;
      lastAIInputText = text;
      lastAIInputSig = currentInputSignature();
      structuredTouched = false;
      renderDraft();
      $('#aiParseStatus').className = 'status good';
      $('#aiParseStatus').textContent = '解析完成，正在保存…';
      return true;
    } catch (e) {
      $('#aiParseStatus').className = 'status bad';
      $('#aiParseStatus').textContent = `解析失败：${e.message}`;
      toast(`解析失败：${e.message}`);
      return false;
    } finally {
      state.aiBusy = false;
      updateSaveButton();
    }
  }

  function draftFromAI(json, fallbackDate) {
    const parsed = emptyDraft(fallbackDate || $('#entryDate').value);
    if (json.date && /^\d{4}-\d{2}-\d{2}$/.test(json.date)) parsed.date = json.date;
    const strengthMinutes = Number(json.strengthMinutes ?? json.strengthMin ?? json.strengthDurationMin ?? json.durationMin);
    const strengthSeconds = Number(json.strengthSec ?? json.strengthDurationSec);
    if (Number.isFinite(strengthSeconds) && strengthSeconds > 0) parsed.strengthSec = Math.round(strengthSeconds);
    else if (Number.isFinite(strengthMinutes) && strengthMinutes > 0) parsed.strengthSec = Math.round(strengthMinutes * 60);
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
    if (!d) { toast('没有可保存的内容'); return false; }
    const date = $('#entryDate').value || CF.todayISO();
    d.date = date;
    const typed = ($('#entryText').value || '').trim();
    const textConsumedByAI = lastAIInputText !== null && typed === lastAIInputText;
    if (typed && !textConsumedByAI && !(d.notes || []).includes(typed)) {
      d.notes = [...(d.notes || []), typed].slice(0, 12);
    }
    const hasContent = d.strength.length || d.cardio.length || Object.keys(d.body).length || state.draftImages.length || d.notes.length;
    if (!hasContent) { toast('内容还是空的'); return false; }
    const images = state.draftImages.map((i) => ({ id: i.id, name: i.name }));
    const beforeEntries = JSON.parse(JSON.stringify(state.entries));
    persistSnapshot(`保存 ${date} 前`);

    let target = null;
    let savedId = null;
    if (state.editingId) target = state.entries.find((e) => e.id === state.editingId);
    if (!target) target = state.entries.find((e) => e.date === date);

    if (target) {
      savedId = target.id;
      target.date = date;
      target.strength = mergeStrength(target.strength, d.strength);
      target.cardio = mergeCardio(target.cardio, d.cardio);
      target.body = Object.assign({}, target.body, d.body);
      if (state.editingId) target.strengthSec = d.strengthSec ?? null;
      else if (d.strengthSec) target.strengthSec = (Number(target.strengthSec) || 0) + d.strengthSec;
      target.notes = [...new Set([...(target.notes || []), ...(d.notes || [])])].slice(0, 12);
      target.images = [...(target.images || []), ...images];
      target.editedAt = new Date().toISOString();
    } else {
      const created = normalizeEntry({
        date, strengthSec: d.strengthSec, strength: d.strength, cardio: d.cardio,
        body: d.body, notes: d.notes, images,
        id: `e-${Date.now()}`, editedAt: new Date().toISOString(),
      });
      savedId = created.id;
      state.entries.push(created);
    }
    if (!save()) {
      toast('保存失败：本地存储不可用或空间不足，内容未清空');
      return false;
    }
    state.draft = emptyDraft(date);
    state.draftImages = [];
    state.editingId = null;
    lastAIInputText = null;
    lastAIInputSig = null;
    lastDateEvidence = '';
    structuredTouched = false;
    $('#entryText').value = '';
    $('#aiParseStatus').textContent = '';
    renderDraft();
    updateSaveButton();
    renderHero();
    renderQuickFill();
    renderEntryList({ focusDate: date, openId: savedId });
    hydrateImages($('#view-log'));
    toast(target ? `已合并到 ${date} 的记录` : `已保存到 ${date}`);
    schedulePush();
    showUndo(`已保存 ${date}`, () => {
      state.entries = beforeEntries.map((e) => (e.date === date
        ? { ...e, editedAt: new Date().toISOString() }
        : e));
      save();
      schedulePush();
      renderHero();
      renderEntryList();
      renderStats();
      toast('已撤销本次保存');
    });
    return true;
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

  const MAX_UPLOAD_IMAGE_BYTES = 900 * 1024;
  const GITHUB_IMAGE_HARD_LIMIT = 1000 * 1024;
  const MAX_LOCAL_IMAGE_BYTES = 30 * 1024 * 1024;

  function loadImageFromBlob(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(e);
      };
      img.src = url;
    });
  }

  let webpEncodeSupported = null;
  function supportsWebPEncoding() {
    if (webpEncodeSupported !== null) return Promise.resolve(webpEncodeSupported);
    return new Promise((resolve) => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 2;
        const url = canvas.toDataURL('image/webp', 0.8);
        webpEncodeSupported = url.startsWith('data:image/webp');
      } catch (_) {
        webpEncodeSupported = false;
      }
      resolve(webpEncodeSupported);
    });
  }

  function canvasToImageBlob(canvas, quality, type = 'image/jpeg') {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('图片编码失败'));
      }, type, quality);
    });
  }

  async function drawImageToCanvas(img, maxWidth, maxHeight = 14000) {
    const scale = Math.min(
      1,
      maxWidth / Math.max(1, img.naturalWidth || img.width),
      maxHeight / Math.max(1, img.naturalHeight || img.height),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  async function compressImageForUpload(sourceBlob) {
    if (!sourceBlob) throw new Error('图片为空');
    if (sourceBlob.size <= MAX_UPLOAD_IMAGE_BYTES
      && /^image\/(jpe?g|png|webp|gif)$/i.test(sourceBlob.type || '')) {
      return sourceBlob;
    }

    const img = await loadImageFromBlob(sourceBlob);
    const originalWidth = img.naturalWidth || img.width;
    const originalHeight = img.naturalHeight || img.height;
    const maxEdge = 12000;
    const initialScale = Math.min(1, maxEdge / Math.max(originalWidth, originalHeight));
    const scales = [1, 0.9, 0.8, 0.7, 0.6, 0.5]
      .map((s) => s * initialScale)
      .filter((s, i, arr) => s > 0 && arr.indexOf(s) === i)
      .sort((a, b) => b - a);
    const qualities = [0.92, 0.88, 0.84, 0.8, 0.74, 0.68, 0.62, 0.55];
    let lastBlob = sourceBlob;

    // 先在原分辨率下降 JPEG 质量，尽量保留长截图文字细节；仍过大再缩尺寸。
    for (const scale of scales) {
      const targetWidth = Math.max(1, Math.round(originalWidth * scale));
      const canvas = await drawImageToCanvas(img, targetWidth, maxEdge);
      for (const quality of qualities) {
        const blob = await canvasToImageBlob(canvas, quality, 'image/jpeg');
        lastBlob = blob;
        if (blob.size <= MAX_UPLOAD_IMAGE_BYTES) return blob;
      }
    }
    return lastBlob;
  }

  async function makeThumbnailBlob(sourceBlob) {
    try {
      const img = await loadImageFromBlob(sourceBlob);
      const canvas = await drawImageToCanvas(img, 520, 2200);
      return await canvasToImageBlob(canvas, 0.72, 'image/jpeg');
    } catch (_) {
      return null;
    }
  }

  async function prepareImageForStorage(file) {
    const needsConversion = /heic|heif/i.test(`${file.type || ''} ${file.name || ''}`)
      || file.size > MAX_LOCAL_IMAGE_BYTES;
    let displayBlob = file;

    if (needsConversion) {
      try {
        const img = await loadImageFromBlob(file);
        const canvas = await drawImageToCanvas(img, 2000, 14000);
        const outputType = await supportsWebPEncoding() ? 'image/webp' : 'image/jpeg';
        displayBlob = await canvasToImageBlob(canvas, 0.92, outputType);
      } catch (_) {
        displayBlob = file;
      }
    }

    let uploadBlob = displayBlob;
    try {
      uploadBlob = await compressImageForUpload(displayBlob);
    } catch (_) {
      uploadBlob = displayBlob;
    }
    const thumbBlob = await makeThumbnailBlob(displayBlob);
    return { displayBlob, uploadBlob, thumbBlob };
  }

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  async function draftImageDataUrl(item) {
    if (item.dataUrl) return item.dataUrl;
    const rec = item.id ? await imgDB.get(item.id) : null;
    let blob = rec?.uploadBlob || rec?.blob;
    if (!blob && item.previewUrl) {
      const res = await fetch(item.previewUrl);
      blob = await res.blob();
    }
    if (!blob) throw new Error('截图不在本机');
    if (blob.size > 1.4 * 1024 * 1024) blob = await compressImageForUpload(blob);
    return blobToDataURL(blob);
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

  function formatSyncTime(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function localDirtyDates(base) {
    return state.entries
      .filter((entry) => {
        const path = CFDay.pathFor(base, entry.date);
        const knownHash = state.entryHash[entry.date];
        return !state.daySha[path] || !knownHash || knownHash !== entryFp(entry);
      })
      .map((entry) => entry.date)
      .sort();
  }

  async function clearSyncedImageCache() {
    if (!window.indexedDB) { toast('当前环境不支持图片缓存'); return; }
    const base = syncCfg().path || 'data/workouts';
    const dirtyDates = new Set(localDirtyDates(base));
    const byId = new Map();
    const byPath = new Map();
    state.entries.forEach((entry) => {
      (entry.images || []).forEach((raw) => {
        const img = typeof raw === 'string' ? { path: raw } : raw;
        const ref = { id: img.id, path: img.path, date: entry.date };
        if (img.id) byId.set(img.id, ref);
        if (img.path) byPath.set(img.path, ref);
      });
    });

    let records = [];
    try {
      records = await imgDB.all();
    } catch (e) {
      toast(`读取图片缓存失败：${e.message}`);
      return;
    }

    let deleted = 0;
    let skipped = 0;
    let bytes = 0;
    for (const rec of records) {
      const remotePath = String(rec.id || '').startsWith('remote:') ? rec.id.slice('remote:'.length) : '';
      const ref = remotePath ? byPath.get(remotePath) : byId.get(rec.id);
      const path = ref?.path || remotePath;
      if (!CF.canClearImageCache({ path }, { date: ref?.date, dirtyDates })) {
        skipped += 1;
        continue;
      }
      const size = (rec.blob?.size || 0) + (rec.uploadBlob?.size || 0) + (rec.thumbBlob?.size || 0);
      try {
        await imgDB.del(rec.id);
        bytes += size;
        deleted += 1;
        [`thumb:${rec.id}`, `full:${rec.id}`, `thumb:${path}`, `full:${path}`].forEach((cacheKey) => {
          const url = imageUrlCache.get(cacheKey) || fullImageUrlCache.get(cacheKey);
          if (url) URL.revokeObjectURL(url);
          imageUrlCache.delete(cacheKey);
          fullImageUrlCache.delete(cacheKey);
        });
      } catch (_) {
        skipped += 1;
      }
    }

    state.imageDiagnostics = null;
    scanImageDiagnostics();
    if (deleted) toast(`已清理 ${deleted} 张已同步图片缓存，约释放 ${CF.formatBytes(bytes)}`);
    else toast(skipped ? '没有可安全清理的图片：未同步或待提交图片已保留' : '本机没有可清理的远端图片缓存');
  }

  function collectImageRefs() {
    const byId = new Map();
    const byPath = new Map();
    const addEntry = (entry, inTrash = false) => {
      if (!entry) return;
      (entry.images || []).forEach((raw) => {
        const img = typeof raw === 'string' ? { path: raw } : raw;
        if (!img) return;
        const ref = { entry, img, date: entry.date, inTrash };
        if (img.id) byId.set(img.id, ref);
        if (img.path) byPath.set(img.path, ref);
      });
    };
    state.entries.forEach((entry) => addEntry(entry, false));
    (state.trash || []).forEach((entry) => addEntry(entry, true));
    return { byId, byPath };
  }

  async function sha256Hex(blob) {
    try {
      if (!window.crypto?.subtle || !blob) return null;
      const buffer = await blob.arrayBuffer();
      const digest = await window.crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch (_) {
      return null;
    }
  }

  function revokeImageRecordUrls(rec, ref) {
    const path = ref?.img?.path
      || (String(rec.id || '').startsWith('remote:') ? rec.id.slice('remote:'.length) : '');
    const id = ref?.img?.id || (!String(rec.id || '').startsWith('remote:') ? rec.id : '');
    [id, path].filter(Boolean).forEach((key) => {
      [`thumb:${key}`, `full:${key}`].forEach((cacheKey) => {
        const url = imageUrlCache.get(cacheKey) || fullImageUrlCache.get(cacheKey);
        if (url) URL.revokeObjectURL(url);
        imageUrlCache.delete(cacheKey);
        fullImageUrlCache.delete(cacheKey);
      });
    });
  }

  let imageRepairBusy = false;
  async function repairHistoricalImages() {
    if (imageRepairBusy) return;
    if (state.syncBusy) {
      toast('正在同步，请等当前提交结束后再修复图片');
      return;
    }

    const ok = await askConfirm({
      title: '压缩修复历史图片？',
      message: '将逐张处理本机图片缓存：压缩大图、用压缩图替换重复的高清展示缓存，并补齐列表缩略图。若图片已有远端路径且压缩结果与远端大小明显不同，会标记为待更新，下次提交时覆盖同名文件。当前原图字节不会保留，建议先确认重要图片已同步或导出备份。',
      okText: '开始修复',
      danger: false,
    });
    if (!ok) return;

    imageRepairBusy = true;
    const button = $('#btnRepairImages');
    const status = $('#imageRepairStatus');
    if (button) button.disabled = true;
    if (status) status.textContent = '正在读取本机图片…';

    let records = [];
    try {
      records = await imgDB.all();
    } catch (e) {
      if (status) status.textContent = `读取图片缓存失败：${e.message}`;
      if (button) button.disabled = false;
      imageRepairBusy = false;
      return;
    }

    const refs = collectImageRefs();
    let changed = 0;
    let failed = 0;
    let pendingRemote = 0;
    let generatedThumbs = 0;
    let reclaimedBytes = 0;

    try {
      for (let index = 0; index < records.length; index += 1) {
        const rec = records[index];
        if (status) status.textContent = `正在修复图片 ${index + 1}/${records.length}…`;
        const info = CF.imageRepairInfo(rec);
        if (!info.candidate) continue;

        try {
          const source = rec.uploadBlob || rec.blob;
          if (!source) continue;

          const beforeMainBytes = (rec.blob?.size || 0) + (rec.uploadBlob?.size || 0);
          const sourceSha = await sha256Hex(source);
          let uploadBlob = rec.uploadBlob || null;
          let displayBlob = rec.blob || null;
          let thumbBlob = rec.thumbBlob || null;
          const uploadBytesBefore = uploadBlob?.size || 0;

          if (info.reasons.includes('compress') && !uploadBlob) {
            uploadBlob = await compressImageForUpload(source);
          }
          if (
            uploadBlob && displayBlob
            && displayBlob.size > uploadBlob.size * 1.15
            && displayBlob.size - uploadBlob.size > 200 * 1024
          ) {
            displayBlob = uploadBlob;
          } else if (!displayBlob && uploadBlob) {
            displayBlob = uploadBlob;
          }
          if (!thumbBlob) {
            thumbBlob = await makeThumbnailBlob(uploadBlob || displayBlob);
            if (thumbBlob) generatedThumbs += 1;
          }

          const afterMainBytes = (displayBlob?.size || 0) + (uploadBlob?.size || 0);
          reclaimedBytes += Math.max(0, beforeMainBytes - afterMainBytes);
          const compressedSha = await sha256Hex(uploadBlob || displayBlob);
          const repairedAt = new Date().toISOString();

          await imgDB.put(rec.id, displayBlob || uploadBlob, rec.name, {
            createdAt: rec.createdAt || Date.now(),
            uploadBlob,
            thumbBlob,
            contentType: (uploadBlob || displayBlob)?.type || rec.contentType || 'image/jpeg',
            repairedAt,
            originalBytes: info.sourceBytes,
            compressedBytes: uploadBlob?.size || displayBlob?.size || 0,
            originalSha256: sourceSha,
            compressedSha256: compressedSha,
          });

          const remotePath = String(rec.id || '').startsWith('remote:')
            ? rec.id.slice('remote:'.length)
            : '';
          const ref = refs.byId.get(rec.id) || (remotePath ? refs.byPath.get(remotePath) : null);
          const uploadBytesChanged = Math.abs((uploadBlob?.size || 0) - uploadBytesBefore) > 32 * 1024;
          if (ref?.img && (uploadBytesChanged || info.reasons.includes('compress'))) {
            const img = ref.img;
            const remoteSize = Number(img.size) || 0;
            const compressedSize = uploadBlob?.size || displayBlob?.size || 0;
            const remoteLooksDifferent = img.path
              && (!remoteSize || Math.abs(compressedSize - remoteSize) > Math.max(64 * 1024, remoteSize * 0.05));

            img.localSha256 = compressedSha;
            img.repairStats = {
              at: repairedAt,
              sourceBytes: info.sourceBytes,
              compressedBytes: compressedSize,
              beforeSha256: sourceSha,
              afterSha256: compressedSha,
            };
            if (remoteLooksDifferent) {
              img.repairPending = true;
              pendingRemote += 1;
            }
            if (ref.entry && !ref.inTrash) ref.entry.editedAt = repairedAt;
            revokeImageRecordUrls(rec, ref);
          } else {
            revokeImageRecordUrls(rec, ref);
          }

          changed += 1;
        } catch (e) {
          failed += 1;
          console.warn('历史图片修复失败', rec.id, e);
        }
      }

      if (changed) save();
      state.imageDiagnostics = null;
      scanImageDiagnostics();
      const summary = `修复完成：处理 ${changed} 张，生成缩略图 ${generatedThumbs} 张，本机展示/上传缓存约减少 ${CF.formatBytes(reclaimedBytes)}${pendingRemote ? `；${pendingRemote} 张将在下次同步时更新远端` : ''}${failed ? `；${failed} 张失败` : ''}。`;
      if (status) status.textContent = summary;
      toast(failed ? `完成，但有 ${failed} 张图片处理失败` : '历史图片修复完成');
    } finally {
      imageRepairBusy = false;
      if (button) button.disabled = false;
    }
  }

  async function scanImageDiagnostics() {
    if (state.imageScanBusy) return;
    state.imageScanBusy = true;
    renderSyncDoctor();
    try {
      let refs = 0;
      let withPath = 0;
      let pending = 0;
      let legacyPaths = 0;
      const localCandidates = [];
      const remoteCandidates = [];
      const seenRemote = new Set();

      state.entries.forEach((entry) => {
        (entry.images || []).forEach((raw) => {
          if (!raw) return;
          refs += 1;
          const img = typeof raw === 'string' ? { path: raw, name: raw } : raw;
          const name = img.name || (img.path ? img.path.split('/').pop() : '未命名图片');
          if (img.path) {
            withPath += 1;
            const legacy = String(img.path).startsWith('images/');
            if (legacy) legacyPaths += 1;
            if (!seenRemote.has(img.path)) {
              seenRemote.add(img.path);
              remoteCandidates.push({
                id: img.id || '',
                path: img.path,
                name,
                date: entry.date,
                legacy,
                size: img.size || 0,
                sha: img.sha || '',
              });
            }
          } else {
            pending += 1;
            localCandidates.push({
              id: img.id || '',
              path: '',
              hasDataUrl: !!img.dataUrl,
              name,
              date: entry.date,
              size: img.size || 0,
            });
          }
        });
      });

      const records = await imgDB.all();
      const localIds = new Set(records.map((r) => r.id));
      let localBytes = 0;
      records.forEach((r) => {
        localBytes += (r.blob && r.blob.size) || 0;
        localBytes += (r.uploadBlob && r.uploadBlob.size) || 0;
      });

      const hasLocalImage = (item) => item.hasDataUrl
        || (item.id && localIds.has(item.id));
      const missingAll = localCandidates.filter((item) => !hasLocalImage(item));
      const pendingReadyAll = localCandidates.filter((item) => hasLocalImage(item));
      const uncachedRemoteAll = remoteCandidates.filter((item) => {
        if (item.id && localIds.has(item.id)) return false;
        return !localIds.has(`remote:${item.path}`);
      });

      state.imageDiagnostics = {
        refs,
        withPath,
        pending,
        legacyPaths,
        localBytes,
        missingLocal: missingAll.length,
        missingItems: missingAll.slice(0, 5),
        pendingReady: pendingReadyAll.length,
        pendingItems: pendingReadyAll.slice(0, 5),
        uncachedRemote: uncachedRemoteAll.length,
        remoteItems: uncachedRemoteAll.slice(0, 5),
        scannedAt: new Date().toISOString(),
      };
    } catch (e) {
      state.imageDiagnostics = { error: e.message || String(e) };
    } finally {
      state.imageScanBusy = false;
      renderSyncDoctor();
    }
  }

  async function scanRemoteDiagnostics() {
    if (state.remoteScanBusy || state.syncBusy) return;
    if (!syncReadable()) {
      toast('先填写 GitHub 仓库信息');
      return;
    }

    state.remoteScanBusy = true;
    renderSyncDoctor();
    try {
      const cfg = syncCfg();
      const base = CFSync.dayBase(cfg);
      const remote = await CFSync.dayList(cfg);
      const dirtySet = new Set(localDirtyDates(base));
      const days = state.entries.map((entry) => {
        const path = CFDay.pathFor(base, entry.date);
        return {
          date: entry.date,
          path,
          dirty: dirtySet.has(entry.date),
          knownSha: state.daySha[path] || '',
        };
      });
      state.remoteDiagnostics = {
        ...CF.classifyRemoteSync({ remote, days, tombstones: state.tombs }),
        scannedAt: new Date().toISOString(),
        remoteDays: Object.keys(remote).length,
      };
    } catch (e) {
      state.remoteDiagnostics = { error: e.message || String(e), scannedAt: new Date().toISOString() };
    } finally {
      state.remoteScanBusy = false;
      renderSyncDoctor();
    }
  }

  function renderSyncDoctor() {
    const box = $('#syncDoctor');
    if (!box || !window.CF || typeof CF.buildSyncDiagnostics !== 'function') return;

    const cfg = syncCfg();
    const base = CFSync.dayBase(cfg);
    const images = state.imageDiagnostics || {};
    const dirtyDates = localDirtyDates(base);
    const diagnostics = CF.buildSyncDiagnostics({
      config: cfg,
      sync: {
        lastPullAt: formatSyncTime(cfg.lastPullAt),
        lastPushAt: formatSyncTime(cfg.lastPushAt),
        lastSha: cfg.lastSha,
        lastPullError: cfg.lastPullError || '',
        lastPushError: cfg.lastPushError || '',
        lastPullSummary: cfg.lastPullSummary || null,
        lastPushSummary: cfg.lastPushSummary || null,
      },
      local: {
        days: state.entries.length,
        dirtyDays: dirtyDates.length,
        dirtyDates,
      },
      images,
      busy: state.syncBusy,
      queued: autoPushQueued,
    });

    box.hidden = false;
    box.dataset.status = diagnostics.status;
    const summary = $('#doctorSummary');
    if (summary) summary.textContent = diagnostics.summary;

    const stats = $('#doctorStats');
    if (stats) {
      stats.innerHTML = diagnostics.stats.map((item) => `
        <div class="doctor-stat">
          <strong>${item.value}</strong>
          <span>${esc(item.label)}</span>
        </div>
      `).join('');
    }

    const list = $('#doctorList');
    if (list) {
      list.innerHTML = diagnostics.checks.map((item) => `
        <li class="doctor-item ${esc(item.tone)}">
          <i aria-hidden="true"></i>
          <div>
            <strong>${esc(item.label)}</strong>
            <span>${esc(item.detail)}</span>
          </div>
        </li>
      `).join('');
    }

    const details = $('#doctorDetails');
    if (details) {
      details.innerHTML = renderDoctorDetails({
        cfg,
        images,
        dirtyDates,
        remote: state.remoteDiagnostics,
        remoteBusy: state.remoteScanBusy,
      });
    }

    const scanBtn = $('#btnScanImages');
    if (scanBtn) {
      scanBtn.disabled = !!state.imageScanBusy || !!state.remoteScanBusy;
      scanBtn.textContent = state.imageScanBusy ? '扫描中…' : (images.scannedAt ? '重新扫描图片' : '扫描图片');
    }
    const remoteBtn = $('#btnRemoteCheck');
    if (remoteBtn) {
      remoteBtn.disabled = !!state.remoteScanBusy || !!state.syncBusy;
      remoteBtn.textContent = state.remoteScanBusy ? '检查中…' : (state.remoteDiagnostics?.scannedAt ? '重新检查远端' : '检查远端');
    }
  }

  function doctorImageMeta(item) {
    const bits = [];
    if (item.date) bits.push(item.date);
    if (item.size) bits.push(CF.formatBytes(item.size));
    if (item.legacy) bits.push('旧 images/ 路径');
    if (item.sha) bits.push(`SHA ${String(item.sha).slice(0, 7)}`);
    if (item.path) bits.push(item.path);
    return bits.join(' · ');
  }

  function doctorRow(item, tone, badge, actionHtml = '') {
    return `
      <div class="doctor-detail-row ${esc(tone)}">
        <div class="doctor-detail-text">
          <strong>${esc(item.name || '未命名图片')}</strong>
          <span>${esc(doctorImageMeta(item))}</span>
        </div>
        ${badge ? `<em class="doctor-badge">${esc(badge)}</em>` : ''}
        ${actionHtml}
      </div>`;
  }

  function doctorDateChips(dates, limit = 8) {
    const shown = dates.slice(0, limit);
    return `<div class="doctor-date-list">
      ${shown.map((date) => `<span class="doctor-date-chip">${esc(date)}</span>`).join('')}
      ${dates.length > shown.length ? `<span class="doctor-date-more">等 ${dates.length} 天</span>` : ''}
    </div>`;
  }

  function doctorDateGroup({ tone, title, hint, dates, action }) {
    if (!dates || !dates.length) return '';
    const actionHtml = action
      ? `<button class="mini-btn primary" type="button" data-doctor-action="${action.action}">${esc(action.label)}</button>`
      : '';
    return `<div class="doctor-detail-group ${tone}">
      <div class="doctor-detail-head">
        <strong>${esc(title)}（${dates.length}）</strong>
        <span>${esc(hint)}</span>
        ${actionHtml}
      </div>
      ${doctorDateChips(dates)}
    </div>`;
  }

  function renderDoctorDetails({ images, dirtyDates, remote }) {
    const groups = [];

    if (remote?.error) {
      groups.push(`<div class="doctor-detail-group error">
        <div class="doctor-detail-head"><strong>远端检查失败</strong></div>
        <p class="doctor-detail-note">${esc(remote.error)}</p>
      </div>`);
    } else if (remote) {
      groups.push(doctorDateGroup({
        tone: 'error',
        title: '两端都有修改',
        hint: '提交前会先拉取，并按记录更新时间合并。',
        dates: remote.diverged,
        action: syncReady() ? { action: 'push', label: '合并并提交' } : null,
      }));
      groups.push(doctorDateGroup({
        tone: 'warning',
        title: '远端有更新',
        hint: '这些日期在其他设备上更新过，建议先拉取合并。',
        dates: [...(remote.remoteAhead || []), ...(remote.remoteOnly || [])],
        action: syncReadable() ? { action: 'pull', label: '拉取合并' } : null,
      }));
      groups.push(doctorDateGroup({
        tone: 'warning',
        title: '删除待同步',
        hint: '本机删除已记录墓碑，提交后会删除对应远端日期文件。',
        dates: remote.pendingDeletes,
        action: syncReady() ? { action: 'push', label: '提交删除' } : null,
      }));
      groups.push(doctorDateGroup({
        tone: '',
        title: '本机待提交',
        hint: '远端仍是上次同步版本，提交后更新。',
        dates: remote.localAhead,
        action: syncReady() ? { action: 'push', label: '提交同步' } : null,
      }));
      if (remote.remoteDays > 0 && !groups.some(Boolean) && !(dirtyDates || []).length) {
        groups.push(`<div class="doctor-detail-group">
          <div class="doctor-detail-head"><strong>远端日期状态已核对</strong></div>
          <p class="doctor-detail-note">远端共有 ${remote.remoteDays} 天记录，未发现明显分叉或待处理删除。</p>
        </div>`);
      }
    }

    if (images.error) {
      groups.push(`<div class="doctor-detail-group error">
        <div class="doctor-detail-head"><strong>图片扫描失败</strong></div>
        <p class="doctor-detail-note">${esc(images.error)}</p>
      </div>`);
    }

    const missingItems = images.missingItems || [];
    if ((images.missingLocal || 0) > 0) {
      groups.push(`<div class="doctor-detail-group error">
        <div class="doctor-detail-head">
          <strong>缺少原图（${images.missingLocal}）</strong>
          <span>本机和远端路径都不可用，需要重新添加</span>
        </div>
        ${missingItems.map((item) => doctorRow(item, 'error', '需重新添加')).join('')}
        ${images.missingLocal > missingItems.length ? `<p class="doctor-detail-note">另有 ${images.missingLocal - missingItems.length} 张未展开。</p>` : ''}
      </div>`);
    }

    const remoteItems = images.remoteItems || [];
    if ((images.uncachedRemote || 0) > 0 && syncReadable()) {
      groups.push(`<div class="doctor-detail-group">
        <div class="doctor-detail-head">
          <strong>可从远端缓存（${images.uncachedRemote}）</strong>
          <span>旧图或其他设备同步的图片，点击后下载到本机</span>
        </div>
        ${remoteItems.map((item) => {
          const attrs = `data-path="${esc(item.path)}" data-id="${esc(item.id || '')}" data-name="${esc(item.name || '')}"`;
          return doctorRow(item, '', item.legacy ? '旧路径' : '远端', `
            <button class="mini-btn" type="button" data-doctor-action="cache-image" ${attrs}>缓存</button>
          `);
        }).join('')}
        ${images.uncachedRemote > remoteItems.length ? `<p class="doctor-detail-note">另有 ${images.uncachedRemote - remoteItems.length} 张未展开。</p>` : ''}
      </div>`);
    }

    const pendingItems = images.pendingItems || [];
    if ((images.pendingReady || 0) > 0) {
      groups.push(`<div class="doctor-detail-group warning">
        <div class="doctor-detail-head">
          <strong>本机待上传图片（${images.pendingReady}）</strong>
          <span>提交训练记录时会自动压缩并上传</span>
          ${syncReady() ? '<button class="mini-btn primary" type="button" data-doctor-action="push">立即提交</button>' : ''}
        </div>
        ${pendingItems.map((item) => doctorRow(item, 'warning', '待上传')).join('')}
        ${images.pendingReady > pendingItems.length ? `<p class="doctor-detail-note">另有 ${images.pendingReady - pendingItems.length} 张未展开。</p>` : ''}
      </div>`);
    }

    if ((!remote || remote.error) && (dirtyDates || []).length > 0) {
      groups.push(doctorDateGroup({
        tone: 'warning',
        title: '待核对日期',
        hint: '内容变化或缺少上次同步指纹；提交前会先合并远端。',
        dates: dirtyDates,
        action: syncReady() ? { action: 'push', label: '提交同步' } : null,
      }));
    }

    return groups.join('');
  }

  async function handleDoctorAction(event) {
    const button = event.target.closest('[data-doctor-action]');
    if (!button) return;
    const action = button.dataset.doctorAction;

    if (action === 'push') {
      persistSettings();
      doPush(false);
      return;
    }

    if (action === 'pull') {
      persistSettings();
      doPull(false);
      return;
    }

    if (action === 'cache-image') {
      if (!syncReadable()) {
        toast('先填写 GitHub 仓库信息');
        return;
      }
      const { path, id, name } = button.dataset;
      const oldText = button.textContent;
      button.disabled = true;
      button.textContent = '下载中…';
      try {
        const url = await resolveImageUrl({ path, id: id || undefined, name });
        if (!url) throw new Error('图片内容为空');
        toast('已缓存到本机');
        await scanImageDiagnostics();
      } catch (e) {
        button.disabled = false;
        button.textContent = '重试下载';
        toast(`下载失败：${e.message || e}`);
      }
    }
  }

  function syncStatus(text, kind) {
    const el = $('#syncStatus');
    if (!el) return;
    el.textContent = text || '';
    el.className = `status${kind ? ` ${kind}` : ''}`;
  }

  function setSyncProgress(ratio, label) {
    const box = $('#syncProgress');
    if (!box) return;
    const bar = $('#syncProgressBar');
    const labelEl = $('#syncProgressLabel');
    const pctEl = $('#syncProgressPct');
    const indeterminate = ratio == null || !Number.isFinite(ratio);
    const clamped = indeterminate ? 0 : Math.max(0, Math.min(1, ratio));
    box.hidden = false;
    box.classList.toggle('indeterminate', indeterminate);
    if (bar) bar.style.width = indeterminate ? '' : `${Math.round(clamped * 100)}%`;
    if (labelEl && label != null) labelEl.textContent = label;
    if (pctEl) pctEl.textContent = indeterminate ? '' : `${Math.round(clamped * 100)}%`;
  }

  function hideSyncProgress() {
    const box = $('#syncProgress');
    if (!box) return;
    box.hidden = true;
    box.classList.remove('indeterminate');
    const bar = $('#syncProgressBar');
    if (bar) bar.style.width = '0';
    const pctEl = $('#syncProgressPct');
    if (pctEl) pctEl.textContent = '';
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

  /* 批量读取远端变更日文件，并与当前内存数据合并。拉取和推送前合并共用。 */
  async function mergeRemoteDays(cfg, base, remoteTree, options = {}) {
    const files = CFSync.dayMap(remoteTree, base);
    const treeSha = {};
    remoteTree.forEach((n) => { if (n.type === 'blob') treeSha[n.path] = n.sha; });
    const paths = Object.keys(files);
    const pending = paths.filter((p) => state.daySha[p] !== files[p]);

    const fetchedDays = pending.length
      ? await CFSync.dayGetMany(
          cfg,
          pending.map((path) => ({ path, sha: treeSha[path] || files[path] })),
          { onProgress: options.onProgress }
        )
      : [];

    const remoteEntries = [];
    for (let i = 0; i < pending.length; i += 1) {
      const path = pending[i];
      const got = fetchedDays[i];
      if (!got || !got.text) continue;
      let doc = null;
      try { doc = JSON.parse(got.text); } catch (e) { continue; }
      if (!doc || !doc.date) continue;
      const entry = CFDay.docToEntry(doc);
      entry._doc = doc;
      remoteEntries.push(entry);
      state.entryHash[doc.date] = entryFp(entry);
      state.daySha[path] = got.sha || files[path];
      state.dayHash[path] = hashStr(got.text);
    }

    const tombPath = CFDay.tombstonePath(base);
    let remoteTombstones = {};
    if (treeSha[tombPath]) {
      const tombFiles = await CFSync.dayGetMany(
        cfg,
        [{ path: tombPath, sha: treeSha[tombPath] }],
        { chunkSize: 1 }
      );
      const tombGot = tombFiles[0];
      if (tombGot && tombGot.text) {
        try {
          const tombDoc = JSON.parse(tombGot.text);
          remoteTombstones = (tombDoc && tombDoc.tombstones) || {};
        } catch (e) { /* 墓碑文件损坏时不阻塞训练记录同步 */ }
        state.idxSha[tombPath] = tombGot.sha || treeSha[tombPath];
        const tombCanon = canon(tombGot.text);
        if (tombCanon) {
          state.idxCanon[tombPath] = tombCanon;
          state.idxHash[tombPath] = hashStr(tombCanon);
        }
      }
    }

    if (remoteEntries.length || Object.keys(remoteTombstones || {}).length) {
      persistSnapshot('远端合并前');
    }
    const merged = CFSync.merge(
      { entries: state.entries, tombstones: state.tombs },
      { entries: remoteEntries, tombstones: remoteTombstones }
    );
    const diff = CFSync.diff(state.entries, merged.entries);
    applyMerged(merged);
    return { files, treeSha, paths, pending, merged, diff };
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
      strengthSec: e.strengthSec || null,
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
      syncStatus('正在拉取…');
      setSyncProgress(null, '正在连接 GitHub 并获取文件列表…');
    }
    try {
      const pullCfg = syncCfg();
      const base = CFSync.dayBase(pullCfg);
      const tree = await CFSync.tree(pullCfg);
      if (!silent) setSyncProgress(0.1, '正在合并远端变更…');
      const pullResult = await mergeRemoteDays(pullCfg, base, tree, {
        onProgress: (done, total) => {
          if (silent) return;
          syncStatus(`正在读取变更记录 ${done}/${total}…`);
          setSyncProgress(0.12 + 0.76 * (done / Math.max(total, 1)), `读取变更记录 ${done}/${total}`);
        },
      });
      const { files, treeSha, paths, pending, merged, diff: d } = pullResult;

      // 远端索引也读一遍：内容一致就不再写，避免每次提交都改 generatedAt
      try {
        if (!silent) setSyncProgress(0.92, '正在核对索引…');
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
        const indexPaths = Object.keys(localTexts).filter((p) => {
          const remoteSha = treeSha[p];
          return !(remoteSha && state.idxSha[p] === remoteSha && state.idxCanon[p]);
        });
        const fetchedIndexes = indexPaths.length
          ? await CFSync.dayGetMany(
              syncCfg(),
              indexPaths.map((p) => ({ path: p, sha: treeSha[p] })),
              { chunkSize: 20 }
            )
          : [];
        for (let i = 0; i < indexPaths.length; i += 1) {
          const p = indexPaths[i];
          const got = fetchedIndexes[i];
          if (!got || !got.text) continue;
          state.idxSha[p] = got.sha || treeSha[p];
          const remoteCanon = canon(got.text);
          const localCanon = canon(localTexts[p]);
          if (remoteCanon) state.idxCanon[p] = remoteCanon;
          if (remoteCanon && remoteCanon === localCanon) state.idxHash[p] = hashStr(localCanon);
        }
      } catch (e) { /* 索引读不到不影响拉取 */ }
      const c = syncCfg();
      c.lastPullAt = new Date().toISOString();
      c.lastPullError = '';
      c.lastPullSummary = {
        remoteDays: paths.length,
        fetched: pending.length,
        added: d.added,
        changed: d.changed,
        removed: d.removed,
        total: merged.entries.length,
      };
      state.remoteDiagnostics = null;
      save();

      const msg = paths.length
        ? (pending.length
          ? `增量读取 ${pending.length}/${paths.length} 个变更文件；合并后共 ${merged.entries.length} 天（新增 ${d.added}、更新 ${d.changed}${d.removed ? `、删除 ${d.removed}` : ''}）`
          : `已是最新：远端 ${paths.length} 天，无变更文件`)
        : '远端还没有按天文件，首次提交会创建';
      syncStatus(msg, 'good');
      if (!silent) {
        setSyncProgress(1, '拉取完成');
        toast(msg);
      }
      state.syncBusy = false;
      setSyncBusyUI(false);
      if (!paths.length) {
        autoPushQueued = false;
        await doPush(true);
      }
    } catch (e) {
      const c = syncCfg();
      c.lastPullError = e.message || String(e);
      save();
      syncStatus(`拉取失败：${e.message}`, 'bad');
      if (!silent) {
        hideSyncProgress();
        toast(`拉取失败：${e.message}`);
      }
    } finally {
      state.syncBusy = false;
      setSyncBusyUI(false);
      if (!silent) hideSyncProgress();
      renderSyncDoctor();
      drainAutoPush();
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

  async function prepareEntryImages(entry, treeItems, onProgress) {
    const cfg = syncCfg();
    const base = CFSync.dayBase(cfg);
    const pendingImages = (entry.images || []).filter((img) => (
      img && typeof img !== 'string' && (!img.path || img.repairPending)
    ));
    const rollbacks = [];
    let uploadedImages = 0;

    for (const img of entry.images || []) {
      if (!img || typeof img === 'string' || (img.path && !img.repairPending)) continue;

      let blob = null;
      if (img.id) {
        const rec = await imgDB.get(img.id);
        blob = rec && (rec.uploadBlob || rec.blob);
      }
      if (!blob && img.dataUrl) blob = dataURLtoBlob(img.dataUrl);
      if (!blob) throw new Error(`截图 ${img.name || img.id || ''} 不在本机，无法上传`);
      if (blob.size > MAX_UPLOAD_IMAGE_BYTES) {
        blob = await compressImageForUpload(blob);
      }
      if (blob.size > GITHUB_IMAGE_HARD_LIMIT) {
        throw new Error(`截图 ${img.name || ''} 压缩后仍超过跨设备同步的 1MB 读取限制`);
      }

      const path = img.path || CFSync.imagePath(base, entry.date, img.id, imageExt(img, blob));
      const content = CFSync.bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
      const created = await CFSync.blobCreate(cfg, content);
      const trackedKeys = [
        'path', 'sha', 'size', 'contentType', 'uploadedAt',
        'repairPending', 'repairStats', 'localSha256',
      ];
      const snapshot = {};
      trackedKeys.forEach((key) => { snapshot[key] = img[key]; });
      rollbacks.push(() => {
        trackedKeys.forEach((key) => {
          if (snapshot[key] === undefined) delete img[key];
          else img[key] = snapshot[key];
        });
      });

      img.path = path;
      img.sha = created.sha;
      img.size = blob.size;
      img.contentType = blob.type;
      img.uploadedAt = new Date().toISOString();
      img.repairPending = false;
      treeItems.push({ path, mode: '100644', type: 'blob', sha: created.sha });

      uploadedImages += 1;
      if (onProgress) onProgress(uploadedImages, pendingImages.length, img);
    }
    return rollbacks;
  }

  async function doPush(silent, attempt = 0) {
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
      syncStatus('正在准备提交…');
      setSyncProgress(null, '正在获取远端文件状态…');
    }
    const cfg = syncCfg();
    const base = CFSync.dayBase(cfg);
    const docs = [];
    const dayOps = [];
    const deleteOps = [];
    const indexOps = [];
    const treeItems = [];
    const imageRollbacks = [];
    let uploadedImageCount = 0;
    let lastCommit = '';
    let retrying = false;
    let head = null;
    try {
      // 分支头和整棵 tree：前者作为批量 commit 的父提交，后者用于增量判断。
      head = await CFSync.branchHead(cfg);
      const remoteTree = await CFSync.tree(cfg);

      // 推送前先合并其他设备的新日期，避免用本地旧索引覆盖远端索引。
      if (!silent) {
        syncStatus('正在检查远端更新…');
        setSyncProgress(0.03, '推送前合并远端记录…');
      }
      const prePull = await mergeRemoteDays(cfg, base, remoteTree, {
        onProgress: (done, total) => {
          if (silent) return;
          setSyncProgress(0.03 + 0.1 * (done / Math.max(total, 1)), `合并远端记录 ${done}/${total}`);
        },
      });
      const remotes = prePull.files;
      const entryCount = state.entries.length;
      const entrySpan = entryCount ? 0.54 / entryCount : 0;

      const isUnchanged = (entry, path) => !!(
        state.daySha[path]
        && remotes[path]
        && state.daySha[path] === remotes[path]
        && state.entryHash[entry.date] === entryFp(entry)
      );

      // 需要远端旧 JSON 作为基底的日期先批量读取，避免逐日请求。
      const needsBase = [];
      for (let i = 0; i < entryCount; i += 1) {
        const entry = state.entries[i];
        const path = CFDay.pathFor(base, entry.date);
        if (!isUnchanged(entry, path) && !entry._doc && remotes[path]) {
          needsBase.push({ entry, path });
        }
      }
      if (needsBase.length) {
        if (!silent) {
          syncStatus(`正在读取 ${needsBase.length} 个待合并记录…`);
          setSyncProgress(0.06, `读取远端基底 0/${needsBase.length}`);
        }
        const baseDocs = await CFSync.dayGetMany(
          cfg,
          needsBase.map((item) => ({ path: item.path, sha: remotes[item.path] })),
          {
            onProgress: (done, total) => {
              if (silent) return;
              setSyncProgress(0.06 + 0.12 * (done / Math.max(total, 1)), `读取远端基底 ${done}/${total}`);
            },
          }
        );
        needsBase.forEach((item, index) => {
          const got = baseDocs[index];
          if (!got || !got.text) return;
          try {
            const remoteDoc = JSON.parse(got.text);
            if (remoteDoc && remoteDoc.date === item.entry.date) {
              item.entry._doc = remoteDoc;
              state.daySha[item.path] = got.sha || remotes[item.path];
            }
          } catch (e) { /* 坏文件就当没有 */ }
        });
      }

      for (let i = 0; i < entryCount; i += 1) {
        const entry = state.entries[i];
        const path = CFDay.pathFor(base, entry.date);
        const entryStart = 0.18 + i * entrySpan;
        if (!silent) setSyncProgress(entryStart, `整理 ${entry.date}（${i + 1}/${entryCount}）`);

        if (isUnchanged(entry, path)) {
          docs.push(CFDay.entryToDoc(entry, entry._doc));
          continue;
        }

        const pendingImageCount = (entry.images || []).filter((img) => (
          img && typeof img !== 'string' && (!img.path || img.repairPending)
        )).length;
        if (!silent) {
          syncStatus(`正在处理 ${entry.date}：上传截图并写入记录…`);
          setSyncProgress(entryStart + entrySpan * 0.18, pendingImageCount
            ? `准备截图 ${pendingImageCount} 张 · ${entry.date}`
            : `整理训练记录 · ${entry.date}`);
        }
        const rollbacks = await prepareEntryImages(entry, treeItems, (done, total) => {
          if (silent) return;
          setSyncProgress(
            entryStart + entrySpan * (0.18 + 0.5 * (done / Math.max(total, 1))),
            `上传截图 ${done}/${total} · ${entry.date}`
          );
        });
        imageRollbacks.push(...rollbacks);
        uploadedImageCount += rollbacks.length;

        const fp = entryFp(entry);
        const doc = CFDay.entryToDoc(entry, entry._doc);
        const text = JSON.stringify(doc, null, 1);
        docs.push(doc);
        treeItems.push({ path, mode: '100644', type: 'blob', content: text });
        dayOps.push({ path, text, doc, date: entry.date, fp });

        if (!silent) {
          setSyncProgress(entryStart + entrySpan * 0.86, `加入提交 · ${doc.date}`);
        }
      }

      if (!silent) setSyncProgress(0.74, '检查需要删除的远端记录…');

      // 本地删掉的天：在同一个 tree 中标记删除。
      const dates = new Set(state.entries.map((e) => e.date));
      const deleteCandidates = Object.keys(state.daySha).filter((path) => {
        const date = path.slice(-15, -5);
        return !dates.has(date) && state.tombs[date] && state.daySha[path];
      });
      deleteCandidates.forEach((path) => {
        if (!remotes[path]) {
          delete state.daySha[path];
          delete state.dayHash[path];
        }
      });
      const pendingDeletes = deleteCandidates.filter((path) => remotes[path]);
      for (let di = 0; di < pendingDeletes.length; di += 1) {
        const path = pendingDeletes[di];
        const date = path.slice(-15, -5);
        if (!silent) {
          setSyncProgress(0.74 + 0.06 * ((di + 1) / Math.max(pendingDeletes.length, 1)), `加入删除 ${di + 1}/${pendingDeletes.length} · ${date}`);
        }
        deleteOps.push(path);
        treeItems.push({ path, mode: '100644', type: 'blob', sha: null });
      }

      // 删除墓碑按日期合并后同步，让其他设备拉取时也能移除旧记录。
      const tombPath = CFDay.tombstonePath(base);
      const tombCount = Object.keys(state.tombs || {}).length;
      const remoteTombExists = !!(remotes[tombPath] || state.idxSha[tombPath]);
      let tombOp = null;
      if (tombCount || remoteTombExists) {
        const tombText = JSON.stringify({ schema: 1, tombstones: state.tombs || {} }, null, 1);
        const tombCanon = canon(tombText);
        const tombHash = hashStr(tombCanon);
        if (state.idxCanon[tombPath] !== tombCanon && state.idxHash[tombPath] !== tombHash) {
          tombOp = { path: tombPath, text: tombText, hash: tombHash, canon: tombCanon };
          treeItems.push({ path: tombPath, mode: '100644', type: 'blob', content: tombText });
        }
      }

      // 索引：只有内容变了才进入本次 tree。
      const { byMonth, months } = CFDay.buildIndexes(docs);
      const monthKeys = Object.keys(byMonth);
      for (let mi = 0; mi < monthKeys.length; mi += 1) {
        const month = monthKeys[mi];
        const mPath = CFDay.monthPath(base, month);
        const text = JSON.stringify({ schema: 1, month, days: byMonth[month], totals: CFDay.aggregate(byMonth[month]) }, null, 1);
        const mc = canon(text);
        const h = hashStr(mc);
        if (!silent) {
          setSyncProgress(0.82 + 0.08 * (mi / Math.max(monthKeys.length + 1, 1)), `核对 ${month} 月索引…`);
        }
        if (state.idxHash[mPath] === h || state.idxCanon[mPath] === mc) continue;
        indexOps.push({ path: mPath, text, hash: h, canon: mc });
        treeItems.push({ path: mPath, mode: '100644', type: 'blob', content: text });
      }

      if (months.length) {
        const rPath = CFDay.rootPath(base);
        const text = JSON.stringify({ schema: 1, generatedAt: new Date().toISOString(), source: 'app', months }, null, 1);
        const rc = canon(text);
        const h = hashStr(rc);
        if (state.idxCanon[rPath] !== rc && state.idxHash[rPath] !== h) {
          if (!silent) {
            syncStatus('正在更新总索引…');
            setSyncProgress(0.92, '加入总索引…');
          }
          indexOps.push({ path: rPath, text, hash: h, canon: rc });
          treeItems.push({ path: rPath, mode: '100644', type: 'blob', content: text });
        }
      }

      let committedBlobShas = {};
      if (treeItems.length) {
        if (!silent) {
          syncStatus(`正在创建一个提交，包含 ${treeItems.length} 个文件变更…`);
          setSyncProgress(0.96, '创建 GitHub 提交…');
        }
        const message = `同步训练数据：${dayOps.length} 天${deleteOps.length ? `，删除 ${deleteOps.length} 天` : ''}${indexOps.length ? `，索引 ${indexOps.length} 个` : ''}`;
        const committed = await CFSync.commitTree(cfg, {
          message,
          entries: treeItems,
          parentSha: head && head.commitSha,
          baseTreeSha: head && head.treeSha,
        });
        lastCommit = String(committed.commitSha || '').slice(0, 7);
        committedBlobShas = committed.blobShas || {};
      }

      // 提交成功后再更新本地 SHA/摘要，避免失败时把未写入远端的状态标记成已同步。
      dayOps.forEach((op) => {
        state.daySha[op.path] = committedBlobShas[op.path] || state.daySha[op.path] || null;
        state.dayHash[op.path] = hashStr(op.text);
        state.entryHash[op.date] = op.fp;
        const entry = state.entries.find((e) => e.date === op.date);
        if (entry) entry._doc = op.doc;
      });
      deleteOps.forEach((path) => {
        delete state.daySha[path];
        delete state.dayHash[path];
      });
      indexOps.forEach((op) => {
        state.idxHash[op.path] = op.hash;
        state.idxCanon[op.path] = op.canon;
        state.idxSha[op.path] = committedBlobShas[op.path] || state.idxSha[op.path] || null;
      });
      if (tombOp) {
        state.idxHash[tombPath] = tombOp.hash;
        state.idxCanon[tombPath] = tombOp.canon;
        state.idxSha[tombPath] = committedBlobShas[tombPath] || state.idxSha[tombPath] || null;
      }

      const c = syncCfg();
      c.lastPushAt = new Date().toISOString();
      c.lastPushError = '';
      c.lastPushSummary = {
        days: dayOps.length,
        images: uploadedImageCount,
        deletes: deleteOps.length,
        indexes: indexOps.length,
      };
      state.remoteDiagnostics = null;
      if (lastCommit) c.lastSha = lastCommit;
      save();

      const parts = [`提交 ${dayOps.length} 天`];
      if (deleteOps.length) parts.push(`删除 ${deleteOps.length} 天`);
      if (indexOps.length) parts.push(`更新索引 ${indexOps.length} 个`);
      if (!dayOps.length && !deleteOps.length && !indexOps.length) parts.push('无变化');
      const msg = `${parts.join(' · ')}${lastCommit ? ` · commit ${lastCommit}` : ''}`;
      syncStatus(msg, 'good');
      if (!silent) {
        setSyncProgress(1, '提交完成');
        toast(msg);
      }
    } catch (e) {
      imageRollbacks.forEach((rollback) => { try { rollback(); } catch (_) { /* 忽略回滚异常 */ } });
      if ((e.conflict || e.status === 409) && attempt < 2) {
        retrying = true;
        if (!silent) setSyncProgress(null, '远端有新提交，正在重新合并并重试…');
        return doPush(silent, attempt + 1);
      }
      const c = syncCfg();
      c.lastPushError = e.message || String(e);
      save();
      syncStatus(`提交失败：${e.message}`, 'bad');
      if (!silent) {
        hideSyncProgress();
        toast(`提交失败：${e.message}`);
      }
    } finally {
      if (!retrying) {
        state.syncBusy = false;
        setSyncBusyUI(false);
        if (!silent) hideSyncProgress();
        renderSyncDoctor();
        drainAutoPush();
      }
    }
  }

  function drainAutoPush() {
    if (!autoPushQueued || state.syncBusy) return;
    autoPushQueued = false;
    if (syncCfg().autoPush && syncReady()) doPush(true);
  }

  const schedulePush = debounce(() => {
    if (!(syncCfg().autoPush && syncReady())) return;
    if (state.syncBusy) {
      autoPushQueued = true;
      return;
    }
    doPush(true);
  }, 1500);

  // ---------- 启动 ----------
  function init() {
    load();
    applyTheme();
    bind();
    state.draft = emptyDraft(CF.todayISO());
    $('#entryDate').value = CF.todayISO();
    $('#exList').innerHTML = CF.EXERCISES.map((e) => `<option value="${e.n}"></option>`).join('');
    renderDraft();
    if (window.CFSync && !APK_MODE && location.protocol.startsWith('http')) window.CFSync.proxyBase = location.origin;
    switchTab('log');
    if (syncReadable() && syncCfg().autoPull) setTimeout(() => doPull(true), 700);
    window.addEventListener('resize', debounce(() => { if (state.tab === 'stats') renderStats(); }, 250));
    window.addEventListener('resize', syncCoachViewport);
    window.visualViewport?.addEventListener('resize', syncCoachViewport);
    window.visualViewport?.addEventListener('scroll', syncCoachViewport);
    document.addEventListener('focusin', (ev) => {
      if (ev.target?.id === 'aiQuestion') setTimeout(syncCoachViewport, 260);
    });
    document.addEventListener('focusout', () => setTimeout(syncCoachViewport, 120));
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