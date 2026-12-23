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
  const HERO_INSIGHT_VERSION = 3;
  const ACCENT_THEMES = ['green', 'blue', 'orange', 'purple', 'pink'];
  const PALETTE_THEMES = [
    { id: 'sand', accent: 'orange' },
    { id: 'mist', accent: 'blue' },
    { id: 'mint', accent: 'green' },
    { id: 'lavender', accent: 'purple' },
    { id: 'rose', accent: 'pink' },
  ];
  const DARK_THEMES = ['default', 'tokyo-night', 'catppuccin', 'nord', 'dracula', 'rose-pine', 'kanagawa'];
  const LIGHT_THEMES = ['default', 'tokyo-day', 'catppuccin-latte', 'nord-light', 'gruvbox-light', 'rose-pine-dawn', 'everforest-light'];

  const DEFAULT_SETTINGS = {
    phase: '训练记录',
    language: 'zh',
    theme: 'dark',
    darkTheme: 'default',
    lightTheme: 'default',
    palette: 'sand',
    accent: 'orange',
    weeklyGoal: 4,
    goalText: '',
    coachMemory: '',
    coachMaxConversations: 10,
    prescriptionMinutes: 45,
    targetWeight: '',
    raceDate: '',
    widgets: [],
    parseMode: 'api',
    sync: {
      owner: '', repo: '', branch: 'main', path: 'data/workouts',
      token: '', useProxy: true, autoPull: true, autoPush: true,
      lastPullAt: '', lastPushAt: '', lastSha: '',
    },
    ai: { preset: 'deepseek', base: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: '', useProxy: true },
  };

  const PROFILE_FIELDS = ['goalText', 'coachMemory', 'prescriptionMinutes', 'weeklyGoal', 'targetWeight', 'raceDate'];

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
    profileUpdatedAt: {
      goalText: '', coachMemory: '', prescriptionMinutes: '', weeklyGoal: '', targetWeight: '', raceDate: '',
    },
    daySha: {},
    dayHash: {},
    idxHash: {},
    entryHash: {},
    idxCanon: {},
    idxSha: {},
    aiRemoteSha: '',
    aiRemoteCanon: '',
    syncBusy: false,
    imageDiagnostics: null,
    remoteDiagnostics: null,
    remoteScanBusy: false,
    entrySelectMode: false,
    selectedEntryIds: [],
    entryFilter: { query: '', from: '', to: '', type: 'all' },
    entryLimit: 20,
    heatSelectedDate: null,
    coachDraftAttachments: [],
    advice: null,
    adviceBusy: false,
    adviceRequestId: 0,
    heroInsight: null,
    heroInsightBusy: false,
    heroInsightRequestId: 0,
    prescription: null,
    prescriptionBusy: false,
    prescriptionRequestId: 0,
    reportMode: 'week',
    reportBusy: false,
    reportResult: null,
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
        if (!Array.isArray(state.settings.widgets)) {
          state.settings.widgets = window.CFWidgets ? CFWidgets.defaultIds() : [];
        }
        state.tombs = data.tombstones || {};
        const rawProfileTimes = data.profileUpdatedAt && typeof data.profileUpdatedAt === 'object' ? data.profileUpdatedAt : {};
        state.profileUpdatedAt = {};
        PROFILE_FIELDS.forEach((field) => { state.profileUpdatedAt[field] = String(rawProfileTimes[field] || ''); });
        state.daySha = data.daySha || {};
        state.dayHash = data.dayHash || {};
        state.idxHash = data.idxHash || {};
        state.entryHash = data.entryHash || {};
        state.idxCanon = data.idxCanon || {};
        state.idxSha = data.idxSha || {};
        state.aiRemoteSha = String(data.aiRemoteSha || '');
        state.aiRemoteCanon = String(data.aiRemoteCanon || '');
        state.appliedFixes = Array.isArray(data.appliedFixes) ? data.appliedFixes : [];
        state.trash = Array.isArray(data.trash) ? data.trash.map(normalizeEntry) : [];
        state.advice = data.advice && typeof data.advice === 'object'
          ? { ...data.advice, loading: false, error: '' }
          : null;
        state.heroInsight = data.heroInsight && typeof data.heroInsight === 'object' && data.heroInsight.text
          ? {
            date: data.heroInsight.date || '',
            text: String(data.heroInsight.text),
            updatedAt: data.heroInsight.updatedAt || '',
            version: Number(data.heroInsight.version) || 0,
            stamp: String(data.heroInsight.stamp || ''),
          }
          : null;
        state.prescription = data.prescription && typeof data.prescription === 'object'
          ? { ...data.prescription, loading: false, error: '' }
          : null;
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
        profileUpdatedAt: state.profileUpdatedAt,
        appliedFixes: state.appliedFixes,
        trash: state.trash,
        advice: state.advice ? { ...state.advice, loading: false, error: '' } : null,
        heroInsight: state.heroInsight && state.heroInsight.text ? state.heroInsight : null,
        prescription: state.prescription ? { ...state.prescription, loading: false, error: '' } : null,
        daySha: state.daySha,
        dayHash: state.dayHash,
        idxHash: state.idxHash,
        entryHash: state.entryHash,
        idxCanon: state.idxCanon,
        idxSha: state.idxSha,
        aiRemoteSha: state.aiRemoteSha,
        aiRemoteCanon: state.aiRemoteCanon,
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
    const darkTheme = DARK_THEMES.includes(state.settings.darkTheme) ? state.settings.darkTheme : 'default';
    const lightTheme = LIGHT_THEMES.includes(state.settings.lightTheme) ? state.settings.lightTheme : 'default';
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const dark = mode === 'dark' || (mode === 'system' && prefersDark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.accent = accent;
    document.documentElement.dataset.palette = palette;
    document.documentElement.dataset.darkTheme = dark ? darkTheme : 'default';
    document.documentElement.dataset.lightTheme = dark ? 'default' : lightTheme;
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
      cardio: (e.cardio || []).map((c) => CF.normalizeCardio(c)),
      strengthSec: e.strengthSec != null && Number.isFinite(Number(e.strengthSec)) ? Number(e.strengthSec) : null,
      body: Object.assign({}, e.body || {}),
      notes: Array.isArray(e.notes) ? e.notes.slice(0, 12) : [],
      rawTexts: Array.isArray(e.rawTexts)
        ? e.rawTexts.filter((x) => typeof x === 'string' && x.trim()).slice(0, 12)
        : (typeof e.rawText === 'string' && e.rawText.trim() ? [e.rawText] : []),
      images: (Array.isArray(e.images) ? e.images : []).map((x) => (
        typeof x === 'string' ? { path: x, name: x.split('/').pop() || x } : x
      )),
      source: e.source || '',
      aiPending: false,
      aiProcessedAt: e.aiProcessedAt || '',
      cardioEnrichVersion: Number(e.cardioEnrichVersion || 0),
      editedAt: e.editedAt || '',
    };
    out.aiPending = CF.inferAIPending(out);
    if (e._doc) out._doc = e._doc;
    if (e.deletedAt) out.deletedAt = e.deletedAt;
    if (e.originalDate) out.originalDate = e.originalDate;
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
  function askConfirm({ title = '确认操作', message = '', okText = '确认', cancelText = '取消', tertiaryText = '', danger = true } = {}) {
    return new Promise((resolve) => {
      if (confirmResolver) closeConfirm(false);
      confirmResolver = resolve;
      $('#confirmTitle').textContent = title;
      $('#confirmMessage').textContent = message;
      const ok = $('#confirmOk');
      const cancel = $('#confirmCancel');
      const tertiary = $('#confirmTertiary');
      ok.textContent = okText;
      ok.className = danger ? 'btn danger' : 'btn primary';
      cancel.textContent = cancelText;
      tertiary.textContent = tertiaryText;
      tertiary.hidden = !tertiaryText;
      $('#confirmMask').hidden = false;
      document.addEventListener('keydown', onConfirmKey);
      setTimeout(() => ok.focus(), 0);
    });
  }
  $('#confirmCancel').onclick = () => closeConfirm(false);
  $('#confirmOk').onclick = () => closeConfirm(true);
  $('#confirmTertiary').onclick = () => closeConfirm('tertiary');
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

  function exerciseHintHtml(si) {
    const d = state.draft;
    const s = d && d.strength ? d.strength[si] : null;
    if (!s) return '';
    const date = $('#entryDate')?.value || d.date || '';
    const info = CF.exerciseLastPerformance(state.entries, s.exercise, {
      beforeDate: date,
      excludeId: state.editingId,
    });
    if (!info || !info.last) return '';
    const lastItems = info.last.items || [];
    const shown = lastItems.slice(0, 4).map((it) => formatExerciseSet(it.weight, it.reps, it.sets, { exercise: s.exercise }));
    if (lastItems.length > shown.length) shown.push('…');
    const bestBits = [];
    if (info.best) {
      if (info.best.e1rm) bestBits.push(`E1 ${Math.round(info.best.e1rm)} kg`);
      else if (info.best.repsTotal) bestBits.push(`最多 ${info.best.repsTotal} 次`);
      if (info.best.date) bestBits.push(info.best.date.slice(5));
    }
    return `<span class="ex-last-label">上次 ${esc(info.last.date.slice(5))}</span>`
      + `<span class="ex-last-sets">${esc(shown.join('，'))}</span>`
      + (bestBits.length ? `<span class="ex-last-best">历史最佳 ${esc(bestBits.join(' · '))}</span>` : '');
  }

  function updateExerciseHint(si) {
    const box = $(`#parsePreview [data-ex-hint="${si}"]`);
    if (!box) return;
    const html = exerciseHintHtml(si);
    box.innerHTML = html;
    box.hidden = !html;
  }

  function refreshExerciseHints() {
    $$('#parsePreview [data-ex-hint]').forEach((el) => updateExerciseHint(Number(el.dataset.exHint)));
  }

  function updateSetLoadUi(si, ii) {
    const d = state.draft;
    const s = d && d.strength ? d.strength[si] : null;
    const it = s && s.items ? s.items[ii] : null;
    if (!s || !it) return;
    const bw = CF.isBodyweightExercise(s.exercise);
    const w = Number(it.weight) || 0;
    const kind = $(`#parsePreview [data-load-kind="${si}:${ii}"]`);
    const unit = $(`#parsePreview [data-load-unit="${si}:${ii}"]`);
    if (kind) {
      kind.hidden = !(bw && w > 0);
      kind.textContent = bw && w > 0 ? '自重 +' : '';
    }
    if (unit) unit.textContent = bw ? (w > 0 ? 'kg ×' : 'kg 自重 ×') : 'kg ×';
    const input = $(`#parsePreview [data-si="${si}"][data-ii="${ii}"][data-f="weight"]`);
    if (input) input.title = bw ? '自重填 0；负重填额外 kg' : '重量 kg（自重填 0）';
  }

  function updateStrengthLoadUi(si) {
    const s = state.draft && state.draft.strength ? state.draft.strength[si] : null;
    if (!s || !s.items) return;
    s.items.forEach((_, ii) => updateSetLoadUi(si, ii));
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
        const hint = exerciseHintHtml(si);
        html += `<div class="draft-ex">
          <div class="drow"><input class="ex-input" data-si="${si}" value="${esc(s.exercise)}" list="exList" /><div class="drow-sets">`;
        s.items.forEach((it, ii) => {
          const bw = CF.isBodyweightExercise(s.exercise);
          const w = Number(it.weight) || 0;
          html += `<span class="set-group">
            <span class="x load-kind" data-load-kind="${si}:${ii}"${bw && w > 0 ? '' : ' hidden'}>自重 +</span>
            <input type="number" step="0.5" min="0" data-si="${si}" data-ii="${ii}" data-f="weight" value="${it.weight}" title="${bw ? '自重填 0；负重填额外 kg' : '重量 kg（自重填 0）'}" />
            <span class="x" data-load-unit="${si}:${ii}">${bw ? (w > 0 ? 'kg ×' : 'kg 自重 ×') : 'kg ×'}</span>
            <input type="number" min="1" data-si="${si}" data-ii="${ii}" data-f="reps" value="${it.reps}" title="次数" />
            <span class="x">次 ×</span>
            <input type="number" min="1" data-si="${si}" data-ii="${ii}" data-f="sets" value="${it.sets}" title="组数" />
            <span class="x">组</span>
          </span>`;
        });
        html += `</div><button class="icon-btn" data-act="del-strength" data-si="${si}" title="删除">✕</button></div>
          <div class="ex-last-hint" data-ex-hint="${si}"${hint ? '' : ' hidden'}>${hint}</div>
        </div>`;
      });
      html += '<button class="mini-btn" data-act="add-strength">+ 加动作</button></div>';
    }
    if (d.cardio.length) {
      html += '<div class="draft-sec"><div class="draft-title">有氧训练</div>';
      d.cardio.forEach((c, ci) => {
        const numValue = (v) => (v == null ? '' : v);
        html += `<div class="cardio-edit">
          <div class="drow cardio-row">
            <select data-act="cardio-kind" data-ci="${ci}">${CF.CARDIO.map((k) => `<option value="${k.k}" ${c.kind === k.k ? 'selected' : ''}>${k.k}</option>`).join('')}</select>
            <span class="set-group">
              <input type="number" step="0.01" data-ci="${ci}" data-f="distanceKm" value="${numValue(c.distanceKm)}" placeholder="km" title="距离 km" />
              <span class="x">km</span>
              <input data-ci="${ci}" data-f="sec" value="${c.sec ? mmss(c.sec) : ''}" placeholder="分:秒" title="时长（mm:ss 或分钟数）" />
              <input type="number" data-ci="${ci}" data-f="hrAvg" value="${numValue(c.hrAvg)}" placeholder="均心率" title="平均心率 bpm" />
            </span>
            <button class="icon-btn" data-act="del-cardio" data-ci="${ci}" title="删除">✕</button>
          </div>
          <div class="cardio-metrics">
            <input type="number" data-ci="${ci}" data-f="hrMax" value="${numValue(c.hrMax)}" placeholder="最大心率" title="最大心率 bpm" />
            <input type="number" data-ci="${ci}" data-f="hrMin" value="${numValue(c.hrMin)}" placeholder="最小心率" title="最小心率 bpm" />
            <input type="number" data-ci="${ci}" data-f="cadenceSpm" value="${numValue(c.cadenceSpm)}" placeholder="平均步频" title="平均步频 spm" />
            <input type="number" step="0.1" data-ci="${ci}" data-f="elevationGainM" value="${numValue(c.elevationGainM)}" placeholder="累计爬升 m" title="累计爬升 m" />
            <input type="number" data-ci="${ci}" data-f="powerAvgW" value="${numValue(c.powerAvgW)}" placeholder="平均功率 W" title="平均功率 W" />
            <input data-ci="${ci}" data-f="bestPaceSec" value="${c.bestPaceSec ? mmss(c.bestPaceSec) : ''}" placeholder="最佳配速" title="最佳/最快配速 mm:ss/km" />
            <input type="number" data-ci="${ci}" data-f="kcal" value="${numValue(c.kcal)}" placeholder="千卡" title="消耗热量 kcal" />
          </div>
          ${(c.extraMetrics || []).length ? `<div class="cardio-extra">${c.extraMetrics.map((m) => `<span>${esc(m.label)} <b>${esc(String(m.value))}${m.unit ? ` ${esc(m.unit)}` : ''}</b></span>`).join('')}</div>` : ''}
        </div>`;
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
    $('#heroCards').innerHTML = heroInsightCardHTML() + cards.map((c) => `
      <div class="hero-card">
        <div class="hero-label">${c.label}</div>
        <div class="hero-value">${c.value}<span class="unit">${c.unit}</span></div>
        <div class="hero-sub">${c.sub}</div>
      </div>`).join('');
  }

  function heroInsightCardHTML() {
    const today = CF.todayISO();
    const cached = heroInsightCached();
    const cfg = aiCfg();
    const configured = !!(cfg.apiKey && cfg.model);
    let body = '';
    let actions = '';
    let meta = '';
    if (state.heroInsightBusy) {
      body = '正在结合最近训练生成今日重点…';
      actions = '<button class="btn ghost small" type="button" disabled>生成中</button>';
    } else if (cached) {
      body = esc(cached.text);
      actions = '<button class="btn ghost small" type="button" data-hero-act="refresh">刷新</button>';
      if (cached.updatedAt) meta = new Date(cached.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    } else if (!configured) {
      body = '配置 AI 模型后，会结合当天训练生成一句今日重点。';
      actions = '<button class="btn ghost small" type="button" data-hero-act="settings">去配置</button>';
    } else {
      body = '今天还没生成今日重点，点击按钮结合最近 7 天训练生成一条。';
      actions = '<button class="btn ghost small" type="button" data-hero-act="refresh">生成今日重点</button>';
    }
    return `<div class="hero-ai-card${state.heroInsightBusy ? ' busy' : ''}">
      <div class="hero-ai-head">
        <span class="hero-ai-badge">AI 今日重点</span>
        <span class="hero-ai-meta">${meta}</span>
      </div>
      <div class="hero-ai-text">${esc(body)}</div>
      <div class="hero-ai-actions">${actions}</div>
    </div>`;
  }

  function heroInsightSystemPrompt() {
    return `你是一个克制、专业的训练教练。根据给定的本地训练数据和用户目标，输出一条今天的训练重点。
要求：
1. 只写 1 句话，不超过 60 个汉字，必须引用输入中的真实数据或明确事实，不要编造。
2. 优先指出今天最值得做的一件事（练什么、练多久或休息/恢复），可带一个关键理由。
3. 不要使用标题、列表、表情符号、Markdown 或“作为 AI”等措辞。
4. 如果数据不足以判断，就给出最稳妥的通用建议并说明依据来自最近记录。
5. 力量训练时长通常只记录了部分日期：若出现“力量时长不完整”或有力量记录标为“力量时长未记录”，禁止把“已记录力量分钟”说成近 7 天力量训练总时长，也不要据此说练得少；应改用力量训练天数、组数或容量，并说明已记录时长的覆盖次数。`;
  }

  let heroInsightAutoTried = '';
  let initialSyncSettled = true;
  function heroInsightStamp() {
    const today = CF.todayISO();
    return CF.heroInsightStamp(
      state.entries,
      CF.addDays(today, -6),
      today,
      state.settings.goalText || '',
      state.settings.coachMemory || ''
    );
  }
  function heroInsightCached() {
    const today = CF.todayISO();
    return state.heroInsight && state.heroInsight.date === today
      && state.heroInsight.version === HERO_INSIGHT_VERSION
      && state.heroInsight.stamp === heroInsightStamp()
      && state.heroInsight.text
      ? state.heroInsight
      : null;
  }
  function maybeAutoHeroInsight() {
    const today = CF.todayISO();
    if (!initialSyncSettled || state.heroInsightBusy) return;
    if (heroInsightCached()) return;
    const tryKey = `${today}:${heroInsightStamp()}`;
    if (heroInsightAutoTried === tryKey) return;
    const cfg = aiCfg();
    if (!cfg.apiKey || !cfg.model) return;
    heroInsightAutoTried = tryKey;
    void generateHeroInsight({});
  }

  async function generateHeroInsight(options = {}) {
    const cfg = aiCfg();
    if (!cfg.apiKey || !cfg.model) {
      if (options.manual) {
        toast('请先配置 AI 模型');
        switchTab('settings');
      }
      return;
    }
    if (state.heroInsightBusy && !options.force) return;
    const today = CF.todayISO();
    const stamp = heroInsightStamp();
    const requestId = ++state.heroInsightRequestId;
    state.heroInsightBusy = true;
    if (state.tab === 'log') renderHero();
    if (state.tab === 'insights') renderInsights();
    try {
      const from7 = CF.addDays(today, -6);
      const last7 = CF.statsBrief(CF.rangeStats(state.entries, from7, today), null, { from: from7, to: today });
      const strengthDays7 = state.entries
        .filter((e) => !e.deletedAt && e.date >= from7 && e.date <= today && (e.strength || []).length)
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map((e) => {
          const st = CF.entryStats(e);
          return {
            日期: e.date,
            力量分钟: st.strengthSec ? Math.round(st.strengthSec / 60) : null,
            时长来源: !st.strengthSec ? '未记录' : (st.strengthSecEstimated ? '截图估算' : '记录'),
            动作数: e.strength.length,
            组数: st.sets,
            容量kg: Math.round(st.tonnage),
          };
        });
      const context = {
        当前日期: today,
        用户目标: state.settings.goalText || '',
        教练长期备忘: state.settings.coachMemory || '',
        最近7天统计: last7,
        最近7天力量训练明细: strengthDays7,
        今日记录: state.entries.filter((e) => !e.deletedAt && e.date === today).map((e) => CF.trainingEntryBrief(e)),
      };
      const result = await runWithAgentOrChat(cfg, {
        system: heroInsightSystemPrompt(),
        prompt: `请根据以下本地训练数据生成今天的“今日重点”：\n${JSON.stringify(context)}`,
        maxTokens: 260,
        effort: 'fast',
        maxTurns: 2,
        readOnly: true,
      });
      if (requestId !== state.heroInsightRequestId) return;
      if (heroInsightStamp() !== stamp) {
        heroInsightAutoTried = '';
        setTimeout(() => { if (state.tab === 'log' || state.tab === 'insights') maybeAutoHeroInsight(); }, 0);
        return;
      }
      const text = String(result.text || '').trim().replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').slice(0, 160);
      if (!text) throw new Error('AI 未返回内容');
      state.heroInsight = { date: today, text, updatedAt: new Date().toISOString(), version: HERO_INSIGHT_VERSION, stamp };
      save();
      schedulePush();
    } catch (e) {
      if (requestId !== state.heroInsightRequestId) return;
      if (options.manual) toast(`生成今日重点失败：${e?.message || e}`);
    } finally {
      if (requestId === state.heroInsightRequestId) {
        state.heroInsightBusy = false;
        if (state.tab === 'log') renderHero();
        if (state.tab === 'insights') renderInsights();
      }
    }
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
    if (e.aiPending) chips.push('<span class="chip pending-ai">待 AI 整理</span>');
    if (e.images && e.images.length) chips.push(`<span class="chip ghost">${e.images.length} 图</span>`);
    return chips.join('');
  }

  function renderPendingAIBar() {
    const bar = $('#pendingAIBar');
    if (!bar) return;
    const count = state.entries.filter((e) => e.aiPending && !e.deletedAt).length;
    bar.hidden = !count || state.entrySelectMode;
    const label = $('#pendingAICount');
    if (label) label.textContent = `${count} 条记录暂存为原文，AI 可用后可继续整理`;
  }

  function cardioEnrichCandidates() {
    return state.entries
      .filter((e) => !e.deletedAt && CF.entryCanEnrichCardio(e))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function renderEnrichAIBar() {
    const bar = $('#enrichAIBar');
    if (!bar) return;
    const count = cardioEnrichCandidates().length;
    bar.hidden = !count || state.entrySelectMode || state.aiBusy;
    const label = $('#enrichAICount');
    if (label) label.textContent = `${count} 条跑步记录可补全心率、步频等指标`;
  }

  function renderAIBars() {
    renderPendingAIBar();
    renderEnrichAIBar();
  }

  function entryFilterActive() {
    const f = state.entryFilter || {};
    return !!(String(f.query || '').trim() || f.from || f.to || (f.type && f.type !== 'all'));
  }

  function clearEntryFilter(options = {}) {
    state.entryFilter = { query: '', from: '', to: '', type: 'all' };
    state.entryLimit = 20;
    if (options.updateInputs !== false) {
      const q = $('#entrySearchInput');
      const from = $('#entrySearchFrom');
      const to = $('#entrySearchTo');
      const range = $('#entryDateRange');
      if (q) q.value = '';
      if (from) from.value = '';
      if (to) to.value = '';
      if (range) range.hidden = true;
    }
    updateEntryFilterUI();
  }

  function updateEntryFilterUI() {
    const f = state.entryFilter || {};
    const activeType = f.type || 'all';
    $$('#entryTypeChips [data-entry-type]').forEach((btn) => {
      const active = btn.dataset.entryType === activeType;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const dateBtn = $('#btnEntryDateFilter');
    const range = $('#entryDateRange');
    if (dateBtn) {
      dateBtn.classList.toggle('active', !!(f.from || f.to));
      if (range) dateBtn.setAttribute('aria-expanded', String(!range.hidden));
    }
  }

  function searchTokens(query) {
    return String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 4);
  }

  function highlightSearchTokens(text, tokens) {
    const raw = String(text || '');
    const pats = (tokens || [])
      .filter(Boolean)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .sort((a, b) => b.length - a.length);
    if (!pats.length) return esc(raw);
    const re = new RegExp(`(${pats.join('|')})`, 'gi');
    let html = '';
    let last = 0;
    for (const m of raw.matchAll(re)) {
      html += esc(raw.slice(last, m.index)) + `<mark>${esc(m[0])}</mark>`;
      last = m.index + m[0].length;
    }
    return html + esc(raw.slice(last));
  }

  function snippetAround(text, tokens, maxLen = 24) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    if (!raw) return '';
    const lower = raw.toLowerCase();
    let idx = -1;
    let len = 0;
    for (const t of tokens) {
      const i = lower.indexOf(t);
      if (i >= 0 && (idx < 0 || i < idx)) {
        idx = i;
        len = t.length;
      }
    }
    if (idx < 0) return highlightSearchTokens(raw, tokens);
    const start = Math.max(0, idx - 8);
    const end = Math.min(raw.length, Math.max(idx + len + 12, start + maxLen));
    const prefix = start > 0 ? '…' : '';
    const suffix = end < raw.length ? '…' : '';
    return `${esc(prefix)}${highlightSearchTokens(raw.slice(start, end), tokens)}${esc(suffix)}`;
  }

  function entryMatchHtml(e) {
    const tokens = searchTokens(state.entryFilter?.query);
    if (!tokens.length) return '';
    const candidates = [];
    const push = (label, text) => {
      const raw = String(text || '').replace(/\s+/g, ' ').trim();
      if (raw) candidates.push({ label, text: raw });
    };
    (e.strength || []).forEach((s) => {
      push('动作', s.exercise);
      if (s.note) push('备注', s.note);
      (s.items || []).forEach((it) => {
        if (it.note) push('备注', it.note);
        if (it.weight || it.reps || it.sets) push('组次', formatExerciseSet(it.weight, it.reps, it.sets, { exercise: s.exercise }));
      });
    });
    (e.cardio || []).forEach((c) => {
      push('有氧', `${c.kind || ''}${c.distanceKm ? ` ${c.distanceKm} km` : ''}${c.note ? ` · ${c.note}` : ''}`);
    });
    (e.notes || []).forEach((n) => push('备注', n));
    (e.rawTexts || []).forEach((t) => push('原文', t));
    const matches = [];
    const used = new Set();
    const limit = Math.min(2, Math.max(1, tokens.length));
    for (const c of candidates) {
      const lower = c.text.toLowerCase();
      if (!tokens.some((t) => lower.includes(t))) continue;
      const key = `${c.label}:${c.text}`;
      if (used.has(key)) continue;
      used.add(key);
      matches.push({ label: c.label, html: snippetAround(c.text, tokens) });
      if (matches.length >= limit) break;
    }
    if (!matches.length) return '';
    return `<span class="entry-match"><span class="entry-match-label">命中</span>${matches.map((m) => `<span class="entry-match-hit"><em>${esc(m.label)}</em>${m.html}</span>`).join('')}</span>`;
  }

  function renderEntryList(options = {}) {
    renderAIBars();
    const sorted = [...state.entries].sort((a, b) => (a.date < b.date ? 1 : -1));
    const activeFilter = entryFilterActive();
    const rangeInvalid = !!(state.entryFilter?.from && state.entryFilter?.to && state.entryFilter.from > state.entryFilter.to);
    const filtered = activeFilter ? CF.filterEntries(sorted, state.entryFilter) : sorted;
    const limit = Math.max(20, Number(state.entryLimit) || 20);
    let list = filtered.slice(0, limit);
    if (options.focusDate && !list.some((e) => e.date === options.focusDate)) {
      const focus = filtered.find((e) => e.date === options.focusDate);
      if (focus) list = [...list, focus];
    }
    const selected = new Set(state.selectedEntryIds);
    $('#entryList').classList.toggle('selecting', state.entrySelectMode);
    const selectBar = $('#entrySelectBar');
    if (selectBar) {
      selectBar.hidden = !state.entrySelectMode;
      $('#entrySelectCount').textContent = `已选 ${state.selectedEntryIds.length} 天`;
      $('#btnEntrySelectAll').textContent = list.every((e) => selected.has(e.id)) ? '取消全选' : '全选当前列表';
    }
    const countBadge = $('#entryCountBadge');
    if (countBadge) countBadge.textContent = activeFilter ? `${filtered.length} / ${sorted.length} 天` : `${sorted.length} 天`;
    const summary = $('#entryFilterSummary');
    if (summary) {
      summary.hidden = !activeFilter;
      summary.classList.toggle('invalid', activeFilter && rangeInvalid);
      $('#entryFilterSummaryText').textContent = rangeInvalid
        ? '日期范围无效：开始日期晚于结束日期'
        : (activeFilter ? `筛选结果 ${filtered.length} 天，共 ${sorted.length} 天` : '');
    }
    const moreBtn = $('#btnEntryMore');
    if (moreBtn) {
      const remain = filtered.length - list.length;
      moreBtn.hidden = remain <= 0;
      moreBtn.textContent = remain > 0 ? `显示更多（还有 ${remain} 天）` : '';
    }
    updateEntryFilterUI();
    if (!list.length) {
      $('#entryList').innerHTML = rangeInvalid
        ? '<div class="hint">日期范围无效，请调整开始和结束日期，或清除筛选。</div>'
        : (activeFilter
          ? '<div class="hint">没有匹配的记录。换个关键词或筛选条件。</div>'
          : '<div class="hint">还没有记录。</div>');
      return;
    }
    $('#entryList').innerHTML = list.map((e) => `
      <details class="entry${options.openId === e.id ? ' just-saved' : ''}${selected.has(e.id) ? ' selected' : ''}" data-id="${e.id}"${options.openId === e.id ? ' open' : ''}>
        <summary>
          <button class="entry-pick" type="button" data-act="toggle-select" data-id="${e.id}" aria-label="选择 ${e.date}" aria-pressed="${selected.has(e.id)}">${selected.has(e.id) ? '✓' : ''}</button>
          <span class="entry-date">${e.date.slice(5)} <em>周${CF.weekdayCn(e.date)}</em></span>
          <span class="entry-chips">${summaryChips(e)}</span>
          ${entryMatchHtml(e)}
        </summary>
        <div class="entry-body">${entryDetailHtml(e)}</div>
        <div class="entry-actions">
          ${e.aiPending ? `<button class="mini-btn primary" data-act="ai-reprocess" data-id="${e.id}">AI 整理</button>` : ''}
          <button class="mini-btn" data-act="ask-entry" data-id="${e.id}">问 AI</button>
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

  function setEntrySelectMode(enabled) {
    state.entrySelectMode = !!enabled;
    if (!enabled) state.selectedEntryIds = [];
    renderEntryList();
  }

  function toggleSelectedEntry(id) {
    const selected = new Set(state.selectedEntryIds);
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    state.selectedEntryIds = [...selected];
    renderEntryList();
  }

  function entrySelectableIds() {
    return [...document.querySelectorAll('#entryList .entry')].map((node) => node.dataset.id).filter(Boolean);
  }

  function entryDetailHtml(e) {
    let html = '';
    if (e.strength.length) {
      html += '<table class="mini-table"><thead><tr><th>动作</th><th>组次</th><th>容量</th></tr></thead><tbody>';
      e.strength.forEach((s) => {
        const ton = s.items.reduce((a, i) => a + i.weight * i.reps * i.sets, 0);
        const txt = s.items.map((i) => {
          const load = CF.formatLoadText(i.weight, s.exercise, { unit: false, compact: true, fallback: '' });
          return `${load ? `${load}×` : ''}${i.reps}×${i.sets}`;
        }).join('，');
        html += `<tr><td>${esc(s.exercise)}</td><td>${txt}</td><td>${ton ? Math.round(ton) + ' kg' : '—'}</td></tr>`;
      });
      html += '</tbody></table>';
    }
    if (e.cardio.length) {
      html += '<table class="mini-table cardio-detail-table"><thead><tr><th>项目</th><th>距离</th><th>时长</th><th>心率</th></tr></thead><tbody>';
      e.cardio.forEach((c) => {
        const hrParts = [
          c.hrAvg ? `均 ${c.hrAvg}` : '',
          c.hrMax ? `高 ${c.hrMax}` : '',
          c.hrMin ? `低 ${c.hrMin}` : '',
        ].filter(Boolean);
        const keyMetrics = [
          c.paceSec ? { label: '配速', value: CF.fmtPace(c.paceSec).replace('/km', '') } : null,
          c.bestPaceSec ? { label: '最快', value: CF.fmtPace(c.bestPaceSec).replace('/km', '') } : null,
          c.cadenceSpm ? { label: '步频', value: String(c.cadenceSpm) } : null,
        ].filter(Boolean);
        const detailMetrics = [
          c.elevationGainM ? { label: '爬升', value: `${c.elevationGainM} m` } : null,
          c.powerAvgW ? { label: '功率', value: `${c.powerAvgW} W` } : null,
          c.kcal ? { label: '热量', value: `${Math.round(c.kcal)} kcal` } : null,
          ...(c.extraMetrics || []).map((m) => ({
            label: m.label,
            value: `${m.value}${m.unit ? ` ${m.unit}` : ''}`,
          })),
        ].filter(Boolean);
        const renderMetric = (m) => `<span class="metric-item"><em>${esc(m.label)}</em><b>${esc(m.value)}</b></span>`;
        html += `<tr>
          <td>${esc(c.kind)}</td>
          <td>${c.distanceKm ? c.distanceKm + ' km' : '—'}</td>
          <td>${c.sec ? CF.fmtDurCn(c.sec) : '—'}</td>
          <td>${hrParts.length ? hrParts.join('<br>') : '—'}</td>
        </tr>`;
        if (keyMetrics.length || detailMetrics.length || c.note) {
          html += `<tr class="cardio-metric-row"><td colspan="4">
            ${keyMetrics.length ? `<div class="metric-keyline">${keyMetrics.map(renderMetric).join('')}</div>` : ''}
            ${detailMetrics.length ? `<details class="metric-more"><summary><span>详细指标</span><i class="metric-chevron" aria-hidden="true"></i></summary><div class="metric-grid">${detailMetrics.map(renderMetric).join('')}</div></details>` : ''}
            ${c.note ? `<div class="cardio-note">${esc(c.note)}</div>` : ''}
          </td></tr>`;
        }
        const splits = Array.isArray(c.splits) ? c.splits : [];
        if (splits.length) {
          const rows = splits.map((s, idx) => {
            const oneKm = s.distanceKm != null && Math.abs(s.distanceKm - 1) < 0.02;
            const label = s.label || (oneKm ? `第 ${idx + 1} 公里` : `第 ${idx + 1} 段`);
            const labelHasDistance = /km|公里|米|圈/i.test(label);
            const dist = s.distanceKm != null && !oneKm && !labelHasDistance ? `<em class="split-dist">${esc(String(s.distanceKm))} km</em>` : '';
            const time = s.sec != null ? CF.fmtDurCn(s.sec) : '—';
            const pace = s.paceSec != null ? CF.fmtPace(s.paceSec).replace('/km', '') : '—';
            const hr = s.hrAvg != null ? String(s.hrAvg) : '—';
            return `<tr><td>${esc(label)}${dist}</td><td>${esc(time)}</td><td>${esc(pace)}</td><td>${esc(hr)}</td></tr>`;
          }).join('');
          html += `<tr class="cardio-splits-row"><td colspan="4">
            <details class="cardio-splits" open>
              <summary><span>分段明细 · ${splits.length} 段</span><i class="metric-chevron" aria-hidden="true"></i></summary>
              <div class="splits-scroll">
                <table class="splits-table">
                  <thead><tr><th>分段</th><th>用时</th><th>配速</th><th>心率</th></tr></thead>
                  <tbody>${rows}</tbody>
                </table>
              </div>
            </details>
          </td></tr>`;
        }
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
    if (e.rawTexts && e.rawTexts.length) {
      html += `<details class="raw-source"><summary>原始描述</summary>${e.rawTexts.map((n) => `<p>${esc(n)}</p>`).join('')}</details>`;
    }
    if (e.images && e.images.length) html += `<div class="thumbs small" data-images="${e.id}"></div>`;
    return html;
  }

  function formatExerciseSet(weight, reps, sets, { includeSets = true, includeUnit = true, exercise = '', fallback = '自重' } = {}) {
    const w = Number(weight) || 0;
    const r = Number(reps) || 0;
    const s = Number(sets) || 0;
    const load = CF.formatLoadText(w, exercise, { unit: includeUnit, fallback });
    let text = r ? `${load} × ${r}` : load;
    if (includeSets && s > 1) text += ` × ${s}组`;
    return text;
  }

  const imageUrlCache = new Map();
  const fullImageUrlCache = new Map();
  const imageInflight = new Map();
  const sessionImageBlobs = new Map();
  const failedPersistentImages = new Set();
  let lastAIInputText = null;
  let lastAIInputSig = null;
  let editOriginalText = null;
  let rawSaveRequested = false;
  let lastDateEvidence = '';
  let structuredTouched = false;
  let saveInFlight = false;
  let autoPushQueued = false;
  let queuedAdviceRefresh = null;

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
      if (!blob) blob = sessionImageBlobs.get(`${full ? 'full:' : 'thumb:'}${img.id}`) || sessionImageBlobs.get(img.id);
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
        div.innerHTML = `<img alt="${esc(label)}" title="点击放大" /><span class="thumb-missing">图片未加载<br>点击查看处理方式</span>`;
        box.appendChild(div);
        try {
          const url = await resolveImageUrl(img);
          const el = div.querySelector('img');
          if (url && el) {
            el.src = url;
            div.classList.remove('missing');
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

  function renderAnalysis() {
    const box = $('#analysisBody');
    if (!box) return;
    const days = Number(state.analysisDays) || 28;
    const a = CF.analyzeTraining(state.entries, state.settings, days);
    const rangeLabel = $('#analysisRange');
    if (rangeLabel) rangeLabel.textContent = `${a.range.from.slice(5)} ~ ${a.range.to.slice(5)}`;
    const daysSelect = $('#analysisDaysSelect');
    if (daysSelect) daysSelect.value = String(days);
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

  function renderHeatDayDetail() {
    const box = $('#heatDayDetail');
    if (!box) return;
    const date = state.heatSelectedDate;
    const entry = date ? state.entries.find((e) => e.date === date) : null;
    if (!entry) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const exNames = (entry.strength || []).map((s) => s.exercise).join('、');
    const noteText = (entry.notes || []).filter(Boolean).join('；');
    const shortNote = noteText.length > 60 ? `${noteText.slice(0, 60)}…` : noteText;
    box.innerHTML = `
      <div class="heat-detail-head">
        <div class="heat-detail-title">
          <b>${esc(date.slice(5))} 周${CF.weekdayCn(date)}</b>
          <span class="entry-chips">${summaryChips(entry)}</span>
        </div>
        <button type="button" class="icon-btn" data-act="close-heat" title="关闭" aria-label="关闭当天摘要">✕</button>
      </div>
      ${exNames ? `<div class="heat-detail-line"><span>力量</span>${esc(exNames)}</div>` : ''}
      ${shortNote ? `<div class="heat-detail-line"><span>备注</span>${esc(shortNote)}</div>` : ''}
      <div class="heat-detail-actions">
        <button type="button" class="mini-btn primary" data-act="open-heat-entry" data-entry-id="${entry.id}" data-date="${esc(date)}">查看当天记录</button>
      </div>`;
    box.hidden = false;
  }

  function closeHeatDetail() {
    if (!state.heatSelectedDate) return;
    state.heatSelectedDate = null;
    $$('#trainingHeatmap .heat-cell').forEach((el) => {
      el.classList.remove('selected');
      el.setAttribute('aria-pressed', 'false');
    });
    renderHeatDayDetail();
  }

  function selectHeatDay(date) {
    if (!date) return;
    state.heatSelectedDate = state.heatSelectedDate === date ? null : date;
    $$('#trainingHeatmap .heat-cell').forEach((el) => {
      const selected = el.dataset.date === state.heatSelectedDate;
      el.classList.toggle('selected', selected);
      el.setAttribute('aria-pressed', String(selected));
    });
    renderHeatDayDetail();
  }

  function renderTrainingHeatmap(endDate) {
    const box = $('#trainingHeatmap');
    const monthsBox = $('#heatMonths');
    const summary = $('#heatmapSummary');
    const rangeLabel = $('#heatRange');
    if (!box) return;
    const end = endDate || CF.todayISO();
    const start = CF.addDays(CF.weekStart(end), -77);
    const entryByDate = new Map(state.entries.map((e) => [e.date, e]));
    const cells = [];
    let activeDays = 0;
    const monthCells = [];
    let lastMonth = '';
    for (let i = 0; i < 84; i += 1) {
      const d = CF.addDays(start, i);
      if (d > end) {
        cells.push('<i class="heat-blank"></i>');
        continue;
      }
      const entry = entryByDate.get(d);
      if (!entry) {
        cells.push(`<i class="heat-cell level-0${d === end ? ' is-today' : ''}" title="${d} 休息" aria-label="${d} 无记录"></i>`);
        continue;
      }
      const s = CF.entryStats(entry);
      const minutes = Math.round(s.totalSec / 60);
      const load = minutes + s.tonnage / 1000 + s.cardioKm * 2;
      const level = !s.hasStrength && !s.hasCardio ? 0 : load >= 95 ? 4 : load >= 60 ? 3 : load >= 30 ? 2 : 1;
      if (level > 0) activeDays += 1;
      const parts = [];
      if (s.hasStrength) parts.push(`力量 ${Math.round(s.strengthSec / 60) || '—'} 分钟`);
      if (s.hasCardio) parts.push(`有氧 ${Math.round(s.cardioSec / 60)} 分钟`);
      if (s.hasBody) parts.push('身体记录');
      const label = parts.join(' · ') || '记录';
      const selected = state.heatSelectedDate === d;
      cells.push(`<i class="heat-cell level-${level} has-entry${d === end ? ' is-today' : ''}${selected ? ' selected' : ''}" data-entry-id="${entry.id}" data-date="${d}" role="button" tabindex="0" aria-pressed="${selected}" title="${d} 周${CF.weekdayCn(d)} ${label}" aria-label="${d} 周${CF.weekdayCn(d)} ${label}"></i>`);
    }
    for (let w = 0; w < 12; w += 1) {
      const weekDate = CF.addDays(start, w * 7);
      const month = Number(weekDate.slice(5, 7));
      if (month !== lastMonth) {
        monthCells.push(`<span style="grid-column: ${w + 1}">${month}月</span>`);
        lastMonth = month;
      }
    }
    if (monthsBox) monthsBox.innerHTML = monthCells.join('');
    box.innerHTML = cells.join('');
    if (summary) summary.textContent = `近 12 周 · ${activeDays} 天`;
    if (rangeLabel) rangeLabel.textContent = `${start.slice(5)} ~ ${end.slice(5)}`;
    if (state.heatSelectedDate && !entryByDate.has(state.heatSelectedDate)) state.heatSelectedDate = null;
    renderHeatDayDetail();
  }

  function renderStatsAI(agg, prevAgg, options = {}) {
    const box = $('#statsLocalSummary');
    const chips = $('#statsAiChips');
    if (!box || !chips) return;

    const sentences = [];
    if (!agg.sessions) {
      sentences.push('当前周期还没有训练记录，先保存一次训练或截图，统计会自动汇总。');
    } else {
      sentences.push(`共 ${agg.sessions} 次训练、${fmtDurationHM(agg.totalSec)}，其中力量 ${agg.strengthSessions} 次、有氧 ${agg.cardioSessions} 次。`);
      if (options.showCompare && prevAgg?.sessions) {
        const sessionPct = Math.round(((agg.sessions - prevAgg.sessions) / prevAgg.sessions) * 100);
        if (sessionPct !== 0) {
          sentences.push(`训练次数较上一周期${sessionPct > 0 ? '增加' : '减少'} ${Math.abs(sessionPct)}%。`);
        }
      }
      if (options.showCompare && prevAgg?.tonnage > 0 && agg.tonnage > 0) {
        const tonnagePct = Math.round(((agg.tonnage - prevAgg.tonnage) / prevAgg.tonnage) * 100);
        if (Math.abs(tonnagePct) >= 5) {
          sentences.push(`力量容量${tonnagePct > 0 ? '上升' : '下降'} ${Math.abs(tonnagePct)}%。`);
        }
      }
      if (options.weightNow != null) {
        sentences.push(options.weightDelta == null
          ? `最新体重 ${options.weightNow} kg。`
          : `体重 ${options.weightDelta > 0 ? '增加' : options.weightDelta < 0 ? '下降' : '持平'} ${Math.abs(options.weightDelta).toFixed(1)} kg。`);
      }
    }

    box.innerHTML = `<span class="stats-local-label">本地速览</span><p>${sentences.map(esc).join('')}</p>`;

    const questionMap = {
      load: {
        label: '负荷合理吗',
        prompt: '请结合当前周期和上一周期的训练次数、时长、容量与有氧量，判断训练负荷是否合理，是否存在进步过快或恢复不足，并给出下一周期安排。',
      },
      run: {
        label: '有氧变化',
        prompt: '请重点分析跑步、骑行等有氧记录的距离、时长、配速、心率、步频和热量等指标变化，指出有氧能力或疲劳信号，并给出下一次有氧训练建议。',
      },
      strength: {
        label: '力量进展',
        prompt: '请重点分析力量容量、组数、肌群结构、主要动作 PR 和估算 1RM 趋势，指出是否需要渐进加重或安排减载。',
      },
      body: {
        label: '体重变化',
        prompt: '请结合体重、体脂、训练量和有氧量，分析当前身体数据变化是否合理，并给出饮食、有氧和力量训练配合建议。',
      },
      week: {
        label: '下周安排',
        prompt: '请基于当前统计和最近训练记录，安排下一周训练，明确训练日、动作、组数次数和有氧内容。',
      },
    };
    const available = [];
    if (agg.sessions) available.push('load', 'week');
    if (agg.cardioSessions || agg.cardioKm) available.push('run');
    if (agg.tonnage || agg.sets) available.push('strength');
    if (options.weightNow != null) available.push('body');

    const tabOrder = {
      overview: ['load', 'run', 'strength', 'body', 'week'],
      run: ['run', 'load', 'week', 'body'],
      strength: ['strength', 'load', 'week', 'body'],
      body: ['body', 'load', 'run', 'strength'],
    }[options.tab || 'overview'];
    const questions = [...new Set([...tabOrder.filter((key) => available.includes(key)), ...available])]
      .slice(0, 4)
      .map((key) => questionMap[key]);

    if (!questions.length) {
      questions.push({ label: '如何开始记录', prompt: '我刚开始使用，请告诉我应该优先记录哪些训练数据，以及如何安排第一周训练。' });
    }
    chips.innerHTML = questions.map((q) =>
      `<button type="button" class="stats-q" data-stats-question="${esc(q.prompt)}">${esc(q.label)}</button>`).join('');
  }

  function renderTrainingLoadCard() {
    const box = $('#trainingLoadBody');
    if (!box) return;
    const load = CF.trainingLoad(state.entries);
    const badge = $('#trainingLoadBadge');
    if (badge) badge.textContent = load.historyDays >= 7 ? `按近 ${load.historyDays} 天记录` : '数据不足 7 天';
    if (!load.sessions28) {
      box.innerHTML = '<div class="hint">还没有足够的训练记录，保存几次训练后这里会计算负荷与恢复。</div>';
      return;
    }
    const ratioText = load.ratio != null ? load.ratio.toFixed(2) : '—';
    const pct = load.ratio != null ? Math.min(100, Math.max(0, (load.ratio / 2) * 100)) : 0;
    const groups = load.groups48h.length
      ? load.groups48h.map((g) => `<span class="load-group tone-${g.level}">${esc(g.name)} <b>${g.sets} 组</b><em>${esc(g.label)}</em></span>`).join('')
      : '<span class="hint">近两天没有力量训练记录。</span>';
    const drift = load.runDrift.length
      ? load.runDrift.map((d) => {
        const fmt = (v) => `${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(1)}%`;
        return `<div class="load-drift-row"><span>${esc(String(d.date).slice(5))} ${esc(d.kind || '跑步')} · ${d.km} km</span><b>配速 ${fmt(d.paceFadePct)} · 心率 ${fmt(d.hrDriftPct)}</b></div>`;
      }).join('')
      : '';
    box.innerHTML = `
      <div class="load-grid">
        <div class="load-stat tone-${esc(load.tone)}">
          <span>急慢性负荷比</span>
          <b>${ratioText}</b>
          <em>${esc(load.status || '数据不足')}</em>
        </div>
        <div class="load-stat">
          <span>近 7 天</span>
          <b>${Math.round(load.acuteMinutes)}<small> 分</small></b>
          <em>${load.sessions7} 次训练</em>
        </div>
        <div class="load-stat">
          <span>周均</span>
          <b>${load.chronicWeeklyMinutes != null ? Math.round(load.chronicWeeklyMinutes) : '—'}<small> 分</small></b>
          <em>${load.estimated ? '含力量时长估算' : '按记录时长'}</em>
        </div>
        <div class="load-stat">
          <span>连续训练</span>
          <b>${load.streak.current}<small> 天</small></b>
          <em>${load.streak.current ? '注意安排休息' : `已休息 ${load.streak.restDays} 天`}</em>
        </div>
      </div>
      <div class="load-ratio-track" aria-hidden="true"><span class="zone-good"></span><i style="left:${pct}%"></i></div>
      <div class="load-section">
        <div class="load-section-title">近两天肌群组数</div>
        <div class="load-groups">${groups}</div>
      </div>
      ${drift ? `<div class="load-section"><div class="load-section-title">最近跑步分段漂移（正值为后段变慢或心率上升）</div>${drift}</div>` : ''}`;
  }

  // ---------- 统计页挂件 ----------
  function renderWidgetToggles() {
    const box = $('#widgetToggles');
    if (!box || !window.CFWidgets) return;
    const all = CFWidgets.list();
    const enabled = CFWidgets.enabledIds(state.settings);
    box.innerHTML = all.length ? all.map((w) => `
      <label class="widget-toggle">
        <span class="widget-toggle-text">
          <b>${esc(w.icon ? `${w.icon} ` : '')}${esc(w.name)}</b>
          <small>${esc(w.description)}</small>
        </span>
        <input type="checkbox" data-widget-toggle="${esc(w.id)}" ${enabled.includes(w.id) ? 'checked' : ''} />
      </label>`).join('') : '<div class="hint">当前版本还没有可添加的挂件。</div>';
    const badge = $('#widgetBadge');
    if (badge) badge.textContent = `${enabled.length} / ${all.length} 已启用`;
  }

  function renderWidgets() {
    const box = $('#statsWidgets');
    if (!box) return;
    if (!window.CFWidgets) { box.innerHTML = ''; return; }
    const ids = CFWidgets.enabledIds(state.settings);
    if (!ids.length) {
      box.innerHTML = `<div class="widget-empty">
        <span>按需添加专项挂件（例如半马跑步）；不添加就不占页面。</span>
        <button type="button" class="mini-btn" data-widget-manage>去设置添加</button>
      </div>`;
      return;
    }
    const cfg = aiCfg();
    const aiAvailable = !!(cfg.apiKey && cfg.model);
    const today = CF.todayISO();
    const ctx = {
      entries: state.entries,
      settings: state.settings,
      goal: state.settings.goalText || '',
      raceDate: state.settings.raceDate || '',
      weeklyGoal: state.settings.weeklyGoal,
      today,
      aiAvailable,
      runningFocus: CF.runningFocus(state.entries, {
        goal: state.settings.goalText || '', raceDate: state.settings.raceDate || '',
        weeklyGoal: state.settings.weeklyGoal, today,
      }),
    };
    box.innerHTML = ids.map((id) => {
      const def = CFWidgets.get(id);
      if (!def) return '';
      return `<div class="card widget-card" data-widget-id="${esc(id)}">
        <div class="card-head">
          <h3>${esc(def.icon ? `${def.icon} ` : '')}${esc(def.name)}</h3>
          <span class="badge">挂件</span>
        </div>
        <div class="widget-body">${CFWidgets.render(id, ctx)}</div>
      </div>`;
    }).join('');
  }

  function askWidgetAi(id) {
    if (id !== 'running-focus') return;
    const today = CF.todayISO();
    const data = CF.runningFocus(state.entries, {
      goal: state.settings.goalText || '', raceDate: state.settings.raceDate || '',
      weeklyGoal: state.settings.weeklyGoal, today,
    });
    if (!data.hasData) { toast(data.reason || '还没有足够的跑步记录'); return; }
    const target = data.targetHalfText
      ? `，目标半马 ${data.targetHalfText}（目标配速 ${CF.fmtPace(data.targetPace)}）`
      : '';
    const basisRuns = Array.isArray(data.basisRuns) ? data.basisRuns : [];
    const basisText = basisRuns.length > 1
      ? `综合近 90 天 ${basisRuns.length} 次跑步：${basisRuns.map((r) => `${r.date} ${r.kind} ${r.km} km 配速 ${CF.fmtPace(r.pace)}`).join('、')}`
      : `基于 ${data.basis.date} ${data.basis.kind} ${data.basis.km} km，配速 ${CF.fmtPace(data.basis.pace)}`;
    const planText = data.plan
      ? `；本周备赛计划为${data.plan.phaseLabel}${data.plan.hasRace ? `（距比赛 ${data.plan.daysLeft} 天）` : ''}，已完成 ${data.plan.completed}/${data.plan.total}，安排：${data.plan.sessions.map((s) => `${s.label}${s.done ? '（已完成）' : '（待完成）'}`).join('、')}`
      : '';
    const trend = data.trend;
    const trendText = trend && trend.deltaSec != null
      ? `；近 ${Math.max(1, Math.round(CF.diffDays(trend.last.date, trend.first.date) / 7))} 周半马预测变化 ${trend.deltaSec < 0 ? '快' : '慢'} ${CF.fmtDur(Math.abs(trend.deltaSec))}${trend.best5k ? `，5 km 最好 ${trend.best5k.text}` : ''}${trend.best10k ? `，10 km 最好 ${trend.best10k.text}` : ''}`
      : '';
    askAboutCurrentStats(`请结合半马跑步挂件与统计数据给训练建议：当前半马等价预测 ${data.predictedHalfText}（${basisText}）${target}${planText}${trendText}。请说明预测的可信度和限制，并给出未来 4 周的配速区间安排、长距离/节奏/间歇比例、力量配合和风险提醒。`);
  }

  // ---------- AI 周报 / 月报 ----------
  function reportDir() {
    const raw = String((state.settings.sync && state.settings.sync.path) || 'data/workouts').trim().replace(/^\/+|\/+$/g, '');
    const root = raw.replace(/\/?workouts$/i, '');
    return `${root || 'data'}/reports`;
  }

  function reportPathFor(period) {
    return `${reportDir()}/${period.key}.md`;
  }

  function reportContext(period) {
    const days = Math.max(1, CF.diffDays(period.to, period.from) + 1);
    const prevTo = CF.addDays(period.from, -1);
    const prevFrom = CF.addDays(prevTo, -(days - 1));
    const curAgg = CF.rangeStats(state.entries, period.from, period.to);
    const prevAgg = CF.rangeStats(state.entries, prevFrom, prevTo);
    const periodEntries = state.entries
      .filter((e) => e.date >= period.from && e.date <= period.to)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    const load = CF.trainingLoad(state.entries, { today: period.to });
    const rf = CF.runningFocus(state.entries, {
      goal: state.settings.goalText || '', raceDate: state.settings.raceDate || '',
      weeklyGoal: state.settings.weeklyGoal, today: period.to,
    });
    return {
      请求类型: 'period_report',
      当前日期: CF.todayISO(),
      周期: { 类型: period.mode === 'month' ? '月报' : '周报', 标题: period.title, 开始: period.from, 结束: period.to },
      当前周期汇总: CF.statsBrief(curAgg, prevAgg, { from: period.from, to: period.to }),
      上一周期汇总: CF.statsBrief(prevAgg, null, { from: prevFrom, to: prevTo }),
      负荷与恢复: {
        急慢性比: load.ratio,
        状态: load.status,
        近7天分钟: Math.round(load.acuteMinutes),
        周均分钟: load.chronicWeeklyMinutes != null ? Math.round(load.chronicWeeklyMinutes) : null,
        连续训练天数: load.streak.current,
        近两天肌群: load.groups48h,
        最近跑步漂移: load.runDrift,
      },
      目标: state.settings.goalText || '',
      教练长期备忘: state.settings.coachMemory || '',
      半马跑步挂件: rf.hasData
        ? {
          半马等价预测: rf.predictedHalfText,
          参考次数: rf.basisCount || (rf.basisRuns || []).length || 1,
          参考记录: (rf.basisRuns || []).map((r) => ({
            日期: r.date, 项目: r.kind, 距离km: r.km, 配速: CF.fmtPace(r.pace), 半马等价: CF.fmtDur(r.halfSec),
          })),
          预测基准: rf.basis,
          目标半马: rf.targetHalfText || null,
          备赛计划: rf.plan ? {
            比赛日期: rf.plan.raceDate || null,
            阶段: rf.plan.phaseLabel,
            倒计时天: rf.plan.daysLeft,
            本周完成: `${rf.plan.completed}/${rf.plan.total}`,
            本周跑量km: rf.plan.weekRunsKm,
            本周安排: rf.plan.sessions.map((s) => ({ 内容: s.label, 目标: s.target, 已完成: s.done })),
          } : null,
          预测趋势: rf.trend && rf.trend.points.length > 1 ? {
            起点: `${rf.trend.first.date} ${rf.trend.first.text}`,
            当前: `${rf.trend.last.date} ${rf.trend.last.text}`,
            变化秒: rf.trend.deltaSec,
          } : null,
        }
        : { 说明: rf.reason },
      主要力量成绩: CF.prList(state.entries).slice(0, 8).map((p) => ({
        动作: p.exercise,
        重量kg: p.bestWeight,
        次数: p.bestReps,
        估算1RM: p.e1rm ? Math.round(p.e1rm) : null,
        日期: p.bestDate,
      })),
      周期内记录: periodEntries.slice(0, 20).map(CF.trainingEntryBrief),
    };
  }

  function reportSystemPrompt() {
    return `你是 AIFit 的训练复盘教练。请根据用户提供的周期事实 JSON，写一份可直接归档的中文 Markdown 训练周报或月报。

要求：
1. 严格引用 JSON 中的真实日期、训练次数、时长、容量、配速、心率、负荷比和记录内容；没有的数据不要编造，数据不足时明确说明。若出现“力量时长不完整”，不要把“已记录力量分钟”当作力量训练总时长，应注明已记录时长覆盖的次数或改用力量训练天数、组数、容量。
2. 固定结构：一级标题（使用“周期.标题”）、## 概况、## 亮点、## 风险与不足、## 下周期建议。
3. 下周期建议给 3–5 条，具体到频率、动作/距离、强度或恢复安排，避免空泛口号。
4. 周报 500–800 字，月报 700–1000 字。不做医疗诊断；疼痛、胸闷、眩晕等情况建议停止训练并咨询专业人士。
5. 只输出 Markdown 正文，不要代码块，不要声称已经修改或写入了任何训练数据。`;
  }

  async function pushReportToGitHub(path, text, title) {
    const cfg = state.settings.sync || {};
    if (!window.CFSync || !CFSync.isConfigured(cfg)) throw new Error('未配置 GitHub 同步');
    if (!String(cfg.token || '').trim()) throw new Error('未填写 GitHub Access Token');
    const reportCfg = { ...cfg, path };
    const existing = await CFSync.getFile(reportCfg);
    const body = text.endsWith('\n') ? text : `${text}\n`;
    return CFSync.putFile(reportCfg, body, existing.sha, `docs(report): ${title}`);
  }

  function renderReportCard() {
    const select = $('#reportPeriod');
    const btn = $('#btnGenerateReport');
    const hint = $('#reportHint');
    const badge = $('#reportBadge');
    const preview = $('#reportPreview');
    if (!select || !btn || !hint || !badge || !preview) return;
    const mode = state.reportMode === 'month' ? 'month' : 'week';
    select.value = mode;
    const period = CF.reportPeriod(mode, CF.todayISO());
    badge.textContent = period.label;
    const path = reportPathFor(period);
    const cfg = state.settings.sync || {};
    const canPush = !!(window.CFSync && CFSync.isConfigured(cfg) && String(cfg.token || '').trim());
    hint.textContent = canPush
      ? `AI 生成${mode === 'month' ? '本月' : '本周'}复盘后，会直接写入 GitHub：${path}（同名报告会更新）。`
      : `AI 生成后先在页面预览；配置 GitHub 同步和 Access Token 后会写入 ${path}。`;
    btn.disabled = !!state.reportBusy;
    btn.textContent = state.reportBusy ? 'AI 生成中…' : '生成并推送 GitHub';
    const r = state.reportResult;
    if (!r || r.periodKey !== period.key) {
      preview.hidden = true;
      preview.innerHTML = '';
      return;
    }
    preview.hidden = false;
    let status = '';
    if (r.loading) status = '<div class="report-status">正在整理周期数据并生成复盘…</div>';
    else if (r.error) status = `<div class="report-status bad">生成失败：${esc(r.error)}</div>`;
    else if (r.pushed) status = `<div class="report-status good">已推送到 ${esc(r.path)}${r.commit ? ` · commit ${esc(r.commit)}` : ''}</div>`;
    else status = `<div class="report-status warn">已生成，但未推送${r.pushError ? `：${esc(r.pushError)}` : '（请先配置 GitHub 同步）'}</div>`;
    preview.innerHTML = status + (r.text ? renderMarkdownLite(r.text) : '');
  }

  async function generatePeriodReport() {
    if (state.reportBusy) return;
    const cfg = aiCfg();
    if (!cfg.apiKey || !cfg.model) {
      toast('请先配置 AI 模型');
      switchTab('settings');
      return;
    }
    const period = CF.reportPeriod(state.reportMode, CF.todayISO());
    const path = reportPathFor(period);
    state.reportBusy = true;
    state.reportResult = {
      loading: true, periodKey: period.key, title: period.title, path,
      text: '', pushed: false, pushError: '', error: '', commit: '',
    };
    renderReportCard();
    try {
      const result = await runWithAgentOrChat(cfg, {
        system: reportSystemPrompt(),
        prompt: JSON.stringify(reportContext(period), null, 1),
        maxTokens: 2000,
        effort: 'fast',
        maxTurns: 2,
        readOnly: true,
      });
      let text = String(result.text || '').trim();
      if (!text) throw new Error('AI 未返回内容');
      if (!/^#\s/.test(text)) text = `# ${period.title}\n\n${text}`;
      let pushed = false;
      let pushError = '';
      let commit = '';
      try {
        const res = await pushReportToGitHub(path, text, period.title);
        pushed = true;
        commit = res.commit ? String(res.commit).slice(0, 7) : '';
      } catch (e) {
        pushError = e?.message || String(e);
      }
      state.reportResult = {
        loading: false, periodKey: period.key, title: period.title, path, text,
        pushed, pushError, error: '', commit, updatedAt: new Date().toISOString(),
      };
      if (pushed) toast(`复盘已推送 ${path}`);
      else toast(pushError ? '复盘已生成，但推送 GitHub 失败' : '复盘已生成');
    } catch (e) {
      state.reportResult = {
        loading: false, periodKey: period.key, title: period.title, path,
        text: '', pushed: false, pushError: '', error: e?.message || String(e), commit: '',
      };
      toast('复盘生成失败');
    }
    state.reportBusy = false;
    renderReportCard();
  }

  function renderStats() {
    const { from, to } = periodRange();
    const agg = CF.rangeStats(state.entries, from, to);
    const prevAgg = CF.rangeStats(state.entries, CF.addDays(from, -agg.days), CF.addDays(from, -1));
    const body = CF.bodySeries(state.entries.filter((e) => e.date >= from && e.date <= to));
    const bodyAll = CF.bodySeries(state.entries);
    const weightNow = bodyAll.length ? bodyAll[bodyAll.length - 1].weight : null;
    const weightDelta = body.length >= 2 ? body[body.length - 1].weight - body[0].weight : null;
    const showPeriodCompare = state.period !== 365 && state.period !== 'all';
    const statsTabs = ['overview', 'run', 'strength', 'body'];
    if (!statsTabs.includes(state.statsTab)) state.statsTab = 'overview';
    renderStatsAI(agg, prevAgg, {
      showCompare: showPeriodCompare,
      weightNow,
      weightDelta,
      tab: state.statsTab,
    });
    renderTrainingLoadCard();
    renderWidgets();
    renderReportCard();
    $$('#statsTabs [data-stats-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.statsTab === state.statsTab);
    });
    $$('[data-stats-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.statsPanel !== state.statsTab;
    });

    const kpis = [
      { k: '训练次数', v: agg.sessions, sub: `力量 ${agg.strengthSessions} · 有氧 ${agg.cardioSessions}`, delta: showPeriodCompare ? agg.sessions - prevAgg.sessions : null, tab: 'overview', target: '#chartSessions' },
      { k: '总时长', v: fmtDurationHM(agg.totalSec), sub: `力量 ${fmtDurationHM(agg.strengthSec)} · 有氧 ${fmtDurationHM(agg.cardioSec)}`, tab: 'overview', target: '#analysisBody' },
      { k: '力量时长', v: fmtDurationHM(agg.strengthSec), sub: `${agg.sets} 组 / ${agg.reps} 次${agg.strengthEstimatedSec ? ' · 含估算' : ''}`, tab: 'strength', target: '#chartTonnage' },
      { k: '有氧时长', v: fmtDurationHM(agg.cardioSec), sub: `${CF.round(agg.cardioKm, 1)} km`, delta: showPeriodCompare && prevAgg.cardioSec ? Math.round(((agg.cardioSec - prevAgg.cardioSec) / prevAgg.cardioSec) * 100) : null, pct: true, tab: 'run', target: '#chartRun' },
      { k: '力量容量', v: CF.fmtTonnage(agg.tonnage), sub: `${agg.sets} 组 / ${agg.reps} 次`, delta: showPeriodCompare && prevAgg.tonnage ? Math.round(((agg.tonnage - prevAgg.tonnage) / prevAgg.tonnage) * 100) : null, pct: true, tab: 'strength', target: '#chartTonnage' },
      { k: '体重', v: weightNow ? `${weightNow} kg` : '—', sub: weightDelta == null ? '可在身体页记录' : `区间 ${weightDelta > 0 ? '+' : ''}${weightDelta.toFixed(1)} kg`, tab: 'body', target: '#chartWeight' },
    ];
    if (agg.avgHR || agg.hrMax || agg.hrMin) {
      kpis.push({
        k: '心率',
        v: agg.avgHR ? `${agg.avgHR}` : '—',
        sub: `最高 ${agg.hrMax || '—'} · 最低 ${agg.hrMin || '—'} bpm`,
        tab: 'run', target: '#chartRun',
      });
    }
    if (agg.kcal) kpis.push({ k: '消耗热量', v: `${agg.kcal}`, sub: '有氧记录汇总 kcal', tab: 'run', target: '#cardioTable' });
    if (agg.elevationGainM) kpis.push({ k: '累计爬升', v: `${agg.elevationGainM} m`, sub: '有氧记录汇总', tab: 'run', target: '#chartRun' });
    $('#kpiGrid').innerHTML = kpis.map((x) => `
      <div class="kpi kpi-link" data-detail-tab="${x.tab}" data-detail-target="${x.target}" role="button" tabindex="0" aria-label="查看${esc(x.k)}细节">
        <span class="kpi-chevron" aria-hidden="true">›</span>
        <div class="kpi-k">${x.k}</div>
        <div class="kpi-v">${x.v}</div>
        <div class="kpi-sub">${x.sub}${x.delta != null ? `<span class="delta ${x.delta >= 0 ? 'up' : 'down'}">${x.delta >= 0 ? '+' : ''}${x.delta}${x.pct ? '%' : ''}</span>` : ''}</div>
      </div>`).join('');

    $$('#periodChips .chip-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.period === String(state.period));
    });
    renderAnalysis();

    const groupBox = $('#groupBars');
    if (groupBox) {
      const groupEntries = Object.entries(agg.groups || {}).sort((a, b) => b[1] - a[1]);
      const maxGroup = groupEntries.length ? groupEntries[0][1] : 0;
      groupBox.innerHTML = groupEntries.length ? groupEntries.map(([name, count]) => `
        <div class="group-bar-row">
          <span class="group-bar-label">${esc(name)}</span>
          <div class="group-bar-track"><i style="width:${Math.max(8, Math.round(count / maxGroup * 100))}%"></i></div>
          <b>${count}</b>
        </div>`).join('') : '<div class="hint">区间内没有力量动作记录。</div>';
    }

    const statsRangeLabel = $('#statsAiRange');
    if (statsRangeLabel) {
      statsRangeLabel.textContent = state.period === 'all' ? `${from} ~ ${to}` : `近 ${agg.days} 天`;
    }

    renderTrainingHeatmap(to);

    const unit = chartBucketUnit(agg.days);
    const buckets = bucketSeries(state.entries, from, to, unit);
    const rangeTitle = (w) => `${w.rangeStart.slice(5).replace('-', '/')}–${w.rangeEnd.slice(5).replace('-', '/')}`;

    const distributionDays = Number(state.distributionDays) || 30;
    const distributionFrom = CF.addDays(to, -(distributionDays - 1));
    const distributionBuckets = bucketSeries(state.entries, distributionFrom, to, chartBucketUnit(distributionDays));
    const typeDefs = [
      { key: 'strength', label: '力量', color: themeColor('--chart-blue', '#0a84ff') },
      { key: 'run', label: '跑步', color: themeColor('--chart-green', '#30d158') },
      { key: 'ride', label: '骑行', color: themeColor('--chart-orange', '#ff9f0a') },
      { key: 'other', label: '其他有氧', color: themeColor('--chart-purple', '#bf5af2') },
    ];
    const countActivityTypes = (start, end) => {
      const counts = { strength: 0, run: 0, ride: 0, other: 0 };
      state.entries.filter((e) => e.date >= start && e.date <= end).forEach((e) => {
        if ((e.strength || []).length) counts.strength += 1;
        (e.cardio || []).forEach((c) => {
          const kind = String(c.kind || '');
          if (kind.includes('跑')) counts.run += 1;
          else if (/骑|单车|骑行/.test(kind)) counts.ride += 1;
          else counts.other += 1;
        });
      });
      return counts;
    };
    const legendEl = $('#sessionLegend');
    if (legendEl) {
      legendEl.innerHTML = typeDefs.map((t) =>
        `<span><i style="background:${t.color}"></i>${t.label}</span>`).join('');
    }
    const distributionSelect = $('#distributionDaysSelect');
    if (distributionSelect) distributionSelect.value = String(distributionDays);
    Charts.bars($('#chartSessions'), {
      data: distributionBuckets.map((w) => {
        const counts = countActivityTypes(w.rangeStart, w.rangeEnd);
        const total = typeDefs.reduce((sum, t) => sum + counts[t.key], 0);
        return {
          label: w.label,
          value: total,
          segments: typeDefs.map((t) => ({ value: counts[t.key], color: t.color })),
          tipTitle: rangeTitle(w),
          tipLines: [
            `共 ${total} 次运动`,
            ...typeDefs.filter((t) => counts[t.key]).map((t) => `${t.label} ${counts[t.key]} 次`),
            `训练日 ${w.sessions} 天`,
          ],
        };
      }),
      height: 190, integerY: true, yFmt: (v) => String(Math.round(v)),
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
      $('#exHistory').innerHTML = '';
    } else {
      const selectedExists = exList.some((e) => e.exercise === state.selectedExercise);
      const cur = (sel.value && exList.some((e) => e.exercise === sel.value))
        ? sel.value
        : (selectedExists ? state.selectedExercise : exList[0].exercise);
      state.selectedExercise = cur;
      sel.innerHTML = exList.map((e) => `<option value="${esc(e.exercise)}" ${e.exercise === cur ? 'selected' : ''}>${esc(e.exercise)}（${e.sessions} 次）</option>`).join('');
      const series = CF.exerciseSeries(state.entries, cur);
      const hasWeight = series.some((p) => (p.topWeight || p.weight) > 0);
      const metricButtons = $$('#exMetricChips [data-ex-metric]');
      let exMetric = state.exMetric || (hasWeight ? 'e1rm' : 'reps');
      if ((exMetric === 'e1rm' || exMetric === 'weight') && !hasWeight) exMetric = 'reps';
      state.exMetric = exMetric;
      metricButtons.forEach((btn) => {
        const metric = btn.dataset.exMetric;
        btn.classList.toggle('active', metric === exMetric);
        btn.disabled = (metric === 'e1rm' || metric === 'weight') && !hasWeight;
      });
      const metricConfig = {
        e1rm: {
          name: '估算 1RM',
          color: themeColor('--chart-pink', '#ff375f'),
          value: (p) => p.e1rm || null,
          fmt: (v) => `${Math.round(v)} kg`,
          tip: (p) => `${Math.round(p.e1rm)} kg 估算 1RM`,
        },
        weight: {
          name: '最高重量',
          color: themeColor('--chart-blue', '#0a84ff'),
          value: (p) => p.topWeight || p.weight || null,
          fmt: (v) => `${Math.round(v)} kg`,
          tip: (p) => `${Math.round(p.topWeight || p.weight)} kg 最高单组重量`,
        },
        reps: {
          name: '总次数',
          color: themeColor('--chart-green', '#30d158'),
          value: (p) => p.repsTotal || null,
          fmt: (v) => `${Math.round(v)} 次`,
          tip: (p) => `总次数 ${p.repsTotal} 次`,
        },
      }[exMetric];
      Charts.line($('#chartEx'), {
        height: 210,
        area: true,
        integerY: exMetric === 'reps',
        series: [{ name: metricConfig.name, color: metricConfig.color, points: series.map((p) => ({
          x: p.date,
          y: metricConfig.value(p),
          label: `${p.date} ${metricConfig.tip(p)}`,
          tipLines: [metricConfig.tip(p)],
        })) }],
        yFmt: metricConfig.fmt,
        xFmt: (x) => x.slice(5),
        xTipFmt: (x) => x,
      });

      const recentSets = series.slice(-3).reverse();
      $('#exHistory').innerHTML = recentSets.length ? `
        <div class="ex-history-head">最近 ${recentSets.length} 次</div>
        <div class="ex-history-list">
          ${recentSets.map((p) => `
            <button type="button" class="ex-history-row" data-entry-id="${esc(p.id || '')}" data-date="${esc(p.date)}" title="查看 ${p.date} 的训练记录">
              <span class="ex-history-date">${p.date.slice(5)}</span>
              <span class="ex-history-set">${esc(formatExerciseSet(p.topWeight, p.topReps, p.topSets, { exercise: cur }))}</span>
              <span class="ex-history-meta">${p.repsTotal ? `${p.repsTotal} 次` : ''}${p.e1rm ? ` · E1 ${Math.round(p.e1rm)}` : ''}</span>
            </button>`).join('')}
        </div>` : '';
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
      <table class="mini-table pr-table"><thead><tr><th>动作</th><th>最大组</th><th>估算组</th><th>1RM kg</th><th>次数</th></tr></thead><tbody>
      ${prs.map((p) => {
        const maxText = p.topWeight
          ? formatExerciseSet(p.topWeight, p.topReps, p.topSets, { includeUnit: false, exercise: p.exercise })
          : (p.bestReps ? formatExerciseSet(0, p.bestReps, 0, { exercise: p.exercise }) : '—');
        const e1Text = p.bestReps ? formatExerciseSet(p.bestWeight, p.bestReps, 0, { includeUnit: false, exercise: p.exercise }) : '—';
        const maxDate = p.topDate || (!p.topWeight ? p.bestDate : null);
        const e1Date = p.bestDate && p.bestDate !== maxDate ? p.bestDate : null;
        const dateHint = (date, prefix = '') => date
          ? `<small class="pr-sub-date">${prefix}${date.slice(5)}</small>`
          : '';
        return `<tr class="pr-row" data-exercise-trend="${esc(p.exercise)}" tabindex="0" role="button" title="查看 ${esc(p.exercise)} 趋势">
          <td>${esc(p.exercise)}</td>
          <td>${esc(maxText)}${dateHint(maxDate)}</td>
          <td>${esc(e1Text)}${dateHint(e1Date)}</td>
          <td>${p.e1rm || '—'}</td>
          <td class="dim">${p.sessions}</td>
        </tr>`;
      }).join('')}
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
  const COACH_CACHE_KEY = 'crossfit.coach.v3';
  const COACH_V2_KEY = 'crossfit.coach.v2';
  const COACH_LEGACY_KEY = 'crossfit.coach.v1';
  const COACH_MAX_MESSAGES = 40;
  const COACH_DEFAULT_MAX = 10;
  let coachConversations = [];
  let coachActiveId = '';
  let coachDeleted = {};
  let coachLoaded = false;
  let coachMessages = [];
  let coachEffort = 'high';
  let coachUpdatedAt = '';
  let coachRunning = false;
  let coachAbort = null;
  let coachTimer = null;
  let coachDeadline = null;
  let coachStartedAt = 0;
  let coachLastRender = 0;
  const coachTitlePending = new Set();
  const coachTitleTried = new Set();

  function coachElapsed(startedAt) {
    return `${Math.max(1, Math.round((Date.now() - startedAt) / 1000))}s`;
  }

  function coachMaxConversations() {
    const raw = Number(state?.settings?.coachMaxConversations);
    return Math.min(50, Math.max(1, Number.isFinite(raw) && raw > 0 ? Math.round(raw) : COACH_DEFAULT_MAX));
  }

  function activeCoachConversation() {
    let conv = coachConversations.find((c) => c.id === coachActiveId);
    if (!conv && coachConversations.length) {
      conv = coachConversations[0];
      coachActiveId = conv.id;
    }
    return conv || null;
  }

  function createCoachConversation(activate = true) {
    const now = new Date().toISOString();
    const conv = {
      id: `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: '新对话',
      aiTitle: '',
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    coachConversations.unshift(conv);
    if (activate) {
      coachActiveId = conv.id;
      coachMessages = conv.messages;
    }
    return conv;
  }

  function ensureCoachConversation() {
    let conv = activeCoachConversation();
    if (!conv) conv = createCoachConversation(true);
    coachActiveId = conv.id;
    coachMessages = conv.messages;
    return conv;
  }

  function trimCoachDeleted() {
    const keys = Object.keys(coachDeleted || {})
      .sort((a, b) => (Date.parse(coachDeleted[b]) || 0) - (Date.parse(coachDeleted[a]) || 0))
      .slice(0, 100);
    const next = {};
    keys.forEach((k) => { next[k] = coachDeleted[k]; });
    coachDeleted = next;
  }

  function pruneCoachConversations() {
    const limit = coachMaxConversations();
    if (coachConversations.length <= limit) return 0;
    const active = coachConversations.find((c) => c.id === coachActiveId);
    coachConversations.sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
    const kept = coachConversations.slice(0, limit);
    if (active && !kept.some((c) => c.id === active.id)) {
      kept[kept.length - 1] = active;
      kept.sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
    }
    const removed = coachConversations.filter((c) => !kept.includes(c));
    const now = new Date().toISOString();
    removed.forEach((c) => { coachDeleted[c.id] = now; });
    coachConversations = kept;
    trimCoachDeleted();
    return removed.length;
  }

  function loadCoachConversation() {
    if (coachLoaded) return;
    coachLoaded = true;
    try {
      let normalized = null;
      const savedV3 = JSON.parse(localStorage.getItem(COACH_CACHE_KEY) || 'null');
      if (savedV3) normalized = CF.normalizeCoachState(savedV3, COACH_MAX_MESSAGES);
      if (!normalized) {
        const savedV2 = JSON.parse(localStorage.getItem(COACH_V2_KEY) || 'null');
        if (savedV2) normalized = CF.normalizeCoachState(savedV2, COACH_MAX_MESSAGES);
      }
      if (!normalized) {
        const legacy = JSON.parse(localStorage.getItem(COACH_LEGACY_KEY) || 'null');
        if (legacy?.output) {
          const messages = [];
          if (legacy.question) messages.push({ role: 'user', content: legacy.question, ts: null });
          messages.push({ role: 'assistant', content: legacy.output, ts: null });
          normalized = CF.normalizeCoachState({ effort: 'high', messages, updatedAt: '' }, COACH_MAX_MESSAGES);
        }
      }
      if (normalized) {
        coachConversations = normalized.conversations || [];
        coachDeleted = normalized.deleted || {};
        coachEffort = normalized.effort || 'high';
        coachUpdatedAt = normalized.updatedAt || '';
        coachActiveId = normalized.activeId || coachConversations[0]?.id || '';
        if (savedV3 || localStorage.getItem(COACH_V2_KEY) || localStorage.getItem(COACH_LEGACY_KEY)) {
          try {
            localStorage.removeItem(COACH_V2_KEY);
            localStorage.removeItem(COACH_LEGACY_KEY);
          } catch (_) { /* 忽略旧缓存清理失败 */ }
        }
      }
    } catch (_) { /* 缓存损坏时使用空会话 */ }
    const conv = ensureCoachConversation();
    coachMessages = conv.messages;
    saveCoachConversation({ touch: false, render: false });
  }

  function setCoachConversationMenu(open) {
    const menu = $('#coachConversationMenu');
    const btn = $('#coachConversationBtn');
    if (!menu || !btn) return;
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function closeCoachConversationMenu() {
    setCoachConversationMenu(false);
  }

  function renderCoachEffortControl() {
    const group = $('#coachEffort');
    if (!group) return;
    group.querySelectorAll('.coach-effort-option').forEach((btn) => {
      const active = btn.dataset.effort === coachEffort;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  async function maybeNameCoachConversation(convId) {
    const id = String(convId || '');
    if (!id) return;
    const conv = coachConversations.find((c) => c.id === id);
    if (!conv || String(conv.aiTitle || '').trim()) return;
    if (coachTitlePending.has(id) || coachTitleTried.has(id)) return;
    const firstUser = (conv.messages || []).find((m) => m.role === 'user' && String(m.content || '').trim());
    const firstAssistant = (conv.messages || []).find((m) => m.role === 'assistant' && !m.error && String(m.content || '').trim());
    if (!firstUser || !firstAssistant) return;
    const cfg = aiCfg();
    if (!cfg.model || !cfg.base) return;
    coachTitlePending.add(id);
    coachTitleTried.add(id);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const raw = await AI.titleConversation(cfg, firstUser.content, firstAssistant.content, controller.signal);
      const title = CF.cleanCoachConversationTitle(raw, 8);
      if (!title) return;
      const target = coachConversations.find((c) => c.id === id);
      if (!target || String(target.aiTitle || '').trim()) return;
      const now = new Date().toISOString();
      target.aiTitle = title;
      target.title = title;
      target.updatedAt = now;
      if (target.id === coachActiveId) coachUpdatedAt = now;
      saveCoachConversation({ touch: false, push: true });
    } catch (_) {
      // 标题生成失败时保留“对话 N”编号，不影响主对话。
    } finally {
      clearTimeout(timer);
      coachTitlePending.delete(id);
    }
  }

  function renderCoachConversations() {
    const btn = $('#coachConversationBtn');
    const labelEl = $('#coachConversationLabel');
    const menu = $('#coachConversationMenu');
    if (!btn || !labelEl || !menu) return;
    const labels = CF.coachConversationLabels(coachConversations);
    const list = coachConversations.slice().sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
    const active = activeCoachConversation();
    const titleOf = (c) => {
      const aiTitle = CF.cleanCoachConversationTitle(c.aiTitle, 8);
      return aiTitle || labels[c.id] || '对话';
    };
    labelEl.textContent = active ? titleOf(active) : '对话';
    const optionsSig = list.map((c) => `${c.id}\u0001${titleOf(c)}`).join('\u0002');
    if (menu.dataset.optionsSig !== optionsSig) {
      menu.textContent = '';
      list.forEach((c) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'coach-conv-option';
        item.setAttribute('role', 'option');
        item.dataset.convId = c.id;
        const selected = c.id === coachActiveId;
        item.setAttribute('aria-selected', selected ? 'true' : 'false');
        const text = document.createElement('span');
        text.textContent = titleOf(c);
        item.appendChild(text);
        if (selected) {
          const check = document.createElement('span');
          check.className = 'coach-conv-check';
          check.textContent = '✓';
          item.appendChild(check);
        }
        menu.appendChild(item);
      });
      menu.dataset.optionsSig = optionsSig;
    } else {
      menu.querySelectorAll('.coach-conv-option').forEach((item) => {
        const selected = item.dataset.convId === coachActiveId;
        item.setAttribute('aria-selected', selected ? 'true' : 'false');
        const check = item.querySelector('.coach-conv-check');
        if (selected && !check) {
          const mark = document.createElement('span');
          mark.className = 'coach-conv-check';
          mark.textContent = '✓';
          item.appendChild(mark);
        } else if (!selected && check) {
          check.remove();
        }
      });
    }
    const del = $('#btnCoachDelete');
    if (del) del.disabled = !!coachRunning || !active || !active.messages.length;
  }

  function saveCoachConversation(options = {}) {
    const touch = options.touch !== false;
    if (touch) coachUpdatedAt = new Date().toISOString();
    let conv = activeCoachConversation();
    if (!conv && coachMessages.length) conv = ensureCoachConversation();
    if (conv) {
      coachMessages = conv.messages;
      conv.messages = coachMessages;
      if (touch) conv.updatedAt = coachUpdatedAt;
      if (!conv.createdAt) conv.createdAt = conv.updatedAt || coachUpdatedAt;
    }
    coachConversations.sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
    pruneCoachConversations();
    const labels = CF.coachConversationLabels(coachConversations);
    coachConversations.forEach((c) => {
      const aiTitle = CF.cleanCoachConversationTitle(c.aiTitle, 8);
      c.aiTitle = aiTitle;
      c.title = aiTitle || labels[c.id] || '对话';
    });
    try {
      localStorage.setItem(COACH_CACHE_KEY, JSON.stringify({
        version: 3,
        effort: coachEffort,
        activeId: coachActiveId,
        conversations: coachConversations.map((c) => ({
          ...c,
          messages: (c.messages || []).slice(-COACH_MAX_MESSAGES),
        })),
        deleted: coachDeleted,
        updatedAt: coachUpdatedAt || new Date().toISOString(),
      }));
    } catch (_) { /* 存储满不影响当前会话 */ }
    if (options.render !== false) renderCoachConversations();
    if (options.push) schedulePush();
  }

  function switchCoachConversation(id) {
    if (coachRunning) {
      toast('回答生成中，请先等待完成或停止');
      renderCoachConversations();
      return;
    }
    const conv = coachConversations.find((c) => c.id === id);
    if (!conv) return;
    coachActiveId = conv.id;
    coachMessages = conv.messages;
    saveCoachConversation({ touch: false, render: false });
    setCoachStatus('');
    renderCoach();
    renderCoachConversations();
    void maybeNameCoachConversation(conv.id);
    const touchDevice = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (!touchDevice) $('#aiQuestion')?.focus();
  }

  function adviceTimeText(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function clearAdvice(reason = 'stale') {
    const report = CF.adviceMetrics(state.entries, state.settings);
    state.advice = {
      ...report,
      goal: state.settings.goalText || '',
      loading: false,
      error: '',
      needConfig: false,
      aiText: '',
      updatedAt: '',
      staleReason: reason,
    };
    if (state.tab === 'insights') { renderInsights(); maybeAutoHeroInsight(); }
  }

  function expireStaleAdvice() {
    const advice = state.advice;
    if (!advice) return false;
    const hasContent = !!String(advice.aiText || '').trim() || !!advice.updatedAt;
    if (!hasContent) return false;
    if (CF.toLocalDateISO(advice.updatedAt) === CF.todayISO()) return false;
    clearAdvice('stale');
    save();
    return true;
  }

  function invalidateAdviceForRemoteData() {
    state.adviceRequestId += 1;
    state.adviceBusy = false;
    queuedAdviceRefresh = null;
    clearAdvice('sync');
    save();
  }

  function syncGoalInputs() {
    const now = new Date().toISOString();
    let changed = false;
    const goal = $('#goalInput');
    if (goal) {
      const next = goal.value.trim().slice(0, 500);
      if (next !== (state.settings.goalText || '')) {
        state.settings.goalText = next;
        state.profileUpdatedAt.goalText = now;
        changed = true;
      }
    }
    const memory = $('#coachMemoryInput');
    if (memory) {
      const next = memory.value.trim().slice(0, 800);
      if (next !== (state.settings.coachMemory || '')) {
        state.settings.coachMemory = next;
        state.profileUpdatedAt.coachMemory = now;
        changed = true;
      }
    }
    if (changed) schedulePush();
    return changed;
  }

  function renderInsights() {
    const goalInput = $('#goalInput');
    if (goalInput && document.activeElement !== goalInput) {
      goalInput.value = state.settings.goalText || '';
    }
    const memoryInput = $('#coachMemoryInput');
    if (memoryInput && document.activeElement !== memoryInput) {
      memoryInput.value = state.settings.coachMemory || '';
    }
    if (!$('#view-insights')) return;

    if (!state.advice && !state.adviceBusy) {
      state.advice = CF.adviceMetrics(state.entries, state.settings);
    }
    const advice = state.advice;
    if (!advice) return;
    const aiConfigured = (() => {
      const cfg = aiCfg();
      return !!(cfg.apiKey && cfg.model);
    })();

    const setText = (id, text) => { const el = $(id); if (el) el.textContent = text; };
    const heroCached = heroInsightCached();
    if (state.heroInsightBusy) {
      setText('#adviceHeadline', '正在结合最近训练生成今日重点…');
    } else if (heroCached) {
      setText('#adviceHeadline', heroCached.text);
    } else if (!aiConfigured) {
      setText('#adviceHeadline', '配置 AI 模型后，会结合最近 7 天训练生成今日重点。');
    } else {
      setText('#adviceHeadline', '今天还没生成今日重点，点击刷新结合最近训练生成。');
    }
    setText('#adviceUpdated', heroCached?.updatedAt ? `更新于 ${adviceTimeText(heroCached.updatedAt)}` : '');
    const heroBtn = $('#btnInsightHeroRefresh');
    if (heroBtn) {
      heroBtn.disabled = state.heroInsightBusy;
      heroBtn.textContent = state.heroInsightBusy ? '生成中…' : '刷新';
    }
    setText('#adviceRange', advice.range?.days ? `近 ${advice.range.days} 天` : '近 28 天');

    const ratioLabel = advice.metrics?.baselineReliable ? '急慢性负荷比' : '负荷比（基线不足）';
    const metrics = [
      { v: `${advice.metrics?.sessions7 ?? 0} 次`, k: '近 7 天训练' },
      { v: advice.metrics?.loadRatio != null ? `${advice.metrics.loadRatio}×` : '—', k: ratioLabel },
      { v: `${advice.metrics?.restDays ?? 0} 天`, k: '距上次训练' },
      { v: `${advice.metrics?.cardioMinutes7 ?? 0} 分`, k: '近 7 天有氧' },
    ];
    $('#adviceMetrics').innerHTML = metrics.map((m) =>
      `<div class="advice-metric"><b>${m.v}</b><span>${m.k}</span></div>`).join('');

    const aiBox = $('#adviceAi');
    if (aiBox) {
      if (advice.loading) {
        aiBox.innerHTML = '<div class="advice-loading">正在生成 AI 建议…</div>';
      } else {
        const errorHtml = advice.error
          ? `<div class="advice-error">AI 请求失败：${esc(advice.error)}。可点击右上角“手动更新”。</div>`
          : '';
        if (advice.aiText) {
          aiBox.innerHTML = errorHtml + renderMarkdownLite(advice.aiText);
        } else if (advice.needConfig || !aiConfigured) {
          aiBox.innerHTML = `
            <div class="advice-empty">
              <span>还没有配置 AI 模型。配置后，每次保存训练或修改目标都会生成针对性建议。</span>
              <button class="btn primary" type="button" data-advice-settings>去配置 AI</button>
            </div>`;
        } else if (advice.error) {
          aiBox.innerHTML = `
            <div class="advice-empty">
              <span>AI 建议生成失败：${esc(advice.error)}</span>
              <button class="btn primary" type="button" data-advice-retry>手动更新</button>
            </div>`;
        } else {
          aiBox.innerHTML = `
            <div class="advice-empty">
              <span>还没有生成练后分析。需要时点击“手动更新”，由 AI 结合最新训练记录生成。</span>
              <button class="btn primary" type="button" data-advice-retry>手动更新</button>
            </div>`;
        }
      }
    }

    const refreshBtn = $('#btnRefreshAdvice');
    if (refreshBtn) {
      refreshBtn.disabled = !!advice.loading;
      refreshBtn.textContent = advice.loading ? '更新中…' : '手动更新';
    }

    renderPrescription(aiConfigured);
  }

  function renderPrescription(aiConfigured) {
    const minutes = Number(state.settings.prescriptionMinutes) || 45;
    $$('#prescriptionMinutesChips [data-minutes]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.minutes) === minutes);
    });

    const btn = $('#btnGeneratePrescription');
    if (btn) {
      btn.disabled = !!state.prescriptionBusy;
      btn.textContent = state.prescriptionBusy ? '正在生成…' : (state.prescription?.aiText ? '重新生成处方' : '生成今日训练');
    }

    const meta = $('#prescriptionMeta');
    if (meta) {
      const p = state.prescription;
      if (state.prescriptionBusy || p?.loading) meta.textContent = 'AI 生成中';
      else if (p?.date === CF.todayISO()) meta.textContent = `今日 · ${p.minutes || minutes} 分钟`;
      else if (p?.date) meta.textContent = `${p.date.slice(5).replace('-', '/')} · ${p.minutes || minutes} 分钟`;
      else meta.textContent = '手动生成';
    }

    const box = $('#prescriptionAi');
    if (!box) return;
    const p = state.prescription;
    if (p?.loading && !p.aiText) {
      box.innerHTML = '<div class="advice-loading">正在结合近期训练安排今日处方…</div>';
      return;
    }

    const errorHtml = p?.error
      ? `<div class="advice-error">处方生成失败：${esc(p.error)}。可重试。</div>`
      : '';

    if (p?.aiText) {
      const staleHtml = p.date && p.date !== CF.todayISO()
        ? `<p class="prescription-stale">这是 ${p.date} 的处方；点击“重新生成处方”可按今天状态更新。</p>`
        : '';
      box.innerHTML = staleHtml + errorHtml + renderMarkdownLite(p.aiText);
      return;
    }

    if (!aiConfigured || p?.needConfig) {
      box.innerHTML = `
        <div class="advice-empty">
          <span>配置 AI 模型后，可按今天可用时间生成训练安排。</span>
          <button class="btn primary" type="button" data-prescription-settings>去配置 AI</button>
        </div>`;
      return;
    }

    if (p?.error) {
      box.innerHTML = `
        <div class="advice-empty">
          <span>处方生成失败：${esc(p.error)}</span>
          <button class="btn primary" type="button" data-prescription-retry>重新尝试</button>
        </div>`;
      return;
    }

    box.innerHTML = `
      <div class="advice-empty">
        <span>还没有今日处方。选择可用时长后点击生成，AI 会给出热身、主训练和调整方案。</span>
      </div>`;
  }

  function adviceContext(report, extra = {}) {
    const to = CF.todayISO();
    const from90 = CF.addDays(to, -89);
    const agg90 = CF.rangeStats(state.entries, from90, to);
    const recent = state.entries
      .filter((e) => e.date >= CF.addDays(to, -27))
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 12)
      .map(CF.trainingEntryBrief);
    const prs = CF.prList(state.entries).slice(0, 8);
    return {
      当前日期: to,
      用户目标: state.settings.goalText || '未设置明确目标；请给出保守、可执行的通用安排，并提示如何补充目标。',
      教练长期备忘: state.settings.coachMemory || '',
      近90天汇总: CF.statsBrief(agg90, null, { from: from90, to }),
      近期训练指标: report.metrics,
      最近记录: recent,
      主要PR: prs,
      ...extra,
    };
  }

  function advicePrompt(report, trigger) {
    return JSON.stringify(adviceContext(report, {
      请求类型: 'post_training_analysis',
      触发原因: trigger?.reason || 'manual',
      触发日期: trigger?.date || null,
    }), null, 1);
  }

  function prescriptionPrompt(report, options = {}) {
    return JSON.stringify(adviceContext(report, {
      请求类型: 'pre_workout_prescription',
      处方日期: CF.todayISO(),
      可用分钟: options.minutes || 45,
      使用场景: '用户即将开始训练，需要一份能在限定时间内直接执行的练前处方。',
    }), null, 1);
  }

  function prescriptionSystemPrompt() {
    return `你是 AIFit 的练前处方教练。用户即将开始训练，需要一份能在限定时间内直接执行的安排。

要求：
1. 先根据近期训练频率、负荷、休息天数和用户目标，判断今天适合力量、有氧、混合训练、主动恢复还是休息；数据不足时给保守方案。
2. 若安排训练，严格控制在用户选择的可用分钟内，包含热身、主训练和收尾；力量内容具体到动作、组数、次数、建议重量或 RPE/调整方向，有氧内容给时长和强度。
3. 优先参考最近训练中的动作和重量，不编造未记录的器械、伤病或设备数据；若建议休息，给出可执行的恢复活动。
4. 不提供医疗诊断；出现疼痛、眩晕、胸闷等信号时建议停止训练并咨询专业人士。
5. 使用简短中文 Markdown，固定结构：## 今日决定、## 时间安排、## 替代方案、## 注意。总长度控制在 600 字以内。`;
  }

  function adviceSystemPrompt() {
    return `你是 AIFit 的训练决策教练。用户主要通过训练截图和文字汇总数据，可能缺少睡眠、心率变异、实时配速曲线等设备恢复指标。

要求：
1. 先给“今天/下一次训练”的明确决定：正常练、降量、休息或恢复有氧，不要只复述数据。
2. 结合用户自然语言目标和当前负荷，给未来 7 天可执行安排；力量建议具体到动作、组数、次数或重量调整方向，有氧建议给时长和强度，不编造没有的数据。
3. 若数据不足，明确缺什么，并给保守默认方案。
4. 出现明显负荷骤增、长期停训后恢复、体重快速下降等信号时，优先提示恢复和降量。
5. 不提供医疗诊断；疼痛、眩晕、胸闷等情况建议停止训练并咨询专业人士。
6. 使用简短中文 Markdown，固定结构：## 今日判断、## 未来 7 天、## 目标推进、## 注意。总长度控制在 500 字以内。`;
  }

  async function runWithAgentOrChat(cfg, options = {}) {
    const {
      system, prompt, maxTokens = 1800, effort = 'fast', maxTurns = 3,
      readOnly = true, onDelta, signal, onToolEvent, onUsage, getEntries,
    } = options;
    const messages = [{ role: 'user', content: prompt }];
    const hasAgent = typeof CFAgent !== 'undefined' && CFAgent.isAvailable(cfg);
    if (hasAgent) {
      try {
        const result = await CFAgent.runTask({
          cfg,
          system,
          messages,
          effort,
          maxTurns,
          readOnly,
          signal,
          getEntries: getEntries || (() => state.entries),
          getProfile: () => state.settings.coachMemory || '',
          getSettings: () => state.settings,
          onDelta,
          onToolEvent,
          onUsage,
        });
        const text = String(result.finalText || '').trim();
        if (!text) throw new Error('AI 未返回内容');
        return { text, usedAgent: true, trace: result.trace || [], cards: result.cards || [], proposals: result.proposals || [], usage: result.usage || null };
      } catch (e) {
        const canFallback = e?.name !== 'AbortError' && CFAgent.shouldFallback(e);
        if (!canFallback) throw e;
      }
    }
    const text = await AI.chatStream(cfg, {
      system,
      messages,
      maxTokens,
      effort,
      onDelta,
      signal,
    });
    return { text: String(text || '').trim(), usedAgent: false, trace: [], cards: [], proposals: [] };
  }

  async function refreshAdvice(options = {}) {
    if (state.adviceBusy) {
      if (options.force) {
        queuedAdviceRefresh = null;
      } else {
        queuedAdviceRefresh = options;
        return;
      }
    }
    const report = CF.adviceMetrics(state.entries, state.settings);
    const cfg = aiCfg();

    if (!cfg.apiKey || !cfg.model) {
      state.adviceBusy = false;
      state.advice = {
        ...report,
        goal: state.settings.goalText || '',
        loading: false,
        error: '',
        needConfig: true,
        aiText: options.preserveText === false ? '' : (state.advice?.aiText || ''),
        updatedAt: state.advice?.updatedAt || '',
      };
      if (state.tab === 'insights') renderInsights();
      if (options.manual) {
        toast('请先配置 AI 模型');
        switchTab('settings');
      }
      return;
    }

    const requestId = ++state.adviceRequestId;
    const previousText = options.preserveText === false ? '' : (state.advice?.aiText || '');
    state.adviceBusy = true;
    state.advice = {
      ...report,
      goal: state.settings.goalText || '',
      trigger: options.reason || 'manual',
      loading: true,
      error: '',
      needConfig: false,
      aiText: previousText,
      updatedAt: state.advice?.updatedAt || '',
    };
    if (state.tab === 'insights') renderInsights();

    try {
      const result = await runWithAgentOrChat(cfg, {
        system: adviceSystemPrompt(),
        prompt: advicePrompt(report, options),
        maxTokens: 2200,
        effort: 'fast',
        maxTurns: 3,
        readOnly: true,
      });
      if (requestId !== state.adviceRequestId) return;
      const trimmed = String(result.text || '').trim();
      if (!trimmed) throw new Error('AI 未返回内容');
      state.advice.aiText = trimmed;
      state.advice.usedAgent = !!result.usedAgent;
      state.advice.updatedAt = new Date().toISOString();
      state.advice.error = '';
      save();
      schedulePush();
    } catch (e) {
      if (requestId !== state.adviceRequestId) return;
      state.advice.error = e?.message || String(e);
      state.advice.updatedAt = new Date().toISOString();
      save();
    } finally {
      if (requestId === state.adviceRequestId) {
        state.advice.loading = false;
        state.adviceBusy = false;
        if (state.tab === 'insights') renderInsights();
        const queued = queuedAdviceRefresh;
        queuedAdviceRefresh = null;
        if (queued) setTimeout(() => { void refreshAdvice(queued); }, 0);
      }
    }
  }

  async function generatePrescription(options = {}) {
    if (state.prescriptionBusy && !options.force) return;
    const report = CF.adviceMetrics(state.entries, state.settings);
    const cfg = aiCfg();
    const minutes = Number(state.settings.prescriptionMinutes) || 45;

    if (!cfg.apiKey || !cfg.model) {
      state.prescriptionBusy = false;
      state.prescription = {
        date: CF.todayISO(),
        minutes,
        loading: false,
        error: '',
        needConfig: true,
        aiText: '',
        updatedAt: '',
      };
      if (state.tab === 'insights') renderInsights();
      if (options.manual) {
        toast('请先配置 AI 模型');
        switchTab('settings');
      }
      return;
    }

    const requestId = ++state.prescriptionRequestId;
    state.prescriptionBusy = true;
    state.prescription = {
      date: CF.todayISO(),
      minutes,
      goal: state.settings.goalText || '',
      loading: true,
      error: '',
      needConfig: false,
      aiText: '',
      updatedAt: state.prescription?.updatedAt || '',
    };
    if (state.tab === 'insights') renderInsights();

    try {
      const result = await runWithAgentOrChat(cfg, {
        system: prescriptionSystemPrompt(),
        prompt: prescriptionPrompt(report, { minutes }),
        maxTokens: 1800,
        effort: 'fast',
        maxTurns: 3,
        readOnly: true,
      });
      if (requestId !== state.prescriptionRequestId) return;
      const trimmed = String(result.text || '').trim();
      if (!trimmed) throw new Error('AI 未返回内容');
      state.prescription.aiText = trimmed;
      state.prescription.usedAgent = !!result.usedAgent;
      state.prescription.updatedAt = new Date().toISOString();
      state.prescription.error = '';
      save();
      schedulePush();
    } catch (e) {
      if (requestId !== state.prescriptionRequestId) return;
      state.prescription.error = e?.message || String(e);
      state.prescription.updatedAt = new Date().toISOString();
      save();
    } finally {
      if (requestId === state.prescriptionRequestId) {
        state.prescription.loading = false;
        state.prescriptionBusy = false;
        if (state.tab === 'insights') renderInsights();
      }
    }
  }

  function coachContextOptions(question) {
    const to = CF.todayISO();
    const days = 30;
    const from = CF.addDays(to, -(days - 1));
    const ctx = CF.buildAIContext(state.entries, state.settings, days, question);
    const agg = CF.rangeStats(state.entries, from, to);
    const prevAgg = CF.rangeStats(state.entries, CF.addDays(from, -days), CF.addDays(from, -1));
    ctx['最近30天概览'] = {
      ...CF.statsBrief(agg, prevAgg, { from, to }),
      范围说明: '仅作为对话背景的最近 30 天概览；需要更早日期、具体某天或动作明细时，请调用工具查询。',
    };
    if (String(state.settings.coachMemory || '').trim()) {
      ctx['教练长期备忘'] = String(state.settings.coachMemory).trim();
    }
    return ctx;
  }

  function attachmentLabel(item) {
    if (item.type === 'stats') return item.title || '统计快照';
    if (item.type === 'entries') return item.title || `${item.ids?.length || 0} 天记录`;
    return item.title || '附件';
  }

  function attachmentContext(item) {
    if (item.type === 'stats') {
      return { type: 'stats_snapshot', title: attachmentLabel(item), data: item.payload || {} };
    }
    if (item.type === 'entries') {
      const ids = new Set(item.ids || []);
      const entries = state.entries
        .filter((e) => ids.has(e.id))
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map(CF.trainingEntryBrief);
      return { type: 'selected_training_entries', title: attachmentLabel(item), entries };
    }
    return null;
  }

  function renderCoachAttachments() {
    const box = $('#coachAttachments');
    if (!box) return;
    const items = state.coachDraftAttachments || [];
    box.hidden = !items.length;
    box.innerHTML = items.map((item, index) => `
      <span class="coach-attachment-chip">
        <i aria-hidden="true">${item.type === 'stats' ? '📊' : '📝'}</i>
        ${esc(attachmentLabel(item))}
        <button type="button" data-attachment-remove="${index}" aria-label="移除附件">×</button>
      </span>`).join('');
  }

  function setCoachDraftAttachments(items) {
    state.coachDraftAttachments = Array.isArray(items) ? items : [];
    renderCoachAttachments();
  }

  function askAIWithAttachments(items, prompt = '') {
    setCoachDraftAttachments(items);
    switchTab('advice');
    const input = $('#aiQuestion');
    if (input) {
      input.value = prompt;
      autoGrowCoachInput();
      setTimeout(() => {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }, 80);
    }
    renderCoachAttachments();
  }

  function askAboutEntries(ids, prompt = '') {
    const uniqueIds = [...new Set(ids.filter(Boolean))];
    if (!uniqueIds.length) return;
    const dates = uniqueIds
      .map((id) => state.entries.find((e) => e.id === id)?.date)
      .filter(Boolean)
      .sort();
    const title = dates.length === 1
      ? `${dates[0]} 训练记录`
      : `${dates.length} 天训练记录`;
    askAIWithAttachments([{ type: 'entries', title, ids: uniqueIds }], prompt);
  }

  function askAboutCurrentStats(customPrompt = '') {
    const { from, to } = periodRange();
    const agg = CF.rangeStats(state.entries, from, to);
    const prevAgg = CF.rangeStats(state.entries, CF.addDays(from, -agg.days), CF.addDays(from, -1));
    const payload = CF.statsBrief(agg, prevAgg, { from, to });
    const body = CF.bodySeries(state.entries.filter((e) => e.date >= from && e.date <= to));
    const bodyAll = CF.bodySeries(state.entries);
    if (bodyAll.length) {
      const latest = bodyAll[bodyAll.length - 1];
      payload.身体数据 = {
        最新体重kg: latest.weight ?? null,
        最新体脂率: latest.bodyfat ?? null,
        区间体重变化kg: body.length >= 2 ? CF.round(body[body.length - 1].weight - body[0].weight, 1) : null,
      };
    }
    const prs = CF.prList(state.entries).slice(0, 10);
    if (prs.length) {
      payload.主要力量成绩 = prs.map((p) => ({
        动作: p.exercise,
        重量kg: p.bestWeight,
        次数: p.bestReps,
        估算1RM: p.e1rm ? Math.round(p.e1rm) : null,
        日期: p.bestDate,
      }));
    }
    const weeks = CF.weeklySeries(state.entries, Math.min(12, Math.ceil(agg.days / 7) + 1), to);
    if (weeks.length) {
      payload.周趋势 = weeks.map((w) => ({
        周起: w.weekStart,
        次数: w.sessions,
        容量kg: Math.round(w.tonnage || 0),
        有氧分钟: Math.round((w.cardioSec || 0) / 60),
      }));
    }
    const title = state.period === 'all' ? '全部统计' : `近 ${agg.days} 天统计`;
    const tabPrompts = {
      run: '请重点分析当前周期的有氧训练，包括跑步距离、配速、心率、步频、爬升、热量，以及骑行等其他有氧项目的时长和距离变化，指出有氧能力、疲劳信号与下一次有氧安排。',
      strength: '请重点分析当前周期的力量容量、组数、肌群结构、PR 和估算 1RM 趋势，给出渐进负荷或减载建议。',
      body: '请结合当前体重、体脂、训练量和有氧量，分析身体数据变化，并给出下一阶段训练与饮食配合建议。',
    };
    const prompt = customPrompt
      || tabPrompts[state.statsTab]
      || '请结合这份统计快照，分析当前训练量、有氧能力、力量进展和需要注意的风险，并给出下一阶段可执行建议。';
    askAIWithAttachments([{ type: 'stats', title, payload }], prompt);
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
6. 不替代医生诊断，不把主观不适直接归因于确定疾病。
7. 不要声称已经保存、修改或删除了训练记录；需要写入时只能生成“待确认”的修改方案，由用户点击确认后才生效。
8. 每次回答前先阅读数据中的“教练长期备忘”，把它当作长期约束；若与本次问题冲突，以用户本轮明确指令为准。`;
  }

  function coachQuestionWithContext(question, attachments = []) {
    const ctx = coachContextOptions(question);
    const recall = CF.recallTraining(state.entries, question);
    const relevant = ctx['按问题检索的历史记录'] || [];
    const attached = (attachments || []).map(attachmentContext).filter(Boolean);
    const attachedXml = attached.length ? `
<user_attached_data>
以下是用户从记录页或统计页明确附加的数据，优先级高于泛化检索；请逐项引用，不要遗漏其中的关键日期和指标。
${JSON.stringify(attached, null, 1)}
</user_attached_data>
` : '';
    return `<training_summary>
${JSON.stringify(ctx, null, 1)}
</training_summary>
${attachedXml}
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

  const COACH_TOOL_LABELS = {
    get_training_summary: '训练概览',
    search_workouts: '搜索训练记录',
    get_workout: '单日训练记录',
    get_exercise_history: '动作历史',
    get_body_metrics: '体重体脂',
    get_training_load: '恢复与负荷',
    propose_workout_update: '准备训练记录修改',
    propose_workout_note: '准备备注修改',
    propose_body_metrics: '准备身体数据',
    propose_advice: '准备保存建议',
    propose_coach_memory: '准备更新教练备忘',
  };

  function coachToolLabel(name) {
    return COACH_TOOL_LABELS[name] || name || '训练数据';
  }

  function compactToolInput(input) {
    if (!input || typeof input !== 'object') return '';
    const raw = JSON.stringify(input);
    if (!raw || raw === '{}') return '';
    return raw.length > 140 ? `${raw.slice(0, 140)}…` : raw;
  }

  function coachToolTraceHTML(msg) {
    const trace = Array.isArray(msg?.toolTrace) ? msg.toolTrace : [];
    if (!trace.length) return '';
    const items = trace.map((item) => {
      const status = item.status === 'running' ? '执行中' : (item.status === 'error' ? '失败' : '已完成');
      const cls = item.status === 'running' ? 'running' : (item.status === 'error' ? 'error' : 'done');
      return `<span class="coach-tool-chip ${cls}">${esc(coachToolLabel(item.name))} · ${status}</span>`;
    }).join('');
    const detailRows = trace.map((item) => {
      const status = item.status === 'running' ? '执行中' : (item.status === 'error' ? '失败' : '已完成');
      const input = compactToolInput(item.input);
      return `<li><b>${esc(coachToolLabel(item.name))}</b><span>${esc(status)}</span>${input ? `<code>${esc(input)}</code>` : ''}</li>`;
    }).join('');
    return `<div class="coach-tool-trace">${items}</div>
      <details class="coach-tool-details"><summary>查看工具调用记录（${trace.length}）</summary><ul>${detailRows}</ul></details>`;
  }

  function sparkBarsSVG(points) {
    const clean = (points || []).filter((p) => Number.isFinite(Number(p.value)) && Number(p.value) > 0);
    if (!clean.length) return '';
    const w = 220; const h = 48; const gap = 4;
    const max = Math.max(...clean.map((p) => Number(p.value))) || 1;
    const bh = Math.max(2, Math.floor((w - gap * (clean.length - 1)) / clean.length));
    const rects = clean.map((p, i) => {
      const barH = Math.max(3, Math.round((Number(p.value) / max) * (h - 4)));
      const x = i * (bh + gap);
      return `<rect x="${x}" y="${h - barH}" width="${bh}" height="${barH}" rx="2" class="agent-bar"></rect>`;
    }).join('');
    return `<svg class="agent-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="最近趋势">${rects}</svg>`;
  }

  function sparkLineSVG(points) {
    const clean = (points || []).filter((p) => Number.isFinite(Number(p.value)));
    if (clean.length < 2) return '';
    const w = 220; const h = 44; const pad = 4;
    const vals = clean.map((p) => Number(p.value));
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const coords = clean.map((p, i) => {
      const x = pad + (i / (clean.length - 1)) * (w - pad * 2);
      const y = h - pad - ((Number(p.value) - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `<svg class="agent-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="体重趋势">
      <polyline class="agent-line" points="${coords.join(' ')}"></polyline>
    </svg>`;
  }

  function agentCardHTML(card) {
    if (!card) return '';
    const head = `<div class="agent-card-head"><span class="agent-card-title">${esc(card.title || '训练数据')}</span>${card.subtitle ? `<span class="agent-card-sub">${esc(card.subtitle)}</span>` : ''}</div>`;
    if (card.type === 'summary') {
      const metrics = (card.metrics || []).map((m) => `<div class="agent-metric"><span>${esc(m.label)}</span><b>${esc(m.value)}</b></div>`).join('');
      return `<div class="agent-card">${head}<div class="agent-metrics">${metrics}</div></div>`;
    }
    if (card.type === 'exercise_trend') {
      const chart = sparkBarsSVG(card.series);
      const rows = (card.rows || []).map((r) => `<div class="agent-row"><span>${esc(r.label)}</span><b>${esc(r.value)}</b></div>`).join('');
      return `<div class="agent-card">${head}${chart}${rows ? `<div class="agent-rows">${rows}</div>` : ''}</div>`;
    }
    if (card.type === 'metric_trend') {
      const chart = sparkLineSVG(card.series);
      const delta = Number.isFinite(Number(card.delta))
        ? `<div class="agent-delta">区间变化 ${Number(card.delta) > 0 ? '+' : ''}${CF.round(Number(card.delta), 1)} kg</div>` : '';
      return `<div class="agent-card">${head}${chart}${delta}</div>`;
    }
    if (card.type === 'workout') {
      const rows = (card.rows || []).map((r) => `<div class="agent-row"><span>${esc(r.label)}</span><b>${esc(r.value)}</b></div>`).join('');
      const link = card.date ? `<button type="button" class="mini-btn agent-card-link" data-agent-date="${esc(card.date)}">查看当天记录</button>` : '';
      return `<div class="agent-card">${head}${rows ? `<div class="agent-rows">${rows}</div>` : ''}${link}</div>`;
    }
    if (card.type === 'load') {
      const metrics = (card.metrics || []).map((m) => `<div class="agent-metric"><span>${esc(m.label)}</span><b>${esc(m.value)}</b></div>`).join('');
      const rows = (card.rows || []).map((r) => `<div class="agent-row"><span>${esc(r.label)}</span><b>${esc(r.value)}</b></div>`).join('');
      return `<div class="agent-card">${head}<div class="agent-metrics">${metrics}</div>${rows ? `<div class="agent-rows">${rows}</div>` : ''}</div>`;
    }
    return '';
  }

  function coachCardsHTML(msg) {
    const cards = Array.isArray(msg?.toolCards) ? msg.toolCards : [];
    if (!cards.length) return '';
    return `<div class="agent-cards">${cards.map(agentCardHTML).join('')}</div>`;
  }

  function proposalStatusLabel(status) {
    if (status === 'confirmed') return '已应用';
    if (status === 'cancelled') return '已取消';
    return '待确认';
  }

  function coachProposalsHTML(msg, msgIndex) {
    const list = Array.isArray(msg?.proposals) ? msg.proposals : [];
    if (!list.length) return '';
    const pendingCount = list.filter((p) => (p.status || 'pending') === 'pending').length;
    const batchBar = pendingCount > 1
      ? `<div class="proposal-batch-bar">
          <span>${pendingCount} 项修改待确认</span>
          <div class="proposal-batch-actions">
            <button class="btn primary small" type="button" data-proposal-act="confirm-all" data-msg="${msgIndex}">全部确认</button>
            <button class="btn ghost small" type="button" data-proposal-act="cancel-all" data-msg="${msgIndex}">全部取消</button>
          </div>
        </div>` : '';
    return `<div class="agent-proposals">${batchBar}${list.map((p) => {
      const status = p.status || 'pending';
      const lines = Array.isArray(p.preview) ? p.preview : (p.preview ? [String(p.preview)] : []);
      const preview = lines.length
        ? `<ul class="proposal-preview">${lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>` : '';
      let footer = '';
      if (status === 'pending') {
        footer = `<div class="proposal-actions">
          <button class="btn primary small" type="button" data-proposal-act="confirm" data-msg="${msgIndex}" data-proposal="${esc(p.id)}">确认应用</button>
          <button class="btn ghost small" type="button" data-proposal-act="cancel" data-msg="${msgIndex}" data-proposal="${esc(p.id)}">取消</button>
        </div>`;
      } else {
        footer = `<div class="proposal-state ${status === 'confirmed' ? 'done' : 'cancelled'}">${status === 'confirmed' ? '✓ 已应用到本地数据' : '已取消，不会修改数据'}</div>`;
      }
      return `<div class="agent-proposal ${status}" data-proposal-id="${esc(p.id)}">
        <div class="proposal-head"><span class="proposal-badge">${proposalStatusLabel(status)}</span><strong>${esc(p.title || '修改数据')}</strong></div>
        ${p.summary ? `<div class="proposal-summary">${esc(p.summary)}</div>` : ''}
        ${preview}${footer}
      </div>`;
    }).join('')}</div>`;
  }

  function coachMessageHTML(msg, index) {
    const role = msg.role === 'user' ? '我' : 'AI 教练';
    const attachmentHtml = Array.isArray(msg.attachments) && msg.attachments.length
      ? `<div class="coach-message-attachments">${msg.attachments.map((item) => `<span>${item.type === 'stats' ? '📊' : '📝'} ${esc(attachmentLabel(item))}</span>`).join('')}</div>`
      : '';
    const body = msg.role === 'user'
      ? `${attachmentHtml}${esc(msg.content)}`
      : renderMarkdownLite(msg.content || '');
    const warning = msg.warning ? `<div class="coach-warning">${esc(msg.warning)}</div>` : '';
    const toolTrace = msg.role === 'assistant' ? coachToolTraceHTML(msg) : '';
    const toolCards = msg.role === 'assistant' ? coachCardsHTML(msg) : '';
    const proposals = msg.role === 'assistant' ? coachProposalsHTML(msg, index) : '';
    const citations = Array.isArray(msg.citations) && msg.citations.length
      ? `<div class="coach-citations">参考日期：${msg.citations.slice(0, 10).map(esc).join('、')}</div>`
      : '';
    const diag = msg.diagnostics ? `<div class="coach-diagnostics">${esc(msg.diagnostics)}</div>` : '';
    const feedback = msg.role === 'assistant' && !msg.pending ? `
      <div class="coach-actions">
        <button type="button" class="mini-btn" data-coach-act="retry" data-index="${index}">重试</button>
        <button type="button" class="mini-btn ${msg.feedback === 'up' ? 'primary' : ''}" data-coach-act="feedback" data-index="${index}" data-value="up">有用</button>
        <button type="button" class="mini-btn ${msg.feedback === 'down' ? 'primary' : ''}" data-coach-act="feedback" data-index="${index}" data-value="down">不准</button>
      </div>` : '';
    const edit = msg.role === 'user' ? `
      <div class="coach-actions"><button type="button" class="mini-btn" data-coach-act="edit" data-index="${index}">编辑后重发</button></div>` : '';
    return `<div class="coach-msg ${msg.role}" data-index="${index}">
      <div class="coach-role">${role}</div>
      <div class="coach-bubble ${msg.error ? 'error' : ''}">${body}${toolTrace}${toolCards}${proposals}${warning}${citations}${diag}${feedback}${edit}</div>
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
      + coachToolTraceHTML(msg)
      + coachCardsHTML(msg)
      + coachProposalsHTML(msg, index)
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
    renderCoachConversations();
  }

  function renderAdvice() {
    loadCoachConversation();
    renderCoachEffortControl();
    const cfg = aiCfg();
    const hint = $('#coachModelHint');
    if (hint) {
      const effortLabel = coachEffort === 'fast' ? '快速（关闭思考）' : coachEffort === 'max' ? '深度 max' : '标准 high';
      hint.textContent = cfg.model
        ? `当前模型：${cfg.model} · ${effortLabel}${cfg.useProxy && cfg.proxyBase ? ' · 本地代理' : ''}`
        : '请先在设置中配置模型。';
    }
    renderCoach();
    renderCoachConversations();
    renderCoachAttachments();
    if (coachActiveId) void maybeNameCoachConversation(coachActiveId);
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

    const retryUserIndex = Number.isInteger(options.retryUserIndex) ? options.retryUserIndex : null;
    const retryUser = retryUserIndex != null ? coachMessages[retryUserIndex] : null;
    const question = String((retryUser?.content ?? text) || $('#aiQuestion')?.value || '').trim();
    const pendingAttachments = retryUserIndex == null ? (state.coachDraftAttachments || []).slice() : [];
    if (!question) {
      $('#aiQuestion')?.focus();
      return;
    }

    if (retryUserIndex == null && !pendingAttachments.length) {
      const renameTitle = CF.parseCoachRenameCommand(question);
      if (renameTitle) {
        const conv = ensureCoachConversation();
        const now = new Date().toISOString();
        conv.aiTitle = renameTitle;
        conv.title = renameTitle;
        conv.updatedAt = now;
        coachUpdatedAt = now;
        coachTitleTried.add(conv.id);
        $('#aiQuestion').value = '';
        autoGrowCoachInput();
        setCoachDraftAttachments([]);
        coachMessages.push({ role: 'user', content: question, ts: now });
        coachMessages.push({
          role: 'assistant',
          content: `已将当前对话标题改为「${renameTitle}」。`,
          ts: new Date().toISOString(),
        });
        saveCoachConversation({ touch: false, push: true });
        renderCoach();
        setCoachStatus('已更新对话标题', 'good');
        scrollCoachToBottom(true);
        return;
      }
    }

    const cfg = aiCfg();
    if (!cfg.apiKey && !/localhost|127\.0\.0\.1/.test(cfg.base || '')) {
      toast('先在设置里填模型的 API Key');
      switchTab('settings');
      return;
    }

    ensureCoachConversation();

    if (retryUserIndex == null) {
      $('#aiQuestion').value = '';
      autoGrowCoachInput();
      coachMessages.push({
        role: 'user',
        content: question,
        attachments: pendingAttachments.map((item) => ({ type: item.type, title: attachmentLabel(item) })),
        ts: new Date().toISOString(),
      });
      setCoachDraftAttachments([]);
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
      saveCoachConversation({ push: true });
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
        const apiContent = coachQuestionWithContext(question, pendingAttachments);
        userMessage.apiContent = apiContent === question ? '' : apiContent;
        if (userMessage.apiContent) {
          lastMessage.content = apiContent;
          saveCoachConversation();
        }
      }

      let finalText = '';
      let agentUsed = false;
      let agentTrace = [];
      let agentCards = [];
      let agentProposals = [];
      const agentAvailable = typeof CFAgent !== 'undefined' && CFAgent.isAvailable(cfg);
      if (agentAvailable) {
        try {
          const result = await CFAgent.runCoach({
            cfg,
            system: coachSystemPrompt(),
            messages: apiMessages,
            effort: coachEffort,
            signal: coachAbort.signal,
            getEntries: () => state.entries,
            getProfile: () => state.settings.coachMemory || '',
            getSettings: () => state.settings,
            onProposal: ({ item, proposals }) => {
              const msg = coachMessages[assistantIndex];
              if (!msg) return;
              msg.proposals = proposals;
              agentProposals = proposals;
              updateCoachBubble(assistantIndex, true);
              setCoachStatus(`已准备修改：${item?.title || '待确认'}（需确认后保存）`);
            },
            onToolCard: ({ cards }) => {
              const msg = coachMessages[assistantIndex];
              if (!msg) return;
              msg.toolCards = cards;
              agentCards = cards;
              updateCoachBubble(assistantIndex, true);
            },
            onDelta: (full) => {
              content = full;
              const msg = coachMessages[assistantIndex];
              if (msg) {
                msg.content = content;
                updateCoachBubble(assistantIndex);
              }
            },
            onToolEvent: (event) => {
              const msg = coachMessages[assistantIndex];
              if (!msg) return;
              msg.toolTrace = event.trace || [];
              updateCoachBubble(assistantIndex, event.type === 'tool_result');
              if (event.type === 'tool_call') {
                setCoachStatus(`正在查询：${coachToolLabel(event.item?.name)}…`);
              }
            },
            onUsage: (data) => {
              if (!data) return;
              usage = {
                prompt_tokens: data.inputTokens,
                completion_tokens: data.outputTokens,
                prompt_cache_hit_tokens: data.prompt_cache_hit_tokens,
                prompt_cache_miss_tokens: data.prompt_cache_miss_tokens,
              };
            },
          });
          finalText = result.finalText || content;
          agentUsed = true;
          agentTrace = Array.isArray(result.trace) ? result.trace : [];
          agentCards = Array.isArray(result.cards) ? result.cards : agentCards;
          agentProposals = Array.isArray(result.proposals) ? result.proposals : agentProposals;
        } catch (e) {
          const canFallback = e?.name !== 'AbortError'
            && !String(content || '').trim()
            && typeof CFAgent.shouldFallback === 'function'
            && CFAgent.shouldFallback(e);
          if (!canFallback) throw e;
          reasoning = '';
          usage = null;
          warning = '当前模型不支持工具调用，已切换普通对话。';
          setCoachStatus('当前模型不支持工具调用，切换普通对话…');
        }
      }

      if (!agentUsed) {
        finalText = await AI.chatStream(cfg, {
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
      }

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
      doneMsg.toolTrace = agentTrace.length ? agentTrace : (doneMsg.toolTrace || []);
      if (agentCards.length) doneMsg.toolCards = agentCards;
      if (agentProposals.length) doneMsg.proposals = agentProposals;
      doneMsg.citations = recall.dates;
      doneMsg.diagnostics = [
        cfg.model || '未知模型',
        agentUsed ? `工具调用 ${agentTrace.length} 次` : `${coachEffort} 思考`,
        `召回 ${recall.dates.length} 天`,
        Number.isFinite(promptTokens) ? `输入 ${promptTokens} tokens` : '',
        cacheText,
      ].filter(Boolean).join(' · ');
      saveCoachConversation({ push: true });
      void maybeNameCoachConversation(coachActiveId);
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
      saveCoachConversation({ push: true });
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

  function newCoachConversation() {
    if (coachRunning) {
      toast('回答生成中，请先等待完成或停止');
      return;
    }
    createCoachConversation(true);
    coachUpdatedAt = new Date().toISOString();
    saveCoachConversation({ touch: false });
    setCoachStatus('');
    renderCoach();
    $('#aiQuestion')?.focus();
  }

  function deleteCoachConversation() {
    if (coachRunning) {
      toast('回答生成中，请先等待完成或停止');
      return;
    }
    const conv = activeCoachConversation();
    if (!conv) return;
    const removed = {
      id: conv.id,
      title: conv.title,
      aiTitle: conv.aiTitle || '',
      messages: conv.messages,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
    };
    const deletedAt = new Date().toISOString();
    coachConversations = coachConversations.filter((c) => c.id !== conv.id);
    coachDeleted[conv.id] = deletedAt;
    coachUpdatedAt = deletedAt;
    trimCoachDeleted();
    if (coachConversations.length) {
      const next = coachConversations.slice().sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))[0];
      coachActiveId = next.id;
      coachMessages = next.messages;
    } else {
      createCoachConversation(true);
    }
    saveCoachConversation({ touch: false, push: true });
    setCoachStatus('');
    renderCoach();
    showUndo('已删除对话', () => {
      if (!coachConversations.some((c) => c.id === removed.id)) {
        removed.updatedAt = new Date().toISOString();
        coachConversations.unshift(removed);
      }
      delete coachDeleted[removed.id];
      coachActiveId = removed.id;
      coachMessages = removed.messages;
      coachUpdatedAt = new Date().toISOString();
      saveCoachConversation({ touch: false, push: true });
      renderCoach();
      toast('已恢复对话');
    });
  }

  function proposalSnapshot() {
    return {
      entries: JSON.parse(JSON.stringify(state.entries)),
      advice: state.advice ? JSON.parse(JSON.stringify(state.advice)) : null,
      coachMemory: state.settings.coachMemory || '',
    };
  }

  function restoreProposalSnapshot(before, entriesChanged) {
    state.entries = before.entries;
    state.advice = before.advice;
    const profileChanged = (state.settings.coachMemory || '') !== (before.coachMemory || '');
    state.settings.coachMemory = before.coachMemory;
    if (profileChanged) state.profileUpdatedAt.coachMemory = new Date().toISOString();
    const memInput = $('#coachMemoryInput');
    if (memInput) memInput.value = before.coachMemory;
    save();
    if (entriesChanged) {
      schedulePush();
      renderHero();
      renderEntryList();
      renderStats();
    } else if (profileChanged) {
      schedulePush();
    }
    if (state.tab === 'insights') renderInsights();
  }

  function finishProposalEffects(effects) {
    save();
    if (effects?.profileChanged) schedulePush();
    if (!effects?.entriesChanged) {
      if (state.tab === 'insights' && (effects?.adviceChanged || effects?.profileChanged)) renderInsights();
      return;
    }
    schedulePush();
    renderHero();
    renderEntryList();
    renderStats();
    hydrateImages($('#view-log'));
    if (state.tab === 'insights') renderInsights();
    void refreshAdvice({ reason: 'agent', date: effects.changedDate, preserveText: false });
    if (effects.refreshHero) void generateHeroInsight({ force: true });
  }

  function applyAgentProposal(proposal, options = {}) {
    if (!proposal || proposal.status === 'confirmed') return { ok: false, message: '该提案已处理' };
    const payload = proposal.payload || {};
    const before = options.before || proposalSnapshot();
    const now = new Date().toISOString();
    const takeSnapshot = (label) => { if (!options.skipSnapshot) persistSnapshot(label); };
    let entriesChanged = false;
    let changedDate = '';
    let message = '已应用修改';
    let refreshHero = false;
    let adviceChanged = false;
    let profileChanged = false;

    if (proposal.type === 'workout_update') {
      const date = String(payload.date || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: '日期格式不正确' };
      takeSnapshot('agent-workout-update');
      const idx = state.entries.findIndex((e) => e.date === date);
      const existing = idx >= 0 ? state.entries[idx] : null;
      const replace = payload.mode === 'replace';
      let merged;
      if (existing && !replace) {
        merged = {
          ...existing,
          strength: mergeStrength(existing.strength, payload.strength || []),
          cardio: mergeCardio(existing.cardio, payload.cardio || []),
          body: { ...(existing.body || {}), ...(payload.body || {}) },
          notes: [...(existing.notes || []), ...((payload.notes || []).filter(Boolean))].slice(0, 12),
          rawTexts: [...(existing.rawTexts || []), payload.rawText || ''].map((x) => String(x || '').trim()).filter(Boolean).slice(0, 12),
          editedAt: now,
          aiProcessedAt: now,
        };
      } else if (existing && replace) {
        merged = {
          ...existing,
          strength: payload.strength || [],
          cardio: payload.cardio || [],
          body: payload.body || {},
          notes: (payload.notes || []).filter(Boolean).slice(0, 12),
          rawTexts: payload.rawText ? [payload.rawText] : [],
          strengthSec: null,
          editedAt: now,
          aiProcessedAt: now,
        };
      } else {
        merged = {
          date,
          strength: payload.strength || [],
          cardio: payload.cardio || [],
          body: payload.body || {},
          notes: (payload.notes || []).filter(Boolean).slice(0, 12),
          rawTexts: payload.rawText ? [payload.rawText] : [],
          source: 'AI 教练',
          editedAt: now,
          aiProcessedAt: now,
        };
      }
      const norm = normalizeEntry(merged);
      norm.aiPending = false;
      norm.aiProcessedAt = now;
      if (idx >= 0) state.entries[idx] = norm;
      else state.entries.push(norm);
      state.entries.sort((a, b) => (a.date < b.date ? 1 : -1));
      entriesChanged = true;
      changedDate = date;
      refreshHero = true;
      message = `已写入 ${date} 的训练记录`;
    } else if (proposal.type === 'workout_note') {
      const date = String(payload.date || '');
      const idx = state.entries.findIndex((e) => e.date === date);
      if (idx < 0) return { ok: false, message: `${date} 没有可修改的记录` };
      takeSnapshot('agent-workout-note');
      const existing = state.entries[idx];
      const note = String(payload.note || '').trim();
      if (!note) return { ok: false, message: '备注不能为空' };
      const imageNotes = (existing.notes || []).filter((n) => /^\[.*\]\((?:images|data)\//.test(String(n || '')));
      const notes = payload.mode === 'replace'
        ? [...imageNotes, note]
        : [...(existing.notes || []), note];
      const norm = normalizeEntry({ ...existing, notes: notes.slice(0, 12), editedAt: now });
      norm.aiPending = false;
      state.entries[idx] = norm;
      entriesChanged = true;
      changedDate = date;
      refreshHero = true;
      message = `已更新 ${date} 的备注`;
    } else if (proposal.type === 'body_metrics') {
      const date = String(payload.date || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: '日期格式不正确' };
      const body = payload.body || {};
      if (body.weight == null && body.bodyfat == null) return { ok: false, message: '没有可写入的身体数据' };
      takeSnapshot('agent-body-metrics');
      const idx = state.entries.findIndex((e) => e.date === date);
      const existing = idx >= 0 ? state.entries[idx] : null;
      const merged = existing
        ? { ...existing, body: { ...(existing.body || {}), ...body }, editedAt: now, aiProcessedAt: now }
        : { date, body: { ...body }, source: 'AI 教练', editedAt: now, aiProcessedAt: now };
      const norm = normalizeEntry(merged);
      norm.aiPending = false;
      norm.aiProcessedAt = now;
      if (idx >= 0) state.entries[idx] = norm;
      else state.entries.push(norm);
      state.entries.sort((a, b) => (a.date < b.date ? 1 : -1));
      entriesChanged = true;
      changedDate = date;
      refreshHero = true;
      message = `已更新 ${date} 的身体数据`;
    } else if (proposal.type === 'advice') {
      const text = String(payload.text || '').trim();
      if (!text) return { ok: false, message: '建议内容为空' };
      takeSnapshot('agent-advice');
      const report = CF.adviceMetrics(state.entries, state.settings);
      state.advice = {
        ...report,
        goal: state.settings.goalText || '',
        loading: false,
        error: '',
        needConfig: false,
        aiText: text,
        updatedAt: now,
        usedAgent: true,
      };
      adviceChanged = true;
      message = '已保存为今日 AI 建议';
    } else if (proposal.type === 'coach_memory') {
      const text = String(payload.text || '').trim();
      if (!text) return { ok: false, message: '备忘内容为空' };
      const old = String(state.settings.coachMemory || '').trim();
      state.settings.coachMemory = (payload.mode === 'replace' ? text : [old, text].filter(Boolean).join('\n')).slice(0, 800);
      state.profileUpdatedAt.coachMemory = now;
      profileChanged = true;
      const memInput = $('#coachMemoryInput');
      if (memInput && document.activeElement !== memInput) memInput.value = state.settings.coachMemory;
      message = '已更新教练长期备忘';
    } else {
      return { ok: false, message: '不支持的修改类型' };
    }

    const effects = { entriesChanged, changedDate, refreshHero, adviceChanged, profileChanged, type: proposal.type };
    if (!options.deferEffects) finishProposalEffects(effects);
    if (!options.deferUndo) {
      showUndo(`AI 已修改：${proposal.title || message}`, () => {
        restoreProposalSnapshot(before, entriesChanged);
        toast('已撤销 AI 修改');
      });
    }
    return { ok: true, message, effects };
  }

  function applyAgentProposalBatch(proposals) {
    const list = (proposals || []).filter((p) => p && (p.status || 'pending') === 'pending');
    if (!list.length) return { ok: false, message: '没有待确认的提案' };
    const before = proposalSnapshot();
    persistSnapshot('agent-batch');
    let entriesChanged = false;
    let changedDate = '';
    let refreshHero = false;
    let adviceChanged = false;
    let profileChanged = false;
    const applied = [];
    for (const p of list) {
      const res = applyAgentProposal(p, { before, skipSnapshot: true, deferEffects: true, deferUndo: true });
      if (!res.ok) {
        restoreProposalSnapshot(before, entriesChanged);
        return { ok: false, message: `应用失败：${res.message || '未知错误'}，已恢复修改前状态`, applied };
      }
      applied.push(p);
      const fx = res.effects || {};
      entriesChanged = entriesChanged || !!fx.entriesChanged;
      if (fx.changedDate) changedDate = fx.changedDate;
      refreshHero = refreshHero || !!fx.refreshHero;
      adviceChanged = adviceChanged || !!fx.adviceChanged;
      profileChanged = profileChanged || !!fx.profileChanged;
    }
    const effects = { entriesChanged, changedDate, refreshHero, adviceChanged, profileChanged };
    finishProposalEffects(effects);
    const appliedCount = applied.length;
    showUndo(`AI 已批量修改 ${appliedCount} 项`, () => {
      restoreProposalSnapshot(before, entriesChanged);
      toast('已撤销本组 AI 修改');
    });
    return { ok: true, message: `已应用 ${appliedCount} 项修改`, applied, effects };
  }

  async function handleProposalAction(btn) {
    const index = Number(btn.dataset.msg);
    const msg = coachMessages[index];
    const list = Array.isArray(msg?.proposals) ? msg.proposals : [];
    const action = btn.dataset.proposalAct;
    if (action === 'cancel-all') {
      const pending = list.filter((p) => (p.status || 'pending') === 'pending');
      if (!pending.length) return;
      pending.forEach((p) => { p.status = 'cancelled'; });
      saveCoachConversation({ push: true });
      renderCoach();
      toast(`已取消 ${pending.length} 项修改，未修改数据`);
      return;
    }
    if (action === 'confirm-all') {
      const pending = list.filter((p) => (p.status || 'pending') === 'pending');
      if (!pending.length) return;
      btn.disabled = true;
      const res = applyAgentProposalBatch(pending);
      if (!res.ok) {
        toast(res.message || '批量应用失败');
        renderCoach();
        return;
      }
      const appliedAt = new Date().toISOString();
      pending.forEach((p) => {
        p.status = 'confirmed';
        p.appliedAt = appliedAt;
      });
      saveCoachConversation({ push: true });
      renderCoach();
      toast(res.message || '已应用修改');
      return;
    }
    const proposal = list.find((p) => p.id === btn.dataset.proposal);
    if (!proposal) return;
    if (action === 'cancel') {
      if (proposal.status !== 'pending') return;
      proposal.status = 'cancelled';
      saveCoachConversation({ push: true });
      renderCoach();
      toast('已取消，未修改数据');
      return;
    }
    if (action !== 'confirm' || proposal.status !== 'pending') return;
    btn.disabled = true;
    const res = applyAgentProposal(proposal);
    if (!res.ok) {
      btn.disabled = false;
      toast(res.message || '应用失败');
      return;
    }
    proposal.status = 'confirmed';
    proposal.appliedAt = new Date().toISOString();
    saveCoachConversation({ push: true });
    renderCoach();
    toast(res.message || '已应用修改');
  }

  async function handleCoachAction(ev) {
    const dateBtn = ev.target.closest('[data-agent-date]');
    if (dateBtn) {
      const date = String(dateBtn.dataset.agentDate || '');
      const entry = state.entries.find((e) => e.date === date && !e.deletedAt);
      if (!entry) {
        toast(`${date} 没有找到训练记录`);
        return;
      }
      clearEntryFilter();
      switchTab('log');
      renderEntryList({ openId: entry.id, focusDate: date });
      return;
    }
    const proposalBtn = ev.target.closest('[data-proposal-act]');
    if (proposalBtn) {
      if (coachRunning) return;
      await handleProposalAction(proposalBtn);
      return;
    }
    const btn = ev.target.closest('[data-coach-act]');
    if (!btn || coachRunning) return;
    const index = Number(btn.dataset.index);
    const action = btn.dataset.coachAct;
    const msg = coachMessages[index];
    if (!msg) return;

    if (action === 'feedback') {
      msg.feedback = btn.dataset.value;
      saveCoachConversation({ push: true });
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
      saveCoachConversation({ push: true });
      renderCoach();
      input.focus();
      return;
    }

    if (action === 'retry') {
      let userIndex = index - 1;
      while (userIndex >= 0 && coachMessages[userIndex]?.role !== 'user') userIndex -= 1;
      if (userIndex < 0) return;
      coachMessages.splice(index, 1);
      saveCoachConversation({ push: true });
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
    return `<div class="md-render" data-no-i18n>${out}</div>`;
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
    const darkThemeMode = DARK_THEMES.includes(s.darkTheme) ? s.darkTheme : 'default';
    const lightThemeMode = LIGHT_THEMES.includes(s.lightTheme) ? s.lightTheme : 'default';
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const darkNow = themeMode === 'dark' || (themeMode === 'system' && prefersDark);
    const specialDark = darkNow && darkThemeMode !== 'default';
    const specialLight = !darkNow && lightThemeMode !== 'default';
    const specialTheme = specialDark || specialLight;
    $$('#darkThemePicker [data-dark-theme]').forEach((btn) => {
      const active = btn.dataset.darkTheme === darkThemeMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    $$('#lightThemePicker [data-light-theme]').forEach((btn) => {
      const active = btn.dataset.lightTheme === lightThemeMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    const baseControls = $('#basePaletteControls');
    if (baseControls) baseControls.hidden = specialTheme;
    const darkHint = $('#darkThemeHint');
    if (darkHint) {
      darkHint.textContent = specialDark
        ? '当前使用精选深色主题配色；切回“默认”可继续调整基础配色与强调色。'
        : '默认跟随基础配色；选择精选主题会自动切到深色。';
    }
    const lightHint = $('#lightThemeHint');
    if (lightHint) {
      lightHint.textContent = specialLight
        ? '当前使用精选浅色主题配色；切回“默认”可继续调整基础配色与强调色。'
        : '默认跟随基础配色；选择精选主题会自动切到浅色。';
    }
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
    renderWidgetToggles();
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
    if ($('#coachMaxConversations')) $('#coachMaxConversations').value = Number(s.coachMaxConversations) || 10;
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
    renderSyncDoctor();
    renderUpdateUI();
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
    const maxConv = $('#coachMaxConversations');
    if (maxConv) state.settings.coachMaxConversations = Math.min(50, Math.max(1, Math.round(Number(maxConv.value) || 10)));
    save();
  }

  // ---------- 导航 ----------
  function renderCurrentView() {
    if (state.tab === 'log') { renderHero(); renderEntryList(); hydrateImages($('#view-log')); maybeAutoHeroInsight(); }
    if (state.tab === 'stats') renderStats();
    if (state.tab === 'insights') renderInsights();
    if (state.tab === 'advice') renderAdvice();
    if (state.tab === 'settings') renderSettings();
  }

  function switchTab(tab) {
    closeCoachConversationMenu();
    state.tab = tab;
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));
    document.body.classList.toggle('coach-open', tab === 'advice');
    document.body.classList.toggle('insights-open', tab === 'insights');
    renderCurrentView();
    syncCoachViewport();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function isEditableElement(el) {
    if (!el) return false;
    if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
    if (el.tagName !== 'INPUT') return false;
    const type = String(el.type || 'text').toLowerCase();
    return ![
      'button', 'submit', 'reset', 'hidden', 'checkbox', 'radio',
      'range', 'file', 'color', 'date', 'time', 'month', 'week',
      'datetime-local',
    ].includes(type);
  }

  function isCompactTouchLayout() {
    return !!window.matchMedia
      && window.matchMedia('(max-width: 820px) and (pointer: coarse)').matches;
  }

  function syncCoachViewport() {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const layoutHeight = root.clientHeight || window.innerHeight;
    const viewHeight = vv ? vv.height : layoutHeight;
    const visualTop = vv ? (vv.offsetTop || 0) : 0;
    const keyboardInset = Math.max(0, layoutHeight - viewHeight - visualTop);

    root.style.setProperty('--app-height', `${Math.round(viewHeight)}px`);
    root.style.setProperty('--visual-top', `${Math.round(visualTop)}px`);
    root.style.setProperty('--keyboard-inset', `${Math.round(keyboardInset)}px`);

    const typing = isEditableElement(document.activeElement);
    const inputFocus = typing && isCompactTouchLayout();
    const coachKeyboardOpen = inputFocus && state.tab === 'advice';

    document.body.classList.toggle('input-focus', inputFocus);
    document.body.classList.toggle('keyboard-open', coachKeyboardOpen);

    if (coachKeyboardOpen) {
      requestAnimationFrame(() => scrollCoachToBottom(true));
      setTimeout(() => scrollCoachToBottom(true), 280);
    }
  }

  function handleViewportFocusIn(event) {
    if (!isEditableElement(event.target)) return;
    syncCoachViewport();
    setTimeout(syncCoachViewport, 260);
    if (state.tab === 'advice') {
      requestAnimationFrame(() => scrollCoachToBottom(true));
    }
  }

  function handleViewportFocusOut(event) {
    if (isEditableElement(event.relatedTarget)) return;
    setTimeout(syncCoachViewport, 120);
  }

  function renderTrash() {
    const box = $('#trashList');
    if (!box) return;
    const trash = state.trash || [];
    const tombs = Object.entries(state.tombs || {}).sort((a, b) => (a[0] < b[0] ? 1 : -1));
    $('#trashSummary').textContent = trash.length
      ? `${trash.length} 天记录在本机回收站；相关图片仍保留在当前设备上，恢复记录时可以继续查看。`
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
      message: '将删除本机回收站副本和当前设备保存的图片；若之前已经同步删除，远端仓库当前版本也不会保留该日期文件。此操作不可撤销。',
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
      message: '当前训练记录、删除标记和回收站会被快照内容替换；恢复前会自动再保存一份当前状态，之后仍可恢复。当前设备保存的图片不会被删除。',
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
        toast('已撤销快照恢复');
    }, 10000);
    toast('快照已恢复');
  }

  // ---------- 交互 ----------
  function bind() {
    $$('.tab').forEach((b) => b.onclick = () => switchTab(b.dataset.tab));
    $('#trashList')?.addEventListener('click', handleTrashAction);
    $('#snapshotList')?.addEventListener('click', handleSnapshotAction);
    $('#coachThread')?.addEventListener('click', handleCoachAction);
    $('#coachAttachments')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-attachment-remove]');
      if (!btn) return;
      state.coachDraftAttachments.splice(Number(btn.dataset.attachmentRemove), 1);
      renderCoachAttachments();
    });

    $$('#themeMode [data-theme]').forEach((btn) => {
      btn.onclick = () => {
        state.settings.theme = btn.dataset.theme;
        applyTheme();
        save();
        renderSettings();
        renderCurrentView();
      };
    });
    $$('#darkThemePicker [data-dark-theme]').forEach((btn) => {
      btn.onclick = () => {
        const id = DARK_THEMES.includes(btn.dataset.darkTheme) ? btn.dataset.darkTheme : 'default';
        state.settings.darkTheme = id;
        state.settings.theme = 'dark';
        applyTheme();
        save();
        renderSettings();
        renderCurrentView();
      };
    });
    $$('#lightThemePicker [data-light-theme]').forEach((btn) => {
      btn.onclick = () => {
        const id = LIGHT_THEMES.includes(btn.dataset.lightTheme) ? btn.dataset.lightTheme : 'default';
        state.settings.lightTheme = id;
        state.settings.theme = 'light';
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
    $('#btnToday').onclick = () => { $('#entryDate').value = CF.todayISO(); refreshExerciseHints(); };
    $('#entryDate').addEventListener('change', refreshExerciseHints);

    $('#fileInput').onchange = async (ev) => {
      const files = Array.from(ev.target.files || []);
      let added = 0;
      if (navigator.storage?.persist) {
        navigator.storage.persist().catch(() => {});
      }
      for (const f of files) {
        if (!f.type.startsWith('image/')) continue;
        const duplicate = state.draftImages.some((img) => img.name === f.name && img.size === f.size && img.lastModified === f.lastModified);
        if (duplicate) continue;
        const prepared = await prepareImageForStorage(f);
        const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        sessionImageBlobs.set(id, prepared.displayBlob);
        if (prepared.thumbBlob) sessionImageBlobs.set(`thumb:${id}`, prepared.thumbBlob);
        if (prepared.uploadBlob) sessionImageBlobs.set(`full:${id}`, prepared.uploadBlob);
        try {
          await imgDB.put(id, prepared.displayBlob, f.name, {
            uploadBlob: prepared.uploadBlob,
            thumbBlob: prepared.thumbBlob,
          });
          failedPersistentImages.delete(id);
        } catch (dbError) {
          console.warn('图片写入 IndexedDB 失败', dbError);
          failedPersistentImages.add(id);
          toast('本机图片空间不足，重启前可预览；请先同步或清理旧截图。');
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
      editOriginalText = null;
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
        if (t.dataset.f === 'weight') updateSetLoadUi(Number(t.dataset.si), Number(t.dataset.ii));
        return;
      }
      if (t.classList.contains('ex-input')) {
        d.strength[Number(t.dataset.si)].exercise = t.value;
        d.strength[Number(t.dataset.si)].group = (CF.detectExercise(t.value) || {}).g || '其他';
        updateStrengthLoadUi(Number(t.dataset.si));
        updateExerciseHint(Number(t.dataset.si));
        return;
      }
      if (t.dataset.ci != null && t.dataset.f) {
        const c = d.cardio[Number(t.dataset.ci)];
        const f = t.dataset.f;
        if (f === 'sec') c.sec = parseMmss(t.value);
        else if (f === 'bestPaceSec') c.bestPaceSec = parseMmss(t.value);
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
      if (act === 'add-cardio') d.cardio.push(CF.normalizeCardio({ kind: '跑步机' }));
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
      if (b.dataset.act === 'toggle-select') {
        ev.preventDefault();
        ev.stopPropagation();
        toggleSelectedEntry(id);
        return;
      }
      const entry = state.entries.find((e) => e.id === id);
      if (!entry) return;
      if (b.dataset.act === 'ai-reprocess') {
        ev.preventDefault();
        ev.stopPropagation();
        await reprocessEntry(id, b);
        return;
      }
      if (b.dataset.act === 'ask-entry') {
        askAboutEntries([id], '请结合我附加的这一天训练记录，分析完成质量、存在的问题和下一步建议。');
        return;
      }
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
          editOriginalText = null;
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
        const editText = (entry.notes || []).join('\n');
        editOriginalText = editText.trim();
        $('#entryDate').value = entry.date;
        $('#entryText').value = editText;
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
      if (!thumb) return;
      const box = thumb.closest('[data-images]');
      const index = Number(thumb.dataset.index);
      const entry = box ? state.entries.find((e) => e.id === box.dataset.images) : null;
      const image = entry?.images?.[index];
      if (!image) return;

      ev.preventDefault();
      ev.stopPropagation();
      if (thumb.classList.contains('missing')) {
        toast(image.path ? '当前设备没有原图；可在同步助手中从 GitHub 下载' : '本机图片读取失败；若刚清理过站点数据，需要重新添加该截图');
        return;
      }
      toast('正在加载原图…');
      let url = null;
      try {
        url = await resolveImageUrl(image, { full: true });
      } catch (_) {
        url = null;
      }
      if (url) openLightbox(url);
      else toast('当前设备没有原图；可在同步诊断中从 GitHub 下载，或重新添加图片');
    });

    $('#btnEntrySelect')?.addEventListener('click', () => setEntrySelectMode(true));
    $('#btnEntryDateFilter')?.addEventListener('click', () => {
      const range = $('#entryDateRange');
      if (!range) return;
      range.hidden = !range.hidden;
      updateEntryFilterUI();
      if (!range.hidden) setTimeout(() => $('#entrySearchFrom')?.focus(), 0);
    });
    $('#entryTypeChips')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-entry-type]');
      if (!btn) return;
      state.entryFilter = { ...(state.entryFilter || {}), type: btn.dataset.entryType || 'all' };
      state.entryLimit = 20;
      renderEntryList();
    });
    const syncEntryFilter = () => {
      state.entryFilter = {
        query: $('#entrySearchInput')?.value || '',
        from: $('#entrySearchFrom')?.value || '',
        to: $('#entrySearchTo')?.value || '',
        type: state.entryFilter?.type || 'all',
      };
      state.entryLimit = 20;
      renderEntryList();
    };
    $('#entrySearchInput')?.addEventListener('input', syncEntryFilter);
    $('#entrySearchFrom')?.addEventListener('change', syncEntryFilter);
    $('#entrySearchTo')?.addEventListener('change', syncEntryFilter);
    $('#btnEntryFilterReset')?.addEventListener('click', () => {
      clearEntryFilter();
      renderEntryList();
    });
    $('#btnEntryClearFilter')?.addEventListener('click', () => {
      clearEntryFilter();
      renderEntryList();
    });
    $('#btnEntryMore')?.addEventListener('click', () => {
      state.entryLimit = (Number(state.entryLimit) || 20) + 20;
      renderEntryList();
    });
    $('#btnProcessPendingAI')?.addEventListener('click', processPendingEntries);
    $('#btnEnrichCardio')?.addEventListener('click', processCardioEnrichEntries);
    $('#btnEntrySelectCancel')?.addEventListener('click', () => setEntrySelectMode(false));
    $('#btnEntrySelectAll')?.addEventListener('click', () => {
      const ids = entrySelectableIds();
      const selected = new Set(state.selectedEntryIds);
      const allSelected = ids.every((id) => selected.has(id));
      if (allSelected) ids.forEach((id) => selected.delete(id));
      else ids.forEach((id) => selected.add(id));
      state.selectedEntryIds = [...selected];
      renderEntryList();
    });
    $('#btnAskSelectedEntries')?.addEventListener('click', () => {
      const ids = state.selectedEntryIds.slice();
      if (!ids.length) {
        toast('先选择至少一天记录');
        return;
      }
      askAboutEntries(ids, `请分析我附加的 ${ids.length} 天训练记录，总结训练量、主要进步、风险和下阶段安排。`);
      setEntrySelectMode(false);
    });

    // 统计
    $('#btnStatsAsk')?.addEventListener('click', () => {
      askAboutCurrentStats($('#statsAiInput')?.value.trim() || '');
    });
    $('#statsWidgets')?.addEventListener('click', (ev) => {
      const manage = ev.target.closest('[data-widget-manage]');
      if (manage) {
        switchTab('settings');
        setTimeout(() => $('#widgetToggles')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
        return;
      }
      const btn = ev.target.closest('[data-widget-ask]');
      if (!btn) return;
      askWidgetAi(btn.dataset.widgetAsk || '');
    });
    $('#statsWidgets')?.addEventListener('change', (ev) => {
      const input = ev.target.closest('[data-running-plan-date]');
      if (!input) return;
      const val = /^\d{4}-\d{2}-\d{2}$/.test(String(input.value || '')) ? String(input.value) : '';
      if (val === String(state.settings.raceDate || '')) return;
      state.settings.raceDate = val;
      state.profileUpdatedAt.raceDate = new Date().toISOString();
      save();
      schedulePush();
      renderWidgets();
    });
    $('#btnGenerateReport')?.addEventListener('click', () => { void generatePeriodReport(); });
    $('#reportPeriod')?.addEventListener('change', (ev) => {
      state.reportMode = ev.target.value === 'month' ? 'month' : 'week';
      renderReportCard();
    });
    $('#statsAiInput')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) {
        ev.preventDefault();
        askAboutCurrentStats($('#statsAiInput').value.trim());
      }
    });
    $('#statsAiChips')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-stats-question]');
      if (!btn) return;
      const prompt = btn.dataset.statsQuestion || '';
      const input = $('#statsAiInput');
      if (input) input.value = prompt;
      askAboutCurrentStats(prompt);
    });
    $('#statsTabs')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-stats-tab]');
      if (!btn || btn.dataset.statsTab === state.statsTab) return;
      state.statsTab = btn.dataset.statsTab;
      renderStats();
    });
    $('#view-stats')?.addEventListener('click', (ev) => {
      const detailEl = ev.target.closest('[data-detail-tab]');
      if (detailEl) {
        const tab = detailEl.dataset.detailTab;
        const target = detailEl.dataset.detailTarget;
        if (tab && tab !== state.statsTab) {
          state.statsTab = tab;
          renderStats();
        }
        setTimeout(() => $(target)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
        return;
      }

      const metricBtn = ev.target.closest('[data-ex-metric]');
      if (metricBtn && !metricBtn.disabled) {
        state.exMetric = metricBtn.dataset.exMetric;
        renderStats();
        return;
      }

      const historyRow = ev.target.closest('.ex-history-row');
      if (historyRow) {
        const { entryId, date } = historyRow.dataset;
        switchTab('log');
        renderEntryList({ openId: entryId || undefined, focusDate: date });
        return;
      }

      const prRow = ev.target.closest('[data-exercise-trend]');
      if (prRow) {
        const exercise = prRow.dataset.exerciseTrend;
        state.statsTab = 'strength';
        state.selectedExercise = exercise;
        renderStats();
        setTimeout(() => $('#chartEx')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
        return;
      }

      const heatClose = ev.target.closest('[data-act="close-heat"]');
      if (heatClose) {
        closeHeatDetail();
        return;
      }

      const heatOpen = ev.target.closest('[data-act="open-heat-entry"]');
      if (heatOpen) {
        const { entryId, date } = heatOpen.dataset;
        switchTab('log');
        renderEntryList({ openId: entryId, focusDate: date });
        return;
      }

      const heatCell = ev.target.closest('.heat-cell[data-date]');
      if (heatCell) {
        selectHeatDay(heatCell.dataset.date);
      }
    });
    $('#view-stats')?.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const interactive = ev.target.closest?.('[role="button"][data-detail-tab], [role="button"][data-exercise-trend], .heat-cell[data-entry-id]');
      if (!interactive) return;
      ev.preventDefault();
      interactive.click();
    });
    document.addEventListener('click', (ev) => {
      if (!state.heatSelectedDate) return;
      if (ev.target.closest?.('#heatDayDetail, .heat-cell, button, a, input, select, textarea, summary, [role="button"]')) return;
      closeHeatDetail();
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && state.heatSelectedDate) closeHeatDetail();
    });
    $$('#periodChips .chip-btn').forEach((b) => b.onclick = () => {
      state.period = b.dataset.period === 'all' ? 'all' : Number(b.dataset.period);
      $$('#periodChips .chip-btn').forEach((x) => x.classList.toggle('active', x === b));
      renderStats();
    });
    $('#analysisDaysSelect')?.addEventListener('change', (ev) => {
      state.analysisDays = Number(ev.target.value) || 28;
      renderAnalysis();
    });
    $('#distributionDaysSelect')?.addEventListener('change', (ev) => {
      state.distributionDays = Number(ev.target.value) || 30;
      renderStats();
    });
    $('#runMetricChips')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-run-metric]');
      if (!btn || btn.disabled) return;
      state.runMetric = btn.dataset.runMetric;
      renderStats();
    });
    $('#exSelect').onchange = () => {
      state.selectedExercise = $('#exSelect').value;
      renderStats();
    };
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
    $('#coachEffort')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.coach-effort-option');
      if (!btn) return;
      const next = btn.dataset.effort;
      if (!next || next === coachEffort) return;
      coachEffort = next;
      saveCoachConversation();
      renderAdvice();
    });
    $('#btnCoachReset')?.addEventListener('click', newCoachConversation);
    $('#btnCoachDelete')?.addEventListener('click', deleteCoachConversation);
    const coachConvBtn = $('#coachConversationBtn');
    const coachConvMenu = $('#coachConversationMenu');
    coachConvBtn?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (!coachConvMenu) return;
      const open = coachConvMenu.hidden;
      setCoachConversationMenu(open);
      if (open) {
        const selected = coachConvMenu.querySelector('.coach-conv-option[aria-selected="true"]')
          || coachConvMenu.querySelector('.coach-conv-option');
        selected?.focus({ preventScroll: true });
      }
    });
    coachConvMenu?.addEventListener('click', (ev) => {
      const item = ev.target.closest('.coach-conv-option');
      if (!item) return;
      const id = item.dataset.convId;
      closeCoachConversationMenu();
      switchCoachConversation(id);
    });
    document.addEventListener('pointerdown', (ev) => {
      if (!coachConvMenu || coachConvMenu.hidden) return;
      if (!ev.target.closest('#coachConversationPicker')) closeCoachConversationMenu();
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !coachConvMenu || coachConvMenu.hidden) return;
      closeCoachConversationMenu();
      coachConvBtn?.focus();
    });
    $('#coachChips')?.addEventListener('click', (ev) => {
      const chip = ev.target.closest('.chip-btn[data-q]');
      if (!chip || coachRunning) return;
      sendCoachMessage(chip.dataset.q);
    });
    $('#goalChips')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-goal-example]');
      if (!btn) return;
      const input = $('#goalInput');
      if (input) {
        input.value = btn.dataset.goalExample;
        input.focus();
      }
    });
    $('#heroCards')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-hero-act]');
      if (!btn) return;
      if (btn.dataset.heroAct === 'settings') {
        switchTab('settings');
        return;
      }
      if (btn.dataset.heroAct === 'refresh') void generateHeroInsight({ manual: true, force: true });
    });
    $('#goalInput')?.addEventListener('change', () => {
      syncGoalInputs();
      save();
    });
    $('#coachMemoryInput')?.addEventListener('change', () => {
      syncGoalInputs();
      save();
    });
    $('#btnGoalAnalyze')?.addEventListener('click', () => {
      syncGoalInputs();
      save();
      refreshAdvice({ reason: 'goal', force: true, manual: true, preserveText: false });
      void generateHeroInsight({ force: true });
    });
    $('#btnInsightHeroRefresh')?.addEventListener('click', () => {
      syncGoalInputs();
      save();
      void generateHeroInsight({ manual: true, force: true });
    });
    $('#btnRefreshAdvice')?.addEventListener('click', () => {
      syncGoalInputs();
      save();
      refreshAdvice({ reason: 'manual', force: true, manual: true, preserveText: false });
    });
    $('#adviceAi')?.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-advice-settings]')) switchTab('settings');
      if (ev.target.closest('[data-advice-retry]')) {
        syncGoalInputs();
        save();
        refreshAdvice({ reason: 'manual', force: true, manual: true, preserveText: false });
      }
    });
    $('#prescriptionMinutesChips')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-minutes]');
      if (!btn) return;
      const next = Number(btn.dataset.minutes) || 45;
      if (next !== (Number(state.settings.prescriptionMinutes) || 45)) {
        state.settings.prescriptionMinutes = next;
        state.profileUpdatedAt.prescriptionMinutes = new Date().toISOString();
        save();
        schedulePush();
      }
      renderPrescription(!!(aiCfg().apiKey && aiCfg().model));
    });
    $('#btnGeneratePrescription')?.addEventListener('click', () => {
      syncGoalInputs();
      save();
      void generatePrescription({ force: true, manual: true });
    });
    $('#prescriptionAi')?.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-prescription-settings]')) switchTab('settings');
      if (ev.target.closest('[data-prescription-retry]')) {
        syncGoalInputs();
        save();
        void generatePrescription({ force: true, manual: true });
      }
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
    $('#coachMaxConversations')?.addEventListener('change', () => {
      persistSettings();
      loadCoachConversation();
      const removed = pruneCoachConversations();
      if (removed) {
        coachUpdatedAt = new Date().toISOString();
        saveCoachConversation({ touch: false, push: true });
        renderCoach();
      } else {
        saveCoachConversation({ touch: false });
      }
    });


    ['syncOwner', 'syncRepo', 'syncBranch', 'syncPath', 'syncToken', 'syncProxy', 'syncAutoPull', 'syncAutoPush'].forEach((id) => { $(`#${id}`).onchange = persistSettings; });
    $('#widgetToggles')?.addEventListener('change', (ev) => {
      const input = ev.target.closest('[data-widget-toggle]');
      if (!input || !window.CFWidgets) return;
      const id = input.dataset.widgetToggle;
      const enabled = new Set(CFWidgets.enabledIds(state.settings));
      if (input.checked) enabled.add(id);
      else enabled.delete(id);
      state.settings.widgets = CFWidgets.list().map((w) => w.id).filter((wid) => enabled.has(wid));
      save();
      renderWidgetToggles();
      renderWidgets();
      toast(input.checked ? '已添加挂件' : '已移除挂件');
    });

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
    $('#doctorHero')?.addEventListener('click', handleDoctorAction);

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
      const rows = [['date', 'type', 'name', 'weight', 'reps', 'sets', 'tonnage', 'distance_km', 'duration_sec', 'hr_avg', 'hr_max', 'hr_min', 'cadence_spm', 'elevation_m', 'power_w', 'best_pace_sec', 'kcal', 'extra_metrics', 'body_weight', 'bodyfat']];
      state.entries.forEach((e) => {
        (e.strength || []).forEach((s) => s.items.forEach((i) => rows.push([e.date, 'strength', s.exercise, i.weight, i.reps, i.sets, i.weight * i.reps * i.sets, '', '', '', '', '', '', '', '', '', '', '', '', ''])));
        (e.cardio || []).forEach((c) => rows.push([e.date, 'cardio', c.kind, '', '', '', '', c.distanceKm || '', c.sec || '', c.hrAvg || '', c.hrMax || '', c.hrMin || '', c.cadenceSpm || '', c.elevationGainM || '', c.powerAvgW || '', c.bestPaceSec || '', c.kcal || '', JSON.stringify(c.extraMetrics || []), '', '']));
        if (e.body && Object.keys(e.body).length) rows.push([e.date, 'body', 'body', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', e.body.weight || '', e.body.bodyfat || '']);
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

  function applyLocalTextParse(text, date) {
    const parsed = CF.parseTrainingText(text, date);
    const base = emptyDraft(date);
    state.draft = {
      ...base,
      date,
      strength: parsed.strength || [],
      cardio: (parsed.cardio || []).map((c) => CF.normalizeCardio(c)),
      body: parsed.body || {},
      notes: parsed.notes || [],
    };
    lastAIInputText = text;
    lastAIInputSig = currentInputSignature();
    structuredTouched = false;
    renderDraft();
    $('#aiParseStatus').className = 'status';
    $('#aiParseStatus').textContent = '未配置 AI，已先用本地规则整理；原始描述会保留。配置视觉模型后可识别截图。';
  }

  async function confirmAIDate(dateBeforeAI) {
    const aiDate = $('#entryDate').value;
    if (!aiDate || Math.abs(dateDiffDays(dateBeforeAI, aiDate)) <= 7) return true;
    const confirmed = await askConfirm({
      title: '确认保存日期',
      message: `AI 识别到的日期是 ${aiDate}，与当前选择的 ${dateBeforeAI} 相差较大。${lastDateEvidence ? `识别依据：${lastDateEvidence}。` : ''}确认按 ${aiDate} 保存？取消后草稿仍保留，可手动修改日期。`,
      okText: `按 ${aiDate} 保存`,
      danger: false,
    });
    if (confirmed) return true;
    $('#entryDate').value = dateBeforeAI;
    if (state.draft) state.draft.date = dateBeforeAI;
    $('#aiParseStatus').className = 'status';
    $('#aiParseStatus').textContent = '已暂停保存，请确认日期后再点保存。';
    return false;
  }

  async function prepareEntryForSave() {
    const text = ($('#entryText').value || '').trim();
    const hasInput = !!(state.editingId || text || state.draftImages.length);
    if (!hasInput) return 'empty';

    const sig = currentInputSignature();
    const needsParse = !structuredTouched
      && (!hasStructuredDraft() || sig !== lastAIInputSig);
    if (!needsParse) return 'continue';

    const cfg = aiCfg();
    const aiConfigured = !!cfg.model && (!!cfg.apiKey || /localhost|127\.0\.0\.1/.test(cfg.base || ''));
    const dateBeforeAI = $('#entryDate').value || CF.todayISO();

    if (state.draftImages.length && (!aiConfigured || cfg.canVision === false)) {
      const choice = await askConfirm({
        title: '截图还不能被 AI 整理',
        message: !aiConfigured
          ? '当前没有配置支持视觉识别的模型。配置后会先读取截图中的心率、配速、组次等数据；也可以暂时原样保存，之后再补整理。'
          : '当前模型不支持图片识别。请切换到视觉模型，或暂时原样保存截图和文字。',
        okText: '去配置 AI',
        cancelText: '返回修改',
        tertiaryText: '暂时原样保存',
        danger: false,
      });
      if (choice === 'tertiary') return 'raw';
      if (choice === true) switchTab('settings');
      return 'cancel';
    }

    if (!aiConfigured) {
      if (text) applyLocalTextParse(text, dateBeforeAI);
      return 'continue';
    }

    while (true) {
      const result = await runAIParse();
      if (result === 'cancelled') return 'cancel';
      if (result) return (await confirmAIDate(dateBeforeAI)) ? 'continue' : 'cancel';

      const choice = await askConfirm({
        title: 'AI 整理未完成',
        message: '可以重试；若现在需要先留存，可暂时原样保存文字和截图，原始内容不会丢，之后仍可重新整理。',
        okText: '重试 AI',
        cancelText: '返回修改',
        tertiaryText: '暂时原样保存',
        danger: false,
      });
      if (choice === 'tertiary') return 'raw';
      if (choice !== true) return 'cancel';
    }
  }

  async function handleSaveClick() {
    if (state.aiBusy || saveInFlight) return;
    rawSaveRequested = false;
    if (state.draftImages.some((img) => failedPersistentImages.has(img.id))) {
      const keepGoing = await askConfirm({
        title: '有图片未能写入本机存储',
        message: '通常是本机图片空间不足。现在保存后，重启应用可能无法查看这些图片；建议先同步或在设置中释放空间。仍要继续保存吗？',
        okText: '仍要保存',
        cancelText: '返回处理',
        danger: false,
      });
      if (!keepGoing) return;
    }
    const preparation = await prepareEntryForSave();
    if (preparation === 'cancel' || preparation === 'empty') return;
    if (preparation === 'raw') rawSaveRequested = true;

    saveInFlight = true;
    updateSaveButton('保存中…');
    try {
      saveEntry();
    } finally {
      saveInFlight = false;
      rawSaveRequested = false;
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
      $('#aiParseStatus').textContent = '请先配置 AI 模型和 API Key。';
      return false;
    }
    if (state.draftImages.length && cfg.canVision === false) {
      $('#aiParseStatus').className = 'status bad';
      $('#aiParseStatus').textContent = '当前模型不支持图片，请切换视觉模型。';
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
      if (state.draftImages.length) {
        $('#aiParseStatus').textContent = '正在检查并切分长截图，随后交给 AI 识别…';
      }
      const images = await prepareImagesForAI(state.draftImages);
      const json = await AI.extractTraining(cfg, {
        text,
        selectedDate: $('#entryDate').value || CF.todayISO(),
        images,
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

  function aiConfigReadyFor(hasImages) {
    const cfg = aiCfg();
    const ready = !!cfg.model && (!!cfg.apiKey || /localhost|127\.0\.0\.1/.test(cfg.base || ''));
    if (!ready) return { ok: false, cfg, reason: 'no-key' };
    if (hasImages && cfg.canVision === false) return { ok: false, cfg, reason: 'no-vision' };
    return { ok: true, cfg };
  }

  async function reprocessEntry(id, triggerBtn = null, options = {}) {
    if (state.aiBusy) return false;
    const enrichMode = !!options.enrich;
    const entry = state.entries.find((e) => e.id === id && !e.deletedAt);
    if (!entry) return false;

    const hasImages = !!(entry.images || []).length;
    const readiness = aiConfigReadyFor(hasImages);
    if (!readiness.ok) {
      const goSettings = await askConfirm({
        title: readiness.reason === 'no-vision' ? '当前模型不支持图片' : '还没有配置 AI',
        message: readiness.reason === 'no-vision'
          ? '请切换到支持视觉识别的模型后，再整理这条截图记录。'
          : '配置模型和 API Key 后，会重新读取原始描述和截图并整理成标准数据。',
        okText: '去配置 AI',
        cancelText: '稍后处理',
        danger: false,
      });
      if (goSettings) switchTab('settings');
      return false;
    }

    const text = [
      ...(entry.rawTexts || []),
      // 兼容没有 rawTexts 的早期“原样保存”记录。
      ...(!entry.rawTexts?.length ? (entry.notes || []) : []),
    ].join('\n').trim();
    if (!text && !hasImages) {
      toast('这条记录没有可整理的原始文字或截图');
      return false;
    }

    const oldButtonText = triggerBtn?.textContent;
    state.aiBusy = true;
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = '整理中…';
    }
    toast(enrichMode ? `正在补全 ${entry.date} 的跑步指标…` : `正在重新整理 ${entry.date} 的记录…`);

    try {
      let images = [];
      if (hasImages) {
        try {
          images = await prepareImagesForAI(entry.images);
        } catch (e) {
          throw new Error('截图不在本机，可先在同步助手中从 GitHub 下载');
        }
      }

      const json = await AI.extractTraining(readiness.cfg, {
        text,
        selectedDate: entry.date,
        images,
        instruction: enrichMode
          ? '当前是历史跑步指标补全：请仔细检查长截图的顶部汇总、详情和分段页，重点补全最小心率、平均步频、最快配速及设备扩展指标；如截图明确列出逐公里/分段表，也填入 splits；只记录截图中明确存在的数据，不要根据曲线刻度猜测最小值或反推分段。'
          : '',
      });
      if (json.empty) throw new Error('没有识别到可结构化的训练数据');

      const parsed = draftFromAI(json, entry.date);
      parsed.date = entry.date;
      if (enrichMode && !parsed.cardio.length) {
        throw new Error('没有识别到可补全的跑步指标');
      }

      persistSnapshot(`AI 补整理 ${entry.date} 前`);
      entry.strength = mergeStrength(entry.strength || [], parsed.strength || []);
      entry.cardio = mergeCardio(entry.cardio || [], parsed.cardio || []);
      entry.body = Object.assign({}, entry.body || {}, parsed.body || {});
      if (parsed.strengthSec && !entry.strengthSec) entry.strengthSec = parsed.strengthSec;
      entry.notes = [...new Set([...(entry.notes || []), ...(parsed.notes || [])])].slice(0, 12);
      entry.aiPending = false;
      entry.aiProcessedAt = new Date().toISOString();
      if (parsed.cardio.length) entry.cardioEnrichVersion = CF.CARDIO_ENRICH_VERSION;
      entry.editedAt = entry.aiProcessedAt;

      if (!save()) throw new Error('结构化结果保存失败，本机存储空间可能不足');
      renderEntryList({ openId: entry.id });
      hydrateImages($('#view-log'));
      renderHero();
      schedulePush();
      toast(`${entry.date} 已完成 AI 整理`);
      return true;
    } catch (e) {
      console.warn('补整理失败', e);
      toast(`AI 整理失败：${e.message}`);
      return false;
    } finally {
      state.aiBusy = false;
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = oldButtonText || 'AI 整理';
      }
      renderAIBars();
    }
  }

  async function processPendingEntries() {
    if (state.aiBusy) return;
    const pending = state.entries.filter((e) => e.aiPending && !e.deletedAt);
    if (!pending.length) return;

    const hasImages = pending.some((e) => (e.images || []).length);
    const readiness = aiConfigReadyFor(hasImages);
    if (!readiness.ok) {
      const goSettings = await askConfirm({
        title: readiness.reason === 'no-vision' ? '部分记录包含截图' : '先配置 AI',
        message: readiness.reason === 'no-vision'
          ? '待整理记录中包含截图，需要支持视觉识别的模型。'
          : `还有 ${pending.length} 条原文记录待整理，配置 AI 后可逐条处理。`,
        okText: '去配置 AI',
        cancelText: '稍后处理',
        danger: false,
      });
      if (goSettings) switchTab('settings');
      return;
    }

    const start = await askConfirm({
      title: `继续整理 ${pending.length} 条记录？`,
      message: '会按日期逐条调用 AI，并把识别出的组次、配速、心率等合并进原记录；原始描述和截图继续保留。',
      okText: '开始整理',
      cancelText: '取消',
      danger: false,
    });
    if (!start) return;

    let done = 0;
    for (const entry of pending) {
      const ok = await reprocessEntry(entry.id);
      if (!ok) break;
      done += 1;
    }
    if (done) toast(`已完成 ${done} 条记录的 AI 整理`);
    renderEnrichAIBar();
  }

  async function processCardioEnrichEntries() {
    if (state.aiBusy) return;
    const candidates = cardioEnrichCandidates();
    if (!candidates.length) return;

    const hasImages = candidates.some((e) => (e.images || []).length);
    const readiness = aiConfigReadyFor(hasImages);
    if (!readiness.ok) {
      const goSettings = await askConfirm({
        title: readiness.reason === 'no-vision' ? '部分记录包含截图' : '先配置 AI',
        message: readiness.reason === 'no-vision'
          ? '补全跑步截图指标需要支持视觉识别的模型。'
          : `还有 ${candidates.length} 条跑步记录可补全指标，配置 AI 后可逐条处理。`,
        okText: '去配置 AI',
        cancelText: '稍后处理',
        danger: false,
      });
      if (goSettings) switchTab('settings');
      return;
    }

    const start = await askConfirm({
      title: `分析 ${candidates.length} 条跑步记录？`,
      message: '会按日期逐条读取截图和原文，只补全缺失的心率、配速、步频和设备扩展指标；已有数字不会被覆盖。',
      okText: '开始分析',
      cancelText: '取消',
      danger: false,
    });
    if (!start) return;

    let done = 0;
    for (const entry of candidates) {
      const ok = await reprocessEntry(entry.id, null, { enrich: true });
      if (!ok) break;
      done += 1;
    }
    if (done) toast(`已补全 ${done} 条跑步记录`);
    renderEnrichAIBar();
  }

  function draftFromAI(json, fallbackDate) {
    const parsed = emptyDraft(fallbackDate || $('#entryDate').value);
    parsed.aiProcessedAt = new Date().toISOString();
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
    (json.cardio || []).forEach((rawCardio) => {
      const c = CF.normalizeCardio(rawCardio);
      const hasMetric = CF.CARDIO_NUMBER_KEYS.some((key) => c[key] != null)
        || (c.extraMetrics && c.extraMetrics.length)
        || (c.splits && c.splits.length);
      if (!hasMetric) return;
      if (c.paceSec == null && c.distanceKm && c.sec) {
        c.paceSec = Math.round(c.sec / c.distanceKm);
      }
      parsed.cardio.push(c);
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
        CF.mergeCardioInto(hit, c);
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
    const editing = !!state.editingId;
    const textConsumedByAI = lastAIInputText !== null && typed === lastAIInputText;
    if (editing) {
      // 编辑态下输入框承载的是备注；只有用户实际改动时才用新备注替换旧备注，不能把旧备注再次追加。
      if (typed !== (editOriginalText || '')) {
        d.notes = typed
          ? typed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 12)
          : [];
      }
    } else {
      if (typed && !textConsumedByAI && !rawSaveRequested && !(d.notes || []).includes(typed)) {
        d.notes = [...(d.notes || []), typed].slice(0, 12);
      }
      if (typed && (textConsumedByAI || rawSaveRequested)) {
        d.rawTexts = [...(d.rawTexts || []), typed].slice(-12);
      }
    }
    const hasContent = d.strength.length || d.cardio.length || Object.keys(d.body).length
      || state.draftImages.length || d.notes.length || (d.rawTexts || []).length;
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
      if (editing) {
        // 编辑已有记录必须用草稿整体替换，不能和原值合并；否则改动作名/组次会生成重复动作和重复组。
        CF.replaceEntryFromDraft(target, d, { date, images, rawSaveRequested });
      } else {
        target.date = date;
        target.strength = mergeStrength(target.strength, d.strength);
        target.cardio = mergeCardio(target.cardio, d.cardio);
        target.body = Object.assign({}, target.body, d.body);
        if (d.strengthSec) target.strengthSec = (Number(target.strengthSec) || 0) + d.strengthSec;
        target.notes = [...new Set([...(target.notes || []), ...(d.notes || [])])].slice(0, 12);
        target.rawTexts = [...new Set([...(target.rawTexts || []), ...(d.rawTexts || [])])].slice(-12);
        const existingImages = target.images || [];
        const existingKeys = new Set(existingImages.map((img) => img.id || img.path || img.name).filter(Boolean));
        target.images = [...existingImages, ...images.filter((img) => !existingKeys.has(img.id))];
        if (rawSaveRequested) {
          target.aiPending = true;
        } else if (d.aiProcessedAt) {
          target.aiPending = false;
          target.aiProcessedAt = d.aiProcessedAt;
          if ((d.cardio || []).length) target.cardioEnrichVersion = CF.CARDIO_ENRICH_VERSION;
        }
        target.editedAt = new Date().toISOString();
      }
    } else {
      const created = normalizeEntry({
        date, strengthSec: d.strengthSec, strength: d.strength, cardio: d.cardio,
        body: d.body, notes: d.notes, rawTexts: d.rawTexts, images,
        aiPending: rawSaveRequested,
        aiProcessedAt: rawSaveRequested ? '' : (d.aiProcessedAt || ''),
        cardioEnrichVersion: !rawSaveRequested && (d.cardio || []).length && d.aiProcessedAt
          ? CF.CARDIO_ENRICH_VERSION
          : 0,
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
    editOriginalText = null;
    rawSaveRequested = false;
    lastDateEvidence = '';
    structuredTouched = false;
    $('#entryText').value = '';
    $('#aiParseStatus').textContent = '';
    renderDraft();
    updateSaveButton();
    renderHero();
    if (entryFilterActive()) clearEntryFilter();
    renderEntryList({ focusDate: date, openId: savedId });
    hydrateImages($('#view-log'));
    toast(editing ? `已更新 ${date} 的记录` : (target ? `已合并到 ${date} 的记录` : `已保存到 ${date}`));
    schedulePush();
    void refreshAdvice({ reason: 'save', date, preserveText: false });
    void generateHeroInsight({ force: true });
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
        CF.mergeCardioInto(hit, c);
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

  async function draftImageBlob(item) {
    if (item.dataUrl) return dataURLtoBlob(item.dataUrl);
    const rec = item.id ? await imgDB.get(item.id) : null;
    // AI 识别优先使用较高清的本机展示图；同步上传用的 uploadBlob 是压缩副本。
    let blob = rec?.blob || rec?.uploadBlob;
    if (!blob && item.previewUrl) {
      const res = await fetch(item.previewUrl);
      blob = await res.blob();
    }
    if (!blob && (item.path || item.id)) {
      const url = await resolveImageUrl(item);
      if (url && url.startsWith('blob:')) {
        const res = await fetch(url);
        blob = await res.blob();
      }
    }
    if (!blob) throw new Error('截图不在本机');
    return blob;
  }

  async function draftImageDataUrl(item) {
    let blob = await draftImageBlob(item);
    if (blob.size > 1.4 * 1024 * 1024) blob = await compressImageForUpload(blob);
    return blobToDataURL(blob);
  }

  async function sliceImageForAI(blob, imageIndex, imageCount) {
    const img = await loadImageFromBlob(blob);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const rects = CF.aiImageSlicePlan(width, height);

    const parts = [];
    for (const rect of rects) {
      const canvas = document.createElement('canvas');
      canvas.width = rect.dw;
      canvas.height = rect.dh;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        img,
        rect.sx, rect.sy, rect.sw, rect.sh,
        0, 0, rect.dw, rect.dh,
      );

      let sliceBlob = await canvasToImageBlob(canvas, 0.88, 'image/jpeg');
      if (sliceBlob.size > MAX_UPLOAD_IMAGE_BYTES) {
        try {
          sliceBlob = await compressImageForUpload(sliceBlob);
        } catch (_) { /* 使用当前切片 */ }
      }
      const url = await blobToDataURL(sliceBlob);
      let label = '';
      if (rects.length > 1) {
        label = `第 ${imageIndex}/${imageCount} 张原图的第 ${rect.index}/${rect.count} 段（从上到下排列，相邻段有重叠；重叠内容只能统计一次）`;
      } else if (imageCount > 1) {
        label = `第 ${imageIndex}/${imageCount} 张截图`;
      }
      parts.push({ url, label });
    }
    return parts;
  }

  async function prepareImagesForAI(items) {
    const refs = items || [];
    const results = await Promise.allSettled(refs.map(async (item, index) => {
      const blob = await draftImageBlob(item);
      return sliceImageForAI(blob, index + 1, refs.length);
    }));

    const parts = [];
    let failed = 0;
    let firstError = null;
    results.forEach((result) => {
      if (result.status === 'fulfilled') {
        parts.push(...result.value);
      } else {
        failed += 1;
        firstError = firstError || result.reason;
      }
    });

    if (!parts.length && failed) {
      throw firstError || new Error('截图读取失败');
    }
    if (failed) toast(`${failed} 张截图读取失败，已继续处理其余图片`);
    return parts;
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
    if (!window.indexedDB) { toast('当前环境不能保存本机图片'); return; }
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
      toast(`读取本机图片失败：${e.message}`);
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
    if (deleted) toast(`已释放 ${deleted} 张图片占用的本机空间，约 ${CF.formatBytes(bytes)}`);
    else toast(skipped ? '没有可释放的图片：未同步或待提交图片已保留' : '本机没有可释放的已同步图片副本');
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
      message: '将逐张处理当前设备上的图片：压缩大图、用压缩图替换重复的高清展示副本，并补齐列表缩略图。若图片已有远端路径且压缩结果与远端大小明显不同，会标记为待更新，下次提交时覆盖同名文件。当前原图字节不会保留，建议先确认重要图片已同步或导出备份。',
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
      if (status) status.textContent = `读取本机图片失败：${e.message}`;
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
      const summary = `修复完成：处理 ${changed} 张，生成缩略图 ${generatedThumbs} 张，本机图片占用约减少 ${CF.formatBytes(reclaimedBytes)}${pendingRemote ? `；${pendingRemote} 张将在下次同步时更新远端` : ''}${failed ? `；${failed} 张失败` : ''}。`;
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
        missingItems: missingAll.slice(0, 200),
        pendingReady: pendingReadyAll.length,
        pendingItems: pendingReadyAll.slice(0, 200),
        uncachedRemote: uncachedRemoteAll.length,
        remoteItems: uncachedRemoteAll.slice(0, 200),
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
    const unsyncedDates = [];
    const changedDates = [];
    dirtyDates.forEach((date) => {
      const path = CFDay.pathFor(base, date);
      if (state.daySha[path]) changedDates.push(date);
      else unsyncedDates.push(date);
    });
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
    const heroModel = doctorHeroModel({
      images,
      unsyncedDates,
      changedDates,
      remote: state.remoteDiagnostics,
      syncBusy: state.syncBusy || state.remoteScanBusy || state.imageScanBusy,
    });
    const summary = $('#doctorSummary');
    if (summary) summary.textContent = heroModel.title;

    const hero = $('#doctorHero');
    if (hero) {
      hero.dataset.tone = heroModel.tone || '';
      hero.innerHTML = `
        <p>${esc(heroModel.hint)}</p>
        ${heroModel.action ? `<button class="mini-btn primary" type="button" data-doctor-action="${esc(heroModel.action.action)}">${esc(heroModel.action.label)}</button>` : ''}
      `;
    }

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
        unsyncedDates,
        changedDates,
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

  function doctorDateChips(dates, limit = 12) {
    if (!dates.length) return '';
    const shown = dates.slice(0, limit);
    const rest = dates.slice(limit);
    const chips = (items) => items.map((date) => `<span class="doctor-date-chip">${esc(date)}</span>`).join('');
    return `<div class="doctor-date-list">${chips(shown)}</div>
      ${rest.length ? `<details class="doctor-more">
        <summary>展开其余 ${rest.length} 天</summary>
        <div class="doctor-date-list doctor-more-body">${chips(rest)}</div>
      </details>` : ''}`;
  }

  function doctorExpandableRows(items, total, renderRow, limit = 5) {
    if (!items.length) return '';
    const shown = items.slice(0, limit);
    const rest = items.slice(limit);
    let html = shown.map(renderRow).join('');
    if (rest.length) {
      html += `<details class="doctor-more">
        <summary>展开其余 ${rest.length} 项</summary>
        <div class="doctor-more-body">${rest.map(renderRow).join('')}</div>
      </details>`;
    }
    const unloaded = Math.max(0, (total || items.length) - items.length);
    if (unloaded) html += `<p class="doctor-detail-note">列表仅展开前 ${items.length} 项，另有 ${unloaded} 项可在同步完成后继续处理。</p>`;
    return html;
  }

  function doctorDateGroup({ tone, title, hint, dates, action, open = false }) {
    if (!dates || !dates.length) return '';
    return doctorDisclosure({
      tone,
      title,
      count: dates.length,
      hint,
      action,
      open,
      body: doctorDateChips(dates),
    });
  }

  function doctorDisclosure({ tone = '', title, count = null, hint = '', action = null, body = '', open = false }) {
    const countHtml = Number.isFinite(count) ? `<em class="doctor-group-count">${count}</em>` : '';
    const actionHtml = action
      ? `<div class="doctor-group-actions"><button class="mini-btn primary" type="button" data-doctor-action="${esc(action.action)}">${esc(action.label)}</button></div>`
      : '';
    return `<details class="doctor-detail-group ${tone}"${open ? ' open' : ''}>
      <summary class="doctor-group-summary">
        <span class="doctor-group-heading"><strong>${esc(title)}</strong>${countHtml}</span>
        <i class="doctor-chevron" aria-hidden="true"></i>
      </summary>
      <div class="doctor-group-body">
        ${hint ? `<p class="doctor-detail-note">${hint}</p>` : ''}
        ${actionHtml}
        ${body}
      </div>
    </details>`;
  }

  function doctorHeroModel({ images, unsyncedDates, changedDates, remote, syncBusy }) {
    if (syncBusy) {
      return { title: '正在同步', hint: '同步完成后会自动刷新这里的状态。', action: null };
    }
    if ((images.missingLocal || 0) > 0) {
      return {
        title: `${images.missingLocal} 张图片需要重新添加`,
        hint: '训练文字记录仍在；展开明细可查看具体是哪些图片。',
        action: { action: 'toggle-details', label: '查看图片' },
        tone: 'error',
      };
    }
    if (remote?.error) {
      return {
        title: '暂时没能检查 GitHub 远端',
        hint: '可以稍后重新检查；本机记录不会因此丢失。',
        action: { action: 'remote-scan', label: '重新检查' },
        tone: 'warning',
      };
    }
    if (images.error) {
      return {
        title: '图片扫描未完成',
        hint: '可以重新扫描；训练记录和同步功能仍可使用。',
        action: { action: 'image-scan', label: '重新扫描' },
        tone: 'warning',
      };
    }

    const diverged = remote?.diverged?.length || 0;
    const remoteAhead = (remote?.remoteAhead?.length || 0) + (remote?.remoteOnly?.length || 0);
    const pendingDeletes = remote?.pendingDeletes?.length || 0;
    const remoteLocalAhead = remote?.localAhead?.length || 0;
    const pendingImages = images.pendingReady || 0;
    const localPushCount = remote
      ? diverged + pendingDeletes + remoteLocalAhead
      : (unsyncedDates?.length || 0) + (changedDates?.length || 0);
    const pushCount = localPushCount + pendingImages;

    if (diverged > 0) {
      return {
        title: `${diverged} 天记录需要合并后提交`,
        hint: '这几天在本机和其他设备上都有修改，提交前会先拉取并按更新时间合并。',
        action: syncReady() ? { action: 'push', label: '合并并提交' } : null,
        tone: 'warning',
      };
    }
    if (remoteAhead > 0) {
      return {
        title: `${remoteAhead} 天有其他设备的更新`,
        hint: '建议先拉取合并，再继续在本机修改或提交。',
        action: syncReadable() ? { action: 'pull', label: '拉取合并' } : null,
        tone: 'warning',
      };
    }
    if (pushCount > 0) {
      const parts = [];
      if (localPushCount > 0) parts.push(`${localPushCount} 天记录`);
      if (pendingImages > 0) parts.push(`${pendingImages} 张图片`);
      let hint = '提交时会先检查远端版本。';
      if (localPushCount > 0 && pendingImages > 0) hint = '提交时会先检查远端版本，并自动上传待传图片。';
      else if (pendingImages > 0) hint = '图片会在提交时自动压缩并上传。';
      return {
        title: `${parts.join('、')}等待提交`,
        hint,
        action: syncReady() ? { action: 'push', label: '立即提交' } : null,
        tone: '',
      };
    }
    if ((images.uncachedRemote || 0) > 0) {
      return {
        title: `${images.uncachedRemote} 张旧图未保存在当前设备`,
        hint: '这通常是之前释放过手机空间；记录不受影响，需要查看图片时可展开明细下载。',
        action: { action: 'toggle-details', label: '按需下载' },
        tone: '',
      };
    }
    return {
      title: '暂无需要处理的同步问题',
      hint: '可以正常记录；需要排查时再展开详细检查结果。',
      action: null,
      tone: 'ok',
    };
  }

  function renderDoctorDetails({ images, dirtyDates, unsyncedDates, changedDates, remote }) {
    const groups = [];

    if (remote?.error) {
      groups.push(doctorDisclosure({
        tone: 'error',
        title: '远端检查失败',
        hint: remote.error,
        open: true,
        action: { action: 'remote-scan', label: '重新检查' },
      }));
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
        hint: '本机删除已记录删除标记，提交后会删除对应远端日期文件。',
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
        groups.push(doctorDisclosure({
          title: '远端日期状态已核对',
          hint: `远端共有 ${remote.remoteDays} 天记录，未发现明显分叉或待处理删除。`,
        }));
      }
    }

    if (images.error) {
      groups.push(doctorDisclosure({
        tone: 'error',
        title: '图片扫描失败',
        hint: images.error,
        open: true,
        action: { action: 'image-scan', label: '重新扫描' },
      }));
    }

    const missingItems = images.missingItems || [];
    if ((images.missingLocal || 0) > 0) {
      groups.push(doctorDisclosure({
        tone: 'error',
        title: '缺少原图，需要重新添加',
        count: images.missingLocal,
        hint: '本机和远端路径都不可用；文字训练记录仍保留，可在对应日期重新添加图片。',
        open: true,
        body: doctorExpandableRows(missingItems, images.missingLocal, (item) => doctorRow(item, 'error', '需重新添加')),
      }));
    }

    const remoteItems = images.remoteItems || [];
    if ((images.uncachedRemote || 0) > 0 && syncReadable()) {
      groups.push(doctorDisclosure({
        title: '旧图可从 GitHub 下载',
        count: images.uncachedRemote,
        hint: '当前设备没有保存这些图片原件；数量多通常是之前释放过手机空间，不代表还有图片等待上传。',
        body: doctorExpandableRows(remoteItems, images.uncachedRemote, (item) => {
          const attrs = `data-path="${esc(item.path)}" data-id="${esc(item.id || '')}" data-name="${esc(item.name || '')}"`;
          return doctorRow(item, '', item.legacy ? '旧路径' : '远端', `
            <button class="mini-btn" type="button" data-doctor-action="cache-image" ${attrs}>下载</button>
          `);
        }),
      }));
    }

    const pendingItems = images.pendingItems || [];
    if ((images.pendingReady || 0) > 0) {
      groups.push(doctorDisclosure({
        tone: 'warning',
        title: '图片等待上传',
        count: images.pendingReady,
        hint: '提交训练记录时会自动压缩并上传。',
        action: syncReady() ? { action: 'push', label: '立即提交' } : null,
        body: doctorExpandableRows(pendingItems, images.pendingReady, (item) => doctorRow(item, 'warning', '待上传')),
      }));
    }

    if (!remote || remote.error) {
      groups.push(doctorDateGroup({
        tone: '',
        title: '尚未同步的日期',
        hint: '这些日期还没有远端版本；首次提交会在 GitHub 上创建对应文件。',
        dates: unsyncedDates || [],
        action: syncReady() && !(changedDates || []).length ? { action: 'push', label: '提交同步' } : null,
      }));
      groups.push(doctorDateGroup({
        tone: 'warning',
        title: '有修改、待合并提交的日期',
        hint: '内容在最近同步后发生变化；提交前会先拉取并合并远端版本。',
        dates: changedDates || [],
        action: syncReady() ? { action: 'push', label: '合并并提交' } : null,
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

    if (action === 'remote-scan') {
      scanRemoteDiagnostics();
      return;
    }

    if (action === 'image-scan') {
      scanImageDiagnostics();
      return;
    }

    if (action === 'toggle-details') {
      const advanced = $('#doctorAdvanced');
      if (advanced) {
        advanced.open = true;
        advanced.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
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
        toast('已下载并保存到本机');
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

  function aiStatePath() {
    const raw = String((state.settings.sync && state.settings.sync.path) || 'data/workouts').trim().replace(/^\/+|\/+$/g, '');
    const root = raw.replace(/\/?workouts$/i, '') || 'data';
    return `${root}/ai/state.json`;
  }

  function profileFieldValue(field) {
    if (field === 'prescriptionMinutes') return Number(state.settings.prescriptionMinutes) || 45;
    if (field === 'weeklyGoal') return Number(state.settings.weeklyGoal) || 4;
    return String(state.settings[field] || '').trim();
  }

  function exportProfileState() {
    const times = state.profileUpdatedAt || {};
    const profile = { fieldUpdatedAt: {} };
    let meaningful = false;
    PROFILE_FIELDS.forEach((field) => {
      const value = profileFieldValue(field);
      const time = String(times[field] || '');
      profile[field] = value;
      profile.fieldUpdatedAt[field] = time;
      if (value !== DEFAULT_SETTINGS[field] || time) meaningful = true;
    });
    if (!meaningful) return null;
    profile.updatedAt = PROFILE_FIELDS.map((f) => profile.fieldUpdatedAt[f]).filter(Boolean).sort().pop() || '';
    return profile;
  }

  function exportAiState() {
    const payload = { schema: 1, heroInsight: null, advice: null, prescription: null };
    const profile = exportProfileState();
    if (profile) payload.profile = profile;
    if (state.heroInsight && state.heroInsight.text) {
      payload.heroInsight = {
        date: state.heroInsight.date || '',
        text: String(state.heroInsight.text),
        updatedAt: state.heroInsight.updatedAt || '',
        version: Number(state.heroInsight.version) || 0,
        stamp: String(state.heroInsight.stamp || ''),
      };
    }
    if (state.advice && String(state.advice.aiText || '').trim()) {
      payload.advice = {
        aiText: String(state.advice.aiText),
        usedAgent: !!state.advice.usedAgent,
        updatedAt: state.advice.updatedAt || '',
        goal: state.advice.goal || state.settings.goalText || '',
      };
    }
    if (state.prescription && String(state.prescription.aiText || '').trim()) {
      payload.prescription = {
        date: state.prescription.date || '',
        minutes: Number(state.prescription.minutes) || Number(state.settings.prescriptionMinutes) || 45,
        aiText: String(state.prescription.aiText),
        usedAgent: !!state.prescription.usedAgent,
        updatedAt: state.prescription.updatedAt || '',
        goal: state.prescription.goal || state.settings.goalText || '',
      };
    }
    const coach = CF.normalizeCoachState(
      { effort: coachEffort, activeId: coachActiveId, conversations: coachConversations, deleted: coachDeleted, updatedAt: coachUpdatedAt },
      COACH_MAX_MESSAGES
    );
    if (coach) {
      const convs = (coach.conversations || []).filter((c) => c.messages && c.messages.length);
      const deleted = coach.deleted || {};
      if (convs.length || Object.keys(deleted).length) {
        payload.coach = {
          ...coach,
          conversations: convs,
          activeId: convs.some((c) => c.id === coach.activeId) ? coach.activeId : (convs[0]?.id || ''),
        };
      }
    }
    return payload;
  }

  function aiPayloadEmpty(payload) {
    return !payload.heroInsight && !payload.advice && !payload.prescription && !payload.profile
      && !(payload.coach && payload.coach.conversations && payload.coach.conversations.length);
  }

  function aiStateNeedsPush() {
    const payload = exportAiState();
    const empty = aiPayloadEmpty(payload);
    if (empty && !state.aiRemoteSha) return false;
    return state.aiRemoteCanon !== canon(JSON.stringify(payload, null, 1));
  }

  function applyMergedAiState(merged) {
    if (!merged) return false;
    const today = CF.todayISO();
    let changed = false;

    const profile = CF.normalizeProfileState(merged.profile);
    if (profile) {
      PROFILE_FIELDS.forEach((field) => {
        if (!profile.has[field]) return;
        const next = profile.fields[field];
        const cur = profileFieldValue(field);
        if (next !== cur) {
          state.settings[field] = next;
          changed = true;
        }
      });
      state.profileUpdatedAt = {};
      PROFILE_FIELDS.forEach((field) => { state.profileUpdatedAt[field] = profile.times[field] || ''; });
      const goalInput = $('#goalInput');
      if (goalInput && document.activeElement !== goalInput) goalInput.value = state.settings.goalText || '';
      const memInput = $('#coachMemoryInput');
      if (memInput && document.activeElement !== memInput) memInput.value = state.settings.coachMemory || '';
    }

    const h = merged.heroInsight;
    if (h && h.text && h.date === today) {
      const cur = state.heroInsight;
      const next = {
        date: h.date,
        text: String(h.text),
        updatedAt: h.updatedAt || '',
        version: Number(h.version) || 0,
        stamp: String(h.stamp || ''),
      };
      if (!cur || cur.text !== next.text || cur.updatedAt !== next.updatedAt
        || cur.version !== next.version || cur.stamp !== next.stamp) {
        state.heroInsight = next;
        changed = true;
      }
    }

    const a = merged.advice;
    if (a && String(a.aiText || '').trim() && a.updatedAt && CF.toLocalDateISO(a.updatedAt) === today) {
      const cur = state.advice;
      if (!cur || cur.aiText !== a.aiText || cur.updatedAt !== a.updatedAt) {
        const report = cur || CF.adviceMetrics(state.entries, state.settings);
        state.advice = {
          ...report,
          goal: state.settings.goalText || '',
          loading: false,
          error: '',
          needConfig: false,
          aiText: String(a.aiText),
          usedAgent: !!a.usedAgent,
          updatedAt: a.updatedAt,
          staleReason: '',
        };
        changed = true;
      }
    }

    const p = merged.prescription;
    if (p && String(p.aiText || '').trim()) {
      const cur = state.prescription;
      if (!cur || cur.aiText !== p.aiText || cur.updatedAt !== p.updatedAt || cur.date !== p.date) {
        state.prescription = {
          date: p.date || today,
          minutes: Number(p.minutes) || Number(state.settings.prescriptionMinutes) || 45,
          goal: state.settings.goalText || '',
          loading: false,
          error: '',
          needConfig: false,
          aiText: String(p.aiText),
          usedAgent: !!p.usedAgent,
          updatedAt: p.updatedAt || '',
        };
        changed = true;
      }
    }

    const c = merged.coach;
    if (c && typeof c === 'object' && !coachRunning) {
      const next = CF.normalizeCoachState(c, COACH_MAX_MESSAGES);
      if (next) {
        const curSig = JSON.stringify({
          effort: coachEffort,
          activeId: coachActiveId,
          conversations: coachConversations,
          deleted: coachDeleted,
          updatedAt: coachUpdatedAt,
        });
        const nextSig = JSON.stringify({
          effort: next.effort,
          activeId: next.activeId,
          conversations: next.conversations,
          deleted: next.deleted,
          updatedAt: next.updatedAt,
        });
        if (curSig !== nextSig) {
          coachConversations = next.conversations || [];
          coachDeleted = next.deleted || {};
          coachEffort = next.effort || 'high';
          coachUpdatedAt = next.updatedAt || '';
          coachActiveId = next.activeId || coachConversations[0]?.id || '';
          if (!coachConversations.length) {
            createCoachConversation(true);
          } else {
            const active = coachConversations.find((x) => x.id === coachActiveId) || coachConversations[0];
            coachActiveId = active.id;
            coachMessages = active.messages;
          }
          saveCoachConversation({ touch: false });
          renderCoach();
          renderCoachConversations();
          renderCoachEffortControl();
          changed = true;
        }
      }
    }
    return changed;
  }

  function applyMerged(merged) {
    const prevStamp = heroInsightStamp();
    state.entries = merged.entries.map(normalizeEntry);
    state.tombs = merged.tombstones || {};
    const nextStamp = heroInsightStamp();
    if (prevStamp !== nextStamp) {
      state.heroInsightRequestId += 1;
      state.heroInsightBusy = false;
      if (!state.heroInsight || state.heroInsight.stamp !== nextStamp) state.heroInsight = null;
    }
    save();
    renderHero();
    renderEntryList();
    renderSettings();
    hydrateImages($('#view-log'));
    if (state.tab === 'insights') renderInsights();
    if (prevStamp !== nextStamp && (state.tab === 'log' || state.tab === 'insights')) maybeAutoHeroInsight();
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

    const aiPath = aiStatePath();
    const aiSha = treeSha[aiPath] || '';
    if (aiSha && aiSha !== state.aiRemoteSha) {
      const aiFiles = await CFSync.dayGetMany(cfg, [{ path: aiPath, sha: aiSha }], { chunkSize: 1 });
      const aiGot = aiFiles[0];
      if (aiGot && aiGot.text) {
        try {
          const remoteAi = JSON.parse(aiGot.text);
          if (remoteAi && typeof remoteAi === 'object') {
            const mergedAi = CF.mergeAiState(exportAiState(), remoteAi);
            applyMergedAiState(mergedAi);
            state.aiRemoteSha = aiGot.sha || aiSha;
            state.aiRemoteCanon = canon(aiGot.text);
          }
        } catch (e) { /* AI 内容文件损坏时不阻塞训练记录同步 */ }
      }
    } else if (!aiSha && state.aiRemoteSha) {
      state.aiRemoteSha = '';
      state.aiRemoteCanon = '';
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
    if (diff.added || diff.changed || diff.removed) invalidateAdviceForRemoteData();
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
      rawTexts: e.rawTexts || [],
      aiPending: !!e.aiPending,
      aiProcessedAt: e.aiProcessedAt || '',
      cardioEnrichVersion: Number(e.cardioEnrichVersion || 0),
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
      if (syncCfg().autoPush && aiStateNeedsPush()) schedulePush();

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
      if (!initialSyncSettled) {
        initialSyncSettled = true;
        if (state.tab === 'log' || state.tab === 'insights') maybeAutoHeroInsight();
      }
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

      const aiPath = aiStatePath();
      const aiPayload = exportAiState();
      const aiEmpty = aiPayloadEmpty(aiPayload);
      const aiText = JSON.stringify(aiPayload, null, 1);
      const aiCanon = canon(aiText);
      let aiOp = null;
      if ((!aiEmpty || state.aiRemoteSha) && state.aiRemoteCanon !== aiCanon) {
        aiOp = { path: aiPath, text: aiText, canon: aiCanon };
        treeItems.push({ path: aiPath, mode: '100644', type: 'blob', content: aiText });
      }

      let committedBlobShas = {};
      if (treeItems.length) {
        if (!silent) {
          syncStatus(`正在创建一个提交，包含 ${treeItems.length} 个文件变更…`);
          setSyncProgress(0.96, '创建 GitHub 提交…');
        }
        const message = `同步训练数据：${dayOps.length} 天${deleteOps.length ? `，删除 ${deleteOps.length} 天` : ''}${indexOps.length ? `，索引 ${indexOps.length} 个` : ''}${aiOp ? '，AI 内容 1 个' : ''}`;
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
      if (aiOp) {
        state.aiRemoteSha = committedBlobShas[aiOp.path] || state.aiRemoteSha || null;
        state.aiRemoteCanon = aiOp.canon;
      }

      const c = syncCfg();
      c.lastPushAt = new Date().toISOString();
      c.lastPushError = '';
      c.lastPushSummary = {
        days: dayOps.length,
        images: uploadedImageCount,
        deletes: deleteOps.length,
        indexes: indexOps.length,
        ai: aiOp ? 1 : 0,
      };
      state.remoteDiagnostics = null;
      if (lastCommit) c.lastSha = lastCommit;
      save();

      const parts = [`提交 ${dayOps.length} 天`];
      if (deleteOps.length) parts.push(`删除 ${deleteOps.length} 天`);
      if (indexOps.length) parts.push(`更新索引 ${indexOps.length} 个`);
      if (aiOp) parts.push('同步 AI 内容 1 个');
      if (!dayOps.length && !deleteOps.length && !indexOps.length && !aiOp) parts.push('无变化');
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

  let lastUpdateStatus = '';

  function formatUpdateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '';
    const now = new Date();
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (d.toDateString() === now.toDateString()) return `今天 ${hm}`;
    return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${hm}`;
  }

  function updateStatusText(st) {
    if (!st) return '';
    if (st.status === 'idle') return '启动后每天自动检查一次';
    if (st.status === 'checking') return '正在检查更新…';
    if (st.status === 'available') return `发现新版本 v${st.latest?.version || ''}`;
    if (st.status === 'downloading') {
      const percent = st.progress ? st.progress.percent : -1;
      if (percent >= 0) return `正在下载更新 ${percent}%`;
      return '正在下载更新…';
    }
    if (st.status === 'installing') return st.message || '正在安装更新…';
    if (st.status === 'permission') return st.message || '请允许安装未知应用，授权后会自动继续';
    if (st.status === 'up-to-date') {
      const t = formatUpdateTime(st.lastCheckAt);
      return t ? `已是最新版本 · ${t} 检查` : '已是最新版本';
    }
    if (st.status === 'error') return `检查更新失败：${st.error || '请稍后重试'}`;
    if (st.status === 'unsupported') return st.message || '浏览器版刷新页面即可自动获取新版本';
    return '';
  }

  function renderUpdateUI() {
    const U = window.CFUpdate;
    if (!U) return;
    const st = U.getState();
    const statusEl = $('#updateStatus');
    if (statusEl) statusEl.textContent = updateStatusText(st);

    const checkBtn = $('#btnCheckUpdate');
    if (checkBtn) {
      const busy = ['checking', 'downloading', 'installing'].includes(st.status);
      checkBtn.disabled = busy;
      checkBtn.textContent = st.status === 'checking' ? '检查中…' : '检查更新';
    }

    const progressBox = $('#updateProgress');
    if (progressBox) {
      const show = st.status === 'downloading' || (st.status === 'installing' && !!st.progress);
      progressBox.hidden = !show;
      const percent = st.progress && st.progress.percent >= 0 ? st.progress.percent : -1;
      const indeterminate = show && percent < 0;
      progressBox.classList.toggle('indeterminate', indeterminate);
      const bar = $('#updateProgressBar');
      if (bar) bar.style.width = indeterminate ? '35%' : `${Math.max(0, Math.min(100, percent))}%`;
      const label = $('#updateProgressLabel');
      if (label) label.textContent = st.status === 'installing' ? (st.message || '下载完成，准备安装') : (st.message || '正在下载更新…');
      const pct = $('#updateProgressPct');
      if (pct) pct.textContent = percent >= 0 ? `${percent}%` : '';
    }

    const installBtn = $('#btnInstallUpdate');
    const showDetails = !!st.latest && ['available', 'downloading', 'permission', 'installing', 'error'].includes(st.status);
    const details = $('#updateDetails');
    if (details) {
      details.hidden = !showDetails;
      if (showDetails) {
        const lv = $('#updateLatestVersion');
        if (lv) lv.textContent = `v${st.latest.version}`;
        const notes = $('#updateNotes');
        if (notes) {
          const text = String(st.latest.notes || '').trim();
          notes.textContent = text;
          notes.hidden = !text;
        }
      }
    }
    if (installBtn) {
      const busy = ['checking', 'downloading', 'installing'].includes(st.status);
      installBtn.disabled = busy;
      installBtn.hidden = !showDetails;
      if (st.status === 'permission') installBtn.textContent = '继续安装';
      else if (st.status === 'downloading') installBtn.textContent = '正在下载…';
      else if (st.status === 'installing') installBtn.textContent = '正在安装…';
      else if (st.status === 'error') installBtn.textContent = '重试更新';
      else installBtn.textContent = st.latest ? `下载并安装 v${st.latest.version}` : '下载并安装';
    }

    const banner = $('#updateBanner');
    if (banner) {
      const visible = !!st.latest && !st.bannerDismissed
        && ['available', 'downloading', 'permission'].includes(st.status);
      banner.hidden = !visible;
      if (visible) {
        const title = $('#updateBannerTitle');
        if (title) title.textContent = `发现新版本 v${st.latest.version}`;
        const sub = $('#updateBannerSub');
        if (sub) {
          if (st.status === 'downloading') {
            const percent = st.progress ? st.progress.percent : -1;
            sub.textContent = percent >= 0 ? `正在下载 ${percent}%` : '正在下载更新…';
          } else if (st.status === 'permission') {
            sub.textContent = '请允许安装未知应用，授权后会自动继续';
          } else {
            sub.textContent = st.platform === 'desktop'
              ? '下载安装并重启，完成后自动使用新版本'
              : '下载并校验后调起系统安装器';
          }
        }
        const act = $('#updateBannerAction');
        if (act) {
          const downloading = st.status === 'downloading';
          act.disabled = downloading;
          if (downloading) {
            const percent = st.progress ? st.progress.percent : -1;
            act.textContent = percent >= 0 ? `${percent}%` : '下载中';
          } else {
            act.textContent = st.status === 'permission' ? '继续' : '更新';
          }
        }
      }
    }
    lastUpdateStatus = st.status;
  }

  function handleUpdateState(ev) {
    const st = (ev && ev.detail) || (window.CFUpdate ? window.CFUpdate.getState() : null);
    const prev = lastUpdateStatus;
    renderUpdateUI();
    if (!st || !st.interactive) return;
    if (st.status === 'error' && prev !== 'error') toast(st.error || '更新失败');
    else if (st.status === 'permission' && prev !== 'permission') toast(st.message || '请允许安装未知应用');
    else if (st.status === 'available' && prev === 'checking') toast(`发现新版本 v${st.latest?.version || ''}`);
    else if (st.status === 'up-to-date' && prev === 'checking') toast('已是最新版本');
    else if (st.status === 'unsupported' && prev !== 'unsupported') toast(st.message || '浏览器版刷新页面即可获取最新版本');
  }

  function bindUpdateUI() {
    if (!window.CFUpdate) return;
    window.addEventListener('aifit-update-change', handleUpdateState);
    $('#btnCheckUpdate')?.addEventListener('click', () => {
      window.CFUpdate.checkForUpdate({ manual: true });
    });
    $('#btnInstallUpdate')?.addEventListener('click', () => {
      window.CFUpdate.installUpdate();
    });
    $('#updateBannerAction')?.addEventListener('click', () => {
      window.CFUpdate.installUpdate();
    });
    $('#updateBannerClose')?.addEventListener('click', () => {
      window.CFUpdate.dismissBanner();
    });
    renderUpdateUI();
  }

  function renderAppVersion() {
    const meta = document.querySelector('meta[name="app-version"]');
    const version = meta ? String(meta.content || '').trim() : '';
    if (!version) return;
    const text = `v${version}`;
    ['#appVersionTop', '#aboutVersion'].forEach((sel) => {
      const el = $(sel);
      if (el) el.textContent = text;
    });
  }

  // ---------- 启动 ----------
  function init() {
    load();
    renderAppVersion();
    bindUpdateUI();
    expireStaleAdvice();
    applyTheme();
    bind();
    state.draft = emptyDraft(CF.todayISO());
    $('#entryDate').value = CF.todayISO();
    $('#exList').innerHTML = CF.EXERCISES.map((e) => `<option value="${e.n}"></option>`).join('');
    renderDraft();
    if (window.CFSync && !APK_MODE && location.protocol.startsWith('http')) window.CFSync.proxyBase = location.origin;
    if (syncReadable() && syncCfg().autoPull) {
      initialSyncSettled = false;
      setTimeout(() => doPull(true), 700);
    } else {
      initialSyncSettled = true;
    }
    switchTab('log');
    if (window.CFUpdate) setTimeout(() => window.CFUpdate.maybeAutoCheck(), 1200);
    window.addEventListener('resize', debounce(() => { if (state.tab === 'stats') renderStats(); }, 250));
    window.addEventListener('resize', syncCoachViewport);
    window.visualViewport?.addEventListener('resize', syncCoachViewport);
    window.visualViewport?.addEventListener('scroll', syncCoachViewport);
    document.addEventListener('focusin', handleViewportFocusIn);
    document.addEventListener('focusout', handleViewportFocusOut);
    if (window.matchMedia) {
      window.matchMedia('(max-width: 820px) and (pointer: coarse)')
        .addEventListener?.('change', syncCoachViewport);
    }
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