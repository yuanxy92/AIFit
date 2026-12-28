---
name: bilibili-draft-box
description: "把本地成片批量上传到 B 站创作中心「草稿箱」：视频（任意大小，不走网页 64MB 上限）+ 16:9/4:3 封面 + 标题/简介/标签/分区/创作声明，全部填好，用户进草稿箱逐条确认后自己点「立即投稿」。当用户说「把成片/视频发到 B 站草稿箱」「自动建草稿」「导出的成片传到 B 站让我确认」，或 AIFit Cut 一批成片要投稿（尤其 >64MiB 网页传不了）时使用。只建草稿，绝不点投稿/发布。"
---

# bilibili-draft-box

把 AIFit Cut 导出的成片（1080p/60fps，几十到几百 MB）自动变成 B 站**服务端草稿箱**里的草稿；
用户打开草稿箱看一眼，逐条点「立即投稿」即可。全程 9 条约 1.2GB ~3 分钟。

配套：
- `scripts/bili_draft.js` —— 核心（在 `omni_device_use` 的 Node REPL 里 `require`，见下）。
- `scripts/covers.py` —— 封面工具：`sheet` 抽时间线拼图挑帧；`make` 抽帧并裁 16:9 + 4:3。
- `references/api-notes.md` —— 接口/字段/踩坑记录。
- 起标题/简介、投稿红线沿用 `../fitness-video-cut/references/style-profile.md` 与 `bilibili-upload.md`。

## 前提

- 内置浏览器（`browserId: 'bib'`）里有已登录 `member.bilibili.com` 的标签页。先 `gcu.listTabs({browserId:'bib'})` 找；
  没有就 `gcu.createBrowserTab('bib', 'https://member.bilibili.com/platform/upload-manager/article?group=draft')` 并确认已登录（未登录 → `interaction_request_action(type="browserControl")` 让用户扫码）。
- `.js` 代码**不能**直接 `node` 跑：`preupload / cover/up / draft/*` 都要页面同源 Cookie，只能通过 `tab.evaluate` 在已登录页面里用同步 XHR 调。
- 分区默认 `tid=164`（运动→健身）。`biliup video upload-file` 的上传结果（BiliTV 账号）建不了网页草稿（draft/add -500），不要用它。

## 流程

1. **起稿（AI 写，不编数字）**：读 `data/workouts/2026/<mm>/<date>.json` 的 `source.raw` + `sessions` 核对当天动作/组次/重量（注意有些日期 `sessions[].strength` 漏了卧推，以 `source.raw` 为准），按 style-profile 写 `title / desc / tags`。**标题以视频日期 `MM-DD ` 开头**（如 `12-10 高翻试了试 50 的新重量，慢慢找感觉`）。已建草稿改标题用 `tool.retitleDraft(dtab, draftId, newTitle)`（会同步 `videos[0].title`，并记得同步台账）。
2. **挑封面帧**：`python3 scripts/covers.py sheet <video>` 看拼图（每格带秒数）→ 选动作最有辨识度、头没被切的一帧（建议站立/推起/蹲底，避开开头卡和结尾卡）。
3. **裁封面**：`python3 scripts/covers.py make <video> <t> -o <dir> [--y169 Y0 --y43 Y0] [--crop-x X0,X1]`，
   产出 `<stem>_cover_16x9.jpg`（1280×720）与 `<stem>_cover_4x3.jpg`（960×720）。**必须 Read 看一眼**两张图确认构图。
   竖版里人体位置偏上/偏下就调 `--y169/--y43`；有左右黑边的（如 11-14 那种）传 `--crop-x`。
4. **写 manifest JSON**（放临时目录或成片目录即可）：
   ```json
   { "tid": 164,
     "items": [
       { "video": "/abs/path/2026-12-19_xxx.mp4",
         "title": "新健身房试了双杠臂屈伸 卧推 70 最后一组推了 8 个",
         "desc": "2026-12-19 训练记录：……",
         "tags": "卧推,双杠臂屈伸,力量训练,健身,训练记录",
         "cover169": "/tmp/covers2/……_cover_16x9.jpg",
         "cover43": "/tmp/covers2/……_cover_4x3.jpg" }
     ] }
   ```
5. **在 `omni_device_use` 里批量跑**：
   ```js
   tool = require('<skill 目录>/scripts/bili_draft.js');   // <skill 目录> 换成本 skill 所在绝对路径
   dtab = await gcu.getTab('<member.bilibili.com 标签页 id>', {browserId:'bib'});
   res  = await tool.process(dtab, '/path/manifest.json');   // 逐条：preupload → 分片上传 → 封面×2 → draft/add → 补默认项 → 复核；幂等（同 cid/同标题跳过）
   ```
   `process` 输出每条 `{ok, draftId, cid, filename, title, verify:{...}}` 并写 `<manifest>.result.json`。
   单条重试用 `tool.draftOne(dtab, item, {force:true})`；看草稿用 `tool.listDrafts(dtab)` / `tool.verifyDraft(dtab, id)`。
   - 分片上传走 Node `fetch`（~10–16MB/s，270MB ≈ 16s）；每次 `omni_device_use` 调用默认 60s 上限 → **每条视频单独一次 tool 调用**做上传+建草稿，不要一次塞多条大视频。
6. **校验 + 收尾**：
   - `tool.verifyDraft` 每条都应 `cover && cover43 && tid && tag && descLen>0 && creation_statement.id === -1`；
   - `dtab.goto('https://member.bilibili.com/platform/upload-manager/article?group=draft')` 刷新看「草稿 N」+ 缩略图；可点开一条确认编辑页里创作声明显示「内容无需标注」；
   - 给用户列 日期/标题/封面帧对照表，说明**没点投稿**，请其自行逐条确认。
7. 可把 draftId/cid/filename/title 记到 `data/video_library/bilibili_drafts.json` 备查。

## 红线

- **只建草稿，不点「立即投稿」**；发布必须用户明确说「发」并按 bilibili-upload.md 的确认流程走。
- 不编造训练成绩/次数/重量（以 training log 为准）；标题不写 emoji/#、不标题党。
- 不要给没让勾的声明勾选项；创作声明统一 `内容无需标注`（`creation_statement={id:-1,content:''}`）。
- 登录失效/风控验证 → `interaction_request_action(type="browserControl")` 让用户接管，不要重试乱点。
- 重复跑前先确认草稿箱现状：`process` 会按同 cid / 同标题跳过，不会重复建。