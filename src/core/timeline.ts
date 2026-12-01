/**
 * [INPUT]: 无
 * [OUTPUT]: 对外提供 createTimeline()、Timeline 类型
 * [POS]: core 的唯一可变状态——「当前处于第几帧」。3D、图表、字幕只订阅它，不反写；
 *        帧号是浮点数，小数部分交给 sample 做帧间插值
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export interface TimelineState {
  frame: number;      // [0, frames-1]，浮点
  playing: boolean;
  speed: number;      // 倍速
}

export interface Timeline {
  readonly frames: number;
  state(): TimelineState;
  seek(frame: number): void;
  play(): void;
  pause(): void;
  toggle(): void;
  setSpeed(speed: number): void;
  tick(seconds: number): void;
  subscribe(fn: (s: TimelineState) => void): () => void;
}

/** 1 倍速下每秒推进的帧数 */
export const BASE_FPS = 30;

export function createTimeline(frames: number): Timeline {
  let s: TimelineState = { frame: 0, playing: false, speed: 1 };
  const listeners = new Set<(s: TimelineState) => void>();
  const last = Math.max(0, frames - 1);

  const commit = (patch: Partial<TimelineState>) => {
    s = { ...s, ...patch };
    s.frame = Math.min(last, Math.max(0, s.frame));
    listeners.forEach((fn) => fn(s));
  };

  const play = () => commit({ playing: true, frame: s.frame >= last ? 0 : s.frame });
  const pause = () => commit({ playing: false });

  return {
    frames,
    state: () => s,
    seek: (frame) => commit({ frame }),
    play,
    pause,
    toggle: () => (s.playing ? pause() : play()),
    setSpeed: (speed) => commit({ speed }),
    tick(seconds) {
      if (!s.playing) return;
      const frame = s.frame + seconds * BASE_FPS * s.speed;
      commit({ frame, playing: frame < last });
    },
    subscribe(fn) {
      listeners.add(fn);
      fn(s);
      return () => listeners.delete(fn);
    },
  };
}
