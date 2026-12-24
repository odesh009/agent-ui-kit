"use client";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Fold, Icon, Styles, cx, useControllable, type IconName } from "../lib/core";
import { AgentStyles, Dot, PixelMark, clamp, formatCompact, formatDuration, roveKeys } from "../lib/agent";

export type CostStep = {
  id: string;
  name: string;
  kind: "agent" | "llm" | "tool";
  status: "running" | "done" | "failed";
  model?: string;
  /** Muted behind the name */
  detail?: string;
  icon?: ReactNode;
  /** The step's own; a sub-agent adds up its children itself */
  tokensIn?: number;
  tokensOut?: number;
  /** Negative is a credit */
  cost?: number;
  /** ms, so far when it still runs */
  duration?: number;
  input?: string;
  output?: string;
  error?: string;
  /** A sub-agent's steps */
  children?: CostStep[];
};
export type CostWaterfallProps = {
  /** In order */
  steps: CostStep[];
  /** What the run is about */
  task?: string;
  /** Overrides the run's state; by default Live while a step runs */
  status?: "running" | "done" | "failed";
  /** What the bars measure */
  mode?: "cost" | "tokens";
  defaultMode?: "cost" | "tokens";
  onModeChange?: (mode: "cost" | "tokens") => void;
  /** Ids of folded sub-agents */
  collapsed?: string[];
  defaultCollapsed?: string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  /** The step whose details are open */
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, step?: CostStep) => void;
  /** px; the rows scroll past it */
  maxHeight?: number;
  formatCost?: (amount: number) => string;
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const NONE: string[] = [];
const ICONS: Record<string, IconName> = { llm: "spark", tool: "bolt" };
const KIND = { agent: "Sub-agent", llm: "LLM call", tool: "Tool call" };
const IO = { agent: ["Task", "Result"], llm: ["Prompt", "Response"], tool: ["Input", "Output"] };
const real = (n?: number) => (typeof n === "number" && Number.isFinite(n) ? n : undefined);
const dollars = (n: number) => { const a = Math.abs(n); return `${n < 0 ? "−" : ""}$${a === 0 || a >= 1 ? a.toFixed(2) : a >= 0.01 ? a.toFixed(3) : a.toFixed(4)}`; };
/** The next round number that is large enough */
const nice = (n: number) => { if (n <= 0) return 1; const p = 10 ** Math.floor(Math.log10(n)); return ([1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find((m) => m * p >= n * 0.9999) ?? 10) * p; };

type Row = { step: CostStep; level: number; parent: string | null; pos: number; of: number; start: number; end: number; own: number; cost?: number; tin?: number; tout?: number; running: boolean };
const plus = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));
function walk(steps: CostStep[], mode: "cost" | "tokens") {
  const rows: Row[] = [], seen = new Set<string>();
  const go = (list: CostStep[], level: number, parent: string | null, from: number) => {
    let at = from;
    const own = list.filter((s) => !seen.has(s.id) && seen.add(s.id));
    own.forEach((step, i) => {
      const cost = real(step.cost), tin = real(step.tokensIn), tout = real(step.tokensOut), mine = mode === "cost" ? cost ?? 0 : (tin ?? 0) + (tout ?? 0);
      const row: Row = { step, level, parent, pos: i + 1, of: own.length, start: at, end: at + mine, own: mine, cost, tin, tout, running: step.status === "running" };
      rows.push(row);
      if (step.children?.length) for (const c of go(step.children, level + 1, step.id, row.end)) { row.cost = plus(row.cost, c.cost); row.tin = plus(row.tin, c.tin); row.tout = plus(row.tout, c.tout); row.end = c.end; row.running ||= c.running; }
      at = row.end;
    });
    return rows.filter((r) => r.parent === parent && r.level === level && own.includes(r.step));
  };
  const top = go(steps, 1, null, 0);
  return { rows, cost: top.reduce<number | undefined>((n, r) => plus(n, r.cost), undefined), tin: top.reduce((n, r) => n + (r.tin ?? 0), 0), tout: top.reduce((n, r) => n + (r.tout ?? 0), 0) };
}

