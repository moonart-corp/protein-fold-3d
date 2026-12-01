# sim/
> L2 | 父级: ../../CLAUDE.md

物理内核：不依赖 DOM，Node 管线与浏览器共用。约化单位——长度 Å、能量 ε、质量 1、温度 ε/kB。

成员清单
pdb.ts: PDB 文本解析，只取首个 MODEL / 首条链 / altLoc A，HELIX·SHEET 记录 → 天然二级结构
rng.ts: mulberry32 + Box–Muller 的种子随机源，同种子同轨迹
geometry.ts: 键角 / IUPAC 二面角 / 回转半径 / Horn 四元数最优叠合（4×4 Jacobi 特征分解）
go-model.ts: Clementi–Onuchic Cα 结构基模型，键 + 角 + 二面角 + 12-10 天然接触 + 12 次排斥（2.5σ 截断），解析力零分配
langevin.ts: BAOAB 朗之万积分器，dt = 0.005，γ = 1，温度可逐步修改；pinCenter 去掉整体平移，实时模式用它把链留在镜头里
observables.ts: 天然接触比例 Q、逐残基接触形成度、「天然标签 × 局部二面角 × 已有接触」的逐帧二级结构
search.ts: Levinthal 对照。固定天然键长、方向随机的折线，不奖励天然接触，统计平均 Q

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
