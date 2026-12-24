"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Fold, Icon, Live, Styles, cx, useControllable } from "../lib/core";
import { AgentStyles, useNow } from "../lib/agent";

export type TrailStep = {
  id: string;
  title: string;
  state: "done" | "running" | "pending" | "waiting" | "failed" | "declined";
  /** How long a done step took: ms, or your own text */
  duration?: number | string;
  /** What a running step does right now: "Testing" */
  status?: string;
  /** When a running step started (Date.now()), for its timer */
  startedAt?: number;
  /** Needs approval before it runs */
  gate?: boolean;
  /** The tool or system it works in */
  tool?: { logo: ReactNode; name: string };
  /** What a waiting step asks you to approve */
  ask?: string;
  substeps?: { id?: string; title: string; state?: "done" | "running" | "pending"; detail?: string }[];
};
export type AgentTrailLabels = Record<"title" | "running" | "approval" | "waiting" | "failed" | "declined" | "done" | "pending" | "empty" | "untitled" | "earlier" | "more" | "fewer" | "approve" | "decline", string>;
export type AgentTrailProps = {
  /** In the order the agent walks them */
  steps: TrailStep[];
  /** The task, in a header with how many steps are done */
  title?: string;
  agent?: { name: string; logo?: ReactNode };
  /** Ids of the steps that show their sub-steps; by default the running one opens */
  expanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
  /** With onDecline: "Needs you" opens Approve and Decline under the row */
  onApprove?: (step: TrailStep) => void;
  onDecline?: (step: TrailStep) => void;
  /** Every word it says */
  labels?: Partial<AgentTrailLabels>;
  /** Extra class on the root */
  className?: string;
};

