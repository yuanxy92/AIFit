const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const DARK_THEMES = ['tokyo-night', 'catppuccin', 'nord', 'dracula', 'rose-pine', 'kanagawa'];
const LIGHT_THEMES = ['tokyo-day', 'catppuccin-latte', 'nord-light', 'gruvbox-light', 'rose-pine-dawn', 'everforest-light'];

test('设置页提供精选深色与浅色主题入口并支持默认主题', () => {
  const html = read('app/index.html');
  assert.match(html, /id="darkThemePicker"/);
  assert.match(html, /data-dark-theme="default"/);
  assert.match(html, /id="lightThemePicker"/);
  assert.match(html, /data-light-theme="default"/);
  for (const id of DARK_THEMES) {
    assert.match(html, new RegExp(`data-dark-theme="${id}"`));
  }
  for (const id of LIGHT_THEMES) {
    assert.match(html, new RegExp(`data-light-theme="${id}"`));
  }
  assert.match(html, /id="basePaletteControls"/);
  const js = read('app/js/app.js');
  assert.match(js, /darkTheme: 'default'/);
  assert.match(js, /lightTheme: 'default'/);
  assert.match(js, /const DARK_THEMES = \['default', 'tokyo-night', 'catppuccin', 'nord', 'dracula', 'rose-pine', 'kanagawa'\]/);
  assert.match(js, /const LIGHT_THEMES = \['default', 'tokyo-day', 'catppuccin-latte', 'nord-light', 'gruvbox-light', 'rose-pine-dawn', 'everforest-light'\]/);
});

test('每套深色主题都有完整的暗色变量覆盖', () => {
  const css = read('app/styles.css');
  for (const id of DARK_THEMES) {
    const block = css.match(new RegExp(`:root\\[data-theme="dark"\\]\\[data-dark-theme="${id}"\\] \\{([\\s\\S]*?)\\n\\}`));
    assert.ok(block, `missing CSS block for ${id}`);
    for (const token of ['--bg:', '--card:', '--text:', '--muted:', '--accent:', '--accent-rgb:', '--chart-accent:', '--topbar-bg:', '--bubble-bg:']) {
      assert.ok(block[1].includes(token), `${id} missing ${token}`);
    }
  }
});

test('每套浅色主题都有完整的亮色变量覆盖', () => {
  const css = read('app/styles.css');
  for (const id of LIGHT_THEMES) {
    const block = css.match(new RegExp(`:root\\[data-theme="light"\\]\\[data-light-theme="${id}"\\] \\{([\\s\\S]*?)\\n\\}`));
    assert.ok(block, `missing CSS block for ${id}`);
    for (const token of ['--bg:', '--card:', '--text:', '--muted:', '--accent:', '--accent-rgb:', '--on-accent:', '--chart-accent:', '--topbar-bg:', '--bubble-bg:', '--shadow-color:']) {
      assert.ok(block[1].includes(token), `${id} missing ${token}`);
    }
  }
  assert.match(css, /\.theme-grid/);
  assert.match(css, /\.theme-card\.active/);
  assert.match(css, /#basePaletteControls\[hidden\]/);
  // 窄窗口也使用换行网格，避免桌面端看不到右侧主题
  assert.match(css, /\.theme-grid \{ grid-template-columns: repeat\(auto-fill, minmax\(108px, 1fr\)\); gap: 8px; \}/);
  assert.doesNotMatch(css, /\.theme-grid \{[^}]*overflow-x: auto/);
});

test('首屏脚本会读取并校验深浅主题，避免刷新时闪烁', () => {
  const html = read('app/index.html');
  assert.match(html, /saved\.settings\.darkTheme/);
  assert.match(html, /saved\.settings\.lightTheme/);
  assert.match(html, /dataset\.darkTheme = dark \? darkTheme : 'default'/);
  assert.match(html, /dataset\.lightTheme = dark \? 'default' : lightTheme/);
  for (const id of DARK_THEMES) {
    assert.match(html, new RegExp(`'${id}': '#[0-9a-f]{6}'`));
  }
  for (const id of LIGHT_THEMES) {
    assert.match(html, new RegExp(`'${id}': '#[0-9a-f]{6}'`));
  }
});