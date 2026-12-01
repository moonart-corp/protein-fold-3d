/**
 * [INPUT]: 依赖 ./go-model 的 GoModel，依赖 ./rng 的 Rng，依赖 ./observables 的 nativeFraction
 * [OUTPUT]: 对外提供 writeRandomChain()、createSearch()、SearchSnapshot 类型
 * [POS]: sim 的 Levinthal 对照。固定键长、方向随机，不奖励天然接触；和漏斗轨迹并排给课堂上的人看
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { GoModel } from './go-model.ts';
import type { Rng } from './rng.ts';
import { createRng } from './rng.ts';
import { nativeFraction } from './observables.ts';

export interface SearchSnapshot {
  trials: number;
  meanQ: number;
  latestQ: number;
  latest: Float64Array;
}

export interface Search {
  state(): SearchSnapshot;
  tick(batch: number): void;
}

/**
 * 从原点长出一条折线：键长取天然值，方向随机，过近则换方向。
 * 这不是构象空间的均匀抽样，只是「不看漏斗、换一个形状」的对照。
 */
export function writeRandomChain(model: GoModel, rng: Rng, out: Float64Array): void {
  out[0] = 0;
  out[1] = 0;
  out[2] = 0;
  let px = 0;
  let py = 0;
  let pz = 1;
  for (let i = 1; i < model.n; i++) {
    const bond = model.bond0[i - 1];
    let dx = 0;
    let dy = 0;
    let dz = 1;
    for (let attempt = 0; attempt < 8; attempt++) {
      const gx = rng.gauss();
      const gy = rng.gauss();
      const gz = rng.gauss();
      const len = Math.hypot(gx, gy, gz) || 1;
      dx = gx / len;
      dy = gy / len;
      dz = gz / len;
      if (dx * px + dy * py + dz * pz < -0.15 && attempt < 7) continue;
      const x = out[3 * (i - 1)] + dx * bond;
      const y = out[3 * (i - 1) + 1] + dy * bond;
      const z = out[3 * (i - 1) + 2] + dz * bond;
      let clash = false;
      for (let j = 0; j < i - 2; j++) {
        const d2 = (x - out[3 * j]) ** 2 + (y - out[3 * j + 1]) ** 2 + (z - out[3 * j + 2]) ** 2;
        if (d2 < 16) {
          clash = true;
          break;
        }
      }
      out[3 * i] = x;
      out[3 * i + 1] = y;
      out[3 * i + 2] = z;
      if (!clash || attempt === 7) break;
    }
    px = dx;
    py = dy;
    pz = dz;
  }
}

export function createSearch(model: GoModel, seed: number): Search {
  const rng = createRng(seed);
  const latest = new Float64Array(model.n * 3);
  let trials = 0;
  let sumQ = 0;
  let latestQ = 0;

  return {
    state: () => ({ trials, meanQ: trials ? sumQ / trials : 0, latestQ, latest }),
    tick(batch) {
      for (let i = 0; i < batch; i++) {
        writeRandomChain(model, rng, latest);
        latestQ = nativeFraction(model, latest);
        sumQ += latestQ;
        trials++;
      }
    },
  };
}
