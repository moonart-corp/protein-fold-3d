/**
 * [INPUT]: 依赖 src/lesson 的文案，依赖 pipeline/proteins 的折叠温度
 * [OUTPUT]: node:test 用例——进门三句、阶段问题、选择框结论、温度与管线一致
 * [POS]: test 的课堂文案守门员。推荐标准里要写在画面上的那几句，不能只活在 README
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOUNDARY, INTRO, LESSONS, labQuestion, lessonFor, questionFor } from '../src/lesson.ts';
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
