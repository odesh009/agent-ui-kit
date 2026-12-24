"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { AxButton, Live, Styles, cx, useLatest, useReducedMotion, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, Tag, clamp } from "../lib/agent";
import { Popover } from "./popover";

export type CriticalLane = { id: string; name: string; model?: string; logo?: ReactNode; color?: string; /** A person's mark in place of the agent's */ person?: boolean };
export type CriticalSpan = {
  id: string;
  name: string;
  /** Id of the lane */
  lane: string;
  kind: "llm" | "tool" | "agent";
  /** ms */
  duration: number;
  /** When it really started, in ms from the start of the run; leave it out to start as soon as possible */
  start?: number;
  /** The spans it waits for; the ones before it on its lane count anyway */
  deps?: string[];
  logo?: ReactNode;
  detail?: string;
  failed?: boolean;
};
export type CriticalPathWhatIf = { durations: Record<string, number>; lanes: Record<string, string>; end: number; baseEnd: number; critical: string[] };
export type CriticalPathProps = {
  /** One per agent, top to bottom */
  lanes: CriticalLane[];
  spans: CriticalSpan[];
  /** The run's name */
  title?: string;
  /** How much Shift with the arrows changes a span, in ms */
  step?: number;
  /** A quiet line under the timeline until the first edit */
  hint?: ReactNode | false;
  /** After every edit and on reset */
  onChange?: (whatIf: CriticalPathWhatIf) => void;
  formatDuration?: (ms: number) => string;
  /** Extra class on the root */
  className?: string;
};

const LANE = 40, BAR = 26, MIN = 100;
const spell = (ms: number) => { const s = Math.abs(ms) / 1000; return s < 59.95 ? `${Number(s.toFixed(1))} s` : `${Math.floor(Math.round(s) / 60)}m ${String(Math.round(s) % 60).padStart(2, "0")}s`; };
const STEPS = [500, 1000, 2000, 5000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 1_800_000, 3_600_000];
type Edit = { durations: Record<string, number>; lanes: Record<string, string> };
type Plan = { start: Record<string, number>; end: Record<string, number>; slack: Record<string, number>; last: number; critical: string[] };
const FRESH: Edit = { durations: {}, lanes: {} };

/** The order the spans really ran in, and how long each one waited after it could have started */
function order(spans: CriticalSpan[]) {
  const left = [...spans], ends: Record<string, number> = {}, lane: Record<string, number> = {}, gap: Record<string, number> = {}, line: CriticalSpan[] = [];
  const known = new Set(spans.map((s) => s.id));
  while (left.length) {
    const ready = left.filter((s) => (s.deps ?? []).every((d) => !known.has(d) || d in ends || d === s.id));
    const key = (s: CriticalSpan) => s.start ?? Math.max(0, lane[s.lane] ?? 0, ...(s.deps ?? []).map((d) => ends[d] ?? 0));
    // A circle has no first span: take the earliest and leave its open waits out
    const next = (ready.length ? ready : left).reduce((a, b) => (key(b) < key(a) ? b : a));
    const could = Math.max(0, lane[next.lane] ?? 0, ...(next.deps ?? []).map((d) => ends[d] ?? 0));
    gap[next.id] = Math.max(0, (next.start ?? could) - could);
    ends[next.id] = lane[next.lane] = could + gap[next.id] + next.duration;
    line.push(next); left.splice(left.indexOf(next), 1);
  }
  return { line, gap };
}
function run({ line, gap }: ReturnType<typeof order>, edit: Edit): Plan {
  const start: Record<string, number> = {}, end: Record<string, number> = {}, before: Record<string, string[]> = {}, on: Record<string, string> = {};
  for (const s of line) {
    const lane = edit.lanes[s.id] ?? s.lane, waits = [...new Set([...(s.deps ?? []).filter((d) => d in end), ...(on[lane] ? [on[lane]] : [])])];
    before[s.id] = waits;
    start[s.id] = Math.max(0, ...waits.map((d) => end[d])) + gap[s.id];
    end[s.id] = start[s.id] + (edit.durations[s.id] ?? s.duration);
    on[lane] = s.id;
  }
  const last = Math.max(0, ...Object.values(end)), late: Record<string, number> = {}, slack: Record<string, number> = {};
  for (const s of [...line].reverse()) {
    const by = late[s.id] ?? last;
    slack[s.id] = Math.max(0, by - end[s.id]);
    before[s.id].forEach((d) => { late[d] = Math.min(late[d] ?? last, by - (end[s.id] - start[s.id]) - gap[s.id]); });
  }
  const critical: string[] = [];
  let at = line.find((s) => end[s.id] === last)?.id;
  while (at) { critical.unshift(at); const waits: string[] = before[at]; at = waits.length ? waits.reduce((a, b) => (end[b] > end[a] ? b : a)) : undefined; }
  return { start, end, slack, last, critical };
}

