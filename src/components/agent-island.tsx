"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { AgentStyles, PixelMark, clamp } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useControllable, useOutside, type IconName } from "../lib/core";

export type IslandStep = {
  id: string;
  /** Picks the glyph, and its color while the agent is on it */
  kind?: "think" | "search" | "read" | "edit" | "run" | "write" | "tool";
  /** What the agent does, in the present tense */
  label: string;
  /** One short fact, "212 lines" */
  detail?: string;
};
export type AgentIslandProps = {
  /** In order; the last one is the step the agent is on */
  steps: IslandStep[];
  agent: { id?: string; name: string; color?: string };
  status?: "idle" | "working" | "paused" | "done";
  /** 0 to 1 fills the ring; it spins when left out */
  progress?: number;
  /** Seconds */
  elapsed?: number;
  /** What the pill says once the run is done */
  summary?: string;
  /** Shown as the panel instead of the pill */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Adds Pause and Resume */
  onPauseChange?: (paused: boolean) => void;
  /** Adds Stop */
  onStop?: () => void;
  /** Read out before the agent's name */
  label?: string;
  className?: string;
};

const GLYPH: Record<NonNullable<IslandStep["kind"]>, [IconName, string]> = { think: ["bulb", "amber"], search: ["search", "blue"], read: ["file", "blue"], edit: ["pencil", "purple"], run: ["bolt", "green"], write: ["pencil", "purple"], tool: ["settings", "amber"] };
const useSafeLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}` : Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function AgentIsland({ steps, agent, status = "working", progress, elapsed, summary = "Done", open: openProp, defaultOpen = false, onOpenChange, onPauseChange, onStop, label = "Agent", className }: AgentIslandProps) {
  const uid = useId();
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const shape = useRef<HTMLDivElement>(null), head = useRef<HTMLButtonElement>(null), sizer = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState<number>();
  const now = steps[steps.length - 1];
  const text = status === "done" ? summary : status === "paused" ? "Paused" : status === "idle" ? "Ready" : now?.label ?? "Starting";
  const time = Number.isFinite(elapsed) && elapsed! >= 0 ? clock(elapsed!) : null;
  const last = useRef(text), [old, setOld] = useState<{ text: string; id: number } | null>(null);

  useSafeLayout(() => { setWidth(sizer.current?.offsetWidth || undefined); }, [text, time?.length]);
  useEffect(() => {
    if (last.current === text) return;
    setOld((o) => ({ text: last.current, id: (o?.id ?? 0) + 1 }));
    last.current = text;
    const timer = setTimeout(() => setOld(null), 260);
    return () => clearTimeout(timer);
  }, [text]);
  useOutside(open, shape, () => setOpen(false));
  const keys = (e: KeyboardEvent) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); head.current?.focus(); } };

  const share = status === "done" ? 1 : Number.isFinite(progress) ? clamp(progress!, 0, 1) : null;
  // One more than fits, so the oldest row can slide out at the top
  const rows = steps.slice(-4), offset = Math.max(0, rows.length - 3);
  return (
    <div className={cx("ax ax-agent-island", className)}>
      <Styles id="agent-island" css={css} /><AgentStyles />
      <div ref={shape} className="ax-agent-island__shape" data-open={open || undefined} onKeyDown={keys} style={{ "--w": width ? `${width}px` : undefined } as CSSProperties}>
        <button ref={head} type="button" className="ax-agent-island__head" aria-expanded={open} aria-controls={uid} aria-label={`${label} ${agent.name}: ${text}. ${open ? "Hide" : "Show"} details`} onClick={() => setOpen(!open)}>
          <PixelMark id={agent.id ?? agent.name} color={agent.color ?? "blue"} size={16} active={status === "working"} />
          <span className="ax-agent-island__words">
            {old && <span key={`o${old.id}`} className="ax-agent-island__out ax-cut" aria-hidden="true">{open ? "" : old.text}</span>}
            <span key={open ? "name" : text} className={cx("ax-agent-island__in ax-cut", !open && status === "working" && "ax-shimmer")}>{open ? <b>{agent.name}</b> : text}</span>
          </span>
          {time && <span className="ax-agent-island__time ax-num">{time}</span>}
          <span className="ax-agent-island__ring" data-status={status} data-spin={(status === "working" && share === null) || undefined}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="8" /><circle cx="10" cy="10" r="8" pathLength={1} strokeDasharray={`${share ?? 0.28} 1`} />
              {status === "done" && <path d="M6.500 10.300l2.400 2.300 4.600-4.900" pathLength={1} />}{status === "paused" && <path d="M8.200 7.500v5M11.800 7.500v5" />}</svg>
          </span>
        </button>
        <div id={uid} className="ax-agent-island__panel" role="group" aria-label={`${agent.name}'s last steps`} inert={!open}>
          <ol className="ax-agent-island__steps">
            {!rows.length && <li className="ax-muted">No steps yet</li>}
            {rows.map((s, i) => { const on = i === rows.length - 1 && status !== "done", [icon, tone] = GLYPH[s.kind ?? "tool"] ?? GLYPH.tool;
              return <li key={`${s.id}${rows.findIndex((r) => r.id === s.id) === i ? "" : i}`} data-gone={i < offset || undefined} aria-current={on ? "step" : undefined} aria-hidden={i < offset || undefined}>
                <span className="ax-agent-island__glyph" data-on={on || undefined} style={{ color: on ? `var(--x-${tone})` : undefined }}><Icon name={icon} size={14} /><Icon name="check" size={14} /></span>
                <span className={cx("ax-cut", on && status === "working" && "ax-shimmer")} title={s.label}>{s.label}</span>{s.detail && <small className="ax-num">{s.detail}</small>}</li>; })}
          </ol>
          <div className="ax-agent-island__foot">
            <span className="ax-muted ax-cut">{status === "done" ? summary : status === "paused" ? "Paused" : status === "idle" ? "Ready" : share !== null ? `${Math.round(share * 100)}% done` : "Working"}</span>
            {onPauseChange && (status === "working" || status === "paused") && <AxButton tone="secondary" onClick={() => onPauseChange(status !== "paused")}>{status === "paused" ? "Resume" : "Pause"}</AxButton>}
            {onStop && (status === "working" || status === "paused") && <AxButton tone="secondary" className="ax-agent-island__stop" onClick={onStop}>Stop</AxButton>}
          </div>
        </div>
        <span ref={sizer} className="ax-agent-island__sizer" aria-hidden="true"><span>{text}</span>{time && <span className="ax-num">{time}</span>}</span>
      </div>
      <Live>{status === "done" ? `${agent.name} is done: ${summary}` : text}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-island { position: relative; width: 100%; height: 40px; container-type: inline-size; }
