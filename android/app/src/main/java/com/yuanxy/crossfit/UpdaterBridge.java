package com.yuanxy.crossfit;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * App 内更新桥：下载 GitHub Release 的 APK、校验 SHA-256，再交给系统安装器。
 * 只接受本项目 Release 地址，避免页面被注入时下载任意来源的安装包。
 */
public class UpdaterBridge {
    private static final String UPDATE_URL_PREFIX =
            "https://github.com/yuanxy92/AIFit/releases/download/";
    private static final String MIRROR_URL_PREFIX =
            "https://aifit.xiaoyunyuan.net/downloads/";
    private static final Pattern SHA256_PATTERN = Pattern.compile("^[0-9a-f]{64}$");
    private static final String RELEASE_LATEST_API =
            "https://api.github.com/repos/yuanxy92/AIFit/releases/latest";
    private static final String RELEASE_LATEST_PAGE =
            "https://github.com/yuanxy92/AIFit/releases/latest";
    private static final String RELEASE_DOWNLOAD_BASE =
            "https://github.com/yuanxy92/AIFit/releases/download/";
    private static final int CONNECT_TIMEOUT_MS = 20000;
    private static final int READ_TIMEOUT_MS = 60000;
    private static final int CHECK_CONNECT_TIMEOUT_MS = 5000;
    private static final int CHECK_READ_TIMEOUT_MS = 6000;

    private final Activity activity;
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private volatile boolean downloading;
    private volatile boolean awaitingPermission;
    private volatile boolean awaitingInstallConfirm;
    private volatile String pendingApkPath;
    private volatile String pendingVersion;

