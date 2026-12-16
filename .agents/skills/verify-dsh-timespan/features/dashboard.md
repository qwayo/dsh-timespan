# 概览、趋势与今日统计

用户从侧栏查看时间构成，切换统计周期，或在会话里查询今天的在线、活跃和任务时长。

## Sub-features

- `dashboard-sidebar` 检查固定入口的三类时长和取消固定后的“更多”入口。
- `dashboard-period` 检查概览切周、键盘进入趋势、趋势切月与切回今日。
- `dashboard-today` 从会话菜单和完整命令分别取今日统计。

## How to get to it (user POV)

- 点击 DSH 左侧栏的 TimeSpan 时长，选择“概览”或“趋势”。聚焦“概览”时按右方向键也可进入“趋势”。
- 取消固定后，离开仪表盘，通过全局面板的“更多”选择 TimeSpan。
- 在“新会话”输入 `/timespan` 选择“今日统计”，或直接执行 `/timespan stats today`。

## Driving it with Playwright

Preconditions:

- [基线](README.md)就绪，今日没有模型任务，TimeSpan 已固定。执行 `node $verify dashboard` 完成以下步骤。

- **侧栏提示**　悬停 `.dsh-timespan-nav-entry`，等待 `#dsh-timespan-sidebar-tip`，在 `sidebar-tip` 中确认在线、活跃和任务三项都出现。
- **周期联动**　在“概览”点名称以“本周”开头的按钮，`overview-week` 应显示“本周每日”。对“概览”页签执行 `press('ArrowRight')`，等到“趋势洞察”。点“本月”，`trend-month` 中该按钮选中且图表显示“本月每日”。
- **会话查询**　点“新会话”，分别用菜单“今日统计”和 `/timespan stats today`。对照 `menu-today`、`stats-input` 和 `stats-today`，两份回执均有今日日期、三类时长及“任务次数 0”。
- **再次打开**　点“从侧边栏取消固定TimeSpan”，再点“全局面板”下的“更多”。从 `more-menu` 的菜单项 TimeSpan 进入，点“趋势”与“今日”，`more-trend-day` 恢复“今日 24 小时”。

## Gotchas

- 侧栏时间会走动，两次查询的秒数可能不同。零任务不等于零在线或零活跃。
- 页面下方的账号菜单也显示“更多”。限定 `navigation` 的“全局面板”，否则可能点错。
- 统计回执在新会话的浮层中，先取证再关闭。
