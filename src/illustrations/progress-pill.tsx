"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon, Styles, cx, useInView, useReducedMotion } from "../lib/core";
import { AgentStyles, PixelMark, clamp } from "../lib/agent";

export type ProgressPillProps = {
  /** What the agent is making */
  title?: string;
  /** The agent's name, shown before the step it's on */
  name?: string;
  /** The steps, one after another as the subtitle */
  steps?: string[];
  /** The agent's id – its pixel pattern comes from it */
  agent?: string;
  /** Goes from step to step and starts over – false holds it on step */
  playing?: boolean;
  /** The step it shows when not playing */
  step?: number;
  /** How long it stays on a step, in ms */
  hold?: number;
  className?: string;
};

const STEPS = ["Reading 14 sources", "Comparing with Q2", "Drawing the charts", "Writing the summary"];
const READY = 2400; // how long the finished report stays

export function ProgressPill({ title = "Q3 revenue report", name = "Analyst", steps = STEPS, agent = "analyst", playing = true, step = 1, hold = 2600, className }: ProgressPillProps) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useInView(root), reduced = useReducedMotion();
  const list = steps.length ? steps : STEPS, n = list.length, pace = Math.max(400, hold);
  const run = playing && !reduced;
  const [time, setTime] = useState(0);
  useEffect(() => {
    if (!run || !seen) return;
    const timer = setInterval(() => setTime((t) => (t + 100) % (n * pace + READY)), 100);
    return () => clearInterval(timer);
  }, [run, seen, n, pace]);

  const at = run ? Math.floor(time / pace) : clamp(Math.floor(step) || 0, 0, n - 1), done = run && time >= n * pace;
  const part = run ? Math.min(1, time / (n * pace)) : (at + 0.6) / n;
  return (
    <div ref={root} className={cx("ax ax-progress-pill", className)} aria-hidden="true" data-still={!run || undefined} data-done={done || undefined}>
      <Styles id="progress-pill" css={css} />
      <AgentStyles />
      <div className="ax-progress-pill__glow"><i /><i /><i /></div>
      <div className="ax-progress-pill__card">
        <span className="ax-progress-pill__mark">{done ? <Icon name="check" size={18} strokeWidth={2.25} /> : <PixelMark id={agent} size={22} active={run} />}</span>
        <div className="ax-progress-pill__main">
          <div className="ax-progress-pill__head"><strong className="ax-cut">{title}</strong><span className="ax-num">{Math.round(part * 100)}%</span></div>
          <div className="ax-progress-pill__step ax-cut" key={done ? "done" : at}>{done ? "Report ready" : <span>{name} · {list[Math.min(at, n - 1)]}…</span>}</div>
          <div className="ax-progress-pill__bar"><i style={{ width: `${part * 100}%` } as CSSProperties} /></div>
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-progress-pill { --ui-ppl-fill: var(--x-ink); --ui-ppl-blue: #5b8cff; --ui-ppl-purple: #a58bff; --ui-ppl-pink: #ff9ac6; position: relative; width: 420px; max-width: 100%; height: 180px; overflow: hidden; pointer-events: none; user-select: none; -webkit-mask: linear-gradient(90deg, #000 72%, transparent 97%); mask: linear-gradient(90deg, #000 72%, transparent 97%); }
.ax-progress-pill__card { position: absolute; left: 24px; top: 46px; display: flex; align-items: center; gap: 13px; width: 440px; height: 74px; padding: 0 128px 0 16px; border-radius: 22px; background: var(--x-surface); box-shadow: 0 0 0 .5px var(--x-border), 0 1px 2px rgba(0, 0, 0, .05), 0 12px 28px -12px rgba(30, 40, 90, .2); }
.ax-progress-pill__mark { display: grid; place-items: center; width: 42px; height: 42px; flex: none; border-radius: 13px; background: var(--x-subtle); color: var(--x-green); } .ax-progress-pill__mark > svg:not(.ax-pix) { animation: ax-pop .3s var(--x-ease); }
.ax-progress-pill__main { flex: 1; min-width: 0; } .ax-progress-pill__head { display: flex; align-items: baseline; gap: 12px; line-height: 18px; } .ax-progress-pill__head strong { font-weight: 600; } .ax-progress-pill__head span { margin-left: auto; font-size: 12px; color: var(--x-muted); }
.ax-progress-pill__step { margin-bottom: 6px; font-size: 12px; line-height: 17px; color: var(--x-muted); animation: ax-progress-pill-in .42s var(--x-ease); } .ax-progress-pill:not([data-still]) .ax-progress-pill__step > span { color: transparent; background: linear-gradient(90deg, var(--x-muted) 40%, var(--x-border2) 50%, var(--x-muted) 60%) 100% 0 / 260% 100%; -webkit-background-clip: text; background-clip: text; animation: ax-shimmer 1.9s linear .4s infinite; }
.ax-progress-pill__bar { position: relative; height: 4px; border-radius: 2px; overflow: hidden; background: color-mix(in srgb, var(--ui-ppl-fill) 11%, transparent); } .ax-progress-pill__bar i { display: block; height: 100%; border-radius: 2px; background: var(--ui-ppl-fill); transition: width .12s linear; } .ax-progress-pill:not([data-still], [data-done]) .ax-progress-pill__bar::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 30%, color-mix(in srgb, var(--x-surface) 72%, transparent) 50%, transparent 70%); animation: ax-progress-pill-run 1.700s linear infinite; }
.ax-progress-pill__glow { position: absolute; left: 44px; top: 92px; width: 330px; height: 46px; filter: blur(20px); opacity: .62; } .ax-progress-pill__glow i { position: absolute; top: 0; width: 46%; height: 100%; border-radius: 50%; animation: ax-progress-pill-drift 7s ease-in-out infinite alternate; } .ax-progress-pill__glow i:nth-child(1) { left: 0; background: var(--ui-ppl-blue); } .ax-progress-pill__glow i:nth-child(2) { left: 28%; background: var(--ui-ppl-purple); animation-duration: 9s; animation-direction: alternate-reverse; } .ax-progress-pill__glow i:nth-child(3) { left: 56%; background: var(--ui-ppl-pink); animation-duration: 8s; } .ax-progress-pill[data-still] .ax-progress-pill__glow i { animation: none; } :where(.dark, [data-theme="dark"]) .ax-progress-pill__glow { opacity: .4; }
@keyframes ax-progress-pill-in { from { opacity: 0; transform: translateY(9px); filter: blur(4px); } }
@keyframes ax-progress-pill-run { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes ax-progress-pill-drift { from { transform: translateX(-12%) scale(.92, 1); } to { transform: translateX(16%) scale(1.120, .85); } }
`;
