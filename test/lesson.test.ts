/**
 * [INPUT]: 依赖 src/lesson 的文案与结论算法，依赖 src/ui/share 的深链接，依赖 pipeline/proteins 的折叠温度
 * [OUTPUT]: node:test 用例——进门三句、六问落点、阶段结论、地址栏、选择框结论、温度与管线一致
 * [POS]: test 的课堂文案守门员。推荐标准里要写在画面上的那几句，不能只活在 README
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOUNDARY, INTRO, LESSONS, MODEL_FIXED, NOT_ANSWERED, QUESTIONS, heatExpectation, labQuestion, lessonFor, modelFacts, phaseClaims, questionById, questionFor } from '../src/lesson.ts';
import { resolveScene, shareSearch } from '../src/ui/share.ts';
import { PROTEINS } from '../pipeline/proteins.ts';

test('画面边界写明理想漏斗，并且 τ 不是微秒', () => {
  assert.match(BOUNDARY, /理想漏斗/);
  assert.match(BOUNDARY, /不是实验/);
  assert.match(BOUNDARY, /τ 不是微秒/);
});

test('进门正好三句，先讲人话，右下角是终点', () => {
  assert.equal(INTRO.length, 3);
  assert.match(INTRO[0].text, /天然接触/);
  assert.match(INTRO[1].text, /链有多散/);
  assert.match(INTRO[2].text, /右下角是折好的终点/);
});

test('三个蛋白的选择框写着该看的结论，折叠温度与管线一致', () => {
  assert.match(LESSONS['trp-cage'].option, /看下坡/);
  assert.match(LESSONS['villin-hp35'].option, /螺旋先撑开/);
  assert.match(LESSONS['protein-g-b1'].option, /看双谷/);
  assert.match(LESSONS['protein-g-b1'].watch, /能垒/);
  for (const spec of PROTEINS) assert.equal(lessonFor(spec.key).foldT, spec.foldTemperature);
});

test('每个阶段留一个问句', () => {
  for (const title of ['高温展开态', '骤然降温', '整体压紧', '二级结构成形', '抵达天然态']) {
    assert.match(questionFor(title), /？/);
  }
  assert.match(questionFor('骤然降温'), /先变的是天然接触/);
});

test('温度滑块的问题随冷热切换', () => {
  const hot = labQuestion(2.5, 0.45, 20);
  const cold = labQuestion(0.2, 0.45, 20);
  const mid = labQuestion(0.45, 0.45, 56);
  assert.match(hot, /散开/);
  assert.match(cold, /右下/);
  assert.match(mid, /加热/);
  assert.match(mid, /比较长/);
  assert.doesNotMatch(hot, /比较长/);
});

test('画面简介不把 τ 说成微秒', () => {
  for (const lesson of Object.values(LESSONS)) assert.doesNotMatch(lesson.blurb, /微秒/);
  assert.doesNotMatch(PROTEINS.find((p) => p.key === 'villin-hp35')!.blurb, /微秒级/);
});

test('门口正好六句，每句落到已知蛋白和阶段', () => {
  const ids = QUESTIONS.map((q) => q.id);
  assert.deepEqual(ids, ['levinthal', 'funnel', 'two-state', 'order', 'core', 'heat']);
  const phases = new Set(['高温展开态', '骤然降温', '整体压紧', '二级结构成形', '抵达天然态']);
  for (const q of QUESTIONS) {
    assert.ok(LESSONS[q.protein], q.id);
    assert.ok(phases.has(q.phase), q.id);
    assert.match(q.ask, /？|哪/);
  }
  assert.equal(questionById('order')?.protein, 'villin-hp35');
  assert.equal(questionById('heat')?.lab, true);
  assert.match(questionById('core')!.lead, /不区分疏水亲水/);
  assert.match(questionById('levinthal')!.lead, /不是穷举/);
  assert.equal(questionById('missing'), undefined);
});

test('这页不回答的四行和模型卡片在页面文案里', () => {
  assert.match(NOT_ANSWERED.join('\n'), /真实折叠路径/);
  assert.match(NOT_ANSWERED.join('\n'), /AlphaFold/);
  assert.match(NOT_ANSWERED.join('\n'), /微秒/);
  assert.match(MODEL_FIXED.join('\n'), /Clementi/);
  assert.match(MODEL_FIXED.join('\n'), /τ 不是微秒/);
  assert.match(modelFacts({ name: 'Trp-cage', pdb: '1L2Y', n: 20, foldT: 0.45, landscapeT: 0.85 }), /1L2Y/);
  assert.match(modelFacts({ name: 'Trp-cage', pdb: '1L2Y', n: 20, foldT: 0.45, landscapeT: 0.85 }), /0.45/);
});

test('加热之前就写明长链折不回去、短链等得及', () => {
  assert.match(heatExpectation(56), /折不回去/);
  assert.match(heatExpectation(56), /自由能面/);
  assert.match(heatExpectation(20), /等得及/);
  assert.doesNotMatch(heatExpectation(20), /折不回去/);
});

test('阶段结论跟着数据：谁先发生，就说谁先', () => {
  const q = [0, 0, 0.4, 0.6, 0.8, 1];
  const rg = [30, 29, 28, 27, 26, 12];
  const ssFirst = phaseClaims({
    phases: [
      { title: '高温展开态', start: 0 },
      { title: '骤然降温', start: 1 },
      { title: '二级结构成形', start: 2 },
      { title: '整体压紧', start: 4 },
      { title: '抵达天然态', start: 5 },
    ],
    q,
    rg,
  });
  assert.match(ssFirst['二级结构成形'], /还没有压紧/);
  assert.match(ssFirst['整体压紧'], /已经起来/);
  assert.match(ssFirst['骤然降温'], /天然接触先于/);
  assert.match(ssFirst['高温展开态'], /不是构象空间的穷举/);
  assert.match(ssFirst['抵达天然态'], /十成/);

  const collapseFirst = phaseClaims({
    phases: [
      { title: '高温展开态', start: 0 },
      { title: '骤然降温', start: 0 },
      { title: '整体压紧', start: 1 },
      { title: '二级结构成形', start: 4 },
      { title: '抵达天然态', start: 5 },
    ],
    q: [0.2, 0.2, 0.2, 0.2, 0.25, 0.9],
    rg: [20, 10, 9, 9, 9, 8],
  });
  assert.match(collapseFirst['二级结构成形'], /已经压紧/);
  assert.match(collapseFirst['整体压紧'], /还没起来/);
  assert.match(collapseFirst['骤然降温'], /链先变紧/);
});

test('深链接：地址栏写了的项优先，没写帧才落到问题的阶段', () => {
  const order = questionById('order');
  const fromQuestion = resolveScene(
    { protein: null, frame: null, color: null, ghost: null, beads: null, compare: null, lab: null },
    order,
    'trp-cage',
  );
  assert.equal(fromQuestion.protein, 'villin-hp35');
  assert.equal(fromQuestion.phase, '二级结构成形');
  assert.equal(fromQuestion.frame, null);

  const shared = resolveScene(
    { protein: 'trp-cage', frame: 12, color: 'hydrophobic', ghost: true, beads: false, compare: false, lab: false },
    order,
    'trp-cage',
  );
  assert.equal(shared.protein, 'trp-cage');
  assert.equal(shared.frame, 12);
  assert.equal(shared.phase, null);
  assert.equal(shared.color, 'hydrophobic');
  assert.equal(shared.lab, false);

  const heat = resolveScene(
    { protein: null, frame: null, color: null, ghost: null, beads: null, compare: null, lab: null },
    questionById('heat'),
    'trp-cage',
  );
  assert.equal(heat.lab, true);
  assert.equal(
    shareSearch({ q: 'order', protein: 'villin-hp35', frame: 12.6, color: 'ss', ghost: false, beads: true, compare: true, lab: false }),
    'q=order&protein=villin-hp35&frame=13&color=ss&ghost=0&beads=1&compare=1&intro=0',
  );
});
