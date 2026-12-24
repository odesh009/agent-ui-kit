"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "../components/button";
import { Dialog } from "../components/dialog";
import { DropdownMenu } from "../components/dropdown-menu";
import { SegmentedControl } from "../components/segmented-control";
import { Select } from "../components/select";
import { TextArea } from "../components/text-area";
import { Dot, formatDuration, PixelMark, toneColor, useNow, type Tone } from "../lib/agent";
import { cx, Icon, Live, prefersReduced, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, Loading, Page, PageHeader, PageTabs, PageToolbar, ShellIcon, Skeleton, SkeletonDetail, useHotkeys, useRove, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Inbox board – every background task as a card under Needs you, Running or Done. A decision shows in place, then the card glides over.
 */

export type AgentInboxBoardStatus = "waiting" | "failed" | "running" | "done" | "stopped";
export type AgentInboxBoardTask = {
  id: string;
  title: string;
  description?: string;
  /** Id of the agent */
  agent: string;
  status: AgentInboxBoardStatus;
  /** Epoch ms; the clock ticks from here while it runs or waits */
  startedAt?: number;
  /** Ms it took, once it is done */
  elapsed?: number;
  /** How many sources it read and tools it used */
  sources?: number;
  tools?: number;
  steps?: { label: string; time?: string }[];
};
export type AgentInboxBoardAgent = { id: string; name: string; /** A tone name or any CSS color */ color?: string };
export type AgentInboxBoardScreenProps = {
  /** Every task; the column follows the status. Pass a stable array (state) */
  tasks?: AgentInboxBoardTask[];
  /** Who works on them */
  agents?: AgentInboxBoardAgent[];
  /** Board or list when the screen starts */
  defaultView?: "board" | "list";
  /** The task open when the screen starts */
  defaultOpen?: string | null;
  /** Yes to a task that waits */
  onApprove?: (task: AgentInboxBoardTask) => void;
  /** No to a task that waits */
  onReject?: (task: AgentInboxBoardTask) => void;
  /** Retry a failed task */
  onRetry?: (task: AgentInboxBoardTask) => void;
  /** Shows Open on running and done tasks */
  onOpen?: (task: AgentInboxBoardTask) => void;
  /** A task was started from New task */
  onCreate?: (task: AgentInboxBoardTask) => void;
  /** Gray cards and panel */
  loading?: boolean;
  /** No tasks at all */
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

type Task = AgentInboxBoardTask; type Column = "needs" | "running" | "done";
const AGENTS: AgentInboxBoardAgent[] = [{ id: "builder", name: "Builder", color: "blue" }, { id: "scout", name: "Scout", color: "teal" }, { id: "scribe", name: "Scribe", color: "purple" }, { id: "ledger", name: "Ledger", color: "amber" }];
const T0 = new Date(2026, 5, 9, 14, 30).getTime();
const MIN = 60_000;
const SAMPLE: Task[] = [
  { id: "migrate", title: "Move the orders table to the new schema", description: "The dry run is clean. It wants to run the migration on production, which locks the table for about 40 seconds.", agent: "builder", status: "waiting", startedAt: T0 - 18 * MIN, sources: 6, tools: 14, steps: [{ label: "Read the current schema", time: "42s" }, { label: "Wrote the migration", time: "3m 10s" }, { label: "Ran it on a copy with 2.1M rows", time: "6m 04s" }, { label: "Waits for your approval" }] },
  { id: "invoices", title: "Match the May invoices", description: "The bank export could not be read: the file is protected with a password.", agent: "ledger", status: "failed", startedAt: T0 - 34 * MIN, elapsed: 4 * MIN, sources: 2, tools: 5, steps: [{ label: "Opened 118 invoices", time: "1m 20s" }, { label: "Bank export refused", time: "12s" }] },
  { id: "pricing", title: "Compare the pricing pages of six vendors", description: "Reads plans, limits and discounts into one table.", agent: "scout", status: "running", startedAt: T0 - 7 * MIN, sources: 23, tools: 9, steps: [{ label: "Found the pricing pages", time: "50s" }, { label: "Read four of six", time: "5m 12s" }, { label: "Reading Corvia" }] },
  { id: "limits", title: "Add rate limits to the public API", description: "One limit per key, with a clear error and a header that says when to try again.", agent: "builder", status: "running", startedAt: T0 - 22 * MIN, sources: 11, tools: 31, steps: [{ label: "Wrote failing tests", time: "4m 02s" }, { label: "Added the limiter", time: "11m 40s" }, { label: "Running the test suite" }] },
  { id: "notes", title: "Draft the release notes for 4.2", agent: "scribe", status: "running", startedAt: T0 - 2 * MIN, sources: 14, tools: 3, steps: [{ label: "Read 38 merged changes", time: "1m 15s" }, { label: "Sorting them by who they matter to" }] },
  { id: "flaky", title: "Fix the flaky checkout test", description: "A timer was not cleaned up between tests.", agent: "builder", status: "done", elapsed: 9 * MIN + 12_000, sources: 4, tools: 17, steps: [{ label: "Reproduced it", time: "3m 30s" }, { label: "Cleared the timer", time: "1m 02s" }, { label: "Ran it 200 times", time: "4m 40s" }] },
  { id: "logistics", title: "Market note on logistics", agent: "scout", status: "done", elapsed: 26 * MIN, sources: 41, tools: 12, steps: [{ label: "Collected 41 sources", time: "14m 20s" }, { label: "Wrote two pages", time: "11m 40s" }] },
  { id: "weekly", title: "Weekly update", agent: "scribe", status: "stopped", elapsed: 48_000, steps: [{ label: "You stopped it" }] },
];
const COLUMNS: { id: Column; label: string; empty: string }[] = [{ id: "needs", label: "Needs you", empty: "Nothing waits on you" }, { id: "running", label: "Running", empty: "Nothing runs right now" }, { id: "done", label: "Done", empty: "Nothing finished yet" }];
const STATUS: Record<AgentInboxBoardStatus, { label: string; tone: Tone; column: Column }> = { waiting: { label: "Needs approval", tone: "amber", column: "needs" }, failed: { label: "Failed", tone: "red", column: "needs" }, running: { label: "Running", tone: "blue", column: "running" }, done: { label: "Done", tone: "green", column: "done" }, stopped: { label: "Stopped", tone: "gray", column: "done" } };
const statusOf = (t: Task) => STATUS[t.status] ?? STATUS.stopped;
const GLYPH = { waiting: "M12 7v5l3 2", failed: "M9 9l6 6M15 9l-6 6", done: "M8 12.500l2.700 2.700L16 9.500", stopped: "M9 9h6v6H9z" };
const State = ({ status }: { status: AgentInboxBoardStatus }) => (status === "running" ? <i className="ax-agent-inbox-board-ring" aria-hidden="true" />
  : <svg className="ax-agent-inbox-board-glyph" viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: toneColor(STATUS[status]?.tone ?? "gray") }}><circle cx="12" cy="12" r="9.500" /><path d={GLYPH[status] ?? GLYPH.stopped} /></svg>);

