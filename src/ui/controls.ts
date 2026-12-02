/**
 * [INPUT]: 依赖 core 的 Timeline / TimelineState / Phase，依赖 render 的 ViewOptions / COLOR_MODES
 * [OUTPUT]: 对外提供 createControls()、Controls / ControlActions / AppPort 类型、SPEEDS
 * [POS]: ui 的控件层。蛋白选项写着该看的结论；温度滑块和瞎试开关都从这里进 main
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { Timeline, TimelineState } from '../core/timeline.ts';
import type { Phase } from '../core/pfold.ts';
import { COLOR_MODES, type ColorMode } from '../render/palette.ts';
import type { ViewOptions } from '../render/view.ts';

/** main 暴露给控件的最小接口：控件不持有轨迹，只经由它读写 */
export interface AppPort {
  timeline(): Timeline;
  setOptions(patch: Partial<ViewOptions>): void;
  load(key: string): void;
  toggleRecording(): boolean;
  onToggle(): void;
  onStep(delta: number): void;
  onLab(): void;
  onTemperature(t: number): void;
  onCompare(on: boolean): void;
}

export const SPEEDS = [0.25, 0.5, 1, 2, 4];

export interface ControlActions {
  toggle(): void;
  step(delta: number): void;
  jumpEnd(end: 0 | 1): void;
  speed(delta: number): void;
  phase(index: number): void;
  ghost(): void;
  beads(): void;
  cycleColor(): void;
  record(): void;
  fullscreen(): void;
  help(): void;
  lab(): void;
}

export interface Controls {
  actions: ControlActions;
  select(key: string, opts: ViewOptions): void;
  reset(frames: number, phases: Phase[]): void;
  sync(s: TimelineState): void;
  setLab(on: boolean, temperature: number, running: boolean): void;
  setTemperature(t: number): void;
  syncRun(running: boolean): void;
  setExpect(text: string): void;
  setCompare(on: boolean): void;
  compareOn(): boolean;
}

