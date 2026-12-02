import test from 'node:test'
import assert from 'node:assert/strict'
import { createDshTimespanDomain } from '../src/domain/dsh-timespan-domain.js'
import { registerDshTimespanRpc } from '../src/host/rpc.js'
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
