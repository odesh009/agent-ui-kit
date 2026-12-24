"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { Avatar } from "../components/avatar";
import { DropdownMenu } from "../components/dropdown-menu";
import { AgentStyles, Tag, roveKeys, toneColor } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx } from "../lib/core";
import { uniqueItems } from "../lib/sidebar";

export type TaskBoardTask = {
  /** Unique, e.g. "NW-42" */
  key: string;
  title: string;
  /** Two lines on the card, all of it in the panel */
  detail?: string;
  /** Status id */
  status: string;
  /** 0 none, 1 low, 2 medium, 3 high, 4 urgent */
  priority?: 0 | 1 | 2 | 3 | 4;
  /** Points */
  estimate?: number;
  /** Label ids */
  labels?: string[];
  /** Person id */
  assignee?: string;
  /** Days until it is due; negative is late */
  dueIn?: number;
  subtasks?: { done: number; total: number };
  /** Number of its pull request */
  pullRequest?: number;
  /** When it was made, as it should read */
  created?: string;
};
export type TaskBoardStatus = { id: string; label: string; icon?: ReactNode; /** Tints the default icon */ color?: string };
export type TaskBoardLabel = { id: string; label: string; color?: string };
export type TaskBoardPerson = { id: string; name: string; avatar?: string };
export type TaskBoardProps = {
  tasks: TaskBoardTask[];
  /** Columns in order */
  statuses: TaskBoardStatus[];
  /** Used on cards, in the filter and in the panel */
  labels?: TaskBoardLabel[];
  /** People a task can be given to */
  people?: TaskBoardPerson[];
  /** Breadcrumb above the board */
  path?: string[];
  /** Called with all tasks after every move, edit, add or delete */
  onChange?: (tasks: TaskBoardTask[]) => void;
  className?: string;
};
const PRIORITIES = ["None", "Low", "Medium", "High", "Urgent"];
const PAGE = 50;
const dueOf = (days: number | undefined) => (typeof days !== "number" || !Number.isFinite(days) ? null : days < 0 ? { text: `${-days}d late`, tone: "red" } : days === 0 ? { text: "Today", tone: "amber" } : { text: `${days}d`, tone: days <= 2 ? "amber" : "gray" });

