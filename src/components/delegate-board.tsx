"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Live, Styles, cx, prefersReduced, useControllable, useLatest } from "../lib/core";
import { AgentStyles, PixelMark, formatMoney } from "../lib/agent";
import { Switch } from "./switch";
import { Tooltip } from "./tooltip";

export type DelegateAgent = {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
  /** Minutes left on the task it runs now */
  current?: number;
  /** Cost per minute of work */
  rate?: number;
};
export type DelegateTask = {
  id: string;
  title: string;
  /** Minutes */
  estimate: number;
  tools?: ReactNode[];
  /** Missing: unassigned */
  agentId?: string | null;
};
export type DelegateMode = "auto" | "manual";
export type DelegateBoardProps = {
  agents: DelegateAgent[];
  /** In each queue the first task is the running one */
  tasks: DelegateTask[];
  formatCost?: (amount: number) => string;
  /** null: back to unassigned. Without it the board moves tasks itself */
  onAssign?: (taskId: string, agentId: string | null) => void;
  /** Auto hands every unassigned task to the least busy agent, about one a second */
  mode?: DelegateMode;
  defaultMode?: DelegateMode;
  onModeChange?: (mode: DelegateMode) => void;
  /** A proposed hand-off: the agent previews its new time, the task is marked */
  suggestion?: { taskId: string; agentId: string } | null;
  /** The clock for the "busy until" times */
  now?: number;
  title?: string;
  className?: string;
};

const minutes = (n: number) => (n < 60 ? `${Math.round(n)}m` : `${Math.floor(n / 60)}h ${String(Math.round(n % 60)).padStart(2, "0")}m`);
const est = (task: DelegateTask) => (Number.isFinite(task.estimate) ? Math.max(0, task.estimate) : 0);
const SHOWN = 3;

