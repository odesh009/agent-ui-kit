"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Live, Styles, cx, useControllable, useLatest } from "../lib/core";
import { AgentStyles, PixelMark, clamp, formatDuration } from "../lib/agent";

export type QueueJob = {
  id: string;
  title: string;
  /** What it is about, two lines */
  text?: string;
  /** A small glyph for the kind of job */
  icon?: ReactNode;
  /** How long it takes, in seconds */
  eta?: number;
  /** How many tool calls */
  tools?: number;
};
export type AgentTaskQueueProps = {
  /** In order, the one the agent is on first */
  jobs: QueueJob[];
  agent: { id?: string; name: string; color?: string };
  /** How far the front job is, 0–1 */
  progress?: number;
  /** Seconds the front job has run */
  elapsed?: number;
  /** Jobs done today */
  done?: number;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The new order after Run next or Remove; without it the list is read-only */
  onJobsChange?: (jobs: QueueJob[]) => void;
  /** True while someone points at the open list */
  onHoldChange?: (held: boolean) => void;
  /** Name of the queue for screen readers */
  label?: string;
  /** Extra class on the root */
  className?: string;
};

const CARD = 104, GAP = 8, PEEK = 9;
const spoken = (s: number) => { const t = Math.round(Math.max(0, s)), m = Math.floor(t / 60); return [m && `${m} minute${m === 1 ? "" : "s"}`, (t % 60 || !m) && `${t % 60} second${t % 60 === 1 ? "" : "s"}`].filter(Boolean).join(" "); };
const short = (s: number) => (s < 1 ? "0s" : formatDuration(Math.floor(s) * 1000).replace(".0s", "s"));
const good = (n?: number): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

