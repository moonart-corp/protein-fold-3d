/**
 * [INPUT]: 依赖 ./go-model 的 GoModel / computeForces，依赖 ./rng 的 Rng
 * [OUTPUT]: 对外提供 createSystem()、step()、System 类型
 * [POS]: sim 的积分器（BAOAB 朗之万动力学），被 pipeline 驱动，未来被浏览器实时模式驱动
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
