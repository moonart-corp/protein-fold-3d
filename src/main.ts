/**
 * [INPUT]: 依赖 core（轨迹 / 时间轴 / 插值）、live（实时温度）、lesson（人话）、render、panels、ui
 * [OUTPUT]: 无导出；页面入口
 * [POS]: 应用的总线。进门三句、片子、瞎试对照、自己加热，四件事共用这一条 rAF
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import './style.css';
import { openTrajectory, type Trajectory } from './core/trajectory.ts';
import { createTimeline, type Timeline } from './core/timeline.ts';
import { createSample, sampleFrame, type Sample } from './core/sample.ts';
import { createStage } from './render/scene.ts';
import { createMoleculeView, type MoleculeView, type ViewOptions } from './render/view.ts';
import { createLandscapePanel, type LandscapePanel } from './panels/landscape.ts';
import { createChartPanel, type ChartPanel } from './panels/chart.ts';
import { createContactMapPanel } from './panels/contact-map.ts';
import type { Panel } from './panels/canvas.ts';
import { createControls, type Controls } from './ui/controls.ts';
import { bindHotkeys, HOTKEYS } from './ui/hotkeys.ts';
import { createHud } from './ui/hud.ts';
import { createRecorder } from './ui/recorder.ts';
import { createIntro, type Intro } from './ui/intro.ts';
import { createCompare } from './ui/compare.ts';
import { createLive, type Live } from './live.ts';
import { BOUNDARY, labQuestion, lessonFor } from './lesson.ts';
import { dynamicSs, nativeFraction } from './sim/observables.ts';
import { radiusOfGyration } from './sim/geometry.ts';
import type { System } from './sim/langevin.ts';

/* ------------------------------------------------------------------ *
 *  Session：一条轨迹及挂在它上面的一切；切换蛋白 = 整体销毁重建
 * ------------------------------------------------------------------ */

interface Session {
  traj: Trajectory;
  timeline: Timeline;
  sample: Sample;
  view: MoleculeView;
  landscape: LandscapePanel;
  chart: ChartPanel;
  panels: Panel[];
  contacts: ReturnType<typeof createContactMapPanel>;
  live: Live;
  unsubscribe: () => void;
}

const $ = (id: string) => document.getElementById(id)!;
const stage = createStage($('viewport'));
const hud = createHud();
const recorder = createRecorder();
const compare = createCompare();
let options: ViewOptions = { color: 'ss', ghost: false, beads: false };
let session: Session | null = null;
let intro: Intro | null = null;
let symbolsOn = false;
let dirty = true;

const base = import.meta.env.BASE_URL;
const index: { key: string; name: string }[] = await (await fetch(`${base}data/index.json`)).json();
const proteins = index.map((p) => ({ key: p.key, option: lessonFor(p.key).option }));

const controls: Controls = createControls(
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
    onToggle() {
      if (intro?.isOpen()) {
        intro.next();
        return;
      }
      if (!session) return;
      if (session.live.active) controls.syncRun(session.live.toggleRun());
      else session.timeline.toggle();
    },
    onStep(delta) {
      if (intro?.isOpen() || !session) return;
      if (session.live.active) {
        controls.setTemperature(session.live.nudge(delta > 0 ? 0.1 : -0.1));
        dirty = true;
        return;
      }
      const tl = session.timeline;
      tl.pause();
      tl.seek(Math.round(tl.state().frame) + delta);
    },
    onLab: () => void enterOrExitLab(),
    onTemperature(t) {
      if (!session?.live.active) return;
      session.live.setTemperature(t);
      controls.setTemperature(session.live.temperature);
      dirty = true;
    },
    onCompare: (on) => compare.setEnabled(on),
  },
  proteins,
);
bindHotkeys(controls.actions);
$('help-list').innerHTML = HOTKEYS.map((h) => `<dt>${h.keys.map((k) => `<kbd>${k}</kbd>`).join(' ')}</dt><dd>${h.label}</dd>`).join('');
hud.legend(options.color);
$('boundary').textContent = BOUNDARY;

async function load(key: string): Promise<void> {
  $('loading').removeAttribute('hidden');
  if (session?.live.active) leaveLab();
  const buffer = await (await fetch(`${base}data/${key}.pfold`)).arrayBuffer();
  const traj = openTrajectory(buffer);
  disposeSession();

  const timeline = createTimeline(traj.frames);
  const landscape = createLandscapePanel($('landscape') as HTMLCanvasElement, traj);
  const chart = createChartPanel($('chart') as HTMLCanvasElement, traj, timeline.seek);
  const s: Session = {
    traj,
    timeline,
    sample: createSample(traj.n),
    view: createMoleculeView(stage, traj),
    landscape,
    chart,
    panels: [landscape, chart],
    contacts: createContactMapPanel($('contacts') as HTMLCanvasElement, traj),
    live: createLive(traj.model),
    unsubscribe: () => {},
  };
  s.unsubscribe = timeline.subscribe((state) => {
    controls.sync(state);
    dirty = true;
  });
  session = s;
  compare.reset(traj.model);
  hud.show(traj, lessonFor(key));
  controls.reset(traj.frames, traj.header.phases);
  $('loading').setAttribute('hidden', '');
  dirty = true;
}

