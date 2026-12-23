const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'app', 'styles.css'), 'utf8');

test('智能教练页在手机竖屏下不超出视口并保留底部导航', () => {
  const bodyRule = css.match(/body\.coach-open \{([\s\S]*?)\n\}/);
  assert.ok(bodyRule);
  assert.match(bodyRule[1], /width:\s*100%/);
  assert.match(bodyRule[1], /min-height:\s*0/);
  assert.match(bodyRule[1], /overflow:\s*hidden/);

  const wrapRule = css.match(/body\.coach-open \.wrap \{([\s\S]*?)\n\}/);
  assert.ok(wrapRule);
  assert.match(wrapRule[1], /width:\s*100%/);
  assert.match(wrapRule[1], /min-width:\s*0/);
  assert.match(wrapRule[1], /max-width:\s*980px/);

  const cardRule = css.match(/\n\.coach-card \{([\s\S]*?)\n\}/);
  assert.ok(cardRule);
  assert.match(cardRule[1], /width:\s*100%/);
  assert.match(cardRule[1], /min-width:\s*0/);
});
