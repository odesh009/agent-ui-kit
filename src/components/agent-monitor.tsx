"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AgentStyles, Tag, formatDuration, formatMoney, useNow } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, type IconName } from "../lib/core";
import { Popover } from "./popover";

export type AgentMonitorStepKind = "read" | "search" | "edit" | "run" | "think" | "web";
export type AgentMonitorStep = {
  id: string;
  /** Rename it once it is done, "Drafting" to "Drafted" */
  label: string;
  /** A plain icon for a step without a logo */
  kind?: AgentMonitorStepKind;
  /** The logo of the tool it used */
  icon?: ReactNode;
  state: "queued" | "running" | "done" | "failed";
  /** When it began, epoch ms */
  since?: number;
  /** How long it took, ms */
  took?: number;
  /** The tool's name */
  tool?: string;
  /** What happened, in a sentence */
  detail?: string;
  /** The command it ran or the place it touched */
  output?: string;
};
export type AgentMonitorProps = {
  state?: "idle" | "running" | "waiting" | "paused" | "finished" | "failed" | "cancelled";
  /** A name, a role or model, and a 14px logo */
  agent?: { name: string; role?: string; mark?: ReactNode };
  /** Every step, oldest first */
  steps?: AgentMonitorStep[];
  /** What the well says while running, in place of the running step */
  current?: { label: string; kind?: AgentMonitorStepKind; icon?: ReactNode };
  /** When the run began, epoch ms */
  since?: number;
  /** When it ended, epoch ms */
  until?: number;
  /** Time spent paused in ms, left out of the clock */
  pausedFor?: number;
  /** USD spent so far */
  cost?: number;
  /** What it needs your OK for while waiting: a short title and the exact command */
  ask?: { title: string; command?: string; icon?: ReactNode };
  /** Shown after "Finished in 19s" */
  outcome?: { added?: number; removed?: number; files?: number; note?: string };
  /** What went wrong, in a few words */
  error?: string;
  /** Enter does the same while the card has the focus */
  onAllow?: () => void;
  /** Escape does the same while the card has the focus */
  onDecline?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  /** Adds Log */
  onOpenLog?: () => void;
  /** Starts as the small bar */
  defaultFolded?: boolean;
  className?: string;
};

const TAG = { idle: ["Idle", "gray"], running: ["Running", "blue"], waiting: ["Needs you", "amber"], paused: ["Paused", "gray"], finished: ["Finished", "green"], failed: ["Failed", "red"], cancelled: ["Cancelled", "gray"] } as const;
const KIND: Record<AgentMonitorStepKind, IconName> = { read: "file", search: "search", edit: "pencil", run: "bolt", think: "bulb", web: "globe" };
const Logo = ({ step }: { step: { icon?: ReactNode; kind?: AgentMonitorStepKind } }) => <span className="ax-agent-monitor__logo">{step.icon ?? <Icon name={KIND[step.kind ?? "run"] ?? "bolt"} size={14} />}</span>;

