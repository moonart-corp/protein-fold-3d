/**
 * [INPUT]: 依赖 ./proteins 的 PROTEINS，依赖 src/sim 全部物理模块，依赖 src/core/pfold 的 encodePfold
 * [OUTPUT]: 写出 public/data/<key>.pfold 与 public/data/index.json
 * [POS]: pipeline 第二步，离线生成全部教学数据；每个蛋白一个 worker 线程并行
 *        用法：node pipeline/build-trajectory.ts [key ...]（缺省为全部）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { PROTEINS, type ProteinSpec } from './proteins.ts';
import { parsePdb, type Structure } from '../src/sim/pdb.ts';
import { buildGoModel, type GoModel } from '../src/sim/go-model.ts';
import { createSystem, step, type System } from '../src/sim/langevin.ts';
import { createRng } from '../src/sim/rng.ts';
import { nativeFraction, dynamicSs } from '../src/sim/observables.ts';
import { radiusOfGyration, superpose } from '../src/sim/geometry.ts';
import { encodePfold, type Landscape, type Phase } from '../src/core/pfold.ts';

/* ------------------------------------------------------------------ *
 *  协议常量
 * ------------------------------------------------------------------ */

const HOT_TEMPERATURE = 2.5;
const HOT_EQUILIBRATION = 40_000;   // 从天然态加热到无规线团（不录制）
const UNFOLDED_FRAMES = 90;
const NATIVE_FRAMES = 150;
const MAX_FOLD_FRAMES = 1800;
const FOLDED_Q = 0.85;
const MAX_SEED_TRIES = 20;

const outDir = new URL('../public/data/', import.meta.url);

function runWorker(spec: ProteinSpec): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: spec });
    w.on('error', reject);
    w.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${spec.key} exit ${code}`))));
  });
}

function buildOne(spec: ProteinSpec): void {
  const t0 = Date.now();
  const structure = parsePdb(spec.pdb, readFileSync(new URL(`../data/pdb/${spec.pdb}.pdb`, import.meta.url), 'utf8'));
  const model = buildGoModel(structure);
  const run = recordFolding(model, spec);
  const positions = alignChain(run.frames, model.native);
  const header = {
    format: 1 as const,
    key: spec.key,
    pdb: spec.pdb,
    name: spec.name,
    blurb: spec.blurb,
    sequence: structure.residues.map((r) => r.code).join(''),
    nativeSs: structure.ss.join(''),
    native: Array.from(model.native, round3),
    contacts: Array.from(model.contacts),
    frames: run.frames.length,
    stepsPerFrame: spec.stepsPerFrame,
    dt: 0.005,
    temperature: run.temperature,
    phases: describePhases(model, structure, run, spec),
    landscape: sampleLandscape(model, spec),
  };
  writeFileSync(new URL(`${spec.key}.pfold`, outDir), encodePfold({ header, positions }));
  console.log(`${spec.key}: seed ${run.seed}, ${header.frames} 帧, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/* ------------------------------------------------------------------ *
 *  折叠轨迹：高温线团 → 骤降温度 → 折叠 → 天然态涨落
 * ------------------------------------------------------------------ */

interface FoldingRun {
  seed: number;
  frames: Float64Array[];
  temperature: number[];
  quenchAt: number;
  foldedAt: number;
}

function recordFolding(model: GoModel, spec: ProteinSpec): FoldingRun {
  for (let seed = spec.seed; seed < spec.seed + MAX_SEED_TRIES; seed++) {
    const run = tryFolding(model, spec, seed);
    if (run) return run;
  }
  throw new Error(`${spec.key}: ${MAX_SEED_TRIES} 个种子都未在 ${MAX_FOLD_FRAMES} 帧内折叠`);
}

function tryFolding(model: GoModel, spec: ProteinSpec, seed: number): FoldingRun | null {
  const sys = createSystem(model, model.native, createRng(seed), HOT_TEMPERATURE);
  step(sys, HOT_EQUILIBRATION);
  const frames: Float64Array[] = [];
  const temperature: number[] = [];
  const record = (count: number, until = () => false) => {
    for (let i = 0; i < count && !until(); i++) {
      step(sys, spec.stepsPerFrame);
      frames.push(Float64Array.from(sys.x));
      temperature.push(sys.temperature);
    }
  };

  record(UNFOLDED_FRAMES);
  const quenchAt = frames.length;
  sys.temperature = spec.foldTemperature;
  record(MAX_FOLD_FRAMES, () => isFolded(model, sys));
  if (!isFolded(model, sys)) return null;
  const foldedAt = frames.length - 1;
  record(NATIVE_FRAMES);
  return { seed, frames, temperature, quenchAt, foldedAt };
}

const isFolded = (model: GoModel, sys: System) => nativeFraction(model, sys.x) >= FOLDED_Q;

/** 末帧对齐天然态，其余帧逐个对齐后一帧：画面连续，终点与天然结构同向 */
function alignChain(frames: Float64Array[], native: Float64Array): Float32Array {
  const size = native.length;
  const out = new Float32Array(frames.length * size);
  let ref: Float64Array = native;
  for (let k = frames.length - 1; k >= 0; k--) {
    ref = superpose(frames[k], ref).aligned;
    out.set(ref, k * size);
  }
  return out;
}

