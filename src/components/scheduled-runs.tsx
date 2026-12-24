"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AgentStyles } from "../lib/agent";
import { AxButton, Live, Mark, Styles, cx, prefersReduced, useLatest } from "../lib/core";
import { Popover } from "./popover";
import { SegmentedControl } from "./segmented-control";

export type ScheduledSlot = { day: number; session: number };
export type ScheduledTask = {
  id: string;
  title: string;
  /** What it takes out of one session's limit; over the limit it is split */
  usage: number;
  agent?: string;
  /** What it does, in the details */
  detail?: string;
  logo?: ReactNode;
  /** Booked into this session; the rest wait in the stack */
  at?: ScheduledSlot;
};
export type ScheduledPart = ScheduledSlot & { task: ScheduledTask; usage: number; part: number; parts: number };
export type ScheduledPlanOptions = { days: number; sessions: number; now?: ScheduledSlot; limit?: number; minPiece?: number };
export type ScheduledRunsProps = {
  tasks: ScheduledTask[];
  /** Column heads */
  days?: (string | { name: string; date?: string })[];
  /** Row heads: when each session starts */
  sessions?: string[];
  /** The session running now; earlier ones take no new tasks */
  now?: ScheduledSlot;
  /** What one session can take */
  limit?: number;
  /** A split task never leaves a smaller piece than this */
  minPiece?: number;
  /** The agents in the head; every task's agent by default */
  agents?: { name: string; logo?: ReactNode }[];
  defaultMode?: "auto" | "manual";
  /** In Auto: sorts the stack in on its own, after 800 ms or this many */
  autoRun?: boolean | number;
  /** Clears the week and sorts in again, over and over */
  loop?: boolean;
  title?: string;
  /** A quiet note next to the title */
  note?: string;
  /** Every piece in the week once the stack is sorted in */
  onScheduled?: (parts: ScheduledPart[]) => void;
  /** A task was dragged from the stack into a session */
  onPlace?: (task: ScheduledTask, parts: ScheduledPart[]) => void;
  /** A card was dragged to another session */
  onMove?: (part: ScheduledPart, to: ScheduledSlot) => void;
  className?: string;
};

const PLACES = 2;
type Week = { cells: number; sessions: number; first: number; limit: number; min: number };
type Piece = { cell: number; usage: number };
type Placed = Record<string, { by: "booked" | "auto" | "hand"; pieces: Piece[] }>;
const size = (t: ScheduledTask) => (Number.isFinite(t.usage) ? Math.max(1, t.usage) : NaN);

