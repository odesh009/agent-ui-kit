"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AgentStyles, Dot, Tag, formatCompact, formatDuration, formatMoney } from "../lib/agent";
import { AxButton, Fold, Icon, Live, Styles, cx, moveIndex, prefersReduced, useControllable, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type TraceSpan = {
  id: string;
  name: string;
  /** Picks the bar's tint */
  kind: "agent" | "subagent" | "llm" | "tool";
  status: "running" | "done" | "failed";
  /** ms from the start of the run */
  start: number;
  /** Left out while it runs */
  end?: number;
  /** A few muted words after the name */
  detail?: string;
  icon?: ReactNode;
  model?: string;
  /** Its own tokens and cost; agents add up their children */
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  /** Short previews for the details */
  input?: string;
  output?: string;
  error?: string;
  children?: TraceSpan[];
};
export type TraceWaterfallProps = {
  /** The whole run as a tree */
  root: TraceSpan;
  /** The clock in ms from the start of the run */
  now?: number;
  /** Epoch ms; without `now` the component ticks from here while a span runs */
  startedAt?: number;
  /** Ids of folded spans */
  collapsed?: string[];
  defaultCollapsed?: string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  /** The span whose details are open */
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, span?: TraceSpan) => void;
  /** Tags the slowest finished LLM or tool call */
  markSlowest?: boolean;
  /** The shortest time the axis shows, in ms */
  minRange?: number;
  formatCost?: (amount: number) => string;
  title?: string;
  className?: string;
};

type Row = { span: TraceSpan; level: number; parent?: string; kids: TraceSpan[]; end: number; cost: number; tokens: number };
const KIND = { agent: "Agent", subagent: "Sub-agent", llm: "LLM call", tool: "Tool call" };
const STATE = { running: "Running", done: "Done", failed: "Failed" };
const num = (n?: number) => (n !== undefined && Number.isFinite(n) ? n : 0);
/** The next round range: 10s, 15s, 20s, 30s, 45s, 1m, 90s … */
const round = (ms: number) => { for (let unit = 1e3; ; unit *= 60) for (const n of [1, 1.5, 2, 3, 5, 10, 15, 20, 30, 45]) if (n * unit >= ms) return n * unit; };

