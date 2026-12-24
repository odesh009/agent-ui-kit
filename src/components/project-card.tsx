"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import { Avatar } from "./avatar";
import { AxButton, Fold, Icon, Live, Styles, cx, moveIndex, useControllable, useOutside } from "../lib/core";

export type ProjectTone = "red" | "amber" | "green" | "blue" | "violet" | "gray";
export type ProjectTask = { id: string; label: string; done?: boolean; /** A member's name */ assignee?: string };
export type ProjectOption = { id: string; label: string; tone?: ProjectTone; icon?: ReactNode };
export type ProjectMember = { name: string; avatar?: string };
export type ProjectCardProps = {
  title: string;
  tasks: ProjectTask[];
  /** With it the card shows exactly what you pass; without it the ticks live inside the card */
  onTasksChange?: (tasks: ProjectTask[]) => void;
  status?: string;
  statuses?: ProjectOption[];
  onStatusChange?: (id: string) => void;
  due?: string;
  members?: ProjectMember[];
  action?: { label: string; onClick: () => void };
  hint?: ReactNode;
  trigger?: "hover" | "click";
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
};

export const defaultStatuses: ProjectOption[] = [
  { id: "todo", label: "To do", tone: "gray" }, { id: "progress", label: "In progress", tone: "blue" }, { id: "review", label: "In review", tone: "amber" }, { id: "done", label: "Done", tone: "green" },
];

