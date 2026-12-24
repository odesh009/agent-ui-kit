"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Button } from "../components/button";
import { SegmentedControl } from "../components/segmented-control";
import { clamp, Dot, formatCompact, formatDuration, formatMoney, PixelMark, toneColor, useNow, type Tone } from "../lib/agent";
import { cx, Icon, Live, moveIndex, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, Loading, Page, PageHeader, PageTabs, PageToolbar, Skeleton, SkeletonDetail, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Executions – every run of a team of agents as a bar on one shared timeline. The panel decides, retries and follows a run.
 */

export type AexAgent = { id: string; name: string; /** A tone name or any CSS color */ color?: string; model?: string };
export type AexStatus = "done" | "running" | "waiting" | "failed" | "queued" | "blocked" | "canceled";
export type AexRun = {
  id: string;
  title: string;
  /** Id of the agent */
  agent: string;
  /** What started it, e.g. "Schedule" */
  trigger?: string;
  /** Epoch ms */
  start: number;
  end?: number;
  status: AexStatus;
  /** 0 to 1 */
  progress?: number;
  /** Ids of the runs it needs first */
  dependsOn?: string[];
  cost?: number;
  tokens?: number;
  steps?: number;
  error?: string;
  /** What it asks you while it waits */
  ask?: string;
  /** In words, what holds it up */
  blockedBy?: string;
  activity?: { text: string; at: number }[];
};
export type AgentExecutionsScreenProps = {
  /** The team of agents in the head */
  title?: string;
  /** The agents */
  agents?: AexAgent[];
  /** The runs. Left out, a sample of five agents that plays on while Live is on. Pass a stable array (state) */
  runs?: AexRun[];
  /** Where the now line stands, epoch ms; the clock when left out */
  now?: number;
  /** The run open when the screen starts */
  defaultOpen?: string | null;
  /** Yes to a run that waits on you */
  onApprove?: (run: AexRun) => void;
  /** No to a run that waits on you */
  onReject?: (run: AexRun) => void;
  /** Retry a failed run */
  onRetry?: (run: AexRun) => void;
  /** Run now in the head */
  onRunNow?: () => void;
  /** Gray rows, bars and panel */
  loading?: boolean;
  /** Nothing has run yet */
  empty?: boolean;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const AGENTS: AexAgent[] = [{ id: "triage", name: "Triage", color: "blue", model: "Claude Haiku" }, { id: "replies", name: "Replies", color: "purple", model: "Claude Sonnet" }, { id: "billing", name: "Billing", color: "amber", model: "Claude Sonnet" }, { id: "docs", name: "Docs", color: "teal", model: "Gemini Pro" }, { id: "reports", name: "Reports", color: "pink", model: "Claude Opus" }];
const T0 = new Date(2026, 5, 9, 14, 30).getTime();
const m = (minutes: number) => T0 + minutes * 60_000;
const SAMPLE: AexRun[] = [
  { id: "t1", title: "Sort 212 new tickets", agent: "triage", trigger: "Schedule", start: m(-27), end: m(-22), status: "done", progress: 1, cost: 0.42, tokens: 184_000, steps: 12, activity: [{ text: "Read 212 tickets", at: m(-26) }, { text: "Marked 9 as urgent", at: m(-22) }] },
  { id: "r1", title: "Draft replies for urgent tickets", agent: "replies", trigger: "Sort 212 new tickets", start: m(-22), end: m(-14), status: "done", progress: 1, dependsOn: ["t1"], cost: 1.18, tokens: 322_000, steps: 27, activity: [{ text: "Wrote 9 drafts", at: m(-14) }] },
  { id: "d1", title: "Update the refund article", agent: "docs", trigger: "Alex Morgan", start: m(-20), end: m(-15), status: "failed", progress: 0.6, error: "The help center refused the change: the article is locked by Priya Shah.", cost: 0.21, tokens: 61_000, steps: 8, activity: [{ text: "Read the old article", at: m(-19) }, { text: "Save was refused", at: m(-15) }] },
  { id: "b1", title: "Refund 14 double charges", agent: "billing", trigger: "Draft replies for urgent tickets", start: m(-13), status: "waiting", progress: 0.7, dependsOn: ["r1"], ask: "Refund $1,284.00 to 14 customers? All were charged twice on June 8.", cost: 0.36, tokens: 92_000, steps: 11, activity: [{ text: "Found 14 double charges", at: m(-11) }, { text: "Asked for your approval", at: m(-9) }] },
  { id: "r2", title: "Send the refund notes", agent: "replies", trigger: "Refund 14 double charges", start: m(1), status: "blocked", progress: 0, dependsOn: ["b1"], blockedBy: "Waits for Refund 14 double charges", steps: 14 },
  { id: "t2", title: "Tag tickets from the last hour", agent: "triage", trigger: "Schedule", start: m(-7), status: "running", progress: 0.72, cost: 0.17, tokens: 74_000, steps: 6, activity: [{ text: "Tagged 48 of 66 tickets", at: m(-1) }] },
  { id: "d2", title: "Write an article on exports", agent: "docs", trigger: "Tag tickets from the last hour", start: m(-5), status: "running", progress: 0.35, cost: 0.29, tokens: 88_000, steps: 9, activity: [{ text: "Collected 11 questions", at: m(-3) }] },
  { id: "p1", title: "Daily support report", agent: "reports", trigger: "Schedule", start: m(2), status: "queued", progress: 0, dependsOn: ["t2", "r2"], blockedBy: "Waits for 2 runs", steps: 10 },
  { id: "d3", title: "Check links in 40 articles", agent: "docs", trigger: "Schedule", start: m(3), status: "queued", progress: 0, dependsOn: ["d2"], blockedBy: "Waits for Write an article on exports", steps: 40 },
];
const STATUS: Record<AexStatus, { label: string; tone: Tone }> = { done: { label: "Done", tone: "green" }, running: { label: "Running", tone: "blue" }, waiting: { label: "Needs you", tone: "amber" }, failed: { label: "Failed", tone: "red" }, queued: { label: "Queued", tone: "gray" }, blocked: { label: "Blocked", tone: "gray" }, canceled: { label: "Canceled", tone: "gray" } };
const statusOf = (r: AexRun) => STATUS[r.status] ?? STATUS.queued;
const SPANS = { "15": { step: 3, label: "15 min" }, "30": { step: 5, label: "30 min" }, "60": { step: 10, label: "1 hour" } };
const ROW = 42, WINDOW = 120;
const clock = (ms: number) => { const d = new Date(ms); return Number.isNaN(d.getTime()) ? "–" : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const pct = (n?: number) => Math.round(clamp(Number.isFinite(n) ? n! : 0, 0, 1) * 100);
/** Blocked and queued runs go as soon as everything they need is done */
function release(list: AexRun[], now: number) {
  const done = new Set(list.filter((r) => r.status === "done").map((r) => r.id));
  return list.map((r) => ((r.status === "blocked" || r.status === "queued") && r.dependsOn?.length && r.dependsOn.every((d) => done.has(d)) ? { ...r, status: "running" as const, start: now, progress: 0, blockedBy: undefined } : r));
}
/** One second of the sample */
function play(list: AexRun[], now: number, tick: number) {
  let next = list.map((r): AexRun => {
    if (r.status !== "running") return r;
    const progress = (r.progress ?? 0) + 1 / 45;
    return progress >= 1 ? { ...r, status: "done", progress: 1, end: now, activity: [...(r.activity ?? []), { text: "Finished", at: now }] } : { ...r, progress, cost: (r.cost ?? 0) + 0.004, tokens: (r.tokens ?? 0) + 1400 };
  });
  next = release(next, now);
  if (tick % 40 === 0) next = [...next.filter((r) => r.end === undefined || r.end > now - 40 * 60_000).slice(-24), { id: `s${tick}`, title: tick % 80 ? "Sort new tickets" : "Answer billing questions", agent: tick % 80 ? "triage" : "replies", trigger: "New tickets", start: now, status: "running", progress: 0, cost: 0, tokens: 0, steps: 8 }];
  return next;
}

export function AgentExecutionsScreen({ title = "Support Ops", agents = AGENTS, runs, now: nowProp, defaultOpen = "b1", onApprove, onReject, onRetry, onRunNow, loading, empty, workspace, user, onNavigate, className }: AgentExecutionsScreenProps) {
  const source = runs ?? SAMPLE;
  const [seen, setSeen] = useState(source);
  const [list, setList] = useState(source);
  if (seen !== source) { setSeen(source); setList(source); }
  const [live, setLive] = useState(true);
  const [tick, setTick] = useState(0);
  const sample = !runs, playing = live && !loading && !empty;
  const real = useNow(!sample && playing && nowProp === undefined);
  const now = nowProp ?? (sample ? T0 + tick * 1000 : real);
  useEffect(() => {
    if (!sample || !playing || nowProp !== undefined) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [sample, playing, nowProp]);
  useEffect(() => { if (sample && tick) setList((l) => play(l, T0 + tick * 1000, tick)); }, [sample, tick]);

  const all = empty ? [] : list;
  const [filter, setFilter] = useState<"all" | "waiting" | "running" | "failed">("all");
  const [span, setSpan] = useState<keyof typeof SPANS>("30");
  const [openId, setOpenId] = useState(defaultOpen);
  const open = all.find((r) => r.id === openId);
  const shown = all.filter((r) => filter === "all" || r.status === filter);
  const count = (status: AexStatus) => all.filter((r) => r.status === status).length;
  const agentOf = (id: string) => agents.find((a) => a.id === id);

  const to = now + +span * 60_000 * 0.22, from = to - +span * 60_000;
  const x = (at: number) => ((at - from) / (to - from)) * 100;
  const step = SPANS[span].step * 60_000;
  const ticks: number[] = [];
  for (let at = Math.ceil(from / step) * step; at <= to; at += step) ticks.push(at);

  const change = (run: AexRun, patch: Partial<AexRun>, said: string) => setList((l) => release(l.map((r) => (r.id === run.id ? { ...r, ...patch, activity: [...(r.activity ?? []), { text: said, at: now }] } : r)), now));
  const area = useWorkArea({
    newTab: false, defaultOpen: !!loading || !!open,
    tabs: [{ id: "run", title: "Run", icon: open && !loading ? <PixelMark id={open.agent} color={agentOf(open.agent)?.color ?? "gray"} size={14} /> : undefined, content: loading ? <SkeletonDetail label="Loading run" /> : open
      ? <RunPanel run={open} agent={agentOf(open.agent)} now={now} live={playing} runs={all} onOpen={(r) => setOpenId(r.id)}
        onApprove={() => { change(open, { status: "running", ask: undefined }, "You approved it"); onApprove?.(open); }}
        onReject={() => { change(open, { status: "canceled", end: now }, "You rejected it"); onReject?.(open); }}
        onRetry={() => { change(open, { status: "running", start: now, end: undefined, progress: 0, error: undefined }, "You retried it"); onRetry?.(open); }} />
      : <EmptyState bare tall icon={null} title="No run open" text="Pick one on the timeline." /> }],
  });

  // One Tab stop; past WINDOW runs only the rows in view exist, so the place is an index and not an element
  const box = useRef<HTMLDivElement>(null), rows = useRef<HTMLUListElement>(null);
  const [stop, setStop] = useState(0);
  const [view, setView] = useState({ top: 0, height: 800 });
  const wanted = useRef(false);
  const virtual = shown.length > WINDOW;
  const first = virtual ? Math.max(0, Math.floor(view.top / ROW) - 6) : 0, last = virtual ? Math.min(shown.length, first + Math.ceil(view.height / ROW) + 14) : shown.length;
  const slice = shown.slice(first, last);
  const stopAt = clamp(stop, first, Math.max(first, last - 1));
  const keys = (e: KeyboardEvent) => {
    if (/Left|Right/.test(e.key)) return;
    const next = moveIndex(e.key, stopAt, shown.length);
    if (next === null) return;
    e.preventDefault();
    wanted.current = true; setStop(next);
    if (virtual && box.current) { const y = next * ROW, el = box.current; if (y < el.scrollTop) el.scrollTop = y; else if (y + ROW * 3 > el.scrollTop + el.clientHeight) el.scrollTop = y + ROW * 3 - el.clientHeight; setView({ top: el.scrollTop, height: el.clientHeight }); }
  };
  useEffect(() => {
    if (!wanted.current) return;
    const el = rows.current?.querySelector<HTMLElement>(`[data-index="${stop}"]`);
    if (el) { wanted.current = false; el.focus(); }
  });
  const toggle = (run: AexRun, i: number) => {
    setStop(i);
    if (run.id === openId && area.isOpen) return area.setOpen(false);
    setOpenId(run.id); area.show("run");
  };
  const needs = all.filter((r) => r.status === "waiting");

  return (
    <AppShell active="Activity" nav={agentNav({ Inbox: needs.length || undefined })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Run" className={cx("ax-agent-executions", className)}>
      <Styles id="agent-executions" css={css} />
      <PageHeader title={title} count={loading ? undefined : all.length} actions={<>
        <Button size="sm" variant="ghost" aria-pressed={live} aria-label="Live" disabled={loading || !all.length} icon={<Dot tone={playing ? "green" : "gray"} pulse={playing} />} onClick={() => setLive(!live)}><span className="ax-agent-executions-wide">{live ? "Live" : "Paused"}</span></Button>
        <Button size="sm" variant="primary" icon={<Icon name="bolt" size={14} />} aria-label="Run now" disabled={loading} onClick={onRunNow}><span className="ax-agent-executions-wide">Run now</span></Button></>} />
      {(loading || all.length > 0) && <PageToolbar label="Filter and time" end={<SegmentedControl size="sm" variant="tray" aria-label="Time shown" value={span} onChange={setSpan} options={(Object.keys(SPANS) as (keyof typeof SPANS)[]).map((value) => ({ value, label: SPANS[value].label }))} />}>
        <PageTabs label="Show" value={filter} onChange={setFilter} tabs={[{ id: "all", label: "All" }, { id: "waiting", label: "Needs you", count: loading ? undefined : count("waiting") }, { id: "running", label: "Running", count: loading ? undefined : count("running") }, { id: "failed", label: "Failed", count: loading ? undefined : count("failed") }]} />
      </PageToolbar>}
      <Page ref={box} pad={false} onScroll={(e) => virtual && setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })}>
        {loading ? <Loading label="Loading runs"><div className="ax-agent-executions-axis" /><ul>{Array.from({ length: 9 }, (_, i) => <li key={i} className="ax-agent-executions-row"><span className="ax-agent-executions-name"><Skeleton width={20} height={20} radius={6} /><Skeleton width={`${46 + ((i * 17) % 34)}%`} height={10} /></span><span className="ax-agent-executions-lane"><span style={{ position: "absolute", left: `${(i * 9) % 55}%`, width: `${16 + ((i * 7) % 20)}%`, top: 13 }}><Skeleton width="100%" height={16} radius={5} /></span></span></li>)}</ul></Loading>
          : !all.length ? <EmptyState tall title="Nothing has run yet" text="Runs line up here on one timeline once an agent starts." icon={<Icon name="list" />} action={onRunNow && <Button size="sm" variant="secondary" onClick={onRunNow}>Run now</Button>} />
          : !shown.length ? <EmptyState bare icon={null} title={`No ${filter === "waiting" ? "run needs you" : `${filter} runs`}`} text="The others are under All." />
          : (
            <div className="ax-agent-executions-chart" data-live={playing || undefined} style={{ "--now": `${x(now)}%` } as CSSProperties}>
              <div className="ax-agent-executions-axis" aria-hidden="true"><span className="ax-agent-executions-lane">{ticks.map((at) => <time key={at} className="ax-num" style={{ left: `${x(at)}%` }} data-near={Math.abs(x(at) - x(now)) < 7 || undefined}>{clock(at)}</time>)}<time className="ax-agent-executions-nowlabel ax-num">{clock(now)}</time></span></div>
              <div className="ax-agent-executions-grid" aria-hidden="true">{ticks.map((at) => <i key={at} style={{ left: `${x(at)}%` }} />)}<i className="ax-agent-executions-now" /></div>
              <ul ref={rows} aria-label="Runs" onKeyDown={keys} style={virtual ? { paddingTop: first * ROW, paddingBottom: (shown.length - last) * ROW } : undefined}>
                {slice.map((r, n) => {
                  const i = first + n, agent = agentOf(r.agent), s = statusOf(r), current = r.id === openId && area.isOpen, running = r.status === "running";
                  const end = r.end ?? (r.status === "queued" || r.status === "blocked" ? r.start + +span * 3600 : now);
                  const a = clamp(x(r.start), 0, 100), b = clamp(x(Math.max(end, r.start)), 0, 100), off = x(end) < 0 ? "left" : x(r.start) > 100 ? "right" : undefined;
                  const time = r.status === "queued" || r.status === "blocked" ? `starts about ${clock(r.start)}` : formatDuration(end - r.start);
                  const text = off ? clock(off === "left" ? end : r.start) : r.status === "done" ? time : running ? `${pct(r.progress)}%` : s.label;
                  return (
                    <li key={`${r.id}:${i}`} className="ax-agent-executions-row" data-current={current || undefined}>
                      <button type="button" data-index={i} tabIndex={i === stopAt ? 0 : -1} aria-current={current ? "true" : undefined} onFocus={() => setStop(i)} onClick={() => toggle(r, i)}
                        aria-label={[r.title, agent?.name ?? "Removed agent", s.label, running && `${pct(r.progress)} percent`, r.status === "queued" || r.status === "blocked" ? time : `started ${clock(r.start)}`, r.blockedBy].filter(Boolean).join(", ")}>
                        <span className="ax-agent-executions-name"><PixelMark id={r.agent} color={agent?.color ?? "gray"} size={20} active={running && playing} /><span><b className="ax-cut" title={r.title}>{r.title}</b><small className="ax-cut">{agent?.name ?? "Removed agent"}</small></span></span>
                        <span className="ax-agent-executions-lane" aria-hidden="true">
                          {!off && <span className="ax-agent-executions-bar" data-status={r.status} data-cutleft={x(r.start) < 0 || undefined} style={{ left: `${a}%`, width: `max(8px, ${b - a}%)`, "--c": toneColor(agent?.color ?? "gray") } as CSSProperties}><i style={{ width: `${r.status === "done" ? 100 : pct(r.progress)}%` }} /></span>}
                          <span className="ax-agent-executions-tag ax-num" data-status={r.status} data-off={off} data-flip={(!off && b > 78) || undefined} style={off ? undefined : b > 78 ? { right: `calc(${100 - a}% + 8px)` } : { left: `calc(${b}% + 8px)` }}>{off === "left" && <Icon name="left" size={11} />}{!off && r.status !== "done" && !running && <Dot tone={s.tone} size={6} />}{text}{off === "right" && <Icon name="right" size={11} />}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
      </Page>
      <Live>{loading || !needs.length ? "" : `${needs.length} ${needs.length === 1 ? "run needs" : "runs need"} you: ${needs.map((r) => r.title).join(", ")}`}</Live>
    </AppShell>
  );
}

function RunPanel({ run, agent, now, live, runs, onOpen, onApprove, onReject, onRetry }: { run: AexRun; agent?: AexAgent; now: number; live: boolean; runs: AexRun[]; onOpen: (run: AexRun) => void; onApprove: () => void; onReject: () => void; onRetry: () => void }) {
  const s = statusOf(run), idle = run.status === "queued" || run.status === "blocked";
  const before = (run.dependsOn ?? []).map((id) => runs.find((r) => r.id === id)).filter((r): r is AexRun => !!r), after = runs.filter((r) => r.dependsOn?.includes(run.id));
  const link = (r: AexRun, how: string) => <li key={`${how}${r.id}`}><button type="button" onClick={() => onOpen(r)}><small>{how}</small><PixelMark id={r.agent} color="gray" size={14} /><span className="ax-cut" title={r.title}>{r.title}</span><span className="ax-agent-executions-state"><Dot tone={statusOf(r).tone} size={6} />{statusOf(r).label}</span></button></li>;
  return (
    <Detail leading={<PixelMark id={run.agent} color={agent?.color ?? "gray"} size={34} active={run.status === "running" && live} />} title={run.title} text={`${agent?.name ?? "Removed agent"}${agent?.model ? ` · ${agent.model}` : ""}`}
      actions={run.status === "failed" ? <Button size="sm" variant="primary" icon={<Icon name="refresh" size={14} />} onClick={onRetry}>Retry</Button> : undefined}>
      <div className="ax-agent-executions-status"><span className="ax-agent-executions-state"><Dot tone={s.tone} pulse={run.status === "running" && live} />{s.label}</span><span className="ax-muted ax-num">{idle ? run.blockedBy : `${pct(run.progress)}%`}</span></div>
      <div className="ax-agent-executions-meter" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct(run.progress)}><i style={{ width: `${pct(run.progress)}%`, background: toneColor(run.status === "running" ? agent?.color ?? "blue" : s.tone) }} /></div>
      {run.status === "waiting" && <div className="ax-agent-executions-ask"><p>{run.ask ?? "It needs your approval to go on."}</p><div><Button size="sm" variant="primary" onClick={onApprove}>Approve</Button><Button size="sm" variant="secondary" onClick={onReject}>Reject</Button></div></div>}
      {run.error && <p className="ax-agent-executions-error"><Icon name="alert" size={14} /><span>{run.error}</span></p>}
      <DetailSection title="About"><Facts items={[{ label: "Started by", value: run.trigger }, { label: idle ? "Starts" : "Started", value: <span className="ax-num">{idle ? "about " : ""}{clock(run.start)}</span> }, { label: "Took", value: idle ? undefined : <span className="ax-num">{formatDuration((run.end ?? now) - run.start)}</span> }, { label: "Steps", value: run.steps }, { label: "Tokens", value: run.tokens === undefined ? undefined : formatCompact(run.tokens) }, { label: "Cost", value: run.cost === undefined ? undefined : formatMoney(run.cost) }]} /></DetailSection>
      {before.length + after.length > 0 && <DetailSection title="Handoffs"><ul className="ax-agent-executions-links">{before.map((r) => link(r, "From"))}{after.map((r) => link(r, "To"))}</ul></DetailSection>}
      <DetailSection title="Activity">{run.activity?.length ? <ol className="ax-agent-executions-log">{[...run.activity].reverse().map((a, i) => <li key={i}><time className="ax-num">{clock(a.at)}</time><span>{a.text}</span></li>)}</ol> : <p className="ax-muted">Nothing yet</p>}</DetailSection>
    </Detail>
  );
}

const css = /* css */ `
.ax-agent-executions { --names: 250px; }
.ax-agent-executions-chart { position: relative; min-height: 100%; }
.ax-agent-executions-axis { position: sticky; top: 0; z-index: 3; height: 28px; padding: 0 18px 0 calc(var(--names) + 18px); background: var(--x-surface); border-bottom: .5px solid var(--x-border); font-size: 11px; color: var(--x-muted); } .ax-agent-executions-axis .ax-agent-executions-lane { display: block; height: 100%; }
.ax-agent-executions-axis time { position: absolute; top: 5px; line-height: 18px; transform: translateX(-50%); } .ax-agent-executions-axis time[data-near] { opacity: 0; } .ax-agent-executions-axis .ax-agent-executions-nowlabel { left: var(--now); padding: 0 6px; border-radius: 4px; color: var(--x-surface); background: var(--x-blue); }
.ax-agent-executions-grid { position: absolute; inset: 28px 18px 0 calc(var(--names) + 18px); pointer-events: none; } .ax-agent-executions-grid i { position: absolute; top: 0; bottom: 0; border-left: .5px solid var(--x-border); } .ax-agent-executions-grid .ax-agent-executions-now { left: var(--now); z-index: 2; border-left: 1px solid var(--x-blue); }
.ax-agent-executions-chart > ul { position: relative; padding-bottom: 24px; }
.ax-agent-executions-row > button { display: flex; align-items: center; width: 100%; height: ${ROW}px; padding: 0 18px; } li.ax-agent-executions-row:not(:has(button)) { display: flex; align-items: center; height: ${ROW}px; padding: 0 18px; }
.ax-agent-executions-row > button:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-executions-row[data-current] > button { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-executions .ax-agent-executions-row > button:focus-visible { outline-offset: -2px; border-radius: var(--x-r); }
.ax-agent-executions-name { display: flex; align-items: center; gap: 10px; flex: none; width: var(--names); padding-right: 14px; } .ax-agent-executions-name > span:last-child { min-width: 0; } .ax-agent-executions-name :is(b, small) { display: block; line-height: 17px; } .ax-agent-executions-name b { font-weight: 500; } .ax-agent-executions-name small { font-size: 12px; color: var(--x-muted); }
.ax-agent-executions-lane { position: relative; flex: 1; min-width: 0; height: ${ROW}px; }
.ax-agent-executions-bar { position: absolute; top: 13px; height: 16px; border-radius: 5px; overflow: hidden; background: color-mix(in srgb, var(--c) 22%, var(--x-surface)); transition: left 1s linear, width 1s linear; } .ax-agent-executions-bar[data-cutleft] { border-start-start-radius: 0; border-end-start-radius: 0; }
.ax-agent-executions-bar i { position: absolute; inset: 0 auto 0 0; border-radius: inherit; background: var(--c); transition: width 1s linear; }
.ax-agent-executions-bar[data-status="done"] i { opacity: .75; } .ax-agent-executions-bar[data-status="failed"] { --c: var(--x-red) !important; } .ax-agent-executions-bar[data-status="canceled"] i { opacity: .35; }
.ax-agent-executions-bar[data-status="waiting"] { background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--x-amber) 34%, var(--x-surface)) 0 4px, color-mix(in srgb, var(--x-amber) 16%, var(--x-surface)) 4px 8px); } .ax-agent-executions-bar[data-status="waiting"] i { opacity: 0; }
.ax-agent-executions-bar:is([data-status="queued"], [data-status="blocked"]) { background: none; border: 1px dashed var(--x-border2); }
.ax-agent-executions-bar[data-status="running"] i { overflow: hidden; box-shadow: 0 0 8px color-mix(in srgb, var(--c) 60%, transparent); } .ax-agent-executions-bar[data-status="running"] i::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgb(255 255 255 / .45), transparent) -100% 0 / 60% 100% no-repeat; }
.ax-agent-executions-chart[data-live] .ax-agent-executions-bar[data-status="running"] i::after { animation: ax-agent-executions-sheen 1.8s linear infinite; } .ax-agent-executions-chart[data-live] .ax-agent-executions-bar[data-status="running"] i { animation: ax-agent-executions-edge 1.8s ease-in-out infinite alternate; }
.ax-agent-executions-tag { position: absolute; top: 12px; z-index: 1; display: inline-flex; align-items: center; gap: 5px; line-height: 18px; padding: 0 4px; border-radius: 4px; background: color-mix(in srgb, var(--x-surface) 82%, transparent); font-size: 12px; color: var(--x-muted); white-space: nowrap; } .ax-agent-executions-tag:is([data-status="waiting"], [data-status="failed"]) { color: var(--x-ink); font-weight: 500; }
.ax-agent-executions-tag[data-off="left"] { left: 0; } .ax-agent-executions-tag[data-off="right"] { right: 0; }
.ax-agent-executions-state { display: inline-flex; align-items: center; gap: 7px; flex: none; } .ax-agent-executions-status { display: flex; justify-content: space-between; gap: 12px; margin-top: 16px; font-size: 12px; } .ax-agent-executions-status > :first-child { font-weight: 500; }
.ax-agent-executions-meter { height: 4px; margin-top: 8px; border-radius: 2px; overflow: hidden; background: var(--x-subtle); } .ax-agent-executions-meter i { display: block; height: 100%; border-radius: inherit; transition: width 1s linear; }
.ax-agent-executions-ask { margin-top: 14px; padding: 12px; border-radius: var(--x-rl); background: color-mix(in srgb, var(--x-amber) 10%, transparent); } .ax-agent-executions-ask > div { display: flex; gap: 8px; margin-top: 10px; }
.ax-agent-executions-error { display: flex; gap: 8px; margin-top: 14px; padding: 10px 12px; border-radius: var(--x-rl); background: color-mix(in srgb, var(--x-red) 9%, transparent); overflow-wrap: anywhere; } .ax-agent-executions-error svg { flex: none; margin-top: 3px; color: var(--x-red); }
.ax-agent-executions-links button { display: flex; align-items: center; gap: 8px; width: 100%; height: 30px; border-radius: 4px; } .ax-agent-executions-links button:hover .ax-cut { text-decoration: underline; text-underline-offset: 3px; } .ax-agent-executions-links small { flex: none; width: 32px; color: var(--x-muted); font-size: 12px; } .ax-agent-executions-links .ax-cut { flex: 1; } .ax-agent-executions-links .ax-agent-executions-state { font-size: 12px; color: var(--x-muted); }
.ax-agent-executions-log li { display: flex; gap: 12px; padding: 3px 0; } .ax-agent-executions-log time { flex: none; font-size: 12px; color: var(--x-muted); }
@keyframes ax-agent-executions-sheen { from { background-position: -150% 0; } to { background-position: 250% 0; } } @keyframes ax-agent-executions-edge { from { box-shadow: 0 0 3px color-mix(in srgb, var(--c) 40%, transparent); } }
@container ax-shell-main (max-width: 820px) { .ax-agent-executions-name { width: 190px; } .ax-agent-executions-axis { padding-left: 208px; } .ax-agent-executions-grid { left: 208px; } }
@container ax-shell-main (max-width: 480px) { .ax-agent-executions-wide { display: none; } .ax-agent-executions-name { width: 128px; padding-right: 8px; } .ax-agent-executions-axis { padding: 0 12px 0 140px; } .ax-agent-executions-grid { left: 140px; right: 12px; } .ax-agent-executions-row > button, li.ax-agent-executions-row:not(:has(button)) { padding: 0 12px; } .ax-agent-executions-axis time:nth-of-type(even):not(.ax-agent-executions-nowlabel) { display: none; } .ax-agent-executions-tag:not([data-status="waiting"], [data-status="failed"]) { display: none; } .ax-agent-executions-tag[data-status="waiting"]:not([data-off]) { left: auto !important; right: 0 !important; } }
`;
