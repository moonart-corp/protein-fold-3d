/**
 * [INPUT]: 依赖 ./canvas 的 createPanelCanvas / THEME，依赖 core 的 Trajectory
 * [OUTPUT]: 对外提供 createLandscapePanel()
 * [POS]: panels 的自由能面：F(Q, Rg) 热图 + 本条轨迹走过的路径 + 当前位置，讲「能量漏斗」的主图
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { createPanelCanvas, THEME, type Panel } from './canvas.ts';
import type { Trajectory } from '../core/trajectory.ts';

const PAD = { l: 40, r: 12, t: 22, b: 30 };

export function createLandscapePanel(canvas: HTMLCanvasElement, t: Trajectory): Panel {
  const L = t.header.landscape;
  const [, , qBins] = L.q;
  const [rgMin, rgMax, rgBins] = L.rg;
  const heat = renderHeat(L.free, qBins, rgBins);
  let last = 0;
  const pc = createPanelCanvas(canvas, () => draw(last));

  /* Q 向右、Rg 向上：天然态在右下角，漏斗从左上滑向右下 */
  const sx = (q: number) => PAD.l + q * (pc.width() - PAD.l - PAD.r);
  const sy = (rg: number) => pc.height() - PAD.b - ((rg - rgMin) / (rgMax - rgMin)) * (pc.height() - PAD.t - PAD.b);

  function draw(frame: number): void {
    last = frame;
    const { ctx } = pc;
    const [w, h] = [pc.width(), pc.height()];
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(heat, PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    axes(ctx, w, h, rgMin, rgMax, L.temperature);

    const k = Math.round(frame);
    const clampRg = (v: number) => Math.min(rgMax, Math.max(rgMin, v));
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD.l - 9, PAD.t - 9, w - PAD.l - PAD.r + 18, h - PAD.t - PAD.b + 18);
    ctx.clip();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    for (let i = 0; i <= k; i++) ctx.lineTo(sx(t.series.q[i]), sy(clampRg(t.series.rg[i])));
    ctx.stroke();

    const [x, y] = [sx(t.series.q[k]), sy(clampRg(t.series.rg[k]))];
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = THEME.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  return { draw, dispose: pc.dispose };
}

/** 自由能 → 颜色：谷底深蓝、能垒浅黄，超过 FMAX 视为同一高度；未采样处透明 */
function renderHeat(free: (number | null)[], qBins: number, rgBins: number): HTMLCanvasElement {
  const FMAX = Math.max(1, Math.min(8, Math.max(...free.map((f) => f ?? 0))));
  const c = document.createElement('canvas');
  c.width = qBins;
  c.height = rgBins;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(qBins, rgBins);
  free.forEach((f, idx) => {
    const i = idx % qBins;
    const j = Math.floor(idx / qBins);
    const o = 4 * ((rgBins - 1 - j) * qBins + i);
    const [r, g, b] = f === null ? [0, 0, 0] : ramp(Math.min(1, f / FMAX));
    img.data.set([r, g, b, f === null ? 0 : 235], o);
  });
  ctx.putImageData(img, 0, 0);
  return c;
}

const STOPS: [number, number, number][] = [[18, 40, 110], [36, 110, 170], [70, 170, 170], [190, 210, 140], [250, 235, 190]];

function ramp(u: number): [number, number, number] {
  const x = u * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(x));
  const f = x - i;
  return [0, 1, 2].map((d) => STOPS[i][d] + (STOPS[i + 1][d] - STOPS[i][d]) * f) as [number, number, number];
}

function axes(ctx: CanvasRenderingContext2D, w: number, h: number, rgMin: number, rgMax: number, T: number): void {
  ctx.font = THEME.font;
  ctx.fillStyle = THEME.dim;
  ctx.textAlign = 'center';
  ctx.fillText('Q（天然接触比例）→', (PAD.l + w - PAD.r) / 2, h - 8);
  ctx.fillText('0', PAD.l, h - PAD.b + 14);
  ctx.fillText('1', w - PAD.r, h - PAD.b + 14);
  ctx.textAlign = 'right';
  ctx.fillText(`${rgMax}`, PAD.l - 6, PAD.t + 10);
  ctx.fillText(`${rgMin}`, PAD.l - 6, h - PAD.b);
  ctx.save();
  ctx.translate(12, (PAD.t + h - PAD.b) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('Rg / Å', 0, 0);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = THEME.text;
  ctx.fillText(`自由能面 F(Q, Rg)，T = ${T}`, PAD.l, 14);
}
