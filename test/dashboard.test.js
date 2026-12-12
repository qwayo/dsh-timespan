/**
 * 票 04：日/周/月仪表盘的领域行为测试。
 *
 * 用假时钟与内存域注入 presence / session 事件，通过公共查询入口断言结果。
 * 性能回归用例在内存域统计读取次数。时间一律用本地时间构造，避免依赖机器时区。
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDshTimespanDomain } from '../src/domain/dsh-timespan-domain.js'
import { createMemoryDomain } from './helpers/memory-domain.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** 按 Host 本地时区构造时间戳；month 为 1–12。 */
function localTime(year, month, day, hour = 0, minute = 0) {
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime()
}

function createFakeClock(now, uptimeMs = 0) {
  return {
    nowMs: now,
    uptimeMsValue: uptimeMs,
    now() {
      return this.nowMs
    },
    uptimeMs() {
      return this.uptimeMsValue
    },
  }
}

function foregroundPresence(at, overrides = {}) {
  return {
    at,
    clientId: 'client-1',
    visible: true,
    focused: true,
    lastInteractionAt: at,
    sessionId: 'session-1',
    sessionTitle: '会话一',
    workspaceId: 'workspace-1',
    workspaceTitle: '工作区一',
    foregroundRunning: false,
    ...overrides,
  }
}

async function addTurn(service, sessionId, turn, start, end, header = {}) {
  await service.recordSessionEvent({
    sessionId,
    header,
    event: { type: 'turn/start', time: start, data: { turn } },
  })
  await service.recordSessionEvent({
    sessionId,
    header,
    event: { type: 'turn/end', time: end, data: { turn, reason: { kind: 'completed' } } },
  })
}

/** 取某一天所在周的周一 00:00（本地时区）。 */
function mondayOf(timestamp) {
  const at = new Date(timestamp)
  const offset = (at.getDay() + 6) % 7
  return new Date(at.getFullYear(), at.getMonth(), at.getDate() - offset, 0, 0, 0, 0).getTime()
}

test('日周期：跨午夜的在线与任务区间按本地午夜裁剪', async () => {
  const now = localTime(2026, 11, 5, 0, 30)
  const clock = createFakeClock(now, 2 * HOUR)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()
  await addTurn(service, 'session-1', 1, localTime(2026, 11, 4, 23, 30), localTime(2026, 11, 5, 0, 30))

  const stats = service.queryStats({ period: 'day', view: 'dashboard' })
  assert.equal(stats.range.from, localTime(2026, 11, 5, 0, 0))
  assert.equal(stats.range.to, now)
  assert.equal(stats.onlineMs, 30 * MINUTE, '今天只计入午夜之后的在线时长')
  assert.equal(stats.taskMs, 30 * MINUTE, '跨午夜任务只计入今天那一半')
  assert.equal(stats.taskCount, 1)

  const full = service.queryStats({ from: localTime(2026, 11, 4, 22, 0), to: localTime(2026, 11, 5, 1, 0) })
  assert.equal(full.onlineMs, 2 * HOUR)
  assert.equal(full.taskMs, HOUR, '显式范围不被午夜切断')
})

test('周周期：周一为周起始，跨周区间按周一零点裁剪', async () => {
  const monday = mondayOf(localTime(2026, 11, 4, 12, 0))
  const now = monday + 30 * MINUTE
  const at = new Date(monday)
  const sunday = new Date(at.getFullYear(), at.getMonth(), at.getDate() - 1, 23, 0, 0, 0).getTime()
  const clock = createFakeClock(now, 2 * HOUR)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()
  await addTurn(service, 'session-1', 1, sunday, monday + HOUR)

  const stats = service.queryStats({ period: 'week', view: 'dashboard' })
  assert.equal(stats.range.from, monday)
  assert.equal(stats.range.to, now)
  assert.equal(stats.onlineMs, 30 * MINUTE)
  assert.equal(stats.taskMs, 30 * MINUTE)
  assert.equal(stats.trend.length, 7)

  const sundayBased = service.queryStats({ period: 'week', weekStartsOn: 7, view: 'dashboard' })
  assert.equal(
    sundayBased.range.from,
    new Date(at.getFullYear(), at.getMonth(), at.getDate() - 1, 0, 0, 0, 0).getTime(),
    '周起始可配置，票 06 的设置能立即改变边界',
  )
})

