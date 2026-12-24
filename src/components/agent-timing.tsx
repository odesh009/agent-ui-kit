"use client";
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { Styles, cx, useWidth } from "../lib/core";
import { AgentStyles, Dot, PixelMark, clamp, formatDuration, toneColor } from "../lib/agent";
import { Popover } from "./popover";

export type TimingParticipant = { id: string; name: string; kind?: "person" | "agent"; color?: string };
export type TimingSegment = {
  /** Id of the participant */
  who: string;
  /** thinking is a low step, tool a high one, waiting a dashed amber one */
  state: "thinking" | "tool" | "waiting";
  /** Seconds from the start of the run */
  start: number;
  /** Without it the step still runs and reaches to `now` */
  end?: number;
  label?: string;
  id?: string;
};
export type TimingHandoff = { from: string; to: string; at: number; label?: string; id?: string };
export type AgentTimingProps = {
  participants: TimingParticipant[];
  segments: TimingSegment[];
  handoffs?: TimingHandoff[];
  /** Seconds since the run started. Leave it out for a finished run */
  now?: number;
  /** Seconds the axis shows; by default the run's length with a little room */
  duration?: number;
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const ROW = 50, BASE = 40, LEVEL = { thinking: 17, waiting: 17, tool: 30 };
const PALETTE = ["blue", "purple", "teal", "orange", "pink", "green"];
const WORD = { thinking: "thinking", tool: "tool call", waiting: "waiting on you" };
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 21600, 43200, 86400];
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (s: number) => { const t = Math.floor(Math.max(0, s)); return t < 3600 ? `${Math.floor(t / 60)}:${pad(t % 60)}` : `${Math.floor(t / 3600)}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`; };
const real = (n?: number): n is number => typeof n === "number" && Number.isFinite(n);
type Step = TimingSegment & { key: string; row: number; from: number; to: number; open: boolean };

