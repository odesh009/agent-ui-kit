"use client";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Styles, cx, type IconName } from "../lib/core";
import { AgentStyles, Dot, PixelMark, clamp, toneColor } from "../lib/agent";

export type UseStep = { id: string; label: string; detail?: string; /** Picks the icon */ kind?: "open" | "click" | "type" | "select" | "scroll" | "wait" | "check" };
export type ComputerUseProps = {
  /** Its id makes the pixel mark, its name sits on the cursor */
  agent?: { id?: string; name: string; color?: string };
  model?: { name: string; logo?: ReactNode };
  /** In the address bar */
  url?: string;
  steps: UseStep[];
  /** Index of the step running now; `steps.length` when all are done */
  current: number;
  /** "failed" stops at the current step */
  status?: "running" | "done" | "failed";
  /** Where the pointer is, in % of the page; a new `click` number presses it */
  cursor?: { x: number; y: number; click?: number };
  /** Who has the screen */
  control?: "agent" | "you";
  /** Shows Take over while the agent works */
  onTakeOver?: () => void;
  /** Shows Hand back while you have the screen */
  onHandBack?: () => void;
  /** The page: a screenshot or your own markup */
  children?: ReactNode;
  /** Read out as the section's name */
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const ICONS: Record<string, IconName | string> = { open: "globe", select: "list", check: "check", wait: "calendar", click: "M5 4l14 6-6 2.500L10.500 19z", type: "M3 7h18v10H3zM7 11h.01M12 11h.01M17 11h.01M8 14h8", scroll: "M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4" };
const Glyph = ({ kind = "click" }: { kind?: string }) => { const icon = ICONS[kind] ?? ICONS.click; return icon.startsWith("M") ? <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg> : <Icon name={icon as IconName} size={14} />; };
const share = (n: number) => (Number.isFinite(n) ? clamp(n, 0, 100) : 50);

export function ComputerUse({ agent = { name: "Browser agent" }, model, url, steps: given, current, status = "running", cursor, control = "agent", onTakeOver, onHandBack, children, title = "Computer use", className }: ComputerUseProps) {
  const steps = given.filter((s, i) => given.findIndex((o) => o.id === s.id) === i);
  const at = clamp(Number.isFinite(current) ? Math.floor(current) : 0, 0, steps.length);
  const done = status === "done" || (status === "running" && at >= steps.length && steps.length > 0), failed = status === "failed", yours = control === "you" && !done && !failed;
  const works = !done && !failed && !yours, step = steps[Math.min(at, steps.length - 1)];
  const state = done ? "Done" : failed ? "Stopped" : yours ? "You're in control" : "Working";
  const held = useRef(false);
  // Take over and Hand back swap places, so the focus stays on the button; once neither is left it goes to the card
  const root = useRef<HTMLElement>(null);
  const action = works && onTakeOver ? { label: "Take over", run: onTakeOver } : yours && onHandBack ? { label: "Hand back", run: onHandBack } : null;
  const shown = !!action;
  useEffect(() => { if (!shown && held.current) { root.current?.focus(); held.current = false; } }, [shown]);
  const tint = toneColor(agent.color ?? "blue");

  return (
    <section ref={root} tabIndex={-1} className={cx("ax ax-card ax-computer-use", className)} aria-label={title} data-state={done ? "done" : failed ? "failed" : yours ? "you" : "working"} style={{ "--tint": tint } as CSSProperties}>
      <Styles id="computer-use" css={css} /><AgentStyles />
      <div className="ax-computer-use__head">
        <PixelMark id={agent.id ?? agent.name} color={tint} size={20} active={works} /><b className="ax-cut" title={agent.name}>{agent.name}</b>
        {model && <span className="ax-computer-use__model ax-muted">{model.logo && <i aria-hidden="true">{model.logo}</i>}<span className="ax-cut">{model.name}</span></span>}
        <span className="ax-computer-use__state" role="status"><Dot tone={done ? "green" : failed ? "red" : yours ? "amber" : "blue"} pulse={works} />{state}</span>
      </div>
      <div className="ax-computer-use__window">
        <div className="ax-computer-use__chrome"><i /><i /><i />{url && <span title={url}><Icon name="globe" size={11} /><bdi className="ax-cut">{url}</bdi></span>}</div>
        <div className="ax-computer-use__page">
          {children}
          {cursor && <div className="ax-computer-use__cursor" aria-hidden="true" style={{ left: `${share(cursor.x)}%`, top: `${share(cursor.y)}%` }}>
            {!!cursor.click && <i key={`r${cursor.click}`} />}
            <svg key={cursor.click ?? 0} data-press={!!cursor.click || undefined} viewBox="0 0 16 18" width="16" height="18"><path d="M1.500 1.300l12.800 6.300-5.600 1.700-2.800 5.300z" /></svg><span>{agent.name}</span>
          </div>}
        </div>
      </div>
      <div className="ax-computer-use__foot">
        {step ? <div key={`${step.id}${done}`} className="ax-computer-use__step" aria-hidden="true">
          <span className="ax-computer-use__icon">{done ? <Icon name="check" size={14} /> : failed ? <Icon name="alert" size={14} /> : <Glyph kind={step.kind} />}</span>
          <span className={cx("ax-cut", works && "ax-shimmer")} title={step.label}>{done ? "All steps done" : step.label}</span>{!done && step.detail && <span className="ax-computer-use__detail ax-cut" title={step.detail}>{step.detail}</span>}
        </div> : <span className="ax-muted">No steps yet</span>}
        {steps.length > 0 && <span className="ax-num ax-muted" aria-hidden="true">{done ? steps.length : Math.min(at + 1, steps.length)}/{steps.length}</span>}
        {action && <AxButton tone={yours ? "primary" : "secondary"} onFocus={() => { held.current = true; }} onBlur={(e) => { if (e.relatedTarget) held.current = false; }} onClick={action.run}>{action.label}</AxButton>}
      </div>
      <ol className="ax-sr" aria-label="Steps">{steps.map((s, i) => <li key={s.id} aria-current={i === at && !done ? "step" : undefined}>{s.label}{s.detail && ` ${s.detail}`}{done || i < at ? ", done" : i === at ? (failed ? ", stopped" : yours ? ", paused" : ", in progress") : ""}</li>)}</ol>
    </section>
  );
}

const css = /* css */ `
.ax-computer-use { width: 100%; max-width: 640px; container-type: inline-size; outline: 0; }
.ax-computer-use__head { display: flex; align-items: center; gap: 8px; padding: 10px 14px; }
.ax-computer-use__head b { font-weight: 600; flex: 0 1 auto; }
.ax-computer-use__model { display: flex; align-items: center; gap: 5px; min-width: 0; flex: 0 2 auto; font-size: 12px; }
.ax-computer-use__model i { display: grid; place-items: center; width: 14px; height: 14px; flex: none; }
.ax-computer-use__model i > * { max-width: 100%; max-height: 100%; }
.ax-computer-use__state { display: inline-flex; align-items: center; gap: 7px; flex: none; margin-inline-start: auto; font-size: 12px; font-weight: 500; }
.ax-computer-use__window { margin: 0 10px; border-radius: 10px; box-shadow: 0 0 0 1px var(--x-border2); direction: ltr; }
.ax-computer-use__chrome { display: flex; align-items: center; gap: 5px; height: 30px; padding: 0 10px; border-radius: 10px 10px 0 0; border-bottom: 1px solid var(--x-border); background: var(--x-subtle); }
.ax-computer-use__chrome > i { width: 8px; height: 8px; flex: none; border-radius: 50%; background: var(--x-border2); }
.ax-computer-use__chrome > span { display: flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; max-width: 60%; margin: 0 auto; padding: 0 10px; border-radius: 6px; background: var(--x-surface); font-size: 11.5px; line-height: 20px; color: var(--x-muted); }
.ax-computer-use__chrome svg { flex: none; }
.ax-computer-use__page { position: relative; aspect-ratio: 2 / 1; }
.ax-computer-use__page > :not(.ax-computer-use__cursor) { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; overflow: hidden; border-radius: 0 0 10px 10px; }
.ax-computer-use__cursor { position: absolute; z-index: 1; width: 0; height: 0; pointer-events: none; transition: left .7s var(--x-ease), top .7s var(--x-ease), opacity .35s; }
.ax-computer-use__cursor svg { position: absolute; left: -1.500px; top: -1.300px; overflow: visible; filter: drop-shadow(0 1px 2px rgb(0 0 0 / .3)); transform-origin: 2px 2px; }
.ax-computer-use__cursor path { fill: var(--tint); stroke: var(--x-surface); stroke-width: 1.4; stroke-linejoin: round; }
.ax-computer-use__cursor svg[data-press] { animation: ax-computer-use-press .35s ease; }
.ax-computer-use__cursor i { position: absolute; left: -13px; top: -13px; width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--tint); opacity: 0; animation: ax-computer-use-ring .55s .08s ease-out; }
.ax-computer-use__cursor span { position: absolute; left: 13px; top: 13px; padding: 0 7px; border-radius: 3px 8px 8px; background: color-mix(in srgb, var(--tint) 88%, black); color: white; font-size: 11px; line-height: 18px; font-weight: 500; white-space: nowrap; }
.ax-computer-use[data-state="you"] .ax-computer-use__cursor { opacity: .5; }
.ax-computer-use:is([data-state="done"], [data-state="failed"]) .ax-computer-use__cursor { opacity: 0; }
.ax-computer-use__foot { display: flex; align-items: center; gap: 12px; height: 48px; padding: 0 10px 0 14px; }
.ax-computer-use__step { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; font-weight: 500; animation: ax-computer-use-step .4s var(--x-ease); }
.ax-computer-use__foot > .ax-muted { flex: 1; }
.ax-computer-use__step ~ .ax-num { flex: none; font-size: 12px; }
.ax-computer-use__step > .ax-cut { flex: 0 1 auto; }
.ax-computer-use__icon { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: 7px; background: color-mix(in srgb, var(--tint) 13%, transparent); color: var(--tint); }
[data-state="done"] .ax-computer-use__icon { background: color-mix(in srgb, var(--x-green) 15%, transparent); color: var(--x-green); }
[data-state="failed"] .ax-computer-use__icon { background: color-mix(in srgb, var(--x-red) 15%, transparent); color: var(--x-red); }
.ax-computer-use__detail { padding: 0 6px; border-radius: 5px; background: var(--x-subtle); color: var(--x-muted); font-size: 12px; font-weight: 400; line-height: 20px; }
@keyframes ax-computer-use-press { 40% { transform: scale(.78); } }
@keyframes ax-computer-use-ring { from { transform: scale(.3); opacity: .8; } to { transform: scale(1.3); opacity: 0; } }
@keyframes ax-computer-use-step { from { opacity: 0; transform: translateY(8px); } }
@container (max-width: 419px) { .ax-computer-use__page { aspect-ratio: 16 / 10; } .ax-computer-use__detail, .ax-computer-use__chrome > i + i { display: none; } .ax-computer-use__chrome > span { max-width: none; } }
@media (pointer: coarse) { .ax-computer-use__foot { height: 56px; } .ax-computer-use__foot .ax-btn { height: 40px; } }
`;
