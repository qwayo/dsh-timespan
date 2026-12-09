/**
 * Client 视图模型的直接测试。
 *
 * 这些规则原先住在 client.js 的 13k 行闭包里，测试要改源码注入才能拿到。
 * 现在它们由手写的 client.model.js chunk 提供，测试直接装载该 chunk，
 * 与组件生命周期无关，也不再依赖主 chunk 的内部声明顺序。
 */

import assert from 'node:assert/strict'
import test from 'node:test'

import { loadClientModel } from './helpers/load-client.js'

/** 设置页卡片与预览行统一使用的示例值：2:48:16。 */
const SAMPLE_MS = 2 * 3_600_000 + 48 * 60_000 + 16_000

test('模型：时长格式六档、默认值与非法输入', async () => {
  const { formatDuration, normalizeDurationFormat, durationFormatHintKey } = await loadClientModel()

  assert.equal(formatDuration(SAMPLE_MS, 'hms'), '2:48:16')
  assert.equal(formatDuration(SAMPLE_MS, 'short'), '2h 48m')
  assert.equal(formatDuration(SAMPLE_MS, 'zh'), '2 小时 48 分')
  assert.equal(formatDuration(SAMPLE_MS, 'sec'), '10096 秒')
  assert.equal(formatDuration(SAMPLE_MS, 'padded'), '02:48:16')
  assert.equal(formatDuration(SAMPLE_MS, 'decimal'), '2.80 h')
  assert.equal(formatDuration(SAMPLE_MS), '2h 48m', '缺省格式是紧凑单位')
  assert.equal(formatDuration(59_999, 'short'), '0m 59s', '不足一分钟只显示秒')
  assert.equal(formatDuration(-1, 'hms'), '0:00:00', '负数按零处理')
  assert.equal(formatDuration(Number.NaN, 'sec'), '0 秒', '非数字按零处理')
  assert.equal(formatDuration(1_000, 'HMS'), '0m 1s', '未知格式回落紧凑单位')

  assert.equal(normalizeDurationFormat('padded'), 'padded')
  assert.equal(normalizeDurationFormat('HMS'), 'short')
  assert.equal(normalizeDurationFormat(''), 'short')
  assert.equal(normalizeDurationFormat(undefined), 'short')

  assert.equal(durationFormatHintKey('hms'), 'formatHintHms')
  assert.equal(durationFormatHintKey('short'), 'formatHintShort')
  assert.equal(durationFormatHintKey('decimal'), 'formatHintDecimal')
  assert.equal(durationFormatHintKey('bogus'), 'formatHintHms')
})

test('模型：数字渐变在端点精确落位并保持单调', async () => {
  const { tweenDurationMs } = await loadClientModel()
  assert.equal(tweenDurationMs(1_000, 2_000, 0), 1_000)
  assert.equal(tweenDurationMs(1_000, 2_000, 1), 2_000)
  assert.equal(tweenDurationMs(1_000, 2_000, 0.5), 1_500, '中点仍落在两端正中')
  assert.equal(tweenDurationMs(-5, 10, 0.5), 5, '负起点按零处理')
  let previous = -1
  for (const progress of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
    const value = tweenDurationMs(0, 1_000, progress)
    assert.ok(value >= previous, `progress=${progress} 的读数不能倒退`)
    previous = value
  }
})

