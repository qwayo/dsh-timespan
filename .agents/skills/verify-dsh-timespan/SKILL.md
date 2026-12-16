---
name: verify-dsh-timespan
description: "在隔离的 Windows DSH Web 宿主中验证当前工作区的 dsh-timespan。用于复现或验收 TimeSpan 仪表盘、会话 /timespan 命令、悬浮计时、计划、回顾入口、设置与备份，保存浏览器操作、截图和落盘证据。"
---

# 验证 dsh-timespan

先读[功能地图](features/README.md)，按改动选对应条目。涉及界面时先查 [DESIGN.md](../../../DESIGN.md)，时长与范围按 [GLOSSARY.md](../../../GLOSSARY.md) 判断。修改脚本和地图时保持入口、断言和证据名一致。

## Launch

在仓库根目录用 PowerShell 执行。需要 Node.js 24、`PATH` 中的 Windows DSH Desktop `dsh.cmd`、Chrome 和支持 `ariaSnapshot` 的外部 `playwright-core`。确认 `E:\Agent\Temp` 和 `E:\Agent\RecycleBin` 可写。插件本身无需安装依赖或构建。

```powershell
$verify = '.agents/skills/verify-dsh-timespan/scripts/verify.mjs'
node $verify plan
```

一条命令完成启动、自检、操作、取证和清理。每条路径使用新的 `DSH_HOME`、浏览器用户目录和操作系统分配的回环端口。可以并行执行不同批次。禁止接管已有 Desktop、浏览器或共享 profile。

- 脚本调用桌面版 CLI 的 `web --dump-config` 初始化空 Web profile，按 `package.json` 的 `files` 复制当前工作区源码及包清单到该 profile 的 `node_modules/@qwayo/dsh-timespan`，包括未提交修改。用这份副本的 `cordis.patch.yml` 执行 `dsh web --patch`，固定 `--host 127.0.0.1 --port 0 --no-open`。这是验证用的本地加载方式，未经过 `plugin_manager` 安装。
- 只用本次进程打印的临时链接进入 Web。中文界面遇到“预览版说明”点“继续”，在“开始使用”点“关闭”。不登录、不添加密钥。打开“全局面板”中的 TimeSpan，等到“今日在线时长”和“今日 24 小时”可见，首次回填完成才可操作。

## Doctor

遇到异常先执行 `node $verify doctor`。它在新实例执行相同的启动流程，仅做就绪检查和取证，随后退出。每条功能路径也会先在自己的实例做这项只读检查。

核对本次 PID 持有监听端口、页面仍在同一来源、实际加载的客户端与副本一致、`queryStats` 和 `queryDailySeries` 成功、回填状态为 `done`，且六个页签顺序正确。检查 `result.json` 的版本、源码摘要和 `doctor`，再看 `steps.jsonl` 最后成功的动作。只看到地址或配置转储不足以证明可用。

## Drive

```powershell
node $verify dashboard
node $verify sessions
node $verify timer
node $verify plan
node $verify settings
node $verify all
```

按[地图索引](features/README.md)选一条命令。`all` 为五组路径分别冷启动。使用 Playwright 的真实点击、悬停、键盘、文件选择和下载。只观察 RPC 和本次 Host 存储，禁止直接调用私有接口、修改存储或用 `__test` 制造结果。浏览器拦截非本次来源的网页请求。若要模拟外部服务，只在产品已有的服务边界替换，并列明替代项与未验证部分。

## Evidence

每次打印 `E:\Agent\Temp\dsh-timespan` 下的批次证据目录。以此次输出为准，进入对应功能名子目录。

- `steps.jsonl` 将实际动作、定位器、输入、RPC 方法与返回状态、读回值和截图名按时序关联。将动作前后的 `.png` 和同名 `.aria.txt` 一起检查。失败时尽量保留 `failure` 快照。
- `result.json` 记录路径、版本、源码 SHA-256、端口归属、截图清单、清理位置与错误。`host.log` 隐去登录令牌。设置路径另存 `backup.json` 和 `backup.csv`。不要转发原始登录链接、浏览器资料或真实用户数据。
- 验收要同时有用户动作、可见结果及相关副作用。写入后对照第二个界面或 Host 已存值，导出后检查实际文件。取消导入和未配置模型的回顾要查看请求记录，确认未发起对应写操作或生成请求。
- 按入口报告通过、失败或未执行，附命令、退出码、证据路径和缺失的前提。默认验证中文、1440 × 960、减少动效的 Web 界面。原生桌面窗口、真实安装、外部模型与 Agent 自主调用工具需分开验收。

## Cleanup

脚本在 `finally` 中关闭自己的浏览器和 DSH 子进程，核对监听端口，将本次临时目录移入 `E:\Agent\RecycleBin\dsh-timespan` 下的同名批次，并记录 `original-path.txt`。清理后会再次检查证据文件。要求命令退出码为 0，所选功能的 `passed` 和 `cleaned` 均为 `true`。

失败也检查 `cleanupError`。若运行被强行中断，先用 `steps.jsonl` 中的启动 PID、端口和唯一目录核对进程身份，只处理能确认属于本次的实例。不要按进程名结束程序，不永久删除文件，不移动 `evidence`。

## Helpers

[verify.mjs](scripts/verify.mjs) 是唯一命令入口，按上面的 PowerShell 示例调用。它加载 [journeys.mjs](scripts/journeys.mjs) 中的交互步骤。已在 Windows DSH Desktop `0.2.2-rc.5` 的 Web profile 上验证。桌面版升级后若启动失败，先对照 `(Get-Command dsh.cmd).Source` 所指的启动脚本核对 CLI 路径。

脚本优先用 `TIMESPAN_PLAYWRIGHT_CORE` 指定的包目录，再查 Node 可解析的 `playwright-core` 和 Windows 全局 `@playwright/cli` 自带的副本。若使用 Edge，可在当前 PowerShell 会话设置 `$env:TIMESPAN_BROWSER = 'msedge'`。

仓库的 `npm run check`、`TZ=UTC` 下的 `npm test` 和 `npm run audit` 是独立检查。按项目约定将这些命令的临时目录指向任务目录，分别报告结果。
