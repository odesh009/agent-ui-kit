"use client";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { AgentStyles, PixelMark, Tag, clamp, formatDuration, toneColor, type Tone } from "../lib/agent";
import { AxButton, Icon, Styles, cx, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type PhaseKind = "trigger" | "lookup" | "agent" | "approval" | "action" | "wait" | "record";
export type WorkflowPhase = {
  id: string;
  kind: PhaseKind;
  title: string;
  /** Epoch ms or a Date */
  start: number | Date;
  /** Left out while it runs */
  end?: number | Date;
  status?: "running" | "waiting" | "done" | "failed";
  note?: string;
};
export type WorkflowRun = {
  id: string;
  label: string;
  subject?: string;
  phases: WorkflowPhase[];
  /** Hasn't started yet: drawn faded at its planned time */
  scheduled?: boolean;
  /** When it's planned to be finished; its track runs on to it past now */
  until?: number | Date;
};
export type WorkflowRunTimelineProps = {
  /** One row each */
  runs: WorkflowRun[];
  /** Where the axis starts and ends */
  from: number | Date;
  to: number | Date;
  /** A clock you control; the now line follows real time without it */
  now?: number;
  /** Your own names for the kinds */
  labels?: Partial<Record<PhaseKind, string>>;
  /** Shows buttons to move the range */
  onShift?: (dir: -1 | 1) => void;
  /** A run was picked */
  onOpen?: (id: string) => void;
  className?: string;
};

const KINDS: Record<PhaseKind, [string, Tone]> = { trigger: ["Trigger", "gray"], lookup: ["Lookup", "teal"], agent: ["Agent", "purple"], approval: ["Approval", "amber"], action: ["Action", "blue"], wait: ["Wait", "gray"], record: ["Record", "green"] };
const HOUR = 36e5, SECOND = 1000, STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400].map((s) => s * SECOND);
const ms = (d: number | Date) => Number(d);
type Row = { run: WorkflowRun; phases: (Omit<WorkflowPhase, "start" | "end"> & { start: number; end: number; open: boolean })[]; start: number; end: number; tail: number; state: "Scheduled" | "Needs you" | "Failed" | "Running" | "Done" };
const TONE: Record<Row["state"], Tone> = { Scheduled: "gray", "Needs you": "amber", Failed: "red", Running: "pink", Done: "green" };