test('月周期：跨月区间按月初零点裁剪', async () => {
  const now = localTime(2026, 11, 1, 0, 30)
  const clock = createFakeClock(now, 3 * HOUR)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()
  await addTurn(service, 'session-1', 1, localTime(2026, 10, 31, 23, 0), localTime(2026, 11, 1, 1, 0))

  const stats = service.queryStats({ period: 'month', view: 'dashboard' })
  assert.equal(stats.range.from, localTime(2026, 11, 1, 0, 0))
  assert.equal(stats.range.to, now)
  assert.equal(stats.onlineMs, 30 * MINUTE)
  assert.equal(stats.taskMs, 30 * MINUTE)

  // 显式范围查询时把时钟推到任务结束之后，才能看到完整的跨月区间。
  clock.nowMs = localTime(2026, 11, 1, 1, 0)
  const full = service.queryStats({ from: localTime(2026, 10, 31, 22, 0), to: localTime(2026, 11, 1, 2, 0) })
  assert.equal(full.taskMs, 2 * HOUR, '显式范围不被月初切断')
})

test('趋势桶：日按小时、周按天、月按当月天数，双系列与范围自洽', async () => {
  const now = localTime(2026, 11, 4, 10, 30)
  const clock = createFakeClock(now, 0)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()
  await addTurn(service, 'session-1', 1, localTime(2026, 11, 4, 3, 10), localTime(2026, 11, 4, 3, 40))

  const day = service.queryStats({ period: 'day', view: 'dashboard' })
  assert.equal(day.trend.length, 24)
  assert.equal(day.trend[3].from, localTime(2026, 11, 4, 3, 0))
  assert.equal(day.trend[3].to, localTime(2026, 11, 4, 4, 0))
  assert.equal(day.trend[3].taskMs, 30 * MINUTE)
  assert.equal(day.trend[3].activeMs, 0)
  assert.equal(
    day.trend.reduce((sum, bucket) => sum + bucket.taskMs, 0),
    day.taskMs,
    '各桶任务时长之和等于整个范围的实际占用',
  )

  const week = service.queryStats({ period: 'week', view: 'dashboard' })
  assert.equal(week.trend.length, 7)
  assert.equal(week.trend[0].from, mondayOf(now))

  const month = service.queryStats({ period: 'month', view: 'dashboard' })
  assert.equal(month.trend.length, 30, '2026 年 11 月有 30 天')
  assert.equal(month.trend[0].from, localTime(2026, 11, 1, 0, 0))
})

test('趋势桶：时区跳变使小时桶起点回退时，仍按每个桶自身的边界统计', async (t) => {
  const previous = process.env.TZ
  t.after(() => {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  })
  // Casey 当地在 00:01 跳过三小时。构造不存在的 01:00 会落到 04:00。
  process.env.TZ = 'Antarctica/Casey'
  const at = (hour, minute = 0) => localTime(2020, 10, 4, hour, minute)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock: createFakeClock(at(10)) })
  await addTurn(service, 'session', 1, at(4, 10), at(4, 30))

  const { trend } = service.queryStats({ period: 'day', view: 'dashboard' })
  assert.equal(trend[4].taskMs, 20 * MINUTE)
  for (const { from, to, taskMs } of trend) {
    assert.equal(taskMs, service.queryStats({ from, to }).taskMs)
  }
})

