"use client";

import { memo, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { DropdownMenu } from "../components/dropdown-menu";
import { TextArea } from "../components/text-area";
import { formatAgo, formatCompact, useNow } from "../lib/agent";
import { cx, Icon, Live, moveIndex, prefersReduced, Styles, useLatest } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Loading, Page, PageHeader, PageTabs, PageToolbar, SearchField, SkeletonDetail, SkeletonRows, ShellIcon, useHotkeys, useNotify, useWorkArea, type ShellIconName, type ShellUser } from "../lib/shell";

/*
 * Memory – what the agent knows, grouped by where it applies. When it recalls one, a sheen runs through the row.
 */

export type AgentMemorySource = {
  kind: "thread" | "decision" | "told" | "file";
  /** Epoch ms */
  at: number;
  /** Your words */
  quote?: string;
  /** What it asked, for a decision */
  question?: string;
  /** The file's name */
  file?: string;
};
export type AgentMemoryItem = {
  id: string;
  text: string;
  /** Without one it applies everywhere */
  project?: string;
  source: AgentMemorySource;
  uses?: number;
  /** Epoch ms; when it moves on, the row lights up */
  usedAt?: number;
  /** Where it was used, newest first */
  usedIn?: { task: string; how: string; at: number }[];
  /** Waits for Keep */
  review?: boolean;
};
const LABELS = {
  memory: "Memory", saved: "Saved", review: "To review", aboutYou: "About you", everywhere: "Everywhere", remember: "Remember", rememberPlaceholder: "Something it should know from now on", search: "Search memory", keep: "Keep", dontKeep: "Don't keep", forget: "Forget", undo: "Undo", appliesTo: "Applies to", from: "Where it came from", open: "Open", used: "Where it was used",
  thread: "From a chat", decision: "From a decision", told: "You told it", file: "From a file", forgotten: "Forgotten", kept: "Kept - it uses this from now on", emptyTitle: "Nothing remembered yet", emptyText: "Memories come from your chats, your decisions and what you tell it here.", reviewTitle: "Nothing to review", reviewText: "What it picks up on its own waits here for your OK.",
};
type Labels = typeof LABELS;
export type AgentMemoryScreenProps = {
  /** Every memory. Pass a stable array (state) */
  memories?: AgentMemoryItem[];
  /** The projects, in the order their groups show, and the choices for Applies to */
  projects?: string[];
  /** The list the screen opens with */
  defaultTab?: "saved" | "review";
  /** The memory open when the screen starts */
  defaultSelected?: string | null;
  /** The Inbox count in the sidebar */
  inboxCount?: number;
  /** A memory was opened */
  onSelect?: (id: string) => void;
  /** A memory you added with Remember */
  onCreate?: (memory: AgentMemoryItem) => void;
  /** The whole memory after its words or its place changed, and with review: true when Undo takes a Keep back */
  onChange?: (memory: AgentMemoryItem) => void;
  /** Once a forgotten memory's row has folded away */
  onForget?: (id: string) => void;
  /** Undo brought it back; index is where it was in the list */
  onRestore?: (memory: AgentMemoryItem, index: number) => void;
  /** Keep on a memory under To review */
  onKeep?: (id: string) => void;
  /** Open next to where it came from; without it onNavigate gets "Thread", or "Agent Inbox" for a decision */
  onOpenSource?: (memory: AgentMemoryItem) => void;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Words, e.g. for a translation */
  labels?: Partial<Labels>;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray rows and panel */
  loading?: boolean;
  /** No memories at all */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const T0 = new Date(2026, 5, 9, 14, 30).getTime();
const h = (hours: number) => T0 - hours * 3_600_000;
const SAMPLE: AgentMemoryItem[] = [
  { id: "friday", text: "Sends the weekly update on Fridays before noon", source: { kind: "thread", at: h(700), quote: "Let's always get the update out on Friday morning, people read it before lunch." }, uses: 14, usedAt: h(3), usedIn: [{ task: "Weekly update", how: "Planned the draft for Thursday evening", at: h(3) }, { task: "Release 4.2", how: "Moved the announcement to Friday", at: h(170) }] },
  { id: "tone", text: "Prefers short sentences and no exclamation marks", source: { kind: "told", at: h(1400), quote: "Short sentences please. And no exclamation marks." }, uses: 63, usedAt: h(1), usedIn: [{ task: "Reply to Halden", how: "Shortened the draft", at: h(1) }] },
  { id: "tz", text: "Works from Lisbon, usually 9:00 to 17:30", source: { kind: "decision", at: h(900), question: "Which time zone should I plan in?", quote: "Lisbon" }, uses: 22, usedAt: h(26) },
  { id: "north-tone", text: "Northwind wants formal English and full names", project: "Northwind", source: { kind: "file", at: h(420), file: "northwind-guidelines.pdf" }, uses: 9, usedAt: h(20), usedIn: [{ task: "Northwind proposal", how: "Wrote the greeting", at: h(20) }] },
  { id: "north-budget", text: "The Northwind budget is fixed at $48,000 until October, so new work needs a change request first", project: "Northwind", source: { kind: "thread", at: h(300), quote: "48k is the ceiling until October. Anything new goes through a change request." }, uses: 5, usedAt: h(75) },
  { id: "plat-tests", text: "Run the slow tests only before a release", project: "Platform", source: { kind: "decision", at: h(210), question: "The full suite takes 40 minutes. Run it on every change?", quote: "Only before a release" }, uses: 31, usedAt: h(5) },
  { id: "plat-review", text: "Priya reviews everything that touches billing", project: "Platform", source: { kind: "told", at: h(160), quote: "Billing changes go to Priya." }, uses: 4, usedAt: h(48) },
  { id: "eval-set", text: "The gold set is in evals/gold.csv and must not change", project: "Evalkit", source: { kind: "file", at: h(130), file: "README.md" }, uses: 12_500, usedAt: h(9) },
  { id: "rv-coffee", text: "Does not take meetings on Wednesday afternoons", review: true, source: { kind: "thread", at: h(4), quote: "Wednesday afternoon is my focus time, can we do Thursday?" } },
  { id: "rv-north", text: "Lena is the new contact at Northwind", project: "Northwind", review: true, source: { kind: "thread", at: h(7), quote: "Lena took over from Marc this week." } },
];
const GLYPH: Record<AgentMemorySource["kind"], ShellIconName> = { thread: "chat", decision: "check", told: "user", file: "file" };
const same = (a: string, b: string) => a.trim() === b.trim();

type Act = { open: (id: string) => void; keep: (id: string) => void; forget: (id: string) => void };
const Row = memo(function Row({ memory: m, stop, index, selected, going, fresh, lit, ago, t, act }: { memory: AgentMemoryItem; stop: boolean; index: number; selected: boolean; going: boolean; fresh: boolean; lit?: number; ago: string; t: Labels; act: { readonly current: Act } }) {
  const source = t[m.source.kind] ?? m.source.kind;
  return (
    <li role="none" className="ax-agent-memory-item" data-going={going || undefined} data-fresh={fresh || undefined}><div>
      <div role="treeitem" aria-level={2} data-index={index} tabIndex={stop ? 0 : -1} aria-selected={selected} className="ax-agent-memory-row" data-lit={lit || undefined} onClick={() => act.current.open(m.id)}
        aria-label={[m.text, source, !m.review && (m.uses ? `used ${m.uses.toLocaleString("en-US")} times` : "not used yet"), m.usedAt && !m.review && `last used ${ago === "now" ? "now" : `${ago} ago`}`].filter(Boolean).join(", ")}>
        {lit ? <i key={lit} className="ax-agent-memory-sheen" /> : null}
        <span className="ax-agent-memory-glyph"><ShellIcon name={GLYPH[m.source.kind] ?? "memory"} size={15} /></span>
        <span className="ax-agent-memory-text" dir="auto" title={m.text}>{m.text}</span>
        <span className="ax-agent-memory-source" aria-hidden="true">{source}</span>
        {m.review ? <span className="ax-agent-memory-quick" aria-hidden="true"><button type="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); act.current.forget(m.id); }}>{t.dontKeep}</button><button type="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); act.current.keep(m.id); }}>{t.keep}</button></span>
          : <><span className="ax-agent-memory-uses ax-num" aria-hidden="true">{m.uses ? `${formatCompact(m.uses)}×` : ""}</span><span className="ax-agent-memory-ago ax-num" aria-hidden="true">{m.usedAt ? ago : "–"}</span></>}
      </div>
    </div></li>
  );
});

