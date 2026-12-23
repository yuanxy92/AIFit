/* AIFit — 自动更新：统一检查 GitHub Release / Tauri updater / Android 原生安装桥 */
(function (root) {
  'use strict';

  const RELEASE_API = 'https://api.github.com/repos/yuanxy92/AIFit/releases/latest';
  const MIRROR_BASE = 'https://aifit.xiaoyunyuan.net/downloads';
  const STORAGE_KEY = 'aifit.update.v1';

  function normalizeVersion(value) {
    return String(value == null ? '' : value).trim().replace(/^v/i, '');
  }

  function parseVersion(value) {
    const clean = normalizeVersion(value);
    const m = clean.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
    if (!m) return null;
    return { parts: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] || '' };
  }

  function comparePrerelease(a, b) {
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    const ap = a.split('.');
    const bp = b.split('.');
    const len = Math.max(ap.length, bp.length);
    for (let i = 0; i < len; i += 1) {
      if (ap[i] === undefined) return -1;
      if (bp[i] === undefined) return 1;
      const an = /^\d+$/.test(ap[i]) ? Number(ap[i]) : null;
      const bn = /^\d+$/.test(bp[i]) ? Number(bp[i]) : null;
      if (an !== null && bn !== null) {
        if (an !== bn) return an > bn ? 1 : -1;
      } else if (an !== null) {
        return -1;
      } else if (bn !== null) {
        return 1;
      } else if (ap[i] !== bp[i]) {
        return ap[i] > bp[i] ? 1 : -1;
      }
    }
    return 0;
  }

  function compareVersions(a, b) {
    const pa = parseVersion(a);
    const pb = parseVersion(b);
    if (!pa && !pb) return 0;
    if (!pa) return -1;
    if (!pb) return 1;
    for (let i = 0; i < 3; i += 1) {
      if (pa.parts[i] !== pb.parts[i]) return pa.parts[i] > pb.parts[i] ? 1 : -1;
    }
    return comparePrerelease(pa.pre, pb.pre);
  }

  function isNewerVersion(latest, current) {
    if (!parseVersion(latest) || !parseVersion(current)) return false;
    return compareVersions(latest, current) > 0;
  }

  function normalizeSha256(value) {
    let s = String(value == null ? '' : value).trim().toLowerCase();
    if (s.startsWith('sha256:')) s = s.slice(7);
    return /^[0-9a-f]{64}$/.test(s) ? s : '';
  }

  function mirrorAssetUrl(name) {
    const clean = String(name || '').trim();
    if (!/^AIFit-[0-9A-Za-z._-]+-(?:android\.apk|mac-arm64\.(?:dmg|app\.tar\.gz))$/.test(clean)) return '';
    return `${MIRROR_BASE}/${clean}`;
  }

  function extractAndroidUpdate(release) {
    if (!release || typeof release !== 'object') return null;
    const version = normalizeVersion(release.tag_name || release.name || '');
    if (!parseVersion(version)) return null;
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const apk = assets.find((a) => /^AIFit-.*-android\.apk$/i.test(String((a && a.name) || '')))
      || assets.find((a) => /\.apk$/i.test(String((a && a.name) || '')) && /android/i.test(String((a && a.name) || '')));
    if (!apk) return null;
    const name = String(apk.name || '');
    return {
      version,
      notes: String(release.body || '').trim(),
      date: String(release.published_at || ''),
      url: String(apk.browser_download_url || ''),
      mirrorUrl: mirrorAssetUrl(name),
      sha256: normalizeSha256(apk.digest),
      size: Number(apk.size) || 0,
      name,
    };
  }

  function readCurrentVersion() {
    try {
      const meta = typeof document !== 'undefined' && document.querySelector
        ? document.querySelector('meta[name="app-version"]')
        : null;
      if (meta && meta.content) return normalizeVersion(meta.content);
    } catch (_) { /* ignore */ }
    try {
      if (root.AIFitUpdater && typeof root.AIFitUpdater.getAppVersion === 'function') {
        const v = normalizeVersion(root.AIFitUpdater.getAppVersion());
        if (v) return v;
      }
    } catch (_) { /* ignore */ }
    return '';
  }

  function detectPlatform() {
    if (root.AIFitUpdater && typeof root.AIFitUpdater.getAppVersion === 'function') return 'android';
    if (root.__TAURI__ && root.__TAURI__.core && typeof root.__TAURI__.core.invoke === 'function') return 'desktop';
    return 'web';
  }

  function readStore() {
    try {
      if (!root.localStorage) return {};
      const data = JSON.parse(root.localStorage.getItem(STORAGE_KEY) || '{}');
      return data && typeof data === 'object' ? data : {};
    } catch (_) {
      return {};
    }
  }

  function writeStore(data) {
    try {
      if (root.localStorage) root.localStorage.setItem(STORAGE_KEY, JSON.stringify(data || {}));
    } catch (_) { /* ignore */ }
  }

  function localDateKey(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (!Number.isFinite(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function friendlyError(err) {
    const raw = String((err && err.message) || err || '').trim();
    if (!raw) return '更新失败，请稍后重试';
    if (/Failed to fetch|NetworkError|Load failed|error sending request|timed out|timeout|network|dns|超时|网络连接|检查网络/i.test(raw)) {
      return raw.includes('超时') ? raw : '网络连接失败，请检查网络后重试';
    }
    return raw;
  }

  const state = {
    platform: detectPlatform(),
    currentVersion: readCurrentVersion(),
    status: 'idle',
    latest: null,
    error: '',
    message: '',
    progress: null,
    lastCheckAt: readStore().lastCheckAt || '',
    bannerDismissed: false,
    interactive: false,
  };

  function cloneState() {
    return {
      ...state,
      latest: state.latest ? { ...state.latest } : null,
      progress: state.progress ? { ...state.progress } : null,
    };
  }

  function emit() {
    if (!root.dispatchEvent || typeof root.CustomEvent !== 'function') return;
    try {
      root.dispatchEvent(new root.CustomEvent('aifit-update-change', { detail: cloneState() }));
    } catch (_) { /* ignore */ }
  }

  function setState(patch) {
    const prevVersion = state.latest && state.latest.version;
    Object.assign(state, patch || {});
    if (state.latest && state.latest.version !== prevVersion) {
      state.bannerDismissed = false;
    }
    emit();
  }

  function fetchWithTimeout(url, options, timeoutMs) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => { try { controller && controller.abort(); } catch (_) { /* ignore */ } }, timeoutMs || 12000);
    return root.fetch(url, controller ? { ...options, signal: controller.signal } : options)
      .catch((err) => {
        if (err && err.name === 'AbortError') throw new Error('检查更新超时，请检查网络后重试');
        throw err;
      })
      .finally(() => clearTimeout(timer));
  }

  function checkAndroidNative() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        if (root.__aifitUpdateNativeCheck === onResult) {
          try { delete root.__aifitUpdateNativeCheck; } catch (_) { root.__aifitUpdateNativeCheck = null; }
        }
      };
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        cleanup();
        fn(value);
      };
      const onResult = (raw) => {
        try {
          const data = JSON.parse(String(raw || 'null'));
          if (!data) return finish(reject, new Error('检查更新失败，请稍后重试'));
          if (data.error) return finish(reject, new Error(String(data.error)));
          finish(resolve, data);
        } catch (err) {
          finish(reject, err);
        }
      };
      const timer = setTimeout(() => finish(reject, new Error('检查更新超时，请检查网络后重试')), 20000);
      root.__aifitUpdateNativeCheck = onResult;
      try {
        root.AIFitUpdater.startCheckLatestRelease();
      } catch (err) {
        finish(reject, err);
      }
    });
  }

  async function checkAndroid() {
    let data = null;
    if (root.AIFitUpdater && typeof root.AIFitUpdater.startCheckLatestRelease === 'function') {
      // 稍等一帧，让“检查中…”先渲染出来；原生线程负责带超时的双源请求。
      await new Promise((resolve) => setTimeout(resolve, 30));
      data = await checkAndroidNative();
    } else {
      const res = await fetchWithTimeout(RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      }, 12000);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`检查更新失败（HTTP ${res.status}）`);
      data = await res.json();
    }
    if (!data) throw new Error('检查更新失败，请稍后重试');
    const version = normalizeVersion(data.tag_name || '');
    const info = extractAndroidUpdate(data);
    if (!info) {
      if (isNewerVersion(version, state.currentVersion)) {
        throw new Error('最新 Release 暂未提供 Android 安装包');
      }
      return null;
    }
    if (!info.sha256 && isNewerVersion(info.version, state.currentVersion)) {
      throw new Error('Release 缺少 APK 的 SHA-256 校验信息');
    }
    return info;
  }

  async function checkDesktop() {
    const invoke = root.__TAURI__.core.invoke;
    const res = await invoke('desktop_check_update');
    if (!res) return null;
    const version = normalizeVersion(res.version || '');
    if (!parseVersion(version)) return null;
    return {
      version,
      notes: String(res.notes || '').trim(),
      date: String(res.date || ''),
      currentVersion: normalizeVersion(res.currentVersion || state.currentVersion),
    };
  }

  function checkForUpdate(options) {
    const opts = options || {};
    const manual = !!opts.manual;

    if (state.status === 'checking' || state.status === 'downloading' || state.status === 'installing') {
      return Promise.resolve(cloneState());
    }
    if (state.platform === 'web') {
      setState({
        status: 'unsupported',
        error: '',
        message: '浏览器版刷新页面即可自动获取新版本，不需要手动安装。',
        interactive: manual,
      });
      return Promise.resolve(cloneState());
    }

    setState({ status: 'checking', error: '', message: '', progress: null, interactive: manual });
    const task = (async () => {
      try {
        const info = state.platform === 'android' ? await checkAndroid() : await checkDesktop();
        const now = new Date().toISOString();
        const store = readStore();
        store.lastCheckAt = now;
        writeStore(store);
        if (info && isNewerVersion(info.version, state.currentVersion)) {
          setState({
            status: 'available',
            latest: info,
            lastCheckAt: now,
            error: '',
            message: '',
            progress: null,
          });
        } else {
          setState({
            status: 'up-to-date',
            latest: null,
            lastCheckAt: now,
            error: '',
            message: '',
            progress: null,
          });
        }
      } catch (err) {
        setState({
          status: 'error',
          error: friendlyError(err),
          lastCheckAt: readStore().lastCheckAt || state.lastCheckAt,
          progress: null,
        });
      }
      return cloneState();
    })();
    return task;
  }

  function maybeAutoCheck() {
    if (state.platform === 'web') return Promise.resolve(cloneState());
    const last = readStore().lastCheckAt || state.lastCheckAt;
    if (last && localDateKey(last) === localDateKey(new Date())) {
      state.lastCheckAt = last;
      emit();
      return Promise.resolve(cloneState());
    }
    return checkForUpdate({ silent: true });
  }

  function handleNativeEvent(ev) {
    if (!ev || !ev.type) return;
    if (ev.type === 'start') {
      setState({
        status: 'downloading',
        error: '',
        message: '',
        progress: { percent: 0, received: 0, total: -1 },
      });
      return;
    }
    if (ev.type === 'progress') {
      const total = Number(ev.total) > 0 ? Number(ev.total) : -1;
      const received = Number(ev.received) || 0;
      let percent = Number(ev.percent);
      if (!Number.isFinite(percent) || percent < 0) {
        percent = total > 0 ? Math.min(100, Math.round(received * 100 / total)) : -1;
      }
      setState({
        status: 'downloading',
        error: '',
        progress: { percent: Math.max(0, Math.min(100, percent)), received, total },
      });
      return;
    }
    if (ev.type === 'downloaded') {
      setState({
        status: 'installing',
        error: '',
        message: ev.message || '下载完成，准备安装',
        progress: {
          percent: 100,
          received: Number(ev.received) || 0,
          total: Number(ev.total) > 0 ? Number(ev.total) : -1,
        },
      });
      return;
    }
    if (ev.type === 'permission_required') {
      setState({
        status: 'permission',
        error: '',
        message: ev.message || '请允许 AIFit 安装未知应用，授权后会自动继续',
      });
      return;
    }
    if (ev.type === 'installer_started') {
      setState({
        status: 'installing',
        error: '',
        message: ev.message || '已打开系统安装器，请确认安装',
      });
      return;
    }
    if (ev.type === 'install_cancelled') {
      setState({
        status: 'available',
        error: '',
        message: ev.message || '未完成安装，可重新点击“更新”继续',
        progress: null,
      });
      return;
    }
    if (ev.type === 'error') {
      setState({
        status: 'error',
        error: ev.message || '更新失败，请稍后重试',
        progress: null,
      });
    }
  }

  async function installUpdate() {
    if (state.status === 'downloading' || state.status === 'installing' || state.status === 'checking') {
      return cloneState();
    }
    if (state.platform === 'web') {
      setState({
        status: 'unsupported',
        error: '',
        message: '浏览器版刷新页面即可自动获取新版本，不需要手动安装。',
        interactive: true,
      });
      return cloneState();
    }
    if (!state.latest) {
      await checkForUpdate({ manual: true });
      if (state.status !== 'available' || !state.latest) return cloneState();
    }
    setState({ interactive: true, error: '' });

    if (state.platform === 'android') {
      const latest = state.latest;
      if (!latest || !latest.url || !latest.sha256) {
        setState({ status: 'error', error: '更新包信息不完整，请重新检查更新', progress: null });
        return cloneState();
      }
      try {
        const pendingVersion = root.AIFitUpdater.getPendingVersion
          ? String(root.AIFitUpdater.getPendingVersion() || '')
          : '';
        if (root.AIFitUpdater.hasPendingUpdate && root.AIFitUpdater.hasPendingUpdate()
          && (!pendingVersion || pendingVersion === latest.version)) {
          setState({ status: 'installing', error: '', message: '已打开系统安装器，请确认安装', progress: null });
          root.AIFitUpdater.installPending();
          return cloneState();
        }
      } catch (_) { /* fall through to redownload */ }
      try {
        setState({
          status: 'downloading',
          message: '',
          progress: { percent: 0, received: 0, total: latest.size || -1 },
        });
        const githubUrl = latest.url || '';
        const mirrorUrl = latest.mirrorUrl || mirrorAssetUrl(latest.name || '');
        root.AIFitUpdater.downloadAndInstall(mirrorUrl || githubUrl, githubUrl, latest.sha256, latest.version);
      } catch (err) {
        setState({ status: 'error', error: friendlyError(err), progress: null });
      }
      return cloneState();
    }

    if (state.platform === 'desktop') {
      setState({
        status: 'downloading',
        message: '正在下载并安装，完成后会自动重启',
        progress: null,
      });
      try {
        await root.__TAURI__.core.invoke('desktop_install_update');
        setState({ status: 'installing', message: '安装完成，正在重启…' });
      } catch (err) {
        setState({ status: 'error', error: friendlyError(err), progress: null });
      }
      return cloneState();
    }
    return cloneState();
  }

  function dismissBanner() {
    setState({ bannerDismissed: true });
  }

  const api = {
    getState: cloneState,
    checkForUpdate,
    maybeAutoCheck,
    installUpdate,
    dismissBanner,
    handleNativeEvent,
    // 以下为纯函数，供测试与页面复用
    normalizeVersion,
    parseVersion,
    compareVersions,
    isNewerVersion,
    normalizeSha256,
    mirrorAssetUrl,
    extractAndroidUpdate,
    localDateKey,
  };

  if (typeof root !== 'undefined') {
    root.CFUpdate = api;
    if (typeof root.addEventListener === 'function') {
      root.__aifitUpdateEvent = handleNativeEvent;
    }
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      normalizeVersion,
      parseVersion,
      compareVersions,
      isNewerVersion,
      normalizeSha256,
      mirrorAssetUrl,
      extractAndroidUpdate,
      localDateKey,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);