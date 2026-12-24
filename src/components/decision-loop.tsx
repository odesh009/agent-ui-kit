"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Live, Mark, Styles, cx, useControllable, useLatest, useReducedMotion } from "../lib/core";
import { AgentStyles, PixelMark, clamp, curve, formatCompact, useBoxes } from "../lib/agent";
import { Popover } from "./popover";

export type LoopEvent = {
  id: string;
  title: string;
  text?: string;
  source?: { name: string; logo?: ReactNode };
  fields?: { label: string; value: string }[];
  /** What the model chose, and how sure it is per choice (0–1) */
  decision: { choice: string; scores: Record<string, number> };
  /** How it turned out – what the model learns from */
  outcome?: "right" | "wrong";
};
export type LoopAction = { id: string; label: string; via?: string; logo?: ReactNode; count?: number };
export type LoopRule = {
  id: string;
  /** The rule as you'd write it, e.g. amount <= 50 */
  code: string;
  why?: string;
  test: (event: LoopEvent) => boolean;
};
export type DecisionLoopProps = {
  /** Taken one after another */
  events: LoopEvent[];
  /** Where a decision goes when every rule holds */
  actions: LoopAction[];
  /** Checked in order after the threshold; the first that fails sends the event to a person */
  rules?: LoopRule[];
  model: { id: string; name: string; subtitle?: string; details?: { label: string; value: string; icon?: ReactNode }[] };
  /** Who looks when a rule fails */
  review?: { label: string; via?: string; count?: number };
  /** How sure the model must be to act alone, 0.5–0.95 */
  threshold?: number;
  defaultThreshold?: number;
  onThresholdChange?: (threshold: number) => void;
  /** Takes the next event by itself; reduced motion keeps it still */
  autoPlay?: boolean;
  /** A decision reached an action – its id, or "review" */
  onRoute?: (event: LoopEvent, to: string) => void;
  className?: string;
};

const count = (n: number) => (Math.abs(n) < 10_000 ? n.toLocaleString("en-US") : formatCompact(n));
const holds = (rule: LoopRule, event: LoopEvent) => { try { return !!rule.test(event); } catch { return false; } };

