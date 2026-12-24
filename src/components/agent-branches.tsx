"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AgentStyles, PixelMark, clamp, formatCompact, toneColor } from "../lib/agent";
import { AxButton, Live, Styles, cx, useLatest, useReducedMotion, useWidth } from "../lib/core";

export type BranchAgent = {
  id: string;
  name: string;
  /** The agent that started it; the one without a parent is the lead */
  parent?: string;
  /** Seconds into the run; its first task when left out */
  start?: number;
  /** The end of its last task when left out */
  end?: number;
  tone?: string;
  /** Tokens already in its context when it starts */
  base?: number;
  /** Tokens it hands back to its parent at the join */
  summary?: number;
};
export type BranchTask = {
  id: string;
  agent: string;
  label: string;
  /** Seconds into the run */
  start: number;
  end: number;
  failed?: boolean;
  /** The tool it used, shown on hover */
  tool?: string;
  /** Tokens it reads into the agent's context */
  tokens?: number;
};
export type AgentBranchesProps = {
  /** The run's name, in the bar */
  title?: string;
  agents: BranchAgent[];
  tasks: BranchTask[];
  /** The run's length in seconds; the end of the last task when left out */
  duration?: number;
  /** How many seconds the card shows; three quarters of the run by default */
  window?: number;
  /** Where it opens; halfway into the first fork by default */
  startAt?: number;
  /** Every agent's context window in tokens */
  contextLimit?: number;
  /** How much faster than real time it plays */
  speed?: number;
  /** Where the run is, as the clock moves */
  onTime?: (seconds: number) => void;
  /** Plays the run again and again; reduced motion keeps it still */
  autoPlay?: boolean;
  className?: string;
};

type Lane = BranchAgent & { start: number; end: number; join: number; lane: number; color: string; tasks: BranchTask[] };
const LANE = 50, MID = 34;
const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

function plan(agents: BranchAgent[], tasks: BranchTask[], total: number) {
  const known = new Map(agents.map((a) => [a.id, a]));
  const lanes: Lane[] = agents.filter((a, i) => agents.findIndex((b) => b.id === a.id) === i).map((a) => {
    const own = tasks.filter((t) => t.agent === a.id && t.end >= t.start).sort((x, y) => x.start - y.start);
    const root = !a.parent || !known.has(a.parent) || a.parent === a.id;
    const start = root ? 0 : a.start ?? own[0]?.start ?? 0;
    return { ...a, parent: root ? undefined : a.parent, start, end: root ? total : Math.max(start, a.end ?? Math.max(start, ...own.map((t) => t.end))), join: total, lane: 0, color: "", tasks: own };
  });
  // A fork joins when its slowest sub-agent, with whatever that one started, is back
  const back = (a: Lane, seen: string[]): number => (seen.includes(a.id) ? a.end : Math.max(a.end, ...lanes.filter((c) => c.parent === a.id).map((c) => back(c, [...seen, a.id]))));
  lanes.forEach((a) => { if (a.parent) a.join = Math.min(total, Math.max(...lanes.filter((b) => b.parent === a.parent && b.start === a.start).map((b) => back(b, [])))); });
  const placed: Lane[] = [];
  let next = 0;
  // Sub-agents go right below whoever started them, so the lines cross as little as possible
  const order: Lane[] = [];
  const visit = (a: Lane) => { if (order.includes(a)) return; order.push(a); lanes.filter((c) => c.parent === a.id).sort((x, y) => x.start - y.start).forEach(visit); };
  [...lanes].sort((a, b) => +!!a.parent - +!!b.parent).forEach(visit);
  order.forEach((a) => {
    a.lane = a.parent ? (lanes.find((p) => p.id === a.parent)?.lane ?? 0) + 1 : 0;
    while (placed.some((p) => p.lane === a.lane && a.start < p.join && p.start < a.join)) a.lane++;
    a.color = a.tone ? toneColor(a.tone) : a.parent ? toneColor(["purple", "teal", "orange", "pink", "green", "amber"][next++ % 6]) : "var(--x-blue)";
    placed.push(a);
  });
  return lanes;
}

