# test/
> L2 | 父级: ../CLAUDE.md

node:test 单元测试，`npm test` 直接跑 .ts，无需编译。

成员清单
sim.test.ts: 物理层——PDB 解析、解析力 vs 数值梯度、天然态能量极小、叠合、二级结构、朗之万冷热行为与可复现
search.test.ts: 瞎试对照——键长、平均 Q 远低于折好、同种子可复现；pinCenter 质心与整体速度
lesson.test.ts: 课堂文案——边界、进门三句、六问落点、阶段问句与数据结论、地址栏、选择框结论、折叠温度与管线一致、简介不写微秒级
core.test.ts: 数据层——.pfold 往返、入库轨迹确实折叠（末段 RMSD < 2.5 Å）、阶段严格递增、时间轴边界、插值

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
