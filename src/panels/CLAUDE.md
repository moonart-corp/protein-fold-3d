# panels/
> L2 | 父级: ../../CLAUDE.md

Canvas 2D 图表：与 3D 同步的三块教学面板，配色取自 render/palette。

成员清单
canvas.ts: 公共底座——高分屏适配、ResizeObserver 重绘、Panel 接口、THEME 色板
landscape.ts: 自由能面 F(Q, Rg) 热图 + 片子路径 + 白点；标题写明右下是折好的终点。自己加热时改画实时白点
chart.ts: 天然接触 / 二级结构 / 紧凑度三条归一曲线，高温底色与阶段分隔线，点击拖拽跳转；加热时底部一行实时读数
contact-map.ts: 天然接触图，按插值坐标逐个点亮，坐标轴旁附天然二级结构色条

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
