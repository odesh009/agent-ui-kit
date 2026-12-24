"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, clamp, formatDuration, formatMoney, useNow } from "../lib/agent";
import { AxButton, Icon, Styles, cx, useInView, useReducedMotion, useWidth } from "../lib/core";

export type GraphNode = {
  id: string;
  name: string;
  kind: "agent" | "tool" | "user";
  /** A shorter label for narrow containers */
  short?: string;
  /** The initials when left out, a person for the user */
  icon?: ReactNode;
  /** The model, or what a tool is */
  detail?: string;
  status?: "idle" | "working" | "waiting" | "error" | "done";
  /** What it does right now, in its card */
  doing?: string;
  cost?: number;
  /** The agent in the middle; the first one when none is marked */
  lead?: boolean;
};
export type GraphCall = {
  id: string;
  from: string;
  to: string;
  /** Epoch ms */
  at: number;
  /** The answer travels back when it turns ok or error */
  status?: "pending" | "ok" | "error";
  label?: string;
  ms?: number;
};
export type AgentGraphProps = {
  /** Every agent, tool and user; ids keep nodes in place */
  nodes: GraphNode[];
  /** Recent calls, newest last; they also create the links they need */
  calls?: GraphCall[];
  /** Links that are always there */
  edges?: [string, string][];
  /** The clock for calls per minute, in epoch ms */
  now?: number;
  /** How far back calls make a link count as busy, in ms */
  heatWindow?: number;
  /** A node was clicked; null when its card closes */
  onSelect?: (node: GraphNode | null) => void;
  /** Height of the graph in px; follows the width when left out */
  height?: number;
  formatCost?: (amount: number) => string;
  title?: string;
  className?: string;
};

type Point = { x: number; y: number };
type Pulse = { key: string; a: string; b: string; tone: string; back: boolean };
const STATUS = { idle: "Idle", working: "Working", waiting: "Needs you", error: "Failed", done: "Done" };
const KIND = { agent: "agent", tool: "tool", user: "user" };
const TRIP = 800;
const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const pair = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);

