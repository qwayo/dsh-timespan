import test from 'node:test'
import assert from 'node:assert/strict'
import { createDshTimespanDomain } from '../src/domain/dsh-timespan-domain.js'
import { registerDshTimespanRpc } from '../src/host/rpc.js'
import { registerTimespanPlanTool } from '../src/host/tool.js'
import { createMemoryDomain } from './helpers/memory-domain.js'

function harness() {
  let at = new Date(2026, 11, 1, 9, 0).getTime()
  const domain = createMemoryDomain()
  const service = createDshTimespanDomain({ domain, clock: { now: () => at, uptimeMs: () => 0 } })
  let route
  const connection = { fetch: { register(value) { route = value; return () => {} } } }
  registerDshTimespanRpc({ get: () => connection }, service)
  const call = async (method, payload = {}) => {
    const response = await route.fetch(new Request('http://localhost/api/dsh-timespan', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'client-request', rpcId: 'plan-test', payload: { method, payload } }),
    }))
    return (await response.json()).result
  }
  return { call, domain, service, setTime: value => { at = value } }
}

const plan = (title, startTime, endTime) => ({ action: 'save', title, startTime, endTime, repeat: 'once', date: '2026-12-01' })
const unwrap = result => { assert.equal(result.ok, true, JSON.stringify(result)); return result.value }

test('计划 RPC 串行保存，错误不污染后续写入', async () => {
  const { call } = harness()
  const results = await Promise.all([
    call('changePlan', plan('第一项', '10:00', '11:00')),
    call('changePlan', plan('第二项', '12:00', '13:00')),
  ])
  results.forEach(unwrap)
  assert.equal(unwrap(await call('getPlanSchedules')).schedules.length, 2)
  assert.equal((await call('changePlan', plan('', '12:00', '13:00'))).ok, false)
  assert.equal(unwrap(await call('getPlanSchedules')).schedules.length, 2)
  assert.equal((await call('getPlanReport', { period: 'week', offset: 1 })).ok, false)
  assert.ok(unwrap(await call('getPlanReport', { period: 'week', offset: 0 })))
  assert.ok(Array.isArray(unwrap(await call('checkPlanOverlap', plan('重叠', '10:30', '11:30'))).overlaps))
})

