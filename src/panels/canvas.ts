/**
 * [INPUT]: 无（DOM Canvas 2D）
 * [OUTPUT]: 对外提供 createPanelCanvas()、PanelCanvas 类型、Panel 接口、THEME 色板
 * [POS]: panels 的公共底座：高分屏适配、尺寸跟随、坐标轴文字风格，被三个面板共用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export interface Panel {
  draw(frame: number): void;
  dispose(): void;
}

export interface PanelCanvas {
  ctx: CanvasRenderingContext2D;
  width(): number;     // CSS 像素
  height(): number;
  dispose(): void;
}

export const THEME = {
  text: 'rgba(220,228,240,0.85)',
  dim: 'rgba(160,175,195,0.55)',
  grid: 'rgba(255,255,255,0.07)',
  accent: '#2ec4b6',
  hot: 'rgba(240,110,70,0.12)',
  font: '12px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif',
};

/**
 * 画布像素 = CSS 尺寸 × DPR。创建时同步量一次尺寸（不回调，调用方此刻尚未就绪），
 * 之后每次尺寸变化（含 ResizeObserver 的首次通知）调用 onResize 重绘
 */
export function createPanelCanvas(canvas: HTMLCanvasElement, onResize: () => void): PanelCanvas {
  const ctx = canvas.getContext('2d')!;
  let w = 0;
  let h = 0;
  const measure = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const observer = new ResizeObserver(() => {
    measure();
    onResize();
  });
  measure();
  observer.observe(canvas);
  return { ctx, width: () => w, height: () => h, dispose: () => observer.disconnect() };
}