/** The lead in the middle, agents on the inner orbit, the rest outside, each turned towards the agents it talks to */
function layout(nodes: GraphNode[], links: [string, string][], w: number, h: number, small: boolean): Map<string, Point> {
  const at = new Map<string, Point>(), agents = nodes.filter((n) => n.kind === "agent"), lead = agents.find((n) => n.lead) ?? agents[0];
  const inner = agents.filter((n) => n !== lead), outer = nodes.filter((n) => n.kind !== "agent"), c = { x: w / 2, y: h / 2 - 8 };
  const side = small ? 38 : 60, rx = w / 2 - side, ry = h / 2 - (small ? 48 : 52), k = outer.length ? (small ? 0.6 : 0.54) : 0.78;
  // Turned so that nobody sits right above or below the lead, where its label is; the tall layout has room there
  const start = small ? Math.PI / 2 : [0, 0.25, 0.5, 0.75].map((f) => (f * 2 * Math.PI) / Math.max(1, inner.length)).reduce((best, o) => { const free = (x: number) => Math.min(...inner.map((_, i) => Math.abs(Math.cos(x + (i * 2 * Math.PI) / inner.length)))); return free(o) > free(best) + 0.01 ? o : best; }, 0);
  const angle = new Map<string, number>();
  if (lead) at.set(lead.id, c);
  inner.forEach((n, i) => { const a = start + (i * 2 * Math.PI) / inner.length; angle.set(n.id, a); at.set(n.id, { x: c.x + Math.cos(a) * rx * k, y: c.y + Math.sin(a) * ry * k }); });
  const want = outer.map((n, i) => {
    let x = 0, y = 0;
    links.forEach(([a, b]) => { const o = a === n.id ? b : b === n.id ? a : ""; const t = angle.get(o); if (t !== undefined) { x += Math.cos(t); y += Math.sin(t); } });
    return { n, a: x || y ? Math.atan2(y, x) : -Math.PI / 2 + (i * 2 * Math.PI) / outer.length };
  }).sort((p, q) => p.a - q.a);
  const step = (2 * Math.PI) / Math.max(1, want.length);
  // One even turn of the whole orbit that brings everyone closest to where they want to be
  const turn = Math.atan2(want.reduce((s, p, i) => s + Math.sin(p.a - i * step), 0), want.reduce((s, p, i) => s + Math.cos(p.a - i * step), 0));
  want.forEach(({ n }, i) => { const a = turn + i * step; at.set(n.id, { x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry }); });
  // Whoever still covers another one or the label under it moves apart, along the shorter way; the lead stays
  const all = nodes.filter((n) => at.has(n.id)), half = small ? 34 : 42, under = (n: GraphNode) => (n.kind === "agent" ? 17 : 10), tall = (n: GraphNode) => (n === lead ? (small ? 23 : 29) : n.kind === "agent" ? (small ? 19 : 23) : small ? 16 : 19) + under(n) + 3;
  for (let round = 0, moved = true; moved && round < 80; round++) {
    moved = false;
    all.forEach((n, i) => all.slice(i + 1).forEach((o) => {
      const p = at.get(n.id)!, q = at.get(o.id)!, dx = q.x - p.x, dy = q.y + under(o) - p.y - under(n), ox = half * 2 - Math.abs(dx), oy = tall(n) + tall(o) - Math.abs(dy);
      if (ox <= 0.5 || oy <= 0.5) return;
      moved = true;
      const flat = ox < oy, by = (flat ? ox * (dx < 0 ? -1 : 1) : oy * (dy < 0 ? -1 : 1)) / (n === lead || o === lead ? 1 : 2);
      const push = (m: GraphNode, d: number) => { if (m === lead) return; const r = at.get(m.id)!; at.set(m.id, { x: clamp(r.x + (flat ? d : 0), side, Math.max(side, w - side)), y: clamp(r.y + (flat ? 0 : d), 30, Math.max(30, h - 52)) }); };
      push(n, -by); push(o, by);
    }));
  }
  return at;
}
/** One rounded right-angled turn */
function link(a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y, r = Math.min(14, Math.abs(dx), Math.abs(dy)), sx = Math.sign(dx), sy = Math.sign(dy);
  return r < 2 ? `M${a.x} ${a.y}L${b.x} ${b.y}` : `M${a.x} ${a.y}H${b.x - sx * r}Q${b.x} ${a.y} ${b.x} ${a.y + sy * r}V${b.y}`;
}