/** Glides to a new target by the clock */
function useGlide(target: number) {
  const [value, setValue] = useState(target);
  const at = useRef(target);
  useEffect(() => {
    if (at.current === target) return;
    if (prefersReduced()) { at.current = target; setValue(target); return; }
    const from = at.current, began = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const t = Math.min(1, Math.max(0, time - began) / 450);
      at.current = from + (target - from) * (1 - (1 - t) ** 3);
      setValue(at.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

export function TraceWaterfall({ root, now: nowProp, startedAt, collapsed, defaultCollapsed = [], onCollapsedChange, openId, defaultOpenId = null, onOpenChange, markSlowest = true, minRange = 10000, formatCost = formatMoney, title = "Trace", className }: TraceWaterfallProps) {
  const running = useMemo(() => { const any = (s: TraceSpan): boolean => s.status === "running" || !!s.children?.some(any); return any(root); }, [root]);
  const [own, setOwn] = useState(0);
  const ticking = running && nowProp === undefined && startedAt !== undefined;
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setOwn(Date.now() - startedAt!);
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [ticking, startedAt]);

  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box, 860), narrow = width < 560;
  const { rows, last, slowest } = useMemo(() => {
    const rows = new Map<string, Row>();
    const visit = (span: TraceSpan, level: number, parent?: string): Row => {
      const row: Row = { span, level, parent, kids: [], end: num(span.end ?? span.start), cost: num(span.cost), tokens: num(span.tokensIn) + num(span.tokensOut) };
      rows.set(span.id, row);
      for (const kid of span.children ?? []) if (!rows.has(kid.id)) { const k = visit(kid, level + 1, span.id); row.kids.push(kid); row.cost += k.cost; row.tokens += k.tokens; }
      return row;
    };
    visit(root, 1);
    const all = [...rows.values()], done = all.filter((r) => (r.span.kind === "llm" || r.span.kind === "tool") && r.span.status !== "running" && r.span.end !== undefined);
    return { rows, last: Math.max(0, ...all.map((r) => Math.max(num(r.span.start), r.end))), slowest: done.length > 1 ? done.reduce((a, b) => (b.end - b.span.start > a.end - a.span.start ? b : a)).span.id : null };
  }, [root]);
  const now = Math.max(last, num(nowProp ?? (ticking ? own : 0)));
  const range = useGlide(round(Math.max(1000, minRange, running ? now * 1.04 : last)));
  const pos = (ms: number) => (num(ms) / range) * 100;
  const endOf = (r: Row) => (r.span.status === "running" ? now : r.end);

  const [folded, setFolded] = useControllable<string[]>(collapsed, defaultCollapsed, onCollapsedChange);
  const [open, setOpen] = useControllable<string | null>(openId, defaultOpenId, (id) => onOpenChange?.(id, id ? rows.get(id)?.span : undefined));
  const [active, setActive] = useState(root.id);
  const known = useRef(new Set(rows.keys()));
  const order = useMemo(() => { const list: string[] = []; const walk = (id: string) => { list.push(id); if (!folded.includes(id)) rows.get(id)!.kids.forEach((k) => walk(k.id)); }; walk(root.id); return list; }, [rows, folded, root.id]);
  const stop = order.includes(active) ? active : root.id;
  const fold = (id: string, shut: boolean) => setFolded(shut ? [...folded.filter((f) => f !== id), id] : folded.filter((f) => f !== id));
  const focus = (id?: string) => { if (!id) return; setActive(id); box.current?.querySelector<HTMLElement>(`[role="treeitem"][data-id="${CSS.escape(id)}"]`)?.focus(); };

  const keys = (e: KeyboardEvent) => {
    if (!(e.target as HTMLElement).matches('[role="treeitem"]')) return;
    const at = (e.target as HTMLElement).dataset.id!, row = rows.get(at)!, shut = folded.includes(at);
    if (e.key === "Enter" || e.key === " ") setOpen(open === at ? null : at);
    else if (e.key === "ArrowRight") { if (row.kids.length) { if (shut) fold(at, false); else focus(row.kids[0].id); } }
    else if (e.key === "ArrowLeft") { if (row.kids.length && !shut) fold(at, true); else focus(row.parent); }
    else { const next = moveIndex(e.key, order.indexOf(at), order.length); if (next === null) return; focus(order[next]); }
    e.preventDefault();
  };

  const step = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600, 1800, 3600].map((s) => s * 1000).find((s) => range / s <= (narrow ? width : width * 0.49) / 64) ?? range / 5;
  const ticks = Array.from({ length: Math.min(40, Math.floor(range / step) + 1) }, (_, i) => i * step);
  const top = rows.get(root.id)!, state = { running: "Live", done: "Done", failed: "Failed" }[root.status];

  const draw = (id: string, index: number, size: number): ReactNode => {
    const r = rows.get(id)!, { span } = r, end = endOf(r), took = Math.max(0, end - num(span.start)), busy = span.status === "running", shut = folded.includes(id), group = r.level > 1 && (span.kind === "agent" || span.kind === "subagent");
    const slow = markSlowest && slowest === id, inner = shut ? [...rows.values()].filter((o) => { let p = o.parent; while (p && p !== id) p = rows.get(p)?.parent; return p === id && (o.span.kind === "llm" || o.span.kind === "tool"); }) : [];
    return (
      <li key={id} role="none" data-new={!known.current.has(id) || undefined}>
        <div role="treeitem" data-id={id} data-kind={span.kind} data-failed={span.status === "failed" || undefined} aria-level={r.level} aria-posinset={index + 1} aria-setsize={size} aria-expanded={r.kids.length ? !shut : undefined} aria-selected={open === id} tabIndex={stop === id ? 0 : -1} className="ax-trace-waterfall__row"
          aria-label={`${span.name}, ${KIND[span.kind]}, ${STATE[span.status]}, ${formatDuration(took)}${r.cost ? `, ${formatCost(r.cost)}` : ""}${slow ? ", slowest call" : ""}`} onFocus={(e) => { if (e.target === e.currentTarget) setActive(id); }} onClick={(e) => { if (!(e.target as HTMLElement).closest("[popover]")) { setActive(id); setOpen(open === id ? null : id); } }}>
          <span className="ax-trace-waterfall__name" style={{ paddingLeft: (r.level - 1) * (narrow ? 11 : 16) }}>
            {r.kids.length ? <button type="button" tabIndex={-1} aria-hidden="true" data-shut={shut || undefined} onClick={(e) => { e.stopPropagation(); fold(id, !shut); }}><Icon name="chevron" size={12} /></button> : <span className="ax-trace-waterfall__gap" />}
            <span className="ax-trace-waterfall__icon">{span.icon ?? <i />}</span>
            <span className="ax-cut" title={span.detail ? `${span.name} · ${span.detail}` : span.name}><span data-strong={group || r.level === 1 || undefined}>{span.name}</span>{span.detail && <span className="ax-muted ax-trace-waterfall__detail"> {span.detail}</span>}</span>
            {span.status === "failed" && <Icon name="alert" size={13} className="ax-trace-waterfall__alert" />}{slow && <Tag tone="amber">Slowest</Tag>}
          </span>
          <span className={cx("ax-num ax-trace-waterfall__num", busy && "ax-shimmer")}>{formatDuration(took)}</span>
          <span className={cx("ax-num ax-trace-waterfall__num ax-trace-waterfall__cost", busy && r.cost > 0 && "ax-shimmer")}>{r.cost ? formatCost(r.cost) : ""}</span>
          <span className="ax-trace-waterfall__lane" aria-hidden="true"><span className="ax-trace-waterfall__bar" data-busy={busy || undefined} style={{ left: `${pos(span.start)}%`, width: `max(3px, ${pos(took)}%)` }}>{inner.map((o) => <i key={o.span.id} data-kind={o.span.kind} data-failed={o.span.status === "failed" || undefined} style={{ left: `${took ? ((o.span.start - span.start) / took) * 100 : 0}%`, width: `max(2px, ${took ? ((endOf(o) - o.span.start) / took) * 100 : 0}%)` }} />)}</span></span>
          <Popover open={open === id} onClose={() => { setOpen(null); }} align={narrow ? "center" : "end"} offset={2} width={300} aria-label={span.name}>
            <div className="ax-trace-waterfall__card" onClick={(e) => e.stopPropagation()}>
              <div><b className="ax-cut">{span.name}</b><Tag tone={span.status === "failed" ? "red" : busy ? "blue" : "green"}>{STATE[span.status]}</Tag><AxButton square aria-label="Close" onClick={() => { setOpen(null); focus(id); }}><Icon name="close" size={13} /></AxButton></div>
              <dl className="ax-num"><dt>Kind</dt><dd>{KIND[span.kind]}{span.model ? ` · ${span.model}` : ""}</dd><dt>Started</dt><dd>{formatDuration(num(span.start))}</dd><dt>Took</dt><dd>{formatDuration(took)}{busy && " so far"}</dd>{r.tokens > 0 && <><dt>Tokens</dt><dd>{r.kids.length ? formatCompact(r.tokens) : `${formatCompact(num(span.tokensIn))} in, ${formatCompact(num(span.tokensOut))} out`}</dd></>}{r.cost > 0 && <><dt>Cost</dt><dd>{formatCost(r.cost)}</dd></>}</dl>
              {span.error && <p data-bad>{span.error}</p>}{([["Input", span.input], ["Output", span.output]] as const).map(([k, v]) => v && <div key={k} className="ax-trace-waterfall__text"><span className="ax-muted">{k}</span><p>{v}</p></div>)}
            </div>
          </Popover>
        </div>
        {r.kids.length > 0 && <Fold open={!shut}><ul role="group">{r.kids.map((k, i) => draw(k.id, i, r.kids.length))}</ul></Fold>}
      </li>
    );
  };

  return (
    <section className={cx("ax ax-card ax-trace-waterfall", className)} aria-label={title} data-status={root.status}>
      <Styles id="trace-waterfall" css={css} /><AgentStyles />
      <header>
        <b>{title}</b><span className="ax-muted ax-cut" title={root.input ?? root.name}>{root.input ?? root.name}</span>
        <span className="ax-num ax-trace-waterfall__sums"><span className={running ? "ax-shimmer" : undefined}>{formatDuration(Math.max(0, endOf(top) - num(root.start)))}</span>{top.tokens > 0 && <span>{formatCompact(top.tokens)} tokens</span>}{top.cost > 0 && <span>{formatCost(top.cost)}</span>}</span>
        <Tag tone={root.status === "failed" ? "red" : running ? "blue" : "green"}>{running && <Dot tone="blue" pulse size={6} />}{state}</Tag><Live>{`${title}: ${state}`}</Live>
      </header>
      <div ref={box} className="ax-trace-waterfall__body" data-narrow={narrow || undefined}>
        <div className="ax-trace-waterfall__axis" aria-hidden="true"><div>
          {ticks.map((t) => <span key={t} className="ax-num" data-first={t === 0 || undefined} data-late={pos(t) > 94 || undefined} style={{ left: `${pos(t)}%` }}><em>{t ? formatDuration(t).replace(/\.0s$/, "s").replace(/m 00s$/, "m") : "0"}</em></span>)}
          {running && <i style={{ left: `${pos(now)}%` }} />}
        </div></div>
        <ul role="tree" aria-label={title} onKeyDown={keys}>{draw(root.id, 0, 1)}</ul>
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-trace-waterfall { width: 100%; container-type: inline-size; overflow: hidden; --agent-bg: var(--ui-trwc-agent-bg, color-mix(in srgb, var(--x-muted) 24%, var(--x-surface))); --agent-edge: var(--ui-trwc-agent-edge, var(--x-muted)); --llm-bg: var(--ui-trwc-llm-bg, color-mix(in srgb, var(--x-purple) 32%, var(--x-surface))); --llm-edge: var(--ui-trwc-llm-edge, var(--x-purple)); --tool-bg: var(--ui-trwc-tool-bg, color-mix(in srgb, var(--aui-teal, #14a3a3) 32%, var(--x-surface))); --tool-edge: var(--ui-trwc-tool-edge, var(--aui-teal, #14a3a3)); }
.ax-trace-waterfall [data-kind] { --bg: var(--agent-bg); --edge: var(--agent-edge); } .ax-trace-waterfall [data-kind="llm"] { --bg: var(--llm-bg); --edge: var(--llm-edge); } .ax-trace-waterfall [data-kind="tool"] { --bg: var(--tool-bg); --edge: var(--tool-edge); } .ax-trace-waterfall [data-failed] { --bg: color-mix(in srgb, var(--x-red) 28%, var(--x-surface)); --edge: var(--x-red); }
.ax-trace-waterfall header { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 6px 14px; } .ax-trace-waterfall header b { font-weight: 600; } .ax-trace-waterfall header > .ax-cut { flex: 1; } .ax-trace-waterfall__sums { display: flex; gap: 12px; margin-right: 4px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-trace-waterfall__body { --cols: minmax(0, 1fr) 52px 54px minmax(0, 49%); position: relative; padding: 0 14px 10px; border-top: 1px solid var(--x-border); }
.ax-trace-waterfall__axis { position: absolute; inset: 0 14px 0 auto; width: calc(49% - 13.7px); direction: ltr; pointer-events: none; } .ax-trace-waterfall__axis > div { position: relative; height: 100%; overflow: hidden; } .ax-trace-waterfall__axis span { position: absolute; top: 0; bottom: 0; border-left: 1px solid var(--x-border); animation: ax-in .3s var(--x-ease); } .ax-trace-waterfall__axis em { position: absolute; left: 5px; top: 5px; font-size: 11px; line-height: 16px; font-style: normal; white-space: nowrap; color: var(--x-faint); } .ax-trace-waterfall__axis [data-late] em { left: auto; right: 5px; } .ax-trace-waterfall__axis i { position: absolute; top: 26px; bottom: 0; width: 1.5px; background: var(--x-blue); opacity: .7; }
.ax-trace-waterfall [role="tree"] { position: relative; padding-top: 26px; } .ax-trace-waterfall li[data-new] { animation: ax-in .35s var(--x-ease); }
.ax-trace-waterfall__row { display: grid; grid-template-columns: var(--cols); align-items: center; height: 30px; margin: 0 -8px; padding: 0 8px; border-radius: 7px; font-size: 12.5px; cursor: default; outline-offset: -2px; } .ax-trace-waterfall__row:is(:hover, [aria-selected="true"]) { background: color-mix(in srgb, var(--x-ink) 4%, transparent); }
.ax-trace-waterfall__name { display: flex; align-items: center; gap: 6px; min-width: 0; padding-right: 8px; } .ax-trace-waterfall__name > svg { flex: none; } .ax-trace-waterfall__name [data-strong] { font-weight: 500; } .ax-trace-waterfall__name button { display: grid; place-items: center; width: 16px; height: 20px; flex: none; margin: 0 -2px 0 -2px; color: var(--x-faint); border-radius: 4px; } .ax-trace-waterfall__name button:hover { color: var(--x-ink); } .ax-trace-waterfall__name button svg { transition: rotate .2s var(--x-ease); } .ax-trace-waterfall__name button[data-shut] svg { rotate: -90deg; } .ax-trace-waterfall__gap { width: 12px; flex: none; } .ax-trace-waterfall__name .ax-tag { flex: none; height: 17px; padding: 0 5px; font-size: 11px; line-height: 17px; } .ax-trace-waterfall__alert { color: var(--x-danger); }
.ax-trace-waterfall__icon { display: grid; place-items: center; min-width: 9px; flex: none; } .ax-trace-waterfall__icon i { width: 9px; height: 9px; border-radius: 3px; background: var(--edge); }
.ax-trace-waterfall__num { font-size: 12px; text-align: right; padding-right: 8px; color: var(--x-muted); white-space: nowrap; } .ax-trace-waterfall__lane { position: relative; height: 100%; min-width: 0; overflow: hidden; direction: ltr; }
.ax-trace-waterfall__bar { position: absolute; top: 8px; height: 14px; border-radius: 4px; background: var(--bg); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--edge) 55%, transparent); transform-origin: 0 50%; } [data-new] > [role="treeitem"] .ax-trace-waterfall__bar { animation: ax-trace-waterfall-grow .45s var(--x-ease); } .ax-trace-waterfall__bar i { position: absolute; top: 4px; height: 6px; border-radius: 2px; background: var(--edge); animation: ax-in .25s var(--x-ease); }
.ax-trace-waterfall__bar[data-busy] { border-radius: 4px 0 0 4px; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--edge) 55%, transparent), 4px 0 10px -1px var(--edge); } .ax-trace-waterfall__bar[data-busy]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 65%, transparent), transparent) 0 / 200% 100%; animation: ax-trace-waterfall-sheen 1.8s linear infinite; }
.ax-trace-waterfall__card { font-size: 12px; line-height: 18px; cursor: auto; } .ax-trace-waterfall__card > div:first-child { display: flex; align-items: center; gap: 8px; margin: -4px -6px 4px 0; } .ax-trace-waterfall__card > div:first-child b { flex: 1; font-size: 13px; font-weight: 600; } .ax-trace-waterfall__card dl { display: grid; grid-template-columns: 70px minmax(0, 1fr); gap: 2px 8px; margin: 0; } .ax-trace-waterfall__card dt { color: var(--x-muted); } .ax-trace-waterfall__card dd { margin: 0; } .ax-trace-waterfall__card p { margin: 0; overflow-wrap: anywhere; } .ax-trace-waterfall__card > p[data-bad] { margin-top: 8px; padding: 7px 9px; border-radius: 7px; color: var(--x-danger); background: color-mix(in srgb, var(--x-red) 9%, transparent); } .ax-trace-waterfall__text { margin-top: 8px; } .ax-trace-waterfall__text p { display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; }
@keyframes ax-trace-waterfall-grow { from { transform: scaleX(0); } }
@keyframes ax-trace-waterfall-sheen { from { background-position: 150% 0; } to { background-position: -50% 0; } }
@container (max-width: 559px) {
  .ax-trace-waterfall__axis i { opacity: .3; }
  .ax-trace-waterfall header { flex-wrap: wrap; } .ax-trace-waterfall__sums { order: 1; flex: 1 0 100%; display: grid; grid-template-columns: repeat(3, 1fr); margin: 0; }
  .ax-trace-waterfall__body { --cols: minmax(0, 1fr) auto auto; } .ax-trace-waterfall__axis { width: calc(100% - 28px); } .ax-trace-waterfall__row { height: 46px; grid-template-rows: 25px 16px; align-content: center; } .ax-trace-waterfall__lane { grid-column: 1 / -1; height: 14px; } .ax-trace-waterfall__bar { top: 1px; height: 11px; } .ax-trace-waterfall__bar i { top: 3px; height: 5px; } .ax-trace-waterfall__num { padding-right: 0; padding-left: 8px; }
}
@container (max-width: 360px) { .ax-trace-waterfall__detail { display: none; } }
@media (prefers-reduced-motion: reduce) { .ax-trace-waterfall__bar[data-busy]::after { display: none; } }
`;