test('工作区→会话明细：两种口径、占比、最近活动与会话展开自洽', async () => {
  const t0 = localTime(2026, 11, 4, 10, 0)
  const clock = createFakeClock(t0, 0)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()

  // 前 2 分钟归工作区一，之后 2 分钟归工作区二；每 30 秒一次心跳维持活跃。
  for (let at = t0; at < t0 + 2 * MINUTE; at += 30_000) {
    clock.nowMs = at
    await service.recordPresence(foregroundPresence(at))
  }
  const second = {
    sessionId: 'session-2',
    sessionTitle: '会话二',
    workspaceId: 'workspace-2',
    workspaceTitle: '工作区二',
  }
  for (let at = t0 + 2 * MINUTE; at < t0 + 4 * MINUTE; at += 30_000) {
    clock.nowMs = at
    await service.recordPresence(foregroundPresence(at, second))
  }
  clock.nowMs = t0 + 4 * MINUTE
  await service.recordPresence(foregroundPresence(clock.nowMs, { ...second, visible: false }))

  await addTurn(service, 'session-1', 1, t0, t0 + 10 * MINUTE, {
    workspaceId: 'workspace-1',
    workspaceTitle: '工作区一',
    sessionTitle: '会话一',
  })
  await addTurn(service, 'session-2', 1, t0, t0 + 5 * MINUTE, {
    ...second,
  })

  clock.nowMs = t0 + 20 * MINUTE
  const stats = service.queryStats({ period: 'day', view: 'dashboard' })

  assert.equal(stats.activeMs, 4 * MINUTE, '总览活跃按时间并集')
  assert.equal(stats.activeSumMs, 4 * MINUTE, '明细活跃按会话求和')
  assert.equal(stats.taskMs, 10 * MINUTE, '总览任务按时间并集（实际占用）')
  assert.equal(stats.taskSumMs, 15 * MINUTE, '明细任务按会话求和（累计工时）')
  assert.equal(stats.taskCount, 2)

  assert.equal(stats.workspaces.length, 2)
  const [first, secondRow] = stats.workspaces
  assert.equal(first.workspaceId, 'workspace-1')
  assert.equal(first.activeMs, 2 * MINUTE)
  assert.equal(first.taskMs, 10 * MINUTE)
  assert.equal(first.taskCount, 1)
  assert.ok(Math.abs(first.share - 10 / 15) < 1e-9, '占比基于累计工时')
  assert.equal(first.lastActivityAt, t0 + 10 * MINUTE)
  assert.equal(first.sessions.length, 1)
  assert.equal(first.sessions[0].sessionId, 'session-1')
  assert.equal(first.sessions[0].activeMs, 2 * MINUTE)
  assert.equal(first.sessions[0].taskMs, 10 * MINUTE)
  assert.equal(first.sessions[0].taskCount, 1)

  assert.equal(secondRow.workspaceId, 'workspace-2')
  assert.equal(secondRow.activeMs, 2 * MINUTE)
  assert.equal(secondRow.taskMs, 5 * MINUTE)
  assert.equal(secondRow.lastActivityAt, t0 + 5 * MINUTE)
  assert.ok(Math.abs(secondRow.share - 5 / 15) < 1e-9)

  assert.equal(
    stats.workspaces.reduce((sum, row) => sum + row.taskMs, 0),
    stats.taskSumMs,
    '工作区明细之和等于累计工时',
  )
  assert.equal(
    stats.workspaces.reduce((sum, row) => sum + row.activeMs, 0),
    stats.activeSumMs,
    '工作区活跃之和等于活跃累计',
  )
  const hourBucket = stats.trend[10]
  assert.equal(hourBucket.taskMs, 10 * MINUTE)
  assert.equal(hourBucket.activeMs, 4 * MINUTE)
})

test('工作区明细：会话按最近活动倒序，旧的大任务会话不会压在刚用过的会话前面', async () => {
  const t0 = localTime(2026, 11, 6, 9, 0)
  const clock = createFakeClock(t0 + 3 * HOUR, 3 * HOUR)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()

  const workspace = { workspaceId: 'workspace-1', workspaceTitle: '工作区一' }
  await addTurn(service, 'session-old', 1, t0, t0 + 30 * MINUTE, {
    ...workspace,
    sessionTitle: '较早的大任务会话',
  })
  await addTurn(service, 'session-new', 1, t0 + 2 * HOUR, t0 + 2 * HOUR + 10 * MINUTE, {
    ...workspace,
    sessionTitle: '最近使用的会话',
  })

  const stats = service.queryStats({ period: 'day', view: 'details' })
  assert.deepEqual(
    stats.workspaces[0].sessions.map((session) => session.sessionId),
    ['session-new', 'session-old'],
    '统计范围扩大后仍按最近活动排序，而不是只按累计任务时长排序',
  )
})

test('空数据：仪表盘返回空工作区与全零趋势，不抛错', async () => {
  const clock = createFakeClock(localTime(2026, 11, 4, 10, 0), 0)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()

  const stats = service.queryStats({ period: 'day', view: 'dashboard' })
  assert.deepEqual(stats.workspaces, [])
  assert.equal(stats.trend.length, 24)
  assert.ok(stats.trend.every((bucket) => bucket.activeMs === 0 && bucket.taskMs === 0))
  assert.equal(stats.taskMs, 0)
  assert.equal(stats.taskCount, 0)
  assert.equal(stats.taskSumMs, 0)
  assert.equal(stats.activeSumMs, 0)
})

