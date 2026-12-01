# core/
> L2 | 父级: ../../CLAUDE.md

播放器的数据层：文件格式、装载推导、唯一可变状态、帧间插值。只依赖 sim/。

成员清单
pfold.ts: .pfold 二进制编解码（'PFLD' + JSON 头 + 4 字节对齐的 Float32 坐标），pipeline 写、浏览器读
trajectory.ts: 装载器，重建 Gō 模型并推导 Q / RMSD / Rg / 能量 / 时间平滑的二级结构权重
timeline.ts: 唯一可变状态——浮点帧号、播放、倍速；订阅式广播，BASE_FPS = 30
sample.ts: 浮点帧号 → 插值坐标与二级结构权重（零分配），phaseAt 查当前讲解阶段

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
