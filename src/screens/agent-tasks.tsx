"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../components/button";
import { DropdownMenu } from "../components/dropdown-menu";
import { Tooltip } from "../components/tooltip";
import { formatAgo, Tag, useNow } from "../lib/agent";
import { cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, agentNav, ArtifactChips, Detail, DetailSection, EmptyState, Facts, Loading, Page, PageHeader, PageTabs, ShellIcon, SkeletonDetail, SkeletonRows, useHotkeys, useWorkArea, type ShellArtifact, type ShellUser, type WorkspaceSource } from "../lib/shell";

/*
 * Agent / Tasks – the work as tasks grouped by project, however many agents run behind it. A row is a ring and where it
 * is in words; it opens what happened so far and what it made.
 */

export type AgentTasksAsk = { id: string; question: string; kind?: "decision" | "pick" | "approval" | "question" };
export type AgentTasksTask = {
  id: string;
  title: string;
  project: string;
  /** Running when left out */
  status?: "planning" | "running" | "paused";
  /** Where it is in words, e.g. "Writing the draft" */
  statusText?: string;
  /** Fill the ring and show as 2/4 */
  steps?: { label: string; done?: boolean }[];
  /** File names, keys of `artifacts` */
  artifacts?: string[];
  /** What waits on you in the Inbox, by the ids there */
  asks?: AgentTasksAsk[];
  /** How much waits on you, for a task without asks listed */
  needs?: number;
  /** Epoch ms */
  updatedAt: number;
  /** Lists it under Done */
  done?: boolean;
  goal?: string;
  /** e.g. "Mon 10:12" */
  started?: string;
  /** What happened so far, newest first */
  history?: { text: string; at: string }[];
  /** What you chose before */
  decided?: { question: string; answer: string; at?: string };
};
export type AgentTasksLabels = { tasks: string; active: string; done: string; newTask: string; create: string; placeholder: string; needsYou: string; decide: string; decisionOne: string; decisionMany: string; showAgents: string; happened: string; made: string; goal: string; steps: string; decided: string; planning: string; running: string; paused: string };
export type AgentTasksScreenProps = {
  /** Every task. Pass a stable array (state) */
  tasks?: AgentTasksTask[];
  /** Order of the groups, and the choices for a new task; by default as they appear in tasks */
  projects?: string[];
  /** What each artifact shows in its tab, by file name */
  artifacts?: Record<string, ShellArtifact>;
  defaultTab?: "active" | "done";
  /** The task open on the right at the start */
  defaultSelected?: string | null;
  onSelect?: (id: string) => void;
  onCreate?: (task: AgentTasksTask) => void;
  /** Decide, or a row's badge (default: onNavigate("Inbox")) */
  onOpenInbox?: (taskId: string, itemId?: string) => void;
  onOpenArtifact?: (task: string, name: string) => void;
  onArtifactChange?: (name: string, artifact: ShellArtifact) => void;
  /** Suggested in a New tab of the panel */
  suggested?: WorkspaceSource[];
  labels?: Partial<AgentTasksLabels>;
  loading?: boolean;
  /** No tasks at all */
  empty?: boolean;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** The label of a sidebar item, "Agent Orchestration" from Show agents */
  onNavigate?: (label: string) => void;
  className?: string;
};

