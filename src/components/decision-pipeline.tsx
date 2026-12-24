"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Fold, Icon, Live, Mark, Styles, cx, useOutside, useReducedMotion, type IconName } from "../lib/core";

export type PipeStep = {
  id: string;
  label: string;
  /** Picks the icon and the line under the name */
  kind: "extract" | "check" | "infer" | "route" | (string & {});
  /** What the call is asked */
  ask?: string;
};
export type PipeResult = {
  value: string;
  /** How sure the model is, 0–1 */
  score?: number;
  /** What travels on the line to the next step – the value by default */
  wire?: string;
  /** Names what the step could not find */
  missing?: string;
  /** What it asks back when something is missing */
  ask?: string;
  /** Milliseconds */
  ms: number;
  /** Dollars */
  cost: number;
};
export type PipeRun = {
  id: string;
  title: string;
  text?: string;
  source?: { name: string; logo?: ReactNode };
  /** Per step id; a step without a result was skipped */
  results: Record<string, PipeResult>;
  /** Where the run ends: an action with its logo, or a person */
  action: { label: string; status: string; via?: string; logo?: ReactNode; person?: boolean };
};
export type DecisionPipelineProps = {
  steps: PipeStep[];
  /** Played one after another */
  runs: PipeRun[];
  /** Reduced motion shows each run finished */
  autoPlay?: boolean;
  className?: string;
};

const KINDS: Record<string, [IconName, string]> = { extract: ["list", "Pulls out values"], check: ["shield", "Yes or no"], infer: ["bulb", "Reasons from context"], route: ["swap", "Picks one way"] };
const time = (ms: number) => (!Number.isFinite(ms) ? "–" : ms < 100 ? `${ms.toFixed(2)} ms` : ms < 1000 ? `${Math.round(ms)} ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${(ms / 60_000).toFixed(1)} min`);
const money = (n: number) => (!Number.isFinite(n) ? "–" : n && Math.abs(n) < 0.01 ? `$${n.toFixed(5)}` : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n));

