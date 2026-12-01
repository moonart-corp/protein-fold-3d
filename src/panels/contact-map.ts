/**
 * [INPUT]: 依赖 ./canvas 的 createPanelCanvas / THEME，依赖 core 的 Trajectory / Sample，依赖 sim 的 contactFormed，依赖 render/palette
 * [OUTPUT]: 对外提供 createContactMapPanel()
 * [POS]: panels 的接触图：残基 i × j 网格，天然接触逐个点亮；对角线旁附天然二级结构色条
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { createPanelCanvas, THEME } from './canvas.ts';
import type { Trajectory } from '../core/trajectory.ts';
import type { Sample } from '../core/sample.ts';
import { contactFormed } from '../sim/observables.ts';
import { SS_COLORS, css } from '../render/palette.ts';

const PAD = { l: 26, t: 22, bar: 5 };

export interface ContactMapPanel {
  draw(sample: Sample): void;
  dispose(): void;
}

/** 接触图依赖插值后的坐标而非帧号，所以签名与其它面板不同：直接吃 Sample */
export function createContactMapPanel(canvas: HTMLCanvasElement, t: Trajectory): ContactMapPanel {
  let last: Sample | null = null;
  const pc = createPanelCanvas(canvas, () => last && draw(last));
  const m = t.model;
  const pairs = m.contact0.length;

  function draw(sample: Sample): void {
    last = sample;
    const { ctx } = pc;
    const [w, h] = [pc.width(), pc.height()];
    const size = Math.min(w - PAD.l - 8, h - PAD.t - 8);
    const cell = size / t.n;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(PAD.l, PAD.t, size, size);
    t.nativeSs.forEach((s, i) => {
      ctx.fillStyle = css(SS_COLORS[s], s === 'C' ? 0.25 : 0.9);
      ctx.fillRect(PAD.l + i * cell, PAD.t - PAD.bar - 2, cell + 0.3, PAD.bar);
      ctx.fillRect(PAD.l - PAD.bar - 2, PAD.t + i * cell, PAD.bar, cell + 0.3);
    });

    let formed = 0;
    for (let k = 0; k < pairs; k++) {
      const on = contactFormed(m, sample.positions, k);
      formed += on ? 1 : 0;
      ctx.fillStyle = on ? THEME.accent : 'rgba(255,255,255,0.13)';
      const [i, j] = [m.contacts[2 * k], m.contacts[2 * k + 1]];
      ctx.fillRect(PAD.l + j * cell, PAD.t + i * cell, cell - 0.5, cell - 0.5);
      ctx.fillRect(PAD.l + i * cell, PAD.t + j * cell, cell - 0.5, cell - 0.5);
    }

    ctx.font = THEME.font;
    ctx.fillStyle = THEME.text;
    ctx.textAlign = 'left';
    ctx.fillText(`天然接触图  ${formed} / ${pairs} 已形成`, PAD.l, 12);
    ctx.fillStyle = THEME.dim;
    ctx.fillText('N', 4, PAD.t + 10);
    ctx.fillText('C', 4, PAD.t + size);
  }

  return { draw, dispose: pc.dispose };
}
