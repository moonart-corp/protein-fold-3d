/**
 * [INPUT]: 无
 * [OUTPUT]: 对外提供 PROTEINS 清单与 ProteinSpec 类型
 * [POS]: pipeline 的唯一配置源，fetch-pdb 与 build-trajectory 都从这里读；新增教学蛋白只改这一处
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export interface ProteinSpec {
  key: string;              // 输出文件名 public/data/<key>.pfold
  pdb: string;              // RCSB 编号
  name: string;             // 界面显示名
  blurb: string;            // 写入 .pfold 备档；画面上的简介以 src/lesson.ts 为准，避免旧文件里的说法漏回屏幕
  seed: number;             // 起始种子；未在帧数上限内折叠则顺延下一个，结果仍确定
  foldTemperature: number;  // 降温后的折叠温度（约化单位，低于 Tf）
  stepsPerFrame: number;    // 每帧间隔的积分步数
  landscape: { temperature: number; steps: number };  // 自由能面的平衡采样（取 Tf 附近）
}

export const PROTEINS: ProteinSpec[] = [
  {
    key: 'trp-cage',
    pdb: '1L2Y',
    name: 'Trp-cage 色氨酸笼',
    blurb: '20 个残基：一段 α 螺旋把色氨酸裹进疏水核心，最小的“会折叠”的蛋白之一',
    seed: 7,
    foldTemperature: 0.45,
    stepsPerFrame: 150,
    landscape: { temperature: 0.85, steps: 4_000_000 },
  },
  {
    key: 'villin-hp35',
    pdb: '1YRF',
    name: 'Villin HP35 绒毛蛋白头部',
    blurb: '35 个残基、三段螺旋。看二级结构先起来，再堆积压紧。时间单位是 τ，不是微秒',
    seed: 11,
    foldTemperature: 0.5,
    stepsPerFrame: 250,
    landscape: { temperature: 0.92, steps: 6_000_000 },
  },
  {
    key: 'protein-g-b1',
    pdb: '1PGA',
    name: 'Protein G B1 结构域',
    blurb: '56 个残基、四股 β 折叠片 + 一段螺旋：α/β 混合，各部分折叠有先后',
    seed: 3,
    foldTemperature: 0.7,
    stepsPerFrame: 500,
    landscape: { temperature: 1.0, steps: 12_000_000 },
  },
];
