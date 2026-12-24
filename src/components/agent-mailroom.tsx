"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, toneColor, useBoxes } from "../lib/agent";
import { Icon, Live, Mark, Styles, cx, useReducedMotion, useWidth } from "../lib/core";
import { Dialog } from "./dialog";

export type MailroomMail = {
  id: string;
  /** The sender */
  from: string;
  subject: string;
  source?: { label: string; icon?: ReactNode };
  /** "2m" */
  at?: string;
  /** new waits in the inbox, reading is with the dispatcher, routing runs to `to`, routed has landed */
  state?: "new" | "reading" | "routing" | "routed";
  /** An agent's id, or "you" */
  to?: string;
  /** Why it went there */
  why?: string;
  /** The message */
  body?: string;
};
export type MailroomTeam = {
  id: string;
  name: string;
  color?: string;
  agents: { id: string; name: string }[];
  /** Requests it had before the ones passed in */
  count?: number;
};
export type AgentMailroomProps = {
  /** Every request, oldest first */
  mail: MailroomMail[];
  /** The columns of the board */
  teams: MailroomTeam[];
  /** Reads and sorts */
  dispatcher?: { id: string; name: string; role?: string };
  /** Requests the inbox shows; the rest are counted */
  limit?: number;
  /** Read to screen readers */
  title?: string;
  className?: string;
};

const TINTS = ["blue", "orange", "green", "purple", "pink", "teal"];

