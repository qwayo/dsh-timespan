/** verify.mjs 的交互步骤。定位只用真实页面，read() 只核对 Host 已写入的数据。 */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const role = (scope, type, name, options) => scope.getByRole(type, { name, exact: true, ...options })
const button = (scope, name, options) => role(scope, 'button', name, options)
const text = (scope, value) => scope.getByText(value, { exact: true })

export function controls({ page, proof, note, read, until, rpc }) {
  const nav = role(page, 'navigation', '全局面板')
  const panel = name => role(page, 'tabpanel', name)
  const editor = role(page, 'textbox', /描述你想要构建/)
  const act = async (locator, action, value) => {
    note({ action, target: locator.toString(), value })
    await locator[action](value)
  }
  const click = locator => act(locator, 'click')
  const tab = async name => {
    await click(role(page, 'tab', name))
    await panel(name).waitFor()
    return panel(name)
  }
  const capture = async id => {
    await page.screenshot({ path: join(proof, id + '.png'), timeout: 5000 })
    writeFileSync(join(proof, id + '.aria.txt'), await page.locator('body').ariaSnapshot({ timeout: 5000 }))
    note({ capture: id })
  }
  const pinned = async () => {
    await click(button(nav, 'TimeSpan'))
    await role(page, 'tablist', 'TimeSpan 页面').waitFor()
  }
  const open = async ({ first = true } = {}) => {
    const intro = role(page, 'dialog', '预览版说明')
    const welcome = role(page, 'dialog', '开始使用')
    await intro.or(welcome).first().waitFor({ timeout: 20000 })
    if (await intro.isVisible()) await click(button(intro, '继续'))
    await click(button(welcome, '关闭'))
    await pinned()
    if (!first) return
    await button(panel('概览'), /^今日 · 今日在线时长/, { pressed: true }).waitFor()
    await role(panel('概览'), 'heading', /今日 24 小时/).waitFor()
  }
  const conversation = async () => {
    await click(role(page, 'treeitem', '新会话'))
    await editor.waitFor()
  }
  const menu = async option => {
    await act(editor, 'fill', '/timespan')
    await click(role(page, 'option', /^timespan /))
    await click(role(role(page, 'listbox', '/timespan 匹配项'), 'option', option))
  }
  const command = async (args, id) => {
    await act(editor, 'fill', '/timespan ' + args)
    await capture(id + '-input')
    await act(editor, 'press', 'Enter')
  }
  const receipt = async (expected, id) => {
    const toast = page.locator('.cs-command-result[aria-hidden=false]')
    await toast.getByRole('status').filter({ hasText: expected }).waitFor()
    await capture(id)
    await click(button(toast, '关闭'))
  }
  return { page, proof, note, read, until, rpc, nav, panel, act, click, tab, capture, pinned, open, conversation, menu, command, receipt }
}

async function dashboard({ page, nav, click, act, panel, tab, capture, conversation, menu, command, receipt }) {
  const entry = nav.locator('.dsh-timespan-nav-entry')
  await act(entry, 'hover')
  const tip = page.locator('#dsh-timespan-sidebar-tip')
  await tip.waitFor()
  assert.match(await tip.innerText(), /在线[\s\S]*活跃[\s\S]*任务/)
  await capture('sidebar-tip')
  await click(button(panel('概览'), /^本周 /))
  await role(panel('概览'), 'heading', /本周每日/).waitFor()
  await capture('overview-week')
  await act(role(page, 'tab', '概览'), 'press', 'ArrowRight')
  const trend = panel('趋势')
  await role(trend, 'heading', /趋势洞察/).waitFor()
  await click(button(trend, /^本月 /))
  await role(trend, 'heading', /本月每日/).waitFor()
  await button(trend, /^本月 /, { pressed: true }).waitFor()
  await capture('trend-month')
  await conversation()
  await menu('今日统计')
  const totals = /今日[\s\S]*在线 .+ · 活跃 .+ · 任务 .+ · 任务次数 0/
  await receipt(totals, 'menu-today')
  await command('stats today', 'stats')
  await receipt(totals, 'stats-today')
  await click(button(nav, '从侧边栏取消固定TimeSpan'))
  await click(button(nav, '更多'))
  await role(page, 'menuitem', 'TimeSpan').waitFor()
  await capture('more-menu')
  await click(role(page, 'menuitem', 'TimeSpan'))
  await tab('趋势')
  await click(button(trend, /^今日 /))
  await role(trend, 'heading', /今日 24 小时/).waitFor()
  await capture('more-trend-day')
}

