'use strict';
/**
 * bilibili-draft-box —— B 站创作中心「草稿箱」批量工具（2026-12-28 实测固化）
 *
 * 不能直接用 node 跑：必须在 omni_device_use 的 Node REPL 里 require，
 * 因为需要「已登录 member.bilibili.com 的内置浏览器 tab」来调需要 Cookie 的页面接口
 * （preupload / cover/up / draft/*），而 upos 分片上传用 REPL 自带的 fetch。
 *
 * 用法（在 omni_device_use 里）:
 *   tool = require('<skill 目录>/scripts/bili_draft.js');
 *   res  = await tool.process(dtab, '/path/to/manifest.json');   // dtab = await gcu.getTab('<id>', {browserId:'bib'})
 *
 * manifest.json:
 * {
 *   "tid": 164,
 *   "items": [
 *     { "video": "/abs/out.mp4", "title": "...", "desc": "...",
 *       "tags": "卧推,平板卧推,力量训练,健身,训练记录",
 *       "cover169": "/abs/xxx_cover_16x9.jpg", "cover43": "/abs/xxx_cover_4x3.jpg" }
 *   ]
 * }
 *
 * 每条：preupload(页面) → upos 分片 PUT(REPL fetch) → 传 16:9/4:3 封面 → draft/add
 *      → 按 cid 找到 draftId → 补 creation_statement/copyright/no_reprint/human_type2（draft/update）
 *      → draft/view 复核。
 * 若草稿箱里已有同 cid 或同标题的草稿 → 跳过（重复运行幂等）；opts.force=true 可强制新建。
 * 结果写到 <manifest>.result.json。只建草稿，不点投稿。
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_TID = 164; // 运动 → 健身
const REPO_ROOT = (typeof process !== 'undefined' && process.env && process.env.AIFIT_REPO_ROOT) || (typeof process !== 'undefined' && process.cwd ? process.cwd() : '.');

async function _eval(tab, src) {
  return await tab.evaluate(src);
}

/** 草稿箱列表（服务端）: [{id, cid, title, cover, cover43}] */
async function listDrafts(tab) {
  return await _eval(tab,
    "var _x=new XMLHttpRequest();_x.open('GET','/x/vupre/web/draft/list',false);_x.send();" +
    "var _t=_x.responseText||'';try{var _j=JSON.parse(_t);return (_j.data||[]).map(function(d){return {id:d.id,cid:d.cid,title:d.title,cover:d.cover||'',cover43:d.cover43||''};});}catch(e){return {error:_t.slice(0,200)};}");
}

/** 草稿详情（服务端）: {code, data} */
async function viewDraft(tab, id) {
  return await _eval(tab,
    "var _x=new XMLHttpRequest();_x.open('GET','/x/vupre/web/draft/view?id='+" + Number(id) + ",false);_x.send();" +
    "var _t=_x.responseText||'';try{return JSON.parse(_t);}catch(e){return {code:-1,raw:_t.slice(0,200)};}");
}

/** 页面上下文 preupload → {OK, biz_id(=cid), upos_uri, endpoint, auth, chunk_size} */
async function preupload(tab, buf, fileName) {
  const src =
    "var _x=new XMLHttpRequest();_x.open('GET','/preupload?name='+encodeURIComponent(" + JSON.stringify(fileName) + ")+" +
    "'&r=upos&profile=ugcfx%2Fbup&size='+" + buf.length + "+'&ssl=1&zone=cs',false);_x.send();" +
    "var _t=_x.responseText||'';try{return JSON.parse(_t);}catch(e){return {OK:0,raw:_t.slice(0,300)};}";
  const pre = await _eval(tab, src);
  if (!pre || !pre.OK) throw new Error('preupload failed: ' + JSON.stringify(pre).slice(0, 300));
  return pre;
}