export function AgentTaskQueue({ jobs: given, agent, progress = 0, elapsed, done, open: openProp, defaultOpen = false, onOpenChange, onJobsChange, onHoldChange, label = "Queue", className }: AgentTaskQueueProps) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const [held, setHeld] = useState(false);
  const [gone, setGone] = useState<{ job: QueueJob; at: number; run: number }[]>([]);
  const list = useId();
  const hold = useLatest(onHoldChange);
  const scroller = useRef<HTMLDivElement>(null);
  const jobs = given.filter((j, i) => given.findIndex((o) => o.id === j.id) === i);
  const share = clamp(Number.isFinite(progress) ? progress : 0, 0, 1), finished = share >= 1;
  const front = jobs[0], waiting = Math.max(0, jobs.length - 1);

  const pause = (next: boolean) => { if (next !== held) { setHeld(next); hold.current?.(next); } };
  useEffect(() => { if (!open || !jobs.length) pause(false); }, [open, jobs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const holding = useLatest(held);
  useEffect(() => () => { if (holding.current) hold.current?.(false); }, [hold, holding]);

  // Jobs that left stay for a moment to lift up and fade
  const before = useRef(jobs), run = useRef(0);
  const ids = jobs.map((j) => j.id).join("\n");
  useEffect(() => {
    const left = before.current.flatMap((job, at) => (jobs.some((j) => j.id === job.id) ? [] : [{ job, at, run: ++run.current }]));
    before.current = jobs;
    if (!left.length) return;
    setGone((old) => [...old, ...left]);
    const timer = setTimeout(() => setGone((old) => old.filter((g) => !left.includes(g))), 450);
    return () => clearTimeout(timer);
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = (job: QueueJob) => onJobsChange?.([jobs[0], job, ...jobs.slice(1).filter((j) => j !== job)]);
  const remove = (job: QueueJob) => {
    onJobsChange?.(jobs.filter((j) => j !== job));
    scroller.current?.focus();
  };
  const height = !jobs.length ? 72 : open ? jobs.length * (CARD + GAP) - GAP : CARD + Math.min(2, waiting) * PEEK;

  const card = (job: QueueJob, i: number, key: string, leaving = false) => {
    const now = i === 0;
    return (
      <li key={key} data-gone={leaving || undefined} data-front={now || undefined} aria-hidden={leaving || (!open && !now) || undefined} inert={leaving || (!open && !now)}
        style={{ "--y": `${open ? i * (CARD + GAP) : Math.min(i, 3) * PEEK}px`, "--s": open ? 1 : 1 - Math.min(i, 3) * 0.05, zIndex: leaving ? 90 : 50 - Math.min(i, 49), opacity: !leaving && !open && i > 2 ? 0 : undefined } as CSSProperties}>
        <div className="ax-agent-task-queue__title">
          {now ? (
            <span className="ax-agent-task-queue__ring" data-done={finished || undefined} aria-hidden="true">
              {finished ? <Icon name="check" size={11} strokeWidth={3} /> : <svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="7.500" /><circle cx="9" cy="9" r="7.500" pathLength={1} style={{ strokeDashoffset: 1 - share }} /></svg>}
            </span>
          ) : <span className="ax-agent-task-queue__icon" aria-hidden="true">{job.icon ?? <Icon name="list" size={14} />}</span>}
          <b className="ax-cut" title={job.title}>{job.title}</b>
          {open && !now && !leaving && onJobsChange && (
            <span className="ax-agent-task-queue__acts">
              {i > 1 && <button type="button" aria-label={`Run ${job.title} next`} title="Run next" onClick={() => next(job)}><Icon name="up" size={14} /></button>}
              <button type="button" aria-label={`Remove ${job.title}`} title="Remove" onClick={() => remove(job)}><Icon name="close" size={14} /></button>
            </span>
          )}
        </div>
        <p className="ax-muted">{job.text}</p>
        <div className="ax-agent-task-queue__foot ax-num ax-muted">
          {(good(job.eta) || (now && good(elapsed))) && (
            <span title={now && good(elapsed) ? `Running for ${spoken(elapsed)}${good(job.eta) ? ` of about ${spoken(job.eta)}` : ""}` : `Takes about ${spoken(job.eta!)}`}>
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><circle cx="12" cy="12" r="8.500" /><path d="M12 7.500V12l3 2" /></svg>
              {now && good(elapsed) ? `${short(elapsed)}${good(job.eta) ? ` / ${short(job.eta)}` : ""}` : short(job.eta!)}
            </span>
          )}
          {good(job.tools) && <span title={`${job.tools} tool call${job.tools === 1 ? "" : "s"}`}><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M14.500 6.500a4 4 0 015-1.200l-2.700 2.700.4 2 2 .4 2.300-2.300a4.300 4.300 0 01-6 4.700L8.300 20a2.100 2.100 0 01-3-3l7.200-7.200a4.300 4.300 0 012-3.300z" /></svg>{job.tools}<span className="ax-sr"> tool calls</span></span>}
          {now && <span className={finished ? undefined : held ? undefined : "ax-shimmer"} data-end="">{finished ? "Done" : held ? "Paused" : "Working now"}</span>}
        </div>
      </li>
    );
  };

  return (
    <section className={cx("ax ax-agent-task-queue", className)} aria-label={`${label} of ${agent.name}`} data-open={open || undefined}>
      <Styles id="agent-task-queue" css={css} /><AgentStyles />
      <div className="ax-agent-task-queue__head">
        <PixelMark id={agent.id ?? agent.name} color={agent.color ?? "blue"} size={20} active={!!front && !finished && !held} />
        <b className="ax-cut">{agent.name}</b>
        <span className="ax-muted ax-num"><span aria-hidden="true"><Roll n={waiting} /> waiting</span><span className="ax-sr">{waiting} job{waiting === 1 ? "" : "s"} waiting</span></span>
        {(jobs.length > 1 || open) && <AxButton aria-expanded={open} aria-controls={list} onClick={() => setOpen(!open)}>{open ? "Stack" : "Show all"}</AxButton>}
      </div>
      <div ref={scroller} tabIndex={-1} className="ax-agent-task-queue__cards" style={{ height }} onPointerEnter={() => open && pause(true)} onPointerMove={() => open && !held && pause(true)} onPointerLeave={() => pause(false)}
        onClick={(e) => { if (!open && jobs.length > 1 && !(e.target as Element).closest("button")) setOpen(true); }}>
        {!jobs.length && <p className="ax-agent-task-queue__empty ax-muted">Nothing in the queue</p>}
        <ol id={list}>{jobs.map((job, i) => card(job, i, job.id))}{gone.map((g) => card(g.job, g.at, `gone-${g.run}`, true))}</ol>
      </div>
      {(done !== undefined || held) && (
        <div className="ax-agent-task-queue__tail ax-muted ax-num">
          {done !== undefined && <span><span aria-hidden="true"><Roll n={done} /> done today</span><span className="ax-sr">{done} jobs done today</span></span>}
          {held && <span className="ax-in">Paused while you look</span>}
        </div>
      )}
      <Live>{front ? (finished ? `${front.title} is done` : `${agent.name} is on ${front.title}`) : "The queue is empty"}</Live>
    </section>
  );
}

/** Digits that roll when they change */
const Roll = ({ n }: { n: number }) => <span className="ax-agent-task-queue__roll">{[...(Number.isFinite(n) ? n : 0).toLocaleString("en-US")].map((d, i, all) => <span key={`${all.length - i}${d}`}>{d}</span>)}</span>;

const css = /* css */ `
.ax-agent-task-queue { width: 100%; max-width: 360px; }
.ax-agent-task-queue__head { display: flex; align-items: center; gap: 8px; height: 28px; margin-bottom: 8px; padding-inline-start: 4px; }
.ax-agent-task-queue__head b, .ax-agent-task-queue__title b { font-weight: 600; }
.ax-agent-task-queue__head > span { flex: 1; font-size: 12px; white-space: nowrap; }
.ax-agent-task-queue__cards { position: relative; transition: height .42s var(--x-ease); outline: 0; }
.ax-agent-task-queue:not([data-open]) .ax-agent-task-queue__cards:has(li + li) { cursor: pointer; }
.ax-agent-task-queue li { position: absolute; inset: 0 0 auto; height: ${CARD}px; padding: 11px 13px 10px; display: flex; flex-direction: column; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); transform: translateY(var(--y)) scale(var(--s)); transform-origin: 50% 100%; transition: transform .42s var(--x-ease), opacity .3s; animation: ax-agent-task-queue-new .4s var(--x-ease); }
.ax-agent-task-queue li[data-gone] { animation: ax-agent-task-queue-gone .42s var(--x-ease) forwards; pointer-events: none; }
.ax-agent-task-queue:not([data-open]) li:not([data-front]) > * { opacity: 0; }
.ax-agent-task-queue li > * { transition: opacity .25s; }
.ax-agent-task-queue__title { display: flex; align-items: center; gap: 8px; height: 20px; }
.ax-agent-task-queue__title b { flex: 1; }
.ax-agent-task-queue__icon { display: grid; place-items: center; width: 18px; height: 18px; flex: none; color: var(--x-muted); }
.ax-agent-task-queue__icon svg { width: 15px; height: 15px; }
.ax-agent-task-queue__ring { width: 18px; height: 18px; flex: none; display: grid; place-items: center; }
.ax-agent-task-queue__ring > svg { transform: rotate(-90deg); }
.ax-agent-task-queue__ring circle { fill: none; stroke-width: 2.5; stroke: color-mix(in srgb, var(--x-blue) 20%, transparent); }
.ax-agent-task-queue__ring circle + circle { stroke: var(--x-blue); stroke-linecap: round; stroke-dasharray: 1 2; transition: stroke-dashoffset .5s linear; }
.ax-agent-task-queue__ring[data-done] { border-radius: 50%; background: color-mix(in srgb, var(--x-green) 18%, transparent); color: var(--x-green); animation: ax-agent-task-queue-pop .35s var(--x-ease); }
.ax-agent-task-queue__ring[data-done] > svg { transform: none; stroke-dasharray: 30; animation: ax-agent-task-queue-check .4s .1s ease-out both; }
.ax-agent-task-queue li p { flex: 1; margin-top: 4px; font-size: 12px; line-height: 17px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; max-height: 34px; }
.ax-agent-task-queue__foot { display: flex; align-items: center; gap: 12px; margin-top: auto; font-size: 12px; line-height: 16px; }
.ax-agent-task-queue__foot > span:not([data-end]) { display: inline-flex; align-items: center; gap: 4px; }
.ax-agent-task-queue__foot [data-end] { margin-inline-start: auto; }
.ax-agent-task-queue__foot svg { fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
.ax-agent-task-queue__acts { display: flex; margin-inline-end: -6px; opacity: 0; transition: opacity .15s; }
.ax-agent-task-queue li:is(:hover, :focus-within) .ax-agent-task-queue__acts { opacity: 1; }
.ax-agent-task-queue__acts button { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; color: var(--x-muted); }
.ax-agent-task-queue__acts button:hover { background: var(--x-subtle); color: var(--x-ink); }
.ax-agent-task-queue__empty { display: grid; place-items: center; height: 100%; border-radius: var(--x-rl); border: 1px dashed var(--x-border2); font-size: 12px; }
.ax-agent-task-queue__tail { display: flex; justify-content: space-between; gap: 8px; margin-top: 9px; padding-inline: 4px; font-size: 12px; }
.ax-agent-task-queue__roll { display: inline-flex; overflow: hidden; vertical-align: bottom; }
.ax-agent-task-queue__roll > span { animation: ax-agent-task-queue-roll .35s var(--x-ease); }
@keyframes ax-agent-task-queue-new { from { opacity: 0; } }
@keyframes ax-agent-task-queue-gone { to { opacity: 0; transform: translateY(calc(var(--y) - 26px)) scale(.98); } }
@keyframes ax-agent-task-queue-pop { from { transform: scale(.5); opacity: 0; } }
@keyframes ax-agent-task-queue-check { from { stroke-dashoffset: 30; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-task-queue-roll { from { transform: translateY(90%); opacity: 0; } }
@media (hover: none) { .ax-agent-task-queue__acts { opacity: 1; } .ax-agent-task-queue__acts button { width: 34px; height: 34px; } }
`;