export function AgentGraph({ nodes, calls = [], edges = [], now: nowProp, heatWindow = 20_000, onSelect, height, formatCost = (n) => formatMoney(n), title = "Agent graph", className }: AgentGraphProps) {
  const root = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null);
  const width = useWidth(stage), small = width < 520, h = height ?? (small ? width * 1.2 : clamp(width * 0.6, 360, 520));
  const reduced = useReducedMotion(), inView = useInView(root);
  const real = useNow(nowProp === undefined && inView), now = nowProp ?? real;
  const known = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const wanted = new Map<string, [string, string]>();
  [...edges, ...calls.map((c) => [c.from, c.to] as [string, string])].forEach(([a, b]) => { if (a !== b && known.has(a) && known.has(b) && !wanted.has(pair(a, b))) wanted.set(pair(a, b), [a, b]); });
  const links = [...wanted.values()];
  const target = layout([...known.values()], links, width, h, small), goal = JSON.stringify([...target].map(([id, p]) => [id, Math.round(p.x), Math.round(p.y)]));

  // Nodes glide to a new place; a new one comes out of the agent it is linked to, one that left shrinks away
  const [pos, setPos] = useState(target);
  const latest = useRef(pos);
  latest.current = pos;
  const [gone, setGone] = useState<{ node: GraphNode; at: Point; to?: string }[]>([]);
  const before = useRef(known), joined = useRef(links), first = useRef(true);
  useEffect(() => {
    const from = new Map(latest.current), end = new Map((JSON.parse(goal) as [string, number, number][]).map(([id, x, y]) => [id, { x, y }]));
    const left = [...before.current.values()].filter((n) => !known.has(n.id) && from.has(n.id));
    before.current = known;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const old = joined.current;
    joined.current = links;
    if (left.length && !reduced) { setGone(left.map((node) => ({ node, at: from.get(node.id)!, to: old.find((l) => l.includes(node.id))?.find((id) => id !== node.id) }))); timer = setTimeout(() => setGone([]), 380); }
    end.forEach((_, id) => { if (!from.has(id)) { const l = links.find((x) => x.includes(id)), near = l && from.get(l[0] === id ? l[1] : l[0]); from.set(id, near ?? end.get(id)!); } });
    if (first.current || reduced || typeof requestAnimationFrame === "undefined") { first.current = false; setPos(end); return () => clearTimeout(timer); }
    let frame = 0; const start = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 620), e = p === 1 ? 1 : 1 - Math.exp(-6.5 * p) * Math.cos(5 * p);
      setPos(new Map([...end].map(([id, to]) => { const f = from.get(id)!; return [id, { x: f.x + (to.x - f.x) * e, y: f.y + (to.y - f.y) * e }]; })));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [goal, reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  const [pulses, setPulses] = useState<Pulse[]>([]);
  const heard = useRef<Map<string, string> | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const later = (ms: number, run: () => void) => { const t = setTimeout(() => { timers.current.delete(t); run(); }, ms); timers.current.add(t); };
    const send = (p: Pulse, wait = 0) => { if (!inView) return; later(wait, () => setPulses((l) => [...l.filter((x) => x.key !== p.key), p])); later(wait + TRIP + 700, () => setPulses((l) => l.filter((x) => x.key !== p.key))); };
    heard.current ??= new Map();
    for (const c of calls) {
      const was = heard.current.get(c.id), status = c.status ?? "ok";
      if (was === status) continue;
      heard.current.set(c.id, status);
      const fresh = was === undefined;
      if (fresh && Date.now() - c.at > 4000 && (nowProp === undefined || nowProp - c.at > 4000)) continue;
      const you = known.get(c.from)?.kind === "user" || known.get(c.to)?.kind === "user";
      if (fresh) send({ key: `${c.id}>`, a: c.from, b: c.to, tone: you ? "var(--x-amber)" : "var(--ui-aggc-pulse, var(--x-blue))", back: false });
      if (status !== "pending") send({ key: `${c.id}<`, a: c.to, b: c.from, tone: status === "error" ? "var(--x-red)" : "var(--ui-aggc-ok, var(--x-green))", back: true }, fresh ? TRIP + 150 : 0);
    }
  }, [calls, known, inView, nowProp]);
  useEffect(() => { const all = timers.current; return () => { all.forEach(clearTimeout); all.clear(); }; }, []);

  const [open, setOpen] = useState<string | null>(null), [hot, setHot] = useState<string | null>(null);
  const card = open !== null ? known.get(open) : undefined;
  const button = (id: string) => stage.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
  const choose = (n: GraphNode | null) => { if (!n && open) button(open)?.focus(); setOpen(n?.id ?? null); onSelect?.(n); };
  const minute = calls.filter((c) => now - c.at < 60_000), of = (id: string) => minute.filter((c) => c.from === id || c.to === id);
  const total = nodes.reduce((s, n) => s + (Number.isFinite(n.cost) ? n.cost! : 0), 0);
  const near = new Set(hot ? [hot, ...links.filter((l) => l.includes(hot)).flat()] : []);
  const lead = nodes.find((n) => n.kind === "agent" && n.lead) ?? nodes.find((n) => n.kind === "agent");
  const size = (n: GraphNode) => (n === lead ? (small ? 46 : 58) : n.kind === "agent" ? (small ? 38 : 46) : small ? 32 : 38);
  const ring = (n: GraphNode) => pulses.some((p) => p.b === n.id);
  const waiting = nodes.filter((n) => n.status === "waiting"), failed = nodes.filter((n) => n.status === "error");
  const chip = (list: GraphNode[], text: string, tone: string) => list.length > 0 && <button type="button" data-tone={tone} onClick={() => button(list[0].id)?.focus()}><Icon name={tone === "red" ? "alert" : "info"} size={12} />{list.length} {text}</button>;
  const at = card && pos.get(card.id);
  const path = (a: string, b: string) => { const [x, y] = wanted.get(pair(a, b)) ?? [a, b], p = pos.get(x), q = pos.get(y); return p && q ? link(p, q) : ""; };

  return (
    <div ref={root} className={cx("ax ax-card ax-agent-graph", className)} data-off={!inView || undefined} onKeyDown={(e) => { if (e.key === "Escape" && card) { e.stopPropagation(); choose(null); } }}>
      <Styles id="agent-graph" css={css} /><AgentStyles />
      <div className="ax-agent-graph__head"><b className="ax-cut">{title}</b>
        <span className="ax-agent-graph__chips" role="status" aria-live="polite">{chip(waiting, waiting.length === 1 ? "needs you" : "need you", "amber")}{chip(failed, "failed", "red")}</span>
        <span className="ax-num ax-muted">{minute.length} {minute.length === 1 ? "call" : "calls"}/min{total > 0 && ` · ${formatCost(total)}`}</span></div>
      <div ref={stage} className="ax-agent-graph__stage" style={{ height: h }} data-small={small || undefined}>
        <svg className="ax-agent-graph__links" aria-hidden="true">
          {links.map(([a, b]) => <path key={pair(a, b)} d={path(a, b)} pathLength={1} className="ax-agent-graph__link" data-busy={calls.some((c) => now - c.at < heatWindow && pair(c.from, c.to) === pair(a, b)) || undefined} data-dim={(hot && a !== hot && b !== hot) || undefined} style={{ stroke: reduced ? pulses.find((p) => pair(p.a, p.b) === pair(a, b))?.tone : undefined, animationDelay: `${known.get(a)?.kind === "agent" && known.get(b)?.kind === "agent" ? 150 : 350}ms` }} />)}
          {gone.map((g) => { const l = g.to ? pos.get(g.to) : undefined; return l && <path key={g.node.id} d={link(l, g.at)} pathLength={1} className="ax-agent-graph__link" data-gone />; })}
          {!reduced && pulses.map((p) => { const forward = wanted.get(pair(p.a, p.b))?.[0] === p.a; return <g key={p.key} style={{ stroke: p.tone }}>{[0.06, 0.14, 0.26].map((l) => <path key={l} d={path(p.a, p.b)} pathLength={1} strokeDasharray={`${l} 3`} className="ax-agent-graph__pulse" data-back={!forward || undefined} style={{ "--l": l } as CSSProperties} />)}</g>; })}
        </svg>
        {!nodes.length && <p className="ax-muted ax-agent-graph__empty">No agents yet</p>}
        {[...known.values()].map((n) => {
          const p = pos.get(n.id) ?? target.get(n.id)!, status = n.status ?? "idle", alert = status === "waiting" || status === "error", count = of(n.id).length, s = size(n);
          return (
            <button key={n.id} type="button" data-id={n.id} data-kind={n.kind} data-status={status} data-dim={(hot && !near.has(n.id)) || undefined} aria-haspopup="dialog" aria-expanded={open === n.id} className="ax-agent-graph__node" style={{ transform: `translate(${p.x}px, ${p.y}px)`, "--s": `${s}px`, "--d": n === lead ? "0ms" : n.kind === "agent" ? "140ms" : `${300 + [...known.keys()].indexOf(n.id) * 35}ms` } as CSSProperties}
              aria-label={[n.name, KIND[n.kind], n.kind === "agent" || n.status ? STATUS[status] : "", n.doing, `${count} ${count === 1 ? "call" : "calls"} in the last minute`].filter(Boolean).join(", ")}
              onPointerEnter={() => setHot(n.id)} onPointerLeave={() => setHot(null)} onFocus={(e) => e.currentTarget.matches(":focus-visible") && setHot(n.id)} onBlur={() => setHot(null)} onClick={() => choose(open === n.id ? null : n)}>
              <span className="ax-agent-graph__disc">{n.icon ?? (n.kind === "user" ? <Icon name="user" size={s * 0.45} /> : <b>{initials(n.name)}</b>)}{alert && <i className="ax-agent-graph__badge"><svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d={status === "waiting" ? "M12 6v6l4 2" : "M12 5v8M12 18v.01"} /></svg></i>}{ring(n) && <i key={pulses.filter((x) => x.b === n.id).map((x) => x.key).join()} className="ax-agent-graph__ripple" style={{ "--c": pulses.find((x) => x.b === n.id)!.tone } as CSSProperties} />}</span>
              <span className="ax-agent-graph__label"><b>{small ? n.short ?? n.name : n.name}</b>{alert ? <em data-status={status}>{STATUS[status]}</em> : !small && n.kind === "agent" && n.detail && <em>{n.detail}</em>}</span>
            </button>
          );
        })}
        {gone.map((g) => <span key={g.node.id} className="ax-agent-graph__node" data-gone style={{ transform: `translate(${g.at.x}px, ${g.at.y}px)`, "--s": `${size(g.node)}px` } as CSSProperties} aria-hidden="true"><span className="ax-agent-graph__disc">{g.node.icon ?? <b>{initials(g.node.name)}</b>}</span></span>)}
        {card && at && (
          <GraphCard key={card.id} node={card} known={known} calls={calls.filter((c) => c.from === card.id || c.to === card.id).slice(-4).reverse()} count={of(card.id).length} cost={formatCost} onClose={() => choose(null)}
            style={small ? undefined : { left: clamp(at.x + (at.x > width / 2 ? -size(card) / 2 - 252 : size(card) / 2 + 12), 8, width - 248), top: clamp(at.y - 60, 8, Math.max(8, h - 230)) }} />
        )}
      </div>
      <ul className="ax-sr" aria-label="Agents and calls">{nodes.map((n) => { const to = new Map<string, number>(); minute.filter((c) => c.from === n.id).forEach((c) => to.set(c.to, (to.get(c.to) ?? 0) + 1)); return <li key={n.id}>{n.name}: {STATUS[n.status ?? "idle"]}{to.size > 0 && `, called ${[...to].map(([id, k]) => `${known.get(id)?.name ?? id} ${k} ${k === 1 ? "time" : "times"}`).join(", ")} in the last minute`}{Number.isFinite(n.cost) && `, cost ${formatCost(n.cost!)}`}</li>; })}</ul>
    </div>
  );
}

