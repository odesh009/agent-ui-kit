"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../components/button";
import { DropdownMenu } from "../components/dropdown-menu";
import { HandoffSwimlanes, type SwimLane, type SwimTask } from "../components/handoff-swimlanes";
import { Dot, PixelMark, Tag, toneColor, type Tone } from "../lib/agent";
import { cx, Fold, Icon, prefersReduced, Styles } from "../lib/core";
import { AppShell, agentNav, EmptyState, Loading, PageHeader, ShellIcon, Skeleton, SkeletonRows, useNotify, useRove } from "../lib/shell";
import { SplitEdge } from "./agent-tool-calls";

/*
 * Agent / Handoffs – one run and who passes work to whom: the lanes of people, agents and tools on top, below it every
 * handoff with what changed hands. An approval is answered right in its row.
 */

export type AgentHandoffsTask = SwimTask & { /** What the next one gets */ output?: string; /** When it started, e.g. "09:12" */ at?: string };
export type AgentHandoffsStep = { /** Ids of finished tasks */ done: string[]; active: string[]; waiting?: string[] };
export type AgentHandoffsScreenProps = {
  /** The run's name in the head */
  title?: string;
  runId?: string;
  /** A lane per person, agent and tool. Pass a stable array (state) */
  lanes?: SwimLane[];
  /** In order. Pass a stable array (state) */
  tasks?: AgentHandoffsTask[];
  /** The run step by step. It plays, and holds while something waits for approval */
  steps?: AgentHandoffsStep[];
  /** Pins the run to one step instead of playing it: your live state */
  step?: number;
  onApprove?: (task: AgentHandoffsTask) => void;
  onReject?: (task: AgentHandoffsTask) => void;
  onStop?: () => void;
  loading?: boolean;
  /** The run hasn't started */
  empty?: boolean;
  /** Workspace name in the sidebar */
  workspace?: string;
  onNavigate?: (label: string) => void;
  className?: string;
};

const LANES: SwimLane[] = [
  { id: "you", name: "Alex Morgan", kind: "person", role: "Owner", description: "Starts the run and approves what ships" },
  { id: "planner", name: "Planner", kind: "agent", role: "Agent", color: "blue", description: "Splits the work" },
  { id: "coder", name: "Coder", kind: "agent", role: "Agent", color: "purple", description: "Changes the code" },
  { id: "reviewer", name: "Reviewer", kind: "agent", role: "Agent", color: "teal", description: "Reads every change" },
  { id: "ci", name: "Test runner", kind: "tool", role: "Tool", color: "gray", description: "Runs all tests" },
];
const TASKS: AgentHandoffsTask[] = [
  { id: "start", lane: "you", title: "Start", kind: "start", at: "09:12", output: "Customers were charged twice after a retry" },
  { id: "plan", lane: "planner", title: "Plan the fix", duration: "48s", at: "09:12", detail: "Found the retry that skips the payment key", output: "Plan with three steps" },
  { id: "fix", lane: "coder", title: "Fix the retry", duration: "6m 10s", at: "09:13", detail: "Keeps one payment key for every retry", output: "Change in 4 files" },
  { id: "tests", lane: "ci", title: "Run the tests", after: ["fix"], duration: "3m 02s", at: "09:19", detail: "1,204 passed", output: "Test report, all passed" },
  { id: "review", lane: "reviewer", title: "Review", after: ["fix"], duration: "2m 25s", at: "09:19", detail: "Asked for one more test, then agreed", output: "Review with one note" },
  { id: "approve", lane: "you", title: "Approve release", kind: "gate", after: ["tests", "review"], at: "09:23", detail: "Goes to all customers", output: "Approval" },
  { id: "ship", lane: "coder", title: "Release", after: ["approve"], duration: "1m 40s", at: "09:24", detail: "Rolled out in two parts", output: "Version 4.18.2" },
  { id: "end", lane: "you", title: "Shipped", kind: "end", after: ["ship"], at: "09:26" },
];
const STEPS: AgentHandoffsStep[] = [
  { done: ["start"], active: ["plan"] }, { done: ["start", "plan"], active: ["fix"] }, { done: ["start", "plan", "fix"], active: ["tests", "review"] }, { done: ["start", "plan", "fix", "tests"], active: ["review"] },
  { done: ["start", "plan", "fix", "tests", "review"], active: [], waiting: ["approve"] }, { done: ["start", "plan", "fix", "tests", "review", "approve"], active: ["ship"] }, { done: TASKS.map((t) => t.id), active: [] },
];
type Status = NonNullable<SwimTask["status"]>;
const STATUS: Record<Status, { label: string; tone: Tone }> = { queued: { label: "Queued", tone: "gray" }, active: { label: "Running", tone: "blue" }, waiting: { label: "Needs approval", tone: "amber" }, done: { label: "Done", tone: "green" }, failed: { label: "Failed", tone: "red" }, skipped: { label: "Skipped", tone: "gray" } };

