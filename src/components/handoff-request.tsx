"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Live, Styles, cx, useControllable } from "../lib/core";
import { AgentStyles, PixelMark, Tag, toneColor } from "../lib/agent";

export type HandoffAgent = { id: string; name: string; logo?: ReactNode; color?: string };
export type HandoffRequestProps = {
  /** The person waiting */
  customer: string;
  /** What it is about */
  topic?: string;
  /** The tag's glyph */
  icon?: ReactNode;
  ticket?: string | number;
  /** Where the conversation happens */
  channel?: string;
  channelIcon?: ReactNode;
  /** When the agents asked for a person */
  waitingSince?: number | Date;
  /** The agents that tried */
  agents: HandoffAgent[];
  taken?: boolean;
  defaultTaken?: boolean;
  /** A promise shows "Joining" until it settles */
  onTakeOver?: () => void | Promise<unknown>;
  /** A promise shows "Leaving" until it settles */
  onHandBack?: () => void | Promise<unknown>;
  className?: string;
};

const Bubble = ({ size = 13 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z" /></svg>;
const clock = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

export function HandoffRequest({ customer, topic = "Support", icon, ticket, channel = "Live chat", channelIcon, waitingSince, agents, taken: controlled, defaultTaken = false, onTakeOver, onHandBack, className }: HandoffRequestProps) {
  const [taken, setTaken] = useControllable(controlled, defaultTaken);
  const [busy, setBusy] = useState(false);
  const [since, setSince] = useState<number>();
  const [now, setNow] = useState<number>();
  const [said, setSaid] = useState("");
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // The time is only known in the browser
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { const t = Date.now(); setSince(taken ? t : undefined); setNow(t); }, [taken]);

  const from = taken ? since : waitingSince === undefined ? undefined : +waitingSince;
  const seconds = now === undefined || from === undefined || Number.isNaN(from) ? undefined : Math.max(0, Math.floor((now - from) / 1000));
  const minutes = seconds === undefined ? undefined : Math.floor(seconds / 60);
  const press = async () => {
    if (busy) return;
    const next = !taken;
    setBusy(true);
    try {
      await (next ? onTakeOver : onHandBack)?.();
      if (!alive.current) return;
      setTaken(next);
      setSaid(next ? `You took over the conversation with ${customer}` : `${customer} is back with the agents`);
    } catch {
      if (alive.current) setSaid(next ? "Taking over didn't work. Try again." : "Handing back didn't work. Try again.");
    }
    if (alive.current) setBusy(false);
  };
  const failed = said.includes("didn't work") && !busy;

  return (
    <div className={cx("ax ax-handoff-request", className)}>
      <Styles id="handoff-request" css={css} /><AgentStyles />
      <Live>{said}</Live>
      <div className="ax-card ax-handoff-request__card" role="group" aria-label={customer} data-taken={taken || undefined}>
        <div className="ax-handoff-request__top">
          <Tag tone="blue" className="ax-handoff-request__topic">{icon ?? <Bubble />}<span className="ax-cut">{topic}</span></Tag>
          <span className="ax-handoff-request__clock">
            {ticket !== undefined && ticket !== "" && <span className="ax-handoff-request__ticket ax-num" key={ticket}><span className="ax-sr">Ticket </span>#{ticket}</span>}
            {seconds !== undefined && <><span aria-hidden="true"><span key={`${taken}`} className="ax-handoff-request__swap">{taken ? "With you" : "Waiting"}</span> <span className="ax-num">{clock(seconds)}</span></span><span className="ax-sr">{taken ? "With you" : "Waiting"} for {minutes ? `${minutes} minute${minutes === 1 ? "" : "s"}` : "less than a minute"}</span></>}
          </span>
        </div>
        <div className="ax-handoff-request__who" key={customer}><h3 className="ax-cut" title={customer}>{customer}</h3><p>{channelIcon ? <span className="ax-handoff-request__channel">{channelIcon}</span> : <Bubble size={14} />}<span className="ax-cut">{channel}</span></p></div>
        <div className="ax-handoff-request__foot">
          <span className="ax-sr">{agents.length ? `Tried by ${list(agents.map((a) => a.name))}` : "No agent tried yet"}</span>
          <span className="ax-handoff-request__stack" aria-hidden="true">
            <span className="ax-handoff-request__face ax-handoff-request__you" data-name="You"><span><PixelMark id="you" color="var(--x-ink)" size={16} active={taken} /></span></span>
            {agents.slice(0, 4).map((a) => <span key={a.id} className="ax-handoff-request__face" data-name={a.name}><span style={a.color ? { color: toneColor(a.color) } : undefined}>{a.logo ?? <PixelMark id={a.id} color={a.color} size={16} />}</span></span>)}
            {agents.length > 4 && <span className="ax-handoff-request__face ax-num" data-name={list(agents.slice(4).map((a) => a.name))}><span>+{agents.length - 4}</span></span>}
          </span>
          <button type="button" className="ax-handoff-request__button" data-failed={failed || undefined} aria-busy={busy} aria-label={taken ? `Hand ${customer} back to the agents` : `Take over the ${channel.toLowerCase()} with ${customer}`} onClick={press}>
            <span data-on={(!busy && !taken) || undefined}>Take over</span><span data-on={(!busy && taken) || undefined}>Hand back</span>
            <span data-on={busy || undefined}><i />{taken ? "Leaving" : "Joining"}</span>
          </button>
        </div>
      </div>
      {failed && <p className="ax-handoff-request__error">{said}</p>}
    </div>
  );
}

const css = /* css */ `
.ax-handoff-request { width: 100%; max-width: 360px; container-type: inline-size; }
.ax-handoff-request__card { padding: 12px 14px 14px; }
.ax-handoff-request__top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ax .ax-handoff-request__topic { flex: 0 1 auto; min-width: 0; } .ax-handoff-request__topic svg { flex: none; }
.ax-handoff-request__clock { display: flex; gap: 8px; font-size: 12px; color: var(--x-muted); white-space: nowrap; flex: none; } .ax-handoff-request__ticket { color: var(--x-faint); animation: ax-handoff-request-in .4s .16s var(--x-ease) backwards; }
.ax-handoff-request__swap { display: inline-block; animation: ax-handoff-request-in .3s var(--x-ease); } @keyframes ax-handoff-request-in { from { opacity: 0; filter: blur(4px); } }
.ax-handoff-request__who { margin: 12px 0 16px; } .ax-handoff-request__who h3 { font-size: 16px; line-height: 24px; font-weight: 600; animation: ax-handoff-request-in .4s var(--x-ease); }
.ax-handoff-request__who p { display: flex; align-items: center; gap: 6px; color: var(--x-muted); animation: ax-handoff-request-in .4s .08s var(--x-ease) backwards; } .ax-handoff-request__who svg { flex: none; } .ax-handoff-request__channel { display: grid; width: 14px; height: 14px; flex: none; } .ax-handoff-request__channel > * { width: 100%; height: 100%; }
.ax-handoff-request__foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.ax-handoff-request__stack { display: flex; }
.ax-handoff-request__face { position: relative; width: 28px; height: 28px; margin-inline-start: -7px; transition: width .35s var(--x-ease), margin .35s var(--x-ease), opacity .3s; } .ax-handoff-request__face > span { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--x-surface); box-shadow: 0 0 0 2px var(--x-surface), inset 0 0 0 1px var(--x-border2); font-size: 11px; color: var(--x-muted); transition: transform .2s var(--x-ease); }
.ax-handoff-request__face > span > :is(svg, img):not(.ax-pix) { width: 16px; height: 16px; }
.ax-handoff-request__you { width: 0; margin: 0; opacity: 0; overflow: hidden; border-radius: 50%; } .ax-handoff-request__you + .ax-handoff-request__face { margin-inline-start: 0; }
[data-taken] .ax-handoff-request__you { width: 28px; opacity: 1; overflow: visible; z-index: 1; } [data-taken] .ax-handoff-request__you + .ax-handoff-request__face { margin-inline-start: -7px; } [data-taken] .ax-handoff-request__face:not(.ax-handoff-request__you) > span > * { opacity: .4; }
.ax-handoff-request__face::after { content: attr(data-name); position: absolute; bottom: calc(100% + 7px); inset-inline-start: 50%; transform: translateX(-50%); padding: 2px 7px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; line-height: 18px; white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity .12s; z-index: 5; }
@media (hover: hover) { .ax-handoff-request__face:hover > span { transform: translateY(-3px); } .ax-handoff-request__face:hover::after { opacity: 1; } .ax-handoff-request__face:hover { z-index: 2; } }
.ax-handoff-request__button { position: relative; display: grid; place-items: center; height: 32px; padding: 0 14px; border-radius: 8px; font-weight: 500; flex: none; background: var(--x-primary); color: var(--x-on-primary); transition: background-color .25s, color .25s, box-shadow .25s, transform .15s; }
.ax-handoff-request__button:hover { opacity: .9; } .ax-handoff-request__button:active { transform: scale(.98); }
[data-taken] .ax-handoff-request__button { background: var(--x-surface); color: var(--x-ink); box-shadow: inset 0 0 0 1px var(--x-border2); }
.ax-handoff-request__button > span { grid-area: 1 / 1; display: flex; align-items: center; gap: 6px; opacity: 0; filter: blur(3px); transition: opacity .2s, filter .2s; } .ax-handoff-request__button > [data-on] { opacity: 1; filter: none; }
.ax-handoff-request__button i { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid currentColor; border-right-color: transparent; animation: ax-spin .7s linear infinite; }
.ax-handoff-request__error { margin-top: 6px; font-size: 12px; color: var(--x-red); }
@container (max-width: 299.9px) { .ax-handoff-request__ticket { display: none; } } @container (max-width: 239.9px) { .ax-handoff-request__who p > .ax-cut { display: none; } }
@media (pointer: coarse) { .ax-handoff-request__button::after { content: ""; position: absolute; inset: -6px 0; } }
`;
