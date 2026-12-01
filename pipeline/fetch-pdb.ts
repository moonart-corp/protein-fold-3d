/**
 * [INPUT]: 依赖 ./proteins 的 PROTEINS，依赖 RCSB 下载服务
 * [OUTPUT]: 写出 data/pdb/<PDB>.pdb（已存在则跳过）
 * [POS]: pipeline 第一步，唯一需要联网的环节；产物入库，之后全程离线
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { PROTEINS } from './proteins.ts';

const dir = new URL('../data/pdb/', import.meta.url);
mkdirSync(dir, { recursive: true });

for (const { pdb } of PROTEINS) {
  const file = new URL(`${pdb}.pdb`, dir);
  if (existsSync(file)) {
    console.log(`skip  ${pdb}`);
    continue;
  }
  const res = await fetch(`https://files.rcsb.org/download/${pdb}.pdb`);
  if (!res.ok) throw new Error(`${pdb}: HTTP ${res.status}`);
  writeFileSync(file, await res.text());
  console.log(`fetch ${pdb}`);
}
