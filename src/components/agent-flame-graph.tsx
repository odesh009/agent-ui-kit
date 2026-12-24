"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AgentStyles, PixelMark, clamp, formatCompact, formatDuration, formatMoney, toneColor, useNow } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useControllable, useWidth } from "../lib/core";
import { SegmentedControl } from "./segmented-control";

export type FlameNode = {
  id: string;
  name: string;
  kind: "agent" | "llm" | "tool";
  /** Ms from the start of the run */
  start: number;
  /** Leave it out while it runs */
  end?: number;
  /** Running without an end, otherwise done, when left out */
  status?: "running" | "done" | "failed";
  /** Its own; what its children spent is added on top */
  tokens?: number;
  cost?: number;
  model?: string;
  tool?: string;
  detail?: string;
  error?: string;
  /** A 12px logo of the model maker or the tool */
  icon?: ReactNode;
  color?: string;
  children?: FlameNode[];
};
export type FlameMetric = "time" | "tokens" | "cost";
export type AgentFlameGraphProps = {
  /** The run */
  root: FlameNode;
  /** The clock, in ms from the start */
  now?: number;
  /** When the run started, in epoch ms, for a clock of its own */
  startedAt?: number;
  /** What sizes the blocks */
  metric?: FlameMetric;
  defaultMetric?: FlameMetric;
  onMetricChange?: (metric: FlameMetric) => void;
  /** The block that fills the width; null for the whole run */
  zoomId?: string | null;
  defaultZoomId?: string | null;
  onZoomChange?: (id: string | null) => void;
  /** Matches names, models, tools and details */
  query?: string;
  defaultQuery?: string;
  onQueryChange?: (query: string) => void;
  /** Offers Retry on failed blocks */
  onRetry?: (block: FlameNode) => void;
  title?: string;
  /** The first crumb */
  rootLabel?: string;
  formatCost?: (amount: number) => string;
  className?: string;
};

type Block = { node: FlameNode; parent?: Block; depth: number; from: number; to: number; time: number; tokens: number; cost: number; status: "running" | "done" | "failed"; kids: Block[] };
const ROW = 26, ROWS = 10, CARD = 264;
const num = (n?: number) => (Number.isFinite(n) && n! > 0 ? n! : 0);
const KIND = { agent: "Agent", llm: "Model call", tool: "Tool call" };
const STATUS = { running: "Running", done: "Done", failed: "Failed" };

/** Every block's place on the axis of the metric: time as it happened, tokens and cost packed from the left */
function build(root: FlameNode, metric: FlameMetric, now: number | undefined) {
  const seen = new Set<string>(), all: Block[] = [];
  const latest = (n: FlameNode): number => Math.max(num(n.start), num(n.end), ...(n.children ?? []).map(latest));
  const clock = now ?? latest(root);
  const make = (node: FlameNode, parent?: Block): Block => {
    seen.add(node.id);
    const status = node.status ?? (node.end === undefined ? "running" : "done"), start = num(node.start);
    const b: Block = { node, parent, depth: parent ? parent.depth + 1 : 0, from: start, to: Math.max(start, node.end ?? clock), time: 0, tokens: num(node.tokens), cost: num(node.cost), status, kids: [] };
    all.push(b);
    b.time = b.to - b.from;
    b.kids = (node.children ?? []).filter((c) => !seen.has(c.id)).map((c) => make(c, b));
    b.kids.forEach((k) => { b.tokens += k.tokens; b.cost += k.cost; });
    return b;
  };
  const top = make(root);
  if (metric !== "time") {
    const pack = (b: Block, at: number) => { b.from = at; b.to = at + b[metric]; let x = at; b.kids.forEach((k) => { pack(k, x); x += k[metric]; }); };
    pack(top, 0);
  }
  return { top, all };
}
function ticks(span: number, count: number, time: boolean) {
  if (!(span > 0)) return [];
  const raw = span / count, base = 10 ** Math.floor(Math.log10(raw));
  const step = time && raw > 1000 ? [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21600, 86400].map((s) => s * 1000).find((s) => s >= raw) ?? Math.ceil(raw / 864e5) * 864e5 : [1, 2, 5, 10].map((m) => m * base).find((s) => s >= raw)!;
  return Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => i * step).filter((t) => t < span * 0.96);
}

