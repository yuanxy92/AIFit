# 发布、更新与开源分发

核心原则：**只有用户明确说“构建/打包/发布”时才执行出包**。普通改动默认只交付本地文件。本文件用于真正进入发布流程时。

## 1. 发布前同步

- 选定版本号 `x.y.z`，确认这版的主问题与范围。
- 同时更新所有版本位置：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json`、Android `versionCode`/`versionName`、`app/index.html`、`app/sw.js` 缓存名、测试中的版本断言。
- 更新 `CHANGELOG.md`、README 版本号、产品主页和发布说明。
- 跑完整测试（如 `npm test`）；版本一致性测试要覆盖上述文件。
- 检查工作区：确认无个人数据、Token、Key、签名文件、缓存产物。

## 2. 桌面端（Tauri / macOS）

- 首次安装包：DMG。
- 自动更新包：`.app.tar.gz` + `.sig`；`latest.json` 放更新清单。
- 签名私钥放用户目录或环境变量，不入库：
  - 典型位置：`~/.config/<app>/updater.key`
  - 构建命令读取环境变量或默认私钥路径。
- 更新清单中下载地址优先指向自己的 GitHub Pages 镜像；客户端失败时可回退 GitHub Release。
- 未使用 Apple Developer ID 签名/公证时，首次从 DMG 打开仍可能触发 Gatekeeper 提示；自动更新只负责后续版本。

## 3. Android（WebView 壳）

- 静态资源打进壳内；构建使用固定 Gradle Wrapper 版本，并在 `gradle-wrapper.properties` 写官方 `distributionSha256Sum`。
- 发布 APK 使用固定签名 keystore；换签名会导致无法覆盖安装，必须备份密钥。
- App 内更新流程：检查版本 → 下载 APK（优先镜像，失败回退 Release）→ 校验 SHA-256 → `FileProvider` 调起系统安装器。
- Android 8.0+ 首次需要“安装未知应用”权限；取消安装后应可重新发起。
- 只用 debug/unsigned 包做验证时，不要覆盖官网签名包。
- Service Worker 缓存名随版本提升，避免 WebView 加载旧前端。

## 4. Release 资产与镜像

典型产物：

```text
dist/
  <App>-<ver>-mac-arm64.dmg
  <App>-<ver>-mac-arm64.app.tar.gz
  <App>-<ver>-mac-arm64.app.tar.gz.sig
  <App>-<ver>-android.apk
  <App>-<ver>-SHA256SUMS.txt
  latest.json
  mirror/                     # 可直接复制到 gh-pages 的 downloads/
```

发布步骤：

1. 构建桌面端与 Android 正式包。
2. 运行发布清单脚本整理产物、生成校验和与 `latest.json`。
3. 把 `mirror/` 复制到主页仓库 `gh-pages` 的下载目录并推送。
4. 在 GitHub 创建正式 Release（tag `v<ver>`，不勾 draft/prerelease），上传 APK、DMG、更新包、`.sig`、`SHA256SUMS`、`latest.json`。
5. 校验官网镜像和 Release 资产 SHA-256 一致；确认 `latest.json` 可访问且指向正确版本。

如果客户端优先走镜像：在客户端保留回退逻辑；下载后必须校验哈希/签名，失败不得安装。

## 5. 开源与 F-Droid

开源最小集：

- `LICENSE`（如 MIT）、公开源码仓库、公开 tag（如 `v<ver>`）。
- 可复现构建说明：工具链版本、Gradle Wrapper、无签名构建路径。
- `seed.js` 为空；不携带个人数据、API Key、GitHub Token、keystore、更新私钥。
- README 写清：本地优先、自带 Key、同步到用户自己的仓库、数据导出方式。
- 公开主页与 README 同步，截图使用统一配色。

提交 F-Droid 前：

- 先走 RFP（Request for Packaging），附源码、许可证、构建说明、包名、版本号与构建草稿。
- 提供 `fastlane/metadata/android/<locale>/`：标题、简短/完整描述、`changelogs/<versionCode>.txt`、图标、手机截图。
- Gradle Wrapper 发行包写 `distributionSha256Sum`，避免 `insecure-gradlew`。
- 维护 F-Droid 构建元数据时固定源码 tag；F-Droid 会重新签名，不能覆盖官网 APK，切换前需导出备份并卸载旧版。
- 每次发布同步 Fastlane 更新日志与截图，避免商店页面落后于源码。

## 6. 双语文档与截图

- 应用内：界面文案集中到 `i18n.js`；切换语言后刷新；AI 生成的历史内容保持原语言。
- 文档层：中文 README 与英文 README 同步维护、互相链接；主页提供语言切换。
- 截图：
  - 手机截图统一视口（如 390×844 @2x，输出 780×1688）。
  - 一套截图只选一种配色风格，不要混用主题。
  - 使用演示数据，不能出现真实个人数据或真实密钥。
  - 截取完整的关键卡片；避免被底部导航遮住文字或按钮。
  - 更新图片后可加版本查询参数（如 `?v=156`）绕过缓存，并确认线上文件哈希。
- 商店/README 截图与主页截图保持一致，减少维护分叉。

## 7. 发布后验证

- [ ] GitHub Release 为正式发布，资产齐全，tag 指向发布提交。
- [ ] 官网主页显示新版本与正确下载链接。
- [ ] `downloads/latest.json` 返回正确版本和镜像 URL。
- [ ] 下载镜像 APK/DMG 的 SHA-256 与清单一致。
- [ ] Android 更新检查、下载、校验、安装器调起正常；失败可回退。
- [ ] macOS 更新检查读取 `latest.json`，签名校验通过。
- [ ] 公开仓库无敏感文件；公开 tag 可干净克隆并构建。
- [ ] F-Droid RFP/元数据中的版本、版本码、tag、截图已更新。

## 8. 不要做

- 不要在未要求时自动构建/上传/发布。
- 不要把签名私钥、keystore、Token、API Key 写入仓库或示例配置。
- 不要只更新主页却忘记 GitHub README、Fastlane 元数据或发布时间线。
- 不要用未通过校验的包覆盖已安装版本。