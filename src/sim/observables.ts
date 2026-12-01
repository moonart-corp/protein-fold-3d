/**
 * [INPUT]: 依赖 ./go-model 的 GoModel，依赖 ./geometry 的 dihedralAt / Coords
 * [OUTPUT]: 对外提供 contactFormed / nativeFraction / residueNativeness / dynamicSs
 * [POS]: sim 的观测量层，被 pipeline 写入轨迹、被 panels 实时计算接触图；全部只读纯函数
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { GoModel } from './go-model.ts';
import type { Ss } from './pdb.ts';
import { dihedralAt, type Coords } from './geometry.ts';

/** 天然接触 k 在位形 x 中是否形成：距离不超过天然值的 1.2 倍 */
export function contactFormed(m: GoModel, x: Coords, k: number): boolean {
  const i = m.contacts[2 * k];
  const j = m.contacts[2 * k + 1];
  const r = Math.hypot(x[3 * i] - x[3 * j], x[3 * i + 1] - x[3 * j + 1], x[3 * i + 2] - x[3 * j + 2]);
  return r <= 1.2 * m.contact0[k];
}

/** Q：已形成的天然接触占比，折叠反应坐标 */
export function nativeFraction(m: GoModel, x: Coords): number {
  let formed = 0;
  for (let k = 0; k < m.contact0.length; k++) if (contactFormed(m, x, k)) formed++;
  return formed / Math.max(1, m.contact0.length);
}

/** 每个残基参与的天然接触中已形成的比例；无天然接触的残基记 1（它不欠结构任何东西） */
export function residueNativeness(m: GoModel, x: Coords): Float32Array {
  const formed = new Float32Array(m.n);
  const total = new Float32Array(m.n);
  for (let k = 0; k < m.contact0.length; k++) {
    const hit = contactFormed(m, x, k) ? 1 : 0;
    for (const r of [m.contacts[2 * k], m.contacts[2 * k + 1]]) {
      formed[r] += hit;
      total[r] += 1;
    }
  }
  return formed.map((v, i) => (total[i] ? v / total[i] : 1));
}

/* ------------------------------------------------------------------ *
 *  逐帧二级结构
 *
 *  Cα 模型没有氢键，无法跑 DSSP。改用「天然标签 × 局部已就位 × 已有接触」：
 *  残基 i 的天然标签为 H/E，覆盖它的 Cα 赝二面角都落在天然值 ±tol 内，
 *  且它至少形成了一个天然接触（螺旋是 i,i+4，折叠片是跨链配对），
 *  则本帧记为该标签，否则记 C。螺旋和折叠片用同一条规则，无需分支。
 * ------------------------------------------------------------------ */

const DIHEDRAL_TOLERANCE = (50 * Math.PI) / 180;

export function dynamicSs(m: GoModel, nativeSs: Ss[], x: Coords, nativeness = residueNativeness(m, x)): Ss[] {
  const ok = Array.from({ length: m.n - 3 }, (_, t) => {
    const d = dihedralAt(x, t, t + 1, t + 2, t + 3) - m.dih0[t];
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < DIHEDRAL_TOLERANCE;
  });
  return nativeSs.map((tag, i) => {
    const windows = [i - 3, i - 2, i - 1, i].filter((t) => t >= 0 && t < ok.length && nativeSs[t] === tag && nativeSs[t + 3] === tag);
    const local = windows.length > 0 && windows.every((t) => ok[t]);
    return tag !== 'C' && local && nativeness[i] > 0 ? tag : 'C';
  });
}
