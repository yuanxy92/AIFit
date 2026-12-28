# B 站草稿箱接口笔记（2026-12-28 实测通过，9 条成片）

所有页面接口都在 member.bilibili.com 同源页面里用**同步 XHR** 调（`tab.evaluate` 不 await async Promise → 返回 undefined）。
`csrf` = 读 `document.cookie` 里的 `bili_jct`。HttpOnly 的 `SESSDATA` 读不到，也不需要（同源请求自动带 Cookie）。
CDP `Network.getAllCookies` / `Network.getCookies` 在此内置浏览器报 UNSUPPORTED_CAPABILITY。

## 1. preupload（页面 XHR，有 Cookie）

`GET /preupload?name=<urlenc 原文件名>&r=upos&profile=ugcfx%2Fbup&size=<bytes>&ssl=1&zone=cs`

返回：`{OK:1, biz_id:44847465448, chunk_size:10485760, endpoint:"//upos-cs-upcdnbda2.bilivideo.com", endpoints:[...], auth:"...", put_query:"os=upos&profile=ugcfx%2Fbup", upos_uri:"upos://ugcfxever/n261228a211...mp4"}`

- `biz_id` 就是 `cid`；`filename` = `upos_uri` 去 `upos://` 后的最后一段去掉 `.mp4`（`n261228a211...`）。
- profile 必须是 `ugcfx/bup`（web）；BiliTV/biliup 用的 `ugcupos/bup` 产出的 filename 建草稿会 -500。

## 2. upos 分片上传（REPL fetch，不需要 Cookie，只要 `X-Upos-Auth`）

- `base = 'https:' + endpoint + '/' + upos_uri.replace('upos://','')`
- header：`X-Upos-Auth: auth`，`Origin: https://member.bilibili.com`，`Referer: https://member.bilibili.com/platform/upload/video/frame`
- POST `base + '?uploads=&output=json&profile=ugcfx/bup&filesize=<sz>&partsize=<chunk>&biz_id=<cid>'` → `{OK:1, bucket, key, upload_id}`
- PUT `base + '?partNumber=i+1&uploadId=..&chunk=i&chunks=N&size=..&start=..&end=..&total=..'`（body=字节分片，Content-Type: application/octet-stream）→ 文本 `MULTIPART_PUT_SUCCESS`
- POST `base + '?output=json&name=<urlenc 名>&profile=ugcfx%2Fbup&uploadId=..&biz_id=<cid>'`，body `{"parts":[{"partNumber":1,"eTag":"etag"},...]}` → `{"OK":1,"location":"...","bucket":"...","key":"..."}`（eTag 填空 "etag" 可过）

## 3. 封面（页面 XHR，有 Cookie）

`POST /x/vu/web/cover/up?t=<ms>&csrf=<bili_jct>`，multipart FormData：`cover`=`data:image/jpeg;base64,<b64>`，`csrf`。
→ `{code:0, message:"OK", data:{url:"https://archive.biliimg.com/bfs/archive/xxx.jpg"}}`
16:9 的 url 填草稿 `cover`，4:3 的 url 填 `cover43`（分别上传两张）。1280×720 / 960×720 JPEG q90 即可（b64 ~300KB，塞进 evaluate 源码字符串没问题）。

## 4. 建草稿（页面 XHR，JSON body + query csrf）

`POST /x/vupre/web/draft/add?t=<ms>&csrf=<bili_jct>`，`Content-Type: application/json`

```json
{
  "videos": [{"filename": "n261228a21...", "title": "<标题>", "desc": "", "cid": 44847727262,
              "is_4k": false, "is_8k": false, "is_hdr": false}],
  "cover": "<16:9 url>", "cover43": "<4:3 url>",
  "ai_cover": 0, "is_ab_cover": 0, "ab_cover_info": null,
  "title": "<标题>", "copyright": 1, "tid": 164, "tag": "卧推,双杠臂屈伸,力量训练,健身,训练记录",
  "desc": "<简介>", "recreate": -1, "dynamic": "", "is_only_self": 0, "space_hidden": 2,
  "watermark": {"state": 1}, "no_reprint": 1, "subtitle": {"open": 0, "lan": ""},
  "dolby": 0, "lossless_music": 0,
  "up_selection_reply": false, "up_close_reply": false, "up_close_danmu": false,
  "csrf": "<bili_jct>"
}
```

