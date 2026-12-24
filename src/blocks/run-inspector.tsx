"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, clamp, curve, formatCompact, formatDuration, useBoxes } from "../lib/agent";
import { AxButton, Fold, Icon, Live, Styles, cx, useControllable, useWidth, type IconName } from "../lib/core";

export type RunSpan = {
  id: string;
  name: string;
  /** agent: a card of its own · llm and tool: a call on the card of its agent */
  kind: "agent" | "llm" | "tool";
  status: "queued" | "running" | "done" | "failed";
  /** ms on the run's clock */
  start: number;
  end?: number;
  model?: string;
  icon?: ReactNode;
  /** What an agent was asked to do */
  task?: string;
  /** Function name of a tool call */
  tool?: string;
  args?: unknown;
  result?: unknown;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  /** Prompt of a model call */
  input?: string;
  /** Answer of a model call */
  output?: string;
  error?: string;
  children?: RunSpan[];
};
export type RunInspectorProps = {
  /** The orchestrator with everything under it */
  run: RunSpan;
  /** Watches the run rather than working in it: beside the orchestrator, on a dashed line */
  supervisor?: RunSpan;
  /** The run's clock in ms; without it the clock ticks while something runs */
  now?: number;
  /** When the run started (epoch ms): the ticking clock counts from here */
  startedAt?: number;
  /** The picked agent; the numbers sum up its part */
  selected?: string | null;
  /** Called when an agent is picked or let go */
  onSelectedChange?: (id: string | null) => void;
  /** The call opened under its row */
  call?: string | null;
  /** Called when a call is opened or closed */
  onCallChange?: (id: string | null) => void;
  /** How amounts are written */
  formatCost?: (amount: number) => string;
  /** Extra class on the root */
  className?: string;
};
type Agent = { span: RunSpan; calls: RunSpan[]; kids: Agent[] };
const FIRST = 5;
const WORD = { queued: "Queued", running: "Running", done: "Done", failed: "Failed" };
const TONE = { queued: "gray", running: "blue", done: "green", failed: "red" };
const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);

/** Agents with their own calls; an id that comes twice is skipped. Calls nested in calls count for the same agent */
function build(span: RunSpan, seen: Set<string>): Agent {
  seen.add(span.id);
  const agent: Agent = { span, calls: [], kids: [] };
  const walk = (list: RunSpan[] | undefined) => (list ?? []).forEach((s) => {
    if (seen.has(s.id)) return;
    if (s.kind === "agent") return void agent.kids.push(build(s, seen));
    seen.add(s.id);
    agent.calls.push(s);
    walk(s.children);
  });
  walk(span.children);
  return agent;
}
const flat = (a: Agent): Agent[] => [a, ...a.kids.flatMap(flat)];
const spansOf = (list: Agent[]) => list.flatMap((a) => [a.span, ...a.calls]);

