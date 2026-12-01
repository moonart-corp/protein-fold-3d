/**
 * [INPUT]: 依赖 three 的 BufferGeometry / Mesh / MeshStandardMaterial
 * [OUTPUT]: 对外提供 createRibbon()、Ribbon 类型、RibbonFrame 输入
 * [POS]: render 的卡通模型生成器，被 view 驱动（主链 + 天然态幽灵各一条）；顶点数固定，每帧原地改写缓冲
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  一条带子统一描述线团、螺旋、折叠片与箭头：
 *
 *    截面 = 椭圆(宽 w, 厚 t)，w、t 由二级结构权重线性混合
 *    线团 w = t → 圆管；螺旋 / 折叠片 w ≫ t → 扁带
 *    箭头 = 第 i 段起点额外加宽 ARROW·e_i·(1 - e_{i+1})
 *           —— 折叠片在哪里结束，箭头就自动长在哪里
 *
 *  每段独立采样 S+1 个环，段与段之间的接缝也连成三角形：
 *  宽度相同时接缝退化为零面积，箭头处恰好形成箭头底面。
 * ------------------------------------------------------------------ */

const S = 8;            // 每段采样环数 - 1
const R = 14;           // 每环顶点数
const COIL = { w: 0.7, t: 0.7 };
const HELIX = { w: 2.3, t: 0.45 };
const STRAND = { w: 2.1, t: 0.5 };
const ARROW = 1.5;

export interface RibbonFrame {
  positions: Float32Array;   // n × 3 Cα
  helix: Float32Array;       // n，0..1
  strand: Float32Array;      // n，0..1
  colors: Float32Array;      // n × 3
}

export interface Ribbon {
  mesh: THREE.Mesh;
  update(frame: RibbonFrame): void;
  dispose(): void;
}