export function AgentHandoffsScreen({ title = "Ship the billing fix", runId = "1284", lanes = LANES, tasks = TASKS, steps, step, onApprove, onReject, onStop, loading, empty, workspace = "AgentUI", onNavigate, className }: AgentHandoffsScreenProps) {
  const notify = useNotify(), plan = steps ?? (tasks === TASKS ? STEPS : undefined), pinned = step !== undefined;
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Record<string, "approve" | "reject">>({});
  const [stopped, setStopped] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  const [size, setSize] = useState<number | null>(null);
  const [seen, setSeen] = useState(tasks);
  if (seen !== tasks) { setSeen(tasks); setAt(0); setAnswers({}); setStopped(false); setOpen([]); }
  const index = plan?.length ? Math.max(0, Math.min(plan.length - 1, Math.trunc(pinned ? step : at) || 0)) : 0, now = plan?.[index];
  const held = !!now?.waiting?.some((id) => answers[id] !== "approve"), refused = Object.values(answers).includes("reject");

  // It plays on its own and holds at an approval
  const playing = !!plan && !pinned && !loading && !empty && !stopped && !refused && !held && index < plan.length - 1;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setAt((i) => i + 1), prefersReduced() ? 0 : now?.waiting?.length ? 300 : 2200);
    return () => clearTimeout(timer);
  }, [playing, index, now]);

  const live = useMemo(() => tasks.map((t): AgentHandoffsTask => {
    let status: Status = now ? (now.done.includes(t.id) ? "done" : now.waiting?.includes(t.id) ? "waiting" : now.active.includes(t.id) ? "active" : "queued") : t.status ?? "queued";
    if (status === "waiting" && answers[t.id]) status = answers[t.id] === "approve" ? "done" : "failed";
    if (stopped || refused) status = status === "active" || status === "queued" || (status === "waiting" && stopped) ? "skipped" : status;
    return { ...t, status };
  }), [tasks, now, answers, stopped, refused]);
  const lane = (id: string) => lanes.find((l) => l.id === id);
  const waiting = live.filter((t) => t.status === "waiting"), busy = live.some((t) => t.status === "active");
  const over = live.length > 0 && live.every((t) => t.status === "done" || t.status === "skipped"), failed = live.some((t) => t.status === "failed");
  const state: { label: string; tone: Tone } = stopped ? { label: "Stopped", tone: "gray" } : refused ? { label: "Rejected", tone: "red" } : waiting.length ? { label: "Waiting for you", tone: "amber" } : busy || playing ? { label: "Running", tone: "blue" } : failed ? { label: "Failed", tone: "red" } : over ? { label: "Shipped", tone: "green" } : { label: "Queued", tone: "gray" };

  // Every start of a task is a handoff from the ones before it; the newest is on top
  const rows = useMemo(() => {
    const byId = new Map(live.map((t) => [t.id, t]));
    return live.flatMap((t, i) => {
      if (t.status === "queued" || t.status === "skipped") return [];
      const before = (t.after ?? (i ? [live[i - 1].id] : [])).flatMap((id) => { const b = byId.get(id); return b && b.id !== t.id ? [b] : []; }), from = before.filter((b) => b.lane !== t.lane);
      return from.length || (before.length && t.status === "waiting") ? [{ id: t.id, to: t, from: from.length ? from : before }] : [];
    }).reverse();
  }, [live]);
  const answer = (task: SwimTask, what: "approve" | "reject") => {
    const own = tasks.find((t) => t.id === task.id) ?? task;
    setAnswers((a) => ({ ...a, [task.id]: what }));
    if (what === "approve") onApprove?.(own); else onReject?.(own);
  };
  const stop = () => { setStopped(true); onStop?.(); notify("Run stopped"); };

  const body = useRef<HTMLDivElement>(null), table = useRef<HTMLUListElement>(null), rove = useRove(table, "y"), [room, setRoom] = useState(700);
  useEffect(() => { const el = body.current; if (!el || typeof ResizeObserver === "undefined") return; const o = new ResizeObserver(() => { if (el.clientHeight) setRoom(el.clientHeight); }); o.observe(el); return () => o.disconnect(); }, []);
  const max = Math.max(160, room - 150), initial = Math.max(160, Math.min(max, room - lanes.length * 60 - 96)), tall = Math.min(size ?? initial, max);
  const names = (l: AgentHandoffsTask[]) => [...new Set(l.map((t) => lane(t.lane)?.name ?? t.lane))].join(" and ");

  return (
    <AppShell active="Activity" nav={agentNav({ Inbox: loading ? undefined : waiting.length })} sideCards={false} workspace={workspace} onNavigate={onNavigate} notify={notify} className={cx("ax-agent-handoffs", className)}>
      <Styles id="agent-handoffs" css={css} />
      <PageHeader title={title} actions={!loading && !empty && <DropdownMenu aria-label="Run" align="end" items={[{ label: "Copy run number", icon: <Icon name="copy" />, onSelect: () => { void navigator.clipboard?.writeText(runId).then(() => notify("Copied"), () => notify("Could not copy")); } }, { label: "Show in Agents", icon: <ShellIcon name="agents" />, onSelect: () => onNavigate?.("Agent Orchestration") }, { label: "Stop run", icon: <Icon name="stop" />, disabled: stopped || refused || over, onSelect: stop }]} trigger={({ triggerProps }) => <button type="button" className="ax-shell-icon" aria-label="Run actions" {...triggerProps}><ShellIcon name="more" /></button>} />}>
        {!loading && !empty && <><span className="ax-agent-handoffs-id ax-num ax-muted">#{runId}</span><span className="ax-agent-handoffs-status"><Tag tone={state.tone}>{state.label}</Tag></span></>}
      </PageHeader>
      <div ref={body} className="ax-agent-handoffs-body">
        <div className="ax-agent-handoffs-top">{loading ? <Loading label="Loading run"><div className="ax-agent-handoffs-ghost">{Array.from({ length: 5 }, (_, i) => <div key={i}><Skeleton width={20} height={20} radius={6} /><Skeleton width={84} height={11} /><Skeleton width={110} height={30} radius={8} style={{ marginLeft: `${i * 11}%` }} /></div>)}</div></Loading>
          : empty || !live.length ? <EmptyState icon={<ShellIcon name="flow" />} title="This run hasn’t started" text="Who hands what to whom shows up here with its first task." />
          : <HandoffSwimlanes title="Who works on what" lanes={lanes} tasks={live} onApprove={(t) => answer(t, "approve")} onReject={(t) => answer(t, "reject")} />}</div>
        <section className="ax-agent-handoffs-table" style={{ height: tall }} aria-label="Handoffs">
          <SplitEdge value={tall} min={160} max={max} initial={initial} onChange={setSize} label="Height of the handoffs" />
          <h2>Handoffs{!loading && rows.length > 0 && !empty && <span className="ax-num ax-muted">{rows.length}</span>}</h2>
          <div className="ax-agent-handoffs-scroll">
            {loading ? <Loading label="Loading handoffs"><SkeletonRows count={5} text={false} /></Loading> : empty || !rows.length ? <EmptyState bare icon={null} title="No handoffs yet" />
              : <ul ref={table} aria-label="Handoffs, newest first" onKeyDown={rove}>{rows.map(({ id, to, from }) => {
                const s = STATUS[to.status ?? "queued"] ?? STATUS.queued, on = open.includes(id), gave = from.flatMap((f) => (f.output ? [f.output] : [])).join(", ") || from[0].title, taker = lane(to.lane);
                return (
                  <li key={id} data-flag={to.status === "waiting" || undefined}>
                    <div className="ax-agent-handoffs-line">
                      <button type="button" data-rove aria-expanded={on} aria-label={`${names(from)} to ${taker?.name ?? to.lane}: ${gave}. ${s.label}${to.at ? `, ${to.at}` : ""}`} onClick={() => setOpen((l) => (on ? l.filter((x) => x !== id) : [...l, id]))}>
                        <span className="ax-agent-handoffs-who"><LaneMark lane={lane(from[0].lane)} /><span className="ax-cut">{names(from)}</span><Icon name="right" size={12} /><LaneMark lane={taker} active={to.status === "active"} /><span className="ax-cut">{taker?.name ?? to.lane}</span></span>
                        <span data-col="what" className="ax-cut ax-muted" title={gave}>{gave}</span><span data-col="state" className="ax-agent-handoffs-state"><Dot tone={s.tone} size={7} />{s.label}</span><span className="ax-num ax-muted">{to.at ?? "–"}</span><Icon name="chevron" size={13} />
                      </button>
                      {to.status === "waiting" && <span className="ax-agent-handoffs-answer"><Button size="sm" aria-label={`Approve: ${to.title}`} onClick={() => answer(to, "approve")}>Approve</Button><Button size="sm" variant="secondary" aria-label={`Reject: ${to.title}`} onClick={() => answer(to, "reject")}>Reject</Button></span>}
                    </div>
                    <Fold open={on}><div className="ax-agent-handoffs-sides">
                      <div><h3>Gave</h3>{from.map((f) => <Side key={f.id} task={f} lane={lane(f.lane)} />)}</div>
                      <div><h3>Took</h3><Side task={to} lane={taker} /></div>
                    </div></Fold>
                  </li>
                );
              })}</ul>}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

const LaneMark = ({ lane, active, size = 18 }: { lane?: SwimLane; active?: boolean; size?: number }) => lane?.logo ? <span className="ax-agent-handoffs-logo" style={{ width: size, height: size }}>{lane.logo}</span> : <PixelMark id={lane?.kind === "person" ? "you" : lane?.id ?? "?"} color={lane?.kind === "person" ? "var(--x-ink)" : lane?.color && toneColor(lane.color)} size={size} active={active} />;

function Side({ task, lane }: { task: AgentHandoffsTask; lane?: SwimLane }) {
  const s = STATUS[task.status ?? "queued"] ?? STATUS.queued;
  return (
    <div className="ax-agent-handoffs-side"><LaneMark lane={lane} size={20} /><div>
      <p><b>{task.title}</b> <span className="ax-muted">{[lane?.name, lane?.role].filter(Boolean).join(", ")}</span></p>
      {task.detail && <p>{task.detail}</p>}
      {task.output && task.status === "done" && <p className="ax-agent-handoffs-output"><Icon name="file" size={13} />{task.output}</p>}
      <p className="ax-muted ax-num">{[s.label, task.at && `started ${task.at}`, task.status === "done" && task.duration && `took ${task.duration}`].filter(Boolean).join(" · ")}</p>
    </div></div>
  );
}

const css = /* css */ `
.ax-agent-handoffs-id { margin-left: 8px; font-size: 12px; } .ax-agent-handoffs-status { margin-left: 8px; }
.ax-agent-handoffs-body { display: flex; flex-direction: column; flex: 1; min-height: 0; } .ax-agent-handoffs-top { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 14px 16px; }
.ax-agent-handoffs-ghost { padding: 14px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); } .ax-agent-handoffs-ghost > div { display: flex; align-items: center; gap: 10px; height: 56px; } .ax-agent-handoffs-ghost > div > * { flex-shrink: 1; }
.ax-agent-handoffs-table { position: relative; display: flex; flex-direction: column; flex: none; border-top: .5px solid var(--x-border2); } .ax-agent-handoffs-table h2 { display: flex; gap: 6px; flex: none; padding: 12px 18px 6px; font-size: 13px; font-weight: 500; } .ax-agent-handoffs-table h2 span { font-weight: 400; } .ax-agent-handoffs-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 0 8px 10px; }
.ax-agent-handoffs-scroll li { border-radius: var(--x-r); animation: ax-agent-handoffs-grow .35s var(--x-ease); overflow: clip; } .ax-agent-handoffs-scroll li[data-flag] { background: color-mix(in srgb, var(--x-amber) 10%, transparent); }
.ax-agent-handoffs-line { display: flex; align-items: center; } .ax-agent-handoffs-line > button { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr) 122px 44px 14px; align-items: center; gap: 14px; flex: 1; min-width: 0; min-height: 40px; padding: 0 10px; border-radius: var(--x-r); text-align: left; } .ax-agent-handoffs-line > button:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-agent-handoffs-line > button:focus-visible { outline-offset: -2px; } .ax-agent-handoffs-line > button > svg { color: var(--x-faint); transition: rotate .2s var(--x-ease); } .ax-agent-handoffs-line > button[aria-expanded="true"] > svg { rotate: 180deg; }
.ax-agent-handoffs-who { display: flex; align-items: center; gap: 7px; min-width: 0; } .ax-agent-handoffs-who > svg:not(.ax-pix) { flex: none; margin: 0 2px; color: var(--x-faint); } .ax-agent-handoffs-who .ax-cut { flex: 0 1 auto; } .ax-agent-handoffs-state { display: flex; align-items: center; gap: 7px; font-size: 12px; } .ax-agent-handoffs-line .ax-num { font-size: 12px; }
.ax-agent-handoffs-answer { display: flex; gap: 6px; flex: none; padding: 0 8px; } .ax-agent-handoffs-logo { display: grid; place-items: center; flex: none; } .ax-agent-handoffs-logo > * { max-width: 100%; max-height: 100%; }
.ax-agent-handoffs-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; padding: 6px 12px 14px; } .ax-agent-handoffs-sides h3 { margin-bottom: 6px; font-size: 12px; font-weight: 500; color: var(--x-muted); } .ax-agent-handoffs-side { display: flex; gap: 10px; } .ax-agent-handoffs-side + .ax-agent-handoffs-side { margin-top: 12px; } .ax-agent-handoffs-side > div { min-width: 0; overflow-wrap: anywhere; } .ax-agent-handoffs-side b { font-weight: 500; } .ax-agent-handoffs-side .ax-muted { font-size: 12px; } .ax-agent-handoffs-output { display: flex; align-items: center; gap: 6px; } .ax-agent-handoffs-output svg { flex: none; color: var(--x-muted); }
@keyframes ax-agent-handoffs-grow { from { opacity: 0; max-height: 0; } to { max-height: 90px; } }
@container ax-shell-main (max-width: 720px) { .ax-agent-handoffs-line > button { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 40px 14px; } .ax-agent-handoffs [data-col="state"] { display: none; } }
@container ax-shell-main (max-width: 520px) { .ax-agent-handoffs-line > button { grid-template-columns: minmax(0, 1fr) 40px 14px; gap: 8px; } .ax-agent-handoffs [data-col="what"] { display: none; } .ax-agent-handoffs-line { flex-wrap: wrap; } .ax-agent-handoffs-line > button { flex: 1 0 100%; } .ax-agent-handoffs-answer { width: 100%; padding: 2px 10px 10px; } .ax-agent-handoffs-answer > * { flex: 1; } .ax-agent-handoffs-sides { grid-template-columns: 1fr; } .ax-agent-handoffs-id { display: none; } .ax-agent-handoffs-top { padding-inline: 8px; } }
`;
