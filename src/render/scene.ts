/**
 * [INPUT]: 依赖 three 的 WebGLRenderer / PerspectiveCamera，依赖 three/addons 的 OrbitControls
 * [OUTPUT]: 对外提供 createStage()、Stage 类型
 * [POS]: render 的舞台：画布、相机、灯光、轨道控制与自适应尺寸；不知道蛋白是什么
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  /** 立即取景：换蛋白时调用 */
  frame(center: THREE.Vector3, radius: number): void;
  /** 自动取景的目标：每帧平滑逼近；用户一旦拖拽/缩放即停止，双击画面恢复 */
  focus(radius: number): void;
  render(): void;
}

const FOLLOW_RATE = 0.04;

export const BACKGROUND = 0x0d1420;

export function createStage(host: HTMLElement): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.setClearColor(BACKGROUND);
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BACKGROUND, 60, 160);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2233, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(30, 40, 50);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x88aaff, 0.8);
  rim.position.set(-40, -20, -30);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  const distanceFor = (radius: number) => radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
  let auto = true;
  let wanted = 0;
  controls.addEventListener('start', () => (auto = false));
  renderer.domElement.addEventListener('dblclick', () => (auto = true));

  const setDistance = (dist: number) => {
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    scene.fog = new THREE.Fog(BACKGROUND, dist * 0.8, dist * 2.5);
  };

  return {
    renderer,
    scene,
    camera,
    controls,
    frame(center, radius) {
      wanted = distanceFor(radius);
      auto = true;
      controls.target.copy(center);
      camera.position.copy(center).add(new THREE.Vector3(0, 0.25, 1));
      setDistance(wanted);
      controls.update();
    },
    focus(radius) {
      wanted = distanceFor(radius);
    },
    render() {
      const dist = camera.position.distanceTo(controls.target);
      if (auto && Math.abs(dist - wanted) > 0.01) setDistance(dist + (wanted - dist) * FOLLOW_RATE);
      controls.update();
      renderer.render(scene, camera);
    },
  };
}