export function createRibbon(n: number, material: THREE.Material): Ribbon {
  const rings = (n - 1) * (S + 1);
  const geometry = new THREE.BufferGeometry();
  const pos = new Float32Array(rings * R * 3);
  const nor = new Float32Array(rings * R * 3);
  const col = new Float32Array(rings * R * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(ringIndices(rings));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  const guide = new Float32Array(n * 3);
  const ctrl = new Float32Array(n * 3);
  const width = new Float32Array(n);
  const thick = new Float32Array(n);
  const widthOut = new Float32Array(n);

  return {
    mesh,
    update(frame) {
      guideNormals(frame.positions, n, guide);
      flattenPleats(frame.positions, frame.strand, n, ctrl);
      profile(frame, n, width, thick, widthOut);
      let v = 0;
      for (let i = 0; i < n - 1; i++) {
        for (let s = 0; s <= S; s++, v++) {
          const u = s / S;
          const ring = frameAt(ctrl, guide, n, i, u);
          const w = widthOut[i] + (width[i + 1] - widthOut[i]) * u;
          const t = thick[i] + (thick[i + 1] - thick[i]) * u;
          writeRing(ring, w / 2, t / 2, v, pos, nor);
          writeRingColor(frame.colors, i, u, v, col);
        }
      }
      for (const name of ['position', 'normal', 'color']) geometry.getAttribute(name).needsUpdate = true;
    },
    dispose: () => geometry.dispose(),
  };
}

function ringIndices(rings: number): number[] {
  const idx: number[] = [];
  for (let r = 0; r < rings - 1; r++) {
    for (let k = 0; k < R; k++) {
      const a = r * R + k;
      const b = r * R + ((k + 1) % R);
      idx.push(a, a + R, b, b, a + R, b + R);
    }
  }
  return idx;
}

/* ------------------------------------------------------------------ *
 *  截面轮廓
 * ------------------------------------------------------------------ */

function profile(f: RibbonFrame, n: number, width: Float32Array, thick: Float32Array, widthOut: Float32Array): void {
  for (let i = 0; i < n; i++) {
    const h = f.helix[i];
    const e = f.strand[i];
    width[i] = COIL.w + h * (HELIX.w - COIL.w) + e * (STRAND.w - COIL.w);
    thick[i] = COIL.t + h * (HELIX.t - COIL.t) + e * (STRAND.t - COIL.t);
  }
  for (let i = 0; i < n; i++) widthOut[i] = width[i] + ARROW * f.strand[i] * (1 - (f.strand[i + 1] ?? 0));
}

/* ------------------------------------------------------------------ *
 *  骨架曲线：均匀 Catmull–Rom，越界控制点钳到端点（哨兵式处理，首尾无特例）
 * ------------------------------------------------------------------ */

interface RingFrame { c: number[]; side: number[]; up: number[] }

const at = (p: Float32Array, n: number, i: number, d: number) => p[3 * Math.min(n - 1, Math.max(0, i)) + d];

function frameAt(p: Float32Array, guide: Float32Array, n: number, i: number, u: number): RingFrame {
  const u2 = u * u;
  const u3 = u2 * u;
  const c = [0, 0, 0];
  const tan = [0, 0, 0];
  const up = [0, 0, 0];
  for (let d = 0; d < 3; d++) {
    const p0 = at(p, n, i - 1, d);
    const p1 = at(p, n, i, d);
    const p2 = at(p, n, i + 1, d);
    const p3 = at(p, n, i + 2, d);
    c[d] = 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
    tan[d] = 0.5 * ((-p0 + p2) + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * u + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * u2);
    up[d] = guide[3 * i + d] + (guide[3 * (i + 1) + d] - guide[3 * i + d]) * u;
  }
  normalize(tan);
  const k = dot(up, tan);
  for (let d = 0; d < 3; d++) up[d] -= k * tan[d];
  normalize(up);
  return { c, side: normalize(cross(tan, up)), up };
}

/**
 * 带面法向：Cα 折线的角平分向量 2Pi - Pi-1 - Pi+1。
 * 螺旋里它指向轴心、相邻残基转约 100°（点积 ≈ -0.17），带面随螺旋盘绕；
 * 折叠片里它垂直于片层、相邻残基几乎反向（点积 ≈ -0.9），取反后带子才不拧麻花。
 * 阈值取 -0.5 恰好把两者分开。
 */
const FLIP_BELOW = -0.5;

function guideNormals(p: Float32Array, n: number, out: Float32Array): void {
  for (let i = 0; i < n; i++) {
    const j = Math.min(n - 2, Math.max(1, i));
    const g = [0, 1, 2].map((d) => 2 * p[3 * j + d] - p[3 * (j - 1) + d] - p[3 * (j + 1) + d]);
    normalize(g);
    const flip = i > 0 && g[0] * out[3 * i - 3] + g[1] * out[3 * i - 2] + g[2] * out[3 * i - 1] < FLIP_BELOW ? -1 : 1;
    for (let d = 0; d < 3; d++) out[3 * i + d] = flip * g[d];
  }
}

/**
 * 折叠片的 Cα 呈锯齿褶皱，样条直接穿过会让带子上下起伏。
 * 控制点按折叠片权重 e 向相邻两点中点收拢一半：e=0 原样，e=1 拉直；
 * 带面法向仍取自原始坐标，褶皱方向信息不丢。
 */
function flattenPleats(p: Float32Array, strand: Float32Array, n: number, out: Float32Array): void {
  out.set(p);
  for (let i = 1; i < n - 1; i++) {
    const k = 0.5 * strand[i];
    for (let d = 0; d < 3; d++) out[3 * i + d] += k * (0.5 * (p[3 * (i - 1) + d] + p[3 * (i + 1) + d]) - p[3 * i + d]);
  }
}

/** 椭圆截面：点 = c + side·a·cosθ + up·b·sinθ，法向取隐式方程梯度 */
function writeRing(f: RingFrame, a: number, b: number, v: number, pos: Float32Array, nor: Float32Array): void {
  for (let k = 0; k < R; k++) {
    const th = (2 * Math.PI * k) / R;
    const cs = Math.cos(th);
    const sn = Math.sin(th);
    const nx = [0, 1, 2].map((d) => (f.side[d] * cs) / a + (f.up[d] * sn) / b);
    normalize(nx);
    for (let d = 0; d < 3; d++) {
      pos[3 * (v * R + k) + d] = f.c[d] + f.side[d] * a * cs + f.up[d] * b * sn;
      nor[3 * (v * R + k) + d] = nx[d];
    }
  }
}

function writeRingColor(colors: Float32Array, i: number, u: number, v: number, col: Float32Array): void {
  const rgb = [0, 1, 2].map((d) => colors[3 * i + d] + (colors[3 * (i + 1) + d] - colors[3 * i + d]) * u);
  for (let k = 0; k < R; k++) col.set(rgb, 3 * (v * R + k));
}

function normalize(v: number[]): number[] {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  v[0] /= l;
  v[1] /= l;
  v[2] /= l;
  return v;
}

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
