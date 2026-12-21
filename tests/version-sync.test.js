const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('应用内版本号与各端构建版本保持一致', () => {
  const pkg = JSON.parse(read('package.json')).version;
  const html = read('app/index.html');
  const appVersion = html.match(/<meta name="app-version" content="([^"]+)" \/>/)?.[1];
  const tauri = JSON.parse(read('src-tauri/tauri.conf.json')).version;
  const gradle = read('android/app/build.gradle');
  const versionName = gradle.match(/versionName\s+'([^']+)'/)?.[1];
  const versionCode = Number(gradle.match(/versionCode\s+(\d+)/)?.[1]);

  assert.match(pkg, /^\d+\.\d+\.\d+$/);
  assert.equal(appVersion, pkg);
  assert.equal(tauri, pkg);
  assert.equal(versionName, pkg);
  assert.ok(Number.isInteger(versionCode) && versionCode > 0);

  assert.match(html, /id="appVersionTop"/);
  assert.match(html, /id="aboutVersion"/);
  assert.match(read('app/js/app.js'), /meta\[name="app-version"\]/);
});
