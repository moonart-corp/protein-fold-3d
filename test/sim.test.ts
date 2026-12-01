/**
 * [INPUT]: 依赖 src/sim 全部模块，依赖 data/pdb 下入库的天然结构
 * [OUTPUT]: node:test 用例——解析、力场梯度、叠合、观测量、积分器的物理正确性
 * [POS]: test 的物理层守门员：解析力与数值梯度必须一致，天然态必须是能量极小
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePdb } from '../src/sim/pdb.ts';
import { buildGoModel, computeForces } from '../src/sim/go-model.ts';
import { superpose, radiusOfGyration } from '../src/sim/geometry.ts';
import { nativeFraction, dynamicSs } from '../src/sim/observables.ts';
import { createSystem, step } from '../src/sim/langevin.ts';
import { createRng } from '../src/sim/rng.ts';

const load = (id: string) => parsePdb(id, readFileSync(new URL(`../data/pdb/${id}.pdb`, import.meta.url), 'utf8'));

test('parsePdb 只取首个模型、首条链，序列与二级结构正确', () => {
  const s = load('1L2Y');
  assert.equal(s.residues.map((r) => r.code).join(''), 'NLYIQWLKDGGPSSGRPPPS');
  assert.equal(s.ss.join(''), 'HHHHHHHHHHHHHHHCCCCC');
  assert.equal(load('1PGA').residues.length, 56);
});

test('解析力 = 能量的负数值梯度', () => {
  const m = buildGoModel(load('1YRF'));
  const rng = createRng(1);
  const x = m.native.map((v) => v + 1.5 * (rng.uniform() - 0.5));
  const f = new Float64Array(x.length);
  computeForces(m, x, f);
  const scratch = new Float64Array(x.length);
  const h = 1e-6;
  for (let i = 0; i < x.length; i++) {
    const xp = Float64Array.from(x); xp[i] += h;
    const xm = Float64Array.from(x); xm[i] -= h;
    const num = -(computeForces(m, xp, scratch) - computeForces(m, xm, scratch)) / (2 * h);
    assert.ok(Math.abs(num - f[i]) < 1e-4 * Math.max(1, Math.abs(num)), `coord ${i}: ${num} vs ${f[i]}`);
  }
});

test('天然态是能量极小：键角二面角为零，每个天然接触贡献 -ε', () => {
  const m = buildGoModel(load('1PGA'));
  const f = new Float64Array(m.native.length);
  const e = computeForces(m, m.native, f);
  assert.ok(m.contact0.length > 50);
  assert.ok(Math.abs(e + m.contact0.length) < 0.05 * m.contact0.length, `E=${e}, contacts=${m.contact0.length}`);
  assert.equal(nativeFraction(m, m.native), 1);
});

test('superpose：刚体变换后的副本 RMSD 为 0', () => {
  const x = buildGoModel(load('1L2Y')).native;
  const [c, s] = [Math.cos(1.1), Math.sin(1.1)];
  const y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i += 3) {
    y[i] = c * x[i] - s * x[i + 1] + 5;
    y[i + 1] = s * x[i] + c * x[i + 1] - 2;
    y[i + 2] = x[i + 2] + 7;
  }
  const { rmsd, aligned } = superpose(y, x);
  assert.ok(rmsd < 1e-6, `rmsd=${rmsd}`);
  assert.ok(Math.abs(aligned[0] - x[0]) < 1e-6);
  assert.ok(Math.abs(radiusOfGyration(y) - radiusOfGyration(x)) < 1e-9);
});

test('dynamicSs：天然态复现天然二级结构', () => {
  const s = load('1YRF');
  const m = buildGoModel(s);
  const ss = dynamicSs(m, s.ss, m.native);
  const agree = ss.filter((t, i) => t === s.ss[i]).length;
  assert.ok(agree / ss.length > 0.9, `${ss.join('')} vs ${s.ss.join('')}`);
});

test('朗之万：低温下天然态保持折叠，高温下展开；同种子可复现', () => {
  const m = buildGoModel(load('1L2Y'));
  const run = (T: number, seed: number) => {
    const sys = createSystem(m, m.native, createRng(seed), T);
    step(sys, 20000);
    return nativeFraction(m, sys.x);
  };
  assert.ok(run(0.3, 1) > 0.8);
  assert.ok(run(3.0, 1) < 0.4);
  assert.equal(run(0.6, 42), run(0.6, 42));
});