export function RunInspector({ run, supervisor, now: clock, startedAt, selected: selectedProp, onSelectedChange, call: callProp, onCallChange, formatCost = (n) => `$${n.toFixed(2)}`, className }: RunInspectorProps) {
  const [selected, setSelected] = useControllable<string | null>(selectedProp, null, onSelectedChange);
  const [call, setCall] = useControllable<string | null>(callProp, null, onCallChange);
  const seen = new Set<string>();
  const top = build(run, seen), watcher = supervisor && !seen.has(supervisor.id) ? build(supervisor, seen) : undefined;
  const agents = flat(top), everyone = watcher ? [...agents, ...flat(watcher)] : agents;
  const spans = spansOf(everyone);
  const latest = Math.max(0, ...spans.flatMap((s) => [num(s.start), num(s.end)]));
  const now = useClock(clock, spans.some((s) => s.status === "running"), latest, startedAt);

  const stage = useRef<HTMLDivElement>(null);
  const width = useWidth(stage, 680), columns = top.kids.length;
  const wide = columns > 0 && columns <= 5 && width >= Math.max(2.6, columns) * 212;
  // Stacked, the supervisor goes on top, so the agents hang under the orchestrator
  const stacked = width < 560;
  const boxes = useBoxes(stage, [everyone.map((a) => a.span.id).join("\n"), wide, stacked]);
  const picked = everyone.find((a) => a.span.id === selected), part = picked ? flat(picked) : agents;
  const off = (a: Agent) => (!!picked && !part.includes(a)) || undefined;

  const calls = part.flatMap((a) => a.calls), root = (picked ?? top).span;
  // An agent's own tokens and cost count only when none of its calls bring theirs
  const add = (get: (s: RunSpan) => number) => part.reduce((n, a) => n + (a.calls.reduce((m, c) => m + get(c), 0) || get(a.span)), 0);
  const failed = calls.filter((s) => s.status === "failed").length;
  const time = root.status === "queued" ? 0 : (root.end ?? (root.status === "running" ? now : latest)) - num(root.start);
  const facts: [string, string][] = [
    ["Time", formatDuration(Math.max(0, time))],
    ["Model calls", String(calls.filter((s) => s.kind === "llm").length)],
    ["Tool calls", String(calls.filter((s) => s.kind === "tool").length)],
    ["Tokens", formatCompact(add((s) => num(s.tokensIn) + num(s.tokensOut)))],
    ["Cost", formatCost(add((s) => num(s.cost)))],
    ["Failed", String(failed)],
  ];
  const card = (a: Agent, watching = false) => <Card key={a.span.id} agent={a} now={now} watching={watching} faded={!!off(a)} picked={selected === a.span.id} call={call} onPick={() => setSelected(selected === a.span.id ? null : a.span.id)} onCall={setCall} formatCost={formatCost} />;
  const branch = (a: Agent): ReactNode => <li key={a.span.id}>{card(a)}{a.kids.length > 0 && <ul className="ax-run-inspector__nest">{a.kids.map(branch)}</ul>}</li>;
  const from = boxes[top.span.id], beside = watcher && boxes[watcher.span.id];
  const title = run.task ?? run.name, count = `${agents.length} agent${agents.length === 1 ? "" : "s"}${watcher ? " and a supervisor" : ""}`;
  return (
    <section className={cx("ax ax-run-inspector", className)} aria-label={title}>
      <Styles id="run-inspector" css={css} />
      <AgentStyles />
      <div className="ax-run-inspector__details">
        <div className="ax-run-inspector__title"><h2 className="ax-cut" title={title}>{title}</h2><Tag tone={TONE[run.status]}>{WORD[run.status]}</Tag><span className="ax-muted ax-num">{count}</span></div>
        <dl aria-label={`${picked ? picked.span.name : "The whole run"} in numbers`}>{facts.map(([k, v]) => <div key={k} data-bad={(k === "Failed" && failed > 0) || undefined}><dt>{k}</dt><dd className="ax-num" suppressHydrationWarning>{v}</dd></div>)}</dl>
      </div>
      <div ref={stage} className="ax-run-inspector__stage" data-wide={wide || undefined}>
        <svg aria-hidden="true">
          {wide && from && top.kids.map((k) => {
            const to = boxes[k.span.id];
            return to && <path key={k.span.id} d={curve(from.x + from.w / 2, from.y + from.h, to.x + to.w / 2, to.y)} data-live={k.span.status === "running" || undefined} data-off={off(k)} />;
          })}
          {from && beside && <path data-dashed="" d={stacked ? `M${from.x + 24} ${beside.y + beside.h}V${from.y}` : `M${from.x + from.w} ${from.y + 24}H${beside.x}`} />}
        </svg>
        <div className="ax-run-inspector__top">{stacked ? [watcher && card(watcher, true), card(top)] : [card(top), watcher && card(watcher, true)]}</div>
        {columns > 0 && <ul aria-label={`Agents under ${run.name}`} className={wide ? "ax-run-inspector__row" : "ax-run-inspector__nest"} style={{ "--n": columns } as CSSProperties}>{top.kids.map(branch)}</ul>}
      </div>
      <Live>{count}</Live>
    </section>
  );
}