export function WorkflowRunTimeline({ runs, from: fromProp, to: toProp, now: nowProp, labels, onShift, onOpen, className }: WorkflowRunTimelineProps) {
  const uid = useId(), box = useRef<HTMLDivElement>(null);
  const width = Math.max(620, useWidth(box, 860)) - 24;
  const from = ms(fromProp), to = Math.max(from + 1, ms(toProp)), span = to - from, live = span < 24 * HOUR;
  const [clock, setClock] = useState<number | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  // Times are written in the viewer's zone, which a server doesn't know: the axis fills in once mounted
  useEffect(() => {
    setClock(Date.now());
    if (nowProp !== undefined) return;
    const timer = setInterval(() => setClock(Date.now()), span < HOUR ? 250 : 5000);
    return () => clearInterval(timer);
  }, [nowProp, span]);
  const now = nowProp ?? clock ?? from;

  const rows = useMemo(() => runs.filter((r, i) => runs.findIndex((o) => o.id === r.id) === i).flatMap((run): Row[] => {
    const phases = run.phases.filter((p) => Number.isFinite(ms(p.start))).map((p) => { const start = ms(p.start), open = p.end === undefined && !run.scheduled, end = p.end !== undefined ? ms(p.end) : Math.max(start, run.scheduled ? start + span / 60 : now); return { ...p, start, end: Math.max(start, Number.isFinite(end) ? end : start), open }; }).sort((a, b) => a.start - b.start);
    if (!phases.length) return [];
    const start = phases[0].start, end = Math.max(...phases.map((p) => p.end)), tail = Math.max(end, run.until !== undefined && Number.isFinite(ms(run.until)) ? ms(run.until) : end), last = phases.at(-1)!;
    const state = run.scheduled ? "Scheduled" : phases.some((p) => p.status === "waiting") ? "Needs you" : last.status === "failed" ? "Failed" : last.open ? "Running" : "Done";
    return tail < from || start > to ? [] : [{ run, phases, start, end, tail, state }];
  }), [runs, from, to, now, span]);

  const x = (t: number) => ((t - from) / span) * width, near = (t: number) => clamp(x(t), -20, width + 20);
  const format = (t: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { hourCycle: "h23", ...o }).format(t);
  const time = (t: number) => format(t, { hour: "2-digit", minute: "2-digit", ...(span < HOUR / 6 ? { second: "2-digit" } : {}) });
  const step = STEPS.find((s) => (s / span) * width >= (s < 60 * SECOND ? 66 : 48) && (live || s >= HOUR)) ?? 24 * HOUR * Math.ceil((span / width) * 48 / (24 * HOUR));
  const { ticks, dates } = useMemo(() => {
    if (clock === null) return { ticks: [], dates: [] };
    const midnight = new Date(from); midnight.setHours(0, 0, 0, 0);
    const ticks: number[] = [], dates: number[] = [];
    // Day by day in local time, so clock changes don't shift the hours after them
    for (let d = midnight, i = 0; d.getTime() <= to && i < 400; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), i++) {
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      dates.push(d.getTime());
      for (let t = Math.max(d.getTime(), d.getTime() + Math.floor((from - d.getTime()) / step) * step); t < Math.min(next, to + 1) && ticks.length < 200; t += step) if (t >= from) ticks.push(t);
    }
    return { ticks, dates };
  }, [clock === null, from, to, step]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = (k: PhaseKind) => labels?.[k] ?? KINDS[k][0];
  const used = (Object.keys(KINDS) as PhaseKind[]).filter((k) => rows.some((r) => r.phases.some((p) => p.kind === k)));
  const focus = rows.find((r) => r.run.id === lit), waiting = rows.filter((r) => r.state === "Needs you").length;
  const range = clock === null ? "" : live ? `${format(from, { month: "short", day: "numeric" })}, ${time(from)} – ${time(to)}` : `${format(from, { month: "short", day: "numeric" })} – ${format(to - 1, { month: "short", day: "numeric" })}`;
  const when = (t: number) => (clock === null ? "" : `${live ? "" : `${format(t, { month: "short", day: "numeric" })}, `}${time(t)}`);

  return (
    <section className={cx("ax ax-card ax-workflow-run-timeline", className)} aria-label="Workflow runs">
      <Styles id="workflow-run-timeline" css={css} /><AgentStyles />
      <div ref={box} className="ax-workflow-run-timeline__scroll" tabIndex={-1}>
        <div style={{ width: width + 24 }}>
          <div className="ax-num ax-workflow-run-timeline__axis" data-live={live || undefined} aria-hidden="true">
            {!live && dates.map((d) => { const a = Math.max(0, x(d)), b = Math.min(width, x(d + 24 * HOUR)); return b - a > 36 && <span key={d} className="ax-workflow-run-timeline__day" style={{ left: a, width: b - a }}>{format(d, b - a > 90 ? { weekday: "short", month: "short", day: "numeric" } : { day: "numeric" })}</span>; })}
            {ticks.filter((t) => x(t) > 14 && x(t) < width - 14).map((t) => <span key={t} className="ax-workflow-run-timeline__tick" style={{ left: x(t) }}>{step < 60 * SECOND ? format(t, { minute: "2-digit", second: "2-digit" }) : format(t, { hour: "2-digit", minute: "2-digit" })}</span>)}
            {focus && <span className="ax-workflow-run-timeline__span" style={{ left: near(focus.start), width: near(focus.tail) - near(focus.start) }} />}
          </div>
          <div className="ax-workflow-run-timeline__chart">
            <div className="ax-workflow-run-timeline__grid" aria-hidden="true">{(live ? ticks : dates).map((t) => x(t) > 0 && <i key={t} data-dash={live || undefined} style={{ left: x(t) }} />)}
              {focus && <span style={{ left: near(focus.start), width: near(focus.tail) - near(focus.start) }} />}
              {clock !== null && now >= from && now <= to && <b style={{ left: x(now) }} />}</div>
            {!rows.length && <p className="ax-muted">No runs in this range.</p>}
            <ul aria-label="Runs">
              {rows.map((r) => {
                const { run, state } = r, a = Math.max(0, x(r.start)), b = Math.min(width, x(r.tail)), busy = state === "Running" || state === "Needs you", id = `${uid}-${run.id}`, current = r.phases.findLast((p) => p.open);
                return (
                  <li key={run.id} data-dim={(lit && lit !== run.id) || undefined} data-scheduled={run.scheduled || undefined}>
                    <button type="button" aria-describedby={lit === run.id ? id : undefined} aria-label={`${run.label}${run.subject ? `, ${run.subject}` : ""} - ${state}, ${when(r.start)} to ${busy ? "now" : when(r.end)}`}
                      onPointerEnter={() => setLit(run.id)} onPointerLeave={() => setLit(null)} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setLit(run.id); }} onBlur={() => setLit(null)} onClick={() => onOpen?.(run.id)}>
                      <span className="ax-workflow-run-timeline__label" style={{ left: Math.min(a, width - 220), maxWidth: 420 }}>{current?.kind === "agent" && <PixelMark id={run.id} color="purple" size={13} active />}<b className="ax-cut">{run.label}</b>{run.subject && <span className="ax-muted ax-cut">{run.subject}</span>}{state !== "Done" && state !== "Running" && <Tag tone={TONE[state]}>{state}</Tag>}</span>
                      <span className="ax-workflow-run-timeline__track" style={{ left: a, width: Math.max(8, b - a) }}>{busy && <i style={{ width: Math.max(0, Math.min(b, x(now)) - a) }} />}</span>
                      {r.phases.map((p) => {
                        const left = Math.max(0, x(p.start)), wide = Math.max(5, Math.min(width, x(p.end)) - left), bad = p.status === "failed", waits = p.status === "waiting";
                        return x(p.end) >= 0 && x(p.start) <= width && <span key={p.id} className="ax-workflow-run-timeline__phase" data-open={p.open || undefined} data-wait={waits || undefined} style={{ left, width: wide, "--c": bad ? "var(--x-red)" : p.open && !waits ? "var(--pink)" : `var(--ui-wrtc-${p.kind}, ${toneColor(KINDS[p.kind][1])})` } as CSSProperties}><i />{p.open && x(p.end) <= width && <u />}{bad && <Icon name="alert" size={12} />}{wide > 54 && <em className="ax-cut">{p.title}</em>}</span>;
                      })}
                    </button>
                    <span className="ax-workflow-run-timeline__anchor" style={{ left: clamp((a + b) / 2, 20, width - 20) }}><Popover open={lit === run.id} onClose={() => setLit(null)} focusOnOpen={false} align="center" role="tooltip" id={id} width={300} className="ax-workflow-run-timeline__pop">
                      <div className="ax-num ax-workflow-run-timeline__card"><div><b className="ax-cut">{run.label}</b><Tag tone={TONE[state]}>{state}</Tag></div>{run.subject && <p className="ax-muted">{run.subject}</p>}
                        <ol>{r.phases.map((p) => <li key={p.id}><i style={{ background: p.status === "failed" ? "var(--x-red)" : toneColor(KINDS[p.kind][1]) }} /><span><span>{p.title}</span>{p.note && <small className="ax-muted">{p.note}</small>}</span><span className="ax-muted">{run.scheduled ? when(p.start) : p.status === "waiting" ? `Waiting ${formatDuration(p.end - p.start)}` : p.status === "failed" ? "Failed" : `${formatDuration(p.end - p.start)}${p.open ? " so far" : ""}`}</span></li>)}</ol>
                        {run.until !== undefined && r.tail > r.end && <p className="ax-muted">Planned until {when(r.tail)}</p>}</div>
                    </Popover></span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
      <footer>
        <ul aria-label="Phases">{used.map((k) => <li key={k}><i style={{ background: `var(--ui-wrtc-${k}, ${toneColor(KINDS[k][1])})` }} />{name(k)}</li>)}</ul>
        <span className="ax-num">{waiting > 0 && <Tag tone="amber">{waiting} waiting on you</Tag>}{onShift && <AxButton square aria-label="Earlier" onClick={() => onShift(-1)}><Icon name="left" size={14} /></AxButton>}<span className="ax-muted">{range}</span>{onShift && <AxButton square aria-label="Later" onClick={() => onShift(1)}><Icon name="right" size={14} /></AxButton>}</span>
      </footer>
    </section>
  );
}

const css = /* css */ `
.ax-workflow-run-timeline { width: 100%; container-type: inline-size; overflow: hidden; --pink: var(--ui-wrtc-now, var(--aui-pink, #e0559b)); }
.ax-workflow-run-timeline__scroll { max-height: var(--ui-wrtc-max-height, 560px); overflow: auto; outline: 0; direction: ltr; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-workflow-run-timeline__scroll > div { padding: 0 12px; }
.ax-workflow-run-timeline__axis { position: sticky; z-index: 2; top: 0; height: 46px; background: var(--x-surface); box-shadow: 0 1px var(--x-border); font-size: 11px; line-height: 16px; } .ax-workflow-run-timeline__axis[data-live] { height: 28px; } .ax-workflow-run-timeline__axis > span { position: absolute; white-space: nowrap; } .ax-workflow-run-timeline__day { top: 7px; padding-left: 6px; font-weight: 500; overflow: hidden; } .ax-workflow-run-timeline__tick { bottom: 5px; transform: translateX(-50%); color: var(--x-faint); } .ax-workflow-run-timeline__span { bottom: 0; height: 3px; border-radius: 2px; background: var(--x-ink); opacity: .55; }
.ax-workflow-run-timeline__chart { position: relative; padding: 8px 0 14px; } .ax-workflow-run-timeline__chart > p { padding: 26px; margin: 0; text-align: center; } .ax-workflow-run-timeline__grid > * { position: absolute; top: 0; bottom: 0; } .ax-workflow-run-timeline__grid i { border-left: 1px solid var(--x-border); } .ax-workflow-run-timeline__grid i[data-dash] { border-left-style: dashed; } .ax-workflow-run-timeline__grid span { background: color-mix(in srgb, var(--x-ink) 4%, transparent); } .ax-workflow-run-timeline__grid b { z-index: 1; width: 1.5px; margin-left: -.75px; background: var(--pink); }
.ax-workflow-run-timeline__chart > ul > li { position: relative; transition: opacity .2s; } .ax-workflow-run-timeline__chart > ul > li[data-dim] { opacity: .35; } .ax-workflow-run-timeline li[data-scheduled] button > * { opacity: .55; }
.ax-workflow-run-timeline__chart button { position: relative; display: block; width: 100%; height: 66px; border-radius: 8px; outline-offset: -2px; }
.ax-workflow-run-timeline__label { position: absolute; top: 6px; display: flex; align-items: center; gap: 7px; padding-right: 5px; border-radius: 5px; font-size: 12px; line-height: 18px; background: color-mix(in srgb, var(--x-surface) 80%, transparent); } .ax-workflow-run-timeline__label b { font-weight: 500; flex-shrink: 0; max-width: 180px; } .ax-workflow-run-timeline__label .ax-tag { flex: none; height: 17px; padding: 0 5px; font-size: 11px; line-height: 17px; }
.ax-workflow-run-timeline__track { position: absolute; top: 28px; height: 14px; border-radius: 7px; background: var(--x-subtle); box-shadow: inset 0 0 0 1px var(--x-border); overflow: hidden; } .ax-workflow-run-timeline__track i { position: relative; display: block; height: 100%; background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--pink) 16%, transparent) 0 3px, transparent 3px 7px); overflow: hidden; } .ax-workflow-run-timeline__track i::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 85%, transparent), transparent); animation: ax-workflow-run-timeline-sheen 2.8s ease-in-out infinite; }
.ax-workflow-run-timeline__phase { position: absolute; top: 32px; height: 6px; } .ax-workflow-run-timeline__phase > i { display: block; height: 100%; margin-right: 1.5px; border-radius: 3px; background: var(--c); } .ax-workflow-run-timeline__phase[data-wait] > i { background: repeating-linear-gradient(90deg, var(--c) 0 5px, transparent 5px 8px); } .ax-workflow-run-timeline__phase em { position: absolute; left: 1px; right: 4px; top: 13px; font-size: 11px; font-style: normal; line-height: 15px; color: var(--x-muted); } .ax-workflow-run-timeline__phase > svg { position: absolute; right: -4px; top: -3px; color: var(--x-danger); border-radius: 50%; background: var(--x-surface); }
.ax-workflow-run-timeline__phase u { position: absolute; right: -5px; top: -2px; width: 10px; height: 10px; border-radius: 50%; background: var(--x-surface); box-shadow: inset 0 0 0 2.5px var(--c); } .ax-workflow-run-timeline__phase u::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: var(--c); animation: ax-workflow-run-timeline-ping 2.2s ease-out infinite; } [data-wait] u::after { animation-duration: 1.1s; }
.ax-workflow-run-timeline__anchor { position: absolute; bottom: 16px; width: 0; height: 0; } .ax-workflow-run-timeline__pop { pointer-events: none; }
.ax-workflow-run-timeline__card { font-size: 12px; line-height: 17px; } .ax-workflow-run-timeline__card > div { display: flex; align-items: center; justify-content: space-between; gap: 8px; } .ax-workflow-run-timeline__card b { font-size: 13px; font-weight: 600; } .ax-workflow-run-timeline__card p { margin: 1px 0 0; } .ax-workflow-run-timeline__card ol { display: grid; gap: 5px; margin-top: 8px; } .ax-workflow-run-timeline__card li { display: grid; grid-template-columns: 8px minmax(0, 1fr) auto; gap: 8px; } .ax-workflow-run-timeline__card li > i { width: 8px; height: 8px; margin-top: 5px; border-radius: 3px; } .ax-workflow-run-timeline__card li > :last-child { white-space: nowrap; } .ax-workflow-run-timeline__card small { display: block; font-size: 11.5px; }
.ax-workflow-run-timeline footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 16px; min-height: 42px; padding: 6px 14px; border-top: 1px solid var(--x-border); font-size: 12px; } .ax-workflow-run-timeline footer ul { display: flex; flex-wrap: wrap; gap: 3px 13px; } .ax-workflow-run-timeline footer li { white-space: nowrap; } .ax-workflow-run-timeline footer i { display: inline-block; width: 8px; height: 8px; margin-right: 6px; border-radius: 3px; } .ax-workflow-run-timeline footer > span { display: flex; align-items: center; gap: 4px; min-height: 28px; white-space: nowrap; } .ax-workflow-run-timeline footer > span .ax-tag { margin-right: 6px; }
@keyframes ax-workflow-run-timeline-sheen { from { transform: translateX(-100%); } 70%, to { transform: translateX(100%); } }
@keyframes ax-workflow-run-timeline-ping { from { opacity: .45; transform: none; } 80%, to { opacity: 0; transform: scale(2.6); } }
@media (prefers-reduced-motion: reduce) { .ax-workflow-run-timeline :is(u, i)::after { display: none; } }
`;
