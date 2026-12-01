/**
 * [INPUT]: 依赖 core（轨迹装载 / 时间轴 / 插值）、render（舞台 / 分子视图）、panels（三块图表）、ui（控件 / 快捷键 / 浮层 / 录屏）
 * [OUTPUT]: 无导出；页面入口
 * [POS]: 应用的总线：持有当前 Session，驱动 rAF 循环——tick → sample → 3D 与面板同步重绘
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import './style.css';
import { openTrajectory, type Trajectory } from './core/trajectory.ts';
import { createTimeline, type Timeline } from './core/timeline.ts';
import { createSample, sampleFrame, type Sample } from './core/sample.ts';
import { createStage } from './render/scene.ts';
import { createMoleculeView, type MoleculeView, type ViewOptions } from './render/view.ts';
import { createLandscapePanel } from './panels/landscape.ts';
import { createChartPanel } from './panels/chart.ts';
import { createContactMapPanel } from './panels/contact-map.ts';
import type { Panel } from './panels/canvas.ts';
import { createControls } from './ui/controls.ts';
import { bindHotkeys, HOTKEYS } from './ui/hotkeys.ts';
import { createHud } from './ui/hud.ts';
import { createRecorder } from './ui/recorder.ts';

/* ------------------------------------------------------------------ *
 *  Session：一条轨迹及挂在它上面的一切；切换蛋白 = 整体销毁重建
 * ------------------------------------------------------------------ */

interface Session {
  traj: Trajectory;
  timeline: Timeline;
  sample: Sample;
  view: MoleculeView;
  panels: Panel[];
  contacts: ReturnType<typeof createContactMapPanel>;
  unsubscribe: () => void;
}

const $ = (id: string) => document.getElementById(id)!;
const stage = createStage($('viewport'));
const hud = createHud();
const recorder = createRecorder();
let options: ViewOptions = { color: 'ss', ghost: false, beads: false };
let session: Session | null = null;
let dirty = true;

const base = import.meta.env.BASE_URL;
const index: { key: string; name: string }[] = await (await fetch(`${base}data/index.json`)).json();

const controls = createControls(
  {
    timeline: () => session!.timeline,
    setOptions(patch) {
      options = { ...options, ...patch };
      if (patch.color) hud.legend(options.color);
      dirty = true;
    },
    load: (key) => void load(key),
    toggleRecording() {
      if (recorder.recording) recorder.stop();
      else recorder.start(stage.renderer.domElement, `${session!.traj.header.key}-folding.webm`);
      return recorder.recording;
    },
  },
  index,
);
bindHotkeys(controls.actions);
$('help-list').innerHTML = HOTKEYS.map((h) => `<dt>${h.keys.map((k) => `<kbd>${k}</kbd>`).join(' ')}</dt><dd>${h.label}</dd>`).join('');
hud.legend(options.color);

async function load(key: string): Promise<void> {
  $('loading').removeAttribute('hidden');
  const buffer = await (await fetch(`${base}data/${key}.pfold`)).arrayBuffer();
  const traj = openTrajectory(buffer);
  disposeSession();

  const timeline = createTimeline(traj.frames);
  const s: Session = {
    traj,
    timeline,
    sample: createSample(traj.n),
    view: createMoleculeView(stage, traj),
    panels: [createLandscapePanel($('landscape') as HTMLCanvasElement, traj), createChartPanel($('chart') as HTMLCanvasElement, traj, timeline.seek)],
    contacts: createContactMapPanel($('contacts') as HTMLCanvasElement, traj),
    unsubscribe: () => {},
  };
  s.unsubscribe = timeline.subscribe((state) => {
    controls.sync(state);
    dirty = true;
  });
  session = s;
  hud.show(traj);
  controls.reset(traj.frames, traj.header.phases);
  $('loading').setAttribute('hidden', '');
}

function disposeSession(): void {
  if (!session) return;
  session.unsubscribe();
  session.view.dispose();
  session.panels.forEach((p) => p.dispose());
  session.contacts.dispose();
  session = null;
}

/* ------------------------------------------------------------------ *
 *  渲染循环：时间轴是唯一的推进者，其余全部是它的投影
 * ------------------------------------------------------------------ */

let lastTime = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (session) {
    session.timeline.tick(dt);
    if (dirty) redraw(session);
  }
  stage.render();
  recorder.capture(hud.paint);
  requestAnimationFrame(loop);
}

function redraw(s: Session): void {
  dirty = false;
  const frame = s.timeline.state().frame;
  sampleFrame(s.traj, frame, s.sample);
  s.view.update(s.sample, options);
  s.panels.forEach((p) => p.draw(frame));
  s.contacts.draw(s.sample);
  hud.update(frame);
}

/* ------------------------------------------------------------------ *
 *  深链接：?protein=protein-g-b1&frame=700&color=nativeness&ghost=1&beads=1&play=1
 *  课件里直接链到「某蛋白的某一刻」
 * ------------------------------------------------------------------ */

const query = new URLSearchParams(location.search);
const start = index.find((p) => p.key === query.get('protein')) ?? index[0];
controls.select(start.key, {
  color: (query.get('color') as ViewOptions['color']) ?? options.color,
  ghost: query.get('ghost') === '1',
  beads: query.get('beads') === '1',
});
await load(start.key);
session!.timeline.seek(Number(query.get('frame') ?? 0));
if (query.get('play') === '1') session!.timeline.play();
requestAnimationFrame(loop);
