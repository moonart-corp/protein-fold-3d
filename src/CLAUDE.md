# src/
> L2 | 父级: ../CLAUDE.md

浏览器应用与共享物理内核。

成员清单
main.ts: 页面入口与总线。进门三句、片子、瞎试对照、自己加热共用一条 rAF；解析 URL（intro=0 / play=1 给投屏）
lesson.ts: 画面上的人话——模型边界、进门三句、阶段问题、三个蛋白该看的结论与折叠温度
live.ts: 浏览器内实时朗之万。温度可改，时间预算内积分，质心钉回天然态
style.css: 暗色投影仪友好布局，顶栏 / 边界条 / 视口 | 面板 / 播放条与温度，窄屏面板下移
sim/: 物理内核（见 sim/CLAUDE.md）
core/: 数据与时间（见 core/CLAUDE.md）
render/: Three.js 三维（见 render/CLAUDE.md）
panels/: Canvas 2D 图表（见 panels/CLAUDE.md）
ui/: 控件、快捷键、浮层、录屏（见 ui/CLAUDE.md）

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
