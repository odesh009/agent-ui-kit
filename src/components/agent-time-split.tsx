"use client";
import { useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Styles, cx } from "../lib/core";
import { AgentStyles, clamp, toneColor } from "../lib/agent";

export type AgentTimeSplitSlice = {
  id: string;
  label: string;
  ms: number;
  /** A tone or any CSS color; by default blue, purple, pink, amber */
  color?: string;
};
export type AgentTimeSplitProps = {
  /** In the order they read, the agent at work first. More than four: the three largest stay, the rest join in "Other" */
  slices: AgentTimeSplitSlice[];
  /** The agent is at work: the last tick of the first part shimmers */
  live?: boolean;
  /** Ticks in the strip, 12–160 */
  ticks?: number;
  title?: string;
  /** A small mark before the title, a stopwatch by default */
  icon?: ReactNode;
  actionLabel?: string;
  /** Shows the button on the top right */
  onAction?: () => void;
  /** Formats every time */
  formatDuration?: (ms: number) => string;
  /** Extra class on the root */
  className?: string;
};

const TONES = ["blue", "purple", "pink", "amber"];
const time = (ms: number) => {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
  if (h >= 100) return `${Math.floor(h / 24)}d ${h % 24}h`;
  return h ? `${h}h ${m % 60}m` : m ? `${m}m ${s % 60}s` : `${s}s`;
};
const usable = (ms: number) => (Number.isFinite(ms) && ms > 0 ? ms : 0);

