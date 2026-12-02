# protein-fold-3d - 蛋白质折叠 3D 动态教学演示
> L2 | 父级: ../CLAUDE.md
TypeScript (Node 22 原生类型擦除) + Three.js 0.187 + Vite 8 + Canvas 2D + Cα Gō 模型朗之万动力学

<directory>
src/ - 浏览器端与共享物理内核 (5子目录: sim/ 物理, core/ 数据与时间, render/ 3D, panels/ 2D 图表, ui/ 交互；另有 lesson.ts 课堂文案、live.ts 实时温度)
pipeline/ - 离线数据管线：下载 PDB → 模拟折叠 → 平衡采样自由能面 → 写 .pfold
test/ - node:test 单元测试：力场梯度、叠合、编解码、入库数据质量门槛
data/pdb/ - 入库的天然结构 PDB（1L2Y / 1YRF / 1PGA），保证离线可复现
public/data/ - 入库的 .pfold 轨迹与 index.json，前端直接 fetch
</directory>

<config>
package.json - 脚本入口：dev / build / preview / fetch:pdb / build:data / typecheck / test
tsconfig.json - 严格模式 + allowImportingTsExtensions + erasableSyntaxOnly，Node 与 Vite 共用同一份 .ts
vite.config.ts - base './'，dist/ 可拷进任意目录离线播放
index.html - 单页骨架：顶栏 / 边界条（含这页不回答、模型）/ 六问门口 / 进门三句 / 视口浮层 / 瞎试对照 / 右侧三面板 / 播放条、加热预期与温度滑块 / 快捷键卡片
.github/workflows/deploy.yml - 推到 student 时先 typecheck 与测试，再构建 dist/ 发布 GitHub Pages
LICENSE - MIT，开源再分发保留版权声明
</config>

依赖方向（单向，无环）
```
sim  ←  core  ←  render / panels  ←  ui  ←  main.ts
 ↑        ↑
 └── pipeline ──┘
```

架构决策
- 物理只写一份：sim/ 不依赖 DOM，pipeline 在 Node 里跑它生成数据，未来浏览器实时模式直接复用
- .pfold 只存「坐标 + 温度」这一份真相，Q / RMSD / Rg / 能量 / 二级结构在加载时推导；唯一例外是需要平衡采样的自由能面
- 文件头携带天然 Cα + 天然接触表，浏览器用 goModelFromNative 原样重建力场，两端观测量永不失配
- Timeline 是片子的唯一播放头。自己加热时朗之万系统接过坐标，白点改画实时的 (Q, Rg)；回到片子即交还
- 给学生的句子集中在 lesson.ts：边界、六句问题、进门三句、阶段问题、从数据来的结论、不回答的范围、模型卡片。符号在三句之后才出现。画面简介也从这里读，不从 .pfold 里的旧句子读
- 卡通模型 = 椭圆截面带子，宽厚由二级结构权重线性混合；箭头 = 折叠片权重的下降沿，无类型分支
- 讲解阶段由同一套规则从观测量中自动检测并按时间排序，「先塌缩还是先成螺旋」由数据回答

开发规范
- 改动后执行 npm run typecheck && npm test，二者全部通过才算完成
- 力场改动必须保持「解析力 = 数值梯度」测试通过
- 改 pipeline 参数后重跑 npm run build:data 并提交新的 public/data
- 每个 .ts 文件带 L3 头部契约；每个目录带 L2 CLAUDE.md

变更日志
- 0.3.0 值得转发的一页：六句问题当门口（可复制的 ?q= 链接）、公开地址写在 README 第一行、地址栏跟着帧走、阶段底下写数据结论、模型卡片和「这页不回答」、加热前写明等不等得及、窄屏留下说明
- 0.2.0 学生能自己看：常驻模型边界、进门三句、阶段问题、瞎试对照、选择框写明结论、温度滑块（浏览器内朗之万）
- 0.1.0 首版：Gō 模型管线、三种教学蛋白、卡通模型、自由能面 / 时间曲线 / 接触图、阶段字幕、深链接、录屏；MIT 许可

法则: 极简·稳定·导航·版本精确
