"use client";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Styles, cx, useWidth } from "../lib/core";
import { roveKeys } from "../lib/agent";

export type PlanStep = {
  id: string;
  title: string;
  /** How long it was planned to take, in ms */
  plan: number;
  /** Ids of the steps that have to finish first – list a step after them */
  deps?: string[];
  /** When it really started, in ms from the start of the run */
  start?: number;
  /** When it finished – leave it out while it runs */
  end?: number;
  icon?: ReactNode;
};
export type PlanVsActualProps = {
  steps: PlanStep[];
  /** Where the run is, in ms from its start */
  now: number;
  /** What the run is for */
  task?: string;
  /** Formats the axis, the bars' numbers and the finish lines */
  formatTime?: (ms: number) => string;
  title?: string;
  className?: string;
};

const clock = (ms: number) => { const s = Math.round(Math.max(0, ms) / 1000), h = Math.floor(s / 3600); return `${h ? `${h}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const safe = (n: number | undefined) => (n !== undefined && Number.isFinite(n) ? Math.max(0, n) : undefined);
const TICKS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 28800, 86400].map((s) => s * 1000);
const ROW = 38;

export function PlanVsActual({ steps, now: given, task, formatTime, title = "Plan vs actual", className }: PlanVsActualProps) {
  const root = useRef<HTMLUListElement>(null);
  const chart = useRef<HTMLDivElement>(null);
  const width = useWidth(chart, 480);
  const [near, setNear] = useState<string | null>(null);
  const [stop, setStop] = useState(0);
  const now = safe(given) ?? 0, format = formatTime ?? clock;
  const gap = (ms: number) => (formatTime ? formatTime(ms) : Math.round(ms / 1000) < 60 ? `${Math.round(ms / 1000)}s` : clock(ms));

  // The plan follows from the deps; what is still to come follows from what really happened
  type Row = PlanStep & { p0: number; p1: number; x0: number; x1: number; from: string[]; state: "done" | "running" | "waiting"; over: number };
  const rows: Row[] = [];
  steps.forEach((s) => {
    if (rows.some((r) => r.id === s.id)) return;
    const before = [...new Set(s.deps ?? [])].flatMap((id) => rows.find((r) => r.id === id) ?? []), plan = safe(s.plan) ?? 0, start = safe(s.start), end = safe(s.end);
    const p0 = Math.max(0, ...before.map((r) => r.p1)), x0 = start ?? Math.max(now, ...before.map((r) => r.x1)), state = start === undefined ? "waiting" : end === undefined ? "running" : "done";
    const x1 = state === "done" ? Math.max(x0, end!) : state === "running" ? Math.max(now, x0 + plan, x0) : x0 + plan;
    rows.push({ ...s, plan, p0, p1: p0 + plan, x0, x1, from: before.map((r) => r.id), state, over: (state === "running" ? Math.max(0, now - x0) : x1 - x0) - plan });
  });
  const planned = Math.max(0, ...rows.map((r) => r.p1)), expected = Math.max(0, ...rows.map((r) => r.x1)), late = expected - planned, finished = rows.length > 0 && rows.every((r) => r.state === "done");
  const most = Math.max(1000, planned, expected) * 1.1, tick = TICKS.find((t) => most / t <= 7) ?? Math.ceil(most / 7 / 86400000) * 86400000;
  const at = (ms: number) => `${(ms / most) * 100}%`, px = (ms: number) => (ms / most) * width;
  const focus = rows.find((r) => r.id === near), linked = focus ? rows.flatMap((r) => (r.id === focus.id ? r.from.map((id) => [id, r.id]) : r.from.includes(focus.id) ? [[focus.id, r.id]] : [])) : [];
  const verdict = Math.abs(late) < 500 ? "on time" : `${gap(Math.abs(late))} ${late > 0 ? "behind" : "ahead"}`;
  const read = (r: Row) => (r.state === "done" ? `took ${format(r.x1 - r.x0)} of ${format(r.plan)} planned${Math.abs(r.over) >= 500 ? `, ${gap(Math.abs(r.over))} ${r.over > 0 ? "late" : "early"}` : ""}` : r.state === "running" ? `running for ${format(Math.max(0, now - r.x0))} of ${format(r.plan)} planned${r.over >= 500 ? `, ${gap(r.over)} over` : ""}` : `expected to start at ${format(r.x0)}, planned for ${format(r.p0)}`);
  const names = (ids: string[]) => ids.map((id) => rows.find((r) => r.id === id)?.title).join(", ");

  return (
    <section className={cx("ax ax-card ax-plan-vs-actual", className)} aria-label={title}>
      <Styles id="plan-vs-actual" css={css} />
      <header className="ax-plan-vs-actual__head"><h3>{title}</h3>{task && <span className="ax-plan-vs-actual__task ax-cut" title={task}>{task}</span>}
        {rows.length > 0 && <span className="ax-plan-vs-actual__verdict"><span>{finished ? "Finished" : "Finish"} <b className="ax-num">{format(expected)}</b></span><span data-late={late >= 500 || undefined} data-early={late <= -500 || undefined}>{verdict}</span></span>}</header>
      {!rows.length ? <p className="ax-plan-vs-actual__empty">No steps planned yet</p> : (
        <div className="ax-plan-vs-actual__body" style={{ "--rows": rows.length } as CSSProperties} data-near={!!focus || undefined}>
          <ul ref={root} className="ax-plan-vs-actual__names" aria-label="Steps" onKeyDown={roveKeys(root, "y")}>
            {rows.map((r, i) => {
              const after = rows.filter((o) => o.from.includes(r.id)).map((o) => o.id), linkedRow = !focus || r === focus || linked.some((l) => l.includes(r.id));
              return <li key={r.id} data-off={!linkedRow || undefined} data-state={r.state} onPointerEnter={() => setNear(r.id)} onPointerLeave={() => setNear(null)}>
                <span data-rove="" tabIndex={i === Math.min(stop, rows.length - 1) ? 0 : -1} role="group" aria-label={`${r.title}, ${read(r)}${r.from.length ? `. Waits for ${names(r.from)}` : ""}${after.length ? `. ${names(after)} ${after.length === 1 ? "waits" : "wait"} for it` : ""}`} onFocus={() => { setStop(i); setNear(r.id); }} onBlur={() => setNear(null)}>{r.icon && <span className="ax-plan-vs-actual__icon">{r.icon}</span>}<span className="ax-cut" title={r.title}>{r.title}</span></span></li>;
            })}
          </ul>
          <div ref={chart} className="ax-plan-vs-actual__chart" aria-hidden="true">
            {Array.from({ length: Math.floor(most / tick) + 1 }, (_, i) => <span key={i} className="ax-plan-vs-actual__tick" data-odd={i % 2 || undefined} style={{ left: at(i * tick) }}><i className="ax-num">{format(i * tick)}</i></span>)}
            {Math.abs(late) >= 500 && <span className="ax-plan-vs-actual__gap" data-early={late < 0 || undefined} style={{ left: at(Math.min(planned, expected)), width: at(Math.abs(late)) }} />}
            <span className="ax-plan-vs-actual__finish" data-plan="" style={{ left: at(planned) }} /><span className="ax-plan-vs-actual__finish" data-late={late >= 500 || undefined} style={{ left: at(expected) }} />
            {!finished && now <= most && <span className="ax-plan-vs-actual__now" style={{ left: at(now) }} />}
            {rows.map((r, i) => {
              const until = r.state === "running" ? Math.max(now, r.x0) : r.x1, inPlan = Math.min(until - r.x0, r.plan), extra = Math.max(0, until - r.x0 - r.plan), off = focus && r !== focus && !linked.some((l) => l.includes(r.id)), end = Math.max(until, r.p1, r.state === "running" ? r.x0 + r.plan : 0), flip = px(end) > width - 66;
              return (
                <div key={r.id} className="ax-plan-vs-actual__lane" data-state={r.state} data-off={off || undefined} style={{ top: i * ROW }} onPointerEnter={() => setNear(r.id)} onPointerLeave={() => setNear(null)}>
                  <span className="ax-plan-vs-actual__ghost" style={{ left: at(r.p0), width: at(r.plan) }} />
                  {r.state === "running" && r.x1 > until && <span className="ax-plan-vs-actual__next" style={{ left: at(until), width: at(r.x1 - until) }} />}
                  {r.state === "waiting" ? <span className="ax-plan-vs-actual__next" style={{ left: at(r.x0), width: at(r.plan) }} /> : <span className="ax-plan-vs-actual__real" data-over={extra > 0 || undefined} style={{ left: at(r.x0), width: at(until - r.x0) }}><i style={{ flexGrow: Math.max(inPlan, 0.001) }} />{extra > 0 && <i className="ax-plan-vs-actual__extra" style={{ flexGrow: extra }} />}</span>}
                  <span className="ax-plan-vs-actual__num ax-num" data-flip={flip || undefined} data-late={r.state !== "waiting" && r.over >= 500 || undefined} data-early={r.state === "done" && r.over <= -500 || undefined} style={flip ? { right: `calc(100% - ${at(Math.min(r.p0, r.x0))})` } : { left: at(end) }}>{r.state === "waiting" ? format(r.plan) : Math.abs(r.over) >= 500 && (r.state === "done" || r.over > 0) ? `${r.over > 0 ? "+" : "−"}${gap(Math.abs(r.over))}` : format(until - r.x0)}</span>
                </div>
              );
            })}
            {linked.length > 0 && <svg className="ax-plan-vs-actual__links" width={width} height={rows.length * ROW}>{linked.map(([a, b]) => { const i = rows.findIndex((r) => r.id === a), j = rows.findIndex((r) => r.id === b), x1 = px(rows[i].x1), x2 = px(rows[j].x0), y1 = i * ROW + ROW / 2, y2 = j * ROW + ROW / 2; return <g key={`${a}>${b}`}><path pathLength={1} d={`M${x1} ${y1}C${x1 + 16} ${y1} ${x2 - 16} ${y2} ${x2} ${y2}`} /><circle cx={x1} cy={y1} r={2.5} /><circle cx={x2} cy={y2} r={2.5} /></g>; })}</svg>}
          </div>
        </div>)}
      {rows.length > 0 && <footer className="ax-plan-vs-actual__key" aria-hidden="true"><span><i data-k="plan" />Plan</span><span><i data-k="real" />Actual</span><span><i data-k="over" />Over plan</span><span><i data-k="next" />Expected</span></footer>}
    </section>
  );
}