test('周期卡：一次查询同时给出今日/本周/本月三个周期的活跃与任务', async () => {
  const now = localTime(2026, 11, 4, 10, 30)
  const clock = createFakeClock(now, 0)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()
  await addTurn(service, 'session-1', 1, localTime(2026, 11, 4, 9, 0), localTime(2026, 11, 4, 9, 30))
  await addTurn(service, 'session-1', 2, localTime(2026, 11, 3, 9, 0), localTime(2026, 11, 3, 9, 40))
  await addTurn(service, 'session-1', 3, localTime(2026, 10, 15, 9, 0), localTime(2026, 10, 15, 9, 20))

  const stats = service.queryStats({ period: 'day', view: 'dashboard' })
  assert.equal(stats.cycles.day.taskMs, 30 * MINUTE)
  assert.equal(stats.cycles.week.taskMs, 70 * MINUTE, '本周含 11-03 与 11-04 两段')
  assert.equal(stats.cycles.month.taskMs, 70 * MINUTE, '本月不含 10-15')
  assert.equal(stats.cycles.day.from, localTime(2026, 11, 4, 0, 0))
  assert.equal(stats.cycles.week.from, mondayOf(now))
  assert.equal(stats.cycles.month.from, localTime(2026, 11, 1, 0, 0))
  assert.equal(stats.cycles.week.taskCount, 2)
})

test('仪表盘：两张表各取一次快照，只有主明细读取任务分段', (t) => {
  const clock = createFakeClock(localTime(2026, 12, 1, 10, 30))
  const tables = { intervals: new Map(), tasks: new Map() }
  const segmentReads = []
  // 周二恰逢月初，周一的任务只出现在本周卡片。今天的任务跨两个小时桶。
  for (const [sessionId, start] of [
    ['monday', localTime(2026, 11, 30, 9)],
    ['today', localTime(2026, 12, 1, 9, 50)],
  ]) {
    const end = start + 20 * MINUTE
    const segments = [{ type: 'tool', start: start + MINUTE, end }]
    // 只记录实际遍历分段的会话，浅拷贝任务时不计数。
    segments[Symbol.iterator] = () => {
      segmentReads.push(sessionId)
      return segments.values()
    }
    tables.intervals.set(sessionId, { sessionId, type: 'active', start, end: start + MINUTE })
    tables.tasks.set(sessionId, { sessionId, turn: 1, start, end, segments })
  }
  const memory = createMemoryDomain()
  const domain = { ...memory, table: (name) => tables[name] ?? memory.table(name) }
  const intervalReads = t.mock.method(tables.intervals, 'entries')
  const taskReads = t.mock.method(tables.tasks, 'entries')
  const service = createDshTimespanDomain({ domain, clock })

  const stats = service.queryStats({ period: 'day', view: 'dashboard' })
  assert.equal(stats.tasks[0].toolMs, 19 * MINUTE)
  assert.equal(stats.trend[9].taskMs, 10 * MINUTE)
  assert.equal(stats.trend[10].taskMs, 10 * MINUTE)
  assert.equal(stats.cycles.week.activeMs, 2 * MINUTE)
  assert.equal(stats.cycles.month.activeMs, MINUTE)
  assert.equal(stats.cycles.week.taskMs, 40 * MINUTE)
  assert.equal(stats.cycles.month.taskMs, 20 * MINUTE)
  assert.deepEqual({
    intervals: intervalReads.mock.callCount(),
    tasks: taskReads.mock.callCount(),
    segments: segmentReads,
  }, { intervals: 1, tasks: 1, segments: ['today'] })

  // 当前日之外的会话仍可按 ID 匹配，但当天另一会话的分段不应再被读取。
  const filtered = service.queryStats({ period: 'day', view: 'dashboard', session: 'monday', filterById: true })
  assert.equal(filtered.filters.session.status, 'matched')
  assert.equal(filtered.taskCount, 0)
  assert.equal(filtered.cycles.week.taskCount, 1)
  assert.equal(filtered.cycles.week.taskMs, 20 * MINUTE)
  assert.equal(filtered.cycles.week.activeMs, MINUTE)
  assert.equal(intervalReads.mock.callCount(), 2)
  assert.equal(taskReads.mock.callCount(), 2)
  assert.deepEqual(segmentReads, ['today'])
})

