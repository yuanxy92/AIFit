<p align="center">
  <img src="docs/assets/icon.png" width="88" height="88" alt="AIFit 图标" />
</p>

<h1 align="center">AIFit</h1>

<p align="center"><strong>数据在自己的 GitHub，分析用自己的大模型 API。</strong></p>

<p align="center"><a href="README.en.md">English</a> · <strong>简体中文</strong></p>

<p align="center">
  完全开源 · 轻量 · AI 原生<br />
  截图 / 语音 / 文字，丢过来就能记
</p>

<p align="center">
  <a href="https://github.com/yuanxy92/AIFit/releases"><img src="https://img.shields.io/github/v/release/yuanxy92/AIFit?color=466d89&label=release" alt="GitHub release" /></a>
  <img src="https://img.shields.io/badge/AI-Native-5f9275" alt="AI Native" />
  <img src="https://img.shields.io/badge/platform-Android%20%7C%20macOS%20%7C%20Web-466d89" alt="支持平台" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-f5c451" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://aifit.xiaoyunyuan.net"><strong>产品主页</strong></a> ·
  <a href="https://aifit.xiaoyunyuan.net/#start"><strong>快速开始</strong></a> ·
  <a href="https://github.com/yuanxy92/AIFit/releases/latest"><strong>下载安装</strong></a> ·
  <a href="CHANGELOG.md"><strong>更新日志</strong></a>
</p>

---

<p align="center">
  <img src="docs/assets/guide-record.png?v=156" width="260" alt="AIFit 记录页" />
  &nbsp;&nbsp;
  <img src="docs/assets/guide-ai.png?v=156" width="260" alt="AIFit 模型设置页" />
  &nbsp;&nbsp;
  <img src="docs/assets/guide-sync.png?v=156" width="260" alt="AIFit GitHub 同步设置页" />
</p>

<p align="center"><sub>记录训练 · 配置 AI 整理 · 同步到自己的 GitHub 私有仓库</sub></p>

> 模型可以不断迭代，身体也要跟上版本更新。  
> 把更好的身体留给更强的模型。

AIFit 是一个**完全开源、轻量、AI 原生**的个人训练记录工具。它不把你锁在某个平台里：训练数据默认保存在本机，并同步到你自己的 GitHub 私有仓库；AI 能力不绑定官方账号或服务，而是调用你自己配置的大模型 API。

你只需要发截图、说一句或写一段训练内容，AI 就会把它整理成结构化的训练记录、统计和教练建议，再由你确认保存。