export function AgentTimeSplit({ slices, live, ticks = 60, title = "Agent Time Split", icon, actionLabel = "Open", onAction, formatDuration = time, className }: AgentTimeSplitProps) {
  const [hot, setHot] = useState<string | null>(null);
  const parts = group(slices);
  const total = parts.reduce((sum, p) => sum + p.ms, 0);
  const counts = spread(parts.map((p) => p.ms), clamp(Math.round(ticks) || 60, 12, 160));
  const shares = spread(parts.map((p) => p.ms), 100, 0);
  const strip = parts.flatMap((p, i) => Array.from({ length: counts[i] }, (_, j) => ({ p, last: i === 0 && j === counts[i] - 1 })));
  const percent = (i: number) => (parts[i].ms > 0 && parts[i].ms / total < 0.01 ? "<1%" : `${shares[i]}%`);
  // Long names would not fit on one line of the legend
  const long = parts.reduce((sum, p) => sum + p.label.length, 0) > 46;
  const point = (id: string) => ({ onPointerEnter: () => setHot(id), onPointerLeave: () => setHot(null) });

  return (
    <section className={cx("ax ax-card ax-agent-time-split", className)} aria-label={title} data-long={long || undefined}>
      <Styles id="agent-time-split" css={css} /><AgentStyles />
      <div className="ax-agent-time-split__head">
        <span aria-hidden="true">{icon ?? <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.750" strokeLinecap="round"><circle cx="12" cy="13.500" r="7.500" /><path d="M12 9.500v4l2.500 1.500M9.500 3h5" /></svg>}</span>
        <b className="ax-cut">{title}</b>
        {onAction && <AxButton onClick={onAction}>{actionLabel}</AxButton>}
      </div>
      <div className="ax-agent-time-split__sum">
        <strong className="ax-num">{formatDuration(total)}</strong>
        <div className="ax-agent-time-split__legend" aria-hidden="true">{parts.map((p) => <span key={p.id} data-dim={(hot && hot !== p.id) || undefined} {...point(p.id)}><i style={{ background: p.tint }} />{p.label}</span>)}</div>
      </div>
      <div className="ax-agent-time-split__strip" aria-hidden="true">
        {strip.map(({ p, last }, i) => <i key={i} data-dim={(hot && hot !== p.id) || undefined} data-live={(live && last) || undefined} style={{ "--tint": p.tint, "--i": i / strip.length } as CSSProperties} {...point(p.id)} />)}
        {!strip.length && Array.from({ length: 48 }, (_, i) => <i key={i} data-empty="" style={{ "--i": i / 48 } as CSSProperties} />)}
      </div>
      {parts.length ? (
        <ul className="ax-agent-time-split__parts" style={{ "--n": parts.length } as CSSProperties}>
          {parts.map((p, i) => (
            <li key={p.id} tabIndex={0} aria-label={`${p.label}: ${formatDuration(p.ms)}, ${percent(i)}`} data-dim={(hot && hot !== p.id) || undefined} {...point(p.id)} onFocus={() => setHot(p.id)} onBlur={() => setHot(null)}>
              <span className="ax-cut ax-muted" title={p.label}><i style={{ background: p.tint }} />{p.label}</span>
              <b className="ax-num">{formatDuration(p.ms)}</b><span className="ax-num ax-muted">{percent(i)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="ax-muted">No time recorded yet</p>}
    </section>
  );
}

function group(slices: AgentTimeSplitSlice[]) {
  const list = slices.map((s, i) => ({ id: `${s.id}-${i}`, label: s.label, ms: usable(s.ms), tint: toneColor(s.color ?? TONES[i] ?? "gray") }));
  if (list.length <= 4) return list;
  const top = [...list].sort((a, b) => b.ms - a.ms).slice(0, 3), rest = list.filter((s) => !top.includes(s));
  return [...list.filter((s) => top.includes(s)).map((s, i) => ({ ...s, tint: toneColor(slices[list.indexOf(s)].color ?? TONES[i]) })), { id: "other", label: `Other (${rest.length})`, ms: rest.reduce((sum, s) => sum + s.ms, 0), tint: toneColor("gray") }];
}
/** Splits `count` by the values so the parts always add up – every value above 0 gets at least `least` */
function spread(values: number[], count: number, least = 1) {
  const sum = values.reduce((a, b) => a + b, 0);
  if (!sum) return values.map(() => 0);
  const exact = values.map((v) => (v / sum) * count), out = exact.map((e, i) => (values[i] > 0 ? Math.max(least, Math.floor(e)) : 0));
  for (let left = count - out.reduce((a, b) => a + b, 0); left !== 0; left -= Math.sign(left)) {
    const gap = (i: number) => (exact[i] - out[i]) * Math.sign(left);
    const pick = out.map((_, i) => i).filter((i) => values[i] > 0 && (left > 0 || out[i] > least)).sort((a, b) => gap(b) - gap(a))[0];
    if (pick === undefined) break;
    out[pick] += Math.sign(left);
  }
  return out;
}

const css = /* css */ `
.ax-agent-time-split { width: 100%; max-width: 480px; padding: 14px 16px; container-type: inline-size; }
.ax-agent-time-split__head { display: flex; align-items: center; gap: 8px; height: 28px; }
.ax-agent-time-split__head > span { display: grid; color: var(--x-purple); }
.ax-agent-time-split__head b { flex: 1; font-weight: 600; }
.ax-agent-time-split__head .ax-btn { margin-inline-end: -6px; }
.ax-agent-time-split__sum { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; margin-top: 8px; }
.ax-agent-time-split__sum strong { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; white-space: nowrap; }
.ax-agent-time-split__legend { display: flex; gap: 12px; font-size: 12px; color: var(--x-muted); white-space: nowrap; overflow: hidden; }
.ax-agent-time-split i { font-style: normal; }
.ax-agent-time-split :is(.ax-agent-time-split__legend span, li > span) > i { display: inline-block; width: 7px; height: 7px; margin-inline-end: 6px; border-radius: 2px; }
.ax-agent-time-split__strip { display: flex; margin: 10px 0 14px; height: 38px; }
.ax-agent-time-split__strip > i { flex: 1; min-width: 0; transform-origin: 50% 100%; animation: ax-agent-time-split-grow .45s calc(var(--i) * .5s) var(--x-ease) both; transition: opacity .18s; display: flex; justify-content: center; }
.ax-agent-time-split__strip > i::before { content: ""; width: 58%; height: 100%; border-radius: 2px; background: var(--tint); }
.ax-agent-time-split__strip > i[data-empty]::before { background: var(--x-border); }
.ax-agent-time-split__strip > i[data-live]::before { background: linear-gradient(0deg, var(--tint) 30%, color-mix(in srgb, var(--tint) 25%, var(--x-surface)) 50%, var(--tint) 70%) 0 0 / 100% 300%; animation: ax-agent-time-split-live 1.5s linear infinite; }
.ax-agent-time-split [data-dim] { opacity: .25; }
.ax-agent-time-split__parts { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 8px; padding-top: 10px; border-top: 1px solid var(--x-border); }
.ax-agent-time-split__parts li { display: grid; border-radius: 6px; transition: opacity .18s; cursor: default; }
.ax-agent-time-split__parts li:focus-visible { outline-offset: 3px; }
.ax-agent-time-split__parts b { font-weight: 600; }
.ax-agent-time-split__parts span { font-size: 12px; }
.ax-agent-time-split:not([data-long]) .ax-agent-time-split__parts li > span:first-child { display: none; }
.ax-agent-time-split[data-long] .ax-agent-time-split__legend { display: none; }
@keyframes ax-agent-time-split-grow { from { transform: scaleY(0); opacity: 0; } }
@keyframes ax-agent-time-split-live { from { background-position: 0 100%; } to { background-position: 0 -50%; } }
@container (max-width: 419px) {
  .ax-agent-time-split__legend { display: none; }
  .ax-agent-time-split:not([data-long]) .ax-agent-time-split__parts li > span:first-child { display: block; }
}
@container (max-width: 340px) { .ax-agent-time-split__parts { grid-template-columns: 1fr 1fr; } }
`;