function disposeSession(): void {
  if (!session) return;
  session.unsubscribe();
  session.view.dispose();
  session.panels.forEach((p) => p.dispose());
  session.contacts.dispose();
  session = null;
}

function reveal(playMovie: boolean): void {
  symbolsOn = true;
  hud.setSymbols(true);
  $('bottom-stack').hidden = false;
  if (playMovie) session?.timeline.play();
}

function enterOrExitLab(): void {
  if (!session) return;
  if (session.live.active) {
    leaveLab();
    return;
  }
  if (intro?.isOpen()) intro.dismiss();
  reveal(false);
  const lesson = lessonFor(session.traj.header.key);
  session.live.enter(frameCoords(session.traj, session.traj.frames - 1), lesson.foldT);
  session.timeline.pause();
  controls.setLab(true, session.live.temperature, true);
  dirty = true;
}

function leaveLab(): void {
  if (!session) return;
  session.live.exit();
  session.landscape.setLive(null);
  session.chart.setNote(null);
  hud.setLab(null);
  controls.setLab(false, lessonFor(session.traj.header.key).foldT, false);
  dirty = true;
}

function frameCoords(traj: Trajectory, frame: number): Float64Array {
  const k = Math.min(traj.frames - 1, Math.max(0, Math.round(frame)));
  const size = traj.n * 3;
  return Float64Array.from(traj.positions.subarray(k * size, (k + 1) * size));
}

/* ------------------------------------------------------------------ *
 *  渲染循环
 * ------------------------------------------------------------------ */

let lastTime = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (session) {
    const door = intro?.isOpen() === true;
    $('bottom-stack').hidden = door;
    if (session.live.active) {
      const sys = session.live.tick();
      if (sys) writeLive(session, sys);
      redraw(session, false);
    } else {
      if (!door) session.timeline.tick(dt);
      if (dirty) redraw(session, door);
      else if (symbolsOn && !door) {
        const k = Math.min(session.traj.frames - 1, Math.round(session.timeline.state().frame));
        compare.tick(session.traj.series.q[k], compare.enabled());
      }
    }
  }
  stage.render();
  recorder.capture(hud.paint);
  requestAnimationFrame(loop);
}

function writeLive(s: Session, sys: System): void {
  for (let i = 0; i < sys.x.length; i++) s.sample.positions[i] = sys.x[i];
  const ss = dynamicSs(s.traj.model, s.traj.nativeSs, sys.x);
  for (let i = 0; i < ss.length; i++) {
    s.sample.helix[i] = ss[i] === 'H' ? 1 : 0;
    s.sample.strand[i] = ss[i] === 'E' ? 1 : 0;
  }
}

function redraw(s: Session, door: boolean): void {
  dirty = false;
  const frame = s.timeline.state().frame;
  const lesson = lessonFor(s.traj.header.key);
  if (s.live.active) {
    const q = nativeFraction(s.traj.model, s.sample.positions);
    const rg = radiusOfGyration(s.sample.positions);
    s.landscape.setLive({ q, rg });
    s.chart.setNote(`加热中 · 天然接触 ${q.toFixed(2)} · Rg ${rg.toFixed(1)} Å`);
    hud.setLab(labQuestion(s.live.temperature, lesson.foldT, s.traj.n));
    hud.update(frame, { q, rg, T: s.live.temperature });
    compare.tick(q, false);
  } else {
    sampleFrame(s.traj, frame, s.sample);
    s.landscape.setLive(null);
    s.chart.setNote(null);
    hud.setLab(null);
    hud.update(frame);
    const k = Math.min(s.traj.frames - 1, Math.round(frame));
    compare.tick(s.traj.series.q[k], symbolsOn && !door && compare.enabled());
  }
  s.view.update(s.sample, options);
  s.panels.forEach((p) => p.draw(frame));
  s.contacts.draw(s.sample);
}

/* ------------------------------------------------------------------ *
 *  深链接：?protein=protein-g-b1&frame=600&play=1&intro=0
 *  play=1 或 intro=0 跳过进门三句，方便老师投屏
 * ------------------------------------------------------------------ */

const query = new URLSearchParams(location.search);
const skipIntro = query.get('intro') === '0' || query.get('play') === '1';
const start = index.find((p) => p.key === query.get('protein')) ?? index[0];
controls.select(start.key, {
  color: (query.get('color') as ViewOptions['color']) ?? options.color,
  ghost: query.get('ghost') === '1',
  beads: query.get('beads') === '1',
});
await load(start.key);
session!.timeline.seek(Number(query.get('frame') ?? 0));
if (skipIntro) {
  reveal(query.get('play') === '1');
} else {
  $('bottom-stack').hidden = true;
  intro = createIntro(() => reveal(true));
}
requestAnimationFrame(loop);
