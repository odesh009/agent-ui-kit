"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AgentStyles, PixelMark, clamp, formatDuration } from "../lib/agent";
import { Icon, Live, Styles, cx, useControllable, useInView, useReducedMotion, useWidth } from "../lib/core";
import { SegmentedControl } from "./segmented-control";

type Outcome = "ok" | "slow" | "error" | "denied";
export type ToolCall = {
  /** When it ran, as a timestamp in ms */
  t: number;
  /** How long it took */
  ms: number;
  /** How it ended; left out it is slow from `slowAfter` on, else OK */
  outcome?: Outcome;
  tool?: string;
};
/** What the agent knows about a stretch of time */
export type ToolCallNote = { from: number; to: number; text: string };
export type ToolCallWindow = { from: number; to: number; calls: ToolCall[]; p50: number; p95: number; /** The usual p95 outside the window */ usual: number; errors: number };
export type ToolCallRange = { id: string; label: string; /** The accessible name, e.g. "Last 7 days" */ long?: string };
export type ToolCallLensProps = {
  /** Every call; thousands stay smooth */
  calls: ToolCall[];
  /** From how many ms a call counts as slow */
  slowAfter?: number;
  title?: string;
  /** Whose calls they are */
  subtitle?: string;
  /** The agent's id, for its pixel mark */
  agent?: string;
  /** The period shown; the first and last call by default */
  start?: number;
  end?: number;
  /** The p95 of the period before, for the change next to the big number */
  previousP95?: number;
  /** Said when a marked window covers most of one */
  notes?: ToolCallNote[];
  /** Says it yourself; return nothing to fall back on the notes */
  explain?: (window: ToolCallWindow) => string | null | undefined;
  /** A window that opens by itself once the calls have come in */
  intro?: { from: number; to: number };
  ranges?: ToolCallRange[];
  range?: string;
  onRangeChange?: (id: string) => void;
  /** The zone for times; the viewer's by default */
  timeZone?: string;
  className?: string;
};