export function DecisionPipeline({ steps, runs, autoPlay = true, className }: DecisionPipelineProps) {
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(!autoPlay);
  const [tray, setTray] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const still = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const uid = useId();
  useEffect(() => setPaused(!autoPlay), [autoPlay]);
  useOutside(tray !== null, root, () => setTray(null));

  const run = runs.length ? runs[index % runs.length] : undefined;
  const calls = steps.flatMap((s) => run?.results?.[s.id] ?? []);
  const end = steps.length + 1;
  const playing = !paused && !still && !!run;
  const at = playing ? step : end + 1;
  useEffect(() => {
    if (!playing || tray !== null) return;
    // Skipped steps take no time
    const skipped = step >= 1 && step <= steps.length && !run?.results?.[steps[step - 1].id];
    const timer = setTimeout(() => (step <= end ? setStep(step + 1) : (setIndex((i) => (i + 1) % runs.length), setStep(0))), step > end ? 2600 : skipped ? 120 : 1150);
    return () => clearTimeout(timer);
  }, [playing, step, end, tray, run, steps, runs.length]);

  const total = { ms: calls.reduce((sum, r) => sum + (r.ms || 0), 0), cost: calls.reduce((sum, r) => sum + (r.cost || 0), 0) };
  const sum = `${calls.length} call${calls.length === 1 ? "" : "s"} in ${time(total.ms)} for ${money(total.cost)}`;
  const done = at > end;
  useEffect(() => { if (done && run) setSaid(`${run.title}: ${run.action.label}, ${run.action.status} – ${sum}`); }, [done, run?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!run) return <div className={cx("ax ax-decision-pipeline", className)}><Styles id="decision-pipeline" css={css} /><p className="ax-decision-pipeline__empty">No runs yet.</p></div>;

  const state = (i: number) => (i <= steps.length && !run.results?.[steps[i - 1].id] && at >= i ? "skipped" : at > i ? "done" : at === i ? "working" : "waiting");
  // The value that reaches card i: from the last step before it that had one
  const wireInto = (i: number) => { for (let k = i - 1; k >= 1; k--) { const r = run.results?.[steps[k - 1].id]; if (r) return r.missing ? `no ${r.missing}` : r.wire ?? r.value; } return run.source?.name ?? "request"; };
  // Three a row, every second row runs back, so the line never has to jump
  const cell = (i: number) => { const row = Math.floor(i / 3); return { gridRow: row + 1, gridColumn: (row % 2 ? 2 - (i % 3) : i % 3) + 1 } as CSSProperties; };
  const from = (i: number) => (i === 0 ? undefined : i % 3 === 0 ? "top" : Math.floor(i / 3) % 2 ? "right" : "left");
  const wire = (i: number) => (
    <span className="ax-decision-pipeline__wire" data-from={from(i)} data-on={at >= i || undefined} data-live={(playing && at === i) || undefined} aria-hidden="true">
      <i />{at >= i && <span key={run.id} className="ax-cut" title={wireInto(i)}>{wireInto(i)}</span>}
    </span>
  );
  const go = (by: number) => { setTray(null); setIndex((i) => (i + by + runs.length) % runs.length); };

  return (
    <div ref={root} className={cx("ax ax-decision-pipeline", className)} onKeyDown={(e) => { if (e.key === "Escape" && tray !== null) { e.stopPropagation(); setTray(null); } }}>
      <Styles id="decision-pipeline" css={css} />
      <Live>{said}</Live>
      <ol className="ax-decision-pipeline__grid">
        <li className="ax-decision-pipeline__cell" style={cell(0)} data-top>
          <div className="ax-card ax-decision-pipeline__card" data-input data-state={at === 0 ? "working" : "done"}>
            <div className="ax-decision-pipeline__head">
              <Mark name={run.source?.name ?? run.title} size={18}>{run.source?.logo}</Mark><span className="ax-cut ax-muted">{run.source?.name ?? "Request"}</span>
              {!still && <AxButton square aria-label={paused ? "Play" : "Pause"} onClick={() => { setTray(null); setPaused(!paused); setStep(0); }}>{paused ? <Icon name="right" size={14} /> : <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12" /></svg>}</AxButton>}
            </div>
            <div key={run.id} className={cx(playing && "ax-decision-pipeline__in")}><p className="ax-cut ax-decision-pipeline__title" title={run.title}>{run.title}</p>{run.text && <p className="ax-cut ax-decision-pipeline__small" title={run.text}>{run.text}</p>}</div>
          </div>
          <Fold open={!playing && runs.length > 1} className="ax-decision-pipeline__tray">
            <div className="ax-decision-pipeline__pager"><AxButton square aria-label="Previous" onClick={() => go(-1)}><Icon name="left" size={14} /></AxButton><span className="ax-num">{(index % runs.length) + 1} of {runs.length}</span><AxButton square aria-label="Next" onClick={() => go(1)}><Icon name="right" size={14} /></AxButton></div>
          </Fold>
        </li>
        {steps.map((s, k) => {
          const i = k + 1, r = run.results?.[s.id], now = state(i), [icon, line] = KINDS[s.kind] ?? ["bolt", s.kind], shown = now === "done" && r;
          return (
            <li key={`${s.id}-${k}`} className="ax-decision-pipeline__cell" style={cell(i)} data-top={i < 3 || undefined}>
              {wire(i)}
              <button type="button" className="ax-card ax-decision-pipeline__card" data-state={now} data-from={from(i)} aria-expanded={tray === i} aria-controls={`${uid}${i}`} onClick={() => setTray(tray === i ? null : i)}>
                <span className="ax-decision-pipeline__head"><Icon name={icon} size={15} /><b className="ax-cut" title={s.label}>{s.label}</b><span className="ax-num ax-decision-pipeline__cost">{shown ? time(r.ms) : now === "skipped" ? "Skipped" : ""}</span><span className="ax-sr">{now}</span></span>
                <span className="ax-cut ax-decision-pipeline__small" title={s.ask ?? line}>{s.ask ?? line}</span>
                <span className="ax-decision-pipeline__value">{shown ? <span className="ax-decision-pipeline__in" data-missing={!!r.missing || undefined}><Icon name={r.missing ? "alert" : "check"} size={13} strokeWidth={2.2} /><code className="ax-cut">{r.missing ? `No ${r.missing}` : r.value}</code>{r.score !== undefined && <span className="ax-num ax-muted">{r.score.toFixed(2)}</span>}</span> : <span className="ax-muted">{now === "skipped" ? "Not needed" : now === "working" ? "Working…" : "–"}</span>}</span>
              </button>
              <Fold open={tray === i} id={`${uid}${i}`} className="ax-decision-pipeline__tray">
                <dl><dt>In</dt><dd>{wireInto(i)}</dd><dt>Out</dt><dd>{r ? (r.missing ? `Missing: ${r.missing}` : r.wire ?? r.value) : "Skipped"}</dd>{r?.ask && <><dt>Asks</dt><dd>{r.ask}</dd></>}{r && <><dt>Cost</dt><dd className="ax-num">{money(r.cost)} in {time(r.ms)}</dd></>}</dl>
              </Fold>
            </li>
          );
        })}
        <li className="ax-decision-pipeline__cell" style={cell(end)} data-top={end < 3 || undefined}>
          {wire(end)}
          <button type="button" className="ax-card ax-decision-pipeline__card" data-state={state(end)} data-from={from(end)} data-end={run.action.person ? "person" : "action"} aria-expanded={tray === end} aria-controls={`${uid}${end}`} onClick={() => setTray(tray === end ? null : end)}>
            <span className="ax-decision-pipeline__head">{run.action.person ? <Icon name="user" size={15} /> : <Mark name={run.action.via ?? run.action.label} size={18}>{run.action.logo}</Mark>}<span className="ax-cut ax-muted">{run.action.via ?? (run.action.person ? "Person" : "Action")}</span><span className="ax-sr">{state(end)}</span></span>
            <b className="ax-cut" title={run.action.label}>{run.action.label}</b>
            <span className="ax-decision-pipeline__value">{done ? <span className="ax-decision-pipeline__in"><Icon name={run.action.person ? "user" : "check"} size={13} strokeWidth={2.2} /><span className="ax-cut">{run.action.status}</span></span> : <span className="ax-muted">–</span>}</span>
          </button>
          <Fold open={tray === end} id={`${uid}${end}`} className="ax-decision-pipeline__tray">
            <dl><dt>In</dt><dd>{wireInto(end)}</dd><dt>Out</dt><dd>{run.action.label}</dd><dt>Status</dt><dd>{done ? run.action.status : "Not yet"}</dd></dl>
          </Fold>
        </li>
      </ol>
      <p className="ax-num ax-decision-pipeline__foot" data-on={done || undefined}>{sum}</p>
    </div>
  );
}

const css = /* css */ `
.ax-decision-pipeline { width: 100%; container-type: inline-size; }
.ax-decision-pipeline__empty { padding: 24px; text-align: center; color: var(--x-muted); }
.ax-decision-pipeline__grid { display: grid; grid-template-columns: minmax(0, 1fr); }
.ax-decision-pipeline__cell { position: relative; min-width: 0; display: flex; flex-direction: column; }
.ax-decision-pipeline__card { position: relative; z-index: 1; display: grid; align-content: start; gap: 2px; width: 100%; height: 88px; padding: 10px 12px; overflow: hidden; flex: none; transition: opacity .3s, box-shadow .2s; }
button.ax-decision-pipeline__card:hover, .ax-decision-pipeline__card[aria-expanded="true"] { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-decision-pipeline__card[data-state="waiting"] > * { opacity: .55; }
.ax-decision-pipeline__card[data-state="skipped"] > * { opacity: .5; }
.ax-decision-pipeline__card > * { min-width: 0; }
.ax-decision-pipeline__card::before { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--x-blue) 11%, transparent); opacity: 0; transition: opacity .4s; pointer-events: none; }
.ax-decision-pipeline__card[data-state="working"]::before { opacity: 1; animation: ax-decision-pipeline-fill 1s var(--x-ease); clip-path: inset(0); }
@keyframes ax-decision-pipeline-fill { from { clip-path: var(--clip, inset(0 100% 0 0)); } }
.ax-decision-pipeline__card[data-from="right"] { --clip: inset(0 0 0 100%); } .ax-decision-pipeline__card[data-from="top"] { --clip: inset(0 0 100% 0); }
.ax-decision-pipeline__head { display: flex; align-items: center; gap: 7px; height: 22px; font-size: 12px; min-width: 0; }
.ax-decision-pipeline__head > svg { flex: none; color: var(--x-muted); }
.ax-decision-pipeline__card b, .ax-decision-pipeline__title { font-size: 13px; font-weight: 500; }
.ax-decision-pipeline__head .ax-btn { margin: 0 -6px 0 auto; height: 24px; }
.ax-decision-pipeline__cost { margin-left: auto; flex: none; color: var(--x-muted); }
.ax-decision-pipeline__small { font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-decision-pipeline__value { display: flex; min-width: 0; font-size: 12px; margin-top: 3px; }
.ax-decision-pipeline__value .ax-decision-pipeline__in { display: flex; align-items: center; gap: 5px; min-width: 0; color: var(--x-green); }
.ax-decision-pipeline__value .ax-decision-pipeline__in > :is(code, .ax-cut) { color: var(--x-ink); font-size: 12px; }
.ax-decision-pipeline__value code { font-family: var(--x-mono); }
.ax-decision-pipeline__value .ax-decision-pipeline__in[data-missing], [data-end="person"] .ax-decision-pipeline__value .ax-decision-pipeline__in { color: var(--x-amber); }
.ax-decision-pipeline__in { animation: ax-decision-pipeline-in .35s var(--x-ease); }
@keyframes ax-decision-pipeline-in { from { opacity: 0; filter: blur(4px); } }
.ax-decision-pipeline__wire { position: relative; display: flex; align-items: center; height: 34px; padding-left: 20px; }
.ax-decision-pipeline__wire i { position: absolute; left: 10px; top: 0; bottom: 0; width: 1px; background: var(--x-border2); overflow: visible; }
.ax-decision-pipeline__wire[data-on] i { background: color-mix(in srgb, var(--x-blue) 55%, var(--x-border)); }
.ax-decision-pipeline__wire i::after { content: ""; position: absolute; left: -2px; top: 0; width: 5px; height: 5px; border-radius: 50%; background: var(--x-blue); opacity: 0; }
.ax-decision-pipeline__wire[data-live] i::after { animation: ax-decision-pipeline-down .55s ease-in-out; }
.ax-decision-pipeline__wire span { font: 11px/16px var(--x-mono); color: var(--x-muted); animation: ax-in .35s .3s var(--x-ease) both; max-width: 100%; }
@keyframes ax-decision-pipeline-down { from { top: 0; opacity: 1; } to { top: calc(100% - 5px); opacity: 1; } }
@keyframes ax-decision-pipeline-across { from { left: 0; opacity: 1; } to { left: calc(100% - 5px); opacity: 1; } }
.ax-decision-pipeline__tray { margin: 0 8px; font-size: 12px; }
.ax-decision-pipeline__tray > div { background: var(--x-subtle); border-radius: 0 0 var(--x-r) var(--x-r); }
.ax-decision-pipeline__tray dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 3px 10px; padding: 8px 10px; line-height: 17px; }
.ax-decision-pipeline__tray dt { color: var(--x-muted); } .ax-decision-pipeline__tray dd { overflow-wrap: anywhere; }
.ax-decision-pipeline__pager { display: flex; align-items: center; justify-content: space-between; padding: 2px; color: var(--x-muted); }
.ax-decision-pipeline__foot { margin-top: 10px; font-size: 12px; color: var(--x-muted); text-align: right; opacity: 0; transition: opacity .3s; }
.ax-decision-pipeline__foot[data-on] { opacity: 1; }
@container (max-width: 719.9px) { .ax-decision-pipeline__cell { grid-area: auto !important; } }
@container (min-width: 720px) {
  .ax-decision-pipeline__grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 44px 76px; }
  .ax-decision-pipeline__cell[data-top] { justify-content: flex-end; }
  .ax-decision-pipeline__cell[data-top] .ax-decision-pipeline__tray { order: -1; } .ax-decision-pipeline__cell[data-top] .ax-decision-pipeline__tray > div { border-radius: var(--x-r) var(--x-r) 0 0; }
  .ax-decision-pipeline__wire { position: absolute; padding: 0; height: 0; }
  .ax-decision-pipeline__wire:is([data-from="left"], [data-from="right"]) { width: 76px; justify-content: center; }
  .ax-decision-pipeline__wire[data-from="left"] { right: 100%; } .ax-decision-pipeline__wire[data-from="right"] { left: 100%; }
  .ax-decision-pipeline__cell[data-top] .ax-decision-pipeline__wire { bottom: 44px; } .ax-decision-pipeline__cell:not([data-top]) .ax-decision-pipeline__wire { top: 44px; }
  .ax-decision-pipeline__wire:not([data-from="top"]) i { left: 0; right: 0; top: 0; bottom: auto; width: auto; height: 1px; }
  .ax-decision-pipeline__wire:not([data-from="top"]) i::after { top: -2px; left: 0; }
  .ax-decision-pipeline__wire[data-live]:not([data-from="top"]) i::after { animation-name: ax-decision-pipeline-across; } .ax-decision-pipeline__wire[data-from="right"] i::after { animation-direction: reverse; }
  .ax-decision-pipeline__wire:not([data-from="top"]) span { position: absolute; bottom: 4px; max-width: 68px; }
  .ax-decision-pipeline__cell .ax-decision-pipeline__wire[data-from="top"] { top: -44px; height: 44px; left: 50%; width: 50%; padding-left: 10px; } .ax-decision-pipeline__wire[data-from="top"] i { left: 0; }
}
`;
