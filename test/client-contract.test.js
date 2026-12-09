/**
 * 跨半端规则契约测试：把 Host 纯模块与 Client 实现放进同一进程逐值对拍。
 *
 * Host 与 Client 是同一插件的两半，零构建让它们无法共享运行时模块，因此一批
 * 业务规则在两边各写了一份。两边的单元测试各自断言字面值，只改一边时测试仍然
 * 全绿，漂移是静默的（ADR-0009）。这里用同一组输入同时调用两份实现，要求输出
 * 完全一致；任一侧改错一位，契约测试就会变红。
 *
 * 只比较规则落点，不改运行时行为：Client 侧通过原有装载入口运行真实源码，
 * 不复制实现逻辑。
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

import {
  DEFAULT_DURATION_FORMAT,
  DURATION_FORMATS,
  formatDurationByPreset,
  normalizeDurationFormat as hostNormalizeDurationFormat,
} from '../src/domain/duration-format.js'
import { MAX_COUNTDOWN_MS } from '../src/domain/manual-timer.js'
import { normalizeSettings } from '../src/domain/settings.js'
import { REPORT_STATES as HOST_REPORT_STATES } from '../src/domain/time-plan.js'
import { createTestReact, loadClientFunctions } from './helpers/load-client.js'

/** 设置页卡片与预览行统一使用的示例值：2:48:16。 */
const SAMPLE_MS = 2 * 3_600_000 + 48 * 60_000 + 16_000

/** 时长格式的边界值：零、不足一秒、不足一分钟、整点、跨 24 小时与非法数值。 */
const DURATION_MS_VALUES = [
  0,
  999,
  1_000,
  59_999,
  60_000,
  3_599_999,
  3_600_000,
  SAMPLE_MS,
  24 * 3_600_000,
  25 * 3_600_000 + 61_000,
  -1,
  -1_000,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
]

/** 合法预设之外还要覆盖大小写、旧值与各种非字符串脏值。 */
const DURATION_FORMAT_VALUES = [
  ...DURATION_FORMATS,
  '',
  'HMS',
  'clock',
  'zh-CN',
  'short ',
  null,
  undefined,
  7,
  {},
  [],
]

const label = (value) => JSON.stringify(value) ?? String(value)

/** 从 client.plan.js 取出报告状态常量；只替换返回语句，不改文件本身。 */
async function loadClientReportStates() {
  const source = await readFile(new URL('../client.plan.js', import.meta.url), 'utf8')
  let states
  const window = {
    __ModuleLoader__: {
      load({ factory }) {
        states = factory(() => createTestReact()).REPORT_STATES
      },
    },
  }
  vm.runInNewContext(source.replace('return { createPlanUi }', 'return { createPlanUi, REPORT_STATES }'), { window, clearTimeout })
  return states
}

test('契约：Client formatDuration 与 Host formatDurationByPreset 逐值一致', async () => {
  const { formatDuration } = await loadClientFunctions()
  assert.equal(typeof formatDuration, 'function', 'Client 时长格式化入口必须可加载')

  for (const ms of DURATION_MS_VALUES) {
    for (const format of DURATION_FORMAT_VALUES) {
      assert.equal(
        formatDuration(ms, format),
        formatDurationByPreset(ms, format),
        `ms=${label(ms)} format=${label(format)} 的时长输出在两半之间漂移`,
      )
    }
  }

  // 缺省参数也必须落到同一个预设，而不是只在显式传参时一致。
  for (const ms of DURATION_MS_VALUES) {
    assert.equal(formatDuration(ms), formatDurationByPreset(ms), `ms=${label(ms)} 的缺省格式在两半之间漂移`)
  }
})

test('契约：Client 与 Host 的时长格式白名单一致', async () => {
  const { normalizeDurationFormat } = await loadClientFunctions()
  assert.equal(typeof normalizeDurationFormat, 'function', 'Client 格式名归一化入口必须可加载')

  for (const format of DURATION_FORMAT_VALUES) {
    assert.equal(
      normalizeDurationFormat(format),
      hostNormalizeDurationFormat(format),
      `format=${label(format)} 的归一化结果在两半之间漂移`,
    )
  }
  assert.equal(normalizeDurationFormat(undefined), DEFAULT_DURATION_FORMAT, '两侧的默认格式必须是同一个预设')
})

test('契约：空闲阈值归一化落点一致', async () => {
  const { settingsDraft } = await loadClientFunctions()
  assert.equal(typeof settingsDraft, 'function', 'Client 设置草稿入口必须可加载')

  // 1 与 15 是允许边界，0 与 16 越界后收敛到边界；非数字串回落到默认值。
  for (const value of [1, 5, 15, 0, 16, '5', 'abc']) {
    const clientValue = Number(settingsDraft({ idleThresholdMinutes: value }).idleThresholdMinutes)
    const hostValue = normalizeSettings({ idleThresholdMinutes: value }).idleThresholdMinutes
    assert.equal(clientValue, hostValue, `idleThresholdMinutes=${label(value)} 的归一化落点漂移`)
  }
})

test('契约：倒计时上限与预设归一化落点一致', async () => {
  const { settingsPayload, countdownDuration } = await loadClientFunctions()
  assert.equal(typeof settingsPayload, 'function', 'Client 设置载荷入口必须可加载')

  const maxMinutes = MAX_COUNTDOWN_MS / 60_000
  // 1 分钟与 7 天是允许边界，7 天 + 1 分钟越界后回落到默认预设。
  for (const value of [1, 25, maxMinutes, maxMinutes + 1, 0, -1]) {
    assert.equal(
      settingsPayload({ timerPresetMinutes: value }).timerPresetMinutes,
      normalizeSettings({ timerPresetMinutes: value }).timerPresetMinutes,
      `timerPresetMinutes=${label(value)} 的归一化落点漂移`,
    )
  }
  assert.equal(countdownDuration(maxMinutes, 0), MAX_COUNTDOWN_MS, '7 天整必须仍是合法倒计时')
  assert.equal(countdownDuration(maxMinutes + 1, 0), null, '超过 7 天必须被 Client 拒绝')
})

test('契约：侧栏时长三值与非法值落点一致', async () => {
  const { settingsDraft, settingsPayload } = await loadClientFunctions()

  for (const value of ['online', 'active', 'task', '', 'bogus', null, undefined, 7, {}, []]) {
    const hostValue = normalizeSettings({ sidebarDuration: value }).sidebarDuration
    assert.equal(
      settingsDraft({ sidebarDuration: value }).sidebarDuration,
      hostValue,
      `sidebarDuration=${label(value)} 的草稿落点漂移`,
    )
    assert.equal(
      settingsPayload({ sidebarDuration: value }).sidebarDuration,
      hostValue,
      `sidebarDuration=${label(value)} 的载荷落点漂移`,
    )
  }
})

test('契约：计划报告状态集合与顺序一致', async () => {
  const clientStates = await loadClientReportStates()
  assert.ok(Array.isArray(clientStates), 'Client 报告状态必须可加载')
  // vm 里取出的数组原型属于隔离上下文，先展开成本 realm 的数组再逐项比较。
  assert.deepEqual([...clientStates], [...HOST_REPORT_STATES], '报告状态的集合或顺序在两半之间漂移')
})