    public UpdaterBridge(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    @JavascriptInterface
    public String getAppVersion() {
        try {
            PackageInfo info = activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
            return info.versionName == null ? "" : info.versionName;
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public void startCheckLatestRelease() {
        executor.execute(() -> {
            String result = fetchLatestReleaseSync();
            try {
                String script = "window.__aifitUpdateNativeCheck && window.__aifitUpdateNativeCheck("
                        + JSONObject.quote(result) + ");";
                main.post(() -> {
                    if (web != null) web.evaluateJavascript(script, null);
                });
            } catch (Exception ignored) {}
        });
    }

    private String fetchLatestReleaseSync() {
        try {
            String api = httpGetText(RELEASE_LATEST_API, "application/vnd.github+json",
                    CHECK_CONNECT_TIMEOUT_MS, CHECK_READ_TIMEOUT_MS);
            if (api != null && api.contains("\"tag_name\"")) return api;
        } catch (Exception ignored) {
            // API 不可达时改用 github.com 发布页和校验文件，兼容只代理 github.com 的网络。
        }
        try {
            return fetchReleaseViaPage();
        } catch (Exception e) {
            try {
                JSONObject err = new JSONObject();
                String message = e.getMessage();
                if (message == null || message.trim().isEmpty()) {
                    message = "检查更新失败，请检查网络后重试";
                }
                err.put("error", message);
                return err.toString();
            } catch (Exception ignored) {
                return "{\"error\":\"检查更新失败，请检查网络后重试\"}";
            }
        }
    }

    @JavascriptInterface
    public String getPendingVersion() {
        return pendingVersion == null ? "" : pendingVersion;
    }

    @JavascriptInterface
    public boolean canInstallPackages() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        return activity.getPackageManager().canRequestPackageInstalls();
    }

    @JavascriptInterface
    public boolean isDownloading() {
        return downloading;
    }

    @JavascriptInterface
    public boolean hasPendingUpdate() {
        String path = pendingApkPath;
        return path != null && new File(path).isFile();
    }

    @JavascriptInterface
    public void downloadAndInstall(String primaryUrl, String fallbackUrl, String sha256, String version) {
        if (downloading) {
            emitError("正在下载更新，请稍候");
            return;
        }
        List<String> candidates = new ArrayList<>();
        addAllowedUrl(candidates, primaryUrl);
        addAllowedUrl(candidates, fallbackUrl);
        if (candidates.isEmpty()) {
            emitError("更新地址无效");
            return;
        }
        final String expected = normalizeSha256(sha256);
        if (expected == null) {
            emitError("更新包缺少有效的 SHA-256 校验值");
            return;
        }
        final String safeVersion = sanitizeVersion(version);
        if (safeVersion.isEmpty()) {
            emitError("更新版本号无效");
            return;
        }

        downloading = true;
        awaitingPermission = false;
        emitEvent("start", safeVersion, 0, 0, -1, "开始下载");

        executor.execute(() -> {
            try {
                File dir = new File(activity.getCacheDir(), "updates");
                if (!dir.exists() && !dir.mkdirs()) {
                    throw new Exception("无法创建更新缓存目录");
                }
                cleanOldFiles(dir);
                File target = new File(dir, "AIFit-" + safeVersion + ".apk");
                File part = new File(dir, target.getName() + ".part");
                Exception lastError = null;
                for (int i = 0; i < candidates.size(); i++) {
                    String candidate = candidates.get(i);
                    if (i > 0) {
                        emitEvent("progress", safeVersion, 0, -1, -1,
                                "官网镜像下载失败，正在切换 GitHub 重试");
                    }
                    try {
                        long received = downloadApkFile(candidate, part, expected, safeVersion);
                        if (target.exists() && !target.delete()) {
                            throw new Exception("无法覆盖旧安装包");
                        }
                        if (!part.renameTo(target)) {
                            throw new Exception("无法保存安装包");
                        }
                        pendingApkPath = target.getAbsolutePath();
                        pendingVersion = safeVersion;
                        downloading = false;
                        emitEvent("downloaded", safeVersion, received, received, 100,
                                "下载完成，准备安装");
                        main.post(this::tryInstallPending);
                        return;
                    } catch (Exception e) {
                        lastError = e;
                        //noinspection ResultOfMethodCallIgnored
                        part.delete();
                    }
                }
                throw lastError == null ? new Exception("下载更新失败，请稍后重试") : lastError;
            } catch (Exception e) {
                downloading = false;
                String message = e.getMessage();
                if (e instanceof IOException) {
                    message = "下载更新失败，官网镜像和 GitHub 均不可用，请检查网络后重试";
                } else if (message == null || message.trim().isEmpty()) {
                    message = "下载更新失败，请检查网络后重试";
                }
                emitError(message);
            }
        });
    }

    private long downloadApkFile(String url, File part, String expected, String version)
            throws Exception {
        HttpURLConnection conn = null;
        InputStream in = null;
        FileOutputStream out = null;
        try {
            if (part.exists() && !part.delete()) {
                throw new Exception("无法清理旧的下载文件");
            }
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(url.startsWith(MIRROR_URL_PREFIX) ? 12000 : CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("Accept", "application/octet-stream");
            conn.setRequestProperty("User-Agent", "AIFit-Android/" + version);

            int code = conn.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) {
                throw new Exception("下载失败（HTTP " + code + "）");
            }
            long total = conn.getContentLengthLong();
            if (total == 0) total = -1;

            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            in = conn.getInputStream();
            out = new FileOutputStream(part);
            byte[] buffer = new byte[16 * 1024];
            long received = 0;
            long lastEmit = 0;
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
                digest.update(buffer, 0, read);
                received += read;
                long now = System.currentTimeMillis();
                if (now - lastEmit >= 120 || (total > 0 && received >= total)) {
                    lastEmit = now;
                    int percent = total > 0 ? (int) Math.min(100, received * 100 / total) : -1;
                    emitEvent("progress", version, received, total, percent, "");
                }
            }
            out.flush();
            out.close();
            out = null;
            in.close();
            in = null;

            String actual = toHex(digest.digest());
            if (!expected.equals(actual)) {
                throw new Exception("安装包校验失败，请重试");
            }
            return received;
        } finally {
            try { if (out != null) out.close(); } catch (Exception ignored) {}
            try { if (in != null) in.close(); } catch (Exception ignored) {}
            if (conn != null) conn.disconnect();
        }
    }

    private static void addAllowedUrl(List<String> candidates, String url) {
        if (url == null || url.contains("..") || !url.endsWith(".apk")) return;
        if (!url.startsWith(MIRROR_URL_PREFIX) && !url.startsWith(UPDATE_URL_PREFIX)) return;
        if (!candidates.contains(url)) candidates.add(url);
    }

    @JavascriptInterface
    public boolean installPending() {
        main.post(this::tryInstallPending);
        return hasPendingUpdate();
    }

    @JavascriptInterface
    public void openInstallPermissionSettings() {
        openInstallPermissionSettingsInternal(true);
    }

    public void onResume() {
        if (awaitingInstallConfirm) {
            awaitingInstallConfirm = false;
            String current = getAppVersion();
            if (pendingVersion != null && !pendingVersion.equals(current)) {
                emitEvent("install_cancelled", pendingVersion, 0, 0, -1,
                        "未完成安装，可重新点击“更新”继续");
            }
        }
        if (!awaitingPermission) return;
        awaitingPermission = false;
        if (!hasPendingUpdate()) return;
        if (canInstallPackages()) {
            main.post(this::tryInstallPending);
        } else {
            emitEvent("permission_required", pendingVersion == null ? "" : pendingVersion,
                    0, 0, -1, "未获得安装权限，请点击“继续安装”重试");
        }
    }

    public void destroy() {
        executor.shutdownNow();
    }

    private void tryInstallPending() {
        String path = pendingApkPath;
        if (path == null) {
            emitError("没有可安装的更新包");
            return;
        }
        File apk = new File(path);
        if (!apk.isFile()) {
            pendingApkPath = null;
            emitError("更新包已不存在，请重新下载");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !activity.getPackageManager().canRequestPackageInstalls()) {
            openInstallPermissionSettingsInternal(true);
            return;
        }
        try {
            Uri apkUri = FileProvider.getUriForFile(
                    activity, activity.getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            intent.setClipData(ClipData.newRawUri("apk", apkUri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            awaitingInstallConfirm = true;
            activity.startActivity(intent);
            emitEvent("installer_started", pendingVersion == null ? "" : pendingVersion,
                    0, 0, -1, "已打开系统安装器，请确认安装（如出现 Google Play 保护检查，请选择“仍然安装”）");
        } catch (ActivityNotFoundException e) {
            awaitingInstallConfirm = false;
            emitError("系统没有可用的安装器");
        } catch (Exception e) {
            awaitingInstallConfirm = false;
            emitError("无法打开系统安装器：" + (e.getMessage() == null ? "未知错误" : e.getMessage()));
        }
    }

    private void openInstallPermissionSettingsInternal(boolean emit) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            tryInstallPending();
            return;
        }
        awaitingPermission = true;
        if (emit) {
            emitEvent("permission_required", pendingVersion == null ? "" : pendingVersion,
                    0, 0, -1, "请允许 AIFit 安装未知应用，授权后会自动继续");
        }
        try {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
        } catch (Exception e) {
            awaitingPermission = false;
            emitError("无法打开安装权限设置，请手动在系统设置中允许安装未知应用");
        }
    }

    private void emitError(String message) {
        downloading = false;
        String version = pendingVersion == null ? "" : pendingVersion;
        emitEvent("error", version, 0, 0, -1, message == null ? "更新失败" : message);
    }

    private void emitEvent(String type, String version, long received, long total,
                           int percent, String message) {
        if (web == null) return;
        try {
            JSONObject obj = new JSONObject();
            obj.put("type", type);
            obj.put("version", version == null ? "" : version);
            obj.put("received", received);
            obj.put("total", total);
            obj.put("percent", percent);
            obj.put("message", message == null ? "" : message);
            String script = "window.__aifitUpdateEvent && window.__aifitUpdateEvent("
                    + obj.toString() + ");";
            main.post(() -> {
                if (web != null) web.evaluateJavascript(script, null);
            });
        } catch (Exception ignored) {}
    }

    private static String fetchReleaseViaPage() throws Exception {
        String tag = resolveLatestTag();
        String version = tag.startsWith("v") || tag.startsWith("V") ? tag.substring(1) : tag;
        String apkName = "AIFit-" + version + "-android.apk";
        String sumsName = "AIFit-" + version + "-SHA256SUMS.txt";
        String base = RELEASE_DOWNLOAD_BASE + tag + "/";
        String sums = httpGetText(base + sumsName, "text/plain",
                CHECK_CONNECT_TIMEOUT_MS, CHECK_READ_TIMEOUT_MS);
        String sha = parseChecksum(sums, apkName);
        if (sha.isEmpty()) throw new Exception("未找到安装包校验信息");

        JSONObject asset = new JSONObject();
        asset.put("name", apkName);
        asset.put("browser_download_url", base + apkName);
        asset.put("digest", "sha256:" + sha);
        asset.put("size", 0);
        JSONArray assets = new JSONArray();
        assets.put(asset);
        JSONObject release = new JSONObject();
        release.put("tag_name", tag);
        release.put("body", "");
        release.put("published_at", "");
        release.put("assets", assets);
        return release.toString();
    }

    private static String resolveLatestTag() throws Exception {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(RELEASE_LATEST_PAGE).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(CHECK_CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(CHECK_READ_TIMEOUT_MS);
            conn.setRequestProperty("Accept", "text/html");
            conn.setRequestProperty("User-Agent", "AIFit-Android");
            int code = conn.getResponseCode();
            String location = conn.getHeaderField("Location");
            if (location == null && code == HttpURLConnection.HTTP_OK) {
                location = conn.getURL().toString();
            }
            if (location == null) throw new Exception("检查更新失败（HTTP " + code + "）");
            Matcher matcher = Pattern.compile("/releases/tag/([^/?#&]+)").matcher(location);
            if (!matcher.find()) throw new Exception("无法识别最新版本");
            return matcher.group(1);
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String parseChecksum(String text, String filename) {
        if (text == null) return "";
        Pattern linePattern = Pattern.compile("^([0-9a-fA-F]{64})\\s+\\*?(.+)$");
        for (String raw : text.split("\\r?\\n")) {
            String line = raw == null ? "" : raw.trim();
            if (line.isEmpty()) continue;
            Matcher matcher = linePattern.matcher(line);
            if (matcher.matches()
                    && matcher.group(2).trim().equals(filename)) {
                return matcher.group(1).toLowerCase(Locale.US);
            }
        }
        return "";
    }

    private static String httpGetText(String url, String accept, int connectMs, int readMs)
            throws Exception {
        HttpURLConnection conn = null;
        InputStream in = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(connectMs);
            conn.setReadTimeout(readMs);
            conn.setRequestProperty("Accept", accept);
            conn.setRequestProperty("Accept-Encoding", "identity");
            conn.setRequestProperty("User-Agent", "AIFit-Android");
            int code = conn.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) {
                throw new Exception("检查更新失败（HTTP " + code + "）");
            }
            in = conn.getInputStream();
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            long total = 0;
            while ((read = in.read(chunk)) != -1) {
                total += read;
                if (total > 4L * 1024 * 1024) throw new Exception("检查更新响应过大");
                buffer.write(chunk, 0, read);
            }
            return new String(buffer.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            if (in != null) {
                try { in.close(); } catch (Exception ignored) {}
            }
            if (conn != null) conn.disconnect();
        }
    }

    private static void cleanOldFiles(File dir) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File file : files) {
            if (file.isFile()) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }
    }

    private static String normalizeSha256(String value) {
        if (value == null) return null;
        String s = value.trim().toLowerCase(Locale.US);
        if (s.startsWith("sha256:")) s = s.substring(7);
        return SHA256_PATTERN.matcher(s).matches() ? s : null;
    }

    private static String sanitizeVersion(String version) {
        if (version == null) return "";
        String cleaned = version.trim().replaceAll("[^0-9A-Za-z._-]", "");
        return cleaned.length() > 32 ? cleaned.substring(0, 32) : cleaned;
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }
}