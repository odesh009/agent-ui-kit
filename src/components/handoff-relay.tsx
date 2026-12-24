"use client";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Live, Styles, cx, useLatest } from "../lib/core";
import { AgentStyles, PixelMark, formatDuration, formatMoney, roveKeys, toneColor } from "../lib/agent";
import { Popover } from "./popover";

export type RelayAgent = {
  id: string;
  name: string;
  role?: string;
  model?: string;
  /** What the footer says while it holds the baton */
  doing?: string;
  color?: string;
};
export type RelayEvent = {
  /** Milliseconds from the start */
  at: number;
  agent: string;
  text: string;
  /** Makes it a handoff to this agent */
  to?: string;
  /** The run ends here */
  end?: "approved" | "failed";
  note?: string;
  /** Logo of the tool the step used */
  logo?: ReactNode;
  /** The logo is a square of its own and fills the tile */
  logoFill?: boolean;
  cost?: number;
};
export type HandoffRelayProps = {
  /** In the order the baton travels */
  agents: RelayAgent[];
  /** Everything that happened */
  events: RelayEvent[];
  /** What the run is about */
  task?: string;
  /** Drives it from your own run in ms – no own clock, no controls */
  time?: number;
  autoPlay?: boolean;
  speed?: number;
  formatCost?: (amount: number) => string;
  /** A handoff happened while it played */
  onHandoff?: (from: string, to: string) => void;
  /** The run reached its end while it played */
  onFinish?: () => void;
  title?: string;
  className?: string;
};

const COLORS = ["blue", "purple", "orange", "green", "pink", "teal", "amber", "red"];

