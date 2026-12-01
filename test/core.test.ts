/**
 * [INPUT]: 依赖 src/core 的 pfold / trajectory / timeline / sample，依赖 public/data 下入库的 .pfold
 * [OUTPUT]: node:test 用例——编解码往返、观测量推导、时间轴边界、插值、入库数据的教学质量门槛
 * [POS]: test 的数据层守门员：入库轨迹必须「真的折叠了」，且讲解阶段按时间严格递增
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encodePfold, decodePfold } from '../src/core/pfold.ts';
import { openTrajectory, type Trajectory } from '../src/core/trajectory.ts';
import { createTimeline, BASE_FPS } from '../src/core/timeline.ts';
import { createSample, sampleFrame, phaseAt } from '../src/core/sample.ts';
import { PROTEINS } from '../pipeline/proteins.ts';

const open = (key: string): Trajectory => {
  const b = readFileSync(new URL(`../public/data/${key}.pfold`, import.meta.url));
  return openTrajectory(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};

test('pfold 编解码往返无损，坐标区 4 字节对齐', () => {
  const t = open('trp-cage');
  const bytes = encodePfold({ header: t.header, positions: t.positions });
  const back = decodePfold(bytes.buffer as ArrayBuffer);
  assert.deepEqual(back.header, t.header);
  assert.deepEqual(back.positions, t.positions);
  assert.equal(back.positions.byteOffset % 4, 0);
});

for (const spec of PROTEINS) {
  test(`${spec.key}：从展开态出发，终态贴近天然结构`, () => {
    const t = open(spec.key);
    const { q, rmsd } = t.series;
    assert.equal(t.positions.length, t.frames * t.n * 3);
    assert.ok(q[0] < 0.3, `起始 Q=${q[0]}`);
    const tail = Array.from(rmsd.slice(-50));
    assert.ok(tail.reduce((a, b) => a + b, 0) / tail.length < 2.5, `末段 RMSD 均值过大`);
  });

  test(`${spec.key}：讲解阶段严格递增，首个阶段从第 0 帧开始`, () => {
    const starts = open(spec.key).header.phases.map((p) => p.start);
    assert.equal(starts[0], 0);
    starts.slice(1).forEach((s, i) => assert.ok(s > starts[i], `阶段 ${i + 1} 与前一阶段同帧：${starts}`));
  });
}

test('timeline：播放推进、到尾自停、seek 钳制', () => {
  const tl = createTimeline(100);
  const seen: number[] = [];
  tl.subscribe((s) => seen.push(s.frame));
  tl.play();
  tl.tick(1);
  assert.equal(tl.state().frame, BASE_FPS);
  tl.setSpeed(4);
  tl.tick(10);
  assert.deepEqual([tl.state().frame, tl.state().playing], [99, false]);
  tl.play();
  assert.equal(tl.state().frame, 0, '到尾后再播放从头开始');
  tl.seek(-5);
  assert.equal(tl.state().frame, 0);
  assert.ok(seen.length > 3);
});

test('sampleFrame：整数帧原样返回，半帧取中点；phaseAt 取最近已开始阶段', () => {
  const t = open('trp-cage');
  const s = createSample(t.n);
  sampleFrame(t, 10, s);
  assert.equal(s.positions[0], t.positions[10 * t.n * 3]);
  sampleFrame(t, 10.5, s);
  const a = t.positions[10 * t.n * 3];
  const b = t.positions[11 * t.n * 3];
  assert.ok(Math.abs(s.positions[0] - (a + b) / 2) < 1e-5);
  const phases = t.header.phases;
  assert.equal(phaseAt(phases, 0), phases[0]);
  assert.equal(phaseAt(phases, t.frames - 1), phases[phases.length - 1]);
});
