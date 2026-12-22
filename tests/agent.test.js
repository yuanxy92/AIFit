const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const root = path.join(__dirname, '..');
global.CF = require('../app/js/core.js');
global.CFHarness = require('nanoharness');
global.CFAgentTools = require('../app/js/agent-tools.js');
const Agent = require('../app/js/agent.js');

const sampleEntries = [
  {
    date: '2026-12-21',
    strength: [{ exercise: '硬拉', group: '背', items: [{ weight: 142, reps: 3, sets: 5 }] }],
    cardio: [{ kind: '户外跑', distanceKm: 10, sec: 3000, hrAvg: 150 }],
    body: { weight: 77, bodyfat: 24 },
    notes: ['感觉不错'],
    rawTexts: [],
  },
  {
    date: '2026-12-19',
    strength: [{ exercise: '卧推', group: '胸', items: [{ weight: 75, reps: 3, sets: 5 }] }],
    cardio: [],
    body: { weight: 77.4, bodyfat: 24.2 },
    notes: [],
    rawTexts: [],
  },
];

function runTool(name, input = {}) {
  const tools = global.CFAgentTools.createTools(() => sampleEntries);
  const tool = tools.find((t) => t.name === name);
  assert.ok(tool, `missing tool ${name}`);
  return tool.run(input, {});
}

test('Agent 工具覆盖训练概览、检索、单日、动作历史与身体数据', async () => {
  const summary = await runTool('get_training_summary', { days: 30 });
  assert.equal(summary.统计.训练次数, 2);
  assert.equal(summary.统计.有氧距离km, 10);

  const search = await runTool('search_workouts', { query: '硬拉' });
  assert.equal(search.总匹配, 1);
  assert.equal(search.记录[0].日期, '2026-12-21');

  const day = await runTool('get_workout', { date: '2026-12-21' });
  assert.equal(day.found, true);
  assert.equal(day.记录.力量[0].动作, '硬拉');

  const history = await runTool('get_exercise_history', { exercise: '硬拉' });
  assert.equal(history.历史次数, 1);
  assert.equal(history.最近记录[0].组次[0], '142kg×3×5');

  const body = await runTool('get_body_metrics', {});
  assert.equal(body.最新.kg, 77);
  assert.equal(body.变化.体重kg, -0.4);
});

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => resolve(raw));
  });
}

function sse(res, chunks) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  chunks.forEach((chunk) => res.write(`data: ${JSON.stringify(chunk)}\n\n`));
  res.end('data: [DONE]\n\n');
}

test('Agent 会发起工具调用、回传结果并生成最终回答', async () => {
  const bodies = [];
  const server = http.createServer(async (req, res) => {
    const body = JSON.parse(await readBody(req));
    bodies.push(body);
    if (bodies.length === 1) {
      sse(res, [
        { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'get_exercise_history', arguments: '{"exercise":"硬拉"}' } }] }, finish_reason: null }] },
        { choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
      ]);
    } else {
      sse(res, [
        { choices: [{ delta: { content: '最近一次硬拉是 2026-12-21，142kg×3×5。' }, finish_reason: null }] },
        { choices: [{ delta: {}, finish_reason: 'stop' }] },
      ]);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const events = [];
    const result = await Agent.runCoach({
      cfg: { base: `http://127.0.0.1:${server.address().port}`, model: 'mock', apiKey: 'test' },
      system: '你是教练',
      messages: [{ role: 'user', content: '我最近硬拉怎么样' }],
      getEntries: () => sampleEntries,
      onToolEvent: (ev) => events.push(ev),
    });
    assert.equal(bodies.length, 2);
    assert.deepEqual(bodies[0].tools.map((t) => t.function.name).sort(), [
      'get_body_metrics', 'get_exercise_history', 'get_training_summary', 'get_workout', 'search_workouts',
    ]);
    const toolMessage = bodies[1].messages.find((m) => m.role === 'tool');
    assert.ok(toolMessage.content.includes('<training_tool_data>'));
    assert.ok(toolMessage.content.includes('142kg×3×5'));
    assert.equal(result.finalText, '最近一次硬拉是 2026-12-21，142kg×3×5。');
    assert.equal(result.trace.length, 1);
    assert.equal(result.trace[0].status, 'done');
    assert.ok(events.some((e) => e.type === 'tool_call'));
    assert.ok(events.some((e) => e.type === 'tool_result' && !e.error));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Agent 兼容 AIFit 本地代理包装与 DeepSeek 工具参数', async () => {
  let proxied = null;
  const server = http.createServer(async (req, res) => {
    proxied = JSON.parse(await readBody(req));
    sse(res, [
      { choices: [{ delta: { content: '代理正常。' }, finish_reason: null }] },
      { choices: [{ delta: {}, finish_reason: 'stop' }] },
    ]);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await Agent.runCoach({
      cfg: {
        preset: 'deepseek',
        base: 'https://api.deepseek.com',
        model: 'deepseek-flash',
        apiKey: 'test',
        useProxy: true,
        proxyBase: `http://127.0.0.1:${server.address().port}`,
      },
      system: '你是教练',
      messages: [{ role: 'user', content: '测试' }],
      getEntries: () => sampleEntries,
    });
    assert.equal(result.finalText, '代理正常。');
    assert.equal(proxied.url, 'https://api.deepseek.com/chat/completions');
    assert.deepEqual(proxied.body.thinking, { type: 'disabled' });
    assert.ok(proxied.body.stream_options.include_usage);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('工具调用不兼容错误可回退，鉴权错误不回退', () => {
  assert.equal(Agent.shouldFallback(new Error('nanoharness error 400: tools is not supported')), true);
  assert.equal(Agent.shouldFallback(new Error('error 401: unauthorized')), false);
  const abort = new Error('aborted');
  abort.name = 'AbortError';
  assert.equal(Agent.shouldFallback(abort), false);
});

test('生成的 nanoharness 浏览器 bundle 可独立加载，应用已引入相关脚本', () => {
  const bundlePath = path.join(root, 'app/vendor/nanoharness.bundle.js');
  assert.ok(fs.existsSync(bundlePath));
  const bundle = fs.readFileSync(bundlePath, 'utf8');
  assert.match(bundle, /Generated from nanoharness@/);
  const sandbox = { console, setTimeout, clearTimeout, TextDecoder, TextEncoder, AbortController, DOMException };
  sandbox.globalThis = sandbox;
  // 只验证 IIFE 能初始化导出对象，不在这里发网络请求。
  new Function('globalThis', 'console', 'setTimeout', 'clearTimeout', 'TextDecoder', 'TextEncoder', 'AbortController', 'DOMException', bundle)(
    sandbox, console, setTimeout, clearTimeout, TextDecoder, TextEncoder, AbortController, DOMException,
  );
  for (const key of ['stream', 'defineTool', 'openaiCompatible', 'allowTools', 'markUntrusted']) {
    assert.equal(typeof sandbox.CFHarness[key], 'function', `CFHarness.${key}`);
  }

  const html = fs.readFileSync(path.join(root, 'app/index.html'), 'utf8');
  assert.match(html, /vendor\/nanoharness\.bundle\.js/);
  assert.match(html, /js\/agent-tools\.js/);
  assert.match(html, /js\/agent\.js/);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.dependencies.nanoharness);
  assert.ok(pkg.scripts['agent:build']);
});