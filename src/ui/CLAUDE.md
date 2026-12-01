# ui/
> L2 | 父级: ../../CLAUDE.md

交互层：DOM 控件、键盘、浮层、录屏。所有操作收口为 ControlActions，鼠标与快捷键同一入口。

成员清单
controls.ts: 顶栏与播放条的 DOM 绑定、阶段章节按钮、URL 初始状态同步；经 AppPort 读写 main 的状态
hotkeys.ts: 「按键 → 动作」表，空格 / ← → 兼容翻页笔，同表生成快捷键说明
hud.ts: 视口浮层——标题、实时读数、阶段字幕、配色图例；paint() 把同样内容画进录屏
recorder.ts: MediaRecorder 录屏，3D 画面与浮层合成到离屏画布，导出 webm

法则: 成员完整·一行一文件·父级链接·技术词前置

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
