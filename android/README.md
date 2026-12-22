# Android 版（WebView 壳）

把 `app/` 的静态页面装进一个最小 Android 工程，产出一个可侧载的 APK。没有用 Capacitor，只依赖 `androidx.webkit` 的 `WebViewAssetLoader`。

## 为什么是 WebView

`app/` 是零依赖的静态站点。用 `WebViewAssetLoader` 把资源以 `https://appassets.androidplatform.net/assets/www/` 提供，页面就处在安全上下文里，localStorage、IndexedDB、直接调外部 API 都正常，不需要再起本地服务器。

代价是没有 `/proxy` 和 `/gh` 两个转发端点，所以 APK 里：

- AI 调用直连 `https://api.deepseek.com`（DeepSeek 与 GitHub 都返回了允许跨域的响应头，已在 macOS 侧用 OPTIONS 实测）；
- GitHub 同步直连 `api.github.com`；
- 不注册 service worker（资源本来就在本地）。

这三条由 `app/js/app.js` 里的 `APK_MODE` 判定：`location.host === 'appassets.androidplatform.net'`。

## 构建

需要 JDK 17、Android SDK（platform 34 + build-tools 34）、Gradle 8.7。本机工具链放在 `~/android-dev/`（JDK、SDK、Gradle，均不进仓库），`android/local.properties` 指向它。

```bash
cd android
JAVA_HOME=~/android-dev/jdk-17.0.21.1+2/Contents/Home \
GRADLE_USER_HOME=~/android-dev/gradle-home \
~/android-dev/gradle-8.7/bin/gradle assembleRelease --no-daemon
```

产物：`android/app/build/outputs/apk/release/app-release.apk`（通过 `npm run release:manifest` 会整理为 `dist/AIFit-<version>-android.apk`）。

`preBuild` 会跑 `syncWebAssets`，把 `../app` 同步进 `app/src/main/assets/www`（排除 `docs/`、`serve.py`、`README.md`、`sw.js`）。改了网页代码直接重新构建即可，不用手动拷贝。

## 安装与签名

1. 手机打开「设置 → 关于手机」，连点版本号开启开发者选项，再打开「USB 调试」。
2. 数据线连接 Mac，`adb install -r "dist/AIFit-<version>-android.apk"`；或者把 APK 传到手机（AirDrop/网盘/微信文件传输助手之外的方式），点开允许「安装未知来源应用」。

1.1.0 起支持 App 内自动更新：`UpdaterBridge` 从 GitHub Release 下载 APK、校验 SHA-256 后调起系统安装器。Android 系统要求更新包与已安装版本使用同一签名证书，因此 `release` 构建固定使用 `~/.config/aifit/android-update.keystore`（可用 `AIFIT_ANDROID_KEYSTORE` 覆盖；未找到时回退到 `~/.android/debug.keystore`），其证书与原 debug 签名一致，可直接覆盖旧版本。**请务必备份这份 keystore**，换签名后只能卸载重装；完整发布流程见 [自动更新说明](../docs/AUTO_UPDATE.md)。

## 已知限制

- 手机与 Mac 数据不互通：APK 用自己 WebView 的 localStorage + IndexedDB，靠「设置 → GitHub 同步」对齐。
- 目前写的仍是 `data/workouts/app-sync.json` 单文件，不是按天格式；切换计划见仓库根目录 `MIGRATION.md` 第 10 节。
- AI 解析需要你在设置页填 DeepSeek 的 key，且模型要支持读图才能解析截图；`deepseek-chat` 只支持文本，上传截图会被拦下。
- 图标用的是 `app/icons/icon-512.png` 直接当 `@drawable/ic_launcher`，没有做自适应图标，部分启动器上可能显示白底方图。