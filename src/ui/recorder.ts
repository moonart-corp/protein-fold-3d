/**
 * [INPUT]: 依赖浏览器 MediaRecorder / canvas.captureStream
 * [OUTPUT]: 对外提供 createRecorder()、Recorder 类型
 * [POS]: ui 的录屏器：每帧把 3D 画面 + 浮层文字合成到离屏画布，录成 webm 直接下载，供 PPT / 课件使用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export interface Recorder {
  readonly recording: boolean;
  start(source: HTMLCanvasElement, filename: string): void;
  stop(): void;
  /** 每次渲染后调用：recording 时把 source 与浮层画进录制画布 */
  capture(overlay: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): void;
}

const MIME = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

export function createRecorder(): Recorder {
  let media: MediaRecorder | null = null;
  let source: HTMLCanvasElement | null = null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  return {
    get recording() {
      return media !== null;
    },
    start(src, filename) {
      source = src;
      canvas.width = src.width - (src.width % 2);
      canvas.height = src.height - (src.height % 2);
      const chunks: Blob[] = [];
      const mimeType = MIME.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
      media = new MediaRecorder(canvas.captureStream(30), { mimeType, videoBitsPerSecond: 12_000_000 });
      media.ondataavailable = (e) => chunks.push(e.data);
      media.onstop = () => download(new Blob(chunks, { type: 'video/webm' }), filename);
      media.start(250);
    },
    stop() {
      media?.stop();
      media = null;
    },
    capture(overlay) {
      if (!media || !source) return;
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      overlay(ctx, canvas.width, canvas.height);
    },
  };
}

function download(blob: Blob, filename: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