test('仪表盘：历史明细与当前趋势、周期卡分别裁剪，只给截止时间也保留历史', async () => {
  const now = localTime(2026, 12, 1, 10, 30)
  const clock = createFakeClock(now - 30_000, HOUR - 30_000)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()
  await service.recordPresence(foregroundPresence(clock.nowMs))
  clock.nowMs = now
  clock.uptimeMsValue = HOUR
  const from = localTime(2026, 10, 15, 9)
  const to = from + 15 * MINUTE
  await addTurn(service, 'history', 1, from - MINUTE, to + MINUTE)
  await addTurn(service, 'today', 1, now - 5 * MINUTE, now)

  for (const [range, minutes] of [[{ from, to }, 15], [{ to }, 16]]) {
    const stats = service.queryStats({ ...range, period: 'day', view: 'dashboard' })
    assert.deepEqual(stats.tasks.map((task) => task.sessionId), ['history'])
    assert.equal(stats.taskMs, minutes * MINUTE)
    assert.equal(stats.onlineMs, 0)
    assert.equal(stats.activeMs, 0)
    assert.equal(stats.activeRunning, true, '当前的活跃状态不受历史查询范围影响')
    assert.equal(stats.trend[10].activeMs, 30_000)
    assert.equal(stats.trend[10].taskMs, 5 * MINUTE)
    assert.equal(stats.cycles.day.onlineMs, HOUR)
    assert.equal(stats.cycles.month.taskMs, 5 * MINUTE)
  }
})

test('任务边界：仪表盘计入触及窗口两端的任务，回顾按半开窗口取样', async () => {
  const from = localTime(2026, 12, 1)
  const now = from + HOUR
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock: createFakeClock(now) })
  await service.start()
  await addTurn(service, 'ending', 1, from - MINUTE, from)
  await addTurn(service, 'instant', 1, from, from)
  await service.recordSessionEvent({ sessionId: 'starting', event: { type: 'turn/start', time: now, data: { turn: 1 } } })

  const stats = service.queryStats({ period: 'day', view: 'dashboard' })
  assert.equal(stats.taskCount, 3)
  assert.equal(stats.cycles.day.taskCount, 3)
  assert.equal(stats.cycles.day.taskRunning, true)
  assert.equal(stats.cycles.day.taskMs, 0)
  assert.ok(stats.trend.every((bucket) => bucket.taskMs === 0))
  const analysis = service.queryAnalysisInput({ period: 'day', at: now })
  assert.deepEqual(analysis.sessions.map((session) => session.sessionId), ['instant'])
})

test('summary 视图：侧边栏读取保持轻量，不携带趋势与工作区', async () => {
  const clock = createFakeClock(localTime(2026, 11, 4, 10, 0), 0)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()

  const stats = service.queryStats({ period: 'day' })
  assert.equal(stats.range.from, localTime(2026, 11, 4, 0, 0))
  assert.ok(Number.isFinite(stats.activeMs))
  assert.equal(stats.trend, undefined)
  assert.equal(stats.workspaces, undefined)
})

test('details 视图：返回工作区与会话明细，跳过趋势和周期卡计算', async () => {
  const now = localTime(2026, 11, 4, 10, 30)
  const clock = createFakeClock(now, 0)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()
  await addTurn(service, 'session-1', 1, localTime(2026, 11, 4, 9, 0), localTime(2026, 11, 4, 9, 30), {
    workspaceId: 'workspace-1', workspaceTitle: '工作区一',
  })
  await addTurn(service, 'session-1', 2, localTime(2026, 10, 15, 9, 0), localTime(2026, 10, 15, 9, 20))

  const details = service.queryStats({ from: localTime(2026, 11, 4, 0, 0), view: 'details' })
  assert.equal(details.range.from, localTime(2026, 11, 4, 0, 0))
  assert.equal(details.range.to, now)
  assert.equal(details.taskCount, 1, '只统计今天这一段任务')
  assert.equal(details.workspaces.length, 1)
  assert.equal(details.workspaces[0].sessions.length, 1)
  assert.equal(details.trend, undefined, '明细不计算趋势桶')
  assert.equal(details.cycles, undefined, '明细不计算周期卡')
  assert.ok(Array.isArray(details.subagentTasks), '明细仍带子代理任务摘要')
})