export function TaskBoard({ tasks: given, statuses, labels = [], people = [], path = [], onChange, className }: TaskBoardProps) {
  // Keeps its own copy, and takes over the prop whenever its content changes
  const source = JSON.stringify(given);
  const [state, setState] = useState({ source, tasks: given });
  if (state.source !== source) setState({ source, tasks: given });
  const seen = new Set<string>();
  const tasks = (state.source === source ? state.tasks : given).filter((t) => t.key && !seen.has(t.key) && !!seen.add(t.key));
  const columns = uniqueItems(statuses);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [compact, setCompact] = useState(false);
  const [star, setStar] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [limits, setLimits] = useState<Record<string, number>>({});
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ status: string; before: string | null } | null>(null);
  const [note, setNote] = useState("");
  // Known at once for the drop; the card only fades after the browser took its picture of it
  const held = useRef<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const goal = useRef<string | null>(null);
  useEffect(() => {
    if (!goal.current) return;
    root.current?.querySelector<HTMLElement>(goal.current)?.focus();
    goal.current = null;
  });
  const cardOf = (key: string) => `[data-card="${CSS.escape(key)}"]`;
  const plusOf = (id: string) => `[data-plus="${CSS.escape(id)}"]`;

  const save = (next: TaskBoardTask[], say: string) => { setState({ source, tasks: next }); setNote(say); onChange?.(next); };
  const labelOf = (id: string) => columns.find((c) => c.id === id)?.label ?? id;
  const move = (key: string, status: string, before: string | null) => {
    const task = tasks.find((t) => t.key === key);
    if (!task || before === key) return;
    const rest = tasks.filter((t) => t.key !== key), at = before ? rest.findIndex((t) => t.key === before) : -1;
    const last = rest.reduce((n, t, i) => (t.status === status ? i + 1 : n), rest.length);
    rest.splice(at >= 0 ? at : last, 0, { ...task, status });
    if (rest.every((t, i) => t.key === tasks[i].key) && task.status === status) return;
    save(rest, `${key} moved to ${labelOf(status)}`);
  };
  const edit = (key: string, change: Partial<TaskBoardTask>) => save(tasks.map((t) => (t.key === key ? { ...t, ...change } : t)), change.status ? `${key} moved to ${labelOf(change.status)}` : `${key} updated`);
  const add = (status: string, title: string) => {
    const prefix = /^(.*?)\d+$/.exec(tasks[0]?.key ?? "")?.[1] ?? "T-";
    const key = `${prefix}${Math.max(0, ...tasks.map((t) => (t.key.startsWith(prefix) ? parseInt(t.key.slice(prefix.length), 10) || 0 : 0))) + 1}`;
    setAdding(null); setQuery(""); setPicked([]);
    goal.current = cardOf(key);
    save([{ key, title, status, priority: 0, labels: [], created: "Just now" }, ...tasks], `${key} added to ${labelOf(status)}`);
  };
  const visible = (status: string) => tasks.filter((t) => t.status === status && (!picked.length || t.labels?.some((l) => picked.includes(l))) && query.toLowerCase().split(/\s+/).every((w) => `${t.key} ${t.title} ${t.detail ?? ""}`.toLowerCase().includes(w)));
  const remove = (key: string) => {
    const list = visible(tasks.find((t) => t.key === key)?.status ?? ""), i = list.findIndex((t) => t.key === key), near = list[i + 1] ?? list[i - 1];
    goal.current = near ? cardOf(near.key) : plusOf(list[i]?.status ?? columns[0]?.id ?? "");
    setOpen(null);
    save(tasks.filter((t) => t.key !== key), `${key} deleted`);
  };
  /** The card a dragged one would land in front of – null for the end */
  const landing = (e: DragEvent) => [...e.currentTarget.querySelectorAll<HTMLElement>("[data-card]")].filter((c) => c.dataset.card !== held.current).find((c) => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; })?.dataset.card ?? null;
  const over = (e: DragEvent, status: string) => {
    if (!held.current) return;
    e.preventDefault();
    const before = landing(e);
    if (drop?.status !== status || drop.before !== before) setDrop({ status, before });
  };
  const hold = (key: string | null) => { held.current = key; if (!key) { setDrag(null); setDrop(null); } else setTimeout(() => setDrag(held.current)); };
  const detail = tasks.find((t) => t.key === open);
  return (
    <section ref={root} className={cx("ax ax-task-board", className)} aria-label={path[path.length - 1] ?? "Task board"} data-compact={compact || undefined}>
      <Styles id="task-board" css={css} />
      <AgentStyles />
      <header>
        <nav aria-label="Breadcrumb"><ol>{path.map((p, i) => <li key={i} aria-current={i === path.length - 1 ? "page" : undefined}><span className="ax-cut" title={p}>{p}</span>{i < path.length - 1 && <Icon name="right" size={12} />}</li>)}</ol>
          <AxButton square aria-label="Star this board" aria-pressed={star} onClick={() => setStar(!star)}><svg viewBox="0 0 24 24" width="15" height="15" fill={star ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l2.500 5.200 5.500.8-4 4 1 5.700-5-2.700-5 2.700 1-5.700-4-4 5.500-.8z" /></svg></AxButton></nav>
        <div className="ax-task-board__tools">
          <label><Icon name="search" size={14} /><input type="search" placeholder="Search tasks" aria-label="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <DropdownMenu aria-label="Filter by label" align="end" empty="No labels yet" items={[...labels.map((l) => ({ label: l.label, icon: <i className="ax-task-board__swatch" style={{ background: toneColor(l.color, l.id) }} />, type: "checkbox" as const, checked: picked.includes(l.id), keepOpen: true, onSelect: () => setPicked(picked.includes(l.id) ? picked.filter((p) => p !== l.id) : [...picked, l.id]) })), ...(picked.length ? [{ label: "Clear filter", divider: true, onSelect: () => setPicked([]) }] : [])]}
            trigger={({ triggerProps }) => <button type="button" className="ax-btn" data-tone="secondary" data-on={picked.length > 0 || undefined} {...triggerProps}>Labels{picked.length > 0 && <span className="ax-num">{picked.length}</span>}<Icon name="chevron" size={13} /></button>} />
          <AxButton square aria-label="Compact view" aria-pressed={compact} onClick={() => setCompact(!compact)}><Icon name="list" size={15} /></AxButton>
        </div>
      </header>
      {!columns.length ? <p className="ax-task-board__none">No columns yet</p> : (
        <div className="ax-task-board__scroll" inert={!!detail}>
          {columns.map((col, c) => {
            const list = visible(col.id), all = tasks.filter((t) => t.status === col.id).length, limit = limits[col.id] ?? PAGE;
            return (
              <section key={col.id} className="ax-task-board__column" aria-label={`${col.label}, ${all} task${all === 1 ? "" : "s"}`} style={{ "--c": c } as CSSProperties} data-over={(drag && drop?.status === col.id) || undefined}
                onDragOver={(e) => over(e, col.id)} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null); }} onDrop={(e) => { e.preventDefault(); if (held.current) move(held.current, col.id, landing(e)); hold(null); }}>
                <div className="ax-task-board__top"><StatusIcon status={col} at={c} of={columns.length} /><h3 className="ax-cut" title={col.label}>{col.label}</h3><span className="ax-num ax-muted">{all > 999 ? "999+" : all}</span>
                  <AxButton square data-plus={col.id} aria-label={`New task in ${col.label}`} onClick={() => setAdding(col.id)}><Icon name="plus" size={15} /></AxButton></div>
                <div className="ax-task-board__cards">
                  {adding === col.id && <NewTask onAdd={(title) => add(col.id, title)} onCancel={(back) => { if (back) goal.current = plusOf(col.id); setAdding(null); }} />}
                  <ul>{list.slice(0, limit).map((task, i) => (
                    <li key={task.key} data-drop={(drag && drop?.status === col.id && drop.before === task.key) || undefined} style={{ "--i": Math.min(i, 8) } as CSSProperties}>
                      <Card task={task} labels={labels} people={people} compact={compact} dragging={drag === task.key} onOpen={() => setOpen(task.key)} onDrag={(on) => hold(on ? task.key : null)} />
                    </li>
                  ))}</ul>
                  {drag && drop?.status === col.id && !drop.before && <i className="ax-task-board__line" />}
                  {list.length > limit && <AxButton onClick={() => setLimits({ ...limits, [col.id]: limit + PAGE })}>Show {Math.min(PAGE, list.length - limit)} more</AxButton>}
                  {!list.length && adding !== col.id && !(drag && drop?.status === col.id) && <p className="ax-task-board__empty">{all ? "No task matches" : "No tasks"}</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {detail && <Panel key={detail.key} task={detail} statuses={columns} labels={labels} people={people} onEdit={(change) => edit(detail.key, change)} onDelete={() => remove(detail.key)} onClose={() => { goal.current = cardOf(detail.key); setOpen(null); }} />}
      <Live>{note}</Live>
    </section>
  );
}

/** A ring that fills up from the first column to the last */
function StatusIcon({ status, at, of }: { status: TaskBoardStatus; at: number; of: number }) {
  if (status.icon) return <span className="ax-task-board__icon" aria-hidden="true">{status.icon}</span>;
  const share = of > 1 ? at / (of - 1) : 0;
  return <svg className="ax-task-board__icon" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" style={{ color: status.color ? toneColor(status.color) : share === 0 ? "var(--x-faint)" : share === 1 ? "var(--x-green)" : "var(--x-blue)" }}><circle cx="7" cy="7" r="5.700" fill="none" stroke="currentColor" strokeWidth="1.500" /><circle cx="7" cy="7" r="1.750" fill="none" stroke="currentColor" strokeWidth="3.500" pathLength={100} strokeDasharray={`${share * 100} 100`} opacity={share ? 1 : 0} transform="rotate(-90 7 7)" /></svg>;
}

const Bars = ({ level }: { level: number }) => (level === 4
  ? <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" style={{ color: "var(--x-red)" }}><rect x="1" y="1" width="12" height="12" rx="3.500" fill="currentColor" /><path d="M7 4v3.500M7 9.900v.01" stroke="var(--x-surface)" strokeWidth="1.600" strokeLinecap="round" /></svg>
  : <svg viewBox="0 0 14 14" width="14" height="14" fill="currentColor" aria-hidden="true">{[0, 1, 2].map((i) => <rect key={i} x={1.500 + i * 4} y={level ? 8 - i * 3 : 6.250} width="3" height={level ? 4.500 + i * 3 : 1.500} rx="1" opacity={level > i ? 0.9 : 0.25} />)}</svg>);

function Card({ task, labels, people, compact, dragging, onOpen, onDrag }: { task: TaskBoardTask; labels: TaskBoardLabel[]; people: TaskBoardPerson[]; compact: boolean; dragging: boolean; onOpen: () => void; onDrag: (on: boolean) => void }) {
  const due = dueOf(task.dueIn), who = people.find((p) => p.id === task.assignee), level = task.priority ?? 0;
  const tags = (task.labels ?? []).map((id) => labels.find((l) => l.id === id)).filter((l) => !!l);
  const priority = <span className="ax-task-board__priority" title={`Priority: ${PRIORITIES[level]}`}><Bars level={level} /><span className="ax-sr">Priority {PRIORITIES[level]}</span></span>;
  const person = who && <Avatar name={who.name} src={who.avatar} size={20} title={who.name} />;
  return (
    <button type="button" className="ax-card ax-task-board__card" data-card={task.key} data-dragging={dragging || undefined} aria-haspopup="dialog" draggable onClick={onOpen}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", task.key); onDrag(true); }} onDragEnd={() => onDrag(false)}>
      {compact ? <span className="ax-task-board__row">{priority}<span className="ax-task-board__title ax-cut" title={task.title}>{task.title}</span>{due && due.tone !== "gray" && <Tag tone={due.tone}>{due.text}</Tag>}{person}</span> : <>
        <span className="ax-task-board__row"><span className="ax-cut ax-num ax-muted" title={task.key}>{task.key}</span>{person}</span>
        <span className="ax-task-board__title ax-cut" title={task.title}>{task.title}</span>
        <span className="ax-task-board__detail">{task.detail}</span>
        <span className="ax-task-board__row ax-task-board__tags">{tags.slice(0, 3).map((l) => <span key={l.id} className="ax-task-board__tag" title={l.label}><i className="ax-task-board__swatch" style={{ background: toneColor(l.color, l.id) }} /><span className="ax-cut">{l.label}</span></span>)}{tags.length > 3 && <span className="ax-num ax-muted" title={tags.slice(3).map((l) => l.label).join(", ")}>+{tags.length - 3}</span>}</span>
        <span className="ax-task-board__row ax-task-board__facts ax-num">{priority}
          {task.estimate !== undefined && <span title="Estimate">{task.estimate} pt</span>}
          {!!task.subtasks?.total && <span title="Subtasks"><Icon name="check" size={12} />{task.subtasks.done}/{task.subtasks.total}</span>}
          {task.pullRequest !== undefined && <span title="Pull request"><Icon name="swap" size={12} />#{task.pullRequest}</span>}
          {due && <Tag tone={due.tone}><span className="ax-sr">Due </span>{due.text}</Tag>}</span>
      </>}
    </button>
  );
}

function NewTask({ onAdd, onCancel }: { onAdd: (title: string) => void; onCancel: (back: boolean) => void }) {
  const [title, setTitle] = useState("");
  return <form className="ax-card ax-task-board__new" onSubmit={(e) => { e.preventDefault(); if (title.trim()) onAdd(title.trim()); }}><input autoFocus aria-label="Title of the new task" placeholder="What needs doing?" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => !title.trim() && onCancel(false)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(true); } }} /><AxButton tone="primary" type="submit" disabled={!title.trim()}>Add</AxButton></form>;
}

function Panel({ task, statuses, labels, people, onEdit, onDelete, onClose }: { task: TaskBoardTask; statuses: TaskBoardStatus[]; labels: TaskBoardLabel[]; people: TaskBoardPerson[]; onEdit: (change: Partial<TaskBoardTask>) => void; onDelete: () => void; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useId();
  const [title, setTitle] = useState(task.title);
  const [detail, setDetail] = useState(task.detail ?? "");
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); return onClose(); }
    if (e.key !== "Tab") return;
    const stops = [...root.current!.querySelectorAll<HTMLElement>("button, input, textarea")].filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled);
    const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
    if (document.activeElement === edge || (e.shiftKey && document.activeElement === root.current)) { e.preventDefault(); (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus(); }
  };
  const due = dueOf(task.dueIn), tags = task.labels ?? [];
  const facts = [["Due", due && <Tag tone={due.tone}>{due.text}</Tag>], ["Estimate", task.estimate !== undefined && `${task.estimate} points`], ["Subtasks", task.subtasks?.total && `${task.subtasks.done} of ${task.subtasks.total} done`], ["Pull request", task.pullRequest !== undefined && `#${task.pullRequest}`], ["Created", task.created]] as [string, ReactNode][];
  return (
    <div className="ax-task-board__shade" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={root} className="ax-task-board__panel" role="dialog" aria-modal="true" aria-labelledby={heading} tabIndex={-1} onKeyDown={key}>
        <div className="ax-task-board__row"><span id={heading} className="ax-cut ax-num ax-muted">{task.key}<span className="ax-sr">, {task.title}</span></span><AxButton square aria-label={`Delete ${task.key}`} onClick={onDelete}><Icon name="trash" size={15} /></AxButton><AxButton square aria-label="Close" onClick={onClose}><Icon name="close" size={15} /></AxButton></div>
        <input className="ax-task-board__name" aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => { if (!title.trim()) setTitle(task.title); else if (title.trim() !== task.title) onEdit({ title: title.trim() }); }} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        <textarea aria-label="Detail" placeholder="Add more detail" rows={3} value={detail} onChange={(e) => setDetail(e.target.value)} onBlur={() => detail !== (task.detail ?? "") && onEdit({ detail })} />
        <Radios label="Status" value={task.status} options={statuses.map((s, i) => ({ id: s.id, label: s.label, icon: <StatusIcon status={s} at={i} of={statuses.length} /> }))} onPick={(status) => onEdit({ status })} />
        <Radios label="Priority" value={String(task.priority ?? 0)} options={PRIORITIES.map((p, i) => ({ id: String(i), label: p, icon: <Bars level={i} /> }))} onPick={(p) => onEdit({ priority: Number(p) as TaskBoardTask["priority"] })} />
        {labels.length > 0 && <div role="group" aria-label="Labels"><h4>Labels</h4><div className="ax-task-board__choices">{labels.map((l) => { const on = tags.includes(l.id); return <button key={l.id} type="button" aria-pressed={on} onClick={() => onEdit({ labels: on ? tags.filter((t) => t !== l.id) : [...tags, l.id] })}><i className="ax-task-board__swatch" style={{ background: toneColor(l.color, l.id) }} />{l.label}</button>; })}</div></div>}
        {people.length > 0 && <div role="group" aria-label="Assignee"><h4>Assignee</h4><div className="ax-task-board__choices">{people.map((p) => <button key={p.id} type="button" aria-pressed={task.assignee === p.id} onClick={() => onEdit({ assignee: task.assignee === p.id ? undefined : p.id })}><Avatar name={p.name} src={p.avatar} size={20} aria-hidden="true" />{p.name}</button>)}</div></div>}
        <dl>{facts.map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd className="ax-num">{v}</dd></div>)}</dl>
      </div>
    </div>
  );
}

