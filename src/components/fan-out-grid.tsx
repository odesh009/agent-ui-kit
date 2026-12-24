"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Icon, Live, Styles, cx } from "../lib/core";
import { clamp, formatDuration, formatMoney, toneColor } from "../lib/agent";

export type FanoutStatus = "queued" | "running" | "retrying" | "done" | "failed";
export type FanoutTask = {
  id: string;
  label: string;
  status: FanoutStatus;
  worker?: string;
  /** Milliseconds from the start of the job */
  start?: number;
  end?: number;
  cost?: number;
  attempts?: number;
  result?: string;
  error?: string;
};
export type FanoutGridProps = {
  /** One per task, in the order the cells show */
  tasks: FanoutTask[];
  /** What the whole job does */
  job?: string;
  /** How many workers run at once – the time left is worked out from it */
  workers?: number;
  /** The clock, in ms from the start of the job */
  now?: number;
  /** Shows "Retry failed" while tasks have failed */
  onRetry?: (ids: string[]) => void;
  /** A task was picked, null when it's let go */
  onSelect?: (task: FanoutTask | null) => void;
  formatCost?: (amount: number) => string;
  title?: string;
  /** A small mark before the title */
  icon?: ReactNode;
  className?: string;
};

const STATES: [FanoutStatus, string, string][] = [["queued", "Queued", "gray"], ["running", "Running", "blue"], ["retrying", "Retrying", "amber"], ["done", "Done", "green"], ["failed", "Failed", "red"]];
const SIGN = { queued: null, running: null, retrying: "refresh", done: null, failed: "close" } as const;

