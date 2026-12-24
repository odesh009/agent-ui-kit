"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, clamp } from "../lib/agent";
import { Icon, Styles, cx, useControllable, useWidth } from "../lib/core";

export type GroupAgent = {
  id: string;
  name: string;
  /** In a circle; its pixel mark when left out */
  logo?: ReactNode;
  color?: string;
  /** What the lead handed it */
  task?: string;
  /** queued when left out */
  state?: "queued" | "working" | "done";
};
export type GroupMessage = {
  /** Agent id; anything else shows as written */
  from: string;
  to: string;
  text: string;
};
export type AgentGroupProps = {
  /** What the group works on */
  title: string;
  /** The agent that hands the work out */
  lead: GroupAgent;
  /** The subagents, one row each */
  agents: GroupAgent[];
  /** The last message between them */
  message?: GroupMessage;
  /** Logos in the folded pill before "+N", the lead's included (2-6) */
  max?: number;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
};

const HEAD = 58, ROW = 44, MSG = 46, ROWS = 8, STEP = 20;
const STATE = { queued: "queued", working: "at work", done: "done" };

export function AgentGroup({ title, lead, agents, message, max = 4, open: openProp, defaultOpen = false, onOpenChange, className }: AgentGroupProps) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null), pill = useRef<HTMLButtonElement>(null), close = useRef<HTMLButtonElement>(null);
  const [open, set] = useControllable(openProp, defaultOpen, onOpenChange);
  const [scroll, setScroll] = useState(0);
  const room = useWidth(root, 340), wide = Math.min(340, room);
  const moved = useRef(false);
  const go = (next: boolean) => { moved.current = true; setScroll(0); set(next); };
  // The focus follows: onto ✕ when it opens, back to the pill when it folds
  useEffect(() => { if (moved.current) (open ? close : pill).current?.focus({ preventScroll: true }); moved.current = false; }, [open]);

  const limit = clamp(Math.round(max) || 4, 2, 6), shown = agents.slice(0, limit - 1), more = agents.length - shown.length;
  const count = (s: GroupAgent["state"]) => agents.filter((a) => (a.state ?? "queued") === s).length;
  const working = count("working"), done = count("done"), rows = Math.min(ROWS, agents.length), list = agents.length ? rows * ROW + 6 : 34;
  const pillWidth = 8 + 28 + shown.length * STEP + (more > 0 ? 28 : 0) + 8;
  const size = open ? { width: wide, height: HEAD + list + (message ? MSG : 8), borderRadius: 16 } : { width: pillWidth, height: 40, borderRadius: 20 };
  const name = (id: string) => [lead, ...agents].find((a) => a.id === id)?.name ?? id;
  const say = `${title}. ${lead.name} leads ${agents.length} ${agents.length === 1 ? "subagent" : "subagents"}, ${working} at work, ${done} done`;
  const logo = (a: GroupAgent, i: number, to: { x: number; y: number; s: number }) => {
    const stacked = i <= shown.length, at = open ? to : { x: 6 + Math.min(i, shown.length) * STEP, y: 6, s: 28 };
    return (
      <span key={a.id} className="ax-agent-group__logo" data-faint={(open && i > 0 && (a.state ?? "queued") === "queued") || undefined} data-out={(!open && !stacked) || undefined} style={{ "--x": `${at.x}px`, "--y": `${at.y}px`, "--k": at.s / 28, zIndex: 20 - Math.min(i, 19) } as CSSProperties}>
        {a.logo ?? <PixelMark id={a.id} color={a.color} size={15} active={a.state === "working"} />}
      </span>
    );
  };

  return (
    <div ref={root} className={cx("ax ax-agent-group", className)} onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); go(false); } }}>
      <Styles id="agent-group" css={css} /><AgentStyles />
      <div className="ax-agent-group__shape" data-open={open || undefined} style={size} role={open ? "group" : undefined} aria-label={open ? title : undefined} onClick={(e) => { if (open && !(e.target as HTMLElement).closest("button") && !window.getSelection()?.toString()) go(false); }}>
        <button ref={pill} type="button" className="ax-agent-group__pill" aria-expanded={false} aria-label={`${say}. Show the group`} inert={open} onClick={() => go(true)}>{more > 0 && <span className="ax-num">+{more}</span>}</button>
        <div className="ax-agent-group__card" inert={!open} style={{ width: wide }}>
          <div className="ax-agent-group__head"><div><b className="ax-cut" title={title}>{title}</b><span className="ax-cut">{lead.name}{agents.length ? ` leads ${agents.length}` : ""}</span></div>
            {working > 0 && <span className="ax-num ax-agent-group__tag">{working} at work</span>}
            <button ref={close} type="button" className="ax-agent-group__close" aria-expanded={true} aria-label="Fold the group" onClick={() => go(false)}><Icon name="close" size={14} /></button></div>
          {agents.length ? (
            <ul className="ax-agent-group__list" id={`${uid}-list`} aria-label="Subagents" tabIndex={agents.length > ROWS ? 0 : undefined} data-more={agents.length > ROWS || undefined} style={{ height: list }} onScroll={(e) => setScroll(e.currentTarget.scrollTop)}>
              {agents.map((a, i) => {
                const s = a.state ?? "queued";
                return (
                  <li key={a.id} data-state={s} data-last={i === agents.length - 1 || undefined}>
                    <i aria-hidden="true" className="ax-agent-group__line" />
                    <div><b className="ax-cut" title={a.name}>{a.name}</b><span className="ax-sr">, {STATE[s]}{a.task && ": "}</span>{a.task && <span className={cx("ax-cut", s === "working" && "ax-shimmer")} title={a.task}>{a.task}</span>}</div>
                    <svg key={s} className="ax-agent-group__state" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">{s === "done" ? <path d="M5 12.500l4.500 4.500L19 7.500" /> : <circle cx="12" cy="12" r="8" pathLength={s === "queued" ? 12 : 1} strokeDasharray={s === "queued" ? "1 1" : ".32 1"} />}</svg>
                  </li>
                );
              })}
            </ul>
          ) : <p className="ax-agent-group__none">{lead.name} has no subagents yet</p>}
          {message && <div className="ax-agent-group__message"><div key={`${message.from}${message.to}${message.text}`} className="ax-in" title={message.text}><span className="ax-sr">Last message, from {name(message.from)} to {name(message.to)}: {message.text}</span><span aria-hidden="true"><b>{name(message.from)}</b><Icon name="right" size={12} /><b>{name(message.to)}</b><span className="ax-cut">{message.text}</span></span></div></div>}
        </div>
        <div className="ax-agent-group__logos" aria-hidden="true">
          <div>{logo(lead, 0, { x: 14, y: 14, s: 30 })}</div>
          {/* The rows scroll under the head, so their logos are cut there once the card is open */}
          <div data-cut={(open && agents.length > ROWS) || undefined} style={{ "--top": `${HEAD}px`, "--h": `${list}px` } as CSSProperties}>{agents.map((a, i) => logo(a, i + 1, { x: 34, y: HEAD + i * ROW + 9 - scroll, s: 26 }))}</div>
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-agent-group { width: 100%; }
.ax-agent-group__shape { position: relative; overflow: hidden; background: var(--x-surface); box-shadow: var(--x-shadow); transition: width .42s var(--x-ease), height .42s var(--x-ease), border-radius .42s var(--x-ease), box-shadow .3s; }
.ax-agent-group__shape[data-open] { box-shadow: 0 0 0 1px var(--x-border), 0 10px 30px -14px rgb(0 0 0 / .22); }
.ax-agent-group__pill { position: absolute; inset: 0; border-radius: 20px; z-index: 25; transition: opacity .2s; }
.ax-agent-group .ax-agent-group__pill:focus-visible { outline-offset: -2px; }
.ax-agent-group__shape[data-open] .ax-agent-group__pill { opacity: 0; pointer-events: none; }
.ax-agent-group__pill > span { position: absolute; right: 12px; top: 10px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-agent-group__logos, .ax-agent-group__logos > div { position: absolute; inset: 0; pointer-events: none; }
.ax-agent-group__logos > div:first-child { z-index: 21; }
.ax-agent-group__logos > div[data-cut] { clip-path: inset(var(--top) 0 calc(100% - var(--top) - var(--h)) 0); transition: clip-path 0s .42s; }
.ax-agent-group__logo { position: absolute; left: 0; top: 0; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 0 0 2.5px var(--x-surface); transform: translate(var(--x), var(--y)) scale(var(--k)); transform-origin: 0 0; transition: transform .42s var(--x-ease), opacity .3s; }
.ax-agent-group[dir="rtl"] .ax-agent-group__logo, [dir="rtl"] .ax-agent-group__logo { left: auto; right: 0; transform-origin: 100% 0; transform: translate(calc(-1 * var(--x)), var(--y)) scale(var(--k)); }
.ax-agent-group__logo[data-faint] { opacity: .5; }
.ax-agent-group__logo[data-out] { opacity: 0; }
.ax-agent-group__logo > :is(svg, img) { max-width: 16px; max-height: 16px; }
.ax-agent-group__card { position: absolute; inset-inline-start: 0; top: 0; opacity: 0; filter: blur(4px); visibility: hidden; transition: opacity .16s, filter .2s, visibility 0s .2s; }
.ax-agent-group__shape[data-open] .ax-agent-group__card { opacity: 1; filter: none; visibility: visible; transition: opacity .3s .12s, filter .35s .12s, visibility 0s; }
.ax-agent-group__head { display: flex; align-items: center; gap: 8px; height: ${HEAD}px; padding-inline: 54px 10px; }
.ax-agent-group__head > div { flex: 1; min-width: 0; display: grid; line-height: 17px; }
.ax-agent-group__head b { font-weight: 600; }
.ax-agent-group__head div span { font-size: 12px; color: var(--x-muted); }
.ax-agent-group__tag { flex: none; padding: 0 7px; border-radius: var(--x-rs); font-size: 12px; background: color-mix(in srgb, var(--x-blue) 12%, transparent); color: color-mix(in srgb, var(--x-blue) 80%, var(--x-ink)); }
.ax-agent-group__close { position: relative; display: grid; place-items: center; width: 28px; height: 28px; flex: none; border-radius: 50%; color: var(--x-muted); }
.ax-agent-group__close::after { content: ""; position: absolute; inset: -8px; }
.ax-agent-group__close:hover { background: var(--x-subtle); color: var(--x-ink); }
.ax-agent-group__list { overflow: hidden; }
.ax-agent-group__list[data-more] { overflow-y: auto; scrollbar-width: none; mask-image: linear-gradient(#000 calc(100% - 26px), transparent); }
.ax-agent-group .ax-agent-group__list:focus-visible { outline: 2px solid var(--x-focus); outline-offset: -2px; }
.ax-agent-group__list li { position: relative; display: flex; align-items: center; gap: 10px; height: ${ROW}px; padding-inline: 70px 16px; }
.ax-agent-group__line { position: absolute; inset-inline-start: 28px; top: -14px; bottom: 0; width: 12px; border-inline-start: 1.5px solid var(--x-border2); }
.ax-agent-group__list li[data-last] .ax-agent-group__line { bottom: 50%; border-bottom: 1.5px solid var(--x-border2); border-end-start-radius: 8px; width: 10px; }
.ax-agent-group__list li:not([data-last]) .ax-agent-group__line::after { content: ""; position: absolute; inset-inline-start: 0; top: calc(50% + 7px); width: 9px; border-top: 1.5px solid var(--x-border2); }
.ax-agent-group__list li > div { flex: 1; min-width: 0; display: grid; line-height: 17px; }
.ax-agent-group__list b { font-weight: 550; }
.ax-agent-group__list div > .ax-cut:last-child:not(b) { font-size: 12px; }
.ax-agent-group__list div > .ax-cut:last-child:not(b, .ax-shimmer) { color: var(--x-muted); }
.ax-agent-group__list li[data-state="queued"] > :is(div, svg) { opacity: .6; }
.ax-agent-group__state { flex: none; fill: none; stroke: var(--x-muted); stroke-width: 2.25; stroke-linecap: round; stroke-linejoin: round; animation: ax-agent-group-pop .3s var(--x-ease); }
li[data-state="queued"] > .ax-agent-group__state { stroke-linecap: butt; stroke-width: 1.75; }
li[data-state="working"] > .ax-agent-group__state { stroke: var(--x-blue); animation: ax-spin 1s linear infinite; }
li[data-state="done"] > .ax-agent-group__state { stroke: var(--x-green); }
.ax-agent-group__none { padding: 0 16px 0 54px !important; color: var(--x-muted); height: 34px; }
.ax-agent-group__message { height: ${MSG}px; padding: 0 16px; border-top: 1px solid var(--x-border); display: flex; align-items: center; font-size: 12px; }
.ax-agent-group__message > div { min-width: 0; width: 100%; }
.ax-agent-group__message span[aria-hidden] { display: flex; align-items: center; gap: 4px; white-space: nowrap; color: var(--x-muted); }
.ax-agent-group__message b { font-weight: 550; color: var(--x-ink); max-width: 30%; overflow: hidden; text-overflow: ellipsis; }
.ax-agent-group__message svg { flex: none; }
.ax-agent-group__message .ax-cut { margin-inline-start: 4px; }
[dir="rtl"] .ax-agent-group__message svg { transform: scaleX(-1); }
@keyframes ax-agent-group-pop { from { transform: scale(.4); opacity: 0; } }
`;