function GraphCard({ node: n, known, calls, count, cost, onClose, style }: { node: GraphNode; known: Map<string, GraphNode>; calls: GraphCall[]; count: number; cost: (n: number) => string; onClose: () => void; style?: CSSProperties }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }), []);
  return (
    <div ref={box} role="dialog" aria-label={n.name} className="ax-agent-graph__card" style={style}>
      <div><b className="ax-cut">{n.name}</b><span>{n.kind === "agent" || n.status ? STATUS[n.status ?? "idle"] : ""}</span><AxButton square aria-label="Close" onClick={onClose}><Icon name="close" size={14} /></AxButton></div>
      {n.detail && <p>{n.detail}</p>}{n.doing && <p className="ax-agent-graph__doing">{n.doing}</p>}
      <p className="ax-num">{count} {count === 1 ? "call" : "calls"} in the last minute{Number.isFinite(n.cost) && ` · ${cost(n.cost!)}`}</p>
      {calls.length > 0 && <ul aria-label="Latest calls">{calls.map((c) => <li key={c.id}><Icon name={c.from === n.id ? "right" : "left"} size={12} /><span className="ax-cut">{known.get(c.from === n.id ? c.to : c.from)?.name ?? "?"}{c.label && <em> {c.label}</em>}</span><span className="ax-num" data-status={c.status}>{c.status === "pending" ? "…" : c.status === "error" ? "Failed" : c.ms !== undefined ? formatDuration(c.ms) : "Done"}</span></li>)}</ul>}
    </div>
  );
}

