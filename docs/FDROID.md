# F-Droid 提交说明

## 当前状态

- 应用包名：`com.yuanxy.crossfit`
- 开源许可证：MIT，见仓库根目录 `LICENSE`
- 源码仓库：<https://github.com/yuanxy92/AIFit>
- 当前 F-Droid 构建标签：`v1.5.1-fdroid.1`（对应版本 `1.5.1`，`versionCode 52`）
- 构建元数据草稿：`fdroid/com.yuanxy.crossfit.yml`
- 分发说明：F-Droid 会从源码重新构建并用 F-Droid 签名，无法直接覆盖已安装的官网 APK；切换前请先导出备份并卸载旧版本。

## 可复现构建

需要：

- JDK 17
- Android SDK Platform 34、Build-Tools 34
- 项目自带 Gradle Wrapper 8.7

在仓库根目录执行：

```bash
cd android
JAVA_HOME=/path/to/jdk-17 ANDROID_HOME=/path/to/android-sdk ./gradlew assembleRelease --no-daemon
```

没有本地发布 keystore 时，构建会输出未签名 APK，供 F-Droid 签名：

```text
android/app/build/outputs/apk/release/app-release-unsigned.apk
```

如果设置了 `AIFIT_ANDROID_KEYSTORE` 或本机存在 `~/.config/aifit/android-update.keystore`，本地构建会沿用原来的发布签名，方便官网 APK 覆盖更新。

## 提交 F-Droid

先向 F-Droid 的 RFP（Request For Packaging）仓库提交申请，附上源码、许可证、构建说明和 `fdroid/com.yuanxy.crossfit.yml`。维护者确认 Android WebView 壳的 Gradle 构建方式后，再把元数据提交到 `fdroiddata` 仓库。

- RFP：<https://gitlab.com/fdroid/rfp/-/issues/new>
- 提交文档：<https://gitlab.com/fdroid/fdroid-website/blob/master/_docs/Submitting_to_F-Droid_Quick_Start_Guide.md>
- 元数据字段：<https://fdroid.gitlab.io/jekyll-fdroid/en/docs/Build_Metadata_Reference/>
