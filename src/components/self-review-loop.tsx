"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AgentStyles, PixelMark, clamp, toneColor } from "../lib/agent";
import { Icon, Live, Styles, cx, prefersReduced } from "../lib/core";

export type ReviewRound = {
  id: string;
  /** What the writer did */
  draft: string;
  /** What the critic found */
  critique?: string;
  /** The critic's score, 0–100 */
  score?: number;
  /** "writing" while the writer works, "reviewing" while the critic reads */
  phase?: "writing" | "reviewing" | "done";
};
export type ReviewAgent = { id: string; name: string; /** A tone or any CSS color */ color?: string };
export type SelfReviewLoopProps = {
  /** Oldest first; pass them again whenever a round starts, moves on or gets its score */
  rounds: ReviewRound[];
  writer?: ReviewAgent;
  critic?: ReviewAgent;
  /** The score a round needs to pass */
  threshold?: number;
  /** How many rounds the loop may take, 1 to 12 */
  maxRounds?: number;
  /** What the loop works on, next to the title */
  task?: string;
  title?: string;
  className?: string;
};

const C = 100, OUT = 90, IN = 38;
/** Half a turn of the spiral as a path; the writer's halves run down the right, the critic's back up the left */
function half(i: number, halves: number) {
  const at = (t: number) => { const a = Math.PI * t - Math.PI / 2, r = OUT - (OUT - IN) * (t / halves); return [C + r * Math.cos(a), C + r * Math.sin(a)] as const; };
  const points = Array.from({ length: 21 }, (_, k) => at(i + 0.035 + (k / 20) * 0.93));
  const end = at(i + 1);
  return { d: points.map(([x, y], k) => `${k ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(""), end };
}
/** Counts up to a new number */
function useCount(to: number) {
  const [shown, setShown] = useState(to);
  const now = useRef(to);
  useEffect(() => {
    if (prefersReduced()) { now.current = to; return setShown(to); }
    const from = now.current, start = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const t = Math.min(1, (time - start) / 700);
      now.current = from + (to - from) * (1 - (1 - t) ** 3);
      setShown(Math.round(now.current));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    if (from !== to) frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return shown;
}

export function SelfReviewLoop({ rounds, writer = { id: "writer", name: "Writer" }, critic = { id: "critic", name: "Critic" }, threshold = 85, maxRounds = 5, task, title = "Self-review", className }: SelfReviewLoopProps) {
  const score = (r: ReviewRound) => (Number.isFinite(r.score) ? clamp(r.score!, 0, 100) : null);
  const done = (r: ReviewRound) => (r.phase ?? "done") === "done";
  const most = Math.max(clamp(Math.round(maxRounds) || 1, 1, 12), Math.min(rounds.length, 12));
  const list = rounds.slice(0, most);
  const pass = list.findIndex((r) => done(r) && (score(r) ?? -1) >= threshold);
  const current = list.at(-1);
  const active = pass < 0 && current && !done(current) ? current.phase! : null;
  const over = pass >= 0 || (list.length === most && !active);
  const status = pass >= 0 ? `Passed in ${pass + 1} round${pass ? "s" : ""}` : active ? `Round ${list.length} · ${active === "writing" ? "Writing" : "Reviewing"}` : !list.length ? "Not started" : over ? `Stopped after ${most} round${most > 1 ? "s" : ""}` : `Round ${list.length} · Done`;
  const best = list.findLast((r) => done(r) && score(r) !== null);
  const shown = useCount(best ? score(best)! : 0);
  const known = useRef(new Set(list.filter(done).map((r) => r.id)));
  const halves = most * 2;
  const colors = { "--writer": `var(--ui-srlc-writer, ${toneColor(writer.color ?? "blue")})`, "--critic": `var(--ui-srlc-critic, ${toneColor(critic.color ?? "purple")})` } as CSSProperties;
  const tip = pass >= 0 ? half(pass * 2 + 1, halves).end : null;

  return (
    <section className={cx("ax ax-card ax-self-review-loop", className)} aria-label={task ? `${title}: ${task}` : title} style={colors}>
      <Styles id="self-review-loop" css={css} /><AgentStyles />
      <header><b>{title}</b>{task && <span className="ax-muted ax-cut ax-self-review-loop__task" title={task}>{task}</span>}<span className="ax-num ax-self-review-loop__status" data-pass={pass >= 0 || undefined}>{pass >= 0 && <Icon name="check" size={13} strokeWidth={2.4} />}{status}</span></header>
      <div className="ax-self-review-loop__body">
        <div className="ax-self-review-loop__spiral" aria-hidden="true">
          <svg viewBox="0 0 200 200">
            <circle cx={C} cy={C} r="97" className="ax-self-review-loop__layer" />
            {Array.from({ length: halves }, (_, i) => <path key={i} d={half(i, halves).d} className="ax-self-review-loop__track" data-off={(over && i >= (pass >= 0 ? pass + 1 : most) * 2) || undefined} />)}
            {list.map((r, n) => [0, 1].map((side) => {
              const { d, end } = half(n * 2 + side, halves), live = active && n === list.length - 1;
              const finished = !live || (side === 0 && active === "reviewing"), runs = live && (side === 0 ? active === "writing" : active === "reviewing");
              if (!finished && !runs) return null;
              const fresh = !known.current.has(r.id) || undefined, color = side ? "var(--critic)" : "var(--writer)";
              return (
                <g key={`${r.id}-${n}-${side}`} style={{ color }}>
                  {runs ? <path d={d} pathLength={1} className="ax-self-review-loop__spark" /> : <><path d={d} pathLength={1} className="ax-self-review-loop__half" data-new={fresh} /><circle cx={end[0]} cy={end[1]} r="3" data-new={fresh} /></>}
                </g>
              );
            }))}
            {tip && <path d={`M${tip[0]} ${tip[1]}L${C} ${C - 27}`} pathLength={1} className="ax-self-review-loop__pass" />}
            <circle cx={C} cy={C} r="27" className="ax-self-review-loop__core" data-pass={pass >= 0 || undefined} />
          </svg>
          <div className="ax-self-review-loop__score"><b className="ax-num">{best ? shown : "–"}</b><span>of 100</span></div>
        </div>
        <div className="ax-self-review-loop__side">
          <div className="ax-self-review-loop__agents">
            {[writer, critic].map((a, i) => <span key={i}><PixelMark id={a.id} color={i ? "var(--critic)" : "var(--writer)"} size={14} active={active === (i ? "reviewing" : "writing")} /><span className="ax-cut">{a.name}</span></span>)}
            <span className="ax-num ax-muted">Pass at {threshold}</span>
          </div>
          <ol>
            {list.map((r, n) => {
              const s = score(r), before = list.slice(0, n).findLast((o) => score(o) !== null), rise = s !== null && before ? s - score(before)! : null, live = n === list.length - 1 ? active : null, ok = s !== null && s >= threshold && done(r);
              const line = live === "writing" ? `${writer.name} is writing` : live === "reviewing" ? r.draft || `${critic.name} is reading` : r.critique ?? r.draft;
              return (
                <li key={`${r.id}-${n}`} data-pass={ok || undefined}>
                  <svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true" style={{ color: ok ? "var(--x-green)" : live === "writing" ? "var(--writer)" : "var(--critic)" }}>
                    <circle cx="14" cy="14" r="12" /><circle cx="14" cy="14" r="12" pathLength={1} data-live={live || undefined} strokeDasharray={live ? "0.2 1" : `${(s ?? 0) / 100} 1`} /><text x="14" y="18" textAnchor="middle">{n + 1}</text>
                  </svg>
                  <span className="ax-sr">Round {n + 1}. {writer.name} {r.draft}.{done(r) && r.critique ? ` ${critic.name}: ${r.critique}.` : ""}{s !== null && done(r) ? ` ${s} out of 100${ok ? ", passed" : ""}` : ""}</span>
                  <span className={cx("ax-cut", live && "ax-shimmer")} aria-hidden="true" title={r.draft}>{line}</span>
                  {done(r) && s !== null && <span className="ax-num ax-self-review-loop__points" aria-hidden="true">{ok && <em>passed</em>}{!ok && rise !== null && rise !== 0 && <span className="ax-muted">{rise > 0 ? "+" : "−"}{Math.abs(rise)}</span>}<b>{s}</b></span>}
                </li>
              );
            })}
            {Array.from({ length: most - list.length }, (_, i) => <li key={`wait-${list.length + i}`} aria-hidden="true" className="ax-self-review-loop__wait" data-off={over || undefined}><i /><i style={{ width: `${[62, 48, 70, 54][(list.length + i) % 4]}%` }} /></li>)}
          </ol>
        </div>
      </div>
      <Live>{status}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-self-review-loop { width: 100%; container-type: inline-size; }
.ax-self-review-loop header { display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 16px; border-bottom: 1px solid var(--x-border); } .ax-self-review-loop header b { font-weight: 600; white-space: nowrap; }
.ax-self-review-loop__status { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; font-size: 12px; font-weight: 500; color: var(--x-muted); white-space: nowrap; } .ax-self-review-loop__status[data-pass] { color: var(--x-green); }
.ax-self-review-loop__body { display: grid; grid-template-columns: 200px minmax(0, 1fr); align-items: center; gap: 20px; padding: 14px 16px; }
.ax-self-review-loop__spiral { position: relative; width: 200px; height: 200px; margin: 0 auto; } .ax-self-review-loop__spiral svg { display: block; } .ax-self-review-loop__spiral path { fill: none; stroke-linecap: round; }
.ax-self-review-loop__layer { fill: var(--ui-srlc-layer, var(--x-subtle)); opacity: .6; }
.ax-self-review-loop__track { stroke: var(--x-border2); stroke-width: 1.5; stroke-dasharray: 1 4.5; transition: opacity .4s; } .ax-self-review-loop__track[data-off] { opacity: .35; }
.ax-self-review-loop__half { stroke: currentColor; stroke-width: 2.5; stroke-dasharray: 1 1; } .ax-self-review-loop__half[data-new] { animation: ax-self-review-loop-draw .6s var(--x-ease); }
.ax-self-review-loop__spiral g circle { fill: currentColor; stroke: var(--x-surface); stroke-width: 1.5; transform-box: fill-box; transform-origin: center; } .ax-self-review-loop__spiral g circle[data-new] { animation: ax-self-review-loop-pop .3s var(--x-ease) .5s backwards; }
.ax-self-review-loop__spark { stroke: currentColor; stroke-width: 3; stroke-dasharray: .16 1.2; filter: drop-shadow(0 0 3px currentColor); animation: ax-self-review-loop-spark 1.5s linear infinite; }
.ax-self-review-loop__pass { stroke: var(--x-green); stroke-width: 2.5; stroke-dasharray: 1; animation: ax-self-review-loop-draw .5s var(--x-ease) .6s backwards; }
.ax-self-review-loop__core { fill: var(--x-surface); stroke: var(--x-border2); stroke-width: 1.5; transition: stroke .3s .9s; } .ax-self-review-loop__core[data-pass] { stroke: var(--x-green); }
.ax-self-review-loop__score { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; } .ax-self-review-loop__score b { font-size: 21px; line-height: 22px; font-weight: 600; } .ax-self-review-loop__score span { font-size: 9.5px; line-height: 12px; color: var(--x-muted); }
.ax-self-review-loop__side { min-width: 0; } .ax-self-review-loop__agents { display: flex; gap: 14px; margin-bottom: 6px; font-size: 12px; } .ax-self-review-loop__agents > span { display: inline-flex; align-items: center; gap: 6px; min-width: 0; } .ax-self-review-loop__agents > :last-child { margin-left: auto; white-space: nowrap; }
.ax-self-review-loop li { position: relative; display: flex; align-items: center; gap: 10px; height: 38px; } .ax-self-review-loop li > svg { flex: none; }
.ax-self-review-loop li circle { fill: none; stroke: var(--x-border); stroke-width: 2; } .ax-self-review-loop li circle + circle { stroke: currentColor; stroke-linecap: round; transform: rotate(-90deg); transform-origin: center; transition: stroke-dasharray .7s var(--x-ease), stroke .3s; } .ax-self-review-loop li circle[data-live] { animation: ax-self-review-loop-turn 1.1s linear infinite; } .ax-self-review-loop li text { font-size: 11px; font-weight: 600; fill: var(--x-ink); }
.ax-self-review-loop__points { display: inline-flex; gap: 7px; margin-left: auto; padding-left: 8px; font-size: 12px; } .ax-self-review-loop__points b { min-width: 18px; text-align: right; font-weight: 600; } .ax-self-review-loop__points em { font-style: normal; } [data-pass] .ax-self-review-loop__points { color: var(--x-green); }
.ax-self-review-loop__wait i { height: 9px; border-radius: 5px; background: linear-gradient(90deg, var(--x-subtle) 35%, var(--x-border) 50%, var(--x-subtle) 65%) 100% 0 / 300% 100%; animation: ax-shimmer 2s linear infinite; } .ax-self-review-loop__wait i:first-child { width: 28px; height: 28px; border-radius: 50%; flex: none; } .ax-self-review-loop__wait { transition: opacity .4s; } .ax-self-review-loop__wait[data-off] { opacity: .45; } .ax-self-review-loop__wait[data-off] i { animation: none; }
@keyframes ax-self-review-loop-draw { from { stroke-dashoffset: 1; } }
@keyframes ax-self-review-loop-pop { from { transform: scale(0); } }
@keyframes ax-self-review-loop-spark { from { stroke-dashoffset: .16; } to { stroke-dashoffset: -1; } }
@keyframes ax-self-review-loop-turn { from { transform: rotate(-90deg); } to { transform: rotate(270deg); } }
@container (max-width: 500px) { .ax-self-review-loop__body { grid-template-columns: minmax(0, 1fr); gap: 12px; } .ax-self-review-loop__task { display: none; } }
@media (prefers-reduced-motion: reduce) { .ax-self-review-loop__spark { stroke-dasharray: 1 1; opacity: .45; } }
`;
