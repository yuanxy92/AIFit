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

  const load = await runTool('get_training_load', {});
  assert.ok(load.急慢性负荷);
  assert.ok(Array.isArray(load.近两天肌群));
  assert.ok(load.急慢性负荷.判断);

  const running = await runTool('get_running_focus', {});
  assert.equal(running.hasData, true);
  assert.equal(running.基准.距离km, 10);
  assert.ok(running.半马等价预测);
  assert.ok(running.配速区间.length >= 3);
  assert.ok(Array.isArray(running.心率区间));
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

test('get_running_focus 会返回按比赛日期生成的备赛计划', async () => {
  const originalToday = global.CF.todayISO;
  global.CF.todayISO = () => '2026-12-23';
  try {
    const tools = global.CFAgentTools.createTools(() => sampleEntries, {
      getSettings: () => ({ raceDate: '2027-02-01', weeklyGoal: 4 }),
    });
    const result = await tools.find((t) => t.name === 'get_running_focus').run({}, {});
    assert.equal(result.hasData, true);
    assert.ok(result.备赛计划);
    assert.equal(result.备赛计划.阶段, '强化期');
    assert.equal(result.备赛计划.倒计时天, 40);
    assert.ok(Array.isArray(result.备赛计划.本周安排));
    assert.ok(result.备赛计划.本周安排.length >= 3);
  } finally {
    global.CF.todayISO = originalToday;
  }
});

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
    const cards = [];
    const result = await Agent.runCoach({
      cfg: { base: `http://127.0.0.1:${server.address().port}`, model: 'mock', apiKey: 'test' },
      system: '你是教练',
      messages: [{ role: 'user', content: '我最近硬拉怎么样' }],
      getEntries: () => sampleEntries,
      getProfile: () => '扁平足，每周三不能练',
      onToolEvent: (ev) => events.push(ev),
      onToolCard: (ev) => cards.push(ev),
    });
    assert.equal(bodies.length, 2);
    assert.deepEqual(bodies[0].tools.map((t) => t.function.name).sort(), [
      'get_body_metrics', 'get_exercise_history', 'get_running_focus', 'get_training_load', 'get_training_summary', 'get_workout', 'search_workouts',
      'propose_advice', 'propose_body_metrics', 'propose_coach_memory', 'propose_workout_note', 'propose_workout_update',
    ].sort());
    assert.ok(bodies[0].messages[0].content.includes('<coach_memory>'));
    assert.ok(bodies[0].messages[0].content.includes('扁平足，每周三不能练'));
    const toolMessage = bodies[1].messages.find((m) => m.role === 'tool');
    assert.ok(toolMessage.content.includes('<training_tool_data>'));
    assert.ok(toolMessage.content.includes('142kg×3×5'));
    assert.equal(result.finalText, '最近一次硬拉是 2026-12-21，142kg×3×5。');
    assert.equal(result.trace.length, 1);
    assert.equal(result.trace[0].status, 'done');
    assert.equal(result.cards.length, 1);
    assert.equal(result.cards[0].type, 'exercise_trend');
    assert.equal(result.cards[0].title, '硬拉历史');
    assert.equal(Math.round(result.cards[0].series[0].value * 10) / 10, 156.2);
    assert.equal(cards.length, 1);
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