const css = /* css */ `
.ax-plan-vs-actual { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-plan-vs-actual__head { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 8px 14px; border-bottom: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); } .ax-plan-vs-actual__head h3 { flex: none; font-size: 13px; font-weight: 600; color: var(--x-ink); } .ax-plan-vs-actual__verdict { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0 10px; margin-left: auto; flex: none; } .ax-plan-vs-actual__verdict b { font-weight: 500; color: var(--x-ink); } .ax-plan-vs-actual__empty { padding: 32px; text-align: center; color: var(--x-muted); }
.ax-plan-vs-actual [data-late] { color: var(--x-amber); } .ax-plan-vs-actual [data-early] { color: var(--x-green); }
.ax-plan-vs-actual__body { display: grid; grid-template-columns: 168px minmax(0, 1fr); padding: 8px 14px 0 8px; } .ax-plan-vs-actual__names { list-style: none; min-width: 0; } .ax-plan-vs-actual__names li { height: ${ROW}px; display: flex; align-items: center; padding-right: 8px; transition: opacity .2s; } .ax-plan-vs-actual__names li > span { display: flex; align-items: center; gap: 8px; width: 100%; height: 28px; padding: 0 6px; border-radius: 6px; font-size: 13px; } .ax-plan-vs-actual__names [data-state="waiting"] { color: var(--x-muted); } .ax-plan-vs-actual__icon { display: grid; width: 16px; height: 16px; flex: none; color: var(--x-muted); } .ax-plan-vs-actual__icon > * { width: 100%; height: 100%; }
.ax-plan-vs-actual__names [data-off], .ax-plan-vs-actual__lane[data-off] { opacity: .35; }
.ax-plan-vs-actual__chart { position: relative; height: calc(var(--rows) * ${ROW}px + 26px); overflow: hidden; } .ax-plan-vs-actual__tick { position: absolute; top: 0; bottom: 22px; width: 1px; background: var(--x-border); opacity: .7; transition: left .5s var(--x-ease); } .ax-plan-vs-actual__tick i { position: absolute; top: 100%; left: 0; font-style: normal; font-size: 11px; line-height: 22px; color: var(--x-faint); transform: translateX(-50%); } .ax-plan-vs-actual__tick:first-child i { transform: none; }
.ax-plan-vs-actual__gap { position: absolute; top: 0; bottom: 22px; background: color-mix(in srgb, var(--x-amber) 9%, transparent); transition: left .5s var(--x-ease), width .5s var(--x-ease); } .ax-plan-vs-actual__gap[data-early] { background: color-mix(in srgb, var(--x-green) 9%, transparent); } .ax-plan-vs-actual__finish { position: absolute; top: 0; bottom: 22px; width: 0; border-left: 1.5px solid var(--x-ink); transition: left .5s var(--x-ease); } .ax-plan-vs-actual__finish[data-late] { border-color: var(--x-amber); } .ax-plan-vs-actual__finish[data-plan] { border-left: 1px dashed var(--x-faint); } .ax-plan-vs-actual__now { position: absolute; top: 0; bottom: 22px; width: 1px; background: var(--x-blue); opacity: .45; transition: left .5s linear; }
.ax-plan-vs-actual__lane { position: absolute; left: 0; right: 0; height: ${ROW}px; transition: opacity .2s; } .ax-plan-vs-actual__lane > * { position: absolute; transition: left .5s var(--x-ease), width .5s var(--x-ease); } .ax-plan-vs-actual__ghost { top: 8px; height: 22px; border-radius: 6px; border: 1px dashed var(--x-border2); } .ax-plan-vs-actual__next { top: 12px; height: 14px; border-radius: 4px; background: color-mix(in srgb, var(--x-ink) 9%, transparent); }
.ax-plan-vs-actual__real { top: 12px; height: 14px; display: flex; min-width: 4px; border-radius: 4px; overflow: hidden; } .ax-plan-vs-actual__real > i { flex: 1 1 0; background: color-mix(in srgb, var(--x-ink) 62%, var(--x-surface)); transition: flex-grow .5s var(--x-ease); } [data-state="running"] > .ax-plan-vs-actual__real > i { background: var(--x-blue); } .ax-plan-vs-actual__real > .ax-plan-vs-actual__extra, [data-state="running"] > .ax-plan-vs-actual__real > .ax-plan-vs-actual__extra { background: var(--x-amber); }
[data-state="running"] > .ax-plan-vs-actual__real { overflow: visible; box-shadow: 6px 0 10px -4px var(--x-blue); } [data-state="running"] > .ax-plan-vs-actual__real[data-over] { box-shadow: 6px 0 10px -4px var(--x-amber); } [data-state="running"] > .ax-plan-vs-actual__real > i:first-child { border-radius: 4px 0 0 4px; } [data-state="running"] > .ax-plan-vs-actual__real > i:last-child { border-top-right-radius: 4px; border-bottom-right-radius: 4px; } [data-state="running"] > .ax-plan-vs-actual__real::after { content: ""; position: absolute; inset: 0; border-radius: 4px; background: linear-gradient(90deg, transparent, rgba(255,255,255,.4), transparent) 0 0 / 50% 100% no-repeat; animation: ax-plan-vs-actual-sheen 2s ease-in-out infinite; } @keyframes ax-plan-vs-actual-sheen { from { background-position: -120% 0; } to { background-position: 220% 0; } }
.ax-plan-vs-actual__num { top: 10px; padding: 0 7px; font-size: 12px; line-height: 18px; color: var(--x-muted); white-space: nowrap; }
.ax-plan-vs-actual__links { position: absolute; left: 0; top: 0; pointer-events: none; } .ax-plan-vs-actual__links path { fill: none; stroke: var(--x-ink); stroke-width: 1.25; stroke-dasharray: 1; animation: ax-plan-vs-actual-draw .3s var(--x-ease); } .ax-plan-vs-actual__links circle { fill: var(--x-surface); stroke: var(--x-ink); stroke-width: 1.25; } @keyframes ax-plan-vs-actual-draw { from { stroke-dashoffset: 1; } }
.ax-plan-vs-actual__key { display: flex; gap: 16px; padding: 8px 14px 12px; font-size: 12px; color: var(--x-muted); } .ax-plan-vs-actual__key span { display: flex; align-items: center; gap: 6px; } .ax-plan-vs-actual__key i { width: 14px; height: 8px; border-radius: 2px; } .ax-plan-vs-actual__key [data-k="plan"] { border: 1px dashed var(--x-faint); } .ax-plan-vs-actual__key [data-k="real"] { background: color-mix(in srgb, var(--x-ink) 62%, var(--x-surface)); } .ax-plan-vs-actual__key [data-k="over"] { background: var(--x-amber); } .ax-plan-vs-actual__key [data-k="next"] { background: color-mix(in srgb, var(--x-ink) 12%, transparent); }
@container (max-width: 559.9px) { .ax-plan-vs-actual__body { grid-template-columns: 104px minmax(0, 1fr); } .ax-plan-vs-actual__task, .ax-plan-vs-actual__icon, .ax-plan-vs-actual__key, .ax-plan-vs-actual__tick[data-odd] i { display: none; } .ax-plan-vs-actual__names li > span { font-size: 12px; } }
`;
