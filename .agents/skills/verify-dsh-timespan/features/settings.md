# 设置同步与备份预览

用户从仪表盘和宿主设置修改同一项提示音，导出可读的备份文件，预览后取消导入。

## Sub-features

- `settings-sync` 在仪表盘关闭计划提示音，从宿主设置读回并重新开启。
- `settings-export` 下载 JSON 和 CSV，核对真实文件内容。
- `settings-preview` 选择刚导出的备份并取消，检查没有提交导入或清空。

## How to get to it (user POV)

- TimeSpan → 设置 → 倒计时 → 提示音 → 计划开始。
- DSH 左下角账号菜单 → 设置 → TimeSpan → 计划开始。
- TimeSpan → 设置 → 数据管理 → 备份与清空。这里有导出和导入入口。

## Driving it with Playwright

Preconditions:

- [基线](README.md)就绪，“计划开始”默认开启，浏览器允许本次隔离下载。执行 `node $verify settings`。

- **从仪表盘关闭**　点击 `switch` “计划开始”，等待保存。`dashboard-sound-off` 应显示关闭，Host 读回值也应为关闭。
- **从宿主恢复**　点“账号菜单”里的“设置”，在“设置”对话框选择 TimeSpan。`host-sound-off` 显示同一个开关已关闭。再次点击开启，等待保存后关闭对话框，确认仪表盘开关已开启。
- **下载**　展开“数据管理”，分别点击“导出 JSON”和“导出 CSV”。在点击前订阅 `download`。`backup.json` 应为 `dsh-timespan-export`，包含已开启的计划提示音和非空时间区间。`backup.csv` 应有 UTF-8 BOM、中文表头和至少一条日期记录。
- **预览与取消**　用“导入备份”选择本次的 `backup.json`。`import-preview` 应显示待导入文件和“确认导入”。点“取消”，`import-cancelled` 恢复“未选择文件”。请求记录中应没有 `importData` 和 `clearData`。

## Gotchas

- 两个设置表面会同时存在。打开宿主设置时将开关定位限制在“设置”对话框内。保存成功通常没有提示。
- 只使用当前批次下载的文件。不要点击“确认导入”或“清空全部数据”。取消预览通过不代表合并、恢复或清空已验证。
