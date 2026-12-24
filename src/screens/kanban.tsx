"use client";

import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import { Avatar } from "../components/avatar";
import { Button } from "../components/button";
import { Dialog } from "../components/dialog";
import { DropdownMenu, type DropdownMenuItem } from "../components/dropdown-menu";
import { SegmentedControl } from "../components/segmented-control";
import { TextArea } from "../components/text-area";
import { TextField } from "../components/text-field";
import { Tag, toneColor, type Tone } from "../lib/agent";
import { AxButton, cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, appNav, Detail, DetailSection, EmptyState, Loading, Page, PageHeader, PageTabs, PageToolbar, SearchField, ShellIcon, Skeleton, SkeletonDetail, SkeletonRows, useNotify, useRove, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Kanban Board – issues in columns by priority. Cards are dragged between columns or changed from the open issue on the
 * right, where every change is written into the activity.
 */

export type KanbanScreenStatus = "review" | "attention" | "progress" | "fixed";
export type KanbanScreenColumn = { id: string; label: string; /** Picks the priority mark */ tone: "low" | "medium" | "high" | "done" };
export type KanbanScreenCard = {
  id: string;
  /** Id of its column */
  column: string;
  title: string;
  description?: string;
  status?: KanbanScreenStatus;
  /** Counts on the card */
  comments?: number;
  attachments?: number;
  assignee?: string;
  labels?: string[];
  project?: string;
};
export type KanbanScreenProps = {
  /** The columns, left to right */
  columns?: KanbanScreenColumn[];
  /** The issues. Pass a stable array (state) */
  cards?: KanbanScreenCard[];
  /** Every issue after a move, an edit or a new one */
  onCardsChange?: (cards: KanbanScreenCard[]) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray cards or rows under the real column heads */
  loading?: boolean;
  /** No issues yet */
  empty?: boolean;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const COLUMNS: KanbanScreenColumn[] = [{ id: "low", label: "Low", tone: "low" }, { id: "medium", label: "Medium", tone: "medium" }, { id: "high", label: "High", tone: "high" }, { id: "done", label: "Done", tone: "done" }];
const SAMPLE: KanbanScreenCard[] = [
  { id: "ACM-118", column: "low", title: "Tidy up the empty states", description: "Five pages still show a blank list. Give each a title and one line.", status: "progress", comments: 2, assignee: "Maya Chen", labels: ["Design"], project: "Website" },
  { id: "ACM-121", column: "low", title: "Rename “Seats” to “Members”", description: "Settings, billing and the invite mail use different words.", status: "review", comments: 1, labels: ["Copy"], project: "Website" },
  { id: "ACM-109", column: "medium", title: "Import stops at 10,000 rows", description: "Larger files end without a message. Show how many rows came in.", status: "attention", comments: 6, attachments: 2, assignee: "Jonas Weber", labels: ["Bug"], project: "Import" },
  { id: "ACM-124", column: "medium", title: "Keep filters when going back", description: "Opening a company and going back resets the list.", status: "progress", comments: 3, assignee: "Alex Morgan", labels: ["Bug"], project: "CRM" },
  { id: "ACM-126", column: "medium", title: "Dark mode for exported charts", status: "review", attachments: 1, labels: ["Design"], project: "Reports" },
  { id: "ACM-101", column: "high", title: "Duplicate invoices after a retry", description: "A timed out payment creates a second invoice for the same order.", status: "attention", comments: 11, attachments: 3, assignee: "Priya Shah", labels: ["Bug", "Billing"], project: "Billing" },
  { id: "ACM-115", column: "high", title: "Sign-in link expires too early", description: "The mail says one hour, the link stops after ten minutes.", status: "progress", comments: 4, assignee: "Jonas Weber", labels: ["Bug"], project: "Accounts" },
  { id: "ACM-096", column: "done", title: "Search finds archived companies", description: "Archived records now stay out unless you ask for them.", status: "fixed", comments: 5, assignee: "Alex Morgan", labels: ["Bug"], project: "CRM" },
  { id: "ACM-092", column: "done", title: "Faster first load of the board", status: "fixed", comments: 2, attachments: 1, assignee: "Priya Shah", labels: ["Speed"], project: "Website" },
];
const STATUS: Record<KanbanScreenStatus, { label: string; tone: Tone }> = { review: { label: "In review", tone: "purple" }, attention: { label: "Needs attention", tone: "amber" }, progress: { label: "In progress", tone: "blue" }, fixed: { label: "Fixed", tone: "green" } };
const STATUSES = Object.keys(STATUS) as KanbanScreenStatus[];
const SORTS = { manual: "By hand", title: "Title", status: "Status", comments: "Most comments" };
type Sort = keyof typeof SORTS;
type Entry = { who: string; text: string; comment?: boolean };
const statusOf = (c: KanbanScreenCard) => (c.status ? STATUS[c.status] : undefined);

/** Three bars that fill up with the priority, a check for done */
function Priority({ tone }: { tone: KanbanScreenColumn["tone"] }) {
  const n = { low: 1, medium: 2, high: 3, done: 0 }[tone] ?? 1;
  return tone === "done" ? <span className="ax-kanban-done" aria-hidden="true"><Icon name="check" size={10} strokeWidth={3} /></span>
    : <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" style={{ color: n === 3 ? toneColor("red") : n === 2 ? toneColor("amber") : toneColor("gray") }}>{[0, 1, 2].map((i) => <rect key={i} x={1 + i * 4.5} y={9 - i * 3.5} width="3" height={4 + i * 3.5} rx="1" fill="currentColor" opacity={i < n ? 1 : 0.25} />)}</svg>;
}
const Counts = ({ card }: { card: KanbanScreenCard }) => <>{!!card.comments && <span className="ax-num"><ShellIcon name="chat" size={13} />{card.comments}<span className="ax-sr"> comments</span></span>}{!!card.attachments && <span className="ax-num"><Icon name="link" size={13} />{card.attachments}<span className="ax-sr"> attachments</span></span>}</>;

export function KanbanScreen({ columns = COLUMNS, cards = SAMPLE, onCardsChange, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, onNavigate, className }: KanbanScreenProps) {
  const notify = useNotify();
  const [seen, setSeen] = useState({ cards, empty });
  const [list, setList] = useState(empty ? [] : cards);
  if (seen.cards !== cards || seen.empty !== empty) { setSeen({ cards, empty }); setList(empty ? [] : cards); }
  const [view, setView] = useState<"board" | "list">("board");
  const [tab, setTab] = useState<"all" | "open" | "mine">("all");
  const [query, setQuery] = useState("");
  const [statuses, setStatuses] = useState<KanbanScreenStatus[]>([]);
  const [sort, setSort] = useState<Sort>("manual");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [log, setLog] = useState<Record<string, Entry[]>>({});
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ column: string; before: string | null } | null>(null);
  const [note, setNote] = useState("");
  const held = useRef<string | null>(null);
  const doneIds = columns.filter((c) => c.tone === "done").map((c) => c.id);
  const labelOf = (id: string) => columns.find((c) => c.id === id)?.label ?? id;

  const save = (next: KanbanScreenCard[], say: string) => { setList(next); setNote(say); onCardsChange?.(next); };
  const write = (id: string, text: string, comment?: boolean) => setLog((all) => ({ ...all, [id]: [...(all[id] ?? []), { who: user.name, text, comment }] }));
  const edit = (id: string, change: Partial<KanbanScreenCard>, text: string) => { save(list.map((c) => (c.id === id ? { ...c, ...change } : c)), `${id}: ${text}`); write(id, text); };
  const move = (id: string, column: string, before: string | null) => {
    const card = list.find((c) => c.id === id);
    if (!card || before === id) return;
    const rest = list.filter((c) => c.id !== id), at = before ? rest.findIndex((c) => c.id === before) : -1, last = rest.reduce((n, c, i) => (c.column === column ? i + 1 : n), rest.length);
    rest.splice(at >= 0 ? at : last, 0, { ...card, column });
    save(rest, `${id} moved to ${labelOf(column)}`);
    if (card.column !== column) write(id, `moved it to ${labelOf(column)}`);
  };
  const create = (card: Omit<KanbanScreenCard, "id">) => {
    const prefix = /^(.*?)\d+$/.exec(cards[0]?.id ?? "")?.[1] ?? "ACM-";
    const id = `${prefix}${Math.max(100, ...list.map((c) => (c.id.startsWith(prefix) ? Number(c.id.slice(prefix.length)) || 0 : 0))) + 1}`;
    save([{ ...card, id }, ...list], `${id} created in ${labelOf(card.column)}`);
    write(id, "created the issue"); setAdding(null); setTab("all"); setStatuses([]); setQuery("");
    notify(`${id} created`, { kind: "success" });
  };

  const words = query.trim().toLowerCase();
  const shown = list.filter((c) => (tab === "all" || (tab === "open" ? !doneIds.includes(c.column) : c.assignee === user.name)) && (!statuses.length || (c.status && statuses.includes(c.status))) && `${c.id} ${c.title} ${c.description ?? ""}`.toLowerCase().includes(words));
  if (sort !== "manual") shown.sort((a, b) => (sort === "title" ? a.title.localeCompare(b.title) : sort === "comments" ? (b.comments ?? 0) - (a.comments ?? 0) : STATUSES.indexOf(a.status!) - STATUSES.indexOf(b.status!)));
  const open = list.find((c) => c.id === openId);
  const area = useWorkArea({
    newTab: false, defaultOpen: false,
    tabs: [{ id: "issue", title: open?.id ?? "Issue", content: loading ? <SkeletonDetail label="Loading issue" /> : open ? <Issue key={open.id} card={open} columns={columns} all={list} user={user} entries={log[open.id] ?? []} onEdit={(change, text) => edit(open.id, change, text)} onComment={(text) => { save(list.map((c) => (c.id === open.id ? { ...c, comments: (c.comments ?? 0) + 1 } : c)), "Comment sent"); write(open.id, text, true); }} /> : <EmptyState bare tall icon={null} title="No issue open" text="Pick a card to read and change it." /> }],
  });
  const show = (id: string) => { setOpenId(id); area.show("issue"); };

  const landing = (e: DragEvent) => [...e.currentTarget.querySelectorAll<HTMLElement>("[data-card]")].filter((c) => c.dataset.card !== held.current).find((c) => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; })?.dataset.card ?? null;
  const release = () => { held.current = null; setDrag(null); setDrop(null); };
  const over = (e: DragEvent, column: string) => { if (!held.current) return; e.preventDefault(); const before = sort === "manual" ? landing(e) : null; if (drop?.column !== column || drop.before !== before) setDrop({ column, before }); };
  const rows = useRef<HTMLUListElement>(null);
  const rove = useRove(rows, "y");
  const newTask = <Button size="sm" variant="primary" icon={<Icon name="plus" size={14} />} aria-label="New task" disabled={loading} onClick={() => setAdding(columns[0]?.id ?? "")}><span className="ax-kanban-wide">New task</span></Button>;

  return (
    <AppShell active="Board" nav={appNav} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Issue" notify={notify} className={cx("ax-kanban", className)}>
      <Styles id="kanban" css={css} />
      <PageHeader title="Issues" count={loading ? undefined : list.length} actions={newTask} />
      <PageToolbar label="Filter, sort and view" end={<>
        <SearchField value={query} onChange={setQuery} placeholder="Search issues" className="ax-kanban-search" />
        <DropdownMenu align="end" aria-label="Filter by status" items={[...STATUSES.map((s) => ({ label: STATUS[s].label, type: "checkbox" as const, keepOpen: true, checked: statuses.includes(s), icon: <i className="ax-kanban-dot" style={{ background: toneColor(STATUS[s].tone) }} />, onSelect: () => setStatuses(statuses.includes(s) ? statuses.filter((x) => x !== s) : [...statuses, s]) })), ...(statuses.length ? [{ label: "Clear filter", divider: true, onSelect: () => setStatuses([]) }] : [])]} trigger={({ triggerProps }) => <Button size="sm" variant="secondary" {...triggerProps}>Filter{statuses.length > 0 && <span className="ax-num"> {statuses.length}</span>}</Button>} />
        <DropdownMenu align="end" aria-label="Sort" items={(Object.keys(SORTS) as Sort[]).map((s) => ({ label: SORTS[s], checked: s === sort, onSelect: () => setSort(s) }))} trigger={({ triggerProps }) => <Button size="sm" variant="secondary" {...triggerProps}>Sort{sort !== "manual" && `: ${SORTS[sort].toLowerCase()}`}</Button>} />
        <SegmentedControl size="sm" variant="tray" aria-label="View" value={view} onChange={setView} options={[{ value: "board", icon: <ShellIcon name="board" />, ariaLabel: "Board" }, { value: "list", icon: <Icon name="list" />, ariaLabel: "List" }]} />
      </>}>
        <PageTabs label="Show" value={tab} onChange={setTab} tabs={[{ id: "all", label: "All" }, { id: "open", label: "Open", count: list.filter((c) => !doneIds.includes(c.column)).length }, { id: "mine", label: "Mine", count: list.filter((c) => c.assignee === user.name).length }]} />
      </PageToolbar>
      <Page pad={view === "list" || (!loading && !list.length)}>
        {!loading && !list.length ? (
          <EmptyState title="No tasks yet" text="Bugs, ideas and other work show up here as cards." icon={<ShellIcon name="board" size={18} />} action={<Button size="sm" variant="secondary" onClick={() => setAdding(columns[0]?.id ?? "")}>New task</Button>} />
        ) : view === "board" ? (
          <div className="ax-kanban-board">
            {columns.map((col, n) => {
              const inside = shown.filter((c) => c.column === col.id);
              return (
                <section key={col.id} aria-label={`${col.label}, ${inside.length} issues`} style={{ "--n": n } as CSSProperties} data-over={(drop?.column === col.id) || undefined} onDragOver={(e) => over(e, col.id)} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null); }} onDrop={(e) => { e.preventDefault(); if (held.current) move(held.current, col.id, sort === "manual" ? landing(e) : null); release(); }}>
                  <header><Priority tone={col.tone} /><h2>{col.label}</h2>{!loading && <span className="ax-num">{inside.length}</span>}<AxButton square aria-label={`New issue in ${col.label}`} disabled={loading} onClick={() => setAdding(col.id)}><Icon name="plus" size={14} /></AxButton></header>
                  {loading ? <Loading label={`Loading ${col.label}`}>{Array.from({ length: [2, 3, 2, 2][n % 4] }, (_, i) => <div key={i} className="ax-kanban-card"><Skeleton width={52} height={8} line={18} /><Skeleton width="82%" height={10} line={20} /><Skeleton width="64%" height={8} line={18} /><Skeleton width={84} height={16} style={{ marginTop: 10 }} /></div>)}</Loading> : (
                    <ul>
                      {inside.map((c, i) => { const s = statusOf(c); return (
                        <li key={c.id} data-card={c.id} data-drag={drag === c.id || undefined} data-before={(drop?.column === col.id && drop.before === c.id) || undefined} style={{ "--i": i } as CSSProperties} draggable onDragStart={(e) => { held.current = c.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", `${c.id} ${c.title}`); setTimeout(() => setDrag(held.current)); }} onDragEnd={release}>
                          <button type="button" className="ax-kanban-card" aria-label={`${c.id}, ${c.title}${s ? `. ${s.label}` : ""}`} aria-current={c.id === openId && area.isOpen ? "true" : undefined} onClick={() => show(c.id)}>
                            <span className="ax-kanban-id ax-num">{c.id}{c.assignee && <Avatar name={c.assignee} size={20} />}</span><b>{c.title}</b>{c.description && <small>{c.description}</small>}
                            <span className="ax-kanban-foot">{s && <Tag tone={s.tone}>{s.label}</Tag>}<Counts card={c} /></span>
                          </button>
                        </li>
                      ); })}
                      {drop?.column === col.id && !drop.before && <li className="ax-kanban-line" aria-hidden="true" />}
                      {!inside.length && drop?.column !== col.id && <li className="ax-kanban-none">{words || statuses.length || tab !== "all" ? "Nothing matches" : "No issues"}</li>}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        ) : loading ? <Loading label="Loading issues"><SkeletonRows count={9} text={false} /></Loading> : !shown.length ? <EmptyState bare icon={null} title="Nothing found" text="Try another word or clear the filter." /> : (
          <ul ref={rows} className="ax-kanban-list" aria-label="Issues" onKeyDown={rove}>
            {columns.flatMap((col) => shown.filter((c) => c.column === col.id).map((c) => { const s = statusOf(c); return (
              <li key={c.id}><button type="button" data-rove aria-current={c.id === openId && area.isOpen ? "true" : undefined} onClick={() => show(c.id)}><Priority tone={col.tone} /><span className="ax-sr">{col.label}</span><span className="ax-kanban-extra ax-num">{c.id}</span><b className="ax-cut">{c.title}</b><span className="ax-kanban-extra ax-kanban-counts"><Counts card={c} /></span>{s && <Tag tone={s.tone}>{s.label}</Tag>}<span className="ax-kanban-extra">{c.assignee ? <Avatar name={c.assignee} size={20} /> : <i className="ax-kanban-nobody" />}</span></button></li>
            ); }))}
          </ul>
        )}
      </Page>
      <Live>{note}</Live>
      <NewIssue column={adding} columns={columns} onClose={() => setAdding(null)} onCreate={create} />
    </AppShell>
  );
}

const PEOPLE = ["Alex Morgan", "Jonas Weber", "Maya Chen", "Priya Shah"], LABELS = ["Bug", "Design", "Copy", "Billing", "Speed"], PROJECTS = ["Website", "CRM", "Import", "Billing", "Accounts", "Reports"];
const uniq = (list: (string | undefined)[]) => [...new Set(list.filter((x): x is string => !!x))];

function Issue({ card, columns, all, user, entries, onEdit, onComment }: { card: KanbanScreenCard; columns: KanbanScreenColumn[]; all: KanbanScreenCard[]; user: ShellUser; entries: Entry[]; onEdit: (change: Partial<KanbanScreenCard>, text: string) => void; onComment: (text: string) => void }) {
  const [title, setTitle] = useState(card.title), [body, setBody] = useState(card.description ?? ""), [comment, setComment] = useState("");
  const col = columns.find((c) => c.id === card.column), s = statusOf(card), labels = card.labels ?? [];
  const send = () => { if (comment.trim()) { onComment(comment.trim()); setComment(""); } };
  const pick = (name: string, value: ReactNode, items: DropdownMenuItem[]) => <div className="ax-kanban-prop"><span>{name}</span><DropdownMenu aria-label={name} items={items} trigger={({ triggerProps }) => <button type="button" aria-label={`${name}, change`} {...triggerProps}>{value}</button>} /></div>;
  const none = <span className="ax-muted">None</span>;
  return (
    <Detail title={<textarea className="ax-kanban-title" rows={1} aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } if (e.key === "Escape") { e.stopPropagation(); setTitle(card.title); } }} onBlur={() => { const next = title.trim(); if (!next) setTitle(card.title); else if (next !== card.title) onEdit({ title: next }, "changed the title"); }} />} text={card.id}>
      <TextArea className="ax-kanban-body" aria-label="Description" placeholder="Add a description" minRows={2} maxRows={10} value={body} onChange={(e) => setBody(e.target.value)} onBlur={() => { if (body.trim() !== (card.description ?? "")) onEdit({ description: body.trim() }, "changed the description"); }} />
      <DetailSection>
        {pick("Status", s ? <Tag tone={s.tone}>{s.label}</Tag> : none, STATUSES.map((x) => ({ label: STATUS[x].label, checked: x === card.status, onSelect: () => x !== card.status && onEdit({ status: x }, `set the status to ${STATUS[x].label}`) })))}
        {pick("Priority", col ? <><Priority tone={col.tone} />{col.label}</> : none, columns.map((c) => ({ label: c.label, icon: <Priority tone={c.tone} />, checked: c.id === card.column, onSelect: () => c.id !== card.column && onEdit({ column: c.id }, `moved it to ${c.label}`) })))}
        {pick("Assignee", card.assignee ? <><Avatar name={card.assignee} size={20} aria-hidden="true" />{card.assignee}</> : none, [{ label: "Nobody", checked: !card.assignee, onSelect: () => card.assignee && onEdit({ assignee: undefined }, "removed the assignee") }, ...uniq([user.name, ...PEOPLE, ...all.map((c) => c.assignee)]).map((p) => ({ label: p, checked: p === card.assignee, onSelect: () => p !== card.assignee && onEdit({ assignee: p }, `gave it to ${p}`) }))])}
        {pick("Labels", labels.length ? labels.join(", ") : none, uniq([...LABELS, ...all.flatMap((c) => c.labels ?? [])]).map((l) => ({ label: l, type: "checkbox" as const, keepOpen: true, checked: labels.includes(l), onSelect: () => (labels.includes(l) ? onEdit({ labels: labels.filter((x) => x !== l) }, `took off the label ${l}`) : onEdit({ labels: [...labels, l] }, `added the label ${l}`)) })))}
        {pick("Project", card.project ?? none, uniq([...PROJECTS, ...all.map((c) => c.project)]).map((p) => ({ label: p, checked: p === card.project, onSelect: () => p !== card.project && onEdit({ project: p }, `moved it to the project ${p}`) })))}
      </DetailSection>
      <DetailSection title="Activity">
        <ol className="ax-kanban-log">{!entries.length && <li className="ax-muted">{card.comments ? `${card.comments} earlier comments` : "Nothing yet"}</li>}{entries.map((e, i) => <li key={i} data-comment={e.comment || undefined}><Avatar name={e.who} size={20} aria-hidden="true" /><span><b>{e.who}</b> {e.comment ? <span className="ax-kanban-said">{e.text}</span> : e.text}</span></li>)}</ol>
        <TextArea aria-label="Comment" placeholder="Write a comment" minRows={2} maxRows={8} value={comment} onChange={(e) => setComment(e.target.value)} onSubmitShortcut={send} />
        <div className="ax-kanban-send"><Button size="sm" variant="secondary" disabled={!comment.trim()} aria-keyshortcuts="Meta+Enter Control+Enter" onClick={send}>Comment</Button></div>
      </DetailSection>
    </Detail>
  );
}

function NewIssue({ column, columns, onClose, onCreate }: { column: string | null; columns: KanbanScreenColumn[]; onClose: () => void; onCreate: (card: Omit<KanbanScreenCard, "id">) => void }) {
  const [draft, setDraft] = useState({ title: "", description: "", column: "", status: "progress" as KanbanScreenStatus });
  useEffect(() => { if (column !== null) setDraft({ title: "", description: "", column, status: "progress" }); }, [column]);
  const col = columns.find((c) => c.id === draft.column);
  const create = () => { if (draft.title.trim()) onCreate({ ...draft, title: draft.title.trim(), description: draft.description.trim() || undefined }); };
  return (
    <Dialog open={column !== null} onOpenChange={(next) => !next && onClose()} title="New issue" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); create(); } }}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!draft.title.trim()} aria-keyshortcuts="Meta+Enter Control+Enter" onClick={create}>Create issue</Button></>}>
      <div className="ax ax-kanban-new">
        <TextField label="Title" placeholder="What needs doing?" autoComplete="off" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        <TextArea label="Description" optional minRows={3} maxRows={8} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        <div>
          <DropdownMenu aria-label="Priority" items={columns.map((c) => ({ label: c.label, icon: <Priority tone={c.tone} />, checked: c.id === draft.column, onSelect: () => setDraft({ ...draft, column: c.id }) }))} trigger={({ triggerProps }) => <Button size="sm" variant="secondary" icon={col && <Priority tone={col.tone} />} {...triggerProps}>{col?.label ?? "Priority"}</Button>} />
          <DropdownMenu aria-label="Status" items={STATUSES.map((s) => ({ label: STATUS[s].label, checked: s === draft.status, onSelect: () => setDraft({ ...draft, status: s }) }))} trigger={({ triggerProps }) => <Button size="sm" variant="secondary" {...triggerProps}>{STATUS[draft.status].label}</Button>} />
        </div>
      </div>
    </Dialog>
  );
}