export function FanoutGrid({ tasks, job, workers, now = 0, onRetry, onSelect, formatCost = (n) => formatMoney(n), title = "Fan-out", icon, className }: FanoutGridProps) {
  const uid = useId();
  const grid = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(0);
  const [shown, setShown] = useState<number | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [only, setOnly] = useState<FanoutStatus | null>(null);
  const [spot, setSpot] = useState({ x: 0, y: 0, up: false });

  const count = (s: FanoutStatus) => tasks.filter((t) => t.status === s).length;
  const finished = count("done") + count("failed"), active = count("running") + count("retrying"), left = tasks.length - finished;
  const took = tasks.flatMap((t) => (t.status === "done" && t.start !== undefined && t.end !== undefined ? [Math.max(0, t.end - t.start)] : []));
  const crew = Math.max(1, workers ?? active);
  const eta = took.length && left ? ((took.reduce((a, b) => a + b, 0) / took.length) * left) / Math.min(crew, left) : undefined;
  const cost = tasks.reduce((sum, t) => sum + (t.cost || 0), 0);
  const percent = tasks.length ? Math.floor((finished / tasks.length) * 100) : 0;
  const pin = pinned !== null ? tasks.findIndex((t) => t.id === pinned) : -1;
  const at = pin >= 0 ? pin : shown, task = at !== null ? tasks[at] : undefined;
  const failed = tasks.filter((t) => t.status === "failed").map((t) => t.id);

  // The details sit by their cell and stay inside the card
  useEffect(() => {
    const cell = at !== null ? (grid.current?.children[at] as HTMLElement | undefined) : undefined, box = wrap.current;
    if (!cell || !box) return;
    const x = cell.offsetLeft + cell.offsetWidth / 2, half = Math.min(120, box.clientWidth / 2);
    setSpot({ x: clamp(x, half, Math.max(half, box.clientWidth - half)), y: cell.offsetTop, up: cell.getBoundingClientRect().top > 170 });
  }, [at]);

  const pick = (i: number) => { const t = tasks[i]; if (!t) return; const off = pinned === t.id; setPinned(off ? null : t.id); setCursor(i); setShown(off ? null : i); onSelect?.(off ? null : t); };
  const drop = () => { setShown(null); if (pinned !== null) { setPinned(null); onSelect?.(null); } };
  const keys = (event: KeyboardEvent) => {
    if (!tasks.length || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "Escape" && at !== null) { event.stopPropagation(); return drop(); }
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); return pick(cursor); }
    const cells = [...grid.current!.children] as HTMLElement[];
    const columns = Math.max(1, cells.findIndex((c) => c.offsetTop > cells[0].offsetTop) === -1 ? cells.length : cells.findIndex((c) => c.offsetTop > cells[0].offsetTop));
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    const next = event.key === "Home" ? 0 : event.key === "End" ? tasks.length - 1 : step !== undefined ? cursor + step : null;
    if (next === null) return;
    event.preventDefault();
    if (next < 0 || next >= tasks.length) return;
    setCursor(next); setShown(next);
    if (pinned !== null) { setPinned(tasks[next].id); onSelect?.(tasks[next]); }
  };
  const words = (t: FanoutTask) => STATES.find(([s]) => s === t.status)?.[1] ?? t.status;
  const ran = (t: FanoutTask) => (t.start === undefined ? undefined : Math.max(0, (t.end ?? now) - t.start));

  return (
    <section className={cx("ax ax-card ax-fan-out-grid", className)} aria-label={job ? `${title}: ${job}` : title}>
      <Styles id="fan-out-grid" css={css} />
      <Live>{tasks.length > 0 && (left ? `${Math.floor(percent / 10) * 10}% done` : `Finished: ${count("done")} done, ${count("failed")} failed`)}</Live>
      <header className="ax-fan-out-grid__head">
        {icon && <span className="ax-fan-out-grid__icon">{icon}</span>}
        <h3>{title}</h3>{job && <span className="ax-cut ax-muted ax-fan-out-grid__job" title={job}>{job}</span>}
        <p className="ax-fan-out-grid__nums ax-num"><span><b>{finished}</b>/{tasks.length}</span>{cost > 0 && <span>{formatCost(cost)}</span>}<span>{!tasks.length ? "" : !left ? "Finished" : eta !== undefined ? `${formatDuration(eta)} left` : "Estimating…"}</span></p>
      </header>
      <div className="ax-fan-out-grid__track" role="progressbar" aria-label="Progress" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>{STATES.slice().reverse().map(([s, , tone]) => (s === "done" || s === "failed") && <i key={s} style={{ width: `${(count(s) / Math.max(1, tasks.length)) * 100}%`, background: toneColor(tone) }} />)}</div>
      <div ref={wrap} className="ax-fan-out-grid__wrap" onPointerLeave={() => setShown(null)}>
        {!tasks.length ? <p className="ax-fan-out-grid__empty">No tasks yet</p> : (
          <div ref={grid} className="ax-fan-out-grid__grid" role="listbox" aria-label="Tasks" tabIndex={0} aria-activedescendant={tasks[cursor] && `${uid}${cursor}`} aria-describedby={task && `${uid}d`} data-only={only ?? undefined}
            onKeyDown={keys} onFocus={(e) => { if (e.target.matches(":focus-visible")) setShown(cursor); }} onBlur={() => setShown(null)}
            onPointerOver={(e) => { const i = [...e.currentTarget.children].indexOf(e.target as Element); if (i >= 0 && e.pointerType === "mouse") setShown(i); }}
            onClick={(e) => { const cell = (e.target as Element).closest("[role=option]"); if (cell) pick([...e.currentTarget.children].indexOf(cell)); }}>
            {tasks.map((t, i) => (
              <div key={`${t.id}-${i}`} id={`${uid}${i}`} role="option" aria-selected={pinned === t.id} aria-label={`${t.label}: ${words(t)}`} data-status={t.status} data-at={at === i || undefined} data-dim={(only !== null && only !== t.status) || undefined} style={{ "--i": Math.min(i, 120), "--o": (i * 37) % 11 } as CSSProperties}>
                {SIGN[t.status] && <Icon name={SIGN[t.status]!} size={10} strokeWidth={3} />}
              </div>
            ))}
          </div>
        )}
        {task && (
          <div id={`${uid}d`} key={task.id} className="ax-pop ax-fan-out-grid__card" data-up={spot.up || undefined} style={{ left: spot.x, top: spot.y }}>
            <p><b className="ax-cut">{task.label}</b><span data-status={task.status}>{words(task)}</span></p>
            {(task.result || task.error) && <p className="ax-fan-out-grid__result" data-error={(!!task.error && task.status !== "done") || undefined}>{task.status === "done" ? task.result ?? task.error : task.error ?? task.result}</p>}
            <p className="ax-fan-out-grid__facts ax-num">{[task.worker, ran(task) !== undefined && formatDuration(ran(task)!), task.cost !== undefined && formatCost(task.cost), (task.attempts ?? 0) > 1 && `${task.attempts} attempts`].filter(Boolean).join(" · ") || "Not started"}</p>
          </div>
        )}
      </div>
      <footer className="ax-fan-out-grid__foot">
        {STATES.map(([s, word, tone]) => { const n = count(s); return (n > 0 || only === s) && <button key={s} type="button" aria-pressed={only === s} onClick={() => setOnly(only === s ? null : s)}><i aria-hidden="true" style={{ background: toneColor(tone) }} />{word} <b className="ax-num">{n}</b></button>; })}
        {onRetry && failed.length > 0 && <AxButton onClick={() => onRetry(failed)}><Icon name="refresh" size={14} />Retry failed</AxButton>}
      </footer>
    </section>
  );
}

