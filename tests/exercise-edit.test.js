const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
const CF = require('../app/js/core.js');
require('../app/js/dayfile.js');

test('可自重动作区分纯自重与额外负重', () => {
  assert.equal(CF.isBodyweightExercise('双杠臂屈伸'), true);
  assert.equal(CF.isBodyweightExercise('引体向上'), true);
  assert.equal(CF.isBodyweightExercise('负重引体'), true);
  assert.equal(CF.isBodyweightExercise('双杠臂屈伸 + 负重'), true);
  assert.equal(CF.isBodyweightExercise('绳索臂屈伸'), false);
  assert.equal(CF.isBodyweightExercise('俯身哑铃飞鸟'), false);
  assert.equal(CF.formatLoadText(0, '双杠臂屈伸'), '自重');
  assert.equal(CF.formatLoadText(10, '双杠臂屈伸'), '自重 + 10 kg');
  assert.equal(CF.formatLoadText(10, '双杠臂屈伸', { compact: true, unit: false }), '自重+10');
  assert.equal(CF.formatLoadText(7.5, '俯身哑铃飞鸟'), '7.5 kg');
  assert.equal(CF.formatSetBrief({ weight: 0, reps: 12, sets: 4 }, '双杠臂屈伸'), '自重×12×4');
  assert.equal(CF.formatSetBrief({ weight: 10, reps: 6, sets: 3 }, '引体向上'), '自重+10kg×6×3');
});

test('日文件读入保留每组备注，不因编辑同步丢失', () => {
  const entry = {
    date: '2026-12-19',
    strength: [{
      exercise: '引体向上',
      group: '背',
      items: [{ weight: 0, reps: 6, sets: 5, note: '换用多种握法/姿势完成' }],
      note: '前两项训练后神经消耗较大',
    }],
    cardio: [],
  };
  const doc = CFDay.entryToDoc(entry);
  const back = CFDay.docToEntry(doc);
  assert.equal(back.strength[0].items[0].note, '换用多种握法/姿势完成');
  assert.equal(back.strength[0].items[0].weight, 0);
  assert.equal(back.strength[0].note, '前两项训练后神经消耗较大');
});

test('动作识别区分双杠臂屈伸、绳索臂屈伸和俯身哑铃飞鸟', () => {
  assert.equal(CF.detectExercise('双杠臂屈伸').n, '双杠臂屈伸');
  assert.equal(CF.detectExercise('俯身哑铃飞鸟').n, '俯身哑铃飞鸟');
  assert.equal(CF.detectExercise('俯卧哑铃飞鸟').n, '俯身哑铃飞鸟');
  assert.equal(CF.detectExercise('哑铃飞鸟').n, '哑铃飞鸟');
  assert.equal(CF.detectExercise('绳索臂屈伸').n, '绳索臂屈伸');
  assert.equal(CF.detectExercise('三头下压').n, '绳索臂屈伸');
  assert.equal(CF.detectExercise('器械夹胸').n, '器械夹胸');
  assert.equal(CF.detectExercise('卧推').n, '平板卧推');
});

test('编辑已有记录时用草稿完整替换，不合并出重复动作、组次或备注', () => {
  const target = {
    id: 'd-2026-12-19',
    date: '2026-12-19',
    strength: [
      { exercise: '平板卧推', group: '胸', items: [{ weight: 60, reps: 6, sets: 1 }, { weight: 75, reps: 5, sets: 3 }] },
      { exercise: '绳索臂屈伸', group: '臂', items: [{ weight: 0, reps: 12, sets: 3 }] },
    ],
    cardio: [{ kind: '跑步机', distanceKm: 5.05, sec: 2700, paceSec: 464, hrAvg: 161 }],
    body: {},
    notes: ['旧备注一', '旧备注二'],
    rawTexts: ['完整原始描述'],
    images: [{ id: 'img-1', name: 'a.jpg', path: 'data/workouts/images/2026/12/a.jpg' }],
    aiPending: false,
    aiProcessedAt: '2026-12-19T10:07:20.552Z',
    cardioEnrichVersion: 1,
  };
  const draft = JSON.parse(JSON.stringify(target));
  draft.strength = [
    { exercise: '平板卧推', group: '胸', items: [{ weight: 60, reps: 6, sets: 1 }, { weight: 75, reps: 5, sets: 3 }, { weight: 60, reps: 8, sets: 1 }] },
    { exercise: '双杠臂屈伸', group: '臂', items: [{ weight: 0, reps: 12, sets: 3 }, { weight: 0, reps: 10, sets: 1 }] },
    { exercise: '俯身哑铃飞鸟', group: '肩', items: [{ weight: 0, reps: 12, sets: 4 }] },
  ];
  draft.cardio[0].distanceKm = 5.005;
  draft.cardio[0].sec = 2322;
  draft.notes = ['新备注'];

  const saved = CF.replaceEntryFromDraft(target, draft, {
    date: '2026-12-19',
    images: [{ id: 'img-2', name: 'b.jpg' }],
    now: '2026-12-19T12:00:00.000Z',
  });

  assert.deepEqual(saved.strength.map((s) => s.exercise), ['平板卧推', '双杠臂屈伸', '俯身哑铃飞鸟']);
  assert.equal(saved.strength[0].items.length, 3);
  assert.equal(saved.strength[1].items.length, 2);
  assert.equal(saved.strength.some((s) => s.exercise === '绳索臂屈伸'), false);
  assert.equal(saved.cardio[0].distanceKm, 5.005);
  assert.equal(saved.cardio[0].sec, 2322);
  assert.deepEqual(saved.notes, ['新备注']);
  assert.deepEqual(saved.rawTexts, ['完整原始描述']);
  assert.deepEqual(saved.images.map((i) => i.id), ['img-1', 'img-2']);
  assert.equal(saved.editedAt, '2026-12-19T12:00:00.000Z');
  assert.equal(saved.aiPending, false);
});
