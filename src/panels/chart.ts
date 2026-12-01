/**
 * [INPUT]: 依赖 ./canvas 的 createPanelCanvas / THEME，依赖 core 的 Trajectory，依赖 render/palette 的 SS_COLORS / css
 * [OUTPUT]: 对外提供 createChartPanel()、ChartPanel 类型
 * [POS]: panels 的时间序列：天然接触、二级结构、紧凑度三条曲线 + 阶段分隔 + 高温底色；点击/拖拽即跳转
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { createPanelCanvas, THEME, type Panel } from './canvas.ts';
import type { Trajectory } from '../core/trajectory.ts';
import { SS_COLORS, css } from '../render/palette.ts';

const PAD = { l: 30, r: 10, t: 24, b: 18 };

interface Curve { label: string; color: string; values: Float32Array }

export interface ChartPanel extends Panel {
  /** 自己加热时压在曲线下方的一行；null 回到纯片子 */
  setNote(note: string | null): void;
}

export function createChartPanel(canvas: HTMLCanvasElement, t: Trajectory, seek: (frame: number) => void): ChartPanel {
  const curves = buildCurves(t);
  const hotLimit = Math.min(...t.header.temperature) * 1.5;
  let note: string | null = null;
  let last = 0;
  const pc = createPanelCanvas(canvas, () => draw(last));
  const sx = (k: number) => PAD.l + (k / Math.max(1, t.frames - 1)) * (pc.width() - PAD.l - PAD.r);
  const sy = (v: number) => pc.height() - PAD.b - v * (pc.height() - PAD.t - PAD.b);

  function draw(frame: number): void {
    last = frame;
    const { ctx } = pc;
    const [w, h] = [pc.width(), pc.height()];
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = THEME.hot;
    t.header.temperature.forEach((T, k) => { if (T > hotLimit) ctx.fillRect(sx(k), PAD.t, sx(1) - sx(0) + 0.5, h - PAD.t - PAD.b); });

    ctx.strokeStyle = THEME.grid;
    ctx.lineWidth = 1;
    for (const v of [0, 0.5, 1]) line(ctx, PAD.l, sy(v), w - PAD.r, sy(v));
    ctx.font = THEME.font;
    ctx.fillStyle = THEME.dim;
    ctx.textAlign = 'right';
    for (const v of [0, 0.5, 1]) ctx.fillText(String(v), PAD.l - 6, sy(v) + 4);

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.setLineDash([3, 3]);
    for (const p of t.header.phases.slice(1)) line(ctx, sx(p.start), PAD.t, sx(p.start), h - PAD.b);
    ctx.setLineDash([]);

    for (const c of curves) {
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      c.values.forEach((v, k) => ctx.lineTo(sx(k), sy(v)));
      ctx.stroke();
    }

    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    line(ctx, sx(frame), PAD.t - 4, sx(frame), h - PAD.b);
    legend(ctx, curves, frame);
    if (note) {
      ctx.textAlign = 'left';
      ctx.fillStyle = THEME.accent;
      ctx.fillText(note, PAD.l, h - 4);
    }
  }

  const toFrame = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const u = (e.clientX - rect.left - PAD.l) / (rect.width - PAD.l - PAD.r);
    seek(Math.max(0, Math.min(1, u)) * (t.frames - 1));
  };
  const onDown = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    toFrame(e);
  };
  const onMove = (e: PointerEvent) => { if (canvas.hasPointerCapture(e.pointerId)) toFrame(e); };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);

  return {
    draw,
    setNote(next) {
      note = next;
    },
    dispose() {
      pc.dispose();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
    },
  };
}

/** 三条曲线都归一到 [0,1]：Q 本身即比例；二级结构含量 = 已就位的天然 H/E 残基占比；紧凑度 = Rg 反向归一 */
function buildCurves(t: Trajectory): Curve[] {
  const ordered = t.nativeSs.map((s, i) => (s === 'C' ? -1 : i)).filter((i) => i >= 0);
  const ss = Float32Array.from({ length: t.frames }, (_, k) => {
    const sum = ordered.reduce((a, i) => a + t.series.helix[k * t.n + i] + t.series.strand[k * t.n + i], 0);
    return sum / Math.max(1, ordered.length);
  });
  const rgMin = Math.min(...t.series.rg);
  const rgMax = Math.max(...t.series.rg);
  const compact = t.series.rg.map((rg) => (rgMax - rg) / (rgMax - rgMin || 1));
  return [
    { label: '天然接触', color: THEME.accent, values: t.series.q },
    { label: '二级结构', color: css(SS_COLORS.H), values: ss },
    { label: '紧凑度', color: css(SS_COLORS.E), values: compact },
  ];
}

function legend(ctx: CanvasRenderingContext2D, curves: Curve[], frame: number): void {
  const k = Math.round(frame);
  ctx.textAlign = 'left';
  ctx.font = THEME.font;
  let x = PAD.l;
  for (const c of curves) {
    ctx.fillStyle = c.color;
    ctx.fillRect(x, 9, 10, 3);
    ctx.fillStyle = THEME.text;
    const text = `${c.label} ${c.values[k].toFixed(2)}`;
    ctx.fillText(text, x + 14, 14);
    x += ctx.measureText(text).width + 28;
  }
}

function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