export function AgentBranches({ title = "Run", agents, tasks, duration, window: windowProp, startAt, contextLimit = 200_000, speed = 4, onTime, autoPlay = true, className }: AgentBranchesProps) {
  const total = Math.max(1, duration ?? Math.max(1, ...tasks.map((t) => t.end).filter(Number.isFinite)));
  const lanes = useMemo(() => plan(agents, tasks, total), [agents, tasks, total]);
  const span = clamp(windowProp ?? total * 0.75, 1, total * 2), gap = span * 0.12, period = total + gap;
  const forks = lanes.filter((a) => a.parent).sort((a, b) => a.start - b.start);
  const first = clamp(startAt ?? (forks[0] ? (forks[0].start + forks[0].join) / 2 : total / 2), 0, total);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(autoPlay);
  const run = playing && !(reduced && autoPlay);
  const [t, setT] = useState(first);
  const clock = useRef(first);
  const view = useRef<HTMLDivElement>(null);
  const width = useWidth(view);
  const [hot, setHot] = useState<string | null>(null);
  const report = useLatest(onTime);

  // The track holds the run twice, so the next one follows the last without a seam
  const size = span + period * 2, pct = (s: number) => `${(s / size) * 100}%`;
  useEffect(() => {
    const place = () => { const el = view.current; if (el) el.scrollLeft = (clock.current / span) * el.clientWidth; };
    place();
    if (!run) return;
    let frame = 0, last = performance.now(), told = 0;
    const step = (now: number) => {
      clock.current += (Math.min(100, now - last) / 1000) * Math.max(0, speed);
      last = now;
      if (clock.current >= period + span) clock.current -= period;
      place();
      if (now - told > 160) { told = now; setT(clock.current); report.current?.(clamp(clock.current % period, 0, total)); }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [run, span, period, speed, total, width, report]);

  const copy = t >= period ? 1 : 0, now = Math.min(total, t - copy * period), done = now >= total;
  const depth = Math.max(0, ...lanes.map((a) => a.lane)) + 1;
  const family = (a: Lane): boolean => { for (let id: string | undefined = a.id, n = 0; id && n++ < 20; id = lanes.find((l) => l.id === id)?.parent) if (id === hot) return true; return false; };
  const read = (a: Lane) => (a.base ?? 0) + a.tasks.reduce((sum, x) => sum + (x.tokens ?? 0) * clamp((now - x.start) / Math.max(0.001, x.end - x.start), 0, 1), 0) + lanes.reduce((sum, c) => sum + (c.parent === a.id && now >= c.join ? c.summary ?? 0 : 0), 0);
  const joined = [...forks].filter((a) => now >= a.join).sort((a, b) => b.join - a.join)[0];
  const note = done ? `${title} is done` : joined ? `${forks.filter((f) => f.parent === joined.parent && f.start === joined.start).length} sub-agents are back` : "";

  const bend = (a: Lane, x: number, kind: "fork" | "join", base: number) => {
    const top = lanes.find((p) => p.id === a.parent)!.lane * LANE + MID, bottom = a.lane * LANE + MID;
    const live = t - base >= x && t - base < x + Math.max(1.2, speed * 0.7);
    return <span key={kind + a.id} className="ax-agent-branches__bend" data-kind={kind} data-up={bottom < top || undefined} data-dim={(hot && !family(a)) || undefined} style={{ left: pct(span + base + x), top: Math.min(top, bottom), height: Math.abs(bottom - top) + 1, "--c": a.color } as CSSProperties}>{live && run && <i />}</span>;
  };
  return (
    <div className={cx("ax ax-card ax-agent-branches", className)}>
      <Styles id="agent-branches" css={css} /><AgentStyles />
      <div className="ax-agent-branches__head">
        <b className="ax-cut" title={title}>{title}</b><span className="ax-muted ax-num">{mmss(now)} / {mmss(total)}</span>
        <AxButton square aria-label={run ? "Pause" : "Play"} onClick={() => setPlaying(!run)}><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d={run ? "M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" : "M8 5l11 7-11 7z"} /></svg></AxButton>
      </div>
      {!lanes.length ? <p className="ax-muted ax-agent-branches__empty">No agents in this run yet</p> : (
        <div ref={view} className="ax-agent-branches__view" style={{ height: depth * LANE + 8 }}>
          <div className="ax-agent-branches__track" style={{ width: `${(size / span) * 100}%` }}>
            {[0, 1].map((n) => {
              const base = n * period;
              return (
                <div key={n} inert={n !== copy} role="group" aria-label={title}>
                  {lanes.filter((a) => a.parent).flatMap((a) => [bend(a, a.start, "fork", base), a.join < total && bend(a, a.join, "join", base)])}
                  {lanes.map((a) => {
                    const working = now >= a.start && now < a.end, dim = hot && !family(a);
                    const waits = lanes.filter((c) => c.parent === a.id);
                    return (
                      <div key={a.id} className="ax-agent-branches__lane" data-dim={dim || undefined} style={{ top: a.lane * LANE, left: pct(span + base + a.start), width: pct(a.join - a.start), "--c": a.color } as CSSProperties}>
                        <span className="ax-agent-branches__line" style={{ left: a.parent ? 12 : 0, width: `calc(${((a.end - a.start) / Math.max(0.001, a.join - a.start)) * 100}% - ${a.parent ? 12 : 0}px)` }} />
                        {a.end < a.join && <span className="ax-agent-branches__line" data-wait style={{ left: `${((a.end - a.start) / (a.join - a.start)) * 100}%`, right: 0 }} />}
                        {waits.map((c) => <span key={c.id} className="ax-agent-branches__line" data-over style={{ left: `${((c.start - a.start) / (a.join - a.start)) * 100}%`, width: `${((c.join - c.start) / (a.join - a.start)) * 100}%` }} />)}
                        <button type="button" className="ax-agent-branches__name" aria-label={`${a.name}, ${now < a.start ? "not started" : working ? "working" : "done"}`} onPointerEnter={() => setHot(a.id)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(a.id)} onBlur={() => setHot(null)}>
                          <PixelMark id={a.id} color={a.color} size={14} active={run && working && n === copy} /><span className="ax-cut">{a.name}</span>
                        </button>
                        {a.tasks.map((x) => (
                          <span key={x.id} className="ax-agent-branches__task" data-failed={x.failed || undefined} data-run={(n === copy && now >= x.start && now < x.end) || undefined} title={[x.label, x.tool, x.tokens && `${formatCompact(x.tokens)} tokens`, x.failed && "failed"].filter(Boolean).join(" · ")}
                            style={{ left: `${((x.start - a.start) / (a.join - a.start || 1)) * 100}%`, width: `${((x.end - x.start) / (a.join - a.start || 1)) * 100}%` }}>
                            <span className="ax-cut">{x.failed && "✕ "}{x.label}</span>
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <ul className="ax-agent-branches__bars" aria-label="Context">
        {lanes.map((a) => {
          const used = Math.round(read(a)), share = clamp(used / Math.max(1, contextLimit), 0, 1), over = used > contextLimit;
          return (
            <li key={a.id} data-over={over || undefined} data-dim={(hot && !family(a)) || undefined}>
              <span className="ax-cut" title={a.name}>{a.name}</span>
              <span className="ax-agent-branches__bar" role="meter" aria-label={`${a.name} context`} aria-valuemin={0} aria-valuemax={contextLimit} aria-valuenow={Math.min(used, contextLimit)} aria-valuetext={`${formatCompact(used)} of ${formatCompact(contextLimit)} tokens${over ? ", over the limit" : ""}`}><i style={{ width: `${share * 100}%`, background: over ? "var(--x-red)" : a.color }} /></span>
              <span className="ax-num ax-agent-branches__num">{formatCompact(used).toLowerCase().replace("m", "M")}{over && " over"}</span>
            </li>
          );
        })}
      </ul>
      <Live>{note}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-branches { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-agent-branches__head { display: flex; align-items: center; gap: 10px; height: 42px; padding: 0 8px 0 14px; border-bottom: 1px solid var(--x-border); }
.ax-agent-branches__head b { flex: 1; font-weight: 600; }
.ax-agent-branches__head > span { font-size: 12px; }
.ax-agent-branches__empty { padding: 28px; text-align: center; }
.ax-agent-branches__view { position: relative; overflow: hidden; margin: 8px 12px 8px 0; mask-image: linear-gradient(90deg, transparent, #000 40px); }
.ax-agent-branches__track { position: relative; height: 100%; }
.ax-agent-branches__lane { position: absolute; height: ${LANE}px; transition: opacity .2s; }
.ax-agent-branches [data-dim] { opacity: .3; }
.ax-agent-branches__line { position: absolute; top: ${MID - 1}px; left: 0; height: 2px; background: var(--c); }
.ax-agent-branches__line[data-wait], .ax-agent-branches__line[data-over] { background: repeating-linear-gradient(90deg, color-mix(in srgb, var(--c) 55%, var(--x-surface)) 0 4px, var(--x-surface) 4px 9px); }
.ax-agent-branches__name { position: sticky; left: 10px; display: inline-flex; align-items: center; gap: 6px; max-width: min(160px, 100%); height: 18px; margin: 2px 0 0 16px; padding: 0 4px; border-radius: 4px; font-size: 12px; line-height: 18px; font-weight: 500; z-index: 2; vertical-align: top; }
.ax-agent-branches__task { position: absolute; top: ${MID - 11}px; height: 22px; padding: 0 7px; border-radius: var(--x-rs); font-size: 12px; line-height: 20px; overflow: hidden; border: 1px solid color-mix(in srgb, var(--c) 45%, var(--x-surface)); background: color-mix(in srgb, var(--c) 16%, var(--x-surface)); color: color-mix(in srgb, var(--c) 45%, var(--x-ink)); }
.ax-agent-branches__task > .ax-cut { display: block; }
.ax-agent-branches__task[data-run]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 35%, color-mix(in srgb, var(--c) 28%, transparent) 50%, transparent 65%) 0 0 / 300% 100%; animation: ax-agent-branches-sweep 2s linear infinite; }
.ax-agent-branches__task[data-failed] { --c: var(--x-red) !important; }
.ax-agent-branches__bend { position: absolute; width: 14px; border: 0 solid var(--c); border-left-width: 2px; border-bottom-width: 2px; border-bottom-left-radius: 9px; transition: opacity .2s; }
.ax-agent-branches__bend[data-kind="join"] { border-left-width: 0; border-right-width: 2px; border-radius: 0 0 9px; margin-left: -1px; }
.ax-agent-branches__bend[data-up] { transform: scaleY(-1); }
.ax-agent-branches__bend i { position: absolute; left: -4px; top: -3px; width: 6px; height: 6px; border-radius: 50%; background: var(--c); box-shadow: 0 0 6px 2px color-mix(in srgb, var(--c) 45%, transparent); animation: ax-agent-branches-fork .6s ease-in-out both; }
.ax-agent-branches__bend[data-kind="join"] i { animation-name: ax-agent-branches-join; }
.ax-agent-branches__bars { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 24px; padding: 10px 14px 12px !important; border-top: 1px solid var(--x-border); }
.ax-agent-branches__bars li { display: grid; grid-template-columns: minmax(0, 1fr) 90px 58px; align-items: center; gap: 8px; font-size: 12px; color: var(--x-muted); transition: opacity .2s; white-space: nowrap; }
.ax-agent-branches__bar { height: 4px; border-radius: 4px; background: var(--x-subtle); overflow: hidden; }
.ax-agent-branches__bar i { display: block; height: 100%; border-radius: inherit; transition: width .2s linear; }
.ax-agent-branches__num { text-align: right; }
.ax-agent-branches__bars li[data-over] .ax-agent-branches__num { color: var(--x-red); }
@keyframes ax-agent-branches-sweep { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes ax-agent-branches-fork { 65% { left: -4px; top: calc(100% - 4px); } to { left: 100%; top: calc(100% - 2px); opacity: 0; } }
@keyframes ax-agent-branches-join { from { left: -4px; top: calc(100% - 2px); } 35% { left: calc(100% - 2px); top: calc(100% - 4px); } to { left: calc(100% - 2px); top: -3px; opacity: 0; } }
@container (max-width: 559px) {
  .ax-agent-branches__name span, .ax-agent-branches__task .ax-cut { display: none; }
  .ax-agent-branches__bars { grid-template-columns: minmax(0, 1fr); }
}
`;
