"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, toneColor } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type OrgNode = {
  id: string;
  kind: "person" | "agent";
  name: string;
  /** Whom it reports to: a manager, an owner, or the agent a sub-agent runs under */
  parent?: string;
  /** People */
  role?: string;
  /** People: a photo's address, or a node */
  avatar?: ReactNode;
  /** Agents */
  model?: string;
  /** The model maker's logo, 12px */
  logo?: ReactNode;
  tools?: { name: string; logo?: ReactNode }[];
  status?: "working" | "waiting" | "idle";
  /** What an agent works on */
  task?: string;
  color?: string;
};
export type OrgEscalation = {
  id: string;
  /** Id of the agent that asks */
  from: string;
  /** Id of who has to answer; the nearest person above when left out */
  to?: string;
  /** What it asks for */
  label?: string;
};
export type AgentOrgChartProps = {
  /** Everyone; without a known parent a node sits at the top */
  nodes: OrgNode[];
  /** Open requests; a new id travels up the lines */
  escalations?: OrgEscalation[];
  /** Adds Approve to a request; remove the escalation to resolve it */
  onApprove?: (escalation: OrgEscalation) => void;
  /** Adds Reply to a request */
  onReply?: (escalation: OrgEscalation) => void;
  title?: string;
  className?: string;
};

const H = 78, GAP = 14, DROP = 44, ROW = 10, INDENT = 26, WORD = { working: "Working", waiting: "Waiting", idle: "Idle" };
type Placed = { node: OrgNode; depth: number; parent: Placed | null; kids: Placed[]; x: number; y: number };

