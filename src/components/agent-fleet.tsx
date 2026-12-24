"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, clamp, formatDuration, formatMoney, roveKeys, useNow } from "../lib/agent";
import { AxButton, Fold, Icon, Live, Styles, cx, useControllable, useReducedMotion, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type FleetStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";
export type FleetStep = {
  title: string;
  /** Done when left out */
  status?: "queued" | "running" | "waiting" | "done" | "failed" | "skipped";
  tool?: ReactNode;
  /** How long it took, in ms or as text */
  took?: number | string;
};
export type FleetAgent = {
  id: string;
  name: string;
  task: string;
  model?: string;
  avatar?: ReactNode;
  /** Small marks before the task */
  tools?: ReactNode[];
  status: FleetStatus;
  /** Sub-agents: the tasks it worked through, in a small window */
  steps?: FleetStep[];
  /** Its own cost; the sub-agents are added up */
  cost?: number;
  /** Epoch ms */
  started?: number;
  ended?: number;
  /** What a waiting one needs you to decide */
  ask?: string;
  /** What went wrong for a failed one */
  error?: string;
  children?: FleetAgent[];
};
export type AgentFleetProps = {
  /** The main agents, each with its sub-agents */
  agents: FleetAgent[];
  /** Id of the main agent whose tree is open; null folds them all */
  open?: string | null;
  /** The first agent when left out */
  defaultOpen?: string | null;
  onOpenChange?: (id: string | null) => void;
  /** An answer for a sub-agent that needs you or failed; update its status in your data */
  onResolve?: (agent: FleetAgent, action: "approve" | "reject" | "retry" | "dismiss") => void;
  /** A click on a sub-agent */
  onSelect?: (agent: FleetAgent) => void;
  /** The clock for running times, in epoch ms */
  now?: number;
  formatCost?: (amount: number) => string;
  title?: string;
  className?: string;
};

const STATUS: Record<FleetStatus, string> = { queued: "Queued", running: "Running", waiting: "Needs you", done: "Done", failed: "Failed", stopped: "Stopped" };
const STEP = { queued: "Queued", running: "Running", waiting: "Needs you", done: "Done", failed: "Failed", skipped: "Skipped" };
const MAIN = 84, SUB = 62, GAP = 10, SIDE = 46, IN = 22;
type Row = { agent: FleetAgent; depth: number; parent: number };
const flat = (list: FleetAgent[] = [], depth = 0, parent = -1, out: Row[] = [], seen = new Set<string>()) => { list.forEach((agent) => { if (seen.has(agent.id)) return; seen.add(agent.id); const i = out.push({ agent, depth, parent }) - 1; flat(agent.children, depth + 1, i, out, seen); }); return out; };
const spent = (a: FleetAgent): number => (Number.isFinite(a.cost) ? a.cost! : 0) + flat(a.children).reduce((n, r) => n + (Number.isFinite(r.agent.cost) ? r.agent.cost! : 0), 0);
const top = (i: number) => i * (SUB + GAP);

/** The most urgent thing under a main agent */
function phrase(a: FleetAgent) {
  const all = flat(a.children).map((r) => r.agent), n = (s: FleetStatus) => all.filter((x) => x.status === s).length;
  const through = all.filter((x) => ["done", "failed", "stopped"].includes(x.status)).length, share = all.length ? through / all.length : a.status === "done" ? 1 : 0;
  const text = a.status === "waiting" ? "Needs you" : n("waiting") ? `${n("waiting")} ${n("waiting") === 1 ? "needs" : "need"} you` : a.status === "failed" ? "Failed" : n("failed") ? `${n("failed")} failed` : n("running") ? `${n("running")}/${all.length} running` : all.length && through === all.length ? "All done" : STATUS[a.status];
  return { text, share };
}
const Pie = ({ share }: { share: number }) => <svg className="ax-agent-fleet__pie" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.500" /><circle cx="8" cy="8" r="2" pathLength={1} strokeDasharray={`${share} 1`} /></svg>;

export function AgentFleet({ agents, open: openProp, defaultOpen, onOpenChange, onResolve, onSelect, now: nowProp, formatCost = (n) => formatMoney(n), title = "Agents", className }: AgentFleetProps) {
  const uid = useId();
  const body = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useControllable<string | null>(openProp, defaultOpen === undefined ? agents[0]?.id ?? null : defaultOpen, onOpenChange);
  const reduced = useReducedMotion();
  const [stop, setStop] = useState<string | null>(null);
  const all = agents.flatMap((a) => [a, ...flat(a.children).map((r) => r.agent)]);
  const real = useNow(nowProp === undefined && all.some((a) => a.status === "running" && a.started !== undefined)), now = nowProp ?? real;
  const depth = Math.max(0, ...agents.flatMap((a) => flat(a.children).map((r) => r.depth)));
  const wide = useWidth(body, 720) >= 520 + SIDE + depth * IN;
  // The open tree leaves first, then the next one draws itself
  const [shown, setShown] = useState(open), leaving = shown !== open && shown !== null;
  useEffect(() => { if (shown === open) return; const t = setTimeout(() => setShown(open), reduced || shown === null ? 0 : 260); return () => clearTimeout(t); }, [open, shown, reduced]);

  const n = (s: FleetStatus) => all.filter((a) => a.status === s).length;
  const total = agents.reduce((sum, a) => sum + spent(a), 0);
  const sum = [`${all.length} ${all.length === 1 ? "agent" : "agents"}`, n("running") && `${n("running")} running`, n("waiting") && `${n("waiting")} ${n("waiting") === 1 ? "needs" : "need"} you`].filter(Boolean).join(" · ");
  const time = (a: FleetAgent) => (Number.isFinite(a.started) ? formatDuration(Math.max(0, (a.ended ?? now) - a.started!)) : undefined);
  const current = agents.find((a) => a.id === stop)?.id ?? agents.find((a) => a.id === open)?.id ?? agents[0]?.id;
  const tree = (a: FleetAgent, side: boolean) => {
    const rows = flat(a.children), i = agents.indexOf(a), h = top(rows.length) - GAP, column = agents.length * (MAIN + GAP) - GAP, mid = i * (MAIN + GAP) + MAIN / 2;
    const y = side ? clamp(mid - h / 2, 0, Math.max(0, column - h)) : 0, left = side ? SIDE : IN;
    return (
      <div className="ax-agent-fleet__tree" data-leaving={leaving || undefined} style={{ marginTop: side ? y : GAP, height: rows.length ? h : 40 }} key={a.id}>
        <svg aria-hidden="true" className="ax-agent-fleet__lines">
          {rows.map((r, k) => {
            const x = left + r.depth * IN, to = top(k) + SUB / 2;
            const d = r.parent >= 0 ? `M${x - IN + 11} ${top(r.parent) + SUB}V${to - 8}q0 8 8 8H${x}` : side ? (Math.abs(mid - y - to) < 1 ? `M0 ${to}H${x}` : `M0 ${mid - y}C${SIDE * 0.55} ${mid - y} ${SIDE * 0.45} ${to} ${x} ${to}`) : `M11 ${-GAP}V${to - 8}q0 8 8 8H${x}`;
            return <path key={r.agent.id} d={d} pathLength={1} data-muted={["queued", "stopped"].includes(r.agent.status) || undefined} style={{ "--i": k } as CSSProperties} />;
          })}
        </svg>
        {rows.length ? <ul role="tree" aria-label={`Sub-agents of ${a.name}`} id={`${uid}-${a.id}`}>
          {rows.map((r, k) => <SubCard key={r.agent.id} agent={r.agent} level={r.depth + 1} style={{ top: top(k), left: left + r.depth * IN, "--i": k, "--n": rows.length } as CSSProperties} time={time(r.agent)} cost={formatCost} onSelect={onSelect} onResolve={onResolve} />)}
        </ul> : <p id={`${uid}-${a.id}`} className="ax-muted ax-agent-fleet__none" style={{ paddingLeft: left }}>No sub-agents yet</p>}
      </div>
    );
  };
  const opened = agents.find((a) => a.id === shown);

  return (
    <div className={cx("ax ax-agent-fleet", className)}>
      <Styles id="agent-fleet" css={css} /><AgentStyles />
      <div className="ax-agent-fleet__head"><b>{title}</b><span className="ax-num ax-muted ax-cut">{sum}</span><span className={cx("ax-num ax-agent-fleet__total", n("running") > 0 && "ax-shimmer")}>{formatCost(total)}</span><Live>{`${sum}, ${formatCost(total)}`}</Live></div>
      <div ref={body} className="ax-agent-fleet__body" data-wide={wide || undefined}>
        <ul className="ax-agent-fleet__mains" aria-label="Main agents">
          {agents.map((a) => {
            const p = phrase(a), is = open === a.id;
            return (
              <li key={a.id}>
                <button type="button" data-rove tabIndex={a.id === current ? 0 : -1} aria-expanded={is} aria-controls={shown === a.id ? `${uid}-${a.id}` : undefined} className="ax-agent-fleet__main" data-dim={(open !== null && agents.some((x) => x.id === open) && !is) || undefined} onFocus={() => setStop(a.id)} onKeyDown={roveKeys(body, "y")} onClick={() => setOpen(is ? null : a.id)}>
                  <span className="ax-agent-fleet__name">{a.avatar ? <span className="ax-agent-fleet__avatar">{a.avatar}</span> : <PixelMark id={a.id} size={18} active={a.status === "running"} />}<b className="ax-cut">{a.name}</b>{a.model && <small className="ax-cut">{a.model}</small>}</span>
                  <Task agent={a} />
                  <span className="ax-agent-fleet__meta ax-num"><Pie share={p.share} /><span className="ax-cut">{p.text}</span><span>{[time(a), formatCost(spent(a))].filter(Boolean).join(" · ")}</span></span>
                </button>
                {!wide && <Fold open={shown === a.id && !leaving}>{shown === a.id && tree(a, false)}</Fold>}
              </li>
            );
          })}
          {!agents.length && <li className="ax-muted ax-agent-fleet__none">No agents yet</li>}
        </ul>
        {wide && <div className="ax-agent-fleet__side">{opened && tree(opened, true)}</div>}
      </div>
    </div>
  );
}
const Task = ({ agent: a }: { agent: FleetAgent }) => <span className="ax-agent-fleet__task">{a.tools && a.tools.length > 0 && <span className="ax-agent-fleet__tools" aria-hidden="true">{a.tools.slice(0, 4).map((t, i) => <i key={i}>{t}</i>)}</span>}<span className="ax-cut" title={a.task}>{a.task}</span></span>;

function SubCard({ agent: a, level, style, time, cost, onSelect, onResolve }: { agent: FleetAgent; level: number; style: CSSProperties; time?: string; cost: (n: number) => string; onSelect?: AgentFleetProps["onSelect"]; onResolve?: AgentFleetProps["onResolve"] }) {
  const card = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const urgent = !!onResolve && (a.status === "waiting" || a.status === "failed"), window = urgent || !!a.steps?.length, can = window || !!onSelect;
  const press = () => { if (window) setOpen(!open); onSelect?.(a); };
  const answer = (action: "approve" | "reject" | "retry" | "dismiss") => { setOpen(false); onResolve!(a, action); card.current?.focus(); };
  return (
    <li role="none" style={style} className="ax-agent-fleet__sub">
      <div ref={card} role="treeitem" aria-level={level} aria-label={`${a.name}, ${STATUS[a.status]}`} aria-haspopup={window ? "dialog" : undefined} aria-expanded={window ? open : undefined} tabIndex={can ? 0 : undefined} data-can={can || undefined} data-status={a.status} className="ax-agent-fleet__card" onClick={can ? press : undefined}
        onKeyDown={(e) => { if (can && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); press(); } }}>
        <span className="ax-agent-fleet__name">{a.avatar ? <span className="ax-agent-fleet__avatar">{a.avatar}</span> : <PixelMark id={a.id} size={15} active={a.status === "running"} />}<b className="ax-cut">{a.name}</b><span className={cx("ax-agent-fleet__status", a.status === "running" && "ax-shimmer")}>{STATUS[a.status]}</span></span>
        <span className="ax-agent-fleet__line"><Task agent={a} /><span className="ax-num ax-agent-fleet__nums">{[time, Number.isFinite(a.cost) && cost(a.cost!)].filter(Boolean).join(" · ")}</span>{urgent && <AxButton tabIndex={-1} aria-hidden="true" tone="secondary">{a.status === "waiting" ? "Answer" : "Resolve"}</AxButton>}</span>
      </div>
      <Popover open={open && window} onClose={() => setOpen(false)} anchor={card} width={270} aria-label={`Tasks of ${a.name}`} unstyled className="ax-agent-fleet__window" onKeyDown={(e) => e.stopPropagation()}>
        {urgent && <div className="ax-agent-fleet__ask"><p>{a.status === "waiting" ? a.ask ?? `${a.name} needs your go-ahead` : a.error ?? `${a.name} failed`}</p><div>{a.status === "waiting" ? <><AxButton tone="primary" onClick={() => answer("approve")}>Approve</AxButton><AxButton tone="secondary" onClick={() => answer("reject")}>Reject</AxButton></> : <><AxButton tone="primary" onClick={() => answer("retry")}>Retry</AxButton><AxButton tone="secondary" onClick={() => answer("dismiss")}>Dismiss</AxButton></>}</div></div>}
        {a.steps && a.steps.length > 0 && <ol>{a.steps.map((s, i) => { const st = s.status ?? "done"; return <li key={i} data-status={st} style={{ "--i": i } as CSSProperties}><span className="ax-agent-fleet__glyph">{st === "done" ? <Icon name="check" size={13} strokeWidth={2.25} /> : st === "failed" ? <Icon name="close" size={13} strokeWidth={2.25} /> : <Pie share={st === "running" ? 0.5 : 0} />}</span><span className="ax-cut" title={s.title}>{s.title}</span>{s.tool && <i>{s.tool}</i>}<em className={cx("ax-num", st === "running" && "ax-shimmer")}>{st === "done" ? (typeof s.took === "number" ? formatDuration(s.took) : s.took) : STEP[st]}</em></li>; })}</ol>}
      </Popover>
    </li>
  );
}

