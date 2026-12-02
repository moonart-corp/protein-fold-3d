/**
 * [INPUT]: 无（文案、六句问题的落点、阶段结论的算法；折叠温度与 pipeline/proteins.ts 对齐）
 * [OUTPUT]: 对外提供 BOUNDARY、INTRO、LESSONS、QUESTIONS、NOT_ANSWERED、MODEL_FIXED、lessonFor、questionFor、questionById、labQuestion、heatExpectation、phaseClaims、modelFacts
 * [POS]: 给学生看的那一层字。播放器的符号、阶段、蛋白选择、问题入口和「这页不回答什么」都从这里取，不散落在 DOM 字符串里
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
  /** 画面上的一句蛋白简介。不从 .pfold 读，避免旧文件里的「微秒」漏回屏幕 */
  blurb: string;
  foldT: number;
}

/** 选择框里写明该看的结论。foldT 是片子降温后的折叠温度，也是「自己加热」的起点。 */
export const LESSONS: Record<string, Lesson> = {
  'trp-cage': {
    key: 'trp-cage',
    option: 'Trp-cage · 看下坡',
    watch: '看下坡：自由能面是斜的，几乎没有能垒。白点一路往右下，不用翻过一座山。',
    blurb: '20 个残基。自由能面是斜的，几乎没有能垒。',
    foldT: 0.45,
  },
  'villin-hp35': {
    key: 'villin-hp35',
    option: 'HP35 · 看螺旋先撑开再堆积',
    watch: '看螺旋先撑开：三条曲线里二级结构先起来，链后压紧。',
    blurb: '35 个残基、三段螺旋。看二级结构先起来，再堆积压紧。',
    foldT: 0.5,
  },
  'protein-g-b1': {
    key: 'protein-g-b1',
    option: 'Protein G B1 · 看双谷',
    watch: '看双谷：自由能面有两个谷，中间隔着能垒。白点要跨过那道坎，才是两态折叠。',
    blurb: '56 个残基。自由能面有两个谷，中间隔着能垒。',
    foldT: 0.7,
  },
};

