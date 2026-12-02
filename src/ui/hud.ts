/**
 * [INPUT]: 依赖 core 的 Trajectory / phaseAt，依赖 lesson 的 BOUNDARY / questionFor / Lesson，依赖 render/palette 的 ColorMode / SS_COLORS / css
 * [OUTPUT]: 对外提供 createHud()、Hud 类型
 * [POS]: ui 的信息浮层。进门只说人话；三句之后才出现 Q / Rg / τ。阶段留问题，底下给一句从数据来的结论；边界写在录屏里
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { Trajectory } from '../core/trajectory.ts';
import { phaseAt } from '../core/sample.ts';
import { BOUNDARY, questionFor, type Lesson } from '../lesson.ts';
import { SS_COLORS, css, type ColorMode } from '../render/palette.ts';

export interface Hud {
  show(t: Trajectory, lesson: Lesson): void;
  update(frame: number, live?: { q: number; rg: number; T: number } | null): void;
  setSymbols(on: boolean): void;
  /** 自己加热时盖住阶段问题；null 回到片子的阶段 */
  setLab(text: string | null): void;
  setClaims(claims: Record<string, string>): void;
  setLead(text: string | null): void;
  setHeat(text: string): void;
  legend(mode: ColorMode): void;
  paint(ctx: CanvasRenderingContext2D, w: number, h: number): void;
}

const $ = (id: string) => document.getElementById(id)!;

const LEGENDS: Record<ColorMode, string> = {
  ss: swatches([['α 螺旋', css(SS_COLORS.H)], ['β 折叠片', css(SS_COLORS.E)], ['无规卷曲', css(SS_COLORS.C)]]),
  hydrophobic: gradient('亲水', '#4b8fe0', '#e9edf2', '#f08a3c', '疏水'),
  nativeness: gradient('接触未形成', '#e4572e', '#9aa7b8', '#2ec4b6', '已形成'),
  rainbow: gradient('N 端', 'hsl(240,75%,58%)', 'hsl(120,75%,58%)', 'hsl(0,75%,58%)', 'C 端'),
};

function swatches(items: [string, string][]): string {
  return items.map(([label, color]) => `<span class="swatch" style="--c:${color}"></span>${label}`).join('');
}

function gradient(lo: string, a: string, b: string, c: string, hi: string): string {
  return `${lo}<span class="ramp" style="background:linear-gradient(90deg,${a},${b},${c})"></span>${hi}`;
}

const tenths = (q: number) => `${Math.round(q * 10)}成`;

