/**
 * [INPUT]: 依赖 core（轨迹 / 时间轴 / 插值）、live（实时温度）、lesson（人话与六问）、render、panels、ui
 * [OUTPUT]: 无导出；页面入口
 * [POS]: 应用的总线。问题门口、进门三句、片子、瞎试对照、自己加热共用这一条 rAF；地址栏跟着当前帧走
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
import { createDoor, type Door } from './ui/door.ts';
import { createSheet } from './ui/sheet.ts';
import { resolveScene, writeShare, type SceneRequest } from './ui/share.ts';
import { createLive, type Live } from './live.ts';
import {
  BOUNDARY, LESSONS, MODEL_FIXED, NOT_ANSWERED,
  heatExpectation, labQuestion, lessonFor, modelFacts, phaseClaims, questionById,
} from './lesson.ts';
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
const sheet = createSheet();
let options: ViewOptions = { color: 'ss', ghost: false, beads: false };
let session: Session | null = null;
let intro: Intro | null = null;
let door: Door | null = null;
let symbolsOn = false;
let dirty = true;
let sharing = false;
let publishedAt = 0;
let activeQuestion: string | null = null;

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
      publish();
    },
    load: (key) => void load(key),
    toggleRecording() {
      if (recorder.recording) recorder.stop();
      else recorder.start(stage.renderer.domElement, `${session!.traj.header.key}-folding.webm`);
      return recorder.recording;
    },
    onToggle() {
      if (door?.isOpen()) return;
      if (intro?.isOpen()) {
        intro.next();
        return;
      }
      if (!session) return;
      if (session.live.active) controls.syncRun(session.live.toggleRun());
      else session.timeline.toggle();
    },
    onStep(delta) {
      if (door?.isOpen() || intro?.isOpen() || !session) return;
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
    onCompare: (on) => {
      compare.setEnabled(on);
      publish();
    },
  },
  proteins,
);
bindHotkeys(controls.actions);
$('help-list').innerHTML = HOTKEYS.map((h) => `<dt>${h.keys.map((k) => `<kbd>${k}</kbd>`).join(' ')}</dt><dd>${h.label}</dd>`).join('');
hud.legend(options.color);
$('boundary-text').textContent = BOUNDARY;
$('limits').addEventListener('click', () => sheet.open('这页不回答', NOT_ANSWERED));
$('model').addEventListener('click', () => sheet.open('模型', modelLines()));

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
  session = s;
  s.unsubscribe = timeline.subscribe((state) => {
    controls.sync(state);
    dirty = true;
    publish();
  });
  compare.reset(traj.model);
  const lesson = lessonFor(key);
  hud.show(traj, lesson);
  hud.setClaims(phaseClaims({ phases: traj.header.phases, q: traj.series.q, rg: traj.series.rg }));
  const expect = heatExpectation(traj.n);
  hud.setHeat(expect);
  controls.setExpect(expect);
  controls.reset(traj.frames, traj.header.phases);
  syncQuestion(key);
  landOnQuestion(key);
  $('loading').setAttribute('hidden', '');
  dirty = true;
  publish();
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
  sharing = true;
  if (playMovie) session?.timeline.play();
  else session?.timeline.pause();
  publish();
}

function enterOrExitLab(): void {
  if (!session || door?.isOpen()) return;
  if (session.live.active) {
    leaveLab();
    return;
  }
  if (intro?.isOpen()) intro.dismiss();
  enterLab();
}

function enterLab(): void {
  if (!session || session.live.active) return;
  reveal(false);
  const lesson = lessonFor(session.traj.header.key);
  session.live.enter(frameCoords(session.traj, session.traj.frames - 1), lesson.foldT);
  session.timeline.pause();
  controls.setLab(true, session.live.temperature, true);
  dirty = true;
  publish();
}

function leaveLab(): void {
  if (!session) return;
  session.live.exit();
  session.landscape.setLive(null);
  session.chart.setNote(null);
  hud.setLab(null);
  controls.setLab(false, lessonFor(session.traj.header.key).foldT, false);
  dirty = true;
  publish();
}

function frameCoords(traj: Trajectory, frame: number): Float64Array {
  const k = Math.min(traj.frames - 1, Math.max(0, Math.round(frame)));
  const size = traj.n * 3;
  return Float64Array.from(traj.positions.subarray(k * size, (k + 1) * size));
}

function landOnQuestion(key: string): void {
  const q = questionById(activeQuestion);
  if (!q || !session) return;
  if (q.protein !== key && q.follow?.protein !== key) return;
  const phase = session.traj.header.phases.find((p) => p.title === q.phase);
  if (phase) session.timeline.seek(phase.start);
}

function syncQuestion(key: string): void {
  const q = questionById(activeQuestion);
  if (!q) {
    hud.setLead(null);
    document.title = '三个小蛋白的理想能量漏斗';
    return;
  }
  document.title = `${q.ask} · 理想能量漏斗`;
  if (q.protein === key) hud.setLead(q.lead);
  else if (q.follow?.protein === key) hud.setLead(q.follow.lead);
  else {
    activeQuestion = null;
    hud.setLead(null);
    document.title = '三个小蛋白的理想能量漏斗';
  }
}

function modelLines(): string[] {
  const t = session?.traj;
  if (!t) return [...MODEL_FIXED];
  const lesson = lessonFor(t.header.key);
  return [
    modelFacts({
      name: t.header.name,
      pdb: t.header.pdb,
      n: t.n,
      foldT: lesson.foldT,
      landscapeT: t.header.landscape.temperature,
    }),
    ...MODEL_FIXED,
  ];
}

function publish(): void {
  if (!sharing || !session || !door || door.isOpen() || intro?.isOpen()) return;
  const playing = !session.live.active && session.timeline.state().playing;
  const now = performance.now();
  if (playing && now - publishedAt < 400) return;
  publishedAt = now;
  writeShare({
    q: activeQuestion,
    protein: session.traj.header.key,
    frame: session.timeline.state().frame,
    color: options.color,
    ghost: options.ghost,
    beads: options.beads,
    compare: controls.compareOn(),
    lab: session.live.active,
  });
}

/* ------------------------------------------------------------------ *
 *  渲染循环
 * ------------------------------------------------------------------ */

