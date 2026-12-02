/**
 * [INPUT]: 依赖 lesson 的 QUESTIONS
 * [OUTPUT]: 对外提供 createDoor()、Door 类型
 * [POS]: ui 的门口。六句是可复制的 ?q= 链接；左键在页内打开。投屏和深链接不经过这里
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { QUESTIONS } from '../lesson.ts';

export interface Door {
  isOpen(): boolean;
  open(): void;
  close(): void;
}

const $ = (id: string) => document.getElementById(id)!;

export function createDoor(handlers: {
  onQuestion: (id: string) => void;
  onIntro: () => void;
  onSkip: () => void;
}): Door {
  const root = $('door');
  let open = false;
  $('door-list').innerHTML = QUESTIONS.map((q) =>
    `<a class="q" href="?q=${q.id}" data-q="${q.id}"><b>${q.ask}</b><span>${q.lead}</span></a>`,
  ).join('');

  const api: Door = {
    isOpen: () => open,
    open() {
      open = true;
      root.hidden = false;
    },
    close() {
      open = false;
      root.hidden = true;
    },
  };

  $('door-list').addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-q]')?.dataset.q;
    if (!id) return;
    e.preventDefault();
    handlers.onQuestion(id);
  });
  $('door-intro').addEventListener('click', handlers.onIntro);
  $('door-skip').addEventListener('click', handlers.onSkip);
  return api;
}
