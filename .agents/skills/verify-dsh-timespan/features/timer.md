# 共享正计时

用户在会话里开始正计时，通过悬浮窗暂停，在仪表盘继续并结束，最终只产生一条完成记录。

## Sub-features

- `timer-start` 通过会话菜单开始正计时。
- `timer-pause` 用会话悬浮窗暂停，再用命令查询。
- `timer-history` 从顶栏接续同一次计时，核对完成记录。

## How to get to it (user POV)

- 在“新会话”输入 `/timespan`，从“手动计时”组选择“开始正计时”。
- 点击会话页右上角的悬浮计时入口。在会话输入框执行 `/timespan timer status` 可读出当前状态。
- 点击侧栏 TimeSpan，再点击仪表盘顶栏的“手动计时”时钟。

## Driving it with Playwright

Preconditions:

- [基线](README.md)就绪，悬浮窗开启，没有活动计时和历史记录。执行 `node $verify timer`。

- **开始**　点会话菜单的“开始正计时”，`menu-start` 应显示“正计时”和“已用”。关闭回执。
- **暂停**　点击名称以“展开悬浮计时”开头的按钮，等 `timer` 读数超过零，再点“暂停”。`floating-paused` 应显示“已暂停”，保存此时的计时 ID 和已用毫秒数。
- **查询**　填入 `/timespan timer status` 后按 Enter。`timer-input` 与 `status-paused` 应证明该命令返回正计时的暂停状态。
- **接续与结束**　进入顶栏“手动计时”，确认仍显示“已暂停”。点“继续”，在 `topbar-resumed` 核对“计时中”。点“结束”，`topbar-history` 应显示“已完成”和一条“计时记录”。核对读回的完成 ID 等于暂停 ID，实际用时增加，当前计时已清空。

## Gotchas

- 按钮名称会追加实时读数，用 `/^展开悬浮计时/` 和 `/^手动计时/` 匹配。在各自区域内选择“继续”，避免和宿主引导混淆。
- 手动计时独立于自动统计。在线或活跃时长增长不能证明共享计时已保存。