/** Ticks while something runs. The first render shows the last known time, the same on server and client */
function useClock(given: number | undefined, live: boolean, latest: number, startedAt?: number) {
  const [now, setNow] = useState(latest);
  const known = useRef(latest);
  useEffect(() => { known.current = latest; });
  useEffect(() => {
    if (given !== undefined || !live) return;
    const began = startedAt ?? Date.now() - known.current;
    const tick = () => setNow(Date.now() - began);
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [given, live, startedAt]);
  return given ?? Math.max(now, latest);
}

type CardProps = { agent: Agent; now: number; watching: boolean; faded: boolean; picked: boolean; call: string | null; onPick: () => void; onCall: (id: string | null) => void; formatCost: (n: number) => string };
function Card({ agent, now, watching, faded, picked, call, onPick, onCall, formatCost }: CardProps) {
  const { span, calls } = agent;
  const [all, setAll] = useState(false);
  const id = useId();
  // A call opened from outside is always among the rows
  const cut = !all && calls.length > FIRST && !calls.slice(FIRST).some((c) => c.id === call);
  const stop = (s: RunSpan) => Math.max(num(s.start), num(s.end ?? (s.status === "running" ? now : s.start)));
  const begin = Math.min(num(span.start), ...calls.map((c) => num(c.start))), length = Math.max(1, stop(span) - begin, ...calls.map((c) => stop(c) - begin));
  const took = (s: RunSpan) => (s.status === "queued" ? "" : formatDuration(stop(s) - num(s.start)));
  const name = <b className="ax-cut" title={span.name}>{span.name}</b>;
  return (
    <article className="ax-card ax-run-inspector__card" data-node={span.id} data-faded={faded || undefined} data-picked={picked || undefined} data-watching={watching || undefined}>
      <button type="button" className="ax-run-inspector__head" aria-pressed={picked} aria-label={`${span.name}${watching ? ", supervisor" : ""}, ${WORD[span.status]}${span.task ? `, ${span.task}` : ""}`} onClick={onPick}>
        <span className="ax-run-inspector__name">{span.icon ?? <PixelMark id={span.id} size={16} active={span.status === "running"} />}{name}{span.model && <span className="ax-cut ax-muted" title={span.model}>{span.model}</span>}</span>
        {span.task && <span className="ax-run-inspector__task">{span.task}</span>}
        <span className="ax-run-inspector__state ax-num" data-status={span.status}><i />{WORD[span.status]}<span className="ax-muted" suppressHydrationWarning>{took(span)}</span></span>
      </button>
      {span.error && <p className="ax-run-inspector__error">{span.error}</p>}
      {calls.length > 0 && <ul aria-label={`Calls of ${span.name}`}>{(cut ? calls.slice(0, FIRST) : calls).map((c) => {
        const open = call === c.id, icon: IconName = c.status === "failed" ? "alert" : c.kind === "llm" ? "pencil" : "bolt";
        return (
          <li key={c.id} data-status={c.status}>
            <button type="button" className="ax-run-inspector__call" aria-expanded={open} aria-controls={`${id}${c.id}`} aria-label={`${c.name}, ${took(c) || "queued"}${c.status === "failed" ? ", failed" : c.status === "running" ? ", running" : ""}`} suppressHydrationWarning onClick={() => onCall(open ? null : c.id)} onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); onCall(null); } }}>
              <span className="ax-run-inspector__kind">{c.icon ?? <Icon name={icon} size={13} />}</span>
              <span className="ax-cut" title={c.name}>{c.name}</span><span className="ax-num" suppressHydrationWarning>{took(c) || "Queued"}</span>
              <span className="ax-run-inspector__track">{c.status !== "queued" && <i suppressHydrationWarning style={{ left: `${clamp(((num(c.start) - begin) / length) * 100, 0, 98)}%`, width: `${clamp(((stop(c) - num(c.start)) / length) * 100, 2, 100)}%` }} />}</span>
            </button>
            <Details call={c} open={open} id={`${id}${c.id}`} formatCost={formatCost} />
          </li>
        );
      })}</ul>}
      {calls.length > FIRST && (cut || all) && <AxButton className="ax-run-inspector__more" onClick={() => setAll(!all)}>{all ? "Show fewer calls" : `Show ${calls.length - FIRST} more`}</AxButton>}
    </article>
  );
}

