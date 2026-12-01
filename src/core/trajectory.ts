/**
 * [INPUT]: 依赖 ./pfold 的 decodePfold，依赖 sim 的 goModelFromNative / computeForces / observables / superpose
 * [OUTPUT]: 对外提供 openTrajectory()、Trajectory / Series 类型、frameView()
 * [POS]: core 的装载器：把原始坐标变成「坐标 + 全部观测序列 + 力场」，是播放器的唯一数据源
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { decodePfold, type PfoldHeader } from './pfold.ts';
import { goModelFromNative, computeForces, type GoModel } from '../sim/go-model.ts';
import { nativeFraction, dynamicSs } from '../sim/observables.ts';
import { radiusOfGyration, superpose } from '../sim/geometry.ts';
import type { Ss } from '../sim/pdb.ts';

/** 逐帧观测序列，长度都等于帧数；helix / strand 为 frames × n 的平滑权重 */
export interface Series {
  q: Float32Array;
  rmsd: Float32Array;
  rg: Float32Array;
  energy: Float32Array;
  helix: Float32Array;
  strand: Float32Array;
}

export interface Trajectory {
  header: PfoldHeader;
  model: GoModel;
  n: number;
  frames: number;
  positions: Float32Array;
  nativeSs: Ss[];
  series: Series;
}

export function openTrajectory(buffer: ArrayBuffer): Trajectory {
  const { header, positions } = decodePfold(buffer);
  const model = goModelFromNative(Float64Array.from(header.native), Int32Array.from(header.contacts));
  const nativeSs = [...header.nativeSs] as Ss[];
  return {
    header,
    model,
    n: model.n,
    frames: header.frames,
    positions,
    nativeSs,
    series: analyze(model, nativeSs, positions, header.frames),
  };
}

export function frameView(t: Trajectory, frame: number): Float32Array {
  const size = t.n * 3;
  return t.positions.subarray(frame * size, (frame + 1) * size);
}

/* ------------------------------------------------------------------ *
 *  观测量推导
 * ------------------------------------------------------------------ */

/** 二级结构权重的时间平滑半窗（帧）：阈值判定会闪烁，平滑后螺旋是「长出来」的 */
const SS_SMOOTH = 6;

function analyze(model: GoModel, nativeSs: Ss[], positions: Float32Array, frames: number): Series {
  const n = model.n;
  const s: Series = {
    q: new Float32Array(frames),
    rmsd: new Float32Array(frames),
    rg: new Float32Array(frames),
    energy: new Float32Array(frames),
    helix: new Float32Array(frames * n),
    strand: new Float32Array(frames * n),
  };
  const x = new Float64Array(n * 3);
  const f = new Float64Array(n * 3);
  for (let k = 0; k < frames; k++) {
    x.set(positions.subarray(k * n * 3, (k + 1) * n * 3));
    s.q[k] = nativeFraction(model, x);
    s.rmsd[k] = superpose(x, model.native).rmsd;
    s.rg[k] = radiusOfGyration(x);
    s.energy[k] = computeForces(model, x, f);
    dynamicSs(model, nativeSs, x).forEach((tag, i) => {
      s.helix[k * n + i] = tag === 'H' ? 1 : 0;
      s.strand[k * n + i] = tag === 'E' ? 1 : 0;
    });
  }
  s.helix = smoothInTime(s.helix, frames, n);
  s.strand = smoothInTime(s.strand, frames, n);
  return s;
}

/** 逐残基的滑动平均，前缀和实现：窗口在首尾自然截短，不需要边界分支 */
function smoothInTime(w: Float32Array, frames: number, n: number): Float32Array {
  const out = new Float32Array(w.length);
  const prefix = new Float64Array(frames + 1);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < frames; k++) prefix[k + 1] = prefix[k] + w[k * n + i];
    for (let k = 0; k < frames; k++) {
      const lo = Math.max(0, k - SS_SMOOTH);
      const hi = Math.min(frames, k + SS_SMOOTH + 1);
      out[k * n + i] = (prefix[hi] - prefix[lo]) / (hi - lo);
    }
  }
  return out;
}
