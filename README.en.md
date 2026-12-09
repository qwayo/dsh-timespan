<p align="center">
  <img src="./assets/readme/hero.en.svg" width="100%" alt="dsh-timespan records DSH online, active and task time, with manual timing, time reviews and planning">
</p>

<p align="center">
  <a href="./README.md">简体中文</a> · <kbd>English</kbd>
</p>

> **dsh-timespan** is a DSH plugin that records online, active and task time. You can also make plans from the dashboard or a conversation.

## Three kinds of time

- **Online**: all the time from when DSH starts until it exits, including time away from the computer
- **Active**: while the page is visible and focused, time with recent interaction within the idle threshold or a running task in the foreground session
- **Task**: time from `turn/start` to `turn/end` for one task, split into model requests, tool execution, waiting for the user, and other

Scope: there is no separate "idle time" metric, and task time is not part of active time. When you first enable the plugin, only task time is backfilled; it never makes up online or active history.

## What you see

<p align="center">
  <img src="./assets/readme/dashboard.en.svg" width="100%" alt="dsh-timespan period overview (sample data): sidebar online duration, today's online, active and task time, weekly and monthly totals, 24-hour trend, task breakdown, daily active heatmap, workspace task ranking and recent sessions">
</p>

- A permanent sidebar entry shows the duration you select (online by default) and today's ring; hovering for about 200 ms shows a tooltip
- The dashboard has six views: Overview, Trend, Sessions, Review, Plan and Settings. A single overview card shows the headline metric (today's online duration by default), two supporting durations, and weekly and monthly totals, with horizontal bars for shares. The headline, trend chart and heatmap each open in a focus view. In the headline focus view, choose from five durations and see the corresponding share in a ring. The Trend view also shows time distribution and trend insights. Module icons beside overview card titles move on hover; after about 600 ms they show a one-line description, and keyboard focus shows it immediately.
- The bottom row shows the daily activity heatmap, workspace task ranking and recent sessions, from left to right. Quarter, half and full circles represent 3 months, 6 months and the year. A numbered calendar represents a single month, with solid square day cells beside its activity summary. The 3-month, 6-month and single-month views share the same card size. The year view spans a row of its own. The heatmap resets to the last 3 months when you enter Overview.
- In the README artwork, the mark pairs start and end brackets with a segmented diagonal. The right bracket and short segment use a sky-blue to task-purple gradient that stays mostly blue. The rest uses warm graphite in light mode and bone white in dark mode. In the dashboard, drag any piece of the mark away or click to reassemble it.
- Workspace → Sessions: workspaces are grouped by name and session count. Select a session row or title to preview its statistics on the right; use the separate Open session action to enter the host conversation. If opening fails, the statistics remain available and the session is highlighted. Choose today, last 3 days, last week, last 30 days or all time; all-time results are shown in batches.
- The read-only agent tool `timespan_stats`: query by day, week, month or a custom date range in a conversation, using the same data as the dashboard
- Use `/timespan` in a session to open the native command picker. `/timespan stats session` shows all-time results for this session. Use `stats today|week|month` for app-wide totals or `stats workspace` for the current workspace. `timer 25m` starts a countdown, and `timer start|pause|resume|stop|status` controls the shared manual timer. `review` opens the Review page with this session selected so you can check the scope before generating.
- Tell the agent “Schedule reading from 19:00 to 20:00 every day” to create a schedule with `timespan_plan_add`. You can also run `/timespan plan add today 14:00 15:00 Write the weekly report` or `/timespan plan add daily 19:00 20:00 Read`. Run `/timespan plan` for date and weekday formats. If a time slot overlaps an existing schedule, you can confirm it before saving.
- Settings brings statistics, the sidebar, appearance, number formats, timer alerts and the analysis model together. Changes save automatically. Hover over a section to reveal its help icon, then hover over the icon or focus it with the keyboard to read the details. Defaults are Chinese, system appearance, Sky Blue and compact durations such as `2h 48m`. The sidebar settings show one live preview that also updates when you select a number format. Open Data at the bottom for maintenance. Approximate records, backfill status and other page notices appear in the dashboard header. The plugin section in DSH Settings links to the GitHub project, issues and star prompt.
- Export JSON / CSV, and import backups de-duplicated by ID. New exports use the `dsh-timespan-export` format; older `chronoscope-export` backups still import. Destructive actions such as clearing data ask for a second confirmation.
- On first enable, task time is backfilled for existing historical sessions
- Sky Blue, Graphite, Cyan and Coral support both light and dark appearance. Coral uses `#FF5B3B` as its primary color.
- The liquid-glass timer starts at the top right and remembers where you drag it. It shows the manual timer first, or the current agent task and waiting status. Open it to see both. Collapsed, it is a borderless clock that stays where you put it: it never collapses or snaps to an edge on its own. Hover for the current time, click to open, and use the minimize button or Esc to collapse. Settings can hide it or enable the analog clock. Timing and reminders continue while hidden.
- The dashboard and floating window share one manual timer, separate from online, active and task statistics. Timing survives page changes, sleep and restarts, with paused time excluded. A countdown stops at zero with a quiet notice and an optional chime, enabled by default. Settings controls the default countdown for the `/timespan` menu and timer panel. Scroll through the last 30 completed runs to see when they finished, the mode and the elapsed time.
- Plan opens on today’s items in time order. Check items early or after their slots and undo completion on the same day. Checked items have a strikethrough on the title. Type a precise time or pick a duration when creating a one-time or weekly schedule. Cancel a date or stop repeating. While DSH is visible, a reminder opens when a slot begins and collapses to an expandable count. Settings has a separate switch for the plan chime. Browse weekly, monthly and past reports in Plan.
- Generate a review in the Review tab for today, this week or this month, optionally narrowed to a workspace or session. Reports show key durations, activity rhythm, workspace distribution and concise findings using the statistics captured at generation, include sources and coverage, and retain the latest successful result per review scope. Failures preserve the previous report. Analysis itself is excluded from task time. Copy the report as Markdown or export a .md file.
- Choose an existing DSH Provider and model in Settings. Statistical records are stored locally. Generating a report sends the selected statistics and conversation material to that Provider. JSON backups include reports, timer history and personal plans. Plans are shared across workspaces in the current DSH profile. Import preserves the current timer state. Clearing data removes those records and stops timing.

## How it works

<p align="center">
  <img src="./assets/readme/architecture.en.svg" width="100%" alt="dsh-timespan architecture. The Host records heartbeats and session events and handles stats, timers, reviews and plans. Session commands and agent tools can query stats and create plans. The Client reports presence and provides the sidebar, six dashboard views, a floating timer, plan reminders and settings. On-demand reviews use a separately selected Provider and model.">
</p>

dsh-timespan is split in two: the **Host** runs in the background alongside DSH, and the **Client** is what you see on the page. The page reports visibility and interactions and requests timing or analysis operations. The Host computes statistics and timer state and stores them locally. Manual AI analysis calls your selected Provider through DSH without changing the conversation's model.

After you refresh the page, it reads the results back from the Host. So the numbers in the dashboard and the answer `timespan_stats` gives in a conversation are always the same.

## Install

Prerequisites: DSH installed (DSH Desktop, or any environment with a Web profile) and the `plugin_manager` tool available in the session. The Standard and Creator presets turn it on by default. The plugin has no third-party runtime dependencies and no build step; this repository is developed and tested on Node.js 24.16.0.

> Install, update and uninstall all go through `plugin_manager`. Do not edit the profile's `package.json` by hand and do not run pnpm yourself — it handles both and restores the previous state if anything fails.

### Option 1: install from npm

The package is published to npm; this is the easiest route. Say this in a session:

> Install the plugin @qwayo/dsh-timespan

`plugin_manager` fetches the latest version from the registry, installs and enables it. To pin a version, write `@qwayo/dsh-timespan@<version>`. Restart DSH when it says a restart is needed.

### Option 2: install from GitHub

The repository is hosted on GitHub; use this route when you want a specific branch or tag. Say this in a session:

> Install the plugin github:qwayo/dsh-timespan

`plugin_manager` probes the repository first, then fetches, installs and enables it. Restart DSH when it says a restart is needed.

### Option 3: install from a local directory

To change the source or develop locally, link the local directory into the current profile with `link:`; after a code change a restart is enough and no reinstall is needed:

1. Put this repository at a fixed local path, written `<repo-path>` below (for example `C:\path\to\dsh-timespan` on Windows)
2. Say this in a session:

   > Use plugin_manager to install `<repo-path>` as a bundle in the current profile

3. Act on the return value: `application: applied` means it is live; `restart-required` or a restart hint means restart DSH and open the page again; `failed` returns the error for the agent to investigate further

### Check the install

- A **dsh-timespan** entry appears in the left sidebar and shows today's online time by default; you can switch it to active or task time in Settings. Status text is off by default — turn on "Show sidebar status" in Settings to show idle, active or in task. The status dot follows the duration by default; you can hide it or move it to the far right of the entry in Settings.
- A **dsh-timespan** section appears on the settings page
- Ask the agent "use timespan_stats to check today's time" and it returns statistics
- When needed, verify with `plugin_manager`'s `list_bundles` / `list_plugins`: the bundle `@qwayo/dsh-timespan` and the plugin row `dsh-timespan` are enabled
- Upgrading from the old `chrono-scope` name: remove the old `@local/chrono-scope` bundle first, then install this directory as above. The storage domain is still `chrono_scope`, so existing statistics and settings survive.

<details>
<summary>Install details and troubleshooting</summary>

- The agent can also call `plugin_manager` directly:

  ```text
  action: install_bundle
  target: <repo-path> or github:qwayo/dsh-timespan
  ```

- If the agent asks for authorization during install, confirm once
- Installing is a pnpm run underneath. If the error says pnpm is unavailable, install pnpm first or point `pnpmCommand` at it in the configuration.
- With HMR the plugin is live immediately; without it you get `restart-required` and it takes effect after a restart
- When an install fails, `plugin_manager` restores the profile's `package.json` and `pnpm-lock.yaml` and leaves the error for the agent
- Changes limited to this repository's source need no reinstall: restart DSH (or reload the plugin) to load the new modules

</details>

## Development and testing

```bash
npm test         # Node's built-in test runner: domain statistics, period clipping, concurrent union/sum, backfill, restart recovery, settings/export/clear, client composition, the timespan_stats tool
npm run check    # syntax check across all source and tests
npm run audit    # quality gate: bundle manifest, identity strings, bilingual README, RPC contract table, ADR list and README assets
```

Tests use `node:test` and need no external framework. The repo has no dependencies and no build step, so CI never runs `npm install`; pushes to `master` and every pull request run all three commands above. Releases are manual: bump the `version` in `package.json` only, then run the publish workflow from `master`.

## Project structure

<p align="center">
  <img src="./assets/readme/structure.en.svg" width="100%" alt="dsh-timespan bundle structure. index.js and client.js are the Host and Client entries. client.model.js provides the pure view model and client.plan.js loads the plan view and reminders on demand. The Host uses nine domain modules and six adapters, and the Client uses four host slots.">
</p>

<details>
<summary>Directory tree and core files</summary>

```text
dsh-timespan/
├─ package.json                  # npm package and DSH bundle manifest
├─ cordis.patch.yml              # bundle Loader patch: inserts the dsh-timespan row
├─ index.js                      # Host entry: storage domain, heartbeat, session events, RPC, tool
├─ client.js                     # Client entry: sidebar, pages, presence, settings page
├─ client.model.js               # Client pure view model: duration formats, heatmap, settings and sidebar segments
├─ client.plan.js                # plan workspace and host reminders, loaded on demand by DSH
├─ icon.svg                      # plugin icon
├─ DESIGN.md                     # page design spec
├─ GLOSSARY.md                   # domain vocabulary
├─ README.md                     # Chinese README (default)
├─ README.en.md                  # this English README
├─ assets/readme/                # README artwork: *.svg sources and 2x *.png exports (the plugin market only takes raster)
├─ locale/
│  ├─ zh.json                    # Chinese display metadata
│  └─ en.json                    # English display metadata
├─ src/
│  ├─ domain/                    # domain layer: no DSH runtime dependency, testable with a fake clock
│  │  ├─ domain-spec.js          # chrono_scope v1 shape of the storageDomain (legacy key, keep)
│  │  ├─ dsh-timespan-domain.js  # core service for online/active/task records and queries
│  │  ├─ periods.js              # local day/week/month boundaries and trend buckets
│  │  ├─ duration-format.js      # six number formats (including decimal hours)
│  │  ├─ settings.js             # setting defaults and normalization
│  │  ├─ manual-timer.js         # independent manual timing and recovery
│  │  ├─ time-plan.js           # schedule revisions, dated items, reminder claims and reports
│  │  ├─ export.js               # JSON/CSV serialization
│  │  └─ backfill.js             # historical session backfill planning
│  └─ host/                      # Host adapter layer
│     ├─ command.js              # /timespan session command
│     ├─ rpc.js                  # /api/dsh-timespan in-package private RPC
│     ├─ analysis.js             # analysis lifecycle, cancellation and successful reports
│     ├─ analysis-input.js       # scoped statistics, conversation evidence and coverage
│     ├─ analysis-llm.js         # replayable requests, model calls and report validation
│     └─ tool.js                 # Agent tools for stats and planning
├─ test/                         # Node built-in test runner tests
├─ docs/adr/                     # architecture decision records
└─ .scratch/                     # archived tickets, not shipped with the plugin
```

Core files:

| File | Purpose |
| --- | --- |
| `index.js` | Opens the `chrono_scope` v1 storage domain under its legacy key and registers the 30-second heartbeat, the `session/event` listener, the in-package RPC and the agent tools |
| `client.js` | Client entry: the `sidebar.panellist` sidebar entry, the `shell.overlay` presence heartbeat, the `main` dashboard and the `settings.section` settings page |
| `client.model.js` | Client pure view model: duration formats, heatmap grids, dashboard normalization, settings draft/payload and the sidebar ring; no React or DOM dependency |
| `client.plan.js` | Plan page and reminder overlay, sharing dashboard styles and Host RPC |
| `src/domain/dsh-timespan-domain.js` | Automatic statistics: online/active/task intervals, the four-part breakdown, attribution, union/sum, queries and data operations; also coordinates independent timer state |
| `src/host/rpc.js` | The private channel between Client and Host: `presence`, `queryStats`, `queryDailySeries`, `getSettings`, `setSettings`, `resetSettings`, `exportData`, `importData`, `clearData`, `getBackfillStatus`, `markBackfillRead`, `retryBackfill`, `getTimer`, `getRunningTask`, `controlTimer`, `claimTimerNotification`, `getAnalysisModels`, `getAnalysisState`, `generateAnalysis`, `cancelAnalysis`, `getPlanToday`, `getPlanSchedules`, `getPlanReport`, `checkPlanOverlap`, `changePlan`, `claimPlanReminders` |
| `src/host/tool.js` | Queries statistics with `timespan_stats` and creates schedules with `timespan_plan_add` |
| `src/host/command.js` | Registers the stats, manual timer, plan and session review actions for `/timespan` |
| `package.json` | Declares the package name, version, `exports` and the published file list; `dsh.bundle.patch` points at `cordis.patch.yml` and `dsh.client` declares how the Web client loads it |

</details>

> The storage domain still uses `chrono_scope` as its persistent key so existing statistics and settings are not lost; it is a legacy name — the public project name is **dsh-timespan**

<details>
<summary>Raster copies (for the plugin market to scrape)</summary>

The plugin market only accepts PNG / WebP / JPG screenshots and discards SVG, so a set of 2x raster copies lives here for it to pick up; the artwork in the body still uses SVG. Re-export the same-named PNG after editing an SVG.

<img src="./assets/readme/dashboard.en.png" width="100%" alt="dsh-timespan period overview (sample data)">
<img src="./assets/readme/architecture.en.png" width="100%" alt="dsh-timespan architecture: the Host and Client halves">
<img src="./assets/readme/structure.en.png" width="100%" alt="dsh-timespan bundle structure">
<img src="./assets/readme/hero.en.png" width="100%" alt="dsh-timespan title image">

</details>

## Related documents

- [README.md](README.md): the Chinese original of this page, kept in step section by section
- [DESIGN.md](DESIGN.md): page design spec (Chinese)
- [GLOSSARY.md](GLOSSARY.md): domain vocabulary — online, active, task, actual occupied, accumulated time (Chinese)
- Architecture decision records ([docs/adr/](docs/adr/)), all in Chinese:
  - [0001 Recording architecture](docs/adr/0001-usage-recording-architecture.md): how online, active and task time are recorded
  - [0002 Period clipping and concurrency](docs/adr/0002-dashboard-period-clipping-and-concurrency.md): period clipping and concurrency semantics
  - [0003 Historical backfill](docs/adr/0003-historical-backfill.md): backfilling task time from history
  - [0004 The timespan_stats tool](docs/adr/0004-agent-stats-tool.md): the `timespan_stats` agent tool
  - [0005 Heatmap week grid](docs/adr/0005-全年热力图改为周网格与界面文案中文化.md): the year heatmap turned into a week grid, plus Chinese interface wording
  - [0006 Info overlay](docs/adr/0006-信息浮层反转回悬浮与聚焦触发.md): the info overlay moved back to hover, triggered by focus
  - [0007 Rename to dsh-timespan](docs/adr/0007-rename-to-dsh-timespan.md): the rename scope and the compatibility decisions for the storage domain and backup format
  - [0008 Interface language](docs/adr/0008-界面语言改为插件设置项.md): interface language as a plugin setting, Chinese by default with English available
  - [0009 Quality gates and release flow](docs/adr/0009-质量门禁与发布流程.md): the scope and limits of CI, the audit invariants, and the manual release flow
  - [0010 Package renamed to @qwayo/dsh-timespan](docs/adr/0010-包名改为-qwayo-scope.md): the package-name migration before going public and publishing to npm, and what installed users must do
  - [0011 Separate manual timing from automatic statistics](docs/adr/0011-手动计时与自动统计分离.md): independent timing, recovery and backup rules
  - [0012 AI analysis scope and exclusion of its own tasks](docs/adr/0012-AI分析范围与自身任务隔离.md): analysis scope, replayable requests, self-task isolation and model-selection boundaries
  - [0013 Record plan schedules and dated items separately](docs/adr/0013-计划安排与日期事项分开记录.md)
