/**
 * [INPUT]: 依赖 src/sim 的随机链、天然接触、朗之万质心钉扎，依赖 data/pdb 的 1L2Y
 * [OUTPUT]: node:test 用例——瞎试对不上天然接触、键长保持、同种子可复现、质心不漂
 * [POS]: test 的对照与实时加热守门员
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePdb } from '../src/sim/pdb.ts';
import { buildGoModel } from '../src/sim/go-model.ts';
import { createRng } from '../src/sim/rng.ts';
import { pinCenter } from '../src/sim/langevin.ts';
import { writeRandomChain, createSearch } from '../src/sim/search.ts';
import { radiusOfGyration } from '../src/sim/geometry.ts';

const model = buildGoModel(parsePdb('1L2Y', readFileSync(new URL('../data/pdb/1L2Y.pdb', import.meta.url), 'utf8')));

test('随机链保持天然键长', () => {
  const x = new Float64Array(model.n * 3);
  writeRandomChain(model, createRng(1), x);
  for (let i = 0; i < model.n - 1; i++) {
    const d = Math.hypot(x[3 * (i + 1)] - x[3 * i], x[3 * (i + 1) + 1] - x[3 * i + 1], x[3 * (i + 1) + 2] - x[3 * i + 2]);
    assert.ok(Math.abs(d - model.bond0[i]) < 1e-6, `bond ${i}: ${d} vs ${model.bond0[i]}`);
  }
});

test('瞎试几百次，平均天然接触仍远低于折好', () => {
  const search = createSearch(model, 2026);
  search.tick(400);
  const s = search.state();
  assert.equal(s.trials, 400);
  assert.ok(s.meanQ < 0.25, `meanQ=${s.meanQ}`);
  assert.ok(s.latestQ < 1);
});

test('同一种子的瞎试可以复现', () => {
  const a = createSearch(model, 7);
  const b = createSearch(model, 7);
  a.tick(30);
  b.tick(30);
  assert.equal(a.state().meanQ, b.state().meanQ);
});

test('pinCenter 把质心贴回目标，并清掉整体速度', () => {
  const x = Float64Array.from(model.native, (v) => v + 12);
  const v = new Float64Array(x.length).fill(0.4);
  pinCenter(x, v, model.native);
  assert.ok(Math.abs(radiusOfGyration(x) - radiusOfGyration(model.native)) < 1e-6);
  let cx = 0;
  let tx = 0;
  let vx = 0;
  const n = model.n;
  for (let i = 0; i < n; i++) {
    cx += x[3 * i];
    tx += model.native[3 * i];
    vx += v[3 * i];
  }
  assert.ok(Math.abs(cx / n - tx / n) < 1e-8);
  assert.ok(Math.abs(vx / n) < 1e-8);
});