export function ProjectCard({ title, tasks: given, onTasksChange, status: statusProp, statuses = defaultStatuses, onStatusChange, due, members = [], action, hint, trigger = "hover", open: openProp, defaultOpen = false, onOpenChange, className }: ProjectCardProps) {
  const [ownDone, setOwnDone] = useState<Record<string, boolean>>({});
  const tasks = onTasksChange ? given : given.map((t) => ({ ...t, done: ownDone[t.id] ?? t.done }));
  const [picked, setPicked] = useState<string>();
  const statusId = picked ?? statusProp ?? statuses[0]?.id;
  const lastProp = useRef(statusProp);
  if (lastProp.current !== statusProp) { lastProp.current = statusProp; if (picked !== undefined) setPicked(undefined); }
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const [choosing, setChoosing] = useState(false);
  const [task, setTask] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const [kept, setKept] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLButtonElement>(null);
  const id = useId();
  const who = person ?? kept;
  const done = tasks.filter((t) => t.done).length;
  const left = tasks.length - done;
  const status = statuses.find((s) => s.id === statusId) ?? statuses[0];
  const member = (name?: string) => members.find((m) => m.name === name);
  const dim = (t: ProjectTask) => (who !== null && t.assignee !== who) || undefined;
  const lit = tasks.find((t) => t.id === task);
  const line: ReactNode = lit ? `${lit.label}${lit.assignee ? ` · ${lit.assignee}` : ""}` : who ? `${who} · ${tasks.filter((t) => t.assignee === who && !t.done).length} left` : (hint ?? (left ? `${left} left` : "All done"));
  const change = (next: boolean) => { if (next === open) return; setOpen(next); if (!next) { setChoosing(false); setTask(null); setPerson(null); } };
  useOutside(open && openProp === undefined, root, () => change(false));

  const tick = (t: ProjectTask) => { if (onTasksChange) onTasksChange(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x))); else setOwnDone((o) => ({ ...o, [t.id]: !t.done })); };
  const gap = tasks.length > 1 ? 5 : 0;
  const size = 100 / Math.max(1, tasks.length);

  return (
    <div ref={root} className={cx("ax ax-card ax-pc", className)} data-open={open || undefined}
      onPointerEnter={(e) => trigger === "hover" && e.pointerType === "mouse" && change(true)}
      onPointerLeave={(e) => trigger === "hover" && e.pointerType === "mouse" && !root.current?.contains(document.activeElement) && change(false)}
      onKeyDown={(e) => { if (e.key !== "Escape" || !open) return; e.stopPropagation(); if (choosing) setChoosing(false); else { change(false); head.current?.focus(); } }}>
      <Styles id="pc" css={css} />
      <div className="ax-pc__head">
        <button ref={head} type="button" className="ax-pc__toggle" aria-expanded={open} aria-controls={id} aria-label={`${title}, ${done} of ${tasks.length} done${status ? `, ${status.label}` : ""}${due ? `, due ${due}` : ""}`}
          onClick={(e) => { if (trigger === "hover" && open && e.detail && window.matchMedia?.("(hover: hover)").matches) return; change(!open); }} />
        <span className="ax-pc__ring" aria-hidden="true">
          <svg viewBox="0 0 36 36">{tasks.map((t, i) => <circle key={t.id} cx="18" cy="18" r="15" pathLength={100} strokeDasharray={`${Math.max(1, size - gap)} 100`} strokeDashoffset={-(i * size + gap / 2)} data-done={t.done || undefined} data-lit={task === t.id || undefined} data-dim={dim(t)} />)}</svg>
          <b key={done} className="ax-num">{done}</b>
        </span>
        <span className="ax-pc__title"><b className="ax-cut" title={title}>{title}</b><span className="ax-cut">{status && <i data-tone={status.tone ?? "gray"} />}{status?.label}{due && <> · <span className="ax-pc__due">Due </span>{due}</>}</span></span>
        <span className="ax-pc__people">{members.map((m) => <button type="button" key={m.name} tabIndex={open ? 0 : -1} aria-pressed={kept === m.name} aria-label={`Only ${m.name}'s subtasks`} data-dim={(who && who !== m.name) || undefined} onPointerEnter={() => setPerson(m.name)} onPointerLeave={() => setPerson(null)} onFocus={() => setPerson(m.name)} onBlur={() => setPerson(null)} onClick={() => { setKept(kept === m.name ? null : m.name); change(true); }}><Avatar name={m.name} src={m.avatar} size={24} aria-hidden="true" /></button>)}</span>
      </div>
      <Fold open={open} id={id}>
        <div className="ax-pc__body">
          {status && <button type="button" className="ax-pc__status" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>{status.icon ?? <i data-tone={status.tone ?? "gray"} />}{status.label}<Icon name="chevron" size={14} /></button>}
          <Fold open={choosing}>
            <div role="radiogroup" aria-label="Status" className="ax-pc__options" onKeyDown={(e) => { const items = [...e.currentTarget.querySelectorAll<HTMLElement>("button")]; const n = moveIndex(e.key, items.indexOf(document.activeElement as HTMLElement), items.length, true); if (n !== null) { e.preventDefault(); items[n].focus(); } }}>
              {statuses.map((s) => <button type="button" role="radio" key={s.id} aria-checked={s.id === status?.id} tabIndex={s.id === status?.id ? 0 : -1} onClick={() => { setPicked(s.id); setChoosing(false); onStatusChange?.(s.id); }}>{s.icon ?? <i data-tone={s.tone ?? "gray"} />}{s.label}{s.id === status?.id && <Icon name="check" size={14} />}</button>)}
            </div>
          </Fold>
          <ul>{tasks.map((t) => (
            <li key={t.id}><button type="button" role="checkbox" aria-checked={!!t.done} data-dim={dim(t)} onClick={() => tick(t)} onPointerEnter={() => setTask(t.id)} onPointerLeave={() => setTask(null)} onFocus={() => setTask(t.id)} onBlur={() => setTask(null)}>
              <span className="ax-pc__box"><Icon name="check" size={11} strokeWidth={3} /></span><span className="ax-cut">{t.label}</span>{t.assignee && <span className="ax-pc__who"><Avatar name={t.assignee} src={member(t.assignee)?.avatar} size={20} /></span>}</button></li>
          ))}</ul>
          <div className="ax-pc__foot"><span className="ax-cut ax-in" key={typeof line === "string" ? line : "hint"} aria-live="polite">{line}</span>{action && <AxButton tone="primary" onClick={action.onClick}>{action.label}</AxButton>}</div>
        </div>
      </Fold>
      <Live>{open ? `${done} of ${tasks.length} done` : ""}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-pc { position: relative; container-type: inline-size; width: 100%; max-width: 320px; transition: box-shadow .2s; } .ax-pc[data-open] { box-shadow: var(--x-pop); }
.ax-pc__head { position: relative; display: flex; align-items: center; gap: 11px; padding: 11px 12px; }
.ax-pc__toggle { position: absolute; inset: 0; border-radius: var(--x-rl); }
.ax-pc__ring { position: relative; display: grid; place-items: center; width: 34px; height: 34px; flex: none; pointer-events: none; }
.ax-pc__ring svg { position: absolute; inset: 0; transform: rotate(-90deg); fill: none; overflow: visible; }
.ax-pc__ring circle { stroke: var(--x-border2); stroke-width: 3; transition: stroke .25s, stroke-width .2s, opacity .2s; } .ax-pc__ring circle[data-done] { stroke: var(--x-ink); } .ax-pc__ring circle[data-lit] { stroke-width: 5; } .ax-pc [data-dim] { opacity: .28; }
.ax-pc__ring b { font-size: 12px; font-weight: 600; animation: ax-pop .25s var(--x-ease); }
.ax-pc__title { flex: 1; min-width: 0; display: grid; pointer-events: none; line-height: 18px; } .ax-pc__title b { font-weight: 600; } .ax-pc__title > span { font-size: 12px; color: var(--x-muted); }
.ax-pc i[data-tone] { display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: var(--x-faint); }
.ax-pc i[data-tone="red"] { background: var(--x-red); } .ax-pc i[data-tone="amber"] { background: var(--x-amber); } .ax-pc i[data-tone="green"] { background: var(--x-green); } .ax-pc i[data-tone="blue"] { background: var(--x-blue); } .ax-pc i[data-tone="violet"] { background: var(--x-purple); }
.ax-pc__people { position: relative; display: flex; } .ax-pc__people button { margin-left: -6px; border-radius: 50%; box-shadow: 0 0 0 2px var(--x-surface); transition: opacity .2s, transform .2s; } .ax-pc__people button:is(:hover, [aria-pressed="true"]) { transform: translateY(-2px); }
.ax-pc__people button > * { display: flex; }
.ax-pc__body { padding: 0 8px 8px; } .ax-pc__status { display: inline-flex; align-items: center; height: 26px; padding: 0 8px; margin: 2px 0 4px; border-radius: var(--x-r); font-size: 12px; font-weight: 500; background: var(--x-subtle); } .ax-pc__status svg { margin-left: 4px; color: var(--x-faint); }
.ax-pc__options { display: grid; padding: 2px 0 6px; } .ax-pc__options button, .ax-pc li button { display: flex; align-items: center; width: 100%; height: 30px; padding: 0 8px; border-radius: var(--x-r); } .ax-pc__options button:hover, .ax-pc li button:hover { background: var(--x-subtle); } .ax-pc__options svg { margin-left: auto; }
.ax-pc ul { border-top: 1px solid var(--x-border); padding-top: 4px; } .ax-pc li button { gap: 9px; transition: opacity .2s, background-color .15s; } .ax-pc li button[aria-checked="true"] > .ax-cut { color: var(--x-faint); text-decoration: line-through; }
.ax-pc__box { display: grid; place-items: center; width: 16px; height: 16px; flex: none; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--x-border2); transition: .2s; } .ax-pc__box svg { opacity: 0; transform: scale(.5); transition: .2s var(--x-ease); }
[aria-checked="true"] > .ax-pc__box { background: var(--x-primary); color: var(--x-on-primary); box-shadow: none; } [aria-checked="true"] > .ax-pc__box svg { opacity: 1; transform: none; }
.ax-pc__who { display: flex; margin-left: auto; opacity: 0; transition: opacity .15s; } .ax-pc li button:is(:hover, :focus-visible) .ax-pc__who { opacity: 1; }
.ax-pc__foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; margin: 6px 0 0 8px; font-size: 12px; color: var(--x-muted); }
@container (max-width: 290px) { .ax-pc__due { display: none; } .ax-pc__people button { margin-left: -10px; } }
@media (pointer: coarse) { .ax-pc li button, .ax-pc__options button { height: 42px; } .ax-pc__who { opacity: 1; } }
`;
