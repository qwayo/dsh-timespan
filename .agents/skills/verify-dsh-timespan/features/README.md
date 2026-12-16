# TimeSpan 验证地图

先按用户动作选条目，再阅读对应文件的前提、入口与证据。单条命令覆盖该文件列出的整条路径，`all` 会逐组重建空环境。新增入口时同时维护本索引、功能文件和 [Playwright 步骤](../scripts/journeys.mjs)。

## Baseline preconditions

在仓库根目录按 [SKILL.md](../SKILL.md) 准备 Windows、Node 24、DSH Desktop、浏览器和 Playwright。每个 PowerShell 会话先定义一次命令路径。

```powershell
$verify = '.agents/skills/verify-dsh-timespan/scripts/verify.mjs'
node $verify doctor
```

每组由空 Web profile 开始。DSH 提供“默认工作区”和空白的“新会话”。关闭引导，点侧栏 TimeSpan，打开概览并等待首次回填完成。保留空的任务、计划、计时历史与模型配置。需要新增数据的条目自行通过页面或会话命令创建。

## Driving conventions

- 使用中文控件的角色和可访问名称。图表读数随时间变化，按周期名、选中状态、标题和业务结果判断。操作后等待对应界面就绪。
- 会话命令有两种走法。输入 `/timespan` 后选同名候选，继续选“/timespan 匹配项”里的操作。直接命令则一次填完整行，按 Enter。两种路径分别取证。
- 下文的证据名省略 `.png` 和 `.aria.txt`。每个证据名与 `steps.jsonl` 中同名的 `capture` 对应。开头的 `ready` 是本次操作前的基线。

## Proof and skip reporting

按功能 ID、入口、动作、界面结果、持久化或请求证据报告。任一所列入口不可达，保留失败记录并在相应 `Gotchas` 写明缺少的前提。不要通过改数据、跳过断言或只跑另一个入口来判通过。

空白会话用于核验“无法生成”的保护状态。已有会话的真实分析、Agent 自主调用 `timespan_stats` / `timespan_plan_add`、导入提交和清空不在这五条路径内。

## Feature entry contract

每个功能文件先写标题和一段用户能观察到的行为说明。依次保留 `Sub-features`、`How to get to it (user POV)`、`Driving it with Playwright` 和 `Gotchas` 四个二级标题。给子功能分配短 ID，列全入口。驱动段以 `Preconditions:` 开头，写明可运行命令，并把每步动作与可核对的结果、证据名配对。

## Features

| 命令 | 用户路径 | 关键证据 |
| --- | --- | --- |
| `node $verify dashboard` | [概览、趋势与今日统计](dashboard.md) | `overview-week`、`trend-month`、`stats-today`、`more-trend-day` |
| `node $verify sessions` | [会话筛选与回顾入口](sessions.md) | `session-preview`、`review-week`、`review-command` |
| `node $verify timer` | [共享正计时](timer.md) | `floating-paused`、`status-paused`、`topbar-history` |
| `node $verify plan` | [新增与取消计划草稿](plan.md) | `today-form`、`command-created`、`schedules-reloaded` |
| `node $verify settings` | [设置同步与备份预览](settings.md) | `host-sound-off`、`backup.json`、`backup.csv`、`import-cancelled` |