export function AgentOrgChart({ nodes: given, escalations = [], onApprove, onReply, title = "Org chart", className }: AgentOrgChartProps) {
  const root = useRef<HTMLDivElement>(null), chart = useRef<HTMLDivElement>(null), anchor = useRef<HTMLElement | null>(null);
  const width = Math.max(180, useWidth(root, 760) - 28);
  const [open, setOpen] = useState<string | null>(null), [hot, setHot] = useState<string | null>(null), [tab, setTab] = useState<string | null>(null);

  // Whoever is in a circle of parents, or under an unknown one, moves to the top
  const nodes = given.filter((n, i) => given.findIndex((o) => o.id === n.id) === i), by = new Map(nodes.map((n) => [n.id, n]));
  const parentOf = (n: OrgNode) => { const up = n.parent ? by.get(n.parent) : undefined; for (let p = up, k = 0; p; p = p.parent ? by.get(p.parent) : undefined) if (p === n || k++ > nodes.length) return undefined; return up; };
  const all: Placed[] = [];
  const grow = (n: OrgNode, depth: number, parent: Placed | null): Placed => { const at: Placed = { node: n, depth, parent, kids: [], x: 0, y: 0 }; all.push(at); at.kids = nodes.filter((k) => parentOf(k) === n).map((k) => grow(k, depth + 1, at)); return at; };
  const tops = nodes.filter((n) => !parentOf(n)).map((n) => grow(n, 0, null));
  const leaves = all.filter((p) => !p.kids.length).length, tree = leaves * 152 + (leaves - 1) * GAP <= width;
  const w = tree ? Math.min(210, (width - (leaves - 1) * GAP) / Math.max(1, leaves)) : 0;
  let slot = 0;
  const place = (p: Placed) => { p.kids.forEach(place); p.x = p.kids.length ? (p.kids[0].x + p.kids[p.kids.length - 1].x) / 2 : slot++ * (w + GAP) + (width - leaves * w - (leaves - 1) * GAP) / 2; p.y = p.depth * (H + DROP); };
  if (tree) tops.forEach(place); else all.forEach((p, i) => { p.x = Math.min(p.depth, 4) * INDENT; p.y = i * (H + ROW); });
  const height = Math.max(0, ...all.map((p) => p.y + H)), wide = (p: Placed) => (tree ? w : width - p.x), find = (id?: string) => all.find((p) => p.node.id === id);

  /** From a card up to whom it reports */
  const line = (p: Placed) => {
    const up = p.parent!;
    if (!tree) { const x = up.x + 13, y = p.y + H / 2; return `M${p.x} ${y}H${x + 8}Q${x} ${y} ${x} ${y - 8}V${up.y + H}`; }
    const x1 = p.x + w / 2, x2 = up.x + w / 2, my = p.y - DROP / 2, s = Math.sign(x2 - x1), r = Math.min(10, Math.abs(x2 - x1) / 2);
    return r < 1 ? `M${x1} ${p.y}V${up.y + H}` : `M${x1} ${p.y}V${my + r}Q${x1} ${my} ${x1 + s * r} ${my}H${x2 - s * r}Q${x2} ${my} ${x2} ${my - r}V${up.y + H}`;
  };
  const asks = escalations.filter((e, i) => find(e.from) && escalations.findIndex((o) => o.id === e.id) === i).map((e) => {
    let to = find(e.to); if (!to) for (to = find(e.from)!.parent ?? undefined; to && to.node.kind !== "person"; ) to = to.parent ?? undefined;
    const steps: Placed[] = []; for (let p: Placed | null = find(e.from)!; p?.parent && p !== to; p = p.parent) steps.push(p);
    return { e, to, d: to && (steps[steps.length - 1]?.parent === to) ? steps.map(line).join("").replace(/(?!^)M/g, "L") : "" };
  });
  const [old, setOld] = useState(() => new Set(escalations.map((e) => e.id))), [said, setSaid] = useState("");
  useEffect(() => {
    const fresh = asks.filter((a) => !old.has(a.e.id)); if (!fresh.length) return;
    setSaid(fresh.map((a) => `${find(a.e.from)!.node.name} asks ${a.to?.node.name ?? "someone"}${a.e.label ? `: ${a.e.label}` : ""}`).join(". "));
    const timer = setTimeout(() => setOld(new Set(escalations.map((e) => e.id))), 2600); return () => clearTimeout(timer);
  }, [escalations, old]); // eslint-disable-line react-hooks/exhaustive-deps

  const status = (n: OrgNode) => (escalations.some((e) => e.from === n.id) ? "waiting" : n.status ?? "idle"), requests = (n: OrgNode) => asks.filter((a) => a.to?.node.id === n.id);
  const owns = (p: Placed): number => p.kids.reduce((sum, k) => sum + (k.node.kind === "agent" ? 1 : 0) + (k.node.kind === "agent" ? owns(k) : 0), 0);
  const chain = new Set<string>(); for (let p: Placed | null | undefined = find(hot ?? undefined); p; p = p.parent) chain.add(p.node.id);
  const focus = (p?: Placed | null) => p && chart.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(p.node.id)}"]`)?.focus();
  const keys = (e: KeyboardEvent) => {
    const p = find((e.target as HTMLElement).dataset.id); if (!p) return;
    const i = all.indexOf(p), level = all.filter((o) => o.depth === p.depth), side = tree ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"], up = tree ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"], row = tree ? level : all, at = row.indexOf(p);
    const to = e.key === "Home" ? all[0] : e.key === "End" ? all[all.length - 1] : e.key === side[0] ? row[at - 1] : e.key === side[1] ? row[at + 1] : e.key === up[0] ? p.parent : e.key === up[1] ? p.kids[0] : undefined;
    if (i >= 0 && (/^Arrow|Home|End/.test(e.key))) { e.preventDefault(); focus(to); }
  };
  const agents = nodes.filter((n) => n.kind === "agent"), current = find(open ?? undefined), stop = find(tab ?? undefined)?.node.id ?? all[0]?.node.id;
  const face = (n: OrgNode, size: number) => (n.kind === "agent" ? <PixelMark id={n.id} color={n.color} size={size} active={status(n) === "working"} /> : <span className="ax-agent-org-chart__face" style={{ width: size, height: size }}>{typeof n.avatar === "string" ? <img src={n.avatar} alt="" /> : n.avatar ?? <Mark name={n.name} size={size} color={n.color && toneColor(n.color)} />}</span>);

  return (
    <div ref={root} className={cx("ax ax-agent-org-chart", className)}>
      <Styles id="agent-org-chart" css={css} /><AgentStyles />
      <div className="ax-card">
        <header className="ax-agent-org-chart__bar"><b className="ax-cut">{title}</b><span className="ax-num ax-muted"><span key={nodes.length}>{nodes.length - agents.length} {nodes.length - agents.length === 1 ? "person" : "people"}, {agents.length} {agents.length === 1 ? "agent" : "agents"}</span></span>{asks.length > 0 && <Tag tone="amber">{asks.length} waiting</Tag>}</header>
        {!nodes.length && <p className="ax-agent-org-chart__empty">Nobody here yet</p>}
        <div ref={chart} className="ax-agent-org-chart__chart" role="tree" aria-label={title} data-hot={chain.size > 0 || undefined} onKeyDown={keys} style={{ height }}>
          <svg aria-hidden="true">
            {all.filter((p) => p.parent).map((p) => { const up = p.parent!, x = tree ? up.x + w / 2 : up.x + 13, end = tree ? `M${p.x + w / 2 - 4} ${p.y - 5}l4 4l4 -4` : `M${p.x - 5} ${p.y + H / 2 - 4}l4 4l-4 4`;
              return <g key={p.node.id} data-lit={(chain.has(p.node.id) && chain.has(up.node.id)) || undefined}><path d={line(p)} pathLength={1} className="ax-agent-org-chart__line" /><path d={end} /><circle cx={x} cy={up.y + H} r="3" /></g>; })}
            {asks.map(({ e, d }) => d && <g key={e.id} data-ask data-new={!old.has(e.id) || undefined}><path d={d} pathLength={1} className="ax-agent-org-chart__line" />{[0.08, 0.18, 0.3].map((l) => <path key={l} d={d} pathLength={1} strokeDasharray={`${l} 3`} className="ax-agent-org-chart__light" style={{ "--l": l } as CSSProperties} />)}</g>)}
          </svg>
          {all.map((p, i) => { const n = p.node, s = status(n), req = requests(n), sibs = p.parent?.kids ?? tops, mine = owns(p), tools = n.tools ?? [], fresh = req.some((a) => !old.has(a.e.id));
            return (
              <div key={n.id} role="treeitem" data-id={n.id} tabIndex={n.id === stop ? 0 : -1} aria-level={p.depth + 1} aria-setsize={sibs.length} aria-posinset={sibs.indexOf(p) + 1} aria-expanded={p.kids.length ? true : undefined} aria-haspopup="dialog" className="ax-agent-org-chart__card" data-on={chain.has(n.id) || undefined} data-open={open === n.id || undefined} data-asked={req.length > 0 || undefined} data-new={fresh || undefined} style={{ left: p.x, top: p.y, width: wide(p), height: H, "--i": i } as CSSProperties}
                aria-label={[n.name, n.kind === "person" ? n.role : n.model, n.kind === "agent" ? WORD[s] : mine > 0 && `owns ${mine} ${mine === 1 ? "agent" : "agents"}`, tools.length > 0 && `uses ${tools.map((t) => t.name).join(", ")}`, req.length > 0 && `${req.length} ${req.length === 1 ? "request" : "requests"} waiting`].filter(Boolean).join(", ")}
                onPointerEnter={() => setHot(n.id)} onPointerLeave={() => setHot(null)} onFocus={() => { setTab(n.id); setHot(n.id); }} onBlur={() => setHot(null)} onClick={(e) => { anchor.current = e.currentTarget; setOpen(open === n.id ? null : n.id); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); anchor.current = e.currentTarget; setOpen(open === n.id ? null : n.id); } }}>
                <span className="ax-agent-org-chart__who">{face(n, 24)}<span><b className="ax-cut" title={n.name}>{n.name}</b><small className="ax-cut">{n.kind === "agent" && n.logo}{n.kind === "person" ? n.role : n.model}</small></span></span>
                {n.kind === "agent" ? <span className="ax-agent-org-chart__foot" data-status={s}><i /><span className={s === "working" ? "ax-shimmer" : undefined}>{WORD[s]}</span><span className="ax-agent-org-chart__tools">{tools.slice(0, 3).map((t, k) => <span key={k} title={t.name}>{t.logo ?? t.name[0]}</span>)}{tools.length > 3 && <span className="ax-num">+{tools.length - 3}</span>}</span></span>
                  : req.length ? <span className="ax-agent-org-chart__strip"><Icon name="alert" size={12} /><span className="ax-cut">{req.length > 1 ? `${req.length} requests` : req[0].e.label ?? `${find(req[0].e.from)!.node.name} asks`}</span></span>
                  : <span className="ax-agent-org-chart__foot ax-num">{mine ? `Owns ${mine} ${mine === 1 ? "agent" : "agents"}` : p.kids.length ? `Leads ${p.kids.length} ${p.kids.length === 1 ? "person" : "people"}` : "No agents"}</span>}
              </div>
            ); })}
        </div>
      </div>
      <Popover open={!!current} anchor={anchor} onClose={() => setOpen(null)} width={260} focusOnOpen={!!current && requests(current.node).length > 0 && !!(onApprove || onReply)} aria-label={current?.node.name}>
        {current && <div className="ax-agent-org-chart__info"><div className="ax-agent-org-chart__who">{face(current.node, 24)}<span><b>{current.node.name}</b><small>{current.node.kind === "person" ? current.node.role : current.node.model}</small></span></div>
          {current.node.task && <p>{current.node.task}</p>}
          <dl>{([["Reports to", current.parent?.node.name], ["Status", current.node.kind === "agent" && WORD[status(current.node)]], ["Agents", owns(current) || null], ["Tools", current.node.tools?.map((t) => t.name).join(", ")]] as [string, ReactNode][]).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {requests(current.node).map(({ e }) => <div key={e.id} className="ax-agent-org-chart__ask"><p><b>{find(e.from)!.node.name}</b> {e.label ?? "asks for a decision"}</p>{(onApprove || onReply) && <div>{onApprove && <AxButton tone="primary" onClick={() => { setOpen(null); onApprove(e); }}>Approve</AxButton>}{onReply && <AxButton tone="secondary" onClick={() => { setOpen(null); onReply(e); }}>Reply</AxButton>}</div>}</div>)}</div>}
      </Popover>
      <Live>{said}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-org-chart { width: 100%; container-type: inline-size; }
.ax-agent-org-chart > .ax-card { display: flow-root; }
.ax-agent-org-chart__bar { display: flex; align-items: center; gap: 9px; height: 44px; padding: 0 14px; border-bottom: 1px solid var(--x-border); }
.ax-agent-org-chart__bar b { font-weight: 550; }
.ax-agent-org-chart__bar > .ax-num { font-size: 12px; flex: none; }
.ax-agent-org-chart__bar > .ax-num > span { display: inline-block; animation: ax-in .25s var(--x-ease); }
.ax-agent-org-chart__bar .ax-tag { margin-left: auto; }
.ax-agent-org-chart .ax-agent-org-chart__empty { padding: 24px; text-align: center; color: var(--x-muted); }
.ax-agent-org-chart__chart { position: relative; margin: 16px 14px; }
.ax-agent-org-chart__chart > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-agent-org-chart__chart path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.ax-agent-org-chart__chart circle { fill: var(--x-surface); stroke: var(--x-faint); stroke-width: 1.5; }
.ax-agent-org-chart__chart g { transition: opacity .2s; }
.ax-agent-org-chart__chart [data-lit] path { stroke: var(--x-muted); }
.ax-agent-org-chart__line { stroke-dasharray: 1; animation: ax-agent-org-chart-draw .6s var(--x-ease) .25s backwards; }
.ax-agent-org-chart__chart [data-ask] path { stroke: var(--ui-aocc-p1, var(--x-amber)); }
.ax-agent-org-chart__chart [data-ask][data-new] .ax-agent-org-chart__line { animation: ax-agent-org-chart-draw 1.1s ease-in-out; }
.ax-agent-org-chart__chart .ax-agent-org-chart__light { stroke-width: 2.5; opacity: .4; stroke-dashoffset: calc(var(--l) - 1.4); animation: ax-agent-org-chart-light 2.4s ease-in-out infinite; }
.ax-agent-org-chart__card { position: absolute; display: grid; align-content: space-between; padding: 9px 10px 8px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 1px 2px rgb(0 0 0 / .04); cursor: pointer; transition: opacity .2s, box-shadow .2s, transform .25s var(--x-ease); animation: ax-agent-org-chart-grow .35s var(--x-ease) calc(var(--i) * 40ms) backwards; }
.ax-agent-org-chart__card:is(:hover, [data-open]) { transform: translateY(-1px); box-shadow: 0 0 0 1px var(--x-border2), 0 6px 14px -8px rgb(0 0 0 / .25); }
.ax-agent-org-chart__card:focus-visible { outline: 2px solid var(--x-ring, var(--x-blue)); outline-offset: 2px; }
.ax-agent-org-chart__card[data-asked] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-amber) 55%, transparent); }
.ax-agent-org-chart__card[data-new]::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: 0 0 0 2px var(--x-amber); opacity: 0; animation: ax-agent-org-chart-ring .8s ease-out 1.1s; pointer-events: none; }
[data-hot] > .ax-agent-org-chart__card:not([data-on]) { opacity: .4; }
.ax-agent-org-chart__who { display: flex; align-items: center; gap: 9px; min-width: 0; line-height: 16px; }
.ax-agent-org-chart__who > span:last-child { display: grid; min-width: 0; }
.ax-agent-org-chart__who b { font-weight: 550; }
.ax-agent-org-chart__who small { font-size: 12px; color: var(--x-muted); min-height: 16px; }
.ax-agent-org-chart__who small > :first-child { display: inline-grid; vertical-align: middle; margin: -2px 4px 0 0; }
.ax-agent-org-chart__face { display: grid; place-items: center; flex: none; border-radius: 50%; overflow: hidden; }
.ax-agent-org-chart__face img { width: 100%; height: 100%; object-fit: cover; }
.ax-agent-org-chart__foot { display: flex; align-items: center; gap: 6px; height: 20px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-org-chart__foot > i { width: 6px; height: 6px; border-radius: 50%; background: var(--x-faint); flex: none; }
.ax-agent-org-chart__foot[data-status="working"] > i { background: var(--x-blue); }
.ax-agent-org-chart__foot[data-status="waiting"] > i { background: var(--x-amber); }
.ax-agent-org-chart__foot[data-status="waiting"] { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
.ax-agent-org-chart__tools { display: flex; margin-left: auto; color: var(--x-muted); }
.ax-agent-org-chart__tools > span { display: grid; place-items: center; min-width: 18px; height: 18px; border-radius: 5px; font-size: 11px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); }
.ax-agent-org-chart__tools > span + span { margin-left: -4px; }
.ax-agent-org-chart__strip { position: relative; display: flex; align-items: center; gap: 5px; height: 22px; padding: 0 7px; margin: 0 -2px -2px; overflow: hidden; border-radius: var(--x-rs); font-size: 12px; font-weight: 500; color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); background: color-mix(in srgb, var(--x-amber) 13%, transparent); }
.ax-agent-org-chart__strip svg { flex: none; }
[data-new] > .ax-agent-org-chart__strip::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent, color-mix(in srgb, var(--x-surface) 70%, transparent), transparent); transform: translateX(-100%); animation: ax-agent-org-chart-sheen .9s ease 1.2s; }
.ax-agent-org-chart__info { display: grid; gap: 9px; font-size: 12px; line-height: 18px; }
.ax-agent-org-chart__info > p { color: var(--x-muted); }
.ax-agent-org-chart__info dl { margin: 0; }
.ax-agent-org-chart__info dl > div { display: flex; justify-content: space-between; gap: 14px; }
.ax-agent-org-chart__info dt { color: var(--x-muted); flex: none; }
.ax-agent-org-chart__info dd { margin: 0; text-align: right; }
.ax-agent-org-chart__ask { display: grid; gap: 7px; padding: 8px 10px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-amber) 10%, transparent); }
.ax-agent-org-chart__ask b { font-weight: 550; }
.ax-agent-org-chart__ask > div { display: flex; gap: 6px; }
@keyframes ax-agent-org-chart-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-org-chart-light { from { stroke-dashoffset: var(--l); } 60%, to { stroke-dashoffset: calc(var(--l) - 1.4); } }
@keyframes ax-agent-org-chart-grow { from { opacity: 0; transform: scale(.95); } }
@keyframes ax-agent-org-chart-ring { from { opacity: .9; } to { opacity: 0; transform: scale(1.09, 1.18); } }
@keyframes ax-agent-org-chart-sheen { to { transform: translateX(100%); } }
`;