export function AgentMailroom({ mail: given, teams: givenTeams, dispatcher = { id: "dispatcher", name: "Dispatcher", role: "Sorts every request" }, limit = 3, title = "Agent mailroom", className }: AgentMailroomProps) {
  const root = useRef<HTMLDivElement>(null);
  const wide = useWidth(root, 760) >= 640, reduced = useReducedMotion();
  const uniq = <T extends { id: string }>(list: T[]) => list.filter((x, i) => list.findIndex((o) => o.id === x.id) === i);
  const mail = uniq(given), teams = uniq(givenTeams).map((t, i) => ({ ...t, tint: toneColor(t.color ?? TINTS[i % TINTS.length]) }));
  const place = (m: MailroomMail) => { const team = teams.find((t) => t.agents.some((a) => a.id === m.to)); return team ? { key: team.id, team, agent: team.agents.find((a) => a.id === m.to)! } : null; };
  // What names nobody on the board needs a person
  const goes = (m: MailroomMail) => place(m)?.key ?? "you";
  const landed = mail.filter((m) => m.state === "routed"), inbox = mail.filter((m) => !m.state || m.state === "new"), reading = mail.find((m) => m.state === "reading"), routing = mail.filter((m) => m.state === "routing");
  const mine = landed.filter((m) => goes(m) === "you").reverse(), max = Math.max(1, Math.round(limit) || 3);
  const [old, setOld] = useState(() => new Set(landed.map((m) => m.id))), [openId, setOpenId] = useState<string | null>(null);
  const boxes = useBoxes(root, [wide, teams.length, mail.length]);
  const landedIds = landed.map((m) => m.id).join("\n");
  useEffect(() => { const timer = setTimeout(() => setOld(new Set(landedIds.split("\n"))), 700); return () => clearTimeout(timer); }, [landedIds]);
  const now = routing[0] ?? reading, who = (m: MailroomMail) => { const p = place(m); return p ? `${p.agent.name} in ${p.team.name}` : "you"; };
  const news = routing[0] ? (goes(routing[0]) === "you" ? `${dispatcher.name} asks you about ${routing[0].subject}` : `${dispatcher.name} sends ${routing[0].subject} to ${who(routing[0])}`) : reading ? `${dispatcher.name} reads ${reading.subject}` : "";

  const path = (key: string) => {
    const d = boxes.dispatcher, b = boxes[key];
    if (!d || !b || !wide) return "";
    if (key === "inbox") return `M${b.x + b.w} ${d.y + 24}H${d.x}`;
    if (key === "you") return `M${d.x + d.w} ${d.y + 24}H${b.x}`;
    const x1 = d.x + d.w / 2, x2 = b.x + b.w / 2, y1 = d.y + d.h, y2 = b.y, my = y2 - 22, r = Math.min(12, Math.abs(x2 - x1) / 2), s = Math.sign(x2 - x1);
    return r < 1 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}V${my - r}Q${x1} ${my} ${x1 + s * r} ${my}H${x2 - s * r}Q${x2} ${my} ${x2} ${my + r}V${y2}`;
  };
  const statusOf = (m: MailroomMail) => (m.state === "routed" ? (goes(m) === "you" ? "Waits for you" : `With ${who(m)}`) : m.state === "routing" ? "On its way" : m.state === "reading" ? "Being read" : "In the inbox");
  const source = (m: MailroomMail, size: number) => m.source && <span className="ax-agent-mailroom__source" title={m.source.label}>{m.source.icon ?? <Mark name={m.source.label} size={size} />}</span>;
  const card = (m: MailroomMail, kind: "row" | "card") => {
    const p = place(m);
    return <li key={m.id} data-new={(m.state === "routed" && !old.has(m.id)) || undefined}><div><button type="button" className={`ax-agent-mailroom__${kind}`} aria-haspopup="dialog" aria-label={`${m.subject}, from ${m.from}, ${statusOf(m)}`} onClick={() => setOpenId(m.id)}>
      <span className="ax-agent-mailroom__subject"><b className="ax-cut" title={m.subject}>{m.subject}</b>{source(m, 14)}</span>
      <span className="ax-agent-mailroom__meta">{kind === "card" && p && <PixelMark id={p.agent.id} color={p.team.tint} size={12} />}<span className="ax-cut">{kind === "card" && p ? p.agent.name : m.from}</span>{m.at && <time>{m.at}</time>}</span>
    </button></div></li>;
  };
  const open = mail.find((m) => m.id === openId), openAt = open && place(open);
  const targets = ["you", ...teams.map((t) => t.id)];

  return (
    <div ref={root} className={cx("ax ax-agent-mailroom", className)} role="group" aria-label={title} data-wide={wide || undefined}>
      <Styles id="agent-mailroom" css={css} /><AgentStyles />
      <svg className="ax-agent-mailroom__lines" aria-hidden="true">
        {["inbox", ...targets].map((k) => <path key={k} d={path(k)} />)}
        {!reduced && [...routing.map((m) => ({ id: m.id, d: path(goes(m)), tint: place(m)?.team.tint ?? "var(--x-amber)" })), ...(reading ? [{ id: `in${reading.id}`, d: path("inbox"), tint: "var(--x-blue)" }] : [])].flatMap(({ id, d, tint }) => d ? [0.1, 0.22, 0.38].map((l) => <path key={`${id}${l}`} d={d} pathLength={1} strokeDasharray={`${l} 3`} className="ax-agent-mailroom__light" style={{ "--l": l, stroke: tint } as CSSProperties} />) : [])}
      </svg>
      <div className="ax-agent-mailroom__top">
        <section data-node="inbox" className="ax-agent-mailroom__inbox" aria-label="Inbox">
          <h3>Inbox <span className="ax-num">{inbox.length}</span></h3>
          <ul style={{ minHeight: Math.min(max, 3) * 48 - 4 }}>{inbox.slice(0, max).map((m) => card(m, "row"))}{!inbox.length && <li className="ax-agent-mailroom__none">All sorted</li>}</ul>
          {inbox.length > max && <p className="ax-num">{inbox.length - max} more</p>}
        </section>
        <div data-node="dispatcher" className="ax-agent-mailroom__dispatcher" data-busy={!!now || undefined}>
          <button type="button" disabled={!now} aria-haspopup={now ? "dialog" : undefined} aria-label={`${dispatcher.name}, ${now ? news : dispatcher.role ?? "Waiting for mail"}`} onClick={() => now && setOpenId(now.id)}>
            <span className="ax-agent-mailroom__who"><PixelMark id={dispatcher.id} color="blue" size={22} active={!!reading} /><span><b className="ax-cut">{dispatcher.name}</b>{dispatcher.role && <small className="ax-cut">{dispatcher.role}</small>}</span></span>
            <span className="ax-agent-mailroom__now" data-state={now?.state}><i /><span key={`${now?.id}${now?.state}`} className={cx("ax-cut", now?.state === "reading" && "ax-shimmer")}>{now ? (now.state === "reading" ? now.subject : `${goes(now) === "you" ? "Asks you" : `To ${place(now)!.team.name}`}${now.why ? `, ${now.why}` : ""}`) : "Waiting for mail"}</span></span>
          </button>
        </div>
        <section data-node="you" className="ax-agent-mailroom__you" aria-label="You">
          <h3><Mark name="You" size={16}><Icon name="user" size={11} /></Mark>You <span className="ax-num">{mine.length}</span></h3>
          <ul>{mine.map((m) => card(m, "row"))}{!mine.length && <li className="ax-agent-mailroom__none">Nothing for you</li>}</ul>
        </section>
      </div>
      <div className="ax-agent-mailroom__board">
        {teams.map((t) => { const list = landed.filter((m) => goes(m) === t.id).reverse(), before = Number.isFinite(t.count) ? t.count! : 0;
          return <section key={t.id} data-node={t.id} aria-label={t.name} data-hit={routing.some((m) => goes(m) === t.id) || undefined} style={{ "--tint": t.tint } as CSSProperties}>
            <h3><i /><span className="ax-cut">{t.name}</span> <span className="ax-num">{before + list.length}</span></h3>
            <ul>{list.map((m) => card(m, "card"))}{!list.length && <li className="ax-agent-mailroom__none">Nothing new</li>}</ul>
          </section>; })}
        {!teams.length && <p className="ax-agent-mailroom__none">No teams yet</p>}
      </div>
      <Dialog open={!!open} onOpenChange={(is) => !is && setOpenId(null)} title={open?.subject}>
        {open && <div className="ax-agent-mailroom__open">
          <p className="ax-muted">{open.from}{open.source ? `, ${open.source.label}` : ""}{open.at ? `, ${open.at}` : ""}</p>
          {open.body ? <p className="ax-agent-mailroom__body">{open.body}</p> : <p className="ax-muted">No message text</p>}
          <div>{open.state === "routed" || open.state === "routing" ? openAt ? <><PixelMark id={openAt.agent.id} color={openAt.team.tint} size={18} /><span><b>{openAt.agent.name}</b> <span className="ax-muted">{openAt.team.name}</span></span></> : <><Mark name="You" size={18}><Icon name="user" size={12} /></Mark><b>You</b></> : <><PixelMark id={dispatcher.id} color="blue" size={18} /><span>{dispatcher.name}</span></>}<Tag tone={open.state === "routed" ? (openAt ? "green" : "amber") : open.state === "routing" || open.state === "reading" ? "blue" : "gray"}>{open.state === "routed" ? (openAt ? "Routed" : "Waits for you") : statusOf(open)}</Tag></div>
          {open.why && <p className="ax-muted">Why: {open.why}</p>}
        </div>}
      </Dialog>
      <Live>{news}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-mailroom { position: relative; width: 100%; container-type: inline-size; }
.ax-agent-mailroom__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ax-agent-mailroom:not([data-wide]) .ax-agent-mailroom__lines { display: none; }
.ax-agent-mailroom__lines path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; }
.ax-agent-mailroom__lines .ax-agent-mailroom__light { stroke-width: 2.5; opacity: .45; stroke-linecap: round; stroke-dashoffset: calc(var(--l) - 1.5); animation: ax-agent-mailroom-light .9s ease-in-out; }
.ax-agent-mailroom :is(section, .ax-agent-mailroom__dispatcher) { position: relative; min-width: 0; }
.ax-agent-mailroom h3 { display: flex; align-items: center; gap: 6px; height: 24px; margin: 0 0 4px; padding: 0 4px; font-size: 13px; font-weight: 550; }
.ax-agent-mailroom h3 .ax-num { color: var(--x-muted); font-weight: 400; }
.ax-agent-mailroom__top { display: grid; gap: 14px; }
.ax-agent-mailroom__top > :is(.ax-agent-mailroom__inbox, .ax-agent-mailroom__you) { padding: 6px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-agent-mailroom__dispatcher { order: -1; }
.ax-agent-mailroom[data-wide] .ax-agent-mailroom__top { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) minmax(0, 1.1fr); gap: 34px; align-items: start; }
.ax-agent-mailroom[data-wide] .ax-agent-mailroom__dispatcher { order: 0; }
.ax-agent-mailroom__inbox > p { font-size: 12px; color: var(--x-muted); padding: 3px 8px 2px; }
.ax-agent-mailroom__you ul { max-height: 144px; overflow: hidden auto; scrollbar-width: thin; }
.ax-agent-mailroom li { display: grid; grid-template-rows: 1fr; }
.ax-agent-mailroom li > div { min-height: 0; min-width: 0; }
.ax-agent-mailroom li[data-new] { animation: ax-agent-mailroom-open .4s var(--x-ease); }
.ax-agent-mailroom li[data-new] > div { overflow: hidden; }
.ax-agent-mailroom li[data-new] button { animation: ax-agent-mailroom-drop .4s var(--x-ease) .1s backwards; }
.ax-agent-mailroom__row { display: block; width: 100%; height: 44px; margin-bottom: 4px; padding: 5px 8px; border-radius: var(--x-r); text-align: left; }
.ax-agent-mailroom__row:hover { background: var(--x-hover); }
.ax-agent-mailroom li button:focus-visible { outline-offset: -2px; }
.ax-agent-mailroom__subject, .ax-agent-mailroom__meta { display: flex; align-items: center; gap: 6px; min-width: 0; line-height: 17px; }
.ax-agent-mailroom__subject b { font-weight: 500; flex: 1; }
.ax-agent-mailroom__source { display: grid; place-items: center; width: 14px; height: 14px; flex: none; }
.ax-agent-mailroom__meta { font-size: 12px; color: var(--x-muted); }
.ax-agent-mailroom__meta time { margin-left: auto; flex: none; }
.ax-agent-mailroom__none { padding: 13px 8px; font-size: 12px; color: var(--x-muted); text-align: center; }
.ax-agent-mailroom__dispatcher > button { display: grid; gap: 9px; width: 100%; padding: 11px 12px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); text-align: left; opacity: 1; cursor: default; transition: box-shadow .3s; }
.ax-agent-mailroom__dispatcher[data-busy] > button { cursor: pointer; box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-blue) 40%, transparent), 0 4px 14px -8px var(--x-blue); }
.ax-agent-mailroom__who { display: flex; align-items: center; gap: 9px; min-width: 0; line-height: 17px; }
.ax-agent-mailroom__who > span { display: grid; min-width: 0; }
.ax-agent-mailroom__who b { font-weight: 550; }
.ax-agent-mailroom__who small { font-size: 12px; color: var(--x-muted); }
.ax-agent-mailroom__now { display: flex; align-items: center; gap: 7px; min-width: 0; height: 26px; padding: 0 8px; border-radius: var(--x-rs); background: var(--x-subtle); font-size: 12px; color: var(--x-muted); }
.ax-agent-mailroom__now > span { animation: ax-in .25s var(--x-ease); }
.ax-agent-mailroom__now i { width: 9px; height: 9px; flex: none; border-radius: 50%; border: 1.5px solid var(--x-faint); }
.ax-agent-mailroom__now[data-state] i { border-color: var(--x-blue); }
.ax-agent-mailroom__now[data-state="reading"] i { border-right-color: transparent; animation: ax-spin .8s linear infinite; }
.ax-agent-mailroom__now[data-state="routing"] i { background: var(--x-blue); }
.ax-agent-mailroom__board { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; margin-top: 14px; }
.ax-agent-mailroom[data-wide] .ax-agent-mailroom__board { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); margin-top: 44px; }
.ax-agent-mailroom__board > section { padding: 6px; border-radius: var(--x-rl); background: var(--x-subtle); transition: box-shadow .3s; }
.ax-agent-mailroom__board > section[data-hit] { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--tint) 55%, transparent); }
.ax-agent-mailroom__board h3 i { width: 7px; height: 7px; border-radius: 50%; background: var(--tint); flex: none; }
.ax-agent-mailroom__board ul { max-height: 236px; min-height: 58px; overflow: hidden auto; padding: 1px !important; scrollbar-width: none; mask-image: linear-gradient(#000 calc(100% - 12px), transparent); }
.ax-agent-mailroom__card { display: grid; gap: 3px; width: calc(100% - 2px); height: 52px; margin: 1px 1px 7px; padding: 7px 9px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); text-align: left; }
.ax-agent-mailroom__card:hover { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-agent-mailroom__open { display: grid; gap: 12px; line-height: 19px; }
.ax-agent-mailroom__open > div { display: flex; align-items: center; gap: 8px; padding: 9px 11px; border-radius: var(--x-r); background: var(--x-subtle); }
.ax-agent-mailroom__open > div b { font-weight: 550; }
.ax-agent-mailroom__open > div .ax-tag { margin-left: auto; }
.ax-agent-mailroom__body { white-space: pre-wrap; }
@keyframes ax-agent-mailroom-light { from { stroke-dashoffset: var(--l); } to { stroke-dashoffset: calc(var(--l) - 1.5); } }
@keyframes ax-agent-mailroom-open { from { grid-template-rows: 0fr; } }
@keyframes ax-agent-mailroom-drop { from { opacity: 0; transform: translateY(-16px); } }
`;