const load = (placed: Placed, week: Week) => {
  const cells = Array.from({ length: week.cells }, () => ({ left: week.limit, count: 0 }));
  for (const p of Object.values(placed)) for (const { cell, usage } of p.pieces) if (cells[cell]) { cells[cell].left -= usage; cells[cell].count++; }
  return cells;
};
/** Fills the sessions in this order, never with a piece smaller than the minimum; null when it doesn't fit */
function pour(usage: number, order: number[], cells: ReturnType<typeof load>, week: Week): Piece[] | null {
  const min = Math.min(week.min, usage), pieces: Piece[] = [];
  let rest = usage;
  for (const cell of order) {
    const { left, count } = cells[cell];
    if (count >= PLACES || left < Math.min(min, rest)) continue;
    let take = Math.min(left, rest);
    if (rest - take > 0 && rest - take < min) take = rest - min;
    if (take < Math.min(min, rest)) continue;
    pieces.push({ cell, usage: take });
    rest -= take;
    if (rest <= 1e-6) return pieces;
  }
  return null;
}
const from = (cell: number, week: Week) => [...Array.from({ length: week.cells - cell }, (_, i) => cell + i), ...Array.from({ length: Math.max(0, cell - week.first) }, (_, i) => week.first + i)];
/** Where Auto puts a task: whole when it fits one session, split when it is bigger than any */
function sortIn(task: ScheduledTask, placed: Placed, week: Week): Piece[] | null {
  const usage = size(task), cells = load(placed, week);
  if (Number.isNaN(usage) || week.first >= week.cells) return null;
  if (usage > week.limit) return pour(usage, from(week.first, week), cells, week);
  const cell = cells.findIndex((c, i) => i >= week.first && c.count < PLACES && c.left >= usage);
  return cell < 0 ? null : [{ cell, usage }];
}
const makeWeek = ({ days, sessions, now, limit = 100, minPiece = 15 }: ScheduledPlanOptions): Week => ({ cells: days * sessions, sessions, first: Math.max(0, (now?.day ?? 0) * sessions + (now?.session ?? 0)), limit: limit > 0 ? limit : 100, min: Math.max(1, minPiece) });
function book(tasks: ScheduledTask[], week: Week): Placed {
  const placed: Placed = {};
  for (const t of tasks) {
    const cell = t.at ? t.at.day * week.sessions + t.at.session : -1, usage = size(t);
    if (!t.at || placed[t.id] || t.at.session < 0 || t.at.session >= week.sessions || cell < 0 || cell >= week.cells || Number.isNaN(usage)) continue;
    const pieces = usage <= week.limit ? [{ cell, usage }] : pour(usage, Array.from({ length: week.cells - cell }, (_, i) => cell + i), load(placed, week), week);
    if (pieces) placed[t.id] = { by: "booked", pieces };
  }
  return placed;
}
function toParts(tasks: ScheduledTask[], placed: Placed, sessions: number): ScheduledPart[] {
  return tasks.flatMap((task, i) => (tasks.findIndex((t) => t.id === task.id) !== i ? [] : [...(placed[task.id]?.pieces ?? [])].sort((a, b) => a.cell - b.cell).map((p, n, all) => ({ task, day: Math.floor(p.cell / sessions), session: p.cell % sessions, usage: p.usage, part: n + 1, parts: all.length }))));
}
/** The plan the component shows, for your server */
export function planWeek(tasks: ScheduledTask[], options: ScheduledPlanOptions): ScheduledPart[] {
  const week = makeWeek(options), placed = book(tasks, week);
  for (const t of tasks) if (!t.at && !placed[t.id]) { const pieces = sortIn(t, placed, week); if (pieces) placed[t.id] = { by: "auto", pieces }; }
  return toParts(tasks, placed, week.sessions);
}

const DAYS = ["Mon", "Tue", "Wed"], SESSIONS = ["07:00", "12:00", "17:00"];
/** `cell` is null for a card from the stack */
type Held = { id: string; cell: number | null; aim: number | null; ghost?: { x: number; y: number; w: number } };

