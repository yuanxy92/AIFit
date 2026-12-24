const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const update = require('../app/js/update.js');

test('版本比较按语义化版本处理', () => {
  assert.ok(update.compareVersions('1.1.0', '1.0.4') > 0);
  assert.ok(update.compareVersions('1.10.0', '1.9.9') > 0);
  assert.equal(update.compareVersions('v1.1.0', '1.1.0'), 0);
  assert.ok(update.compareVersions('1.1.0', '1.1.0-beta.1') > 0);
  assert.ok(update.compareVersions('1.1.0-beta.2', '1.1.0-beta.1') > 0);
  assert.equal(update.isNewerVersion('v1.1.0', '1.0.4'), true);
  assert.equal(update.isNewerVersion('1.0.4', '1.0.4'), false);
  assert.equal(update.isNewerVersion('bad', '1.0.4'), false);
});

test('解析 Release 中的 Android APK 与 SHA-256', () => {
  const sha = 'a'.repeat(64);
  const info = update.extractAndroidUpdate({
    tag_name: 'v1.1.0',
    body: '自动更新',
    published_at: '2026-12-22T00:00:00Z',
    assets: [
      { name: 'AIFit-1.1.0-mac-arm64.dmg', browser_download_url: 'https://example.com/a.dmg', size: 10 },
      {
        name: 'AIFit-1.1.0-android.apk',
        browser_download_url: 'https://github.com/yuanxy92/AIFit/releases/download/v1.1.0/AIFit-1.1.0-android.apk',
        digest: `sha256:${sha}`,
        size: 12345,
      },
    ],
  });
  assert.equal(info.version, '1.1.0');
  assert.equal(info.sha256, sha);
  assert.equal(info.mirrorUrl, 'https://aifit.xiaoyunyuan.net/downloads/AIFit-1.1.0-android.apk');
  assert.equal(update.mirrorAssetUrl('AIFit-1.1.0-android.apk'), 'https://aifit.xiaoyunyuan.net/downloads/AIFit-1.1.0-android.apk');
  assert.equal(update.mirrorAssetUrl('../evil.apk'), '');
  assert.equal(info.size, 12345);
  assert.match(info.url, /AIFit-1\.1\.0-android\.apk$/);
  assert.equal(update.normalizeSha256(`SHA256:${sha.toUpperCase()}`), sha);
  assert.equal(update.normalizeSha256('not-a-hash'), '');
  assert.equal(update.extractAndroidUpdate({ tag_name: 'v1.1.0', assets: [] }), null);
});

test('本地自然日判断可用于每日最多检查一次', () => {
  const now = new Date(2026, 11, 22, 8, 0, 0);
  assert.equal(update.localDateKey(now), '2026-12-22');
  assert.equal(update.localDateKey('2026-12-22T23:30:00+08:00'), '2026-12-22');
  assert.equal(update.localDateKey('invalid'), '');
});

test('自动更新配置与平台桥接已接入', () => {
  const tauri = JSON.parse(read('src-tauri/tauri.conf.json'));
  assert.equal(tauri.version, '1.5.6');
  assert.equal(tauri.app.withGlobalTauri, true);
  assert.equal(tauri.bundle.createUpdaterArtifacts, true);
  assert.ok(tauri.plugins.updater.pubkey.length > 20);
  assert.match(tauri.plugins.updater.endpoints[0], /AIFit\/releases\/latest\/download\/latest\.json$/);

  const rust = read('src-tauri/src/main.rs');
  assert.match(rust, /tauri_plugin_updater/);
  assert.match(rust, /desktop_check_update/);
  assert.match(rust, /desktop_install_update/);

  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /REQUEST_INSTALL_PACKAGES/);
  assert.match(manifest, /FileProvider/);
  assert.match(manifest, /file_paths/);
  const bridge = read('android/app/src/main/java/com/yuanxy/crossfit/UpdaterBridge.java');
  assert.match(bridge, /downloadAndInstall\(String primaryUrl, String fallbackUrl/);
  assert.match(bridge, /MIRROR_URL_PREFIX/);
  assert.match(bridge, /addAllowedUrl/);
  assert.match(bridge, /SHA-256/);
  assert.match(bridge, /startCheckLatestRelease/);
  assert.match(bridge, /fetchReleaseViaPage/);
  assert.match(bridge, /parseChecksum/);
  assert.match(bridge, /install_cancelled/);
  assert.match(read('src-tauri/src/main.rs'), /tokio::time::timeout/);
  assert.match(read('android/app/src/main/java/com/yuanxy/crossfit/MainActivity.java'), /addJavascriptInterface\(updater, "AIFitUpdater"\)/);

  const html = read('app/index.html');
  assert.match(html, /id="updateBanner"/);
  assert.match(html, /id="btnCheckUpdate"/);
  assert.match(html, /id="btnInstallUpdate"/);
  assert.match(html, /js\/update\.js/);
  assert.match(read('package.json'), /desktop:build.*TAURI_SIGNING_PRIVATE_KEY/);
});

test('发布脚本生成 Tauri latest.json 清单', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aifit-release-'));
  const tar = path.join(tmp, 'AIFit-1.1.0-mac-arm64.app.tar.gz');
  fs.writeFileSync(tar, 'fake updater package');
  fs.writeFileSync(`${tar}.sig`, 'SIGNATURE-CONTENT\n');
  const script = path.join(root, 'scripts', 'prepare_release.py');
  const res = spawnSync('python3', [script, '--version', '1.1.0', '--dist', tmp, '--notes', '自动更新'], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const manifest = JSON.parse(fs.readFileSync(path.join(tmp, 'latest.json'), 'utf8'));
  assert.equal(manifest.version, '1.1.0');
  assert.equal(manifest.notes, '自动更新');
  assert.equal(manifest.platforms['darwin-aarch64'].signature, 'SIGNATURE-CONTENT');
  assert.equal(manifest.platforms['darwin-aarch64'].url, 'https://aifit.xiaoyunyuan.net/downloads/AIFit-1.1.0-mac-arm64.app.tar.gz');
  assert.ok(fs.existsSync(path.join(tmp, 'AIFit-1.1.0-SHA256SUMS.txt')));
  assert.ok(fs.existsSync(path.join(tmp, 'mirror', 'latest.json')));
  assert.ok(fs.existsSync(path.join(tmp, 'mirror', 'AIFit-1.1.0-mac-arm64.app.tar.gz')));
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('安装器取消后会回到可重新更新状态', () => {
  const api = globalThis.CFUpdate;
  api.handleNativeEvent({ type: 'installer_started', message: '已打开系统安装器' });
  assert.equal(api.getState().status, 'installing');
  api.handleNativeEvent({ type: 'install_cancelled', message: '未完成安装，可重新点击更新' });
  assert.equal(api.getState().status, 'available');
  assert.match(api.getState().message, /未完成安装/);
});