const LABELS: AgentTasksLabels = { tasks: "Tasks", active: "Active", done: "Done", newTask: "New task", create: "Create", placeholder: "What should get done?", needsYou: "Needs you", decide: "Decide", decisionOne: "1 decision waiting", decisionMany: "{n} decisions waiting", showAgents: "Show agents", happened: "What happened", made: "Made so far", goal: "Goal", steps: "Steps", decided: "You decided", planning: "Planning", running: "Working on it", paused: "Paused" };
const T0 = Date.UTC(2026, 10, 19, 9, 41), ago = (minutes: number) => T0 - minutes * 60_000;
const steps = (done: number, ...labels: string[]) => labels.map((label, i) => ({ label, done: i < done }));
const SAMPLE: AgentTasksTask[] = [
  { id: "ingest", title: "Move the ingest pipeline to a queue", project: "Northwind", statusText: "Waiting for the queue", steps: steps(3, "Parse the event format", "Retry failed batches", "Load test", "Build on the chosen queue"), artifacts: ["load-test.csv", "queue-options.md"], asks: [{ id: "queue", question: "Which queue should the pipeline run on?", kind: "decision" }], updatedAt: ago(12), goal: "Events reach the warehouse within a minute, and none get lost.", started: "Mon 10:12", history: [{ text: "Asked which queue to use", at: "08:56" }, { text: "Load test held 2,400 events a second", at: "03:10" }, { text: "Merged the retry logic", at: "Tue" }], decided: { question: "Which region first?", answer: "Frankfurt", at: "Mon" } },
  { id: "summary", title: "One-page summary for Thursday", project: "Northwind", statusText: "Writing the draft", steps: steps(1, "Collect results", "Write the page", "Check numbers"), artifacts: ["northwind-summary.md"], updatedAt: ago(4), goal: "One page for the customer, in plain words.", started: "09:21", history: [{ text: "Collected results from three tasks", at: "09:26" }] },
  { id: "rates", title: "Limit requests per customer in the public API", project: "Platform", statusText: "Running tests", steps: steps(2, "Write a failing test", "Add the limiter", "Run all tests", "Open a pull request"), updatedAt: ago(1), goal: "No customer can slow down the others.", started: "08:40", history: [{ text: "Added a limiter with 100 requests a minute", at: "09:31" }] },
  { id: "deps", title: "Update dependencies with security notes", project: "Platform", status: "paused", statusText: "Paused by you", steps: steps(4, "List them", "Read the notes", "Update 6 small ones", "Test", "Update the queue client"), updatedAt: ago(190), started: "Yesterday", history: [{ text: "You paused it until the release is out", at: "Yesterday" }] },
  { id: "names", title: "Pick a name for the scoring page", project: "Evalkit", asks: [{ id: "name", question: "Which of these four names do you like?", kind: "pick" }, { id: "domain", question: "Buy the domain for $12 a year?", kind: "approval" }], statusText: "Four names to choose from", steps: steps(2, "Collect ideas", "Check trademarks", "Choose", "Rename"), updatedAt: ago(65), started: "Yesterday", artifacts: ["names.md"] },
  { id: "flaky", title: "Find out why two evals change every night", project: "Evalkit", status: "planning", updatedAt: ago(2), started: "09:38" },
  { id: "invoice", title: "Rebuild the invoice template", project: "Platform", done: true, statusText: "Merged", steps: steps(3, "Design", "Build", "Merge"), updatedAt: ago(2900), started: "Mon" },
  { id: "kickoff", title: "Notes from the kickoff call", project: "Northwind", done: true, statusText: "Sent to 5 people", updatedAt: ago(4400), artifacts: ["kickoff-notes.md"] },
];
const ARTIFACTS: Record<string, ShellArtifact> = {
  "load-test.csv": { updated: "6 h ago", table: [["Rate per second", "Sent", "Lost"], ["600", "36000", "0"], ["1200", "72000", "0"], ["2400", "144000", "0"], ["Total", "=SUM(B2:B4)", "=SUM(C2:C4)"]] },
  "queue-options.md": { updated: "45 min ago", doc: { title: "Queue options", paragraphs: ["All three carry the load. They differ in replay, cost and upkeep."], bullets: ["SQS: about $90 a month, no replay", "Kafka: about $410 a month, replay for 7 days", "Postgres: no extra cost, near its limit"] } },
  "northwind-summary.md": { updated: "4 min ago", doc: { title: "Where the pipeline stands", paragraphs: ["Your events now arrive in the warehouse within a minute."] } },
  "names.md": { updated: "1 h ago", doc: { title: "Names", bullets: ["Scorecard", "Tally", "Benchmark room", "Evalboard"] } },
  "kickoff-notes.md": { updated: "3 days ago", doc: { title: "Kickoff", bullets: ["[x] Agree on the event format", "[ ] Name a contact for support"] } },
};
const askCount = (t: AgentTasksTask) => t.asks?.length ?? t.needs ?? 0;

function TaskRing({ task }: { task: AgentTasksTask }) {
  const total = task.steps?.length ?? 0, share = task.done ? 1 : total ? task.steps!.filter((s) => s.done).length / total : 0;
  if (task.done) return <span className="ax-agent-tasks-done" aria-hidden="true"><Icon name="check" size={11} strokeWidth={3} /></span>;
  return <svg className="ax-agent-tasks-ring" data-status={task.status ?? "running"} viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><circle cx="9" cy="9" r="7" strokeDasharray={task.status === "planning" ? "2.200 2.200" : undefined} />{share > 0 && <circle cx="9" cy="9" r="7" pathLength="1" strokeDasharray={`${share} 1`} transform="rotate(-90 9 9)" />}{task.status === "paused" && <path d="M7.500 6.500v5M10.500 6.500v5" />}</svg>;
}