export function HandoffRelay({ agents, events: given, task, time, autoPlay = true, speed = 1, formatCost = (n) => formatMoney(n), onHandoff, onFinish, title = "Handoff Relay", className }: HandoffRelayProps) {
  const events = [...given].sort((a, b) => a.at - b.at);
  const end = events.at(-1)?.at ?? 0;
  const [own, setOwn] = useState(0);
  const [playing, setPlaying] = useState(autoPlay);
  const [index, setIndex] = useState(0);
  const [card, setCard] = useState<string | null>(null);
  const lane = useRef<HTMLUListElement>(null);
  const log = useRef<HTMLOListElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const live = useLatest({ onHandoff, onFinish, events });
  const driven = time !== undefined, now = driven ? time : own, done = events.length > 0 && now >= end;
  const running = driven ? !done : playing && !done;

  useEffect(() => {
    if (driven || !playing || !end) return;
    const timer = setInterval(() => setOwn((t) => Math.min(end, t + 50 * Math.max(0.01, speed))), 50);
    return () => clearInterval(timer);
  }, [driven, playing, speed, end]);
  // Reports what happened since the last look; jumping about doesn't count
  const seen = useRef(0);
  const moved = useRef(false);
  useEffect(() => {
    const { events, onHandoff, onFinish } = live.current, before = seen.current;
    seen.current = now;
    if (moved.current) { moved.current = false; return; }
    if (now <= before) return;
    events.forEach((e) => { if (e.at > before && e.at <= now && e.to) onHandoff?.(e.agent, e.to); });
    if (now >= end && before < end) { setPlaying(false); onFinish?.(); }
  }, [now, end, live]);

  const past = events.filter((e) => e.at <= now), lastPass = past.findLast((e) => e.to);
  const holder = agents.find((a) => a.id === (lastPass?.to ?? past[0]?.agent ?? agents[0]?.id));
  const result = past.findLast((e) => e.end), place = (id?: string) => agents.findIndex((a) => a.id === id);
  // Every line the baton has run along so far
  const filled = new Set<number>();
  past.forEach((e) => { const a = place(e.agent), b = place(e.to); if (a >= 0 && b >= 0) for (let i = Math.min(a, b); i < Math.max(a, b); i++) filled.add(i); });
  const pass = lastPass && { from: place(lastPass.agent), to: place(lastPass.to), at: lastPass.at };
  const color = (id: string) => { const i = place(id); return i < 0 ? toneColor("gray") : toneColor(agents[i].color ?? COLORS[i % COLORS.length]); };
  const name = (id?: string) => agents.find((a) => a.id === id)?.name ?? id;
  const been = (id: string) => past.some((e) => e.agent === id || e.to === id);
  const got = (id: string) => (id === events[0]?.agent ? events[0].at : events.find((e) => e.to === id)?.at);
  const state = (id: string) => (result && holder?.id === id ? (result.end === "approved" ? "approved" : "failed") : holder?.id === id ? "has the task" : been(id) ? "passed it on" : "waiting");
  const held = (id: string) => { let sum = 0, since: number | null = null; for (const e of past) { if (since === null && (e.to === id || (e === past[0] && e.agent === id))) since = e.at; else if (since !== null && e.to && e.to !== id) { sum += e.at - since; since = null; } } return sum + (since === null ? 0 : now - since); };
  const cost = past.reduce((sum, e) => sum + (e.cost ?? 0), 0), costs = events.some((e) => e.cost);
  const jump = (to: number, play: boolean) => { moved.current = true; setOwn(to); setPlaying(play); };
  const shown = agents.find((a) => a.id === card);

  useEffect(() => { const el = log.current; el?.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [past.length]);
  // Keeps the baton in view when the lane scrolls sideways
  useEffect(() => { const el = lane.current, tile = el?.querySelector<HTMLElement>("[data-holds]"); if (el && tile && el.scrollWidth > el.clientWidth) el.scrollTo({ left: tile.offsetLeft - el.clientWidth / 2 + tile.offsetWidth / 2, behavior: "smooth" }); }, [holder?.id]);

  return (
    <section className={cx("ax ax-card ax-handoff-relay", className)} aria-label={title}>
      <Styles id="handoff-relay" css={css} /><AgentStyles />
      <Live>{result ? `${result.text}${result.note ? `, ${result.note}` : ""}` : holder && past.length ? `${holder.name} has the task` : ""}</Live>
      <header className="ax-handoff-relay__head"><h3 className="ax-cut">{title}</h3>{task && <p className="ax-cut ax-handoff-relay__task" title={task}>{task}</p>}<span className="ax-num">{costs && <span>{formatCost(cost)}</span>}{formatDuration(Math.max(0, Math.min(now, end || now)))}</span></header>
      <ul ref={lane} className="ax-handoff-relay__lane" aria-label="Agents" onKeyDown={roveKeys(lane, "x")}>
        {!agents.length && <li className="ax-handoff-relay__none">No agents yet</li>}
        {agents.map((a, i) => {
          const holds = holder?.id === a.id && past.length > 0, on = filled.has(i), fresh = pass && running && Math.min(pass.from, pass.to) <= i && i < Math.max(pass.from, pass.to), back = !!pass && pass.to < pass.from;
          return (
            <li key={a.id} data-holds={(holds && !result) || undefined} data-been={been(a.id) || undefined} style={{ "--c": color(a.id), "--i": i } as CSSProperties}>
              <button type="button" data-rove tabIndex={i === Math.min(index, agents.length - 1) ? 0 : -1} aria-expanded={card === a.id} aria-haspopup="dialog" aria-label={[a.name, a.role, state(a.id)].filter(Boolean).join(", ")} onFocus={() => setIndex(i)} onClick={(e) => { anchor.current = e.currentTarget; setCard(card === a.id ? null : a.id); }}>
                <span className="ax-handoff-relay__tile" key={holds ? `${lastPass?.at}` : "idle"}><PixelMark id={a.id} color={color(a.id)} size={24} active={holds && running} />{holds && result && <span className="ax-handoff-relay__badge" data-end={result.end}><Icon name={result.end === "approved" ? "check" : "close"} size={10} strokeWidth={3} /></span>}</span>
                <span className={cx("ax-cut ax-handoff-relay__name", holds && running && "ax-shimmer")}>{a.name}</span>
                {a.role && <span className="ax-cut ax-handoff-relay__role">{a.role}</span>}
              </button>
              {i < agents.length - 1 && <span className="ax-handoff-relay__wire" data-on={on || undefined} data-back={(back && fresh) || undefined} aria-hidden="true"><i />{on && running && <b key={fresh ? pass.at : "echo"} data-echo={!fresh || undefined} />}</span>}
            </li>
          );
        })}
      </ul>
      <ol ref={log} className="ax-handoff-relay__log" tabIndex={0} aria-label="Log">
        {!past.length && <li className="ax-handoff-relay__none">Nothing happened yet</li>}
        {past.map((e, i) => (
          <li key={i} data-end={e.end}>
            <span className="ax-num ax-handoff-relay__at">{formatDuration(e.at)}</span>
            {e.logo ? <span className="ax-handoff-relay__logo" data-fill={e.logoFill || undefined}>{e.logo}</span> : <PixelMark id={e.agent} color={color(e.agent)} size={14} />}
            <span className="ax-cut"><b>{name(e.agent)}</b>{e.to && <Fragment><Icon name="right" size={12} /><span className="ax-sr"> to </span><b>{name(e.to)}</b></Fragment>} <span className="ax-handoff-relay__text">{e.text}</span>{e.note && <span className="ax-muted"> · {e.note}</span>}</span>
          </li>
        ))}
      </ol>
      <footer className="ax-handoff-relay__foot">
        {holder && past.length > 0 && !result && <PixelMark id={holder.id} color={color(holder.id)} size={14} active={running} />}
        <span className="ax-cut" data-end={result?.end}>{result ? `${result.text}${result.note ? ` · ${result.note}` : ""}` : holder && past.length ? <><b>{holder.name}</b> {holder.doing ?? past.findLast((e) => e.agent === holder.id)?.text ?? "is starting"}</> : "Ready"}</span>
        {!driven && end > 0 && <span className="ax-handoff-relay__controls"><AxButton square aria-label="Restart" onClick={() => jump(0, true)}><Icon name="refresh" size={14} /></AxButton><AxButton onClick={() => (done ? jump(0, true) : setPlaying(!playing))}>{done ? "Replay" : playing ? "Pause" : now > 0 ? "Resume" : "Play"}</AxButton></span>}
      </footer>
      <Popover key={card ?? "none"} open={!!shown} onClose={() => setCard(null)} anchor={anchor} align="center" width={220} aria-label={shown?.name}>
        {shown && (
          <div className="ax-handoff-relay__card">
            <p><PixelMark id={shown.id} color={color(shown.id)} size={18} /><b className="ax-cut">{shown.name}</b><button type="button" aria-label="Close" onClick={() => setCard(null)}><Icon name="close" size={14} /></button></p>
            <dl>{([["Role", shown.role], ["Model", shown.model], ["Now", state(shown.id)], ["Held it for", been(shown.id) ? formatDuration(held(shown.id)) : undefined]] as const).map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd className="ax-num">{v}</dd></div>)}</dl>
            {!driven && got(shown.id) !== undefined && <button type="button" className="ax-handoff-relay__jump" onClick={() => { jump(got(shown.id)!, false); setCard(null); }}>Jump to {formatDuration(got(shown.id)!)}</button>}
          </div>
        )}
      </Popover>
    </section>
  );
}