/* ------------------------------------------------------------------ *
 *  讲解分段：从观测量里自动找出事件，按发生先后排序
 *  同一套规则作用于每个蛋白，「先塌缩还是先成螺旋」由数据自己回答
 * ------------------------------------------------------------------ */

/** 事件须在降温后持续成立 SUSTAIN 帧才算发生，滤掉热涨落造成的误触 */
const SUSTAIN = 10;
/** 压紧判据：Rg ≤ 1.15 Rg_native。1.25 会被高温态偶发的紧凑构象误触（HP35 即如此） */
const COMPACT_RG = 1.15;

function describePhases(model: GoModel, s: Structure, run: FoldingRun, spec: ProteinSpec): Phase[] {
  const rgNative = radiusOfGyration(model.native);
  const ordered = s.ss.filter((t) => t !== 'C').length;
  const after = (pred: (x: Float64Array) => boolean) => {
    const ok = run.frames.map(pred);
    let streak = 0;
    for (let k = run.quenchAt + 1; k < ok.length; k++) {
      streak = ok[k] ? streak + 1 : 0;
      if (streak === SUSTAIN) return k - SUSTAIN + 1;
    }
    return run.foldedAt;
  };
  const collapse = after((x) => radiusOfGyration(x) <= COMPACT_RG * rgNative);
  const secondary = after((x) => dynamicSs(model, s.ss, x).filter((t, i) => t !== 'C' && t === s.ss[i]).length >= 0.6 * ordered);

  return [
    { start: 0, title: '高温展开态', text: `T = ${HOT_TEMPERATURE}：热运动远强于天然接触的吸引，肽链是不断翻滚的无规线团，几乎没有天然接触。` },
    { start: run.quenchAt, title: '骤然降温', text: `T 降到 ${spec.foldTemperature}：天然接触开始在能量上占优，链在漏斗上方随机试探，Q 有涨有落。` },
    { start: collapse, title: '整体压紧', text: `Rg 持续落在天然值的 ${COMPACT_RG} 倍以内：已成形的结构单元彼此靠拢堆积，链变得致密（对应真实蛋白中疏水作用驱动的塌缩；Gō 模型不区分疏水与亲水）。` },
    { start: secondary, title: '二级结构成形', text: '六成天然螺旋 / 折叠片残基已就位：局部结构依靠 i→i+3、i→i+4 等近程接触率先稳定。' },
    { start: run.foldedAt, title: '抵达天然态', text: `Q ≥ ${FOLDED_Q}：绝大多数天然接触已形成，此后蛋白只在天然结构附近做热涨落。` },
  ].sort((a, b) => a.start - b.start);
}

/* ------------------------------------------------------------------ *
 *  自由能面：Tf 附近的平衡采样 → F(Q, Rg) = -T ln P
 * ------------------------------------------------------------------ */

const LANDSCAPE_BINS = 24;
const SAMPLE_EVERY = 500;

function sampleLandscape(model: GoModel, spec: ProteinSpec): Landscape {
  const { temperature, steps } = spec.landscape;
  const sys = createSystem(model, model.native, createRng(spec.seed + 1000), temperature);
  step(sys, 50_000);
  const qs: number[] = [];
  const rgs: number[] = [];
  for (let t = 0; t < steps; t += SAMPLE_EVERY) {
    step(sys, SAMPLE_EVERY);
    qs.push(nativeFraction(model, sys.x));
    rgs.push(radiusOfGyration(sys.x));
  }

  /* Q 只能取 k / Nc：接触少时每个 k 独占一格，避免出现空列 */
  const qBins = Math.min(LANDSCAPE_BINS, model.contact0.length + 1);
  const rgBins = LANDSCAPE_BINS;
  const rgMin = Math.floor(Math.min(...rgs));
  const rgMax = Math.ceil(quantile(rgs, 0.995));
  const counts = new Float64Array(qBins * rgBins);
  qs.forEach((q, k) => counts[binOf(rgs[k], rgMin, rgMax, rgBins) * qBins + binOf(q, 0, 1, qBins)]++);

  const free = Array.from(counts, (c) => (c ? -temperature * Math.log(c / qs.length) : Infinity));
  const fMin = Math.min(...free);
  return {
    temperature,
    q: [0, 1, qBins],
    rg: [rgMin, rgMax, rgBins],
    free: free.map((f) => (Number.isFinite(f) ? round3(f - fMin) : null)),
  };
}

const binOf = (v: number, lo: number, hi: number, bins: number) => Math.min(bins - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo)) * bins)));

function quantile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(p * (sorted.length - 1))];
}

/* ------------------------------------------------------------------ *
 *  入口：主线程分发，worker 干活（置于文件末尾：此时全部常量已初始化）
 * ------------------------------------------------------------------ */

if (isMainThread) {
  const wanted = process.argv.slice(2);
  const specs = PROTEINS.filter((p) => !wanted.length || wanted.includes(p.key));
  mkdirSync(outDir, { recursive: true });
  await Promise.all(specs.map(runWorker));
  writeFileSync(new URL('index.json', outDir), JSON.stringify(PROTEINS.map(({ key, name, pdb }) => ({ key, name, pdb })), null, 2) + '\n');
} else {
  buildOne(workerData as ProteinSpec);
}
