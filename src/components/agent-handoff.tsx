"use client";
import { branch as route } from "../lib/branch";
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { AgentStyles, PixelMark, useBoxes, type Box } from "../lib/agent";
import { AxButton, Fold, Icon, Live, Styles, cx, useReducedMotion, useWidth, type IconName } from "../lib/core";

export type HandoffAgent = {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
  /** What it is for */
  description?: string;
};
export type HandoffItem = {
  id: string;
  label: string;
  kind?: "file" | "source" | "fact" | "decision" | "note";
  /** It did not make it to the next agent */
  lost?: boolean;
  /** Why it got lost */
  why?: string;
};
export type Handoff = {
  id: string;
  /** Agent id */
  from: string;
  /** Agent id */
  to: string;
  /** The task's title */
  task: string;
  items: HandoffItem[];
};
export type HandoffTask = {
  id: string;
  title: string;
  logo?: ReactNode;
  status: "todo" | "working" | "done" | "warning";
  /** Id of the agent that is on it */
  agent?: string;
  note?: string;
};
export type AgentHandoffProps = {
  /** In relay order */
  agents: HandoffAgent[];
  /** What was handed over, the latest last; a new id sends light along its lines */
  handoffs: Handoff[];
  /** Every task; handoffs refer to them by title */
  tasks?: HandoffTask[];
  /** A handoff card was given to an agent further down the relay */
  onAssign?: (task: HandoffTask, agent: HandoffAgent) => void;
  /** Adds "Add back" to a lost item */
  onRestore?: (handoff: Handoff, item: HandoffItem) => void;
  className?: string;
};

const KIND: Record<string, IconName> = { file: "file", source: "globe", fact: "bulb", decision: "check", note: "pencil" };
const STATUS = { todo: "Up next", working: "Working", done: "Done", warning: "Needs a look" };
const MARK = { todo: "M12 20a8 8 0 100-16 8 8 0 000 16z", working: "M12 20a8 8 0 100-16 8 8 0 000 16zM12 8v4l3 2", done: "M5 12.500l4.500 4.500L19 7.500", warning: "M12 4l9.500 16h-19zM12 10v4M12 17v.01" };
const Status = ({ status }: { status: HandoffTask["status"] }) => <span className="ax-agent-handoff__status" data-status={status}><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={MARK[status]} /></svg><span>{STATUS[status]}</span></span>;

