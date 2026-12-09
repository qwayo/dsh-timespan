/** DSH 浏览器按需模块：个人计划的工作区与宿主提醒共用同一个 Client 状态。 */
window.__ModuleLoader__.load({
  id: '@qwayo/dsh-timespan',
  chunk: 'client.plan.js',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const REFRESH_MS = 10_000
    const NOTICE_MS = 5_000
    const MODAL_EXIT_MS = 120
    const CHECK_FEEDBACK_MS = 180
    const FLOAT_STORAGE = 'dsh-timespan.plan.float'
    const REPORT_STATES = ['completed', 'missed', 'inProgress', 'upcoming', 'canceled']
    const PANE_NAMES = ['today', 'schedules', 'report']
    const LAST_MINUTE = 23 * 60 + 59
    const SLOT_PRESETS = [15, 30, 60]
    const PLAN_CSS = `
      .cs-plan-page { display: grid; gap: 12px; container: cs-plan / inline-size; }
      .cs-plan-toolbar, .cs-plan-card-head, .cs-plan-card-title,
      .cs-plan-report-controls, .cs-plan-range, .cs-plan-row-actions, .cs-plan-summary {
        display: flex; align-items: center; gap: 8px;
      }
      .cs-plan-toolbar, .cs-plan-report-controls, .cs-plan-card-head { flex-wrap: wrap; justify-content: space-between; }
      .cs-plan-tabs { display: flex; align-items: center; gap: 2px; padding: 2px;
        border: 1px solid var(--cs-line); border-radius: 9px; background: var(--cs-surface); }
      .cs-plan-tabs .cs-selection-thumb { background: var(--cs-plan-selection); border-radius: 6px; }
      .cs-plan-page {
        --cs-plan-time-column: 11ch;
        --cs-plan-check-width: 32px;
        --cs-plan-selection: color-mix(in srgb, var(--cs-signal) 11%, var(--cs-surface));
        --cs-plan-hint: color-mix(in srgb, var(--cs-signal) 5%, var(--cs-surface));
        --cs-plan-chart-missed: color-mix(in srgb, var(--cs-error) 66%, var(--cs-surface));
      }
      .cs-plan-tabs button, .cs-plan-weekdays button { min-height: 30px; padding: 4px 11px; border: 0; border-radius: 6px;
        background: transparent; color: var(--cs-ink-2); font: inherit; font-size: 12px; cursor: pointer; }
      .cs-plan-tabs button:hover { color: var(--cs-ink); }
      .cs-plan-tabs button:is([aria-selected=true], [aria-pressed=true]) { color: var(--cs-signal); font-weight: 650; }
      .cs-plan-tabs:not([data-selection-ready]) button:is([aria-selected=true], [aria-pressed=true]),
      .cs-plan-weekdays button[aria-pressed=true] { background: var(--cs-plan-selection); color: var(--cs-signal); }
      .cs-plan-pane { display: grid; gap: 8px; min-width: 0; }
      .cs-plan-pane:focus-visible { outline: 2px solid var(--cs-accent); outline-offset: 3px; border-radius: 12px; }
      .cs-plan-card { min-width: 0; padding: clamp(12px, 2.2cqi, 22px); border: 1px solid var(--cs-line);
        border-radius: 12px; background: var(--cs-surface); }
      .cs-plan-today { padding-block-end: clamp(8px, 1.15cqi, 12px); }
      .cs-plan-today .cs-plan-card-head { margin-block-end: 6px; }
      .cs-plan-card-head { min-height: 28px; margin-block-end: 9px; gap: 6px 10px; }
      .cs-plan-card-title { min-width: 0; gap: 7px; }
      .cs-plan-card-title > svg { color: var(--cs-signal); flex: none; }
      .cs-plan-card h3, .cs-plan-dialog h3 { margin: 0; font-size: 14px; line-height: 1.5; font-weight: 650; }
      .cs-plan-summary, .cs-plan-empty, .cs-plan-state, .cs-plan-time { color: var(--cs-ink-2, var(--cs-timer-muted)); font-size: 12px; }
      .cs-plan-summary { gap: 6px; font-variant-numeric: tabular-nums; }
      .cs-plan-summary svg { width: 17px; height: 17px; }
      .cs-plan-progress-track { stroke: var(--cs-line); }
      .cs-plan-progress-value { stroke: var(--cs-signal); transition: stroke-dashoffset 240ms var(--cs-ease); }
      .cs-plan-empty { margin: 0; padding: 13px 0 8px; line-height: 1.6; }
      .cs-plan-feedback { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 8px; margin: 5px 0;
        color: var(--cs-error, var(--cs-timer-error)); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
      .cs-plan-list { list-style: none; display: grid; margin: 0; padding: 0; }
      .cs-plan-row, .cs-plan-schedule, .cs-plan-missed-row { display: grid; align-items: center; gap: 6px 10px;
        min-height: 49px; padding-block: 7px; border-block-start: 1px solid var(--cs-line, var(--cs-timer-line)); }
      .cs-plan-row { grid-template-columns: var(--cs-plan-time-column, 11ch) var(--cs-plan-check-width, 32px) minmax(0, 1fr) auto var(--cs-plan-check-width, 32px);
        min-height: 40px; padding-block: 3px; }
      .cs-plan-schedule { grid-template-columns: calc(var(--cs-plan-time-column) + var(--cs-plan-check-width) + 10px) minmax(0, 1fr) auto; }
      .cs-plan-time { font: 12px/1.5 var(--cs-mono, "Cascadia Mono", Consolas, monospace);
        font-variant-numeric: tabular-nums; white-space: nowrap; }
      .cs-plan-item-name { min-width: 0; overflow-wrap: anywhere; font-size: 14px; line-height: 1.45; font-weight: 600; }
      .cs-plan-row[data-checked=true] .cs-plan-item-name, .cs-plan-row.is-canceled .cs-plan-item-name {
        color: var(--cs-ink-2, var(--cs-timer-muted)); }
      .cs-plan-row[data-checked=true] .cs-plan-item-name { text-decoration: line-through; text-decoration-thickness: 1px; }
      .cs-plan-state { display: inline-flex; align-items: center; justify-self: end; gap: 5px; }
      .cs-plan-row.is-inProgress .cs-plan-state { color: var(--cs-signal); font-weight: 600; }
      .cs-plan-row.is-inProgress .cs-plan-state::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
      .cs-plan-schedule-name { min-width: 0; display: grid; gap: 3px; }
      .cs-plan-schedule-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1px 10px; color: var(--cs-ink-2);
        font-size: 12px; line-height: 1.5; }
      .cs-plan-next { white-space: nowrap; }
      .cs-plan-row-actions { gap: 2px; justify-self: end; }
      .cs-plan-checkbox { position: relative; display: inline-grid; place-items: center; width: var(--cs-plan-check-width, 32px); height: 32px; cursor: pointer; }
      .cs-plan-check { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: inherit; }
      .cs-plan-check-mark { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; pointer-events: none;
        border: 1px solid color-mix(in srgb, var(--cs-ink-2, var(--cs-timer-muted)) 46%, transparent);
        color: var(--cs-signal); transition: background-color 160ms ease, border-color 160ms ease; }
      .cs-plan-check-mark svg { opacity: 0; stroke-dasharray: 15; stroke-dashoffset: 15;
        transition: stroke-dashoffset 180ms cubic-bezier(.2,.7,.2,1), opacity 120ms ease; }
      .cs-plan-check:not([aria-disabled=true]):hover + .cs-plan-check-mark { border-color: var(--cs-signal); }
      .cs-plan-check:checked + .cs-plan-check-mark { border-color: transparent; background: color-mix(in srgb, var(--cs-signal) 13%, transparent); }
      .cs-plan-check:checked + .cs-plan-check-mark svg { opacity: 1; stroke-dashoffset: 0; }
      .cs-plan-check:focus-visible + .cs-plan-check-mark { outline: 2px solid var(--cs-signal); outline-offset: 3px; }
      .cs-plan-check[aria-disabled=true] { cursor: wait; }
      .cs-plan-quiet, .cs-plan-icon, .cs-plan-add { display: inline-flex; align-items: center; justify-content: center; gap: 5px;
        min-height: 32px; padding: 4px 8px; border: 0; border-radius: 7px; background: transparent;
        color: var(--cs-ink-2, var(--cs-timer-muted)); font: inherit; font-size: 12px; line-height: 1.35; cursor: pointer;
        transition: color 140ms ease, background-color 140ms ease; }
      .cs-plan-icon { width: 32px; height: 32px; padding: 0; flex: none; }
      .cs-plan-row > .cs-info > .cs-plan-icon { width: var(--cs-plan-check-width); height: 32px; }
      .cs-plan-add { padding-inline: 9px 11px; color: var(--cs-signal); font-weight: 650; background: var(--cs-plan-selection); }
      .cs-plan-add svg { flex: none; }
      :is(.cs-plan-quiet, .cs-plan-icon):not(:disabled):hover, .cs-plan-icon[aria-expanded=true] {
        background: var(--cs-surface-2, var(--cs-timer-raised)); color: var(--cs-ink, var(--cs-timer-ink)); }
      .cs-plan-add:not(:disabled):hover { background: color-mix(in srgb, var(--cs-signal) 17%, var(--cs-surface)); }
      :is(.cs-plan-quiet, .cs-plan-icon, .cs-plan-add, .cs-plan-tabs button, .cs-plan-weekdays button):focus-visible {
        outline: 2px solid var(--cs-signal); outline-offset: 1px; }
      :is(.cs-plan-quiet, .cs-plan-icon, .cs-plan-add):disabled { cursor: default; opacity: .5; }
      .cs-plan-actions-menu { position: fixed; z-index: 90; display: grid; gap: 2px; width: max-content; padding: 4px;
        max-width: calc(100vw - 16px); border: 1px solid var(--cs-line); border-radius: 9px;
        background: var(--cs-surface); box-shadow: 0 10px 26px #0002; }
      .cs-plan-actions-menu[hidden] { display: none; }
      .cs-plan-actions-menu button { justify-content: start; padding-inline: 10px; text-align: start; }
      .cs-plan-actions-menu .is-danger { color: var(--cs-error); }
      .cs-plan-report-controls { position: relative; gap: 6px 10px; }
      .cs-plan-report-controls[data-pending=true]::after { content: ''; position: absolute; inset-inline: 3px; bottom: -6px;
        height: 2px; border-radius: 2px; background: color-mix(in srgb, var(--cs-signal) 35%, transparent); opacity: 0;
        animation: cs-plan-report-pending 960ms ease-in-out 180ms infinite; pointer-events: none; }
      @keyframes cs-plan-report-pending { 50% { opacity: 1; } }
      .cs-plan-report-body { min-width: 0; animation: cs-plan-report-in 170ms var(--cs-ease) both; }
      /* 固定定位的说明沿用视口坐标，报告只淡入。 */
      @keyframes cs-plan-report-in { from { opacity: .74; } }
      .cs-plan-range { min-width: 0; gap: 4px; }
      .cs-plan-range-date { min-width: 0; text-align: center; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
      .cs-plan-report-summary { display: grid; grid-template-columns: minmax(100px, .8fr) minmax(0, 3.5fr); align-items: center; gap: 14px 20px;
        padding-block: 15px; margin-block-start: 6px; border-block: 1px solid var(--cs-line); }
      .cs-plan-rate { display: grid; justify-items: start; gap: 4px; }
      .cs-plan-rate > strong { color: var(--cs-signal); font: 700 clamp(28px, 5cqi, 46px)/1 var(--cs-mono); letter-spacing: -.055em; }
      .cs-plan-rate > span { color: var(--cs-ink-2); font-size: 12px; font-weight: 550; }
      .cs-plan-totals { margin: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px 0; }
      .cs-plan-totals > div { display: grid; align-content: start; gap: 5px; padding-inline: clamp(4px, 1.3cqi, 14px); border-inline-start: 1px solid var(--cs-line); overflow-wrap: anywhere; }
      .cs-plan-totals dt { display: flex; align-items: center; gap: 5px; color: var(--cs-ink-2); font-size: 12px; line-height: 1.35; }
      .cs-plan-totals dt i { flex: 0 0 6px; height: 6px; border-radius: 50%; background: var(--cs-signal); }
      .cs-plan-totals .is-missed dt i { background: var(--cs-plan-chart-missed); }
      .cs-plan-totals dd { margin: 0; font: 650 20px/1.3 var(--cs-mono); }
      .cs-plan-trend, .cs-plan-missed { display: grid; gap: 8px; margin-block-start: 17px; }
      .cs-plan-days { list-style: none; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr);
        gap: 3px; margin: 0; padding: 0; }
      .cs-plan-days > li { min-width: 0; display: grid; justify-items: center; gap: 4px; }
      .cs-plan-days > li:focus-visible { outline: 2px solid var(--cs-focus); outline-offset: 2px; border-radius: 4px; }
      .cs-plan-day-track { position: relative; display: flex; flex-direction: column-reverse; align-items: center;
        width: 100%; height: 74px; border-block-end: 1px solid var(--cs-line); }
      .cs-plan-day-track > i { display: block; flex: none; width: min(75%, 19px); }
      .cs-plan-day-track .is-completed { background: var(--cs-signal); border-radius: 2px 2px 1px 1px; }
      .cs-plan-day-track .is-missed { background: var(--cs-plan-chart-missed); border-radius: 3px 3px 1px 1px; }
      .cs-plan-day-track:has(.is-missed) .is-completed { border-start-start-radius: 0; border-start-end-radius: 0; }
      .cs-plan-day-tick { position: relative; min-height: calc(1lh + 6px); color: var(--cs-ink-2); font: 11px/1.3 var(--cs-mono); }
      .cs-plan-days [aria-current=date] .cs-plan-day-tick { color: var(--cs-signal); font-weight: 700; }
      .cs-plan-days [aria-current=date] .cs-plan-day-tick::after { content: ''; position: absolute; left: 50%; bottom: 0;
        width: 4px; height: 4px; translate: -50% 0; border-radius: 50%; background: currentColor; }
      .cs-plan-missed-row { grid-template-columns: 23ch minmax(0, 1fr); min-height: 40px; }
      .cs-plan-dialog { box-sizing: border-box; width: min(458px, calc(100vw - 24px)); max-height: calc(100dvh - 24px);
        padding: 0; overflow: hidden; border: 1px solid var(--cs-line); border-radius: 16px;
        background: var(--cs-surface); color: var(--cs-ink); box-shadow: 0 3px 10px #0001, 0 20px 60px #0004;
        transition: opacity 120ms ease-in, translate 120ms ease-in, scale 120ms ease-in, display 120ms allow-discrete, overlay 120ms allow-discrete;
        opacity: 0; translate: 0 6px; scale: .985; }
      .cs-plan-dialog.is-confirmation { width: min(370px, calc(100vw - 24px)); }
      .cs-plan-dialog[open] { display: flex; flex-direction: column; opacity: 1; translate: none; scale: 1;
        transition-duration: 200ms; transition-timing-function: var(--cs-ease); }
      .cs-plan-dialog:not([open]), .cs-plan-dialog:not([open])::backdrop { pointer-events: none; }
      .cs-plan-dialog::backdrop { background: rgb(15 25 43 / 24%); backdrop-filter: blur(2px); opacity: 0;
        transition: opacity 120ms ease-in, display 120ms allow-discrete, overlay 120ms allow-discrete; }
      @media (prefers-reduced-transparency: reduce) { .cs-plan-dialog::backdrop { backdrop-filter: none; } }
      .cs-plan-dialog[open]::backdrop { opacity: 1; transition-duration: 180ms; }
      @starting-style {
        .cs-plan-dialog[open] { opacity: 0; translate: 0 8px; scale: .985; }
        .cs-plan-dialog[open]::backdrop { opacity: 0; }
      }
      .cs-plan-dialog-head, .cs-plan-dialog-actions { display: flex; align-items: center; gap: 6px; flex: none; padding: 10px 18px; }
      .cs-plan-dialog-head { justify-content: space-between; padding-block: 13px 7px; }
      .cs-plan-dialog-head .cs-plan-card-title { gap: 9px; }
      .cs-plan-dialog-head .cs-plan-card-title svg { box-sizing: content-box; padding: 6px; border-radius: 8px; background: var(--cs-plan-selection); }
      .cs-plan-dialog-head h3 { font-size: 16px; }
      .cs-plan-dialog-actions { justify-content: flex-end; border-block-start: 1px solid var(--cs-line); }
      .cs-plan-dialog-actions .cs-btn { min-height: 32px; padding-block: 4px; font-weight: 600; }
      .cs-plan-dialog-body { min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 6px 18px 16px; }
      .cs-plan-dialog-body > p { margin: 6px 0 0; font-size: 13px; line-height: 1.55; color: var(--cs-ink-2); }
      .cs-plan-dialog-body > strong { overflow-wrap: anywhere; }
      .cs-plan-form { display: flex; flex-direction: column; min-height: 0; }
      .cs-plan-inputs { display: grid; gap: 13px; min-inline-size: 0; border: 0; margin: 0; padding: 0; }
      .cs-plan-field { display: grid; gap: 5px; min-width: 0; color: var(--cs-ink); font-size: 12px; font-weight: 600; }
      .cs-plan-dialog-body > .cs-plan-field { margin-top: 10px; }
      .cs-plan-field input { display: block; box-sizing: border-box; width: 100%; min-width: 0; min-height: 35px;
        padding: 6px 9px; border: 1px solid var(--cs-line); border-radius: 7px;
        background: var(--cs-bg); color: var(--cs-ink); font: inherit; font-size: 14px; font-weight: 400; }
      .cs-plan-field input:focus-visible { outline: 2px solid var(--cs-signal); outline-offset: 1px; }
      .cs-plan-slot { min-width: 0; display: grid; gap: 6px; margin: 0; padding: 0; border: 0; }
      .cs-plan-slot legend { padding: 0; margin-block-end: 5px; font-size: 12px; font-weight: 600; }
      .cs-plan-slot-body { min-width: 0; border-radius: 10px; border: 1px solid var(--cs-line);
        background: var(--cs-plan-hint); padding: 8px 10px 5px; transition: border-color 160ms var(--cs-ease); }
      .cs-plan-slot-body:focus-within { border-color: color-mix(in srgb, var(--cs-signal) 44%, var(--cs-line)); }
      .cs-plan-slot-clock { display: grid; grid-template-columns: minmax(0, 1fr) minmax(18px, .45fr) minmax(0, 1fr); align-items: end; gap: 10px; }
      .cs-plan-slot-clock label { display: grid; min-width: 0; gap: 1px; color: var(--cs-ink-2); font-size: 11px; cursor: text; }
      .cs-plan-slot-clock label:focus-within { color: var(--cs-signal); }
      .cs-plan-slot-clock input { min-width: 0; width: 100%; height: 35px; padding: 0 5px; margin-inline-start: -5px;
        border: 1px solid color-mix(in srgb, var(--cs-line) 78%, transparent); border-radius: 6px;
        background: color-mix(in srgb, var(--cs-surface) 78%, transparent);
        color: var(--cs-ink); font: 650 clamp(19px, 5vw, 23px)/1 var(--cs-mono);
        font-variant-numeric: tabular-nums; letter-spacing: -.025em; transition: background-color 160ms var(--cs-ease), border-color 160ms var(--cs-ease); }
      .cs-plan-slot-clock input:hover, .cs-plan-slot-clock input:focus { background: var(--cs-surface);
        border-color: color-mix(in srgb, var(--cs-signal) 28%, var(--cs-line)); }
      .cs-plan-slot-clock input:focus-visible { outline: 1px solid var(--cs-signal); outline-offset: 1px; }
      .cs-plan-slot-clock input[aria-invalid=true] { border-color: var(--cs-error); }
      .cs-plan-slot-link { position: relative; margin: 0 0 17px; height: 1px; background: color-mix(in srgb, var(--cs-signal) 32%, var(--cs-line)); }
      .cs-plan-slot-link::before, .cs-plan-slot-link::after { content: ''; position: absolute; top: -2px; width: 5px; height: 5px;
        border-radius: 50%; background: color-mix(in srgb, var(--cs-signal) 48%, var(--cs-surface)); }
      .cs-plan-slot-link::before { inset-inline-start: 0; }
      .cs-plan-slot-link::after { inset-inline-end: 0; }
      .cs-plan-slot-footer, .cs-plan-slot-presets, .cs-plan-date-options { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 4px; }
      .cs-plan-slot-footer { justify-content: space-between; gap: 1px 8px; margin-block-start: 4px; padding-block-start: 4px;
        border-block-start: 1px solid var(--cs-line); }
      .cs-plan-shortcut { min-height: 27px; padding: 3px 6px; border: 1px solid transparent; border-radius: 5px;
        background: transparent; color: var(--cs-ink-2); font: 550 11px/1.3 var(--cs-font); white-space: nowrap; cursor: pointer;
        transition: color 140ms var(--cs-ease), background-color 140ms var(--cs-ease), scale 120ms var(--cs-ease); }
      .cs-plan-shortcut:not(:disabled):hover { background: var(--cs-surface); color: var(--cs-ink); }
      .cs-plan-shortcut[aria-pressed=true] { background: var(--cs-plan-selection); color: var(--cs-signal); }
      .cs-plan-shortcut:not(:disabled):active { scale: .95; }
      .cs-plan-shortcut:disabled { opacity: .5; cursor: default; }
      .cs-plan-slot-total { color: var(--cs-ink-2); font-size: 11px; white-space: nowrap; font-variant-numeric: tabular-nums; }
      .cs-plan-date-options { min-width: 0; }
      .cs-plan-date-options input { flex: 0 1 126px; min-width: 110px; font-size: 12.5px; padding-inline: 7px; }
      .cs-plan-date-presets { display: flex; flex: none; gap: 4px; border-radius: 5px; background: var(--cs-surface-2);
        --cs-indicator-color: color-mix(in srgb, var(--cs-signal) 42%, var(--cs-surface)); --cs-indicator-radius: 5px; }
      .cs-plan-date-presets .cs-plan-shortcut { min-height: 35px; padding-inline: 8px; color: var(--cs-ink); transition: none; }
      .cs-plan-date-presets .cs-plan-shortcut:is(:hover, [aria-pressed=true]) { background: transparent; }
      .cs-plan-date-presets > .cs-selection-thumb,
      .cs-plan-date-presets:not([data-selection-ready]) .cs-plan-shortcut[aria-pressed=true] {
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cs-signal) 76%, var(--cs-surface)); }
      .cs-plan-date-presets:not([data-selection-ready]) .cs-plan-shortcut[aria-pressed=true] { background: var(--cs-indicator-color); }
      .cs-plan-date-presets .cs-plan-shortcut:not(:disabled):active { scale: none; color: color-mix(in srgb, var(--cs-ink) 84%, var(--cs-signal)); }
      .cs-plan-options { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 8px 14px; }
      .cs-plan-field input[type=date] { color-scheme: var(--cs-plan-color-scheme, light); }
      .cs-appearance-dark .cs-plan-page { --cs-plan-color-scheme: dark; }
      .cs-plan-recurrence { justify-self: start; }
      .cs-plan-weekdays { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; padding: 2px; }
      .cs-plan-options .cs-collapse { grid-column: 1 / -1; margin-block-start: -8px; }
      .cs-plan-options .cs-collapse.is-open { margin-block-start: 0; }
      .cs-plan-weekdays button { padding-inline: 0; background: var(--cs-surface-2); }
      .cs-plan-overlap { margin-top: 10px; padding: 8px 10px; border-radius: 7px; background: var(--cs-plan-hint);
        border-inline-start: 2px solid var(--cs-signal); font-size: 12px; line-height: 1.55; overflow-wrap: anywhere; }
      .cs-plan-overlap ul { margin: 4px 0; padding-inline-start: 18px; }
      .cs-plan-sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden;
        clip-path: inset(50%); white-space: nowrap; }
      .cs-plan-float { --cs-plan-wide: min(328px, calc(100vw - 32px)); --cs-plan-preview: min(292px, calc(100vw - 32px));
        --cs-plan-idle-width: 78px;
        position: relative; display: grid; align-items: end; box-sizing: border-box; width: var(--cs-plan-idle-width); min-height: 44px;
        overflow: clip; border-radius: 23px; color: var(--cs-timer-ink);
        font-size: 13px; line-height: 1.45; pointer-events: auto;
        transition: width 240ms cubic-bezier(.2,.7,.2,1), border-radius 180ms ease;
        -webkit-app-region: no-drag; app-region: no-drag; }
      .cs-plan-float[aria-hidden=true] { pointer-events: none; }
      .cs-plan-float * { box-sizing: border-box; }
      .cs-plan-float[data-mode=notice] { width: var(--cs-plan-preview); border-radius: 14px; }
      .cs-plan-float[data-mode=expanded] { width: var(--cs-plan-wide); border-radius: 14px; }
      .cs-plan-float-trigger { position: absolute; z-index: 1; inset-inline-end: 3px; inset-block-end: 3px; height: 36px; width: 70px;
        border: 0; padding: 0; border-radius: 18px; color: var(--cs-signal); background: transparent; font: inherit; cursor: pointer; }
      .cs-plan-float[data-mode=notice] .cs-plan-float-trigger { inset: 0; width: 100%; height: 100%; border-radius: inherit; }
      .cs-plan-float-tag { position: absolute; inset-inline-end: 0; inset-block-end: 0; width: 70px; height: 36px;
        display: flex; justify-content: center; align-items: center; gap: 4px; border-radius: 18px; transition: background-color 140ms ease; }
      .cs-plan-float[data-mode=notice] .cs-plan-float-tag { inset-inline-end: 3px; inset-block-end: 3px; }
      .cs-plan-float-trigger:hover .cs-plan-float-tag, .cs-plan-float-trigger:focus-visible .cs-plan-float-tag { background: var(--cs-notice-wash); }
      .cs-plan-float :is(button):focus-visible { outline: 2px solid var(--cs-signal); outline-offset: -2px; }
      .cs-plan-float-count { color: var(--cs-timer-ink); font: 650 12px/1 var(--cs-mono, "Cascadia Mono", Consolas, monospace); }
      .cs-plan-float-chevron { color: var(--cs-timer-muted); transition: rotate 180ms cubic-bezier(.2,.7,.2,1); }
      .cs-plan-float-trigger[aria-expanded=true] .cs-plan-float-chevron { rotate: 180deg; }
      .cs-plan-float-clock { position: relative; display: grid; place-items: center; width: 26px; height: 26px; flex: none; }
      .cs-plan-clock-ring { position: absolute; inset: 0; transform: rotate(-90deg); width: 26px; height: 26px; }
      .cs-plan-clock-ring :first-child { opacity: .22; }
      .cs-plan-clock-ring .cs-plan-clock-hand { stroke-dasharray: 100; animation: cs-plan-countdown var(--cs-plan-notice-duration) linear both; }
      @keyframes cs-plan-countdown { to { stroke-dashoffset: 100; } }
      .cs-plan-float-reveal { grid-area: 1 / 1; display: grid; grid-template-rows: 0fr; min-width: 0;
        opacity: 0; visibility: hidden; pointer-events: none;
        transition: grid-template-rows 240ms cubic-bezier(.2,.7,.2,1), opacity 100ms ease, visibility 240ms; }
      .cs-plan-float-reveal.is-visible { grid-template-rows: 1fr; opacity: 1; visibility: visible; pointer-events: auto;
        transition: grid-template-rows 240ms cubic-bezier(.2,.7,.2,1), opacity 160ms ease 55ms, visibility 0ms; }
      .cs-plan-float-clip { min-height: 0; overflow: hidden; }
      .cs-plan-notice { width: calc(var(--cs-plan-preview) - 2px); min-height: 74px;
        display: grid; align-content: center; gap: 4px; padding: 11px 76px 11px 14px; }
      .cs-plan-notice-meta { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 7px;
        color: var(--cs-timer-muted); font-size: 11px; }
      .cs-plan-notice-meta .cs-plan-time { color: var(--cs-timer-ink); font-size: 12px; font-weight: 600; }
      .cs-plan-notice-meta .cs-plan-time + span::before { content: '·'; margin-inline-end: 6px; }
      .cs-plan-notice-title { margin: 0; min-width: 0; color: var(--cs-timer-ink); font-size: 16px; font-weight: 650;
        line-height: 1.4; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
      .cs-plan-float-panel { width: calc(var(--cs-plan-wide) - 2px); padding: 6px 11px 0; }
      .cs-plan-float-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 37px; }
      .cs-plan-float-head > strong { min-width: 0; font-weight: 650; padding-inline-start: 3px; }
      .cs-plan-float-list { overflow: auto; scrollbar-width: thin; overscroll-behavior: contain;
        max-height: min(235px, max(52px, 35dvh)); }
      .cs-plan-float-footer { display: flex; align-items: center; min-height: 39px; padding-inline-end: 65px; border-block-start: 1px solid var(--cs-timer-line); }
      .cs-plan-float-footer button { justify-content: start; text-align: start; }
      .cs-plan-float .cs-plan-row { grid-template-columns: 27px minmax(0, 1fr) auto; gap: 2px 6px; min-height: 45px; padding: 6px 3px 6px 0; }
      .cs-plan-float .cs-plan-checkbox { grid-row: 1 / 3; width: 27px; }
      .cs-plan-float .cs-plan-time { grid-area: 2 / 2; font-size: 11px; }
      .cs-plan-float .cs-plan-state { grid-area: 2 / 3; font-size: 11px; }
      .cs-plan-float .cs-plan-item-name { grid-area: 1 / 2 / 2 / 4; font-size: 13px; font-weight: 590; }
      .cs-plan-float .cs-plan-row[data-due=true] { background: var(--cs-notice-wash); }
      @starting-style {
        .cs-plan-float[data-mode=notice] { width: var(--cs-plan-idle-width); border-radius: 23px; }
        .cs-plan-float[data-mode=notice] .cs-plan-float-reveal.is-visible { grid-template-rows: 0fr; opacity: 0; }
      }
      @container cs-plan (max-width: 490px) {
        .cs-plan-row { grid-template-columns: var(--cs-plan-check-width) minmax(0, 1fr) auto var(--cs-plan-check-width); column-gap: 6px; }
        .cs-plan-today .cs-plan-row { row-gap: 1px; }
        .cs-plan-today .cs-plan-row .cs-plan-time { font-size: 11px; }
        .cs-plan-row .cs-plan-checkbox, .cs-plan-check-placeholder { grid-area: 1 / 1 / 3; }
        .cs-plan-row .cs-plan-time { grid-area: 2 / 2; }
        .cs-plan-row .cs-plan-item-name { grid-area: 1 / 2 / 2 / 4; }
        .cs-plan-row .cs-plan-state { grid-area: 2 / 3; }
        .cs-plan-row > .cs-info { grid-area: 1 / 4 / 3; }
        .cs-plan-schedule { grid-template-columns: minmax(0, 1fr) auto; padding-inline-start: calc(var(--cs-plan-check-width) + 6px); }
        .cs-plan-schedule > .cs-plan-time { grid-area: 2 / 1; }
        .cs-plan-row-actions { grid-area: 1 / 2 / 3; }
        .cs-plan-report-summary { grid-template-columns: 1fr; }
        .cs-plan-totals > div { padding-inline: 6px; }
        .cs-plan-missed-row { grid-template-columns: minmax(0, 1fr); gap: 3px; }
        .cs-plan-days { gap: 2px; }
      }
      @container cs-plan (max-width: 360px) {
        .cs-plan-totals { grid-template-columns: repeat(6, minmax(0, 1fr)); }
        .cs-plan-totals > div { grid-column: span 2; }
        .cs-plan-totals > div:nth-child(n+4) { grid-column: span 3; }
      }
      @media (pointer: coarse) {
        .cs-plan-page { --cs-plan-check-width: 40px; }
        .cs-plan-checkbox, .cs-plan-icon, .cs-plan-add, .cs-plan-tabs button { min-height: 40px; }
        .cs-plan-checkbox, .cs-plan-icon { min-width: 40px; }
        .cs-plan-float .cs-plan-row { grid-template-columns: 40px minmax(0, 1fr) auto; }
        .cs-plan-shortcut { min-height: 34px; }
      }
      @media (max-width: 390px) {
        .cs-plan-dialog-head, .cs-plan-dialog-actions, .cs-plan-dialog-body { padding-inline: 13px; }
        .cs-plan-options { grid-template-columns: 1fr; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cs-plan-progress-value, .cs-plan-check-mark, .cs-plan-check-mark svg, .cs-plan-float,
        .cs-plan-float-tag, .cs-plan-float-chevron, .cs-plan-float-reveal, .cs-plan-float-reveal.is-visible,
        .cs-plan-dialog, .cs-plan-dialog[open], .cs-plan-dialog::backdrop, .cs-plan-dialog[open]::backdrop,
        .cs-plan-slot-body, .cs-plan-slot-clock input, .cs-plan-shortcut { transition: none; }
        .cs-plan-clock-ring .cs-plan-clock-hand, .cs-plan-report-body, .cs-plan-report-controls[data-pending=true]::after { animation: none; }
      }
    `
    const COPY = {
      zh: {
        today: '今天', schedules: '安排', report: '报告', plan: '计划', add: '新增安排', edit: '编辑安排',
        loading: '正在读取计划…', loadError: '计划读取失败', retry: '重试', saveError: '计划保存失败，请重试',
        emptyToday: '今天还没有安排', emptySchedules: '没有可调整的安排', emptyReport: '这段时间没有计划事项',
        invalidTitle: '请输入事项名称', invalidClock: '请输入有效时间，例如 09:30 或 0930', invalidTime: '结束时间必须晚于开始时间，并在同一天内',
        invalidDate: '请选择今天或以后的日期', pastStart: '请选择尚未开始的时间', invalidDays: '至少选择一个星期几',
        stale: '这项安排已变化，请刷新后再试', invalidCancel: '请选择该安排尚未开始的日期',
        completed: '已完成', missed: '未完成', inProgress: '进行中', upcoming: '待开始', canceled: '已取消',
        save: '保存安排', saving: '正在保存…', cancel: '返回', close: '关闭', title: '事项名称',
        start: '开始', end: '结束', date: '日期', tomorrow: '明天', repeat: '重复', weekdaysLabel: '重复日期', once: '仅一次', weekly: '每周',
        timeSlot: '时段', clockHint: '可直接输入 09:30 或 0930。上下方向键每次调整 15 分钟', quickDuration: '快捷时长',
        minutes: '{count} 分钟', hours: '{count} 小时', slotTotal: '共 {duration}',
        weekdays: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'], nextDate: '下次',
        mark: '完成「{name}」', undo: '撤销「{name}」的完成状态', cancelOne: '取消某天', cancelToday: '取消今天这次',
        cancelOnce: '取消安排', cancelTitle: '取消这次安排', cancelDescription: '取消后，这一天的事项会标为「已取消」。',
        stop: '停止重复', stopDescription: '停止后，尚未开始的待办将从清单移除，已开始的事项和历史结果会保留。',
        overlap: '与以下安排的时段重叠', overlapMore: '另有 {count} 项重叠', overlapSave: '仍然保存',
        more: '更多安排操作', week: '周报', month: '月报', reportLoading: '正在汇总报告…', reportError: '报告读取失败',
        previous: '上一期', next: '下一期', current: '本期', completionRate: '完成率',
        rateDetails: '完成率口径', rateBasis: '完成率按已完成和时段已结束的未完成事项计算', trend: '每日完成情况', missedItems: '未完成事项',
        noMissed: '这段时间没有未完成事项', reportDay: '{date}，已完成 {completed} 项，未完成 {missed} 项',
        due: '计划开始', dueMultiple: '{count} 项计划开始', pending: '{count} 项计划待处理', pendingToday: '今日待处理',
        summary: '已完成 {done}/{total} 项',
        hide: '隐藏到下一次提醒', soundBlocked: '浏览器等待手动播放提示音', playSound: '播放提示音',
      },
      en: {
        today: 'Today', schedules: 'Schedules', report: 'Reports', plan: 'Plan', add: 'New schedule', edit: 'Edit schedule',
        loading: 'Loading plans…', loadError: 'Could not load plans', retry: 'Retry', saveError: 'Could not save the change. Try again.',
        emptyToday: 'Nothing scheduled for today', emptySchedules: 'No schedules to manage', emptyReport: 'No items in this period',
        invalidTitle: 'Enter a name for the item.', invalidClock: 'Enter a valid time, such as 09:30 or 0930.', invalidTime: 'Choose an end time later on the same day.',
        invalidDate: 'Choose today or a future date.', pastStart: 'Choose a start time in the future.', invalidDays: 'Select at least one day.',
        stale: 'This schedule has changed. Refresh and try again.', invalidCancel: 'Choose a scheduled date that has not started.',
        completed: 'Completed', missed: 'Missed', inProgress: 'In progress', upcoming: 'Upcoming', canceled: 'Canceled',
        save: 'Save schedule', saving: 'Saving…', cancel: 'Back', close: 'Close', title: 'Item name',
        start: 'Start', end: 'End', date: 'Date', tomorrow: 'Tomorrow', repeat: 'Repeat', weekdaysLabel: 'Repeat on', once: 'Once', weekly: 'Weekly',
        timeSlot: 'Time slot', clockHint: 'Enter e.g. 09:30 or 0930. The up and down arrows adjust by 15 minutes.', quickDuration: 'Duration shortcuts',
        minutes: '{count} min', hours: '{count} h', slotTotal: '{duration} total',
        weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], nextDate: 'Next',
        mark: 'Complete {name}', undo: 'Undo completion of {name}', cancelOne: 'Cancel a date', cancelToday: 'Cancel today’s item',
        cancelOnce: 'Cancel schedule', cancelTitle: 'Cancel this occurrence', cancelDescription: 'The item on this date will be marked as canceled.',
        stop: 'Stop repeating', stopDescription: 'Future pending items will be removed. Started items and past results will be kept.',
        overlap: 'Overlaps these scheduled items', overlapMore: '{count} more overlaps', overlapSave: 'Save anyway',
        more: 'More schedule actions', week: 'Weekly', month: 'Monthly', reportLoading: 'Preparing report…', reportError: 'Could not load the report',
        previous: 'Previous period', next: 'Next period', current: 'Current period', completionRate: 'Completion rate',
        rateDetails: 'How completion is calculated', rateBasis: 'Rate uses completed items and missed items whose time slot has ended.', trend: 'Daily results', missedItems: 'Missed items',
        noMissed: 'No missed items in this period', reportDay: '{date}, {completed} completed, {missed} missed',
        due: 'Starting now', dueMultiple: '{count} plans starting', pending: '{count} plans pending', pendingToday: 'Today’s pending plans',
        summary: '{done} of {total} completed',
        hide: 'Hide until the next reminder', soundBlocked: 'Play the chime manually', playSound: 'Play chime',
      },
    }

    function format(t, key, values) {
      return t(key).replace(/\{(\w+)\}/gu, (_, name) => String(values[name] ?? ''))
    }

    function itemKey(item) {
      return `${item.scheduleId}:${item.date}`
    }

    function reached(item) {
      return item.status === 'inProgress' || item.status === 'missed'
    }

    /** 由 Host 决定日期、提醒窗口和认领结果。Client 只管理本窗口的浮层与声音。 */
    function createPlanClient({ call, refreshOnSettings, audio, visible }) {
      const listeners = new Set()
      let state = { today: null, schedules: null, revision: 0, error: false, busy: false, notice: null, floatDate: null }
      let sequence = 0
      let reading = null
      let scheduleRead = null
      let schedulesRevision = -1
      let timer = null
      let noticeTimer = null
      let noticeId = 0
      let waiting = null
      let unsubscribeSettings = null
      let activation = null

      function restoreActivation() {
        try { return JSON.parse(window.sessionStorage.getItem(FLOAT_STORAGE)) }
        catch { return null }
      }

      function rememberActivation(value) {
        activation = value
        try {
          if (value) window.sessionStorage.setItem(FLOAT_STORAGE, JSON.stringify(value))
          else window.sessionStorage.removeItem(FLOAT_STORAGE)
        } catch {
          // 当前窗口仍可显示和隐藏提醒。
        }
      }

      function update(patch) {
        state = { ...state, ...patch }
        for (const listener of listeners) listener(state)
      }

      function collapseNotice() {
        clearTimeout(noticeTimer)
        if (state.notice?.active) update({ notice: { ...state.notice, active: false } })
      }

      function hide() {
        clearTimeout(noticeTimer)
        rememberActivation(null)
        update({ floatDate: null, notice: null })
      }

      function isCurrent(revision) {
        return state.revision === revision
      }

      function accept(today, schedules = null) {
        if (!Array.isArray(today?.items) || !Number.isFinite(today.now) || !Number.isFinite(today.nextCheckAt)) {
          throw new Error('计划快照无效')
        }
        if (schedules !== null && !Array.isArray(schedules.schedules)) throw new Error('安排快照无效')
        const closed = activation?.date !== today.date ||
          !today.items.some((item) => item.scheduleId === activation.scheduleId) || !today.items.some(reached)
        if (closed) {
          clearTimeout(noticeTimer)
          if (activation) rememberActivation(null)
        }
        let notice = closed ? null : state.notice
        if (notice?.active) {
          const pending = new Set(today.items.filter(reached).map(itemKey))
          const due = notice.items.filter((item) => pending.has(itemKey(item)))
          if (due.length < notice.items.length) notice = { ...notice, active: due.length > 0, items: due }
        }
        // 每份 Host 快照推进读取版本，涵盖本窗口写入、外部写入和时段跨过边界。
        const revision = state.revision + 1
        if (schedules !== null) schedulesRevision = revision
        update({ today, schedules: schedules ?? state.schedules, revision,
          error: false, floatDate: closed ? null : today.date, notice })
      }

      async function readSchedules(revision) {
        if (!isCurrent(revision) || schedulesRevision === revision) return
        if (scheduleRead?.revision === revision) return scheduleRead.promise
        const promise = call('getPlanSchedules', {}).then((schedules) => {
          if (!isCurrent(revision)) return
          if (!Array.isArray(schedules?.schedules)) throw new Error('安排快照无效')
          schedulesRevision = revision
          update({ schedules })
        }).finally(() => {
          if (scheduleRead?.promise === promise) scheduleRead = null
        })
        scheduleRead = { revision, promise }
        return promise
      }

      function showWaitingNotice() {
        if (!waiting || !visible() || !listeners.size) return
        const { items, sound } = waiting
        waiting = null
        const eligible = new Set(state.today?.items.filter((item) => item.status === 'inProgress').map(itemKey))
        const due = items.filter((item) => eligible.has(itemKey(item)))
        if (due.length === 0) return
        clearTimeout(noticeTimer)
        const blocked = sound && !audio.play()
        const notice = { id: ++noticeId, items: due, blocked, active: true }
        rememberActivation({ date: state.today.date, scheduleId: due[0].scheduleId })
        update({ floatDate: state.today.date, notice })
        // 宿主若允许自动播放，首次打开也可播放。浏览器需要手势时保留手动入口。
        if (blocked) void playSound(notice)
        noticeTimer = setTimeout(collapseNotice, NOTICE_MS)
      }

      function schedule() {
        clearTimeout(timer)
        if (!listeners.size || !visible()) return
        const untilBoundary = state.error ? REFRESH_MS : state.today?.nextCheckAt - state.today?.now
        timer = setTimeout(refresh, Math.max(100, Math.min(REFRESH_MS, untilBoundary || REFRESH_MS)))
      }

      function refresh() {
        if (!listeners.size || !visible() || state.busy) return Promise.resolve()
        if (reading) return reading
        const ticket = sequence
        const current = () => ticket === sequence && listeners.size > 0
        const request = (async () => {
          try {
            const today = await call('getPlanToday', {})
            if (!current()) return
            accept(today)
            showWaitingNotice()
            if (!visible() || !today.items.some((item) => item.reminderPending)) return
            const result = await call('claimPlanReminders', {})
            if (current() && result.items?.length) {
              waiting = { items: result.items, sound: result.sound === true }
              showWaitingNotice()
            }
          } catch {
            if (current()) update({ error: true })
          }
        })().finally(() => {
          if (reading === request) { reading = null; schedule() }
        })
        reading = request
        return request
      }

      function onVisibility() {
        if (visible()) void refresh()
        else clearTimeout(timer)
      }

      function unlock() {
        void audio.unlock()
      }

      async function playSound(notice = state.notice) {
        if (!notice?.blocked) return
        if (await audio.unlock() && state.notice === notice && visible() && audio.play()) {
          update({ notice: { ...notice, blocked: false } })
        }
      }

      return {
        snapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          listener(state)
          if (listeners.size === 1) {
            activation = restoreActivation()
            window.addEventListener('focus', onVisibility)
            document.addEventListener('visibilitychange', onVisibility)
            document.addEventListener('pointerdown', unlock, true)
            document.addEventListener('keydown', unlock, true)
            unsubscribeSettings = refreshOnSettings(onVisibility)
            onVisibility()
          }
          return () => {
            listeners.delete(listener)
            if (listeners.size) return
            ++sequence
            reading = null
            waiting = null
            state = { ...state, revision: state.revision + 1, notice: null, floatDate: null }
            clearTimeout(timer)
            clearTimeout(noticeTimer)
            unsubscribeSettings?.()
            window.removeEventListener('focus', onVisibility)
            document.removeEventListener('visibilitychange', onVisibility)
            document.removeEventListener('pointerdown', unlock, true)
            document.removeEventListener('keydown', unlock, true)
            audio.close()
          }
        },
        refresh,
        isCurrent,
        readSchedules,
        hide,
        collapseNotice,
        playSound: () => playSound(),
        async change(input) {
          if (state.busy) throw new Error('计划正在保存')
          update({ busy: true })
          try {
            // 先等本窗口已发出的读取与认领结束，写入结果才能直接取代旧快照。
            if (reading) await reading
            const result = await call('changePlan', input)
            accept(result.today, result.schedules)
            return result
          } finally {
            update({ busy: false })
            void refresh()
          }
        },
      }
    }

    function parseClock(value) {
      const match = /^(\d{1,2}):?(\d{2})$/u.exec(value.trim().normalize('NFKC'))
      if (!match) return null
      const hour = Number(match[1])
      const minute = Number(match[2])
      return hour < 24 && minute < 60 ? hour * 60 + minute : null
    }

    function clockText(minutes) {
      return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    }

    function slotMinutes(start, end) {
      return start !== null && end !== null && end > start ? end - start : null
    }

    function shiftDate(date, days) {
      const shifted = new Date(`${date}T00:00:00Z`)
      shifted.setUTCDate(shifted.getUTCDate() + days)
      return shifted.toISOString().slice(0, 10)
    }

    function makeDraft(schedule, today) {
      if (schedule) return { ...schedule, date: schedule.date ?? today.date }
      const now = new Date(today.now)
      const quarter = Math.floor((now.getHours() * 60 + now.getMinutes()) / 15) * 15 + 15
      const tomorrow = quarter + 30 > LAST_MINUTE
      return {
        requestId: window.crypto?.randomUUID?.() ?? `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`,
        title: '', repeat: 'once', date: tomorrow ? shiftDate(today.date, 1) : today.date,
        startTime: tomorrow ? '09:00' : clockText(quarter), endTime: tomorrow ? '09:30' : clockText(quarter + 30),
        weekdays: [now.getDay() || 7],
      }
    }

    function dateText(date, locale, options) {
      return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
    }

    function timeText(item) {
      return `${item.startTime}–${item.endTime}`
    }

    function createPlanUi({ call, refreshOnSettings, audio, visible, useLanguage, language, model,
      SelectionGroup, AnimatedCollapse, DetailGlyph, Info, nextTabIndex, useSurfaceFade, prefersReducedMotion,
      hoverTipProps, moveFocusByKey }) {
      const client = createPlanClient({ call, refreshOnSettings, audio, visible })
      const glyph = (name, size) => h(DetailGlyph, { name, size })

      function usePlan() {
        const [state, setState] = React.useState(client.snapshot)
        React.useEffect(() => client.subscribe(setState), [])
        return state
      }

      function useCopy() {
        useLanguage()
        const lang = language()
        return { t: (key) => COPY[lang][key], locale: lang === 'zh' ? 'zh-CN' : 'en-US' }
      }

      function usePlanSchedules({ revision, schedules }) {
        const [failedRevision, setFailedRevision] = React.useState(null)
        const [attempt, retry] = React.useState(0)
        React.useEffect(() => {
          let active = true
          client.readSchedules(revision).then(() => {
            if (active && client.isCurrent(revision)) setFailedRevision(null)
          }).catch(() => {
            if (active && client.isCurrent(revision)) setFailedRevision(revision)
          })
          return () => { active = false }
        }, [revision, attempt])
        return { data: schedules, error: failedRevision === revision, retry: () => retry((value) => value + 1) }
      }

      function usePlanReport(revision) {
        const [view, setView] = React.useState(() => ({ target: { period: 'week', offset: 0 }, report: null, error: false }))
        const [attempt, retry] = React.useState(0)
        const defaults = React.useRef({})
        const { target, report, error } = view
        const selected = React.useRef(target)
        const { period, offset } = target
        React.useEffect(() => {
          let active = true
          const current = () => active && selected.current === target && client.isCurrent(revision)
          const other = period === 'week' ? 'month' : 'week'
          call('getPlanReport', target).then((data) => {
            if (!current()) return
            if (offset === 0) defaults.current[period] = { revision, data }
            setView((current) => current.target === target ? { ...current, report: data, error: false } : current)
            // 仅预取本周与本月。历史期按需读，现有结果留到目标期就绪。
            if (offset === 0 && defaults.current[other]?.revision !== revision) {
              void call('getPlanReport', { period: other, offset: 0 }).then((data) => {
                if (current()) defaults.current[other] = { revision, data }
              }).catch(() => {})
            }
          }).catch(() => {
            if (current()) setView((current) => current.target === target ? { ...current, error: true } : current)
          })
          return () => { active = false }
        }, [target, revision, attempt])

        function select(nextPeriod, nextOffset) {
          const previous = selected.current
          const next = { period: nextPeriod, offset: typeof nextOffset === 'function' ? nextOffset(previous.offset) : nextOffset }
          if (next.period === previous.period && next.offset === previous.offset) return
          selected.current = next
          setView((current) => {
            const cached = defaults.current[next.period]
            const ready = next.offset === 0 && cached && client.isCurrent(cached.revision) ? cached.data : null
            return { target: next, report: ready ?? current.report, error: false }
          })
        }

        return { report, period, offset, select, error,
          pending: !error && (report?.period !== period || report?.offset !== offset),
          retry: () => { setView((current) => ({ ...current, error: false })); retry((value) => value + 1) } }
      }

      function LoadState({ loading, error, retry, t, report = false }) {
        if (error) return h('div', { className: 'cs-plan-feedback', role: 'alert' },
          h('span', null, t(report ? 'reportError' : 'loadError')), h('button', { type: 'button', className: 'cs-plan-quiet', onClick: retry }, t('retry')))
        return loading ? h('p', { className: 'cs-plan-empty', role: 'status' }, t(report ? 'reportLoading' : 'loading')) : null
      }

      function PlanIconButton({ icon, label, ...props }) {
        return h('button', { type: 'button', className: 'cs-plan-icon', 'aria-label': label, title: label, ...props }, glyph(icon, 15))
      }

      function PlanTabs({ view, onSelect, t, id }) {
        function onKeyDown(event, index) {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const next = nextTabIndex(index, event.key, PANE_NAMES.length)
          event.currentTarget.parentElement.querySelectorAll('[role=tab]')[next]?.focus()
          onSelect(PANE_NAMES[next])
        }
        return h(SelectionGroup, { className: 'cs-plan-tabs', value: view, role: 'tablist', 'aria-label': t('plan') },
          PANE_NAMES.map((name, index) => h('button', {
            key: name, id: `${id}-${name}`, type: 'button', role: 'tab', 'aria-selected': name === view,
            'aria-controls': `${id}-panel`, tabIndex: name === view ? 0 : -1,
            onClick: () => onSelect(name), onKeyDown: (event) => onKeyDown(event, index),
          }, t(name))))
      }

      function PlanItemList({ items, t, busy, finishing = null, recent, onToggle, onCancel }) {
        return h('ul', { className: 'cs-plan-list' }, items.map((item) => {
          const key = itemKey(item)
          const checked = item.status === 'completed' || key === finishing
          return h('li', {
            className: `cs-plan-row is-${item.status}`, key, 'data-checked': checked || undefined, 'data-due': recent?.has(key) || undefined,
          },
            h('span', { className: 'cs-plan-time' }, timeText(item)),
            item.status !== 'canceled' ? h('label', { className: 'cs-plan-checkbox' }, h('input', {
              className: 'cs-plan-check', type: 'checkbox', checked, 'aria-disabled': busy || undefined,
              'aria-label': format(t, checked ? 'undo' : 'mark', { name: item.title }),
              onChange: (event) => { if (!busy) onToggle(item, event.target.checked, event.currentTarget) },
            }), h('span', { className: 'cs-plan-check-mark', 'aria-hidden': true }, glyph('check', 11))) :
              h('span', { className: 'cs-plan-check-placeholder', 'aria-hidden': true }),
            h('span', { className: 'cs-plan-item-name' }, item.title),
            checked ? null : h('span', { className: 'cs-plan-state' }, t(item.status)),
            item.status === 'upcoming' && onCancel ? h(Info, {
              icon: glyph('cancel-slot', 15), buttonClassName: 'cs-plan-icon', message: t('cancelToday'),
              label: `${t('cancelToday')} · ${item.title}`, disabled: busy, delay: 400,
              onClick: (event) => { event.currentTarget.focus({ preventScroll: true }); onCancel(item) },
            }) : null)
        }))
      }

      function PlanToday({ state, t, locale, onToggle, onCancel }) {
        const today = state.today
        const planned = today?.items.filter((item) => item.status !== 'canceled').length ?? 0
        const done = today?.items.filter((item) => item.status === 'completed').length ?? 0
        return h('div', { className: 'cs-plan-card cs-plan-today' },
          today ? h('header', { className: 'cs-plan-card-head' },
            h('div', { className: 'cs-plan-card-title' }, glyph('calendar', 16), h('h3', null, dateText(today.date, locale, { dateStyle: 'full' }))),
            planned ? h('span', { className: 'cs-plan-summary' },
              h('svg', { viewBox: '0 0 18 18', fill: 'none', 'aria-hidden': true },
                h('circle', { cx: 9, cy: 9, r: 6, strokeWidth: 2, className: 'cs-plan-progress-track' }),
                h('circle', { cx: 9, cy: 9, r: 6, strokeWidth: 2, pathLength: 100, strokeDasharray: 100,
                  strokeDashoffset: 100 - 100 * done / planned, strokeLinecap: 'round', transform: 'rotate(-90 9 9)', className: 'cs-plan-progress-value' })),
              format(t, 'summary', { done, total: planned })) : null) : null,
          h(LoadState, { loading: !today, error: state.error, retry: client.refresh, t }),
          today?.items.length ? h(PlanItemList, { items: today.items, t, busy: state.busy, onToggle, onCancel }) : null,
          today && today.items.length === 0 ? h('p', { className: 'cs-plan-empty' }, t('emptyToday')) : null)
      }

      function ScheduleActions({ item, t, busy, edit, confirm }) {
        const weekly = item.repeat === 'weekly'
        const menuId = React.useId()
        const [open, setOpen] = React.useState(false)
        const root = React.useRef(null)
        const trigger = React.useRef(null)
        const menu = React.useRef(null)
        const focusLast = React.useRef(false)
        const menuVisible = useSurfaceFade(open, menu)

        React.useLayoutEffect(() => {
          if (!open) return undefined
          const place = () => {
            const rect = trigger.current.getBoundingClientRect()
            const { offsetWidth: width, offsetHeight: height } = menu.current
            const position = model.clampTipPosition(rect, { width, height }, {
              width: window.innerWidth, height: window.innerHeight,
            }, { prefer: 'bottom', gap: 4 })
            Object.assign(menu.current.style, { left: `${position.left}px`, top: `${position.top}px` })
          }
          const outside = (event) => { if (!root.current.contains(event.target)) setOpen(false) }
          place()
          menu.current.querySelector(focusLast.current ? 'button:last-child' : 'button')?.focus({ preventScroll: true })
          document.addEventListener('pointerdown', outside, true)
          window.addEventListener('resize', place)
          window.addEventListener('scroll', place, true)
          return () => {
            document.removeEventListener('pointerdown', outside, true)
            window.removeEventListener('resize', place)
            window.removeEventListener('scroll', place, true)
          }
        }, [open])

        function close() {
          trigger.current?.focus({ preventScroll: true })
          setOpen(false)
        }

        function choose(request) {
          close()
          confirm(request)
        }

        function navigate(event) {
          if (event.key === 'Escape' && open) {
            event.preventDefault()
            event.stopPropagation()
            close()
            return
          }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
          if (!open) {
            if (event.target !== trigger.current || !event.key.startsWith('Arrow')) return
            event.preventDefault()
            focusLast.current = event.key === 'ArrowUp'
            setOpen(true)
            return
          }
          event.preventDefault()
          const buttons = [...menu.current.querySelectorAll('button')]
          const index = buttons.indexOf(document.activeElement)
          const next = nextTabIndex(Math.max(0, index), event.key.replace('Down', 'Right').replace('Up', 'Left'), buttons.length)
          buttons[next]?.focus({ preventScroll: true })
        }

        return h('div', { className: 'cs-plan-row-actions', ref: root, onKeyDown: navigate,
          onBlur: (event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) } },
          h(PlanIconButton, { icon: 'edit', label: `${t('edit')} · ${item.title}`, disabled: busy, onClick: () => edit(item) }),
          h('button', { type: 'button', className: 'cs-plan-icon', ref: trigger, title: t('more'),
            'aria-label': `${t('more')} · ${item.title}`, 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': menuId,
            disabled: busy, onClick: () => { focusLast.current = false; setOpen(!open) } }, glyph('more', 16)),
          h('div', { className: 'cs-plan-actions-menu', ref: menu, id: menuId, role: 'menu', 'aria-label': t('more'),
            hidden: !menuVisible, inert: open ? undefined : '', 'aria-hidden': !open },
            h('button', { className: 'cs-plan-quiet', type: 'button', role: 'menuitem', tabIndex: -1, disabled: busy,
              onClick: () => choose({ kind: 'cancel', item, pick: weekly, date: item.nextDate }) }, glyph('cancel-slot', 14), t(weekly ? 'cancelOne' : 'cancelOnce')),
            weekly ? h('button', { className: 'cs-plan-quiet is-danger', type: 'button', role: 'menuitem', tabIndex: -1, disabled: busy,
              onClick: () => choose({ kind: 'stop', item }) }, glyph('stop-repeat', 14), t('stop')) : null))
      }

      function PlanSchedules({ state, t, locale, edit, confirm }) {
        const { data: value, error, retry } = usePlanSchedules(state)
        const rows = value?.schedules ?? []
        return h('div', { className: 'cs-plan-card' },
          h('header', { className: 'cs-plan-card-head' },
            h('div', { className: 'cs-plan-card-title' }, glyph('count', 16), h('h3', null, t('schedules')))),
          h(LoadState, { loading: !value, error, retry, t }),
          value && !rows.length ? h('p', { className: 'cs-plan-empty' }, t('emptySchedules')) : null,
          rows.length ? h('ul', { className: 'cs-plan-list cs-plan-schedule-list' }, rows.map((item) => {
            const weekly = item.repeat === 'weekly'
            const options = { month: 'short', day: 'numeric' }
            const recurrence = weekly ? item.weekdays.map((day) => t('weekdays')[day - 1]).join(' · ') : t('once')
            return h('li', { key: item.id, className: 'cs-plan-schedule' },
              h('span', { className: 'cs-plan-time' }, timeText(item)),
              h('div', { className: 'cs-plan-schedule-name' },
                h('strong', { className: 'cs-plan-item-name' }, item.title),
                h('div', { className: 'cs-plan-schedule-meta' }, h('span', null, recurrence),
                  item.nextDate ? h('span', { className: 'cs-plan-next' }, `${t('nextDate')} ${dateText(item.nextDate, locale, options)}`) : null)),
              h(ScheduleActions, { item, t, busy: state.busy, edit, confirm }))
          })) : null)
      }

      function PlanReport({ state, t, locale, hoverTip }) {
        const { period, offset, report, select, pending, error, retry } = usePlanReport(state.revision)
        React.useEffect(() => { hoverTip?.hide() }, [report?.period, report?.fromDate])
        const shownPeriod = report?.period ?? period
        const count = (key) => report.totals[key] ?? 0
        const shownYear = state.today?.date.slice(0, 4)
        const range = report ? [report.fromDate, report.toDate].map((date) => dateText(date, locale,
          { month: 'short', day: 'numeric', ...(date.slice(0, 4) !== shownYear ? { year: 'numeric' } : {}) })).join(' – ') : ''
        const missed = report?.items.filter((item) => item.status === 'missed') ?? []
        const max = report ? Math.max(1, ...report.days.map((day) => day.completed + day.missed)) : 1
        return h('div', { className: 'cs-plan-card cs-plan-report' },
          h('header', { className: 'cs-plan-report-controls', 'data-pending': pending && !!report },
            h(SelectionGroup, { className: 'cs-plan-tabs', value: shownPeriod, role: 'group', 'aria-label': t('report') },
              ['week', 'month'].map((value) => h('button', { type: 'button', key: value, 'aria-pressed': shownPeriod === value,
                onClick: () => select(value, 0) }, t(value)))),
            h('div', { className: 'cs-plan-range' },
              h(PlanIconButton, { icon: 'chevron-left', label: t('previous'), onClick: () => select(period, (value) => value - 1) }),
              h('span', { className: 'cs-plan-range-date', 'aria-live': 'polite' }, range || '—'),
              h(PlanIconButton, { icon: 'chevron-right', label: t('next'), disabled: offset === 0,
                onClick: () => select(period, (value) => Math.min(0, value + 1)) }),
              offset < 0 ? h('button', { type: 'button', className: 'cs-plan-quiet', onClick: () => select(period, 0) }, t('current')) : null)),
          h(LoadState, { loading: !report, error, retry, t, report: true }),
          report ? h('div', { className: 'cs-plan-report-body', key: `${report.period}:${report.fromDate}`, 'aria-busy': pending || undefined },
            report.items.length ? h(React.Fragment, null,
            h('div', { className: 'cs-plan-report-summary' },
              h('div', { className: 'cs-plan-rate' }, h('strong', null, report.completionRate === null ? '—' :
                new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(report.completionRate)),
              h('span', { className: 'cs-plan-card-title' }, t('completionRate'),
                h(Info, { message: t('rateBasis'), label: t('rateDetails') }))),
              h('dl', { className: 'cs-plan-totals' }, REPORT_STATES.map((key) => h('div', { key, className: `is-${key}` },
                h('dt', null, key === 'completed' || key === 'missed' ? h('i', { 'aria-hidden': true }) : null, t(key)),
                h('dd', null, count(key)))))),
            h('section', { className: 'cs-plan-trend' },
              h('h3', null, t('trend')),
              h('ul', { className: 'cs-plan-days' }, report.days.map((day, index) => {
                const date = dateText(day.date, locale, { dateStyle: 'medium' })
                const label = format(t, 'reportDay', { date, completed: day.completed, missed: day.missed })
                const showLabel = shownPeriod === 'week' || index === 0 || index === report.days.length - 1 ||
                  ((index + 1) % 5 === 0 && index < report.days.length - 2)
                  const current = day.date === state.today?.date
                const hasBar = day.completed > 0 || day.missed > 0
                return h('li', {
                  key: day.date, tabIndex: 0, 'aria-current': current ? 'date' : undefined, 'aria-label': label,
                  onKeyDown: (event) => moveFocusByKey(event, '.cs-plan-days > li'),
                  ...hoverTipProps(hoverTip, date, [
                    { key: 'completed', label: t('completed'), value: day.completed },
                    { key: 'missed', label: t('missed'), value: day.missed },
                  ], { anchorSelector: hasBar ? '.cs-plan-day-track > i:last-child' : '.cs-plan-day-track', anchorEdge: hasBar ? 'top' : 'bottom' }),
                },
                  h('span', { className: 'cs-plan-day-track', 'aria-hidden': true },
                    day.completed ? h('i', { className: 'is-completed', style: { height: `${100 * day.completed / max}%` } }) : null,
                    day.missed ? h('i', { className: 'is-missed', style: { height: `${100 * day.missed / max}%` } }) : null),
                    h('span', { className: 'cs-plan-day-tick', 'aria-hidden': true }, showLabel ? Number(day.date.slice(-2)) : ''))
              }))),
            h('section', { className: 'cs-plan-missed' },
              h('h3', null, t('missedItems')),
              missed.length ? h('ul', { className: 'cs-plan-list' }, missed.map((item) => h('li', { key: itemKey(item), className: 'cs-plan-missed-row' },
                h('span', { className: 'cs-plan-time' }, `${dateText(item.date, locale, { month: 'short', day: 'numeric' })} · ${timeText(item)}`),
                h('strong', { className: 'cs-plan-item-name' }, item.title)))) : h('p', { className: 'cs-plan-empty' }, t('noMissed')))) :
            h('p', { className: 'cs-plan-empty' }, t('emptyReport'))) : null)
      }

      function Modal({ label, icon, close, busy, children, t, confirmation = false }) {
        const dialog = React.useRef(null)
        const heading = React.useId()
        const exit = React.useRef(null)
        React.useLayoutEffect(() => {
          const node = dialog.current
          node.showModal()
          node.querySelector('[data-plan-initial]')?.focus()
          return () => {
            clearTimeout(exit.current)
            if (node.open) node.close()
          }
        }, [])
        function dismiss() {
          if (!dialog.current?.open) return
          dialog.current.close()
          if (prefersReducedMotion()) close()
          else exit.current = setTimeout(close, MODAL_EXIT_MS)
        }
        return h('dialog', { className: `cs-plan-dialog${confirmation ? ' is-confirmation' : ''}`, ref: dialog, 'aria-labelledby': heading,
          onCancel: (event) => { event.preventDefault(); if (!busy) dismiss() } },
          h('header', { className: 'cs-plan-dialog-head' },
            h('div', { className: 'cs-plan-card-title' }, glyph(icon, 17), h('h3', { id: heading }, label)),
            h(PlanIconButton, { icon: 'close', label: t('close'), disabled: busy, onClick: dismiss })),
          children(dismiss))
      }

      function actionError(error, t, fallback = 'saveError') {
        const keys = { NOT_FOUND: 'stale', ITEM_LOCKED: fallback === 'invalidCancel' ? fallback : 'stale' }
        return t(keys[error?.code] ?? fallback)
      }

      function durationLabel(t, minutes) {
        const hours = Math.floor(minutes / 60)
        const remainder = minutes % 60
        return [hours ? format(t, 'hours', { count: hours }) : '',
          remainder ? format(t, 'minutes', { count: remainder }) : ''].filter(Boolean).join(' ')
      }

      function PlanSlot({ draft, t, startChanged, endChanged, chooseDuration, invalid }) {
        const hint = React.useId()
        const start = parseClock(draft.startTime)
        const end = parseClock(draft.endTime)
        const duration = slotMinutes(start, end)
        const clock = (label, name, minutes, change) => h('label', null,
          h('span', null, t(label)), h('input', {
            type: 'text', name, value: draft[name], inputMode: 'numeric', autoComplete: 'off', maxLength: 5,
            required: true, 'aria-describedby': hint,
            'aria-invalid': invalid && (minutes === null || (label === 'end' && start !== null && end <= start)) || undefined,
            onChange: (event) => change(event.target.value),
            onBlur: (event) => {
              if (minutes !== null && event.target.value !== clockText(minutes)) change(clockText(minutes))
            },
            onKeyDown: (event) => {
              if (minutes === null || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
              event.preventDefault()
              const next = minutes + (event.key === 'ArrowUp' ? 15 : -15)
              change(clockText(Math.max(0, Math.min(LAST_MINUTE, next))))
            },
          }))
        return h('fieldset', { className: 'cs-plan-slot' }, h('legend', null, t('timeSlot')),
          h('span', { className: 'cs-plan-sr-only', id: hint }, t('clockHint')),
          h('div', { className: 'cs-plan-slot-body' },
            h('div', { className: 'cs-plan-slot-clock' }, clock('start', 'startTime', start, startChanged),
              h('span', { className: 'cs-plan-slot-link', 'aria-hidden': true }), clock('end', 'endTime', end, endChanged)),
            h('div', { className: 'cs-plan-slot-footer' },
              h('div', { className: 'cs-plan-slot-presets', role: 'group', 'aria-label': t('quickDuration') },
                SLOT_PRESETS.map((minutes) => h('button', { key: minutes, type: 'button', className: 'cs-plan-shortcut',
                  disabled: start === null || start + minutes > LAST_MINUTE,
                  onClick: () => chooseDuration(minutes), 'aria-pressed': duration === minutes }, durationLabel(t, minutes)))),
              h('span', { className: 'cs-plan-slot-total' }, duration && format(t, 'slotTotal', { duration: durationLabel(t, duration) })))))
      }

      function PlanDateField({ value, today, t, change }) {
        const id = React.useId()
        const tomorrow = shiftDate(today, 1)
        const preset = value === today || value === tomorrow ? value : null
        return h('div', { className: 'cs-plan-field' }, h('label', { htmlFor: id }, t('date')),
          h('div', { className: 'cs-plan-date-options' },
            h('input', { id, name: 'date', type: 'date', required: true, value, min: today, onChange: (event) => change(event.target.value) }),
            h(SelectionGroup, { as: 'span', className: 'cs-plan-date-presets', value: preset, snapValue: null },
              [[today, 'today'], [tomorrow, 'tomorrow']].map(([date, key]) =>
                h('button', { key, type: 'button', className: 'cs-plan-shortcut', 'aria-pressed': date === value,
                  onClick: () => change(date) }, t(key))))))
      }

      function PlanEditor({ schedule, today, close, t, locale }) {
        const [draft, setDraft] = React.useState(() => makeDraft(schedule, today))
        const [duration, setDuration] = React.useState(() => slotMinutes(parseClock(draft.startTime), parseClock(draft.endTime)))
        const [overlaps, setOverlaps] = React.useState(null)
        const [error, setError] = React.useState('')
        const [busy, setBusy] = React.useState(false)
        function patch(values) {
          setDraft((current) => ({ ...current, ...values }))
          setError('')
          setOverlaps(null)
        }
        function startChanged(startTime) {
          const start = parseClock(startTime)
          if (start === null || duration === null) patch({ startTime })
          else patch({ startTime, endTime: clockText(Math.min(LAST_MINUTE, start + duration)) })
        }
        function endChanged(endTime) {
          setDuration(slotMinutes(parseClock(draft.startTime), parseClock(endTime)))
          patch({ endTime })
        }
        function chooseDuration(minutes) {
          const start = parseClock(draft.startTime)
          if (start !== null && start + minutes <= LAST_MINUTE) endChanged(clockText(start + minutes))
        }
        function invalidField(title, start, end) {
          if (!title) return ['invalidTitle', 'title']
          if (start === null || end === null) return ['invalidClock', start === null ? 'startTime' : 'endTime']
          if (end <= start) return ['invalidTime', 'endTime']
          if (draft.repeat === 'weekly' && !draft.weekdays.length) return ['invalidDays']
          if (draft.repeat === 'once' && (!draft.date || draft.date < today.date)) return ['invalidDate', 'date']
          return null
        }
        async function save(event, dismiss) {
          event.preventDefault()
          if (busy) return
          const title = draft.title.trim()
          const start = parseClock(draft.startTime)
          const end = parseClock(draft.endTime)
          const invalid = invalidField(title, start, end)
          if (invalid) {
            const [key, field] = invalid
            setError(t(key))
            if (field) event.currentTarget.elements.namedItem(field)?.focus()
            return
          }
          const input = { ...draft, title, startTime: clockText(start), endTime: clockText(end), action: 'save' }
          setBusy(true)
          setError('')
          try {
            if (overlaps === null) {
              const result = await call('checkPlanOverlap', input)
              if (result.overlaps.length) { setOverlaps(result.overlaps); return }
            }
            await client.change(input)
            dismiss()
          } catch (failure) {
            setError(actionError(failure, t, failure?.code === 'INVALID_INPUT' && input.repeat === 'once' ? 'pastStart' : 'saveError'))
          } finally {
            setBusy(false)
          }
        }
        const weekly = draft.repeat === 'weekly'
        return h(Modal, { label: t(schedule ? 'edit' : 'add'), icon: schedule ? 'edit' : 'calendar', close, busy, t },
          (dismiss) => h('form', { className: 'cs-plan-form', noValidate: true, onSubmit: (event) => save(event, dismiss) },
            h('div', { className: 'cs-plan-dialog-body' },
              h('fieldset', { className: 'cs-plan-inputs', disabled: busy },
                h('label', { className: 'cs-plan-field' }, h('span', null, t('title')), h('input', {
                  type: 'text', name: 'title', 'data-plan-initial': true, maxLength: 100, required: true,
                  value: draft.title, onChange: (event) => patch({ title: event.target.value }),
                })),
                h(PlanSlot, { draft, t, startChanged, endChanged, chooseDuration,
                  invalid: error === t('invalidClock') || error === t('invalidTime') }),
                h('div', { className: 'cs-plan-options' },
                  h('div', { className: 'cs-plan-field' }, h('span', { 'aria-hidden': true }, t('repeat')),
                    h(SelectionGroup, { value: draft.repeat, className: 'cs-plan-tabs cs-plan-recurrence', role: 'group', 'aria-label': t('repeat') },
                      ['once', 'weekly'].map((value) => h('button', { key: value, type: 'button', 'aria-pressed': draft.repeat === value,
                        onClick: () => patch({ repeat: value }) }, t(value))))),
                  weekly ? null : h(PlanDateField, { value: draft.date, today: today.date, t, change: (date) => patch({ date }) }),
                  h(AnimatedCollapse, { open: weekly },
                    h('div', { className: 'cs-plan-weekdays', role: 'group', 'aria-label': t('weekdaysLabel') },
                      t('weekdays').map((day, index) => {
                        const value = index + 1
                        const selected = draft.weekdays.includes(value)
                        return h('button', { type: 'button', key: value, 'aria-pressed': selected,
                          onClick: () => patch({ weekdays: selected ? draft.weekdays.filter((weekday) => weekday !== value) : [...draft.weekdays, value].sort() }) }, day)
                      }))))),
              h(AnimatedCollapse, { open: Boolean(error || overlaps) },
                error ? h('p', { className: 'cs-plan-feedback', role: 'alert' }, error) : null,
                overlaps ? h('div', { className: 'cs-plan-overlap', role: 'status' }, h('strong', null, t('overlap')),
                  h('ul', null, overlaps.slice(0, 3).map((item) => h('li', { key: itemKey(item) },
                    `${dateText(item.date, locale, { month: 'short', day: 'numeric' })} · ${timeText(item)} · ${item.title}`))),
                  overlaps.length > 3 ? h('span', null, format(t, 'overlapMore', { count: overlaps.length - 3 })) : null) : null)),
            h('footer', { className: 'cs-plan-dialog-actions' },
              h('button', { type: 'button', className: 'cs-plan-quiet', disabled: busy, onClick: dismiss }, t('cancel')),
              h('button', { type: 'submit', className: 'cs-btn is-primary', disabled: busy }, t(busy ? 'saving' : overlaps ? 'overlapSave' : 'save')))))
      }

      function PlanConfirmation({ today, request, t, locale, close }) {
        const [date, setDate] = React.useState(request.date ?? today.date)
        const [busy, setBusy] = React.useState(false)
        const [error, setError] = React.useState('')
        const stop = request.kind === 'stop'
        const scheduleId = request.item.scheduleId ?? request.item.id
        async function confirm(event, dismiss) {
          event.preventDefault()
          if (busy) return
          if (!stop && request.pick) {
            const day = new Date(`${date}T00:00:00Z`).getUTCDay() || 7
            if (!request.item.weekdays.includes(day)) { setError(t('invalidCancel')); return }
          }
          setBusy(true)
          setError('')
          try {
            await client.change(stop ? { action: 'stop', scheduleId } : { action: 'cancel', scheduleId, date })
            dismiss()
          } catch (failure) {
            const unavailableDate = !stop && ['INVALID_INPUT', 'ITEM_LOCKED'].includes(failure?.code)
            setError(actionError(failure, t, unavailableDate ? 'invalidCancel' : 'saveError'))
          } finally {
            setBusy(false)
          }
        }
        return h(Modal, { label: t(stop ? 'stop' : 'cancelTitle'), icon: stop ? 'stop-repeat' : 'cancel-slot', confirmation: true, busy, close, t },
          (dismiss) => h('form', { className: 'cs-plan-form', onSubmit: (event) => confirm(event, dismiss) },
            h('div', { className: 'cs-plan-dialog-body' },
              h('strong', null, request.item.title),
              h('p', null, t(stop ? 'stopDescription' : 'cancelDescription')),
              !stop && request.pick ? h('label', { className: 'cs-plan-field' }, h('span', null, t('date')),
                h('input', { type: 'date', value: date, min: request.date ?? today.date, required: true, disabled: busy,
                  onChange: (event) => { setDate(event.target.value); setError('') } })) : null,
              !stop && !request.pick ? h('p', null, dateText(date, locale, { dateStyle: 'full' })) : null,
              error ? h('p', { className: 'cs-plan-feedback', role: 'alert' }, error) : null),
            h('footer', { className: 'cs-plan-dialog-actions' },
              h('button', { type: 'button', className: 'cs-plan-quiet', 'data-plan-initial': true, onClick: dismiss, disabled: busy }, t('cancel')),
              h('button', { type: 'submit', className: 'cs-btn is-danger', disabled: busy }, t(busy ? 'saving' : stop ? 'stop' : 'cancelTitle')))))
      }

      function PlanPage({ hoverTip }) {
        const { t, locale } = useCopy()
        const state = usePlan()
        const [view, setView] = React.useState('today')
        const [dialog, setDialog] = React.useState(null)
        const [error, setError] = React.useState('')
        const id = React.useId()
        const dialogKey = React.useRef(0)
        function showDialog(request) { setDialog({ ...request, key: ++dialogKey.current }) }
        function edit(item) { showDialog({ kind: 'edit', item }) }
        function close() { setDialog((current) => current === dialog ? null : current) }
        async function toggle(item, completed) {
          setError('')
          try { await client.change({ action: 'setCompleted', scheduleId: item.scheduleId, date: item.date, completed }) }
          catch (failure) { setError(actionError(failure, t)) }
        }
        return h('section', { className: 'cs-plan-page', 'aria-label': t('plan') },
          h('style', null, PLAN_CSS),
          h('div', { className: 'cs-plan-toolbar' },
            h(PlanTabs, { view, id, t, onSelect: (next) => { hoverTip?.hide(); setView(next); setError('') } }),
            view !== 'report' ? h('button', { type: 'button', className: 'cs-plan-add', disabled: !state.today || state.busy, onClick: () => edit(null) },
              glyph('plus', 14), t('add')) : null),
          h('div', { id: `${id}-panel`, className: 'cs-plan-pane', role: 'tabpanel', 'aria-labelledby': `${id}-${view}`, tabIndex: 0 },
            error ? h('p', { className: 'cs-plan-feedback', role: 'alert' }, error) : null,
            view === 'today' ? h(PlanToday, { state, t, locale, onToggle: toggle,
              onCancel: (item) => showDialog({ kind: 'cancel', item, date: item.date, pick: false }) }) :
              view === 'schedules' ? h(PlanSchedules, { state, t, locale, edit, confirm: showDialog }) : h(PlanReport, { state, t, locale, hoverTip })),
          dialog && state.today ? dialog.kind === 'edit' ? h(PlanEditor, { key: dialog.key, schedule: dialog.item, today: state.today, close, t, locale }) :
            h(PlanConfirmation, { key: dialog.key, request: dialog, today: state.today, close, t, locale }) : null)
      }

      function FloatReveal({ visible, id, children }) {
        return h('div', { id, className: `cs-plan-float-reveal${visible ? ' is-visible' : ''}`,
          'aria-hidden': !visible, inert: visible ? undefined : '' }, h('div', { className: 'cs-plan-float-clip' }, children))
      }

      function PlanOverlay() {
        const { t } = useCopy()
        const state = usePlan()
        const [interaction, setInteraction] = React.useState('closed')
        const [error, setError] = React.useState('')
        const [finishing, setFinishing] = React.useState(null)
        const completion = React.useRef(null)
        const surface = React.useRef(null)
        const trigger = React.useRef(null)
        const priorFocus = React.useRef(null)
        const suppressHover = React.useRef(false)
        const panel = React.useId()
        const notice = state.notice
        const items = state.floatDate ? state.today?.items.filter(reached) ?? [] : []
        const outgoing = finishing?.item.date === state.today?.date ? finishing : null
        const rows = [...items]
        if (outgoing && !rows.some((item) => itemKey(item) === outgoing.key)) rows.splice(outgoing.index, 0, outgoing.item)
        const open = rows.length > 0
        const visible = useSurfaceFade(open, surface)
        const expanded = interaction !== 'closed'
        const active = notice?.active === true
        const noticeItems = active ? notice.items : []
        const newItems = active ? new Set(noticeItems.map(itemKey)) : null
        const mode = expanded ? 'expanded' : active ? 'notice' : 'compact'
        const title = noticeItems.map((item) => item.title).join(' · ')
        const time = noticeItems.length && noticeItems.every((item) => timeText(item) === timeText(noticeItems[0]))
          ? timeText(noticeItems[0]) : ''
        const intro = noticeItems.length === 1 ? t('due') : format(t, 'dueMultiple', { count: noticeItems.length })
        const shown = React.useRef(null)
        if (open) shown.current = { mode, rows, count: Math.max(1, items.length) }
        React.useEffect(() => {
          if (!open) { setInteraction('closed'); setError(''); suppressHover.current = false }
        }, [open])
        React.useEffect(() => () => clearTimeout(completion.current?.timer), [])

        function collapse() {
          client.collapseNotice()
          suppressHover.current = true
          setInteraction('closed')
          trigger.current?.focus({ preventScroll: true })
        }
        function togglePanel() {
          if (interaction === 'pinned') collapse()
          else {
            client.collapseNotice()
            setInteraction('pinned')
          }
        }
        function focusOutside() {
          if (priorFocus.current?.isConnected) priorFocus.current.focus({ preventScroll: true })
        }
        function hide() {
          clearTimeout(completion.current?.timer)
          completion.current = null
          setFinishing(null)
          focusOutside()
          client.hide()
        }
        async function toggle(item, completed, control) {
          if (!completed || completion.current) return
          setError('')
          const index = rows.indexOf(item)
          const controls = [...surface.current.querySelectorAll('.cs-plan-check')]
          const next = controls[index + 1] ?? controls[index - 1]
          const pending = { item, key: itemKey(item), index, timer: null }
          completion.current = pending
          setFinishing(pending)
          const began = performance.now()
          function finish() {
            if (completion.current !== pending) return
            if (document.activeElement === control) {
              if (next?.isConnected) next.focus({ preventScroll: true })
              else focusOutside()
            }
            completion.current = null
            setFinishing(null)
          }
          try {
            await client.change({ action: 'setCompleted', scheduleId: item.scheduleId, date: item.date, completed })
            if (completion.current !== pending) return
            const hold = prefersReducedMotion() ? 0 : CHECK_FEEDBACK_MS - (performance.now() - began)
            if (hold > 0) pending.timer = setTimeout(finish, hold)
            else finish()
          } catch (failure) {
            if (completion.current !== pending) return
            completion.current = null
            setFinishing(null)
            setError(actionError(failure, t))
          }
        }

        const rendered = shown.current
        return h(React.Fragment, null,
          h('style', null, PLAN_CSS),
          h('span', { className: 'cs-plan-sr-only', role: 'status', 'aria-atomic': 'true' },
            active ? [intro, time, title].filter(Boolean).join(' · ') : ''),
          visible && rendered ? h('aside', { ref: surface, className: 'cs-plan-float cs-notice-surface', 'aria-label': t('plan'),
            'aria-hidden': !open, inert: open ? undefined : '', 'data-mode': rendered.mode,
            style: { '--cs-plan-notice-duration': `${NOTICE_MS}ms` },
            onPointerEnter: (event) => {
              if (event.pointerType === 'mouse' && !active && !suppressHover.current) {
                setInteraction((value) => value === 'closed' ? 'hover' : value)
              }
            },
            onPointerLeave: () => {
              suppressHover.current = false
              setInteraction((value) => value === 'hover' ? 'closed' : value)
            },
            onFocusCapture: (event) => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) priorFocus.current = event.relatedTarget
              if (event.target !== trigger.current && event.target.closest('.cs-plan-float-panel')) setInteraction('pinned')
            },
            onBlur: (event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setInteraction('closed')
            },
            onKeyDown: (event) => {
              if (event.key === 'Escape' && (active || expanded)) { event.preventDefault(); event.stopPropagation(); collapse() }
            },
          },
          h('button', { type: 'button', className: 'cs-plan-float-trigger', ref: trigger, 'aria-expanded': expanded,
            'aria-controls': panel, 'aria-label': format(t, 'pending', { count: rendered.count }),
            title: rendered.mode === 'notice' ? title : undefined, onClick: togglePanel },
            h('span', { className: 'cs-plan-float-tag', 'aria-hidden': true },
              h('span', { className: 'cs-plan-float-clock' },
                h('svg', { className: 'cs-plan-clock-ring', viewBox: '0 0 26 26', fill: 'none', stroke: 'currentColor', strokeWidth: 1.45 },
                  h('circle', { cx: 13, cy: 13, r: 11 }),
                  active ? h('circle', { key: notice.id, className: 'cs-plan-clock-hand', cx: 13, cy: 13, r: 11, pathLength: 100,
                    strokeLinecap: 'round' }) : null),
                glyph('calendar', 13)),
              h('span', { className: 'cs-plan-float-count' }, rendered.count),
              h('span', { className: 'cs-plan-float-chevron' }, glyph('chevron-up', 10)))),
          h(FloatReveal, { visible: rendered.mode === 'notice' },
            h('div', { className: 'cs-plan-notice' },
              h('p', { className: 'cs-plan-notice-title', title }, title),
              h('div', { className: 'cs-plan-notice-meta' },
                time ? h('span', { className: 'cs-plan-time' }, time) : null, h('span', null, intro)))),
          h(FloatReveal, { visible: rendered.mode === 'expanded', id: panel },
            h('div', { className: 'cs-plan-float-panel' },
              h('div', { className: 'cs-plan-float-head' }, h('strong', null, t('pendingToday')),
                h(PlanIconButton, { icon: 'close', label: t('hide'), onClick: hide })),
              error ? h('p', { className: 'cs-plan-feedback', role: 'alert' }, error) : null,
              h('div', { className: 'cs-plan-float-list' },
                h(PlanItemList, { items: rendered.rows, t, busy: state.busy || Boolean(outgoing), finishing: outgoing?.key, recent: newItems, onToggle: toggle })),
              h('div', { className: 'cs-plan-float-footer' }, notice?.blocked ?
                h('button', { type: 'button', className: 'cs-plan-quiet', title: t('soundBlocked'), onClick: client.playSound }, glyph('chime', 14),
                  glyph('sound', 14), t('playSound')) : null)))) : null)
      }

      // 计划界面在该模块加载后才挂载，旧版宿主的其它时间统计入口独立运行。
      // 末尾三个是显式测试出口：测试直接取内部组件与 client，不再改源码返回语句。
      return { PlanPage, PlanOverlay, PlanDateField, PlanReport, client }
    }

    return { createPlanUi, createPlanClient, REPORT_STATES }
  },
})