export function AgentTiming({ participants, segments, handoffs = [], now, duration, title, className }: AgentTimingProps) {
  const plot = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(plot, 480);
  const [focus, setFocus] = useState<string | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const live = real(now);

  const people = useMemo(() => {
    let agents = 0;
    return participants.filter((p, i) => participants.findIndex((o) => o.id === p.id) === i)
      .map((p) => ({ ...p, tint: toneColor(p.color ?? (p.kind === "person" ? "var(--x-ink)" : PALETTE[agents++ % PALETTE.length])) }));
  }, [participants]);
  const row = (id: string) => people.findIndex((p) => p.id === id);
  const known = segments.filter((s) => row(s.who) >= 0 && real(s.start) && (!live || s.start <= now));
  const passes = handoffs.filter((h) => row(h.from) >= 0 && row(h.to) >= 0 && real(h.at)).map((h, i) => ({ ...h, key: h.id ?? `${h.from}-${h.to}-${h.at}-${i}` }));
  const length = Math.max(live ? now : 0, ...known.flatMap((s) => [s.start, real(s.end) && !live ? s.end : 0]), ...known.map((s) => (real(s.end) ? Math.min(s.end, live ? now : Infinity) : 0)), ...(live ? [] : passes.map((h) => h.at)));
  const axis = Math.max(1, real(duration) && duration > 0 ? duration : length * 1.05);
  const used = new Map<string, number>();
  const steps: Step[] = known.map((s) => {
    const base = s.id ?? `${s.who}-${s.start}`, nth = used.get(base) ?? 0;
    used.set(base, nth + 1);
    const open = !real(s.end) || (live && s.end > now);
    return { ...s, key: nth ? `${base}~${nth}` : base, row: row(s.who), from: s.start, to: Math.max(s.start, open ? (live ? now : length) : s.end!), open: open && live };
  }).sort((a, b) => a.row - b.row || a.from - b.from);

  const pct = (s: number) => clamp((s / axis) * 100, 0, 100);
  const every = STEPS.find((s) => (width * s) / axis >= 80) ?? Math.ceil(axis / 86400) * 86400;
  const ticks = Array.from({ length: Math.floor(axis / every) + 1 }, (_, i) => i * every).filter((t) => pct(t) < 97 || t === 0);
  const current = steps.find((s) => s.key === focus) ?? steps[0];
  const shown = steps.find((s) => s.key === tip);
  const waiting = steps.some((s) => s.state === "waiting" && s.open);
  const doing = (i: number) => { const s = steps.find((o) => o.row === i && o.open); return s ? (s.state === "waiting" ? "Waiting on you" : s.state === "tool" ? s.label ?? "Calling a tool" : "Thinking") : people[i].kind === "person" ? "" : live ? "Idle" : ""; };
  const say = (s: Step) => `${people[s.row].name}, ${WORD[s.state]}${s.label ? `, ${s.label}` : ""}, from ${clock(s.from)} ${s.open ? "and still running" : `for ${formatDuration((s.to - s.from) * 1000)}`}`;

  const go = (s?: Step) => s && plot.current?.querySelector<HTMLElement>(`[data-step="${CSS.escape(s.key)}"]`)?.focus();
  const keys = (e: KeyboardEvent) => {
    if (!current || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") { if (tip) { e.stopPropagation(); setTip(null); } return; }
    const line = steps.filter((s) => s.row === current.row), at = line.indexOf(current);
    const near = (dir: number) => {
      for (let r = current.row + dir; r >= 0 && r < people.length; r += dir) {
        const row = steps.filter((s) => s.row === r), mid = (current.from + current.to) / 2;
        if (row.length) return row.reduce((best, s) => (Math.abs((s.from + s.to) / 2 - mid) < Math.abs((best.from + best.to) / 2 - mid) ? s : best));
      }
    };
    const next = { ArrowLeft: () => line[at - 1], ArrowRight: () => line[at + 1], ArrowUp: () => near(-1), ArrowDown: () => near(1), Home: () => line[0], End: () => line[line.length - 1] }[e.key];
    if (!next) return;
    e.preventDefault();
    go(next());
  };
  const show = (s: Step, el: HTMLElement) => { anchor.current = el; setTip(s.key); };

  return (
    <div className={cx("ax ax-card ax-agent-timing", className)}>
      <Styles id="agent-timing" css={css} /><AgentStyles />
      <div className="ax-agent-timing__head">
        {title && <b className="ax-cut" title={title}>{title}</b>}
        <span className="ax-num ax-muted">{waiting && <span className="ax-agent-timing__wait">Waiting on you · </span>}{steps.length} step{steps.length === 1 ? "" : "s"} · {passes.filter((h) => !live || h.at <= now).length} hand-offs · {clock(live ? now : length)}</span>
      </div>
      <div className="ax-agent-timing__grid">
        <div className="ax-agent-timing__names">
          {people.map((p, i) => (
            <div key={p.id} title={p.name}>
              {p.kind === "person" ? <svg viewBox="0 0 12 12" width="18" height="18" aria-hidden="true"><path d="M2 .4v11.200M6 .4v11.200M10 .4v11.200" stroke="currentColor" strokeWidth="3.400" strokeDasharray="3.400 .5" /></svg> : <PixelMark id={p.id} color={p.tint} size={18} active={steps.some((s) => s.row === i && s.open && s.state !== "waiting")} />}
              <span><span className="ax-cut">{p.name}</span>{doing(i) && <small className="ax-cut ax-muted">{doing(i)}</small>}</span>
            </div>
          ))}
        </div>
        <div ref={plot} className="ax-agent-timing__plot" style={{ height: people.length * ROW }} onKeyDown={keys}>
          {ticks.map((t) => <i key={t} className="ax-agent-timing__tick" style={{ left: `${pct(t)}%` }} />)}
          {people.map((p, i) => <i key={p.id} className="ax-agent-timing__base" style={{ top: i * ROW + BASE, width: live ? `${pct(now)}%` : "100%", "--tint": p.tint } as CSSProperties} />)}
          <ol aria-label={title ? `Steps of ${title}` : "Steps"}>
            {steps.map((s) => (
              <li key={s.key}>
                <button type="button" data-step={s.key} data-state={s.state} data-open={s.open || undefined} tabIndex={s === current ? 0 : -1} aria-label={say(s)} style={{ left: `${pct(s.from)}%`, width: `max(3px, ${pct(s.to) - pct(s.from)}%)`, top: s.row * ROW + BASE - LEVEL[s.state], height: LEVEL[s.state] + 1.5, "--tint": s.state === "waiting" ? "var(--x-amber)" : people[s.row].tint } as CSSProperties}
                  onFocus={(e) => { setFocus(s.key); if (e.currentTarget.matches(":focus-visible")) show(s, e.currentTarget); }} onBlur={() => setTip(null)} onPointerEnter={(e) => e.pointerType !== "touch" && show(s, e.currentTarget)} onPointerLeave={() => setTip(null)} onClick={(e) => show(s, e.currentTarget)}>
                  <span className="ax-cut" aria-hidden="true">{s.state === "waiting" ? "Waiting on you" : s.label}</span>{s.open && <Dot tone="var(--tint)" pulse size={6} />}
                </button>
              </li>
            ))}
            {passes.map((h) => {
              const a = row(h.from), b = row(h.to), y1 = a * ROW + BASE, y2 = b * ROW + BASE;
              return (
                <li key={h.key} className="ax-agent-timing__pass" data-on={!live || h.at <= now || undefined} data-up={y2 < y1 || undefined} title={h.label} style={{ left: `${pct(h.at)}%`, top: Math.min(y1, y2), height: Math.abs(y2 - y1) }}>
                  <span className="ax-sr">{people[a].name} hands off to {people[b].name}{h.label && `: ${h.label}`}, at {clock(h.at)}</span>
                </li>
              );
            })}
          </ol>
          {live && <i className="ax-agent-timing__now" style={{ left: `${pct(now)}%` }} />}
          {!steps.length && <p className="ax-agent-timing__empty ax-muted">Nothing happened yet</p>}
        </div>
        <div className="ax-agent-timing__axis ax-num ax-muted" aria-hidden="true">{ticks.map((t) => <span key={t} style={{ left: `${pct(t)}%` }}>{clock(t)}</span>)}</div>
      </div>
      {shown && (
        <Popover key={shown.key} open onClose={() => setTip(null)} anchor={anchor as RefObject<HTMLElement>} side="top" align="center" offset={8} focusOnOpen={false} role="tooltip" className="ax-agent-timing__tip">
          <b>{people[shown.row].name}</b> <span className="ax-muted">{WORD[shown.state]}</span>
          {shown.label && <p>{shown.label}</p>}
          <p className="ax-muted ax-num">{clock(shown.from)} – {shown.open ? "now" : clock(shown.to)} · {formatDuration((shown.to - shown.from) * 1000)}</p>
        </Popover>
      )}
    </div>
  );
}

const css = /* css */ `
.ax-agent-timing { width: 100%; container-type: inline-size; padding-bottom: 8px; }
.ax-agent-timing__head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0 12px; padding: 10px 14px; border-bottom: 1px solid var(--x-border); }
.ax-agent-timing__head b, .ax-agent-timing__tip b { font-weight: 600; }
.ax-agent-timing__head > span { font-size: 12px; }
.ax-agent-timing__wait { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); font-weight: 500; }
.ax-agent-timing__grid { display: grid; grid-template-columns: 132px minmax(0, 1fr); padding: 6px 16px 0 14px; }
.ax-agent-timing__names > div { display: flex; align-items: flex-end; gap: 8px; height: ${ROW}px; padding-bottom: 5px; }
.ax-agent-timing__names svg { margin-bottom: 3px; flex: none; }
.ax-agent-timing__names > div > span { display: grid; min-width: 0; padding-right: 10px; line-height: 16px; font-weight: 500; }
.ax-agent-timing__names small { font-size: 11px; line-height: 14px; font-weight: 400; }
.ax-agent-timing__names > div > span:only-of-type:not(:has(small)) { padding-bottom: 4px; }
.ax-agent-timing__plot { position: relative; }
.ax-agent-timing__tick { position: absolute; top: 0; bottom: 0; border-left: 1px solid var(--x-border); }
.ax-agent-timing__base { position: absolute; left: 0; height: 1.5px; background: color-mix(in srgb, var(--tint) 45%, var(--x-surface)); }
.ax-agent-timing__plot button { position: absolute; display: flex; align-items: center; padding: 0 0 0 6px; border: 1.5px solid var(--tint); border-bottom: 0; border-radius: 4px 4px 0 0; background: color-mix(in srgb, var(--tint) 12%, var(--x-surface)); color: color-mix(in srgb, var(--tint) 65%, var(--x-ink)); font-size: 11px; line-height: 14px; font-weight: 500; transform-origin: 50% 100%; animation: ax-agent-timing-up .4s var(--x-ease); container-type: size; }
.ax-agent-timing__plot button:is(:hover, :focus-visible) { background: color-mix(in srgb, var(--tint) 24%, var(--x-surface)); z-index: 2; }
.ax-agent-timing__plot button::after { content: ""; position: absolute; inset: -8px 0; }
.ax-agent-timing__plot button[data-state="waiting"] { border-style: dashed; }
.ax-agent-timing__plot button[data-open] { border-right: 0; border-radius: 4px 0 0; }
.ax-agent-timing__plot button .ax-dot { position: absolute; right: -3px; top: -3.5px; }
.ax-agent-timing__plot button > .ax-cut { flex: 1; text-align: left; }
@container (max-width: 34px) { .ax-agent-timing__plot button > .ax-cut { visibility: hidden; } }
.ax-agent-timing__pass { position: absolute; width: 9px; margin-left: -4.5px; z-index: 1; clip-path: inset(-6px 0 100%); transition: clip-path .4s var(--x-ease); }
.ax-agent-timing__pass[data-up] { clip-path: inset(100% 0 -6px); }
.ax-agent-timing__pass[data-on] { clip-path: inset(-6px -2px); }
.ax-agent-timing__pass::before { content: ""; position: absolute; inset: 0 auto 0 4px; border-left: 1.5px dashed var(--x-muted); }
.ax-agent-timing__pass::after { content: ""; position: absolute; left: 1px; bottom: -4px; width: 7px; height: 7px; border-radius: 50%; background: var(--x-surface); border: 1.5px solid var(--x-ink); }
.ax-agent-timing__pass[data-up]::after { bottom: auto; top: -4px; }
.ax-agent-timing__now { position: absolute; top: 0; bottom: -4px; border-left: 1px solid var(--x-blue); }
.ax-agent-timing__empty { position: absolute; inset: 0; display: grid; place-items: center; font-size: 12px; }
.ax-agent-timing__axis { grid-column: 2; position: relative; height: 20px; margin-top: 6px; font-size: 11px; }
.ax-agent-timing__axis span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.ax-agent-timing__axis span:first-child { transform: none; }
.ax-agent-timing .ax-agent-timing__tip { padding: 8px 11px; font-size: 12px; line-height: 18px; pointer-events: none; }
@keyframes ax-agent-timing-up { from { transform: scaleY(0); opacity: 0; } }
@container (max-width: 480px) { .ax-agent-timing__grid { grid-template-columns: 30px minmax(0, 1fr); padding-inline: 12px 14px; } .ax-agent-timing__names > div > span { display: none; } .ax-agent-timing__head > span { width: 100%; } }
@media (prefers-reduced-motion: reduce) { .ax-agent-timing__pass { transition: none; } }
`;