export function AgentHandoff({ agents, handoffs, tasks = [], onAssign, onRestore, className }: AgentHandoffProps) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null), relay = useRef<HTMLDivElement>(null);
  const flat = useWidth(root, 760) >= Math.max(560, agents.length * 184), reduced = useReducedMotion();
  const boxes = useBoxes(relay, [agents, handoffs.length, flat]);
  const [old, setOld] = useState(() => new Set(handoffs.map((h) => h.id)));
  const [open, setOpen] = useState<string | null>(null), [why, setWhy] = useState<string | null>(null);
  const [held, setHeld] = useState<{ id: string; dx: number; dy: number; drag: boolean; over?: string } | null>(null);
  const press = useRef<{ x: number; y: number; id: string; moved: boolean } | null>(null), swallow = useRef(false);
  const [said, setSaid] = useState("");
  const index = (id: string) => agents.findIndex((a) => a.id === id);
  const column = (h: Handoff) => { const to = index(h.to), from = index(h.from); return to > 0 ? to - 1 : from >= 0 ? Math.min(from, agents.length - 2) : -1; };
  const task = (title: string): HandoffTask | undefined => tasks.find((t) => t.title === title);
  const lifted = handoffs.find((h) => h.id === held?.id), can = (agent: string) => !!lifted && index(agent) > column(lifted);
  const name = (id: string) => agents.find((a) => a.id === id)?.name ?? id;

  useEffect(() => {
    const fresh = handoffs.filter((h) => !old.has(h.id));
    if (!fresh.length) return;
    const h = fresh[fresh.length - 1], lost = h.items.filter((i) => i.lost).length;
    setSaid(`${name(h.from)} handed ${h.task} to ${name(h.to)}${lost ? `, ${lost} lost` : ""}`);
    const timer = setTimeout(() => setOld(new Set(handoffs.map((x) => x.id))), 1700);
    return () => clearTimeout(timer);
  }, [handoffs, old]); // eslint-disable-line react-hooks/exhaustive-deps

  const give = (h: Handoff, agent: HandoffAgent) => { setHeld(null); setOpen(null); onAssign?.(task(h.task) ?? { id: h.id, title: h.task, status: "working" }, agent); setSaid(`Gave ${h.task} to ${agent.name}`); };
  const target = (x: number, y: number) => [...(relay.current?.querySelectorAll<HTMLElement>("[data-agent]") ?? [])].find((el) => { const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; })?.dataset.agent;
  const down = (e: PointerEvent, id: string) => { if (!onAssign || e.button !== 0 || e.pointerType === "touch") return; press.current = { x: e.clientX, y: e.clientY, id, moved: false }; };
  const move = (e: PointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6)) return;
    if (!p.moved) { p.moved = true; e.currentTarget.setPointerCapture?.(e.pointerId); }
    setHeld({ id: p.id, dx: e.clientX - p.x, dy: e.clientY - p.y, drag: true, over: target(e.clientX, e.clientY) });
  };
  const up = (e: PointerEvent) => {
    const p = press.current; press.current = null;
    if (!p?.moved) return;
    swallow.current = true; setTimeout(() => (swallow.current = false));
    const h = handoffs.find((x) => x.id === p.id), agent = agents.find((a) => a.id === target(e.clientX, e.clientY));
    setHeld(null);
    if (h && agent && index(agent.id) > column(h)) give(h, agent);
  };

  const path = (i: number) => {
    const a: Box | undefined = boxes[`a${i}`], c: Box | undefined = boxes[`c${i}`], b: Box | undefined = boxes[`a${i + 1}`];
    if (!a || !b || !c) return ["", ""];
    const mid = c.x + c.w / 2;
    if (!flat) return [`M${mid} ${a.y + a.h}V${c.y}`, `M${mid} ${c.y + c.h}V${b.y}`];
    return [
      route(a.x + a.w / 2, a.y + a.h, mid - 12, c.y),
      route(mid + 12, c.y, b.x + b.w / 2, b.y + b.h),
    ];
  };
  const agentCard = (a: HandoffAgent, i: number) => {
    const mine = tasks.filter((t) => t.agent === a.id && t.status !== "todo"), now = mine.find((t) => t.status === "working") ?? mine[mine.length - 1];
    const waiting = i === 0 ? tasks.filter((t) => t.status === "todo") : [], line = now ?? waiting[0], id = `agent:${a.id}`, ok = can(a.id);
    return (
      <div key={a.id} data-node={`a${i}`} data-agent={a.id} style={flat ? { gridColumn: `${2*i+1} / span 2`, gridRow: 1 } : undefined} className="ax-agent-handoff__agent" data-can={ok || undefined} data-over={(ok && held?.over === a.id) || undefined} data-past={(lifted && !ok) || undefined}>
        <div className="ax-agent-handoff__name">{a.avatar ? <span className="ax-agent-handoff__avatar">{a.avatar}</span> : <PixelMark id={a.id} size={18} active={now?.status === "working"} />}<b className="ax-cut" title={a.name}>{a.name}</b>{a.model && <small className="ax-cut">{a.model}</small>}</div>
        {a.description && <p className="ax-cut" title={a.description}>{a.description}</p>}
        {line ? <button type="button" className="ax-agent-handoff__task" aria-expanded={open === id} aria-controls={`${uid}-${id}`} onClick={() => setOpen(open === id ? null : id)}>{line.logo && <span className="ax-agent-handoff__logo">{line.logo}</span>}<span className="ax-cut" title={line.title}>{line.title}</span><Status status={line.status} /></button> : <p className="ax-agent-handoff__task ax-muted">Nothing yet</p>}
        {line && <Fold open={open === id} id={`${uid}-${id}`}><div className="ax-agent-handoff__note">{line.note ?? (line.status === "todo" ? "Waiting to start" : STATUS[line.status])}
          {waiting.filter((t) => t !== line).length > 0 && <ul aria-label="Waiting tasks">{waiting.filter((t) => t !== line).map((t) => <li key={t.id} className="ax-cut">{t.title}</li>)}</ul>}</div></Fold>}
        {ok && !held?.drag && <button type="button" className="ax-agent-handoff__take" aria-label={`Give ${lifted!.task} to ${a.name}`} onClick={() => give(lifted!, a)} />}
      </div>
    );
  };
  const handoffCard = (h: Handoff) => {
    const t = task(h.task), is = open === h.id, lost = h.items.filter((i) => i.lost), kept = h.items.length - lost.length, up1 = held?.id === h.id;
    return (
      <li key={h.id} className="ax-agent-handoff__card" data-new={!old.has(h.id) || undefined} data-held={up1 || undefined} data-drag={(up1 && held.drag) || undefined} style={up1 && held.drag ? { transform: `translate(${held.dx}px, ${held.dy}px)` } : undefined}
        onPointerDown={(e) => down(e, h.id)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; setHeld(null); }}>
        <button type="button" className="ax-agent-handoff__main" aria-expanded={is} aria-controls={`${uid}-${h.id}`} aria-label={`${h.task}, ${name(h.from)} to ${name(h.to)}, ${kept} passed on${lost.length ? `, ${lost.length} lost` : ""}`} onClick={(e) => { if (swallow.current) return; if (e.detail > 1 && onAssign) { setHeld(up1 ? null : { id: h.id, dx: 0, dy: 0, drag: false }); setSaid(up1 ? "" : `Picked up ${h.task}. Choose an agent further on.`); } else if (up1) setHeld(null); else setOpen(is ? null : h.id); }}
          onKeyDown={(e) => { if (e.key.toLowerCase() === "m" && onAssign) setHeld(up1 ? null : { id: h.id, dx: 0, dy: 0, drag: false }); }}>
          <span className="ax-agent-handoff__title">{t?.logo && <span className="ax-agent-handoff__logo">{t.logo}</span>}<b className="ax-cut" title={h.task}>{h.task}</b>{t && <Status status={t.status} />}</span>
          <span className="ax-agent-handoff__line ax-cut">{kept ? h.items.filter((i) => !i.lost).map((i) => i.label).join(", ") : "Nothing was passed on"}</span>
          <span className="ax-agent-handoff__line ax-num" data-lost={lost.length > 0 || undefined}>{lost.length ? `${lost.length} lost on the way` : `${kept} passed on`}</span>
        </button>
        <Fold open={is} id={`${uid}-${h.id}`}>
          <ul className="ax-agent-handoff__items" aria-label={`What ${name(h.from)} handed to ${name(h.to)}`}>
            {h.items.map((i) => { const key = `${h.id}/${i.id}`, body = <><Icon name={KIND[i.kind ?? "note"] ?? "file"} size={13} />{i.lost ? <s className="ax-cut">{i.label}</s> : <span className="ax-cut" title={i.label}>{i.label}</span>}</>;
              return <li key={i.id} data-lost={i.lost || undefined}>{i.lost ? <><button type="button" aria-expanded={why === key} aria-label={`${i.label}, lost`} title={i.why} onClick={() => setWhy(why === key ? null : key)}>{body}<em>Lost</em></button><Fold open={why === key}><div className="ax-agent-handoff__why">{i.why ?? "No reason was given"}{onRestore && <AxButton tone="secondary" onClick={() => onRestore(h, i)}>Add back</AxButton>}</div></Fold></> : <div>{body}</div>}</li>; })}
            {!h.items.length && <li className="ax-muted">Nothing went along</li>}
          </ul>
        </Fold>
      </li>
    );
  };
  return (
    <div ref={root} className={cx("ax ax-agent-handoff", className)} data-lifted={!!lifted || undefined} onKeyDown={(e) => { if (e.key === "Escape" && held) { e.stopPropagation(); setHeld(null); } }}>
      <Styles id="agent-handoff" css={css} /><AgentStyles />
      {!agents.length && <p className="ax-muted">No agents yet</p>}
      <div ref={relay} className="ax-agent-handoff__relay" data-single={agents.length < 2 || undefined} data-stack={!flat || undefined} style={{ "--n": Math.max(1, agents.length) } as CSSProperties}>
        <svg className="ax-agent-handoff__lines" aria-hidden="true">
          {agents.slice(1).map((a, i) => { const p = path(i), fresh = reduced ? undefined : handoffs.filter((h) => !old.has(h.id)).find((h) => column(h) === i);
            return <g key={a.id}><path d={p[0]} /><path d={p[1]} />
              {flat && p[0] && [-12, 12].map(offset => {
                const c = boxes[`c${i}`];
                return <circle key={offset} cx={c.x + c.w / 2 + offset} cy={c.y} r={3} fill="var(--x-surface)" stroke="color-mix(in srgb, var(--x-blue) 55%, var(--x-surface))" strokeWidth={1.5} />;
              })}{fresh && p.flatMap((d, half) => [0.12, 0.24, 0.4].map((l) => <path key={`${fresh.id}${half}${l}`} d={d} pathLength={1} strokeDasharray={`${l} 3`} className="ax-agent-handoff__light" style={{ "--l": l, animationDelay: `${half * 900}ms` } as CSSProperties} />))}</g>; })}
        </svg>
        {agents.map((a, i) => { const cards = handoffs.filter((h) => column(h) === i).reverse(); return [agentCard(a, i), i < agents.length - 1 && <ul key={`c${a.id}`} data-node={`c${i}`} style={flat ? { gridColumn: `${2*i+2} / span 2`, gridRow: 2 } : undefined} className="ax-agent-handoff__column" aria-label={`From ${a.name} to ${agents[i + 1].name}`}>{cards.map(handoffCard)}{!cards.length && <li className="ax-agent-handoff__none">Nothing handed over yet</li>}</ul>]; })}
      </div>
      {lifted && !held?.drag && <p className="ax-agent-handoff__hint">Choose an agent for {lifted.task} <AxButton onClick={() => setHeld(null)}>Cancel</AxButton></p>}
      <Live>{said}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-handoff { width: 100%; container-type: inline-size; }
.ax-agent-handoff__relay { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-flow: column; grid-auto-columns: minmax(0, 1.1fr); column-gap: 16px; align-items: start; }
.ax-agent-handoff__relay:not([data-stack]) { grid-template-columns: repeat(calc(2 * var(--n)), minmax(0, 1fr)); align-items: stretch; }
.ax-agent-handoff__relay[data-stack] { grid-auto-flow: row; row-gap: 22px; }
.ax-agent-handoff__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
.ax-agent-handoff__lines path { fill: none; stroke: color-mix(in srgb, var(--x-blue) 50%, var(--x-surface)); stroke-width: 1.35; stroke-linecap: round; }
.ax-agent-handoff__lines .ax-agent-handoff__light { stroke: var(--x-blue); stroke-width: 2.5; opacity: .4; stroke-dashoffset: calc(var(--l) - 1.5); filter: drop-shadow(0 0 4px var(--x-blue)); animation: ax-agent-handoff-light .7s ease-in-out backwards; }
.ax-agent-handoff__relay:not([data-stack],[data-single]) .ax-agent-handoff__agent::after { content: ""; position: absolute; left: 50%; width: 6px; height: 6px; border: 1.5px solid color-mix(in srgb, var(--x-blue) 55%, var(--x-surface)); background: var(--x-surface); border-radius: 50%; pointer-events: none; }
.ax-agent-handoff__relay:not([data-stack],[data-single]) .ax-agent-handoff__agent::after { bottom: -3px; transform: translateX(-50%); }
.ax-agent-handoff__agent { position: relative; min-width: 0; padding: 10px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); transition: box-shadow .2s, opacity .2s, transform .25s var(--x-ease); }
.ax-agent-handoff__agent[data-can] { transform: translateY(-2px); box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--x-blue) 55%, transparent), 0 8px 18px -10px rgb(0 0 0 / .25); }
.ax-agent-handoff__agent[data-over], .ax-agent-handoff__agent[data-can]:has(.ax-agent-handoff__take:hover) { box-shadow: 0 0 0 2px var(--x-blue); }
.ax-agent-handoff__agent[data-past] { opacity: .5; }
.ax-agent-handoff__take { position: absolute; inset: 0; border-radius: inherit; }
.ax-agent-handoff__name { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ax-agent-handoff__name b { font-weight: 550; flex: 0 1 auto; }
.ax-agent-handoff__name small { margin-left: auto; font-size: 12px; color: var(--x-faint); flex: 0 30 auto; }
.ax-agent-handoff__avatar { display: grid; place-items: center; width: 18px; height: 18px; flex: none; }
.ax-agent-handoff__logo { display: grid; place-items: center; width: 14px; height: 14px; flex: none; }
.ax-agent-handoff__agent > p { font-size: 12px; color: var(--x-muted); margin-top: 2px; }
.ax-agent-handoff .ax-agent-handoff__task { display: flex; align-items: center; gap: 6px; width: 100%; height: 26px; margin-top: 7px; padding: 0 7px; border-radius: var(--x-rs); background: var(--x-subtle); font-size: 12px; }
.ax-agent-handoff__task .ax-cut { flex: 1; }
.ax-agent-handoff__status { display: inline-flex; align-items: center; gap: 4px; flex: none; margin-left: auto; font-size: 12px; font-weight: 400; color: var(--x-muted); }
.ax-agent-handoff__status[data-status="working"] { color: color-mix(in srgb, var(--x-blue) 85%, var(--x-ink)); }
.ax-agent-handoff__status[data-status="done"] { color: color-mix(in srgb, var(--x-green) 80%, var(--x-ink)); }
.ax-agent-handoff__status[data-status="warning"] { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
.ax-agent-handoff__note { padding: 6px 7px 0; font-size: 12px; color: var(--x-muted); }
.ax-agent-handoff__note ul { margin-top: 4px; border-top: 1px solid var(--x-border); padding-top: 4px; }
.ax-agent-handoff__column { display: grid; gap: 8px; margin-top: 64px; align-self: start; max-height: 420px; overflow: hidden auto; padding: 1px 1px 18px; scrollbar-width: none; mask-image: linear-gradient(#000 calc(100% - 20px), transparent); }
.ax-agent-handoff__relay[data-stack] .ax-agent-handoff__column { margin-top: 0; padding-bottom: 1px; mask-image: none; max-height: none; }
.ax-agent-handoff[data-lifted] .ax-agent-handoff__column { overflow: visible; mask-image: none; }
.ax-agent-handoff__none { padding: 9px; border-radius: var(--x-r); border: 1px dashed var(--x-border2); text-align: center; font-size: 12px; color: var(--x-muted); background: var(--x-surface); }
.ax-agent-handoff__card { position: relative; min-width: 0; border-radius: calc(var(--x-rl) - 3px); background: var(--x-surface); box-shadow: var(--x-shadow); transition: box-shadow .2s; }
.ax-agent-handoff__card:hover { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-agent-handoff__card[data-new] { animation: ax-agent-handoff-drop .45s var(--x-ease) .55s backwards; }
.ax-agent-handoff__card[data-held] { z-index: 5; box-shadow: 0 0 0 1.5px var(--x-blue), 0 12px 26px -10px rgb(0 0 0 / .3); }
.ax-agent-handoff__card[data-drag] { cursor: grabbing; user-select: none; }
.ax-agent-handoff__main { display: grid; gap: 2px; width: 100%; padding: 9px 10px; border-radius: inherit; touch-action: manipulation; }
.ax-agent-handoff__title { display: flex; align-items: center; gap: 6px; min-width: 0; }
.ax-agent-handoff__title b { font-weight: 550; flex: 0 1 auto; }
.ax-agent-handoff__line { font-size: 12px; line-height: 17px; color: var(--x-muted); }
.ax-agent-handoff__line[data-lost] { color: var(--x-danger); }
.ax-agent-handoff__items { padding: 0 10px 8px !important; font-size: 12px; }
.ax-agent-handoff__items li > :is(div:first-child:last-child, button) { display: flex; align-items: center; gap: 6px; width: 100%; height: 26px; }
.ax-agent-handoff__items svg { flex: none; color: var(--x-muted); }
.ax-agent-handoff__items s { color: var(--x-muted); }
.ax-agent-handoff__items em { margin-left: auto; font-style: normal; color: var(--x-danger); }
.ax-agent-handoff__why { display: grid; justify-items: start; gap: 6px; padding: 0 0 8px 19px; line-height: 17px; color: var(--x-muted); }
.ax-agent-handoff .ax-agent-handoff__why .ax-btn { height: 24px; font-size: 12px; }
.ax-agent-handoff .ax-agent-handoff__hint { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 12px; color: var(--x-muted); }
@keyframes ax-agent-handoff-light { from { stroke-dashoffset: var(--l); } to { stroke-dashoffset: calc(var(--l) - 1.5); } }
@keyframes ax-agent-handoff-drop { from { opacity: 0; transform: translateY(-14px); } }
@container (max-width: 759px) and (min-width: 620px) { .ax-agent-handoff__name small { display: none; } .ax-agent-handoff__status > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
`;
