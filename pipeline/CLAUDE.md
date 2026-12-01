# pipeline/
> L2 | 父级: ../CLAUDE.md

离线数据管线，Node 直接运行 .ts。复用 src/sim 的物理与 src/core/pfold 的格式，产物入库。

成员清单
proteins.ts: 唯一配置源——蛋白清单、折叠温度、帧间隔、自由能面采样温度与步数
fetch-pdb.ts: 从 RCSB 下载 PDB 到 data/pdb/（已存在则跳过），全管线唯一联网环节
build-trajectory.ts: 每个蛋白一个 worker——高温展开 → 骤降温度 → 折叠（不成则顺延种子）→ 天然态涨落；逐帧链式叠合；自动检测讲解阶段；Tf 附近平衡采样 F(Q, Rg)

协议常量
高温 T = 2.5、展开 90 帧、天然态 150 帧、折叠判据 Q ≥ 0.85、压紧判据 Rg ≤ 1.15 Rg_native、事件须持续 10 帧

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