test('模型：热力图网格按周一对齐且月份刻度落在首日列', async () => {
  const { buildHeatGrid, buildMonthGrid, buildYearMatrix, localDateKey } = await loadClientModel()
  const augustRange = { from: new Date(2026, 7, 1).getTime(), to: new Date(2026, 8, 1).getTime() }
  assert.equal(localDateKey(new Date(2026, 7, 1)), '2026-08-01')

  const august = buildHeatGrid([], augustRange)
  assert.equal(august.weekdayLabels.join(','), '一,二,三,四,五,六,日')
  assert.equal(august.weeks.length, 6, '8 月对齐到完整的 6 周')
  assert.ok(august.weeks.every((week) => week.length === 7))
  assert.equal(august.weeks[0][0], null, '范围之前的补齐格为空')
  assert.equal(august.weeks[0][5].dateKey, '2026-08-01')
  assert.equal(august.weeks[0][5].day.hasObservations, false, '缺失日期补成无观测格')
  const augustColumn = august.weeks.findIndex((week) => week.some((cell) => cell?.dateKey === '2026-08-01'))
  assert.equal(august.months.find((month) => month.abbr === '8月').column, augustColumn)

  const range = { from: new Date(2026, 7, 7).getTime(), to: new Date(2026, 10, 8).getTime() }
  const grid = buildHeatGrid([], range)
  assert.equal(grid.months.map((month) => month.abbr).join(','), '8月,9月,10月,11月')
  const limited = buildHeatGrid([], range, undefined, undefined, { maxMonthLabels: 3 })
  assert.equal(limited.months.map((month) => month.abbr).join(','), '9月,10月,11月',
    '近三个月只保留目标跨度内的月份刻度')

  const month = buildMonthGrid([], augustRange)
  assert.equal(month.daysInMonth, 31)
  assert.equal(month.weeks.length, 6)
  assert.equal(month.weeks[0][5].dateKey, '2026-08-01', '单月网格同样从周一开始补齐')
  assert.equal(month.weeks.flat().filter(Boolean).length, 31, '单月只保留本月日期')

  const year = buildYearMatrix([], 2026)
  assert.equal(year.year, 2026)
  assert.equal(year.months.length, 12)
  assert.equal(year.months[1].days.length, 31, '2 月之外的月份仍有 31 个格位')
  assert.equal(year.months[1].days.at(-1), null, '2 月 29–31 日为 null 占位')
  assert.equal(year.bars.length, 12)
  assert.ok(year.bars.every((bar) => bar.activeMs === 0))
})

test('模型：热力图汇总只统计有观测的日期，并优先复用 Host summary', async () => {
  const { summarizeHeatDays, summarizeHeatFocus } = await loadClientModel()
  const days = [
    { dateKey: '2026-08-01', hasObservations: true, onlineMs: 10_000, activeMs: 5_000, taskMs: 1_000 },
    { dateKey: '2026-08-02', hasObservations: false, onlineMs: 99_000, activeMs: 99_000, taskMs: 99_000 },
    { dateKey: '2026-08-03', hasObservations: true, onlineMs: 20_000, activeMs: 15_000, taskMs: 2_000 },
  ]
  const summary = summarizeHeatDays(days)
  assert.equal(summary.onlineMs, 30_000)
  assert.equal(summary.activeMs, 20_000)
  assert.equal(summary.taskMs, 3_000)
  assert.equal(summary.activeDays, 2)
  assert.equal(summary.observedDays, 2)
  assert.equal(summary.dailyAverageActiveMs, 10_000)

  const focus = summarizeHeatFocus(days)
  assert.equal(focus.peakDay.dateKey, '2026-08-03')
  assert.equal(focus.peakDay.activeMs, 15_000)

  const hostSummary = {
    onlineMs: 1, activeMs: 2, taskMs: 3, activeDays: 4, observedDays: 5, dailyAverageActiveMs: 6,
    peak: { dateKey: '2026-07-31', activeMs: 7 },
  }
  const reused = summarizeHeatFocus(days, hostSummary)
  assert.equal(reused.onlineMs, 1)
  assert.equal(reused.observedDays, 5)
  assert.equal(reused.peakDay.dateKey, '2026-07-31')
  assert.equal(reused.peakDay.activeMs, 7)
})

test('模型：热力图范围解析为本地日历边界', async () => {
  const { resolveHeatRange } = await loadClientModel()
  const now = new Date(2026, 7, 15, 12, 30).getTime()

  const threeMonths = resolveHeatRange('3m', now)
  assert.equal(threeMonths.value, '3m')
  assert.equal(threeMonths.from, new Date(2026, 4, 15).getTime(), '往前三个日历月并保留日号')
  assert.equal(threeMonths.to, new Date(2026, 7, 16).getTime(), '终点是次日零点')

  const sixMonths = resolveHeatRange('6m', now)
  assert.equal(sixMonths.from, new Date(2026, 1, 15).getTime())

  const year = resolveHeatRange('year', now)
  assert.equal(year.from, new Date(2026, 0, 1).getTime())
  assert.equal(year.to, new Date(2027, 0, 1).getTime())

  const month = resolveHeatRange(9, now)
  assert.equal(month.month, 8)
  assert.equal(month.from, new Date(2026, 8, 1).getTime())
  assert.equal(month.to, new Date(2026, 9, 1).getTime())

  assert.equal(resolveHeatRange(13, now).value, '3m', '非法月份回落默认范围')
  assert.equal(resolveHeatRange(null, now).value, '3m')
})

