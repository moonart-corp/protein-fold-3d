/**
 * [INPUT]: 依赖 ./ribbon、./atoms、./palette、./scene 的 Stage，依赖 core 的 Trajectory / Sample，依赖 sim 的 superpose / residueNativeness
 * [OUTPUT]: 对外提供 createMoleculeView()、MoleculeView / ViewOptions 类型
 * [POS]: render 的总装：一条轨迹 → 主链卡通 + 天然态幽灵 + 残基珠子 + 自动取景；main 每帧只调 update(sample, options)
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import * as THREE from 'three';
import { createRibbon } from './ribbon.ts';
import { createResidueBeads } from './atoms.ts';
import { residueColors, type ColorMode } from './palette.ts';
import type { Stage } from './scene.ts';
import type { Trajectory } from '../core/trajectory.ts';
import type { Sample } from '../core/sample.ts';
import { superpose } from '../sim/geometry.ts';
import { residueNativeness } from '../sim/observables.ts';

export interface ViewOptions {
  color: ColorMode;
  ghost: boolean;     // 叠合到当前帧的天然结构
  beads: boolean;     // 残基珠子（疏水残基放大）
}

export interface MoleculeView {
  update(sample: Sample, options: ViewOptions): void;
  dispose(): void;
}

const MARGIN = 3;

export function createMoleculeView(stage: Stage, t: Trajectory): MoleculeView {
  const n = t.n;
  const ribbon = createRibbon(n, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide }));
  const ghost = createRibbon(n, new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  const beads = createResidueBeads(t.header.sequence);
  const group = new THREE.Group();
  group.add(ribbon.mesh, ghost.mesh, beads.mesh);
  stage.scene.add(group);

  const native = Float32Array.from(t.model.native);
  const nativeHelix = Float32Array.from(t.nativeSs, (s) => (s === 'H' ? 1 : 0));
  const nativeStrand = Float32Array.from(t.nativeSs, (s) => (s === 'E' ? 1 : 0));
  const colors = new Float32Array(n * 3);
  const white = new Float32Array(n * 3).fill(1);

  const center = centroid(t.model.native);
  stage.frame(center, extent(t.positions.subarray(0, n * 3), center) + MARGIN);

  return {
    update(sample, options) {
      const nativeness = residueNativeness(t.model, sample.positions);
      residueColors(options.color, { sequence: t.header.sequence, helix: sample.helix, strand: sample.strand, nativeness }, colors);
      ribbon.update({ positions: sample.positions, helix: sample.helix, strand: sample.strand, colors });
      stage.focus(extent(sample.positions, center) + MARGIN);

      ghost.mesh.visible = options.ghost;
      if (options.ghost) {
        const aligned = Float32Array.from(superpose(native, sample.positions).aligned);
        ghost.update({ positions: aligned, helix: nativeHelix, strand: nativeStrand, colors: white });
      }

      beads.mesh.visible = options.beads;
      if (options.beads) beads.update(sample.positions, colors);
    },
    dispose() {
      stage.scene.remove(group);
      ribbon.dispose();
      ghost.dispose();
      beads.dispose();
    },
  };
}

/** 以天然态质心为球心（逐帧叠合保证各帧质心都落在这里），取最远残基距离 */
function extent(positions: Float32Array, c: THREE.Vector3): number {
  let r = 0;
  for (let i = 0; i < positions.length; i += 3) r = Math.max(r, Math.hypot(positions[i] - c.x, positions[i + 1] - c.y, positions[i + 2] - c.z));
  return r;
}

function centroid(x: Float64Array): THREE.Vector3 {
  const c = new THREE.Vector3();
  for (let i = 0; i < x.length; i += 3) c.add(new THREE.Vector3(x[i], x[i + 1], x[i + 2]));
  return c.divideScalar(x.length / 3);
}