const WORDS: AgentTrailLabels = { title: "Steps", running: "Working", approval: "Approval", waiting: "Needs you", failed: "Failed", declined: "Declined", done: "Done", pending: "Not started", empty: "No steps yet", untitled: "Untitled step", earlier: "earlier", more: "more", fewer: "Show fewer", approve: "Approve", decline: "Decline" };
const span = (ms: number) => {
  if (!Number.isFinite(ms) || ms < 0) return "";
  const s = Math.round(ms / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
  return ms < 1000 ? "<1s" : s < 60 ? `${s}s` : m < 60 ? `${m}m ${s % 60}s` : h < 24 ? `${h}h ${m % 60}m` : `${Math.floor(h / 24)}d ${h % 24}h`;
};

export function AgentTrail({ steps: given, title, agent, expanded, onExpandedChange, onApprove, onDecline, labels, className }: AgentTrailProps) {
  const say = { ...WORDS, ...labels };
  const uid = useId();
  const root = useRef<HTMLDivElement>(null);
  const steps = given.filter((s, i) => given.findIndex((o) => o.id === s.id) === i);
  const running = steps.find((s) => s.state === "running");
  const [open, setOpen] = useControllable<string[]>(expanded, running ? [running.id] : [], onExpandedChange);
  const [asking, setAsking] = useState<string | null>(null);
  const [whole, setWhole] = useState<string[]>([]);
  const [news, setNews] = useState("");
  const now = useNow(!!running?.startedAt);
  const name = (s: { title: string }) => s.title?.trim() || say.untitled;

  // Follows the agent: the step it moves to opens, the one it leaves folds
  const last = useRef(running?.id);
  useEffect(() => {
    if (running?.id === last.current) return;
    const before = last.current;
    last.current = running?.id;
    setOpen([...open.filter((id) => id !== before && id !== running?.id), ...(running ? [running.id] : [])]);
  }, [running?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const states = useRef(new Map(steps.map((s) => [s.id, s.state])));
  const signature = steps.map((s) => `${s.id}:${s.state}`).join();
  useEffect(() => {
    const word = { done: say.done, failed: say.failed, waiting: say.waiting } as Partial<Record<TrailStep["state"], string>>;
    const changed = steps.filter((s) => states.current.get(s.id) !== s.state && word[s.state]);
    states.current = new Map(steps.map((s) => [s.id, s.state]));
    if (changed.length) setNews(changed.map((s) => `${name(s)} – ${word[s.state]}`).join(". "));
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (step: TrailStep, act?: (step: TrailStep) => void) => { setAsking(null); act?.(step); focusRow(step.id); };
  const focusRow = (id: string) => (["ask", "row"].map((k) => root.current?.querySelector<HTMLElement>(`[data-${k}="${CSS.escape(id)}"]`)).find(Boolean))?.focus();
  const keys = (e: KeyboardEvent) => { if (e.key === "Escape" && asking) { e.stopPropagation(); focusRow(asking); setAsking(null); } };
  const done = steps.filter((s) => s.state === "done").length;

  return (
    <div ref={root} className={cx("ax ax-agent-trail", className)} onKeyDown={keys}>
      <Styles id="agent-trail" css={css} /><AgentStyles />
      {(title || agent) && (
        <div className="ax-agent-trail__head">
          <b className="ax-cut" title={title}>{title}</b>
          {agent && <span className="ax-agent-trail__agent ax-muted">{agent.logo}<span className="ax-cut">{agent.name}</span></span>}
          <span className="ax-num ax-muted" aria-hidden="true">{done}/{steps.length}</span><span className="ax-sr">{done} of {steps.length} steps done</span>
        </div>
      )}
      {!steps.length && <p className="ax-agent-trail__empty ax-muted">{say.empty}</p>}
      <ol aria-label={title || say.title}>
        {steps.map((s, i) => {
          const subs = s.substeps ?? [], isOpen = subs.length > 0 && open.includes(s.id), live = s.state === "running", ask = s.state === "waiting" && (onApprove || onDecline);
          const took = typeof s.duration === "number" ? span(s.duration) : s.duration ?? "", timer = live && s.startedAt ? span(Math.max(1000, now - s.startedAt)) : "";
          const word = s.state === "pending" && s.gate ? say.approval : live ? s.status || say.running : say[s.state];
          const text = <>{s.tool && <span className="ax-agent-trail__tool" title={s.tool.name}>{s.tool.logo}<span className="ax-sr">{s.tool.name}: </span></span>}<span className="ax-cut" title={name(s)}>{name(s)}</span><span className="ax-sr"> – {word}{took && `, ${took}`}</span></>;
          return (
            <li key={s.id} data-state={s.state} data-gate={(s.gate && s.state === "pending") || undefined} aria-current={live ? "step" : undefined}>
              {i < steps.length - 1 && <i className="ax-agent-trail__line" data-full={["done", "declined"].includes(s.state) || undefined} />}
              <div className="ax-agent-trail__row">
                <span className="ax-agent-trail__mark" aria-hidden="true">{s.state === "done" ? <Icon name="check" size={11} strokeWidth={2.600} pathLength={1} /> : s.state === "failed" ? <Icon name="close" size={10} strokeWidth={2.600} /> : s.state === "declined" ? <svg viewBox="0 0 10 10" width="10" height="10"><path d="M2 5h6" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" /></svg> : s.state === "waiting" ? <svg viewBox="0 0 10 10" width="10" height="10"><path d="M3.500 2.500v5M6.500 2.500v5" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" /></svg> : null}</span>
                {/* Stays a button when its sub-steps go away, so the focus is never lost */}
                {s.substeps ? (
                  <button type="button" data-row={s.id} className="ax-agent-trail__title" aria-expanded={subs.length ? isOpen : undefined} aria-controls={subs.length ? `${uid}-${i}` : undefined} aria-disabled={!subs.length || undefined}
                    onClick={() => subs.length && setOpen(isOpen ? open.filter((id) => id !== s.id) : [...open, s.id])}>{text}{subs.length > 0 && <Icon name="chevron" size={13} />}</button>
                ) : <span className="ax-agent-trail__title" data-row={s.id} tabIndex={-1}>{text}</span>}
                {ask ? <button type="button" data-ask={s.id} className="ax-agent-trail__ask" aria-expanded={asking === s.id} aria-controls={`${uid}-ask-${i}`} onClick={() => setAsking(asking === s.id ? null : s.id)}>{say.waiting}<Icon name="chevron" size={12} /></button>
                  : <span className="ax-agent-trail__end ax-num" aria-hidden="true"><bdi className={live ? "ax-cut ax-shimmer" : "ax-cut"}>{s.state === "done" ? took : s.state === "pending" && !s.gate ? "" : word}</bdi>{timer && <bdi suppressHydrationWarning>{timer}</bdi>}</span>}
              </div>
              {ask && <Fold open={asking === s.id} id={`${uid}-ask-${i}`}><Answer open={asking === s.id} step={s} say={say} onApprove={onApprove && (() => answer(s, onApprove))} onDecline={onDecline && (() => answer(s, onDecline))} /></Fold>}
              {subs.length > 0 && <Fold open={isOpen} id={`${uid}-${i}`}><Substeps subs={subs} say={say} live={live} name={name} whole={whole.includes(s.id)} setWhole={(on) => setWhole(on ? [...whole, s.id] : whole.filter((id) => id !== s.id))} /></Fold>}
            </li>
          );
        })}
      </ol>
      <Live>{news}</Live>
    </div>
  );
}

function Answer({ open, step, say, onApprove, onDecline }: { open: boolean; step: TrailStep; say: AgentTrailLabels; onApprove?: () => void; onDecline?: () => void }) {
  const box = useRef<HTMLDivElement>(null), was = useRef(open);
  useEffect(() => { if (open && !was.current) box.current?.querySelector("button")?.focus(); was.current = open; }, [open]);
  return (
    <div ref={box} className="ax-agent-trail__answer">
      {step.ask && <p>{step.ask}</p>}
      {onApprove && <AxButton tone="primary" onClick={onApprove}>{say.approve}</AxButton>}{onDecline && <AxButton tone="secondary" onClick={onDecline}>{say.decline}</AxButton>}
    </div>
  );
}

function Substeps({ subs, say, live, name, whole, setWhole }: { subs: NonNullable<TrailStep["substeps"]>; say: AgentTrailLabels; live: boolean; name: (s: { title: string }) => string; whole: boolean; setWhole: (on: boolean) => void }) {
  const at = subs.findIndex((s) => s.state === "running"), long = subs.length > 6;
  // Five rows around where the agent is
  const from = long && !whole ? Math.min(subs.length - 5, Math.max(0, (at < 0 ? subs.length - 1 : at) - 2)) : 0;
  const shown = long && !whole ? subs.slice(from, from + 5) : subs, after = subs.length - from - shown.length;
  const row = at - from + (from > 0 ? 1 : 0);
  const fold = (key: string, text: string, on: boolean) => <li key={key} className="ax-agent-trail__fold"><button type="button" className="ax-num" onClick={() => setWhole(on)}>{text}</button></li>;
  return (
    <ol className="ax-agent-trail__subs">
      {live && at >= 0 && <i key={at} className="ax-agent-trail__light" style={{ "--rows": row } as CSSProperties} aria-hidden="true" />}
      {from > 0 && fold("fold", `+${from} ${say.earlier}`, true)}
      {shown.map((s, i) => (
          <li key={s.id ?? `${from + i}`} data-sub={s.state ?? "done"} aria-current={s.state === "running" ? "step" : undefined}>
            <span className="ax-cut" title={name(s)}>{name(s)}</span><span className="ax-sr"> – {s.state === "running" ? say.running : s.state === "pending" ? say.pending : say.done}</span>
            {s.detail && <bdi className="ax-num" title={s.detail}>{s.detail.length > 24 ? <>{s.detail.slice(0, 4)}…{s.detail.slice(-18)}</> : s.detail}</bdi>}
          </li>
      ))}
      {long && (whole ? fold("fold", say.fewer, false) : after > 0 && fold(from > 0 ? "fold2" : "fold", `+${after} ${say.more}`, true))}
    </ol>
  );
}

const css = /* css */ `
.ax-agent-trail { width: 100%; max-width: 440px; --row: 32px; --sub: 24px; }
.ax-agent-trail__head { display: flex; align-items: center; gap: 10px; height: 28px; margin-bottom: 6px; }
.ax-agent-trail__head b { flex: 1; font-weight: 600; }
.ax-agent-trail__agent { display: flex; align-items: center; gap: 5px; min-width: 0; max-width: 40%; font-size: 12px; }
.ax-agent-trail__agent > :not(span) { width: 14px; height: 14px; flex: none; }
.ax-agent-trail__head .ax-num { font-size: 12px; }
.ax-agent-trail__empty { line-height: var(--row); }
.ax-agent-trail > ol > li { position: relative; }
.ax-agent-trail__line { position: absolute; inset-inline-start: 8.5px; top: calc(var(--row) / 2 + 11px); bottom: calc(var(--row) / -2 + 11px); width: 1.5px; background: var(--x-border); border-radius: 1px; }
.ax-agent-trail__line::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: color-mix(in srgb, var(--x-blue) 45%, var(--x-surface)); transform: scaleY(0); transform-origin: top; transition: transform .4s var(--x-ease); }
.ax-agent-trail__line[data-full]::after { transform: none; }
.ax-agent-trail__row { display: flex; align-items: center; gap: 10px; height: var(--row); }
.ax-agent-trail__mark { display: grid; place-items: center; width: 18px; height: 18px; flex: none; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--x-border2); color: var(--x-muted); }
[data-state="done"] > .ax-agent-trail__row > .ax-agent-trail__mark { background: color-mix(in srgb, var(--x-blue) 14%, transparent); color: var(--x-blue); box-shadow: none; animation: ax-agent-trail-pop .3s var(--x-ease); }
[data-state="done"] > .ax-agent-trail__row > .ax-agent-trail__mark path { stroke-dasharray: 30; animation: ax-agent-trail-check .4s ease-out both; }
[data-state="running"] > .ax-agent-trail__row > .ax-agent-trail__mark { box-shadow: none; border: 2px solid color-mix(in srgb, var(--x-blue) 20%, transparent); border-top-color: var(--x-blue); animation: ax-spin 1s linear infinite; }
[data-gate] > .ax-agent-trail__row > .ax-agent-trail__mark { box-shadow: none; border: 1.5px dashed var(--x-amber); }
[data-state="waiting"] > .ax-agent-trail__row > .ax-agent-trail__mark { background: var(--x-amber); color: var(--x-surface); box-shadow: 0 0 0 3px color-mix(in srgb, var(--x-amber) 18%, transparent); }
[data-state="failed"] > .ax-agent-trail__row > .ax-agent-trail__mark { background: color-mix(in srgb, var(--x-red) 14%, transparent); color: var(--x-red); box-shadow: none; }
[data-state="declined"] > .ax-agent-trail__row > .ax-agent-trail__mark { background: var(--x-subtle); box-shadow: none; }
.ax-agent-trail__title { flex: 1; display: flex; align-items: center; gap: 6px; min-width: 60%; height: 24px; border-radius: 5px; outline-offset: 2px; }
.ax-agent-trail__title:not(:focus-visible) { outline: 0; }
.ax-agent-trail__title > svg { flex: none; color: var(--x-faint); transition: transform .25s var(--x-ease); }
.ax-agent-trail__title[aria-expanded="true"] > svg, .ax-agent-trail__ask[aria-expanded="true"] > svg { transform: rotate(180deg); }
.ax-agent-trail__title[aria-disabled] { cursor: default; }
.ax-agent-trail__tool { display: grid; width: 14px; height: 14px; flex: none; }
.ax-agent-trail__tool > :not(.ax-sr) { width: 100%; height: 100%; }
[data-state="running"] > .ax-agent-trail__row .ax-agent-trail__title { font-weight: 500; }
[data-state="pending"] > .ax-agent-trail__row .ax-agent-trail__title { color: var(--x-muted); }
[data-state="pending"] > .ax-agent-trail__row .ax-agent-trail__tool { opacity: .5; }
[data-state="declined"] > .ax-agent-trail__row .ax-agent-trail__title > .ax-cut { color: var(--x-muted); text-decoration: line-through; }
.ax-agent-trail__end { display: flex; gap: 8px; max-width: 40%; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
[data-gate] .ax-agent-trail__end, [data-state="waiting"] .ax-agent-trail__end { color: color-mix(in srgb, var(--x-amber) 75%, var(--x-ink)); }
[data-state="failed"] .ax-agent-trail__end { color: var(--x-danger); }
.ax-agent-trail__ask { display: inline-flex; align-items: center; gap: 3px; height: 24px; padding: 0 6px 0 9px; border-radius: 99px; flex: none; background: color-mix(in srgb, var(--x-amber) 15%, transparent); color: color-mix(in srgb, var(--x-amber) 65%, var(--x-ink)); font-size: 12px; font-weight: 500; }
.ax-agent-trail__ask:hover { background: color-mix(in srgb, var(--x-amber) 24%, transparent); }
.ax-agent-trail__ask svg { transition: transform .25s var(--x-ease); }
.ax-agent-trail__answer { display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 2px 10px; margin-inline-start: 28px; }
.ax-agent-trail__answer p { width: 100%; color: var(--x-muted); overflow-wrap: anywhere; }
.ax-agent-trail__subs { position: relative; margin-inline-start: 8.5px; padding: 0 0 8px; padding-inline-start: 38px; }
.ax-agent-trail__subs::before { content: ""; position: absolute; inset-inline-start: 0; top: -9px; width: 20px; height: 14px; border: 1.5px solid var(--x-border2); border-block-start: 0; border-inline-end: 0; border-end-start-radius: 10px; border-end-end-radius: 0; }
.ax-agent-trail__subs::after { content: ""; position: absolute; inset-inline-start: 19px; top: 4px; bottom: calc(8px + var(--sub) / 2); width: 1.5px; background: var(--x-border2); }
.ax-agent-trail__subs > li { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 12px; height: var(--sub); font-size: 12px; color: var(--x-muted); }
.ax-agent-trail__subs > li::before { content: ""; position: absolute; z-index: 1; inset-inline-start: -21.500px; width: 6px; height: 6px; border-radius: 50%; background: color-mix(in srgb, var(--x-blue) 60%, var(--x-surface)); }
.ax-agent-trail__subs > [data-sub="running"] { color: var(--x-ink); }
.ax-agent-trail__subs > [data-sub="running"]::before { background: var(--x-blue); animation: ax-agent-trail-ring 1.1s .7s ease-out; }
.ax-agent-trail__subs > :is([data-sub="pending"], .ax-agent-trail__fold)::before { background: var(--x-border2); }
.ax-agent-trail__subs bdi { max-width: 40%; flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ax-agent-trail__fold button { height: 20px; padding: 0 4px; margin-inline-start: -4px; border-radius: 4px; }
.ax-agent-trail__fold button:hover { color: var(--x-ink); background: var(--x-subtle); }
.ax-agent-trail__light { position: absolute; z-index: 1; inset-inline-start: 19px; top: 0; width: 1.5px; height: calc((var(--rows) + .5) * var(--sub)); overflow: hidden; }
.ax-agent-trail__light::after { content: ""; position: absolute; inset-inline: 0; top: 0; height: 100%; max-height: 40px; background: linear-gradient(transparent, var(--x-blue)); animation: ax-agent-trail-run 2.6s ease-in infinite; transform: translateY(-110%); }
@keyframes ax-agent-trail-pop { from { transform: scale(.4); } }
@keyframes ax-agent-trail-check { from { stroke-dashoffset: 30; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-trail-ring { 40% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--x-blue) 30%, transparent); } }
@keyframes ax-agent-trail-run { from { top: -40px; transform: none; } 45%, to { top: 100%; transform: none; } }
@media (pointer: coarse) { .ax-agent-trail { --row: 40px; --sub: 28px; } .ax-agent-trail__ask { height: 32px; } }
@media (prefers-reduced-motion: reduce) { .ax-agent-trail__light { display: none; } }
`;
