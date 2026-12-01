/**
 * [INPUT]: 依赖 sim 的 createSystem / step / pinCenter / createRng，依赖 GoModel
 * [OUTPUT]: 对外提供 createLive()、Live 类型
 * [POS]: 浏览器里的实时朗之万。片子是放好的轨迹；学生拖温度，链按同一个理想漏斗自己动
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { GoModel } from './sim/go-model.ts';
import { createSystem, pinCenter, step, type System } from './sim/langevin.ts';
import { createRng } from './sim/rng.ts';

const BUDGET_MS = 10;
const STEP_CHUNK = 20;
const STEP_CAP = 280;
export const TEMP_MIN = 0.2;
export const TEMP_MAX = 2.5;

export interface Live {
  readonly active: boolean;
  readonly running: boolean;
  readonly temperature: number;
  enter(x0: Float64Array, temperature: number): void;
  exit(): void;
  setTemperature(t: number): void;
  nudge(delta: number): number;
  toggleRun(): boolean;
  /** 在时间预算内积分，并把质心钉回天然态，避免链漂出镜头 */
  tick(): System | null;
}

export function clampTemperature(t: number): number {
  const stepped = Math.round(t * 20) / 20;
  return Math.min(TEMP_MAX, Math.max(TEMP_MIN, stepped));
}

export function createLive(model: GoModel): Live {
  let sys: System | null = null;
  let running = false;
  let temperature = 1;

  return {
    get active() {
      return sys !== null;
    },
    get running() {
      return running;
    },
    get temperature() {
      return temperature;
    },
    enter(x0, t) {
      temperature = clampTemperature(t);
      sys = createSystem(model, x0, createRng(1), temperature);
      running = true;
    },
    exit() {
      sys = null;
      running = false;
    },
    setTemperature(t) {
      temperature = clampTemperature(t);
      if (sys) sys.temperature = temperature;
    },
    nudge(delta) {
      this.setTemperature(temperature + delta);
      return temperature;
    },
    toggleRun() {
      running = !running;
      return running;
    },
    tick() {
      if (!sys || !running) return sys;
      const t0 = performance.now();
      let n = 0;
      while (n < STEP_CAP && performance.now() - t0 < BUDGET_MS) {
        step(sys, STEP_CHUNK);
        n += STEP_CHUNK;
      }
      pinCenter(sys.x, sys.v, model.native);
      return sys;
    },
  };
}