const print = (value: unknown) => {
  if (typeof value === "string") return value;
  try { return JSON.stringify(value, null, 2) ?? String(value); } catch { return String(value); }
};
function Details({ call: c, open, id, formatCost }: { call: RunSpan; open: boolean; id: string; formatCost: (n: number) => string }) {
  // Filled on the first opening, then kept so it can fold away
  const [used, setUsed] = useState(open);
  if (open && !used) setUsed(true);
  const blocks = ([["Input", c.input], ["Arguments", c.args], ["Output", c.output], ["Result", c.result]] as [string, unknown][]).filter(([, v]) => v !== undefined);
  const facts = [c.tool, c.model, (c.tokensIn || c.tokensOut) && `${formatCompact(num(c.tokensIn))} in, ${formatCompact(num(c.tokensOut))} out`, c.cost !== undefined && formatCost(num(c.cost))].filter(Boolean);
  return (
    <Fold open={open} id={id}>{used && <div className="ax-run-inspector__open">
      {c.error && <p className="ax-run-inspector__error">{c.error}</p>}
      {facts.length > 0 && <p className="ax-muted ax-num">{facts.join(" · ")}</p>}
      {blocks.map(([label, value]) => <div key={label}><span className="ax-muted">{label}</span><pre>{print(value)}</pre></div>)}
      {!c.error && !facts.length && !blocks.length && <p className="ax-muted">{c.status === "running" ? "Waiting for a result" : "No details were recorded"}</p>}
    </div>}</Fold>
  );
}