export function ScheduledRuns({ tasks, days = DAYS, sessions = SESSIONS, now, limit = 100, minPiece = 15, agents, defaultMode = "auto", autoRun = false, loop = false, title = "This week", note, onScheduled, onPlace, onMove, className }: ScheduledRunsProps) {
  const week = useMemo(() => makeWeek({ days: days.length, sessions: sessions.length, now, limit, minPiece }), [days.length, sessions.length, now?.day, now?.session, limit, minPiece]); // eslint-disable-line react-hooks/exhaustive-deps
  const [own, setOwn] = useState<Placed>({});
  const [mode, setMode] = useState(defaultMode);
  const [sorting, setSorting] = useState(false);
  const [held, setHeld] = useState<Held | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [agent, setAgent] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [over, setOver] = useState(false);
  const [touched, setTouched] = useState(false);
  const root = useRef<HTMLElement>(null);
  const flight = useRef<{ id: string; from: DOMRect } | null>(null);
  const focus = useRef<string | null>(null);

  const placed = useMemo(() => {
    const all = book(tasks, week);
    for (const t of tasks) if (own[t.id]) all[t.id] = own[t.id];
    return all;
  }, [tasks, own, week]);
  const cells = load(placed, week);
  const parts = toParts(tasks, placed, week.sessions);
  const outside = (t: ScheduledTask) => !!t.at && !placed[t.id] && !Number.isNaN(size(t));
  const stack = tasks.filter((t, i) => !placed[t.id] && !outside(t) && tasks.findIndex((o) => o.id === t.id) === i);
  const next = stack.find((t) => sortIn(t, placed, week));
  const blocked = (t: ScheduledTask) => (Number.isNaN(size(t)) ? "No usage given" : !sortIn(t, placed, week) ? "No room this week" : null);
  const day = (i: number) => { const d = days[i]; return typeof d === "string" ? { name: d, date: undefined } : d; };
  const slot = (cell: number) => ({ day: Math.floor(cell / week.sessions), session: cell % week.sessions });
  const place = (cell: number) => `${day(slot(cell).day)?.name} ${sessions[slot(cell).session]}`;
  const card = (key: string) => root.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(key)}"]`);
  const scheduled = useLatest(onScheduled);

  /* Auto: one card after another flies from the stack into the week */
  const fly = useCallback((t: ScheduledTask) => {
    const pieces = sortIn(t, placed, week);
    if (!pieces) return;
    const el = card(t.id);
    if (el) flight.current = { id: `${t.id}@${pieces[0].cell}`, from: el.getBoundingClientRect() };
    setOwn((o) => ({ ...o, [t.id]: { by: "auto", pieces } }));
  }, [placed, week]);
  useEffect(() => {
    if (mode !== "auto" || sorting || !autoRun || !next || held || (loop && touched)) return;
    const timer = setTimeout(() => setSorting(true), typeof autoRun === "number" ? autoRun : 800);
    return () => clearTimeout(timer);
  }, [mode, sorting, autoRun, next, held, loop, touched]);
  useEffect(() => {
    if (!sorting || held) return;
    if (!next) {
      const timer = setTimeout(() => { setSorting(false); scheduled.current?.(toParts(tasks, placed, week.sessions)); setSaid("Every task that fits is scheduled"); }, 300);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => fly(next), prefersReduced() ? 0 : 460);
    return () => clearTimeout(timer);
  }, [sorting, held, next, fly, placed, tasks, week, scheduled]);
  useEffect(() => {
    if (!loop || touched || over || sorting || next || mode !== "auto" || !Object.values(own).some((p) => p.by === "auto")) return;
    const timer = setTimeout(() => { setOwn({}); if (!autoRun) setSorting(true); }, 3400);
    return () => clearTimeout(timer);
  }, [loop, touched, over, sorting, next, mode, own, autoRun]);
  useLayoutEffect(() => {
    const f = flight.current;
    flight.current = null;
    if (f && !prefersReduced()) {
      const el = card(f.id), to = el?.getBoundingClientRect();
      if (el && to?.width) el.animate([{ transform: `translate(${f.from.left - to.left}px, ${f.from.top - to.top}px) scale(${f.from.width / to.width}, ${f.from.height / to.height})`, transformOrigin: "0 0", zIndex: 5 }, { transform: "none", transformOrigin: "0 0", zIndex: 5 }], { duration: 440, easing: "cubic-bezier(.22,1,.36,1)" });
    }
    if (focus.current) { card(focus.current)?.focus(); focus.current = null; }
  });

  const switchTo = (to: "auto" | "manual") => {
    setMode(to); setTouched(true);
    if (to === "auto") return setSorting(true);
    setSorting(false);
    setOwn((o) => Object.fromEntries(Object.entries(o).filter(([, p]) => p.by !== "auto")));
  };

  /* Moving by pointer and keyboard shares one path */
  const without = (h: Held): Placed => (h.cell === null ? placed : { ...placed, [h.id]: { ...placed[h.id], pieces: placed[h.id].pieces.filter((p) => p.cell !== h.cell) } });
  const why = (h: Held, cell: number) => {
    if (cell === h.cell) return null;
    if (cell < week.first) return "already over";
    const c = load(without(h), week)[cell], mate = placed[h.id]?.pieces.some((p) => p.cell === cell && cell !== h.cell);
    if (c.count >= PLACES && !mate) return "no free place";
    const t = tasks.find((o) => o.id === h.id)!, own = h.cell === null ? size(t) : placed[h.id].pieces.find((p) => p.cell === h.cell)!.usage;
    return c.left < Math.min(week.min, own) ? "full" : null;
  };
  const drop = (h: Held) => {
    const cell = h.aim, t = tasks.find((o) => o.id === h.id);
    setHeld(null);
    if (!t || cell === null || cell === h.cell || why(h, cell)) return false;
    const base = without(h), old = h.cell === null ? null : parts.find((p) => p.task.id === h.id && p.day * week.sessions + p.session === h.cell)!;
    const rest = base[h.id]?.pieces ?? [], room = load(base, week);
    // Pieces of one task merge within a session, so its own card there doesn't take a place
    rest.forEach((p) => room[p.cell].count--);
    const poured = pour(old?.usage ?? size(t), from(cell, week), room, week);
    if (!poured) { setSaid(`No room for ${t.title} from ${place(cell)} on`); return false; }
    const merged = [...rest.map((p) => ({ ...p }))];
    for (const p of poured) { const same = merged.find((m) => m.cell === p.cell); if (same) same.usage += p.usage; else merged.push(p); }
    const after: Placed = { ...placed, [h.id]: { by: "hand", pieces: merged } };
    setOwn((o) => ({ ...o, [h.id]: after[h.id] }));
    focus.current = `${h.id}@${cell}`;
    setSaid(`${t.title} moved to ${place(cell)}`);
    if (old) onMove?.(old, slot(cell)); else onPlace?.(t, toParts([t], after, week.sessions));
    return true;
  };
  const latest = useLatest({ drop, held });
  const grab = (e: PointerEvent<HTMLElement>, id: string, cell: number | null) => {
    if (e.button !== 0 || (cell !== null && cell < week.first)) return;
    const el = e.currentTarget, r = el.getBoundingClientRect(), [x, y] = [e.clientX, e.clientY];
    let moving = false;
    const move = (ev: globalThis.PointerEvent) => {
      if (!moving && Math.hypot(ev.clientX - x, ev.clientY - y) < 4) return;
      if (!moving) { moving = true; setTouched(true); setOpen(null); if (sorting) { setSorting(false); setMode("manual"); } }
      const under = document.elementsFromPoint?.(ev.clientX, ev.clientY).map((o) => o.closest<HTMLElement>("[data-cell]")).find((o) => o && root.current?.contains(o));
      setHeld({ id, cell, aim: under ? +under.dataset.cell! : null, ghost: { x: r.left + ev.clientX - x, y: r.top + ev.clientY - y, w: r.width } });
    };
    const end = (ev: Event) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); window.removeEventListener("keydown", key, true);
      if (!moving) return;
      // The click that follows a drag is not a click on the card
      const stop = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
      window.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", stop, true));
      if (ev.type === "pointerup" && latest.current.held) latest.current.drop(latest.current.held); else setHeld(null);
    };
    const key = (ev: globalThis.KeyboardEvent) => { if (ev.key === "Escape" && moving) { ev.preventDefault(); ev.stopPropagation(); end(ev); } };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end); window.addEventListener("keydown", key, true);
  };
  const keys = (e: KeyboardEvent, t: ScheduledTask, cell: number | null) => {
    const act = (run: () => void) => { e.preventDefault(); e.stopPropagation(); run(); };
    const aim = (to: number) => { const h = { ...held!, aim: to }, no = why(h, to); setHeld(h); setSaid(`${place(to)}: ${no ?? `${Math.round(load(without(h), week)[to].left)} of ${week.limit} free`}`); };
    if (!held) {
      if (e.key !== " ") return;
      if (cell !== null && cell < week.first) return act(() => setSaid("This session is over, its cards can't move"));
      if (Number.isNaN(size(t))) return act(() => setSaid("No usage given, so it can't be scheduled"));
      return act(() => { setTouched(true); setOpen(null); if (sorting) { setSorting(false); setMode("manual"); } const at = Math.min(cell ?? week.first, week.cells - 1); setHeld({ id: t.id, cell, aim: at }); setSaid(`Picked up ${t.title}. Aimed at ${place(at)}. Arrows aim, Space drops, Escape puts it back`); });
    }
    const at = held.aim ?? week.first;
    if (e.key === " " || e.key === "Enter") act(() => { const no = held.aim !== null && why(held, held.aim); if (no) setSaid(`Can't drop on ${place(held.aim!)}: ${no}`); else if (!drop(held)) setSaid(`${t.title} stays where it was`); });
    else if (e.key === "Escape") act(() => { setHeld(null); setSaid(`${t.title} put back`); });
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") act(() => { const to = at + (e.key === "ArrowLeft" ? -1 : 1) * week.sessions; if (to >= 0 && to < week.cells) aim(to); });
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") act(() => { const to = at + (e.key === "ArrowUp" ? -1 : 1); if (to >= 0 && to < week.cells && Math.floor(to / week.sessions) === Math.floor(at / week.sessions)) aim(to); });
  };

  const heads = agents ?? [...new Set(tasks.map((t) => t.agent).filter(Boolean) as string[])].map((name) => ({ name, logo: tasks.find((t) => t.agent === name)?.logo }));
  const drawn = (t: ScheduledTask, cell: number | null, usage: number, label?: string) => {
    const key = cell === null ? t.id : `${t.id}@${cell}`, past = cell !== null && cell < week.first, no = cell === null ? blocked(t) : null, is = held?.id === t.id && held.cell === cell;
    return (
      <div className="ax-scheduled-runs__slot" key={key}>
        <button type="button" data-card={key} className="ax-scheduled-runs__card" data-chip={cell !== null || undefined} data-held={is || undefined} data-dim={(agent && t.agent !== agent) || undefined} aria-expanded={open === key} title={t.title}
          aria-label={`${t.title}${label ? `, part ${label}` : ""}, ${Number.isNaN(usage) ? "no usage" : `${Math.round((usage / week.limit) * 100)}% of a session`}${cell !== null ? `, ${place(cell)}` : ""}${no ? `, ${no}` : ""}. ${past ? "Enter shows details. It can't move, its session is over" : "Enter shows details, Space picks it up"}`}
          onClick={() => { setTouched(true); if (!held) setOpen(open === key ? null : key); }} onPointerDown={(e) => !Number.isNaN(size(t)) && grab(e, t.id, cell)} onKeyDown={(e) => keys(e, t, cell)} onBlur={() => { if (is && !held.ghost) setHeld(null); }}>
          <Mark name={t.agent ?? t.title} size={cell === null ? 22 : 16}>{t.logo}</Mark>
          <span className="ax-scheduled-runs__name"><span className="ax-cut">{t.title}</span>{cell === null && <span className="ax-cut ax-muted" data-no={no || undefined}>{no ?? t.agent ?? "Waiting"}</span>}</span>
          {label && <span className="ax-num ax-scheduled-runs__part">{label}</span>}
          {!Number.isNaN(usage) && <span className="ax-num ax-muted">{Math.round((usage / week.limit) * 100)}%</span>}
        </button>
        <Popover open={open === key} onClose={() => setOpen(null)} focusOnOpen={false} width={236} offset={4} title={t.title}>
          <div className="ax-scheduled-runs__details">{t.detail && <p>{t.detail}</p>}<dl>{t.agent && <><dt>Agent</dt><dd>{t.agent}</dd></>}<dt>Session</dt><dd>{cell === null ? "Not scheduled yet" : `${place(cell)}${label ? `, part ${label}` : ""}`}</dd><dt>Share</dt><dd className="ax-num">{Number.isNaN(usage) ? "Not given" : `${Math.round((usage / week.limit) * 100)}% of the session`}</dd></dl></div>
        </Popover>
      </div>
    );
  };
  const lifted = held?.ghost && tasks.find((t) => t.id === held.id);

  return (
    <section ref={root} className={cx("ax ax-card ax-scheduled-runs", className)} aria-label={title} onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}>
      <Styles id="scheduled-runs" css={css} /><AgentStyles />
      <header>
        <b>{title}</b>{note && <span className="ax-muted ax-cut">{note}</span>}
        {heads.length > 0 && <div className="ax-scheduled-runs__agents" role="group" aria-label="Agents" data-open={agent || undefined}>{heads.map((a) => <button type="button" key={a.name} aria-label={a.name} title={a.name} aria-pressed={agent === a.name} onClick={() => setAgent(agent === a.name ? null : a.name)}><Mark name={a.name} size={22}>{a.logo}</Mark><span>{a.name}</span></button>)}</div>}
        <SegmentedControl aria-label="Scheduling" size="sm" variant="tray" value={mode} onChange={switchTo} options={[{ value: "auto", label: "Auto" }, { value: "manual", label: "Manual" }]} />
      </header>
      <div className="ax-scheduled-runs__board">
        <div className="ax-scheduled-runs__stack">
          <div className="ax-scheduled-runs__head"><span>Waiting <span className="ax-num ax-muted">{stack.length}</span></span>{mode === "auto" && !sorting && !autoRun && next && <AxButton onClick={() => { setTouched(true); setSorting(true); }}>Sort in</AxButton>}</div>
          <div className="ax-scheduled-runs__list">{stack.map((t) => drawn(t, null, size(t)))}{!stack.length && <p className="ax-muted">Everything is scheduled.</p>}</div>
        </div>
        <div className="ax-scheduled-runs__scroll">
          {/* One row per day for screen readers and Tab, drawn as columns */}
          <div role="grid" aria-label="Sessions" className="ax-scheduled-runs__week" style={{ "--rows": sessions.length, minWidth: 48 + days.length * 132 } as CSSProperties}>
            <div role="row" className="ax-scheduled-runs__times"><span role="columnheader" aria-label="Day" />{sessions.map((s, i) => <span role="columnheader" key={i} className="ax-num">{s}</span>)}</div>
            {days.map((_, d) => (
              <div role="row" key={d} className="ax-scheduled-runs__day">
                <span role="rowheader" data-today={d === (now?.day ?? 0) || undefined}>{day(d).name}{day(d).date && <span className="ax-num ax-muted"> {day(d).date}</span>}</span>
                {sessions.map((_, s) => {
                  const cell = d * week.sessions + s, c = cells[cell], no = held ? why(held, cell) : null, used = week.limit - c.left;
                  return (
                    <div role="gridcell" key={s} data-cell={cell} data-past={cell < week.first || undefined} data-now={cell === week.first || undefined} data-no={(held && no) || undefined} data-aim={(held?.aim === cell && !no) || undefined} data-aimed={held?.aim === cell || undefined}
                      aria-label={`${place(cell)}, ${Math.round((used / week.limit) * 100)}% used`}>
                      {parts.filter((p) => p.day === d && p.session === s).map((p) => drawn(p.task, cell, p.usage, p.parts > 1 ? `${p.part}/${p.parts}` : undefined))}
                      <span className="ax-scheduled-runs__meter" aria-hidden="true"><i data-full={used > week.limit || undefined} style={{ width: `${Math.min(100, (used / week.limit) * 100)}%` }} /></span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      {lifted && <div className="ax-scheduled-runs__ghost" aria-hidden="true" style={{ left: held!.ghost!.x, top: held!.ghost!.y, width: held!.ghost!.w }}><Mark name={lifted.agent ?? lifted.title} size={18}>{lifted.logo}</Mark><span className="ax-cut">{lifted.title}</span></div>}
      <Live>{said}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-scheduled-runs { width: 100%; container-type: inline-size; }
.ax-scheduled-runs header { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 0 12px 0 14px; } .ax-scheduled-runs header b { font-weight: 600; white-space: nowrap; }
.ax-scheduled-runs__agents { display: flex; margin-left: auto; } .ax-scheduled-runs__agents button { display: flex; align-items: center; height: 24px; margin-left: -6px; border-radius: 7px; background: var(--x-surface); box-shadow: 0 0 0 2px var(--x-surface); font-size: 12px; font-weight: 500; transition: margin .25s var(--x-ease), opacity .2s, box-shadow .2s; } .ax-scheduled-runs__agents[data-open] button, .ax-scheduled-runs__agents:hover button { margin-left: 4px; } .ax-scheduled-runs__agents[data-open] button[aria-pressed="false"] { opacity: .5; }
.ax-scheduled-runs__agents button > span:last-child { max-width: 0; overflow: hidden; white-space: nowrap; transition: max-width .3s var(--x-ease), padding .3s var(--x-ease); } .ax-scheduled-runs__agents button[aria-pressed="true"] { box-shadow: 0 0 0 1px var(--x-border2); } .ax-scheduled-runs__agents button[aria-pressed="true"] > span:last-child { max-width: 130px; padding: 0 8px 0 6px; }
.ax-scheduled-runs__board { display: grid; grid-template-columns: 196px minmax(0, 1fr); border-top: 1px solid var(--x-border); }
.ax-scheduled-runs__stack { position: relative; display: flex; flex-direction: column; border-right: 1px solid var(--x-border); padding: 0 8px; min-width: 0; }
.ax-scheduled-runs__head { display: flex; align-items: center; justify-content: space-between; height: 36px; padding: 0 4px; font-size: 12px; font-weight: 500; }
.ax-scheduled-runs__list { position: absolute; inset: 36px 0 0; padding: 1px 8px 8px; overflow: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-scheduled-runs__list > p { padding: 22px 4px; font-size: 12px; text-align: center; }
.ax-scheduled-runs__slot { position: relative; min-width: 0; } .ax-scheduled-runs__list > .ax-scheduled-runs__slot { margin-bottom: 6px; }
.ax-scheduled-runs__card { position: relative; display: flex; align-items: center; gap: 8px; width: 100%; height: 48px; padding: 0 9px; border-radius: 8px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 1px 2px color-mix(in srgb, var(--x-ink) 5%, transparent); font-size: 12px; cursor: grab; touch-action: manipulation; user-select: none; -webkit-user-select: none; transition: box-shadow .15s, opacity .2s; } .ax-scheduled-runs__card:hover { box-shadow: 0 0 0 1px var(--x-border2); } .ax-scheduled-runs__card > .ax-num { flex: none; font-size: 11.5px; }
.ax-scheduled-runs__card[data-chip] { height: 32px; gap: 6px; padding: 0 7px; } .ax-scheduled-runs__card[data-held] { opacity: .45; box-shadow: 0 0 0 1.5px var(--x-blue); } .ax-scheduled-runs__card[data-dim] { opacity: .3; }
.ax-scheduled-runs__name { flex: 1; min-width: 0; font-weight: 500; line-height: 17px; } .ax-scheduled-runs__name > * { display: block; } .ax-scheduled-runs__name > .ax-muted { font-weight: 400; } .ax-scheduled-runs__name > [data-no] { color: var(--x-amber); }
.ax-scheduled-runs__part { padding: 0 4px; border-radius: 4px; background: var(--x-subtle); color: var(--x-muted); line-height: 16px; }
.ax-scheduled-runs__scroll { min-width: 0; }
.ax-scheduled-runs__week { display: flex; } .ax-scheduled-runs__times { width: 48px; flex: none; } .ax-scheduled-runs__day { flex: 1; min-width: 0; border-left: 1px solid var(--x-border); }
.ax-scheduled-runs [role="row"] { display: grid; grid-template-rows: 36px repeat(var(--rows), 88px); } .ax-scheduled-runs__times [role="columnheader"] { padding: 7px 0 0 9px; border-top: 1px solid var(--x-border); font-size: 11px; line-height: 14px; color: var(--x-muted); } .ax-scheduled-runs__times > :first-child { border: 0; }
.ax-scheduled-runs [role="rowheader"] { padding: 0 9px; font-size: 12px; font-weight: 500; line-height: 36px; color: var(--x-muted); white-space: nowrap; overflow: hidden; } .ax-scheduled-runs [role="rowheader"][data-today] { color: var(--x-ink); }
.ax-scheduled-runs [role="gridcell"] { position: relative; display: flex; flex-direction: column; gap: 5px; min-width: 0; padding: 6px 6px 10px; border-top: 1px solid var(--x-border); transition: background-color .15s; } .ax-scheduled-runs [data-past] { background: var(--x-subtle); } .ax-scheduled-runs [data-past] > .ax-scheduled-runs__slot { opacity: .55; } .ax-scheduled-runs [data-past] .ax-scheduled-runs__card { cursor: pointer; }
.ax-scheduled-runs [data-now]::before { content: ""; position: absolute; left: 0; right: 0; top: -1px; height: 1.5px; background: var(--x-red); } .ax-scheduled-runs [data-now]::after { content: ""; position: absolute; left: -4px; top: -4px; width: 7px; height: 7px; border-radius: 50%; background: var(--x-red); }
.ax-scheduled-runs [role="gridcell"][data-no] { background: repeating-linear-gradient(135deg, var(--x-subtle) 0 5px, var(--x-border) 5px 6px); } .ax-scheduled-runs [role="gridcell"][data-aim] { background: color-mix(in srgb, var(--x-blue) 12%, transparent); } .ax-scheduled-runs [role="gridcell"][data-aimed] { box-shadow: inset 0 0 0 1.5px var(--x-blue); } .ax-scheduled-runs [role="gridcell"][data-aimed][data-no] { box-shadow: inset 0 0 0 1.5px var(--x-border2); }
.ax-scheduled-runs__meter { position: absolute; left: 6px; right: 6px; bottom: 4px; height: 3px; border-radius: 2px; background: var(--ui-srn-track, var(--x-subtle)); overflow: hidden; } [data-past] > .ax-scheduled-runs__meter { background: var(--x-border); } .ax-scheduled-runs__meter i { display: block; height: 100%; border-radius: 2px; background: var(--ui-srn-meter, var(--x-blue)); transition: width .4s var(--x-ease); } .ax-scheduled-runs__meter i[data-full] { background: var(--x-red); } [data-past] > .ax-scheduled-runs__meter i { background: var(--x-faint); }
.ax-scheduled-runs [role="gridcell"] > .ax-scheduled-runs__slot { animation: ax-scheduled-runs-drop .35s var(--x-ease); }
.ax-scheduled-runs__details { display: grid; gap: 8px; font-size: 12px; } .ax-scheduled-runs__details dl { display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 3px 8px; } .ax-scheduled-runs__details dt { color: var(--x-muted); }
.ax-scheduled-runs__ghost { position: fixed; z-index: 60; display: flex; align-items: center; gap: 7px; height: 34px; padding: 0 9px; border-radius: 8px; background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; font-weight: 500; pointer-events: none; rotate: 1.5deg; }
@keyframes ax-scheduled-runs-drop { from { opacity: 0; transform: translateY(-8px); } }
@container (max-width: 640px) {
  .ax-scheduled-runs header { flex-wrap: wrap; padding-block: 8px; } .ax-scheduled-runs__board { display: block; } .ax-scheduled-runs__stack { border: 0; border-bottom: 1px solid var(--x-border); } .ax-scheduled-runs__list { position: static; max-height: 172px; margin: 0 -8px; } .ax-scheduled-runs__scroll { overflow-x: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; }
}
`;
