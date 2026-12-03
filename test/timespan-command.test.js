import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDshTimespanDomain } from '../src/domain/dsh-timespan-domain.js'
import { registerTimespanCommand } from '../src/host/command.js'
import { createMemoryDomain } from './helpers/memory-domain.js'

async function setup() {
  const initial = new Date(2026, 10, 22, 10).getTime()
  let now = initial
  let invocations = 0
  const service = createDshTimespanDomain({
    domain: createMemoryDomain(),
    clock: { now: () => now, uptimeMs: () => now - initial },
  })
  await service.start()
  let command
  registerTimespanCommand({ commands: { register: (definition) => { command = definition } } }, service, {
    getWorkspaceId: (session) => session.workspaceId,
  })
  return {
    service,
    advance: (ms) => { now += ms },
    event: (sessionId, type, header) => service.recordSessionEvent({
      sessionId, header, event: { type, time: now, data: { turn: 1, reason: 'completed' } },
    }),
    run: (rawInput, id = 'real-session') => command.handler({
      agent: { session: { id, workspaceId: 'project' } },
      commandId: `command-${++invocations}`,
      rawInput,
      signal: new AbortController().signal,
    }),
  }
}

test('/timespan 查询使用接收命令的真实会话 ID，空会话不按同名标题回退', async () => {
  const { event, advance, run } = await setup()
  await event('real-session', 'turn/start', { sessionTitle: 'empty-session', workspaceId: 'project', workspaceTitle: 'My project' })
  advance(35_000)
  await event('real-session', 'turn/end')
  const sameSession = await run(' stats session')
  assert.equal(sameSession.kind, 'success')
  assert.match(sameSession.text, /累计/)
  assert.match(sameSession.text, /任务 0m 35s/)
  assert.doesNotMatch(sameSession.text, /在线/)

  const emptySession = await run(' stats session', 'empty-session')
  assert.equal(emptySession.kind, 'success')
  assert.match(emptySession.text, /暂无时长记录/)
  assert.doesNotMatch(emptySession.text, /0m 35s/)

  const grouped = await run(' stats today --workspace="My project" --group-by session')
  assert.equal(grouped.kind, 'success')
  assert.match(grouped.text, /empty-session · 活跃/)
  assert.equal((await run(' stats session --session Other')).kind, 'error')
  assert.equal((await run(' stats --from 2026-02-31')).kind, 'error')
})

test('/timespan 共享手动计时的状态护栏，回顾只返回预选范围', async () => {
  const { run, service, advance } = await setup()
  assert.match((await run('')).text, /\/timespan review/)
  assert.equal((await run(' timer 8d')).kind, 'error')
  assert.equal((await run(' timer 25m')).kind, 'success')
  assert.equal((await service.getTimer()).remainingMs, 25 * 60_000)
  assert.equal((await run(' timer start')).kind, 'error')
  advance(1_000)
  assert.match((await run(' timer pause')).text, /已暂停/)
  advance(4_000)
  assert.equal((await service.getTimer()).remainingMs, 25 * 60_000 - 1_000)
  assert.equal((await run(' timer resume')).kind, 'success')
  assert.equal((await run(' timer stop')).kind, 'success')
  assert.equal((await service.getTimer()).status, 'completed')
  assert.equal((await run(' review today')).kind, 'error')
  assert.equal((await run(' review')).text, '回顾范围为当前会话，请核对范围后生成。')
})

test('/timespan plan 以 Host 当地日期保存一次性安排，并支持每天和选定星期', async () => {
  const { run, service } = await setup()
  assert.match((await run(' plan')).text, /\/timespan plan add/)
  assert.match((await run(' plan add today 14:00 15:00 "写周报 草稿"')).text, /2026-11-22 14:00–15:00 · 写周报 草稿/)
  assert.match((await run(' plan add tomorrow 08:00 08:30 回顾')).text, /2026-11-23 08:00–08:30/)
  assert.match((await run(' plan add daily 18:00 19:00 读书')).text, /每天 18:00–19:00/)
  assert.match((await run(' plan add 1,3,5 19:30 20:00 练习')).text, /周一, 周三, 周五/)
  for (const invalid of ['today 06:00 07:00 过期', 'daily 23:59 00:00 跨天', '2026-02-31 14:00 15:00 日期', '0 14:00 15:00 重复日']) {
    assert.equal((await run(' plan add ' + invalid)).kind, 'error')
  }
  const { schedules } = service.getPlanSchedules()
  assert.equal(schedules.length, 4)
  assert.equal(schedules.find(({ title }) => title === '写周报 草稿').repeat, 'once')
  assert.deepEqual(schedules.find(({ title }) => title === '读书').weekdays, [1, 2, 3, 4, 5, 6, 7])
})

test('/timespan plan 重叠时显示冲突，用户再带确认参数保存', async () => {
  const { run, service } = await setup()
  assert.equal((await run(' plan add today 14:00 15:00 写周报')).kind, 'success')
  const conflict = await run(' plan add today 14:30 16:00 复盘')
  assert.equal(conflict.kind, 'error')
  assert.match(conflict.text, /14:00–15:00 · 写周报/)
  assert.match(conflict.text, /--confirm-overlap/)
  assert.match(conflict.text, /日期参数请用 2026-11-22/)
  assert.deepEqual(service.getPlanToday().items.map(({ title }) => title), ['写周报'])
  const confirmed = await run(' plan add --confirm-overlap 2026-11-22 14:30 16:00 复盘')
  assert.equal(confirmed.kind, 'success')
  assert.deepEqual(service.getPlanToday().items.map(({ title }) => title), ['写周报', '复盘'])

  await service.setSettings({ language: 'en' })
  assert.match((await run(' plan')).text, /<start HH:MM> <end HH:MM> <title>/)
  assert.match((await run(' plan add daily 07:00 08:00 Reading')).text, /Schedule added · Daily/)
})

test('会话浮窗只投影当前实时任务，完成后回到空状态', async () => {
  const { service, event, advance } = await setup()
  await event('real-session', 'turn/start')
  advance(1_500)
  assert.equal(service.getRunningTask('other'), null)
  assert.equal(service.getRunningTask('real-session').elapsedMs, 1_500)
  await event('real-session', 'turn/end')
  assert.equal(service.getRunningTask('real-session'), null)
})
