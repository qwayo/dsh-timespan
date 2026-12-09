import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

// 轻量 React 替身：只记录元素树，并为组件测试提供最小的状态/引用 hook 运行环境。
export function createTestReact() {
  let cursor = 0
  const hooks = []
  const effects = []
  let nextId = 0
  return {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState(initial) {
      const index = cursor++
      if (!(index in hooks)) hooks[index] = typeof initial === 'function' ? initial() : initial
      return [hooks[index], (next) => {
        hooks[index] = typeof next === 'function' ? next(hooks[index]) : next
      }]
    },
    useEffect(effect, deps) {
      const index = cursor++
      const previous = hooks[index]
      if (deps && previous?.deps?.length === deps.length && deps.every((value, i) => Object.is(value, previous.deps[i]))) return
      effects.push(() => {
        previous?.cleanup?.()
        hooks[index] = { deps, cleanup: effect() }
      })
    },
    // 绘制时序由真实浏览器逐帧验证；此替身只驱动 hook 状态与清理。
    useLayoutEffect(effect, deps) { this.useEffect(effect, deps) },
    flushEffects() {
      for (const effect of effects.splice(0)) effect()
    },
    unmount() {
      for (const hook of hooks) hook?.cleanup?.()
      hooks.length = 0
      effects.length = 0
      cursor = 0
    },
    useId() {
      const index = cursor++
      if (!(index in hooks)) hooks[index] = 'test-id-' + ++nextId
      return hooks[index]
    },
    useRef(initial) {
      const index = cursor++
      if (!(index in hooks)) hooks[index] = { current: initial }
      return hooks[index]
    },
    render(component, props) {
      cursor = 0
      effects.length = 0
      const tree = component(props)
      cursor = 0
      return tree
    },
  }
}