function Radios({ label, value, options, onPick }: { label: string; value: string; options: { id: string; label: string; icon: ReactNode }[]; onPick: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const known = options.some((o) => o.id === value);
  return (
    <div><h4>{label}</h4>
      <div ref={root} className="ax-task-board__choices" role="radiogroup" aria-label={label} onKeyDown={roveKeys(root, "both", (i) => onPick(options[i].id))}>
        {options.map((o, i) => <button key={o.id} type="button" role="radio" data-rove="" aria-checked={o.id === value} tabIndex={o.id === value || (!known && !i) ? 0 : -1} onClick={() => o.id !== value && onPick(o.id)}>{o.icon}{o.label}</button>)}
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-task-board { container-type: inline-size; position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 420px; overflow: hidden; }
.ax-task-board header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 2px 2px 12px; }
.ax-task-board nav { display: flex; align-items: center; gap: 2px; min-width: 0; }
.ax-task-board ol { display: flex; min-width: 0; }
.ax-task-board ol li { display: flex; align-items: center; min-width: 0; color: var(--x-muted); }
.ax-task-board ol svg { flex: none; margin: 0 4px; color: var(--x-faint); }
.ax-task-board ol [aria-current] { font-weight: 600; color: var(--x-ink); }
.ax-task-board .ax-btn[aria-pressed="true"] { color: var(--x-ink); background: color-mix(in srgb, var(--x-ink) 8%, transparent); }
.ax-task-board nav .ax-btn[aria-pressed="true"] { color: var(--x-amber); background: none; }
.ax-task-board__tools { display: flex; align-items: center; gap: 6px; min-width: 0; }
.ax-task-board__tools label { display: flex; align-items: center; gap: 7px; width: 180px; min-width: 0; height: 28px; padding: 0 9px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-ink) 5%, transparent); color: var(--x-muted); }
.ax-task-board__tools label:focus-within { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-task-board__tools label svg { flex: none; }
.ax-task-board__tools input { width: 100%; color: var(--x-ink); }
.ax-task-board__swatch { display: inline-block; flex: none; width: 8px; height: 8px; border-radius: 3px; }
.ax-task-board__none { padding: 48px; text-align: center; color: var(--x-muted); }
.ax-task-board__scroll { flex: 1; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(248px, 1fr); gap: 10px; min-height: 0; padding-bottom: 4px; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; overflow: auto hidden; }
.ax-task-board__column { display: flex; flex-direction: column; min-height: 0; padding: 8px; border-radius: var(--x-rl); background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); transition: background-color .15s; animation: ax-in .36s var(--x-ease) calc(var(--c) * 50ms) both; }
.ax-task-board__column[data-over] { background: color-mix(in srgb, var(--x-ink) 8%, transparent); }
.ax-task-board__top { display: flex; align-items: center; gap: 7px; height: 28px; margin-bottom: 6px; padding-inline-start: 4px; }
.ax-task-board__icon { flex: none; display: grid; }
.ax-task-board h3 { font-size: 13px; font-weight: 600; }
.ax-task-board__top .ax-btn { margin-inline-start: auto; }
@media (hover: hover) { .ax-task-board__top .ax-btn { opacity: 0; } .ax-task-board__column:hover .ax-task-board__top .ax-btn, .ax-task-board__top .ax-btn:focus-visible { opacity: 1; } }
.ax-task-board__cards { flex: 1; min-height: 40px; margin: 0 -3px -3px; padding: 1px 3px 3px; overflow: hidden auto; scrollbar-width: none; }
.ax-task-board__cards ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; }
.ax-task-board__cards li { position: relative; animation: ax-in .32s var(--x-ease) calc(var(--c) * 50ms + var(--i) * 25ms) both; }
.ax-task-board__cards li[data-drop]::before, .ax-task-board__line { content: ""; position: absolute; inset: -5px 2px auto; height: 2px; border-radius: 1px; background: var(--x-blue); }
.ax-task-board__line { position: static; display: block; margin: 3px 2px; }
.ax-task-board__cards > .ax-btn { width: 100%; margin-top: 6px; }
.ax-task-board__empty { padding: 18px 4px; text-align: center; font-size: 12px; color: var(--x-faint); }
.ax-task-board__card { display: flex; flex-direction: column; gap: 5px; width: 100%; height: 150px; padding: 9px 11px; border-radius: 9px; cursor: grab; transition: box-shadow .15s, opacity .15s; }
.ax-task-board__card:hover { box-shadow: 0 0 0 .5px var(--x-border2), 0 3px 8px -4px rgba(0,0,0,.18); }
.ax-task-board__card[data-dragging] { opacity: .4; }
.ax-task-board__row { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 20px; font-size: 12px; }
.ax-task-board__row > .ax-muted:first-child { flex: 1; }
.ax-task-board__title { flex: none; font-weight: 500; font-size: 13px; }
.ax-task-board__detail { flex: none; height: 34px; font-size: 12px; line-height: 17px; color: var(--x-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.ax-task-board__tag { display: inline-flex; align-items: center; gap: 5px; min-width: 0; color: var(--x-muted); }
.ax-task-board__facts { color: var(--x-muted); }
.ax-task-board__facts > span { display: inline-flex; align-items: center; gap: 3px; flex: none; }
.ax-task-board__facts > .ax-tag { margin-inline-start: auto; }
.ax-task-board__priority { display: inline-grid; flex: none; color: var(--x-muted); }
.ax-task-board[data-compact] .ax-task-board__card { height: 36px; padding: 0 10px; justify-content: center; }
.ax-task-board[data-compact] .ax-task-board__card .ax-task-board__title { flex: 1; }
.ax-task-board[data-compact] .ax-task-board__cards ul { gap: 5px; }
.ax-task-board__new { display: flex; align-items: center; gap: 6px; margin-bottom: 7px; padding: 5px 5px 5px 11px; border-radius: 9px; }
.ax-task-board__new input { flex: 1; }
.ax-task-board__shade { position: absolute; inset: 0; z-index: 20; animation: ax-task-board-fade .2s; }
.ax-task-board__panel { position: absolute; inset-block: 2px; inset-inline-end: 2px; width: min(340px, calc(100% - 4px)); padding: 12px 16px 16px; overflow: auto; scrollbar-width: none; border-radius: var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-pop); outline: 0; animation: ax-task-board-slide .32s var(--x-ease); }
.ax-task-board__panel:dir(rtl) { animation-name: ax-in; }
.ax-task-board__panel > .ax-task-board__row { gap: 2px; }
.ax-task-board__name { width: 100%; margin-top: 4px; font-size: 16px; line-height: 24px; font-weight: 600; }
.ax-task-board__panel textarea { width: 100%; margin-top: 4px; color: var(--x-muted); resize: none; field-sizing: content; min-height: 60px; }
.ax-task-board__panel :is(.ax-task-board__name, textarea) { margin-inline: -6px; width: calc(100% + 12px); padding: 2px 6px; border-radius: var(--x-r); }
.ax-task-board__panel :is(.ax-task-board__name, textarea):is(:hover, :focus) { background: var(--x-subtle); }
.ax-task-board h4 { margin: 14px 0 6px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-task-board__choices { display: flex; flex-wrap: wrap; gap: 5px; }
.ax-task-board__choices button { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px; border-radius: var(--x-r); font-size: 12px; font-weight: 500; color: var(--x-muted); box-shadow: inset 0 0 0 1px var(--x-border); transition: background-color .15s, color .15s; }
.ax-task-board__choices button:hover { color: var(--x-ink); }
.ax-task-board__choices button:is([aria-checked="true"], [aria-pressed="true"]) { color: var(--x-ink); background: color-mix(in srgb, var(--x-ink) 8%, transparent); box-shadow: inset 0 0 0 1px var(--x-border2); }
.ax-task-board dl { margin-top: 16px; padding-top: 8px; border-top: 1px solid var(--x-border); }
.ax-task-board dl div { display: flex; justify-content: space-between; align-items: center; min-height: 28px; }
.ax-task-board dt { color: var(--x-muted); }
@container (max-width: 560px) { .ax-task-board__tools { width: 100%; } .ax-task-board__tools label { flex: 1; width: auto; } }
@media (pointer: coarse) { .ax-task-board__tools label, .ax-task-board__choices button { height: 38px; } .ax-task-board__top .ax-btn { opacity: 1; } }
@keyframes ax-task-board-slide { from { transform: translateX(24px); opacity: 0; } }
@keyframes ax-task-board-fade { from { opacity: 0; } }
`;
