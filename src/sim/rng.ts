/**
 * [INPUT]: 无
 * [OUTPUT]: 对外提供 createRng(seed) → { uniform, gauss }
 * [POS]: sim 的确定性随机源，被 langevin 消费；同一种子 → 同一条轨迹，保证数据可复现
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export interface Rng {
  uniform(): number;   // [0, 1)
  gauss(): number;     // N(0, 1)
}

/** mulberry32 + Box–Muller；Box–Muller 一次产出两个正态数，缓存第二个 */
export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  let spare = NaN;

  const uniform = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const gauss = () => {
    if (!Number.isNaN(spare)) {
      const g = spare;
      spare = NaN;
      return g;
    }
    const r = Math.sqrt(-2 * Math.log(1 - uniform()));
    const a = 2 * Math.PI * uniform();
    spare = r * Math.sin(a);
    return r * Math.cos(a);
  };

  return { uniform, gauss };
}