/** 上传视频字节到 upos（不走 Cookie，只用 X-Upos-Auth）→ {cid, filename, size, chunks, secs} */
async function uploadVideo(tab, videoPath) {
  const buf = fs.readFileSync(videoPath);
  const name = path.basename(videoPath);
  const t0 = Date.now();
  const pre = await preupload(tab, buf, name);
  const base = 'https:' + pre.endpoint + '/' + pre.upos_uri.replace('upos://', '');
  const hdr = {
    'X-Upos-Auth': pre.auth,
    'Origin': 'https://member.bilibili.com',
    'Referer': 'https://member.bilibili.com/platform/upload/video/frame',
  };
  const mr = await fetch(base + '?uploads=&output=json&profile=ugcfx/bup&filesize=' + buf.length +
    '&partsize=' + pre.chunk_size + '&biz_id=' + pre.biz_id, { method: 'POST', headers: hdr });
  const mj = JSON.parse(await mr.text());
  if (!mj.OK) throw new Error('upos meta failed: ' + JSON.stringify(mj).slice(0, 300));
  const cs = pre.chunk_size, total = buf.length, N = Math.ceil(total / cs);
  for (let i = 0; i < N; i++) {
    const s = i * cs, e = Math.min(total, s + cs);
    const u = base + '?partNumber=' + (i + 1) + '&uploadId=' + mj.upload_id + '&chunk=' + i +
      '&chunks=' + N + '&size=' + (e - s) + '&start=' + s + '&end=' + e + '&total=' + total;
    const r = await fetch(u, { method: 'PUT', headers: Object.assign({}, hdr, { 'Content-Type': 'application/octet-stream' }), body: buf.subarray(s, e) });
    const tt = await r.text();
    if (r.status >= 300 || String(tt).indexOf('SUCCESS') < 0) throw new Error('upos PUT failed part ' + (i + 1) + ': ' + r.status + ' ' + String(tt).slice(0, 100));
  }
  const parts = [];
  for (let j = 1; j <= N; j++) parts.push({ partNumber: j, eTag: 'etag' });
  const eu = base + '?output=json&name=' + encodeURIComponent(name) + '&profile=ugcfx%2Fbup&uploadId=' +
    mj.upload_id + '&biz_id=' + pre.biz_id;
  const er = await fetch(eu, { method: 'POST', headers: Object.assign({}, hdr, { 'Content-Type': 'application/json; charset=UTF-8' }), body: JSON.stringify({ parts }) });
  const ej = JSON.parse(await er.text());
  if (!ej.OK) throw new Error('upos end failed: ' + JSON.stringify(ej).slice(0, 300));
  const filename = pre.upos_uri.split('/').pop().replace(/\.mp4$/, '');
  return { cid: String(pre.biz_id), filename: filename, size: total, chunks: N, secs: ((Date.now() - t0) / 1000).toFixed(1) };
}

/** 传一张封面（jpeg）→ 返回 B 站封面 url。16:9 给 cover，4:3 给 cover43，各传一次。 */
async function uploadCover(tab, coverPath) {
  const b64 = fs.readFileSync(coverPath).toString('base64');
  const src =
    "var _csrf=(document.cookie.match(/bili_jct=([^;]+)/)||[])[1]||'';var _fd=new FormData();" +
    "_fd.append('cover','data:image/jpeg;base64," + b64 + "');_fd.append('csrf',_csrf);" +
    "var _x=new XMLHttpRequest();_x.open('POST','/x/vu/web/cover/up?t='+Date.now()+'&csrf='+_csrf,false);_x.send(_fd);" +
    "var _t=_x.responseText||'';try{var _j=JSON.parse(_t);return {status:_x.status,code:_j.code,msg:_j.message,url:_j.data&&_j.data.url};}catch(e){return {status:_x.status,raw:_t.slice(0,200)};}";
  const r = await _eval(tab, src);
  if (!r || r.code !== 0 || !r.url) throw new Error('cover/up failed: ' + JSON.stringify(r).slice(0, 300));
  return r.url;
}

