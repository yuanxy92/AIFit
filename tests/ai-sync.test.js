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


test('对话标题按创建顺序编号，避免下拉框显示长内容', () => {
  const labels = CF.coachConversationLabels([
    { id: 'c', createdAt: '2026-12-23T02:00:00.000Z' },
    { id: 'a', createdAt: '2026-12-23T01:00:00.000Z' },
    { id: 'b', createdAt: '2026-12-23T03:00:00.000Z' },
  ]);
  assert.deepEqual(labels, { a: '对话 1', c: '对话 2', b: '对话 3' });
  assert.deepEqual(CF.coachConversationLabels([
    { id: 'z' }, { id: 'm' },
  ]), { m: '对话 1', z: '对话 2' });
});

test('AI 对话标题清理为简短中文标题', () => {
  assert.equal(CF.cleanCoachConversationTitle('标题：“本周训练负荷评估”\n说明文字'), '本周训练负荷评估');
  assert.equal(CF.cleanCoachConversationTitle('硬拉进步检查。'), '硬拉进步检查');
  assert.equal(CF.cleanCoachConversationTitle('这是一个非常非常长的标题内容啊'), '这是一个非常非常');
  assert.equal(CF.cleanCoachConversationTitle('   '), '');
});

test('教练对话规范化保留 AI 标题并随同步合并', () => {
  const named = CF.normalizeCoachState({
    activeId: 'a',
    conversations: [{
      id: 'a',
      title: '对话 1',
      aiTitle: '硬拉进步检查',
      createdAt: '2026-12-23T01:00:00.000Z',
      updatedAt: '2026-12-23T05:00:00.000Z',
      messages: [{ role: 'user', content: '硬拉最近有没有进步' }],
    }],
  });
  assert.equal(named.conversations[0].aiTitle, '硬拉进步检查');
  const merged = CF.mergeAiState(
    { coach: named },
    { coach: { conversations: [{
      id: 'a',
      title: '对话 1',
      createdAt: '2026-12-23T01:00:00.000Z',
      updatedAt: '2026-12-23T04:00:00.000Z',
      messages: [{ role: 'user', content: '硬拉最近有没有进步' }],
    }] } }
  ).coach;
  assert.equal(merged.conversations[0].aiTitle, '硬拉进步检查');
  assert.equal(merged.conversations[0].updatedAt, '2026-12-23T05:00:00.000Z');
});

test('对话中可直接用自然语言修改当前对话标题', () => {
  assert.equal(CF.parseCoachRenameCommand('把对话标题改成“硬拉进步”'), '硬拉进步');
  assert.equal(CF.parseCoachRenameCommand('标题改为半马训练'), '半马训练');
  assert.equal(CF.parseCoachRenameCommand('帮我把当前对话重命名为本周负荷评估吧'), '本周负荷评估');
  assert.equal(CF.parseCoachRenameCommand('这个对话以后就叫半马备赛'), '半马备赛');
  assert.equal(CF.parseCoachRenameCommand('改标题：硬拉技术检查'), '硬拉技术检查');
  assert.equal(CF.parseCoachRenameCommand('标题改成什么比较好？'), '');
  assert.equal(CF.parseCoachRenameCommand('怎么把对话标题改成别的'), '');
  assert.equal(CF.parseCoachRenameCommand('今天练什么'), '');
});

test('训练目标、教练备忘与处方时间按字段合并，互不覆盖', () => {
  const local = {
    profile: {
      goalText: '12 周后半马跑进 1:50',
      coachMemory: '旧备忘',
      prescriptionMinutes: 60,
      fieldUpdatedAt: {
        goalText: '2026-12-23T05:00:00.000Z',
        coachMemory: '2026-12-23T01:00:00.000Z',
        prescriptionMinutes: '2026-12-23T02:00:00.000Z',
      },
    },
  };
  const remote = {
    profile: {
      goalText: '旧目标',
      coachMemory: '扁平足，跑步后前掌内侧易磨',
      prescriptionMinutes: 30,
      fieldUpdatedAt: {
        goalText: '2026-12-23T03:00:00.000Z',
        coachMemory: '2026-12-23T06:00:00.000Z',
        prescriptionMinutes: '2026-12-23T00:00:00.000Z',
      },
    },
  };
  const merged = CF.mergeAiState(local, remote).profile;
  assert.equal(merged.goalText, '12 周后半马跑进 1:50');
  assert.equal(merged.coachMemory, '扁平足，跑步后前掌内侧易磨');
  assert.equal(merged.prescriptionMinutes, 60);
  assert.equal(merged.fieldUpdatedAt.goalText, '2026-12-23T05:00:00.000Z');
  assert.equal(merged.fieldUpdatedAt.coachMemory, '2026-12-23T06:00:00.000Z');
  assert.equal(merged.updatedAt, '2026-12-23T06:00:00.000Z');
});

test('清空目标或备忘的新操作可以同步到其他设备', () => {
  const local = {
    profile: {
      goalText: '',
      coachMemory: '',
      prescriptionMinutes: 45,
      fieldUpdatedAt: {
        goalText: '2026-12-23T07:00:00.000Z',
        coachMemory: '2026-12-23T08:00:00.000Z',
        prescriptionMinutes: '2026-12-23T09:00:00.000Z',
      },
    },
  };
  const remote = {
    profile: {
      goalText: '旧目标',
      coachMemory: '旧备忘',
      prescriptionMinutes: 60,
      updatedAt: '2026-12-23T03:00:00.000Z',
    },
  };
  const merged = CF.mergeAiState(local, remote).profile;
  assert.equal(merged.goalText, '');
  assert.equal(merged.coachMemory, '');
  assert.equal(merged.prescriptionMinutes, 45);
});

test('旧版本地默认值与远端目标、备忘互补，不产生无意义 profile', () => {
  const emptyLocal = { profile: { goalText: '', coachMemory: '', prescriptionMinutes: 45, fieldUpdatedAt: {} } };
  const remote = {
    profile: {
      goalText: '力量增肌',
      coachMemory: '每周三不能练',
      prescriptionMinutes: 60,
      updatedAt: '2026-12-23T03:00:00.000Z',
    },
  };
  const merged = CF.mergeAiState(emptyLocal, remote).profile;
  assert.equal(merged.goalText, '力量增肌');
  assert.equal(merged.coachMemory, '每周三不能练');
  assert.equal(merged.prescriptionMinutes, 60);
  assert.equal(CF.mergeAiState({ profile: emptyLocal.profile }, {}).profile, undefined);
  assert.equal(CF.mergeProfileState(emptyLocal.profile, null), null);
});

test('每周训练次数、目标体重与比赛日期也会随个人设定同步', () => {
  const local = {
    profile: {
      weeklyGoal: 5,
      targetWeight: '72.5',
      raceDate: '2027-04-18',
      fieldUpdatedAt: {
        weeklyGoal: '2026-12-23T10:00:00.000Z',
        targetWeight: '2026-12-23T10:00:00.000Z',
        raceDate: '2026-12-23T10:00:00.000Z',
      },
    },
  };
  const remote = {
    profile: {
      weeklyGoal: 3,
      targetWeight: '75',
      raceDate: '2027-03-01',
      updatedAt: '2026-12-23T03:00:00.000Z',
    },
  };
  const merged = CF.mergeAiState(local, remote).profile;
  assert.equal(merged.weeklyGoal, 5);
  assert.equal(merged.targetWeight, '72.5');
  assert.equal(merged.raceDate, '2027-04-18');
  assert.equal(merged.prescriptionMinutes, 45);
});
