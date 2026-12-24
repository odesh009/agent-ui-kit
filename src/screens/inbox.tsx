"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { useNow } from "../lib/agent";
import { cx, Icon, Live, prefersReduced, Styles, useLatest } from "../lib/core";
import { AppShell, agentNav, ArtifactChips, Detail, DetailSection, EmptyState, Facts, Loading, PageHeader, PageTabs, PageToolbar, Skeleton, SkeletonDetail, SkeletonLines, SkeletonRows, ShellIcon, useHotkeys, useRove, useWorkArea, type ShellArtifact, type ShellIconName, type ShellUser, type WorkspaceSource } from "../lib/shell";

/*
 * Inbox – what the orchestrator needs from you, one question at a time. Answer from the keyboard, and the next one glides in.
 */

export type InboxScreenBlock = { x: number; y: number; w: number; h: number; /** 0 (light) to 1 (dark) */ shade?: number };
export type InboxScreenOption = {
  id: string;
  title: string;
  summary?: string;
  /** Chosen when the item opens */
  recommended?: boolean;
  pros?: string[];
  cons?: string[];
  /** Gray blocks on a 120 × 80 grid, for a variant */
  wireframe?: InboxScreenBlock[];
  /** Your own picture of a variant */
  preview?: ReactNode;
};
export type InboxScreenAnswer = { option?: string; text?: string } | "approve" | "decline";
export type InboxScreenItem = {
  id: string;
  kind: "decision" | "pick" | "approval" | "question";
  question: string;
  context?: string;
  /** The task it belongs to, by name */
  task: string;
  /** Epoch ms */
  at: number;
  unread?: boolean;
  options?: InboxScreenOption[];
  facts?: { label: string; value: string }[];
  suggestions?: string[];
  /** Lists it under Done */
  done?: { answer: InboxScreenAnswer; at: number; /** The answer in words */ label?: string };
};
export type InboxScreenTask = { goal?: string; project?: string; status?: string; started?: string; steps?: (string | { label: string; done?: boolean })[]; /** File names */ artifacts?: string[] };
const LABELS = {
  inbox: "Inbox", open: "Open", done: "Done", send: "Send", later: "Later", approve: "Approve", decline: "Decline", reopen: "Reopen", recommended: "Recommended", reply: "Add a note", answer: "Type your answer", sent: "Sent - it'll take it from here", caughtUp: "You're all caught up", tasks: "See tasks", task: "Task", back: "Back to the list",
  decision: "Decision", pick: "Pick one", approval: "Approval", question: "Question", pros: "For", cons: "Against", youSaid: "Your answer", approved: "Approved", declined: "Declined",
  emptyTitle: "Nothing in your inbox yet", emptyText: "When your agent can't decide something alone, it asks you here.", thread: "Go to Thread", noneDone: "Nothing answered yet",
  running: (n: number) => (n ? `${n} ${n === 1 ? "task keeps" : "tasks keep"} running. You'll hear when one needs you.` : "Nothing is running right now."),
};
type Labels = typeof LABELS;
export type InboxScreenProps = {
  /** Called with the label of a sidebar item, with "Tasks" when all is answered and "Thread" from the empty state */
  onNavigate?: (label: string) => void;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Everything it asked. Pass a stable array (state) */
  items?: InboxScreenItem[];
  /** How many tasks keep running */
  running?: number;
  /** The list the screen opens with */
  defaultTab?: "open" | "done";
  /** The item open when the screen starts, in its own list; full-width on phones */
  defaultSelected?: string;
  /** Sent: the chosen option, your words, or both; approve or decline for an approval */
  onDecide?: (id: string, answer: InboxScreenAnswer) => void;
  /** Later: the item went to the end of the open list */
  onLater?: (id: string) => void;
  /** Reopen on a done item */
  onReopen?: (id: string) => void;
  /** Another item shows; null when none is left */
  onSelect?: (id: string | null) => void;
  /** About each task, by its name */
  tasks?: Record<string, InboxScreenTask>;
  /** What each artifact shows, by file name */
  artifacts?: Record<string, ShellArtifact>;
  /** Artifacts open as tabs when the screen starts */
  defaultOpenArtifacts?: { task: string; name: string }[];
  /** Suggested in a New tab of the Task panel */
  suggested?: WorkspaceSource[];
  /** An artifact was opened */
  onOpenArtifact?: (task: string, name: string) => void;
  /** The whole artifact after a change in its tab */
  onArtifactChange?: (name: string, artifact: ShellArtifact) => void;
  /** Words, e.g. for a translation */
  labels?: Partial<Labels>;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray rows, question and panel */
  loading?: boolean;
  /** No items at all */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

type Item = InboxScreenItem;
const T0 = new Date(2026, 5, 9, 14, 30).getTime(), M = 60_000;
const box = (x: number, y: number, w: number, h: number, shade = 0.3): InboxScreenBlock => ({ x, y, w, h, shade });
const SAMPLE: Item[] = [
  { id: "queue", kind: "decision", unread: true, question: "Which queue should the new import use?", context: "The import now runs for up to 20 minutes, too long for a web request. All three work with your current setup.", task: "Faster imports", at: T0 - 4 * M, options: [
    { id: "pg", title: "A table in Postgres", summary: "Nothing new to run", recommended: true, pros: ["No new service", "Jobs and data commit together"], cons: ["Slower above 500 jobs a second"] }, { id: "redis", title: "Redis with a worker", summary: "Faster, one more service", pros: ["Handles bursts well"], cons: ["One more service to watch", "Jobs can get lost in a crash"] }, { id: "cloud", title: "The cloud provider's queue", summary: "Fully managed", pros: ["Nothing to scale"], cons: ["Hard to run on a laptop"] }] },
  { id: "header", kind: "pick", unread: true, question: "Which header fits the pricing page?", context: "All three use the same text. The first one tested best with five people.", task: "New pricing page", at: T0 - 22 * M, options: [
    { id: "a", title: "Centered", recommended: true, wireframe: [box(35, 14, 50, 7, 0.7), box(28, 26, 64, 4), box(48, 36, 24, 8, 0.9), box(12, 54, 28, 20, 0.15), box(46, 54, 28, 20, 0.25), box(80, 54, 28, 20, 0.15)] }, { id: "b", title: "Split", wireframe: [box(10, 18, 44, 7, 0.7), box(10, 30, 38, 4), box(10, 40, 22, 8, 0.9), box(64, 12, 46, 56, 0.2)] }, { id: "c", title: "Table first", wireframe: [box(10, 10, 40, 6, 0.7), box(10, 24, 100, 6, 0.4), box(10, 34, 100, 6, 0.15), box(10, 44, 100, 6, 0.15), box(10, 54, 100, 6, 0.15), box(10, 64, 100, 6, 0.15)] }] },
  { id: "refund", kind: "approval", question: "Refund $312.00 to Tomas Berg?", context: "He was charged twice on June 8. This is above the $50 it may refund on its own.", task: "Support queue", at: T0 - 65 * M, facts: [{ label: "Amount", value: "$312.00" }, { label: "Order", value: "#48213" }, { label: "Reason", value: "Charged twice" }, { label: "Arrives", value: "In 3 to 5 days" }] },
  { id: "tone", kind: "question", question: "How should the release note address your customers?", context: "Older notes switch between formal and casual.", task: "Release 4.2", at: T0 - 190 * M, suggestions: ["Casual, first names", "Formal", "Like the last one"] },
  { id: "d1", kind: "decision", question: "Keep the old export button for one more release?", task: "Release 4.2", at: T0 - 1500 * M, options: [{ id: "keep", title: "Keep it" }, { id: "drop", title: "Remove it now" }], done: { answer: { option: "keep", text: "Remove it in 4.3" }, at: T0 - 1440 * M } },
  { id: "d2", kind: "approval", question: "Send the weekly update to 14 people?", task: "Weekly update", at: T0 - 1700 * M, facts: [{ label: "To", value: "Product team" }], done: { answer: "approve", at: T0 - 1690 * M } },
];
const TASKS: Record<string, InboxScreenTask> = {
  "Faster imports": { goal: "Import files of up to 2 GB without a timeout", project: "Platform", status: "Waits for you", started: "Today, 11:40", steps: [{ label: "Measured the current import", done: true }, { label: "Compared three queues", done: true }, { label: "Build the queue" }, { label: "Move imports over" }], artifacts: ["queue-notes.md", "timings.csv"] },
  "New pricing page": { goal: "A pricing page people understand in ten seconds", project: "Website", status: "Waits for you", started: "Today, 9:15", steps: [{ label: "Read six pricing pages", done: true }, { label: "Drew three headers", done: true }, { label: "Build the page" }], artifacts: ["pricing-copy.md"] },
  "Support queue": { goal: "Answer billing questions within an hour", project: "Support", status: "Running", started: "Monday", steps: [{ label: "Sorted 212 tickets", done: true }, { label: "Refund double charges" }] },
  "Release 4.2": { goal: "Ship 4.2 on Thursday", project: "Platform", status: "Running", started: "Yesterday", steps: [{ label: "Collected 38 changes", done: true }, { label: "Write the note" }] },
};
const ARTIFACTS: Record<string, ShellArtifact> = {
  "queue-notes.md": { updated: "6 min ago", doc: { title: "Notes on the queue", paragraphs: ["Imports hold a web request open for up to 20 minutes. A queue lets the request return at once.", "At today's load, 40 jobs an hour, every option is fast enough."], bullets: ["[x] Measure the current import", "[x] Try each option with a 2 GB file", "[ ] Write the migration"] } },
  "timings.csv": { updated: "12 min ago", table: [["File", "Rows", "Seconds"], ["small.csv", "12000", "4"], ["medium.csv", "480000", "131"], ["large.csv", "2100000", "=C3*8"]] },
  "pricing-copy.md": { updated: "1 h ago", doc: { title: "Pricing page", paragraphs: ["Pay for what your agents do, not for seats."] } },
};
const GLYPH: Record<Item["kind"], ShellIconName> = { decision: "flow", pick: "agents", approval: "shield", question: "chat" };
const ago = (at: number, now: number) => { const m = Math.max(0, Math.floor((now - at) / M)); return m < 1 ? "now" : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`; };
const best = (i: Item) => i.options?.find((o) => o.recommended)?.id;
type Draft = { option?: string; text: string };

export function InboxScreen({ onNavigate, workspace, items, running = 3, defaultTab = "open", defaultSelected, onDecide, onLater, onReopen, onSelect, tasks, artifacts, defaultOpenArtifacts, suggested, onOpenArtifact, onArtifactChange, labels, user, loading, empty, className }: InboxScreenProps) {
  const t: Labels = { ...LABELS, ...labels };
  const source = items ?? SAMPLE;
  const [seen, setSeen] = useState(source);
  const [list, setList] = useState(source);
  if (seen !== source) { setSeen(source); setList(source); }
  const real = useNow(!!items, 30_000), now = items ? real : T0;
  const about = tasks ?? (items ? {} : TASKS), files = artifacts ?? (items ? {} : ARTIFACTS);

  const start = source.find((i) => i.id === defaultSelected);
  const [tab, setTab] = useState<"open" | "done">(start ? (start.done ? "done" : "open") : defaultTab);
  const all = empty ? [] : list, opened = all.filter((i) => !i.done), done = all.filter((i) => i.done).sort((a, b) => b.done!.at - a.done!.at), shown = tab === "open" ? opened : done;
  const [picked, setPicked] = useState<string | null>(start?.id ?? null);
  const item = shown.find((i) => i.id === picked) ?? shown[0];
  const [reading, setReading] = useState(!!start);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [sent, setSent] = useState<{ id: string; text: string } | null>(null);
  const [folding, setFolding] = useState(false);
  const [read, setRead] = useState<string[]>([]);
  const [said, setSaid] = useState("");
  const heading = useRef<HTMLHeadingElement>(null), field = useRef<HTMLTextAreaElement>(null), rows = useRef<HTMLUListElement>(null), pane = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const focusNext = useRef<"heading" | "row" | null>(null);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { if (!item || !item.unread || read.includes(item.id)) return; const timer = setTimeout(() => setRead((r) => [...r, item.id]), 900); return () => clearTimeout(timer); }, [item, read]);
  useEffect(() => {
    if (focusNext.current === "heading") heading.current?.focus({ preventScroll: true });
    if (focusNext.current === "row") rows.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    focusNext.current = null;
  });

  const draft: Draft = (item && drafts[item.id]) ?? { option: item && best(item), text: "" };
  const write = (change: Partial<Draft>) => item && setDrafts((d) => ({ ...d, [item.id]: { ...draft, ...change } }));
  const words = (i: Item, answer: InboxScreenAnswer) => (answer === "approve" ? t.approved : answer === "decline" ? t.declined : [i.options?.find((o) => o.id === answer.option)?.title, answer.text].filter(Boolean).join(" - "));
  const go = (id: string | null, focus: "heading" | "row" | null) => { setPicked(id); focusNext.current = focus; onSelect?.(id); };

  const send = (answer: InboxScreenAnswer) => {
    if (!item || item.done || sent) return;
    const at = opened.indexOf(item), next = opened[at + 1] ?? opened[at - 1] ?? null, left = opened.length - 1;
    setSent({ id: item.id, text: words(item, answer) }); focusNext.current = "heading";
    setSaid(`Sent. ${left} left.`);
    onDecide?.(item.id, answer);
    const calm = prefersReduced();
    timers.current.push(setTimeout(() => setFolding(true), calm ? 899 : 850), setTimeout(() => {
      setList((l) => l.map((i) => (i.id === item.id ? { ...i, unread: false, done: { answer, at: now } } : i)));
      setSent(null); setFolding(false); go(next?.id ?? null, "heading");
      if (!next) setReading(true);
    }, calm ? 900 : 1150));
  };
  const text = draft.text.trim();
  const answer = (): InboxScreenAnswer | null => {
    if (!item) return null;
    if (item.kind === "approval") return text ? { text } : "approve";
    if (item.kind === "question") return text ? { text } : null;
    return draft.option || text ? { ...(draft.option && { option: draft.option }), ...(text && { text }) } : null;
  };
  const submit = () => { const a = answer(); if (a) send(a); else field.current?.focus(); };
  const later = () => {
    if (!item || item.done || sent) return;
    const next = opened[opened.indexOf(item) + 1] ?? opened.find((i) => i !== item) ?? item;
    setList((l) => [...l.filter((i) => i.id !== item.id), item]);
    setSaid(`Later. Next: ${next.question}`); onLater?.(item.id); go(next.id, "heading");
  };
  const reopen = () => {
    if (!item?.done) return;
    const next = done[done.indexOf(item) + 1] ?? done[done.indexOf(item) - 1] ?? null;
    setList((l) => [{ ...item, done: undefined }, ...l.filter((i) => i.id !== item.id)]);
    setSaid(`Reopened. ${opened.length + 1} open.`); onReopen?.(item.id); go(next?.id ?? null, "heading");
  };
  const step = (by: number, focus: "row" | null = null) => {
    if (sent || !shown.length) return;
    const next = shown[Math.min(shown.length - 1, Math.max(0, shown.indexOf(item!) + by))];
    go(next.id, focus);
  };
  const pick = (n: number) => () => { const o = !item?.done && !sent && item?.options?.[n]; if (o) write({ option: o.id }); };
  const active = !loading && !!item && !item.done;
  const scope = useHotkeys<HTMLSpanElement>({ j: () => step(1), k: () => step(-1), 1: pick(0), 2: pick(1), 3: pick(2), 4: pick(3), l: active ? later : undefined, r: active ? () => field.current?.focus() : undefined, "/": active ? () => field.current?.focus() : undefined });
  // Enter sends from anywhere that has no Enter of its own
  const latest = useLatest(() => { if (active && !sent) submit(); });
  useEffect(() => {
    const down = (e: globalThis.KeyboardEvent) => {
      const at = e.target as HTMLElement, screen = scope.current?.closest(".ax-shell");
      if (e.key !== "Enter" || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !screen) return;
      const free = at === document.body ? document.querySelectorAll(".ax-shell").length === 1 : screen.contains(at) && (at === heading.current || !!at.closest('[role="option"]'));
      if (free) { e.preventDefault(); latest.current(); }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [scope, latest]);
  const listKeys = (e: KeyboardEvent) => {
    const by = ({ ArrowDown: 1, ArrowUp: -1, Home: -1e6, End: 1e6 } as Record<string, number>)[e.key];
    if (by === undefined) return;
    e.preventDefault(); step(by, "row");
  };
  const back = () => { setReading(false); focusNext.current = "row"; };

  const task = item?.task ?? "", info = about[task];
  const area = useWorkArea({
    artifacts: files, defaultTabs: ["task"], initialTabs: ["task", ...(defaultOpenArtifacts ?? []).map((a) => a.name)],
    onOpenArtifact: (name, from) => onOpenArtifact?.(from ?? task, name), onArtifactChange,
    newTab: { sources: suggested ?? Object.keys(files).slice(0, 4).map((name) => ({ id: name, title: name, source: Object.keys(about).find((k) => about[k].artifacts?.includes(name)), artifact: name })) },
    tabs: [{ id: "task", title: t.task, icon: "tasks", content: loading ? <SkeletonDetail label="Loading task" /> : !item ? <EmptyState bare tall icon={null} title="No task open" text="The task behind a question shows up here." /> : (
      <Detail title={task} text={info?.project}>
        {info?.goal && <p className="ax-inbox-goal">{info.goal}</p>}
        <DetailSection title="About"><Facts items={[{ label: "Status", value: info?.status }, { label: "Started", value: info?.started }, { label: "Asked", value: ago(item.at, now) === "now" ? "Just now" : `${ago(item.at, now)} ago` }]} /></DetailSection>
        {!!info?.steps?.length && <DetailSection title="Steps"><ol className="ax-inbox-steps">{info.steps.map((s, i) => { const x = typeof s === "string" ? { label: s, done: false } : s; return <li key={i} data-done={x.done || undefined}>{x.done ? <Icon name="check" size={14} /> : <i />}<span>{x.label}{x.done && <span className="ax-sr"> (done)</span>}</span></li>; })}</ol></DetailSection>}
        {!!info?.artifacts?.length && <DetailSection title="Files"><ArtifactChips names={info.artifacts} onOpen={(name) => area.open(name, task)} /></DetailSection>}
      </Detail>
    ) }],
  });

  return (
    <AppShell active="Inbox" nav={agentNav({ Inbox: opened.length || undefined })} sideCards={false} defaultSidebarOpen={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle={t.task} className={cx("ax-inbox", className)}>
      <Styles id="inbox" css={css} />
      <span ref={scope} hidden />
      <div className="ax-inbox-split" data-reading={(reading && !loading && !!all.length) || undefined} data-none={(!loading && !all.length) || undefined}>
        <div className="ax-inbox-side">
          <PageHeader title={t.inbox} count={loading ? undefined : opened.length} />
          <PageToolbar><PageTabs label={t.inbox} value={tab} onChange={(next) => { setTab(next); setPicked(null); setReading(false); }} tabs={[{ id: "open", label: t.open, count: loading ? undefined : opened.length }, { id: "done", label: t.done }]} /></PageToolbar>
          <div className="ax-inbox-scroll">
            {loading ? <Loading label="Loading inbox"><SkeletonRows count={6} /></Loading> : !shown.length ? <p className="ax-inbox-none">{!all.length ? "" : tab === "open" ? t.caughtUp : t.noneDone}</p> : (
              <ul ref={rows} role="listbox" aria-label={tab === "open" ? t.open : t.done} onKeyDown={listKeys}>{shown.map((i) => { const fresh = !!i.unread && !read.includes(i.id) && !i.done, current = i === item; return (
                <li key={i.id} role="option" aria-selected={current} tabIndex={current ? 0 : -1} data-folding={(folding && sent?.id === i.id) || undefined} className="ax-inbox-row" onClick={() => { if (sent) return; setReading(true); go(i.id, "heading"); }}
                  aria-label={[t[i.kind], i.question, i.task, ago(i.at, now), fresh && "unread"].filter(Boolean).join(", ")}>
                  <ShellIcon name={i.done ? "check" : GLYPH[i.kind] ?? "chat"} size={15} /><span><b className="ax-cut" title={i.question} dir="auto">{i.question}</b><small className="ax-cut">{i.task}</small></span><time className="ax-num">{ago(i.done?.at ?? i.at, now)}</time><i className="ax-inbox-unread" data-on={fresh || undefined} />
                </li>); })}</ul>
            )}
          </div>
        </div>
        <div ref={pane} className="ax-inbox-read" onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); if (e.target === field.current) heading.current?.focus(); else if (reading) back(); } }}>
          {loading ? <Loading label="Loading question"><div className="ax-inbox-column"><Skeleton width={90} height={9} line={24} /><Skeleton width="72%" height={16} line={30} /><SkeletonLines count={3} /><div className="ax-inbox-skopts">{[0, 1, 2].map((i) => <Skeleton key={i} width="100%" height={56} radius={10} />)}</div></div></Loading>
            : !all.length ? <EmptyState tall title={t.emptyTitle} text={t.emptyText} icon={<ShellIcon name="inbox" />} action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.("Thread")}>{t.thread}</Button>} />
            : !item ? <div className="ax-inbox-column ax-inbox-all"><button type="button" className="ax-shell-icon ax-inbox-back" aria-label={t.back} onClick={back}><Icon name="left" /></button><svg className="ax-inbox-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M7.500 12.500l3 3 6-6.500" pathLength={1} /></svg><h2 ref={heading} tabIndex={-1}>{tab === "open" ? t.caughtUp : t.noneDone}</h2>{tab === "open" && <><p className="ax-muted">{t.running(running)}</p><Button size="sm" variant="secondary" onClick={() => onNavigate?.("Tasks")}>{t.tasks}</Button></>}</div>
            : <>
              <div className="ax-inbox-body"><article key={`${item.id}${!!item.done}`} className="ax-inbox-column ax-in">
                <div className="ax-inbox-meta"><button type="button" className="ax-shell-icon ax-inbox-back" aria-label={t.back} onClick={back}><Icon name="left" /></button><ShellIcon name={GLYPH[item.kind] ?? "chat"} size={14} />{t[item.kind]}<span className="ax-muted ax-cut">{item.task} · {ago(item.at, now)}</span></div>
                <h2 ref={heading} tabIndex={-1} dir="auto">{item.question}</h2>
                {item.context && <p className="ax-inbox-context" dir="auto">{item.context}</p>}
                {sent?.id === item.id ? <div className="ax-inbox-sent"><svg className="ax-inbox-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M7.500 12.500l3 3 6-6.500" pathLength={1} /></svg><div><b>{t.sent}</b>{sent.text && <p className="ax-muted">{sent.text}</p>}</div></div>
                  : item.done ? <div className="ax-inbox-answer"><span className="ax-muted">{t.youSaid}</span><p dir="auto">{item.done.label ?? words(item, item.done.answer)}</p></div>
                  : <Choices item={item} draft={draft} t={t} onPick={(option) => write({ option })} onSend={(option) => send({ option, ...(text && { text }) })} onSuggest={(s) => { write({ text: s }); field.current?.focus(); }} />}
                {(item.kind === "approval" || item.done) && !!item.facts?.length && <Facts items={item.facts} />}
              </article></div>
              <div className="ax-inbox-foot"><div className="ax-inbox-column">{item.done ? <Button size="sm" variant="secondary" onClick={reopen}>{t.reopen}</Button> : <>
                <textarea ref={field} rows={1} aria-label={item.kind === "question" ? t.answer : t.reply} placeholder={item.kind === "question" ? t.answer : t.reply} aria-keyshortcuts="R /" value={draft.text} disabled={!!sent} dir="auto" onChange={(e) => write({ text: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && !(e.shiftKey && item.kind === "question")) { e.preventDefault(); submit(); } }} />
                <Button size="sm" variant="ghost" disabled={!!sent || opened.length < 2} aria-keyshortcuts="L" onClick={later}>{t.later}<kbd>L</kbd></Button>
                {item.kind === "approval" && <Button size="sm" variant="secondary" disabled={!!sent} onClick={() => send("decline")}>{t.decline}</Button>}
                <Button size="sm" variant="primary" disabled={!!sent || !answer()} aria-keyshortcuts="Enter" onClick={submit}>{item.kind === "approval" && !text ? t.approve : t.send}<kbd>↵</kbd></Button></>}</div></div>
            </>}
        </div>
      </div>
      <Live>{said}</Live>
    </AppShell>
  );
}

function Choices({ item, draft, t, onPick, onSend, onSuggest }: { item: Item; draft: Draft; t: Labels; onPick: (id: string) => void; onSend: (id: string) => void; onSuggest: (text: string) => void }) {
  const group = useRef<HTMLDivElement>(null);
  const rove = useRove(group);
  if (item.kind === "question") return item.suggestions?.length ? <div className="ax-inbox-suggest">{item.suggestions.map((s) => <button key={s} type="button" aria-pressed={draft.text === s} onClick={() => onSuggest(s)}>{s}</button>)}</div> : null;
  if (item.kind === "approval" || !item.options?.length) return null;
  const pick = item.kind === "pick";
  return (
    <div ref={group} role="radiogroup" aria-label={item.question} className={pick ? "ax-inbox-variants" : "ax-inbox-options"} onKeyDown={(e) => { if (e.key === "Enter") { const id = (e.target as HTMLElement).closest<HTMLElement>("[data-option]")?.dataset.option; if (id) { e.preventDefault(); onSend(id); } return; } const was = document.activeElement; rove(e); if (document.activeElement !== was) onPick((document.activeElement as HTMLElement).dataset.option!); }}>
      {item.options.map((o, i) => { const on = draft.option === o.id, points = (o.pros?.length ?? 0) + (o.cons?.length ?? 0) > 0; return (
        <button key={o.id} type="button" role="radio" data-rove data-option={o.id} aria-checked={on} onClick={() => onPick(o.id)} aria-label={[o.title, o.recommended && t.recommended, o.summary, on && o.pros?.length && `${t.pros}: ${o.pros.join(", ")}`, on && o.cons?.length && `${t.cons}: ${o.cons.join(", ")}`].filter(Boolean).join(". ")}>
          {pick && <span className="ax-inbox-frame">{o.preview ?? <svg viewBox="0 0 120 80" aria-hidden="true">{(o.wireframe ?? []).map((b, k) => <rect key={k} x={b.x} y={b.y} width={b.w} height={b.h} rx={1.5} fill="currentColor" opacity={0.08 + (b.shade ?? 0.3) * 0.6} />)}</svg>}</span>}
          <span className="ax-inbox-title"><span className="ax-inbox-radio" /><b className="ax-cut" title={o.title}>{o.title}</b>{o.recommended && !pick && <em>{t.recommended}</em>}{i < 9 && <kbd>{i + 1}</kbd>}</span>
          {pick && o.recommended && <em>{t.recommended}</em>}
          {!pick && o.summary && <span className="ax-inbox-summary">{o.summary}</span>}
          {!pick && points && <span className="ax-fold" data-open={on || undefined}><span className="ax-inbox-points">{o.pros?.map((p) => <span key={p}><Icon name="plus" size={12} />{p}</span>)}{o.cons?.map((c) => <span key={c} data-con><i />{c}</span>)}</span></span>}
        </button>); })}
    </div>
  );
}

const css = /* css */ `
.ax-inbox-split { display: flex; flex: 1; min-height: 0; } .ax-inbox-side { display: flex; flex-direction: column; flex: none; width: 272px; min-height: 0; border-right: .5px solid var(--x-border); } .ax-inbox-scroll { flex: 1; min-height: 0; overflow: hidden auto; padding: 0 8px 20px; } .ax-inbox-none { padding: 20px 10px; font-size: 12px; color: var(--x-muted); }
.ax-inbox-side .ax-shell-head { --shell-right: 0px; }
.ax-inbox-row { position: relative; display: flex; align-items: center; gap: 10px; height: 54px; padding: 0 10px; border-radius: var(--x-r); cursor: pointer; overflow: hidden; transition: height .28s var(--x-ease), opacity .2s, background-color .14s; } .ax-inbox-row:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-inbox-row[aria-selected="true"] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-inbox-row:focus-visible { outline: 2px solid var(--x-focus); outline-offset: -2px; } .ax-inbox-row[data-folding] { height: 0; opacity: 0; }
.ax-inbox-row > svg { flex: none; color: var(--x-muted); } .ax-inbox-row > span { flex: 1; min-width: 0; } .ax-inbox-row b { display: block; font-weight: 500; } .ax-inbox-row small { display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-inbox-row time { align-self: flex-start; flex: none; margin-top: 9px; font-size: 12px; line-height: 17px; color: var(--x-muted); }
.ax-inbox-unread { position: absolute; right: 12px; bottom: 13px; width: 7px; height: 7px; border-radius: 50%; background: var(--x-blue); opacity: 0; transition: opacity .3s; } .ax-inbox-unread[data-on] { opacity: 1; }
.ax-inbox-read { display: flex; flex-direction: column; flex: 1; min-width: 0; } .ax-inbox-body { flex: 1; min-height: 0; overflow: hidden auto; padding: 46px 0 28px; } .ax-inbox-column { width: 100%; max-width: 608px; margin: 0 auto; padding: 0 24px; } .ax-inbox-read > :first-child:not(.ax-inbox-body) { padding-top: 46px; }
.ax-inbox h2:focus { outline: none; } .ax-inbox-meta { display: flex; align-items: center; gap: 7px; font-size: 12px; } .ax-inbox-meta svg { flex: none; color: var(--x-muted); } .ax-inbox .ax-inbox-column > h2 { margin-top: 10px; font-size: 19px; line-height: 27px; font-weight: 600; letter-spacing: -.01em; overflow-wrap: anywhere; } .ax-inbox-context { margin-top: 6px; color: var(--x-muted); } .ax-inbox-column > .ax-shell-facts { margin-top: 18px; padding: 10px 0; border-block: .5px solid var(--x-border); }
.ax-inbox .ax-inbox-back { display: none; margin-left: -6px; }
.ax-inbox em { font-style: normal; font-size: 12px; color: color-mix(in srgb, var(--x-blue) 85%, var(--x-ink)); flex: none; } .ax-inbox kbd { font: 11px/16px var(--aui-font, ui-sans-serif, system-ui, sans-serif); opacity: .55; margin-left: 6px; }
.ax-inbox-options { display: grid; gap: 8px; margin-top: 18px; } .ax-inbox-options > button { display: block; width: 100%; padding: 11px 14px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); transition: box-shadow .14s, background-color .14s; } .ax-inbox-options > button:hover { background: color-mix(in srgb, var(--x-ink) 2%, transparent); } .ax-inbox [role="radio"][aria-checked="true"] { box-shadow: 0 0 0 1.5px var(--x-ink); } .ax-inbox [role="radio"]:focus-visible { outline-offset: -3px; }
.ax-inbox-title { display: flex; align-items: center; gap: 9px; } .ax-inbox-title b { font-weight: 500; } .ax-inbox-title kbd { margin-left: auto; } .ax-inbox-radio { flex: none; width: 14px; height: 14px; border-radius: 50%; border: 1px solid var(--x-border2); transition: border .16s; } [aria-checked="true"] .ax-inbox-radio { border: 4.5px solid var(--x-ink); } .ax-inbox-summary { display: block; padding-left: 23px; color: var(--x-muted); }
.ax-inbox-options .ax-fold > .ax-inbox-points { display: grid; min-height: 0; overflow: hidden; gap: 3px; padding-left: 23px; font-size: 12px; } .ax-inbox-points > span:first-child { margin-top: 8px; } .ax-inbox-points > span { display: flex; align-items: center; gap: 7px; } .ax-inbox-points svg { flex: none; color: var(--x-green); } .ax-inbox-points i { flex: none; width: 8px; height: 1.5px; margin: 0 2px; background: var(--x-red); } .ax-inbox-points [data-con] { color: var(--x-muted); }
.ax-inbox-variants { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 18px; } .ax-inbox-variants > button { display: flex; flex-direction: column; gap: 6px; padding: 8px 8px 10px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); } .ax-inbox-variants > button > em { padding-left: 23px; } .ax-inbox-frame { display: block; aspect-ratio: 3 / 2; border-radius: var(--x-r); overflow: hidden; background: var(--x-subtle); } .ax-inbox-frame > :is(svg, img) { display: block; width: 100%; height: 100%; object-fit: cover; }
.ax-inbox-suggest { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 16px; } .ax-inbox-suggest button { height: 30px; padding: 0 12px; border-radius: 15px; box-shadow: var(--x-shadow); } .ax-inbox-suggest button:is(:hover, [aria-pressed="true"]) { background: var(--x-subtle); }
.ax-inbox-foot { flex: none; border-top: .5px solid var(--x-border); padding: 10px 0; } .ax-inbox-foot .ax-inbox-column { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } .ax-inbox-foot textarea { flex: 1 1 120px; min-height: 30px; max-height: 120px; padding: 5px 10px; line-height: 20px; border-radius: var(--x-r); resize: none; field-sizing: content; box-shadow: inset 0 0 0 .5px var(--x-border2); } .ax-inbox-foot textarea:focus { box-shadow: inset 0 0 0 1px var(--x-muted); }
.ax-inbox-sent, .ax-inbox-answer { margin-top: 20px; } .ax-inbox-sent { display: flex; align-items: center; gap: 12px; min-height: 56px; } .ax-inbox-sent b { font-weight: 500; } .ax-inbox-answer span { font-size: 12px; } .ax-inbox-answer p { font-weight: 500; }
.ax-inbox-check { flex: none; width: 26px; height: 26px; fill: none; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; } .ax-inbox-check circle { stroke: none; fill: color-mix(in srgb, var(--x-green) 16%, transparent); } .ax-inbox-check path { stroke: var(--x-green); stroke-dasharray: 1; animation: ax-inbox-draw .4s .08s var(--x-ease) both; }
.ax-inbox-all { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; flex: 1; text-align: center; } .ax-inbox-all .ax-inbox-check { width: 40px; height: 40px; } .ax-inbox-all .ax-btn, .ax-inbox-all > button:last-child { margin-top: 8px; } .ax-inbox-skopts { display: grid; gap: 8px; margin-top: 18px; }
.ax-inbox-goal { margin-top: 10px; } .ax-inbox-steps li { display: flex; align-items: center; gap: 9px; min-height: 28px; } .ax-inbox-steps li > :first-child { flex: none; color: var(--x-green); } .ax-inbox-steps i { width: 8px; height: 8px; margin: 0 3px; border-radius: 50%; border: 1.5px solid var(--x-border2); } .ax-inbox-steps [data-done] span { color: var(--x-muted); }
@keyframes ax-inbox-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@container ax-shell-main (max-width: 640px) {
  .ax-inbox-side { width: 100%; border: 0; } .ax-inbox-read { display: none; } .ax-inbox-split[data-reading] > .ax-inbox-side { display: none; } .ax-inbox-split[data-reading] > .ax-inbox-read { display: flex; } .ax-inbox-split[data-none] { flex-direction: column; } .ax-inbox-split[data-none] .ax-inbox-scroll { display: none; } .ax-inbox-split[data-none] > .ax-inbox-read { display: flex; padding: 0 12px; } .ax-inbox-split[data-none] > .ax-inbox-read > :first-child { padding-top: 0; } .ax-inbox .ax-inbox-back { display: grid; } .ax-inbox-all .ax-inbox-back { position: absolute; top: 44px; left: 12px; } .ax-inbox-column { padding: 0 16px; }
  .ax-inbox-side .ax-shell-head { --shell-right: 34px; }
}
@container ax-shell-main (max-width: 480px) { .ax-inbox kbd { display: none; } .ax-inbox-foot textarea { flex-basis: 100%; } .ax-inbox-foot .ax-inbox-column > button { flex: 1; } .ax-inbox-variants { gap: 6px; } .ax-inbox-variants .ax-inbox-title { gap: 5px; } .ax-inbox-variants > button { padding: 6px 6px 8px; } .ax-inbox-variants > button > em { padding: 0; font-size: 11px; overflow: hidden; text-overflow: ellipsis; } }
@media (pointer: coarse) { .ax-inbox kbd { display: none; } .ax-inbox-suggest button { height: 36px; } .ax-inbox-foot textarea { min-height: 36px; } }
`;