export function AgentMemoryScreen({ memories, projects, defaultTab = "saved", defaultSelected = "friday", inboxCount = 5, onSelect, onCreate, onChange, onForget, onRestore, onKeep, onOpenSource, onNavigate, workspace, labels, user, loading, empty, className }: AgentMemoryScreenProps) {
  const t = { ...LABELS, ...labels };
  const notify = useNotify();
  const sample = !memories, source = memories ?? SAMPLE;
  const [seen, setSeen] = useState(source);
  const [list, setList] = useState(source);
  const [lit, setLit] = useState<Record<string, number>>({});
  if (seen !== source) {
    // A memory whose usedAt moved on was just recalled
    const before = new Map(seen.map((m) => [m.id, m.usedAt ?? 0]));
    const used = source.filter((m) => before.has(m.id) && (m.usedAt ?? 0) > before.get(m.id)!);
    if (used.length) setLit((l) => ({ ...l, ...Object.fromEntries(used.map((m) => [m.id, m.usedAt!])) }));
    setSeen(source); setList(source);
  }
  const real = useNow(!sample, 30_000);
  const [tick, setTick] = useState(0);
  const now = sample ? T0 + tick * 1000 : real;
  useEffect(() => {
    if (!sample || loading || empty) return;
    const timer = setInterval(() => setTick((n) => n + 6), 6000);
    return () => clearInterval(timer);
  }, [sample, loading, empty]);
  // The sample recalls one memory after another
  useEffect(() => {
    if (!sample || !tick) return;
    const ids = ["tone", "plat-tests", "friday", "eval-set"], id = ids[(tick / 6 - 1) % ids.length], at = T0 + tick * 1000;
    setList((l) => l.map((m) => (m.id === id ? { ...m, uses: (m.uses ?? 0) + 1, usedAt: at } : m)));
    setLit((l) => ({ ...l, [id]: at }));
  }, [sample, tick]);

  const [tab, setTab] = useState(defaultTab);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(defaultSelected);
  const [folded, setFolded] = useState<string[]>([]);
  const [going, setGoing] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [stop, setStop] = useState<string | null>(null);
  const root = useRef<HTMLUListElement>(null), field = useRef<HTMLInputElement>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const made = useRef(0);
  useEffect(() => { const all = timers.current; return () => all.forEach(clearTimeout); }, []);

  const all = empty ? [] : list;
  const names = [...new Set([...(projects ?? []), ...all.map((m) => m.project).filter((p): p is string => !!p)])];
  const words = query.trim().toLowerCase();
  const shown = all.filter((m) => !!m.review === (tab === "review") && (!words || `${m.text} ${m.project ?? ""} ${m.source.file ?? ""}`.toLowerCase().includes(words)));
  const groups = [undefined, ...names].map((project) => ({ key: project ?? "", name: project ?? t.aboutYou, items: shown.filter((m) => (m.project ?? undefined) === project) })).filter((g) => g.items.length);
  const open = all.find((m) => m.id === openId);
  const flat = groups.flatMap((g) => [{ id: `g:${g.key}`, group: g.key, memory: undefined as AgentMemoryItem | undefined }, ...(folded.includes(g.key) ? [] : g.items.map((m) => ({ id: m.id, group: g.key, memory: m as AgentMemoryItem | undefined })))]);
  const stopAt = Math.max(0, flat.findIndex((f) => f.id === (stop ?? openId)));

  const say = (text: string) => setSaid((s) => (s === text ? `${text} ` : text));
  const forget = (id: string) => {
    const index = list.findIndex((m) => m.id === id), memory = list[index];
    if (!memory || going.includes(id)) return;
    const at = flat.findIndex((f) => f.id === id), had = !!root.current?.contains(document.activeElement);
    const neighbour = flat[at + 1]?.memory ? flat[at + 1] : flat[at - 1];
    setGoing((g) => [...g, id]);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setList((l) => l.filter((m) => m.id !== id)); setGoing((g) => g.filter((x) => x !== id));
      onForget?.(id);
    }, prefersReduced() ? 0 : 300);
    timers.current.add(timer);
    if (openId === id) setOpenId(null);
    if (had && neighbour) focus(flat.indexOf(neighbour));
    say(`${t.forgotten}: ${memory.text}`);
    notify(t.forgotten, { description: memory.text, duration: 5000, action: { label: t.undo, onClick: () => {
      setList((l) => (l.some((m) => m.id === id) ? l : [...l.slice(0, index), memory, ...l.slice(index)]));
      if (timers.current.delete(timer)) { clearTimeout(timer); setGoing((g) => g.filter((x) => x !== id)); }
      else onRestore?.(memory, index);
    } } });
  };
  const change = (memory: AgentMemoryItem) => { setList((l) => l.map((m) => (m.id === memory.id ? memory : m))); onChange?.(memory); };
  const keep = (id: string) => {
    const memory = list.find((m) => m.id === id);
    if (!memory) return;
    setList((l) => l.map((m) => (m.id === id ? { ...m, review: false } : m)));
    onKeep?.(id); say(t.kept);
    notify(t.kept, { duration: 5000, action: { label: t.undo, onClick: () => change({ ...memory, review: true }) } });
  };
  const show = (id: string) => { setOpenId(id); setStop(id); area.show("memory"); onSelect?.(id); };
  const act = useLatest<Act>({ open: show, keep, forget });
  const fold = (key: string, to: boolean) => setFolded((f) => (to ? [...f.filter((x) => x !== key), key] : f.filter((x) => x !== key)));
  const focus = (index: number) => {
    const item = flat[index];
    if (!item) return;
    setStop(item.id);
    const el = root.current?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    el?.focus(); el?.scrollIntoView?.({ block: "nearest" });
  };
  const keys = (e: KeyboardEvent) => {
    const index = Number((e.target as HTMLElement).closest<HTMLElement>("[data-index]")?.dataset.index ?? NaN), item = flat[index];
    if (!item || e.metaKey || e.ctrlKey || e.altKey) return;
    let done = true;
    if (e.key === "Enter" || e.key === " ") { if (item.memory) show(item.id); else fold(item.group, !folded.includes(item.group)); }
    else if (e.key === "ArrowLeft") { if (item.memory) focus(flat.findIndex((f) => f.id === `g:${item.group}`)); else fold(item.group, true); }
    else if (e.key === "ArrowRight") { if (!item.memory) { if (folded.includes(item.group)) fold(item.group, false); else focus(index + 1); } }
    else if ((e.key === "Delete" || e.key === "Backspace") && item.memory) forget(item.id);
    else { const next = moveIndex(e.key, index, flat.length); if (next === null) done = false; else focus(next); }
    if (done) e.preventDefault();
  };
  const step = (by: number) => () => {
    const rows = flat.map((f, i) => ({ ...f, i })).filter((f) => f.memory), at = rows.findIndex((r) => r.i === stopAt);
    const next = rows[at < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, at + by))];
    if (next) focus(next.i);
  };
  const startAdding = () => { setTab("saved"); setAdding(true); requestAnimationFrame(() => field.current?.focus()); };
  const scope = useHotkeys<HTMLSpanElement>({ j: step(1), k: step(-1), n: loading ? undefined : startAdding });
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    let id = `new-${++made.current}`;
    while (list.some((m) => m.id === id)) id = `new-${++made.current}`;
    const memory: AgentMemoryItem = { id, text, source: { kind: "told", at: now, quote: text }, uses: 0 };
    setList((l) => [memory, ...l]); setFresh(id); setDraft(""); setQuery(""); fold("", false); onCreate?.(memory); say(`${t.remember}: ${text}`);
  };

  const area = useWorkArea({
    newTab: false, defaultOpen: !!loading || !!open,
    tabs: [{ id: "memory", title: t.memory, icon: "memory", content: loading ? <SkeletonDetail label="Loading memory" /> : open
      ? <MemoryPanel key={open.id} memory={open} projects={names} now={now} t={t} onChange={(m) => { change(m); say(`Saved: ${m.text}`); }} onKeep={() => keep(open.id)} onForget={() => forget(open.id)} onSource={() => (onOpenSource ? onOpenSource(open) : onNavigate?.(open.source.kind === "decision" ? "Agent Inbox" : "Thread"))} />
      : <EmptyState bare tall icon={null} title="No memory open" text="Pick one to see where it came from and where it was used." /> }],
  });
  const count = (review: boolean) => all.filter((m) => !!m.review === review).length;
  const remember = <Button size="sm" variant="secondary" onClick={startAdding}>{t.remember}</Button>;
  let content: ReactNode;
  if (loading) content = <Loading label="Loading memory">{[3, 4].map((n) => <div key={n}><div className="ax-agent-memory-head"><span className="ax-agent-memory-sk" /></div><SkeletonRows count={n} text={false} /></div>)}</Loading>;
  else if (!shown.length) content = words ? <EmptyState bare icon={null} title="Nothing found" text="Try another word." /> : tab === "review" ? <EmptyState title={t.reviewTitle} text={t.reviewText} icon={<Icon name="check" />} /> : <EmptyState title={t.emptyTitle} text={t.emptyText} icon={<ShellIcon name="memory" />} action={remember} />;
  else {
    let index = -1;
    content = (
      <ul ref={root} role="tree" aria-label={tab === "saved" ? t.saved : t.review} className="ax-agent-memory-tree" onKeyDown={keys} onFocus={(e) => { const i = (e.target as HTMLElement).closest<HTMLElement>("[data-index]")?.dataset.index; if (i !== undefined && flat[+i]) setStop(flat[+i].id); }}>
        {groups.map((g) => {
          const at = ++index, closed = folded.includes(g.key);
          return (
            <li key={g.key} role="none">
              <div role="treeitem" aria-level={1} aria-expanded={!closed} aria-selected={false} data-index={at} tabIndex={at === stopAt ? 0 : -1} className="ax-agent-memory-head" aria-label={`${g.name}, ${g.items.length}`} onClick={() => fold(g.key, !closed)}><Icon name="chevron" size={12} />{g.name}<span className="ax-num">{g.items.length}</span></div>
              {!closed && <ul role="group">{g.items.map((m) => { const i = ++index; return <Row key={m.id} memory={m} index={i} stop={i === stopAt} selected={m.id === openId && area.isOpen} going={going.includes(m.id)} fresh={m.id === fresh} lit={lit[m.id]} ago={m.usedAt ? formatAgo(m.usedAt, now) : "–"} t={labels ? t : LABELS} act={act} />; })}</ul>}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <AppShell active="Memory" nav={agentNav({ Inbox: empty ? undefined : inboxCount })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} notify={notify} workArea={area} panelTitle={t.memory} className={cx("ax-agent-memory", className)}>
      <Styles id="agent-memory" css={css} />
      <PageHeader title={t.memory} count={loading ? undefined : all.length} actions={<Button size="sm" variant="primary" aria-label={t.remember} aria-keyshortcuts="N" disabled={loading} icon={<Icon name="plus" size={14} />} onClick={startAdding}><span className="ax-agent-memory-wide">{t.remember}</span></Button>} />
      <PageToolbar end={<SearchField value={query} onChange={setQuery} placeholder={t.search} />}>
        <PageTabs label="Show" value={tab} onChange={setTab} tabs={[{ id: "saved", label: t.saved }, { id: "review", label: t.review, count: loading ? undefined : count(true) }]} />
      </PageToolbar>
      <span ref={scope} hidden />
      <Page width={820} onKeyDown={(e) => { if (e.key === "ArrowDown" && (e.target as HTMLElement).matches("input")) { e.preventDefault(); focus(stopAt); } }}>
        {adding && tab === "saved" && <div className="ax-agent-memory-add ax-in"><Icon name="plus" size={15} /><input ref={field} aria-label={t.remember} placeholder={t.rememberPlaceholder} maxLength={400} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } if (e.key === "Escape") { e.stopPropagation(); setDraft(""); setAdding(false); requestAnimationFrame(() => focus(0)); } }} /><Button size="sm" variant="ghost" disabled={!draft.trim()} onClick={add}>{t.remember}</Button></div>}
        {content}
      </Page>
      <Live>{said}</Live>
    </AppShell>
  );
}

function MemoryPanel({ memory: m, projects, now, t, onChange, onKeep, onForget, onSource }: { memory: AgentMemoryItem; projects: string[]; now: number; t: Labels; onChange: (memory: AgentMemoryItem) => void; onKeep: () => void; onForget: () => void; onSource: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => { if (draft !== null && draft.trim() && !same(draft, m.text)) onChange({ ...m, text: draft.trim() }); setDraft(null); };
  const when = (at: number) => { const a = formatAgo(at, now); return a === "now" ? "just now" : /^\d/.test(a) ? `${a} ago` : new Date(at).getFullYear() !== new Date(now).getFullYear() ? `${a}, ${new Date(at).getFullYear()}` : a; };
  const place = (project?: string) => ({ label: project ?? t.everywhere, icon: <ShellIcon name={project ? "folder" : "globe"} size={15} />, checked: m.project === project, onSelect: () => m.project !== project && onChange({ ...m, project }) });
  return (
    <Detail title={<span className="ax-sr">{m.text}</span>} foot={m.review ? <><Button size="sm" variant="secondary" onClick={onForget}>{t.dontKeep}</Button><Button size="sm" variant="primary" onClick={onKeep}>{t.keep}</Button></> : <Button size="sm" variant="ghost" icon={<Icon name="trash" size={14} />} onClick={onForget}>{t.forget}</Button>} className="ax-agent-memory-panel">
      <TextArea aria-label="What it remembers" minRows={2} maxRows={8} maxLength={400} dir="auto" value={draft ?? m.text} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); save(); } if (e.key === "Escape" && draft !== null) { e.stopPropagation(); setDraft(null); } }} />
      <div className="ax-agent-memory-place"><span className="ax-muted">{t.appliesTo}</span><DropdownMenu align="end" title={t.appliesTo} items={[place(), ...projects.map((p) => place(p))]} trigger={({ triggerProps }) => <Button {...triggerProps} size="sm" variant="ghost" icon={<ShellIcon name={m.project ? "folder" : "globe"} size={14} />} iconRight={<Icon name="chevron" size={12} />}>{m.project ?? t.everywhere}</Button>} /></div>
      <DetailSection title={t.from} action={m.source.kind !== "told" && <button type="button" className="ax-agent-memory-link" onClick={onSource}>{t.open}<Icon name="right" size={12} /></button>}>
        <p className="ax-agent-memory-from"><ShellIcon name={GLYPH[m.source.kind] ?? "memory"} size={14} />{t[m.source.kind] ?? m.source.kind}<span className="ax-muted ax-num">{when(m.source.at)}</span></p>
        {m.source.question && <p className="ax-muted">{m.source.question}</p>}
        {m.source.quote && <blockquote dir="auto">{m.source.quote}</blockquote>}
        {m.source.file && <p className="ax-agent-memory-file"><Icon name="file" size={14} /><span className="ax-cut">{m.source.file}</span></p>}
      </DetailSection>
      {!m.review && <DetailSection title={t.used} action={!!m.uses && <span className="ax-muted ax-num" style={{ fontSize: 12 }}>{m.uses.toLocaleString("en-US")} times</span>}>
        {m.usedIn?.length ? <ul className="ax-agent-memory-usedin">{m.usedIn.map((u, i) => <li key={i}><span><b>{u.task}</b><small>{u.how}</small></span><time className="ax-num">{when(u.at)}</time></li>)}</ul> : <p className="ax-muted">{m.usedAt ? `Last used ${when(m.usedAt)}` : "Not used yet"}</p>}
      </DetailSection>}
    </Detail>
  );
}

