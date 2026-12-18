/* GitHub 同步：把训练数据以 JSON 文件形式提交到仓库，多设备靠 git 对齐 */
(function (global) {
  'use strict';

  const Sync = { proxyBase: '' };
  const API_ROOT = 'https://api.github.com';

  /* ---------- base64（UTF-8 安全） ---------- */
  function b64encode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function b64decode(b64) {
    const bin = atob(String(b64 || '').replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  async function mapPool(items, limit, worker) {
    let cursor = 0;
    const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        await worker(items[index], index);
      }
    });
    await Promise.all(runners);
  }

  function base64ToBytes(b64) {
    const bin = atob(String(b64 || '').replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function cfgOf(c) {
    return {
      owner: String((c && c.owner) || '').trim(),
      repo: String((c && c.repo) || '').trim(),
      branch: String((c && c.branch) || 'main').trim() || 'main',
      path: String((c && c.path) || '').trim().replace(/^\/+/, ''),
      token: String((c && c.token) || '').trim(),
      useProxy: !c || c.useProxy !== false,
    };
  }

  Sync.isConfigured = function (c) {
    const k = cfgOf(c);
    return !!(k.owner && k.repo && k.path);
  };

  /* ---------- 请求 ---------- */
  async function call(cfg, method, apiPath, body) {
    const k = cfgOf(cfg);
    const headers = { Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };
    if (k.token) headers.Authorization = `Bearer ${k.token}`;

    let res;
    if (k.useProxy && Sync.proxyBase) {
      res = await fetch(`${Sync.proxyBase}/gh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(k.token ? { Authorization: `Bearer ${k.token}` } : {}) },
        body: JSON.stringify({ method, path: apiPath, body }),
      });
    } else {
      res = await fetch(API_ROOT + apiPath, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    }

    const raw = await res.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch (e) { data = { raw }; }
    if (!res.ok) {
      const msg = (data && (data.message || (data.error && data.error.message))) || raw.slice(0, 200);
      const err = new Error(`GitHub ${res.status}：${msg}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return { status: res.status, data };
  }

  Sync.test = async function (cfg) {
    const k = cfgOf(cfg);
    if (!k.owner || !k.repo) throw new Error('先填仓库 owner 和 repo');
    const { data } = await call(cfg, 'GET', `/repos/${k.owner}/${k.repo}`);
    return {
      fullName: data.full_name,
      private: !!data.private,
      defaultBranch: data.default_branch,
      canPush: !!(data.permissions && data.permissions.push),
    };
  };

  /* ---------- 读 ---------- */
  Sync.getFile = async function (cfg) {
    const k = cfgOf(cfg);
    try {
      const { data } = await call(cfg, 'GET', `/repos/${k.owner}/${k.repo}/contents/${encodeURI(k.path)}?ref=${encodeURIComponent(k.branch)}`);
      const text = data.content ? b64decode(data.content) : '';
      return { sha: data.sha || null, text, data: safeParse(text) };
    } catch (e) {
      if (e.status === 404) return { sha: null, text: '', data: null };
      throw e;
    }
  };

  /* ---------- 写 ---------- */
  Sync.putFile = async function (cfg, text, sha, message) {
    const k = cfgOf(cfg);
    const body = {
      message: message || 'chore(training): 同步训练数据',
      content: b64encode(text),
      branch: k.branch,
    };
    if (sha) body.sha = sha;
    const { data } = await call(cfg, 'PUT', `/repos/${k.owner}/${k.repo}/contents/${encodeURI(k.path)}`, body);
    return { sha: (data.content && data.content.sha) || null, commit: (data.commit && data.commit.sha) || null };
  };

  /* ---------- 数据包 ---------- */
  function safeParse(text) {
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { return null; }
  }

  Sync.pack = function (entries, tombstones) {
    return {
      app: 'crossfit-training',
      version: 1,
      updatedAt: new Date().toISOString(),
      entries: entries || [],
      tombstones: tombstones || {},
    };
  };

  function normalizePack(raw) {
    if (!raw) return { entries: [], tombstones: {} };
    if (Array.isArray(raw)) return { entries: raw, tombstones: {} };
    return { entries: raw.entries || [], tombstones: raw.tombstones || {} };
  }

  const stamp = (e) => {
    const t = Date.parse((e && e.editedAt) || '') || 0;
    return t;
  };

  function unionById(a, b) {
    const out = [];
    const seen = new Set();
    [...(a || []), ...(b || [])].forEach((x) => {
      const key = x && (x.id || x.name);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(x);
    });
    return out;
  }

  /* 本地与远端按日期合并：editedAt 新的赢，同一版则合并图片与备注 */
  Sync.merge = function (localPack, remotePack) {
    const L = normalizePack(localPack);
    const R = normalizePack(remotePack);
    const map = new Map();

    const put = (e) => {
      if (!e || !e.date) return;
      const cur = map.get(e.date);
      if (!cur) { map.set(e.date, e); return; }
      const a = stamp(e);
      const b = stamp(cur);
      if (a > b) { map.set(e.date, e); return; }
      if (a === b) {
        const aiProcessedAt = [cur.aiProcessedAt, e.aiProcessedAt].filter(Boolean).sort().pop() || '';
        map.set(e.date, {
          ...cur,
          images: unionById(cur.images, e.images),
          notes: [...new Set([...(cur.notes || []), ...(e.notes || [])])].slice(0, 12),
          rawTexts: [...new Set([...(cur.rawTexts || []), ...(e.rawTexts || [])])].slice(-12),
          aiProcessedAt,
          aiPending: !aiProcessedAt && (!!cur.aiPending || !!e.aiPending),
          cardioEnrichVersion: Math.max(
            Number(cur.cardioEnrichVersion || 0),
            Number(e.cardioEnrichVersion || 0),
          ),
        });
      }
    };

    R.entries.forEach(put);
    L.entries.forEach(put);

    const tombstones = { ...R.tombstones };
    Object.entries(L.tombstones || {}).forEach(([date, at]) => {
      if (!tombstones[date] || String(at) > String(tombstones[date])) tombstones[date] = at;
    });
    Object.entries(tombstones).forEach(([date, at]) => {
      const e = map.get(date);
      const dead = Date.parse(at) || 0;
      if (e && stamp(e) <= dead) map.delete(date);
    });

    const entries = [...map.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
    return { entries, tombstones };
  };

  function stable(v) {
    if (Array.isArray(v)) return v.map(stable);
    if (v && typeof v === 'object') {
      const out = {};
      Object.keys(v).sort().forEach((k) => { if (v[k] !== undefined) out[k] = stable(v[k]); });
      return out;
    }
    return v;
  }

  const canon = (v) => JSON.stringify(stable(v));

  Sync.diff = function (localEntries, mergedEntries) {
    const localDates = new Set((localEntries || []).map((e) => e.date));
    const mergedDates = new Set((mergedEntries || []).map((e) => e.date));
    let added = 0;
    let changed = 0;
    (mergedEntries || []).forEach((e) => {
      if (!localDates.has(e.date)) added += 1;
      else {
        const old = localEntries.find((x) => x.date === e.date);
        if (canon(old) !== canon(e)) changed += 1;
      }
    });
    let removed = 0;
    localDates.forEach((d) => { if (!mergedDates.has(d)) removed += 1; });
    return { added, changed, removed };
  };

  /* ---------- 按天文件同步（data/workouts/YYYY/MM/YYYY-MM-DD.json） ---------- */
  Sync.dayBase = function (c) {
    return String((c && c.path) || 'data/workouts').trim().replace(/^\/+|\/+$/g, '') || 'data/workouts';
  };

  function repoPath(cfg, path) {
    const k = cfgOf(cfg);
    return `/repos/${k.owner}/${k.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(k.branch)}`;
  }

  function branchApiPath(branch) {
    return String(branch || 'main').split('/').map(encodeURIComponent).join('/');
  }

  function refApiPath(branch) {
    return `git/refs/heads/${branchApiPath(branch)}`;
  }

  /* 一次拿到整棵 Git tree，按天文件和索引文件共用，避免重复请求 */
  Sync.tree = async function (cfg) {
    const k = cfgOf(cfg);
    try {
      const { data } = await call(cfg, 'GET', `/repos/${k.owner}/${k.repo}/git/trees/${encodeURIComponent(k.branch)}?recursive=1`);
      return data.tree || [];
    } catch (e) {
      if (e.status === 404 || e.status === 409) return [];
      throw e;
    }
  };

  Sync.dayMap = function (tree, base) {
    const root = Sync.dayBase({ path: base });
    const out = {};
    (tree || []).forEach((n) => {
      if (n.type !== 'blob') return;
      if (!n.path.startsWith(`${root}/`)) return;
      if (!/\/(\d{4})\/(\d{2})\/\d{4}-\d{2}-\d{2}\.json$/.test(n.path)) return;
      out[n.path] = n.sha;
    });
    return out;
  };

  /* 一次拿到仓库里所有按天文件的 sha，避免逐文件探测 */
  Sync.dayList = async function (cfg) {
    const base = Sync.dayBase(cfg);
    return Sync.dayMap(await Sync.tree(cfg), base);
  };

  Sync.branchHead = async function (cfg) {
    const k = cfgOf(cfg);
    try {
      const { data } = await call(cfg, 'GET', `/repos/${k.owner}/${k.repo}/branches/${branchApiPath(k.branch)}`);
      const commitSha = data && data.commit && (data.commit.id || data.commit.sha);
      const treeSha = data && data.commit && data.commit.commit && data.commit.commit.tree && data.commit.commit.tree.sha;
      if (!commitSha || !treeSha) return null;
      return { commitSha, treeSha };
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  };

  Sync.dayGet = async function (cfg, path) {
    try {
      const { data } = await call(cfg, 'GET', repoPath(cfg, path));
      return { sha: data.sha, text: data.content ? b64decode(data.content) : '' };
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  };

  function normalizeBlobRef(ref) {
    if (typeof ref === 'string') return { path: ref, sha: null };
    if (ref && ref.path) return { path: ref.path, sha: ref.sha || null };
    return null;
  }

  /* 批量读取小 JSON：GraphQL 一次取多个 Blob；失败时回退到有限并发 REST。 */
  Sync.dayGetMany = async function (cfg, refs, options = {}) {
    const k = cfgOf(cfg);
    const items = (refs || []).map(normalizeBlobRef).filter(Boolean);
    const result = new Array(items.length).fill(null);
    if (!items.length) return result;

    const chunkSize = Math.max(1, options.chunkSize || 20);
    const concurrency = Math.max(1, options.concurrency || 6);
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (onProgress) onProgress(settled, items.length);
    };

    const fetchRestIndexes = async (indexes) => {
      await mapPool(indexes, concurrency, async (index) => {
        result[index] = await Sync.dayGet(cfg, items[index].path);
        markSettled();
      });
    };

    const missing = [];
    let graphqlAvailable = true;

    for (let start = 0; start < items.length && graphqlAvailable; start += chunkSize) {
      const chunkIndexes = [];
      for (let i = start; i < Math.min(start + chunkSize, items.length); i += 1) chunkIndexes.push(i);

      const selection = chunkIndexes.map((itemIndex, offset) => {
        const item = items[itemIndex];
        const expression = item.sha || `${k.branch}:${item.path}`;
        return `f${offset}: object(expression:${JSON.stringify(expression)}) { oid ... on Blob { text } }`;
      }).join('\n');
      const query = `query($owner:String!,$repo:String!) {
        repository(owner:$owner,name:$repo) { ${selection} }
      }`;

      try {
        const { data } = await call(cfg, 'POST', '/graphql', {
          query,
          variables: { owner: k.owner, repo: k.repo },
        });
        if (!data || data.errors || !data.data || !data.data.repository) {
          throw new Error((data && data.errors && data.errors[0] && data.errors[0].message) || 'GraphQL 批量读取失败');
        }

        chunkIndexes.forEach((itemIndex, offset) => {
          const blob = data.data.repository[`f${offset}`];
          if (blob && typeof blob.text === 'string') {
            result[itemIndex] = { sha: blob.oid || items[itemIndex].sha || null, text: blob.text };
            markSettled();
          } else {
            missing.push(itemIndex);
          }
        });
      } catch (e) {
        graphqlAvailable = false;
        const pending = [];
        for (let i = 0; i < items.length; i += 1) {
          if (result[i] === null) pending.push(i);
        }
        missing.length = 0;
        await fetchRestIndexes(pending);
      }
    }

    if (graphqlAvailable && missing.length) await fetchRestIndexes(missing);
    return result;
  };

  Sync.dayPut = async function (cfg, path, text, sha, message) {
    const k = cfgOf(cfg);
    const body = { message: message || `chore(training): ${path}`, content: b64encode(text), branch: k.branch };
    if (sha) body.sha = sha;
    const { data } = await call(cfg, 'PUT', `/repos/${k.owner}/${k.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`, body);
    return { sha: (data.content && data.content.sha) || null, commit: (data.commit && data.commit.sha) || null };
  };

  Sync.dayDelete = async function (cfg, path, sha, message) {
    const k = cfgOf(cfg);
    await call(cfg, 'DELETE', `/repos/${k.owner}/${k.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`, {
      message: message || `chore(training): 删除 ${path}`,
      sha,
      branch: k.branch,
    });
  };

  /* 索引文件这类没有本地 sha 记录的文件：先查 sha 再写 */
  Sync.dayPutFresh = async function (cfg, path, text, message) {
    const cur = await Sync.dayGet(cfg, path);
    return Sync.dayPut(cfg, path, text, cur && cur.sha, message);
  };

  /* ---------- Git Data：把多个文件合并成一个 commit ---------- */
  Sync.blobCreate = async function (cfg, contentBase64) {
    const k = cfgOf(cfg);
    const { data } = await call(cfg, 'POST', `/repos/${k.owner}/${k.repo}/git/blobs`, {
      content: contentBase64,
      encoding: 'base64',
    });
    return { sha: data.sha };
  };

  Sync.treeCreate = async function (cfg, baseTreeSha, entries) {
    const k = cfgOf(cfg);
    const body = { tree: entries };
    if (baseTreeSha) body.base_tree = baseTreeSha;
    const { data } = await call(cfg, 'POST', `/repos/${k.owner}/${k.repo}/git/trees`, body);
    return { sha: data.sha, entries: data.tree || [] };
  };

  Sync.commitCreate = async function (cfg, message, treeSha, parentShas) {
    const k = cfgOf(cfg);
    const { data } = await call(cfg, 'POST', `/repos/${k.owner}/${k.repo}/git/commits`, {
      message,
      tree: treeSha,
      parents: parentShas || [],
    });
    return { sha: data.sha };
  };

  Sync.refCreate = async function (cfg, commitSha) {
    const k = cfgOf(cfg);
    const { data } = await call(cfg, 'POST', `/repos/${k.owner}/${k.repo}/git/refs`, {
      ref: `refs/heads/${k.branch}`,
      sha: commitSha,
    });
    return { sha: data.object && data.object.sha };
  };

  Sync.refUpdate = async function (cfg, commitSha) {
    const k = cfgOf(cfg);
    try {
      const { data } = await call(cfg, 'PATCH', `/repos/${k.owner}/${k.repo}/${refApiPath(k.branch)}`, {
        sha: commitSha,
        force: false,
      });
      return { sha: data.object && data.object.sha };
    } catch (e) {
      if ([409, 422].includes(e.status)) e.conflict = true;
      throw e;
    }
  };

  /* entries: {path, content?|sha?|null, mode?, type?}；sha=null 表示删除文件。 */
  Sync.commitTree = async function (cfg, options) {
    const k = cfgOf(cfg);
    const entries = (options.entries || []).map((item) => {
      const entry = {
        path: item.path,
        mode: item.mode || '100644',
        type: item.type || 'blob',
      };
      if (item.content !== undefined) entry.content = item.content;
      else if (item.sha === null) entry.sha = null;
      else entry.sha = item.sha;
      return entry;
    });
    if (!entries.length) return { skipped: true, commitSha: null, treeSha: null };

    const tree = await Sync.treeCreate(cfg, options.baseTreeSha, entries);
    const commit = await Sync.commitCreate(
      cfg,
      options.message || 'chore(training): 批量同步训练记录',
      tree.sha,
      options.parentSha ? [options.parentSha] : []
    );
    if (options.parentSha) await Sync.refUpdate(cfg, commit.sha);
    else await Sync.refCreate(cfg, commit.sha);
    const blobShas = {};
    (tree.entries || []).forEach((entry) => {
      if (entry && entry.path && entry.sha) blobShas[entry.path] = entry.sha;
    });
    return { skipped: false, commitSha: commit.sha, treeSha: tree.sha, blobShas };
  };

  /* ---------- 截图二进制 ---------- */
  Sync.imagePath = function (base, date, fileKey, ext) {
    const ym = String(date || '').match(/^(\d{4})-(\d{2})/);
    const y = ym ? ym[1] : 'unknown';
    const m = ym ? ym[2] : 'unknown';
    const safeKey = String(fileKey || `img-${Date.now()}`).replace(/[^a-zA-Z0-9_.-]/g, '_');
    let safeExt = String(ext || 'jpg').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'jpg';
    if (safeExt === 'jpeg') safeExt = 'jpg';
    return `${Sync.dayBase({ path: base })}/images/${y}/${m}/${safeKey}.${safeExt}`;
  };

  function encodeRepoPath(path) {
    return String(path || '').split('/').map(encodeURIComponent).join('/');
  }

  Sync.imageGet = async function (cfg, path) {
    const k = cfgOf(cfg);
    const apiPath = `/repos/${k.owner}/${k.repo}/contents/${encodeRepoPath(path)}?ref=${encodeURIComponent(k.branch)}`;
    const { data } = await call(cfg, 'GET', apiPath);

    let bytes = null;
    let sha = data.sha || null;
    let size = data.size || 0;
    const contentType = data.content_type || 'image/jpeg';

    if (data.content) {
      bytes = base64ToBytes(data.content);
    } else if (sha) {
      // Contents API 对超过 1 MiB 的文件只返回元数据；Git Blobs API 可返回更大的 base64 内容。
      const blobResult = await call(
        cfg,
        'GET',
        `/repos/${k.owner}/${k.repo}/git/blobs/${encodeURIComponent(sha)}`
      );
      const blobData = blobResult.data || {};
      if (!blobData.content) throw new Error('截图内容为空');
      bytes = base64ToBytes(blobData.content);
      sha = blobData.sha || sha;
      size = blobData.size || size || bytes.length;
    } else if (data.download_url) {
      const headers = {};
      if (k.token && (!k.useProxy || !Sync.proxyBase)) {
        headers.Authorization = `Bearer ${k.token}`;
      }
      const res = await fetch(data.download_url, { headers });
      if (!res.ok) throw new Error(`截图下载失败（HTTP ${res.status}）`);
      bytes = new Uint8Array(await res.arrayBuffer());
      size = bytes.length;
    } else {
      throw new Error('截图内容为空');
    }

    if (!bytes || !bytes.length) throw new Error('截图内容为空');
    return {
      blob: new Blob([bytes], { type: contentType }),
      sha,
      size: size || bytes.length,
    };
  };

  Sync.imagePut = async function (cfg, path, contentBase64, sha, message) {
    const k = cfgOf(cfg);
    const body = {
      message: message || `同步截图 ${path}`,
      content: contentBase64,
      branch: k.branch,
    };
    if (sha) body.sha = sha;
    const { data } = await call(cfg, 'PUT', `/repos/${k.owner}/${k.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`, body);
    return { sha: (data.content && data.content.sha) || null, commit: (data.commit && data.commit.sha) || null };
  };

  Sync.bytesToBase64 = bytesToBase64;
  Sync.b64 = { encode: b64encode, decode: b64decode };
  global.CFSync = Sync;
})(typeof window !== 'undefined' ? window : globalThis);