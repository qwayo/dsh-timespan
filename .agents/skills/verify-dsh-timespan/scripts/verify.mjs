#!/usr/bin/env node
/** Windows DSH Desktop 的 Web profile。每次验证独占一个 Host、浏览器和数据目录。 */
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { appendFileSync, cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { journeys, controls } from './journeys.mjs'

const root = resolve(import.meta.dirname, '../../../..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json')))
const requested = process.argv[2]
const names = Object.keys(journeys)
if (process.argv.length !== 3 || !['all', 'doctor', ...names].includes(requested)) {
  console.error('用法：node .agents/skills/verify-dsh-timespan/scripts/verify.mjs doctor|' + names.join('|') + '|all')
  process.exit(2)
}

assert.equal(process.platform, 'win32', '当前验证入口需要 Windows DSH Desktop')
const base = 'E:/Agent/Temp/dsh-timespan'
mkdirSync(base, { recursive: true })
const batch = mkdtempSync(join(base, 'verify-' + requested + '-' + Date.now() + '-'))
const recycled = join('E:/Agent/RecycleBin/dsh-timespan', basename(batch))
console.log('本轮证据目录', join(batch, 'evidence'))

const require = createRequire(import.meta.url)
function playwright() {
  const override = process.env.TIMESPAN_PLAYWRIGHT_CORE
  if (override) return require(resolve(override))
  try { return require('playwright-core') } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error
    return require(join(process.env.APPDATA, 'npm/node_modules/@playwright/cli/node_modules/playwright-core'))
  }
}

function command(file, args, options = {}) {
  return execFileSync(file, args, { encoding: 'utf8', windowsHide: true, timeout: 30000, ...options }).trim()
}

// 直接启动 dsh.cmd 调用的 CLI，以便保留真正持有端口的进程句柄。
function desktop() {
  const shim = command('where.exe', ['dsh.cmd']).split(/\r?\n/)[0]
  const app = resolve(dirname(shim), '../../../..')
  const exe = join(app, 'DeepSeek Harness.exe')
  const cli = join(app, 'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js')
  assert.ok(existsSync(exe) && readFileSync(shim, 'utf8').includes('dsh-desktop-host'), '需要 Windows DSH Desktop 自带的 dsh.cmd')
  return { exe, args: ['--expose-internals', cli] }
}

function listener(address) {
  const sockets = command('netstat.exe', ['-ano', '-p', 'tcp']).split(/\r?\n/).map(line => line.trim().split(/\s+/))
  return sockets.find(row => row[1] === address && row[2] === '0.0.0.0:0')?.at(-1)
}

async function until(check, message, ms = 10000) {
  const end = Date.now() + ms
  do {
    const value = await check()
    if (value) return value
    await delay(100)
  } while (Date.now() < end)
  throw new Error(message)
}

function stage(home) {
  assert.equal(pkg.name, '@qwayo/dsh-timespan')
  const copy = join(home, 'profiles/web/node_modules', pkg.name)
  mkdirSync(copy, { recursive: true })
  const hash = createHash('sha256')
  for (const file of globSync(['package.json', ...pkg.files], { cwd: root })) {
    cpSync(join(root, file), join(copy, file), { recursive: true })
  }
  for (const file of globSync('**/*', { cwd: copy }).sort()) {
    if (statSync(join(copy, file)).isFile()) hash.update(file).update('\0').update(readFileSync(join(copy, file)))
  }
  return { copy, sha256: hash.digest('hex') }
}

// Playwright 在得到浏览器句柄前超时，可能留下持有目录锁的子进程。
// 只处理命令行带本次唯一用户目录的进程，同时比对创建时间，防止 PID 被复用。
function closeFailedLaunch(profile) {
  if (!existsSync(profile)) return
  command('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', [
    '$arg = "--user-data-dir=" + $env:TIMESPAN_OWN_PROFILE',
    'Get-CimInstance Win32_Process | Where-Object { ($_.CommandLine -split "\\s+") -contains $arg } | ForEach-Object {',
    '  $p = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue',
    '  if ($p -and [Math]::Abs(($p.StartTime - $_.CreationDate).TotalMilliseconds) -lt 1) {',
    '    Stop-Process -InputObject $p -ErrorAction SilentlyContinue',
    '  }',
    '}',
  ].join('\n')], { env: { ...process.env, TIMESPAN_OWN_PROFILE: profile } })
}