// 通过插件原有装载入口运行实际客户端函数，使用轻量节点记录渲染结果。
// windowExtras 只用于给隔离上下文补 localStorage / matchMedia 等浏览器表面。
export async function loadClientFunctions(windowExtras = {}, globals = {}) {
  let source = await readFile(new URL('../../client.js', import.meta.url), 'utf8')
  const anchor = '    const DSH_TIMESPAN_CSS = `'
  assert.ok(source.includes(anchor), '客户端测试入口不存在')
  source = source.replace(anchor,
    `    window.__testFunctions = {
      renderComposition, renderSessionBreakdown, renderSessionRow, renderWorkspaceRow,
      useSessionBrowser, importResultText, formatSelectedRange,
      openSessionInHost, sessionIsOpenable, recentLimitForRow, heroRingModel, heroMetaItems,
      normalizeBackfill, normalizeDashboard, useDashboard, approximateNoticeVisible,
      buildTopbarNotices, renderTopbarNotices, renderTopbarNoticeChip, DetailGlyph,
      localDayCount, averageMsPerDay, clampTipPosition, renderHoverTip,
      buildTrendTip, buildCompositionTip, renderTrendChart, barOutline, reviewTrendSlotCount, HoverTip, useHoverTip, hoverTipProps,
      renderBackfillNotices, isBackfillUnread,
      Select, isSelectOutside, createSelectOutsideHandler,
      renderWorkspaceRanking, Info, renderInfo, DshTimespanIcon: typeof DshTimespanIcon === 'function' ? DshTimespanIcon : undefined,
      BrandMark: typeof BrandMark === 'function' ? BrandMark : undefined,
      heatRangeGlyph: typeof heatRangeGlyph === 'function' ? heatRangeGlyph : undefined,
      heroInfoLines: typeof heroInfoLines === 'function' ? heroInfoLines : undefined,
      normalizePalette: typeof normalizePalette === 'function' ? normalizePalette : undefined,
      normalizeAppearance: typeof normalizeAppearance === 'function' ? normalizeAppearance : undefined,
      cycleAppearance: typeof cycleAppearance === 'function' ? cycleAppearance : undefined,
      resolveAppearance: typeof resolveAppearance === 'function' ? resolveAppearance : undefined,
      formatDuration: typeof formatDuration === 'function' ? formatDuration : undefined,
      renderDurationDigits: typeof renderDurationDigits === 'function' ? renderDurationDigits : undefined,
      DurationTween: typeof DurationTween === 'function' ? DurationTween : undefined,
      tweenDurationMs: typeof tweenDurationMs === 'function' ? tweenDurationMs : undefined,
      DURATION_TWEEN_MS: typeof DURATION_TWEEN_MS === 'number' ? DURATION_TWEEN_MS : undefined,
      normalizeDurationFormat: typeof normalizeDurationFormat === 'function' ? normalizeDurationFormat : undefined,
      settingsDraft: typeof settingsDraft === 'function' ? settingsDraft : undefined,
      resetSettingsToDefaults: typeof resetSettingsToDefaults === 'function' ? resetSettingsToDefaults : undefined,
      renderBasicSettingsBody: typeof renderBasicSettingsBody === 'function' ? renderBasicSettingsBody : undefined,
      renderResetSettingsBody: typeof renderResetSettingsBody === 'function' ? renderResetSettingsBody : undefined,
      renderDurationFormatSection: typeof renderDurationFormatSection === 'function' ? renderDurationFormatSection : undefined,
      subscribeDurationFormatPreview: typeof subscribeDurationFormatPreview === 'function' ? subscribeDurationFormatPreview : undefined,
      notifyDurationFormatPreview: typeof notifyDurationFormatPreview === 'function' ? notifyDurationFormatPreview : undefined,
      dshTimespanCss: typeof dshTimespanCss === 'function' ? dshTimespanCss : undefined,
      dshTimespanSidebarCss: typeof dshTimespanSidebarCss === 'function' ? dshTimespanSidebarCss : undefined,
      sidebarRingSegments: typeof sidebarRingSegments === 'function' ? sidebarRingSegments : undefined,
      sidebarRingGradient: typeof sidebarRingGradient === 'function' ? sidebarRingGradient : undefined,
      sidebarThemeClass: typeof sidebarThemeClass === 'function' ? sidebarThemeClass : undefined,
      readStoredTheme: typeof readStoredTheme === 'function' ? readStoredTheme : undefined,
      resetStoredTheme: typeof resetStoredTheme === 'function' ? resetStoredTheme : undefined,
      subscribeThemeChanged: typeof subscribeThemeChanged === 'function' ? subscribeThemeChanged : undefined,
      notifyThemeChanged: typeof notifyThemeChanged === 'function' ? notifyThemeChanged : undefined,
      renderSidebarEntry: typeof renderSidebarEntry === 'function' ? renderSidebarEntry : undefined,
      renderSidebarRing: typeof renderSidebarRing === 'function' ? renderSidebarRing : undefined,
      renderSidebarTip: typeof renderSidebarTip === 'function' ? renderSidebarTip : undefined,
      SidebarTip: typeof SidebarTip === 'function' ? SidebarTip : undefined,
      useDelayedSidebarTip: typeof useDelayedSidebarTip === 'function' ? useDelayedSidebarTip : undefined,
      zoomIcon: typeof zoomIcon === 'function' ? zoomIcon : undefined,
      buildSidebarTip: typeof buildSidebarTip === 'function' ? buildSidebarTip : undefined,
      settingsDraft: typeof settingsDraft === 'function' ? settingsDraft : undefined,
      settingsPayload: typeof settingsPayload === 'function' ? settingsPayload : undefined,
      normalizeLanguage: typeof normalizeLanguage === 'function' ? normalizeLanguage : undefined,
      currentLanguage: typeof currentLanguage === 'function' ? currentLanguage : undefined,
      applyLanguage: typeof applyLanguage === 'function' ? applyLanguage : undefined,
      subscribeLanguage: typeof subscribeLanguage === 'function' ? subscribeLanguage : undefined,
      translate: typeof translate === 'function' ? translate : undefined,
      zhDict: typeof zh !== 'undefined' ? zh : undefined,
      enDict: typeof en !== 'undefined' ? en : undefined,
      LANGUAGE_OPTIONS: typeof LANGUAGE_OPTIONS !== 'undefined' ? LANGUAGE_OPTIONS : undefined,
      DEFAULT_LANGUAGE: typeof DEFAULT_LANGUAGE === 'string' ? DEFAULT_LANGUAGE : undefined,
      createSettingsSection: typeof createSettingsSection === 'function' ? createSettingsSection : undefined,
      createPage, useSettingsEditor, subscribeSettingsChanged, notifySettingsChanged,
      countdownDuration, projectTimer, timerDigits, createTimerClient, TimerPopover, TimerControls, TimerHistory, ClockDial, TimerReadout,
      analysisGenerateGlyph: typeof analysisGenerateGlyph === 'function' ? analysisGenerateGlyph : undefined,
      AnalysisPage, AnalysisReport, TimeToolsSettings, CountdownPresetField,
      AnalysisModelSettings: typeof AnalysisModelSettings === 'function' ? AnalysisModelSettings : undefined,
      FloatingTimerSettings: typeof FloatingTimerSettings === 'function' ? FloatingTimerSettings : undefined,
      registerTimespanCommandUi, createPresenceReporter, CommandNotice, useRunningTask, FloatingTimer, TimerOverlay, floatingRect, moveFloatingPosition, normalizeFloatingPosition, floatingConversationAnchor,
      normalizeView: typeof normalizeView === 'function' ? normalizeView : undefined,
      nextTabIndex: typeof nextTabIndex === 'function' ? nextTabIndex : undefined,
      viewLabels: typeof viewLabels === 'function' ? viewLabels : undefined,
      TabNav: typeof TabNav === 'function' ? TabNav : undefined,
      renderOverviewView: typeof renderOverviewView === 'function' ? renderOverviewView : undefined,
      renderTrendView: typeof renderTrendView === 'function' ? renderTrendView : undefined,
      renderDetailsView: typeof renderDetailsView === 'function' ? renderDetailsView : undefined,
      renderSettingsView: typeof renderSettingsView === 'function' ? renderSettingsView : undefined,
      renderRecentSessions: typeof renderRecentSessions === 'function' ? renderRecentSessions : undefined,
      flattenRecentSessions: typeof flattenRecentSessions === 'function' ? flattenRecentSessions : undefined,
      filterWorkspaces: typeof filterWorkspaces === 'function' ? filterWorkspaces : undefined,
      viewTransitionDelay: typeof viewTransitionDelay === 'function' ? viewTransitionDelay : undefined,
      VIEW_ENTER_MS: typeof VIEW_ENTER_MS === 'number' ? VIEW_ENTER_MS : undefined,
      VIEW_EXIT_MS: typeof VIEW_EXIT_MS === 'number' ? VIEW_EXIT_MS : undefined,
      prefersReducedMotion: typeof prefersReducedMotion === 'function' ? prefersReducedMotion : undefined,
      normalizeFocus: typeof normalizeFocus === 'function' ? normalizeFocus : undefined,
      readStoredFocus: typeof readStoredFocus === 'function' ? readStoredFocus : undefined,
      writeStoredFocus: typeof writeStoredFocus === 'function' ? writeStoredFocus : undefined,
      focusTransitionMs: typeof focusTransitionMs === 'function' ? focusTransitionMs : undefined,
      FOCUS_KEY: typeof FOCUS_KEY === 'string' ? FOCUS_KEY : undefined,
      normalizeHeroMetric: typeof normalizeHeroMetric === 'function' ? normalizeHeroMetric : undefined,
      readStoredHeroMetric: typeof readStoredHeroMetric === 'function' ? readStoredHeroMetric : undefined,
      writeStoredHeroMetric: typeof writeStoredHeroMetric === 'function' ? writeStoredHeroMetric : undefined,
      HERO_METRIC_KEY: typeof HERO_METRIC_KEY === 'string' ? HERO_METRIC_KEY : undefined,
      HERO_METRIC_LEGACY_KEY: typeof HERO_METRIC_LEGACY_KEY === 'string' ? HERO_METRIC_LEGACY_KEY : undefined,
      renderZoomButton: typeof renderZoomButton === 'function' ? renderZoomButton : undefined,
      renderOverviewMetrics: typeof renderOverviewMetrics === 'function' ? renderOverviewMetrics : undefined,
      renderHeroFocusPage: typeof renderHeroFocusPage === 'function' ? renderHeroFocusPage : undefined,
      subtractCalendarMonths: typeof subtractCalendarMonths === 'function' ? subtractCalendarMonths : undefined,
      defaultHeatRange: typeof defaultHeatRange === 'function' ? defaultHeatRange : undefined,
      heatLevel: typeof heatLevel === 'function' ? heatLevel : undefined,
      buildHeatGrid: typeof buildHeatGrid === 'function' ? buildHeatGrid : undefined,
      buildHeatTip: typeof buildHeatTip === 'function' ? buildHeatTip : undefined,
      summarizeHeatDays: typeof summarizeHeatDays === 'function' ? summarizeHeatDays : undefined,
      summarizeHeatFocus: typeof summarizeHeatFocus === 'function' ? summarizeHeatFocus : undefined,
      renderDailyHeatmap: typeof renderDailyHeatmap === 'function' ? renderDailyHeatmap : undefined,
      renderMonthBars: typeof renderMonthBars === 'function' ? renderMonthBars : undefined,
      renderHeatmapFocusPage: typeof renderHeatmapFocusPage === 'function' ? renderHeatmapFocusPage : undefined,
      useDailySeries: typeof useDailySeries === 'function' ? useDailySeries : undefined,
      HEAT_DEFAULT_RANGE: typeof HEAT_DEFAULT_RANGE === 'string' ? HEAT_DEFAULT_RANGE : undefined,
      HEAT_RANGE_OPTIONS: typeof HEAT_RANGE_OPTIONS !== 'undefined' ? HEAT_RANGE_OPTIONS : undefined,
      HEAT_MONTH_ABBR: typeof HEAT_MONTH_ABBR !== 'undefined' ? HEAT_MONTH_ABBR : undefined,
      resolveHeatRange: typeof resolveHeatRange === 'function' ? resolveHeatRange : undefined,
      heatRangeLabel: typeof heatRangeLabel === 'function' ? heatRangeLabel : undefined,
      normalizeDetailsRange: typeof normalizeDetailsRange === 'function' ? normalizeDetailsRange : undefined,
      detailsRangeForPeriod: typeof detailsRangeForPeriod === 'function' ? detailsRangeForPeriod : undefined,
      resolveDetailsRange: typeof resolveDetailsRange === 'function' ? resolveDetailsRange : undefined,
      renderDetailsRangePicker: typeof renderDetailsRangePicker === 'function' ? renderDetailsRangePicker : undefined,
      DETAILS_RANGE_OPTIONS: typeof DETAILS_RANGE_OPTIONS !== 'undefined' ? DETAILS_RANGE_OPTIONS : undefined,
      DETAILS_SESSION_INITIAL: typeof DETAILS_SESSION_INITIAL === 'number' ? DETAILS_SESSION_INITIAL : undefined,
      DETAILS_SESSION_STEP: typeof DETAILS_SESSION_STEP === 'number' ? DETAILS_SESSION_STEP : undefined,
      heatLayoutFor: typeof heatLayoutFor === 'function' ? heatLayoutFor : undefined,
      buildMonthGrid: typeof buildMonthGrid === 'function' ? buildMonthGrid : undefined,
      buildYearMatrix: typeof buildYearMatrix === 'function' ? buildYearMatrix : undefined,
      renderHeatRangePicker: typeof renderHeatRangePicker === 'function' ? renderHeatRangePicker : undefined,
      HeatRangePicker: typeof HeatRangePicker === 'function' ? HeatRangePicker : undefined,
      heatRangeGlyph: typeof heatRangeGlyph === 'function' ? heatRangeGlyph : undefined,
      heatRangeOptionLabel: typeof heatRangeOptionLabel === 'function' ? heatRangeOptionLabel : undefined,
      renderTrendCard: typeof renderTrendCard === 'function' ? renderTrendCard : undefined,
      ChartReveal: typeof ChartReveal === 'function' ? ChartReveal : undefined,
      TextFade: typeof TextFade === 'function' ? TextFade : undefined,
      trendFocusStats: typeof trendFocusStats === 'function' ? trendFocusStats : undefined,
      renderTrendFocusPage: typeof renderTrendFocusPage === 'function' ? renderTrendFocusPage : undefined,
      TREND_FOCUS_HEIGHT: typeof TREND_FOCUS_HEIGHT === 'number' ? TREND_FOCUS_HEIGHT : undefined,
      SIDEBAR_TIP_DELAY_MS: typeof SIDEBAR_TIP_DELAY_MS === 'number' ? SIDEBAR_TIP_DELAY_MS : undefined,
    };\n${anchor}`)
  const React = createTestReact()
  const window = { __ModuleLoader__: { load: ({ factory }) => factory(() => React) }, ...windowExtras }
  vm.runInNewContext(source, { window, setInterval, clearInterval, crypto: { randomUUID: () => 'test-client' }, ...globals })
  return { ...window.__testFunctions, React }
}
