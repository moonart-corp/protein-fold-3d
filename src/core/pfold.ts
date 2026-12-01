/**
 * [INPUT]: 无（纯二进制编解码）
 * [OUTPUT]: 对外提供 encodePfold / decodePfold、PfoldHeader / Phase / Landscape / RawTrajectory 类型
 * [POS]: core 的数据契约，pipeline 写、浏览器读，两端共用这一份定义
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

/* ------------------------------------------------------------------ *
 *  .pfold 布局（小端）
 *
 *    0  'PFLD'
 *    4  u32  头部 JSON 字节数 L
 *    8  JSON（UTF-8）
 *    ⌈8+L⌉₄  Float32 坐标：frames × n × 3
 *
 *  只存「坐标 + 温度」这一份真相；Q / RMSD / Rg / 能量 / 二级结构
 *  都由浏览器加载时从坐标推导，数据与观测量永不失配。
 *  唯一例外是自由能面：它来自另一段平衡采样，无法从轨迹推导。
 * ------------------------------------------------------------------ */

export interface Phase {
  start: number;       // 起始帧
  title: string;
  text: string;
}

export interface Landscape {
  temperature: number;
  q: [number, number, number];    // [min, max, bins]
  rg: [number, number, number];
  free: (number | null)[];        // rg 行优先，null 表示未采样；单位 ε，最小值为 0
}

export interface PfoldHeader {
  format: 1;
  key: string;
  pdb: string;
  name: string;
  blurb: string;
  sequence: string;
  nativeSs: string;
  native: number[];               // 天然 Cα 坐标
  contacts: number[];             // 天然接触对
  frames: number;
  stepsPerFrame: number;
  dt: number;
  temperature: number[];          // 每帧温度
  phases: Phase[];
  landscape: Landscape;
}

export interface RawTrajectory {
  header: PfoldHeader;
  positions: Float32Array;        // frames × n × 3
}

const MAGIC = 0x444c4650;         // 'PFLD' 小端

export function encodePfold({ header, positions }: RawTrajectory): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(header));
  const offset = Math.ceil((8 + json.length) / 4) * 4;
  const out = new Uint8Array(offset + positions.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, json.length, true);
  out.set(json, 8);
  out.set(new Uint8Array(positions.buffer, positions.byteOffset, positions.byteLength), offset);
  return out;
}

export function decodePfold(buffer: ArrayBuffer): RawTrajectory {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== MAGIC) throw new Error('不是 .pfold 文件');
  const length = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length))) as PfoldHeader;
  const offset = Math.ceil((8 + length) / 4) * 4;
  const positions = new Float32Array(buffer, offset, header.frames * header.native.length);
  return { header, positions };
}