const RANGES: ToolCallRange[] = [{ id: "24h", label: "24h", long: "Last 24 hours" }, { id: "7d", label: "7d", long: "Last 7 days" }, { id: "30d", label: "30d", long: "Last 30 days" }];
const KINDS = [["ok", "OK", "check"], ["slow", "Slow", null], ["error", "Error", "alert"], ["denied", "Denied", "shield"]] as const;
const H = 180, HOUR = 36e5, STEPS = [HOUR / 12, HOUR / 4, HOUR / 2, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, 24 * HOUR, 48 * HOUR, 120 * HOUR, 240 * HOUR];
const rank = (sorted: number[], p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1))] : 0);
const p95 = (calls: ToolCall[]) => rank(calls.map((c) => c.ms).sort((a, b) => a - b), 0.95);
const time = (ms: number) => (ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(ms < 1e4 ? 2 : 1)}s`);

/** Digits that roll to their new value; read as one number */
function Roll({ children }: { children: string }) {
  return <span className="ax-num ax-tool-call-lens__roll"><span className="ax-sr">{children}</span><span aria-hidden="true">{[...children].map((c, i, all) => (/\d/.test(c) ? <span key={all.length - i}><i style={{ transform: `translateY(${-10 * Number(c)}%)` }}>{"0123456789".split("").map((d) => <b key={d}>{d}</b>)}</i></span> : <span key={`${all.length - i}${c}`}>{c}</span>))}</span></span>;
}

export function ToolCallLens({ calls, slowAfter = 500, title = "Tool calls", subtitle, agent = "agent", start, end, previousP95, notes = [], explain, intro, ranges = RANGES, range, onRangeChange, timeZone, className }: ToolCallLensProps) {
  const chart = useRef<HTMLDivElement>(null);
  const width = useWidth(chart, 560), narrow = width < 420;
  const seen = useInView(chart), reduced = useReducedMotion();
  const [picked, setPicked] = useControllable<string>(range, ranges[0]?.id ?? "", onRangeChange);
  const [mark, setMark] = useState<{ a: number; b: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [only, setOnly] = useState<Outcome[]>([]);
  const drag = useRef<{ mode: "new" | "a" | "b" | "move"; at: number; a: number; b: number } | null>(null);

  const { all, from, to, top, floor, usual } = useMemo(() => {
    const good = calls.filter((c) => Number.isFinite(c.t) && Number.isFinite(c.ms) && c.ms >= 0).sort((a, b) => a.t - b.t);
    const from = start ?? good[0]?.t ?? 0, to = Math.max(from + 1, end ?? good.at(-1)?.t ?? from + 1);
    const all = good.filter((c) => c.t >= from && c.t <= to).map((c) => ({ ...c, kind: c.outcome ?? (c.ms >= slowAfter ? ("slow" as const) : ("ok" as const)) }));
    const most = all.reduce((m, c) => Math.max(m, c.ms), slowAfter * 2);
    // The usual p95: the middle of many short stretches, so one burst doesn't move it
    const part = (to - from) / 48, buckets: ToolCall[][] = Array.from({ length: 48 }, () => []);
    for (const c of all) buckets[Math.min(47, Math.floor((c.t - from) / part))].push(c);
    const usual = buckets.map((b, i) => ({ v: p95(b), n: b.length, a: from + i * part, b: from + (i + 1) * part })).filter((b) => b.n > 0);
    return { all, from, to, top: most * 1.15, floor: Math.max(1, Math.min(slowAfter / 10, rank(all.map((c) => c.ms).sort((a, b) => a - b), 0.02) || 1)), usual };
  }, [calls, start, end, slowAfter]);
  const span = to - from;
  const X = (t: number) => ((t - from) / span) * width;
  const Y = (ms: number) => 8 + (1 - Math.log(Math.max(floor, ms) / floor) / Math.log(top / floor)) * (H - 16);

  // One path per result: cheap to draw and it follows the theme by itself
  const thick = clamp((width / Math.max(1, all.length)) * 1.6, narrow ? 1.25 : 1.5, 4);
  const paths = useMemo(() => Object.fromEntries(KINDS.map(([kind]) => [kind, all.filter((c) => c.kind === kind).map((c) => { const y = Y(c.ms), half = 4 + 5 * (1 - y / H); return `M${X(c.t).toFixed(1)} ${(y - half).toFixed(1)}v${(half * 2).toFixed(1)}`; }).join("")])), [all, width, from, to, top, floor]); // eslint-disable-line react-hooks/exhaustive-deps

  const lo = mark && Math.min(mark.a, mark.b), hi = mark && Math.max(mark.a, mark.b);
  const now = useMemo(() => {
    const inside = lo === null || hi === null ? all : all.filter((c) => c.t >= lo && c.t <= hi), sorted = inside.map((c) => c.ms).sort((a, b) => a - b);
    const count = { ok: 0, slow: 0, error: 0, denied: 0 };
    for (const c of inside) count[c.kind]++;
    const rest = usual.filter((b) => lo === null || hi === null || b.b <= lo || b.a >= hi).map((b) => b.v).sort((a, b) => a - b);
    return { inside, count, p50: rank(sorted, 0.5), p95: rank(sorted, 0.95), usual: rank(rest.length ? rest : usual.map((b) => b.v).sort((a, b) => a - b), 0.5) };
  }, [all, usual, lo, hi]);
  const before = mark ? now.usual : previousP95, change = before && now.inside.length ? Math.round((now.p95 / before - 1) * 100) : null;

  const words = useMemo(() => {
    if (lo === null || hi === null || dragging) return "";
    const own = explain?.({ from: lo, to: hi, calls: now.inside, p50: now.p50, p95: now.p95, usual: now.usual, errors: now.count.error });
    if (own) return own;
    const note = notes.map((n) => ({ n, share: (Math.min(hi, n.to) - Math.max(lo, n.from)) / Math.max(1, n.to - n.from) })).sort((a, b) => b.share - a.share)[0];
    if (note && note.share > 0.5) return note.n.text;
    if (!now.inside.length) return "No calls in this window.";
    const bad = new Map<string, number>();
    for (const c of now.inside) if ("kind" in c && c.kind !== "ok" && c.tool) bad.set(c.tool, (bad.get(c.tool) ?? 0) + 1);
    const worst = [...bad].sort((a, b) => b[1] - a[1])[0], times = now.usual ? now.p95 / now.usual : 1;
    return `${times >= 1.3 ? `p95 is ${times.toFixed(1)}x the usual` : "p95 is about as usual"}${now.count.error ? `, ${now.count.error} error${now.count.error > 1 ? "s" : ""}` : ", no errors"}${worst && (times >= 1.3 || now.count.error) ? `, most trouble with ${worst[0]}` : ""}.`;
  }, [lo, hi, dragging, now, notes, explain]);
  const [typed, setTyped] = useState(0);
  useEffect(() => {
    if (!words || reduced) { setTyped(words.length); return; }
    setTyped(0);
    let n = 0;
    const timer = setInterval(() => { n += 2; setTyped(n); if (n >= words.length) clearInterval(timer); }, 24);
    return () => clearInterval(timer);
  }, [words, reduced]);
  const writing = !!words && typed < words.length;

  const introduced = useRef(false);
  useEffect(() => {
    if (!intro || introduced.current || !seen || !all.length) return;
    const timer = setTimeout(() => { introduced.current = true; setMark((m) => m ?? { a: clamp(intro.from, from, to), b: clamp(intro.to, from, to) }); }, reduced ? 0 : 1100);
    return () => clearTimeout(timer);
  }, [intro, seen, all.length, reduced, from, to]);

  const timeAt = (e: PointerEvent) => { const r = chart.current!.getBoundingClientRect(); return from + clamp((e.clientX - r.left) / (r.width || 1), 0, 1) * span; };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button) return;
    introduced.current = true;
    const t = timeAt(e), mode = (e.target as HTMLElement).closest<HTMLElement>("[data-edge]")?.dataset.edge as "a" | "b" | "move" | undefined;
    drag.current = { mode: mode ?? "new", at: t, a: mark && mode ? lo! : t, b: mark && mode ? hi! : t };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const t = timeAt(e);
    if (d.mode === "new" && Math.abs(t - d.at) < (span / width) * 4 && !dragging) return;
    setDragging(true);
    if (d.mode === "new") setMark({ a: d.at, b: t });
    else if (d.mode === "move") { const by = clamp(t - d.at, from - d.a, to - d.b); setMark({ a: d.a + by, b: d.b + by }); }
    else setMark(d.mode === "a" ? { a: t, b: d.b } : { a: d.a, b: t });
  };
  const up = () => { if (!drag.current) return; setMark(drag.current.mode === "new" && !dragging ? null : mark && { a: lo!, b: hi! }); drag.current = null; setDragging(false); };
  const edge = (e: KeyboardEvent, side: "a" | "b") => {
    if (!mark) return;
    const by = (span / 100) * (e.shiftKey ? 5 : 1), v = mark[side], other = side === "a" ? mark.b : mark.a;
    const next = { ArrowLeft: v - by, ArrowDown: v - by, ArrowRight: v + by, ArrowUp: v + by, Home: from, End: to }[e.key];
    if (next === undefined) return;
    e.preventDefault(); e.stopPropagation();
    setMark({ ...mark, [side]: side === "a" ? clamp(next, from, other - by / 2) : clamp(next, other + by / 2, to) });
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && mark) { e.preventDefault(); setMark(null); chart.current?.focus(); }
    if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); introduced.current = true; if (!mark) setMark({ a: from + span * 0.4, b: from + span * 0.6 }); requestAnimationFrame(() => chart.current?.querySelector<HTMLElement>("[data-edge=a]")?.focus()); }
  };

  const date = (t: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", ...o }).format(t);
  const step = STEPS.find((s) => span / s <= width / 76) ?? Math.ceil(span / 5), days = step >= 24 * HOUR;
  const ticks = useMemo(() => {
    // Whole hours and days of the shown zone, not of UTC
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(from).map((p) => [p.type, Number(p.value)]));
    const shift = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - Math.floor(from / 6e4) * 6e4, list: number[] = [];
    for (let t = Math.ceil((from + shift) / step) * step - shift; t <= to && list.length < 40; t += step) list.push(t);
    return list;
  }, [from, to, step, timeZone]);
  const when = (t: number) => date(t, { ...(span > 20 * HOUR ? { month: "short", day: "numeric" } : {}), hour: "2-digit", minute: "2-digit" });
  const levels = [slowAfter / 4, slowAfter, slowAfter * 4].filter((v) => v > floor && v < top);
  const ago = change === null ? null : `${change > 0 ? "+" : change < 0 ? "−" : "±"}${Math.abs(change)}%`;
  const summary = `${all.length} calls, p95 ${time(p95(all))}, ${all.filter((c) => c.kind === "error").length} failed`;

  return (
    <section className={cx("ax ax-card ax-tool-call-lens", className)} aria-label={title}>
      <Styles id="tool-call-lens" css={css} /><AgentStyles />
      <header><PixelMark id={agent} color="blue" size={18} active={writing} /><b className="ax-cut">{title}</b>{subtitle && <span className="ax-muted ax-cut ax-tool-call-lens__sub">{subtitle}</span>}
        {ranges.length > 1 && <SegmentedControl aria-label="Period" size="sm" variant="tray" value={picked} onChange={setPicked} options={ranges.map((r) => ({ value: r.id, label: r.label, ariaLabel: r.long ?? r.label }))} />}</header>
      <div className="ax-tool-call-lens__top">
        <div><div className="ax-tool-call-lens__big"><Roll>{now.inside.length ? time(now.p95) : "–"}</Roll>{ago && <span className="ax-num" data-worse={change! > 5 || undefined} data-better={change! < -5 || undefined}>{ago}</span>}</div>
          <div className="ax-muted ax-num ax-cut ax-tool-call-lens__when">p95 · {mark ? `${when(lo!)} – ${when(hi!)}` : ranges.find((r) => r.id === picked)?.long ?? "whole period"}{mark && now.usual ? ` · usual ${time(now.usual)}` : ""}</div></div>
        <dl>{[["Calls", now.inside.length.toLocaleString("en-US")], ["p50", now.inside.length ? time(now.p50) : "–"], ["Errors", now.inside.length ? `${((now.count.error / now.inside.length) * 100).toFixed(1)}%` : "–"]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd><Roll>{v}</Roll></dd></div>)}</dl>
      </div>
      <div className="ax-tool-call-lens__chart">
        <div ref={chart} className="ax-tool-call-lens__plot" role="group" tabIndex={0} aria-label={`${summary}. Press Enter to mark a window`} style={{ height: H }} data-in={seen || undefined} data-drag={dragging || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
          {levels.map((v) => <span key={v} aria-hidden="true" className="ax-num ax-tool-call-lens__level" data-slow={v === slowAfter || undefined} style={{ top: Y(v) }}>{time(v)}</span>)}
          {mark && <span className="ax-tool-call-lens__window" data-edge="move" style={{ left: X(lo!), width: Math.max(1, X(hi!) - X(lo!)) }} />}
          {[false, true].map((inside) => (!inside || mark) && (
            <svg key={String(inside)} width={width} height={H} aria-hidden="true" data-out={(mark && !inside) || undefined} style={inside ? { clipPath: `inset(0 ${Math.max(0, width - X(hi!))}px 0 ${Math.max(0, X(lo!))}px)` } : undefined}>
              {KINDS.map(([kind]) => <path key={kind} d={paths[kind]} strokeWidth={kind === "ok" ? thick : Math.max(2, thick)} data-kind={kind} data-dim={(only.length > 0 && !only.includes(kind)) || undefined} />)}
            </svg>
          ))}
          {mark && (["a", "b"] as const).map((side) => <span key={side} data-edge={side} role="slider" tabIndex={0} aria-label={side === "a" ? "Window start" : "Window end"} aria-valuemin={from} aria-valuemax={to} aria-valuenow={Math.round(mark[side])} aria-valuetext={when(mark[side])} className="ax-tool-call-lens__edge" style={{ left: X(mark[side]) }} onKeyDown={(e) => edge(e, side)} />)}
          {!all.length && <p className="ax-muted">No calls in this period.</p>}
        </div>
        <div className="ax-num ax-tool-call-lens__axis" aria-hidden="true">{all.length > 0 && ticks.filter((t) => X(t) > 18 && X(t) < width - 18).map((t) => <span key={t} style={{ left: X(t) }}>{days ? date(t, { month: "short", day: "numeric" }) : date(t, { hour: "2-digit", minute: "2-digit" })}</span>)}</div>
      </div>
      <div className="ax-tool-call-lens__tags" role="group" aria-label="Results">
        {KINDS.map(([kind, word, icon]) => <button key={kind} type="button" data-kind={kind} aria-pressed={only.includes(kind)} onClick={() => setOnly((o) => (o.includes(kind) ? o.filter((k) => k !== kind) : [...o, kind]))}>{kind === "slow" ? <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg> : <Icon name={icon ?? "check"} size={13} />}{word}<Roll>{now.count[kind].toLocaleString("en-US")}</Roll></button>)}
      </div>
      <p className="ax-tool-call-lens__say" aria-hidden="true">{words ? <><PixelMark id={agent} color="blue" size={14} active={writing} /><span>{words.slice(0, typed)}</span></> : <span className="ax-muted">{dragging ? `${formatDuration(hi! - lo!)} marked` : "Drag across the chart to mark a window"}</span>}</p>
      <Live>{words && !writing ? words : ""}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-tool-call-lens { width: 100%; container-type: inline-size; padding: 12px 16px 14px; --ok: var(--x-blue); --slow: var(--x-amber); --error: var(--x-red); --denied: var(--x-purple); }
.ax-tool-call-lens header { display: flex; align-items: center; gap: 8px; min-height: 30px; } .ax-tool-call-lens header b { font-weight: 600; } .ax-tool-call-lens header > :last-child:not(b, .ax-tool-call-lens__sub) { flex: none; margin-left: auto; }
.ax-tool-call-lens__top { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin: 12px 0 10px; } .ax-tool-call-lens__top > :first-child { min-width: 0; } .ax-tool-call-lens__big { display: flex; align-items: baseline; gap: 8px; } .ax-tool-call-lens__big > :first-child { font-size: 28px; line-height: 36px; font-weight: 600; letter-spacing: -.02em; } .ax-tool-call-lens__big > :last-child:not(:first-child) { font-size: 12.5px; font-weight: 500; color: var(--x-muted); } .ax-tool-call-lens__big > [data-worse] { color: var(--x-danger) !important; } .ax-tool-call-lens__big > [data-better] { color: var(--x-green) !important; } .ax-tool-call-lens__when { font-size: 12px; }
.ax-tool-call-lens dl { display: flex; flex: none; gap: 20px; margin: 0; } .ax-tool-call-lens dt { font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-tool-call-lens dd { margin: 0; font-weight: 500; }
.ax-tool-call-lens__roll > [aria-hidden] { display: inline-flex; white-space: pre; } .ax-tool-call-lens__roll > [aria-hidden] > span { display: inline-block; height: 1lh; overflow: hidden; } .ax-tool-call-lens__roll i { display: block; font-style: normal; transition: transform .35s var(--x-ease); } .ax-tool-call-lens__roll i b { display: block; height: 1lh; font: inherit; }
.ax-tool-call-lens__plot { position: relative; cursor: crosshair; touch-action: pan-y; user-select: none; -webkit-user-select: none; border-radius: 6px; } .ax-tool-call-lens__plot > p { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; }
.ax-tool-call-lens__plot svg { position: absolute; inset: 0; pointer-events: none; transition: opacity .2s; } .ax-tool-call-lens__plot svg[data-out] { opacity: .25; } .ax-tool-call-lens__plot:not([data-in]) svg { clip-path: inset(0 100% 0 0); } .ax-tool-call-lens__plot[data-in] svg:first-of-type { animation: ax-tool-call-lens-in 1s var(--x-ease); }
.ax-tool-call-lens__plot path { fill: none; stroke-linecap: round; transition: opacity .2s; } .ax-tool-call-lens path[data-kind="ok"] { stroke: color-mix(in srgb, var(--ok) 55%, var(--x-surface)); } .ax-tool-call-lens path[data-kind="slow"] { stroke: var(--slow); } .ax-tool-call-lens path[data-kind="error"] { stroke: var(--error); } .ax-tool-call-lens path[data-kind="denied"] { stroke: var(--denied); } .ax-tool-call-lens path[data-dim] { opacity: .12; }
.ax-tool-call-lens__level { position: absolute; left: 0; right: 0; height: 0; border-top: 1px solid var(--x-border); font-size: 10.5px; line-height: 15px; color: var(--x-muted); text-shadow: 0 0 2px var(--x-surface), 0 0 3px var(--x-surface), 0 0 4px var(--x-surface); z-index: 1; pointer-events: none; } .ax-tool-call-lens__level[data-slow] { border-top-style: dashed; border-color: var(--x-border2); color: var(--x-muted); }
.ax-tool-call-lens__window { position: absolute; top: 0; bottom: 0; border-radius: 6px; background: color-mix(in srgb, var(--x-blue) 8%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--x-blue) 26%, transparent); cursor: grab; animation: ax-in .25s var(--x-ease); } [data-drag] .ax-tool-call-lens__window { cursor: grabbing; animation: none; }
.ax-tool-call-lens__edge { position: absolute; z-index: 1; top: 0; bottom: 0; width: 20px; margin-left: -10px; cursor: ew-resize; touch-action: none; outline: 0; } .ax-tool-call-lens__edge::after { content: ""; position: absolute; left: 7.5px; top: calc(50% - 14px); width: 5px; height: 28px; border-radius: 3px; background: var(--x-blue); box-shadow: 0 0 0 2px var(--x-surface); transition: scale .15s; } .ax-tool-call-lens__edge:hover::after { scale: 1.2; } .ax-tool-call-lens__edge:focus-visible::after { box-shadow: 0 0 0 2px var(--x-surface), 0 0 0 4px var(--x-blue); }
.ax-tool-call-lens__axis { position: relative; height: 20px; margin-top: 4px; font-size: 11px; line-height: 16px; color: var(--x-faint); direction: ltr; } .ax-tool-call-lens__axis span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.ax-tool-call-lens__tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; } .ax-tool-call-lens__tags button { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px; border-radius: var(--x-r); background: var(--x-subtle); font-size: 12px; line-height: 18px; transition: background-color .15s, box-shadow .15s; } .ax-tool-call-lens__tags button > svg { color: var(--c); } .ax-tool-call-lens__tags button > :last-child { font-weight: 500; } .ax-tool-call-lens__tags button:hover { background: var(--x-border); } .ax-tool-call-lens__tags [aria-pressed="true"] { box-shadow: inset 0 0 0 1.5px var(--c); }
.ax-tool-call-lens__tags [data-kind="ok"] { --c: var(--ok); } .ax-tool-call-lens__tags [data-kind="slow"] { --c: var(--slow); } .ax-tool-call-lens__tags [data-kind="error"] { --c: var(--error); } .ax-tool-call-lens__tags [data-kind="denied"] { --c: var(--denied); }
.ax-tool-call-lens__say { display: flex; gap: 8px; height: 20px; margin: 12px 0 0; font-size: 12.5px; line-height: 20px; overflow: hidden; } .ax-tool-call-lens__say svg { margin-top: 3px; } .ax-tool-call-lens__say span { min-width: 0; }
@keyframes ax-tool-call-lens-in { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
@container (max-width: 560px) { .ax-tool-call-lens__say { height: 40px; } }
@container (max-width: 420px) { .ax-tool-call-lens__sub { display: none; } .ax-tool-call-lens__top { display: block; } .ax-tool-call-lens dl { display: block; margin-top: 8px; } .ax-tool-call-lens dl > div { display: flex; justify-content: space-between; padding: 4px 0; border-top: 1px solid var(--x-border); } .ax-tool-call-lens dt { line-height: 20px; } .ax-tool-call-lens__level { font-size: 9.5px; } .ax-tool-call-lens__tags button { padding: 0 7px; } }
@media (prefers-reduced-motion: reduce) { .ax-tool-call-lens__plot:not([data-in]) svg { clip-path: none; } }
`;
