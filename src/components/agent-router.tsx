"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, clamp, roveKeys, toneColor, useBoxes, type Box } from "../lib/agent";
import { Icon, Live, Mark, Styles, cx, useReducedMotion, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type RouterAgent = {
  id: string;
  name: string;
  model?: string;
  /** The model maker's logo, before the model */
  modelLogo?: ReactNode;
  status?: "active" | "idle" | "offline";
  /** What it does right now */
  activity?: string;
  /** 0 to 1 */
  load?: number;
  /** Requests that wait for it besides the ones passed in */
  queue?: number;
  /** A person, for what the router is unsure about */
  human?: boolean;
  color?: string;
  /** In place of its pixel mark */
  logo?: ReactNode;
};
export type RouterRequest = {
  id: string;
  title: string;
  from?: string;
  /** Where it came in */
  channel?: "email" | "chat" | "ticket" | "call" | "slack";
  /** In place of the channel's icon */
  icon?: ReactNode;
  /** The first line of the message */
  preview?: string;
  status: "new" | "routing" | "routed" | "escalated" | "done";
  /** Id of the agent it goes to */
  to?: string;
  /** How sure the router is, 0 to 1 */
  confidence?: number;
  /** Every agent's score by id, 0 to 1 */
  scores?: Record<string, number>;
  /** Why it went there */
  reason?: string;
  /** Up to three */
  tags?: (string | { label: string; color?: string })[];
};
export type AgentRouterProps = {
  /** The one that sorts, in the middle */
  router: RouterAgent;
  /** Who it sends requests to */
  agents: RouterAgent[];
  /** Newest first */
  requests: RouterRequest[];
  /** lanes: the request on top, agents side by side with their queues; columns: requests, router and agents side by side */
  layout?: "lanes" | "columns";
  /** Requests shown on the left in columns */
  max?: number;
  /** Lists every agent in an open request; update its `to` and the light runs there */
  onReroute?: (request: RouterRequest, agentId: string) => void;
  /** A request was opened */
  onSelect?: (request: RouterRequest) => void;
  title?: string;
  className?: string;
};

const TINTS = ["blue", "purple", "green", "orange", "pink", "teal"];
const WORD = { new: "New", routing: "Routing", routed: "Routed", escalated: "Needs a person", done: "Done" }, TONE = { new: "gray", routing: "blue", routed: "green", escalated: "amber", done: "gray" };
const CHANNEL: Record<string, string> = { email: "M4 6h16v12H4zM4 7l8 6 8-6", chat: "M5 5h14v11h-8l-4 4v-4H5z", ticket: "M4 7h16v3.5a1.5 1.5 0 000 3V17H4v-3.5a1.5 1.5 0 000-3zM14 7v10", call: "M6 4h3l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v3a2 2 0 01-2 2A14 14 0 014 6a2 2 0 012-2z", slack: "M9 4v16M15 4v16M4 9h16M4 15h16" };
const percent = (n?: number) => (Number.isFinite(n) ? `${Math.round(clamp(n!, 0, 1) * 100)}%` : null);
type Run = { key: string; d: "in" | "out"; id: string; to?: string };

export function AgentRouter({ router, agents: givenAgents, requests: givenRequests, layout = "lanes", max = 4, onReroute, onSelect, title, className }: AgentRouterProps) {
  const root = useRef<HTMLDivElement>(null), map = useRef<HTMLDivElement>(null), anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(root, 760), reduced = useReducedMotion();
  const uniq = <T extends { id: string }>(list: T[]) => list.filter((x, i) => list.findIndex((o) => o.id === x.id) === i);
  const agents = uniq(givenAgents).map((a, i) => ({ ...a, tint: a.human ? "var(--ui-router-human, var(--aui-orange, #e8703a))" : toneColor(a.color ?? TINTS[i % TINTS.length]) })), requests = uniq(givenRequests);
  const bots = agents.filter((a) => !a.human), people = agents.filter((a) => a.human), agentOf = (id?: string) => agents.find((a) => a.id === id);
  const mode = width < Math.max(560, layout === "lanes" ? bots.length * 150 : 0) ? "narrow" : layout, lanes = mode === "lanes";
  const landed = (r: RouterRequest) => r.status === "routed" || r.status === "escalated" || r.status === "done", waits = (r: RouterRequest) => r.status === "escalated" || (landed(r) && !!agentOf(r.to)?.human && r.status !== "done");
  const reading = requests.find((r) => r.status === "routing"), fresh = requests.filter((r) => r.status === "new"), latest = requests.find(landed), about = reading ?? latest;
  const top = reading ?? fresh[fresh.length - 1] ?? latest, listed = lanes ? (top ? [top] : []) : requests.slice(0, Math.max(1, max)), escalated = requests.filter(waits);
  const mine = (a: RouterAgent) => requests.filter((r) => r.to === a.id && landed(r) && r.status !== "done"), count = (a: RouterAgent) => mine(a).length + (Number.isFinite(a.queue) ? a.queue! : 0);

  // A light for each step a request takes, compared with how it stood before
  const before = useRef<Map<string, string> | null>(null), [runs, setRuns] = useState<Run[]>([]), [said, setSaid] = useState(""), [arrived, setArrived] = useState<Set<string>>(new Set());
  const steps = requests.map((r) => `${r.id}\u0000${landed(r) ? `>${r.to ?? "?"}` : r.status}`).join("\n");
  useEffect(() => {
    const was = before.current, now = new Map(requests.map((r) => [r.id, landed(r) ? `>${r.to ?? "?"}` : r.status])); before.current = now;
    if (!was) return;
    const moved = requests.filter((r) => was.get(r.id) !== now.get(r.id) && (r.status === "routing" || landed(r)));
    if (!moved.length) return;
    const next = moved.map((r): Run => ({ key: `${r.id}${now.get(r.id)}`, id: r.id, d: r.status === "routing" ? "in" : "out", to: r.to })); setRuns(next); setArrived(new Set(next.filter((n) => n.d === "out").map((n) => n.id)));
    const news = moved.filter(landed).map((r) => { const a = agentOf(r.to); return r.status === "escalated" || a?.human ? `${r.title} needs ${a?.name ?? "a person"}` : `${r.title} went to ${a?.name ?? "nobody"}`; }); if (news.length) setSaid(news.join(". "));
    const timer = setTimeout(() => { setRuns([]); setArrived(new Set()); }, 1500); return () => clearTimeout(timer);
  }, [steps]); // eslint-disable-line react-hooks/exhaustive-deps

  const [openId, setOpenId] = useState<string | null>(null), [look, setLook] = useState<string | null>(null), [people1, setPeople] = useState(false), [tab, setTab] = useState("router");
  const boxes = useBoxes(map, [mode, bots.length, people.length, listed.map((r) => r.id).join(), requests.length, escalated.length > 0]);
  const open = requests.find((r) => r.id === openId), show = (r: RouterRequest, el: HTMLElement) => { if (openId === r.id) return setOpenId(null); anchor.current = el; setPeople(false); setOpenId(r.id); onSelect?.(r); };

  const bend = (x1: number, y1: number, x2: number, y2: number, axis: "x" | "y") => {
    const r = Math.min(11, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2), sx = Math.sign(x2 - x1), sy = Math.sign(y2 - y1);
    if (r < 0.5) return `M${x1} ${y1}L${x2} ${y2}`;
    if (axis === "y") { const m = (y1 + y2) / 2; return `M${x1} ${y1}V${m - sy * r}Q${x1} ${m} ${x1 + sx * r} ${m}H${x2 - sx * r}Q${x2} ${m} ${x2} ${m + sy * r}V${y2}`; }
    const m = (x1 + x2) / 2; return `M${x1} ${y1}H${m - sx * r}Q${m} ${y1} ${m} ${y1 + sy * r}V${y2 - sy * r}Q${m} ${y2} ${m + sx * r} ${y2}H${x2}`;
  };
  const line = (from: Box | undefined, to: Box | undefined, side: "in" | "out") => {
    if (!from || !to) return "";
    if (lanes) return bend(from.x + from.w / 2, from.y + from.h, to.x + to.w / 2, to.y, "y");
    if (mode === "columns") return bend(from.x + from.w, from.y + from.h / 2, to.x, to.y + to.h / 2, "x");
    // Narrow: a rail on the left that every card hangs from
    if (side === "in") { const x = to.x + 11, y = from.y + from.h / 2; return `M${from.x} ${y}H${x + 9}Q${x} ${y} ${x} ${y + 9}V${to.y}`; }
    const x = from.x + 11, y = to.y + to.h / 2; return `M${x} ${from.y + from.h}V${y - 9}Q${x} ${y} ${x + 9} ${y}H${to.x}`;
  };
  const R = boxes.router, human = lanes && R ? `M${R.x + R.w} ${R.y + R.h / 2}H${Math.min(width, R.x + R.w + 150)}` : "";
  const out = (id?: string) => { const a = agentOf(id); return lanes && (!a || a.human) ? (a ? human : "") : line(R, boxes[`a:${id}`], "out"); };
  const wires = [...listed.map((r) => ({ key: `r:${r.id}`, d: line(boxes[`r:${r.id}`], R, "in"), dim: !!look && r.to !== look })), ...(lanes ? bots : agents).map((a) => ({ key: `a:${a.id}`, d: line(R, boxes[`a:${a.id}`], "out"), dim: !!look && look !== a.id }))];

  const rove = (key: string) => ({ "data-rove": true, tabIndex: tab === key ? 0 : -1, onFocus: () => setTab(key) });
  const keys = roveKeys(map, "both"), escape = (e: KeyboardEvent) => { if (e.key === "Escape" && look) { e.stopPropagation(); setLook(null); } keys(e); };
  const channel = (r: RouterRequest) => r.icon ?? <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={CHANNEL[r.channel ?? "email"] ?? CHANNEL.email} /></svg>;
  const tags = (r: RouterRequest) => !!r.tags?.length && <span className="ax-agent-router__tags">{r.tags.slice(0, 3).map((t, i) => (typeof t === "string" ? <Tag key={i}>{t}</Tag> : <Tag key={i} tone={t.color ?? "gray"}>{t.label}</Tag>))}</span>;
  const card = (r: RouterRequest, queued: boolean) => {
    const to = agentOf(r.to), key = `${queued ? "q" : "r"}:${r.id}`;
    return <button key={key} type="button" {...rove(key)} data-node={queued ? undefined : key} className="ax-agent-router__request" data-queued={queued || undefined} data-new={(queued && arrived.has(r.id)) || undefined} data-dim={(!!look && r.to !== look) || undefined} aria-expanded={openId === r.id} aria-haspopup="dialog" onClick={(e) => show(r, e.currentTarget)}
      aria-label={`${r.title}${r.from ? `, from ${r.from}` : ""}: ${WORD[r.status]}${to && landed(r) ? `, to ${to.name}` : ""}${percent(r.confidence) ? `, ${percent(r.confidence)} sure` : ""}`}>
      <span className="ax-agent-router__tile">{channel(r)}</span>
      <span className="ax-agent-router__text"><b className="ax-cut" title={r.title}>{r.title}</b><small className={cx("ax-cut", r.status === "routing" && "ax-shimmer")} title={r.preview ?? r.from}>{queued ? r.from ?? r.preview : r.preview ?? r.from ?? WORD[r.status]}</small>{queued && tags(r)}</span>
      {!queued && <span className="ax-agent-router__state" data-status={r.status} style={{ color: landed(r) ? to?.tint : undefined }}>{r.status === "routing" ? <i /> : landed(r) && to ? to.human ? <Icon name="user" size={13} /> : <PixelMark id={to.id} color="currentColor" size={13} /> : null}<span className="ax-num">{landed(r) ? percent(r.confidence) ?? to?.name ?? WORD[r.status] : WORD[r.status]}</span></span>}
    </button>;
  };
  const agentCard = (a: (typeof agents)[number]) => {
    const n = count(a), hit = runs.some((x) => x.d === "out" && x.to === a.id), key = `a:${a.id}`, list = mine(a);
    return <div key={a.id} className="ax-agent-router__lane" data-dim={(!!look && look !== a.id) || undefined}>
      <button type="button" {...rove(key)} data-node={key} className="ax-agent-router__agent" data-hit={hit || undefined} aria-pressed={look === a.id} style={{ "--tint": a.tint } as CSSProperties} onClick={() => setLook(look === a.id ? null : a.id)} aria-label={[a.name, a.human ? "person" : a.model, a.activity ?? (a.status === "active" ? "Working" : a.status === "offline" ? "Offline" : "Idle"), `${n} in line`, percent(a.load) && `${percent(a.load)} busy`].filter(Boolean).join(", ")}>
        <span className="ax-agent-router__who">{a.logo ?? (a.human ? <Mark name={a.name} size={18}><Icon name="user" size={12} /></Mark> : <PixelMark id={a.id} color={a.tint} size={18} active={a.status === "active" || hit} />)}<b className="ax-cut" title={a.name}>{a.name}</b>{n > 0 && <span key={n} className="ax-num">{n}</span>}</span>
        <small className="ax-cut" title={a.activity}>{a.activity ?? (a.human ? "Takes what is unsure" : a.status === "offline" ? "Offline" : <>{a.modelLogo}{a.model ?? "Idle"}</>)}</small>
        <span className="ax-agent-router__load" aria-hidden="true"><i style={{ width: percent(a.load) ?? 0 }} /></span></button>
      {lanes && <div className="ax-agent-router__queue">{list.map((r) => card(r, true))}{!list.length && <p>{n ? `${n} in line` : "Nothing in line"}</p>}</div>}
    </div>;
  };
  const sure = about?.confidence, routing = requests.filter((r) => r.status === "routing").length, routed = requests.filter((r) => landed(r) && !waits(r)).length;
  return (
    <div ref={root} className={cx("ax ax-agent-router", className)}>
      <Styles id="agent-router" css={css} /><AgentStyles />
      {title && <header><b>{title}</b><span className="ax-num">{routing > 0 && <Tag tone="blue">{routing} routing</Tag>}{escalated.length > 0 && <Tag tone="amber">{escalated.length} {escalated.length === 1 ? "needs" : "need"} you</Tag>}<Tag>{routed} routed</Tag></span></header>}
      <div ref={map} className="ax-agent-router__map" data-mode={mode} onKeyDown={escape} role="group" aria-label={title ?? router.name}>
        <svg aria-hidden="true">
          {human && people.length > 0 && <><defs><linearGradient id={`ax-agent-router-fade-${router.id}`} gradientUnits="userSpaceOnUse" x1={R.x + R.w} x2={Math.min(width, R.x + R.w + 150)}><stop stopColor="var(--x-border2)" /><stop offset="1" stopColor="var(--x-border2)" stopOpacity="0" /></linearGradient></defs><path d={human} style={{ stroke: `url(#ax-agent-router-fade-${router.id})` }} /></>}
          {wires.map((w) => w.d && <path key={w.key} d={w.d} pathLength={1} className="ax-agent-router__wire" data-dim={w.dim || undefined} />)}
          {!reduced && runs.flatMap((run) => { const d = run.d === "in" ? line(boxes[`r:${run.id}`], R, "in") : out(run.to), tint = run.d === "in" ? "var(--x-blue)" : agentOf(run.to)?.tint; return d ? [0.14, 0.28, 0.44].map((l) => <path key={`${run.key}${l}`} d={d} pathLength={1} strokeDasharray={`${l} 3`} className="ax-agent-router__light" style={{ "--l": l, stroke: tint } as CSSProperties} />) : []; })}
        </svg>
        <div className="ax-agent-router__in">{listed.map((r) => card(r, false))}{!listed.length && <p data-node="none" className="ax-agent-router__none">No requests yet</p>}{(lanes ? fresh.filter((r) => r !== top).length : requests.length - listed.length) > 0 && <small className="ax-num">{lanes ? `${fresh.filter((r) => r !== top).length} more waiting` : `${requests.length - listed.length} more`}</small>}</div>
        <div className="ax-agent-router__mid">
          <button type="button" {...rove("router")} data-node="router" className="ax-agent-router__router" data-busy={!!reading || undefined} aria-label={[router.name, router.model, reading ? router.activity ?? `Reading ${reading.title}` : router.activity ?? "Waiting", percent(sure) && `${percent(sure)} sure`].filter(Boolean).join(", ")} onClick={() => setLook(null)}>
            <span className="ax-agent-router__who">{router.logo ?? <PixelMark id={router.id} color={router.color ?? "blue"} size={20} active={!!reading || router.status === "active"} />}<b className="ax-cut">{router.name}</b>{router.model && <small className="ax-cut">{router.modelLogo}{router.model}</small>}</span>
            <small className={cx("ax-cut", !!reading && "ax-shimmer")}>{reading ? router.activity ?? `Reading “${reading.title}”` : router.activity ?? "Waiting for requests"}</small>
            <span className="ax-agent-router__sure"><span><i style={{ width: percent(sure) ?? 0 }} /></span><span className="ax-num">{percent(sure) ?? "–"}</span></span></button>
          {lanes && people.length > 0 && R && <button type="button" {...rove("people")} className="ax-agent-router__human" data-hit={runs.some((x) => x.d === "out" && agentOf(x.to)?.human) || undefined} style={{ left: R.x + R.w + 26, top: R.y + R.h / 2 - 12 }} aria-haspopup="dialog" aria-expanded={people1} aria-label={`${people.map((p) => p.name).join(", ")}, ${escalated.length} ${escalated.length === 1 ? "request waits" : "requests wait"}`} onClick={(e) => { anchor.current = e.currentTarget; setOpenId(null); setPeople(!people1); }}><Icon name="user" size={12} />Human{escalated.length > 0 && <b key={escalated.length} className="ax-num">{escalated.length}</b>}</button>}
        </div>
        <div className="ax-agent-router__out" style={{ "--n": Math.max(1, bots.length) } as CSSProperties}>{(lanes ? bots : agents).map(agentCard)}{!agents.length && <p className="ax-agent-router__none">No agents yet</p>}</div>
      </div>
      <Popover open={people1} anchor={anchor} onClose={() => setPeople(false)} width={280} focusOnOpen aria-label="Waiting for a person"><div className="ax-agent-router__info"><b>{people.map((p) => p.name).join(", ")}</b>{!escalated.length && <p>Nothing waits</p>}{escalated.map((r) => <button key={r.id} type="button" className="ax-agent-router__pick" onClick={() => { setPeople(false); setOpenId(r.id); onSelect?.(r); }}>{channel(r)}<span className="ax-cut">{r.title}</span><span className="ax-num">{percent(r.confidence)}</span></button>)}</div></Popover>
      <Popover open={!!open} anchor={anchor} onClose={() => setOpenId(null)} width={296} focusOnOpen aria-label={open?.title}>
        {open && <div className="ax-agent-router__info"><div><Tag tone={TONE[open.status]}>{WORD[open.status]}</Tag>{tags(open)}</div><b>{open.title}</b>{open.from && <p>{open.from}</p>}{open.preview && <p className="ax-agent-router__preview">{open.preview}</p>}{open.reason && <p><span>Why:</span> {open.reason}</p>}
          {(onReroute || open.scores) && <ul aria-label={onReroute ? "Send it to" : "Scores"}>{(onReroute ? agents : agents.filter((a) => open.scores?.[a.id] !== undefined)).map((a) => ({ a, score: open.scores?.[a.id] })).sort((p, q) => (q.score ?? -1) - (p.score ?? -1)).map(({ a, score }) => { const on = open.to === a.id, row = <>{a.human ? <Icon name="user" size={14} /> : <PixelMark id={a.id} color={a.tint} size={14} />}<span className="ax-cut">{a.name}</span>{on && <Icon name="check" size={13} />}<span className="ax-agent-router__score"><i style={{ width: percent(score) ?? 0, background: a.tint }} /></span><span className="ax-num">{percent(score) ?? "–"}</span></>;
            return <li key={a.id}>{onReroute ? <button type="button" aria-current={on || undefined} aria-label={`${on ? "Went to" : "Send to"} ${a.name}${percent(score) ? `, ${percent(score)}` : ""}`} onClick={() => { if (!on) onReroute(open, a.id); setOpenId(null); }}>{row}</button> : <div>{row}</div>}</li>; })}</ul>}</div>}
      </Popover>
      <Live>{said}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-router { width: 100%; container-type: inline-size; }
.ax-agent-router > header { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 24px; margin-bottom: 14px; }
.ax-agent-router > header b { font-weight: 550; }
.ax-agent-router > header > span { display: flex; flex-wrap: wrap; gap: 5px; }
.ax-agent-router__map { position: relative; display: grid; }
.ax-agent-router__map > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-agent-router__map > svg path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; transition: opacity .2s; }
.ax-agent-router__wire { stroke-dasharray: 1; animation: ax-agent-router-draw .6s var(--x-ease) .1s backwards; }
.ax-agent-router__map [data-dim] { opacity: .3; }
.ax-agent-router__map > svg .ax-agent-router__light { stroke-width: 2.5; stroke-linecap: round; opacity: .42; stroke-dashoffset: calc(var(--l) - 1.6); animation: ax-agent-router-light .95s ease-in-out backwards; }
.ax-agent-router__map > div { position: relative; min-width: 0; }
.ax-agent-router__map button { text-align: left; }
.ax-agent-router__map button:focus-visible { outline-offset: 2px; }
.ax-agent-router small { font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-agent-router small > :is(span, svg, img):first-child { display: inline-grid; vertical-align: middle; margin: -2px 4px 0 0; }
.ax-agent-router :is(.ax-agent-router__request, .ax-agent-router__agent, .ax-agent-router__router) { border-radius: var(--x-rl); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 1px 2px rgb(0 0 0 / .04); transition: box-shadow .25s, opacity .2s; }
.ax-agent-router :is(.ax-agent-router__request, .ax-agent-router__agent):is(:hover, [aria-expanded="true"]) { box-shadow: 0 0 0 1px var(--x-border2), 0 4px 10px -5px rgb(0 0 0 / .2); }
.ax-agent-router__in { display: grid; gap: 8px; align-content: center; }
.ax-agent-router__in > small { padding: 0 4px; }
.ax-agent-router__none { padding: 14px; text-align: center; font-size: 12px; color: var(--x-muted); border: 1px dashed var(--x-border2); border-radius: var(--x-rl); }
.ax-agent-router__request { display: flex; align-items: center; gap: 9px; width: 100%; min-width: 0; height: 52px; padding: 0 11px 0 9px; animation: ax-in .3s var(--x-ease); }
.ax-agent-router__tile { display: grid; place-items: center; width: 28px; height: 28px; flex: none; border-radius: var(--x-r); color: var(--x-muted); background: var(--x-subtle); }
.ax-agent-router__text { display: grid; flex: 1; min-width: 0; line-height: 17px; }
.ax-agent-router b { font-weight: 550; }
.ax-agent-router__state { display: inline-flex; align-items: center; gap: 5px; flex: none; font-size: 12px; color: var(--x-muted); }
.ax-agent-router__state .ax-num { color: var(--x-muted); }
.ax-agent-router__state i { width: 10px; height: 10px; border-radius: 50%; border: 1.5px solid var(--x-blue); border-right-color: transparent; animation: ax-spin .8s linear infinite; }
.ax-agent-router__router { display: grid; gap: 5px; width: 100%; padding: 11px 13px; }
.ax-agent-router__router[data-busy] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-blue) 45%, transparent), 0 6px 16px -10px var(--x-blue); }
.ax-agent-router__who { display: flex; align-items: center; gap: 8px; min-width: 0; line-height: 20px; }
.ax-agent-router__who > :first-child { flex: none; }
.ax-agent-router__who small { margin-left: auto; }
.ax-agent-router__who > .ax-num { margin-left: auto; min-width: 18px; padding: 0 5px; border-radius: 9px; font-size: 12px; line-height: 18px; text-align: center; color: var(--x-muted); background: var(--x-subtle); animation: ax-in .25s var(--x-ease); }
.ax-agent-router__sure { display: flex; align-items: center; gap: 8px; font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-agent-router__sure > span:first-child, .ax-agent-router__load, .ax-agent-router__score { flex: 1; height: 3px; overflow: hidden; border-radius: 2px; background: var(--x-border); }
.ax-agent-router :is(.ax-agent-router__sure, .ax-agent-router__load, .ax-agent-router__score) i { display: block; height: 100%; border-radius: 2px; background: var(--x-blue); transition: width .5s var(--x-ease); }
.ax-agent-router__agent { position: relative; display: grid; gap: 4px; width: 100%; padding: 10px 11px; overflow: hidden; }
.ax-agent-router__agent > * { position: relative; }
.ax-agent-router__agent::before { content: ""; position: absolute; inset: 0; opacity: 0; background: linear-gradient(color-mix(in srgb, var(--tint) 28%, transparent), transparent 85%); transition: opacity .6s; }
.ax-agent-router__agent[data-hit] { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--tint) 60%, transparent); }
.ax-agent-router__agent[data-hit]::before { opacity: 1; transition: opacity .3s .5s; }
.ax-agent-router__agent[aria-pressed="true"] { box-shadow: 0 0 0 1.5px var(--tint); }
.ax-agent-router .ax-agent-router__load i { background: var(--tint); opacity: .7; }
.ax-agent-router__out { display: grid; }
.ax-agent-router__lane { min-width: 0; transition: opacity .2s; }
.ax-agent-router__lane[data-dim] [data-dim] { opacity: 1; }
[data-mode="lanes"] { row-gap: 34px; }
[data-mode="lanes"] > :is(.ax-agent-router__in, .ax-agent-router__mid) { width: min(320px, 46%); justify-self: center; }
[data-mode="lanes"] > .ax-agent-router__mid { position: static; }
[data-mode="lanes"] > .ax-agent-router__in > small { position: absolute; left: calc(100% + 10px); top: 18px; white-space: nowrap; }
[data-mode="lanes"] > .ax-agent-router__out { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 12px; }
.ax-agent-router__queue { display: grid; align-content: start; gap: 6px; height: 206px; margin-top: 6px; padding: 5px; overflow: hidden auto; scrollbar-width: none; border-radius: var(--x-rl); background: var(--x-subtle); mask-image: linear-gradient(#000 calc(100% - 30px), transparent); }
.ax-agent-router__queue p { padding: 14px 0; text-align: center; font-size: 12px; color: var(--x-muted); }
.ax-agent-router__request[data-queued] { height: auto; min-height: 46px; padding: 6px 9px; align-items: flex-start; border-radius: var(--x-r); }
.ax-agent-router__request[data-queued] .ax-agent-router__tile { width: 16px; height: 17px; background: none; }
.ax-agent-router__request[data-new] { animation: ax-agent-router-drop .45s var(--x-ease) .75s backwards; }
.ax-agent-router__tags { display: flex; gap: 4px; overflow: hidden; margin-top: 3px; }
.ax-agent-router .ax-agent-router__tags .ax-tag { height: 17px; line-height: 17px; padding: 0 5px; font-size: 11px; }
.ax-agent-router__human { position: absolute; display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); transition: box-shadow .3s; }
.ax-agent-router__human b { color: color-mix(in srgb, var(--aui-orange, #e8703a) 80%, var(--x-ink)); }
.ax-agent-router__human[data-hit] { box-shadow: 0 0 0 1.5px var(--ui-router-human, var(--aui-orange, #e8703a)), 0 0 16px -2px var(--ui-router-human, var(--aui-orange, #e8703a)); }
[data-mode="columns"] { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1fr); column-gap: 44px; align-items: center; }
[data-mode="columns"] > .ax-agent-router__out { gap: 10px; }
[data-mode="narrow"] { row-gap: 16px; }
[data-mode="narrow"] > .ax-agent-router__in { padding-left: 30px; }
[data-mode="narrow"] > .ax-agent-router__out { gap: 8px; padding-left: 30px; }
.ax-agent-router__info { display: grid; gap: 6px; font-size: 12px; line-height: 18px; }
.ax-agent-router__info > div { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.ax-agent-router__info > div .ax-agent-router__tags { margin: 0; }
.ax-agent-router__info > b { font-size: 13px; }
.ax-agent-router__info > p { color: var(--x-muted); }
.ax-agent-router__info > .ax-agent-router__preview { color: var(--x-ink); }
.ax-agent-router__info ul { margin: 4px -6px -4px !important; padding-top: 5px !important; border-top: 1px solid var(--x-border); }
.ax-agent-router__info li > *, .ax-agent-router__pick { display: flex; align-items: center; gap: 8px; width: 100%; height: 28px; padding: 0 6px; border-radius: var(--x-rs); text-align: left; }
.ax-agent-router__info button:hover { background: var(--x-hover); }
.ax-agent-router__info :is(li > *, .ax-agent-router__pick) > .ax-cut { flex: 1; }
.ax-agent-router__info li svg { flex: none; }
.ax-agent-router__info li .ax-num { width: 32px; text-align: right; color: var(--x-muted); }
.ax-agent-router__score { flex: 0 0 60px; }
@keyframes ax-agent-router-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-router-light { from { stroke-dashoffset: var(--l); } to { stroke-dashoffset: calc(var(--l) - 1.6); } }
@keyframes ax-agent-router-drop { from { opacity: 0; transform: translateY(-18px); } }
`;
