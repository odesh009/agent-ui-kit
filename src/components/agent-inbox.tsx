"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { AgentStyles, PixelMark, Tag, formatDuration, useNow } from "../lib/agent";
import { AxButton, Fold, Icon, Live, Styles, cx, useControllable, useReducedMotion, useWidth } from "../lib/core";
import { SegmentedControl } from "./segmented-control";

export type AgentTaskStatus = "running" | "waiting" | "done" | "failed";
export type AgentTask = {
  id: string;
  title: string;
  /** One or two sentences, cut after two lines */
  description?: string;
  agent: string;
  status: AgentTaskStatus;
  /** Epoch ms, for a clock that ticks */
  startedAt?: number;
  /** How long it took, in ms, for finished tasks */
  elapsed?: number;
  /** Tool calls so far */
  tools?: number;
  /** Sources read so far */
  sources?: number;
  /** The last steps, oldest first */
  steps?: { label: string; time?: string }[];
};
export type AgentInboxView = "board" | "list";
export type AgentInboxProps = {
  tasks: AgentTask[];
  /** Without it the task turns running inside the board */
  onApprove?: (task: AgentTask) => void;
  /** Without it the task turns failed */
  onReject?: (task: AgentTask) => void;
  /** Without it the task runs again and its clock starts over */
  onRetry?: (task: AgentTask) => void;
  /** Shows an Open button on running and done tasks */
  onOpen?: (task: AgentTask) => void;
  title?: string;
  view?: AgentInboxView;
  defaultView?: AgentInboxView;
  onViewChange?: (view: AgentInboxView) => void;
  className?: string;
};

const STATUS = { waiting: { label: "Needs you", tone: "amber" }, failed: { label: "Failed", tone: "red" }, running: { label: "Running", tone: "blue" }, done: { label: "Done", tone: "green" } };
const COLUMNS = [{ id: "needs", label: "Needs you", of: ["waiting", "failed"] }, { id: "running", label: "Running", of: ["running"] }, { id: "done", label: "Done", of: ["done"] }];
const column = (s: AgentTaskStatus) => (s === "waiting" || s === "failed" ? "needs" : s === "running" ? "running" : "done");

