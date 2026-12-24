---
name: local-first-ai-app
description: "Build, evolve, release, and open-source a local-first, AI-native personal data app like AIFit: a no-build web frontend with browser, Android, and macOS targets; bring-your-own LLM API; user-owned GitHub sync; optional widgets; in-app updates; bilingual UI; and independent distribution. Use when starting a similar app, reusing AIFit's architecture and development workflow, planning version increments, packaging or releasing, or auditing privacy and local-first guarantees."
---

# Local-first AI App

把个人数据工作流做成一个**用户拥有数据、AI 可选、没有官方后端**的应用。复用 AIFit 的架构和开发顺序，不要复制它的健身领域逻辑。

## 产品契约

- 数据默认只在本机；同步只去用户自己的 GitHub 仓库（建议私有仓库）。
- AI 必须可关闭、可失败、可降级。没有 API Key、额度用完或模型报错时，记录、统计、导出仍可用。
- AI 不能静默写入。解析结果先进入预览/可编辑状态，用户确认后才保存；写入型 Agent 操作先变成待确认提案，支持取消和撤销。
- 使用用户自己的 LLM API Key。不要内置共享 Key，也不要把用户数据发到自己的服务器。
- 一套静态 Web 前端作为核心，Android WebView 和 Tauri 桌面端只做壳与系统能力适配。
- 优先无构建前端和少依赖；公开版首次启动为空数据，个人数据、Token、Key 和签名文件不进入公开仓库。
- 界面保持简单：一个页面一个主操作，细节用折叠/按需挂件承载，避免设置墙和原生下拉框。

## 工作流

### 1. 先锁定数据契约

1. 定义主实体（如 `entry`）和稳定 ID、日期字段、原始输入、结构化字段、图片元数据、备注、处理时间。
2. 设计按天存储的规范化 JSON，不要把所有历史塞进一个巨大文件。确定日期边界（例如凌晨 4 点切换训练日）并写进测试。
3. 明确哪些字段会同步：日常结构化数据、图片、索引、AI 状态、影响 AI 结论的个人设定；哪些只留本机：API Key、GitHub Token、主题、界面偏好。
4. 提前定义冲突合并策略：按日期和字段合并、删除墓碑、版本号/哈希、保留原始输入。
5. 先写 schema 测试和迁移测试，再开始做界面。

### 2. 做本地可用的最小闭环

- 静态前端放进 `app/`；纯领域计算放 `core.js`，状态/渲染放 `app.js`，图表放 `charts.js`，同步放 `sync.js`，AI 放 `ai.js`。
- 本地状态用 `localStorage`，图片 Blob 用 IndexedDB；提供 JSON 导出/导入、自动快照、回收站和撤销。
- 先完成：新增/编辑/删除、按日期时间线、搜索筛选、基础统计、日历、深浅主题、移动端布局。
- 在 390×844 手机视口和桌面视口都检查；固定底部导航、安全区、键盘弹出和长列表滚动都要实测。
- 为核心计算、日期边界、搜索、同步和版本一致性写测试。

### 3. 按最小权限顺序加入 AI

1. **解析输入**：文字/截图/语音 → 结构化 JSON → 校验/规范化 → 预览 → 用户确认保存。失败时允许重试或原样保存。
2. **只读分析**：本地统计摘要 + AI 解读、问 AI；缓存要能随数据更新失效。
3. **可确认执行**：AI 教练的工具调用先生成提案，用户确认后才写；保留工具调用记录和跳转原记录能力。
4. **个人档案与记忆**：目标、偏好、限制等设置作为 AI 上下文；影响结论的设置随同步走，密钥不走。

规则：只翻译界面/模板文案，保留大模型生成内容的原语言；对模型输出做 schema 校验和容错；不要假设模型一定返回合法 JSON。

### 4. 本地稳定后再做 GitHub 同步

- 让用户填写 owner/repo/branch/path/token；Token 只存本机。
- 同步单位：按天 JSON + 图片 + 索引 + AI 状态；用哈希比较远端与本机，支持拉取、合并、提交、重试。
- 处理删除墓碑、同日多端修改、图片改名、部分失败和冲突诊断；提供同步诊断页和手动拉取/提交。
- 浏览器跨域时通过本地代理转发；WebView/Tauri 可直接请求；两者失败时都要有可读错误，不要静默丢数据。
- 先测冲突再上线：两台设备同一天各自修改、删除与更新交错、网络中断后重试。

### 5. 用挂件和 Agent 工具扩展，不要膨胀主界面

- 挂件采用注册表：启用才显示，移除后不占空间；专项能力放挂件，不另起孤立页面。
- 领域计算只实现一份，UI、挂件、AI 工具和报告共用，避免口径漂移。
- Agent 工具先做只读；写工具只返回提案，不直接修改状态；工具列表和参数保持确定、可测试。

### 6. 打包、更新与分发

- **macOS/Tauri**：DMG 用于首次安装；`.app.tar.gz` + `.sig` + `latest.json` 用于自动更新。签名私钥不入库。
- **Android**：WebView 壳打包静态资源；发布 APK 用固定签名密钥；App 内下载后校验 SHA-256 再调起安装器。Gradle Wrapper 固定版本并写 `distributionSha256Sum`。
- **Service Worker**：每次发布同步提升缓存名，避免旧前端缓存。
- **版本号**：同时检查 `package.json`、Cargo/Tauri 配置、Android `versionCode`/`versionName`、`app/index.html`、`sw.js` 和测试。
- **发布资产**：GitHub Release 上传 APK、DMG、更新包、`.sig`、`SHA256SUMS`、`latest.json`；把同一套文件镜像到 GitHub Pages 的下载目录，客户端优先走镜像、失败回退 Release。
- **开源分发**：补 LICENSE、公开 tag、可复现构建说明、Fastlane 元数据和 F-Droid RFP；F-Droid 会重新签名，不能覆盖官网 APK。

### 7. 完成前跑验证门

- [ ] 断网可启动，刷新后数据不丢
- [ ] 未配置 AI / 模型报错时可继续记录并原样保存
- [ ] AI 解析不自动落盘，写操作有确认、取消、撤销
- [ ] 同步冲突、删除、重试、快照恢复都有测试
- [ ] 更新包校验 SHA-256/签名；版本号全部一致
- [ ] 手机 390×844 与桌面布局正常；中英文界面无溢出
- [ ] 公开仓库无个人数据、Token、Key、签名文件
- [ ] 测试全过，CHANGELOG、README、截图和主页同步

## 参考资料

按需要读取，不要一次全部载入：

- **架构与模块边界**：见 [references/architecture-patterns.md](references/architecture-patterns.md)，用于新建项目或重构。
- **从 AIFit 提炼的开发顺序与阶段门**：见 [references/development-playbook.md](references/development-playbook.md)，用于规划版本和让 AI 接手开发。
- **发布、更新与开源分发清单**：见 [references/release-and-distribution.md](references/release-and-distribution.md)，用于出包、发布和商店材料。

## 使用边界

- 复用模式和流程，不要直接复制 AIFit 的健身数据模型、指标口径、挂件规则或中文文案到无关领域。
- 先写清新应用的主实体、每日文件 schema、AI 任务类型、同步字段和冲突规则，再开始写代码。
- 只有用户明确要求时才执行构建、打包或发布；普通代码修改后默认只交付本地变更。
- 不把个人训练数据、真实 API Key、GitHub Token、更新私钥或签名 keystore 放进公开仓库或示例数据。