/**
 * [INPUT]: 依赖 three 的 InstancedMesh，依赖 ./palette 的 isHydrophobic
 * [OUTPUT]: 对外提供 createResidueBeads()、ResidueBeads 类型
 * [POS]: render 的残基珠子：每个 Cα 一颗球，疏水残基放大——让「疏水核心向内聚拢」肉眼可见
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import * as THREE from 'three';
import { isHydrophobic } from './palette.ts';

export interface ResidueBeads {
  mesh: THREE.InstancedMesh;
  update(positions: Float32Array, colors: Float32Array): void;
  dispose(): void;
}

const BIG = 1.25;
const SMALL = 0.55;

export function createResidueBeads(sequence: string): ResidueBeads {
  const n = sequence.length;
  const geometry = new THREE.SphereGeometry(1, 20, 14);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 });
  const mesh = new THREE.InstancedMesh(geometry, material, n);
  mesh.frustumCulled = false;
  const radius = [...sequence].map((c) => (isHydrophobic(c) ? BIG : SMALL));
  const m = new THREE.Matrix4();
  const color = new THREE.Color();

  return {
    mesh,
    update(positions, colors) {
      for (let i = 0; i < n; i++) {
        m.makeScale(radius[i], radius[i], radius[i]).setPosition(positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, color.setRGB(colors[3 * i], colors[3 * i + 1], colors[3 * i + 2]));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