**当前版本：v1.5.6** · [查看变更](CHANGELOG.md) · [下载 Android / macOS](https://github.com/yuanxy92/AIFit/releases/latest)

## 为什么是 AIFit

| | |
| :--- | :--- |
| **🗂 数据在自己的 GitHub**<br>本机保存，按天 JSON 和图片同步到自己的私有仓库；支持备份导出、快照恢复，不做平台数据锁定。 | **🔑 分析用自己的大模型 API**<br>兼容 OpenAI 协议，模型和 Key 都由你决定；API Key 只保存在本机，解析、解读和教练对话都走你的模型。 |
| **📸 截图 / 语音 / 文字输入**<br>丢运动截图、说一段语音或写一句话，AI 自动识别并整理成可编辑的结构化记录。 | **🪶 完全开源，轻量**<br>MIT 许可，原生 HTML/CSS/JavaScript 前端，支持浏览器、Android 和 macOS，无官方账号依赖。 |

## 能做什么

| | |
| :--- | :--- |
| **🤖 AI 原生录入**<br>截图、语音、文字都能直接转成力量组次、有氧数据、体重体脂和备注；识别结果可逐项修改后再保存。 | **📊 统计与趋势**<br>训练容量、周频率、配速心率、步频、估算 1RM、PR、动作趋势、体重体脂、阶段分析和训练分布。 |
| **📝 AI 周报 / 月报**<br>一键把本周或本月训练生成 Markdown 复盘，并直接推送到自己的 GitHub 仓库 <code>data/reports/</code>。 | **🧩 按需挂件**<br>设置页按需添加专项挂件；内置“半马跑步”可估算半马成绩、配速和心率区间，并提供备赛计划与预测趋势，不用时不占页面。 |
| **🧠 AI 教练**<br>使用自己配置的模型完成训练解析、截图识别、统计解读、自定义提问、记录与统计快照问答、AI 建议和练前处方；支持把多步请求汇总成待确认提案，确认后写入，回答可展开工具调用记录并跳转原记录。 | **🔄 同步与安全**<br>按天 JSON 与图片同步到自己的 GitHub 私有仓库，支持合并重试、同步诊断、回收站、快照恢复与备份导出。 |

## 三步开始

1. **记录训练**  
   发运动截图、说一段语音，或直接写训练内容；AI 整理成可编辑的结构化记录，确认后再保存。
2. **配置 AI**  
   使用兼容 OpenAI 协议的模型服务，用于训练解析、截图识别、AI 建议、练前处方和教练问答；API Key 只保存在本机。
3. **多端同步**  
   将按日期组织的训练 JSON 和图片同步到自己的 GitHub 私有仓库，手机和电脑通过拉取、提交保持一致。

完整截图和配置步骤见 [产品主页快速开始](https://aifit.xiaoyunyuan.net/#start)。

<details>
<summary><strong>展开完整功能清单</strong></summary>

<br />

- **训练记录**：力量组次、有氧距离/时长/配速/心率/步频/分段、体重体脂、备注与原始描述；支持截图、语音、文字、手动修改、同日合并和待 AI 整理记录后续补全。
- **查询与日历**：训练记录支持常驻搜索、按力量/有氧/身体/有图筛选、日期范围过滤、命中高亮和逐步加载；统计页提供紧凑 12 周训练日历，点击日期先查看当天摘要。
- **统计与趋势**：总览、有氧、力量、身体四个页签；包含训练容量、周频率、配速心率、步频、估算 1RM、PR、动作趋势、体重体脂、阶段分析和训练分布。
- **AI 辅助**：使用自己配置的兼容 OpenAI 协议模型完成统计页本地速览与 AI 解读、自定义提问、选择记录/统计快照问 AI、AI 教练对话、AI 建议和练前处方；回答可引用具体日期与指标。AI 教练支持汇总多项待确认修改并整组确认/取消/撤销、展开查看工具调用记录、从单日卡片跳转原记录；统计页提供纯本地的恢复与负荷看板（7 天/28 天急慢性比、近两天肌群组数、跑步分段配速/心率漂移）。
- **复盘与挂件**：统计页可生成 AI 周报/月报，并直接提交到 GitHub 仓库的 <code>data/reports/YYYY-Www.md</code> 或 <code>YYYY-MM.md</code>；挂件采用轻量注册表（<code>app/js/widgets.js</code>），设置页可按需启用/移除。内置“半马跑步”挂件综合近 90 天多次 3 km 以上跑步估算半马成绩、配速与心率区间，附 8 周预测趋势、5 km / 10 km 最好成绩和可填写比赛日期的备赛计划，并接入只读 Agent 工具 <code>get_running_focus</code>。
- **同步与数据安全**：按天 JSON 与图片的 GitHub 同步、推送前合并与冲突重试、同步诊断、删除回收站、短期撤销、自动快照恢复、JSON 备份导入导出以及 Markdown/CSV 导出。
- **多端与体验**：完全开源、原生 HTML/CSS/JavaScript 前端，支持浏览器、Android 和 macOS（Tauri）；支持深色/浅色/跟随系统主题与每次冷启动的随机运动启动页。
- **自动更新**：macOS 通过 Tauri updater 下载签名更新包并重启，Android 在 App 内下载 APK、校验 SHA-256 后调起系统安装器；启动时每天最多静默检查一次，设置页可随时手动检查更新。

</details>

## 安装与运行

**直接安装**：前往 [GitHub Releases](https://github.com/yuanxy92/AIFit/releases/latest) 下载 Android APK 或 macOS（Apple Silicon）DMG。公开版不内置个人训练记录，首次打开为空白状态。

**应用内更新**：安装 1.1.0 及以上版本后，启动时会每天自动检查一次新版本；设置 → 关于 → 应用更新 可以手动检查、下载并安装。macOS 首次安装仍可能遇到 Gatekeeper 提示，Android 首次安装仍需允许未知来源；后续更新在 App 内完成。实现与发布流程见 [自动更新说明](docs/AUTO_UPDATE.md)。

**浏览器运行**：首次运行需安装依赖并生成 AI 教练使用的 `nanoharness` 运行时（只做打包，不修改上游源码；依赖升级后重跑 `npm run agent:build` 即可）：

```bash
npm install
npm run agent:build
cd app
python3 serve.py
```

**桌面端（Tauri）**：

```bash
npm install
npm run desktop:dev
```

**运行测试**：

```bash
npm test
```

## 数据与隐私

- 训练数据和截图默认保存在本机，并可同步到自己的 GitHub 私有仓库，不依赖 AIFit 官方账号或服务器。
- AI 能力由你自行配置的大模型 API 提供，API Key 只保存在本地配置中；导出配置文件时需要自行删除敏感信息。
- GitHub 同步建议使用私有仓库和最小权限 Token。
- 清除应用数据、卸载或更换签名前，请先导出备份或确认数据已同步。

## 开发与复用

开发过程与工程经验整理成了可复用的 Skill：

- [`skills/local-first-ai-app/SKILL.md`](skills/local-first-ai-app/SKILL.md)：包含 local-first 架构、AI 与同步边界、阶段门、发布与开源分发清单，可作为其他「本地数据 + 自带 LLM API + GitHub 同步」应用的开发起点。
- [`skills/bilibili-draft-box/SKILL.md`](skills/bilibili-draft-box/SKILL.md)：B 站创作中心草稿箱自动上传工具，支持视频分片上传、16:9 / 4:3 封面、标题、简介、标签、分区与创作声明，并附图文专栏草稿接口笔记；只建草稿，不自动发布。

## 参与和反馈

欢迎通过 [GitHub Issues](https://github.com/yuanxy92/AIFit/issues) 反馈问题或提出建议。提交问题前，请先确认日志、截图和配置中不包含个人训练数据、API Key 或 GitHub Token。

## 许可

本项目基于 [MIT License](LICENSE) 开源。AI 教练的工具调用循环使用 [nanoharness](https://github.com/buildwithnikhil/nanoharness)（MIT License），通过依赖接入并在构建时生成浏览器运行时。内置深色与浅色主题的配色参考了 [Tokyo Night](https://github.com/folke/tokyonight.nvim)、[Catppuccin](https://catppuccin.com/palette/)、[Nord](https://www.nordtheme.com/)、[Dracula](https://draculatheme.com/)、[Rosé Pine](https://rosepinetheme.com/)、[Kanagawa](https://github.com/rebelot/kanagawa.nvim)、[Gruvbox](https://github.com/morhetz/gruvbox) 和 [Everforest](https://github.com/sainnhe/everforest) 的公开调色板。

---

<p align="center">
  <a href="https://aifit.xiaoyunyuan.net">产品主页</a> ·
  <a href="https://github.com/yuanxy92/AIFit/releases">下载</a> ·
  <a href="CHANGELOG.md">更新日志</a> ·
  <a href="https://github.com/yuanxy92/AIFit/issues">问题反馈</a>
</p>

<p align="center"><sub>模型可以不断迭代，身体也要跟上版本更新。</sub></p>