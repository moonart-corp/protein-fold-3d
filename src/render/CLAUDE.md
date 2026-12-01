# render/
> L2 | 父级: ../../CLAUDE.md

Three.js 三维层：舞台与分子表示。吃 core 的 Sample，不碰时间轴。

成员清单
scene.ts: 舞台——WebGL 渲染器、相机、三点光、OrbitControls、雾、自适应尺寸、自动取景（拖拽即停，双击恢复）
ribbon.ts: 卡通模型生成器，Catmull–Rom 骨架 + 椭圆截面，宽厚按二级结构权重混合，箭头长在折叠片下降沿，折叠片褶皱拉直
atoms.ts: 残基珠子 InstancedMesh，疏水残基放大，直观呈现疏水核心聚拢
palette.ts: 四种配色（二级结构 / Fauchère–Pliska 疏水性 / 天然接触形成度 / N→C 彩虹）查表实现，sRGB → 线性
view.ts: 总装——主链卡通 + 叠合到当前帧的天然态幽灵 + 珠子，驱动自动取景

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
