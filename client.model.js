/**
 * dsh-timespan 的 Client 视图模型。
 *
 * 与 client.js / client.plan.js 相同的零构建装载方式：由 DSH 浏览器按需模块
 * 装载。这里只放不依赖 React、DOM、DSH 服务、RPC 或可变模块状态的纯函数与
 * 常量；渲染、有状态 hook 与宿主接线留在 client.js。
 *
 * 主 chunk 在 apply 时用 require.async('./client.model.js') 预载并安装这些
 * 入口；计划 chunk 通过主 chunk 传入的 model 取用共享 helper；测试直接装载
 * 本模块，不再穿过主 chunk 的源码注入。
 */
window.__ModuleLoader__.load({
  id: '@qwayo/dsh-timespan',
  chunk: 'client.model.js',
  factory() {
    /** 数字格式五档；顺序与原型 FORMATS 一致，也是设置页卡片的展示顺序。 */
    const DURATION_FORMAT_ORDER = ['hms', 'short', 'zh', 'sec', 'padded', 'decimal']
    /** 首次安装与恢复初始设置使用紧凑单位；非法值也回落到这里。 */
    const DEFAULT_DURATION_FORMAT = 'short'
    /** 侧栏入口可常驻展示的时长类型；与 Host 设置同名同序。 */
    const SIDEBAR_DURATION_VALUES = ['online', 'active', 'task']
    const SIDEBAR_DURATION_DEFAULT = 'online'
    /** 侧栏状态点位置：默认贴到行最右侧，也可切回跟随时长的 inline。 */
    const SIDEBAR_DOT_POSITION_VALUES = ['end', 'inline']
    const SIDEBAR_DOT_POSITION_DEFAULT = 'inline'
    const COUNTDOWN_MAX_MINUTES = 7 * 24 * 60
    const DEFAULT_TIMER_PRESET_MINUTES = 25
    /** 每日活跃热力图的默认范围：最近 3 个本地日历月。 */
    const HEAT_DEFAULT_RANGE = '3m'
    /** 月份刻度：中文界面用「1月…12月」，英文界面沿用英文缩写。 */
    const HEAT_MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const HEAT_MONTH_LABELS_ZH = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
    /** 星期刻度：中文界面用单字「一…日」，英文界面用 Mon…Sun，均与七行一一对应。 */
    const HEAT_WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    const HEAT_WEEKDAY_LABELS_ZH = ['一', '二', '三', '四', '五', '六', '日']
    /**
     * 热力图范围菜单：最近 3 个月、近半年、全年，再按 1–12 月选单月。
     * 月份值用数字 1–12；label 只作英文回退，展示文案由 heatRangeOptionLabel 按界面语言生成。
     */
    const HEAT_RANGE_OPTIONS = [
      { value: '3m', label: '3m' },
      { value: '6m', label: '6m' },
      { value: 'year', label: 'year' },
      ...HEAT_MONTH_ABBR.map((abbr, index) => ({ value: index + 1, label: abbr })),
    ]
    /** 插件界面语言：两档，默认中文。 */
    const LANGUAGE_VALUES = ['zh', 'en']
    const DEFAULT_LANGUAGE = 'zh'

    /** 数字兜底：旧版本 RPC 缺字段时页面不崩溃。 */
    function finite(value) {
      return Number.isFinite(value) ? value : 0
    }

    function formatPercent(share) {
      return `${Math.round(Math.max(0, Math.min(1, finite(share))) * 100)}%`
    }

    function bucketLabel(bucket, period, isZh) {
      if (typeof bucket.label === 'string') return bucket.label
      const at = new Date(bucket.from)
      if (period === 'day') return `${String(at.getHours()).padStart(2, '0')}:00`
      if (period === 'week') {
        const index = at.getDay() === 0 ? 6 : at.getDay() - 1
        return (isZh
          ? ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
          : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])[index]
      }
      return `${at.getMonth() + 1}/${at.getDate()}`
    }

    /** 活跃占比：在线为 0 时按 0% 处理，结果夹在 0–100 之间。 */
    function activeSharePercent(activeMs, onlineMs) {
      const online = finite(onlineMs)
      if (online <= 0) return 0
      const ratio = finite(activeMs) / online
      return Math.max(0, Math.min(100, Math.round(ratio * 100)))
    }

    function roundRingPercent(value) {
      return Math.round(value * 1000) / 1000
    }

    /** 数字渐变只改变读数本身：五次缓入缓出把加速段压在中段，形成慢—快—慢的节奏。 */
    function tweenDurationMs(from, to, progress) {
      const start = Math.max(0, finite(from))
      const end = Math.max(0, finite(to))
      const ratio = Math.min(1, Math.max(0, finite(progress)))
      const eased = ratio < 0.5
        ? 16 * ratio ** 5
        : 1 - ((-2 * ratio + 2) ** 5) / 2
      return Math.round(start + (end - start) * eased)
    }

    function formatDuration(ms, format = DEFAULT_DURATION_FORMAT) {
      const preset = normalizeDurationFormat(format)
      const numeric = Number(ms)
      const totalSeconds = Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric / 1000) : 0
      const hours = Math.floor(totalSeconds / 3600)
      const minutes = Math.floor((totalSeconds % 3600) / 60)
      const seconds = totalSeconds % 60
      const pad2 = (value) => String(value).padStart(2, '0')
      switch (preset) {
        case 'short':
          return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m ${seconds}s`
        case 'zh':
          return hours > 0 ? `${hours} 小时 ${minutes} 分` : `${minutes} 分 ${seconds} 秒`
        case 'sec':
          return `${totalSeconds} 秒`
        case 'padded':
          return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
        case 'decimal':
          return `${(totalSeconds / 3600).toFixed(2)} h`
        case 'hms':
        default:
          return `${hours}:${pad2(minutes)}:${pad2(seconds)}`
      }
    }

    /** 数字格式只认六种预设；旧响应、脏草稿与非法值一律回落紧凑单位。 */
    function normalizeDurationFormat(value) {
      return typeof value === 'string' && DURATION_FORMAT_ORDER.includes(value) ? value : DEFAULT_DURATION_FORMAT
    }

    function durationFormatHintKey(format) {
      if (format === 'short') return 'formatHintShort'
      if (format === 'zh') return 'formatHintZh'
      if (format === 'sec') return 'formatHintSec'
      if (format === 'padded') return 'formatHintPadded'
      if (format === 'decimal') return 'formatHintDecimal'
      return 'formatHintHms'
    }

    /** 侧栏时长只认三个预设；缺省与脏数据回落到在线时长。 */
    function normalizeSidebarDuration(value) {
      return SIDEBAR_DURATION_VALUES.includes(value) ? value : SIDEBAR_DURATION_DEFAULT
    }

    /** 状态点位置只认 end / inline；缺省与脏数据默认跟随时长。 */
    function normalizeSidebarDotPosition(value) {
      return SIDEBAR_DOT_POSITION_VALUES.includes(value) ? value : SIDEBAR_DOT_POSITION_DEFAULT
    }

    /** 语言只认 zh / en；脏值回落默认中文，与 Host 侧的归一化规则一致。 */
    function normalizeLanguage(value) {
      return LANGUAGE_VALUES.includes(value) ? value : DEFAULT_LANGUAGE
    }

    function isTimerPreset(value) {
      return Number.isInteger(value) && value >= 1 && value <= COUNTDOWN_MAX_MINUTES
    }

    function normalizeTimerPreset(value) {
      return isTimerPreset(value) ? value : DEFAULT_TIMER_PRESET_MINUTES
    }

    /** 本地日历月回退：保留日号，目标月没有该日时收敛到月末（如 5/31 回退到 2/28）。 */
    function subtractCalendarMonths(ms, months) {
      const at = new Date(ms)
      if (Number.isNaN(at.getTime())) return ms
      const count = Math.trunc(Number(months))
      if (!Number.isFinite(count) || count === 0) return at.getTime()
      const target = new Date(
        at.getFullYear(), at.getMonth() - count, 1,
        at.getHours(), at.getMinutes(), at.getSeconds(), at.getMilliseconds())
      const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
      target.setDate(Math.min(at.getDate(), lastDay))
      return target.getTime()
    }

    /** 默认范围：本地今天 00:00 往前三个日历月，到今天 24:00（次日零点开区间）。 */
    function defaultHeatRange(nowMs) {
      const numeric = Number(nowMs)
      const at = new Date(Number.isFinite(numeric) ? numeric : Date.now())
      const todayStart = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()
      return {
        from: subtractCalendarMonths(todayStart, 3),
        to: new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime(),
      }
    }

    /**
     * 范围值规范化：3m / 6m / year 保持字符串，单月统一成数字 1–12。
     * 兼容 #11 之后可能残留的字符串月份；其它值（0、13、空串、脏存储）回落 3m。
     */
    function normalizeHeatRangeValue(value) {
      if (value === '3m' || value === '6m' || value === 'year') return value
      if (typeof value !== 'string' && typeof value !== 'number') return HEAT_DEFAULT_RANGE
      const numeric = Number(value)
      return Number.isInteger(numeric) && numeric >= 1 && numeric <= 12 ? numeric : HEAT_DEFAULT_RANGE
    }

    /**
     * 把范围值解析成 Host 可直接查询的本地日历区间。
     * 3m/6m 从今天往前 N 个日历月的零点到今天 24:00；全年与单月按本地自然月取整。
     */
    function resolveHeatRange(value, nowMs) {
      const normalized = normalizeHeatRangeValue(value)
      const numeric = Number(nowMs)
      const at = new Date(Number.isFinite(numeric) ? numeric : Date.now())
      const year = at.getFullYear()
      const todayStart = new Date(year, at.getMonth(), at.getDate()).getTime()
      const tomorrow = new Date(year, at.getMonth(), at.getDate() + 1).getTime()
      if (normalized === '3m' || normalized === '6m') {
        return {
          value: normalized,
          from: subtractCalendarMonths(todayStart, normalized === '3m' ? 3 : 6),
          to: tomorrow,
        }
      }
      if (normalized === 'year') {
        return {
          value: normalized,
          from: new Date(year, 0, 1).getTime(),
          to: new Date(year + 1, 0, 1).getTime(),
        }
      }
      const month = normalized - 1
      return {
        value: normalized,
        month,
        from: new Date(year, month, 1).getTime(),
        to: new Date(year, month + 1, 1).getTime(),
      }
    }

    /** 本地日期键，与 Host 的 `dateKey` 同口径（YYYY-MM-DD，本地自然日）。 */
    function localDateKey(at) {
      const date = at instanceof Date ? at : new Date(at)
      const pad2 = (value) => String(value).padStart(2, '0')
      return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
    }

    /** 缺失日期的空日对象，与 Host 的日桶结构一致；保证格子仍可聚焦并显示「无记录」。 */
    function emptyHeatDay(dateKey, at) {
      return {
        dateKey,
        from: at.getTime(),
        to: new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime(),
        onlineMs: 0,
        activeMs: 0,
        taskMs: 0,
        hasObservations: false,
      }
    }

    function heatDayMap(days) {
      const byKey = new Map()
      if (!Array.isArray(days)) return byKey
      for (const day of days) {
        if (day && typeof day.dateKey === 'string') byKey.set(day.dateKey, day)
      }
      return byKey
    }

    /**
     * 单月 7 列日历：周一开头，前后补齐为 null，只允许 range 所在月份进入格子。
     * 即使调用方传入相邻月份的 days，也只会按 dateKey 匹配本月日期。
     */
    function buildMonthGrid(days, range, weekdayLabels = HEAT_WEEKDAY_LABELS_ZH) {
      const from = Number(range?.from)
      const to = Number(range?.to)
      const result = {
        weeks: [],
        weekdayLabels: weekdayLabels.slice(),
        daysInMonth: 0,
        year: null,
        month: null,
      }
      if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) return result
      const anchor = new Date(from)
      const year = anchor.getFullYear()
      const month = anchor.getMonth()
      const daysInMonth = new Date(year, month + 1, 0).getDate()
      const byKey = heatDayMap(days)
      const lead = (new Date(year, month, 1).getDay() + 6) % 7
      const weeks = []
      let week = new Array(lead).fill(null)
      for (let day = 1; day <= daysInMonth; day += 1) {
        const at = new Date(year, month, day)
        const dateKey = localDateKey(at)
        week.push({ dateKey, day: byKey.get(dateKey) ?? emptyHeatDay(dateKey, at), inRange: true })
        if (week.length === 7) {
          weeks.push(week)
          week = []
        }
      }
      if (week.length > 0) {
        while (week.length < 7) week.push(null)
        weeks.push(week)
      }
      result.weeks = weeks
      result.daysInMonth = daysInMonth
      result.year = year
      result.month = month
      return result
    }

    /**
     * 全年月度条数据：每月只累加 hasObservations 为 true 的日期。
     * 主视图已改为 7 行 × 53 列周网格，这里只供首屏补充数值面板使用。
     */
    function buildYearMatrix(days, year, monthLabels = HEAT_MONTH_LABELS_ZH) {
      const numeric = Number(year)
      const targetYear = Number.isFinite(numeric) && numeric > 0
        ? Math.trunc(numeric)
        : new Date().getFullYear()
      const byKey = heatDayMap(days)
      const months = monthLabels.map((abbr, month) => {
        const daysInMonth = new Date(targetYear, month + 1, 0).getDate()
        const cells = []
        for (let day = 1; day <= 31; day += 1) {
          if (day > daysInMonth) {
            cells.push(null)
            continue
          }
          const at = new Date(targetYear, month, day)
          const dateKey = localDateKey(at)
          cells.push({ dateKey, day: byKey.get(dateKey) ?? emptyHeatDay(dateKey, at), inRange: true })
        }
        return { month, abbr, days: cells }
      })
      const bars = months.map((entry) => ({
        month: entry.month,
        abbr: entry.abbr,
        activeMs: entry.days.reduce((total, cell) => (
          cell !== null && cell.day.hasObservations === true
            ? total + finite(cell.day.activeMs)
            : total
        ), 0),
      }))
      return { year: targetYear, months, bars }
    }

    /**
     * 按周一对齐的每日网格。列是周，行是周一…周日；范围外补齐格为 null。
     * 月份刻度记录在当月 1 日（范围首月记在首日）所在的列，因此刻度与格子严格对齐。
     * 月份与星期文案按界面语言注入：中文显示「1月…12月」与「一…日」，英文沿用缩写。
     */
    function buildHeatGrid(days, range, monthLabels = HEAT_MONTH_LABELS_ZH, weekdayLabels = HEAT_WEEKDAY_LABELS_ZH, options = {}) {
      const list = Array.isArray(days) ? days : []
      const from = Number(range?.from)
      const to = Number(range?.to)
      const result = { weeks: [], months: [], weekdayLabels: weekdayLabels.slice() }
      if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) return result

      const byKey = new Map()
      for (const day of list) {
        if (day && typeof day.dateKey === 'string') byKey.set(day.dateKey, day)
      }

      const first = new Date(from)
      const start = new Date(first.getFullYear(), first.getMonth(), first.getDate())
      const lastAt = new Date(to - 1)
      const endDay = new Date(lastAt.getFullYear(), lastAt.getMonth(), lastAt.getDate())
      const mondayOf = (date) => {
        const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
        day.setDate(day.getDate() - ((day.getDay() + 6) % 7))
        return day
      }
      const gridStart = mondayOf(start)
      const gridEnd = mondayOf(endDay)
      gridEnd.setDate(gridEnd.getDate() + 6)

      const weeks = []
      const months = []
      let week = []
      let firstInRange = true
      for (let cursor = new Date(gridStart); cursor <= gridEnd; cursor.setDate(cursor.getDate() + 1)) {
        const at = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate())
        const inRange = at.getTime() >= start.getTime() && at.getTime() <= endDay.getTime()
        if (inRange) {
          const dateKey = localDateKey(at)
          const day = byKey.get(dateKey) ?? {
            dateKey,
            from: at.getTime(),
            to: new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime(),
            onlineMs: 0,
            activeMs: 0,
            taskMs: 0,
            hasObservations: false,
          }
          week.push({ dateKey, day, inRange: true })
          const column = weeks.length
          const isFirst = firstInRange
          firstInRange = false
          if (at.getDate() === 1 || isFirst) {
            const marker = { abbr: monthLabels[at.getMonth()], column }
            const existing = months.findIndex((month) => month.column === column)
            if (existing >= 0) months[existing] = marker
            else months.push(marker)
          }
        } else {
          week.push(null)
        }
        if (week.length === 7) {
          weeks.push(week)
          week = []
        }
      }
      if (week.length > 0) weeks.push(week)
      result.weeks = weeks
      // 近三个月/半年会因周一对齐带回上个月的几天；刻度只保留目标跨度内的月份，
      // 避免首列同时出现「8月」「9月」而挤成一段。
      const limit = Math.trunc(Number(options?.maxMonthLabels))
      result.months = Number.isFinite(limit) && limit > 0 && months.length > limit
        ? months.slice(months.length - limit)
        : months
      return result
    }

    /** Host summary 只有在六项汇总都是有限数字时才可直接复用，坏数据继续走客户端求和。 */
    function isHeatHostSummary(value) {
      return value !== null && typeof value === 'object'
        && Number.isFinite(value.onlineMs)
        && Number.isFinite(value.activeMs)
        && Number.isFinite(value.taskMs)
        && Number.isFinite(value.activeDays)
        && Number.isFinite(value.observedDays)
        && Number.isFinite(value.dailyAverageActiveMs)
    }

    /** 范围汇总：只对 hasObservations 的日期求和，无观测日期不进入分母。 */
    function summarizeHeatDays(days, hostSummary) {
      const { onlineMs, activeMs, taskMs, activeDays, observedDays, dailyAverageActiveMs } = summarizeHeatFocus(days, hostSummary)
      return { onlineMs, activeMs, taskMs, activeDays, observedDays, dailyAverageActiveMs }
    }

    /**
     * 热力图首屏的范围统计：只对 hasObservations 的日期求和；
     * 峰值日取 activeMs 最大的观测日，无观测时返回 null，避免把补零格当成真实记录。
     * 传入有效的 Host summary 时直接复用其六项汇总与峰值，避免客户端重复遍历整段查询。
     */
    function summarizeHeatFocus(days, hostSummary) {
      if (isHeatHostSummary(hostSummary)) {
        const { onlineMs, activeMs, taskMs, activeDays, observedDays, dailyAverageActiveMs } = hostSummary
        return {
          onlineMs,
          activeMs,
          taskMs,
          activeDays,
          observedDays,
          dailyAverageActiveMs,
          peakDay: hostSummary.peak !== null && typeof hostSummary.peak === 'object' && typeof hostSummary.peak.dateKey === 'string'
            ? { dateKey: hostSummary.peak.dateKey, activeMs: finite(hostSummary.peak.activeMs) }
            : null,
        }
      }
      const list = Array.isArray(days) ? days : []
      let onlineMs = 0
      let activeMs = 0
      let taskMs = 0
      let activeDays = 0
      let observedDays = 0
      let peakDay = null
      for (const day of list) {
        if (day?.hasObservations !== true) continue
        observedDays += 1
        const dayActive = finite(day.activeMs)
        onlineMs += finite(day.onlineMs)
        activeMs += dayActive
        taskMs += finite(day.taskMs)
        if (dayActive > 0) activeDays += 1
        if (peakDay === null || dayActive > peakDay.activeMs) {
          peakDay = { dateKey: day.dateKey, activeMs: dayActive }
        }
      }
      return {
        onlineMs,
        activeMs,
        taskMs,
        activeDays,
        observedDays,
        dailyAverageActiveMs: observedDays > 0 ? Math.round(activeMs / observedDays) : 0,
        peakDay,
      }
    }

    function settingsDraft(value) {
      const minutes = Number(value?.idleThresholdMinutes)
      const week = Number(value?.weekStartsOn)
      return {
        idleThresholdMinutes: Number.isFinite(minutes) ? String(Math.min(15, Math.max(1, Math.round(minutes)))) : '5',
        weekStartsOn: week === 7 ? '7' : '1',
        showSubagents: value?.showSubagents !== false,
        durationFormat: normalizeDurationFormat(value?.durationFormat),
        sidebarShowName: value?.sidebarShowName === true,
        sidebarDuration: normalizeSidebarDuration(value?.sidebarDuration),
        sidebarDotVisible: value?.sidebarDotVisible !== false,
        sidebarDotPosition: normalizeSidebarDotPosition(value?.sidebarDotPosition),
        language: normalizeLanguage(value?.language),
        approximateNoticeDismissed: value?.approximateNoticeDismissed === true,
        analysisProvider: typeof value?.analysisProvider === 'string' ? value.analysisProvider : '',
        analysisModel: typeof value?.analysisModel === 'string' ? value.analysisModel : '',
        timerPresetMinutes: isTimerPreset(value?.timerPresetMinutes) ? value.timerPresetMinutes : null,
        timerSound: value?.timerSound !== false,
        planSound: value?.planSound !== false,
        floatingEnabled: value?.floatingEnabled !== false,
        floatingShowClock: value?.floatingShowClock === true,
      }
    }

    /** 设置页保存载荷：只提交可编辑字段，布尔值按 Host 契约收敛。 */
    function settingsPayload(draft) {
      return {
        idleThresholdMinutes: Number(draft.idleThresholdMinutes),
        weekStartsOn: Number(draft.weekStartsOn),
        showSubagents: draft.showSubagents === true,
        durationFormat: normalizeDurationFormat(draft.durationFormat),
        sidebarShowName: draft.sidebarShowName === true,
        sidebarDuration: normalizeSidebarDuration(draft.sidebarDuration),
        sidebarDotVisible: draft.sidebarDotVisible !== false,
        sidebarDotPosition: normalizeSidebarDotPosition(draft.sidebarDotPosition),
        language: normalizeLanguage(draft.language),
        approximateNoticeDismissed: draft.approximateNoticeDismissed === true,
        analysisProvider: draft.analysisProvider ?? '',
        analysisModel: draft.analysisModel ?? '',
        timerPresetMinutes: normalizeTimerPreset(draft.timerPresetMinutes),
        timerSound: draft.timerSound !== false,
        planSound: draft.planSound !== false,
        floatingEnabled: draft.floatingEnabled !== false,
        floatingShowClock: draft.floatingShowClock === true,
      }
    }

    /**
     * 今日三项时长的迷你构成环：按在线、活跃、任务三项之和归一化。
     * 颜色全部来自入口自己的插件主题变量；活跃段与状态点共用 --cs-active-dot。
     */
    function sidebarRingSegments(stats) {
      const values = [
        { key: 'online', color: '--cs-ring-online', ms: Math.max(0, finite(stats?.onlineMs)) },
        { key: 'active', color: '--cs-active-dot', ms: Math.max(0, finite(stats?.activeMs)) },
        { key: 'task', color: '--cs-task', ms: Math.max(0, finite(stats?.taskMs)) },
      ]
      const total = values.reduce((sum, item) => sum + item.ms, 0)
      let cursor = 0
      return values.map((item) => {
        const share = total > 0 ? item.ms / total : 0
        const from = cursor
        cursor += share
        return { ...item, share, from, to: cursor }
      })
    }

    /** 把三段毫秒值拼成 conic-gradient；全零时只画一圈轨道。 */
    function sidebarRingGradient(segments) {
      const total = segments.reduce((sum, segment) => sum + segment.ms, 0)
      if (total <= 0) return 'conic-gradient(var(--cs-ring-track) 0% 100%)'
      const stops = segments.map((segment) =>
        `var(${segment.color}) ${roundRingPercent(segment.from * 100)}% ${roundRingPercent(segment.to * 100)}%`)
      return `conic-gradient(${stops.join(', ')})`
    }

    /** 所选时长随心跳实时增长；Host 快照之间不再等下一次轮询才跳数。 */
    function sidebarLiveElapsed(stats, metric = 'online') {
      const running = metric === 'active'
        ? stats?.activeRunning === true
        : metric === 'task'
          ? stats?.taskRunning === true
          : stats?.running === true
      return running ? Math.max(0, Date.now() - finite(stats.receivedAt)) : 0
    }

    function sidebarMetricBaseMs(stats, metric = 'online') {
      if (metric === 'active') return finite(stats?.activeMs)
      if (metric === 'task') return finite(stats?.taskMs)
      return finite(stats?.onlineMs)
    }

    function sidebarDisplayMs(stats, metric = 'online') {
      return sidebarMetricBaseMs(stats, metric) + sidebarLiveElapsed(stats, metric)
    }

    /** 悬停 / 聚焦浮层：三项具体数值、颜色与环上占比。 */
    function buildSidebarTip(stats, t, format = 'hms') {
      const segments = sidebarRingSegments(stats)
      const rows = [
        { key: 'online', label: t('onlineLabel'), value: formatDuration(sidebarDisplayMs(stats, 'online'), format) },
        { key: 'active', label: t('activeLabel'), value: formatDuration(sidebarDisplayMs(stats, 'active'), format) },
        { key: 'task', label: t('taskLabel'), value: formatDuration(sidebarDisplayMs(stats, 'task'), format) },
      ]
      return {
        kind: 'sidebar',
        key: 'today',
        rows: rows.map((row, index) => ({
          ...row,
          color: segments[index]?.color,
          share: formatPercent(segments[index]?.share ?? 0),
        })),
      }
    }

    function normalizeCycles(value) {
      const cycles = {}
      for (const period of ['day', 'week', 'month']) {
        const row = value?.[period]
        cycles[period] = {
          from: finite(row?.from),
          to: finite(row?.to),
          activeMs: finite(row?.activeMs),
          taskMs: finite(row?.taskMs),
          taskCount: finite(row?.taskCount),
          onlineMs: finite(row?.onlineMs),
        }
      }
      return cycles
    }

    function normalizeWorkspaceSessions(value) {
      if (!Array.isArray(value)) return []
      return value
        .filter((row) => row !== null && typeof row === 'object')
        .map((row, index) => ({
          // 只有活跃、没有任务的区间没有会话 id。给它一个稳定的行内标识，
          // 否则这行会被丢掉，而工作区活跃时长仍计入它，明细与汇总对不上。
          sessionId: typeof row.sessionId === 'string' && row.sessionId
            ? row.sessionId
            : `__unassigned_active_${index}`,
          hasSessionId: typeof row.sessionId === 'string' && row.sessionId !== '',
          sessionTitle: typeof row.sessionTitle === 'string' ? row.sessionTitle : null,
          activeMs: finite(row.activeMs),
          taskMs: finite(row.taskMs),
          taskCount: finite(row.taskCount),
          taskRunning: row.taskRunning === true,
          approximate: row.approximate === true,
          hasBreakdown: row.hasBreakdown !== false,
          modelMs: finite(row.modelMs),
          toolMs: finite(row.toolMs),
          waitMs: finite(row.waitMs),
          otherMs: finite(row.otherMs),
          lastActivityAt: finite(row.lastActivityAt),
        }))
    }

    function normalizeWorkspaces(value) {
      if (!Array.isArray(value)) return []
      return value
        .filter((row) => row !== null && typeof row === 'object')
        .map((row, index) => ({
          key: typeof row.workspaceId === 'string' && row.workspaceId ? row.workspaceId : `__unassigned_${index}`,
          workspaceTitle: typeof row.workspaceTitle === 'string' && row.workspaceTitle ? row.workspaceTitle : null,
          activeMs: finite(row.activeMs),
          taskMs: finite(row.taskMs),
          taskCount: finite(row.taskCount),
          taskRunning: row.taskRunning === true,
          approximate: row.approximate === true,
          share: finite(row.share),
          lastActivityAt: finite(row.lastActivityAt),
          sessions: normalizeWorkspaceSessions(row.sessions),
        }))
    }

    function normalizeTrend(value) {
      if (!Array.isArray(value)) return []
      return value
        .filter((row) => row !== null && typeof row === 'object' && Number.isFinite(row.from) && Number.isFinite(row.to))
        .map((row, index) => ({
          key: typeof row.key === 'string' ? row.key : `bucket_${index}`,
          from: row.from,
          to: row.to,
          future: row.future === true,
          activeMs: finite(row.activeMs),
          taskMs: finite(row.taskMs),
        }))
    }

    const BACKFILL_STATUSES = new Set(['idle', 'running', 'done', 'failed'])
    const BACKFILL_EVENT_KINDS = new Set(['initial', 'version', 'retry', 'clear'])

    function normalizeBackfill(value) {
      const status = BACKFILL_STATUSES.has(value?.status) ? value.status : 'unavailable'
      return {
        status,
        version: finite(value?.version),
        scanned: finite(value?.scanned),
        total: finite(value?.total),
        tasksWritten: finite(value?.tasksWritten),
        error: typeof value?.error === 'string' && value.error ? value.error : null,
        updatedAt: finite(value?.updatedAt),
        // 回填完成事件是「已读」判定的锚：旧响应缺字段时保持空串，页面不崩。
        eventId: typeof value?.eventId === 'string' ? value.eventId : '',
        eventKind: BACKFILL_EVENT_KINDS.has(value?.eventKind) ? value.eventKind : '',
        eventAt: finite(value?.eventAt),
        eventSeq: finite(value?.eventSeq),
        readEventId: typeof value?.readEventId === 'string' ? value.readEventId : '',
        readAt: finite(value?.readAt),
        clearedAt: finite(value?.clearedAt),
        notices: normalizeBackfillNotices(value?.notices),
      }
    }

    /** 通知记录：已读后仍可回看的完成事件；脏记录直接丢弃。 */
    function normalizeBackfillNotices(value) {
      if (!Array.isArray(value)) return []
      return value
        .filter((row) => row !== null && typeof row === 'object' && typeof row.eventId === 'string' && row.eventId.length > 0)
        .map((row) => ({
          eventId: row.eventId,
          kind: BACKFILL_EVENT_KINDS.has(row.kind) ? row.kind : '',
          version: finite(row.version),
          total: finite(row.total),
          tasksWritten: finite(row.tasksWritten),
          completedAt: finite(row.completedAt),
          readAt: finite(row.readAt),
        }))
    }

    function normalizeSubagentTasks(value) {
      if (!Array.isArray(value)) return []
      return value.map((row) => ({
        sessionId: typeof row?.sessionId === 'string' ? row.sessionId : '',
        sessionTitle: typeof row?.sessionTitle === 'string' ? row.sessionTitle : null,
        parentSessionId: typeof row?.parentSessionId === 'string' ? row.parentSessionId : '',
        durationMs: finite(row?.durationMs),
        start: finite(row?.start),
      })).filter((row) => row.parentSessionId.length > 0)
    }

    function normalizeDashboard(value) {
      return {
        period: value?.period === 'week' || value?.period === 'month' ? value.period : 'day',
        range: value?.range && Number.isFinite(value.range.from) && Number.isFinite(value.range.to)
          ? { from: value.range.from, to: value.range.to }
          : null,
        onlineMs: finite(value?.onlineMs),
        activeMs: finite(value?.activeMs),
        activeSumMs: finite(value?.activeSumMs),
        taskMs: finite(value?.taskMs),
        taskSumMs: finite(value?.taskSumMs),
        taskCount: finite(value?.taskCount),
        taskRunning: value?.taskRunning === true,
        activeRunning: value?.activeRunning === true,
        running: value?.running === true,
        approximate: value?.approximate === true,
        cycles: normalizeCycles(value?.cycles),
        workspaces: normalizeWorkspaces(value?.workspaces),
        // 子代理任务只在父会话明细里出现，绝不参与上面的总计与会话列表。
        subagentTasks: normalizeSubagentTasks(value?.subagentTasks),
        trend: normalizeTrend(value?.trend),
        backfill: normalizeBackfill(value?.backfill),
        // Host 设置里的当前数字格式；页面据此渲染，不在 Client 另存副本。
        durationFormat: normalizeDurationFormat(value?.durationFormat),
      }
    }

    function buildTrendTip(bucket, period, t, isZh, format = 'hms') {
      if (!(bucket.activeMs > 0 || bucket.taskMs > 0)) return null
      return {
        kind: 'bucket',
        key: bucket.key,
        title: bucketLabel(bucket, period, isZh),
        rows: [
          { key: 'active', label: t('activeLabel'), value: formatDuration(bucket.activeMs, format) },
          { key: 'task', label: t('taskLabel'), value: formatDuration(bucket.taskMs, format) },
        ],
      }
    }

    function buildCompositionTip(item, total, t, format = 'hms') {
      return {
        kind: 'composition',
        key: item.key,
        title: item.label,
        rows: [
          { key: 'share', label: t('shareLabel'), value: formatPercent(total > 0 ? item.ms / total : 0) },
          { key: 'duration', label: t('durationLabel'), value: formatDuration(item.ms, format) },
        ],
      }
    }

    /**
     * 首屏占比圆环：在线与今日活跃读活跃÷在线，今日任务读任务÷在线，
     * 本周/本月活跃读该周期活跃÷该周期在线；任务口径使用任务紫。
     */
    function heroRingModel(data, t, metric) {
      const day = data?.cycles?.day ?? {}
      const week = data?.cycles?.week ?? {}
      const month = data?.cycles?.month ?? {}
      if (metric === 'task') {
        const taskMs = finite(day.taskMs ?? data?.taskMs)
        const onlineMs = finite(day.onlineMs ?? data?.onlineMs)
        return {
          percent: activeSharePercent(taskMs, onlineMs),
          label: t('taskShare'),
          numeratorLabel: t('taskLabel'),
          denominatorLabel: t('onlineLabel'),
          numeratorMs: taskMs,
          denominatorMs: onlineMs,
          tone: 'task',
        }
      }
      if (metric === 'week' || metric === 'month') {
        const cycle = metric === 'week' ? week : month
        const activeMs = finite(cycle.activeMs)
        const onlineMs = finite(cycle.onlineMs)
        return {
          percent: activeSharePercent(activeMs, onlineMs),
          label: metric === 'week' ? t('weekActiveShare') : t('monthActiveShare'),
          numeratorLabel: t('activeLabel'),
          denominatorLabel: t('onlineLabel'),
          numeratorMs: activeMs,
          denominatorMs: onlineMs,
          tone: 'active',
        }
      }
      const activeMs = finite(day.activeMs ?? data?.activeMs)
      const onlineMs = finite(day.onlineMs ?? data?.onlineMs)
      return {
        percent: activeSharePercent(activeMs, onlineMs),
        label: t('activeShare'),
        numeratorLabel: t('activeLabel'),
        denominatorLabel: t('onlineLabel'),
        numeratorMs: activeMs,
        denominatorMs: onlineMs,
        tone: 'active',
      }
    }

    return {
      DURATION_FORMAT_ORDER,
      DEFAULT_DURATION_FORMAT,
      SIDEBAR_DURATION_VALUES,
      SIDEBAR_DURATION_DEFAULT,
      SIDEBAR_DOT_POSITION_VALUES,
      SIDEBAR_DOT_POSITION_DEFAULT,
      COUNTDOWN_MAX_MINUTES,
      DEFAULT_TIMER_PRESET_MINUTES,
      HEAT_DEFAULT_RANGE,
      HEAT_MONTH_ABBR,
      HEAT_MONTH_LABELS_ZH,
      HEAT_WEEKDAY_LABELS,
      HEAT_WEEKDAY_LABELS_ZH,
      HEAT_RANGE_OPTIONS,
      LANGUAGE_VALUES,
      DEFAULT_LANGUAGE,
      finite,
      formatPercent,
      bucketLabel,
      activeSharePercent,
      roundRingPercent,
      tweenDurationMs,
      formatDuration,
      normalizeDurationFormat,
      durationFormatHintKey,
      normalizeSidebarDuration,
      normalizeSidebarDotPosition,
      normalizeLanguage,
      isTimerPreset,
      normalizeTimerPreset,
      subtractCalendarMonths,
      defaultHeatRange,
      normalizeHeatRangeValue,
      resolveHeatRange,
      localDateKey,
      buildMonthGrid,
      buildYearMatrix,
      buildHeatGrid,
      summarizeHeatDays,
      summarizeHeatFocus,
      settingsDraft,
      settingsPayload,
      sidebarRingSegments,
      sidebarRingGradient,
      sidebarMetricBaseMs,
      sidebarLiveElapsed,
      sidebarDisplayMs,
      buildSidebarTip,
      normalizeDashboard,
      normalizeBackfill,
      buildTrendTip,
      buildCompositionTip,
      heroRingModel,
    }
  },
})