async function recycle(scratch) {
  const destination = join(recycled, basename(scratch))
  mkdirSync(recycled, { recursive: true })
  mkdirSync(destination)
  writeFileSync(join(destination, 'original-path.txt'), scratch)
  await until(() => {
    try { renameSync(scratch, join(destination, 'scratch')); return true }
    catch (error) { if (!['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error }
  }, '临时目录仍被占用，保留原路径 ' + scratch)
  return destination
}

async function run(feature) {
  const proof = join(batch, 'evidence', feature)
  const scratch = join(batch, 'scratch-' + feature)
  const home = join(scratch, 'dsh-home')
  const profile = join(scratch, 'browser')
  mkdirSync(proof, { recursive: true })
  mkdirSync(scratch)
  process.env.TEMP = process.env.TMP = process.env.TMPDIR = scratch
  const env = { TEMP: scratch, TMP: scratch, TMPDIR: scratch, DSH_HOME: home, HOME: scratch, USERPROFILE: scratch,
    LOCALAPPDATA: join(scratch, 'local'), APPDATA: join(scratch, 'roaming') }
  for (const key of ['PATH', 'SystemRoot', 'ComSpec', 'PATHEXT', 'WINDIR', 'SystemDrive', 'ProgramFiles', 'ProgramFiles(x86)']) {
    if (process.env[key]) env[key] = process.env[key]
  }
  const options = { windowsHide: true, cwd: scratch, env: { ...env, ELECTRON_RUN_AS_NODE: '1' } }
  const channel = process.env.TIMESPAN_BROWSER || 'chrome'
  const summary = { feature, root, version: pkg.version, home, channel, passed: false, captures: [] }
  const redact = text => String(text).replace(/([?&]token=)[^&\s"'<>]+/gi, '$1[redacted]')
  const note = event => {
    if (event.capture) summary.captures.push(event.capture)
    appendFileSync(join(proof, 'steps.jsonl'), redact(JSON.stringify({ at: new Date(), feature, ...event })) + '\n')
  }
  const issues = []
  const rpc = []
  let host, browser, page, ui, address, log = '', interrupted = false
  const abort = () => { interrupted = true; host?.kill() }
  process.once('SIGINT', abort)
  process.once('SIGTERM', abort)
  try {
    note({ node: process.version, requested, channel, root })
    const { chromium } = playwright()
    const { exe, args } = desktop()
    summary.dsh = command(exe, [...args, '--version'], options)
    // 先让 DSH 自建空 profile。只放本次待验文件，不改 profile 清单，不链接用户目录。
    command(exe, [...args, 'web', '--dump-config'], options)
    const { copy, sha256 } = stage(home)
    summary.sha256 = sha256
    const start = ['web', '--patch', join(copy, pkg.dsh.bundle.patch), '--host', '127.0.0.1', '--port', '0', '--no-open']
    host = spawn(exe, [...args, ...start], { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
    host.on('error', error => issues.push(error.message))
    for (const pipe of [host.stdout, host.stderr]) pipe.setEncoding('utf8').on('data', part => { log += part })
    note({ launch: ['dsh', ...start], pid: host.pid, home })
    const url = await until(() => {
      assert.ok(!interrupted && host.pid && host.exitCode === null, 'DSH 启动失败，查看 host.log')
      return log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[A-Za-z0-9_-]+/)?.[0]
    }, 'DSH 未给出本次访问地址', 30000)
    const { origin, host: socket } = new URL(url)
    address = socket
    assert.equal(listener(address), String(host.pid), '拒绝连接其他进程的端口')
    note({ listening: address, pid: host.pid })
    browser = await chromium.launchPersistentContext(profile, {
      channel, headless: true, timeout: 20000,
      locale: 'zh-CN', viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce',
      downloadsPath: join(scratch, 'downloads'), handleSIGINT: false, handleSIGTERM: false,
    })
    page = browser.pages()[0]
    note({ browser: browser.browser().version() })
    page.setDefaultTimeout(10000)
    await browser.route('**/*', route => {
      const target = new URL(route.request().url())
      if (target.origin === origin || target.protocol === 'data:') return route.continue()
      note({ blocked: target.origin })
      return route.abort()
    })
    page.on('pageerror', error => issues.push(error.message))
    // 只观察页面发出的请求。不得用 RPC、测试出口或存储写入替代用户动作。
    const verified = new Set()
    const succeeded = new Set()
    page.on('request', request => {
      if (new URL(request.url()).pathname !== '/api/dsh-timespan') return
      try {
        const method = request.postDataJSON()?.payload?.method
        assert.equal(typeof method, 'string', '无法识别插件请求方法')
        rpc.push(method)
        note({ request: method })
      } catch (error) { issues.push(error.message) }
    })
    page.on('response', async response => {
      const url = new URL(response.url())
      const path = url.pathname
      try {
        // DSH 会合并主模块、给独立模块追加调试定位信息，逐字核对完整源码。
        if ((path === '/plugins/' && url.search.includes('dsh-timespan')) || path.startsWith('/plugins/' + pkg.name + '/')) {
          const file = path === '/plugins/' ? 'client.js' : basename(path)
          if (pkg.files.includes(file) && file.endsWith('.js')) {
            const body = await response.body()
            const source = readFileSync(join(copy, file))
            const matches = body.includes(source)
            if (matches) verified.add(file)
            else issues.push('客户端文件不匹配 ' + file)
            note({ file, bytes: source.length, servedBytes: body.length, matches })
          }
        }
        if (path === '/api/dsh-timespan') {
          const method = response.request().postDataJSON().payload.method
          const ok = response.ok() && (await response.json()).result?.ok === true
          if (ok) succeeded.add(method)
          note({ rpc: method, ok })
          if (!ok) issues.push('RPC 失败 ' + method)
        }
      } catch (error) { issues.push(error.message) }
    })
    const read = () => JSON.parse(readFileSync(join(home, 'storages/chrono_scope/global.json'))).record
    ui = controls({ page, proof, note, read, until, rpc })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    note({ loaded: origin })
    await ui.open()

    // Doctor 只读当前实例，Host 和 Client 都要就绪。
    await until(() => succeeded.has('queryStats') && succeeded.has('queryDailySeries'), '统计与每日序列 RPC 未就绪')
    await until(() => read().backfill.status === 'done', '首次回填未完成')
    assert.ok(verified.has('client.js') && verified.has('client.model.js'), '实际加载的客户端与待验源码不一致，查看 steps.jsonl')
    assert.equal(listener(address), String(host.pid))
    assert.equal(new URL(page.url()).origin, origin)
    assert.deepEqual(await page.getByRole('tablist', { name: 'TimeSpan 页面' }).getByRole('tab').allTextContents(),
      ['概览', '趋势', '会话', '回顾', '计划', '设置'])
    assert.deepEqual(issues, [])
    summary.doctor = { origin, pid: host.pid, verified: [...verified], backfill: read().backfill.status, browser: browser.browser().version() }
    note({ doctor: summary.doctor })
    await ui.capture('ready')
    if (feature !== 'doctor') await journeys[feature](ui)
    if (feature === 'plan') assert.ok(verified.has('client.plan.js'), '计划模块未匹配')
    assert.equal(interrupted, false)
    assert.equal(host.exitCode, null)
    assert.deepEqual(issues, [])
    summary.passed = true
  } catch (error) {
    summary.error = redact(error.stack ?? error)
    if (issues.length) summary.issues = issues.map(redact)
    await ui?.capture('failure').catch(() => {})
  } finally {
    process.off('SIGINT', abort)
    process.off('SIGTERM', abort)
    try {
      try {
        if (browser) await browser.close()
        else closeFailedLaunch(profile)
      } finally {
        if (host?.pid && host.exitCode === null && host.signalCode === null) {
          const stopped = once(host, 'exit')
          host.kill()
          await stopped
        }
      }
      if (address) assert.notEqual(listener(address), String(host.pid), '本次 DSH 仍在监听')
      summary.recycled = await recycle(scratch)
      assert.ok(!existsSync(scratch))
      summary.cleaned = true
    } catch (error) { summary.cleanupError = redact(error.stack); summary.passed = false }
    writeFileSync(join(proof, 'host.log'), redact(log))
    if (summary.passed) {
      const files = ['steps.jsonl', 'host.log', ...summary.captures.flatMap(id => [id + '.png', id + '.aria.txt'])]
      if (feature === 'settings') files.push('backup.json', 'backup.csv')
      const missing = files.filter(file => !existsSync(join(proof, file)) || !statSync(join(proof, file)).size)
      if (missing.length) {
        summary.error = '清理后缺少证据文件 ' + missing.join(', ')
        summary.passed = false
      }
    }
    writeFileSync(join(proof, 'result.json'), JSON.stringify(summary, null, 2))
  }
  if (summary.passed) console.log('通过，已清理并保留证据', feature)
  else {
    process.exitCode = 1
    console.error(feature, summary.error ?? '', summary.cleanupError ?? '')
  }
  return !interrupted && summary.cleaned
}

for (const feature of requested === 'all' ? names : [requested]) {
  if (!await run(feature)) break
}
