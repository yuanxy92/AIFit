const test = require('node:test');
const assert = require('node:assert/strict');

const CF = require('../app/js/core.js');

function findCheck(result, id) {
  return result.checks.find((item) => item.id === id);
}

test('未配置仓库和 Token 时给出错误与警告', () => {
  const result = CF.buildSyncDiagnostics({ config: {} });

  assert.equal(result.status, 'error');
  assert.equal(findCheck(result, 'repo').tone, 'error');
  assert.equal(findCheck(result, 'token').tone, 'warning');
});

test('待上传图片和待核对天数显示为警告', () => {
  const result = CF.buildSyncDiagnostics({
    config: { owner: 'u', repo: 'r', branch: 'main', path: 'data/workouts', token: 'secret' },
    local: { days: 12, dirtyDays: 3 },
    images: { refs: 8, withPath: 6, pending: 2, localBytes: 1024 * 1024 },
  });

  assert.equal(result.status, 'warning');
  assert.equal(findCheck(result, 'dirty').tone, 'warning');
  assert.equal(findCheck(result, 'images').tone, 'warning');
  assert.deepEqual(result.stats, [
    { label: '记录天数', value: 12 },
    { label: '待核对', value: 3 },
    { label: '图片引用', value: 8 },
    { label: '待传图片', value: 2 },
  ]);
});

test('缺少本机图片文件优先报告错误', () => {
  const result = CF.buildSyncDiagnostics({
    config: { owner: 'u', repo: 'r', path: 'data/workouts', token: 'secret' },
    images: { refs: 3, pending: 1, missingLocal: 1 },
  });

  assert.equal(result.status, 'error');
  assert.match(findCheck(result, 'images').detail, /缺少本机文件/);
});

test('最近拉取错误优先于成功时间', () => {
  const result = CF.buildSyncDiagnostics({
    config: { owner: 'u', repo: 'r', path: 'data/workouts', token: 'secret' },
    sync: { lastPullAt: '2026-12-16T10:00:00Z', lastPullError: '401 Unauthorized' },
  });

  assert.equal(findCheck(result, 'pull').tone, 'error');
  assert.match(findCheck(result, 'pull').detail, /401/);
});

test('拉取和提交摘要会进入诊断详情', () => {
  const result = CF.buildSyncDiagnostics({
    config: { owner: 'u', repo: 'r', path: 'data/workouts', token: 'secret' },
    sync: {
      lastPullAt: '2026-12-16T10:00:00Z',
      lastPullSummary: { remoteDays: 30, fetched: 3, added: 1, changed: 2, removed: 0 },
      lastPushAt: '2026-12-16T11:00:00Z',
      lastPushSummary: { days: 2, images: 1, deletes: 0, indexes: 3 },
    },
  });

  assert.match(findCheck(result, 'pull').detail, /新增 1、更新 2/);
  assert.match(findCheck(result, 'push').detail, /2 天，1 张图/);
});

test('远端 tree SHA 可区分本地领先、远端领先、分叉和待删除', () => {
  const dayPath = (date) => `data/workouts/${date.slice(0, 4)}/${date.slice(5, 7)}/${date}.json`;
  const result = CF.classifyRemoteSync({
    remote: {
      [dayPath('2026-12-16')]: 'remote-changed',
      [dayPath('2026-12-15')]: 'same-sha',
      [dayPath('2026-12-14')]: 'old-remote',
      [dayPath('2026-12-13')]: 'deleted-remote',
      [dayPath('2026-12-12')]: 'other-device',
    },
    days: [
      { date: '2026-12-16', path: dayPath('2026-12-16'), dirty: true, knownSha: 'last-sha' },
      { date: '2026-12-15', path: dayPath('2026-12-15'), dirty: true, knownSha: 'same-sha' },
      { date: '2026-12-14', path: dayPath('2026-12-14'), dirty: false, knownSha: 'last-sha' },
    ],
    tombstones: { '2026-12-13': '2026-12-16T00:00:00Z' },
  });

  assert.deepEqual(result.diverged, ['2026-12-16']);
  assert.deepEqual(result.localAhead, ['2026-12-15']);
  assert.deepEqual(result.remoteAhead, ['2026-12-14']);
  assert.deepEqual(result.pendingDeletes, ['2026-12-13']);
  assert.deepEqual(result.remoteOnly, ['2026-12-12']);
});

test('字节数使用易读单位', () => {
  assert.equal(CF.formatBytes(512), '512 B');
  assert.equal(CF.formatBytes(2048), '2.0 KB');
  assert.equal(CF.formatBytes(5 * 1024 * 1024), '5.0 MB');
});