async function sessions({ page, tab, act, click, capture, conversation, menu, command, panel, rpc }) {
  const detail = await tab('会话')
  const search = role(detail, 'searchbox', '搜索工作区或会话')
  const row = detail.locator('.cs-session-title').filter({ hasText: /^default-workspace$/ })
  await row.waitFor()
  await act(search, 'fill', 'verify-no-match-7ec4')
  await text(detail, '没有匹配的工作区或会话').waitFor()
  await capture('search-empty')
  await click(button(detail, '清除筛选'))
  await row.waitFor()
  assert.equal(await search.inputValue(), '')
  assert.ok(await search.evaluate(element => element === document.activeElement))
  const preview = role(detail, 'complementary', '会话统计')
  // 先选占位行，否则默认选中首条时，即使点击失效也可能得到相同的预览。
  await click(detail.locator('.cs-session-title').filter({ hasText: /^未命名会话$/ }))
  await role(preview, 'heading', '未命名会话').waitFor()
  assert.equal(await button(preview, '打开会话').count(), 0)
  await capture('placeholder-preview')
  await click(row)
  await role(preview, 'heading', 'default-workspace').waitFor()
  await button(preview, '打开会话').waitFor()
  await capture('session-preview')
  const review = await tab('回顾')
  await button(review, '范围 · 全部工作区与会话').waitFor()
  await click(button(review, '本周'))
  await role(review, 'heading', '本周回顾').waitFor()
  await role(page, 'status', /^分析模型未配置/).waitFor()
  await button(review, '生成报告', { disabled: true }).waitFor()
  await capture('review-week')
  await click(button(review, '设置分析模型'))
  await role(panel('设置'), 'region', '分析模型').waitFor()
  await capture('review-settings')
  for (const entry of ['menu', 'command']) {
    await conversation()
    if (entry === 'menu') await menu('回顾当前会话')
    else await command('review', 'review')
    await button(review, '范围 · 当前会话', { expanded: true }).waitFor()
    await text(review, '所选工作区或会话已不在统计范围内，请重新选择。').waitFor()
    await button(review, '生成报告', { disabled: true }).waitFor()
    await capture('review-' + entry)
  }
  assert.ok(!rpc.includes('generateAnalysis'))
}

async function timer({ page, click, pinned, menu, command, receipt, conversation, capture, read, note }) {
  assert.equal(read().timer.current, null)
  assert.deepEqual(read().timer.history, [])
  await conversation()
  await menu('开始正计时')
  await receipt(/正计时 · 已用/, 'menu-start')
  await click(button(page, /^展开悬浮计时/))
  const floating = role(page, 'region', '悬浮计时')
  await floating.getByRole('timer').filter({ hasText: /[1-9]/ }).waitFor()
  await click(button(floating, '暂停'))
  await text(floating, '已暂停').waitFor()
  const paused = read().timer.current
  assert.equal(paused.runningSince, null)
  assert.ok(paused.elapsedMs > 0)
  note({ paused })
  await capture('floating-paused')
  await command('timer status', 'timer')
  await receipt(/正计时 · 已暂停 · 已用/, 'status-paused')
  await pinned()
  await click(button(page, /^手动计时/))
  const clock = role(page, 'region', '手动计时')
  await text(clock, '已暂停').waitFor()
  assert.deepEqual(read().timer.current, paused)
  await click(button(clock, '继续'))
  await text(clock, '计时中').waitFor()
  await capture('topbar-resumed')
  await click(button(clock, '结束'))
  await text(clock, '已完成').waitFor()
  await role(clock, 'region', '计时记录').getByRole('listitem').waitFor()
  const saved = read().timer
  assert.equal(saved.current, null)
  assert.equal(saved.history.length, 1)
  const [result] = saved.history
  assert.equal(result.id, paused.id)
  assert.equal(result.mode, 'stopwatch')
  assert.equal(result.reason, 'manual')
  assert.ok(result.elapsedMs > paused.elapsedMs)
  note({ result })
  await capture('topbar-history')
}