test('Agent 新增的安排与仪表盘 RPC 同源，重复调用保留同一安排', async () => {
  const { call, service } = harness()
  let tool
  registerTimespanPlanTool({ tools: { register: (definition) => { tool = definition } } }, service)
  const exec = (callId) => ({ callId, agent: { session: { id: 'sample' } }, signal: new AbortController().signal })
  const request = { title: '写周报', date: 'today', startTime: '14:00', endTime: '15:00' }
  const value = await tool.execute(request, exec('create-once'))
  assert.deepEqual(value.schedule, { id: value.schedule.id, ...request, date: '2026-12-01', repeat: 'once', weekdays: [] })
  assert.equal(value.status, 'created')
  assert.match(tool.output.render(request, value)[0].text, /已新增安排.*2026-12-01.*写周报/u)
  assert.deepEqual(await tool.execute(request, exec('create-once')), value)

  const daily = await tool.execute({ ...request, title: '练习', date: undefined, weekdays: [1, 2, 3, 4, 5, 6, 7],
    startTime: '19:00', endTime: '20:00' }, exec('create-once'))
  assert.equal(daily.status, 'created')
  assert.notEqual(daily.schedule.id, value.schedule.id, '提供方复用调用标识时仍能保存不同安排')
  assert.equal(daily.schedule.repeat, 'weekly')
  assert.deepEqual(unwrap(await call('getPlanToday')).items.map(({ scheduleId }) => scheduleId), [value.schedule.id, daily.schedule.id])
  assert.equal(unwrap(await call('getPlanReport', { period: 'week', offset: 0 })).totals.upcoming, 7)

  const invalid = await tool.execute({ ...request, weekdays: [1], confirmOverlap: true }, exec('invalid'))
  assert.equal(invalid.status, 'invalid')
  await assert.rejects(tool.execute({ ...request, date: 'tomorrow' }, { signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.equal(unwrap(await call('getPlanSchedules')).schedules.length, 2)
})

test('会话新增计划在同一写入队列检查重叠，等待确认的调用不写盘', async () => {
  const { call, service } = harness()
  let tool
  registerTimespanPlanTool({ tools: { register: (definition) => { tool = definition } } }, service)
  const first = { title: '第一项', date: 'tomorrow', startTime: '10:00', endTime: '11:00' }
  const second = { ...first, title: '第二项', startTime: '10:30', endTime: '11:30' }
  const [created, conflict] = await Promise.all([tool.execute(first), tool.execute(second)])
  assert.equal(created.status, 'created')
  assert.equal(conflict.status, 'overlap')
  assert.equal(conflict.proposal.date, '2026-12-02')
  assert.deepEqual(conflict.overlaps, [{ scheduleId: created.schedule.id, title: '第一项', date: '2026-12-02',
    startTime: '10:00', endTime: '11:00' }])
  assert.match(tool.output.render(second, conflict)[0].text, /等待用户确认后再保存/u)
  assert.equal(unwrap(await call('getPlanSchedules')).schedules.length, 1)
  const confirmed = await tool.execute({ ...second, date: conflict.proposal.date, confirmOverlap: true })
  assert.equal(confirmed.status, 'created')
  assert.equal(unwrap(await call('getPlanSchedules')).schedules.length, 2)
})

test('备份自动合并计划，旧备份保留计划，音效只随设置恢复，清空覆盖计划', async () => {
  const source = harness()
  unwrap(await source.call('changePlan', plan('来源', '10:00', '11:00')))
  unwrap(await source.call('setSettings', { planSound: false }))
  const backup = JSON.parse(unwrap(await source.call('exportData', { format: 'json' })).content)
  assert.ok(backup.timePlan)
  const target = harness()
  unwrap(await target.call('changePlan', plan('本地', '12:00', '13:00')))
  assert.deepEqual(unwrap(await target.call('importData', backup)).plan, { schedules: 1, items: 0 })
  assert.equal(unwrap(await target.call('getPlanSchedules')).schedules.length, 2)
  assert.equal(unwrap(await target.call('getSettings')).planSound, true)
  const legacy = { ...backup }; delete legacy.timePlan
  unwrap(await target.call('importData', legacy))
  assert.equal(unwrap(await target.call('getPlanSchedules')).schedules.length, 2)
  unwrap(await target.call('importData', { ...backup, restoreSettings: true }))
  assert.equal(unwrap(await target.call('getSettings')).planSound, false)
  const bad = await target.call('importData', { ...backup, timePlan: null })
  assert.equal(bad.ok, false)
  assert.equal(bad.error.code, 'invalid-time-plan')
  assert.equal(unwrap(await target.call('getPlanSchedules')).schedules.length, 2)
  const cleared = unwrap(await target.call('clearData'))
  assert.equal(cleared.planSchedulesRemoved, 2)
  assert.equal(cleared.planItemsRemoved, 0)
  assert.equal(unwrap(await target.call('getPlanSchedules')).schedules.length, 0)
  assert.equal(unwrap(await target.call('getSettings')).planSound, false)
})

test('并发领取提醒最多一次且计划音效独立', async () => {
  const { call, setTime } = harness()
  unwrap(await call('changePlan', plan('提醒', '10:00', '11:00')))
  unwrap(await call('setSettings', { planSound: false, timerSound: true }))
  setTime(new Date(2026, 11, 1, 10, 0).getTime())
  const values = (await Promise.all([call('claimPlanReminders'), call('claimPlanReminders')])).map(unwrap)
  assert.equal(values.reduce((sum, value) => sum + value.items.length, 0), 1)
  assert.ok(values.every(value => value.sound === false))
})