let lastTime = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (session) {
    const covering = door?.isOpen() === true || intro?.isOpen() === true;
    document.body.classList.toggle('is-covering', covering);
    $('bottom-stack').hidden = covering;
    if (session.live.active) {
      const sys = session.live.tick();
      if (sys) writeLive(session, sys);
      redraw(session, false);
    } else {
      if (!covering) session.timeline.tick(dt);
      if (dirty) redraw(session, covering);
      else if (symbolsOn && !covering) {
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

function redraw(s: Session, doorOpen: boolean): void {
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
    compare.tick(s.traj.series.q[k], symbolsOn && !doorOpen && compare.enabled());
  }
  s.view.update(s.sample, options);
  s.panels.forEach((p) => p.draw(frame));
  s.contacts.draw(s.sample);
}

/* ------------------------------------------------------------------ *
 *  门口与深链接
 *  裸开：六句问题。?q=order、?protein=…&frame=…、intro=0、play=1 都直接落片
 * ------------------------------------------------------------------ */

function readRequest(query: URLSearchParams): SceneRequest {
  const frame = query.get('frame');
  const flag = (key: string) => (query.has(key) ? query.get(key) === '1' : null);
  return {
    protein: query.get('protein'),
    frame: frame == null || frame === '' ? null : Number(frame),
    color: query.get('color'),
    ghost: flag('ghost'),
    beads: flag('beads'),
    compare: flag('compare'),
    lab: flag('lab'),
  };
}

async function openQuestion(id: string): Promise<void> {
  const q = questionById(id);
  if (!q || !session) return;
  activeQuestion = id;
  door?.close();
  intro?.dismiss();
  controls.setCompare(q.compare);
  controls.select(q.protein, { color: q.color, ghost: q.ghost, beads: q.beads });
  if (session.traj.header.key !== q.protein) await load(q.protein);
  else syncQuestion(q.protein);
  const phase = session.traj.header.phases.find((p) => p.title === q.phase);
  session.timeline.pause();
  session.timeline.seek(phase?.start ?? 0);
  if (q.lab) enterLab();
  else if (session.live.active) leaveLab();
  else reveal(false);
}

const query = new URLSearchParams(location.search);
activeQuestion = questionById(query.get('q'))?.id ?? null;
const scene = resolveScene(readRequest(query), questionById(activeQuestion), index[0].key);
const direct = query.has('q') || query.has('protein') || query.has('frame')
  || query.get('intro') === '0' || query.get('play') === '1';

const doorUi: Door = createDoor({
  onQuestion: (id) => void openQuestion(id),
  onIntro: () => {
    doorUi.close();
    if (!intro) intro = createIntro(() => reveal(true));
  },
  onSkip: () => {
    doorUi.close();
    reveal(true);
  },
});
door = doorUi;

controls.setCompare(scene.compare);
controls.select(scene.protein, {
  color: scene.color as ViewOptions['color'],
  ghost: scene.ghost,
  beads: scene.beads,
});
await load(scene.protein);
if (!LESSONS[scene.protein] && activeQuestion) activeQuestion = null;
if (scene.frame != null && Number.isFinite(scene.frame)) session!.timeline.seek(scene.frame);
else if (scene.phase) {
  const phase = session!.traj.header.phases.find((p) => p.title === scene.phase);
  if (phase) session!.timeline.seek(phase.start);
}
if (direct) {
  if (scene.lab) enterLab();
  else reveal(query.get('play') === '1');
} else {
  $('bottom-stack').hidden = true;
  doorUi.open();
}
requestAnimationFrame(loop);