export function DecisionLoop({ events, actions, rules = [], model, review = { label: "Human review" }, threshold: controlled, defaultThreshold = 0.85, onThresholdChange, autoPlay = true, onRoute, className }: DecisionLoopProps) {
  const [threshold, setThreshold] = useControllable(controlled, defaultThreshold, onThresholdChange);
  const [index, setIndex] = useState(0);
  // 0 the event came in · 1 the model decides · 2… one rule each · then it is routed
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(!autoPlay);
  const [routed, setRouted] = useState<Record<string, number>>({});
  const [learned, setLearned] = useState({ right: 0, wrong: 0 });
  const [said, setSaid] = useState("");
  const still = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const route = useLatest(onRoute);
  useEffect(() => setPaused(!autoPlay), [autoPlay]);

  const event = events.length ? events[index % events.length] : undefined;
  const choice = event?.decision.choice ?? "";
  const score = event?.decision.scores?.[choice] ?? 0;
  const checks = [{ id: "threshold", ok: score >= threshold }, ...(event ? rules.map((r, i) => ({ id: `${i}`, ok: holds(r, event) })) : [])];
  const failed = checks.findIndex((c) => !c.ok);
  const end = 2 + (failed < 0 ? checks.length : failed + 1);
  const playing = !paused && !still && !!event;
  const at = playing ? Math.min(step, end) : end;
  const action = actions.find((a) => a.id === choice);
  const to = failed < 0 && action ? action.id : "review";
  const target = to === "review" ? review.label : action!.label;
  const label = (id: string) => actions.find((a) => a.id === id)?.label ?? id;
  const boxes = useBoxes(root, [actions.length, rules.length, event?.id]);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => (step < end ? setStep(step + 1) : (setIndex((i) => (i + 1) % events.length), setStep(0))), step >= end ? 2200 : step === 0 ? 1000 : step === 1 ? 1200 : 480);
    return () => clearTimeout(timer);
  }, [playing, step, end, events.length]);

  const arrived = at >= end && !!event;
  useEffect(() => { if (arrived && event) setSaid(`${event.title}: ${label(choice)} at ${score.toFixed(2)} → ${target}`); }, [arrived, event?.id, target]); // eslint-disable-line react-hooks/exhaustive-deps
  const counted = playing && step >= end;
  useEffect(() => {
    if (!counted || !event) return;
    setRouted((old) => ({ ...old, [to]: (old[to] ?? 0) + 1 }));
    if (event.outcome) setLearned((old) => ({ ...old, [event.outcome!]: old[event.outcome!] + 1 }));
    route.current?.(event, to);
  }, [counted, index]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (by: number) => setIndex((i) => (i + by + events.length) % events.length);
  const move = (by: number) => { const next = clamp(Math.round((threshold + by) * 100) / 100, 0.5, 0.95); if (next !== threshold) setThreshold(next); };
  const line = (from: string, id: string, live: boolean, done: boolean) => {
    const a = boxes[from], b = boxes[id];
    if (!a || !b || b.x <= a.x + a.w) return null;
    const d = curve(a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2, "x");
    return <g key={id}><path d={d} data-done={done || undefined} />{live && <path key={`${index}`} d={d} pathLength={1} className="ax-decision-loop__light" />}</g>;
  };
  const scores = Object.entries(event?.decision.scores ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const targets = [...actions.map((a) => ({ ...a, person: false })), { id: "review", label: review.label, via: review.via, count: review.count, logo: undefined, person: true }];

  return (
    <div className={cx("ax ax-decision-loop", className)}>
      <Styles id="decision-loop" css={css} /><AgentStyles />
      <Live>{said}</Live>
      {!event ? <p className="ax-decision-loop__empty">No events yet. Decisions show up here as they come in.</p> : <>
        <div ref={root} className="ax-decision-loop__grid">
          <svg className="ax-decision-loop__lines" aria-hidden="true">
            {line("input", "model", playing && at === 1, at >= 1)}
            {line("model", "rules", playing && at === 2, at >= 2)}
            {targets.map((a) => line("rules", `to-${a.id}`, playing && arrived && a.id === to, arrived && a.id === to))}
          </svg>
          <section className="ax-card ax-decision-loop__card" data-node="input" data-busy={(playing && at === 0) || undefined} aria-label="Event">
            <div key={event.id} className={cx(playing && "ax-decision-loop__swap")}>
              <p className="ax-decision-loop__kicker">{event.source ? <><Mark name={event.source.name} size={16}>{event.source.logo}</Mark><span className="ax-cut">{event.source.name}</span></> : "Event"}</p>
              <h3 className="ax-cut" title={event.title}>{event.title}</h3>
              {event.text && <p className="ax-decision-loop__text">{event.text}</p>}
              {!!event.fields?.length && <dl className="ax-decision-loop__fields">{event.fields.map((f, i) => <div key={i}><dt>{f.label}</dt><dd className="ax-num">{f.value}</dd></div>)}</dl>}
            </div>
          </section>
          <section className="ax-card ax-decision-loop__card" data-node="model" data-busy={(playing && at === 1) || undefined} aria-label="Model">
            <Info name={model.name} rows={[...(model.details ?? []), { label: "Decided here", value: count(Object.values(routed).reduce((a, b) => a + b, 0)) }]}>
              <PixelMark id={model.id} size={18} active={playing && at === 1} />
              <span className="ax-decision-loop__names"><b className="ax-cut" title={model.name}>{model.name}</b>{model.subtitle && <span className="ax-cut" title={model.subtitle}>{model.subtitle}</span>}</span>
            </Info>
            <ul className="ax-decision-loop__scores" data-on={at >= 1 || undefined}>
              {scores.map(([id, value]) => (
                <li key={id} data-choice={(id === choice && at >= 1) || undefined}><span className="ax-cut" title={label(id)}>{label(id)}</span><span className="ax-num">{at >= 1 ? value.toFixed(2) : "–"}</span><i style={{ "--v": clamp(value, 0, 1) } as CSSProperties} /></li>
              ))}
            </ul>
          </section>
          <section className="ax-card ax-decision-loop__card" data-node="rules" data-busy={(playing && at >= 2 && at < end) || undefined} aria-label="Rules">
            <p className="ax-decision-loop__kicker">Rules</p>
            <ul className="ax-decision-loop__rules">
              {checks.map((c, i) => {
                const rule = i ? rules[i - 1] : undefined;
                const state = at < i + 3 || (failed >= 0 && i > failed) ? "open" : c.ok ? "ok" : "bad";
                return (
                  <li key={c.id} data-state={state} title={rule?.why}>
                    <span className="ax-decision-loop__sign" aria-hidden="true">{state !== "open" && <Icon name={state === "ok" ? "check" : "close"} size={12} strokeWidth={2.5} />}</span>
                    <span className="ax-sr">{state === "ok" ? "Holds:" : state === "bad" ? "Fails:" : "Not checked:"}</span>
                    {rule ? <span className="ax-decision-loop__code"><code className="ax-cut">{rule.code}</code>{state === "bad" && rule.why && <span>{rule.why}</span>}</span> : <>
                      <code className="ax-cut">score &gt;=</code>
                      <span className="ax-decision-loop__threshold"><button type="button" aria-label="Lower" aria-disabled={threshold <= 0.5} onClick={() => move(-0.05)}><Icon name="left" size={12} /></button><b className="ax-num">{threshold.toFixed(2)}</b><button type="button" aria-label="Raise" aria-disabled={threshold >= 0.95} onClick={() => move(0.05)}><Icon name="right" size={12} /></button></span>
                    </>}
                  </li>
                );
              })}
            </ul>
          </section>
          <ul className="ax-decision-loop__targets" aria-label="Actions">
            {targets.map((a) => {
              const total = (a.count ?? 0) + (routed[a.id] ?? 0), hit = arrived && a.id === to;
              return (
                <li key={a.id} className="ax-card ax-decision-loop__target" data-node={`to-${a.id}`} data-hit={hit ? (a.person ? "person" : "action") : undefined}>
                  <Info name={a.label} rows={[...(a.via ? [{ label: "Via", value: a.via }] : []), { label: "Total", value: total.toLocaleString("en-US") }, { label: "Just now", value: `${routed[a.id] ?? 0}` }]}>
                    {a.person ? <span className="ax-decision-loop__person"><Icon name="user" size={14} /></span> : <Mark name={a.via ?? a.label}>{a.logo}</Mark>}
                    <span className="ax-decision-loop__names"><b className="ax-cut" title={a.label}>{a.label}</b>{a.via && <span className="ax-cut" title={a.via}>{a.via}</span>}</span>
                    <span key={total} className="ax-num ax-decision-loop__count" data-bump={(hit && playing) || undefined}>{count(total)}</span>
                  </Info>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="ax-decision-loop__foot">
          {!still && <AxButton onClick={() => { setPaused(!paused); setStep(paused ? 0 : step); }}>{paused ? "Play" : "Pause"}</AxButton>}
          {!playing && <><AxButton square aria-label="Previous" onClick={() => go(-1)}><Icon name="left" size={14} /></AxButton><span className="ax-num">{index + 1} / {events.length}</span><AxButton square aria-label="Next" onClick={() => go(1)}><Icon name="right" size={14} /></AxButton></>}
          <span className="ax-decision-loop__learn">
            <Icon name="refresh" size={13} />
            {arrived && event.outcome ? <span data-outcome={event.outcome}>{event.outcome === "right" ? "Right call" : "Wrong call"}, back to {model.name}</span> : <span>Outcomes go back to {model.name}</span>}
            {learned.right + learned.wrong > 0 && <span className="ax-num">{learned.right} of {learned.right + learned.wrong} right</span>}
          </span>
        </div>
      </>}
    </div>
  );
}

function Info({ name, rows, children }: { name: string; rows: { label: string; value: string; icon?: ReactNode }[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="ax-decision-loop__info">
      <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>{children}</button>
      <Popover open={open} onClose={() => setOpen(false)} title={name} width={220}>
        <dl className="ax-decision-loop__details">{rows.map((r, i) => <div key={i}><dt>{r.icon}{r.label}</dt><dd className="ax-num">{r.value}</dd></div>)}</dl>
      </Popover>
    </div>
  );
}

const css = /* css */ `
.ax-decision-loop { width: 100%; container-type: inline-size; }
.ax-decision-loop__empty { padding: 24px; text-align: center; color: var(--x-muted); }
.ax-decision-loop__grid { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.ax-decision-loop__lines { display: none; position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-decision-loop__lines path { fill: none; stroke: var(--x-border2); stroke-width: 1; }
.ax-decision-loop__lines path[data-done] { stroke: var(--x-blue); opacity: .55; }
.ax-decision-loop__lines .ax-decision-loop__light { stroke: var(--x-blue); stroke-width: 2.5; stroke-linecap: round; stroke-dasharray: .22 1.3; stroke-dashoffset: .22; opacity: 0; animation: ax-decision-loop-light .6s ease-in-out; }
@keyframes ax-decision-loop-light { from { opacity: 1; } to { stroke-dashoffset: -1; opacity: 1; } }
.ax-decision-loop__card, .ax-decision-loop__target { position: relative; min-width: 0; }
.ax-decision-loop__card { padding: 12px; overflow: hidden; }
.ax-decision-loop__card::before { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-blue) 14%, transparent) 40% 60%, transparent); transform: translateX(-101%); pointer-events: none; }
.ax-decision-loop__card[data-busy]::before { animation: ax-decision-loop-fill 1.1s ease-in-out; }
@keyframes ax-decision-loop-fill { to { transform: translateX(101%); } }
.ax-decision-loop__swap { animation: ax-decision-loop-swap .45s var(--x-ease); }
@keyframes ax-decision-loop-swap { from { opacity: 0; filter: blur(5px); } }
.ax-decision-loop__kicker { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--x-muted); margin-bottom: 6px; }
.ax-decision-loop__card h3 { font-size: 13px; font-weight: 500; }
.ax-decision-loop__text { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; font-size: 12px; line-height: 18px; color: var(--x-muted); margin-top: 2px; }
.ax-decision-loop__fields { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 8px; font-size: 12px; }
.ax-decision-loop__fields div { display: flex; gap: 5px; } .ax-decision-loop__fields dt { color: var(--x-muted); }
.ax-decision-loop__info button { display: flex; align-items: center; gap: 8px; width: 100%; border-radius: var(--x-r); }
.ax-decision-loop__names { display: grid; flex: 1; min-width: 0; font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-decision-loop__names b { font-size: 13px; line-height: 18px; font-weight: 500; color: var(--x-ink); }
.ax-decision-loop__scores { display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; margin-top: 12px; font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-decision-loop__scores li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3px 8px; transition: color .2s; }
.ax-decision-loop__scores li[data-choice] { color: var(--x-ink); font-weight: 500; }
.ax-decision-loop__scores i { grid-column: 1 / -1; height: 3px; border-radius: 2px; background: linear-gradient(var(--x-border2), var(--x-border2)) 0 / 0 100% no-repeat var(--x-subtle); transition: background-size .6s var(--x-ease); }
.ax-decision-loop__scores[data-on] i { background-size: calc(var(--v) * 100%) 100%; }
.ax-decision-loop__scores [data-choice] i { background-image: linear-gradient(var(--x-blue), var(--x-blue)); }
.ax-decision-loop__rules { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.ax-decision-loop__rules li { display: flex; align-items: flex-start; gap: 7px; color: var(--x-muted); transition: color .2s; }
.ax-decision-loop__rules li:not([data-state="open"]) { color: var(--x-ink); }
.ax-decision-loop__rules code { font: 12px/18px var(--x-mono); }
.ax-decision-loop__code { display: grid; min-width: 0; } .ax-decision-loop__code > span { font-size: 12px; line-height: 16px; color: var(--x-red); }
.ax-decision-loop__sign { display: grid; place-items: center; flex: none; width: 16px; height: 16px; margin-top: 1px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--x-border2); }
[data-state="ok"] > .ax-decision-loop__sign { color: var(--x-green); box-shadow: none; background: color-mix(in srgb, var(--x-green) 14%, transparent); animation: ax-pop .25s var(--x-ease); }
[data-state="bad"] > .ax-decision-loop__sign { color: var(--x-red); box-shadow: none; background: color-mix(in srgb, var(--x-red) 14%, transparent); animation: ax-pop .25s var(--x-ease); }
.ax-decision-loop__threshold { display: inline-flex; align-items: center; margin-left: auto; font-size: 12px; line-height: 18px; }
.ax-decision-loop__threshold b { font-weight: 500; min-width: 28px; text-align: center; }
.ax-decision-loop__threshold button { position: relative; display: grid; place-items: center; width: 18px; height: 18px; border-radius: 4px; color: var(--x-muted); }
.ax-decision-loop__threshold button::after { content: ""; position: absolute; inset: -5px -2px; }
.ax-decision-loop__threshold button:hover { background: var(--x-subtle); color: var(--x-ink); }
.ax-decision-loop__threshold button[aria-disabled="true"] { opacity: .35; cursor: default; }
.ax-decision-loop__targets { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; align-content: center; min-width: 0; }
.ax-decision-loop__target { transition: box-shadow .25s; }
.ax-decision-loop__target .ax-decision-loop__info button { padding: 8px 10px; }
.ax-decision-loop__target[data-hit="action"] { box-shadow: 0 0 0 1px var(--x-green); } .ax-decision-loop__target[data-hit="person"] { box-shadow: 0 0 0 1px var(--x-amber); }
.ax-decision-loop__person { display: grid; place-items: center; width: 20px; height: 20px; color: var(--x-muted); }
.ax-decision-loop__count { font-size: 12px; color: var(--x-muted); }
.ax-decision-loop__count[data-bump] { color: var(--x-ink); animation: ax-decision-loop-bump .4s var(--x-ease); }
@keyframes ax-decision-loop-bump { 40% { transform: translateY(-3px) scale(1.15); } }
.ax-decision-loop__details { display: grid; gap: 6px; margin: 0; font-size: 12px; }
.ax-decision-loop__details div { display: flex; justify-content: space-between; gap: 12px; } .ax-decision-loop__details dt { display: flex; align-items: center; gap: 5px; opacity: .65; } .ax-decision-loop__details dd { margin: 0; text-align: right; }
.ax-decision-loop__foot { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 4px; margin-top: 10px; font-size: 12px; color: var(--x-muted); min-height: 28px; }
.ax .ax-decision-loop__foot .ax-btn { font-size: 12px; }
.ax-decision-loop__learn { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 7px; margin-left: auto; padding: 0 4px; }
.ax-decision-loop__learn [data-outcome="right"] { color: var(--x-green); } .ax-decision-loop__learn [data-outcome="wrong"] { color: var(--x-red); }
@container (min-width: 760px) {
  .ax-decision-loop__grid { grid-template-columns: 1.15fr 1fr 1.1fr 1fr; gap: 0 36px; align-items: center; }
  .ax-decision-loop__lines { display: block; }
}
`;
