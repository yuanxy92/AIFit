const test = require('node:test');
const assert = require('node:assert/strict');

const CF = require('../app/js/core.js');

test('AI 同步状态按字段合并：各取更新时间较新的内容', () => {
  const local = {
    schema: 1,
    heroInsight: { date: '2026-12-23', text: '旧的今日重点', updatedAt: '2026-12-23T01:00:00.000Z' },
    advice: { aiText: '本地较新的建议', updatedAt: '2026-12-23T03:00:00.000Z' },
    prescription: null,
  };
  const remote = {
    schema: 1,
    heroInsight: { date: '2026-12-23', text: '手机端较新的今日重点', updatedAt: '2026-12-23T02:00:00.000Z' },
    advice: { aiText: '远端较旧的建议', updatedAt: '2026-12-23T02:00:00.000Z' },
    prescription: { date: '2026-12-23', aiText: '远端今日处方', updatedAt: '2026-12-23T02:30:00.000Z' },
  };
  const merged = CF.mergeAiState(local, remote);
  assert.equal(merged.heroInsight.text, '手机端较新的今日重点');
  assert.equal(merged.advice.aiText, '本地较新的建议');
  assert.equal(merged.prescription.aiText, '远端今日处方');
});

test('AI 同步状态支持一端为空时互补', () => {
  const merged = CF.mergeAiState(
    { heroInsight: { text: '今日重点', updatedAt: '2026-12-23T01:00:00.000Z' } },
    { advice: { aiText: '练后分析', updatedAt: '2026-12-23T02:00:00.000Z' } }
  );
  assert.equal(merged.heroInsight.text, '今日重点');
  assert.equal(merged.advice.aiText, '练后分析');
  assert.equal(merged.prescription, null);
});

test('教练对话同步会过滤未完成消息和临时上下文字段', () => {
  const normalized = CF.normalizeCoachState({
    effort: 'max',
    updatedAt: '2026-12-23T04:00:00.000Z',
    messages: [
      { role: 'user', content: '最近一周练得怎么样？', apiContent: '超长临时上下文', ts: '2026-12-23T03:59:00.000Z' },
      { role: 'assistant', content: '', pending: true, ts: '2026-12-23T04:00:00.000Z' },
      { role: 'assistant', content: '整体负荷稳定。', toolCards: [{ title: '负荷' }], ts: '2026-12-23T04:01:00.000Z' },
    ],
  });
  assert.equal(normalized.effort, 'max');
  const messages = normalized.conversations[0].messages;
  assert.equal(messages.length, 2);
  assert.equal(messages[0].apiContent, undefined);
  assert.equal(messages[1].content, '整体负荷稳定。');
  assert.deepEqual(messages[1].toolCards, [{ title: '负荷' }]);
});

test('多对话按对话 id 合并，删除墓碑可跨端生效', () => {
  const local = {
    schema: 1,
    coach: {
      effort: 'high',
      activeId: 'a',
      conversations: [
        { id: 'a', title: '旧 A', messages: [{ role: 'user', content: 'A 旧' }], updatedAt: '2026-12-23T04:00:00.000Z' },
        { id: 'b', title: '本地 B', messages: [{ role: 'user', content: 'B' }], updatedAt: '2026-12-23T05:00:00.000Z' },
      ],
      deleted: {},
      updatedAt: '2026-12-23T05:00:00.000Z',
    },
  };
  const remote = {
    schema: 1,
    coach: {
      effort: 'fast',
      activeId: 'a',
      conversations: [
        { id: 'a', title: '新 A', messages: [{ role: 'user', content: 'A 新' }], updatedAt: '2026-12-23T06:00:00.000Z' },
        { id: 'c', title: '远端 C', messages: [{ role: 'user', content: 'C' }], updatedAt: '2026-12-23T06:30:00.000Z' },
      ],
      deleted: {},
      updatedAt: '2026-12-23T06:00:00.000Z',
    },
  };
  const merged = CF.mergeAiState(local, remote).coach;
  assert.deepEqual(merged.conversations.map((c) => c.id).sort(), ['a', 'b', 'c']);
  assert.equal(merged.conversations.find((c) => c.id === 'a').messages[0].content, 'A 新');
  assert.equal(merged.activeId, 'a');

  const deleted = CF.mergeAiState(
    { coach: merged },
    { coach: { conversations: [], deleted: { b: '2026-12-23T07:00:00.000Z' }, updatedAt: '2026-12-23T07:00:00.000Z' } }
  ).coach;
  assert.equal(deleted.conversations.some((c) => c.id === 'b'), false);
});

test('旧版单对话可迁移为多对话，清空也能同步', () => {
  const old = {
    effort: 'high',
    messages: [{ role: 'user', content: '旧对话' }],
    updatedAt: '2026-12-23T04:00:00.000Z',
  };
  const migrated = CF.normalizeCoachState(old);
  assert.equal(migrated.conversations[0].id, 'legacy');
  assert.equal(migrated.conversations[0].messages[0].content, '旧对话');

  const merged = CF.mergeAiState(
    { coach: migrated },
    { coach: { effort: 'high', messages: [], updatedAt: '2026-12-23T06:00:00.000Z' } }
  ).coach;
  assert.equal(merged.conversations.length, 0);
});