export function createHud(): Hud {
  let traj: Trajectory | null = null;
  let symbols = false;
  let labText: string | null = null;
  let claims: Record<string, string> = {};
  let heat = '';
  let lines = { title: '', watch: '', readout: '', phaseTitle: '', question: '', claim: '', phaseText: '' };

  const spreadWord = (rg: number) => {
    if (!traj) return '链有多散还没量';
    const open = traj.series.rg[0];
    const folded = traj.series.rg[traj.frames - 1];
    return rg > (open + folded) / 2 ? '链还比较散' : '链已经缩拢';
  };

  const paintReadout = (k: number, live?: { q: number; rg: number; T: number } | null) => {
    if (!traj) return '';
    const s = traj.series;
    const q = live ? live.q : s.q[k];
    const rg = live ? live.rg : s.rg[k];
    if (!symbols) return `天然接触对上了${tenths(q)} · ${spreadWord(rg)}`;
    if (live) {
      return `Q = ${q.toFixed(2)}（天然接触）  ·  Rg = ${rg.toFixed(1)} Å（链有多散）  ·  T = ${live.T.toFixed(2)} ε/kB`;
    }
    const h = traj.header;
    const tau = Math.round(k * h.stepsPerFrame * h.dt);
    return [
      `Q = ${q.toFixed(2)}（天然接触）`,
      `Rg = ${rg.toFixed(1)} Å（链有多散）`,
      `t = ${tau} τ（不是微秒）`,
      `T = ${h.temperature[k]}`,
      `RMSD = ${s.rmsd[k].toFixed(1)} Å`,
    ].join('  ·  ');
  };

  return {
    show(t, lesson) {
      traj = t;
      lines.title = t.header.name;
      lines.watch = lesson.watch;
      $('title').textContent = `${t.header.name}  ·  PDB ${t.header.pdb}`;
      $('watch').textContent = lesson.watch;
      $('blurb').textContent = lesson.blurb;
    },
    setSymbols(on) {
      symbols = on;
      $('readout').hidden = !on;
      $('plain-metrics').hidden = on;
    },
    setLab(text) {
      labText = text;
    },
    setClaims(next) {
      claims = next;
    },
    setLead(text) {
      const el = $('scene-lead');
      el.hidden = !text;
      el.textContent = text ?? '';
    },
    setHeat(text) {
      heat = text;
    },
    update(frame, live) {
      if (!traj) return;
      const k = Math.min(traj.frames - 1, Math.max(0, Math.round(frame)));
      const phase = phaseAt(traj.header.phases, frame);
      const index = traj.header.phases.indexOf(phase) + 1;
      lines = {
        title: traj.header.name,
        watch: lines.watch,
        readout: paintReadout(k, live),
        phaseTitle: labText ? '自己加热' : `${index}. ${phase.title}`,
        question: labText ?? questionFor(phase.title),
        claim: labText ? heat : (claims[phase.title] ?? ''),
        phaseText: labText ? '同一套理想漏斗。温度是 ε/kB，不是摄氏度。' : phase.text,
      };
      $('plain-metrics').textContent = lines.readout;
      $('readout').textContent = lines.readout;
      $('phase-title').textContent = lines.phaseTitle;
      $('phase-question').textContent = lines.question;
      $('phase-claim').textContent = lines.claim;
      $('phase-text').textContent = lines.phaseText;
    },
    legend(mode) {
      $('legend').innerHTML = LEGENDS[mode];
    },
    paint(ctx, w, h) {
      const font = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif';
      const u = h / 720;
      ctx.fillStyle = 'rgba(58,42,18,0.92)';
      ctx.fillRect(0, 0, w, 28 * u);
      ctx.fillStyle = '#ffd7a1';
      ctx.font = `600 ${13 * u}px ${font}`;
      ctx.fillText(BOUNDARY, 16 * u, 18 * u);

      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `600 ${20 * u}px ${font}`;
      ctx.fillText(lines.title, 24 * u, 56 * u);
      ctx.fillStyle = '#8ee0d6';
      ctx.font = `${14 * u}px ${font}`;
      ctx.fillText(lines.watch, 24 * u, 78 * u, w - 48 * u);
      ctx.fillStyle = 'rgba(220,228,240,0.9)';
      ctx.fillText(lines.readout, 24 * u, 100 * u, w - 48 * u);

      const boxH = 118 * u;
      ctx.fillStyle = 'rgba(8,12,20,0.72)';
      ctx.fillRect(24 * u, h - boxH - 24 * u, w - 48 * u, boxH);
      ctx.fillStyle = '#2ec4b6';
      ctx.font = `600 ${16 * u}px ${font}`;
      ctx.fillText(lines.phaseTitle, 40 * u, h - boxH + 4 * u);
      ctx.fillStyle = 'rgba(235,240,248,0.95)';
      ctx.font = `${15 * u}px ${font}`;
      ctx.fillText(lines.question, 40 * u, h - boxH + 28 * u, w - 80 * u);
      ctx.fillStyle = '#ffd7a1';
      ctx.fillText(lines.claim, 40 * u, h - boxH + 52 * u, w - 80 * u);
      ctx.fillStyle = 'rgba(180,195,214,0.85)';
      ctx.font = `${13 * u}px ${font}`;
      ctx.fillText(lines.phaseText, 40 * u, h - boxH + 76 * u, w - 80 * u);
    },
  };
}
