/**
 * [INPUT]: 依赖 sim 的 createSearch / GoModel
 * [OUTPUT]: 对外提供 createCompare()、Compare 类型
 * [POS]: ui 的瞎试对照卡。计数和一条随机折线，跟漏斗上的天然接触并排
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { GoModel } from '../sim/go-model.ts';
import { createSearch, type Search } from '../sim/search.ts';

export interface Compare {
  setEnabled(on: boolean): void;
  enabled(): boolean;
  reset(model: GoModel): void;
  /** visible 为假时停表（进门、自己加热）。funnelQ 是片子或实时链当前的天然接触 */
  tick(funnelQ: number, visible: boolean): void;
}

const BATCH = 24;
const $ = (id: string) => document.getElementById(id)!;

export function createCompare(): Compare {
  const card = $('compare-card');
  const canvas = $('compare-canvas') as HTMLCanvasElement;
  const stats = $('compare-stats');
  const ctx = canvas.getContext('2d')!;
  let search: Search | null = null;
  let on = true;

  const paint = (x: Float64Array) => {
    const n = x.length / 3;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      minX = Math.min(minX, x[3 * i]);
      maxX = Math.max(maxX, x[3 * i]);
      minY = Math.min(minY, x[3 * i + 1]);
      maxY = Math.max(maxY, x[3 * i + 1]);
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#f0a070';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const pad = 6;
    const sx = (v: number) => pad + ((v - minX) / (maxX - minX || 1)) * (canvas.width - pad * 2);
    const sy = (v: number) => pad + ((v - minY) / (maxY - minY || 1)) * (canvas.height - pad * 2);
    for (let i = 0; i < n; i++) {
      const px = sx(x[3 * i]);
      const py = sy(x[3 * i + 1]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  };

  return {
    setEnabled(v) {
      on = v;
    },
    enabled: () => on,
    reset(model) {
      search = createSearch(model, 2026);
    },
    tick(funnelQ, visible) {
      const show = visible && on && search !== null;
      card.hidden = !show;
      if (!show || !search) return;
      search.tick(BATCH);
      const s = search.state();
      paint(s.latest);
      const pct = (q: number) => `${Math.round(q * 100)}%`;
      stats.textContent = `这一次对上 ${pct(s.latestQ)}。试了 ${s.trials.toLocaleString('zh-CN')} 次，平均 ${pct(s.meanQ)}。漏斗这条 ${pct(funnelQ)}。`;
    },
  };
}
