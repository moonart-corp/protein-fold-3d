/**
 * [INPUT]: 依赖 ./trajectory 的 Trajectory
 * [OUTPUT]: 对外提供 sampleFrame()、Sample 类型、phaseAt()
 * [POS]: core 的帧间插值器：浮点帧号 → 平滑坐标 / 二级结构权重；渲染层只吃 Sample，不碰原始帧
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { Trajectory } from './trajectory.ts';
import type { Phase } from './pfold.ts';

export interface Sample {
  positions: Float32Array;  // n × 3
  helix: Float32Array;      // n
  strand: Float32Array;     // n
}

export function createSample(n: number): Sample {
  return { positions: new Float32Array(n * 3), helix: new Float32Array(n), strand: new Float32Array(n) };
}

/** 相邻两帧线性插值，结果写入 out（零分配，逐帧调用） */
export function sampleFrame(t: Trajectory, frame: number, out: Sample): Sample {
  const a = Math.floor(frame);
  const b = Math.min(t.frames - 1, a + 1);
  const u = frame - a;
  lerpInto(out.positions, t.positions, a * t.n * 3, b * t.n * 3, u);
  lerpInto(out.helix, t.series.helix, a * t.n, b * t.n, u);
  lerpInto(out.strand, t.series.strand, a * t.n, b * t.n, u);
  return out;
}

function lerpInto(out: Float32Array, src: Float32Array, ia: number, ib: number, u: number): void {
  for (let i = 0; i < out.length; i++) out[i] = src[ia + i] + (src[ib + i] - src[ia + i]) * u;
}

/** 当前帧所处的阶段：phases 按 start 升序，取最后一个已开始的 */
export function phaseAt(phases: Phase[], frame: number): Phase {
  return phases.reduce((cur, p) => (p.start <= frame ? p : cur), phases[0]);
}