.ax-agent-island__shape { --spring: linear(0, .32 14%, .72 28%, .97 42%, 1.035 54%, 1.02 68%, 1); position: absolute; z-index: 20; top: 0; left: 50%; translate: -50% 0; width: min(var(--w, 220px), 360px, 100cqw); height: 40px; border-radius: 20px; overflow: hidden; background: var(--x-surface); box-shadow: var(--x-shadow), 0 6px 18px -8px rgb(0 0 0 / .18); transition: width .45s var(--spring), height .4s var(--x-ease), border-radius .3s var(--x-ease), box-shadow .3s; }
.ax-agent-island__shape[data-open] { width: min(340px, 100cqw); height: 182px; border-radius: 18px; box-shadow: var(--x-shadow), 0 18px 44px -16px rgb(0 0 0 / .3); }
.ax-agent-island .ax-agent-island__head { display: flex; align-items: center; gap: 9px; width: 100%; height: 40px; padding: 0 11px 0 13px; border-radius: 20px; }
.ax-agent-island__head:focus-visible { outline-offset: -3px; }
.ax-agent-island__words { position: relative; flex: 1; min-width: 0; height: 20px; text-align: left; }
.ax-agent-island__words > span { position: absolute; inset: 0; line-height: 20px; }
.ax-agent-island__words b { font-weight: 550; }
.ax-agent-island__in { animation: ax-agent-island-in .32s var(--x-ease) .06s backwards; }
.ax-agent-island__out { opacity: 0; animation: ax-agent-island-out .24s ease-in; }
.ax-agent-island__time { font-size: 12px; color: var(--x-muted); }
.ax-agent-island__ring { display: grid; flex: none; color: var(--x-blue); }
.ax-agent-island__ring[data-status="done"] { color: var(--x-green); }
.ax-agent-island__ring:is([data-status="paused"], [data-status="idle"]) { color: var(--x-muted); }
.ax-agent-island__ring svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.ax-agent-island__ring circle { transform: rotate(-90deg); transform-origin: center; transition: stroke-dasharray .5s var(--x-ease); }
.ax-agent-island__ring circle:first-child { opacity: .2; }
.ax-agent-island__ring[data-status="idle"] circle:nth-child(2) { opacity: 0; }
.ax-agent-island__ring[data-spin] svg { animation: ax-spin 1s linear infinite; }
.ax-agent-island__ring[data-status="done"] path { stroke-dasharray: 1; animation: ax-agent-island-check .35s var(--x-ease) .2s backwards; }
.ax-agent-island__panel { width: min(340px, 100cqw); padding: 2px 13px 11px; opacity: 0; transition: opacity .15s; }
.ax-agent-island__shape[data-open] .ax-agent-island__panel { opacity: 1; transition: opacity .3s .1s; }
.ax-agent-island__steps { height: 84px; overflow: hidden; }
.ax-agent-island__steps li { display: flex; align-items: center; gap: 9px; height: 28px; transition: margin .35s var(--x-ease), opacity .25s; }
.ax-agent-island__steps li[data-gone] { margin-top: -28px; opacity: 0; }
.ax-agent-island__steps li:last-child { animation: ax-agent-island-in .3s var(--x-ease) backwards; }
.ax-agent-island__steps small { margin-left: auto; padding-left: 8px; flex: none; font-size: 12px; color: var(--x-muted); }
.ax-agent-island__steps li:not([aria-current]) { color: var(--x-muted); }
.ax-agent-island__glyph { position: relative; width: 14px; height: 14px; margin: 0 1px; flex: none; }
.ax-agent-island__glyph svg { position: absolute; inset: 0; transition: opacity .3s; }
.ax-agent-island__glyph[data-on] svg:last-child, .ax-agent-island__glyph:not([data-on]) svg:first-child { opacity: 0; }
.ax-agent-island__foot { display: flex; align-items: center; gap: 6px; height: 45px; padding-top: 11px; font-size: 12px; }
.ax-agent-island__foot > span { flex: 1; }
.ax-agent-island .ax-agent-island__stop { color: var(--x-danger); }
.ax-agent-island__sizer { position: absolute; top: 0; left: 0; visibility: hidden; white-space: nowrap; padding: 0 45px 0 42px; pointer-events: none; }
.ax-agent-island__sizer .ax-num { font-size: 12px; margin-left: 9px; }
@keyframes ax-agent-island-in { from { opacity: 0; filter: blur(4px); transform: translateY(8px); } }
@keyframes ax-agent-island-out { from { opacity: 1; } to { opacity: 0; filter: blur(4px); transform: translateY(-8px); } }
@keyframes ax-agent-island-check { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
`;
