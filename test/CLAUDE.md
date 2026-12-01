# test/
> L2 | 父级: ../CLAUDE.md

node:test 单元测试，`npm test` 直接跑 .ts，无需编译。

成员清单
sim.test.ts: 物理层——PDB 解析、解析力 vs 数值梯度、天然态能量极小、叠合、二级结构、朗之万冷热行为与可复现
core.test.ts: 数据层——.pfold 往返、入库轨迹确实折叠（末段 RMSD < 2.5 Å）、阶段严格递增、时间轴边界、插值

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