export function DelegateBoard({ agents, tasks, formatCost = (n) => formatMoney(n), onAssign, mode: controlled, defaultMode = "manual", onModeChange, suggestion, now, title = "Delegate", className }: DelegateBoardProps) {
  const [mode, setMode] = useControllable<DelegateMode>(controlled, defaultMode, onModeChange);
  const [own, setOwn] = useState(new Map<string, string | null>());
  const [clock, setClock] = useState(now);
  const [held, setHeld] = useState<{ id: string; over: string | null; drag?: boolean } | null>(null);
  const [said, setSaid] = useState("");
  const root = useRef<HTMLElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const rects = useRef(new Map<string, DOMRect>());
  const from = useRef({ x: 0, y: 0, dx: 0, dy: 0, w: 0 });
  const moved = useRef(false);
  const uid = useId();
  // The time is only known in the browser
  useEffect(() => {
    if (now !== undefined) return setClock(now);
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [now]);

  const known = new Set(agents.map((a) => a.id));
  const place = (t: DelegateTask) => { const id = onAssign ? t.agentId : own.has(t.id) ? own.get(t.id) : t.agentId; return id && known.has(id) ? id : null; };
  const pile = tasks.filter((t) => !place(t));
  // Handed over here means queued last, whatever the order of the array
  const order = [...own.keys()];
  const queue = (id: string) => tasks.filter((t) => place(t) === id).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  // `current` stands for the task that ran at the start; everything handed over later adds up
  const [running] = useState(() => Object.fromEntries(agents.map((a) => [a.id, queue(a.id)[0]?.id])));
  const load = (a: DelegateAgent, without?: string) => queue(a.id).reduce((sum, t) => sum + (t.id === without || (a.current !== undefined && t.id === running[a.id]) ? 0 : est(t)), a.current ?? 0);
  const until = (min: number) => (min <= 0 ? "Free now" : clock === undefined ? `Busy ${minutes(min)}` : `Busy until ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(clock + min * 60_000)}`);
  const free = () => agents.reduce<DelegateAgent | undefined>((best, a) => (!best || load(a) < load(best) ? a : best), undefined);

  const assign = (taskId: string, agentId: string | null) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || place(task) === agentId) return;
    if (!onAssign) setOwn((old) => { const next = new Map(old); next.delete(taskId); return next.set(taskId, agentId); });
    onAssign?.(taskId, agentId);
    setSaid(`${task.title} → ${agents.find((a) => a.id === agentId)?.name ?? "Unassigned"}`);
  };
  const next = useLatest(() => { const agent = free(); if (pile[0] && agent && !held) assign(pile[0].id, agent.id); });
  useEffect(() => {
    if (mode !== "auto" || !pile.length) return;
    const timer = setInterval(() => next.current(), 1000);
    return () => clearInterval(timer);
  }, [mode, pile.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every card glides from where it was
  const spots = tasks.map((t) => `${t.id}:${place(t)}`).join();
  useLayoutEffect(() => {
    const seen = new Map<string, DOMRect>();
    root.current?.querySelectorAll<HTMLElement>("[data-task]").forEach((el) => {
      const id = el.dataset.task!, was = rects.current.get(id), is = el.getBoundingClientRect();
      seen.set(id, is);
      if (!was || prefersReduced() || (Math.abs(was.left - is.left) < 1 && Math.abs(was.top - is.top) < 1)) return;
      el.animate([{ transform: `translate(${was.left - is.left}px, ${was.top - is.top}px) scale(${Math.min(1.6, was.width / (is.width || 1))})`, transformOrigin: "0 0", zIndex: 3 }, { transform: "none", transformOrigin: "0 0", zIndex: 3 }], { duration: 380, easing: "cubic-bezier(.22,1,.36,1)" });
    });
    rects.current = seen;
  }, [spots]);
  const remember = () => root.current?.querySelectorAll<HTMLElement>("[data-task]").forEach((el) => rects.current.set(el.dataset.task!, el.getBoundingClientRect()));

  const down = (event: PointerEvent<HTMLElement>, id: string) => {
    if (event.button) return;
    const r = event.currentTarget.getBoundingClientRect();
    from.current = { x: event.clientX, y: event.clientY, dx: event.clientX - r.left, dy: event.clientY - r.top, w: Math.max(r.width, 160) };
    moved.current = false;
    const target = (e: globalThis.PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-drop]");
    const inside = (el?: HTMLElement | null) => (el && root.current?.contains(el) ? el.dataset.drop! : null);
    const float = (e: globalThis.PointerEvent) => { if (ghost.current) ghost.current.style.transform = `translate(${e.clientX - Math.min(from.current.dx, 150)}px, ${e.clientY - from.current.dy}px) rotate(2deg)`; };
    const move = (e: globalThis.PointerEvent) => {
      if (!moved.current && Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) < 5) return;
      e.preventDefault();
      moved.current = true;
      const over = inside(target(e));
      setHeld((old) => (old?.id === id && old.over === over && old.drag ? old : { id, over, drag: true }));
      requestAnimationFrame(() => float(e));
    };
    const end = (e: globalThis.PointerEvent) => {
      off();
      if (!moved.current) return;
      const over = e.type === "pointerup" ? inside(target(e)) : null;
      remember();
      if (ghost.current) rects.current.set(id, ghost.current.getBoundingClientRect());
      setHeld(null);
      if (over !== null) latest.current(id, over || null);
      setTimeout(() => (moved.current = false));
    };
    const escape = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") { off(); setHeld(null); } };
    const off = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); window.removeEventListener("keydown", escape); stop.current = undefined; };
    window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end); window.addEventListener("keydown", escape);
    stop.current = off;
  };
  const latest = useLatest(assign);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const refocus = (id: string) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-task="${CSS.escape(id)}"]`)?.focus());
  const keys = (event: KeyboardEvent, task: DelegateTask) => {
    const picked = held?.id === task.id, n = +event.key, stops = [...agents.map((a) => a.id), ""];
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (n >= 1 && n <= Math.min(9, agents.length)) { event.preventDefault(); remember(); setHeld(null); assign(task.id, agents[n - 1].id); return refocus(task.id); }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!picked) { const over = agents.find((a) => a.id !== place(task))?.id ?? ""; setHeld({ id: task.id, over }); return setSaid(`Picked up ${task.title}. ${agents.find((a) => a.id === over)?.name ?? ""}`); }
      remember(); setHeld(null); assign(task.id, held.over || null); return refocus(task.id);
    }
    if (!picked) return;
    if (event.key === "Escape") { event.stopPropagation(); setHeld(null); setSaid(`${task.title} put back`); }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const over = stops[(stops.indexOf(held.over ?? "") + (event.key === "ArrowDown" ? 1 : -1) + stops.length) % stops.length];
      setHeld({ id: task.id, over });
      setSaid(agents.find((a) => a.id === over)?.name ?? "Unassigned");
    }
  };
  const handle = (task: DelegateTask) => ({
    "data-task": task.id, "data-held": held?.id === task.id || undefined, "aria-describedby": `${uid}how`, "aria-pressed": held?.id === task.id,
    onPointerDown: (e: PointerEvent<HTMLElement>) => down(e, task.id), onKeyDown: (e: KeyboardEvent) => keys(e, task), onBlur: () => { if (held?.id === task.id && !held.drag) setHeld(null); },
  });
  const active = held ? tasks.find((t) => t.id === held.id) : tasks.find((t) => t.id === suggestion?.taskId && !place(t));
  const over = held ? held.over : active ? suggestion!.agentId : null;
  const face = (task: DelegateTask) => <>{task.title}</>;

  return (
    <section ref={root} className={cx("ax ax-card ax-delegate-board", className)} aria-label={title} data-dragging={held?.drag || undefined}>
      <Styles id="delegate-board" css={css} /><AgentStyles />
      <Live>{said}</Live>
      <span id={`${uid}how`} hidden>Enter picks it up, the up and down arrows choose an agent, Enter hands it over. Number keys hand it over at once.</span>
      <header className="ax-delegate-board__bar"><h3>{title}</h3><Switch size="sm" label="Auto" checked={mode === "auto"} onChange={(e) => setMode(e.target.checked ? "auto" : "manual")} /></header>
      <div className="ax-delegate-board__grid">
        <section className="ax-delegate-board__pile" data-drop="" data-over={(!!active && over === "" && !!place(active)) || undefined} aria-labelledby={`${uid}u`}>
          <h4 id={`${uid}u`}>Unassigned <span className="ax-num">{pile.length}</span></h4>
          <ul>{pile.map((t) => (
            <li key={t.id}><button type="button" className="ax-delegate-board__task" data-suggested={(!held && active?.id === t.id) || undefined} {...handle(t)}>
              <span>{t.title}</span><span className="ax-delegate-board__meta"><span className="ax-num">{minutes(est(t))}</span>{!!t.tools?.length && <span className="ax-delegate-board__tools">{t.tools.map((tool, i) => <span key={i}>{tool}</span>)}</span>}{!held && active?.id === t.id && <em>Suggested: {agents.find((a) => a.id === over)?.name}</em>}</span>
            </button></li>
          ))}</ul>
          {!pile.length && <p className="ax-delegate-board__empty">Everything is handed out</p>}
        </section>
        <section className="ax-delegate-board__agents" aria-labelledby={`${uid}a`}>
          <h4 id={`${uid}a`}>Agents</h4>
          {!agents.length && <p className="ax-delegate-board__empty">No agents yet</p>}
          {agents.map((a, i) => {
            const list = queue(a.id), lit = !!active && over === a.id && place(active) !== a.id, busy = load(a), cost = a.rate !== undefined ? list.reduce((n, t) => n + est(t), 0) * a.rate : 0;
            return (
              <div key={a.id} className="ax-delegate-board__agent" data-drop={a.id} data-over={lit || undefined}>
                <div className="ax-delegate-board__who">
                  <span className="ax-delegate-board__avatar">{a.avatar ?? <PixelMark id={a.id} size={20} active={busy > 0} />}</span>
                  <span className="ax-cut"><b>{a.name}</b>{(a.model || a.rate !== undefined) && <span className="ax-muted"> {[a.model, a.rate !== undefined && `${formatCost(a.rate)}/min`].filter(Boolean).join(" · ")}</span>}</span>
                  {i < 9 && <kbd className="ax-kbd" aria-hidden="true">{i + 1}</kbd>}
                  <span className="ax-delegate-board__until ax-num" key={lit ? "new" : "now"}>{lit ? <>{until(busy + est(active))}{a.rate !== undefined && ` · +${formatCost(est(active) * a.rate)}`}</> : until(busy)}</span>
                </div>
                <ul className="ax-delegate-board__queue" aria-label={`Queue of ${a.name}`}>
                  {list.slice(0, SHOWN).map((t, k) => <li key={t.id}><button type="button" className="ax-delegate-board__chip" data-running={!k || undefined} title={t.title} {...handle(t)}>{!k && <i aria-hidden="true" />}<span className="ax-cut">{face(t)}</span>{!k && <span className="ax-sr">, running</span>}</button></li>)}
                  {list.length > SHOWN && <li><Tooltip content={<>{list.slice(SHOWN).map((t) => <span key={t.id} style={{ display: "block" }}>{t.title}</span>)}</>}><button type="button" className="ax-delegate-board__more ax-num">+{list.length - SHOWN}</button></Tooltip></li>}
                  {!list.length && <li className="ax-delegate-board__none">Nothing queued</li>}
                  {cost > 0 && <li className="ax-delegate-board__cost ax-num">{formatCost(cost)}</li>}
                </ul>
              </div>
            );
          })}
        </section>
      </div>
      {held?.drag && active && <div ref={ghost} className="ax-delegate-board__task ax-delegate-board__ghost" aria-hidden="true" style={{ width: Math.min(260, from.current.w), transform: `translate(${from.current.x - Math.min(from.current.dx, 150)}px, ${from.current.y - from.current.dy}px)` }}><span>{active.title}</span><span className="ax-delegate-board__meta ax-num">{minutes(est(active))}</span></div>}
    </section>
  );
}

const css = /* css */ `
.ax-delegate-board { width: 100%; max-width: 720px; container-type: inline-size; }
.ax-delegate-board[data-dragging] { user-select: none; cursor: grabbing; }
.ax-delegate-board__bar { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--x-border); }
.ax-delegate-board__bar h3 { font-size: 13px; font-weight: 600; }
.ax-delegate-board__grid h4 { font-size: 12px; font-weight: 500; color: var(--x-muted); margin-bottom: 8px; } .ax-delegate-board__grid h4 span { color: var(--x-faint); }
.ax-delegate-board__pile { padding: 12px 14px; transition: background-color .2s; } .ax-delegate-board__pile ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.ax-delegate-board__pile[data-over] { background: var(--x-subtle); }
.ax-delegate-board__task { display: grid; gap: 2px; width: 100%; padding: 8px 10px; border-radius: 8px; background: var(--x-surface); box-shadow: var(--x-shadow); cursor: grab; touch-action: none; transition: box-shadow .2s, opacity .2s; position: relative; }
.ax-delegate-board__task > :first-child { font-weight: 500; line-height: 18px; overflow-wrap: anywhere; }
.ax-delegate-board__task:hover { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-delegate-board__task[data-suggested] { box-shadow: 0 0 0 1px var(--x-blue); } .ax-delegate-board__meta em { font-style: normal; color: var(--x-blue); }
.ax-delegate-board__meta { display: flex; align-items: center; flex-wrap: wrap; gap: 0 8px; font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-delegate-board__tools { display: flex; gap: 3px; } .ax-delegate-board__tools > span { width: 14px; height: 14px; } .ax-delegate-board__tools > span > * { width: 100%; height: 100%; display: block; }
.ax-delegate-board__task[data-held], .ax-delegate-board__chip[data-held] { box-shadow: 0 0 0 1.5px var(--x-blue); } [data-dragging] :is(.ax-delegate-board__task, .ax-delegate-board__chip)[data-held] { opacity: .35; }
.ax-delegate-board__ghost { position: fixed; z-index: 60; left: 0; top: 0; pointer-events: none; background: var(--x-overlay); box-shadow: var(--x-pop); opacity: 1; cursor: grabbing; }
.ax-delegate-board__empty { font-size: 12px; color: var(--x-muted); padding: 14px 0; }
.ax-delegate-board__agents { padding: 12px 8px; border-top: 1px solid var(--x-border); min-width: 0; } .ax-delegate-board__agents h4 { padding: 0 6px; }
.ax-delegate-board__agent { padding: 8px; border-radius: 8px; transition: background-color .2s, box-shadow .2s; }
.ax-delegate-board__agent[data-over] { background: color-mix(in srgb, var(--x-blue) 8%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--x-blue) 45%, transparent); }
.ax-delegate-board__who { display: flex; align-items: center; gap: 8px; } .ax-delegate-board__who b { font-weight: 500; }
.ax-delegate-board__avatar { display: grid; width: 20px; height: 20px; flex: none; border-radius: 6px; overflow: hidden; } .ax-delegate-board__avatar > * { width: 100%; height: 100%; }
.ax-delegate-board__until { margin-left: auto; font-size: 12px; color: var(--x-muted); white-space: nowrap; animation: ax-delegate-board-in .25s var(--x-ease); } [data-over] .ax-delegate-board__until { color: var(--x-blue); }
@keyframes ax-delegate-board-in { from { opacity: 0; transform: translateY(3px); } }
.ax-delegate-board__queue { display: flex; align-items: center; gap: 5px; margin-top: 6px; padding-left: 28px; font-size: 12px; min-width: 0; min-height: 24px; }
.ax-delegate-board__queue li { min-width: 0; } .ax-delegate-board__queue li:has(.ax-delegate-board__more) { flex: none; } .ax-delegate-board__none, .ax-delegate-board__cost { color: var(--x-faint); flex: none; } .ax-delegate-board__cost { margin-left: auto; color: var(--x-muted); }
.ax-delegate-board__chip, .ax-delegate-board__more { position: relative; display: flex; align-items: center; gap: 5px; max-width: 120px; height: 24px; padding: 0 8px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-delegate-board__chip { width: 100%; cursor: grab; touch-action: none; } .ax-delegate-board__chip:not([data-running]) { color: var(--x-muted); }
.ax-delegate-board__chip i { width: 6px; height: 6px; border-radius: 50%; background: var(--x-green); flex: none; }
@container (min-width: 560px) { .ax-delegate-board__grid { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.4fr); } .ax-delegate-board__agents { border-top: 0; border-left: 1px solid var(--x-border); } }
@container (max-width: 419.9px) { .ax-delegate-board__who .ax-muted { display: none; } .ax-delegate-board__queue { padding-left: 0; } }
@media (pointer: coarse) { .ax-delegate-board__chip, .ax-delegate-board__more { height: 32px; } }
`;
