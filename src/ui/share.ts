/**
 * [INPUT]: 依赖 lesson 的 SceneQuestion（问题只填地址栏没写的那些项）
 * [OUTPUT]: 对外提供 resolveScene()、shareSearch()、writeShare()、SceneRequest 类型
 * [POS]: ui 的地址栏。深链接读一次，之后每换一帧把蛋白、帧、着色和问题写回，方便把「这一帧」转发出去
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { SceneQuestion } from '../lesson.ts';

export interface SceneRequest {
  protein: string | null;
  frame: number | null;
  color: string | null;
  ghost: boolean | null;
  beads: boolean | null;
  compare: boolean | null;
  lab: boolean | null;
}

export interface ResolvedScene {
  protein: string;
  frame: number | null;
  phase: string | null;
  color: string;
  ghost: boolean;
  beads: boolean;
  compare: boolean;
  lab: boolean;
}

/** 地址栏里写了的项优先。没写帧时才落到问题指定的阶段。 */
export function resolveScene(query: SceneRequest, question: SceneQuestion | undefined, fallbackProtein: string): ResolvedScene {
  return {
    protein: query.protein ?? question?.protein ?? fallbackProtein,
    frame: query.frame,
    phase: query.frame == null ? question?.phase ?? null : null,
    color: query.color ?? question?.color ?? 'ss',
    ghost: query.ghost ?? question?.ghost ?? false,
    beads: query.beads ?? question?.beads ?? false,
    compare: query.compare ?? question?.compare ?? true,
    lab: query.lab ?? (question?.lab === true && query.frame == null),
  };
}

export interface ShareState {
  q: string | null;
  protein: string;
  frame: number;
  color: string;
  ghost: boolean;
  beads: boolean;
  compare: boolean;
  lab: boolean;
}

/** 可转发的查询串。intro=0：打开的人直接停在这一帧，不再看门口。 */
export function shareSearch(s: ShareState): string {
  const p = new URLSearchParams();
  if (s.q) p.set('q', s.q);
  p.set('protein', s.protein);
  p.set('frame', String(Math.round(s.frame)));
  p.set('color', s.color);
  p.set('ghost', s.ghost ? '1' : '0');
  p.set('beads', s.beads ? '1' : '0');
  p.set('compare', s.compare ? '1' : '0');
  p.set('intro', '0');
  if (s.lab) p.set('lab', '1');
  return p.toString();
}

export function writeShare(s: ShareState): void {
  const next = `${location.pathname}?${shareSearch(s)}`;
  if (`${location.pathname}${location.search}` === next) return;
  history.replaceState(null, '', next);
}
