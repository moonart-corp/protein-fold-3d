/**
 * [INPUT]: 无
 * [OUTPUT]: 对外提供 Coords 类型、angleAt / dihedralAt / radiusOfGyration / superpose
 * [POS]: sim 的几何底座，被 go-model（取平衡值）、observables（RMSD/Rg）与 pipeline（逐帧对齐）消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

/** 扁平坐标 [x0,y0,z0, x1,y1,z1, ...]，全项目统一的坐标形态 */
export type Coords = Float64Array | Float32Array;

/* ------------------------------------------------------------------ *
 *  键角 / 二面角
 * ------------------------------------------------------------------ */

function sub(x: Coords, a: number, b: number): [number, number, number] {
  return [x[3 * a] - x[3 * b], x[3 * a + 1] - x[3 * b + 1], x[3 * a + 2] - x[3 * b + 2]];
}

function cross(a: number[], b: number[]): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** 以 j 为顶点的键角 i-j-k，弧度 */
export function angleAt(x: Coords, i: number, j: number, k: number): number {
  const u = sub(x, i, j);
  const v = sub(x, k, j);
  const c = dot(u, v) / Math.sqrt(dot(u, u) * dot(v, v));
  return Math.acos(Math.max(-1, Math.min(1, c)));
}

/** IUPAC 约定的二面角 i-j-k-l，范围 (-π, π] */
export function dihedralAt(x: Coords, i: number, j: number, k: number, l: number): number {
  const b1 = sub(x, j, i);
  const b2 = sub(x, k, j);
  const b3 = sub(x, l, k);
  const m = cross(b1, b2);
  const n = cross(b2, b3);
  return Math.atan2(Math.sqrt(dot(b2, b2)) * dot(b1, n), dot(m, n));
}

/* ------------------------------------------------------------------ *
 *  整体形状
 * ------------------------------------------------------------------ */

function centroid(x: Coords): [number, number, number] {
  const n = x.length / 3;
  const c: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) c[d] += x[3 * i + d] / n;
  return c;
}

export function radiusOfGyration(x: Coords): number {
  const c = centroid(x);
  let s = 0;
  for (let i = 0; i < x.length; i++) s += (x[i] - c[i % 3]) ** 2;
  return Math.sqrt(s / (x.length / 3));
}

/* ------------------------------------------------------------------ *
 *  最优叠合（Horn 四元数法）
 *
 *  相关矩阵 S → 4x4 对称阵 N → 最大特征向量即最优旋转四元数。
 *  用 Jacobi 迭代求特征向量：4x4 足够小，稳定且无需任何依赖。
 * ------------------------------------------------------------------ */

export interface Superposition {
  aligned: Float64Array;   // mobile 旋转平移到 target 坐标系后的坐标
  rmsd: number;
}

export function superpose(mobile: Coords, target: Coords): Superposition {
  const n = mobile.length / 3;
  const cm = centroid(mobile);
  const ct = centroid(target);
  const S = new Float64Array(9);
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) {
      for (let b = 0; b < 3; b++) {
        S[3 * a + b] += (mobile[3 * i + a] - cm[a]) * (target[3 * i + b] - ct[b]);
      }
    }
  }
  const R = quaternionToMatrix(largestEigenvector(hornMatrix(S)));
  const aligned = new Float64Array(mobile.length);
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const p = [0, 1, 2].map((d) => mobile[3 * i + d] - cm[d]);
    for (let a = 0; a < 3; a++) {
      const v = R[3 * a] * p[0] + R[3 * a + 1] * p[1] + R[3 * a + 2] * p[2] + ct[a];
      aligned[3 * i + a] = v;
      sq += (v - target[3 * i + a]) ** 2;
    }
  }
  return { aligned, rmsd: Math.sqrt(sq / n) };
}

function hornMatrix(S: Float64Array): Float64Array {
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = S;
  return Float64Array.from([
    xx + yy + zz, yz - zy, zx - xz, xy - yx,
    yz - zy, xx - yy - zz, xy + yx, zx + xz,
    zx - xz, xy + yx, -xx + yy - zz, yz + zy,
    xy - yx, zx + xz, yz + zy, -xx - yy + zz,
  ]);
}

/** 对称阵 Jacobi 特征分解，返回最大特征值对应的单位特征向量 */
function largestEigenvector(A: Float64Array): number[] {
  const a = Float64Array.from(A);
  const V = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) off += a[4 * p + q] ** 2;
    if (off < 1e-20) break;
    for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) jacobiRotate(a, V, p, q);
  }
  let best = 0;
  for (let k = 1; k < 4; k++) if (a[5 * k] > a[5 * best]) best = k;
  return [0, 1, 2, 3].map((r) => V[4 * r + best]);
}

function jacobiRotate(a: Float64Array, V: Float64Array, p: number, q: number): void {
  const apq = a[4 * p + q];
  if (Math.abs(apq) < 1e-30) return;
  const theta = (a[4 * q + q] - a[4 * p + p]) / (2 * apq);
  const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
  const c = 1 / Math.sqrt(t * t + 1);
  const s = t * c;
  for (let k = 0; k < 4; k++) {
    const akp = a[4 * k + p];
    const akq = a[4 * k + q];
    a[4 * k + p] = c * akp - s * akq;
    a[4 * k + q] = s * akp + c * akq;
  }
  for (let k = 0; k < 4; k++) {
    const apk = a[4 * p + k];
    const aqk = a[4 * q + k];
    a[4 * p + k] = c * apk - s * aqk;
    a[4 * q + k] = s * apk + c * aqk;
  }
  for (let k = 0; k < 4; k++) {
    const vkp = V[4 * k + p];
    const vkq = V[4 * k + q];
    V[4 * k + p] = c * vkp - s * vkq;
    V[4 * k + q] = s * vkp + c * vkq;
  }
}

function quaternionToMatrix([w, x, y, z]: number[]): number[] {
  return [
    w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z,
  ];
}