test('模型：仪表盘归一化补齐缺字段并保留合法值', async () => {
  const { normalizeDashboard, normalizeBackfill } = await loadClientModel()
  const empty = normalizeDashboard(null)
  assert.equal(empty.period, 'day')
  assert.equal(empty.range, null)
  assert.equal(empty.onlineMs, 0)
  assert.equal(empty.taskRunning, false)
  assert.equal(empty.durationFormat, 'short', '缺省时长格式与设置默认值一致')
  assert.equal(empty.cycles.day.activeMs, 0)
  assert.equal(empty.workspaces.length, 0)
  assert.equal(empty.trend.length, 0)
  assert.equal(empty.backfill.status, 'unavailable')

  const value = normalizeDashboard({
    period: 'month',
    range: { from: 1, to: 2 },
    onlineMs: 10,
    activeMs: 'dirty',
    taskRunning: true,
    cycles: { week: { onlineMs: 7, taskCount: 3 } },
    workspaces: [{
      workspaceId: 'ws-1',
      workspaceTitle: '工作区',
      activeMs: 5,
      sessions: [{ sessionId: '', sessionTitle: '未命名', activeMs: 2 }],
    }],
    subagentTasks: [
      { parentSessionId: 'p-1', durationMs: 4 },
      { parentSessionId: '', durationMs: 9 },
    ],
    trend: [
      { key: 'b1', from: 10, to: 20, activeMs: 3 },
      { key: 'bad' },
    ],
    backfill: { status: 'done', eventId: 'e1', notices: [{ eventId: 'e1', total: 2 }] },
    durationFormat: 'zh',
  })
  assert.equal(value.period, 'month')
  assert.equal(value.onlineMs, 10)
  assert.equal(value.activeMs, 0, '非数字按零处理')
  assert.equal(value.taskRunning, true)
  assert.equal(value.cycles.week.onlineMs, 7)
  assert.equal(value.cycles.day.onlineMs, 0)
  assert.equal(value.workspaces[0].key, 'ws-1')
  assert.equal(value.workspaces[0].sessions[0].sessionId, '__unassigned_active_0')
  assert.equal(value.workspaces[0].sessions[0].hasSessionId, false)
  assert.equal(value.subagentTasks.length, 1, '没有父会话的子代理任务被丢弃')
  assert.equal(value.trend.length, 1, '缺 from/to 的趋势桶被丢弃')
  assert.equal(value.backfill.status, 'done')
  assert.equal(value.backfill.notices.length, 1)
  assert.equal(value.durationFormat, 'zh')

  const backfill = normalizeBackfill({ status: 'bogus', version: 3, notices: [{ eventId: '' }] })
  assert.equal(backfill.status, 'unavailable')
  assert.equal(backfill.version, 3)
  assert.equal(backfill.notices.length, 0)
})

test('模型：设置草稿与保存载荷共用同一套归一化', async () => {
  const { settingsDraft, settingsPayload } = await loadClientModel()
  const draft = settingsDraft({
    idleThresholdMinutes: 0,
    weekStartsOn: 7,
    durationFormat: 'bogus',
    sidebarDuration: 'task',
    sidebarDotPosition: 'end',
    language: 'en',
    timerPresetMinutes: 7 * 24 * 60 + 1,
  })
  assert.equal(draft.idleThresholdMinutes, '1', '空闲阈值夹取到 1–15')
  assert.equal(draft.weekStartsOn, '7')
  assert.equal(draft.durationFormat, 'short')
  assert.equal(draft.sidebarDuration, 'task')
  assert.equal(draft.sidebarDotPosition, 'end')
  assert.equal(draft.language, 'en')
  assert.equal(draft.timerPresetMinutes, null, '越界预设不进入草稿')

  const defaults = settingsDraft(null)
  assert.equal(defaults.idleThresholdMinutes, '5')
  assert.equal(defaults.weekStartsOn, '1')
  assert.equal(defaults.showSubagents, true)
  assert.equal(defaults.sidebarDotVisible, true)
  assert.equal(defaults.sidebarDotPosition, 'inline')
  assert.equal(defaults.language, 'zh')

  const payload = settingsPayload(draft)
  assert.equal(payload.idleThresholdMinutes, 1)
  assert.equal(payload.weekStartsOn, 7)
  assert.equal(payload.durationFormat, 'short')
  assert.equal(payload.timerPresetMinutes, 25, '缺省预设回落到 25 分钟')
  assert.equal(payload.sidebarShowName, false)
  assert.equal(payload.floatingShowClock, false)

  const maxMinutes = 7 * 24 * 60
  assert.equal(settingsPayload({ timerPresetMinutes: maxMinutes }).timerPresetMinutes, maxMinutes)
  assert.equal(settingsPayload({ timerPresetMinutes: maxMinutes + 1 }).timerPresetMinutes, 25)
})