export function AgentTasksScreen({ tasks = SAMPLE, projects, artifacts = ARTIFACTS, defaultTab = "active", defaultSelected = "ingest", onSelect, onCreate, onOpenInbox, onOpenArtifact, onArtifactChange, suggested, labels, loading, empty, workspace = "AgentUI", user, onNavigate, className }: AgentTasksScreenProps) {
  const t = { ...LABELS, ...labels };
  const [seen, setSeen] = useState(tasks);
  const [list, setList] = useState(tasks);
  if (seen !== tasks) { setSeen(tasks); setList(tasks); }
  const all = empty ? [] : list;
  const [tab, setTab] = useState(defaultTab);
  const [openId, setOpenId] = useState(defaultSelected);
  const [folded, setFolded] = useState<string[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const tree = useRef<HTMLUListElement>(null), field = useRef<HTMLInputElement>(null), made = useRef(0);
  // The sample keeps its own clock, so its times always read the same
  const sample = tasks === SAMPLE, real = useNow(true, 30_000), [mounted] = useState(() => Date.now()), now = sample ? T0 + Math.max(0, real - mounted) : real;

  const names = [...new Set([...(projects ?? []), ...list.map((x) => x.project)])];
  const [project, setProject] = useState<string | null>(null);
  const target = project ?? all.find((x) => x.id === openId)?.project ?? names[0] ?? "General";
  const shown = all.filter((x) => !!x.done === (tab === "done"));
  const groups = names.map((name) => ({ name, items: shown.filter((x) => x.project === name) })).filter((g) => g.items.length);
  const needs = all.reduce((sum, x) => sum + (x.done ? 0 : askCount(x)), 0);
  const ids = groups.flatMap((g) => [`group:${g.name}`, ...(folded.includes(g.name) ? [] : g.items.map((x) => x.id))]);
  const stop = cursor && ids.includes(cursor) ? cursor : openId && ids.includes(openId) ? openId : ids[0];

  const open = all.find((x) => x.id === openId);
  const inbox = (task: AgentTasksTask, item?: string) => (onOpenInbox ? onOpenInbox(task.id, item) : onNavigate?.("Inbox"));
  const words = (x: AgentTasksTask) => x.statusText ?? (x.asks?.[0]?.question || t[x.status ?? "running"]);
  const asks = open && !open.done ? askCount(open) : 0;
  const area = useWorkArea({
    artifacts, onArtifactChange, onOpenArtifact: (name) => { if (open) onOpenArtifact?.(open.id, name); }, defaultOpen: !!loading || !!open || !!empty,
    newTab: { sources: suggested ?? Object.keys(artifacts).slice(0, 4).map((name) => ({ id: name, title: name, source: artifacts[name].updated, artifact: name })) },
    tabs: [{ id: "task", title: "Task", icon: "tasks", content: loading ? <SkeletonDetail label="Loading task" /> : !open ? <EmptyState bare tall icon={null} title="No task open" text="Pick one to see what happened and what it made." /> : (
      <Detail key={open.id} title={open.title} text={open.project} foot={<Button size="sm" variant="ghost" icon={<ShellIcon name="agents" size={14} />} onClick={() => onNavigate?.("Agent Orchestration")}>{t.showAgents}</Button>}>
        {asks > 0 && <div className="ax-agent-tasks-ask"><div><b>{asks === 1 ? t.decisionOne : t.decisionMany.replace("{n}", `${asks}`)}</b>{open.asks?.[0] && <p>{open.asks[0].question}</p>}</div><Button size="sm" aria-label={open.asks?.[0] ? `${t.decide}: ${open.asks[0].question}` : t.decide} onClick={() => inbox(open, open.asks?.[0]?.id)}>{t.decide}</Button></div>}
        <DetailSection title="About"><Facts items={[{ label: "Status", value: open.done ? <Tag tone="green">{t.done}</Tag> : words(open) }, { label: "Started", value: open.started }]} /></DetailSection>
        {open.goal && <DetailSection title={t.goal}><p>{open.goal}</p></DetailSection>}
        {!!open.steps?.length && <DetailSection title={t.steps}><ul className="ax-agent-tasks-steps">{open.steps.map((s, i) => <li key={i} data-done={s.done || undefined}>{s.done ? <Icon name="check" size={13} /> : <i />}<span>{s.label}</span><span className="ax-sr">, {s.done ? "done" : "to do"}</span></li>)}</ul></DetailSection>}
        {!!open.artifacts?.length && <DetailSection title={t.made}><ArtifactChips names={open.artifacts} onOpen={(name) => area.open(name, open.title)} /></DetailSection>}
        {open.decided && <DetailSection title={t.decided}><p className="ax-muted">{open.decided.question}</p><p>{open.decided.answer}{open.decided.at && <span className="ax-muted"> · {open.decided.at}</span>}</p></DetailSection>}
        <DetailSection title={t.happened}>{open.history?.length ? <ul className="ax-agent-tasks-history">{open.history.map((h, i) => <li key={i}><span>{h.text}</span><time className="ax-num">{h.at}</time></li>)}</ul> : <p className="ax-muted">Nothing yet. The first steps show up here.</p>}</DetailSection>
      </Detail>
    ) }],
  });
  const show = (id: string) => { setOpenId(id); setCursor(id); area.show("task"); onSelect?.(id); };
  const focusRow = (id: string | undefined) => { const el = id && [...(tree.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])].find((r) => r.dataset.row === id); if (el) { setCursor(id); el.focus(); el.scrollIntoView?.({ block: "nearest" }); } };
  const fold = (name: string, closed: boolean) => setFolded((l) => (closed ? [...l.filter((x) => x !== name), name] : l.filter((x) => x !== name)));

  const add = () => { setTab("active"); setAdding(true); requestAnimationFrame(() => field.current?.focus()); };
  const create = () => {
    const title = text.trim();
    if (!title) return;
    let id: string;
    do id = `task-${++made.current}`; while (list.some((x) => x.id === id));
    const task: AgentTasksTask = { id, title, project: target, status: "planning", updatedAt: sample ? T0 + Date.now() - mounted : Date.now(), started: "Just now" };
    setList((l) => [task, ...l]); setText(""); setFresh(id); fold(target, false); setSaid(`Task created in ${target}`);
    onCreate?.(task);
  };
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => { setAdding(false); setText(""); opener.current?.focus(); };
  const step = (by: number) => () => { const rows = ids.filter((i) => !i.startsWith("group:")), at = rows.indexOf(stop ?? ""); focusRow(rows[at < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, at + (tree.current?.contains(document.activeElement) ? by : 0)))]); };
  const scope = useHotkeys({ j: step(1), k: step(-1), c: add, n: add });
  const keys = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-row]")?.dataset.row;
    if (!id) return;
    const at = ids.indexOf(id), group = id.startsWith("group:") ? id.slice(6) : null;
    const handled = () => {
      if (e.key === "ArrowDown") return focusRow(ids[at + 1]);
      if (e.key === "ArrowUp") return focusRow(ids[at - 1]);
      if (e.key === "Home") return focusRow(ids[0]);
      if (e.key === "End") return focusRow(ids.at(-1));
      if (e.key === "Enter" || e.key === " ") return group !== null ? fold(group, !folded.includes(group)) : show(id);
      if (e.key === "ArrowLeft") return group !== null ? fold(group, true) : focusRow(`group:${all.find((x) => x.id === id)?.project}`);
      if (e.key === "ArrowRight" && group !== null) return folded.includes(group) ? fold(group, false) : focusRow(ids[at + 1]);
      return false;
    };
    if (handled() !== false) e.preventDefault();
  };
  // A new row grows out of nothing at the top of its project
  useLayoutEffect(() => { if (fresh) tree.current?.querySelector(`[data-fresh]`)?.scrollIntoView?.({ block: "nearest" }); }, [fresh]);

  return (
    <AppShell active="Tasks" nav={agentNav({ Inbox: loading ? undefined : needs })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Task" className={cx("ax-agent-tasks", className)}>
      <Styles id="agent-tasks" css={css} />
      <PageHeader title={t.tasks} count={loading ? undefined : shown.length} actions={<Tooltip content={t.newTask} shortcut="C" side="bottom"><button ref={opener} type="button" className="ax-shell-icon" aria-label={t.newTask} aria-keyshortcuts="C N" disabled={loading} onClick={add}><Icon name="plus" /></button></Tooltip>}>
        <span className="ax-agent-tasks-tabs"><PageTabs label="Show" value={tab} onChange={setTab} tabs={[{ id: "active", label: t.active }, { id: "done", label: t.done }]} /></span>
      </PageHeader>
      <Page ref={scope} width={820}>
        {adding && (
          <form className="ax-agent-tasks-new" onSubmit={(e) => { e.preventDefault(); create(); }} onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); close(); } }}>
            <input ref={field} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.placeholder} aria-label={t.newTask} dir="auto" />
            <DropdownMenu aria-label="Project" align="end" items={(names.length ? names : ["General"]).map((p) => ({ label: p, icon: <Icon name="folder" />, checked: p === target, onSelect: () => { setProject(p); requestAnimationFrame(() => field.current?.focus()); } }))} trigger={({ triggerProps }) => <button type="button" className="ax-btn" aria-label={`Project: ${target}`} {...triggerProps}><Icon name="folder" size={14} /><span className="ax-cut">{target}</span></button>} />
            <Button size="sm" type="submit" disabled={!text.trim()}>{t.create}</Button>
          </form>
        )}
        {loading ? <Loading label="Loading tasks"><SkeletonRows count={8} text={false} /></Loading>
          : !groups.length ? (tab === "done" ? <EmptyState title="Nothing done yet" text="Finished tasks move here." /> : <EmptyState icon={<ShellIcon name="tasks" />} title="No active tasks" text="Say what should get done, and the agents plan it." action={!adding && <Button size="sm" variant="secondary" onClick={add}>{t.newTask}</Button>} />)
          : <ul ref={tree} role="tree" aria-label={t.tasks} className="ax-agent-tasks-tree" onKeyDown={keys}>{groups.map((g) => {
            const shut = folded.includes(g.name), head = `group:${g.name}`;
            return [
              <li key={head} role="treeitem" aria-level={1} aria-expanded={!shut} aria-label={`${g.name}, ${g.items.length} ${g.items.length === 1 ? "task" : "tasks"}`} data-row={head} tabIndex={stop === head ? 0 : -1} className="ax-agent-tasks-head" onFocus={() => setCursor(head)} onClick={() => fold(g.name, !shut)}><Icon name="right" size={12} /><span className="ax-cut">{g.name}</span><span className="ax-num">{g.items.length}</span></li>,
              ...(shut ? [] : g.items.map((x, i) => {
                const n = x.done ? 0 : askCount(x), total = x.steps?.length ?? 0, done = x.steps?.filter((s) => s.done).length ?? 0, files = x.artifacts?.length ?? 0, when = formatAgo(x.updatedAt, now);
                return (
                  <li key={x.id} role="treeitem" aria-level={2} aria-posinset={i + 1} aria-setsize={g.items.length} aria-selected={x.id === openId} data-row={x.id} data-fresh={x.id === fresh || undefined} tabIndex={stop === x.id ? 0 : -1} className="ax-agent-tasks-row" suppressHydrationWarning
                    aria-label={[x.title, words(x), n && `${t.needsYou}: ${n}`, total && `${done} of ${total} steps`, files && `${files} ${files === 1 ? "file" : "files"}`, `updated ${when}`].filter(Boolean).join(", ")} onFocus={() => setCursor(x.id)} onClick={() => show(x.id)}>
                    <TaskRing task={x} />
                    <span className="ax-agent-tasks-words"><b className="ax-cut" dir="auto" title={x.title}>{x.title}</b><span className="ax-cut" title={words(x)}>{words(x)}</span></span>
                    {n > 0 && <span className="ax-agent-tasks-needs" onClick={(e) => { e.stopPropagation(); inbox(x, x.asks?.[0]?.id); }}>{t.needsYou}{n > 1 && <span className="ax-num"> {n}</span>}</span>}
                    <span className="ax-agent-tasks-col ax-num" title="Steps">{total > 0 && `${done}/${total}`}</span>
                    <span className="ax-agent-tasks-col ax-num" title="Files">{files > 0 && <><Icon name="file" size={13} />{files}</>}</span>
                    <time className="ax-agent-tasks-col ax-num" suppressHydrationWarning>{x.done ? `${t.done} · ` : ""}{when}</time>
                  </li>
                );
              })),
            ];
          })}</ul>}
      </Page>
      <Live>{said}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-agent-tasks-tabs { margin-left: 10px; }
