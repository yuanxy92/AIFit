# app

零依赖 PWA：原生 JS + 自绘 SVG 图表，没有 npm、没有打包步骤。

- `index.html` 四个页签：记录 / 统计 / 建议 / 设置
- `js/ai.js` 多模态调用（截图 + 文字合并一次请求）
- `js/dayfile.js` 天文件 ⇄ 前端条目转换、索引计算
- `js/sync.js` GitHub Contents/Trees API（读、写、删）
- `serve.py` 本地静态服务 + `/proxy`（AI 转发）+ `/gh`（GitHub 转发），仅供桌面调试

跑起来：`python3 serve.py`，默认 8787。

APK 里不经过 `serve.py`，AI 与 GitHub 都是直连，`APPMODE` 判断基于 `location.host === 'appassets.androidplatform.net'`。
