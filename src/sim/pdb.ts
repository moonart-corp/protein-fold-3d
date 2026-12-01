/**
 * [INPUT]: 无外部依赖，只吃 PDB 文本
 * [OUTPUT]: 对外提供 parsePdb()、Residue / Structure 类型、Ss 二级结构码
 * [POS]: sim 的入口解析器，被 go-model 与 pipeline 消费；只取首个 MODEL、首条链
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

/* ------------------------------------------------------------------ *
 *  类型
 * ------------------------------------------------------------------ */

/** 二级结构码：H 螺旋 / E 折叠片 / C 无规卷曲 */
export type Ss = 'H' | 'E' | 'C';

export interface Residue {
  name: string;          // 三字母残基名
  code: string;          // 单字母
  seq: number;           // PDB 残基编号
  ca: [number, number, number];
  heavy: number[][];     // 全部重原子坐标（含 CA），用于判定天然接触
}

export interface Structure {
  id: string;
  residues: Residue[];
  ss: Ss[];              // 与 residues 一一对应
}

/* ------------------------------------------------------------------ *
 *  残基字典
 * ------------------------------------------------------------------ */

const ONE_LETTER: Record<string, string> = {
  ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C', GLN: 'Q', GLU: 'E',
  GLY: 'G', HIS: 'H', ILE: 'I', LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F',
  PRO: 'P', SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V',
};

/* ------------------------------------------------------------------ *
 *  解析
 * ------------------------------------------------------------------ */

export function parsePdb(id: string, text: string): Structure {
  const lines = text.split('\n');
  const residues = parseAtoms(lines);
  return { id, residues, ss: assignSs(lines, residues) };
}

/** 读到首个 ENDMDL 为止；只认首条链、标准残基、首个构象(altLoc 空或 A) */
function parseAtoms(lines: string[]): Residue[] {
  const byKey = new Map<string, Residue>();
  let chain = '';
  for (const line of lines) {
    if (line.startsWith('ENDMDL')) break;
    if (!line.startsWith('ATOM')) continue;
    const name = line.slice(17, 20).trim();
    const alt = line[16];
    const element = line.slice(76, 78).trim() || line.slice(12, 14).trim()[0];
    chain ||= line[21];
    if (line[21] !== chain || !(name in ONE_LETTER)) continue;
    if ((alt !== ' ' && alt !== 'A') || element === 'H') continue;

    const seq = Number(line.slice(22, 26));
    const xyz = [0, 1, 2].map((k) => Number(line.slice(30 + 8 * k, 38 + 8 * k)));
    const key = line.slice(22, 27);
    let res = byKey.get(key);
    if (!res) {
      res = { name, code: ONE_LETTER[name], seq, ca: [NaN, NaN, NaN], heavy: [] };
      byKey.set(key, res);
    }
    res.heavy.push(xyz);
    if (line.slice(12, 16).trim() === 'CA') res.ca = xyz as [number, number, number];
  }
  return [...byKey.values()].filter((r) => !Number.isNaN(r.ca[0]));
}

/** 按 HELIX / SHEET 记录给残基打标签；记录未覆盖的残基即 C */
function assignSs(lines: string[], residues: Residue[]): Ss[] {
  const ss: Ss[] = residues.map(() => 'C');
  const mark = (from: number, to: number, tag: Ss) => {
    residues.forEach((r, i) => { if (r.seq >= from && r.seq <= to) ss[i] = tag; });
  };
  for (const line of lines) {
    if (line.startsWith('HELIX')) mark(Number(line.slice(21, 25)), Number(line.slice(33, 37)), 'H');
    if (line.startsWith('SHEET')) mark(Number(line.slice(22, 26)), Number(line.slice(33, 37)), 'E');
  }
  return ss;
}