test('模型：侧栏构成环、渐变与浮层共用同一份分段', async () => {
  const { sidebarRingSegments, sidebarRingGradient, buildSidebarTip } = await loadClientModel()
  const stats = {
    onlineMs: 60_000, activeMs: 30_000, taskMs: 10_000,
    running: false, activeRunning: false, taskRunning: false, receivedAt: 0,
  }
  const segments = sidebarRingSegments(stats)
  assert.equal(segments.map((segment) => segment.key).join(','), 'online,active,task')
  assert.equal(segments[0].share, 0.6)
  assert.ok(Math.abs(segments[2].from - 0.9) < 1e-9, '任务段从 90% 开始')
  assert.ok(Math.abs(segments[2].to - 1) < 1e-9, '任务段在 100% 收口')

  assert.equal(sidebarRingGradient(segments),
    'conic-gradient(var(--cs-ring-online) 0% 60%, var(--cs-active-dot) 60% 90%, var(--cs-task) 90% 100%)')
  assert.equal(sidebarRingGradient(sidebarRingSegments({})), 'conic-gradient(var(--cs-ring-track) 0% 100%)')

  const labels = { onlineLabel: '在线', activeLabel: '活跃', taskLabel: '任务' }
  const tip = buildSidebarTip(stats, (key) => labels[key] ?? key, 'hms')
  assert.equal(tip.kind, 'sidebar')
  assert.equal(tip.rows.map((row) => row.value).join(','), '0:01:00,0:00:30,0:00:10')
  assert.equal(tip.rows.map((row) => row.share).join(','), '60%,30%,10%')
})

test('模型：趋势/构成浮层与首屏占比圆环', async () => {
  const { buildTrendTip, buildCompositionTip, heroRingModel } = await loadClientModel()
  const labels = {
    activeLabel: '活跃', taskLabel: '任务', shareLabel: '占比', durationLabel: '时长',
    onlineLabel: '在线', activeShare: '活跃占比', taskShare: '任务占比',
    weekActiveShare: '本周活跃占比', monthActiveShare: '本月活跃占比',
  }
  const t = (key) => labels[key] ?? key

  const tip = buildTrendTip({ key: 'b1', from: new Date(2026, 7, 1, 9).getTime(), activeMs: 3_600_000, taskMs: 60_000 }, 'day', t, true, 'hms')
  assert.equal(tip.title, '09:00')
  assert.equal(tip.rows[0].value, '1:00:00')
  assert.equal(tip.rows[1].value, '0:01:00')
  assert.equal(buildTrendTip({ key: 'b2', activeMs: 0, taskMs: 0 }, 'day', t, true), null)

  const composition = buildCompositionTip({ key: 'w1', label: '工作区', ms: 1_800_000 }, 3_600_000, t, 'hms')
  assert.equal(composition.rows[0].value, '50%')
  assert.equal(composition.rows[1].value, '0:30:00')

  const data = { cycles: { day: { activeMs: 50, onlineMs: 100, taskMs: 25 }, week: { activeMs: 200, onlineMs: 400 }, month: {} } }
  assert.equal(heroRingModel(data, t, 'active').percent, 50)
  assert.equal(heroRingModel(data, t, 'task').percent, 25)
  assert.equal(heroRingModel(data, t, 'week').percent, 50)
  assert.equal(heroRingModel(data, t, 'month').percent, 0, '在线为零时占比为零')
  assert.equal(heroRingModel(data, t, 'task').tone, 'task')
})
