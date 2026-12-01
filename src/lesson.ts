/**
 * [INPUT]: 无（文案与三条蛋白的讲解结论；折叠温度与 pipeline/proteins.ts 对齐）
 * [OUTPUT]: 对外提供 BOUNDARY、INTRO、LESSONS、lessonFor、questionFor、labQuestion
 * [POS]: 给学生看的那一层字。播放器的符号、阶段、蛋白选择都从这里取人话，不散落在 DOM 字符串里
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export const BOUNDARY = '教学用理想漏斗，不是实验测到的路径。τ 不是微秒。';

/** 进门三句。先把三个数说成人话，符号等这三句走完再出现。每句约 10 秒。 */
export const INTRO: { focus: string; text: string }[] = [
  {
    focus: 'plain-metrics',
    text: '天然接触：书上那张结构里该挨在一起的残基，现在对上了多少。全对上就是折好了，几乎没对上，链还是散的。',
  },
  {
    focus: 'chart',
    text: '链有多散：摊开的时候大，缩成一团的时候小。中间那三条曲线，一条是天然接触，一条是二级结构，一条是紧凑度。',
  },
  {
    focus: 'landscape',
    text: '右边这张图，右下角是折好的终点。白点会从左上往右下走。那是沿着漏斗下去，不是把所有形状试一遍。',
  },
];

const PHASE_QUESTIONS: Record<string, string> = {
  高温展开态: '天然接触还很少。链是已经在缩，还是在乱撞？旁边瞎试了那么多次，对上的比例几乎不动。',
  骤然降温: '降温之后，先变的是天然接触，还是链的紧凑度？看三条曲线谁先抬头。',
  整体压紧: '链缩成一团的时候，二级结构已经起来了吗？还是先缩、后才成形？',
  二级结构成形: '螺旋和折叠片起来的时候，链已经压紧了吗？谁在前面？',
  抵达天然态: '白点停在右下角了吗？那一格才是折好的终点。',
};

export interface Lesson {
  key: string;
  option: string;
  watch: string;
  foldT: number;
}

/** 选择框里写明该看的结论。foldT 是片子降温后的折叠温度，也是「自己加热」的起点。 */
export const LESSONS: Record<string, Lesson> = {
  'trp-cage': {
    key: 'trp-cage',
    option: 'Trp-cage · 看下坡',
    watch: '看下坡：自由能面是斜的，几乎没有能垒。白点一路往右下，不用翻过一座山。',
    foldT: 0.45,
  },
  'villin-hp35': {
    key: 'villin-hp35',
    option: 'HP35 · 看螺旋先撑开再堆积',
    watch: '看螺旋先撑开：三条曲线里二级结构先起来，链后压紧。',
    foldT: 0.5,
  },
  'protein-g-b1': {
    key: 'protein-g-b1',
    option: 'Protein G B1 · 看双谷',
    watch: '看双谷：自由能面有两个谷，中间隔着能垒。白点要跨过那道坎，才是两态折叠。',
    foldT: 0.7,
  },
};

export function lessonFor(key: string): Lesson {
  return LESSONS[key] ?? {
    key,
    option: key,
    watch: '看白点往右下走：右下角是折好的终点。',
    foldT: 0.5,
  };
}

export function questionFor(title: string): string {
  return PHASE_QUESTIONS[title] ?? '这一段里，白点在往右下走，还是停在半路？';
}

/** 温度滑块旁边要回答的问题。n 是残基数：短链折回去等得及看，长链散开快、折回去慢。 */
export function labQuestion(T: number, foldT: number, n: number): string {
  const pace = n > 40 ? '这条链比较长：散开快，折回去慢。' : '这条链短：散开快，折回去你等得及看。';
  if (T > foldT + 0.4) return `现在偏热。链在散开吗？天然接触在往下掉吗？${pace}`;
  if (T < foldT - 0.05) return `现在偏冷。白点往右下走了吗？${pace}`;
  return `往右加热看它散开，再拉回来看它折不折得回去。${pace}`;
}