export function AgentFlameGraph({ root, now, startedAt, metric: metricProp, defaultMetric = "time", onMetricChange, zoomId, defaultZoomId = null, onZoomChange, query: queryProp, defaultQuery = "", onQueryChange, onRetry, title = "Agent run", rootLabel = "Run", formatCost = (n) => formatMoney(n), className }: AgentFlameGraphProps) {
  const graph = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const width = useWidth(box);
  const [metric, setMetric] = useControllable(metricProp, defaultMetric, onMetricChange);
  const [zoom, setZoom] = useControllable<string | null>(zoomId, defaultZoomId, onZoomChange);
  const [query, setQuery] = useControllable(queryProp, defaultQuery, onQueryChange);
  const [finding, setFinding] = useState(!!defaultQuery);
  const [stop, setStop] = useState(root.id);
  const [card, setCard] = useState<{ id: string; stay?: boolean } | null>(null);
  const live = build(root, "time", 0).all.some((b) => b.status === "running" && b.node.end === undefined);
  const own = useNow(startedAt !== undefined && now === undefined && live);
  const { top, all } = build(root, metric, now ?? (startedAt !== undefined ? Math.max(0, own - startedAt) : undefined));
  const zoomed = all.find((b) => b.node.id === zoom) ?? top;
  const span = Math.max(zoomed.to - zoomed.from, 1e-9);
  const inside = (b: Block): boolean => b === zoomed || (!!b.parent && inside(b.parent));
  const above = (b: Block): boolean => { for (let p = zoomed.parent; p; p = p.parent) if (p === b) return true; return false; };
  const depth = Math.max(...all.filter(inside).map((b) => b.depth), 0) + 1;
  const value = (n: number, m = metric) => (m === "time" ? formatDuration(n) : m === "tokens" ? formatCompact(n) : formatCost(n));

  const q = query.trim().toLowerCase();
  const hit = (b: Block) => !!q && (b.node.kind === "agent" ? [b.node.name] : [b.node.name, b.node.model, b.node.tool, b.node.detail]).some((t) => t?.toLowerCase().includes(q));
  const hits = new Set(all.filter(hit)), outer = [...hits].filter((b) => { for (let p = b.parent; p; p = p.parent) if (hits.has(p)) return false; return true; });
  // Calls that ran at the same time count once
  let reach = -Infinity, covered = 0;
  outer.sort((a, b) => a.from - b.from).forEach((b) => { covered += Math.max(0, b.to - Math.max(reach, b.from)); reach = Math.max(reach, b.to); });
  const share = (n: number) => { const p = (n / Math.max(top.to - top.from, 1e-9)) * 100; return p > 0 && p < 1 ? "<1%" : `${Math.round(Math.min(100, p))}%`; };
  const found = q ? (hits.size ? `${hits.size} ${hits.size === 1 ? "match" : "matches"}, ${share(covered)} of the ${metric}` : "No matches") : "";

  const goTo = (b: Block | undefined) => { if (!b) return; setStop(b.node.id); graph.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(b.node.id)}"]`)?.focus(); };
  const zoomTo = (b: Block) => setZoom(b === top || b === zoomed ? (b === top ? null : b.parent && b.parent !== top ? b.parent.node.id : null) : b.node.id);
  const out = () => { if (zoomed !== top) setZoom(zoomed.parent && zoomed.parent !== top ? zoomed.parent.node.id : null); };
  const keys = (e: KeyboardEvent, b: Block) => {
    const row = all.filter((x) => x.depth === b.depth && inside(x)).sort((x, y) => x.from - y.from), i = row.indexOf(b);
    const to = { ArrowRight: row[i + 1], ArrowLeft: row[i - 1], ArrowUp: b.parent && (inside(b.parent) || above(b.parent)) ? b.parent : undefined, ArrowDown: b.kids[0], Home: zoomed }[e.key];
    if (/^(Arrow|Home)/.test(e.key)) { e.preventDefault(); goTo(to); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zoomTo(b); }
    else if (e.key.toLowerCase() === "r" && !e.metaKey && !e.ctrlKey && b.status === "failed" && onRetry) { e.preventDefault(); onRetry(b.node); }
    else if (e.key === "Tab" && !e.shiftKey && b.status === "failed" && onRetry) { const retry = box.current?.querySelector<HTMLElement>("[data-retry]"); if (retry) { e.preventDefault(); retry.focus(); } }
  };
  useEffect(() => {
    if (!card?.stay) return;
    const close = (e: globalThis.PointerEvent) => { if (!box.current?.contains(e.target as Node)) setCard(null); };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [card]);
  useEffect(() => { if (graph.current) graph.current.scrollTop = Math.max(0, (zoomed.depth - 3) * ROW); }, [zoomed.depth]);

  const crumbs: Block[] = [];
  for (let b: Block | undefined = zoomed; b; b = b.parent) crumbs.unshift(b);
  const shown = all.find((b) => b.node.id === card?.id);
  const at = (b: Block) => { const l = clamp(((b.from - zoomed.from) / span) * 100, 0, 100), r = clamp(((b.to - zoomed.from) / span) * 100, 0, 100); return above(b) ? { l: 0, w: 100 } : { l, w: r - l }; };
  const label = (b: Block) => [b.node.name, KIND[b.node.kind], STATUS[b.status], formatDuration(b.time), b.tokens > 0 && `${formatCompact(b.tokens)} tokens`, b.cost > 0 && formatCost(b.cost)].filter(Boolean).join(", ");
  const color = (b: Block) => b.node.color ? toneColor(b.node.color) : b.status === "failed" ? "var(--x-red)" : b.node.kind === "llm" ? "color-mix(in srgb, var(--x-purple) 70%, var(--x-blue))" : b.node.kind === "tool" ? "var(--aui-teal, #14a3a3)" : "var(--x-faint)";

  return (
    <div className={cx("ax ax-card ax-agent-flame-graph", className)} data-finding={finding || undefined} onKeyDown={(e) => { if ((e.key === "Escape" || e.key === "Backspace") && !(e.target as HTMLElement).closest("input,[data-retry]")) { e.preventDefault(); if (zoomed !== top) out(); else setCard(null); } }}>
      <Styles id="agent-flame-graph" css={css} /><AgentStyles />
      <div className="ax-agent-flame-graph__head">
        <b className="ax-cut" title={title}>{title}</b>
        <span className="ax-num ax-muted ax-agent-flame-graph__total">{value(top.to - top.from)}</span>
        <AxButton square className="ax-agent-flame-graph__find" aria-label="Search" aria-expanded={finding} onClick={() => { setFinding(!finding); if (!finding) requestAnimationFrame(() => field.current?.focus()); else setQuery(""); }}><Icon name="search" size={14} /></AxButton>
        <label className="ax-agent-flame-graph__search"><Icon name="search" size={13} /><input ref={field} type="search" aria-label="Search calls" placeholder="Search calls" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape" && query) { e.stopPropagation(); setQuery(""); } }} /></label>
        <SegmentedControl size="sm" variant="tray" aria-label="Size by" className="ax-agent-flame-graph__metric" value={metric} onChange={setMetric} options={[{ value: "time", label: "Time" }, { value: "tokens", label: "Tokens" }, { value: "cost", label: "Cost" }]} />
      </div>
      <div className="ax-agent-flame-graph__sub">
        <nav aria-label="Zoom"><ol>{crumbs.map((b, i) => <li key={b.node.id} data-mid={(i > 0 && i < crumbs.length - 1) || undefined}>{i > 0 && <Icon name="right" size={11} />}{i === crumbs.length - 1 && i > 1 && <span className="ax-agent-flame-graph__dots">… <Icon name="right" size={11} /></span>}<button type="button" aria-current={b === zoomed ? "true" : undefined} onClick={() => setZoom(b === top ? null : b.node.id)}>{b.node.icon && <span className="ax-agent-flame-graph__icon">{b.node.icon}</span>}<span className="ax-cut">{i ? b.node.name : rootLabel}</span></button></li>)}</ol></nav>
        <span className="ax-num" aria-hidden="true">{found}</span><Live>{found}</Live>
      </div>
      <div ref={box} className="ax-agent-flame-graph__box" onPointerLeave={() => !card?.stay && !graph.current?.querySelector(":focus-visible") && setCard(null)}>
        <div className="ax-agent-flame-graph__axis" aria-hidden="true">{ticks(span, Math.max(2, Math.floor(width / 90)), metric === "time").map((t) => <span key={t} className="ax-num" style={{ left: `${(t / span) * 100}%` }}>{t ? value(t) : "0"}</span>)}</div>
        <div ref={graph} role="tree" aria-label={title} className="ax-agent-flame-graph__graph" style={{ height: ROWS * ROW }}>
          <div style={{ height: depth * ROW }} role="none">
            {all.map((b) => {
              const { l, w } = at(b), px = (w / 100) * width, on = inside(b), up = above(b), visible = (on || up) && (w > 0 || b === zoomed);
              return (
                <div key={b.node.id} role="treeitem" aria-level={b.depth + 1} aria-label={label(b)} aria-expanded={b.kids.length ? true : undefined} aria-selected={b === zoomed} data-id={b.node.id} tabIndex={visible && b.node.id === (all.some((x) => x.node.id === stop && (inside(x) || above(x))) ? stop : zoomed.node.id) ? 0 : -1} aria-hidden={!visible || undefined}
                  className="ax-agent-flame-graph__block" data-kind={b.node.kind} data-status={b.status} data-up={up || undefined} data-off={!visible || undefined} data-miss={(q && !hits.has(b)) || undefined} data-hit={hits.has(b) || undefined}
                  style={{ left: `${l}%`, width: `${w}%`, top: b.depth * ROW, "--c": color(b), "--d": `${b.depth * 45}ms` } as CSSProperties}
                  onFocus={(e) => { setStop(b.node.id); if (e.currentTarget.matches(":focus-visible")) setCard({ id: b.node.id }); }} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node) && !card?.stay) setCard(null); }} onKeyDown={(e) => keys(e, b)}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setCard({ id: b.node.id })} onPointerUp={(e) => { if (e.pointerType !== "mouse") setCard({ id: b.node.id, stay: true }); }} onClick={() => zoomTo(b)}>
                  {px >= 40 && <>{b.node.kind === "agent" && !b.node.icon ? <PixelMark id={b.node.id} size={12} active={b.status === "running"} /> : b.node.icon && <span className="ax-agent-flame-graph__icon">{b.node.icon}</span>}<span className="ax-cut">{b.status === "failed" && "✕ "}{b.node.name}</span>{px >= 150 && <em className="ax-num">{value(metric === "time" ? b.time : b[metric])}</em>}</>}
                </div>
              );
            })}
          </div>
        </div>
        {shown && (
          <div key={shown.node.id} className="ax-agent-flame-graph__card" role="group" aria-label={`Details of ${shown.node.name}`} style={{ left: clamp((at(shown).l / 100) * width, 0, Math.max(0, width - Math.min(CARD, width))), top: 24 + (shown.depth + 1) * ROW - (graph.current?.scrollTop ?? 0) + 5 }}>
            <div className="ax-agent-flame-graph__name">{shown.node.icon && <span className="ax-agent-flame-graph__icon">{shown.node.icon}</span>}<b>{shown.node.name}</b><span data-status={shown.status}>{STATUS[shown.status]}</span></div>
            {shown.node.detail && <p>{shown.node.detail}</p>}
            {shown.node.error && <p className="ax-agent-flame-graph__error">{shown.node.error}</p>}
            <dl className="ax-num">{([["Kind", KIND[shown.node.kind]], [shown.node.tool ? "Tool" : "Model", shown.node.tool ?? shown.node.model], ["Time", formatDuration(shown.time)], ["Tokens", shown.tokens > 0 && formatCompact(shown.tokens)], ["Cost", shown.cost > 0 && formatCost(shown.cost)], ["Share", share(metric === "time" ? shown.time : shown[metric])]] as const).map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {shown.status === "failed" && onRetry && <AxButton tone="secondary" data-retry onClick={() => onRetry(shown.node)} onKeyDown={(e) => { if (e.key === "Escape" || (e.key === "Tab" && e.shiftKey)) { e.preventDefault(); goTo(shown); } }}><Icon name="refresh" size={13} />Retry</AxButton>}
          </div>
        )}
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-agent-flame-graph { width: 100%; container-type: inline-size; padding-bottom: 12px; }
.ax-agent-flame-graph__head { display: flex; align-items: center; gap: 10px; padding: 9px 12px 6px 14px; flex-wrap: wrap; }
.ax-agent-flame-graph__head b { font-weight: 600; }
.ax-agent-flame-graph__total { flex: 1; font-size: 12px; }
.ax-agent-flame-graph .ax-agent-flame-graph__find { display: none; }
.ax-agent-flame-graph__search { display: flex; align-items: center; gap: 6px; width: 150px; height: 28px; padding: 0 8px; border-radius: var(--x-r); color: var(--x-muted); box-shadow: 0 0 0 1px var(--x-border); transition: box-shadow .15s; }
.ax-agent-flame-graph__search:focus-within { box-shadow: 0 0 0 1px var(--x-muted); }
.ax-agent-flame-graph__search input { flex: 1; color: var(--x-ink); font-size: 12px; }
.ax-agent-flame-graph__search input::-webkit-search-cancel-button { display: none; }
.ax-agent-flame-graph__sub { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 26px; padding: 0 14px 0 10px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-flame-graph__sub nav { min-width: 0; }
.ax-agent-flame-graph__sub ol { display: flex; min-width: 0; }
.ax-agent-flame-graph__sub li { display: flex; align-items: center; min-width: 0; animation: ax-in .3s var(--x-ease); }
.ax-agent-flame-graph__sub li > svg { flex: none; }
.ax-agent-flame-graph__sub button { display: flex; align-items: center; gap: 5px; min-width: 0; padding: 2px 4px; border-radius: 4px; }
.ax-agent-flame-graph__sub button:is(:hover, [aria-current]) { color: var(--x-ink); }
.ax-agent-flame-graph__dots { display: none; }
.ax-agent-flame-graph__icon { display: grid; place-items: center; width: 12px; height: 12px; flex: none; }
.ax-agent-flame-graph__box { position: relative; margin: 0 14px; }
.ax-agent-flame-graph__axis { position: relative; height: 24px; overflow: hidden; }
.ax-agent-flame-graph__axis span { position: absolute; top: 4px; padding-left: 4px; font-size: 11px; line-height: 14px; color: var(--x-faint); border-left: 1px solid var(--x-border2); white-space: nowrap; transition: left .4s var(--x-ease); }
.ax-agent-flame-graph__graph { overflow: hidden auto; overscroll-behavior: contain; }
.ax-agent-flame-graph__graph > div { position: relative; }
.ax-agent-flame-graph__block { position: absolute; display: flex; align-items: center; gap: 5px; min-width: 2px; height: ${ROW - 2}px; border-radius: 4px; border-right: 1px solid transparent; background-clip: padding-box !important; font-size: 12px; overflow: hidden; cursor: pointer; white-space: nowrap; color: color-mix(in srgb, var(--c) 45%, var(--x-ink)); background: color-mix(in srgb, var(--c) 22%, var(--x-surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 30%, transparent); transition: left .42s var(--x-ease), width .42s var(--x-ease), opacity .25s; animation: ax-agent-flame-graph-in .35s var(--x-ease) var(--d) backwards; }
.ax-agent-flame-graph__block > :first-child { margin-left: 6px; }
.ax-agent-flame-graph__block > .ax-cut { flex: 1; }
.ax-agent-flame-graph__block[data-kind="agent"]:not([data-status="failed"]) { color: var(--x-ink); background: color-mix(in srgb, var(--c) 14%, var(--x-surface)); }
.ax-agent-flame-graph__block:hover { background: color-mix(in srgb, var(--c) 34%, var(--x-surface)); }
.ax-agent-flame-graph .ax-agent-flame-graph__block:focus-visible { outline-offset: -2px; z-index: 2; }
.ax-agent-flame-graph__block em { margin-right: 5px; padding: 0 5px; border-radius: 9px; font-style: normal; font-size: 11px; line-height: 16px; background: color-mix(in srgb, var(--x-surface) 65%, transparent); }
.ax-agent-flame-graph__block[data-up] { opacity: .55; }
.ax-agent-flame-graph__block[data-miss] { opacity: .25; }
.ax-agent-flame-graph__block[data-hit] { box-shadow: inset 0 0 0 1.5px var(--c); }
.ax-agent-flame-graph__block[data-off] { opacity: 0; pointer-events: none; }
.ax-agent-flame-graph__block[data-status="running"]::before { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 35%, color-mix(in srgb, var(--c) 26%, transparent) 50%, transparent 65%) 0 0 / 300% 100%; animation: ax-agent-flame-graph-sweep 2.2s linear infinite; pointer-events: none; }
.ax-agent-flame-graph__block[data-status="running"]::after { content: ""; position: absolute; right: 0; top: 3px; bottom: 3px; width: 2px; border-radius: 2px; background: var(--c); animation: ax-agent-flame-graph-breathe 1.2s ease-in-out infinite alternate; }
.ax-agent-flame-graph__card { position: absolute; z-index: 5; width: min(${CARD}px, 100%); padding: 10px 12px; border-radius: var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; line-height: 18px; animation: ax-pop .18s var(--x-ease); }
.ax-agent-flame-graph__name { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.ax-agent-flame-graph__name b { flex: 1; min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.ax-agent-flame-graph__name > span:last-child { font-size: 12px; color: var(--x-muted); }
.ax-agent-flame-graph__name > span[data-status="failed"], .ax-agent-flame-graph .ax-agent-flame-graph__error { color: var(--x-danger); }
.ax-agent-flame-graph__card p { margin-top: 3px; color: var(--x-muted); overflow-wrap: anywhere; }
.ax-agent-flame-graph__card dl { display: grid; grid-template-columns: 1fr 1fr; gap: 1px 16px; margin-top: 7px; }
.ax-agent-flame-graph__card dl > div { display: flex; justify-content: space-between; gap: 6px; min-width: 0; }
.ax-agent-flame-graph__card dt { color: var(--x-muted); }
.ax-agent-flame-graph__card dd { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ax-agent-flame-graph .ax-agent-flame-graph__card .ax-btn { margin-top: 8px; height: 26px; }
@keyframes ax-agent-flame-graph-in { from { opacity: 0; transform: translateY(-6px); } }
@keyframes ax-agent-flame-graph-sweep { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes ax-agent-flame-graph-breathe { from { opacity: .25; } }
@container (max-width: 559px) {
  .ax-agent-flame-graph .ax-agent-flame-graph__find { display: inline-flex; }
  .ax-agent-flame-graph__search { display: none; width: 100%; order: 3; }
  [data-finding] > .ax-agent-flame-graph__head .ax-agent-flame-graph__search { display: flex; }
  .ax-agent-flame-graph__head > :last-child { order: 4; width: 100%; }
  .ax-agent-flame-graph__sub li[data-mid] { display: none; }
  .ax-agent-flame-graph__dots { display: inline-flex; align-items: center; }
}
`;
