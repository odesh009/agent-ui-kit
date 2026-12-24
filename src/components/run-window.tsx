"use client";
import { useId, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AgentStyles, PixelMark, clamp } from "../lib/agent";
import { AxButton, Icon, Styles, cx, useLatest, useWidth } from "../lib/core";

export type RunWindowProps = {
  /** The ruler in minutes from midnight, e.g. [510, 690] for 08:30 to 11:30 */
  range: [number, number];
  /** The window in minutes from midnight; kept inside the ruler and at least two steps long */
  start: number;
  end: number;
  /** Now, in minutes */
  now?: number;
  /** Makes the window movable */
  onChange?: (start: number, end: number) => void;
  /** What the window snaps to, in minutes */
  step?: number;
  /** The agent that runs in it */
  agent?: { id: string; name: string };
  /** What runs, under the ruler */
  label?: string;
  title?: string;
  /** A small mark before the title; a calendar by default */
  icon?: ReactNode;
  actionLabel?: string;
  /** Shows the button on the top right */
  onAction?: () => void;
  className?: string;
};

const clock = (n: number) => { const m = ((Math.round(n) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const length = (m: number) => { const r = Math.max(0, Math.round(m)); return r < 60 ? `${r} min` : `${Math.floor(r / 60)}h${r % 60 ? ` ${r % 60}m` : ""}`; };
type Part = "move" | "start" | "end";

export function RunWindow({ range, start, end, now, onChange, step = 5, agent = { id: "agent", name: "Agent" }, label = "Run", title = "Run Window", icon, actionLabel = "Open", onAction, className }: RunWindowProps) {
  const heading = useId();
  const ruler = useRef<HTMLDivElement>(null);
  const width = useWidth(ruler, 440);
  const snap = Number.isFinite(step) && step > 0 ? step : 5;
  const lo = Number.isFinite(range?.[0]) ? range[0] : 0;
  const hi = Number.isFinite(range?.[1]) && range[1] > lo ? range[1] : lo + 180;
  const least = Math.min(snap * 2, hi - lo);
  const a = clamp(Number.isFinite(start) ? start : lo, lo, hi - least);
  const b = clamp(Number.isFinite(end) ? end : a + least, a + least, hi);
  const pct = (m: number) => ((m - lo) / (hi - lo)) * 100;
  const px = (m: number) => (pct(m) / 100) * width;

  const move = (part: Part, by: number, from: [number, number]) => {
    const [s, e] = from, to = (m: number) => Math.round(m / snap) * snap;
    let next: [number, number];
    if (part === "move") { const at = clamp(to(s + by), lo, hi - (e - s)); next = [at, at + (e - s)]; }
    else if (part === "start") next = [clamp(to(s + by), lo, e - least), e];
    else next = [s, clamp(to(e + by), s + least, hi)];
    if (next[0] !== a || next[1] !== b) onChange?.(...next);
  };
  const latest = useLatest(move);
  const grab = (part: Part) => (e: PointerEvent<HTMLElement>) => {
    if (!onChange || e.button !== 0) return;
    e.stopPropagation();
    const el = e.currentTarget, x = e.clientX, from: [number, number] = [a, b], scale = (hi - lo) / (ruler.current?.clientWidth || 1);
    el.setPointerCapture?.(e.pointerId);
    ruler.current!.dataset.drag = "";
    const drag = (ev: globalThis.PointerEvent) => latest.current(part, (ev.clientX - x) * scale, from);
    const stop = () => { delete ruler.current?.dataset.drag; el.removeEventListener("pointermove", drag); el.removeEventListener("pointerup", stop); el.removeEventListener("pointercancel", stop); };
    el.addEventListener("pointermove", drag); el.addEventListener("pointerup", stop); el.addEventListener("pointercancel", stop);
  };
  const keys = (part: Part) => (e: KeyboardEvent) => {
    const way = /Right|Up/.test(e.key) ? 1 : /Left|Down/.test(e.key) ? -1 : 0;
    if (!way || !e.key.startsWith("Arrow") || !onChange) return;
    e.preventDefault(); e.stopPropagation();
    move(part, way * (e.shiftKey ? 30 : snap), [a, b]);
  };
  const slider = (part: Part) => {
    const value = part === "end" ? b : a;
    return { role: "slider", tabIndex: onChange ? 0 : -1, "aria-disabled": !onChange || undefined, "aria-valuemin": lo, "aria-valuemax": hi, "aria-valuenow": value, "aria-valuetext": part === "move" ? `${clock(a)} to ${clock(b)}` : clock(value), "aria-label": part === "move" ? `${label}, window` : part === "start" ? "Start" : "End", onPointerDown: grab(part), onKeyDown: keys(part) } as const;
  };

  const every = hi - lo <= 360 ? 15 : hi - lo <= 1440 ? 60 : 180;
  const major = every === 15 ? 60 : every === 60 ? (hi - lo > 720 ? 180 : 120) : 720;
  const ticks = Array.from({ length: Math.floor(hi / every) - Math.ceil(lo / every) + 1 }, (_, i) => (Math.ceil(lo / every) + i) * every);
  const time = Number.isFinite(now) ? now! : null;
  const running = time !== null && time >= a && time < b;
  const state = time === null ? "" : time < a ? `Starts in ${length(a - time)}` : running ? `Running, ${length(b - time)} left` : "Over for today";
  // Short windows join their two times into one label; at the edges they lean inward
  const joined = px(b) - px(a) < 74;
  const lean = (m: number, half: number) => clamp(px(m), half, Math.max(half, width - half));
  const near = (m: number) => Math.min(Math.abs(px(m) - px(a)), Math.abs(px(m) - px(b))) < 46 || (joined && Math.abs(px(m) - px((a + b) / 2)) < 70);

  return (
    <section className={cx("ax ax-card ax-run-window", className)} aria-labelledby={heading}>
      <Styles id="run-window" css={css} /><AgentStyles />
      <header><span className="ax-run-window__icon" aria-hidden="true">{icon ?? <Icon name="calendar" />}</span><b id={heading} className="ax-cut" title={title}>{title}</b>{onAction && <AxButton onClick={onAction}>{actionLabel}</AxButton>}</header>
      <div ref={ruler} className="ax-run-window__ruler" dir="ltr" data-movable={onChange ? "" : undefined}>
        <div className="ax-run-window__times ax-num" aria-hidden="true">
          {ticks.filter((t) => t % major === 0 && !near(t)).map((t) => <span key={t} data-soft style={{ left: lean(t, 16) }}>{clock(t)}</span>)}
          {joined ? <span style={{ left: lean((a + b) / 2, 38) }}>{clock(a)}–{clock(b)}</span> : <><span style={{ left: lean(a, 16) }}>{clock(a)}</span><span style={{ left: lean(b, 16) }}>{clock(b)}</span></>}
        </div>
        <div className="ax-run-window__lane">
          {ticks.map((t) => <i key={t} data-major={t % major === 0 || undefined} style={{ left: `${pct(t)}%` }} />)}
          <div {...slider("move")} className="ax-run-window__window" data-running={running || undefined} data-tight={px(b) - px(a) < 46 || undefined} style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%`, "--past": time === null ? "0%" : `${clamp(((time - a) / (b - a)) * 100, 0, 100)}%` } as CSSProperties}>
            <span className="ax-run-window__past" aria-hidden="true" />
            <PixelMark id={agent.id} color="blue" size={16} active={running} /><span className="ax-cut ax-run-window__name" title={agent.name}>{agent.name}</span>
          </div>
          {onChange && <><span {...slider("start")} className="ax-run-window__grip" style={{ left: `${pct(a)}%` }} /><span {...slider("end")} className="ax-run-window__grip" style={{ left: `${pct(b)}%` }} data-end /></>}
          {time !== null && time >= lo && time <= hi && <span className="ax-run-window__now" style={{ left: `${pct(time)}%` }} title={`Now, ${clock(time)}`} />}
        </div>
      </div>
      <footer className="ax-num"><span className="ax-cut"><b title={label}>{label}</b> <span className="ax-muted">{length(b - a)}</span></span><span className="ax-muted">{state}</span></footer>
    </section>
  );
}

const css = /* css */ `
.ax-run-window { width: 100%; container-type: inline-size; padding: 10px 14px 13px; --from: var(--ui-rwnc-from, color-mix(in srgb, var(--x-blue) 20%, var(--x-surface))); --to: var(--ui-rwnc-to, var(--x-blue)); }
.ax-run-window header { display: flex; align-items: center; gap: 8px; height: 28px; } .ax-run-window header b { font-weight: 500; } .ax-run-window header .ax-btn { margin-left: auto; margin-right: -6px; }
.ax-run-window__icon { display: inline-grid; color: var(--ui-rwnc-icon, var(--x-red)); }
.ax-run-window__ruler { margin: 12px 0 12px; }
.ax-run-window__times { position: relative; height: 18px; font-size: 12px; line-height: 16px; font-weight: 500; } .ax-run-window__times span { position: absolute; transform: translateX(-50%); white-space: nowrap; transition: left .3s var(--x-ease); } .ax-run-window__times [data-soft] { color: var(--x-faint); font-weight: 400; transition: none; }
.ax-run-window__lane { position: relative; height: 44px; } .ax-run-window__lane > i { position: absolute; bottom: 0; width: 1px; height: 8px; background: var(--x-border2); } .ax-run-window__lane > i[data-major] { height: 14px; }
.ax-run-window__window { position: absolute; top: 2px; bottom: 5px; display: flex; align-items: center; justify-content: center; gap: 7px; padding: 0 10px; overflow: hidden; border-radius: 9px; background: var(--from); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--to) 35%, transparent); font-size: 12px; font-weight: 500; touch-action: pan-y; user-select: none; -webkit-user-select: none; transition: left .3s var(--x-ease), width .3s var(--x-ease); }
.ax-run-window__window[data-tight] { padding: 0; } .ax-run-window__window[data-tight] .ax-run-window__name { display: none; } .ax-run-window__window > :not(.ax-run-window__past) { position: relative; }
.ax-run-window__past { position: absolute; inset: 0 auto 0 0; width: var(--past); overflow: hidden; background: color-mix(in srgb, var(--to) 32%, transparent); transition: width .3s var(--x-ease); } [data-running] > .ax-run-window__past::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 60%, transparent), transparent); animation: ax-run-window-sweep 2.2s ease-in-out infinite; }
.ax-run-window__grip { position: absolute; top: 2px; bottom: 5px; width: 14px; cursor: ew-resize; touch-action: none; border-radius: 6px; transition: left .3s var(--x-ease); } .ax-run-window__grip[data-end] { transform: translateX(-100%); } .ax-run-window__grip::after { content: ""; position: absolute; left: 5px; top: 50%; width: 3px; height: 14px; margin-top: -7px; border-radius: 2px; background: var(--to); opacity: .55; transition: opacity .15s, height .15s, margin .15s; } .ax-run-window__grip[data-end]::after { left: 6px; } .ax-run-window__grip:is(:hover, :focus-visible)::after { opacity: 1; height: 18px; margin-top: -9px; }
[data-movable] .ax-run-window__window { cursor: grab; } [data-drag] .ax-run-window__window { cursor: grabbing; } .ax-run-window [data-drag] :is(.ax-run-window__window, .ax-run-window__grip, .ax-run-window__times span, .ax-run-window__past) { transition: none; }
.ax-run-window__now { position: absolute; top: -3px; bottom: 0; width: 1.5px; margin-left: -.75px; background: var(--x-red); transition: left .3s var(--x-ease); pointer-events: none; } .ax-run-window__now::before { content: ""; position: absolute; left: -2px; top: -2px; width: 5.5px; height: 5.5px; border-radius: 50%; background: inherit; }
.ax-run-window footer { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; } .ax-run-window footer b { font-weight: 500; font-size: 13px; } .ax-run-window footer > :last-child { white-space: nowrap; }
@keyframes ax-run-window-sweep { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@container (max-width: 420px) { .ax-run-window__name, .ax-run-window__times [data-soft] { display: none; } }
@media (prefers-reduced-motion: reduce) { [data-running] > .ax-run-window__past::after { display: none; } }
`;
