/**
 * [INPUT]: 依赖 lesson 的 INTRO
 * [OUTPUT]: 对外提供 createIntro()、Intro 类型
 * [POS]: ui 的进门三句。播放之前用大字把三个数说完，大约 30 秒；跳过留给投屏
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { INTRO } from '../lesson.ts';

export interface Intro {
  isOpen(): boolean;
  next(): void;
  /** 关掉卡片，不触发 onDone。给「自己加热」这类中途进入用 */
  dismiss(): void;
}

const BEAT_MS = 10_000;
const $ = (id: string) => document.getElementById(id)!;

export function createIntro(onDone: () => void): Intro {
  const root = $('intro');
  const text = $('intro-text');
  const step = $('intro-step');
  let index = 0;
  let open = false;
  let timer = 0;

  const highlight = (id: string) => {
    document.querySelectorAll('.is-focus').forEach((el) => el.classList.remove('is-focus'));
    document.getElementById(id)?.classList.add('is-focus');
  };

  const show = () => {
    const beat = INTRO[index];
    text.textContent = beat.text;
    step.textContent = `${index + 1} / ${INTRO.length}`;
    highlight(beat.focus);
    $('intro-next').textContent = index === INTRO.length - 1 ? '看懂了，开始' : '下一句';
  };

  const close = (done: boolean) => {
    if (!open) return;
    open = false;
    window.clearInterval(timer);
    root.hidden = true;
    document.querySelectorAll('.is-focus').forEach((el) => el.classList.remove('is-focus'));
    if (done) onDone();
  };

  const arm = () => {
    window.clearInterval(timer);
    timer = window.setInterval(() => api.next(), BEAT_MS);
  };

  const api: Intro = {
    isOpen: () => open,
    next() {
      if (!open) return;
      if (index >= INTRO.length - 1) close(true);
      else {
        index += 1;
        show();
        arm();
      }
    },
    dismiss: () => close(false),
  };

  $('intro-next').addEventListener('click', () => api.next());
  $('intro-skip').addEventListener('click', () => close(true));

  open = true;
  root.hidden = false;
  show();
  arm();
  return api;
}
