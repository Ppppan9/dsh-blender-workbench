/**
 * Workbench stylesheet. One idempotent <style> tag in <head>; every selector
 * is prefixed `bw-` so nothing leaks into the host app. Colours follow the
 * DSH theme tokens, with a small warm studio palette layered on top.
 */
const STYLE_ID = 'dsh-blender-workbench-styles'

export const CSS = `
.bw-root {
  --bw-accent: #ff8a3d;
  --bw-accent-2: #ffb066;
  --bw-accent-ink: #2a1505;
  --bw-accent-text: #b8531a;
  --bw-accent-soft: rgba(255, 138, 61, .11);
  --bw-accent-border: rgba(255, 138, 61, .38);
  --bw-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  --bw-inset: #f6f4f0;
  --bw-editor-bg: #f8f7f4;
  --bw-stage-bg:
    radial-gradient(60% 50% at 64% 20%, rgba(255, 146, 74, .13), transparent 70%),
    radial-gradient(95% 85% at 55% 34%, #ffffff 0%, #f5f2ec 58%, #ebe6dd 100%);
  --bw-dot: rgba(40, 32, 24, .1);
  --bw-card-bg: rgba(255, 255, 255, .94);
  --bw-menu-bg: #ffffff;
  --bw-shadow: 0 1px 2px rgba(16, 14, 12, .04), 0 10px 30px -18px rgba(16, 14, 12, .28);
  --bw-shadow-pop: 0 18px 50px -18px rgba(16, 14, 12, .35), 0 2px 8px rgba(16, 14, 12, .08);
  position: relative;
  isolation: isolate;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 13px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}
.bw-root *, .bw-root *::before, .bw-root *::after { box-sizing: border-box; }

body[data-ds-dark-theme] .bw-root,
[data-theme="dark"] .bw-root {
  --bw-accent-text: #ffb27a;
  --bw-accent-soft: rgba(255, 138, 61, .15);
  --bw-accent-border: rgba(255, 138, 61, .44);
  --bw-inset: rgba(255, 255, 255, .045);
  --bw-editor-bg: #131315;
  --bw-stage-bg:
    radial-gradient(58% 48% at 64% 20%, rgba(255, 146, 74, .12), transparent 72%),
    radial-gradient(100% 88% at 56% 32%, #313237 0%, #1f2023 58%, #151517 100%);
  --bw-dot: rgba(255, 255, 255, .075);
  --bw-card-bg: rgba(37, 37, 41, .96);
  --bw-menu-bg: #26262a;
  --bw-shadow: 0 1px 2px rgba(0, 0, 0, .25), 0 16px 40px -22px rgba(0, 0, 0, .7);
  --bw-shadow-pop: 0 22px 60px -16px rgba(0, 0, 0, .75), 0 2px 8px rgba(0, 0, 0, .35);
}

.bw-root ::selection { background: rgba(255, 138, 61, .28); }
.bw-root button { font-family: inherit; }
.bw-root :focus-visible { outline: 2px solid var(--bw-accent); outline-offset: 1px; }
.bw-root button:focus:not(:focus-visible) { outline: none; }

/* ── toolbar ─────────────────────────────────────────────────────────────── */
.bw-toolbar {
  position: relative;
  z-index: 30;
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 50px;
  padding: 0 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.bw-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
.bw-brand-mark {
  width: 28px; height: 28px; flex: none;
  display: grid; place-items: center;
  border-radius: 9px;
  color: var(--bw-accent-2);
  background: linear-gradient(155deg, rgba(255, 155, 82, .24), rgba(255, 128, 46, .07));
  border: 1px solid var(--bw-accent-border);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .1);
}
.bw-brand-text { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
.bw-brand-title { font-size: 13px; font-weight: 600; letter-spacing: .01em; white-space: nowrap; }
.bw-brand-file {
  font-family: var(--bw-mono);
  font-size: 10.5px;
  color: var(--dsw-alias-label-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.bw-vr { width: 1px; height: 18px; background: var(--dsw-alias-border-l2); flex: none; }
.bw-chip {
  display: inline-flex; align-items: center; gap: 5px;
  min-width: 0; max-width: 190px; height: 24px; padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--bw-inset);
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
  white-space: nowrap;
}
.bw-chip svg { flex: none; opacity: .8; }
.bw-chip span { overflow: hidden; text-overflow: ellipsis; }
.bw-toolbar-right { margin-left: auto; display: flex; align-items: center; gap: 8px; min-width: 0; }
.bw-status {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 11.5px; color: var(--dsw-alias-label-secondary);
  white-space: nowrap; margin-right: 2px;
  user-select: none;
}
.bw-status-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); flex: none; }
.bw-status[data-tone="warn"] .bw-status-dot { background: var(--dsw-alias-state-warn-primary); }
.bw-status[data-tone="err"] .bw-status-dot { background: var(--dsw-alias-state-error-primary); }
.bw-status[data-tone="info"] .bw-status-dot { background: #6ea8ff; }
.bw-status[data-tone="busy"] .bw-status-dot { display: none; }

.bw-btn {
  appearance: none;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 30px; padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px; font-weight: 500; line-height: 1;
  white-space: nowrap; cursor: pointer;
  transition: background .14s ease, border-color .14s ease, color .14s ease, opacity .14s ease, box-shadow .14s ease;
  flex: none;
}
.bw-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.bw-btn:active:not(:disabled) { transform: translateY(.5px); }
.bw-btn:disabled { opacity: .42; cursor: not-allowed; }
.bw-btn svg { flex: none; }
.bw-btn-primary {
  background: linear-gradient(180deg, #ffa25a, #ff7f2c);
  border-color: rgba(255, 138, 61, .92);
  color: var(--bw-accent-ink);
  font-weight: 650;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .28), 0 2px 10px -2px rgba(255, 125, 42, .35);
}
.bw-btn-primary:hover:not(:disabled) { background: linear-gradient(180deg, #ffae6c, #ff8a3d); }
.bw-btn-ghost { border-color: transparent; }
.bw-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.bw-btn-sm { height: 28px; padding: 0 9px; font-size: 12px; border-radius: 7px; }
.bw-btn-xs { height: 26px; padding: 0 8px; font-size: 11.5px; border-radius: 7px; gap: 5px; }
.bw-btn-icon { width: 30px; height: 30px; padding: 0; }
.bw-btn-icon.bw-btn-xs { width: 24px; height: 24px; }
.bw-btn-danger-ghost { color: var(--dsw-alias-state-error-primary); }
.bw-caret { opacity: .65; margin-left: -1px; }
.bw-save[data-dirty="true"] {
  border-color: var(--bw-accent-border);
  background: var(--bw-accent-soft);
  color: var(--bw-accent-text);
  font-weight: 600;
}
.bw-save[data-dirty="true"]:hover:not(:disabled) { background: rgba(255, 138, 61, .18); }

/* spinner */
.bw-spinner {
  display: inline-block; width: 14px; height: 14px; flex: none;
  border-radius: 50%;
  border: 2px solid rgba(255, 138, 61, .25);
  border-top-color: var(--bw-accent);
  animation: bw-spin .7s linear infinite;
}
.bw-spinner-sm { width: 12px; height: 12px; border-width: 1.8px; }
.bw-spinner-lg { width: 22px; height: 22px; border-width: 2.5px; }
.bw-spinner-light { border-color: rgba(255, 255, 255, .3); border-top-color: #fff; }
@keyframes bw-spin { to { transform: rotate(360deg); } }

/* ── main / body layout ──────────────────────────────────────────────────── */
.bw-main {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column;
  padding-bottom: calc(var(--dsh-composer-height, 152px) + 12px);
}
.bw-body { flex: 1; min-height: 0; display: flex; gap: 10px; padding: 10px 12px 0; }
.bw-left, .bw-right { display: flex; flex-direction: column; min-height: 0; }
.bw-left { width: 198px; flex: none; }
.bw-right { width: 314px; flex: none; }
.bw-right[data-tab="source"] { width: min(520px, 46%); }
.bw-left > .bw-panel, .bw-right > .bw-panel { flex: 1; min-height: 0; }
.bw-panel {
  display: flex; flex-direction: column; min-height: 0; min-width: 0;
  background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 14px;
  box-shadow: var(--bw-shadow);
  overflow: hidden;
}
.bw-stage {
  position: relative;
  flex: 1 1 0; min-width: 0; min-height: 0;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--bw-stage-bg);
  box-shadow: var(--bw-shadow);
  overflow: hidden;
  isolation: isolate;
}
.bw-stage::before {
  content: "";
  position: absolute; inset: 0; z-index: 0;
  background-image: radial-gradient(circle at 1px 1px, var(--bw-dot) 1px, transparent 1.2px);
  background-size: 18px 18px;
  mask-image: radial-gradient(85% 80% at 55% 45%, #000 35%, transparent 100%);
  -webkit-mask-image: radial-gradient(85% 80% at 55% 45%, #000 35%, transparent 100%);
  pointer-events: none;
}
.bw-canvas-host { position: absolute; inset: 0; z-index: 1; }
.bw-canvas { display: block; width: 100%; height: 100%; touch-action: none; outline: none; }

/* ── banner ──────────────────────────────────────────────────────────────── */
.bw-banner {
  flex: none;
  margin: 10px 12px 0;
  display: flex; align-items: center; gap: 10px;
  padding: 8px 10px 8px 12px;
  border-radius: 11px;
  border: 1px solid rgba(110, 168, 255, .35);
  background: color-mix(in srgb, #3b6fd4 12%, var(--dsw-alias-bg-layer-1));
  font-size: 12px;
}
.bw-banner-icon { color: #6ea8ff; display: grid; place-items: center; flex: none; }
.bw-banner-body { min-width: 0; flex: 1; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; }
.bw-banner-title { font-weight: 600; white-space: nowrap; }
.bw-banner-text { color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.bw-banner-actions { flex: none; display: flex; gap: 6px; }

/* ── left panel: parts ───────────────────────────────────────────────────── */
.bw-panel-head {
  flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  height: 42px; padding: 0 12px 0 14px;
}
.bw-panel-title { font-size: 12.5px; font-weight: 600; letter-spacing: .02em; }
.bw-panel-count {
  font-family: var(--bw-mono);
  font-size: 10.5px; color: var(--dsw-alias-label-tertiary);
  padding: 2px 6px; border-radius: 6px; background: var(--bw-inset);
}
.bw-list {
  flex: 1; min-height: 0; overflow-y: auto;
  padding: 0 8px 8px;
  display: flex; flex-direction: column; gap: 2px;
  scrollbar-width: thin;
}
.bw-item {
  position: relative;
  appearance: none;
  display: flex; align-items: center; gap: 8px;
  width: 100%; height: 36px; padding: 0 8px 0 10px;
  border: 1px solid transparent; border-radius: 9px;
  background: transparent; color: var(--dsw-alias-label-primary);
  font-size: 12px; text-align: left; cursor: pointer;
  transition: background .12s ease, border-color .12s ease;
  flex: none;
}
.bw-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.bw-item[aria-pressed="true"] {
  background: var(--bw-accent-soft);
  border-color: var(--bw-accent-border);
}
.bw-item[aria-pressed="true"]::before {
  content: ""; position: absolute; left: 0; top: 9px; bottom: 9px; width: 2px;
  border-radius: 2px; background: var(--bw-accent);
}
.bw-item-name {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-family: var(--bw-mono); font-size: 11.5px; letter-spacing: -.01em;
}
.bw-item[aria-pressed="true"] .bw-item-name { font-weight: 600; }
.bw-item-size { flex: none; font-size: 10px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.bw-swatch {
  width: 11px; height: 11px; border-radius: 50%; flex: none;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .22), 0 0 0 1px rgba(0, 0, 0, .16);
}
.bw-swatch-lg { width: 14px; height: 14px; }
.bw-item-empty {
  padding: 18px 10px; display: flex; flex-direction: column; align-items: center; gap: 7px;
  color: var(--dsw-alias-label-tertiary); font-size: 11.5px; text-align: center; line-height: 1.55;
}
.bw-item-empty svg { opacity: .65; }
.bw-panel-foot {
  flex: none;
  padding: 9px 12px 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  font-size: 10.5px; line-height: 1.55; color: var(--dsw-alias-label-tertiary);
  display: flex; gap: 6px; align-items: flex-start;
}
.bw-panel-foot svg { flex: none; margin-top: 2px; opacity: .7; }

/* ── right panel: tabs ───────────────────────────────────────────────────── */
.bw-tabs {
  flex: none; display: flex; align-items: stretch; gap: 2px;
  height: 42px; padding: 0 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.bw-tab {
  position: relative; appearance: none;
  display: inline-flex; align-items: center; gap: 6px;
  padding: 0 11px; border: 0; background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px; font-weight: 500; cursor: pointer;
  transition: color .14s ease;
}
.bw-tab:hover { color: var(--dsw-alias-label-primary); }
.bw-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary); font-weight: 600; }
.bw-tab[aria-selected="true"]::after {
  content: ""; position: absolute; left: 10px; right: 10px; bottom: 0; height: 2px;
  border-radius: 2px 2px 0 0; background: var(--bw-accent);
}
.bw-tab-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--dsw-alias-state-warn-primary); flex: none; }
.bw-tab-spacer { flex: 1; }
.bw-tabpane { flex: 1; min-height: 0; display: flex; flex-direction: column; }

/* ── props ───────────────────────────────────────────────────────────────── */
.bw-props {
  flex: 1; min-height: 0; overflow-y: auto;
  padding: 14px 14px 14px;
  display: flex; flex-direction: column; gap: 12px;
  scrollbar-width: thin;
}
.bw-part-head { display: flex; flex-direction: column; gap: 8px; }
.bw-part-title-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.bw-part-name {
  margin: 0; font-family: var(--bw-mono);
  font-size: 17px; font-weight: 650; letter-spacing: -.02em;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.bw-part-sub { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.bw-mat {
  display: inline-flex; align-items: center; gap: 5px;
  height: 22px; padding: 0 8px; border-radius: 999px;
  background: var(--bw-inset);
  border: 1px solid var(--dsw-alias-border-l1);
  font-size: 10.5px; color: var(--dsw-alias-label-secondary);
}
.bw-tag-muted {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: 10.5px; color: var(--dsw-alias-label-tertiary);
}
.bw-facts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.bw-fact {
  display: flex; flex-direction: column; gap: 2px; min-width: 0;
  padding: 8px 10px 9px;
  border-radius: 10px; background: var(--bw-inset);
  border: 1px solid var(--dsw-alias-border-l1);
}
.bw-fact-wide { grid-column: 1 / -1; }
.bw-fact-label { font-size: 10px; letter-spacing: .02em; color: var(--dsw-alias-label-tertiary); }
.bw-fact-value {
  font-size: 13px; font-weight: 550; font-variant-numeric: tabular-nums;
  display: flex; align-items: baseline; gap: 4px; flex-wrap: wrap;
  min-width: 0; overflow-wrap: anywhere;
}
.bw-unit { font-size: 10px; font-weight: 400; color: var(--dsw-alias-label-tertiary); }
.bw-ok { color: var(--dsw-alias-state-success-primary); display: inline-flex; align-items: center; gap: 4px; }
.bw-bad { color: var(--dsw-alias-state-error-primary); display: inline-flex; align-items: center; gap: 4px; }
.bw-ok::before, .bw-bad::before { content: ""; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.bw-attach { width: 100%; height: 36px; font-size: 13px; border-radius: 10px; }
.bw-attach[data-attached="true"] {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent);
  color: var(--dsw-alias-state-success-primary);
  box-shadow: none; opacity: 1;
}
.bw-attach-error {
  display: flex; gap: 6px; align-items: flex-start;
  font-size: 11px; line-height: 1.5; color: var(--dsw-alias-state-error-primary);
}
.bw-attach-error svg { flex: none; margin-top: 1px; }
.bw-hint { font-size: 11px; line-height: 1.6; color: var(--dsw-alias-label-tertiary); }
.bw-hint strong { color: var(--dsw-alias-label-secondary); font-weight: 550; }
.bw-hr { height: 1px; background: var(--dsw-alias-border-l1); margin: 1px 0; flex: none; }
.bw-snippet { display: flex; flex-direction: column; gap: 6px; }
.bw-snippet-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.bw-snippet-label { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); letter-spacing: .02em; }
.bw-snippet pre {
  margin: 0; padding: 9px 10px;
  max-height: 108px; overflow: auto;
  border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--bw-inset);
  font-family: var(--bw-mono); font-size: 10.5px; line-height: 1.65;
  color: var(--dsw-alias-label-secondary);
  white-space: pre; scrollbar-width: thin;
}
.bw-empty {
  flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 8px; padding: 16px 6px 26px; text-align: center;
  min-height: 0;
}
.bw-empty-art {
  width: 54px; height: 54px; border-radius: 16px; display: grid; place-items: center;
  color: var(--bw-accent-text);
  background: var(--bw-accent-soft);
  border: 1px solid var(--bw-accent-border);
  margin-bottom: 4px;
}
.bw-empty-art[data-tone="err"] {
  color: var(--dsw-alias-state-error-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent);
}
.bw-empty-title { font-size: 14px; font-weight: 600; }
.bw-empty-body { margin: 0; max-width: 250px; font-size: 11.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }
.bw-steps {
  list-style: none; margin: 8px 0 0; padding: 0;
  display: flex; flex-direction: column; gap: 8px; width: 100%; max-width: 252px; text-align: left;
}
.bw-step { display: flex; gap: 8px; align-items: flex-start; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.bw-step-num {
  width: 18px; height: 18px; border-radius: 50%; flex: none;
  display: grid; place-items: center; margin-top: 0;
  background: var(--bw-inset); border: 1px solid var(--dsw-alias-border-l1);
  font-size: 9.5px; font-weight: 600; color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
}
.bw-empty-actions { margin-top: 10px; display: flex; gap: 8px; }

/* ── source pane ─────────────────────────────────────────────────────────── */
.bw-src { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.bw-src-head {
  flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 9px 12px 8px 14px;
}
.bw-src-file {
  display: inline-flex; align-items: center; gap: 6px; min-width: 0;
  font-family: var(--bw-mono); font-size: 11px; color: var(--dsw-alias-label-secondary);
}
.bw-src-file svg { flex: none; opacity: .75; }
.bw-src-file span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bw-src-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--dsw-alias-state-warn-primary); flex: none; }
.bw-src-actions { display: flex; align-items: center; gap: 6px; flex: none; }
.bw-src-hint {
  flex: none; padding: 0 14px 8px;
  font-size: 10.5px; line-height: 1.5; color: var(--dsw-alias-label-tertiary);
  display: flex; gap: 6px; align-items: center; flex-wrap: wrap;
}
.bw-kbd {
  font-family: var(--bw-mono); font-size: 9.5px;
  padding: 1px 5px; border-radius: 4px;
  background: var(--bw-inset); border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
}
.bw-errorbar {
  flex: none; margin: 0 12px 8px;
  display: flex; gap: 8px; align-items: flex-start;
  padding: 8px 9px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
  font-size: 11.5px;
}
.bw-errorbar[data-tone="warn"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
}
.bw-errorbar-icon { flex: none; margin-top: 1px; color: var(--dsw-alias-state-error-primary); display: grid; place-items: center; }
.bw-errorbar[data-tone="warn"] .bw-errorbar-icon { color: var(--dsw-alias-state-warn-primary); }
.bw-errorbar-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.bw-errorbar-title { font-weight: 600; font-size: 11.5px; }
.bw-errorbar-msg {
  font-family: var(--bw-mono); font-size: 10.5px; line-height: 1.55;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere; word-break: break-word;
  max-height: 82px; overflow: auto; scrollbar-width: thin;
}
.bw-errorbar-action { flex: none; display: flex; align-items: center; }
.bw-editor {
  flex: 1; min-height: 0;
  display: flex; align-items: stretch;
  margin: 0 12px 12px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--bw-editor-bg);
  overflow: hidden;
  transition: border-color .14s ease, box-shadow .14s ease;
}
.bw-editor:focus-within {
  border-color: var(--bw-accent-border);
  box-shadow: 0 0 0 3px rgba(255, 138, 61, .12);
}
.bw-gutter {
  flex: none; width: 40px; overflow: hidden;
  padding: 11px 7px 16px 0;
  text-align: right;
  font-family: var(--bw-mono); font-size: 10.5px; line-height: 20px;
  color: var(--dsw-alias-label-tertiary);
  user-select: none;
  background: color-mix(in srgb, var(--bw-inset) 60%, transparent);
  border-right: 1px solid var(--dsw-alias-border-l1);
}
.bw-gutter-line { display: block; height: 20px; font-variant-numeric: tabular-nums; }
.bw-gutter-line[data-err="true"] { color: var(--dsw-alias-state-error-primary); font-weight: 700; }
.bw-textarea {
  flex: 1; min-width: 0; min-height: 0;
  appearance: none; border: 0; outline: none; resize: none;
  background: transparent; color: var(--dsw-alias-label-primary);
  padding: 11px 12px 16px 8px;
  font-family: var(--bw-mono); font-size: 11.5px; line-height: 20px;
  white-space: pre; overflow: auto; tab-size: 2;
  scrollbar-width: thin;
  caret-color: var(--bw-accent);
}
.bw-textarea::placeholder { color: var(--dsw-alias-label-tertiary); }
.bw-list::-webkit-scrollbar, .bw-props::-webkit-scrollbar, .bw-textarea::-webkit-scrollbar,
.bw-snippet pre::-webkit-scrollbar, .bw-errorbar-msg::-webkit-scrollbar, .bw-menu::-webkit-scrollbar { width: 8px; height: 8px; }
.bw-list::-webkit-scrollbar-thumb, .bw-props::-webkit-scrollbar-thumb, .bw-textarea::-webkit-scrollbar-thumb,
.bw-snippet pre::-webkit-scrollbar-thumb, .bw-errorbar-msg::-webkit-scrollbar-thumb, .bw-menu::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 38%, transparent);
  border-radius: 8px; border: 2px solid transparent; background-clip: content-box;
}
.bw-list::-webkit-scrollbar-track, .bw-props::-webkit-scrollbar-track, .bw-textarea::-webkit-scrollbar-track,
.bw-snippet pre::-webkit-scrollbar-track, .bw-menu::-webkit-scrollbar-track { background: transparent; }

/* ── stage overlays ──────────────────────────────────────────────────────── */
.bw-stage-top {
  position: absolute; top: 10px; left: 10px; right: 10px; z-index: 5;
  display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
  pointer-events: none;
}
.bw-viewbtns {
  pointer-events: auto;
  display: inline-flex; align-items: center; gap: 1px;
  padding: 3px; border-radius: 10px;
  background: color-mix(in srgb, var(--bw-card-bg) 88%, transparent);
  border: 1px solid var(--dsw-alias-border-l1);
  box-shadow: 0 2px 10px -4px rgba(0, 0, 0, .25);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.bw-viewbtn {
  appearance: none; border: 0; background: transparent;
  height: 25px; padding: 0 8px; border-radius: 7px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px; font-weight: 500; cursor: pointer; white-space: nowrap;
  transition: background .12s ease, color .12s ease;
}
.bw-viewbtn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.bw-viewbtn[aria-pressed="true"] {
  background: var(--bw-accent-soft); color: var(--bw-accent-text); font-weight: 600;
}
.bw-viewbtns .bw-vr { height: 14px; margin: 0 2px; }
.bw-stage-badge {
  pointer-events: auto;
  display: inline-flex; align-items: center; gap: 6px;
  height: 27px; padding: 0 9px; border-radius: 9px;
  background: color-mix(in srgb, var(--bw-card-bg) 82%, transparent);
  border: 1px solid var(--dsw-alias-border-l1);
  box-shadow: 0 2px 10px -4px rgba(0, 0, 0, .2);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  font-size: 10.5px; color: var(--dsw-alias-label-secondary);
  white-space: nowrap; font-variant-numeric: tabular-nums;
}
.bw-stage-badge b { font-weight: 600; color: var(--dsw-alias-label-primary); }
.bw-stage-hint {
  position: absolute; left: 50%; bottom: 11px; transform: translateX(-50%);
  z-index: 5; max-width: calc(100% - 24px);
  padding: 4px 10px; border-radius: 999px;
  background: color-mix(in srgb, var(--bw-card-bg) 70%, transparent);
  border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary);
  font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  pointer-events: none;
  user-select: none;
}
.bw-stage-center {
  position: absolute; inset: 0; z-index: 6;
  display: flex; align-items: center; justify-content: center;
  padding: 22px; pointer-events: none;
}
.bw-stage-center > * { pointer-events: auto; }
.bw-state-card {
  width: min(400px, 100%);
  display: flex; flex-direction: column; align-items: center; gap: 7px;
  padding: 20px 20px 18px; text-align: center;
  border-radius: 14px;
  background: var(--bw-card-bg);
  border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: var(--bw-shadow-pop);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}
.bw-state-icon {
  width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center;
  margin-bottom: 2px;
  color: var(--dsw-alias-state-error-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 26%, transparent);
}
.bw-state-icon[data-tone="accent"] {
  color: var(--bw-accent-text); background: var(--bw-accent-soft); border-color: var(--bw-accent-border);
}
.bw-state-title { font-size: 14px; font-weight: 600; }
.bw-state-body { margin: 0; font-size: 11.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary); max-width: 330px; }
.bw-state-error {
  margin: 2px 0 0; width: 100%; max-height: 110px; overflow: auto;
  padding: 8px 10px; border-radius: 8px;
  background: var(--bw-inset); border: 1px solid var(--dsw-alias-border-l1);
  font-family: var(--bw-mono); font-size: 10.5px; line-height: 1.6; text-align: left;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere; white-space: pre-wrap;
  scrollbar-width: thin;
}
.bw-state-actions { display: flex; gap: 7px; margin-top: 6px; flex-wrap: wrap; justify-content: center; }

.bw-stage-busy {
  position: absolute; inset: 0; z-index: 8;
  display: flex; align-items: center; justify-content: center;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 50%, transparent);
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
}
.bw-busy-card {
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  padding: 18px 22px; border-radius: 14px; text-align: center;
  background: var(--bw-card-bg);
  border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: var(--bw-shadow-pop);
}
.bw-busy-title { font-size: 12.5px; font-weight: 600; }
.bw-busy-hint { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); }

.bw-result {
  position: absolute; left: 12px; bottom: 12px; z-index: 7;
  max-width: min(520px, calc(100% - 24px));
  display: flex; align-items: center; gap: 9px;
  padding: 8px 8px 8px 10px;
  border-radius: 12px;
  background: var(--bw-card-bg);
  border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: var(--bw-shadow-pop);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  animation: bw-rise .22s cubic-bezier(.2, .8, .2, 1);
}
.bw-result[data-tone="err"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 36%, transparent);
}
.bw-result-icon {
  flex: none; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center;
  color: var(--dsw-alias-state-success-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent);
}
.bw-result[data-tone="err"] .bw-result-icon {
  color: var(--dsw-alias-state-error-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
}
.bw-result-body { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 1px; }
.bw-result-title { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bw-result-path {
  font-family: var(--bw-mono); font-size: 9.5px; color: var(--dsw-alias-label-tertiary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.bw-result[data-tone="err"] .bw-result-path { white-space: normal; overflow-wrap: anywhere; max-height: 48px; overflow: auto; }
.bw-result-actions { flex: none; display: flex; align-items: center; gap: 5px; flex-wrap: wrap; justify-content: flex-end; }
@keyframes bw-rise { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: translateY(0); } }

/* ── export menu ─────────────────────────────────────────────────────────── */
.bw-menu-anchor { position: relative; display: inline-flex; }
.bw-menu {
  position: absolute; top: calc(100% + 7px); right: 0; z-index: 60;
  width: 302px; max-height: min(72vh, 560px); overflow-y: auto;
  padding: 6px;
  border-radius: 13px;
  background: var(--bw-menu-bg);
  border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: var(--bw-shadow-pop);
  animation: bw-pop .15s cubic-bezier(.2, .8, .2, 1);
  scrollbar-width: thin;
}
@keyframes bw-pop { from { opacity: 0; transform: translateY(-4px) scale(.985); } to { opacity: 1; transform: none; } }
.bw-menu-head { padding: 7px 9px 6px; }
.bw-menu-title { font-size: 12px; font-weight: 600; }
.bw-menu-hint { font-size: 10px; color: var(--dsw-alias-label-tertiary); line-height: 1.5; margin-top: 2px; }
.bw-menu-item {
  appearance: none; width: 100%;
  display: flex; align-items: center; gap: 9px;
  padding: 7px 8px; border: 0; border-radius: 9px;
  background: transparent; color: var(--dsw-alias-label-primary);
  text-align: left; cursor: pointer;
  transition: background .12s ease;
}
.bw-menu-item:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.bw-menu-item:disabled { cursor: not-allowed; }
.bw-menu-item:disabled .bw-menu-item-title { color: var(--dsw-alias-label-secondary); }
.bw-menu-item:disabled .bw-menu-badge { opacity: .55; }
.bw-menu-badge {
  flex: none; width: 42px; height: 26px; border-radius: 7px;
  display: grid; place-items: center;
  background: var(--bw-inset);
  border: 1px solid var(--dsw-alias-border-l1);
  font-family: var(--bw-mono); font-size: 8.5px; font-weight: 700; letter-spacing: .03em;
  color: var(--dsw-alias-label-secondary);
}
.bw-menu-item[data-format="blend"] .bw-menu-badge { color: #ff9d55; border-color: var(--bw-accent-border); background: var(--bw-accent-soft); }
.bw-menu-item-text { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 1px; }
.bw-menu-item-title { font-size: 12px; font-weight: 550; display: flex; align-items: center; gap: 5px; }
.bw-menu-item-desc { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bw-menu-item[data-disabled="true"] .bw-menu-item-desc { color: var(--dsw-alias-state-warn-primary); }
.bw-menu-foot {
  margin-top: 4px; padding: 8px 9px 6px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  display: flex; align-items: flex-start; gap: 6px;
  font-size: 10px; line-height: 1.5; color: var(--dsw-alias-label-tertiary);
}
.bw-menu-foot svg { flex: none; margin-top: 1px; opacity: .7; }

/* ── toast ───────────────────────────────────────────────────────────────── */
.bw-toast {
  position: absolute; left: 50%; bottom: calc(var(--dsh-composer-height, 152px) + 16px);
  transform: translateX(-50%);
  z-index: 80;
  display: inline-flex; align-items: center; gap: 7px;
  max-width: min(520px, calc(100% - 32px));
  padding: 8px 14px;
  border-radius: 999px;
  background: rgba(26, 24, 22, .93);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, .12);
  box-shadow: 0 12px 34px -10px rgba(0, 0, 0, .55);
  font-size: 12px; line-height: 1.4;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  animation: bw-rise .2s cubic-bezier(.2, .8, .2, 1);
  pointer-events: none;
}
.bw-toast svg { flex: none; }
.bw-toast[data-tone="ok"] svg { color: #7ee2a8; }
.bw-toast[data-tone="err"] { border-color: rgba(255, 120, 100, .35); }
.bw-toast[data-tone="err"] svg { color: #ff9c8a; }
.bw-toast[data-tone="info"] svg { color: #9dc2ff; }

/* ── boot / fatal ────────────────────────────────────────────────────────── */
.bw-boot, .bw-fatal {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 9px; padding: 32px 24px; text-align: center;
}
.bw-boot-mark {
  width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center;
  color: var(--bw-accent-2);
  background: linear-gradient(155deg, rgba(255, 155, 82, .24), rgba(255, 128, 46, .07));
  border: 1px solid var(--bw-accent-border);
  box-shadow: 0 10px 30px -12px rgba(255, 128, 46, .45);
  margin-bottom: 4px;
}
.bw-boot-title { font-size: 14px; font-weight: 600; }
.bw-boot-hint { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.bw-progress { width: 190px; height: 4px; border-radius: 999px; background: var(--bw-inset); overflow: hidden; margin-top: 4px; }
.bw-progress-bar {
  height: 100%; border-radius: 999px;
  background: linear-gradient(90deg, #ffa25a, #ff7f2c);
  transition: width .2s ease;
  min-width: 6%;
}
.bw-fatal .bw-state-card { width: min(440px, 100%); }

/* ── sidebar footer action ───────────────────────────────────────────────── */
.bw-foot {
  appearance: none; border: 0; background: transparent; color: inherit;
  display: flex; align-items: center; gap: 8px;
  height: 36px; width: 100%; padding: 0 9px;
  border-radius: 8px;
  font-size: 13px; font-weight: 400; text-align: left; cursor: pointer;
  transition: background .14s ease;
}
.bw-foot:hover { background: var(--dsw-alias-interactive-bg-hover); }
.bw-foot-icon {
  flex: none; width: 20px; height: 20px; display: grid; place-items: center;
  color: var(--bw-accent, #ff8a3d);
}
.bw-foot-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
.bw-foot-key {
  font-family: var(--bw-mono); font-size: 9px; color: var(--dsw-alias-label-tertiary);
  padding: 1px 4px; border-radius: 4px; border: 1px solid var(--dsw-alias-border-l1);
  flex: none;
}
.bw-foot[data-wide="false"] { width: 36px; height: 36px; padding: 0; justify-content: center; }
.bw-foot-toast {
  position: fixed; left: 16px; bottom: 24px; z-index: 99998;
  max-width: min(360px, calc(100vw - 32px));
  padding: 9px 13px; border-radius: 10px;
  background: rgba(26, 24, 22, .94); color: #fff;
  border: 1px solid rgba(255, 255, 255, .12);
  box-shadow: 0 14px 36px -10px rgba(0, 0, 0, .55);
  font-size: 12px; line-height: 1.5;
  animation: bw-rise .2s cubic-bezier(.2, .8, .2, 1);
}

/* ── lightbox ────────────────────────────────────────────────────────────── */
.bw-lightbox {
  position: fixed; inset: 0; z-index: 2147483000;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 12px; padding: 28px;
  background: rgba(12, 11, 10, .82);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  animation: bw-fade .18s ease;
  cursor: zoom-out;
}
@keyframes bw-fade { from { opacity: 0; } to { opacity: 1; } }
.bw-lightbox-img {
  max-width: min(1100px, 92vw); max-height: 82vh;
  border-radius: 12px;
  background: #1b1b1e;
  box-shadow: 0 30px 80px -20px rgba(0, 0, 0, .8);
  cursor: default;
  object-fit: contain;
}
.bw-lightbox-bar {
  display: flex; align-items: center; gap: 10px;
  color: rgba(255, 255, 255, .85); font-size: 12px;
}
.bw-lightbox-close {
  position: fixed; top: 20px; right: 22px;
  appearance: none; width: 36px; height: 36px; border-radius: 50%;
  display: grid; place-items: center;
  background: rgba(255, 255, 255, .12); color: #fff;
  border: 1px solid rgba(255, 255, 255, .18);
  font-size: 18px; line-height: 1; cursor: pointer;
}
.bw-lightbox-close:hover { background: rgba(255, 255, 255, .22); }

/* ── responsive (container queries) ──────────────────────────────────────── */
@container (max-width: 1180px) {
  .bw-left { width: 176px; }
  .bw-right { width: 288px; }
  .bw-right[data-tab="source"] { width: min(460px, 48%); }
  .bw-body { gap: 8px; padding: 8px 10px 0; }
  .bw-banner { margin: 8px 10px 0; }
  .bw-brand-title { font-size: 12.5px; }
}
@container (max-width: 980px) {
  .bw-left { display: none; }
  .bw-right { width: 280px; }
  .bw-right[data-tab="source"] { width: min(480px, 58%); }
  .bw-chip { max-width: 120px; }
  .bw-status { display: none; }
}
@container (max-width: 760px) {
  .bw-right { width: 244px; }
  .bw-right[data-tab="source"] { width: min(420px, 64%); }
  .bw-stage-badge { display: none; }
  .bw-brand-file { display: none; }
  .bw-toolbar { padding: 0 10px; }
}
@container (max-width: 640px) {
  .bw-right { width: 216px; }
  .bw-viewbtn { padding: 0 6px; font-size: 10.5px; }
}

@media (prefers-reduced-motion: reduce) {
  .bw-root *, .bw-root *::before, .bw-root *::after {
    animation-duration: .001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .001ms !important;
  }
  .bw-spinner { animation-duration: 1.4s !important; animation-iteration-count: infinite !important; }
}
`

/** Inject the stylesheet once (idempotent; safe before or after first render). */
export function injectStyles() {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.setAttribute('data-plugin', 'dsh-blender-workbench')
  style.textContent = CSS
  document.head.appendChild(style)
}
