/**
 * [INPUT]: 依赖 ./pdb 的 Structure，依赖 ./geometry 的 angleAt / dihedralAt
 * [OUTPUT]: 对外提供 buildGoModel / nativeContacts / goModelFromNative / computeForces、GoModel / GoParams 类型、DEFAULT_PARAMS
 * [POS]: sim 的力场核心（Clementi–Onuchic Cα 结构基模型），被 langevin、observables、pipeline 消费；
 *        纯函数 + 预分配数组，浏览器实时模拟可直接复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { Structure } from './pdb.ts';
import { angleAt, dihedralAt } from './geometry.ts';

/* ------------------------------------------------------------------ *
 *  E = Σ Kb(r-r0)²  + Σ Kθ(θ-θ0)²
 *    + Σ Kφ1[1-cos(φ-φ0)] + Kφ3[1-cos 3(φ-φ0)]
 *    + Σ_native   ε[5(r0/r)^12 - 6(r0/r)^10]
 *    + Σ_nonnative ε(σ/r)^12
 *
 *  约化单位：长度 Å、能量 ε、质量 1、温度 ε/kB。
 *  天然结构恰是全局极小：每个天然接触贡献 -ε。
 * ------------------------------------------------------------------ */

export interface GoParams {
  kBond: number;
  kAngle: number;
  kDih1: number;
  kDih3: number;
  epsilon: number;
  sigmaRep: number;      // 非天然对的排斥半径 Å
  contactCutoff: number; // 重原子间距小于它即视为天然接触 Å
  minSeparation: number; // |i-j| 至少为它才计入接触/排斥
}

export const DEFAULT_PARAMS: GoParams = {
  kBond: 100,
  kAngle: 20,
  kDih1: 1,
  kDih3: 0.5,
  epsilon: 1,
  sigmaRep: 4,
  contactCutoff: 4.5,
  minSeparation: 4,
};

export interface GoModel {
  n: number;
  native: Float64Array;     // 天然 Cα 坐标
  bond0: Float64Array;      // n-1
  angle0: Float64Array;     // n-2
  dih0: Float64Array;       // n-3
  contacts: Int32Array;     // 天然接触对 [i0,j0, i1,j1, ...]
  contact0: Float64Array;   // 天然接触的 Cα 距离
  repulsive: Int32Array;    // 非天然对
  params: GoParams;
}

/* ------------------------------------------------------------------ *
 *  建模：一切平衡值都取自天然结构
 *
 *  goModelFromNative 只需要「天然 Cα 坐标 + 天然接触表」，
 *  这正是 .pfold 文件头携带的内容 → 浏览器端可原样重建同一个力场。
 * ------------------------------------------------------------------ */

export function buildGoModel(s: Structure, params: GoParams = DEFAULT_PARAMS): GoModel {
  const native = Float64Array.from(s.residues.flatMap((r) => r.ca));
  return goModelFromNative(native, nativeContacts(s, params), params);
}

/** 重原子间距 < cutoff 且序列间隔 ≥ minSeparation 的残基对 */
export function nativeContacts(s: Structure, params: GoParams = DEFAULT_PARAMS): Int32Array {
  const pairs: number[] = [];
  const n = s.residues.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + params.minSeparation; j < n; j++) {
      if (heavyContact(s.residues[i].heavy, s.residues[j].heavy, params.contactCutoff)) pairs.push(i, j);
    }
  }
  return Int32Array.from(pairs);
}

export function goModelFromNative(native: Float64Array, contacts: Int32Array, params: GoParams = DEFAULT_PARAMS): GoModel {
  const n = native.length / 3;
  const dist = (i: number, j: number) => distance(native, i, j);
  const isNative = new Set<number>();
  for (let k = 0; k < contacts.length; k += 2) isNative.add(contacts[k] * n + contacts[k + 1]);

  const repulsive: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + params.minSeparation; j < n; j++) if (!isNative.has(i * n + j)) repulsive.push(i, j);
  }

  return {
    n,
    native,
    bond0: Float64Array.from({ length: n - 1 }, (_, i) => dist(i, i + 1)),
    angle0: Float64Array.from({ length: n - 2 }, (_, i) => angleAt(native, i, i + 1, i + 2)),
    dih0: Float64Array.from({ length: n - 3 }, (_, i) => dihedralAt(native, i, i + 1, i + 2, i + 3)),
    contacts,
    contact0: Float64Array.from({ length: contacts.length / 2 }, (_, k) => dist(contacts[2 * k], contacts[2 * k + 1])),
    repulsive: Int32Array.from(repulsive),
    params,
  };
}

