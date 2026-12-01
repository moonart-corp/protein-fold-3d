/**
 * [INPUT]: 依赖 core 的 Trajectory / phaseAt，依赖 render/palette 的 ColorMode / SS_COLORS / css
 * [OUTPUT]: 对外提供 createHud()、Hud 类型
 * [POS]: ui 的信息浮层：标题、实时读数、阶段字幕、配色图例；paint() 把同样内容画进录屏画面
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { Trajectory } from '../core/trajectory.ts';
import { phaseAt } from '../core/sample.ts';
import { SS_COLORS, css, type ColorMode } from '../render/palette.ts';

export interface Hud {
  show(t: Trajectory): void;
  update(frame: number): void;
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

export function createHud(): Hud {
  let traj: Trajectory | null = null;
  let lines = { title: '', readout: '', phaseTitle: '', phaseText: '' };

  return {
    show(t) {
      traj = t;
      $('title').textContent = `${t.header.name}  ·  PDB ${t.header.pdb}`;
      $('blurb').textContent = t.header.blurb;
    },
    update(frame) {
      if (!traj) return;
      const k = Math.round(frame);
      const s = traj.series;
      const h = traj.header;
      const phase = phaseAt(h.phases, frame);
      const tau = Math.round(k * h.stepsPerFrame * h.dt);
      lines = {
        title: h.name,
        readout: [
          `帧 ${k + 1}/${traj.frames}`,
          `t = ${tau} τ`,
          `T = ${h.temperature[k]}`,
          `Q = ${s.q[k].toFixed(2)}`,
          `RMSD = ${s.rmsd[k].toFixed(1)} Å`,
          `Rg = ${s.rg[k].toFixed(1)} Å`,
        ].join('  ·  '),
        phaseTitle: `${h.phases.indexOf(phase) + 1}. ${phase.title}`,
        phaseText: phase.text,
      };
      $('readout').textContent = lines.readout;
      $('phase-title').textContent = lines.phaseTitle;
      $('phase-text').textContent = lines.phaseText;
    },
    legend(mode) {
      $('legend').innerHTML = LEGENDS[mode];
    },
    paint(ctx, w, h) {
      const font = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif';
      const u = h / 720;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `600 ${22 * u}px ${font}`;
      ctx.fillText(lines.title, 24 * u, 40 * u);
      ctx.fillStyle = 'rgba(200,215,235,0.8)';
      ctx.font = `${14 * u}px ${font}`;
      ctx.fillText(lines.readout, 24 * u, 66 * u);

      const boxH = 78 * u;
      ctx.fillStyle = 'rgba(8,12,20,0.62)';
      ctx.fillRect(24 * u, h - boxH - 24 * u, w - 48 * u, boxH);
      ctx.fillStyle = '#2ec4b6';
      ctx.font = `600 ${18 * u}px ${font}`;
      ctx.fillText(lines.phaseTitle, 40 * u, h - boxH + 6 * u);
      ctx.fillStyle = 'rgba(235,240,248,0.92)';
      ctx.font = `${15 * u}px ${font}`;
      ctx.fillText(lines.phaseText, 40 * u, h - boxH + 36 * u, w - 80 * u);
    },
  };
}