export function CostWaterfall({ steps, task, status, mode: modeProp, defaultMode = "cost", onModeChange, collapsed: collapsedProp, defaultCollapsed = NONE, onCollapsedChange, openId, defaultOpenId = null, onOpenChange, maxHeight, formatCost = dollars, title = "Run cost", className }: CostWaterfallProps) {
  const [mode, setMode] = useControllable(modeProp, defaultMode, onModeChange);
  const [collapsed, setCollapsed] = useControllable(collapsedProp, defaultCollapsed, onCollapsedChange);
  const [open, setOpenId] = useControllable<string | null>(openId, defaultOpenId);
  const [at, setAt] = useState<string | null>(null);
  const tree = useRef<HTMLDivElement>(null), jump = useRef<string | null>(null);
  const { rows, cost, tin, tout } = walk(steps, mode);
  const byId = new Map(rows.map((r) => [r.step.id, r]));
  const hidden = (r: Row): boolean => r.parent !== null && (collapsed.includes(r.parent) || hidden(byId.get(r.parent)!));
  const shown = rows.filter((r) => !hidden(r));
  const low = Math.min(0, ...rows.map((r) => Math.min(r.start, r.end))), high = nice(Math.max(...rows.map((r) => Math.max(r.start, r.end)), 0)), wide = high - low;
  const pct = (n: number) => clamp(((n - low) / wide) * 100, 0, 100);
  const state = status ?? (rows.some((r) => r.running) ? "running" : rows.length && rows[rows.length - 1].step.status === "failed" ? "failed" : "done");
  const top = rows.reduce<Row | null>((best, r) => (r.own > (best?.own ?? 0) ? r : best), null);
  const amount = (n?: number) => (n === undefined ? "–" : mode === "cost" ? formatCost(n) : formatCompact(n));
  const tokens = (r: { tin?: number; tout?: number }) => plus(r.tin, r.tout);
  const current = shown.some((r) => r.step.id === at) ? at : shown[0]?.step.id;

  const setOpen = (id: string | null) => { setOpenId(id); onOpenChange?.(id, id === null ? undefined : byId.get(id)?.step); };
  const fold = (id: string, folded: boolean) => setCollapsed(folded ? [...collapsed.filter((x) => x !== id), id] : collapsed.filter((x) => x !== id));
  const focus = (id: string) => { const el = tree.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`); el?.focus(); el?.scrollIntoView?.({ block: "nearest" }); return !!el; };
  useLayoutEffect(() => { if (jump.current && focus(jump.current)) jump.current = null; });
  const goToTop = () => {
    if (!top) return;
    const parents: string[] = [];
    for (let p = top.parent; p !== null; p = byId.get(p)!.parent) parents.push(p);
    if (parents.some((p) => collapsed.includes(p))) setCollapsed(collapsed.filter((x) => !parents.includes(x)));
    setOpen(top.step.id); jump.current = top.step.id; setAt(top.step.id);
  };
  const keys = (e: KeyboardEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-id]"), r = el && byId.get(el.dataset.id!);
    if (!r) return;
    if (e.key === "Escape" && open !== null) { e.stopPropagation(); focus(open); setOpen(null); return; }
    if (e.target !== el) return;
    const kids = !!r.step.children?.length, shut = collapsed.includes(r.step.id);
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(open === r.step.id ? null : r.step.id); }
    else if (e.key === "ArrowRight" && kids) { e.preventDefault(); if (shut) fold(r.step.id, false); else focus(r.step.children![0].id); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); if (kids && !shut) fold(r.step.id, true); else if (r.parent !== null) focus(r.parent); }
    else roveKeys(tree, "y")(e);
  };

  return (
    <section className={cx("ax ax-card ax-cost-waterfall", className)} aria-label={title} data-mode={mode}>
      <Styles id="cost-waterfall" css={css} /><AgentStyles />
      <div className="ax-cost-waterfall__head"><b>{title}</b>{task && <span className="ax-cut ax-muted" title={task}>{task}</span>}
        <span className="ax-cost-waterfall__state" role="status"><Dot tone={{ running: "green", failed: "red", done: "gray" }[state]} pulse={state === "running"} />{{ running: "Live", failed: "Failed", done: "Done" }[state]}</span>
        <div role="group" aria-label="Measure">{(["cost", "tokens"] as const).map((m) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "cost" ? "Cost" : "Tokens"}</button>)}</div></div>
      <div className="ax-cost-waterfall__sum">
        <span className="ax-num"><b className={cx(state === "running" && "ax-shimmer")}>{amount(mode === "cost" ? cost : tin + tout)}</b> <span className="ax-muted">{mode === "cost" ? `${formatCompact(tin + tout)} tokens` : `${formatCompact(tin)} in, ${formatCompact(tout)} out`}</span></span>
        {top && <button type="button" onClick={goToTop}><span className="ax-muted">Most expensive</span><span className="ax-cut">{top.step.name}</span><span className="ax-num">{amount(top.own)}</span></button>}
      </div>
      {!rows.length ? <p className="ax-cost-waterfall__none ax-muted">No steps yet</p> : (
        <div className="ax-cost-waterfall__scroll" style={{ maxHeight }}>
          <div className="ax-cost-waterfall__cols" aria-hidden="true"><span>Step</span><span className="ax-cost-waterfall__axis">{[0, 0.25, 0.5, 0.75].map((n) => <span key={n} className="ax-num" style={{ left: `${n * 100}%` }}>{amount(low + n * wide)}</span>)}</span><span data-io="">In</span><span data-io="">Out</span><span>{mode === "cost" ? "Cost" : <><span data-wide="">Cost</span><span data-slim="">Tokens</span></>}</span><span>Time</span></div>
          <div ref={tree} role="tree" aria-label={`${title}, steps`} onKeyDown={keys}>
            {shown.map((r) => {
              const s = r.step, kids = !!s.children?.length, shut = collapsed.includes(s.id), on = open === s.id, from = Math.min(r.start, r.end), [q, a] = IO[s.kind] ?? IO.tool, credit = r.end < r.start;
              return (
                  <div key={s.id} role="treeitem" className="ax-cost-waterfall__item" data-id={s.id} data-rove="" data-kind={s.kind} data-state={s.status} data-open={on || undefined} aria-level={r.level} aria-posinset={r.pos} aria-setsize={r.of} aria-expanded={kids ? !shut : undefined} aria-selected={on} tabIndex={current === s.id ? 0 : -1}
                    aria-label={`${s.name}, ${KIND[s.kind] ?? s.kind}, ${s.status}, ${r.cost === undefined ? "no cost" : formatCost(r.cost)}, ${formatCompact(tokens(r) ?? 0)} tokens, ${formatDuration(s.duration ?? NaN)}`} onFocus={(e) => { if (e.target === e.currentTarget) setAt(s.id); }}>
                    <div className="ax-cost-waterfall__row" onClick={() => { setOpen(on ? null : s.id); }}>
                      <span className="ax-cost-waterfall__name" style={{ paddingInlineStart: (Math.min(r.level, 6) - 1) * 16 }}>
                        {kids ? <button type="button" tabIndex={-1} aria-hidden="true" className="ax-cost-waterfall__fold" data-shut={shut || undefined} onClick={(e) => { e.stopPropagation(); fold(s.id, !shut); focus(s.id); }}><Icon name="chevron" size={13} /></button> : <i />}
                        <span className="ax-cost-waterfall__icon">{s.icon ?? (s.kind === "agent" ? <PixelMark id={s.id} size={15} color="gray" active={r.running} /> : <Icon name={ICONS[s.kind] ?? "bolt"} size={13} />)}</span>
                        <span className="ax-cut" title={s.name}>{s.name}</span>{(s.detail ?? s.model) && <span className="ax-cut ax-muted" title={s.detail ?? s.model}>{s.detail ?? s.model}</span>}{s.status === "failed" && <Icon name="alert" size={13} className="ax-cost-waterfall__bad" />}
                      </span>
                      <span className="ax-cost-waterfall__track"><i className="ax-cost-waterfall__bar" data-credit={credit || undefined} data-sum={kids || undefined} data-run={(r.running && !kids) || undefined} style={{ left: `${pct(from)}%`, width: `max(2px, ${pct(Math.max(r.start, r.end)) - pct(from)}%)` }} />{(r.pos > 1 || r.level > 1) && <em style={{ left: `${pct(r.start)}%` }} />}</span>
                      <span data-io="" className="ax-num">{r.tin === undefined ? "–" : formatCompact(r.tin)}</span><span data-io="" className="ax-num">{r.tout === undefined ? "–" : formatCompact(r.tout)}</span>
                      <span className={cx("ax-num ax-cost-waterfall__cost", r.running && "ax-shimmer")}>{mode === "cost" ? amount(r.cost) : <><span data-wide="">{r.cost === undefined ? "–" : formatCost(r.cost)}</span><span data-slim="">{amount(tokens(r))}</span></>}</span><span className="ax-num ax-muted">{formatDuration(s.duration ?? NaN)}</span>
                    </div>
                    <Fold open={on}>
                      <div className="ax-cost-waterfall__more">
                        {s.model && <p className="ax-muted">{s.model}</p>}
                        {s.error && <div data-error=""><b>Error</b><pre tabIndex={on ? 0 : -1}>{s.error}</pre></div>}
                        {([[q, s.input], [a, s.output]] as const).map(([k, v]) => v && <div key={k}><b>{k}</b><pre tabIndex={on ? 0 : -1}>{v}</pre></div>)}
                        {!s.input && !s.output && !s.error && <p className="ax-muted">Nothing recorded for this step</p>}
                      </div>
                    </Fold>
                  </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

const css = /* css */ `
.ax-cost-waterfall { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-cost-waterfall b { font-weight: 600; }
.ax-cost-waterfall__head { display: flex; align-items: center; gap: 9px; padding: 9px 10px 9px 14px; border-bottom: 1px solid var(--x-border); }
.ax-cost-waterfall__head > b { flex: none; }
.ax-cost-waterfall__state { display: inline-flex; align-items: center; gap: 7px; margin-inline-start: auto; font-size: 12px; font-weight: 500; flex: none; }
.ax-cost-waterfall__head > div { display: flex; flex: none; padding: 2px; border-radius: 8px; background: var(--x-subtle); }
.ax-cost-waterfall__head > div button { height: 24px; padding: 0 9px; border-radius: 6px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-cost-waterfall__head > div button[aria-pressed="true"] { background: var(--x-surface); box-shadow: var(--x-shadow); color: var(--x-ink); }
.ax-cost-waterfall__sum { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 14px; padding: 10px 8px 8px 14px; font-size: 12px; }
.ax-cost-waterfall__sum b { font-size: 19px; line-height: 26px; margin-inline-end: 5px; letter-spacing: -.01em; }
.ax-cost-waterfall__sum button { display: flex; gap: 7px; max-width: 100%; height: 26px; align-items: center; padding: 0 7px; border-radius: 7px; font-weight: 500; white-space: nowrap; }
.ax-cost-waterfall__sum button:hover { background: var(--x-subtle); }
.ax-cost-waterfall__sum button .ax-muted { font-weight: 400; }
.ax-cost-waterfall__scroll { overflow: hidden auto; padding: 0 6px 8px; scrollbar-width: thin; }
.ax-cost-waterfall__cols, .ax-cost-waterfall__row { display: grid; grid-template-columns: minmax(150px, 34%) minmax(0, 1fr) 50px 50px 62px 56px; align-items: center; gap: 0 10px; padding: 0 8px; }
.ax-cost-waterfall__cols { position: sticky; top: 0; z-index: 2; height: 24px; background: var(--x-surface); font-size: 11.5px; color: var(--x-muted); }
.ax-cost-waterfall :is(.ax-cost-waterfall__cols, .ax-cost-waterfall__row) > :nth-child(n + 3) { text-align: end; font-size: 12px; }
.ax-cost-waterfall__axis { position: relative; height: 24px; direction: ltr; overflow: hidden; line-height: 24px; }
.ax-cost-waterfall__axis > span { position: absolute; padding-left: 4px; font-size: 11px; }
.ax-cost-waterfall__item { border-radius: 8px; outline-offset: -2px; animation: ax-in .4s var(--x-ease); --tint: var(--x-faint); }
.ax-cost-waterfall__item[data-kind="llm"] { --tint: var(--x-purple); }
.ax-cost-waterfall__item[data-kind="tool"] { --tint: var(--aui-teal, #14a3a3); }
.ax-cost-waterfall__item[data-state="failed"] { --tint: var(--x-red); }
.ax-cost-waterfall__item[data-open] { background: var(--x-subtle); }
.ax-cost-waterfall__row { height: 32px; border-radius: 8px; cursor: default; }
.ax-cost-waterfall__row:hover { background: var(--x-subtle); }
.ax-cost-waterfall__name { display: flex; align-items: center; gap: 6px; min-width: 0; }
.ax-cost-waterfall__name > .ax-cut { flex: 0 1 auto; font-weight: 500; }
.ax-cost-waterfall__name > .ax-cut + .ax-muted { flex: 1 3 0; font-size: 12px; font-weight: 400; }
.ax-cost-waterfall__name > i, .ax-cost-waterfall__fold { width: 16px; flex: none; }
.ax-cost-waterfall__fold { position: relative; display: grid; place-items: center; height: 20px; border-radius: 5px; color: var(--x-muted); }
.ax-cost-waterfall__fold:hover { background: var(--x-border); }
.ax-cost-waterfall__fold svg { transition: transform .25s var(--x-ease); }
.ax-cost-waterfall__fold[data-shut] svg { transform: rotate(-90deg); }
.ax-cost-waterfall__icon { display: grid; place-items: center; width: 16px; flex: none; color: color-mix(in srgb, var(--tint) 85%, var(--x-ink)); }
.ax-cost-waterfall__icon > * { max-width: 16px; max-height: 16px; }
.ax-cost-waterfall__bad { flex: none; color: var(--x-red); }
.ax-cost-waterfall__track { position: relative; height: 100%; direction: ltr; background: repeating-linear-gradient(90deg, var(--x-border) 0 1px, transparent 1px 25%); }
.ax-cost-waterfall__bar { position: absolute; top: 9px; height: 14px; border-radius: 4px; background: color-mix(in srgb, var(--tint) 45%, var(--x-surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tint) 40%, transparent); transform-origin: left; animation: ax-cost-waterfall-grow .55s var(--x-ease); transition: left .5s var(--x-ease), width .5s var(--x-ease); }
.ax-cost-waterfall__bar[data-sum] { top: 13px; height: 6px; background: color-mix(in srgb, var(--tint) 45%, var(--x-surface)); }
.ax-cost-waterfall__bar[data-credit] { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--x-green) 60%, var(--x-surface)) 0 3px, color-mix(in srgb, var(--x-green) 25%, var(--x-surface)) 3px 6px); }
.ax-cost-waterfall__bar[data-run] { box-shadow: 4px 0 9px -2px var(--tint); overflow: hidden; }
.ax-cost-waterfall__bar[data-run]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 60%, transparent), transparent) no-repeat 0 0 / 60% 100%; animation: ax-cost-waterfall-sheen 1.5s linear infinite; }
.ax-cost-waterfall__track em { position: absolute; top: -9px; height: 18px; border-left: 1px solid var(--x-border2); transition: left .5s var(--x-ease); }
.ax-cost-waterfall__cost { font-weight: 500; }
.ax-cost-waterfall [data-slim] { display: none; }
.ax-cost-waterfall__more { display: grid; gap: 8px; padding: 4px 12px 12px 30px; font-size: 12px; }
.ax-cost-waterfall__more b { font-weight: 500; color: var(--x-muted); }
.ax-cost-waterfall__more pre { max-height: 140px; margin-top: 3px; padding: 8px 10px; overflow: auto; border-radius: 7px; background: var(--x-surface); box-shadow: inset 0 0 0 1px var(--x-border); font-family: var(--x-mono); font-size: 11.5px; line-height: 17px; white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-cost-waterfall__more [data-error] :is(b, pre) { color: var(--x-danger); }
.ax-cost-waterfall__none { padding: 4px 14px 14px; }
@keyframes ax-cost-waterfall-grow { from { transform: scaleX(0); } }
@keyframes ax-cost-waterfall-sheen { from { background-position: -160% 0; } to { background-position: 260% 0; } }
@container (max-width: 719px) { .ax-cost-waterfall [data-io] { display: none; } .ax-cost-waterfall__cols, .ax-cost-waterfall__row { grid-template-columns: minmax(150px, 38%) minmax(0, 1fr) 62px 56px; } .ax-cost-waterfall [data-slim] { display: inline; } .ax-cost-waterfall [data-wide] { display: none; } }
@container (max-width: 519px) {
  .ax-cost-waterfall__head > .ax-muted, .ax-cost-waterfall__cols { display: none; }
  .ax-cost-waterfall__row { grid-template-columns: minmax(0, 1fr) auto 50px; height: 46px; align-content: center; }
  .ax-cost-waterfall__track { grid-area: 2 / 1 / auto / -1; height: 14px; }
  .ax-cost-waterfall__bar { top: 3px; height: 8px; } .ax-cost-waterfall__bar[data-sum] { top: 5px; height: 4px; } .ax-cost-waterfall__track em { display: none; }
  .ax-cost-waterfall__more { padding-inline-start: 12px; }
}
@media (pointer: coarse) { .ax-cost-waterfall__head > div button { height: 34px; } .ax-cost-waterfall__fold::after { content: ""; position: absolute; inset: -10px; } }
`;
