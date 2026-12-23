# 自动更新

AIFit 1.1.0 起，macOS 桌面端和 Android 端支持在 App 内检查、下载并安装新版本；浏览器版仍由 Service Worker 自动更新，不需要手动安装。

## 工作方式

### macOS（Tauri 桌面端）

- 使用官方 `tauri-plugin-updater`。
- 构建时生成 `AIFit.app.tar.gz` 和签名文件 `.sig`；同时继续生成 DMG 供首次安装。
- 更新清单是 Release 附件 `latest.json`，App 默认读取：
  `https://github.com/yuanxy92/AIFit/releases/latest/download/latest.json`
- 清单里的更新包地址指向官网镜像 `https://aifit.xiaoyunyuan.net/downloads/`，避免部分网络下 GitHub Release 资产 CDN（`release-assets.githubusercontent.com`）下载失败。
- 检查到新版本后，App 下载更新包、校验签名、替换应用并自动重启。
- `src-tauri/tauri.conf.json` 中的 `plugins.updater.pubkey` 是公钥，可以提交到仓库；私钥不进入仓库。

### Android

- 前端通过 GitHub Release API 检查最新正式版本（`/releases/latest`），选择 `AIFit-<version>-android.apk`，读取 GitHub 提供的 `sha256` 摘要。
- 下载优先走官网镜像 `https://aifit.xiaoyunyuan.net/downloads/AIFit-<version>-android.apk`，失败时自动回退 GitHub Release 地址；两个来源都必须通过 SHA-256 校验。
- 原生桥 `UpdaterBridge` 负责下载 APK 到应用缓存、校验 SHA-256、通过 `FileProvider` 调起系统安装器。
- Android 8.0 及以上首次需要允许 AIFit「安装未知应用」；授权后返回 App 会自动继续安装。
- 只有同一个签名证书签出的 APK 才能覆盖安装，因此发布用签名密钥必须固定并备份。

## 签名密钥（不要提交到仓库）

本机默认位置：

| 密钥 | 用途 | 默认位置 |
| :--- | :--- | :--- |
| Tauri updater 私钥 | 给 macOS 更新包签名 | `~/.config/aifit/updater.key` |
| Android 更新签名 keystore | 给后续 APK 签名，保持覆盖安装兼容 | `~/.config/aifit/android-update.keystore` |

- `npm run desktop:build` 默认读取 `~/.config/aifit/updater.key`；也可以通过环境变量 `TAURI_SIGNING_PRIVATE_KEY` 指定。
- Android 构建优先读取 `AIFIT_ANDROID_KEYSTORE`，其次 `~/.config/aifit/android-update.keystore`，最后才回退到 `~/.android/debug.keystore`；默认别名 `androiddebugkey`，默认口令 `android`，可用 `AIFIT_ANDROID_KEY_ALIAS` / `AIFIT_ANDROID_KEYSTORE_PASSWORD` / `AIFIT_ANDROID_KEY_PASSWORD` 覆盖。
- 当前 `android-update.keystore` 与原 debug 签名证书一致，因此从旧版 debug APK 可以直接升级。请把这两份密钥备份到安全位置；**丢失 Tauri 私钥会导致后续 macOS 自动更新失效，更换 Android 签名会导致无法覆盖安装，只能手动卸载重装。**

## 发布步骤

1. 同步版本号（`package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json`、`android/app/build.gradle`、`app/index.html`、Service Worker 缓存名），先运行 `npm test` 确认版本一致性。
2. 构建桌面端：`npm run desktop:build`。产物在 `src-tauri/target/release/bundle/`；DMG 用于首次安装，`.app.tar.gz` 和 `.sig` 用于自动更新。
3. 构建 Android 正式包，例如 `gradle -p android assembleRelease`（或 Android Studio 的 release 构建）。产物在 `android/app/build/outputs/apk/release/app-release.apk`。
4. 整理发布目录并生成清单：

   ```bash
   npm run release:manifest -- --notes "本次更新说明"
   ```

   脚本会把产物整理成：
   - `dist/AIFit-<version>-mac-arm64.dmg`
   - `dist/AIFit-<version>-mac-arm64.app.tar.gz`
   - `dist/AIFit-<version>-mac-arm64.app.tar.gz.sig`
   - `dist/AIFit-<version>-android.apk`
   - `dist/latest.json`（更新包地址指向官网镜像）
   - `dist/AIFit-<version>-SHA256SUMS.txt`
   - `dist/mirror/`（可直接复制到官网 `downloads/` 的镜像文件）

5. 把 `dist/mirror/` 中的文件复制到主页仓库 `gh-pages` 分支的 `downloads/` 目录并推送，确认官网可访问：
   `https://aifit.xiaoyunyuan.net/downloads/latest.json`
   以及对应版本的 APK、DMG、`.app.tar.gz`、`.sig` 与校验文件。

6. 在 GitHub 创建**正式 Release**（tag `v<version>`，不要勾选 prerelease / draft），上传上述 `dist/` 中的 `AIFit-<version>-*` 与 `latest.json`。
   - `latest.json` 必须是 Release 附件，Tauri updater 才能读取。
   - Android 通过 Release API 获取 APK 与 SHA-256，不需要额外清单。
   - 镜像中的文件必须与 Release 附件保持一致，否则校验会失败。

## 首次安装限制

- macOS 未使用 Apple Developer ID 签名和公证时，第一次从 DMG 安装仍可能触发 Gatekeeper 提示；这是系统首次安装校验，自动更新只解决后续版本不再反复从浏览器下载的问题。
- Android 首次安装仍需允许未知来源；之后的 App 内更新会沿用系统安装器确认。
- 自动检查在启动后静默执行，每天最多成功检查一次；设置页「关于」始终可以手动检查更新。