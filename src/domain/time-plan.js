import { localDayBounds, periodRange } from './periods.js'

/** 报告状态集合；Client 计划界面另有一份，跨半端契约测试负责对拍。 */
export const REPORT_STATES = ['completed', 'missed', 'inProgress', 'upcoming', 'canceled']
const MAX_REPORT_OFFSET = 10_000
const PLAN_VERSION = 1

function fail(code, message) {
  throw Object.assign(new Error(message), { code })
}

function dateKey(at) {
  return localDayBounds(at).dateKey
}

function localTimestamp(date, time = '00:00') {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(year, month - 1, day, hours, minutes).getTime()
}

function dayAfter(date, days = 1) {
  const value = new Date(localTimestamp(date))
  value.setDate(value.getDate() + days)
  return dateKey(value.getTime())
}

function isDate(value) {
  return typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/u.test(value) && dateKey(localTimestamp(value)) === value
}

function isTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(value)
}

function isSlot({ startTime, endTime }) {
  return isTime(startTime) && isTime(endTime) && startTime < endTime
}

function isTitle(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 100
}

function isId(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function hasWeekdays(value) {
  return Array.isArray(value) && value.length > 0 &&
    value.every((day) => Number.isInteger(day) && day >= 1 && day <= 7)
}

function matchesDate(version, date) {
  if (version.repeat === 'once') return version.date === date
  const weekday = new Date(localTimestamp(date)).getDay() || 7
  return version.weekdays.includes(weekday)
}

function dateItemKey(scheduleId, date) {
  return JSON.stringify([scheduleId, date])
}

function itemEntries(plan) {
  return plan.items.map((item) => [dateItemKey(item.scheduleId, item.date), item])
}

function countsFrom(items, from) {
  const counts = new Map()
  for (const { scheduleId, date } of items) {
    if (typeof scheduleId !== 'string' || typeof date !== 'string') return null
    if (date >= from) counts.set(scheduleId, (counts.get(scheduleId) ?? 0) + 1)
  }
  return counts
}

function itemIndex(plan) {
  const records = new Map(itemEntries(plan))
  let countedFrom
  let counts
  return {
    get(scheduleId, date) {
      return records.get(dateItemKey(scheduleId, date))
    },
    weeklySearchDays(from, ...scheduleIds) {
      // 连续查询同一起始日期时复用计数。时钟回拨后，有些安排要从将来生效的版本算起。
      if (countedFrom !== from) {
        counts = countsFrom(plan.items, from)
        countedFrom = from
      }
      let exceptions = 0
      if (counts) {
        for (const id of scheduleIds) exceptions += counts.get(id) ?? 0
      } else {
        // 未经解析的输入保留原比较顺序，避免单个安排的查找转换无关日期。
        const [id, editedId] = scheduleIds
        const matches = scheduleIds.length === 1
          ? (item) => item.scheduleId === id && item.date >= from
          : (item) => item.date >= from && (item.scheduleId === id || item.scheduleId === editedId)
        exceptions = plan.items.filter(matches).length
      }
      // 每周至少一次。编辑时双方都可能有单次取消或提前完成，每条多留一周。
      return 7 * (exceptions + 2)
    },
    replace(items, result) {
      if (!items.length) return plan
      const updates = new Map()
      for (const { scheduleId, date, title, startTime, endTime } of items) {
        const key = dateItemKey(scheduleId, date)
        // 与逐项替换一致，同一事项以最后一次写入的内容和顺序为准。
        updates.delete(key)
        updates.set(key, { scheduleId, date, title, startTime, endTime, ...result })
      }
      // 正常记录按索引插入顺序写回。若传入重复键，仍保留所有未替换的原记录。
      const entries = records.size === plan.items.length ? records : itemEntries(plan)
      const next = []
      for (const [key, item] of entries) {
        if (!updates.has(key)) next.push(item)
      }
      for (const item of updates.values()) next.push(item)
      return { ...plan, items: next }
    },
  }
}

export function emptyTimePlan() {
  return { version: PLAN_VERSION, schedules: [], items: [] }
}

function validVersion(version) {
  if (!version || !Number.isSafeInteger(version.effectiveAt) || !isDate(dateKey(version.effectiveAt)) ||
      !isTitle(version.title) || !isSlot(version)) return false
  if (version.stopped !== undefined && typeof version.stopped !== 'boolean') return false
  if (version.repeat === 'once') return isDate(version.date) && Array.isArray(version.weekdays) && version.weekdays.length === 0
  return version.repeat === 'weekly' && version.date === null && hasWeekdays(version.weekdays) &&
    new Set(version.weekdays).size === version.weekdays.length
}

function invalidPlan() {
  fail('INVALID_INPUT', '计划数据无效')
}

/** 旧备份与旧配置缺少计划字段时为空。所有计划日期与历史记录一起校验。 */
export function parseTimePlan(raw) {
  if (raw === undefined) return emptyTimePlan()
  if (!raw || raw.version !== PLAN_VERSION || !Array.isArray(raw.schedules) || !Array.isArray(raw.items)) invalidPlan()
  const ids = new Set()
  const requests = new Set()
  for (const schedule of raw.schedules) {
    if (!schedule || !isId(schedule.id) || ids.has(schedule.id) ||
        !Array.isArray(schedule.versions) || !schedule.versions.length) invalidPlan()
    ids.add(schedule.id)
    if (schedule.requestId !== undefined) {
      if (!isId(schedule.requestId) || requests.has(schedule.requestId)) invalidPlan()
      requests.add(schedule.requestId)
    }
    let prior = null
    for (const version of schedule.versions) {
      if (!validVersion(version) || prior?.stopped ||
          (prior && version.effectiveAt < prior.effectiveAt) ||
          (version.stopped && prior?.repeat !== 'weekly')) invalidPlan()
      prior = version
    }
  }

  const keys = new Set()
  for (const item of raw.items) {
    if (!item || !ids.has(item.scheduleId) || !isDate(item.date) || !isTitle(item.title) || !isSlot(item)) invalidPlan()
    const key = dateItemKey(item.scheduleId, item.date)
    if (keys.has(key)) invalidPlan()
    keys.add(key)
    for (const field of ['completed', 'canceled', 'claimed', 'followSchedule']) {
      if (item[field] !== undefined && typeof item[field] !== 'boolean') invalidPlan()
    }
    if ((item.canceled && (item.completed || item.claimed)) ||
        (item.followSchedule && (item.completed !== false || item.canceled || item.claimed))) invalidPlan()
  }
  return structuredClone(raw)
}

/** 相同标识的安排沿用本机版本。同一日期的本机记录也优先，包括主动撤销。 */
export function mergeTimePlans(current, imported) {
  const merged = parseTimePlan(current)
  const incoming = parseTimePlan(imported)
  const localSchedules = new Map(merged.schedules.map((schedule) => [schedule.id, schedule]))
  const ids = new Set(localSchedules.keys())
  const requests = new Set(merged.schedules.map((schedule) => schedule.requestId).filter(Boolean))
  for (const schedule of incoming.schedules) {
    if (ids.has(schedule.id) || requests.has(schedule.requestId)) continue
    merged.schedules.push(schedule)
    ids.add(schedule.id)
    if (schedule.requestId) requests.add(schedule.requestId)
  }
  const index = itemIndex(merged)
  for (const item of incoming.items) {
    if (!ids.has(item.scheduleId) || index.get(item.scheduleId, item.date)) continue
    const local = localSchedules.get(item.scheduleId)
    if (local) {
      const slot = versionOn(local, item.date)
      // 未勾选的历史事项也有本机时间和名称。旧备份只能补入同一事项的结果。
      if (!slot || slot.title !== item.title || slot.startTime !== item.startTime || slot.endTime !== item.endTime) continue
    }
    merged.items.push(item)
  }
  return merged
}

/** 每次修改都换掉当时还未开始的投影。已开始的版本在这一天锁定。 */
function versionOn(schedule, date) {
  let chosen = null
  for (const version of schedule.versions) {
    if (chosen && localTimestamp(date, chosen.startTime) <= version.effectiveAt) break
    const applies = !version.stopped && matchesDate(version, date) && version.effectiveAt <= localTimestamp(date, version.startTime)
    chosen = applies ? version : null
  }
  return chosen
}

function timeMinutes(value) {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

function slotBounds(date, { startTime, endTime }) {
  const startAt = localTimestamp(date, startTime)
  const endAt = localTimestamp(date, endTime)
  // 夏令时跳过本地时刻时，开始时间顺延。若结束也落在跳过的范围，保留可用时段。
  return { startAt, endAt: endAt > startAt ? endAt : startAt + (timeMinutes(endTime) - timeMinutes(startTime)) * 60_000 }
}

function itemOn(schedule, date, at, index) {
  const saved = index.get(schedule.id, date)
  const slot = saved && !saved.followSchedule ? saved : versionOn(schedule, date)
  if (!slot) return null
  const { startAt, endAt } = slotBounds(date, slot)
  let status = 'upcoming'
  if (slot.canceled) status = 'canceled'
  else if (slot.completed) status = 'completed'
  else if (at >= endAt) status = 'missed'
  else if (at >= startAt) status = 'inProgress'
  return {
    scheduleId: schedule.id, date, title: slot.title, startTime: slot.startTime, endTime: slot.endTime,
    startAt, endAt, status, reminderPending: status === 'inProgress' && !slot.claimed,
  }
}

function itemsOn(plan, date, at, index) {
  return plan.schedules.map((schedule) => itemOn(schedule, date, at, index))
    .filter(Boolean).sort((a, b) => a.startAt - b.startAt || a.endAt - b.endAt)
}

export function getPlanToday(plan, at) {
  const day = localDayBounds(at)
  const items = itemsOn(plan, day.dateKey, at, itemIndex(plan))
  let nextCheckAt = day.to
  for (const item of items) {
    if (item.startAt > at) nextCheckAt = Math.min(nextCheckAt, item.startAt)
    if (item.endAt > at) nextCheckAt = Math.min(nextCheckAt, item.endAt)
  }
  return { now: at, date: day.dateKey, items, nextCheckAt }
}

function nextDateFor(schedule, at, index) {
  const latest = schedule.versions.at(-1)
  if (latest.stopped) return null
  if (latest.repeat === 'once') {
    return itemOn(schedule, latest.date, at, index)?.status === 'upcoming' ? latest.date : null
  }
  const start = dateKey(Math.max(at, latest.effectiveAt))
  const days = index.weeklySearchDays(start, schedule.id)
  for (let offset = 0; offset < days; offset += 1) {
    const date = dayAfter(start, offset)
    if (itemOn(schedule, date, at, index)?.status === 'upcoming') return date
  }
  return null
}

export function getPlanSchedules(plan, at) {
  const index = itemIndex(plan)
  const schedules = []
  for (const schedule of plan.schedules) {
    const nextDate = nextDateFor(schedule, at, index)
    if (!nextDate) continue
    schedules.push({ id: schedule.id, ...scheduleFields(schedule.versions.at(-1)), nextDate })
  }
  schedules.sort((a, b) => a.nextDate.localeCompare(b.nextDate) || a.startTime.localeCompare(b.startTime))
  return { now: at, date: dateKey(at), schedules }
}

function emptyCounts() {
  return Object.fromEntries(REPORT_STATES.map((state) => [state, 0]))
}

export function getPlanReport(plan, input, at, weekStartsOn) {
  const { period, offset } = input ?? {}
  if (!['week', 'month'].includes(period) || !Number.isSafeInteger(offset) || offset > 0 || offset < -MAX_REPORT_OFFSET) {
    fail('INVALID_INPUT', '报告范围无效')
  }
  const now = new Date(at)
  const shifted = period === 'week'
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7 * offset)
    : new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const range = periodRange(period, shifted.getTime(), { weekStartsOn })
  const fromDate = dateKey(range.periodStart)
  const toDate = dateKey(range.periodEnd - 1)
  if (!isDate(fromDate) || !isDate(toDate)) fail('INVALID_INPUT', '报告日期超出范围')
  const totals = emptyCounts()
  const days = []
  const items = []
  const index = itemIndex(plan)
  for (let cursor = range.periodStart; cursor < range.periodEnd; cursor = localDayBounds(cursor).to) {
    const date = dateKey(cursor)
    const row = { date, ...emptyCounts() }
    for (const item of itemsOn(plan, date, at, index)) {
      row[item.status] += 1
      totals[item.status] += 1
      items.push(item)
    }
    days.push(row)
  }
  const judged = totals.completed + totals.missed
  return { period, offset, fromDate, toDate, totals, completionRate: judged ? totals.completed / judged : null, days, items }
}

function draftVersion(input, at) {
  if (!input || !isTitle(input.title) || !isSlot(input) || !['once', 'weekly'].includes(input.repeat)) {
    fail('INVALID_INPUT', '安排内容无效')
  }
  const once = input.repeat === 'once'
  if (once && (!isDate(input.date) || localTimestamp(input.date, input.startTime) <= at)) {
    fail('INVALID_INPUT', '开始时间必须晚于当前时间')
  }
  if (!once && !hasWeekdays(input.weekdays)) fail('INVALID_INPUT', '至少选择一个星期几')
  return {
    effectiveAt: at, title: input.title.trim(), startTime: input.startTime, endTime: input.endTime,
    repeat: input.repeat, date: once ? input.date : null,
    weekdays: once ? [] : [...new Set(input.weekdays)].sort((a, b) => a - b),
  }
}

function scheduleFields({ title, startTime, endTime, repeat, date, weekdays }) {
  return { title, startTime, endTime, repeat, date, weekdays }
}

/** 只检查本次将真正产生的日期事项；一次性日期直接取日历键。 */
export function checkPlanOverlap(plan, input, at) {
  if (input?.id === undefined && input?.requestId && plan.schedules.some((row) => row.requestId === input.requestId)) return { overlaps: [] }
  const proposed = draftVersion(input, at)
  const editing = plan.schedules.find((row) => row.id === input.id)
  const projection = { id: input.id ?? '', versions: [...(editing?.versions ?? []), proposed] }
  const index = itemIndex(plan)
  const today = dateKey(at)
  const overlaps = []
  for (const other of plan.schedules) {
    if (other.id === input.id) continue
    const candidates = new Set()
    if (proposed.repeat === 'once') candidates.add(proposed.date)
    else {
      const anchors = new Set([today])
      let hasWeekly = false
      for (const version of other.versions) {
        if (version.repeat === 'once') candidates.add(version.date)
        else hasWeekly = true
        if (version.effectiveAt > at) anchors.add(dateKey(version.effectiveAt))
      }
      if (hasWeekly) {
        const days = index.weeklySearchDays(today, other.id, input.id)
        for (const anchor of anchors) {
          for (let offset = 0; offset < days; offset += 1) candidates.add(dayAfter(anchor, offset))
        }
      }
    }
    for (const date of [...candidates].sort()) {
      if (date < today || versionOn(projection, date) !== proposed) continue
      const existing = itemOn(other, date, at, index)
      const contender = itemOn(projection, date, at, index)
      if (!existing || !contender || existing.status === 'canceled' ||
          !['upcoming', 'inProgress'].includes(contender.status)) continue
      if (Math.max(contender.startAt, existing.startAt, at) < Math.min(contender.endAt, existing.endAt)) {
        overlaps.push({ scheduleId: other.id, title: existing.title, date, startTime: existing.startTime, endTime: existing.endTime })
        break
      }
    }
  }
  return { overlaps }
}

/** 会话入口在 Host 本地解释相对日期，并在同一次写锁内检查和创建。 */
export function addTimePlanSchedule(plan, input, at, newId) {
  const { title, startTime, endTime, date, weekdays, requestId, confirmOverlap = false } = input ?? {}
  if ((date === undefined) === (weekdays === undefined) || typeof confirmOverlap !== 'boolean') {
    fail('INVALID_INPUT', '请选择一个日期或指定重复的星期，并使用明确的重叠确认状态')
  }
  const once = date !== undefined
  const today = dateKey(at)
  const localDate = date === 'today' ? today : date === 'tomorrow' ? dayAfter(today) : date
  // 工具调用标识由模型提供方给出。同一标识带来不同安排时仍须分别创建。
  const saveRequestId = requestId === undefined ? undefined
    : JSON.stringify([requestId, title, startTime, endTime, localDate, weekdays, confirmOverlap])
  const existing = saveRequestId === undefined ? null : plan.schedules.find((row) => row.requestId === saveRequestId)
  if (existing) {
    return { result: { status: 'created', schedule: { id: existing.id, ...scheduleFields(existing.versions[0]) } } }
  }
  const draft = { action: 'save', title, startTime, endTime, date: localDate, weekdays, requestId: saveRequestId,
    repeat: once ? 'once' : 'weekly' }
  if (!confirmOverlap) {
    const { overlaps } = checkPlanOverlap(plan, draft, at)
    if (overlaps.length) {
      return { result: { status: 'overlap', proposal: scheduleFields(draftVersion(draft, at)), overlaps } }
    }
  }
  const next = applyTimePlanAction(plan, draft, at, newId)
  const created = next.schedules.at(-1)
  return { next, result: { status: 'created', schedule: { id: created.id, ...scheduleFields(created.versions[0]) } } }
}

function requireEditablePlan(schedule, at, index) {
  if (!schedule) fail('NOT_FOUND', '安排不存在')
  if (at < schedule.versions.at(-1).effectiveAt || !nextDateFor(schedule, at, index)) {
    fail('ITEM_LOCKED', '该安排已无法修改')
  }
}

/** 返回同一对象表示确认操作已生效，调用方可以跳过写盘。 */
export function applyTimePlanAction(plan, input, at, newId) {
  const action = input?.action
  if (!['save', 'stop', 'setCompleted', 'cancel'].includes(action)) fail('INVALID_INPUT', '操作无效')
  const index = itemIndex(plan)
  if (action === 'save') {
    if (input.requestId !== undefined && !isId(input.requestId)) fail('INVALID_INPUT', '请求标识无效')
    if (input.id === undefined && input.requestId && plan.schedules.some((row) => row.requestId === input.requestId)) return plan
    const version = draftVersion(input, at)
    if (input.id !== undefined) {
      const schedule = plan.schedules.find((row) => row.id === input.id)
      requireEditablePlan(schedule, at, index)
      return { ...plan, schedules: plan.schedules.map((row) => row === schedule ? { ...schedule, versions: [...schedule.versions, version] } : row) }
    }
    const id = newId()
    if (!isId(id) || plan.schedules.some((row) => row.id === id)) fail('INVALID_INPUT', '安排标识无效')
    const schedule = { id, versions: [version], ...(input.requestId ? { requestId: input.requestId } : {}) }
    return { ...plan, schedules: [...plan.schedules, schedule] }
  }

  const schedule = plan.schedules.find((row) => row.id === input.scheduleId)
  if (!schedule) fail('NOT_FOUND', '安排不存在')
  if (action === 'stop') {
    const latest = schedule.versions.at(-1)
    if (latest.stopped) return plan
    if (latest.repeat !== 'weekly') fail('ITEM_LOCKED', '此安排只执行一次')
    requireEditablePlan(schedule, at, index)
    const stopped = { ...latest, effectiveAt: at, stopped: true }
    return { ...plan, schedules: plan.schedules.map((row) => row === schedule ? { ...schedule, versions: [...schedule.versions, stopped] } : row) }
  }

  if (!isDate(input.date)) fail('INVALID_INPUT', '日期无效')
  const item = itemOn(schedule, input.date, at, index)
  if (!item) fail('NOT_FOUND', '事项不存在')
  if (action === 'cancel') {
    if (item.status === 'canceled') return plan
    if (item.status !== 'upcoming') fail('ITEM_LOCKED', '该事项无法取消')
    return index.replace([item], { canceled: true })
  }

  if (typeof input.completed !== 'boolean') fail('INVALID_INPUT', '完成状态无效')
  if (input.date !== dateKey(at) || item.status === 'canceled') fail('ITEM_LOCKED', '该事项无法修改')
  if ((item.status === 'completed') === input.completed) return plan
  const claimed = index.get(item.scheduleId, item.date)?.claimed === true
  // 保留撤销本身以便备份去重。提前撤销后，名称和时间重新跟随安排。
  const followSchedule = !input.completed && !claimed && at < item.startAt
  return index.replace([item], { completed: input.completed, claimed, followSchedule })
}

export function claimPlanReminders(plan, at) {
  const date = dateKey(at)
  const index = itemIndex(plan)
  const items = itemsOn(plan, date, at, index).filter((item) => item.reminderPending)
  return { plan: index.replace(items, { claimed: true }), items }
}