export function AgentInbox({ tasks, onApprove, onReject, onRetry, onOpen, title = "Agent inbox", view: viewProp, defaultView = "board", onViewChange, className }: AgentInboxProps) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null);
  const roomy = useWidth(root, 720) >= 600, reduced = useReducedMotion();
  const [picked, setView] = useControllable<AgentInboxView>(viewProp, defaultView, onViewChange), view = roomy ? picked : "list";
  const [open, setOpen] = useState<string | null>(null);
  // What was decided here, until the task itself says something new
  const [own, setOwn] = useState<Record<string, { from: AgentTaskStatus; change: Partial<AgentTask> }>>({});
  const list = tasks.map((t) => (own[t.id] && own[t.id].from === t.status ? { ...t, ...own[t.id].change } : t));
  const now = useNow(list.some((t) => (t.status === "running" || t.status === "waiting") && t.startedAt !== undefined));
  const act = (t: AgentTask, handler: ((t: AgentTask) => void) | undefined, change: Partial<AgentTask>) => {
    const given = tasks.find((x) => x.id === t.id)!;
    if (handler) handler(given); else setOwn((o) => ({ ...o, [t.id]: { from: given.status, change } }));
  };

  // A card shows its new state in place first, then glides over to its new column
  const key = list.map((t) => `${t.id}:${t.status}`).join("|");
  const [placed, setPlaced] = useState<Record<string, string>>(() => Object.fromEntries(list.map((t) => [t.id, column(t.status)])));
  useEffect(() => {
    const next = Object.fromEntries(list.map((t) => [t.id, column(t.status)]));
    const timer = setTimeout(() => setPlaced((p) => (JSON.stringify(p) === JSON.stringify(next) ? p : next)), reduced ? 0 : 450);
    return () => clearTimeout(timer);
  }, [key, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  const spots = useRef(new Map<string, DOMRect>()), refocus = useRef<string | null>(null);
  const arrangement = `${view}|${list.map((t) => `${t.id}:${placed[t.id]}`).join()}`, shown = useRef(arrangement);
  useLayoutEffect(() => {
    const cards = root.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [], next = new Map<string, DOMRect>();
    cards.forEach((el) => {
      const box = el.getBoundingClientRect(), was = spots.current.get(el.dataset.card!);
      next.set(el.dataset.card!, box);
      if (shown.current !== arrangement && was && !reduced && el.animate && (was.x !== box.x || was.y !== box.y)) el.animate([{ transform: `translate(${was.x - box.x}px, ${was.y - box.y}px)`, zIndex: 2 }, { transform: "none", zIndex: 2 }], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
    });
    // Moving to another column makes a new element, so the focus has to be put back
    if (shown.current !== arrangement && refocus.current && !root.current?.contains(document.activeElement)) root.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(refocus.current)}"] > button`)?.focus({ preventScroll: true });
    spots.current = next; shown.current = arrangement;
  });

  const needs = list.filter((t) => column(t.status) === "needs").length, running = list.filter((t) => t.status === "running").length;
  const card = (t: AgentTask, i: number) => {
    const s = STATUS[t.status] ?? STATUS.done, is = open === t.id, ticking = t.status === "running" || t.status === "waiting";
    const time = t.elapsed !== undefined && !ticking ? t.elapsed : t.startedAt !== undefined ? Math.max(0, now - t.startedAt) : t.elapsed;
    const keys = (e: KeyboardEvent) => { if (e.key === "Escape" && is) { e.stopPropagation(); setOpen(null); (e.currentTarget.querySelector("button") as HTMLElement).focus(); } };
    const actions = t.status === "waiting" ? <><AxButton tone="primary" onClick={() => act(t, onApprove, { status: "running" })}>Approve</AxButton><AxButton tone="secondary" onClick={() => act(t, onReject, { status: "failed" })}>Reject</AxButton></>
      : t.status === "failed" ? <AxButton tone="secondary" onClick={() => act(t, onRetry, { status: "running", startedAt: Date.now(), elapsed: undefined })}><Icon name="refresh" size={13} />Retry</AxButton>
      : onOpen && <AxButton tone="secondary" onClick={() => onOpen(t)}>Open<Icon name="external" size={13} /></AxButton>;
    return (
      <li key={`${t.id}-${i}`} data-card={t.id} data-open={is || undefined} className="ax-agent-inbox__card" onKeyDown={keys} onFocus={() => { refocus.current = t.id; }} onBlur={(e) => { if (e.relatedTarget) refocus.current = null; }}>
        <button type="button" aria-expanded={is} aria-controls={`${uid}-${t.id}`} onClick={() => setOpen(is ? null : t.id)}>
          <span className="ax-agent-inbox__title"><b className="ax-cut" title={t.title}>{t.title}</b><span key={t.status} className="ax-in"><Tag tone={s.tone}>{t.status === "running" && <i className="ax-agent-inbox__ring" />}{s.label}</Tag></span></span>
          {t.description && <span className="ax-agent-inbox__desc">{t.description}</span>}
          <span className="ax-agent-inbox__meta ax-num"><PixelMark id={t.agent} size={13} active={t.status === "running"} /><span className="ax-cut">{t.agent}</span>{t.tools !== undefined && <span>{t.tools} {t.tools === 1 ? "tool" : "tools"}</span>}{t.sources !== undefined && <span className="ax-cut ax-agent-inbox__sources">{t.sources} {t.sources === 1 ? "source" : "sources"}</span>}{time !== undefined && <time suppressHydrationWarning>{formatDuration(time)}</time>}</span>
        </button>
        <Fold open={is} id={`${uid}-${t.id}`}>
          <div className="ax-agent-inbox__more">
            {t.steps?.length ? <ol aria-label="Last steps">{t.steps.map((x, n) => <li key={n}><span>{x.label}</span>{x.time && <span className="ax-num">{x.time}</span>}</li>)}</ol> : <p className="ax-muted">No steps recorded</p>}
            {actions && <div className="ax-agent-inbox__acts">{actions}</div>}
          </div>
        </Fold>
      </li>
    );
  };

  return (
    <div ref={root} className={cx("ax ax-agent-inbox", className)}>
      <Styles id="agent-inbox" css={css} /><AgentStyles />
      <div className="ax-agent-inbox__bar"><span className="ax-cut"><span className="ax-muted">Agents / </span><b>{title}</b></span>
        {roomy && <SegmentedControl size="sm" variant="tray" aria-label="Layout" value={picked} onChange={setView} options={[{ value: "board", label: "Board" }, { value: "list", label: "List" }]} />}</div>
      <div className="ax-agent-inbox__columns" data-view={view}>
        {COLUMNS.map((c) => {
          const cards = list.filter((t) => (placed[t.id] ?? column(t.status)) === c.id);
          if (view === "list" && !cards.length) return null;
          return <section key={c.id} aria-label={c.label}><h3>{c.label}<span className="ax-num">{cards.length}</span></h3><ul>{cards.map(card)}</ul>{!cards.length && <p className="ax-agent-inbox__none">{c.id === "needs" ? "Nothing waits for you" : c.id === "running" ? "Nothing is running" : "Nothing finished yet"}</p>}</section>;
        })}
        {!list.length && view === "list" && <p className="ax-agent-inbox__none">No tasks yet</p>}
      </div>
      <Live>{`${needs} ${needs === 1 ? "task needs" : "tasks need"} you, ${running} running`}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-inbox { width: 100%; }
.ax-agent-inbox__bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 32px; margin-bottom: 10px; }
.ax-agent-inbox__bar b { font-weight: 600; }
.ax-agent-inbox__columns { display: grid; gap: 14px; }
.ax-agent-inbox__columns[data-view="board"] { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; align-items: start; }
.ax-agent-inbox__columns[data-view="board"] section { padding: 8px; border-radius: var(--x-rl); background: var(--x-subtle); }
.ax-agent-inbox h3 { display: flex; gap: 6px; padding: 0 4px; margin-bottom: 7px; font-size: 12px; line-height: 20px; font-weight: 550; }
.ax-agent-inbox h3 span { font-weight: 400; color: var(--x-muted); }
.ax-agent-inbox section > ul { display: grid; gap: 6px; }
.ax-agent-inbox__none { padding: 14px 4px !important; font-size: 12px; color: var(--x-muted); text-align: center; }
.ax-agent-inbox__card { position: relative; border-radius: calc(var(--x-rl) - 3px); background: var(--x-surface); box-shadow: var(--x-shadow); min-width: 0; transition: box-shadow .2s; }
.ax-agent-inbox__card:is(:hover, [data-open]) { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-agent-inbox__card > button { display: grid; gap: 5px; width: 100%; padding: 10px 12px; border-radius: inherit; }
.ax-agent-inbox__title { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ax-agent-inbox__title b { flex: 1; font-weight: 550; }
.ax-agent-inbox__desc { font-size: 12px; line-height: 17px; color: var(--x-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ax-agent-inbox__meta { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-inbox__meta > svg { margin-right: -2px; }
.ax-agent-inbox__meta > .ax-cut { flex-shrink: 1; min-width: 28px; }
.ax-agent-inbox__meta > .ax-agent-inbox__sources { flex-shrink: 8; min-width: 0; }
.ax-agent-inbox__meta time { margin-left: auto; }
.ax-agent-inbox__ring { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, currentColor 30%, transparent); border-top-color: currentColor; animation: ax-spin .9s linear infinite; }
.ax-agent-inbox__more { padding: 0 12px 12px; font-size: 12px; }
.ax-agent-inbox__more li { position: relative; display: flex; justify-content: space-between; gap: 10px; padding: 3px 0 3px 16px; line-height: 17px; }
.ax-agent-inbox__more li > :last-child:not(:first-child) { color: var(--x-faint); white-space: nowrap; }
.ax-agent-inbox__more li::before { content: ""; position: absolute; left: 2px; top: 8px; width: 7px; height: 7px; border-radius: 50%; background: var(--x-border2); }
.ax-agent-inbox__more li:last-child::before { background: var(--x-blue); }
.ax-agent-inbox__more li:not(:last-child)::after { content: ""; position: absolute; left: 5px; top: 17px; bottom: -6px; width: 1px; background: var(--x-border2); }
.ax-agent-inbox__acts { display: flex; gap: 6px; margin-top: 10px; }
@media (pointer: coarse) { .ax-agent-inbox__card > button { padding: 13px 12px; } }
`;