/** POST /x/vupre/web/draft/add（draft/add 是 JSON body + query csrf；cid 必填） */
async function createDraft(tab, m) {
  const payload = {
    videos: [{ filename: m.filename, title: m.title, desc: '', cid: Number(m.cid) || m.cid, is_4k: false, is_8k: false, is_hdr: false }],
    cover: m.cover || '', cover43: m.cover43 || '',
    ai_cover: 0, is_ab_cover: 0, ab_cover_info: null,
    title: m.title, copyright: 1, tid: (m.tid === undefined ? DEFAULT_TID : m.tid),
    tag: m.tags || m.tag || '', desc: m.desc || '',
    recreate: -1, dynamic: '', is_only_self: 0, space_hidden: 2,
    watermark: { state: 1 }, no_reprint: 1,
    subtitle: { open: 0, lan: '' }, dolby: 0, lossless_music: 0,
    up_selection_reply: false, up_close_reply: false, up_close_danmu: false,
  };
  const src =
    "var _csrf=(document.cookie.match(/bili_jct=([^;]+)/)||[])[1]||'';var _p=" + JSON.stringify(payload) + ";_p.csrf=_csrf;" +
    "var _x=new XMLHttpRequest();_x.open('POST','/x/vupre/web/draft/add?t='+Date.now()+'&csrf='+encodeURIComponent(_csrf),false);" +
    "_x.setRequestHeader('Content-Type','application/json');_x.send(JSON.stringify(_p));" +
    "var _t=_x.responseText||'';try{return JSON.parse(_t);}catch(e){return {code:-1,raw:_t.slice(0,200)};}";
  const r = await _eval(tab, src);
  if (!r || r.code !== 0) throw new Error('draft/add failed: ' + JSON.stringify(r).slice(0, 300));
  return r;
}

/** 用 draft/update 补 UI 默认项：创作声明「内容无需标注」{id:-1}、copyright 3、no_reprint 0、human_type2 1017 */
async function patchDefaults(tab, draftId) {
  const src =
    "var _id=" + Number(draftId) + ";var _csrf=(document.cookie.match(/bili_jct=([^;]+)/)||[])[1]||'';" +
    "var _v=new XMLHttpRequest();_v.open('GET','/x/vupre/web/draft/view?id='+_id,false);_v.send();" +
    "var _d={};try{_d=JSON.parse(_v.responseText||'{}').data||{};}catch(e){}" +
    "if(!_d.id) return {ok:false,step:'view'};" +
    "_d.creation_statement={id:-1,content:''};_d.copyright=3;_d.no_reprint=0;_d.human_type2=1017;_d.csrf=_csrf;" +
    "var _x=new XMLHttpRequest();_x.open('POST','/x/vupre/web/draft/update?t='+Date.now()+'&csrf='+encodeURIComponent(_csrf),false);" +
    "_x.setRequestHeader('Content-Type','application/json');_x.send(JSON.stringify(_d));" +
    "var _t=_x.responseText||'';try{var _j=JSON.parse(_t);return {ok:_j.code===0,code:_j.code,msg:_j.message};}catch(e){return {ok:false,raw:_t.slice(0,200)};}";
  return await _eval(tab, src);
}

/** 只改一条草稿的标题（同步 videos[0].title） */
async function retitleDraft(tab, draftId, newTitle) {
  const nt = JSON.stringify(newTitle);
  const src =
    "var _id=" + Number(draftId) + ";var _csrf=(document.cookie.match(/bili_jct=([^;]+)/)||[])[1]||'';" +
    "var _v=new XMLHttpRequest();_v.open('GET','/x/vupre/web/draft/view?id='+_id,false);_v.send();" +
    "var _d={};try{_d=JSON.parse(_v.responseText||'{}').data||{};}catch(e){}" +
    "if(!_d.id) return {ok:false,step:'view'};" +
    "_d.title=" + nt + ";if(_d.videos&&_d.videos[0])_d.videos[0].title=" + nt + ";_d.csrf=_csrf;" +
    "var _x=new XMLHttpRequest();_x.open('POST','/x/vupre/web/draft/update?t='+Date.now()+'&csrf='+encodeURIComponent(_csrf),false);" +
    "_x.setRequestHeader('Content-Type','application/json');_x.send(JSON.stringify(_d));" +
    "var _t=_x.responseText||'';try{var _j=JSON.parse(_t);return {ok:_j.code===0,code:_j.code,msg:_j.message};}catch(e){return {ok:false,raw:_t.slice(0,200)};}";
  return await _eval(tab, src);
}

/** 复核草稿：关键字段是否齐全 */
async function verifyDraft(tab, draftId) {
  const v = await viewDraft(tab, draftId);
  const d = (v && v.data) || {};
  return {
    code: v && v.code,
    draftId: d.id, title: d.title, tid: d.tid, tag: d.tag, descLen: (d.desc || '').length,
    cover: !!d.cover, cover43: !!d.cover43,
    creation_statement: d.creation_statement || null,
    copyright: d.copyright, no_reprint: d.no_reprint,
    videos: (d.videos || []).map(function (x) { return { filename: x.filename, cid: x.cid }; }),
  };
}