- 返回 `{"code":0,"message":"OK","ttl":1}`（没有 data id）→ 用 `GET /x/vupre/web/draft/list` 按 `cid` 找 `id`（list 项有 `id, cid, title, cover, ...`）。
- **坑**：`cid` 必须是 preupload 的 `biz_id`，填 0 → `-500`；`videos[0].filename` 与 cid 不匹配也 -500。

## 5. 补 UI 默认项（必须，否则编辑页「创作声明 *」为空）

`GET /x/vupre/web/draft/view?id=<id>` 取整个 `data`（含有 fields 如 act_reserve、desc_v2、web_os……原样保留），改：
`creation_statement = {id: -1, content: ""}`（= 内容无需标注）、`copyright = 3`、`no_reprint = 0`、`human_type2 = 1017`，加 `csrf`
→ `POST /x/vupre/web/draft/update?t=<ms>&csrf=<bili_jct>`，JSON 全量回传。
（这些值抄自网页「存草稿」保存的草稿：对比 `draft/view` 中网页保存版本的字段。）

## 6. 其它

- `POST /x/vupre/web/draft/delete`：**form-urlencoded** body `id=<id>&csrf=<jct>`（不是 JSON，query 不带 csrf 会 -400）。返回 `{"code":0}`。
- 验证顺序（实测）：draft/view 字段齐全 → 刷新 `upload-manager/article?group=draft` 看「草稿 N」+缩略图 → 点开一条编辑页看 封面/标题/创作声明「内容无需标注」/分区 健身/标签/简介。
- 每条草稿的开头卡/结尾卡、竖屏/横屏不影响；视频 280MB 也可传（无 64MB 限制）。
- 2026-12-28 实测 9 条草稿全流程通过（preupload → upos → 封面 → draft/add → draft/update 补默认项 → draft/view 复核）。

## 7. 图文（专栏）草稿

编辑器页面：`https://member.bilibili.com/platform/upload/text/new-edit`（内嵌同源 iframe `https://member.bilibili.com/york/read-editor?`），接口都在 `https://api.bilibili.com` 下，可从 iframe 的 `contentWindow.fetch` 带 Cookie 调：

- 图片上传：`POST /x/dynamic/feed/draw/upload_bfs`，multipart FormData：`file_up`（图片，jpg/png/webp/gif/heif，静态 ≤20MB）、`biz=new_dyn`、`category=daily`、`csrf` → `data.image_url / image_width / image_height / img_size`。
- 保存草稿：`POST /x/dynamic/feed/article/draft/add?csrf=<bili_jct>`，`Content-Type: application/json`，body `{arg:{...}}` → `data.article_id`。
  - `arg` 关键字段：`type:4, template_id:1, category_id:15, title, summary(≤250), image_urls:[封面url], private_pub:2, reprint:1, original:0, comment_selected:0, up_closed_reply:0, only_fans_level:0`；正文在 `opus:{opus_source:2, title, content:{paragraphs:[...]}, pub_info:{editor_version}, attachments:{is_aigc:0}}`。
  - `paragraphs`：文本段 `{para_type:1, format:{}, text:{nodes:[{node_type:1, word:{words, font_size:17, font_level:'regular', ...}}]}}`；标题段 `para_type:9, format:{heading_type:2}, font_size:22, font_level:'xLarge'`；图片段 `{para_type:2, pic:{pics:[{url,width,height,size}], style:0}}`（`size` 用 `img_size`）；外链用 `node_type:4, link:{link_type:16, show_text, link, ...}`。
- 读取草稿核对：`GET /x/dynamic/feed/article/draft/view?article_id=<id>` → `data.draft`。
- 只保存草稿，不点编辑器右上角「发布」。