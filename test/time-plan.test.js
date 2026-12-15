import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyTimePlanAction, checkPlanOverlap, claimPlanReminders, emptyTimePlan, getPlanReport,
  getPlanSchedules, getPlanToday, mergeTimePlans, parseTimePlan,
} from '../src/domain/time-plan.js'

const at = (day, hour = 0, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()
const weekly = { action: 'save', title: '读书', startTime: '10:00', endTime: '11:00', repeat: 'weekly', weekdays: [1, 2, 3, 4, 5, 6, 7] }
const once = (date) => ({ ...weekly, repeat: 'once', date })
const create = (input = weekly) => applyTimePlanAction(emptyTimePlan(), input, at(1), () => 'a')
const toggle = (plan, time, date, completed) =>
  applyTimePlanAction(plan, { action: 'setCompleted', scheduleId: 'a', date, completed }, time)

test('重复安排编辑保留已经开始的事项和离线期间的历史', () => {
  let plan = create()
  plan = applyTimePlanAction(plan, { ...weekly, id: 'a', title: '写作' }, at(2, 12))
  const report = getPlanReport(plan, { period: 'week', offset: 0 }, at(3), 1)
  assert.equal(report.items.find((item) => item.date === '2026-12-02').title, '读书')
  assert.equal(report.items.find((item) => item.date === '2026-12-03').title, '写作')
})

test('编辑不保留当天尚未开始的旧事项，停止后不会认领旧提醒', () => {
  const original = { ...weekly, weekdays: [2, 3], startTime: '15:00', endTime: '16:00' }
  let plan = create(original)
  plan = applyTimePlanAction(plan, { ...weekly, id: 'a', weekdays: [3], title: '周三写作' }, at(1, 12))
  assert.deepEqual(getPlanToday(plan, at(1, 12)).items, [])
  assert.equal(getPlanSchedules(plan, at(1, 12)).schedules[0].nextDate, '2026-12-02')
  plan = applyTimePlanAction(plan, { action: 'stop', scheduleId: 'a' }, at(1, 13))
  assert.deepEqual(claimPlanReminders(plan, at(1, 15)).items, [])
  assert.deepEqual(getPlanToday(plan, at(2, 10)).items, [])
  assert.throws(() => applyTimePlanAction(plan, { ...original, id: 'a' }, at(2)), { code: 'ITEM_LOCKED' })
})

test('认领仅覆盖当前时段，跳过提前完成的事项，同一事项只认领一次', () => {
  let plan = create()
  assert.deepEqual(claimPlanReminders(plan, at(1, 9)).items, [])
  assert.equal(getPlanToday(plan, at(1, 9)).nextCheckAt, at(1, 10))
  plan = toggle(plan, at(1, 9), '2026-12-01', true)
  assert.deepEqual(claimPlanReminders(plan, at(1, 10, 20)).items, [])
  const first = claimPlanReminders(plan, at(2, 10, 20))
  assert.equal(first.items.length, 1)
  assert.equal(claimPlanReminders(first.plan, at(2, 10, 30)).items.length, 0)
  assert.equal(claimPlanReminders(first.plan, at(3, 11)).items.length, 0)
  assert.equal(getPlanToday(first.plan, at(3, 11)).items[0].status, 'missed')
})

test('批量认领按时段顺序替换当天事项，保留同一安排其他日期的记录', () => {
  let plan = claimPlanReminders(create(), at(1, 10)).plan
  plan = applyTimePlanAction(plan, { action: 'cancel', scheduleId: 'a', date: '2026-12-03' }, at(2))
  const kept = plan.items
  const date = '2026-12-02'
  plan = toggle(plan, at(2, 8), date, true)
  plan = toggle(plan, at(2, 8), date, false)
  plan = applyTimePlanAction(plan, { ...weekly, id: 'a', title: '写作' }, at(2, 9))
  plan = applyTimePlanAction(plan, { ...weekly, title: '晨练', startTime: '09:30' }, at(2, 9), () => 'b')

  const before = structuredClone(plan)
  const first = claimPlanReminders(plan, at(2, 10))
  assert.deepEqual(plan, before)
  assert.deepEqual(first.items.map((item) => item.scheduleId), ['b', 'a'])
  assert.deepEqual(first.plan.items, [
    ...kept,
    { scheduleId: 'b', date, title: '晨练', startTime: '09:30', endTime: '11:00', claimed: true },
    { scheduleId: 'a', date, title: '写作', startTime: '10:00', endTime: '11:00', claimed: true },
  ])
  const retry = claimPlanReminders(first.plan, at(2, 10, 1))
  assert.deepEqual(retry.items, [])
  assert.strictEqual(retry.plan, first.plan)
})

test('提前完成、补勾及撤销只允许在事项当天', () => {
  let plan = create()
  plan = toggle(plan, at(2), '2026-12-02', true)
  assert.equal(getPlanToday(plan, at(2)).items[0].status, 'completed')
  plan = toggle(plan, at(2, 12), '2026-12-02', false)
  assert.equal(getPlanToday(plan, at(2, 12)).items[0].status, 'missed')
  plan = toggle(plan, at(2, 12, 15), '2026-12-02', true)
  assert.equal(getPlanToday(plan, at(2, 12, 15)).items[0].status, 'completed')
  assert.throws(() => toggle(plan, at(3), '2026-12-02', false), { code: 'ITEM_LOCKED' })
})

test('提前撤销保留本机结果，重新跟随可编辑的时间', () => {
  let plan = create(once('2026-12-02'))
  const beforeUndo = toggle(plan, at(2), '2026-12-02', true)
  plan = toggle(beforeUndo, at(2), '2026-12-02', false)
  plan = mergeTimePlans(plan, beforeUndo)
  assert.equal(getPlanToday(plan, at(2)).items[0].status, 'upcoming')
  plan = applyTimePlanAction(plan, { ...once('2026-12-02'), id: 'a', title: '修改', startTime: '10:30' }, at(2))
  assert.equal(getPlanToday(plan, at(2)).items[0].title, '修改')
  assert.equal(getPlanToday(plan, at(2)).items[0].startTime, '10:30')
  plan = applyTimePlanAction(plan, { action: 'cancel', scheduleId: 'a', date: '2026-12-02' }, at(2))
  assert.equal(getPlanToday(plan, at(2)).items[0].status, 'canceled')
  assert.throws(() => applyTimePlanAction(plan, { ...weekly, id: 'a' }, at(2)), { code: 'ITEM_LOCKED' })
})

test('远期一次性安排仍可见、可提示重叠', () => {
  const draft = once('2030-01-01')
  const plan = create(draft)
  assert.equal(getPlanSchedules(plan, at(1)).schedules[0].nextDate, '2030-01-01')
  assert.equal(checkPlanOverlap(plan, draft, at(1)).overlaps[0].date, '2030-01-01')
})

test('只提示实际产生的重叠，且纳入正在进行中的时段', () => {
  const plan = create(once('2026-12-01'))
  const time = at(1, 10, 30)
  const started = { ...weekly, weekdays: [2], startTime: '10:15', endTime: '11:15' }
  assert.deepEqual(checkPlanOverlap(plan, started, time).overlaps, [])
  assert.equal(checkPlanOverlap(plan, { ...started, startTime: '10:45' }, time).overlaps[0].date, '2026-12-01')
  assert.equal(checkPlanOverlap(plan, { ...started, startTime: '11:00' }, time).overlaps.length, 0)
})

test('重复安排跨过连续多周的完成和取消，编辑时考虑双方的计划事项', () => {
  const tuesday = { ...weekly, weekdays: [2] }
  const now = at(1, 9)
  let plan = create(tuesday)
  plan = applyTimePlanAction(plan, { ...tuesday, title: '写作' }, at(1), () => 'b')
  plan = toggle(plan, now, '2026-12-01', true)
  for (const [scheduleId, date] of [['a', '2026-12-08'], ['a', '2026-12-15'], ['b', '2026-12-22'], ['b', '2026-12-29']]) {
    plan = applyTimePlanAction(plan, { action: 'cancel', scheduleId, date }, now)
  }

  assert.deepEqual(getPlanSchedules(plan, now).schedules.map(({ id, nextDate }) => [id, nextDate]), [
    ['b', '2026-12-01'], ['a', '2026-12-22'],
  ])
  assert.deepEqual(checkPlanOverlap(plan, { ...tuesday, id: 'a' }, now).overlaps, [
    { scheduleId: 'b', title: '写作', date: '2027-01-05', startTime: '10:00', endTime: '11:00' },
  ])
})

test('时钟回拨后，先查询将来生效的安排不会漏掉其他安排较早的取消', () => {
  const tuesday = { ...weekly, weekdays: [2] }
  let plan = applyTimePlanAction(emptyTimePlan(), tuesday, at(23), () => 'future')
  plan = applyTimePlanAction(plan, tuesday, at(1), () => 'a')
  for (const date of ['2026-12-01', '2026-12-08', '2026-12-15']) {
    plan = applyTimePlanAction(plan, { action: 'cancel', scheduleId: 'a', date }, at(1))
  }
  assert.deepEqual(getPlanSchedules(plan, at(1)).schedules.map(({ id, nextDate }) => [id, nextDate]), [
    ['a', '2026-12-22'], ['future', '2026-12-29'],
  ])
})

test('按安排查找先匹配标识，检查重叠仍先比较日期', () => {
  const now = at(1)
  const plan = applyTimePlanAction(create(), once('2026-12-03'), now, () => 'b')
  const edit = { ...weekly, id: 'a', title: '写作' }
  const item = { scheduleId: 'b', date: { toString: null }, title: '读书', startTime: '10:00', endTime: '11:00' }
  const raw = { ...plan, items: [item] }
  assert.throws(() => parseTimePlan(raw), { code: 'INVALID_INPUT', message: '计划数据无效' })
  assert.deepEqual(getPlanSchedules(raw, now), getPlanSchedules(plan, now))
  assert.deepEqual(applyTimePlanAction(raw, edit, now).schedules, applyTimePlanAction(plan, edit, now).schedules)
  assert.throws(() => checkPlanOverlap(raw, weekly, now), TypeError)

  const bothWeekly = applyTimePlanAction(raw, { ...weekly, id: 'b' }, now)
  assert.throws(() => getPlanSchedules(bothWeekly, now), TypeError)
  assert.throws(() => applyTimePlanAction(bothWeekly, { ...weekly, id: 'b' }, now), TypeError)
})

test('报告按本地周期和日期统计，未来与取消不计入完成率', () => {
  let plan = create()
  plan = toggle(plan, at(1), '2026-12-01', true)
  plan = applyTimePlanAction(plan, { action: 'cancel', scheduleId: 'a', date: '2026-12-04' }, at(1))
  const report = getPlanReport(plan, { period: 'week', offset: 0 }, at(3, 10), 1)
  assert.equal(report.fromDate, '2026-11-30')
  assert.equal(report.toDate, '2026-12-06')
  assert.deepEqual(report.totals, { completed: 1, missed: 1, inProgress: 1, upcoming: 2, canceled: 1 })
  assert.equal(report.completionRate, 0.5)
  const past = getPlanReport(plan, { period: 'month', offset: -1 }, at(3), 1)
  assert.equal(past.fromDate, '2026-11-01')
  assert.equal(past.days.length, 30)
  assert.equal(past.completionRate, null)
})

test('拒绝损坏的备份和非法报告偏移', () => {
  const plan = create()
  const duplicate = structuredClone(plan)
  duplicate.schedules.push(structuredClone(duplicate.schedules[0]))
  assert.throws(() => parseTimePlan(duplicate), { code: 'INVALID_INPUT' })

  const malformedTime = structuredClone(plan)
  malformedTime.schedules[0].versions[0].startTime = ['10:00']
  assert.throws(() => parseTimePlan(malformedTime), { code: 'INVALID_INPUT' })
  assert.throws(() => applyTimePlanAction(emptyTimePlan(), { ...weekly, startTime: ['10:00'] }, at(1), () => 'a'), { code: 'INVALID_INPUT' })

  const orphan = structuredClone(plan)
  orphan.items.push({ scheduleId: 'missing', date: '2026-12-02', title: '事项', startTime: '10:00', endTime: '11:00' })
  assert.throws(() => parseTimePlan(orphan), { code: 'INVALID_INPUT' })

  const reversed = structuredClone(plan)
  reversed.schedules[0].versions.push({ ...reversed.schedules[0].versions[0], effectiveAt: at(1) - 1 })
  assert.throws(() => parseTimePlan(reversed), { code: 'INVALID_INPUT' })
  assert.throws(() => getPlanReport(plan, { period: 'week', offset: -Infinity }, at(3), 1), { code: 'INVALID_INPUT' })
})

test('创建重试与导入按请求标识去重', () => {
  const draft = { ...weekly, requestId: 'same' }
  const local = create(draft)
  assert.strictEqual(applyTimePlanAction(local, draft, at(1), () => 'b'), local)
  let foreign = applyTimePlanAction(emptyTimePlan(), draft, at(1), () => 'b')
  foreign = applyTimePlanAction(foreign, { action: 'setCompleted', scheduleId: 'b', date: '2026-12-02', completed: true }, at(2))
  assert.deepEqual(mergeTimePlans(local, foreign), local)
})

test('导入只补充匹配的日期事项结果，本机已开始时段和名称优先', () => {
  const local = create({ ...weekly, startTime: '15:00', endTime: '16:00' })
  const variant = applyTimePlanAction(local, { ...weekly, id: 'a', title: '其他备份的事项' }, at(1, 9))
  const backup = claimPlanReminders(variant, at(1, 10)).plan
  const report = getPlanToday(mergeTimePlans(local, backup), at(1, 17))
  assert.equal(report.items[0].title, '读书')
  assert.equal(report.items[0].startTime, '15:00')
  assert.equal(report.items[0].status, 'missed')

  const matching = toggle(local, at(1, 16), '2026-12-01', true)
  assert.equal(getPlanToday(mergeTimePlans(local, matching), at(1, 17)).items[0].status, 'completed')
})