async function plan({ page, act, click, tab, capture, read, note, conversation, command, receipt, open }) {
  assert.deepEqual(read().timePlan.schedules, [])
  const pane = await tab('计划')
  await text(pane, '今天还没有安排').waitFor()
  const dialog = role(page, 'dialog', '新增安排')
  await click(button(pane, '新增安排'))
  await act(role(dialog, 'textbox', '事项名称'), 'fill', '晨读记录')
  await click(button(dialog, '明天'))
  await act(role(dialog, 'textbox', '开始'), 'fill', '09:00')
  await click(button(dialog, '15 分钟'))
  const date = dialog.locator('input[name=date]')
  const tomorrow = new Date((await date.getAttribute('min')) + 'T00:00:00Z')
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  const expected = tomorrow.toISOString().slice(0, 10)
  assert.equal(await date.inputValue(), expected)
  assert.equal(await role(dialog, 'textbox', '结束').inputValue(), '09:15')
  await capture('today-form')
  await click(button(dialog, '保存安排'))
  await dialog.waitFor({ state: 'hidden' })
  const schedules = await tab('安排')
  const row = title => schedules.getByRole('listitem').filter({ has: text(page, title) })
  await row('晨读记录').filter({ hasText: '09:00–09:15' }).waitFor()
  await click(button(pane, '新增安排'))
  await act(role(dialog, 'textbox', '事项名称'), 'fill', '放弃草稿')
  await capture('schedules-draft')
  await click(button(dialog, '返回'))
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(read().timePlan.schedules.length, 1)
  await conversation()
  await command('plan add tomorrow 10:00 10:30 整理笔记', 'plan')
  await receipt(/已新增安排 .*10:00–10:30 · 整理笔记/, 'command-created')
  note({ action: '刷新页面，重新从 Host 读取' })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await open({ first: false })
  await tab('计划')
  await tab('安排')
  await row('晨读记录').filter({ hasText: '09:00–09:15' }).waitFor()
  await row('整理笔记').filter({ hasText: '10:00–10:30' }).waitFor()
  assert.equal(await schedules.getByRole('listitem').count(), 2)
  const saved = read().timePlan.schedules.map(s => s.versions.at(-1))
  assert.deepEqual(saved.map(s => [s.date, s.title, s.startTime, s.endTime]).sort(), [
    [expected, '晨读记录', '09:00', '09:15'], [expected, '整理笔记', '10:00', '10:30'],
  ].sort())
  note({ saved })
  await capture('schedules-reloaded')
}

async function settings({ page, proof, tab, click, capture, note, until, read, rpc }) {
  const settings = await tab('设置')
  const sound = (scope, checked) => role(scope, 'switch', '计划开始', { checked })
  await click(sound(settings, true))
  await until(() => read().settings.planSound === false, '计划提示音未写入 Host')
  note({ planSound: read().settings.planSound })
  await sound(settings, false).waitFor()
  await capture('dashboard-sound-off')
  await click(button(page, '账号菜单'))
  await click(role(page, 'menuitem', '设置'))
  const dialog = role(page, 'dialog', '设置')
  await click(button(dialog, 'TimeSpan'))
  await sound(dialog, false).waitFor()
  await capture('host-sound-off')
  await click(sound(dialog, false))
  await until(() => read().settings.planSound === true, '宿主设置未恢复计划提示音')
  note({ planSound: read().settings.planSound })
  await click(button(dialog, '关闭'))
  await sound(settings, true).waitFor()
  await click(text(settings, '数据管理'))
  for (const format of ['JSON', 'CSV']) {
    const [download] = await Promise.all([page.waitForEvent('download'), click(button(settings, '导出 ' + format))])
    const file = join(proof, 'backup.' + format.toLowerCase())
    await download.saveAs(file)
    const data = readFileSync(file, 'utf8')
    note({ download: download.suggestedFilename(), bytes: Buffer.byteLength(data) })
    if (format === 'JSON') {
      const backup = JSON.parse(data)
      assert.equal(backup.format, 'dsh-timespan-export')
      assert.equal(backup.settings.planSound, true)
      assert.ok(backup.intervals.length > 0)
    } else {
      assert.match(data, /^\uFEFF日期,工作区ID,工作区名称,.+当日在线时长\r?\n\d{4}-\d\d-\d\d,/)
    }
  }
  note({ action: '在导入备份中选择本次导出的 backup.json' })
  await settings.locator('input[type=file][aria-label="导入备份"]').setInputFiles(join(proof, 'backup.json'))
  await text(settings, '待导入文件').waitFor()
  await text(settings, '已选择：backup.json').waitFor()
  await button(settings, '确认导入').waitFor()
  await capture('import-preview')
  await click(button(settings, '取消'))
  await text(settings, '未选择文件').waitFor()
  assert.ok(!rpc.includes('importData') && !rpc.includes('clearData'))
  await capture('import-cancelled')
}

export const journeys = { dashboard, sessions, timer, plan, settings }