const css = /* css */ `
.ax-agent-graph { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-agent-graph__head { display: flex; align-items: center; gap: 10px; height: 42px; padding: 0 14px; border-bottom: 1px solid var(--x-border); font-size: 12px; white-space: nowrap; }
.ax-agent-graph__head > b { font-size: 13px; font-weight: 600; }
.ax-agent-graph__head > :last-child { margin-left: auto; }
.ax-agent-graph__chips { display: flex; gap: 6px; }
.ax-agent-graph__chips button { display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 7px; border-radius: var(--x-rs); font-weight: 500; --t: var(--x-amber); color: color-mix(in srgb, var(--t) 75%, var(--x-ink)); background: color-mix(in srgb, var(--t) 14%, transparent); }
.ax-agent-graph__chips button[data-tone="red"] { --t: var(--x-red); }
.ax-agent-graph__stage { position: relative; overflow: hidden; }
.ax-agent-graph__empty { padding: 60px 20px !important; text-align: center; }
.ax-agent-graph__links { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ax-agent-graph__links path { fill: none; }
.ax-agent-graph__link { stroke: var(--ui-aggc-link, var(--x-border2)); stroke-width: 1.5; stroke-dasharray: 1; animation: ax-agent-graph-draw .55s var(--x-ease) backwards; transition: opacity .2s, stroke .2s; }
.ax-agent-graph__link[data-dim] { opacity: .3; }
.ax-agent-graph__link[data-gone] { stroke-dashoffset: 1; animation: ax-agent-graph-draw .32s ease-in reverse backwards; }
.ax-agent-graph__pulse { stroke-width: 2.5; opacity: .42; stroke-dashoffset: 1; animation: ax-agent-graph-out ${TRIP}ms cubic-bezier(.4,0,.4,1) both; filter: drop-shadow(0 0 3px currentColor); }
.ax-agent-graph__pulse[data-back] { animation-name: ax-agent-graph-back; }
.ax-agent-graph__node { position: absolute; left: calc(var(--s) / -2); top: calc(var(--s) / -2); width: var(--s); height: var(--s); border-radius: 50%; transition: opacity .2s; }
.ax-agent-graph__node[data-dim] { opacity: .35; }
.ax-agent-graph .ax-agent-graph__node:focus-visible { outline: 0; }
.ax-agent-graph__node:focus-visible .ax-agent-graph__disc { outline: 2px solid var(--x-focus); outline-offset: 2px; }
.ax-agent-graph__disc { position: relative; display: grid; place-items: center; width: 100%; height: 100%; border-radius: 50%; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2), 0 2px 6px -2px rgb(0 0 0 / .12); color: var(--x-muted); animation: ax-agent-graph-pop .45s var(--x-ease) var(--d, 0ms) backwards; }
.ax-agent-graph__node[data-kind="agent"] .ax-agent-graph__disc { color: var(--x-ink); }
.ax-agent-graph__node[data-kind="tool"] .ax-agent-graph__disc { border-radius: 30%; }
.ax-agent-graph__disc > b { font-size: calc(var(--s) * .29); font-weight: 600; }
.ax-agent-graph__disc > :is(svg, img) { max-width: 50%; max-height: 50%; }
.ax-agent-graph__node[data-status="working"] .ax-agent-graph__disc::before { content: ""; position: absolute; inset: 0; border-radius: inherit; animation: ax-agent-graph-breathe 2.2s ease-in-out infinite; }
.ax-agent-graph__node:is([data-status="waiting"], [data-status="error"]) .ax-agent-graph__disc { --t: var(--x-amber); background: linear-gradient(110deg, transparent 38%, color-mix(in srgb, var(--x-surface) 75%, transparent) 50%, transparent 62%) 0 0 / 300% 100%, color-mix(in srgb, var(--t) 18%, var(--x-surface)); box-shadow: none; animation: ax-agent-graph-shine 2.6s linear infinite; color: color-mix(in srgb, var(--t) 60%, var(--x-ink)); }
.ax-agent-graph__node[data-status="error"] .ax-agent-graph__disc { --t: var(--x-red) !important; }
.ax-agent-graph__node:is([data-status="waiting"], [data-status="error"]) .ax-agent-graph__disc::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1.5px; background: conic-gradient(from var(--ax-agent-graph-turn, 0deg), color-mix(in srgb, var(--t) 30%, transparent) 55%, var(--t)); mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); animation: ax-agent-graph-turn 2.4s linear infinite; }
.ax-agent-graph__badge { position: absolute; right: -3px; top: -3px; display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; background: var(--t); color: var(--x-surface); box-shadow: 0 0 0 2px var(--x-surface); }
.ax-agent-graph__ripple { position: absolute; inset: 0; border-radius: inherit; animation: ax-agent-graph-ripple .6s ease-out ${TRIP - 80}ms both; }
.ax-agent-graph__label { position: absolute; top: calc(100% + 5px); left: 50%; width: 116px; margin-left: -58px; text-align: center; font-size: 12px; line-height: 15px; animation: ax-in .4s var(--x-ease) var(--d, 0ms) backwards; }
.ax-agent-graph__label > * { max-width: 100%; padding: 0 3px; border-radius: 3px; background: color-mix(in srgb, var(--x-surface) 85%, transparent); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ax-agent-graph__label > * { display: block; width: fit-content; margin-inline: auto; }
.ax-agent-graph__label b { font-weight: 550; }
.ax-agent-graph__label em { font-style: normal; font-size: 11px; color: var(--x-muted); }
.ax-agent-graph__label em[data-status="waiting"] { color: color-mix(in srgb, var(--x-amber) 75%, var(--x-ink)); }
.ax-agent-graph__label em[data-status="error"] { color: var(--x-danger); }
.ax-agent-graph__stage[data-small] .ax-agent-graph__label { width: 76px; margin-left: -38px; font-size: 11px; }
.ax-agent-graph__node[data-gone] .ax-agent-graph__disc { animation: ax-agent-graph-leave .35s ease-in forwards; }
.ax-agent-graph__card { position: absolute; z-index: 3; width: 240px; padding: 6px 8px 10px 12px; border-radius: var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; line-height: 18px; animation: ax-pop .18s var(--x-ease); }
.ax-agent-graph__stage[data-small] .ax-agent-graph__card { left: 8px; right: 8px; bottom: 8px; width: auto; }
.ax-agent-graph__card > div { display: flex; align-items: center; gap: 8px; color: var(--x-muted); }
.ax-agent-graph__card > div b { flex: 1; font-size: 13px; font-weight: 600; color: var(--x-ink); }
.ax-agent-graph__card p { color: var(--x-muted); }
.ax-agent-graph__card .ax-agent-graph__doing { color: var(--x-ink); }
.ax-agent-graph__card ul { margin-top: 6px; padding: 5px 4px 0 0; border-top: 1px solid var(--x-border); }
.ax-agent-graph__card li { display: flex; align-items: center; gap: 6px; height: 22px; }
.ax-agent-graph__card li svg { flex: none; color: var(--x-faint); }
.ax-agent-graph__card li .ax-cut { flex: 1; }
.ax-agent-graph__card li em { font-style: normal; color: var(--x-muted); }
.ax-agent-graph__card li [data-status="error"] { color: var(--x-danger); }
.ax-agent-graph[data-off] * { animation-play-state: paused !important; }
@property --ax-agent-graph-turn { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
@keyframes ax-agent-graph-turn { to { --ax-agent-graph-turn: 360deg; } }
@keyframes ax-agent-graph-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-graph-out { from { stroke-dashoffset: var(--l); } to { stroke-dashoffset: calc(var(--l) - 1.27); } }
@keyframes ax-agent-graph-back { from { stroke-dashoffset: -1; } to { stroke-dashoffset: .27; } }
@keyframes ax-agent-graph-pop { from { transform: scale(0); opacity: 0; } }
@keyframes ax-agent-graph-leave { to { transform: scale(0); opacity: 0; } }
@keyframes ax-agent-graph-breathe { from, to { box-shadow: 0 0 0 0 color-mix(in srgb, var(--x-blue) 40%, transparent); } 50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--x-blue) 12%, transparent); } }
@keyframes ax-agent-graph-shine { from { background-position: 100% 0, 0 0; } to { background-position: 0 0, 0 0; } }
@keyframes ax-agent-graph-ripple { from { box-shadow: 0 0 0 0 var(--c); opacity: .7; } to { box-shadow: 0 0 0 12px var(--c); opacity: 0; } }
@container (max-width: 380px) { .ax-agent-graph__head { gap: 6px; padding: 0 10px; } .ax-agent-graph__head > :last-child { overflow: hidden; text-overflow: ellipsis; } }
`;
