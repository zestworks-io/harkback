/** Dark palette, shared by the system-dark media query and the explicit "dark" choice. */
const DARK = `
    --hb-bg: #18181b; --hb-fg: #fafafa; --hb-muted: #a1a1aa; --hb-border: #2f2f35; --hb-subtle: #232327;
    --hb-accent: #8ea2ff; --hb-accent-soft: rgba(142, 162, 255, 0.12); --hb-primary: #fafafa; --hb-primary-fg: #18181b;
    --hb-defined: #4ade80; --hb-defined-soft: rgba(74, 222, 128, 0.12);
    --hb-external: #facc15; --hb-external-soft: rgba(250, 204, 21, 0.12); --hb-error: #f87171;
    color-scheme: dark;
  `;

/** The explanation card's width, which placing a card near the right edge of the window relies on. */
export const CARD_WIDTH = 400;

export const STYLES = `
:host { all: initial; }
* { box-sizing: border-box; }
.hb-card, .hb-trigger {
  --hb-bg: #ffffff; --hb-fg: #18181b; --hb-muted: #71717a; --hb-border: #e4e4e7; --hb-subtle: #f4f4f5;
  --hb-accent: #2e4bd6; --hb-accent-soft: rgba(46, 75, 214, 0.08); --hb-primary: #18181b; --hb-primary-fg: #fafafa;
  --hb-defined: #15803d; --hb-defined-soft: rgba(21, 128, 61, 0.1);
  --hb-external: #a16207; --hb-external-soft: rgba(161, 98, 7, 0.1); --hb-error: #b91c1c;
  font: 14px/1.6 system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  color: var(--hb-fg); -webkit-font-smoothing: antialiased;
}
@media (prefers-color-scheme: dark) {
  :host(:not([data-theme="light"])) .hb-card, :host(:not([data-theme="light"])) .hb-trigger { ${DARK} }
}
:host([data-theme="dark"]) .hb-card, :host([data-theme="dark"]) .hb-trigger { ${DARK} }
button:focus-visible, input:focus-visible { outline: 2px solid var(--hb-accent); outline-offset: 2px; }

.hb-card {
  position: absolute; width: ${CARD_WIDTH}px; max-width: calc(100vw - 16px);
  display: flex; flex-direction: column; max-height: min(72vh, 680px); overflow: hidden;
  background: var(--hb-bg); border: 1px solid var(--hb-border); border-radius: 14px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06), 0 12px 32px -8px rgba(0, 0, 0, 0.22); padding: 0;
  animation: hb-in 140ms ease-out;
}
@keyframes hb-in { from { opacity: 0; transform: translateY(4px) scale(0.985); } }
.hb-head { display: none; flex: none; padding: 14px 18px 10px; border-bottom: 1px solid var(--hb-border); }
.hb-head:has(> :not(:empty)) { display: block; }
.hb-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 16px 18px 14px; }
.hb-close {
  z-index: 1;
  position: absolute; top: 10px; inset-inline-end: 10px; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 8px;
  background: none; color: var(--hb-muted); font-size: 18px; line-height: 1; cursor: pointer;
}
.hb-close:hover { background: var(--hb-subtle); color: var(--hb-fg); }
.hb-meta { color: var(--hb-muted); font-size: 12.5px; margin: 0 0 8px; margin-inline-end: 28px; display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; }
.hb-meta:empty { display: none; }
.hb-tier { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 550; }
.hb-tier::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.hb-defined_in_source { color: var(--hb-defined); background: var(--hb-defined-soft); }
.hb-external_knowledge { color: var(--hb-external); background: var(--hb-external-soft); }

.hb-body { font-size: 14.5px; line-height: 1.65; }
.hb-body p { margin: 0 0 10px; }
.hb-body p:last-child { margin-bottom: 0; }
.hb-body ul, .hb-body ol { margin: 0 0 10px; padding-inline-start: 20px; }
.hb-body .hb-table { overflow-x: auto; margin: 0 0 10px; }
.hb-body table { border-collapse: collapse; font-size: 13px; }
.hb-body th, .hb-body td { border: 1px solid var(--hb-border); padding: 3px 8px; text-align: start; }
.hb-body th { background: var(--hb-subtle); font-weight: 600; }
.hb-body li > ul, .hb-body li > ol { margin: 2px 0 0; }
.hb-body strong { font-weight: 650; }
.hb-body pre { overflow: auto; padding: 10px 12px; border-radius: 8px; background: var(--hb-subtle); }
.hb-body code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }

.hb-formula { margin: 0 0 10px; padding: 10px 12px; border-radius: 8px; background: var(--hb-subtle); text-align: center; overflow-x: auto; font-size: 16px; }
.hb-formula math { font-size: 1.05em; }
.hb-formula .hb-hl { background: var(--hb-accent-soft); color: var(--hb-accent); border-radius: 3px; }
.hb-fig { margin-bottom: 10px; }
.hb-fig canvas { display: block; width: 100%; height: auto; max-height: 320px; object-fit: contain; cursor: zoom-in; border: 1px solid var(--hb-border); border-radius: 6px; }
.hb-fig-big canvas { max-height: none; cursor: zoom-out; }
.hb-fig-acts button { padding-inline: 6px; }
.hb-fig-cap, .hb-fig-read, .hb-fig-h { margin: 8px 0 0; color: var(--hb-muted); font-size: 12.5px; }
.hb-clamp { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.hb-fig-read pre { max-height: 160px; white-space: pre-wrap; }
.hb-fig-link { display: block; }
.hb-pick { position: fixed; inset: 0; cursor: crosshair; background: #0004; touch-action: none; }
.hb-dragging { background: none; }
.hb-pick > div { position: fixed; pointer-events: none; }
.hb-pick-box { border: 2px solid #fff; box-shadow: 0 0 0 100vmax #0004; }
.hb-pick-box[hidden] { display: none; }
.hb-pick-hint { top: 16px; inset-inline: 0; width: fit-content; margin: auto; padding: 6px 14px; border-radius: 99px; background: #18181b; color: #fff; font: 13px system-ui, sans-serif; }
.hb-warn { margin: 0 0 8px; color: var(--hb-external); font-size: 12.5px; }
.hb-gist { margin: 0 0 8px; }
.hb-pending { margin: 8px 0 0; color: var(--hb-muted); font-size: 13px; animation: hb-pulse 1.4s ease-in-out infinite; }
.hb-syms { display: flex; flex-direction: column; border-top: 1px solid var(--hb-border); }
.hb-sym { display: grid; grid-template-columns: minmax(44px, auto) 1fr; gap: 2px 10px; align-items: baseline; padding: 5px 4px; border-bottom: 1px solid var(--hb-border); font-size: 13.5px; outline: none; cursor: default; }
.hb-sym.hb-on, .hb-sym:focus-visible { background: var(--hb-accent-soft); }
.hb-sym-tex { text-align: center; }
.hb-sym-detail { grid-column: 2 / -1; color: var(--hb-muted); font-size: 12.5px; }
.hb-sym-detail q { font-style: italic; }
.hb-math { font-family: "STIX Two Math", "Cambria Math", "Latin Modern Math", Georgia, "Times New Roman", serif; font-size: 1.05em; white-space: normal; }
.hb-math i { font-style: italic; }
.hb-math sub, .hb-math sup { font-size: 0.72em; line-height: 0; }
.hb-math .hb-op { font-style: normal; margin: 0 0.14em; }
.hb-math .hb-bold { font-weight: 700; }
.hb-math .hb-frac { display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; margin: 0 2px; font-size: 0.92em; }
.hb-math .hb-num { padding: 0 3px; border-bottom: 1px solid currentColor; }
.hb-math .hb-den { padding: 0 3px; }
.hb-math .hb-sqrt { border-top: 1px solid currentColor; padding: 0 2px; }
.hb-math-block { display: block; margin: 0 0 10px; padding: 8px 12px; overflow-x: auto; text-align: center; background: var(--hb-subtle); border-radius: 8px; }
.hb-body :not(pre) > code { background: var(--hb-subtle); border-radius: 4px; padding: 1px 5px; }
.hb-body.hb-loading { color: var(--hb-muted); animation: hb-pulse 1.4s ease-in-out infinite; }
@keyframes hb-pulse { 50% { opacity: 0.45; } }
.hb-link { color: var(--hb-accent); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
button.hb-link { background: none; border: 0; padding: 0; font: inherit; font-size: 11.5px; }
.hb-evidence { position: absolute; pointer-events: none; border-radius: 3px; background: rgba(250, 204, 21, 0.38); box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.38); transition: opacity 0.8s; }
.hb-note { color: var(--hb-muted); font-size: 12.5px; margin-top: 8px; }
.hb-note:empty { display: none; }
.hb-site {
  display: flex; width: fit-content; align-items: center; gap: 6px; margin-top: 6px; padding: 2px 10px; border-radius: 999px;
  font-size: 12px; line-height: 1.6; color: var(--hb-fg); background: var(--hb-subtle);
}
.hb-site::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--hb-muted); }
.hb-site[data-status="on"] { color: var(--hb-defined); background: var(--hb-defined-soft); }
.hb-site[data-status="on"]::before { background: var(--hb-defined); }
.hb-site[hidden] { display: none; }
.hb-site button.hb-link { font-size: inherit; font-weight: 600; text-decoration: none; }
.hb-site button.hb-link:hover { text-decoration: underline; }
.hb-error { color: var(--hb-error); font-size: 13.5px; }

.hb-footer { display: flex; flex-wrap: wrap; gap: 6px; }
.hb-footer:empty { display: none; }
/* With no meta line above (a formula's card, or one still loading), the buttons share the close button's row. */
.hb-meta:empty + .hb-footer { margin-inline-end: 28px; }
.hb-lock { position: fixed; inset-inline-end: 16px; bottom: 16px; max-width: 320px; background: var(--hb-bg); color: var(--hb-fg); border: 1px solid var(--hb-border); border-radius: 10px; padding: 6px; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18); z-index: 2147483000; }
.hb-lock[hidden] { display: none; }
.hb-lock .hb-choice { margin-top: 8px; padding: 4px; }
.hb-choice p { margin: 0 0 8px; }
.hb-choice label { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; font-size: 12px; color: var(--hb-muted, inherit); }
.hb-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.hb-ask { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
button {
  white-space: nowrap;
  font: inherit; font-size: 12.5px; font-weight: 500; color: var(--hb-fg); background: var(--hb-bg);
  border: 1px solid var(--hb-border); border-radius: 8px; padding: 4px 11px; cursor: pointer;
}
button:hover:not(:disabled) { background: var(--hb-subtle); }
button:disabled { opacity: 0.45; cursor: default; }
button.hb-chosen { border-color: var(--hb-accent); background: var(--hb-accent-soft); color: var(--hb-accent); opacity: 1; }
button.hb-primary { background: var(--hb-primary); border-color: var(--hb-primary); color: var(--hb-primary-fg); }
button.hb-primary:hover:not(:disabled) { background: var(--hb-primary); opacity: 0.88; }
button.hb-quiet { border-color: transparent; background: transparent; color: var(--hb-muted); }
button.hb-quiet:hover:not(:disabled) { color: var(--hb-fg); }
.hb-spacer { flex: 1; }

.hb-thread { margin-top: 4px; }
.hb-thread:empty { display: none; }
.hb-question {
  width: fit-content; max-width: 88%; margin: 14px 0 0; margin-inline-start: auto; padding: 6px 12px; border-radius: 12px; border-end-end-radius: 4px;
  background: var(--hb-accent-soft); color: var(--hb-fg); font-size: 13.5px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere;
}
.hb-compose { flex: none; padding: 10px 18px 12px; border-top: 1px solid var(--hb-border); background: var(--hb-bg); }
.hb-compose:empty { display: none; }
.hb-row { display: flex; gap: 6px; }
.hb-row input {
  flex: 1; min-width: 0; font: inherit; font-size: 13px; padding: 5px 10px; border: 1px solid var(--hb-border);
  border-radius: 8px; background: var(--hb-bg); color: var(--hb-fg);
}
.hb-row input:read-only { opacity: 0.7; }
.hb-row input:focus { outline: none; border-color: var(--hb-accent); box-shadow: 0 0 0 3px var(--hb-accent-soft); }
.hb-answer { margin-top: 8px; }
.hb-answer:empty { display: none; }

.hb-reunion { width: 360px; border-inline-start: 3px solid var(--hb-accent); padding: 14px 18px 14px; }
.hb-reunion .hb-meta { margin: 0 0 10px; }
.hb-reunion .hb-footer { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--hb-border); }
.hb-reunion [data-hb="reunion-title"] { color: var(--hb-fg); font-weight: 600; }
.hb-reunion .hb-body { color: var(--hb-muted); font-size: 13.5px; }
.hb-reunion .hb-why { color: var(--hb-muted); font-size: 12px; margin-top: 8px; font-style: italic; }

.hb-compose:has(> .hb-footer:empty) { display: none; }
.hb-preview { position: fixed; top: 16px; inset-inline-end: 16px; width: 360px; max-width: calc(100vw - 32px); }
.hb-group { margin: 0 0 14px; }
.hb-group h3, .hb-group summary { margin: 0 0 4px; font-size: 12px; font-weight: 600; color: var(--hb-muted); letter-spacing: 0.02em; cursor: default; }
.hb-group summary { cursor: pointer; }
.hb-term { padding: 4px 0; border-bottom: 1px solid var(--hb-border); }
.hb-term:last-child { border-bottom: 0; }
.hb-term-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.hb-term-name { font-weight: 550; overflow-wrap: anywhere; }
.hb-detail { font-size: 13.5px; line-height: 1.55; padding: 2px 0 6px; }
.hb-detail:empty { display: none; }
.hb-term[data-status="confused"] .hb-term-name { color: var(--hb-error); }
.hb-term[data-status="rusty"] .hb-term-name { color: var(--hb-external); }

.hb-trigger {
  position: absolute; padding: 5px 12px; font-weight: 550; background: var(--hb-primary); color: var(--hb-primary-fg);
  border: 0; border-radius: 999px; box-shadow: 0 6px 16px -4px rgba(0, 0, 0, 0.35); animation: hb-in 120ms ease-out;
  white-space: nowrap; width: max-content;
}
button.hb-trigger:hover:not(:disabled) { background: var(--hb-primary); color: var(--hb-primary-fg); opacity: 0.9; }
.hb-mark { position: absolute; height: 0; border-bottom: 2px dashed rgba(46, 75, 214, 0.6); pointer-events: none; }
@media (prefers-color-scheme: dark) { :host(:not([data-theme="light"])) .hb-mark { border-bottom-color: rgba(142, 162, 255, 0.7); } }
:host([data-theme="dark"]) .hb-mark { border-bottom-color: rgba(142, 162, 255, 0.7); }
.hb-mark.hb-on-dark, :host .hb-mark.hb-on-dark { border-bottom: 2px solid rgba(255, 210, 80, 0.95); }
@media (prefers-reduced-motion: reduce) { .hb-card, .hb-trigger, .hb-body.hb-loading, .hb-pending { animation: none; } }
`;