export function AgentInboxBoardScreen({ tasks, agents = AGENTS, defaultView = "board", defaultOpen = "migrate", onApprove, onReject, onRetry, onOpen, onCreate, loading, empty, workspace, user, onNavigate, className }: AgentInboxBoardScreenProps) {
  const sample = !tasks, source = tasks ?? SAMPLE;
  const [seen, setSeen] = useState(source);
  const [list, setList] = useState(source);
  // A card keeps its column for a moment after its state changed
  const [held, setHeld] = useState<Record<string, Column>>({});
  const hold = (next: Task[], before: Task[]) => {
    const moved = next.flatMap((t) => { const was = before.find((b) => b.id === t.id); return was && statusOf(was).column !== statusOf(t).column ? [[t.id, held[t.id] ?? statusOf(was).column] as const] : []; });
    if (moved.length) setHeld((h) => ({ ...h, ...Object.fromEntries(moved) }));
  };
  if (seen !== source) { setSeen(source); setList(source); hold(source, list); }
  useEffect(() => { if (!Object.keys(held).length) return; const timer = setTimeout(() => setHeld({}), prefersReduced() ? 0 : 750); return () => clearTimeout(timer); }, [held]);

  const all = empty ? [] : list, ticking = !loading && all.some((t) => t.startedAt && (t.status === "running" || t.status === "waiting"));
  const real = useNow(ticking), [mounted] = useState(() => Date.now()), now = sample ? T0 + Math.max(0, real - mounted) : real;
  const time = (t: Task) => (t.elapsed !== undefined && t.status !== "running" && t.status !== "waiting" ? formatDuration(t.elapsed) : t.startedAt ? formatDuration(Math.max(0, Math.floor((now - t.startedAt) / 1000) * 1000)) : "");
  const agentOf = (id: string) => agents.find((a) => a.id === id);
  const [view, setView] = useState(defaultView);
  const [tab, setTab] = useState<"all" | Column>("all");
  const [who, setWho] = useState<string[]>([]);
  const [openId, setOpenId] = useState(defaultOpen);
  const [creating, setCreating] = useState(false);
  const columnOf = (t: Task) => held[t.id] ?? statusOf(t).column;
  const mine = all.filter((t) => !who.length || who.includes(t.agent));
  const open = all.find((t) => t.id === openId);
  const count = (c: Column) => mine.filter((t) => statusOf(t).column === c).length;

  const set = (task: Task, change: Partial<Task>, step: string) => {
    const next = list.map((t) => (t.id === task.id ? { ...t, ...change, steps: [...(t.steps ?? []).filter((s) => s.time || t.status !== "waiting"), { label: step }] } : t));
    hold(next, list); setList(next);
  };
  const area = useWorkArea({
    newTab: false, defaultOpen: !!loading || !!open,
    tabs: [{ id: "task", title: "Task", icon: open && !loading ? <PixelMark id={open.agent} color={agentOf(open.agent)?.color ?? "gray"} size={14} /> : undefined, content: loading ? <SkeletonDetail label="Loading task" /> : open ? (
      <TaskPanel task={open} agent={agentOf(open.agent)} time={time(open)}
        onApprove={() => { set(open, { status: "running" }, "Goes on after your approval"); onApprove?.(open); }}
        onReject={() => { set(open, { status: "stopped", elapsed: open.startedAt ? now - open.startedAt : undefined }, "You rejected it"); onReject?.(open); }}
        onRetry={() => { set(open, { status: "running", startedAt: now, elapsed: undefined }, "Trying again"); onRetry?.(open); }} onOpen={onOpen && (() => onOpen(open))} />
    ) : <EmptyState bare tall icon={null} title="No task open" text="Pick a card to see every step." /> }],
  });
  const show = (t: Task) => { setOpenId(t.id); area.show("task"); };

  // Cards glide from where they were to where they are
  const root = useRef<HTMLDivElement>(null), places = useRef(new Map<string, DOMRect>());
  const layout = `${view}${tab}${who}${mine.map((t) => t.id + columnOf(t))}`, was = useRef(layout);
  useLayoutEffect(() => {
    const cards = [...(root.current?.querySelectorAll<HTMLElement>("[data-task]") ?? [])];
    if (was.current !== layout && !prefersReduced()) cards.forEach((el) => {
      const from = places.current.get(el.dataset.task!), to = el.getBoundingClientRect();
      if (from && (from.x !== to.x || from.y !== to.y)) el.animate?.([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)`, zIndex: 2 }, { transform: "none", zIndex: 2 }], { duration: 380, easing: "cubic-bezier(.22,1,.36,1)" });
    });
    was.current = layout;
    places.current = new Map(cards.map((el) => [el.dataset.task!, el.getBoundingClientRect()]));
  });
  const step = (by: number) => () => {
    const items = [...(root.current?.querySelectorAll<HTMLElement>("[data-rove]") ?? [])], focused = items.indexOf(document.activeElement as HTMLElement), at = focused >= 0 ? focused : items.findIndex((el) => el.getAttribute("aria-current"));
    const el = items[Math.min(items.length - 1, Math.max(0, at + by))];
    el?.focus(); el?.scrollIntoView?.({ block: "nearest" });
  };
  const scope = useHotkeys<HTMLSpanElement>({ j: step(1), k: step(-1) });
  const rove = useRove(root, "y");

  const create = (text: string, agent: string) => {
    let n = 1;
    while (list.some((t) => t.id === `task-${n}`)) n++;
    const [title, ...rest] = text.trim().split("\n"), task: Task = { id: `task-${n}`, title, description: rest.join("\n").trim() || undefined, agent, status: "running", startedAt: now, steps: [{ label: "Reading what you asked for" }] };
    setList([task, ...list]); setTab("all"); setWho([]); setCreating(false); show(task); onCreate?.(task);
  };
  const card = (t: Task) => {
    const s = statusOf(t), agent = agentOf(t.agent), current = t.id === openId && area.isOpen, last = t.steps?.[t.steps.length - 1]?.label;
    return (
      <li key={t.id} data-task={t.id}><button type="button" data-rove className={view === "board" ? "ax-agent-inbox-board-card" : "ax-agent-inbox-board-row"} aria-current={current ? "true" : undefined} aria-label={`${t.title}, ${s.label}, ${agent?.name ?? "Removed agent"}`} onClick={() => show(t)}>
        {view === "board" ? <>
          <b title={t.title}>{t.title}</b>{last && <span className="ax-agent-inbox-board-last ax-cut">{last}</span>}
          <span className="ax-agent-inbox-board-foot"><PixelMark id={t.agent} color={agent?.color ?? "gray"} size={14} active={t.status === "running"} /><span className="ax-cut ax-agent-inbox-board-agent">{agent?.name ?? "Removed agent"}</span><span className="ax-agent-inbox-board-state"><State status={t.status} /><span className="ax-agent-inbox-board-word">{s.label}</span><span className="ax-num">{time(t)}</span></span></span>
        </> : <><State status={t.status} /><span className="ax-agent-inbox-board-main"><b className="ax-cut" title={t.title}>{t.title}</b><small className="ax-cut">{last ?? s.label}</small></span><span className="ax-agent-inbox-board-by"><PixelMark id={t.agent} color={agent?.color ?? "gray"} size={14} active={t.status === "running"} /><span>{agent?.name ?? "Removed agent"}</span></span><span className="ax-agent-inbox-board-label">{s.label}</span><span className="ax-agent-inbox-board-time ax-num">{time(t)}</span></>}
      </button></li>
    );
  };
  const columns = COLUMNS.filter((c) => tab === "all" || tab === c.id);

  return (
    <AppShell active="Tasks" nav={agentNav({ Inbox: count("needs") || undefined })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Task" className={cx("ax-agent-inbox-board", className)}>
      <Styles id="agent-inbox-board" css={css} />
      <PageHeader title="Tasks" count={loading ? undefined : all.length} />
      <PageToolbar label="Filter and view" end={<>
        <DropdownMenu align="end" title="Agents" items={[...agents.map((a) => ({ label: a.name, icon: <PixelMark id={a.id} color={a.color} size={14} />, checked: who.includes(a.id), type: "checkbox" as const, keepOpen: true, onSelect: () => setWho((w) => (w.includes(a.id) ? w.filter((x) => x !== a.id) : [...w, a.id])) })), ...(who.length ? [{ label: "Everyone", divider: true, onSelect: () => setWho([]) }] : [])]}
          trigger={({ triggerProps }) => <Button {...triggerProps} size="sm" variant="ghost" disabled={loading} aria-label={who.length ? `Agents: ${who.map((id) => agentOf(id)?.name ?? id).join(", ")}` : "Agents"} icon={<ShellIcon name="agents" size={14} />}><span className="ax-agent-inbox-board-wide">{who.length ? `${agentOf(who[0])?.name ?? who[0]}${who.length > 1 ? ` +${who.length - 1}` : ""}` : "Agents"}</span></Button>} />
        <SegmentedControl size="sm" variant="tray" aria-label="View" value={view} onChange={setView} options={[{ value: "board", icon: <ShellIcon name="board" />, ariaLabel: "Board" }, { value: "list", icon: <Icon name="list" />, ariaLabel: "List" }]} />
        <Button size="sm" variant="primary" aria-label="New task" disabled={loading} icon={<Icon name="plus" size={14} />} onClick={() => setCreating(true)}><span className="ax-agent-inbox-board-wide">New task</span></Button></>}>
        <PageTabs label="Tasks" value={tab} onChange={setTab} tabs={[{ id: "all", label: "All" }, ...COLUMNS.map((c) => ({ id: c.id, label: c.label, count: loading ? undefined : count(c.id) }))]} />
      </PageToolbar>
      <span ref={scope} hidden />
      <Page>
        {!loading && !all.length ? <EmptyState title="No tasks yet" text="Hand something to an agent, and follow it here." icon={<ShellIcon name="tasks" />} action={<Button size="sm" variant="secondary" onClick={() => setCreating(true)}>New task</Button>} /> : (
          <div ref={root} className={view === "board" ? "ax-agent-inbox-board-board" : "ax-agent-inbox-board-list"} style={{ "--n": columns.length } as CSSProperties} onKeyDown={rove}>
            {columns.map((c, k) => { const of = mine.filter((t) => columnOf(t) === c.id); return (
              <section key={c.id} aria-label={c.label}><h2>{c.label}{!loading && <span className="ax-num">{of.length}</span>}</h2>
                {loading ? <Loading label={`Loading ${c.label}`}>{Array.from({ length: 3 - k }, (_, i) => <div key={i} className={view === "board" ? "ax-agent-inbox-board-card" : "ax-agent-inbox-board-row"}><Skeleton width={view === "board" ? "86%" : 14} height={10} line={20} /><Skeleton width={view === "board" ? "58%" : 180} height={9} line={18} />{view === "board" && <Skeleton width="42%" height={9} line={26} />}</div>)}</Loading>
                  : of.length ? <ul>{of.map(card)}</ul> : <p className="ax-agent-inbox-board-none">{c.empty}</p>}
              </section>); })}
          </div>
        )}
      </Page>
      <Live>{loading ? "" : `${count("needs")} ${count("needs") === 1 ? "task needs" : "tasks need"} you, ${count("running")} running`}</Live>
      <NewTask open={creating} agents={agents} onClose={() => setCreating(false)} onCreate={create} />
    </AppShell>
  );
}

function TaskPanel({ task: t, agent, time, onApprove, onReject, onRetry, onOpen }: { task: Task; agent?: AgentInboxBoardAgent; time: string; onApprove: () => void; onReject: () => void; onRetry: () => void; onOpen?: () => void }) {
  const s = statusOf(t), steps = t.steps ?? [], active = t.status === "running" || t.status === "waiting";
  const actions = t.status === "waiting" ? <><Button size="sm" variant="primary" onClick={onApprove}>Approve</Button><Button size="sm" variant="secondary" onClick={onReject}>Reject</Button></> : t.status === "failed" ? <Button size="sm" variant="primary" icon={<Icon name="refresh" size={14} />} onClick={onRetry}>Retry</Button> : onOpen ? <Button size="sm" variant="secondary" iconRight={<Icon name="right" size={13} />} onClick={onOpen}>Open</Button> : undefined;
  return (
    <Detail leading={<PixelMark id={t.agent} color={agent?.color ?? "gray"} size={34} active={t.status === "running"} />} title={t.title} text={agent?.name ?? "Removed agent"} actions={actions}>
      <p className="ax-agent-inbox-board-now"><State status={t.status} /><b>{s.label}</b><span className="ax-muted ax-num">{time}</span></p>
      {t.description && <p className="ax-agent-inbox-board-text">{t.description}</p>}
      <DetailSection title="Steps">{steps.length ? <ol className="ax-agent-inbox-board-steps">{steps.map((x, i) => { const now = active && i === steps.length - 1; return <li key={i} data-now={now || undefined}>{now ? <State status={t.status} /> : <Icon name={t.status === "failed" && i === steps.length - 1 ? "alert" : "check"} size={14} />}<span>{x.label}</span>{x.time && <time className="ax-num">{x.time}</time>}</li>; })}</ol> : <p className="ax-muted">No steps yet</p>}</DetailSection>
      {(t.sources !== undefined || t.tools !== undefined) && <DetailSection title="So far"><Facts items={[{ label: "Sources read", value: t.sources }, { label: "Tool calls", value: t.tools }]} /></DetailSection>}
    </Detail>
  );
}

function NewTask({ open, agents, onClose, onCreate }: { open: boolean; agents: AgentInboxBoardAgent[]; onClose: () => void; onCreate: (text: string, agent: string) => void }) {
  const [text, setText] = useState(""), [agent, setAgent] = useState(agents[0]?.id ?? "");
  useEffect(() => { if (open) setText(""); }, [open]);
  const start = () => { if (text.trim()) onCreate(text, agent); };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()} size="sm" title="New task" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); start(); } }}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!text.trim()} aria-keyshortcuts="Meta+Enter Control+Enter" onClick={start}>Start task</Button></>}>
      <div className="ax ax-agent-inbox-board-new"><TextArea label="What should it do?" placeholder="The first line becomes the title" minRows={3} maxRows={8} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        {agents.length > 0 && <Select label="Agent" value={agent} onChange={setAgent} options={agents.map((a) => ({ value: a.id, label: a.name, icon: <PixelMark id={a.id} color={a.color} size={14} /> }))} />}</div>
    </Dialog>
  );
}

const css = /* css */ `
.ax-agent-inbox-board-board { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 320px)); gap: 14px; align-items: start; }
.ax-agent-inbox-board section > h2 { display: flex; gap: 7px; height: 28px; padding: 0 4px; font-size: 12px; font-weight: 500; } .ax-agent-inbox-board section > h2 span { font-weight: 400; color: var(--x-muted); }
.ax-agent-inbox-board-board :is(ul, section > div) { display: grid; gap: 8px; } .ax-agent-inbox-board-board li { position: relative; min-width: 0; } .ax-agent-inbox-board-none { padding: 14px 12px; border-radius: var(--x-rl); border: 1px dashed var(--x-border2); font-size: 12px; color: var(--x-muted); }
.ax-agent-inbox-board-card { display: flex; flex-direction: column; width: 100%; padding: 12px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); transition: background-color .14s, box-shadow .14s; } button.ax-agent-inbox-board-card:hover { background: color-mix(in srgb, var(--x-ink) 2.5%, var(--x-surface)); } .ax-agent-inbox-board-card[aria-current] { box-shadow: 0 0 0 1.5px var(--x-ink); } .ax-agent-inbox-board .ax-agent-inbox-board-card:focus-visible { outline-offset: -2px; }
.ax-agent-inbox-board-card > b { font-weight: 500; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; } .ax-agent-inbox-board-last { margin-top: 2px; font-size: 12px; color: var(--x-muted); }
.ax-agent-inbox-board-foot { display: flex; align-items: center; gap: 7px; min-width: 0; margin-top: 12px; font-size: 12px; color: var(--x-muted); } .ax-agent-inbox-board-agent { flex: 1; } .ax-agent-inbox-board-state { display: inline-flex; align-items: center; gap: 5px; flex: none; }
.ax-agent-inbox-board-glyph { flex: none; } .ax-agent-inbox-board-ring { flex: none; width: 13px; height: 13px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--x-blue) 25%, transparent); border-top-color: var(--x-blue); animation: ax-spin .9s linear infinite; }
.ax-agent-inbox-board-list section + section { margin-top: 18px; } .ax-agent-inbox-board-list li + li { border-top: .5px solid var(--x-border); } .ax-agent-inbox-board-row { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 50px; padding: 0 10px; border-radius: var(--x-r); } button.ax-agent-inbox-board-row:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-inbox-board-row[aria-current] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-inbox-board .ax-agent-inbox-board-row:focus-visible { outline-offset: -2px; }
.ax-agent-inbox-board-main { flex: 1; min-width: 0; } .ax-agent-inbox-board-main b { display: block; font-weight: 500; } .ax-agent-inbox-board-main small { display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-agent-inbox-board-by { display: flex; align-items: center; gap: 7px; flex: none; width: 84px; font-size: 12px; } .ax-agent-inbox-board-label { flex: none; width: 96px; font-size: 12px; color: var(--x-muted); } .ax-agent-inbox-board-time { flex: none; width: 58px; text-align: right; font-size: 12px; color: var(--x-muted); }
.ax-agent-inbox-board-now { display: flex; align-items: center; gap: 8px; margin-top: 16px; } .ax-agent-inbox-board-now b { font-weight: 500; } .ax-agent-inbox-board-text { margin-top: 8px; color: var(--x-muted); overflow-wrap: anywhere; }
.ax-agent-inbox-board-steps li { display: flex; align-items: flex-start; gap: 9px; padding: 4px 0; } .ax-agent-inbox-board-steps li > :first-child { flex: none; margin-top: 3px; color: var(--x-muted); } .ax-agent-inbox-board-steps span { flex: 1; min-width: 0; overflow-wrap: anywhere; } .ax-agent-inbox-board-steps time { flex: none; font-size: 12px; color: var(--x-muted); } .ax-agent-inbox-board-steps li[data-now] span { font-weight: 500; }
.ax-agent-inbox-board-new { display: grid; gap: 14px; }
@container ax-shell-main (max-width: 860px) { .ax-agent-inbox-board-board .ax-agent-inbox-board-word, .ax-agent-inbox-board-label { display: none; } }
@container ax-shell-main (max-width: 500px) { .ax-agent-inbox-board-wide { display: none; } .ax-agent-inbox-board-board { grid-template-columns: minmax(0, 1fr); } .ax-agent-inbox-board-board .ax-agent-inbox-board-word { display: inline; } .ax-agent-inbox-board-main small, .ax-agent-inbox-board-by > span { display: none; } .ax-agent-inbox-board-by { width: auto; } .ax-agent-inbox-board-row { min-height: 42px; } }
@media (pointer: coarse) { .ax-agent-inbox-board-row { min-height: 50px; } }
`;