const css = /* css */ `
.ax-agent-fleet { --link: var(--ui-agfc-link, color-mix(in srgb, var(--x-blue) 55%, var(--x-surface))); width: 100%; container-type: inline-size; }
.ax-agent-fleet__head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; font-size: 12px; }
.ax-agent-fleet__head b { font-size: 13px; font-weight: 600; flex: none; }
.ax-agent-fleet__total { margin-left: auto; font-size: 13px; font-weight: 550; }
.ax-agent-fleet__body[data-wide] { display: grid; grid-template-columns: minmax(230px, 5fr) 7fr; align-items: start; }
.ax-agent-fleet__mains { display: grid; }
.ax-agent-fleet__mains > li { margin-bottom: ${GAP}px; }
.ax-agent-fleet__mains > li:last-child { margin-bottom: 0; }
.ax-agent-fleet__main { display: grid; align-content: center; gap: 2px; width: 100%; height: ${MAIN}px; padding: 0 12px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); transition: opacity .25s, box-shadow .2s; }
.ax-agent-fleet__main[data-dim]:not(:hover, :focus-visible) { opacity: var(--ui-agfc-dim, .5); }
.ax-agent-fleet__main[aria-expanded="true"] { box-shadow: 0 0 0 1.5px var(--link); }
.ax-agent-fleet__name { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ax-agent-fleet__name b { font-weight: 550; flex: 0 1 auto; }
.ax-agent-fleet__name small { font-size: 12px; color: var(--x-faint); margin-left: auto; }
.ax-agent-fleet__avatar { display: grid; place-items: center; width: 18px; height: 18px; flex: none; }
.ax-agent-fleet__task { display: flex; align-items: center; gap: 6px; min-width: 0; color: var(--x-muted); font-size: 12px; }
.ax-agent-fleet__tools { display: flex; flex: none; }
.ax-agent-fleet__tools i { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 4px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); overflow: hidden; }
.ax-agent-fleet__tools i + i { margin-left: -5px; }
.ax-agent-fleet__meta { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-fleet__meta > :last-child { margin-left: auto; }
.ax-agent-fleet__pie { flex: none; color: var(--x-faint); transform: rotate(-90deg); }
.ax-agent-fleet__pie circle { fill: none; stroke: currentColor; stroke-width: 1.5; }
.ax-agent-fleet__pie circle + circle { stroke-width: 4; transition: stroke-dasharray .5s var(--x-ease); }
.ax-agent-fleet__tree { position: relative; transition: margin-top .4s var(--x-ease), height .4s var(--x-ease); }
.ax-agent-fleet__lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-agent-fleet__lines path { fill: none; stroke: var(--link); stroke-width: 1.5; stroke-dasharray: 1; animation: ax-agent-fleet-draw .45s var(--x-ease) calc(var(--i) * 45ms) backwards; transition: stroke-dashoffset .2s ease-in; }
.ax-agent-fleet__lines path[data-muted] { stroke: var(--x-border2); }
.ax-agent-fleet__tree[data-leaving] path { stroke-dashoffset: 1; }
.ax-agent-fleet__sub { position: absolute; right: 1px; height: ${SUB}px; transition: opacity .16s ease-in calc((var(--n) - var(--i) - 1) * 18ms), transform .16s ease-in calc((var(--n) - var(--i) - 1) * 18ms); animation: ax-agent-fleet-rise .4s var(--x-ease) calc(.12s + var(--i) * 45ms) backwards; }
.ax-agent-fleet__tree[data-leaving] .ax-agent-fleet__sub { opacity: 0; transform: translateY(4px); }
.ax-agent-fleet__card { display: grid; align-content: center; gap: 1px; height: 100%; padding: 0 10px 0 12px; border-radius: calc(var(--x-rl) - 2px); background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-agent-fleet__card[data-can] { cursor: pointer; }
.ax-agent-fleet__card[data-can]:hover { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-agent-fleet__card:is([data-status="queued"], [data-status="stopped"]) > * { opacity: .6; }
.ax-agent-fleet__status { margin-left: auto; flex: none; font-size: 12px; color: var(--x-muted); }
.ax-agent-fleet__card[data-status="waiting"] .ax-agent-fleet__status { color: color-mix(in srgb, var(--x-amber) 75%, var(--x-ink)); font-weight: 550; }
.ax-agent-fleet__card[data-status="failed"] .ax-agent-fleet__status { color: var(--x-danger); font-weight: 550; }
.ax-agent-fleet__line { display: flex; align-items: center; gap: 8px; min-width: 0; height: 24px; }
.ax-agent-fleet__line .ax-agent-fleet__task { flex: 1; }
.ax-agent-fleet__nums { font-size: 12px; color: var(--x-faint); white-space: nowrap; }
.ax-agent-fleet .ax-agent-fleet__line .ax-btn { height: 22px; padding: 0 8px; font-size: 12px; }
.ax-agent-fleet .ax-agent-fleet__none { padding: 10px 0; }
.ax-agent-fleet__window { padding: 10px 12px; border: 0; border-radius: var(--x-rl); background: var(--x-overlay); color: var(--x-ink); box-shadow: var(--x-pop); outline: 0; }
.ax-agent-fleet__ask > div { display: flex; gap: 6px; margin-top: 8px; }
.ax-agent-fleet__ask + ol { margin-top: 10px; padding-top: 6px; border-top: 1px solid var(--x-border); }
.ax-agent-fleet__window li { display: flex; align-items: center; gap: 8px; height: 26px; font-size: 12px; animation: ax-in .3s var(--x-ease) calc(var(--i) * 40ms) backwards; }
.ax-agent-fleet__window li .ax-cut { flex: 1; }
.ax-agent-fleet__window li:is([data-status="queued"], [data-status="skipped"]) { color: var(--x-faint); }
.ax-agent-fleet__window li i { display: grid; width: 14px; height: 14px; }
.ax-agent-fleet__window em { font-style: normal; color: var(--x-muted); }
.ax-agent-fleet__window li:is([data-status="failed"], [data-status="waiting"]) em { font-weight: 600; color: var(--x-ink); }
.ax-agent-fleet__glyph { display: grid; place-items: center; width: 14px; color: var(--x-muted); }
@keyframes ax-agent-fleet-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-fleet-rise { from { opacity: 0; transform: translateY(8px); } }
@container (max-width: 420px) { .ax-agent-fleet__nums { display: none; } }
`;
