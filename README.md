# AIFit

把一张训练截图和一句话，变成一条能长期统计的训练记录。

不做手动录入表单，不做离线小模型：所有识别、解析、建议都走多模态 API，一个模型全包。

## 它解决什么

练完拍一张手表或器械的截图，顺手说一句“今天硬拉有点塌腰”，剩下的交给模型：

- 从截图里读出动作、重量、次数、组数、距离、时长、心率、体重体脂
- 把口述的补充并进同一条记录（“最后一组有辅助”“跑步机是室内”）
- 先给一张可改的草稿，确认后才写进数据
- 自动算出当天容量、周训练次数、动作 e1RM 趋势、配速心率、个人最好成绩

## 截图

| 记录：选图自动识别，确认后保存 | 统计：容量、趋势、配速、心率 |
| --- | --- |
| ![记录](docs/screenshots/01-record.png) | ![统计](docs/screenshots/02-stats.png) |
| 建议：本地体检 + AI 教练 | 设置：模型与 GitHub 同步 |
| ![建议](docs/screenshots/03-advice.png) | ![设置](docs/screenshots/04-settings.png) |

## 功能

| 模块 | 做什么 |
| --- | --- |
| 记录 | 上传 1～N 张截图 + 语音/文字补充 → AI 识别 → 草稿核对 → 保存 |
| 统计 | 近 7/28/90 天与全部：训练次数、组数、容量、有氧里程与时长、动作趋势、跑步配速/心率、体重、PR |
| 建议 | 规则体检清单（频次、周容量环比、平台期、体重趋势）+ AI 教练（引用具体数字给下一阶段方案） |
| 同步 | 一天一个 JSON 文件提交到 GitHub 仓库，多设备靠仓库对齐，提交历史即版本库 |
| 配置 | 模型 Key、GitHub Token 可整包导出/导入，换手机不用重填 |

## 端

- **Mac / 桌面**：浏览器打开 `app/index.html`（或 `python3 app/serve.py` 起本地服务，带 AI/GitHub 转发代理）
- **Android**：`android/` 是一个最小 WebView 壳，构建出的 APK 直接加载内置前端，AI 与 GitHub 均直连

## 多端使用

一套前端，三种用法：

- **Android**：用 `android/` 构建出的 APK 直接安装（debug 签名，可侧载），截图选择、本地存储、AI/GitHub 直连都可用。
- **网页（Mac / Windows / Linux）**：`python3 app/serve.py` 起本地服务，浏览器打开即可；也可以部署到任意静态托管。
- **Mac / Windows 桌面应用形态**：不用额外打包，直接把网页“安装”成 PWA，得到独立窗口、Dock/开始菜单图标和离线外壳：
  - macOS Safari：文件 → 添加到程序坞；Chrome/Edge：地址栏右侧“安装”图标。
  - Windows Edge/Chrome：设置 → 应用 → 将此站点安装为应用。

PWA 的数据仍在各自浏览器的本地存储里；换浏览器或重装前用“导出配置”备份 Key 与 Token。

> 如果你需要真正的 `.app` / `.exe` 安装包（而不是 PWA），可以再套一层 Tauri（WebView2/WKWebView）或 Electron；Android 已经是原生 WebView 壳。Windows 安装包需要在 Windows 或 CI 上构建。

## 快速开始

1. 起服务：`cd app && python3 serve.py`，浏览器打开 `http://localhost:8787`
2. 设置 → 模型：填 API 地址、模型名、Key（例：`https://api.deepseek.com` + `deepseek-flash`）
3. 设置 → GitHub 同步：填 `owner`、仓库名、分支、数据目录（如 `data/workouts`），粘一个只授权该库 `Contents: Read and write` 的 fine-grained token
4. 记录页：上传截图 → 补一句话 → “AI 识别并记录” → 核对 → 保存（开了自动提交就会直接进仓库）

## 数据格式

一天一个文件，路径 `data/workouts/YYYY/MM/YYYY-MM-DD.json`：

```json
{
  "schema": 1,
  "date": "2026-12-15",
  "source": { "file": "app", "heading": "## 2026-12-15", "raw": ["- 深蹲：100 kg×5×3"] },
  "sessions": [
    {
      "id": "2026-12-15-strength",
      "kind": "strength",
      "strength": [
        { "exercise": "深蹲", "group": "腿", "perSide": false,
          "sets": [{ "weight": 100, "reps": 5, "sets": 3, "note": "" }], "note": "" }
      ]
    }
  ],
  "body": { "weight": null, "bodyfat": null },
  "notes": [],
  "images": []
}
```

同目录的 `_index.json` 是月汇总，`data/workouts/index.json` 是根索引，均由 App 自动重建。有氧在 `sessions[].cardio[]`，字段为 `kind/distanceKm/sec/hrAvg/hrMax/kcal`。

## 构建 Android APK

需要 JDK 17、Android SDK（platform 34、build-tools 34）、Gradle 8.7。

```bash
cd android
JAVA_HOME=/path/to/jdk-17 GRADLE_USER_HOME=/path/to/gradle-home gradle assembleDebug
# 产物：app/build/outputs/apk/debug/app-debug.apk
```

`syncWebAssets` 任务会在构建前把仓库根目录的 `app/` 拷进 `src/main/assets/www`，所以改前端只需重新构建，不用手动同步。

## 隐私与边界

- Key 和 Token 只存在本机浏览器的 localStorage / WebView 存储里，不上传
- “导出配置”生成的文件包含明文 Key 与 Token，别外发
- 截图目前只留在本机（IndexedDB），`images` 字段只记录已有引用，尚未上传到仓库
- APK 为 debug 签名，用于自用侧载；换签名或卸载重装会清掉本地数据，重装前先导出配置

## 仓库结构

```
app/            PWA 前端（原生 JS，无构建步骤）
android/        WebView 壳工程
```

训练数据不放这里，单独放一个私有仓库，通过设置里的 owner/repo 指过去。