type Shown = Record<string, { x: number; w: number; y: number }>;
/** Bars, arrows and the end line glide together, the ones that wait a beat later */
function useGlide(target: Shown, ranks: Record<string, number>, quick: boolean, calm: boolean) {
  const [shown, setShown] = useState(target);
  const now = useRef(target), aim = JSON.stringify(target), go = useLatest({ target, ranks, quick });
  useEffect(() => {
    if (calm) { now.current = go.current.target; return; }
    const { target, ranks, quick } = go.current, from = now.current, t0 = performance.now(), length = quick ? 90 : 380, beat = quick ? 10 : 35;
    let frame = requestAnimationFrame(function step(t) {
      let moving = false;
      const next: Shown = {};
      for (const id in target) {
        const a = from[id] ?? target[id], b = target[id], p = clamp((t - t0 - (ranks[id] ?? 0) * beat) / length, 0, 1), k = 1 - (1 - p) ** 3;
        if (p < 1) moving = true;
        next[id] = { x: a.x + (b.x - a.x) * k, w: a.w + (b.w - a.w) * k, y: a.y + (b.y - a.y) * k };
      }
      now.current = next; setShown(next);
      if (moving) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [aim, calm]); // eslint-disable-line react-hooks/exhaustive-deps
  return calm ? target : shown;
}

export function CriticalPath({ lanes: givenLanes, spans: givenSpans, title = "Agent run", step = 500, hint = "Drag the end of a span, or move it to another agent, to see a what-if", onChange, formatDuration = spell, className }: CriticalPathProps) {
  const root = useRef<HTMLElement>(null), plot = useRef<HTMLDivElement>(null), anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(plot, 480), calm = useReducedMotion();
  const lanes = useMemo(() => givenLanes.filter((l, i) => givenLanes.findIndex((o) => o.id === l.id) === i), [givenLanes]);
  const spans = useMemo(() => givenSpans.filter((s, i) => lanes.some((l) => l.id === s.lane) && givenSpans.findIndex((o) => o.id === s.id) === i).map((s) => ({ ...s, duration: Number.isFinite(s.duration) ? Math.max(0, s.duration) : 0, start: Number.isFinite(s.start) ? Math.max(0, s.start!) : undefined })), [givenSpans, lanes]);
  const sorted = useMemo(() => order(spans), [spans]);
  const base = useMemo(() => run(sorted, FRESH), [sorted]);
  const [edit, setEdit] = useState<Edit>(FRESH);
  const now = useMemo(() => run(sorted, edit), [sorted, edit]);
  const [at, setAt] = useState<string | null>(null);
  const [card, setCard] = useState<string | null>(null);
  const [news, setNews] = useState("");
  const [drag, setDrag] = useState<{ id: string; mode: "end" | "lane"; scale: number } | null>(null);
  const grab = useRef<{ id: string; x: number; y: number; duration: number; lane: string; mode: "end" | "lane"; moved: boolean; scale: number } | null>(null);
  const dragged = useRef(false);

  const laneOf = (s: CriticalSpan) => edit.lanes[s.id] ?? s.lane, row = (id: string) => lanes.findIndex((l) => l.id === id), lengthOf = (s: CriticalSpan) => edit.durations[s.id] ?? s.duration;
  const changed = Object.keys(edit.durations).length + Object.keys(edit.lanes).length > 0;
  // While a span is dragged the scale stands still, so its end stays under the pointer
  const scale = drag?.scale ?? Math.max(1, base.last, now.last) * 1.03;
  const target: Shown = {};
  sorted.line.forEach((s) => { target[s.id] = { x: now.start[s.id], w: lengthOf(s), y: row(laneOf(s)) }; });
  const ranks = Object.fromEntries(sorted.line.map((s, i) => [s.id, i]));
  const shown = useGlide(target, ranks, !!drag, calm), box = (id: string) => shown[id] ?? target[id];
  const px = (t: number) => (t / scale) * width, endShown = Math.max(0, ...sorted.line.map((s) => box(s.id).x + box(s.id).w));
  const critical = new Set(now.critical), current = spans.some((s) => s.id === at) ? at : sorted.line[0]?.id;

  const tell = useLatest((next: Edit) => {
    const plan = run(sorted, next), by = plan.last - base.last, names = plan.critical.map((id) => spans.find((s) => s.id === id)!.name).join(", ");
    onChange?.({ durations: Object.fromEntries(spans.map((s) => [s.id, next.durations[s.id] ?? s.duration])), lanes: Object.fromEntries(spans.map((s) => [s.id, next.lanes[s.id] ?? s.lane])), end: plan.last, baseEnd: base.last, critical: plan.critical });
    setNews(`${Math.abs(by) < 1 ? "Run ends as before" : `Run ends ${formatDuration(Math.abs(by))} ${by < 0 ? "earlier" : "later"}`}. Critical path: ${names}`);
  });
  const change = (s: CriticalSpan, to: { duration?: number; lane?: string }, quiet = false) => {
    const durations = { ...edit.durations }, moved = { ...edit.lanes };
    if (to.duration !== undefined) { const d = Math.max(MIN, Math.round(to.duration)); if (d === s.duration) delete durations[s.id]; else durations[s.id] = d; }
    if (to.lane !== undefined) { if (to.lane === s.lane) delete moved[s.id]; else moved[s.id] = to.lane; }
    const next = { durations, lanes: moved };
    setEdit(next);
    if (!quiet) tell.current(next);
    return next;
  };
  const focus = (id?: string | null) => root.current?.querySelector<HTMLElement>(`[data-span="${CSS.escape(id ?? "")}"]`)?.focus();
  const reset = () => { setEdit(FRESH); tell.current(FRESH); focus(current); };
  const latest = useRef(edit);
  latest.current = edit;

  const down = (e: ReactPointerEvent<HTMLElement>, s: CriticalSpan) => {
    if (e.button !== 0) return;
    const mode = (e.target as HTMLElement).dataset.end !== undefined ? "end" : "lane";
    // A finger on a bar scrolls the page; only its end can be dragged
    if (mode === "lane" && e.pointerType === "touch") return;
    dragged.current = false;
    grab.current = { id: s.id, x: e.clientX, y: e.clientY, duration: lengthOf(s), lane: laneOf(s), mode, moved: false, scale };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: ReactPointerEvent<HTMLElement>, s: CriticalSpan) => {
    const g = grab.current;
    if (!g || g.id !== s.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved && Math.abs(g.mode === "end" ? dx : dy) < 4) return;
    if (!g.moved) { g.moved = true; setCard(null); setDrag({ id: g.id, mode: g.mode, scale: g.scale }); }
    if (g.mode === "end") change(s, { duration: g.duration + (dx / width) * g.scale }, true);
    else change(s, { lane: lanes[clamp(row(g.lane) + Math.round(dy / LANE), 0, lanes.length - 1)].id }, true);
  };
  const up = () => { const g = grab.current; grab.current = null; if (!g?.moved) return; dragged.current = true; setDrag(null); tell.current(latest.current); };
  const cancel = (s: CriticalSpan) => { const g = grab.current; grab.current = null; if (!g?.moved) return; setDrag(null); change(s, { duration: g.duration, lane: g.lane }, true); };

  const keys = (e: KeyboardEvent) => {
    const s = spans.find((x) => x.id === (e.target as HTMLElement).dataset.span);
    if (!s || e.metaKey || e.ctrlKey) return;
    const lane = laneOf(s), mine = (id: string) => spans.filter((x) => laneOf(x) === id).sort((a, b) => now.start[a.id] - now.start[b.id]), line = mine(lane), i = line.indexOf(s), by = /Left|Up/.test(e.key) ? -1 : 1;
    let done = true;
    if (e.shiftKey && /Left|Right/.test(e.key)) change(s, { duration: lengthOf(s) + by * step });
    else if (e.altKey && /Up|Down/.test(e.key)) { const to = lanes[row(lane) + by]; if (to) change(s, { lane: to.id }); }
    else if (e.altKey || e.shiftKey) done = false;
    else if (/^Arrow(Left|Right)$/.test(e.key)) focus(line[i + by]?.id);
    else if (/^Arrow(Up|Down)$/.test(e.key)) { for (let r = row(lane) + by; lanes[r]; r += by) { const others = mine(lanes[r].id); if (others.length) { const mid = now.start[s.id] + lengthOf(s) / 2; focus(others.reduce((a, b) => (Math.abs(now.start[b.id] + lengthOf(b) / 2 - mid) < Math.abs(now.start[a.id] + lengthOf(a) / 2 - mid) ? b : a)).id); break; } } }
    else if (e.key === "Home" || e.key === "End") focus(line[e.key === "Home" ? 0 : line.length - 1].id);
    else if (e.key.toLowerCase() === "r") { if (changed) reset(); }
    else if (e.key === "Escape" && card) setCard(null);
    else done = false;
    if (done) { e.preventDefault(); if (e.key === "Escape") e.stopPropagation(); }
  };

  const every = STEPS.find((n) => px(n) >= 56) ?? scale, ticks = Array.from({ length: Math.min(40, Math.floor((scale * 0.99) / every) + 1) }, (_, i) => i * every);
  const by = now.last - base.last, open = spans.find((s) => s.id === card);
  const midY = (y: number) => y * LANE + LANE / 2;
  const links = sorted.line.flatMap((s) => (s.deps ?? []).filter((d) => d in target && d !== s.id && now.end[d] <= now.start[s.id] + 0.5).map((d) => {
    const a = box(d), b = box(s.id), x1 = px(a.x + a.w), x2 = px(b.x), y1 = midY(a.y), y2 = midY(b.y), hot = critical.has(s.id) && now.critical[now.critical.indexOf(s.id) - 1] === d;
    if (Math.abs(y1 - y2) < 1) return { key: `${d}>${s.id}`, hot, d: `M${x1} ${y1}H${x2}` };
    const mx = Math.max(x1 + 5, Math.min(x2 - 7, x1 + 9)), dir = Math.sign(y2 - y1), r = 5;
    return { key: `${d}>${s.id}`, hot, d: x2 - x1 >= 14 ? `M${x1} ${y1}H${mx - r}Q${mx} ${y1} ${mx} ${y1 + dir * r}V${y2 - dir * r}Q${mx} ${y2} ${mx + r} ${y2}H${x2 - 1}` : `M${x1 - 3} ${y1 + (dir * BAR) / 2}V${y2 - dir * (BAR / 2 + 5)}Q${x1 - 3} ${y2 - dir * (BAR / 2 + 1)} ${Math.max(x1, x2 + 6)} ${y2 - (dir * BAR) / 2}` };
  }));

  return (
    <section ref={root} className={cx("ax ax-card ax-critical-path", className)} aria-label={title} data-drag={drag?.mode}>
      <Styles id="critical-path" css={css} /><AgentStyles />
      <div className="ax-critical-path__head"><b className="ax-cut">{title}</b><span className="ax-num">{formatDuration(now.last)}</span>{changed && Math.abs(by) >= 1 && <Tag tone={by < 0 ? "green" : "red"}><span className="ax-num">{by < 0 ? "−" : "+"}{formatDuration(Math.abs(by))}</span></Tag>}<AxButton disabled={!changed} onClick={reset}>Reset</AxButton></div>
      {!spans.length ? <p className="ax-critical-path__none ax-muted">No spans yet</p> : (
        <div className="ax-critical-path__grid">
          <ul aria-hidden="true">{lanes.map((l) => <li key={l.id} title={l.model ? `${l.name} · ${l.model}` : l.name}>{l.person ? <svg viewBox="0 0 12 12" width="18" height="18" style={{ color: "var(--aui-pink, #e0559b)" }}><path d="M2 .4v11.200M6 .4v11.200M10 .4v11.200" stroke="currentColor" strokeWidth="3.400" strokeDasharray="3.400 .5" /></svg> : <PixelMark id={l.id} color={l.color} size={18} />}<span><b className="ax-cut">{l.name}</b>{l.model && <small className="ax-muted">{l.logo && <i>{l.logo}</i>}<span className="ax-cut">{l.model}</span></small>}</span></li>)}</ul>
          <div ref={plot} className="ax-critical-path__plot" style={{ height: lanes.length * LANE }}>
            {ticks.map((t) => <i key={t} className="ax-critical-path__tick" style={{ left: px(t) }} aria-hidden="true"><span className="ax-num">{t ? formatDuration(t) : "0"}</span></i>)}
            {lanes.map((l, i) => <i key={l.id} className="ax-critical-path__lane" data-on={(drag?.mode === "lane" && target[drag.id].y === i) || undefined} style={{ top: i * LANE }} aria-hidden="true" />)}
            {changed && <i className="ax-critical-path__end" data-was="" style={{ left: px(base.last) }} aria-hidden="true" />}
            <i className="ax-critical-path__end" style={{ left: px(endShown) }} aria-hidden="true" />
            <svg width={width} height={lanes.length * LANE} aria-hidden="true">{links.sort((a, b) => Number(a.hot) - Number(b.hot)).map((l) => <path key={l.key} data-hot={l.hot || undefined} d={l.d} />)}</svg>
            <div role="group" aria-label={`${title}, spans`} onKeyDown={keys}>
              {sorted.line.map((s, i) => {
                const b = box(s.id), w = Math.max(3, px(b.w) - 1.5), hot = critical.has(s.id), was = s.id in edit.durations, lane = lanes[row(laneOf(s))];
                return (
                  <button type="button" key={s.id} data-span={s.id} data-kind={s.failed ? "failed" : s.kind} data-hot={hot || undefined} data-held={drag?.id === s.id || undefined} aria-haspopup="dialog" aria-expanded={card === s.id} tabIndex={current === s.id ? 0 : -1} title={drag ? undefined : s.name}
                    aria-label={`${s.name}, ${lane.name}, ${formatDuration(lengthOf(s))}${was ? `, was ${formatDuration(s.duration)}` : ""}${s.failed ? ", failed" : ""}, ${hot ? "on the critical path" : `${formatDuration(now.slack[s.id])} slack`}`}
                    style={{ transform: `translate(${px(b.x)}px, ${b.y * LANE + (LANE - BAR) / 2}px)`, width: w, "--i": Math.min(i, 14), "--hop": Math.max(0, now.critical.indexOf(s.id)) } as CSSProperties}
                    onFocus={() => setAt(s.id)} onPointerDown={(e) => down(e, s)} onPointerMove={(e) => move(e, s)} onPointerUp={up} onPointerCancel={() => cancel(s)} onClick={(e) => { if (dragged.current) { dragged.current = false; return; } anchor.current = e.currentTarget; setCard(card === s.id ? null : s.id); }}>
                    <span>{s.logo && w > 26 && <i>{s.logo}</i>}{w > 36 && <span className="ax-cut">{s.name}</span>}{w > 110 && <span className="ax-num">{formatDuration(lengthOf(s))}</span>}</span><em data-end="" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {hint !== false && spans.length > 0 && <p className="ax-critical-path__hint ax-muted" data-gone={changed || undefined}>{hint}</p>}
      {open && (
        <Popover key={open.id} open onClose={() => setCard(null)} anchor={anchor as RefObject<HTMLElement>} width={232} aria-label={open.name}>
          <div className="ax-critical-path__card"><p><b className="ax-cut">{open.name}</b>{open.failed && <Tag tone="red">Failed</Tag>}<Tag tone={critical.has(open.id) ? "blue" : "gray"}>{critical.has(open.id) ? "Critical" : "Has slack"}</Tag></p>{open.detail && <p className="ax-muted">{open.detail}</p>}
            <dl className="ax-num">{([["Agent", lanes[row(laneOf(open))].name], ["Took", formatDuration(lengthOf(open))], ...(open.id in edit.durations ? [["Was", formatDuration(open.duration)]] : []), ["Started", formatDuration(now.start[open.id])], ["Slack", formatDuration(now.slack[open.id])]] as [string, string][]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>
        </Popover>
      )}
      <Live>{news}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-critical-path { width: 100%; container-type: inline-size; }
.ax-critical-path b { font-weight: 600; }
.ax-critical-path__head { display: flex; align-items: center; gap: 9px; padding: 8px 8px 8px 14px; border-bottom: 1px solid var(--x-border); }
.ax-critical-path__head > .ax-btn { margin-inline-start: auto; }
.ax-critical-path__grid { display: flex; direction: ltr; padding: 28px 16px 10px 14px; }
.ax-critical-path__grid > ul { width: 132px; flex: none; }
.ax-critical-path__grid li { display: flex; align-items: center; gap: 8px; height: ${LANE}px; padding-right: 10px; }
.ax-critical-path__grid li > svg { flex: none; }
.ax-critical-path__grid li > span { display: grid; min-width: 0; line-height: 16px; }
.ax-critical-path__grid li b { font-weight: 500; }
.ax-critical-path__grid small { display: flex; align-items: center; gap: 4px; min-width: 0; font-size: 11.5px; line-height: 14px; }
.ax-critical-path__grid small i { display: grid; width: 11px; height: 11px; flex: none; }
.ax-critical-path__grid small i > * { max-width: 100%; max-height: 100%; }
.ax-critical-path__plot { position: relative; flex: 1; min-width: 0; user-select: none; -webkit-user-select: none; }
.ax-critical-path__tick { position: absolute; top: 0; bottom: 0; border-left: 1px solid var(--x-border); font-style: normal; }
.ax-critical-path__tick span { position: absolute; bottom: calc(100% + 4px); left: 0; transform: translateX(-50%); font-size: 11px; line-height: 14px; color: var(--x-muted); white-space: nowrap; }
.ax-critical-path__lane { position: absolute; inset-inline: 0; height: ${LANE}px; border-bottom: 1px solid var(--x-border); }
.ax-critical-path__lane[data-on] { background: color-mix(in srgb, var(--x-blue) 8%, transparent); }
.ax-critical-path__end { position: absolute; z-index: 1; top: -4px; bottom: 0; border-left: 1.5px solid var(--x-ink); }
.ax-critical-path__end[data-was] { border-left: 1.5px dashed var(--x-faint); }
.ax-critical-path__plot > svg { position: absolute; inset: 0; overflow: visible; }
.ax-critical-path__plot > svg path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; transition: stroke .3s; }
.ax-critical-path__plot > svg path[data-hot] { stroke: var(--x-blue); }
.ax-critical-path button[data-span] { --tint: var(--x-faint); position: absolute; left: 0; top: 0; height: ${BAR}px; border-radius: 6px; font-size: 12px; font-weight: 500; text-align: start; cursor: grab; touch-action: pan-y; animation: ax-critical-path-in .5s calc(var(--i) * 35ms) var(--x-ease) backwards; }
.ax-critical-path button[data-kind="llm"] { --tint: var(--x-purple); }
.ax-critical-path button[data-kind="tool"] { --tint: var(--aui-teal, #14a3a3); }
.ax-critical-path button[data-kind="failed"] { --tint: var(--x-red); }
.ax-critical-path button > span { display: flex; align-items: center; gap: 6px; height: 100%; padding: 0 7px; overflow: hidden; border-radius: 6px; background: color-mix(in srgb, var(--tint) 13%, var(--x-surface)); color: color-mix(in srgb, var(--tint) 30%, var(--x-muted)); transition: background-color .3s, color .3s, box-shadow .3s; pointer-events: none; }
.ax-critical-path button > span:empty { padding: 0; }
.ax-critical-path button[data-hot] > span { background: color-mix(in srgb, var(--tint) 34%, var(--x-surface)); color: color-mix(in srgb, var(--tint) 35%, var(--x-ink)); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--tint) 75%, transparent); transition-delay: calc(var(--hop) * 60ms); }
.ax-critical-path button:is(:hover, [aria-expanded="true"]) > span { box-shadow: inset 0 0 0 1.5px var(--tint); transition-delay: 0s; }
.ax-critical-path button[data-held] { z-index: 2; cursor: grabbing; }
.ax-critical-path button[data-held] > span { box-shadow: inset 0 0 0 1.5px var(--tint), var(--x-pop); }
.ax-critical-path button > span > .ax-cut { flex: 1; }
.ax-critical-path button > span > .ax-num { font-size: 11px; font-weight: 400; }
.ax-critical-path button i { display: grid; place-items: center; width: 13px; height: 13px; flex: none; }
.ax-critical-path button i > * { max-width: 100%; max-height: 100%; }
.ax-critical-path button em { position: absolute; top: 0; bottom: 0; right: -4px; width: 9px; cursor: ew-resize; touch-action: none; }
.ax-critical-path button em::after { content: ""; position: absolute; left: 1px; top: 7px; bottom: 7px; width: 2.5px; border-radius: 3px; background: var(--tint); opacity: 0; transition: opacity .15s; }
.ax-critical-path button:is(:hover, :focus-visible, [data-held]) em::after { opacity: 1; }
.ax-critical-path__hint { padding: 0 14px 11px; font-size: 12px; transition: opacity .3s; }
.ax-critical-path__hint[data-gone] { opacity: 0; }
.ax-critical-path__none { padding: 14px; }
.ax-critical-path__card { display: grid; gap: 7px; }
.ax-critical-path__card p { display: flex; align-items: center; gap: 6px; }
.ax-critical-path__card b { flex: 1; font-weight: 600; }
.ax-critical-path__card dl { font-size: 12px; }
.ax-critical-path__card dl div { display: flex; justify-content: space-between; gap: 12px; line-height: 21px; }
.ax-critical-path__card dt { color: var(--x-muted); }
@keyframes ax-critical-path-in { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(-6px -6px); } }
@container (max-width: 519px) { .ax-critical-path__grid > ul { width: 28px; } .ax-critical-path__grid li > span, .ax-critical-path__hint { display: none; } }
@media (pointer: coarse) { .ax-critical-path button em { right: -12px; width: 26px; top: -6px; bottom: -6px; } .ax-critical-path__head .ax-btn { height: 40px; } }
`;
