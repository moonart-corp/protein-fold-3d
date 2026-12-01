/**
 * [INPUT]: 无（只吃序列与逐残基权重）
 * [OUTPUT]: 对外提供 ColorMode、COLOR_MODES、residueColors()、isHydrophobic()、ssColor 常量
 * [POS]: render 的配色中枢，被 ribbon、atoms 与 panels 共用，保证 3D 与 2D 图例同色
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export type ColorMode = 'ss' | 'hydrophobic' | 'nativeness' | 'rainbow';

export const COLOR_MODES: { id: ColorMode; label: string }[] = [
  { id: 'ss', label: '二级结构' },
  { id: 'hydrophobic', label: '疏水性' },
  { id: 'nativeness', label: '天然接触形成度' },
  { id: 'rainbow', label: 'N→C 彩虹' },
];

type Rgb = [number, number, number];

const hex = (h: number): Rgb => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

export const SS_COLORS = { H: hex(0xe8559c), E: hex(0xf5c04a), C: hex(0x9aa7b8) };
const POLAR = hex(0x4b8fe0);
const NEUTRAL = hex(0xe9edf2);
const APOLAR = hex(0xf08a3c);
const UNFORMED = hex(0xe4572e);
const FORMED = hex(0x2ec4b6);

/** Fauchère–Pliska 侧链疏水性 π 值：W 居首，正好对上 Trp-cage 的疏水核心 */
const HYDROPHOBICITY: Record<string, number> = {
  W: 2.25, I: 1.8, F: 1.79, L: 1.7, C: 1.54, M: 1.23, V: 1.22, Y: 0.96, P: 0.72, A: 0.31,
  T: 0.26, H: 0.13, G: 0, S: -0.04, Q: -0.22, N: -0.6, E: -0.64, D: -0.77, K: -0.99, R: -1.01,
};

const HYDROPHOBIC = new Set('WIFLCMVY');

export const isHydrophobic = (code: string) => HYDROPHOBIC.has(code);

export interface ColorInput {
  sequence: string;
  helix: Float32Array;
  strand: Float32Array;
  nativeness: Float32Array;
}

/** 把每个残基的颜色写入 out（n × 3）。设计值是 sRGB，出口转线性空间交给 three 着色 */
export function residueColors(mode: ColorMode, input: ColorInput, out: Float32Array): Float32Array {
  const n = input.sequence.length;
  const paint = PAINTERS[mode];
  for (let i = 0; i < n; i++) out.set(paint(input, i, n).map(toLinear), 3 * i);
  return out;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

const PAINTERS: Record<ColorMode, (c: ColorInput, i: number, n: number) => Rgb> = {
  ss: (c, i) => mix3(SS_COLORS.H, c.helix[i], SS_COLORS.E, c.strand[i], SS_COLORS.C, Math.max(0, 1 - c.helix[i] - c.strand[i])),
  hydrophobic: (c, i) => {
    const h = HYDROPHOBICITY[c.sequence[i]] ?? 0;
    return h >= 0 ? lerp(NEUTRAL, APOLAR, h / 2.25) : lerp(NEUTRAL, POLAR, -h / 1.01);
  },
  nativeness: (c, i) => lerp(UNFORMED, FORMED, c.nativeness[i]),
  rainbow: (_, i, n) => hsl(0.66 * (1 - i / Math.max(1, n - 1)), 0.75, 0.58),
};

const lerp = (a: Rgb, b: Rgb, u: number): Rgb => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

function mix3(a: Rgb, wa: number, b: Rgb, wb: number, c: Rgb, wc: number): Rgb {
  const s = wa + wb + wc || 1;
  return [0, 1, 2].map((k) => (a[k] * wa + b[k] * wb + c[k] * wc) / s) as Rgb;
}

function hsl(h: number, s: number, l: number): Rgb {
  const f = (k: number) => {
    const t = (k + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(t - 3, 9 - t, 1));
  };
  return [f(0), f(8), f(4)];
}

/** CSS 颜色串，给 2D 面板用 */
export const css = ([r, g, b]: Rgb, a = 1) => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
