# src/
> L2 | 父级: ../CLAUDE.md

浏览器应用与共享物理内核。

成员清单
main.ts: 页面入口与总线，持有当前 Session（轨迹 + 时间轴 + 视图 + 面板），rAF 循环 tick → sample → 重绘，解析 URL 深链接
style.css: 暗色投影仪友好布局，顶栏 / 视口 | 面板 / 播放条，窄屏面板下移
sim/: 物理内核（见 sim/CLAUDE.md）
core/: 数据与时间（见 core/CLAUDE.md）
render/: Three.js 三维（见 render/CLAUDE.md）
panels/: Canvas 2D 图表（见 panels/CLAUDE.md）
ui/: 控件、快捷键、浮层、录屏（见 ui/CLAUDE.md）

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
