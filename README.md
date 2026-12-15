# AIFit

把一张训练截图和一句话，变成一条能长期统计的训练记录。

不要求手动填完整表单，也不做端侧小模型：文字和截图一起交给多模态 API，识别结果仍可逐项修改后保存。

## 它解决什么

练完拍一张手表或器械的截图，顺手说一句“今天硬拉有点塌腰”，剩下的交给模型：

- 从截图里读出动作、重量、次数、组数、距离、时长、心率、体重体脂
- 把口述的补充并进同一条记录（“最后一组有辅助”“跑步机是室内”）
- 先给一张可改的草稿，确认后才写进数据
- 自动算出当天容量、周训练次数、动作 e1RM 趋势、配速心率、个人最好成绩

## 截图

| 记录：文字 + 截图交给 AI，核对后保存 | 统计：容量、趋势、配速、心率 |
| --- | --- |
| ![记录](docs/screenshots/01-record.png) | ![统计](docs/screenshots/02-stats.png) |
| 建议：本地体检 + AI 教练 | 设置：模型与 GitHub 同步 |
| ![建议](docs/screenshots/03-advice.png) | ![设置](docs/screenshots/04-settings.png) |

## 功能

| 模块 | 做什么 |
| --- | --- |
| 记录 | 上传 1～N 张截图，配合一段文字（可直接用输入法语音转写）→ AI 整理成标准草稿 → 核对、保存 |
| 截图 | 多图自动去重，缩略图可点击放大；删除记录前二次确认 |
| 统计 | 近 7/28/90 天与全部：训练次数、组数、容量、有氧里程与时长、动作趋势、跑步配速/心率、体重、PR |
| 建议 | 规则体检清单（频次、周容量环比、平台期、体重趋势）+ AI 教练（引用具体数字给下一阶段方案） |
| 同步 | 训练 JSON 与截图按日期提交到自己的 GitHub 仓库；增量读取变更文件，拉取/提交均有按钮状态和进度提示 |
| 配置 | 模型 Key、GitHub Token 可整包导出/导入；同签名覆盖安装通常保留 |

## 端

- **Mac / 桌面**：浏览器打开 `app/index.html`（或 `python3 app/serve.py` 起本地服务，带 AI/GitHub 转发代理）
- **Android**：`android/` 是一个最小 WebView 壳，构建出的 APK 直接加载内置前端，AI 与 GitHub 均直连

## 多端使用

一套前端，覆盖手机、桌面和网页：

- **Android**：用 `android/` 构建 APK 侧载安装，截图选择、本地存储、AI/GitHub 直连均可用。
- **macOS / Windows 桌面版**：使用 Tauri 原生壳，得到独立窗口、程序坞/开始菜单图标和本地数据目录，不依赖浏览器标签页。
- **网页版**：`python3 app/serve.py` 启动后浏览器访问，也可部署到任意静态托管。

桌面端配置（AI Key、GitHub Token）保存在系统 WebView 的本地存储中；覆盖安装通常保留，卸载、清除应用数据或更换签名会丢失，重装前请在“设置 → 导出配置”备份。

### 构建桌面端

```bash
npm install
# macOS：需 Xcode Command Line Tools 与 Rust
npm run desktop:build
# 产物：src-tauri/target/release/bundle/macos/AIFit.app 与 dmg/
```

Windows 需在 Windows（或 Windows CI）上安装 Rust、Visual Studio Build Tools 和 WebView2 后执行同一命令，产物为 NSIS `.exe` 安装包；macOS 不能直接交叉构建 Windows 安装包。当前安装包未做 Apple Developer 公证，首次打开如被拦截，可在“系统设置 → 隐私与安全性”中选择“仍要打开”。

## 快速开始

1. 起服务：`cd app && python3 serve.py`，浏览器打开 `http://localhost:8787`
2. 设置 → 模型：填 API 地址、模型名、Key（例：`https://api.deepseek.com` + `deepseek-flash`）
3. 设置 → GitHub 同步：填 `owner`、仓库名、分支、数据目录（如 `data/workouts`），粘一个只授权该库 `Contents: Read and write` 的 fine-grained token
4. 记录页：写一段训练描述或选择截图 → 点“AI 解析文字和截图” → 核对草稿 → 保存；只保存截图和备注也可以。开了自动提交后会同步到 GitHub。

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

- Key 和 Token 只存在本机浏览器或系统 WebView 的本地存储里，不会写进公开代码仓库
- “导出配置”生成的文件包含明文 Key 与 Token，别外发
- 配置的 GitHub 仓库可以是私有仓库；截图二进制会通过 GitHub Contents API 上传到该仓库的 `data/workouts/images/`，日期 JSON 保存图片元数据
- 删除训练记录会要求确认，并清理本机图片缓存；远端图片文件不会随整日记录立即批量删除
- APK 为 debug 签名，用于自用侧载；同包名、同签名覆盖安装通常保留数据，卸载、清除应用数据或更换签名会丢失，重装前先导出配置

## 仓库结构

```text
app/            前端（原生 JS，无构建步骤，也可作为网页/PWA 使用）
android/        Android WebView 壳工程
src-tauri/      macOS / Windows 桌面端 Tauri 壳
docs/screenshots/  README 截图（演示数据）
```

公开仓库不包含个人训练数据、截图、Key 或 Token。真实记录和图片同步到你自己配置的 GitHub 仓库；该仓库可以设为私有。