const css = /* css */ `
.ax-agent-memory-head { display: flex; align-items: center; gap: 7px; height: 32px; padding: 0 10px; border-radius: var(--x-r); font-size: 12px; font-weight: 500; color: var(--x-muted); cursor: pointer; } .ax-agent-memory-tree > li + li .ax-agent-memory-head { margin-top: 12px; } .ax-agent-memory-head:hover { color: var(--x-ink); } .ax-agent-memory-head svg { transition: transform .2s var(--x-ease); } .ax-agent-memory-head[aria-expanded="false"] svg { transform: rotate(-90deg); } .ax-agent-memory-head > span { font-weight: 400; } .ax-agent-memory-sk { width: 70px; height: 8px; border-radius: 4px; background: var(--x-subtle); }
.ax-agent-memory-tree [role="treeitem"]:focus-visible { outline: 2px solid var(--x-focus); outline-offset: -2px; }
.ax-agent-memory-item { display: grid; grid-template-rows: 1fr; transition: grid-template-rows .28s .06s var(--x-ease), opacity .2s, transform .28s var(--x-ease); } .ax-agent-memory-item > div { min-height: 0; overflow: hidden; } .ax-agent-memory-item[data-going] { grid-template-rows: 0fr; opacity: 0; transform: translateX(24px); }
.ax-agent-memory-item[data-fresh] { animation: ax-agent-memory-add .32s var(--x-ease); }
.ax-agent-memory-item + .ax-agent-memory-item .ax-agent-memory-row { border-top: .5px solid var(--x-border); }
.ax-agent-memory-row { position: relative; display: flex; align-items: center; gap: 12px; height: 42px; padding: 0 10px; border-radius: var(--x-r); overflow: hidden; cursor: pointer; } .ax-agent-memory-row:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-memory-row[aria-selected="true"] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); }
.ax-agent-memory-glyph { display: grid; flex: none; color: var(--x-muted); } .ax-agent-memory-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: start; } .ax-agent-memory-text:dir(rtl) { text-align: left; }
.ax-agent-memory-source { flex: none; width: 104px; } .ax-agent-memory-uses { flex: none; width: 48px; text-align: right; } .ax-agent-memory-ago { flex: none; width: 48px; text-align: right; } .ax-agent-memory-row > :is(.ax-agent-memory-source, .ax-agent-memory-uses, .ax-agent-memory-ago) { font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-memory-quick { display: flex; gap: 4px; flex: none; } .ax-agent-memory-quick button { height: 26px; padding: 0 9px; border-radius: var(--x-r); font-size: 12px; color: var(--x-muted); } .ax-agent-memory-quick button:last-child { color: var(--x-ink); box-shadow: var(--x-shadow); } .ax-agent-memory-quick button:hover { background: var(--x-subtle); }
.ax-agent-memory-sheen { position: absolute; inset: 0; pointer-events: none; opacity: 0; background: linear-gradient(90deg, transparent 0, color-mix(in srgb, var(--x-blue) 14%, transparent) 88%, color-mix(in srgb, var(--x-blue) 55%, transparent) 99%, transparent) 0 0 / 45% 100% no-repeat; animation: ax-agent-memory-sheen 1.1s ease-in-out; } .ax-agent-memory-row[data-lit] .ax-agent-memory-glyph { animation: ax-agent-memory-warm 1.8s ease-out; }
.ax-agent-memory-add { display: flex; align-items: center; gap: 12px; height: 42px; margin-bottom: 8px; padding: 0 8px 0 10px; border-radius: var(--x-r); box-shadow: inset 0 0 0 1px var(--x-border2); } .ax-agent-memory-add input { flex: 1; } .ax-agent-memory-add > svg { flex: none; color: var(--x-muted); }
.ax-agent-memory-panel .ax-shell-detailhead { display: none; } .ax-agent-memory-place { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; }
.ax-agent-memory-link { display: inline-flex; align-items: center; gap: 2px; font-size: 12px; color: var(--x-muted); } .ax-agent-memory-link:hover { color: var(--x-ink); }
.ax-agent-memory-from, .ax-agent-memory-file { display: flex; align-items: center; gap: 8px; } .ax-agent-memory-from + p { margin-top: 6px; } .ax-agent-memory-from .ax-muted { margin-left: auto; font-size: 12px; } .ax-agent-memory-file { margin-top: 6px; }
.ax-agent-memory blockquote { margin: 8px 0 0; padding: 2px 0 2px 12px; border-left: 2px solid var(--x-border2); overflow-wrap: anywhere; }
.ax-agent-memory-usedin li { display: flex; gap: 12px; padding: 5px 0; } .ax-agent-memory-usedin li > span { flex: 1; min-width: 0; } .ax-agent-memory-usedin b { font-weight: 500; } .ax-agent-memory-usedin small { display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-agent-memory-usedin time { flex: none; font-size: 12px; color: var(--x-muted); }
@keyframes ax-agent-memory-add { from { grid-template-rows: 0fr; opacity: 0; } } @keyframes ax-agent-memory-sheen { 0% { opacity: 1; background-position: -85% 0; } 85% { opacity: 1; } 100% { opacity: 0; background-position: 190% 0; } } @keyframes ax-agent-memory-warm { 20% { color: var(--x-blue); } }
@container ax-shell-main (max-width: 720px) { .ax-agent-memory-source { display: none; } }
@container ax-shell-main (max-width: 480px) { .ax-agent-memory-wide { display: none; } .ax-agent-memory-row { height: 58px; } .ax-agent-memory-text { white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-height: 18px; } .ax-agent-memory-row .ax-agent-memory-uses { width: 40px; } .ax-agent-memory-row .ax-agent-memory-ago { width: 30px; } }
@container ax-shell-main (max-width: 400px) { .ax-agent-memory .ax-shell-search:not(:focus-within):not(:has(input:not(:placeholder-shown))) { width: 30px; flex: none; } .ax-agent-memory .ax-shell-search:not(:focus-within) input:placeholder-shown { opacity: 0; } .ax-agent-memory-quick button:first-child { display: none; } }
`;
