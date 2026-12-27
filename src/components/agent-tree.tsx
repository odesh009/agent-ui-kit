"use client";
import { branch as route } from "../lib/branch";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Live, Styles, cx, useControllable, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, formatDuration, formatMoney, useNow } from "../lib/agent";
import { Popover } from "./popover";

export type TreeAgent = {
  id: string;
  name: string;
  task: string;
  model?: string;
  avatar?: ReactNode;
  /** Small marks before the task */
  tools?: ReactNode[];
  /** waiting reads "Needs you" */
  status: "queued" | "running" | "waiting" | "done" | "failed" | "stopped";
  /** What a waiting agent needs you to decide */
  ask?: string;
  /** What went wrong for a failed one */
  error?: string;
  /** Its own cost; a card with children shows the whole branch */
  cost?: number;
  started?: number | Date;
  ended?: number | Date;
  children?: TreeAgent[];
};
export type AgentTreeProps = {
  /** The whole tree, rebuilt as the run goes on */
  root: TreeAgent;
  /** Ids of folded branches */
  collapsed?: string[];
  defaultCollapsed?: string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  /** An answer from the window behind "Needs you" or "Failed" */
  onResolve?: (agent: TreeAgent, action: "approve" | "reject" | "retry" | "dismiss") => void;
  /** Makes the cards clickable */
  onSelect?: (agent: TreeAgent) => void;
  /** The clock for running times; without it the tree ticks while an agent runs */
  now?: number;
  formatCost?: (amount: number) => string;
  /** Heading of the bar */
  title?: string;
  /** Extra class on the root */
  className?: string;
};

type Node = { a: TreeAgent; parent: Node | null; kids: Node[]; depth: number; cost: number; live: boolean };
type Spot = { x: number; y: number; w: number };
const H = 106, GAP = 14;
const WORD = { queued: "Queued", running: "Running", waiting: "Needs you", done: "Done", failed: "Failed", stopped: "Stopped" };
const NONE: string[] = [];