export function AgentMonitor({ state = "idle", agent = { name: "Agent" }, steps: given = [], current, since, until, pausedFor = 0, cost, ask, outcome, error, onAllow, onDecline, onPause, onResume, onCancel, onRetry, onOpenLog, defaultFolded = false, className }: AgentMonitorProps) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null);
  const [folded, setFolded] = useState(defaultFolded), [open, setOpen] = useState<string | null>(null), [hot, setHot] = useState<string | null>(null), [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const busy = state === "running", ends = state === "finished" || state === "failed" || state === "cancelled";
  const clock = useNow((busy || state === "waiting") && until === undefined, 500), now = mounted ? clock : since ?? 0;
  const steps = given.filter((s, i) => given.findIndex((o) => o.id === s.id) === i), done = steps.filter((s) => s.state === "done" || s.state === "failed"), running = steps.find((s) => s.state === "running");
  const time = Number.isFinite(since) ? Math.max(0, (until ?? now) - since! - (pausedFor || 0)) : undefined;
  const took = (s: AgentMonitorStep) => (Number.isFinite(s.took) ? Math.max(0, s.took!) : s.state === "running" && Number.isFinite(s.since) ? Math.max(0, now - s.since!) : 0);
  const well = current ?? running, total = done.reduce((sum, s) => sum + took(s), 0) + (running ? took(running) : 0);
  const [word, tone] = TAG[state] ?? TAG.idle;
  const doing = state === "waiting" ? ask?.title ?? "Needs your OK" : state === "finished" ? `Finished${time !== undefined ? ` in ${formatDuration(time)}` : ""}` : state === "failed" ? error ?? "Something went wrong" : state === "cancelled" ? "Cancelled" : state === "idle" ? "Ready to start" : well?.label ?? "Getting ready";
  const label = `${agent.name}, ${word}: ${doing}`;
  const fold = (to: boolean) => { setFolded(to); setOpen(null); setTimeout(() => root.current?.querySelector<HTMLElement>("[data-fold]")?.focus()); };
  const point = (id: string, scroll = false) => { setHot(id); const row = scroll ? list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`) : null; if (row && list.current) list.current.scrollTop = Math.min(list.current.scrollTop, row.offsetTop) < row.offsetTop - 56 ? row.offsetTop - 56 : Math.min(list.current.scrollTop, row.offsetTop); };
  const keys = (e: KeyboardEvent) => {
    if (state !== "waiting" || folded || open) return;
    if (e.key === "Enter" && e.target === e.currentTarget && onAllow) { e.preventDefault(); onAllow(); }
    if (e.key === "Escape" && onDecline) { e.preventDefault(); onDecline(); }
  };
  const shown = (time !== undefined || Number.isFinite(cost)) && <span className={cx("ax-agent-monitor__bill ax-num", busy && "ax-shimmer")} suppressHydrationWarning>{time !== undefined && <span suppressHydrationWarning><span className="ax-sr">Time </span>{formatDuration(Math.floor(time / 1000) * 1000 || 0).replace("0ms", "0s").replace(/\.\ds$/, "s")}</span>}{Number.isFinite(cost) && <span><span className="ax-sr">Cost </span>{formatMoney(cost!)}</span>}</span>;

  if (folded) {
    const tools = [...done, ...(running ? [running] : [])].filter((s) => s.icon).slice(-5);
    return (
      <div ref={root} className={cx("ax ax-agent-monitor", className)}><Styles id="agent-monitor" css={css} /><AgentStyles />
        <button type="button" data-fold className="ax-agent-monitor__pill" aria-label={`${label}. Open`} onClick={() => fold(false)}>
          <span className="ax-agent-monitor__logo">{agent.mark ?? <Mark name={agent.name} size={16} />}</span>
          <span className={cx("ax-cut", busy && "ax-shimmer")}>{doing}</span>
          {tools.length > 0 && <span className="ax-agent-monitor__stack">{tools.map((s) => <span key={s.id} data-on={s.state === "running" || undefined}>{s.icon}<i>{s.label}{took(s) ? `, ${formatDuration(took(s))}` : ""}</i></span>)}</span>}
          {state === "running" ? time !== undefined && <span className="ax-num ax-shimmer" suppressHydrationWarning>{formatDuration(Math.floor(time / 1000) * 1000).replace("0ms", "0s").replace(/\.\ds$/, "s")}</span> : <Tag key={state} tone={tone} className="ax-agent-monitor__roll">{state === "finished" && <Icon name="check" size={12} />}{word}</Tag>}
        </button><Live>{state === "running" ? "" : label}</Live></div>
    );
  }
  return (
    <div ref={root} className={cx("ax ax-agent-monitor", className)} role="region" aria-label={label} tabIndex={state === "waiting" ? 0 : -1} onKeyDown={keys}>
      <Styles id="agent-monitor" css={css} /><AgentStyles />
      <div className="ax-card ax-agent-monitor__card">
        <header><span className="ax-agent-monitor__logo">{agent.mark ?? <Mark name={agent.name} size={16} />}</span><b className="ax-cut">{agent.name}</b>{agent.role && <span className="ax-muted ax-cut">{agent.role}</span>}{steps.length > 0 && <span className="ax-num ax-muted">{done.length}/{steps.length}</span>}<AxButton square data-fold aria-label="Fold away" onClick={() => fold(true)}><Icon name="chevron" size={15} style={{ rotate: "180deg" }} /></AxButton></header>
        <div className="ax-agent-monitor__well" data-state={state}>
          <div key={`${state}${well?.label}`} className="ax-agent-monitor__roll">
            {state === "waiting" ? <><Logo step={{ icon: ask?.icon, kind: "run" }} /><span className="ax-agent-monitor__ask"><b className="ax-cut">{doing}</b>{ask?.command && <code className="ax-cut" title={ask.command}>{ask.command}</code>}</span></>
              : state === "running" || state === "paused" ? <><Logo step={well ?? { kind: "think" }} /><span className={cx("ax-cut", busy && "ax-shimmer")} title={doing}>{doing}</span>{!current && running?.since !== undefined && <span className="ax-num ax-muted" suppressHydrationWarning>{formatDuration(took(running))}</span>}</>
              : <><span className="ax-agent-monitor__logo" data-tone={tone}><Icon name={state === "finished" ? "check" : state === "failed" ? "alert" : state === "cancelled" ? "stop" : "target"} size={15} /></span><span className="ax-cut" title={doing}>{doing}</span>{state === "finished" && outcome && <span className="ax-agent-monitor__outcome ax-num ax-cut">{outcome.added !== undefined && <ins>+{outcome.added}</ins>}{outcome.removed !== undefined && <del>−{outcome.removed}</del>}{outcome.files !== undefined && <span>{outcome.files} {outcome.files === 1 ? "file" : "files"}</span>}{outcome.note && <span className="ax-cut" title={outcome.note}>{outcome.note}</span>}</span>}</>}
          </div>
        </div>
        {(done.length > 0 || running) && <div className="ax-agent-monitor__strip" data-state={state} role="img" aria-label={`Time by step: ${[...done, ...(running ? [running] : [])].map((s) => `${s.label} ${formatDuration(took(s))}`).join(", ")}`} data-hot={!!(hot || open) || undefined}>
          {done.map((s) => <i key={s.id} data-state={s.state} data-on={(open ?? hot) === s.id || undefined} title={s.label} onPointerEnter={() => point(s.id, true)} onPointerLeave={() => setHot(null)} onClick={() => { point(s.id, true); setOpen(open === s.id ? null : s.id); }} style={{ flexGrow: Math.max(took(s), total * 0.025, 1) }} />)}
          {running && <i data-state="running" data-still={!busy || undefined} style={{ flexGrow: Math.max(took(running), total * 0.04, 1) }} />}{state === "waiting" && <i data-state="waiting" />}
        </div>}
        {done.length > 0 && <ul ref={list} className="ax-agent-monitor__list" aria-label="Finished steps" tabIndex={done.length > 3 ? 0 : undefined} data-more={done.length > 3 || undefined} data-hot={!!(hot || open) || undefined}>
          {[...done].reverse().map((s) => <li key={s.id} data-id={s.id} data-on={(open ?? hot) === s.id || undefined}>
            <button type="button" id={`${uid}${s.id}`} aria-expanded={open === s.id} aria-haspopup="dialog" onPointerEnter={() => setHot(s.id)} onPointerLeave={() => setHot(null)} onClick={() => setOpen(open === s.id ? null : s.id)}><Logo step={s} /><span className="ax-cut" title={s.label}>{s.label}</span>{s.state === "failed" && <Icon name="close" size={13} className="ax-agent-monitor__bad" aria-label="Failed" />}<span className="ax-num ax-muted">{formatDuration(took(s))}</span></button>
            <Popover open={open === s.id} onClose={() => setOpen(null)} width={280} focusOnOpen aria-label={s.label}><div className="ax-agent-monitor__info"><header><Logo step={s} /><b>{s.label}</b><AxButton square aria-label="Close" onClick={() => setOpen(null)}><Icon name="close" size={14} /></AxButton></header>{s.detail && <p>{s.detail}</p>}{s.output && <code>{s.output}</code>}<p className="ax-num ax-muted">{[s.tool, s.state === "failed" ? "Failed" : "Done", formatDuration(took(s))].filter(Boolean).join(", ")}</p></div></Popover>
          </li>)}
        </ul>}
        <footer><Tag key={state} tone={tone} className="ax-agent-monitor__roll">{word}</Tag>{shown}<span key={`c${state}`} className="ax-agent-monitor__controls">
          {onOpenLog && <AxButton onClick={onOpenLog}>Log</AxButton>}
          {state === "waiting" && <>{onDecline && <AxButton tone="secondary" onClick={onDecline}>Decline</AxButton>}{onAllow && <AxButton tone="primary" onClick={onAllow}>Allow</AxButton>}</>}
          {busy && onPause && <AxButton square tone="secondary" aria-label="Pause" onClick={onPause}><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12" /></svg></AxButton>}
          {state === "paused" && onResume && <AxButton square tone="secondary" aria-label="Resume" onClick={onResume}><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5.500v13l10.500-6.500z" /></svg></AxButton>}
          {(busy || state === "paused") && onCancel && <AxButton square tone="secondary" aria-label="Cancel" onClick={onCancel}><Icon name="close" size={14} /></AxButton>}
          {state === "failed" && onRetry && <AxButton tone="secondary" onClick={onRetry}>Try again</AxButton>}
        </span></footer>
      </div>
      <Live>{state === "running" ? (well?.label ?? "") : label}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-monitor { width: 100%; max-width: 340px; container-type: inline-size; border-radius: var(--x-rl); }
.ax-agent-monitor__card { padding: 0 12px; }
.ax-agent-monitor__card > header { display: flex; align-items: center; gap: 8px; height: 42px; min-width: 0; }
.ax-agent-monitor__card > header b { font-weight: 550; flex: 0 1 auto; }
.ax-agent-monitor__card > header .ax-muted { font-size: 12px; }
.ax-agent-monitor__card > header .ax-num { margin-left: auto; flex: none; }
.ax-agent-monitor__card > header .ax-btn { flex: none; margin: 0 -6px 0 auto; }
.ax-agent-monitor__card > header .ax-num + .ax-btn { margin-left: 0; }
.ax-agent-monitor__logo { display: grid; place-items: center; width: 16px; height: 16px; flex: none; color: var(--x-muted); }
.ax-agent-monitor__logo[data-tone="green"] { color: var(--x-green); }
.ax-agent-monitor__logo[data-tone="red"] { color: var(--x-red); }
.ax-agent-monitor__well { overflow: hidden; border-radius: var(--x-r); background: var(--x-subtle); transition: background .3s; }
.ax-agent-monitor__well[data-state="waiting"] { background: color-mix(in srgb, var(--x-amber) 10%, var(--x-surface)); }
.ax-agent-monitor__well > div { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 10px; min-width: 0; }
.ax-agent-monitor__well > div > .ax-num { margin-left: auto; padding-left: 4px; font-size: 12px; flex: none; }
.ax-agent-monitor__roll { animation: ax-agent-monitor-roll .35s var(--x-ease); }
.ax-agent-monitor__ask { display: grid; min-width: 0; padding: 8px 0; line-height: 18px; }
.ax-agent-monitor__ask b { font-weight: 550; }
.ax-agent-monitor :is(.ax-agent-monitor__ask, .ax-agent-monitor__info) code { font: 12px/18px var(--x-mono, ui-monospace, monospace); color: var(--x-muted); }
.ax-agent-monitor__well > div > .ax-agent-monitor__outcome { display: flex; gap: 6px; flex: 0 1 auto; color: var(--x-muted); }
.ax-agent-monitor__outcome > * { text-decoration: none; }
.ax-agent-monitor__outcome ins { color: color-mix(in srgb, var(--x-green) 80%, var(--x-ink)); }
.ax-agent-monitor__outcome del { color: var(--x-danger); }
.ax-agent-monitor__strip { display: flex; gap: 2px; height: 18px; padding: 6px 1px; margin-top: 4px; }
.ax-agent-monitor__strip i { position: relative; flex: 1 1 3px; min-width: 3px; border-radius: 2px; background: var(--x-faint); opacity: .75; overflow: hidden; transition: flex-grow .5s linear, opacity .2s, background .4s; cursor: pointer; }
.ax-agent-monitor__strip[data-hot] i:not([data-on]) { opacity: .3; }
.ax-agent-monitor__strip i[data-on] { opacity: 1; background: var(--x-ink); }
.ax-agent-monitor__strip[data-state="finished"] i { background: var(--x-green); }
.ax-agent-monitor__strip i[data-state="failed"] { background: var(--x-red); }
.ax-agent-monitor__strip i[data-state="running"] { background: var(--x-blue); opacity: 1; cursor: default; }
.ax-agent-monitor__strip i[data-state="running"]:not([data-still])::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgb(255 255 255 / .55), transparent); animation: ax-agent-monitor-sheen 1.6s linear infinite; }
.ax-agent-monitor__strip i[data-state="waiting"] { flex: 0 0 14px; background: var(--x-amber); animation: ax-agent-monitor-breathe 1s ease-in-out infinite alternate; }
.ax-agent-monitor .ax-agent-monitor__list { position: relative; max-height: 84px; overflow: hidden auto; margin: 2px -6px 0; scrollbar-width: none; border-radius: var(--x-rs); }
.ax-agent-monitor__list[data-more] { mask-image: linear-gradient(#000 calc(100% - 18px), rgb(0 0 0 / .25)); }
.ax-agent-monitor__list li { animation: ax-agent-monitor-drop .35s var(--x-ease); transition: opacity .2s; }
.ax-agent-monitor__list[data-hot] li:not([data-on]) { opacity: .45; }
.ax-agent-monitor__list li > button { display: flex; align-items: center; gap: 8px; width: 100%; height: 28px; padding: 0 6px; border-radius: var(--x-rs); }
.ax-agent-monitor__list li > button:is(:hover, [aria-expanded="true"]) { background: var(--x-hover); }
.ax-agent-monitor__list li > button:focus-visible { outline-offset: -2px; }
.ax-agent-monitor__list li > button .ax-num { margin-left: auto; font-size: 12px; }
.ax-agent-monitor__bad { color: var(--x-red); flex: none; }
.ax-agent-monitor__card > footer { display: flex; align-items: center; gap: 9px; height: 46px; }
.ax-agent-monitor__bill { display: inline-flex; gap: 8px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-monitor__controls { display: flex; gap: 4px; margin-left: auto; animation: ax-in .25s var(--x-ease); }
.ax-agent-monitor .ax-agent-monitor__controls .ax-btn { height: 28px; font-size: 12px; }
.ax-agent-monitor .ax-agent-monitor__controls .ax-btn[data-square] { width: 28px; }
.ax-agent-monitor__info { display: grid; gap: 7px; font-size: 12px; line-height: 18px; }
.ax-agent-monitor__info > header { display: flex; align-items: center; gap: 8px; }
.ax-agent-monitor__info > header b { flex: 1; min-width: 0; font-size: 13px; font-weight: 550; }
.ax-agent-monitor__info code { padding: 6px 8px; border-radius: var(--x-rs); background: var(--x-subtle); overflow-wrap: anywhere; }
.ax-agent-monitor__pill { display: flex; align-items: center; gap: 9px; width: 100%; height: 40px; padding: 0 11px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 13px; text-align: left; animation: ax-in .25s var(--x-ease); }
.ax-agent-monitor__pill > .ax-cut { flex: 1; }
.ax-agent-monitor__pill > .ax-num { font-size: 12px; }
.ax-agent-monitor__stack { display: flex; flex: none; }
.ax-agent-monitor__stack > span { position: relative; display: grid; place-items: center; width: 20px; height: 20px; border-radius: var(--x-rs); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); transition: transform .2s var(--x-ease); animation: ax-in .3s var(--x-ease); }
.ax-agent-monitor__stack > span + span { margin-left: -6px; }
.ax-agent-monitor__stack > span:not([data-on]):not(:hover) > :first-child { opacity: .5; }
.ax-agent-monitor__stack > span:hover { transform: translateY(-3px); z-index: 1; }
.ax-agent-monitor__stack i { position: absolute; bottom: calc(100% + 6px); right: -20px; padding: 3px 7px; border-radius: var(--x-rs); font-size: 12px; font-style: normal; white-space: nowrap; color: var(--x-surface); background: var(--x-ink); opacity: 0; pointer-events: none; transition: opacity .15s; }
.ax-agent-monitor__stack > span:hover i { opacity: 1; }
@keyframes ax-agent-monitor-roll { from { opacity: 0; transform: translateY(12px); } }
@keyframes ax-agent-monitor-drop { from { opacity: 0; margin-top: -28px; } }
@keyframes ax-agent-monitor-sheen { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes ax-agent-monitor-breathe { to { opacity: .35; } }
`;
