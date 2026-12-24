"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, clamp, formatDuration, roveKeys, useNow } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useControllable, useInView, useReducedMotion, useWidth, type IconName } from "../lib/core";
import { Popover } from "./popover";

export type QueueJob = {
  id: string;
  name: string;
  /** An LLM call, a tool call, a sub-agent or a person's review */
  kind: "llm" | "tool" | "agent" | "human";
  /** Going back to queued with a higher attempt is a retry */
  status: "queued" | "running" | "done" | "failed";
  enqueuedAt: number;
  /** high goes past the others to the front */
  priority?: "high" | "normal" | "low";
  startedAt?: number;
  endedAt?: number;
  /** Id of the worker that runs it */
  worker?: string;
  /** 0 to 1 while it runs */
  progress?: number;
  /** Expected run time in ms, when there is no progress */
  estimate?: number;
  attempt?: number;
  maxAttempts?: number;
  detail?: string;
  icon?: ReactNode;
  error?: string;
};
export type QueueWorker = { id: string; name: string; detail?: string; icon?: ReactNode };
export type AgentQueueProps = {
  /** Waiting, running and recently finished jobs */
  jobs: QueueJob[];
  /** The slots; their number is the concurrency */
  workers: QueueWorker[];
  /** The clock, on the scale of the job times; Date.now when left out */
  now?: number;
  /** Stretches in which the provider holds the jobs back */
  rateLimits?: { from: number; until: number; label?: string }[];
  paused?: boolean;
  /** Adds Pause and Resume */
  onPausedChange?: (paused: boolean) => void;
  /** Adds a stepper for the number of workers */
  onConcurrencyChange?: (workers: number) => void;
  minConcurrency?: number;
  maxConcurrency?: number;
  /** A depth that means trouble: a dashed line on the chart */
  backpressure?: number;
  /** How far back the chart looks, in ms */
  window?: number;
  /** Counts since the start, when jobs only holds the recent ones */
  totals?: { done?: number; failed?: number };
  /** The job whose card is open */
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, job?: QueueJob) => void;
  /** Adds "Move to front" to a waiting job's card */
  onPromote?: (job: QueueJob) => void;
  /** Adds "Cancel" to the card of a waiting or running job */
  onCancel?: (job: QueueJob) => void;
  title?: string;
  /** The queue's name, muted next to the title */
  name?: string;
  className?: string;
};

const KIND: Record<QueueJob["kind"], [string, IconName]> = { llm: ["LLM call", "bulb"], tool: ["Tool call", "settings"], agent: ["Sub-agent", "swap"], human: ["Human review", "user"] };
const RANK = { high: 0, normal: 1, low: 2 };
const useSafeLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
const NONE: { from: number; until: number; label?: string }[] = [];

/** Numbers that ease to their new values in one frame loop, which sleeps once they are there; `still` jumps */
function useEased(goal: number[], still: boolean) {
  const [shown, setShown] = useState(goal), at = useRef(goal), key = goal.join();
  useEffect(() => {
    if (still || typeof requestAnimationFrame === "undefined") { at.current = goal; setShown(goal); return; }
    let frame = 0, before = performance.now();
    const step = (t: number) => {
      const k = 1 - Math.exp(-Math.max(0, t - before) / 110); before = t;
      at.current = goal.map((g, i) => { const v = at.current[i] ?? g; return Math.abs(g - v) <= Math.max(0.02, Math.abs(g) * 0.002) ? g : v + (g - v) * k; });
      setShown(at.current);
      if (at.current.some((v, i) => v !== goal[i])) frame = requestAnimationFrame(step);
    };
    if (goal.some((g, i) => g !== at.current[i])) frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key, still]); // eslint-disable-line react-hooks/exhaustive-deps
  return still ? goal : shown;
}