export function lessonFor(key: string): Lesson {
  return LESSONS[key] ?? {
    key,
    option: key,
    watch: '看白点往右下走：右下角是折好的终点。',
    blurb: '看白点从左上往右下走。右下角是折好的终点。',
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

/** 点「自己加热」之前就写在按钮旁边。长链不要让人等它在几秒内折回去。 */
export function heatExpectation(n: number): string {
  if (n > 40) return `这条 ${n} 残基的链：散开看得到，几秒内折不回去。两态看右边自由能面，不要等滑块演完。`;
  return '这条链短：往右升温会散开，拉回来等得及看它往回走。';
}

export type SceneColor = 'ss' | 'hydrophobic' | 'nativeness' | 'rainbow';

export interface SceneQuestion {
  id: string;
  ask: string;
  lead: string;
  protein: string;
  phase: string;
  color: SceneColor;
  ghost: boolean;
  beads: boolean;
  compare: boolean;
  lab: boolean;
  /** 换到另一条蛋白时仍算同一问，例如两态对照下坡 */
  follow?: { protein: string; lead: string };
}

/** 门口的六句。深链接 ?q= 落在这条的蛋白和阶段上；地址栏再把当时的帧写回去。 */
export const QUESTIONS: SceneQuestion[] = [
  {
    id: 'levinthal',
    ask: '链为什么不用把形状试遍？',
    lead: '看左下：次数在涨，平均几乎对不上。这不是穷举构象空间。',
    protein: 'trp-cage',
    phase: '高温展开态',
    color: 'ss',
    ghost: false,
    beads: false,
    compare: true,
    lab: false,
  },
  {
    id: 'funnel',
    ask: '能量漏斗长什么样？',
    lead: '看右边自由能面。白点从左上往右下，右下是折好的终点。',
    protein: 'trp-cage',
    phase: '骤然降温',
    color: 'ss',
    ghost: true,
    beads: false,
    compare: false,
    lab: false,
  },
  {
    id: 'two-state',
    ask: '两态折叠和「下坡就折」差在哪？',
    lead: '这一条是 Protein G：两个谷，中间有能垒。看完换 Trp-cage，对照几乎没有能垒的下坡。',
    protein: 'protein-g-b1',
    phase: '骤然降温',
    color: 'ss',
    ghost: false,
    beads: false,
    compare: false,
    lab: false,
    follow: {
      protein: 'trp-cage',
      lead: '这是 Trp-cage：自由能面几乎没有能垒，白点一路下坡。对照刚才 Protein G 中间那道坎。',
    },
  },
  {
    id: 'order',
    ask: '螺旋先形成，还是链先缩成一团？',
    lead: '看中间三条曲线谁先抬头。这一条是 HP35。',
    protein: 'villin-hp35',
    phase: '二级结构成形',
    color: 'ss',
    ghost: false,
    beads: false,
    compare: false,
    lab: false,
  },
  {
    id: 'core',
    ask: '疏水核心怎么埋进去？',
    lead: '着色是残基种类，珠子是残基。力场不区分疏水亲水，只奖励天然接触。',
    protein: 'trp-cage',
    phase: '抵达天然态',
    color: 'hydrophobic',
    ghost: true,
    beads: true,
    compare: false,
    lab: false,
  },
  {
    id: 'heat',
    ask: '把温度拧高，链会怎样？',
    lead: '这条链短。往右升温看它散开，再拉回来看它折不折得回去。',
    protein: 'trp-cage',
    phase: '抵达天然态',
    color: 'ss',
    ghost: false,
    beads: false,
    compare: false,
    lab: true,
  },
];

export function questionById(id: string | null): SceneQuestion | undefined {
  if (!id) return undefined;
  return QUESTIONS.find((q) => q.id === id);
}

/** 点开「这页不回答」看到的四行。边界条上的那句不够挡住下一问。 */
export const NOT_ANSWERED = [
  '某条真实折叠路径。这里是理想漏斗上的一条教学轨迹。',
  'AlphaFold、未知结构、突变还折不折。Gō 模型只奖励已经写进天然结构的接触，不能预测结构。',
  '分子伴侣、淀粉样、朊病毒。模型里没有错误折叠的陷阱，也没有细胞里的帮手。',
  '微秒、千卡每摩尔、圆二色或 φ 值。时间是 τ，能量是 ε。',
];

export const MODEL_FIXED = [
  'Clementi、Onuchic 等，2000：Cα 结构基 Gō 模型。每个残基一颗珠子，能量只奖励天然接触。',
  '长度是 Å，能量是 ε，温度是 ε/kB，时间是 τ。τ 不是微秒，ε 不是千卡每摩尔。',
  '没有溶剂、侧链化学、氢键清单。二级结构要天然标签、局部二面角、至少一个天然接触三者同时满足，不能拿来当 DSSP。',
  '疏水着色是残基种类，不是力。Gō 模型不区分疏水与亲水。',
  '自由能面是在折叠温度附近平衡采样得到的，F(Q, Rg) = −kT ln P。片子本身在更低的温度下走。',
];

export function modelFacts(input: { name: string; pdb: string; n: number; foldT: number; landscapeT: number }): string {
  return `${input.name} · PDB ${input.pdb} · ${input.n} 个残基。片子降温后 T = ${input.foldT} ε/kB，自由能面采样温度 ${input.landscapeT} ε/kB。`;
}

export interface ClaimPhase {
  title: string;
  start: number;
}

export interface ClaimSeries {
  phases: ClaimPhase[];
  q: ArrayLike<number>;
  rg: ArrayLike<number>;
}

const CN_TENTH = ['', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'];

/** 可引用的句子用「两成」，不用「2成」。零头说成不到一成。 */
const tenths = (x: number) => {
  const n = Math.max(0, Math.min(10, Math.round(x * 10)));
  return n === 0 ? '不到一成' : `${CN_TENTH[n]}成`;
};

function phaseStart(phases: ClaimPhase[], title: string): number {
  return phases.find((p) => p.title === title)?.start ?? 0;
}

function firstHit(xs: ArrayLike<number>, from: number, pred: (v: number) => boolean): number {
  const end = xs.length - 1;
  const start = Math.min(end, Math.max(0, from));
  for (let i = start; i <= end; i++) if (pred(xs[i])) return i;
  return end;
}

/** 阶段底下那句可引用的结论。顺序和谁先抬头都从这条轨迹的阶段帧、Q、Rg 来，不写死。 */
export function phaseClaims(series: ClaimSeries): Record<string, string> {
  const { phases, q, rg } = series;
  if (q.length === 0) return {};
  const last = q.length - 1;
  const hot = Math.min(last, phaseStart(phases, '高温展开态'));
  const quench = Math.min(last, phaseStart(phases, '骤然降温'));
  const folded = Math.min(last, phaseStart(phases, '抵达天然态'));
  const ssAt = phaseStart(phases, '二级结构成形');
  const compactAt = phaseStart(phases, '整体压紧');
  const loose = rg[hot] > rg[last] * 1.2;
  return {
    高温展开态: `这一段天然接触对上了${tenths(q[hot])}。${loose ? '链还是散的。' : ''}瞎试不奖励天然接触，平均也对不上。这不是构象空间的穷举。`,
    骤然降温: quenchClaim(q, rg, quench),
    整体压紧: compactClaim(ssAt, compactAt),
    二级结构成形: ssClaim(ssAt, compactAt),
    抵达天然态: `白点在右下角。抵达时天然接触对上了${tenths(q[folded])}，这一格是折好的终点。`,
  };
}

/** 降温后，谁先走完总变化的三成。差两帧以内算一起变。 */
function quenchClaim(q: ArrayLike<number>, rg: ArrayLike<number>, from: number): string {
  const end = q.length - 1;
  const qSpan = q[end] - q[from];
  const rgSpan = rg[from] - rg[end];
  if (qSpan < 0.05 && rgSpan < 0.5) return '降温之后，天然接触和链的松紧都几乎没动。';
  const qAt = firstHit(q, from, (v) => v >= q[from] + 0.3 * qSpan);
  const rgAt = firstHit(rg, from, (v) => v <= rg[from] - 0.3 * Math.max(0, rgSpan));
  if (Math.abs(qAt - rgAt) <= 2) return '降温之后，天然接触和链的紧凑度一起变。';
  return qAt < rgAt
    ? '降温之后，天然接触先于链的压紧抬头。'
    : '降温之后，链先变紧，天然接触后跟上。';
}

function compactClaim(ssAt: number, compactAt: number): string {
  if (ssAt === compactAt) return '链压紧和二级结构成形落在同一段。';
  return ssAt < compactAt
    ? '链缩成一团时，二级结构已经起来了。'
    : '链先缩成一团，二级结构这时还没起来。';
}

function ssClaim(ssAt: number, compactAt: number): string {
  if (ssAt === compactAt) return '螺旋和折叠片起来时，链也在这一段压紧。';
  return ssAt < compactAt
    ? '螺旋和折叠片起来时，链还没有压紧。'
    : '螺旋和折叠片起来时，链已经压紧。';
}