/** 单条：上传 + 封面 + 建草稿 + 补默认项 + 复核 */
async function draftOne(tab, item, opts) {
  opts = opts || {};
  if (!fs.existsSync(item.video)) throw new Error('video not found: ' + item.video);
  if (!fs.existsSync(item.cover169)) throw new Error('cover169 not found: ' + item.cover169);
  if (!fs.existsSync(item.cover43)) throw new Error('cover43 not found: ' + item.cover43);

  const before = await listDrafts(tab);
  if (Array.isArray(before) && !opts.force) {
    const ex = before.find(function (d) { return item.cid && String(d.cid) === String(item.cid); }) ||
               before.find(function (d) { return d.title === item.title; });
    if (ex) return { ok: true, skipped: true, draftId: ex.id, title: ex.title, cid: ex.cid };
  }

  const up = await uploadVideo(tab, item.video);
  const cover = await uploadCover(tab, item.cover169);
  const cover43 = await uploadCover(tab, item.cover43);
  await createDraft(tab, { filename: up.filename, cid: up.cid, title: item.title, desc: item.desc || '',
    tags: item.tags || '', tid: item.tid, cover: cover, cover43: cover43 });

  const dl = await listDrafts(tab);
  const found = (Array.isArray(dl) ? dl : []).find(function (d) { return String(d.cid) === String(up.cid); }) ||
                (Array.isArray(dl) ? dl : []).find(function (d) { return d.title === item.title; });
  if (!found) throw new Error('draft not found after add (cid ' + up.cid + ')');
  const patched = await patchDefaults(tab, found.id);
  if (!patched || !patched.ok) throw new Error('draft/update failed: ' + JSON.stringify(patched).slice(0, 200));
  const vf = await verifyDraft(tab, found.id);
  const good = vf.cover && vf.cover43 && vf.tid && vf.tag && vf.descLen > 0 &&
               vf.creation_statement && vf.creation_statement.id === -1;
  return { ok: !!good, draftId: found.id, cid: up.cid, filename: up.filename, title: item.title,
    videoSecs: up.secs, size: up.size, verify: vf };
}

/** 批量：读 manifest JSON，逐条 draftOne，结果写到 <manifest>.result.json */
async function process(tab, manifestPath, opts) {
  opts = opts || {};
  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const items = m.items || m;
  const tid = m.tid === undefined ? DEFAULT_TID : m.tid;
  const results = [];
  for (let i = 0; i < items.length; i++) {
    const item = Object.assign({ tid: tid }, items[i]);
    const label = '[' + (i + 1) + '/' + items.length + '] ' + (item.title || item.video);
    try {
      const r = await draftOne(tab, item, opts);
      results.push(Object.assign({ index: i, ok: r.ok }, r));
      console.log(label + ' → ' + (r.ok ? (r.skipped ? '已存在，跳过 (draft ' + r.draftId + ')' : 'OK draft ' + r.draftId) : '校验未通过 draft ' + r.draftId));
    } catch (e) {
      results.push({ index: i, ok: false, title: item.title, video: item.video, error: String(e && e.message || e) });
      console.log(label + ' → 失败: ' + (e && e.message || e));
    }
  }
  const outPath = manifestPath.replace(/\.json$/i, '') + '.result.json';
  fs.writeFileSync(outPath, JSON.stringify({ finishedAt: new Date().toISOString(), results: results }, null, 2));
  return { results: results, resultFile: outPath };
}

const HELP = [
  'bilibili-draft-box (omni_device_use Node REPL only)',
  "  tool = require('<skill 目录>/scripts/bili_draft.js')",
  "  dtab = await gcu.getTab('<tab-id>', {browserId:'bib'})   // 已登录的 member.bilibili.com 标签页",
  '  await tool.listDrafts(dtab)                 // 看草稿箱',
  '  await tool.verifyDraft(dtab, draftId)       // 复核一条草稿',
  "  await tool.draftOne(dtab, item)             // 单条",
  "  await tool.process(dtab, '/path/manifest.json')   // 批量（幂等：同 cid/同标题跳过）",
].join('\n');

module.exports = {
  DEFAULT_TID, REPO_ROOT,
  preupload, uploadVideo, uploadCover, listDrafts, viewDraft,
  createDraft, patchDefaults, retitleDraft, verifyDraft, draftOne, process,
  help: HELP,
};