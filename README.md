<p align="center">
  <img src="docs/assets/icon.png" width="88" height="88" alt="AIFit 图标" />
</p>

<h1 align="center">AIFit</h1>

<p align="center"><strong>把每一次训练，沉淀成可回顾的数据。</strong></p>

<p align="center">
  本地优先的个人训练记录工具<br />
  力量训练 · 有氧运动 · 身体数据 · AI 教练
</p>

<p align="center">
  <a href="https://github.com/yuanxy92/AIFit/releases"><img src="https://img.shields.io/github/v/release/yuanxy92/AIFit?color=466d89&label=release" alt="GitHub release" /></a>
  <img src="https://img.shields.io/badge/platform-Android%20%7C%20macOS%20%7C%20Web-5f9275" alt="支持平台" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-466d89" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/frontend-vanilla%20JS-f5c451" alt="原生 JavaScript" />
</p>

<p align="center">
  <a href="https://aifit.xiaoyunyuan.net"><strong>产品主页</strong></a> ·
  <a href="https://aifit.xiaoyunyuan.net/#start"><strong>快速开始</strong></a> ·
  <a href="https://github.com/yuanxy92/AIFit/releases/latest"><strong>下载安装</strong></a> ·
  <a href="CHANGELOG.md"><strong>更新日志</strong></a>
</p>

---

<p align="center">
  <img src="docs/assets/guide-record.png" width="260" alt="AIFit 记录页" />
  &nbsp;&nbsp;
  <img src="docs/assets/guide-ai.png" width="260" alt="AIFit 模型设置页" />
  &nbsp;&nbsp;
  <img src="docs/assets/guide-sync.png" width="260" alt="AIFit GitHub 同步设置页" />
</p>

<p align="center"><sub>记录训练 · 配置 AI 整理 · 同步到自己的 GitHub 私有仓库</sub></p>

> 模型可以不断迭代，身体也要跟上版本更新。  
> 把更好的身体留给更强的模型。

AIFit 是一个本地优先的个人训练记录工具，面向力量、跑步、骑行和日常身体数据。它把截图/文字录入、AI 结构化、统计趋势、AI 教练和多端同步放在一个简单界面里，数据默认保存在你自己的设备和 GitHub 仓库中。

**当前正式版本：v1.0.2** · [查看变更](CHANGELOG.md) · [下载 Android / macOS](https://github.com/yuanxy92/AIFit/releases/latest)

## 能做什么

| | |
| :--- | :--- |
| **📝 记录与整理**<br>力量组次、有氧距离/时长/配速/心率/步频/分段、体重体脂、备注与原始描述；支持文字、截图与手动修改。 | **📈 统计与趋势**<br>训练容量、周频率、配速心率、步频、估算 1RM、PR、动作趋势、体重体脂、阶段分析和训练分布。 |
| **🤖 AI 辅助**<br>训练解析、截图识别、统计解读、AI 建议、练前处方和 AI 教练对话；可引用具体日期与指标。 | **🔄 同步与安全**<br>按天 JSON 与图片同步到自己的 GitHub 仓库，支持合并重试、同步诊断、回收站、快照恢复与备份导出。 |

## 三步开始

1. **记录训练**  
   直接写训练内容，或上传手表、器械和运动 App 截图；AI 整理成可编辑的结构化记录，确认后再保存。
2. **配置 AI**  
   使用兼容 OpenAI 协议的模型服务，用于训练解析、截图识别、AI 建议、练前处方和教练问答；API Key 只保存在本机。
3. **多端同步**  
   将按日期组织的训练 JSON 和图片同步到自己的 GitHub 私有仓库，手机和电脑通过拉取、提交保持一致。

完整截图和配置步骤见 [产品主页快速开始](https://aifit.xiaoyunyuan.net/#start)。

<details>
<summary><strong>展开完整功能清单</strong></summary>

<br />

- **训练记录**：力量组次、有氧距离/时长/配速/心率/步频/分段、体重体脂、备注与原始描述；支持截图、文字、手动修改、同日合并和待 AI 整理记录后续补全。
- **查询与日历**：训练记录支持常驻搜索、按力量/有氧/身体/有图筛选、日期范围过滤、命中高亮和逐步加载；统计页提供紧凑 12 周训练日历，点击日期先查看当天摘要。
- **统计与趋势**：总览、有氧、力量、身体四个页签；包含训练容量、周频率、配速心率、步频、估算 1RM、PR、动作趋势、体重体脂、阶段分析和训练分布。
- **AI 辅助**：统计页本地速览与 AI 解读、自定义提问、选择记录/统计快照问 AI、AI 教练对话、AI 建议和练前处方；回答可引用具体日期与指标。
- **同步与数据安全**：按天 JSON 与图片的 GitHub 同步、推送前合并与冲突重试、同步诊断、删除回收站、短期撤销、自动快照恢复、JSON 备份导入导出以及 Markdown/CSV 导出。
- **多端与体验**：原生 HTML/CSS/JavaScript 前端，支持浏览器、Android 和 macOS（Tauri）；支持深色/浅色/跟随系统主题与每次冷启动的随机运动启动页。

</details>

## 安装与运行

**直接安装**：前往 [GitHub Releases](https://github.com/yuanxy92/AIFit/releases/latest) 下载 Android APK 或 macOS（Apple Silicon）DMG。公开版不内置个人训练记录，首次打开为空白状态。

**浏览器运行**：前端无构建步骤，可直接启动本地服务：

```bash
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

- 训练数据和截图默认保存在本机，不依赖 AIFit 官方账号或服务器。
- API Key 与 GitHub Token 只保存在本地配置中；导出配置文件时需要自行删除敏感信息。
- GitHub 同步建议使用私有仓库和最小权限 Token。
- 清除应用数据、卸载或更换签名前，请先导出备份或确认数据已同步。

## 参与和反馈

欢迎通过 [GitHub Issues](https://github.com/yuanxy92/AIFit/issues) 反馈问题或提出建议。提交问题前，请先确认日志、截图和配置中不包含个人训练数据、API Key 或 GitHub Token。

## 许可

本项目基于 [MIT License](LICENSE) 开源。

---

<p align="center">
  <a href="https://aifit.xiaoyunyuan.net">产品主页</a> ·
  <a href="https://github.com/yuanxy92/AIFit/releases">下载</a> ·
  <a href="CHANGELOG.md">更新日志</a> ·
  <a href="https://github.com/yuanxy92/AIFit/issues">问题反馈</a>
</p>

<p align="center"><sub>模型可以不断迭代，身体也要跟上版本更新。</sub></p>