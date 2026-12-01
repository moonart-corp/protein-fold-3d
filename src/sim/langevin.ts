/**
 * [INPUT]: 依赖 ./go-model 的 GoModel / computeForces，依赖 ./rng 的 Rng
 * [OUTPUT]: 对外提供 createSystem()、step()、pinCenter()、System 类型
 * [POS]: sim 的积分器（BAOAB 朗之万动力学），被 pipeline 与浏览器实时加热共用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { computeForces, type GoModel } from './go-model.ts';
import type { Rng } from './rng.ts';

export interface System {
  model: GoModel;
  x: Float64Array;
  v: Float64Array;
  f: Float64Array;
  energy: number;       // 当前位形的势能
  temperature: number;  // ε/kB，可在步与步之间随时修改
  dt: number;
  gamma: number;        // 摩擦系数
  rng: Rng;
}

export function createSystem(model: GoModel, x0: Float64Array, rng: Rng, temperature: number): System {
  const x = Float64Array.from(x0);
  const f = new Float64Array(x.length);
  const energy = computeForces(model, x, f);
  const v = Float64Array.from(x, () => Math.sqrt(temperature) * rng.gauss());
  return { model, x, v, f, energy, temperature, dt: 0.005, gamma: 1, rng };
}

/* ------------------------------------------------------------------ *
 *  BAOAB（Leimkuhler–Matthews）：半踢 B、半漂 A、热浴 O、半漂 A、半踢 B
 *  质量取 1，热浴一步精确求解：v ← c1·v + c2·√T·ξ
 * ------------------------------------------------------------------ */

export function step(s: System, nSteps = 1): void {
  const { x, v, f, dt, rng } = s;
  const c1 = Math.exp(-s.gamma * dt);
  const c2 = Math.sqrt((1 - c1 * c1) * s.temperature);
  for (let t = 0; t < nSteps; t++) {
    for (let i = 0; i < x.length; i++) {
      v[i] += 0.5 * dt * f[i];
      x[i] += 0.5 * dt * v[i];
      v[i] = c1 * v[i] + c2 * rng.gauss();
      x[i] += 0.5 * dt * v[i];
    }
    s.energy = computeForces(s.model, x, f);
    for (let i = 0; i < x.length; i++) v[i] += 0.5 * dt * f[i];
  }
}

/** 去掉整体平移：质心贴回 target，质心速度清零。链还在转，只是不漂出镜头。 */
export function pinCenter(x: Float64Array, v: Float64Array, target: Float64Array): void {
  const n = x.length / 3;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let vx = 0;
  let vy = 0;
  let vz = 0;
  let tx = 0;
  let ty = 0;
  let tz = 0;
  for (let i = 0; i < n; i++) {
    cx += x[3 * i];
    cy += x[3 * i + 1];
    cz += x[3 * i + 2];
    vx += v[3 * i];
    vy += v[3 * i + 1];
    vz += v[3 * i + 2];
    tx += target[3 * i];
    ty += target[3 * i + 1];
    tz += target[3 * i + 2];
  }
  cx /= n;
  cy /= n;
  cz /= n;
  vx /= n;
  vy /= n;
  vz /= n;
  tx /= n;
  ty /= n;
  tz /= n;
  const dx = tx - cx;
  const dy = ty - cy;
  const dz = tz - cz;
  for (let i = 0; i < n; i++) {
    x[3 * i] += dx;
    x[3 * i + 1] += dy;
    x[3 * i + 2] += dz;
    v[3 * i] -= vx;
    v[3 * i + 1] -= vy;
    v[3 * i + 2] -= vz;
  }
}