.ax-agent-tasks-new { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; padding: 6px 6px 6px 14px; border-radius: var(--x-rl); box-shadow: 0 0 0 .5px var(--x-border2); animation: ax-agent-tasks-drop .25s var(--x-ease); } .ax-agent-tasks-new:focus-within { box-shadow: 0 0 0 1px var(--x-border2), 0 2px 8px rgba(0,0,0,.05); } .ax-agent-tasks-new input { flex: 1; } .ax-agent-tasks-new .ax-cut { max-width: 110px; }
.ax-agent-tasks-tree > li { display: flex; align-items: center; border-radius: var(--x-r); cursor: pointer; outline-offset: -2px; } .ax-agent-tasks-tree > li:focus-visible { outline: 2px solid var(--x-focus); outline-offset: -2px; }
.ax-agent-tasks-head { gap: 8px; height: 32px; padding: 0 10px; font-size: 12px; font-weight: 500; color: var(--x-muted); } .ax-agent-tasks-head:hover { color: var(--x-ink); } .ax-agent-tasks-head svg { transition: rotate .2s var(--x-ease); } .ax-agent-tasks-head[aria-expanded="true"] svg { rotate: 90deg; } .ax-agent-tasks-head .ax-num { font-weight: 400; } .ax-agent-tasks-row + .ax-agent-tasks-head, .ax-agent-tasks-head + .ax-agent-tasks-head { margin-top: 10px; }
.ax-agent-tasks-row { gap: 10px; height: 40px; padding: 0 10px; overflow: hidden; } .ax-agent-tasks-row:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-agent-tasks-row[aria-selected="true"] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); }
.ax-agent-tasks-row[data-fresh] { animation: ax-agent-tasks-grow .4s var(--x-ease); }
.ax-agent-tasks-words { display: flex; align-items: baseline; gap: 10px; flex: 1; min-width: 0; } .ax-agent-tasks-words b { flex: 0 1 auto; font-weight: 500; } .ax-agent-tasks-words > span { flex: 1 1000 0; color: var(--x-muted); font-size: 12px; }
.ax-agent-tasks-needs { flex: none; height: 20px; padding: 0 8px; border-radius: 99px; font-size: 12px; line-height: 20px; font-weight: 500; color: color-mix(in srgb, var(--x-amber) 72%, var(--x-ink)); background: color-mix(in srgb, var(--x-amber) 15%, transparent); } .ax-agent-tasks-needs:hover { background: color-mix(in srgb, var(--x-amber) 26%, transparent); }
.ax-agent-tasks-col { display: flex; align-items: center; justify-content: flex-end; gap: 3px; flex: none; width: 30px; font-size: 12px; color: var(--x-muted); } time.ax-agent-tasks-col { width: auto; min-width: 34px; }
.ax-agent-tasks-ring { flex: none; fill: none; stroke: var(--x-border2); stroke-width: 2; } .ax-agent-tasks-ring[data-status="planning"] { stroke: var(--x-faint); } .ax-agent-tasks-ring circle + circle { stroke: var(--x-blue); transition: stroke-dasharray .4s var(--x-ease); } .ax-agent-tasks-ring[data-status="paused"] circle + circle, .ax-agent-tasks-ring path { stroke: var(--x-muted); }
.ax-agent-tasks-done { display: grid; place-items: center; flex: none; width: 16px; height: 16px; border-radius: 50%; color: var(--x-surface); background: var(--x-green); }
.ax-agent-tasks-ask { display: flex; align-items: center; gap: 12px; margin-top: 14px; padding: 10px 12px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-amber) 12%, transparent); } .ax-agent-tasks-ask > div { flex: 1; min-width: 0; } .ax-agent-tasks-ask b { font-weight: 500; }
.ax-agent-tasks-steps li { display: flex; align-items: center; gap: 8px; min-height: 26px; } .ax-agent-tasks-steps li[data-done] { color: var(--x-muted); } .ax-agent-tasks-steps svg { flex: none; color: var(--x-green); } .ax-agent-tasks-steps i { flex: none; width: 13px; height: 13px; border: 1.5px dashed var(--x-border2); border-radius: 50%; }
.ax-agent-tasks-history li { display: flex; gap: 12px; padding: 4px 0; } .ax-agent-tasks-history span { flex: 1; min-width: 0; } .ax-agent-tasks-history time { flex: none; font-size: 12px; color: var(--x-muted); }
@keyframes ax-agent-tasks-drop { from { opacity: 0; transform: translateY(-6px); } }
@keyframes ax-agent-tasks-grow { from { opacity: 0; height: 0; } }
@container ax-shell-main (max-width: 560px) { .ax-agent-tasks-row { height: 54px; } .ax-agent-tasks-words { display: block; } .ax-agent-tasks-words > * { display: block; line-height: 19px; } .ax-agent-tasks-row > .ax-agent-tasks-col:not(time) { display: none; } .ax-agent-tasks-tabs { margin-left: 2px; } }
@media (pointer: coarse) { .ax-agent-tasks-head { height: 36px; } }
`;
