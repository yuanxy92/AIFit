# F-Droid RFP 申请文案

提交地址：<https://gitlab.com/fdroid/rfp/-/issues/new>

标题：

```text
AIFit (com.yuanxy.crossfit) — 本地优先的健身与跑步训练记录工具
```

正文：

```markdown
### 应用信息

- 应用名称：AIFit
- 包名：`com.yuanxy.crossfit`
- 源码仓库：https://github.com/yuanxy92/AIFit
- 许可证：MIT（https://github.com/yuanxy92/AIFit/blob/main/LICENSE）
- 官网：https://aifit.xiaoyunyuan.net
- 发布页：https://github.com/yuanxy92/AIFit/releases
- 问题反馈：https://github.com/yuanxy92/AIFit/issues
- 目标构建标签：`v1.5.1-fdroid.1`
- 版本：`1.5.1`（versionCode 52）
- 构建元数据草稿：https://github.com/yuanxy92/AIFit/blob/main/fdroid/com.yuanxy.crossfit.yml
- 构建说明：https://github.com/yuanxy92/AIFit/blob/main/docs/FDROID.md

### 应用简介

AIFit 是一个本地优先的个人健身、力量与跑步训练记录工具。支持截图、语音和文字录入，训练统计与图表，AI 教练、训练建议和半马备赛计划，以及可选的 GitHub 私有仓库同步。

AI 功能由用户自行配置兼容 OpenAI 协议的模型 API Key，不依赖官方账号或服务器。应用没有广告、埋点或 Google Play Services 依赖，也不包含个人训练数据。

### 构建说明

Android 版是独立的 WebView 壳，源码位于 `android/`，不是 Tauri Rust 构建。构建只需要：

- JDK 17
- Android SDK Platform 34、Build-Tools 34
- 仓库自带 Gradle Wrapper 8.7

```bash
cd android
JAVA_HOME=/path/to/jdk-17 ANDROID_HOME=/path/to/android-sdk ./gradlew assembleRelease --no-daemon
```

没有本地 keystore 时会输出 `android/app/build/outputs/apk/release/app-release-unsigned.apk`，可供 F-Droid 签名。已从公开标签 `v1.5.1-fdroid.1` 重新克隆验证构建通过。

### 需要说明的点

- `NonFreeNet`：GitHub 同步和用户自选的大模型 API 是可选功能，会访问非自由网络服务。
- 应用内更新默认只检查版本，下载和安装需要用户确认；F-Droid 版本是否关闭内置更新器，愿意按维护者建议调整。
- 首次从官网 APK 切换到 F-Droid 版本时签名不同，需要先导出数据并卸载旧版本。