export interface ProteinOption {
  key: string;
  option: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const formatT = (t: number) => `T = ${t.toFixed(2)} ε/kB`;

export function createControls(app: AppPort, proteins: ProteinOption[]): Controls {
  const protein = $<HTMLSelectElement>('protein');
  const color = $<HTMLSelectElement>('color');
  const ghost = $<HTMLInputElement>('ghost');
  const beads = $<HTMLInputElement>('beads');
  const compare = $<HTMLInputElement>('compare');
  const play = $<HTMLButtonElement>('play');
  const scrub = $<HTMLInputElement>('scrub');
  const speed = $<HTMLSelectElement>('speed');
  const record = $<HTMLButtonElement>('record');
  const lab = $<HTMLButtonElement>('lab');
  const temp = $<HTMLInputElement>('temp');
  const tempRead = $('temp-read');
  const chips = $<HTMLDivElement>('phases');
  const transport = document.querySelector('.transport')!;
  let phases: Phase[] = [];
  let mode: 'movie' | 'lab' = 'movie';

  protein.innerHTML = proteins.map((p) => `<option value="${p.key}">${p.option}</option>`).join('');
  color.innerHTML = COLOR_MODES.map((m) => `<option value="${m.id}">${m.label}</option>`).join('');
  speed.innerHTML = SPEEDS.map((s) => `<option value="${s}">${s}×</option>`).join('');
  speed.value = '1';

  const actions: ControlActions = {
    toggle: () => app.onToggle(),
    step: (delta) => app.onStep(delta),
    jumpEnd: (end) => {
      if (mode === 'lab') return;
      app.timeline().seek(end * app.timeline().frames);
    },
    speed(delta) {
      if (mode === 'lab') return;
      const i = SPEEDS.indexOf(app.timeline().state().speed);
      app.timeline().setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + delta))]);
    },
    phase: (index) => {
      if (mode === 'lab' || !phases[index]) return;
      app.timeline().seek(phases[index].start);
    },
    ghost: () => app.setOptions({ ghost: (ghost.checked = !ghost.checked) }),
    beads: () => app.setOptions({ beads: (beads.checked = !beads.checked) }),
    cycleColor() {
      const i = COLOR_MODES.findIndex((m) => m.id === color.value);
      color.value = COLOR_MODES[(i + 1) % COLOR_MODES.length].id;
      app.setOptions({ color: color.value as ColorMode });
    },
    record() {
      const on = app.toggleRecording();
      record.classList.toggle('on', on);
      record.textContent = on ? '■ 停止录制' : '● 录制视频';
    },
    fullscreen: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
    help: () => $('help-panel').toggleAttribute('hidden'),
    lab: () => app.onLab(),
  };

  protein.addEventListener('change', () => app.load(protein.value));
  color.addEventListener('change', () => app.setOptions({ color: color.value as ColorMode }));
  ghost.addEventListener('change', () => app.setOptions({ ghost: ghost.checked }));
  beads.addEventListener('change', () => app.setOptions({ beads: beads.checked }));
  compare.addEventListener('change', () => app.onCompare(compare.checked));
  play.addEventListener('click', actions.toggle);
  scrub.addEventListener('input', () => {
    if (mode === 'movie') app.timeline().seek(Number(scrub.value));
  });
  speed.addEventListener('change', () => app.timeline().setSpeed(Number(speed.value)));
  record.addEventListener('click', actions.record);
  lab.addEventListener('click', actions.lab);
  temp.addEventListener('input', () => app.onTemperature(Number(temp.value)));
  $('fullscreen').addEventListener('click', actions.fullscreen);
  $('help').addEventListener('click', actions.help);
  $('help-panel').addEventListener('click', actions.help);
  chips.addEventListener('click', (e) => {
    const index = (e.target as HTMLElement).closest<HTMLElement>('[data-phase]')?.dataset.phase;
    if (index !== undefined) actions.phase(Number(index));
  });

  return {
    actions,
    select(key, opts) {
      protein.value = key;
      color.value = COLOR_MODES.some((m) => m.id === opts.color) ? opts.color : COLOR_MODES[0].id;
      ghost.checked = opts.ghost;
      beads.checked = opts.beads;
      app.setOptions({ color: color.value as ColorMode, ghost: opts.ghost, beads: opts.beads });
      app.onCompare(compare.checked);
    },
    reset(frames, ps) {
      phases = ps;
      scrub.max = String(frames - 1);
      chips.innerHTML = ps.map((p, i) => `<button type="button" data-phase="${i}" title="${p.text}"><b>${i + 1}</b>${p.title}</button>`).join('');
    },
    sync(s) {
      if (mode === 'lab') return;
      play.textContent = s.playing ? '❚❚' : '▶';
      scrub.value = String(s.frame);
      speed.value = String(s.speed);
      const current = phases.reduce((cur, p, i) => (p.start <= s.frame ? i : cur), 0);
      chips.querySelectorAll('button').forEach((b, i) => b.classList.toggle('active', i === current));
    },
    setLab(on, temperature, running) {
      mode = on ? 'lab' : 'movie';
      transport.classList.toggle('lab', on);
      lab.textContent = on ? '回到片子' : '自己加热';
      $('temp-wrap').hidden = !on;
      scrub.disabled = on;
      this.setTemperature(temperature);
      this.syncRun(running);
      if (!on) this.sync(app.timeline().state());
    },
    setTemperature(t) {
      temp.value = String(t);
      tempRead.textContent = formatT(t);
    },
    syncRun(running) {
      play.textContent = running ? '❚❚' : '▶';
    },
    setExpect(text) {
      $('lab-expect').textContent = text;
    },
    setCompare(on) {
      compare.checked = on;
      app.onCompare(on);
    },
    compareOn: () => compare.checked,
  };
}
