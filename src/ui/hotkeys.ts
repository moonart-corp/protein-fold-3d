/**
 * [INPUT]: 依赖 ./controls 的 ControlActions
 * [OUTPUT]: 对外提供 bindHotkeys()、HOTKEYS 说明表
 * [POS]: ui 的键盘映射：一张「按键 → 动作」表，课堂翻页笔（← → 空格）开箱即用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { ControlActions } from './controls.ts';

type Binding = [keys: string[], label: string, run: (a: ControlActions, e: KeyboardEvent) => void];

const BINDINGS: Binding[] = [
  [[' ', 'k'], '播放 / 暂停（进门时下一句；加热时暂停积分）', (a) => a.toggle()],
  [['ArrowRight', 'ArrowLeft'], '逐帧（Shift ×10）；加热时升降温度', (a, e) => a.step((e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1))],
  [['Home', 'End'], '回到开头 / 跳到结尾', (a, e) => a.jumpEnd(e.key === 'End' ? 1 : 0)],
  [['[', ']'], '减速 / 加速', (a, e) => a.speed(e.key === ']' ? 1 : -1)],
  [['1', '2', '3', '4', '5', '6', '7', '8', '9'], '跳到第 N 个阶段', (a, e) => a.phase(Number(e.key) - 1)],
  [['c'], '切换着色', (a) => a.cycleColor()],
  [['g'], '天然态幽灵', (a) => a.ghost()],
  [['b'], '残基珠子', (a) => a.beads()],
  [['t'], '自己加热 / 回到片子', (a) => a.lab()],
  [['r'], '开始 / 停止录制', (a) => a.record()],
  [['f'], '全屏', (a) => a.fullscreen()],
  [['?', 'h'], '快捷键说明', (a) => a.help()],
];

export const HOTKEYS = BINDINGS.map(([keys, label]) => ({ keys: keys.map((k) => (k === ' ' ? 'Space' : k)), label }));

export function bindHotkeys(actions: ControlActions): void {
  const table = new Map(BINDINGS.flatMap(([keys, , run]) => keys.map((k) => [k, run] as const)));
  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest('select, input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const run = table.get(e.key.length === 1 ? e.key.toLowerCase() : e.key) ?? table.get(e.key);
    if (!run) return;
    e.preventDefault();
    run(actions, e);
  });
}