export function AgentTree({ root: data, collapsed, defaultCollapsed = NONE, onCollapsedChange, onResolve, onSelect, now: clock, formatCost = formatMoney, title = "Agents", className }: AgentTreeProps) {
  const [folded, setFolded] = useControllable(collapsed, defaultCollapsed, onCollapsedChange);
  const [asked, setAsked] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(stage, 640);
  const { top, all } = useMemo(() => build(data), [data]);
  const own = useNow(clock === undefined && all.some((n) => n.a.status === "running"));
  const now = clock ?? own;

  const { spots, shown, wide, height } = arrange(top, new Set(folded), width);
  const count = (s: TreeAgent["status"]) => all.filter((n) => n.a.status === s).length;
  const totals = [`${all.length} agent${all.length === 1 ? "" : "s"}`, count("running") && `${count("running")} running`, count("waiting") && `${count("waiting")} needs you`, count("failed") && `${count("failed")} failed`].filter(Boolean).join(" · ");
  // Read out when an agent changes, not with every cent
  const [news, setNews] = useState("");
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else setNews(`${totals} · ${formatCost(top.cost)}`); }, [totals]); // eslint-disable-line react-hooks/exhaustive-deps

  // What left fades out from the bottom up while its connector pulls back
  const before = useRef<{ node: Node; spot: Spot; line: string }[]>([]);
  const [ghosts, setGhosts] = useState<{ key: string; node: Node; spot: Spot; line: string; i: number }[]>([]);
  const ids = shown.map((n) => n.a.id).join("\n");
  const run = useRef(0);
  const link = (n: Node) => (n.parent ? connector(spots.get(n.parent.a.id)!, spots.get(n.a.id)!, wide && n.depth === 1) : "");
  useEffect(() => {
    const here = new Set(shown.map((n) => n.a.id)), left = before.current.filter((o) => !here.has(o.node.a.id));
    if (!left.length) { setGhosts(old => old.length ? [] : old); return; }
    const list = left.map((o, i) => ({ ...o, key: `${o.node.a.id}~${++run.current}`, i: left.length - 1 - i }));
    setGhosts(list);
    const timer = setTimeout(() => setGhosts((old) => old.filter((g) => !list.includes(g))), 320 + left.length * 45);
    return () => clearTimeout(timer);
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { before.current = shown.map((node) => ({ node, spot: spots.get(node.a.id)!, line: link(node) })); });
  const known = useRef(new Set<string>());
  // Keep stagger offsets stable across timer ticks and ResizeObserver updates.
  const delays = useRef(new Map<string, number>());
  const fresh = shown.filter((n) => !known.current.has(n.a.id));
  const delay = (n: Node) => delays.current.get(n.a.id) ?? Math.max(0, fresh.indexOf(n));
  useEffect(() => { delays.current = new Map(shown.map(n => [n.a.id, delay(n)])); known.current = new Set(shown.map((n) => n.a.id)); }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps

  const card = (n: Node, spot: Spot, ghost?: number) => {
    const { a } = n, kids = n.kids.length, open = !folded.includes(a.id), from = Number(a.started), until = a.ended === undefined ? now : Number(a.ended);
    const spent = a.started !== undefined && Number.isFinite(from) && (a.ended !== undefined || a.status === "running" || a.status === "waiting") ? formatDuration(Math.max(0, Math.round((until - from) / 1000)) * 1000).replace(".0s", "s").replace("0ms", "0s") : "";
    const act = (a.status === "waiting" && (a.ask || onResolve)) || (a.status === "failed" && (a.error || onResolve));
    const status = <><Glyph status={a.status} />{WORD[a.status]}</>;
    return (
      <div className="ax-agent-tree__card" data-port={kids && open ? wide && !n.depth ? "center" : "side" : undefined} data-status={a.status} data-gone={ghost !== undefined || undefined} data-click={!!onSelect || undefined} inert={ghost !== undefined} style={{ "--x": `${spot.x}px`, "--y": `${spot.y}px`, width: spot.w, "--port": `${Math.min(18, ((spots.get(n.kids[0]?.a.id)?.x ?? spot.x) - spot.x) * .65)}px`, "--i": ghost ?? delay(n) } as CSSProperties}>
        <div className="ax-agent-tree__name">
          {a.avatar ? <span className="ax-agent-tree__avatar" aria-hidden="true">{a.avatar}</span> : <PixelMark id={a.id} size={16} active={a.status === "running"} />}
          <div className="ax-agent-tree__identity">
          {onSelect ? <button type="button" className="ax-cut" onClick={() => onSelect(a)}>{a.name}</button> : <b className="ax-cut" title={a.name}>{a.name}</b>}
          {a.model && <small className="ax-cut ax-muted">{a.model}</small>}

          </div>
          {act ? <button type="button" className="ax-agent-tree__status" aria-expanded={asked === a.id} aria-haspopup="dialog" onClick={(e) => { anchor.current = e.currentTarget; setAsked(asked === a.id ? null : a.id); }}>{status}</button> : <span className="ax-agent-tree__status">{status}</span>}
        </div>
        <div className="ax-agent-tree__task ax-muted">{!!a.tools?.length && <span className="ax-agent-tree__tools" aria-hidden="true">{a.tools.slice(0, 3).map((t, i) => <i key={i}>{t}</i>)}</span>}<span className="ax-cut" title={a.task}>{a.task}</span></div>
        <div className="ax-agent-tree__foot ax-num">
          {kids > 0 && <button type="button" className="ax-agent-tree__fold ax-num" data-open={open || undefined} aria-label={`${open ? "Hide" : "Show"} ${kids} sub-agent${kids === 1 ? "" : "s"} of ${a.name}`} onClick={() => setFolded(open ? [...folded, a.id] : folded.filter((id) => id !== a.id))}>{kids}<Icon name="chevron" size={13} /></button>}
          <span className="ax-muted" suppressHydrationWarning>{n.cost > 0 && <span className={n.live ? "ax-shimmer" : undefined}>{formatCost(n.cost)}</span>}{n.cost > 0 && spent && " · "}{spent}</span>
        </div>
      </div>
    );
  };
  const branch = (n: Node): ReactNode => {
    const open = n.kids.length > 0 && !folded.includes(n.a.id);
    return (
      <div key={n.a.id} role="treeitem" aria-label={`${n.a.name}, ${WORD[n.a.status]}`} aria-expanded={n.kids.length ? open : undefined}>
        {card(n, spots.get(n.a.id)!)}
        {open && <div role="group">{n.kids.map(branch)}</div>}
      </div>
    );
  };
  const who = all.find((n) => n.a.id === asked && (n.a.status === "waiting" || n.a.status === "failed"))?.a;
  const answer = (action: "approve" | "reject" | "retry" | "dismiss") => { setAsked(null); onResolve?.(who!, action); };

  return (
    <div className={cx("ax ax-agent-tree", className)}>
      <Styles id="agent-tree" css={css} /><AgentStyles />
      <div className="ax-agent-tree__bar"><b className="ax-cut">{title}</b><span className="ax-num ax-muted">{totals} · <span className={top.live ? "ax-shimmer" : undefined}>{formatCost(top.cost)}</span></span></div>
      <div ref={stage} className="ax-agent-tree__stage" style={{ height }}>
        <svg width="100%" height={height} aria-hidden="true">
          {shown.map((n) => n.parent && <path key={n.a.id} d={link(n)} pathLength={1} data-off={n.a.status === "queued" || n.a.status === "stopped" || undefined} style={{ d: `path("${link(n)}")`, "--i": delay(n) } as CSSProperties} />)}
          {ghosts.map((g) => g.line && <path key={g.key} d={g.line} pathLength={1} data-gone="" style={{ "--i": g.i } as CSSProperties} />)}
        </svg>
        <div role="tree" aria-label={title}>{branch(top)}</div>
        <div aria-hidden="true">{ghosts.map((g) => <div key={g.key}>{card(g.node, g.spot, g.i)}</div>)}</div>
      </div>
      {who && (
        <Popover key={who.id} open onClose={() => setAsked(null)} anchor={anchor} width={250} title={`${who.name} ${who.status === "waiting" ? "needs you" : "failed"}`} description={(who.status === "waiting" ? who.ask : who.error) || who.task}>
          {onResolve && <div className="ax-agent-tree__answers">{who.status === "waiting" ? <><AxButton tone="primary" onClick={() => answer("approve")}>Approve</AxButton><AxButton tone="secondary" onClick={() => answer("reject")}>Reject</AxButton></> : <><AxButton tone="primary" onClick={() => answer("retry")}>Retry</AxButton><AxButton tone="secondary" onClick={() => answer("dismiss")}>Dismiss</AxButton></>}</div>}
        </Popover>
      )}
      <Live>{news}</Live>
    </div>
  );
}

function Glyph({ status }: { status: TreeAgent["status"] }) {
  if (status === "running") return <i className="ax-agent-tree__spin" />;
  const d = { queued: "M7 12h.01M12 12h.01M17 12h.01", waiting: "M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 7.500V12l3 2", done: "M5 12.500l4.500 4.500L19 7.500", failed: "M12 4l9 16H3zM12 10v4M12 17v.01", stopped: "M8 8h8v8H8z" }[status];
  return <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

function build(data: TreeAgent) {
  const seen = new Set<string>(), all: Node[] = [];
  const walk = (a: TreeAgent, parent: Node | null, depth: number): Node | null => {
    if (seen.has(a.id)) return null;
    seen.add(a.id);
    const node: Node = { a, parent, kids: [], depth, cost: Number.isFinite(a.cost) ? a.cost! : 0, live: a.status === "running" };
    all.push(node);
    node.kids = (a.children ?? []).flatMap((c) => walk(c, node, depth + 1) ?? []);
    for (const k of node.kids) { node.cost += k.cost; node.live ||= k.live; }
    return node;
  };
  return { top: walk(data, null, 0)!, all };
}

/** Wide: the first level side by side, deeper ones below their parent. Narrow: one indented list */
function arrange(top: Node, folded: Set<string>, width: number) {
  const spots = new Map<string, Spot>(), shown: Node[] = [];
  const kids = (n: Node) => (folded.has(n.a.id) ? [] : n.kids);
  const deep = (n: Node): number => Math.max(0, ...kids(n).map((k) => 1 + deep(k)));
  const first = kids(top), cols = first.length, below = Math.max(0, ...first.map(deep));
  const each = (width - (cols - 1) * 16) / Math.max(1, cols), wide = width >= 560 && cols > 0 && each - below * 28 >= 160;
  const indent = wide ? 28 : Math.min(28, (width * 0.3) / Math.max(1, deep(top)));
  const w = Math.floor(wide ? Math.min(206, each - below * indent) : Math.min(340, width - deep(top) * indent));
  const hang = (n: Node, x: number, y: number): number => {
    shown.push(n);
    spots.set(n.a.id, { x, y, w });
    return kids(n).reduce((at, k) => hang(k, x + indent, at), y + H + GAP);
  };
  if (!wide) return { spots, shown, wide, height: hang(top, 0, 0) - GAP };
  const slot = w + below * indent, gap = cols > 1 ? Math.min(40, (width - cols * slot) / (cols - 1)) : 0, all = cols * slot + (cols - 1) * gap, left = (width - all) / 2;
  shown.push(top);
  spots.set(top.a.id, { x: (width - slot) / 2, y: 0, w });
  const ends = first.map((n, i) => hang(n, left + i * (slot + gap), H + 40));
  return { spots, shown, wide, height: Math.max(...ends) - GAP };
}
function connector(p: Spot, s: Spot, wide: boolean) {
  if (wide) {
    const x1 = p.x + p.w / 2, x2 = s.x + s.w / 2;
    return route(x1, p.y + H, x2, s.y, 6);
  }
  const x = p.x + Math.min(18, (s.x - p.x) * .65), y = s.y + 18, r = Math.min(6, s.x - x);
  return `M${x} ${p.y + H}V${y-r}Q${x} ${y} ${x+r} ${y}H${s.x}`;
}

const css = /* css */ `
.ax-agent-tree { width: 100%; --link: color-mix(in srgb, var(--x-blue) 55%, var(--x-surface)); }
.ax-agent-tree__bar { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 12px; margin-bottom: 12px; }
.ax-agent-tree__bar b, .ax-agent-tree__name :is(b, button:first-of-type) { font-weight: 600; }
.ax-agent-tree__bar > span { font-size: 12px; }
.ax-agent-tree__stage { position: relative; transition: height .42s var(--x-ease); }
.ax-agent-tree__stage > svg { position: absolute; inset: 0; overflow: visible; }
.ax-agent-tree__stage > svg path { fill: none; stroke: var(--link); stroke-width: 1.5; stroke-dasharray: 1 2; animation: ax-agent-tree-draw .45s calc(var(--i) * 70ms) var(--x-ease) backwards; transition: d .42s var(--x-ease); }
.ax-agent-tree__stage > svg path[data-off] { stroke: var(--x-border2); }
.ax-agent-tree__stage > svg path[data-gone] { animation: ax-agent-tree-draw .28s calc(var(--i) * 45ms) ease-in reverse both; }
.ax-agent-tree__card { position: absolute; top: 0; left: 0; display: flex; flex-direction: column; justify-content: space-between; height: ${H}px; padding: 8px 10px; border-radius: 10px; background: var(--x-surface); box-shadow: var(--x-shadow); transform: translate(var(--x), var(--y)); transition: transform .42s var(--x-ease), width .42s var(--x-ease); animation: ax-agent-tree-in .4s calc(var(--i) * 70ms + .18s) var(--x-ease) backwards; }
.ax-agent-tree__card[data-gone] { animation: ax-agent-tree-out .26s calc(var(--i) * 45ms) ease-in both; }
.ax-agent-tree__card[data-click]:hover { background: color-mix(in srgb, var(--x-ink) 2.5%, var(--x-surface)); }
.ax-agent-tree__card:is([data-status="queued"], [data-status="stopped"]) > :not(:last-child) { opacity: .6; }
.ax-agent-tree__name { display: flex; align-items: center; gap: 6px; min-width: 0; line-height: 18px; }
.ax-agent-tree__card[data-click] .ax-agent-tree__identity > button::after { content: ""; position: absolute; inset: 0; border-radius: 10px; }
.ax-agent-tree__card[data-click] .ax-agent-tree__identity > button:focus-visible { outline: 0; }
.ax-agent-tree__card[data-click] .ax-agent-tree__identity > button:focus-visible::after { outline: 2px solid var(--x-focus); }
.ax-agent-tree__name small { font-size: 11.5px; flex: 0 1000 auto; }
.ax-agent-tree__avatar { display: grid; width: 16px; height: 16px; flex: none; place-items: center; overflow: hidden; border-radius: 4px; }
.ax-agent-tree__avatar > * { max-width: 100%; max-height: 100%; }
.ax-agent-tree__foot .ax-agent-tree__fold { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 1px; flex: none; min-width: 20px; height: 20px; padding: 0 3px; margin-right: -4px; border-radius: 5px; color: var(--x-muted); font-size: 11.5px; font-weight: 500; }
.ax-agent-tree__fold:hover { background: var(--x-subtle); color: var(--x-ink); }
.ax-agent-tree__fold svg { transition: transform .25s var(--x-ease); transform: rotate(-90deg); }
.ax-agent-tree__fold[data-open] svg { transform: none; }
.ax-agent-tree__task { display: flex; align-items: center; gap: 6px; font-size: 12px; line-height: 17px; }
.ax-agent-tree__tools { display: flex; flex: none; }
.ax-agent-tree__tools i { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 5px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); overflow: hidden; }
.ax-agent-tree__tools i + i { margin-inline-start: -4px; }
.ax-agent-tree__tools i > * { max-width: 13px; max-height: 13px; }
.ax-agent-tree__foot { display: flex; align-items: center; flex-direction: row-reverse; justify-content: space-between; gap: 8px; font-size: 11.5px; line-height: 17px; white-space: nowrap; }
.ax-agent-tree__status { display: inline-flex; align-items: center; gap: 4px; color: var(--x-muted); font-weight: 500; }
button.ax-agent-tree__status { position: relative; z-index: 1; padding: 0 6px; margin: 0 -2px 0 -4px; border-radius: 5px; color: color-mix(in srgb, var(--x-amber) 72%, var(--x-ink)); background: color-mix(in srgb, var(--x-amber) 14%, transparent); }
[data-status="failed"] .ax-agent-tree__status { color: var(--x-danger); }
[data-status="failed"] button.ax-agent-tree__status { background: color-mix(in srgb, var(--x-red) 12%, transparent); }
[data-status="done"] .ax-agent-tree__status svg { color: var(--x-green); }
[data-status="waiting"] .ax-agent-tree__status { color: color-mix(in srgb, var(--x-amber) 72%, var(--x-ink)); }
.ax-agent-tree__spin { width: 11px; height: 11px; border-radius: 50%; border: 1.75px solid color-mix(in srgb, var(--x-blue) 22%, transparent); border-top-color: var(--x-blue); animation: ax-spin .9s linear infinite; }
.ax-agent-tree__answers { display: flex; gap: 6px; }
.ax-agent-tree__identity { display: grid; min-width: 0; line-height: 15px; font-size: 13px; }
.ax-agent-tree__identity button { text-align: left; }
.ax-agent-tree__name .ax-agent-tree__status { flex: none; align-self: flex-start; font-size: 11px; line-height: 16px; padding: 0 4px; border-radius: 4px; margin: 0 0 0 auto; }
.ax-agent-tree__card[data-status="running"] .ax-agent-tree__status { color: var(--x-blue); background: color-mix(in srgb, var(--x-blue) 10%, transparent); }
.ax-agent-tree__card[data-status="done"] .ax-agent-tree__status { color: var(--x-green); background: color-mix(in srgb, var(--x-green) 10%, transparent); }
.ax-agent-tree__task { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; height: 32px; line-height: 16px; }
.ax-agent-tree__task .ax-cut { display: inline; white-space: normal; overflow-wrap: anywhere; }
.ax-agent-tree__task .ax-agent-tree__tools { display: inline-flex; vertical-align: middle; margin-right: 6px; }
.ax-agent-tree__foot > span { margin-right: auto; }
.ax-agent-tree__card[data-port]::before { content: ""; position: absolute; bottom: -3px; left: var(--port); transform: translateX(-50%); width: 6px; height: 6px; border-radius: 50%; background: var(--x-surface); border: 1.5px solid var(--link); }
.ax-agent-tree__card[data-port="center"]::before { left: 50%; }
@keyframes ax-agent-tree-draw { from { stroke-dashoffset: 1; opacity: 0; } 10% { opacity: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-tree-in { from { opacity: 0; transform: translate(var(--x), calc(var(--y) + 8px)); } }
@keyframes ax-agent-tree-out { to { opacity: 0; transform: translate(var(--x), calc(var(--y) - 6px)); } }
@media (pointer: coarse) { .ax-agent-tree__fold::after, button.ax-agent-tree__status::after { content: ""; position: absolute; inset: -10px; } }
`;