test('只有活跃、没有任务的会话也出现在明细里，未归属活跃不被丢弃', async () => {
  const t0 = localTime(2026, 11, 4, 11, 0)
  const clock = createFakeClock(t0, 0)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()

  // 没有选择会话时的前台活跃：会话与工作区都为空，且没有任何任务记录。
  const unassigned = {
    sessionId: null,
    sessionTitle: null,
    workspaceId: null,
    workspaceTitle: null,
  }
  for (let at = t0; at < t0 + 2 * MINUTE; at += 30_000) {
    clock.nowMs = at
    await service.recordPresence(foregroundPresence(at, unassigned))
  }
  clock.nowMs = t0 + 2 * MINUTE
  await service.recordPresence(foregroundPresence(clock.nowMs, { ...unassigned, visible: false }))

  clock.nowMs = t0 + 10 * MINUTE
  const stats = service.queryStats({ period: 'day', view: 'dashboard' })

  assert.equal(stats.activeMs, 2 * MINUTE)
  assert.equal(stats.taskCount, 0)
  assert.equal(stats.workspaces.length, 1)
  const group = stats.workspaces[0]
  assert.equal(group.workspaceId, null)
  assert.equal(group.taskMs, 0)
  assert.equal(group.activeMs, 2 * MINUTE, '工作区活跃仍计入这段无会话的活跃')
  assert.equal(group.sessions.length, 1, '只有活跃、没有任务的会话仍占一行')
  assert.equal(group.sessions[0].sessionId, null)
  assert.equal(group.sessions[0].activeMs, 2 * MINUTE)
})

/**
 * 任务构成按边界扫描一遍就算完：分段再多也不会退化成逐段两两比较。
 * 旧写法在每个基本区间上对全部分段做覆盖判断，分段上千的任务要跑几十毫秒；
 * 趋势桶与逐日序列每个桶都会重算一次，整页就会卡在「正在读取时长统计」。
 */
test('任务构成：两万条分段的任务单次算完，四段之和仍等于窗口时长', async () => {
  const t0 = localTime(2026, 11, 4, 9, 0)
  const clock = createFakeClock(t0 + 3 * HOUR, 3 * HOUR)
  const service = createDshTimespanDomain({ domain: createMemoryDomain(), clock })
  await service.start()

  // 首尾相接的模型/工具分段铺满整段任务，末尾再叠一段工具与一段等待，
  // 用来验证「等待 > 工具 > 模型」的优先级没有被优化改掉。
  const segments = []
  let at = t0
  for (let index = 0; index < 20_000; index += 1) {
    const length = 200 + (index % 4) * 100
    segments.push({ type: index % 3 === 0 ? 'tool' : 'model', start: at, end: at + length })
    at += length
  }
  const taskEnd = at
  segments.push({ type: 'tool', start: taskEnd - 4_000, end: taskEnd - 2_000 })
  segments.push({ type: 'wait', start: taskEnd - 4_000, end: taskEnd - 3_000 })

  await service.importData({
    format: 'dsh-timespan-export',
    version: 1,
    exportedAt: t0,
    intervals: [],
    tasks: [{
      id: 'session-big_t1',
      key: 'session-big:1',
      sessionId: 'session-big',
      turn: 1,
      parentSessionId: null,
      origin: null,
      workspaceId: 'workspace-1',
      workspaceTitle: '工作区一',
      sessionTitle: '会话一',
      start: t0,
      end: taskEnd,
      endReason: 'completed',
      modelMs: 0,
      toolMs: 0,
      waitMs: 0,
      otherMs: 0,
      hasBreakdown: true,
      approximate: false,
      lastEventAt: taskEnd,
      lastEventUptime: null,
      startedUptime: null,
      segments,
      source: 'live',
    }],
  })

  const began = performance.now()
  const stats = service.queryStats({ from: t0, to: taskEnd })
  const elapsed = performance.now() - began
  const row = stats.tasks[0]

  assert.equal(row.durationMs, taskEnd - t0)
  assert.equal(row.waitMs, 1_000, '等待压过工具：重叠的 1 秒只计入等待')
  assert.equal(row.otherMs, 0, '分段铺满整段任务，没有「其他」')
  assert.equal(
    row.modelMs + row.toolMs + row.waitMs + row.otherMs,
    row.durationMs,
    '四段之和恒等于窗口时长',
  )
  assert.ok(elapsed < 150, `两万条分段的单次查询应在 150ms 内完成，实际 ${elapsed.toFixed(1)}ms`)
})