const css = /* css */ `
.ax-fan-out-grid { --cell: 18px; width: 100%; container-type: inline-size; padding: 12px 14px 10px; }
.ax-fan-out-grid__head { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 8px; min-height: 22px; }
.ax-fan-out-grid__icon { display: grid; width: 18px; height: 18px; } .ax-fan-out-grid__icon > * { width: 100%; height: 100%; }
.ax-fan-out-grid__head h3 { font-size: 13px; font-weight: 600; } .ax-fan-out-grid__job { flex: 0 1 auto; }
.ax-fan-out-grid__nums { display: flex; gap: 14px; margin-left: auto; font-size: 12px; color: var(--x-muted); } .ax-fan-out-grid__nums b { font-weight: 500; color: var(--x-ink); }
.ax-fan-out-grid__track { display: flex; height: 3px; margin: 10px 0 12px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-fan-out-grid__track i { transition: width .4s var(--x-ease); }
.ax-fan-out-grid__wrap { position: relative; }
.ax-fan-out-grid__empty { padding: 20px; text-align: center; color: var(--x-muted); }
.ax-fan-out-grid__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--cell), 1fr)); gap: 4px; border-radius: 4px; }
.ax-fan-out-grid .ax-fan-out-grid__grid:focus-visible { outline: none; }
.ax-fan-out-grid__grid > div { display: grid; place-items: center; position: relative; aspect-ratio: 1; border-radius: 4px; cursor: pointer; overflow: hidden; color: var(--c); background: color-mix(in srgb, var(--c) var(--fill), transparent); transition: background-color .3s, opacity .2s; animation: ax-fan-out-grid-wave .3s calc(var(--i) * 4ms) var(--x-ease) backwards; }
.ax-fan-out-grid__grid svg { pointer-events: none; }
@keyframes ax-fan-out-grid-wave { from { opacity: 0; transform: scale(.5); } }
.ax-fan-out-grid [data-status="queued"] { --c: var(--x-faint); --fill: 14%; } .ax-fan-out-grid [data-status="running"] { --c: var(--x-blue); --fill: 38%; } .ax-fan-out-grid [data-status="retrying"] { --c: var(--x-amber); --fill: 32%; } .ax-fan-out-grid [data-status="done"] { --c: var(--x-green); --fill: 78%; } .ax-fan-out-grid [data-status="failed"] { --c: var(--x-red); --fill: 26%; }
.ax-fan-out-grid__grid > [data-status="running"]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 25%, color-mix(in srgb, var(--x-surface) 65%, transparent) 50%, transparent 75%); transform: translateX(-100%); animation: ax-fan-out-grid-shine 1.7s calc(var(--o) * -.16s) linear infinite; } @keyframes ax-fan-out-grid-shine { 70%, to { transform: translateX(100%); } }
.ax-fan-out-grid__grid > [data-status="retrying"] { animation: ax-fan-out-grid-breathe 1.4s ease-in-out infinite alternate; } @keyframes ax-fan-out-grid-breathe { to { opacity: .5; } }
.ax-fan-out-grid__grid > :is([data-status="done"], [data-status="failed"]) { animation: ax-fan-out-grid-pop .32s var(--x-ease); } @keyframes ax-fan-out-grid-pop { from { transform: scale(.7); } 50% { transform: scale(1.12); } }
.ax-fan-out-grid__grid > [data-dim] { opacity: .15; animation: none; }
.ax-fan-out-grid__grid > [data-at] { box-shadow: 0 0 0 1.5px var(--x-surface), 0 0 0 3px var(--x-ink); overflow: visible; z-index: 1; } .ax-fan-out-grid__grid > [data-at]::after { display: none; }
.ax-fan-out-grid__card { width: min(240px, 100%); margin-top: calc(var(--cell) + 12px); padding: 8px 10px; translate: -50% 0; font-size: 12px; line-height: 18px; pointer-events: none; transform-origin: 50% 0; }
.ax-fan-out-grid__card[data-up] { margin-top: -8px; translate: -50% -100%; transform-origin: 50% 100%; }
.ax-fan-out-grid__card p:first-child { display: flex; justify-content: space-between; gap: 10px; } .ax-fan-out-grid__card b { font-weight: 500; font-size: 13px; } .ax-fan-out-grid__card [data-status] { color: color-mix(in srgb, var(--c) 80%, var(--x-ink)); flex: none; }
.ax-fan-out-grid__result { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; } .ax-fan-out-grid__result[data-error] { color: var(--x-red); } .ax-fan-out-grid__facts { color: var(--x-muted); }
.ax-fan-out-grid__foot { display: flex; align-items: center; flex-wrap: wrap; gap: 2px; margin: 10px -8px 0; min-height: 28px; font-size: 12px; }
.ax-fan-out-grid__foot > button:not(.ax-btn) { display: flex; align-items: center; gap: 5px; height: 26px; padding: 0 8px; border-radius: var(--x-r); color: var(--x-muted); } .ax-fan-out-grid__foot > button:not(.ax-btn):hover, .ax-fan-out-grid__foot [aria-pressed="true"] { background: var(--x-subtle); color: var(--x-ink); }
.ax-fan-out-grid__foot i { width: 7px; height: 7px; border-radius: 2px; } .ax-fan-out-grid__foot b { font-weight: 500; color: var(--x-ink); }
.ax .ax-fan-out-grid__foot .ax-btn { margin-left: auto; font-size: 12px; }
@container (max-width: 519.9px) { .ax-fan-out-grid__grid, .ax-fan-out-grid__card { --cell: 14px; } .ax-fan-out-grid__grid { gap: 3px; } .ax-fan-out-grid__nums { width: 100%; margin: 2px 0 0; } .ax-fan-out-grid__nums > :last-child { margin-left: auto; } }
@media (pointer: coarse) { .ax-fan-out-grid__foot > button:not(.ax-btn) { height: 34px; } }
`;