const css = /* css */ `
.ax-handoff-relay { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-handoff-relay__head { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 8px 14px; } .ax-handoff-relay__head h3 { font-size: 13px; font-weight: 600; flex: none; max-width: 60%; } .ax-handoff-relay__task { font-size: 12px; color: var(--x-muted); }
.ax-handoff-relay__head > .ax-num { display: flex; gap: 10px; margin-left: auto; font-size: 12px; color: var(--x-muted); flex: none; }
.ax-handoff-relay__lane { position: relative; display: flex; padding: 14px 8px 16px; overflow-x: auto; scrollbar-width: none; border-block: 1px solid var(--x-border); }
.ax-handoff-relay__lane > li:not(.ax-handoff-relay__none) { position: relative; flex: 1 0 72px; min-width: 72px; transition: opacity .3s; } .ax-handoff-relay__none { padding: 6px 14px; font-size: 12px; color: var(--x-muted); }
.ax-handoff-relay__lane button { position: relative; z-index: 1; display: grid; justify-items: center; width: 100%; padding: 2px 4px; border-radius: 8px; text-align: center; transition: opacity .3s; } .ax-handoff-relay__lane > li:not([data-been]) button { opacity: .5; }
.ax-handoff-relay__tile { position: relative; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; background: var(--x-surface); box-shadow: inset 0 0 0 1px var(--x-border2); margin-bottom: 7px; transition: box-shadow .3s; }
[data-been] .ax-handoff-relay__tile { background: color-mix(in srgb, var(--c) 9%, var(--x-surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 30%, transparent); } [data-holds] .ax-handoff-relay__tile { box-shadow: inset 0 0 0 1.5px var(--c); animation: ax-handoff-relay-bounce .45s var(--x-ease); } @keyframes ax-handoff-relay-bounce { 40% { transform: translateY(-4px) scale(1.05); } }
.ax-handoff-relay__badge { position: absolute; right: -5px; bottom: -5px; display: grid; place-items: center; width: 17px; height: 17px; border-radius: 50%; color: var(--x-surface); background: var(--x-green); box-shadow: 0 0 0 2px var(--x-surface); animation: ax-pop .3s var(--x-ease); } .ax-handoff-relay__badge[data-end="failed"] { background: var(--x-red); }
.ax-handoff-relay__name { max-width: 100%; font-size: 12px; line-height: 17px; font-weight: 500; } .ax-handoff-relay__role { max-width: 100%; font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-handoff-relay__wire { position: absolute; top: 23px; left: calc(50% + 26px); right: calc(-50% + 26px); height: 2px; border-radius: 1px; background: var(--x-border); }
.ax-handoff-relay__wire i { position: absolute; inset: 0; border-radius: 1px; background: color-mix(in srgb, var(--x-blue) 42%, transparent); transform: scaleX(0); transform-origin: 0 0; transition: transform .5s var(--x-ease); } .ax-handoff-relay__wire[data-on] i { transform: none; }
.ax-handoff-relay__wire b { position: absolute; top: 0; height: 2px; width: 26px; max-width: 60%; border-radius: 1px; left: 0; opacity: 0; background: linear-gradient(90deg, transparent, var(--x-blue)); animation: ax-handoff-relay-spark .6s ease-in-out; } .ax-handoff-relay__wire[data-back] b { background: linear-gradient(270deg, transparent, var(--x-blue)); animation-direction: reverse; }
.ax-handoff-relay__wire b[data-echo] { animation: ax-handoff-relay-echo 4.8s calc(var(--i) * .7s + 1s) linear infinite; }
@keyframes ax-handoff-relay-spark { from { left: 0; opacity: 1; } to { left: calc(100% - 26px); opacity: 1; } } @keyframes ax-handoff-relay-echo { from { left: 0; opacity: .8; } 14% { left: calc(100% - 26px); opacity: .8; } 15%, to { left: calc(100% - 26px); opacity: 0; } }
.ax-handoff-relay__log { height: 146px; padding: 8px 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax.ax-handoff-relay .ax-handoff-relay__log:focus-visible { outline-offset: -2px; }
.ax-handoff-relay__log > li:not(.ax-handoff-relay__none) { display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 14px; font-size: 12px; animation: ax-in .35s var(--x-ease); }
.ax-handoff-relay__log b, .ax-handoff-relay__foot b { font-weight: 500; } .ax-handoff-relay__log .ax-cut > svg { vertical-align: -2px; margin: 0 2px; color: var(--x-faint); } .ax-handoff-relay__at { width: 40px; flex: none; color: var(--x-faint); } .ax-handoff-relay__text { color: var(--x-muted); }
.ax-handoff-relay__logo { display: grid; place-items: center; width: 16px; height: 16px; margin: 0 -1px; border-radius: 4px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); overflow: hidden; flex: none; } .ax-handoff-relay__logo > * { width: 11px; height: 11px; } .ax-handoff-relay__logo[data-fill] > * { width: 100%; height: 100%; }
[data-end="approved"] > .ax-cut .ax-handoff-relay__text, .ax-handoff-relay__foot > [data-end="approved"] { color: var(--x-green); } [data-end="failed"] > .ax-cut .ax-handoff-relay__text, .ax-handoff-relay__foot > [data-end="failed"] { color: var(--x-red); }
.ax-handoff-relay__foot { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 8px 0 14px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); } .ax-handoff-relay__foot b { color: var(--x-ink); } .ax-handoff-relay__controls { display: flex; margin-left: auto; flex: none; } .ax .ax-handoff-relay__foot .ax-btn { font-size: 12px; }
.ax-handoff-relay__card { font-size: 12px; } .ax-handoff-relay__card p { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 13px; } .ax-handoff-relay__card p b { font-weight: 500; flex: 1; } .ax-handoff-relay__card button { cursor: pointer; border: 0; background: none; color: inherit; font: inherit; padding: 4px; border-radius: 4px; } .ax-handoff-relay__card p button { margin: -4px; display: grid; opacity: .65; }
.ax-handoff-relay__card dl { display: grid; gap: 4px; margin: 0; } .ax-handoff-relay__card dl div { display: flex; justify-content: space-between; gap: 12px; } .ax-handoff-relay__card dt { opacity: .65; } .ax-handoff-relay__card dd { margin: 0; text-align: right; } .ax-handoff-relay__card .ax-handoff-relay__jump { margin: 8px -4px -4px; font-weight: 500; } .ax-handoff-relay__card button:hover { background: color-mix(in srgb, currentColor 8%, transparent); opacity: 1; }
@container (max-width: 419.9px) { .ax-handoff-relay__task { display: none; } }
`;