test('只读任务不会暴露写入工具，适合建议、处方和首页摘要', async () => {
  let requestBody = null;
  const server = http.createServer(async (req, res) => {
    requestBody = JSON.parse(await readBody(req));
    sse(res, [
      { choices: [{ delta: { content: '今天建议轻松跑 30 分钟。' }, finish_reason: null }] },
      { choices: [{ delta: {}, finish_reason: 'stop' }] },
    ]);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await Agent.runReadTask({
      cfg: { base: `http://127.0.0.1:${server.address().port}`, model: 'mock', apiKey: 'test' },
      system: '你是教练',
      messages: [{ role: 'user', content: '明天练什么' }],
      getEntries: () => sampleEntries,
    });
    assert.deepEqual(requestBody.tools.map((t) => t.function.name).sort(), [
      'get_body_metrics', 'get_exercise_history', 'get_running_focus', 'get_training_load', 'get_training_summary', 'get_workout', 'search_workouts',
    ]);
    assert.equal(result.finalText, '今天建议轻松跑 30 分钟。');
    assert.equal(result.proposals.length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('写入工具只生成待确认提案，不会直接修改记录', async () => {
  const args = JSON.stringify({
    date: '2026-12-23',
    reason: '记录今天硬拉',
    strength: [{ exercise: '硬拉', items: [{ weight: 140, reps: 5, sets: 3 }] }],
  });
  const server = http.createServer(async (req, res) => {
    const body = JSON.parse(await readBody(req));
    const hasToolResult = body.messages.some((m) => m.role === 'tool');
    if (!hasToolResult) {
      sse(res, [
        { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_w1', type: 'function', function: { name: 'propose_workout_update', arguments: args } }] }, finish_reason: null }] },
        { choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
      ]);
    } else {
      sse(res, [
        { choices: [{ delta: { content: '已准备好 2026-12-23 的硬拉记录，确认后保存。' }, finish_reason: null }] },
        { choices: [{ delta: {}, finish_reason: 'stop' }] },
      ]);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const proposals = [];
    const entries = sampleEntries.map((e) => JSON.parse(JSON.stringify(e)));
    const result = await Agent.runCoach({
      cfg: { base: `http://127.0.0.1:${server.address().port}`, model: 'mock', apiKey: 'test' },
      system: '你是教练',
      messages: [{ role: 'user', content: '把今天硬拉 140kg 5 次 3 组记上' }],
      getEntries: () => entries,
      onProposal: (ev) => proposals.push(ev),
    });
    assert.equal(proposals.length, 1);
    assert.equal(proposals[0].item.type, 'workout_update');
    assert.equal(proposals[0].item.status, 'pending');
    assert.equal(result.proposals.length, 1);
    assert.equal(result.proposals[0].payload.date, '2026-12-23');
    assert.ok(result.proposals[0].preview.some((line) => line.includes('硬拉')));
    assert.equal(entries.some((e) => e.date === '2026-12-23'), false);
    assert.equal(result.finalText, '已准备好 2026-12-23 的硬拉记录，确认后保存。');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('写入提案覆盖训练记录、备注、身体数据、建议与教练备忘', async () => {
  const actions = [];
  const entries = sampleEntries.map((e) => JSON.parse(JSON.stringify(e)));
  const tools = global.CFAgentTools.createTools(() => entries, {
    getProfile: () => '每周三不能练',
    propose: (action) => {
      const item = { id: `a${actions.length + 1}`, status: 'pending', ...action };
      actions.push(item);
      return item;
    },
  });

  const update = await tools.find((t) => t.name === 'propose_workout_update').run({
    date: '2026-12-21',
    strength: [{ exercise: '硬拉', items: [{ weight: 142, reps: 3, sets: 5 }] }],
    cardio: [{ kind: '户外跑', distanceKm: 5, sec: 1800 }],
    body: { weight: 76.8 },
    notes: ['追加备注'],
  }, {});
  assert.equal(update.status, 'pending_confirmation');
  assert.equal(actions[0].type, 'workout_update');
  assert.equal(actions[0].payload.strength[0].items[0].weight, 142);
  assert.equal(actions[0].payload.cardio[0].distanceKm, 5);
  assert.ok(actions[0].preview.some((line) => line.includes('硬拉')));
  assert.equal(entries.find((e) => e.date === '2026-12-21').strength[0].items.length, 1);
  assert.equal(entries.find((e) => e.date === '2026-12-21').cardio[0].distanceKm, 10);

  const missingNote = await tools.find((t) => t.name === 'propose_workout_note').run({ date: '2026-12-22', note: '补记' }, {});
  assert.match(missingNote.error, /还没有训练记录/);
  const note = await tools.find((t) => t.name === 'propose_workout_note').run({ date: '2026-12-21', note: '补记备注', mode: 'replace' }, {});
  assert.equal(note.status, 'pending_confirmation');
  assert.equal(actions.at(-1).type, 'workout_note');
  assert.equal(actions.at(-1).payload.mode, 'replace');
  assert.ok(actions.at(-1).preview.some((line) => line.includes('替换原有 1 条备注')));

  const body = await tools.find((t) => t.name === 'propose_body_metrics').run({ date: '2026-12-22', weight: 76.6, bodyfat: 23.8 }, {});
  assert.equal(body.status, 'pending_confirmation');
  assert.equal(actions.at(-1).type, 'body_metrics');
  assert.equal(actions.at(-1).payload.body.weight, 76.6);
  assert.ok(actions.at(-1).preview.some((line) => line.includes('体重：76.6 kg')));

  const emptyBody = await tools.find((t) => t.name === 'propose_body_metrics').run({ date: '2026-12-22' }, {});
  assert.match(emptyBody.error, /至少提供/);

  const advice = await tools.find((t) => t.name === 'propose_advice').run({ text: '## 今日判断\n轻松跑 30 分钟', reason: '对话生成' }, {});
  assert.equal(advice.status, 'pending_confirmation');
  assert.equal(actions.at(-1).type, 'advice');
  assert.match(actions.at(-1).payload.text, /轻松跑/);

  const memory = await tools.find((t) => t.name === 'propose_coach_memory').run({ text: '每周三不能练，备战半马', mode: 'append' }, {});
  assert.equal(memory.status, 'pending_confirmation');
  assert.equal(actions.at(-1).type, 'coach_memory');
  assert.ok(actions.at(-1).preview.some((line) => line.includes('每周三不能练')));
  assert.ok(actions.at(-1).preview.some((line) => line.includes('追加：每周三不能练，备战半马')));

  const readOnlyTools = global.CFAgentTools.createTools(() => entries, { readOnly: true });
  assert.deepEqual(readOnlyTools.map((t) => t.name).sort(), [
    'get_body_metrics', 'get_exercise_history', 'get_running_focus', 'get_training_load', 'get_training_summary', 'get_workout', 'search_workouts',
  ]);
});

test('同一轮多个写工具会汇总成多项待确认提案', async () => {
  let calls = 0;
  const server = http.createServer(async (req, res) => {
    const body = JSON.parse(await readBody(req));
    calls += 1;
    const hasToolResult = body.messages.some((m) => m.role === 'tool');
    if (!hasToolResult) {
      sse(res, [
        {
          choices: [{
            delta: {
              tool_calls: [
                { index: 0, id: 'call_b1', type: 'function', function: { name: 'propose_body_metrics', arguments: '{"date":"2026-12-23","weight":76.6}' } },
                { index: 1, id: 'call_b2', type: 'function', function: { name: 'propose_coach_memory', arguments: '{"text":"每周三不能练","mode":"append"}' } },
              ],
            },
            finish_reason: null,
          }],
        },
        { choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
      ]);
    } else {
      sse(res, [
        { choices: [{ delta: { content: '已准备好两项修改，整组确认后保存。' }, finish_reason: null }] },
        { choices: [{ delta: {}, finish_reason: 'stop' }] },
      ]);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const entries = sampleEntries.map((e) => JSON.parse(JSON.stringify(e)));
    const result = await Agent.runCoach({
      cfg: { base: `http://127.0.0.1:${server.address().port}`, model: 'mock', apiKey: 'test' },
      system: '你是教练',
      messages: [{ role: 'user', content: '记一下今天体重 76.6，另外记住每周三不能练' }],
      getEntries: () => entries,
      getProfile: () => '',
    });
    assert.equal(calls, 2);
    assert.equal(result.proposals.length, 2);
    assert.deepEqual(result.proposals.map((p) => p.type).sort(), ['body_metrics', 'coach_memory']);
    assert.ok(result.proposals.every((p) => p.status === 'pending'));
    assert.equal(entries.some((e) => e.body?.weight === 76.6), false);
    assert.equal(result.finalText, '已准备好两项修改，整组确认后保存。');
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