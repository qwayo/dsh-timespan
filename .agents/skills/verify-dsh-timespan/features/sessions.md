# 会话筛选与回顾入口

用户在会话页搜索并查看统计，切换回顾范围。空白会话或没有可用模型时，界面要说明无法生成的原因。

## Sub-features

- `sessions-filter` 搜索无结果后清除筛选，恢复列表和焦点。
- `sessions-preview` 点击会话标题，在当前页核对统计预览。
- `sessions-review` 检查回顾页签、会话菜单和完整命令的范围与生成限制。

## How to get to it (user POV)

- 从 TimeSpan 顶栏进入“会话”，依次点击“未命名会话”和 `default-workspace`。点“回顾”可查看全部工作区与会话的范围。
- 在 DSH 的“新会话”中输入 `/timespan` 选择“回顾当前会话”，或直接执行 `/timespan review`。

## Driving it with Playwright

Preconditions:

- [基线](README.md)就绪，默认工作区保留空白“新会话”，未配置分析模型。执行 `node $verify sessions`。

- **筛选与恢复**　在搜索框“搜索工作区或会话”填入 `verify-no-match-7ec4`。`search-empty` 应显示“没有匹配的工作区或会话”。点“清除筛选”，搜索框应为空且重新获得焦点。
- **预览**　点“未命名会话”，`placeholder-preview` 的“会话统计”应显示同名标题且没有“打开会话”按钮。再点标题为 `default-workspace` 的 `.cs-session-title`，在 `session-preview` 检查预览标题已经切换，且出现独立的“打开会话”按钮。
- **按周期回顾**　点“回顾”，确认“范围 · 全部工作区与会话”，切“本周”。`review-week` 应显示“本周回顾”和“分析模型未配置”，并禁用“生成报告”。点“设置分析模型”，`review-settings` 应出现设置页的“分析模型”区域。
- **按会话回顾**　分别从菜单和 `/timespan review` 返回回顾。核对 `review-menu`、`review-input` 与 `review-command`。两次都要展开“范围 · 当前会话”，提示重新选择范围，且“生成报告”不可用。请求记录中不应出现 `generateAnalysis`。

## Gotchas

- 新实例仍会记录前台活动。若列表缺少占位行或 `default-workspace`，记录缺少哪条在场记录。只检查默认选中的第一行会漏掉无法切换预览的问题。
- 初始新会话没有可供回顾的正文。这里验证的是范围选择和不可生成状态。要验收报告内容，仍需真实可用的模型、范围内会话材料及发送授权。