function heavyContact(a: number[][], b: number[][], cutoff: number): boolean {
  const c2 = cutoff * cutoff;
  return a.some((p) => b.some((q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 < c2));
}

/* ------------------------------------------------------------------ *
 *  能量与力：f 被清零后写入 -∇E，返回总能量
 * ------------------------------------------------------------------ */

export function computeForces(m: GoModel, x: Float64Array, f: Float64Array): number {
  f.fill(0);
  return bondTerms(m, x, f) + angleTerms(m, x, f) + dihedralTerms(m, x, f) + pairTerms(m, x, f);
}

/** 沿 i→j 方向施加大小为 g = dE/dr 的一对力 */
function applyPair(x: Float64Array, f: Float64Array, i: number, j: number, g: number, r: number): void {
  for (let d = 0; d < 3; d++) {
    const c = (g * (x[3 * j + d] - x[3 * i + d])) / r;
    f[3 * i + d] += c;
    f[3 * j + d] -= c;
  }
}

function distance2(x: Float64Array, i: number, j: number): number {
  const dx = x[3 * j] - x[3 * i];
  const dy = x[3 * j + 1] - x[3 * i + 1];
  const dz = x[3 * j + 2] - x[3 * i + 2];
  return dx * dx + dy * dy + dz * dz;
}

const distance = (x: Float64Array, i: number, j: number) => Math.sqrt(distance2(x, i, j));

/** 非天然排斥在 2.5σ 外 < 2e-5 ε，直接跳过 */
const REPULSION_CUTOFF = 2.5;

function bondTerms(m: GoModel, x: Float64Array, f: Float64Array): number {
  let e = 0;
  for (let i = 0; i < m.n - 1; i++) {
    const r = distance(x, i, i + 1);
    const dr = r - m.bond0[i];
    e += m.params.kBond * dr * dr;
    applyPair(x, f, i, i + 1, 2 * m.params.kBond * dr, r);
  }
  return e;
}

function pairTerms(m: GoModel, x: Float64Array, f: Float64Array): number {
  const { epsilon: eps, sigmaRep } = m.params;
  let e = 0;
  for (let k = 0; k < m.contact0.length; k++) {
    const i = m.contacts[2 * k];
    const j = m.contacts[2 * k + 1];
    const r = distance(x, i, j);
    const q = (m.contact0[k] / r) ** 2;
    const s10 = q * q * q * q * q;
    const s12 = s10 * q;
    e += eps * (5 * s12 - 6 * s10);
    applyPair(x, f, i, j, (60 * eps * (s10 - s12)) / r, r);
  }
  const cut2 = (REPULSION_CUTOFF * sigmaRep) ** 2;
  for (let k = 0; k < m.repulsive.length; k += 2) {
    const i = m.repulsive[k];
    const j = m.repulsive[k + 1];
    const r2 = distance2(x, i, j);
    if (r2 > cut2) continue;
    const r = Math.sqrt(r2);
    const q = (sigmaRep * sigmaRep) / r2;
    const s12 = q * q * q * q * q * q;
    e += eps * s12;
    applyPair(x, f, i, j, (-12 * eps * s12) / r, r);
  }
  return e;
}

/* ------------------------------------------------------------------ *
 *  键角：θ = acos(û·v̂)，u = x_i - x_j，v = x_k - x_j
 *  ∂θ/∂x_i = -(v̂ - cosθ·û) / (|u| sinθ)，∂θ/∂x_k 对称，顶点取负和
 * ------------------------------------------------------------------ */

function angleTerms(m: GoModel, x: Float64Array, f: Float64Array): number {
  const k2 = 2 * m.params.kAngle;
  let e = 0;
  for (let a = 0; a < m.n - 2; a++) {
    diff(U, x, a, a + 1);
    diff(V, x, a + 2, a + 1);
    const lu = Math.sqrt(dot3(U, U));
    const lv = Math.sqrt(dot3(V, V));
    const cos = Math.max(-1, Math.min(1, dot3(U, V) / (lu * lv)));
    const sin = Math.max(Math.sqrt(1 - cos * cos), 1e-8);
    const dt = Math.acos(cos) - m.angle0[a];
    e += 0.5 * k2 * dt * dt;
    const g = (k2 * dt) / sin;   // (dE/dθ) / sinθ
    for (let d = 0; d < 3; d++) {
      const fi = (g * (V[d] / lv - (cos * U[d]) / lu)) / lu;
      const fk = (g * (U[d] / lu - (cos * V[d]) / lv)) / lv;
      f[3 * a + d] += fi;
      f[3 * (a + 2) + d] += fk;
      f[3 * (a + 1) + d] -= fi + fk;
    }
  }
  return e;
}

/* ------------------------------------------------------------------ *
 *  二面角（Blondel–Karplus 梯度）
 *  b1 = x_j - x_i，b2 = x_k - x_j，b3 = x_l - x_k，m = b1×b2，n = b2×b3
 *  ∂φ/∂x_i = -|b2|/|m|² m      ∂φ/∂x_l = |b2|/|n|² n
 *  记 r1 = b1·b2/|b2|²，r3 = b3·b2/|b2|²，中间两点：
 *  ∂φ/∂x_j = -(1+r1)∂φ/∂x_i + r3∂φ/∂x_l    ∂φ/∂x_k = r1∂φ/∂x_i - (1+r3)∂φ/∂x_l
 * ------------------------------------------------------------------ */

function dihedralTerms(m: GoModel, x: Float64Array, f: Float64Array): number {
  const { kDih1, kDih3 } = m.params;
  let e = 0;
  for (let t = 0; t < m.n - 3; t++) {
    diff(B1, x, t + 1, t);
    diff(B2, x, t + 2, t + 1);
    diff(B3, x, t + 3, t + 2);
    cross3(M, B1, B2);
    cross3(N, B2, B3);
    const m2 = dot3(M, M);
    const n2 = dot3(N, N);
    const b22 = dot3(B2, B2);
    if (m2 < 1e-12 || n2 < 1e-12) continue;

    const lb2 = Math.sqrt(b22);
    const dp = Math.atan2(lb2 * dot3(B1, N), dot3(M, N)) - m.dih0[t];
    e += kDih1 * (1 - Math.cos(dp)) + kDih3 * (1 - Math.cos(3 * dp));
    const dE = kDih1 * Math.sin(dp) + 3 * kDih3 * Math.sin(3 * dp);

    const r1 = dot3(B1, B2) / b22;
    const r3 = dot3(B3, B2) / b22;
    for (let d = 0; d < 3; d++) {
      const gi = (-lb2 / m2) * M[d];
      const gl = (lb2 / n2) * N[d];
      f[3 * t + d] -= dE * gi;
      f[3 * (t + 1) + d] -= dE * (-(1 + r1) * gi + r3 * gl);
      f[3 * (t + 2) + d] -= dE * (r1 * gi - (1 + r3) * gl);
      f[3 * (t + 3) + d] -= dE * gl;
    }
  }
  return e;
}

/* ------------------------------------------------------------------ *
 *  三维小向量：模块级暂存区，热循环里零分配
 * ------------------------------------------------------------------ */

const [U, V, B1, B2, B3, M, N] = Array.from({ length: 7 }, () => new Float64Array(3));

function diff(out: Float64Array, x: Float64Array, a: number, b: number): void {
  out[0] = x[3 * a] - x[3 * b];
  out[1] = x[3 * a + 1] - x[3 * b + 1];
  out[2] = x[3 * a + 2] - x[3 * b + 2];
}

function cross3(out: Float64Array, a: Float64Array, b: Float64Array): void {
  out[0] = a[1] * b[2] - a[2] * b[1];
  out[1] = a[2] * b[0] - a[0] * b[2];
  out[2] = a[0] * b[1] - a[1] * b[0];
}

function dot3(a: Float64Array, b: Float64Array): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