const css = /* css */ `
.ax-run-inspector { container-type: inline-size; width: 100%; }
.ax-run-inspector :is(ul, dl, dd, p, h2) { margin: 0; padding: 0; list-style: none; }
.ax-run-inspector__details { max-width: var(--ui-rinc-details-w, 680px); margin: 0 auto 22px; }
.ax-run-inspector__title { display: flex; align-items: center; gap: 10px; min-height: 28px; }
.ax-run-inspector h2 { font-size: 15px; font-weight: 600; }
.ax-run-inspector__title > .ax-muted { margin-inline-start: auto; font-size: 12px; white-space: nowrap; }
.ax-run-inspector dl { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px 12px; margin-top: 10px; padding: 10px 0; border-block: 1px solid var(--x-border); }
.ax-run-inspector dt { font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-run-inspector dd { font-size: 15px; font-weight: 600; }
.ax-run-inspector [data-bad] dd { color: var(--x-danger); }
.ax-run-inspector__stage { position: relative; }
.ax-run-inspector__stage > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-run-inspector__stage > svg path { fill: none; stroke: var(--x-border2); stroke-width: 1.25; transition: opacity .2s; }
.ax-run-inspector__stage > svg [data-live] { stroke: var(--x-blue); }
.ax-run-inspector__stage > svg [data-off] { opacity: .3; }
.ax-run-inspector__stage > svg [data-dashed] { stroke-dasharray: 3 4; }
.ax-run-inspector__top { position: relative; display: flex; flex-wrap: wrap; justify-content: center; align-items: flex-start; gap: 24px 40px; }
.ax-run-inspector__top > * { width: 260px; max-width: 100%; }
.ax-run-inspector__stage:not([data-wide]) .ax-run-inspector__top { justify-content: flex-start; }
.ax-run-inspector .ax-run-inspector__row { position: relative; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 280px)); justify-content: center; align-items: start; gap: 12px; margin-top: 40px; }
.ax-run-inspector .ax-run-inspector__nest { margin-top: 12px; padding-inline-start: 24px; }
.ax-run-inspector__nest > li { position: relative; }
.ax-run-inspector__nest > li + li { margin-top: 12px; }
.ax-run-inspector__nest > li::before { content: ""; position: absolute; inset-inline-start: -12px; top: -12px; height: 32px; width: 12px; border: solid var(--x-border2); border-width: 0 0 1px; border-inline-start-width: 1px; border-end-start-radius: 8px; }
.ax-run-inspector__nest > li:not(:last-child)::after { content: ""; position: absolute; inset-inline-start: -12px; top: 0; bottom: 0; border-inline-start: 1px solid var(--x-border2); }
.ax-run-inspector__card { position: relative; padding: 4px; transition: opacity .2s, box-shadow .2s; animation: ax-run-inspector-show .36s var(--x-ease); }
.ax-run-inspector__card[data-faded] { opacity: .4; }
.ax-run-inspector__card[data-watching] { background: transparent; box-shadow: none; outline: 1px dashed var(--x-border2); }
.ax-run-inspector__card[data-picked] { outline: 1.5px solid var(--x-blue); }
.ax-run-inspector__head { display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; width: 100%; padding: 7px 8px; border-radius: 8px; text-align: start; }
.ax-run-inspector :is(.ax-run-inspector__head, .ax-run-inspector__call):hover { background: var(--x-subtle); }
.ax-run-inspector__name { display: flex; align-items: center; gap: 7px; min-width: 0; }
.ax-run-inspector__name b { font-weight: 600; }
.ax-run-inspector__name .ax-muted { flex: 0 9 auto; margin-inline-start: auto; font-size: 12px; }
.ax-run-inspector__task { color: var(--x-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ax-run-inspector__state { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.ax-run-inspector__state i { width: 6px; height: 6px; border-radius: 50%; background: var(--x-faint); }
.ax-run-inspector__state[data-status="running"] i { background: var(--x-blue); }
.ax-run-inspector__state[data-status="done"] i { background: var(--x-green); }
.ax-run-inspector__state[data-status="failed"] i { background: var(--x-red); }
.ax-run-inspector__state .ax-muted { margin-inline-start: auto; }
.ax-run-inspector .ax-run-inspector__card > ul { margin-top: 2px; padding-top: 4px; border-top: 1px solid var(--x-border); }
.ax-run-inspector__card > ul > li { animation: ax-in .3s var(--x-ease); }
.ax-run-inspector__call { display: grid; grid-template-columns: 14px minmax(0, 1fr) auto; align-items: center; gap: 0 7px; width: 100%; padding: 4px 8px 7px; border-radius: 6px; font-size: 12px; text-align: start; }
.ax-run-inspector__call > .ax-num { color: var(--x-muted); }
.ax-run-inspector__kind { display: grid; color: var(--x-faint); }
.ax-run-inspector__kind > svg { max-width: 14px; max-height: 14px; }
.ax-run-inspector__track { grid-column: 2 / -1; position: relative; height: 3px; margin-top: 2px; border-radius: 2px; background: color-mix(in srgb, var(--x-ink) 6%, transparent); }
.ax-run-inspector__track i { position: absolute; inset-block: 0; border-radius: 2px; background: color-mix(in srgb, var(--x-ink) 32%, transparent); transform-origin: left; animation: ax-run-inspector-bar .35s var(--x-ease); }
.ax-run-inspector li[data-status="running"] .ax-run-inspector__track i { background: linear-gradient(90deg, var(--x-blue) 35%, color-mix(in srgb, var(--x-blue) 40%, var(--x-surface)) 50%, var(--x-blue) 65%) 100% 0 / 250% 100%; box-shadow: 2px 0 6px color-mix(in srgb, var(--x-blue) 70%, transparent); animation: ax-run-inspector-sweep 1.6s linear infinite; }
.ax-run-inspector li[data-status="failed"] .ax-run-inspector__track i { background: var(--x-red); }
.ax-run-inspector li[data-status="failed"] > button :is(.ax-run-inspector__kind, .ax-num) { color: var(--x-danger); }
.ax-run-inspector__open { display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; padding: 4px 8px 10px 29px; font-size: 12px; line-height: 18px; }
.ax-run-inspector__open pre { max-height: 150px; margin: 2px 0 0; padding: 7px 9px; overflow: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; border-radius: 6px; background: var(--x-subtle); font: 11.5px/17px var(--x-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-run-inspector .ax-run-inspector__error { padding: 5px 9px; border-radius: 6px; font-size: 12px; line-height: 18px; color: var(--x-danger); background: color-mix(in srgb, var(--x-danger) 9%, transparent); overflow-wrap: anywhere; }
.ax-run-inspector__card > .ax-run-inspector__error { margin: 0 4px 6px; }
.ax-run-inspector .ax-run-inspector__more { width: 100%; font-size: 12px; }
@container (max-width: 560px) {
  .ax-run-inspector dl { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .ax-run-inspector__top > * { width: 100%; }
  .ax-run-inspector__title { flex-wrap: wrap; gap: 2px 8px; }
  .ax-run-inspector__title > .ax-muted { margin: 0; }
}
@keyframes ax-run-inspector-bar { from { transform: scaleX(0); } }
@keyframes ax-run-inspector-show { from { opacity: 0; } }
@keyframes ax-run-inspector-sweep { to { background-position: -66% 0; } }
@media (prefers-reduced-motion: reduce) { .ax-run-inspector *, .ax-run-inspector *::before { animation: none !important; transition: none !important; } }
`;