const css = /* css */ `
.ax-kanban-board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(208px, 1fr); gap: 10px; height: 100%; padding: 4px 18px 14px; overflow-x: auto; }
.ax-kanban-board > section { display: flex; flex-direction: column; min-height: 0; border-radius: var(--x-rl); background: var(--x-subtle); animation: ax-kanban-rise .36s calc(var(--n) * 50ms) var(--x-ease) both; }
.ax-kanban-board > section[data-over] { background: color-mix(in srgb, var(--x-blue) 6%, var(--x-subtle)); }
.ax-kanban-board header { display: flex; align-items: center; gap: 8px; flex: none; height: 40px; padding: 0 6px 0 12px; } .ax-kanban-board h2 { font-size: 13px; font-weight: 600; } .ax-kanban-board header > .ax-num { font-size: 12px; color: var(--x-muted); }
.ax-kanban-board header > button { margin-left: auto; opacity: 0; } .ax-kanban-board section:hover header > button, .ax-kanban-board header > button:focus-visible { opacity: 1; }
.ax-kanban-board :is(ul, [role="status"], header + div) { display: flex; flex-direction: column; gap: 8px; flex: 1; min-height: 0; overflow: hidden auto; padding: 2px 8px 10px; }
.ax-kanban-board li { position: relative; } .ax-kanban-board li[data-card] { animation: ax-kanban-rise .3s calc(var(--i) * 35ms) var(--x-ease) both; } .ax-kanban-board li[data-drag] > button { opacity: .4; }
.ax-kanban-board li[data-before]::before { content: ""; position: absolute; inset: -5px 2px auto; height: 2px; border-radius: 1px; background: var(--x-blue); } .ax-kanban-line { height: 2px; margin: -3px 2px 0; border-radius: 1px; background: var(--x-blue); flex: none; }
.ax-kanban-none { padding: 14px 0; text-align: center; font-size: 12px; color: var(--x-muted); }
.ax-kanban-card { display: flex; flex-direction: column; width: 100%; padding: 10px 12px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: var(--x-shadow); } button.ax-kanban-card { cursor: grab; } .ax .ax-kanban-card[aria-current] { box-shadow: 0 0 0 1.5px var(--x-ink); }
.ax-kanban-card b { font-weight: 500; overflow-wrap: anywhere; } .ax-kanban-card small { display: -webkit-box; margin-top: 2px; font-size: 12px; line-height: 18px; color: var(--x-muted); -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ax-kanban-id { display: flex; align-items: center; justify-content: space-between; min-height: 20px; margin-bottom: 2px; font-size: 12px; color: var(--x-muted); }
.ax-kanban-foot, .ax-kanban-counts { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--x-muted); } .ax-kanban-foot { margin-top: 10px; flex-wrap: wrap; gap: 6px 10px; } .ax-kanban-foot:empty { display: none; } :is(.ax-kanban-foot, .ax-kanban-counts) > .ax-num { display: inline-flex; align-items: center; gap: 4px; }
.ax-kanban-done { display: grid; place-items: center; flex: none; width: 14px; height: 14px; border-radius: 50%; background: var(--x-green); color: var(--x-surface); } .ax-kanban-dot { width: 8px; height: 8px; border-radius: 50%; }
.ax-kanban-list li + li { border-top: .5px solid var(--x-border); } .ax-kanban-list button { display: flex; align-items: center; gap: 12px; width: 100%; height: 42px; padding: 0 10px; border-radius: var(--x-r); } .ax-kanban-list button:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-kanban-list [aria-current] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-kanban-list button:focus-visible { outline-offset: -2px; }
.ax-kanban-list button > svg { flex: none; } .ax-kanban-list b { flex: 1; font-weight: 500; } .ax-kanban-extra { flex: none; font-size: 12px; color: var(--x-muted); } .ax-kanban-nobody { display: block; width: 20px; height: 20px; border-radius: 50%; border: 1px dashed var(--x-border2); }
.ax-kanban-title { display: block; width: 100%; resize: none; field-sizing: content; font-weight: 600; line-height: 21px; border-radius: 4px; } .ax-shell-detailhead:has(.ax-kanban-title) > div { flex: 1; } .ax-kanban-title:focus { box-shadow: 0 0 0 3px var(--x-subtle); background: var(--x-subtle); }
.ax-kanban-body { margin-top: 12px; }
.ax-kanban-prop { display: flex; align-items: center; min-height: 32px; } .ax-kanban-prop > span:first-child { width: 88px; flex: none; color: var(--x-muted); } .ax-kanban-prop button { display: inline-flex; align-items: center; gap: 7px; min-height: 28px; padding: 0 8px; border-radius: var(--x-r); } .ax-kanban-prop button:hover { background: var(--x-subtle); }
.ax-kanban-log { display: grid; gap: 10px; margin-bottom: 12px; } .ax-kanban-log li { display: flex; gap: 8px; color: var(--x-muted); } .ax-kanban-log b { font-weight: 500; color: var(--x-ink); } .ax-kanban-said { display: block; color: var(--x-ink); white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-kanban-send { display: flex; justify-content: flex-end; margin-top: 8px; } .ax-kanban-new { display: grid; gap: 14px; } .ax-kanban-new > div:last-child { display: flex; gap: 8px; }
@keyframes ax-kanban-rise { from { opacity: 0; transform: translateY(8px); } }
@container ax-shell-main (max-width: 860px) { .ax-kanban-search { width: 150px; } }
@container ax-shell-main (max-width: 560px) { .ax-kanban-wide, .ax-kanban-extra { display: none; } .ax-kanban .ax-shell-end { margin-left: 0; flex-wrap: wrap; } .ax-kanban-board { padding-inline: 12px; grid-auto-columns: minmax(230px, 1fr); } }
@media (hover: none) { .ax-kanban-board header > button { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .ax-kanban-board :is(section, li) { animation: none !important; } }
`;