export function AgentQueue({ jobs: given, workers, now: nowProp, rateLimits = NONE, paused = false, onPausedChange, onConcurrencyChange, minConcurrency = 1, maxConcurrency = 8, backpressure, window: span = 120_000, totals, openId, defaultOpenId = null, onOpenChange, onPromote, onCancel, title = "Queue", name, className }: AgentQueueProps) {
  const root = useRef<HTMLDivElement>(null), flow = useRef<HTMLDivElement>(null), anchor = useRef<HTMLElement | null>(null);
  const reduced = useReducedMotion(), seen = useInView(root), width = useWidth(root, 720), [mounted, setMounted] = useState(false), [tab, setTab] = useState<string | null>(null);
  useEffect(() => setMounted(true), []);
  const jobs = given.filter((j, i) => given.findIndex((o) => o.id === j.id) === i);
  const work = jobs.some((j) => j.status === "queued" || j.status === "running"), clock = useNow(nowProp === undefined && work && seen, 250);
  const now = nowProp ?? (mounted ? clock : Math.max(0, ...jobs.map((j) => j.endedAt ?? j.startedAt ?? j.enqueuedAt).filter(Number.isFinite)));
  const [open, setOpen] = useControllable<string | null>(openId, defaultOpenId, (id) => onOpenChange?.(id, jobs.find((j) => j.id === id)));
  const queued = jobs.filter((j) => j.status === "queued").sort((a, b) => RANK[a.priority ?? "normal"] - RANK[b.priority ?? "normal"] || a.enqueuedAt - b.enqueuedAt), running = jobs.filter((j) => j.status === "running");
  const recent = (s: "done" | "failed") => jobs.filter((j) => j.status === s).sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0)), done = recent("done"), failed = recent("failed");
  // A job without a known worker takes the first free slot, so nothing that runs is ever hidden
  const spare = running.filter((j) => !workers.some((w) => w.id === j.worker)), slots = workers.map((w) => ({ w, list: running.filter((j) => j.worker === w.id) }));
  spare.forEach((j) => { const slot = slots.find((s) => !s.list.length) ?? slots[0]; slot?.list.push(j); });
  const limit = rateLimits.find((r) => now >= r.from && now < r.until), held = !!limit || paused;
  const lost = (j: QueueJob) => rateLimits.reduce((sum, r) => sum + Math.max(0, Math.min(now, r.until) - Math.max(j.startedAt ?? now, r.from)), 0);
  const share = (j: QueueJob) => (Number.isFinite(j.progress) ? clamp(j.progress!, 0, 1) : j.estimate && j.startedAt !== undefined ? clamp((now - j.startedAt - lost(j)) / j.estimate, 0, 0.96) : null);
  const waited = (j: QueueJob) => Math.max(0, (j.startedAt ?? (j.status === "queued" ? now : j.endedAt ?? now)) - j.enqueuedAt), ran = (j: QueueJob) => (j.startedAt === undefined ? undefined : Math.max(0, (j.endedAt ?? now) - j.startedAt));

  // Every job keeps its place on screen as its id: wherever it lands next, it glides there
  const spots = useRef(new Map<string, { x: number; y: number; status: string }>()), order = [...queued, ...running, ...done.slice(0, 3), ...failed.slice(0, 3)].map((j) => `${j.id}${j.status}${j.worker ?? ""}`).join("\n");
  useSafeLayout(() => {
    const box = flow.current?.getBoundingClientRect(), next = new Map<string, { x: number; y: number; status: string }>(); if (!box) return;
    flow.current!.querySelectorAll<HTMLElement>("[data-job]").forEach((el) => {
      const r = el.getBoundingClientRect(), id = el.dataset.job!, at = { x: r.left - box.left, y: r.top - box.top, status: el.dataset.status! }, was = spots.current.get(id); next.set(id, at);
      if (was && !reduced && (Math.abs(was.x - at.x) > 1 || Math.abs(was.y - at.y) > 1)) el.animate([{ transform: `translate(${was.x - at.x}px, ${was.y - at.y}px)`, zIndex: 3 }, { transform: "none", zIndex: 3 }], { duration: was.status === at.status ? 320 : 480, easing: "cubic-bezier(.3,.9,.3,1)" });
    });
    spots.current = next;
  }, [order, width >= 600]);

  const depth = useMemo(() => {
    const from = now - span, at = (t: number) => jobs.reduce((n, j) => n + (j.enqueuedAt <= t && (j.startedAt ?? j.endedAt ?? Infinity) > t ? 1 : 0), 0);
    return Array.from({ length: 61 }, (_, i) => at(from + (span * i) / 60));
  }, [now, span, given]); // eslint-disable-line react-hooks/exhaustive-deps
  const peak = Math.max(...depth), average = depth.reduce((a, b) => a + b, 0) / 61, over = backpressure !== undefined && queued.length > backpressure;
  const ended = [...done, ...failed].filter((j) => (j.endedAt ?? 0) > now - 60_000).length, starts = jobs.filter((j) => j.startedAt !== undefined || j.status === "queued"), wait = starts.length ? starts.reduce((s, j) => s + waited(j), 0) / starts.length : undefined;
  const [easedWaiting, easedRunning, easedWait, easedEnded, top] = useEased([queued.length, running.length, wait ?? 0, ended, Math.max(4, peak, backpressure ?? 0) * 1.15], reduced || !seen || !mounted);
  const y = (d: number) => 100 - (d / top) * 100, line = depth.map((d, i) => `${i ? `H${(i / 60) * 600}V` : "M0 "}${y(d)}`).join("");

  const state = { limited: !!limit, over, failed: failed.map((j) => j.id), tries: Object.fromEntries(jobs.map((j) => [j.id, j.attempt ?? 1])) }, last = useRef(state), [said, setSaid] = useState("");
  useEffect(() => {
    const was = last.current, news: string[] = []; last.current = state;
    if (state.limited !== was.limited) news.push(state.limited ? `Rate limited${limit?.label ? `, ${limit.label}` : ""}` : "The rate limit is over");
    if (state.over !== was.over) news.push(state.over ? `The backlog is over ${backpressure}` : "The backlog is back under its limit");
    for (const j of failed) if (!was.failed.includes(j.id)) news.push(`${j.name} failed${j.error ? `, ${j.error}` : ""}`);
    for (const j of queued) if (was.tries[j.id] && (j.attempt ?? 1) > was.tries[j.id]) news.push(`${j.name} is tried again`);
    if (news.length) setSaid(news.join(". "));
  }, [JSON.stringify(state)]); // eslint-disable-line react-hooks/exhaustive-deps

  const walk = [...slots.flatMap((s) => s.list), ...queued, ...done.slice(0, 3), ...failed.slice(0, 3)], stop = walk.some((j) => j.id === tab) ? tab : walk[0]?.id, current = jobs.find((j) => j.id === open);
  const job = (j: QueueJob, place?: number) => {
    const p = j.status === "running" ? share(j) : null, tries = (j.attempt ?? 1) > 1, time = j.status === "queued" ? waited(j) : ran(j) ?? 0;
    return <button key={j.id} type="button" data-rove data-job={j.id} data-kind={j.kind} data-status={j.status} data-held={(j.status === "running" && held) || undefined} aria-expanded={open === j.id} aria-haspopup="dialog" tabIndex={j.id === stop ? 0 : -1} onFocus={() => setTab(j.id)} onClick={(e) => { anchor.current = e.currentTarget; setOpen(open === j.id ? null : j.id); }} suppressHydrationWarning
      aria-label={[j.name, KIND[j.kind]?.[0], j.status === "queued" ? `waiting ${formatDuration(time)}, ${place! + 1} in line` : j.status === "running" ? `running ${formatDuration(time)}${p !== null ? `, ${Math.round(p * 100)}%` : ""}${held ? ", held back" : ""}` : j.status === "done" ? "done" : `failed${j.error ? `, ${j.error}` : ""}`, j.priority && j.priority !== "normal" && `${j.priority} priority`, tries && `attempt ${j.attempt}${j.maxAttempts ? ` of ${j.maxAttempts}` : ""}`].filter(Boolean).join(", ")}>
      {j.status === "running" && <i className="ax-agent-queue__fill" data-sweep={p === null || undefined} style={{ width: p === null ? undefined : `${p * 100}%` }} />}
      <span className="ax-agent-queue__icon">{j.icon ?? <Icon name={(KIND[j.kind] ?? KIND.tool)[1]} size={13} />}</span><span className="ax-cut">{j.name}</span>
      {j.priority === "high" && j.status === "queued" && <Icon name="up" size={12} className="ax-agent-queue__high" />}{tries && <small className="ax-num">try {j.attempt}</small>}
      {(j.status === "queued" || j.status === "running") && <time className="ax-num" suppressHydrationWarning>{formatDuration(Math.floor(time / 1000) * 1000).replace("0ms", "0s").replace(/\.\ds$/, "s")}</time>}
    </button>;
  };
  const end = (kind: "done" | "failed", list: QueueJob[]) => <section className="ax-agent-queue__end" data-end={kind} aria-label={kind === "done" ? "Done" : "Failed"}><h3><Icon name={kind === "done" ? "check" : "close"} size={13} strokeWidth={2.2} />{kind === "done" ? "Done" : "Failed"} <b key={list.length} className="ax-num">{totals?.[kind] ?? list.length}</b></h3><div>{list.slice(0, 3).map((j) => job(j))}{!list.length && <p>None</p>}</div></section>;
  const n = workers.length;

  return (
    <div ref={root} className={cx("ax ax-agent-queue", className)}>
      <Styles id="agent-queue" css={css} /><AgentStyles />
      <div className="ax-card ax-agent-queue__card">
        <header><b>{title}</b>{name && <span className="ax-muted ax-cut">{name}</span>}{limit ? <Tag tone="amber"><span className="ax-num" suppressHydrationWarning>{limit.label ?? "Rate limited"}, {Math.max(0, Math.ceil((limit.until - now) / 1000))}s</span></Tag> : paused && <Tag>Paused</Tag>}
          <span className="ax-agent-queue__controls">{onConcurrencyChange && <span className="ax-agent-queue__stepper" role="group" aria-label="Workers"><AxButton square aria-label="Remove a worker" disabled={n <= minConcurrency} onClick={() => { onConcurrencyChange(n - 1); setSaid(`${n - 1} workers`); }}>−</AxButton><span className="ax-num">{n} {n === 1 ? "worker" : "workers"}</span><AxButton square aria-label="Add a worker" disabled={n >= maxConcurrency} onClick={() => { onConcurrencyChange(n + 1); setSaid(`${n + 1} workers`); }}>+</AxButton></span>}
            {onPausedChange && <AxButton tone="secondary" aria-pressed={paused} onClick={() => onPausedChange(!paused)}>{paused ? "Resume" : "Pause"}</AxButton>}</span></header>
        <dl className="ax-agent-queue__stats"><div data-over={over || undefined}><dt>Waiting{over && <span className="ax-sr">, over the limit of {backpressure}</span>}</dt><dd className="ax-num">{Math.round(easedWaiting)}</dd></div><div><dt>Running</dt><dd className="ax-num">{Math.round(easedRunning)}<small> of {n}</small></dd></div><div><dt>Average wait</dt><dd className="ax-num" suppressHydrationWarning>{wait === undefined ? "–" : formatDuration(Math.round(easedWait))}</dd></div><div><dt>Finished per min</dt><dd className="ax-num" suppressHydrationWarning>{Math.round(easedEnded)}</dd></div></dl>
        <div ref={flow} className="ax-agent-queue__flow" onKeyDown={roveKeys(flow, "both")}>
          <section className="ax-agent-queue__line" aria-label="Queue"><h3>Next up <b className="ax-num">{queued.length}</b></h3><div>{queued.map(job)}{!queued.length && <p>Nothing waits</p>}</div></section>
          <section className="ax-agent-queue__workers" aria-label="Workers"><h3>Workers</h3><div>{slots.map(({ w, list }) => <div key={w.id} className="ax-agent-queue__slot"><span className="ax-agent-queue__worker" title={[w.name, w.detail].filter(Boolean).join(", ")}>{w.icon ?? <PixelMark id={w.id} size={16} active={list.length > 0 && !held} />}<span className="ax-cut">{w.name}</span></span><div className="ax-agent-queue__rail">{list.map((j) => job(j))}{!list.length && <span>{paused ? "Paused" : "Free"}</span>}</div></div>)}{!n && <p>No workers</p>}</div></section>
          <div className="ax-agent-queue__ends">{end("done", done)}{end("failed", failed)}</div>
        </div>
        <figure role="img" aria-label={`Jobs waiting over the last ${formatDuration(span)}: ${queued.length} now, ${peak} at the peak, ${average.toFixed(1)} on average${rateLimits.length ? `, ${rateLimits.length} rate-limited ${rateLimits.length === 1 ? "stretch" : "stretches"}` : ""}`}>
          <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">{rateLimits.map((r, i) => { const x1 = clamp((r.from - now + span) / span, 0, 1) * 600, x2 = clamp((Math.min(r.until, now) - now + span) / span, 0, 1) * 600; return x2 > x1 && <rect key={i} x={x1} y="0" width={x2 - x1} height="100" />; })}<path d={`${line}V100H0Z`} className="ax-agent-queue__area" /><path d={line} data-over={over || undefined} />{backpressure !== undefined && <path d={`M0 ${y(backpressure)}H600`} className="ax-agent-queue__limit" />}</svg>
          {backpressure !== undefined && <span className="ax-num" style={{ top: `${y(backpressure) * 0.72}px` }}>{backpressure}</span>}
          <figcaption className="ax-num"><span>{formatDuration(span).replace(" 00s", "")} ago</span><span>Waiting</span><span>now</span></figcaption>
        </figure>
      </div>
      <Popover open={!!current} anchor={anchor} onClose={() => setOpen(null)} width={264} focusOnOpen aria-label={current?.name}>
        {current && <div className="ax-agent-queue__info"><header><b>{current.name}</b><AxButton square aria-label="Close" onClick={() => setOpen(null)}><Icon name="close" size={14} /></AxButton></header>{current.detail && <p>{current.detail}</p>}{current.error && <p data-bad>{current.error}</p>}
          <dl>{([["Kind", KIND[current.kind]?.[0]], ["Waited", formatDuration(waited(current))], ["Ran", ran(current) !== undefined && formatDuration(ran(current)!)], ["Worker", workers.find((w) => w.id === current.worker)?.name], ["Priority", current.priority && current.priority !== "normal" && current.priority], ["Attempt", (current.attempt ?? 1) > 1 && `${current.attempt}${current.maxAttempts ? ` of ${current.maxAttempts}` : ""}`]] as [string, ReactNode][]).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="ax-num" suppressHydrationWarning>{v}</dd></div>)}</dl>
          {((onPromote && current.status === "queued") || (onCancel && (current.status === "queued" || current.status === "running"))) && <div>{onPromote && current.status === "queued" && <AxButton tone="secondary" disabled={queued[0]?.id === current.id} onClick={() => { setOpen(null); onPromote(current); }}>Move to front</AxButton>}{onCancel && <AxButton tone="secondary" onClick={() => { setOpen(null); onCancel(current); }}>Cancel</AxButton>}</div>}</div>}
      </Popover>
      <Live>{said}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-queue { width: 100%; container-type: inline-size; }
.ax-agent-queue__card { padding: 0 14px; }
.ax-agent-queue__card > header { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 9px; min-height: 48px; padding: 9px 0; }
.ax-agent-queue__card > header > b { font-weight: 550; }
.ax-agent-queue__controls { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.ax-agent-queue__stepper { display: inline-flex; align-items: center; font-size: 12px; color: var(--x-muted); }
.ax-agent-queue .ax-agent-queue__controls .ax-btn { height: 28px; font-size: 12px; }
.ax-agent-queue .ax-agent-queue__controls .ax-btn[data-square] { width: 26px; font-size: 14px; }
.ax-agent-queue .ax-agent-queue__stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 0 -14px; padding: 10px 14px; border-block: 1px solid var(--x-border); }
.ax-agent-queue__stats dt { font-size: 12px; color: var(--x-muted); }
.ax-agent-queue__stats dd { margin: 0; font-size: 16px; line-height: 22px; font-weight: 550; }
.ax-agent-queue__stats small { font-size: 12px; font-weight: 400; color: var(--x-muted); }
.ax-agent-queue__stats [data-over] :is(dd, dt) { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
.ax-agent-queue__flow { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, .85fr); gap: 22px; padding: 12px 0 14px; }
.ax-agent-queue h3 { display: flex; align-items: center; gap: 5px; height: 20px; margin: 0 0 6px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-agent-queue h3 b { font-weight: 550; color: var(--x-ink); animation: ax-in .25s var(--x-ease); }
.ax-agent-queue__flow p { font-size: 12px; line-height: 30px; color: var(--x-muted); }
.ax-agent-queue__line > div { display: grid; align-content: start; gap: 5px; height: 206px; overflow: hidden auto; padding: 1px; margin: -1px; scrollbar-width: none; mask-image: linear-gradient(#000 calc(100% - 18px), transparent); }
.ax-agent-queue [data-job] { --tint: var(--ui-agqc-llm-edge, var(--x-purple)); --wash: var(--ui-agqc-llm-bg, color-mix(in srgb, var(--tint) 9%, var(--x-surface))); position: relative; display: flex; align-items: center; gap: 7px; width: 100%; height: 30px; flex: none; padding: 0 8px; overflow: hidden; border-radius: var(--x-r); font-size: 12px; text-align: left; background: var(--wash); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tint) 24%, transparent); animation: ax-agent-queue-drop .3s var(--x-ease); }
.ax-agent-queue [data-job][data-kind="tool"] { --tint: var(--ui-agqc-tool-edge, var(--aui-teal, #14a3a3)); --wash: var(--ui-agqc-tool-bg, color-mix(in srgb, var(--tint) 9%, var(--x-surface))); }
.ax-agent-queue [data-job][data-kind="agent"] { --tint: var(--ui-agqc-agent-edge, var(--x-muted)); --wash: var(--ui-agqc-agent-bg, color-mix(in srgb, var(--tint) 9%, var(--x-surface))); }
.ax-agent-queue [data-job][data-kind="human"] { --tint: var(--ui-agqc-human-edge, var(--x-blue)); --wash: var(--ui-agqc-human-bg, color-mix(in srgb, var(--tint) 9%, var(--x-surface))); }
.ax-agent-queue [data-job]:is(:hover, [aria-expanded="true"]) { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tint) 60%, transparent); }
.ax-agent-queue [data-job]:focus-visible { outline-offset: -2px; }
.ax-agent-queue [data-job] > :not(i) { position: relative; }
.ax-agent-queue__icon { display: grid; place-items: center; width: 14px; height: 14px; flex: none; color: color-mix(in srgb, var(--tint) 85%, var(--x-ink)); }
.ax-agent-queue [data-job] time { margin-left: auto; flex: none; color: var(--x-muted); }
.ax-agent-queue [data-job] small { flex: none; padding: 0 5px; border-radius: 4px; font-size: 11px; line-height: 16px; color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); background: color-mix(in srgb, var(--x-amber) 15%, transparent); }
.ax-agent-queue__high { flex: none; color: var(--x-danger); }
.ax-agent-queue__fill { position: absolute; inset: 0 auto 0 0; background: color-mix(in srgb, var(--tint) 22%, transparent); border-right: 2px solid var(--tint); transition: width .3s linear; }
.ax-agent-queue__fill::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 55%, transparent), transparent); animation: ax-agent-queue-sheen 1.8s linear infinite; }
.ax-agent-queue__fill[data-sweep] { width: 26%; animation: ax-agent-queue-sweep 1.6s ease-in-out infinite alternate; }
.ax-agent-queue [data-job][data-held] { --tint: var(--x-amber); --wash: color-mix(in srgb, var(--x-amber) 9%, var(--x-surface)); }
.ax-agent-queue [data-held] .ax-agent-queue__fill, .ax-agent-queue [data-held] .ax-agent-queue__fill::after { animation-play-state: paused; }
.ax-agent-queue [data-job][data-status="done"] { --tint: var(--x-green); --wash: var(--x-surface); animation: ax-agent-queue-landed .9s ease; }
.ax-agent-queue [data-job][data-status="failed"] { --tint: var(--x-red); --wash: var(--x-surface); animation: ax-agent-queue-shake .4s ease .45s; }
.ax-agent-queue__workers > div { display: grid; gap: 7px; }
.ax-agent-queue__slot { display: grid; grid-template-columns: 92px minmax(0, 1fr); align-items: center; gap: 9px; }
.ax-agent-queue__worker { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: 12px; }
.ax-agent-queue__rail { display: grid; gap: 4px; min-height: 30px; border-radius: var(--x-r); background: var(--x-subtle); }
.ax-agent-queue__rail > span { padding-left: 9px; font-size: 12px; line-height: 30px; color: var(--x-faint); }
.ax-agent-queue__ends { display: grid; align-content: start; gap: 10px; }
.ax-agent-queue__end > div { display: grid; gap: 4px; }
.ax-agent-queue__end[data-end="done"] h3 svg { color: var(--x-green); }
.ax-agent-queue__end[data-end="failed"] h3 svg { color: var(--x-red); }
.ax-agent-queue .ax-agent-queue__end [data-job] { height: 24px; box-shadow: none; padding: 0 6px; color: var(--x-muted); }
.ax-agent-queue .ax-agent-queue__end [data-job]:hover { background: var(--x-hover); }
.ax-agent-queue__end p { line-height: 24px; }
.ax-agent-queue figure { position: relative; height: 72px; margin: 0 -14px; padding-bottom: 22px; border-top: 1px solid var(--x-border); box-sizing: content-box; }
.ax-agent-queue figure svg { display: block; width: 100%; height: 100%; }
.ax-agent-queue figure path { fill: none; stroke: var(--x-blue); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.ax-agent-queue figure path[data-over] { stroke: var(--x-amber); }
.ax-agent-queue figure .ax-agent-queue__area { fill: color-mix(in srgb, var(--x-blue) 9%, transparent); stroke: none; }
.ax-agent-queue figure .ax-agent-queue__limit { stroke: var(--x-amber); stroke-width: 1; stroke-dasharray: 4 4; }
.ax-agent-queue figure rect { fill: color-mix(in srgb, var(--x-amber) 12%, transparent); }
.ax-agent-queue figure > span { position: absolute; right: 6px; margin-top: -8px; padding: 0 3px; font-size: 11px; line-height: 16px; color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); background: var(--x-surface); }
.ax-agent-queue figcaption { display: flex; justify-content: space-between; padding: 2px 14px 0; font-size: 11px; line-height: 18px; color: var(--x-muted); }
.ax-agent-queue__info { display: grid; gap: 7px; font-size: 12px; line-height: 18px; }
.ax-agent-queue__info > header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ax-agent-queue__info > header b { font-size: 13px; font-weight: 550; }
.ax-agent-queue__info p { color: var(--x-muted); }
.ax-agent-queue__info p[data-bad] { color: var(--x-danger); }
.ax-agent-queue__info dl { margin: 0; }
.ax-agent-queue__info dl > div { display: flex; justify-content: space-between; }
.ax-agent-queue__info dt { color: var(--x-muted); }
.ax-agent-queue__info dd { margin: 0; }
.ax-agent-queue__info > div { display: flex; gap: 6px; }
@keyframes ax-agent-queue-drop { from { opacity: 0; } }
@keyframes ax-agent-queue-landed { from { background: color-mix(in srgb, var(--x-green) 30%, var(--x-surface)); } }
@keyframes ax-agent-queue-shake { 25% { transform: translateX(-3px); } 50% { transform: translateX(3px); } 75% { transform: translateX(-2px); } }
@keyframes ax-agent-queue-sheen { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes ax-agent-queue-sweep { to { left: 74%; } }
@container (max-width: 599px) {
  .ax-agent-queue__flow { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .ax-agent-queue__line > div { height: auto; max-height: 178px; }
  .ax-agent-queue__ends { grid-template-columns: 1fr 1fr; }
  .ax-agent-queue__slot { grid-template-columns: 18px minmax(0, 1fr); }
  .ax-agent-queue__worker .ax-cut { display: none; }
  .ax-agent-queue .ax-agent-queue__stats { grid-template-columns: 1fr 1fr; }
}
@container (max-width: 439px) { .ax-agent-queue__controls { width: 100%; margin: 0; justify-content: space-between; } .ax-agent-queue__controls:empty { display: none; } }
`;
