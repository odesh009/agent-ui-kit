"use client";
import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { formatCompact, toneColor } from "../lib/agent";
import { AxButton, Icon, Styles, cx, useInView, useWidth } from "../lib/core";

export type ActivityTool = { id: string; name: string; /** Fixes its color */ color?: string };
export type ActivityDay = { /** Unique, e.g. "14" */ label: string; /** Calls per tool id */ counts: Record<string, number> };
export type ToolActivityProps = {
  /** One row each, top to bottom */
  tools: ActivityTool[];
  /** Oldest first; the last one is today */
  days: ActivityDay[];
  /** What a count is */
  unit?: string;
  title?: string;
  /** A small mark before the title; a bolt by default */
  icon?: ReactNode;
  actionLabel?: string;
  /** Shows the button on the top right */
  onAction?: () => void;
  className?: string;
};

const COLORS = ["var(--x-blue)", "var(--aui-pink, #e0559b)", "var(--x-purple)", "var(--aui-cyan, #1aa5c9)", "var(--aui-orange, #e8713c)", "var(--x-green)", "var(--aui-teal, #14a3a3)", "var(--x-amber)"];
const big = (n: number) => (n < 1e5 ? n.toLocaleString("en-US") : formatCompact(n));

export function ToolActivity({ tools, days, unit = "calls", title = "Tool Activity", icon, actionLabel = "Open", onAction, className }: ToolActivityProps) {
  const heading = useId();
  const field = useRef<HTMLDivElement>(null);
  const width = useWidth(field, 420);
  const seen = useInView(field);
  const [at, setAt] = useState<[number, number] | null>(null);
  const [stop, setStop] = useState<[number, number] | null>(null);
  const first = useRef<Set<string> | null>(null);

  const { rows, today, total } = useMemo(() => {
    const count = (d: ActivityDay | undefined, id: string) => { const n = d?.counts[id]; return n !== undefined && Number.isFinite(n) && n > 0 ? n : 0; };
    const once = tools.filter((t, i) => tools.findIndex((o) => o.id === t.id) === i);
    const rows = once.map((t, i) => { const list = days.map((d) => count(d, t.id)); return { ...t, list, most: Math.max(1, ...list), color: t.color ? toneColor(t.color) : `var(--ui-aact-c${i % 8}, ${COLORS[i % 8]})` }; });
    return { rows, today: rows.reduce((s, r) => s + (r.list.at(-1) ?? 0), 0), total: rows.reduce((s, r) => s + r.list.reduce((a, b) => a + b, 0), 0) };
  }, [tools, days]);
  // Dots that were lit from the start came in with the wave; one that lights up later pops
  first.current ??= new Set(rows.flatMap((r) => r.list.flatMap((n, d) => (n ? [`${r.id}/${days[d].label}`] : []))));

  // As many days as fit, newest on the right; labels thin out by their own length
  const step = Math.max(14, Math.min(30, width / Math.max(1, days.length))), longest = Math.max(1, ...days.map((d) => d.label.length));
  const every = Math.max(2, Math.ceil((longest * 6.5 + 8) / step)), faded = days.length * step > width + 1;
  const spot = at && rows[at[0]] && days[at[1]] ? at : null;
  const home: [number, number] = stop && rows[stop[0]] && days[stop[1]] ? stop : [0, days.length - 1];
  const say = (r: number, d: number) => `${rows[r].name}, ${d === days.length - 1 ? "today" : `day ${days[d].label}`}: ${rows[r].list[d].toLocaleString("en-US")} ${unit}`;

  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") return setAt(null);
    const [r, d] = home;
    const to = ({ ArrowLeft: [r, d - 1], ArrowRight: [r, d + 1], ArrowUp: [r - 1, d], ArrowDown: [r + 1, d], Home: [r, 0], End: [r, days.length - 1] } as Record<string, [number, number]>)[e.key];
    if (!to) return;
    e.preventDefault();
    const next: [number, number] = [Math.max(0, Math.min(rows.length - 1, to[0])), Math.max(0, Math.min(days.length - 1, to[1]))];
    setStop(next); setAt(next);
    field.current?.querySelector<HTMLElement>(`[data-at="${next.join("-")}"]`)?.focus();
  };

  return (
    <section className={cx("ax ax-card ax-tool-activity", className)} aria-labelledby={heading}>
      <Styles id="tool-activity" css={css} />
      <header><span className="ax-tool-activity__icon" aria-hidden="true">{icon ?? <Icon name="bolt" size={16} />}</span><b id={heading} className="ax-cut" title={title}>{title}</b>{onAction && <AxButton onClick={onAction}>{actionLabel}</AxButton>}</header>
      <div className="ax-num ax-tool-activity__sum"><span><b>{big(today)}</b> <span className="ax-muted">{unit} today</span></span><span className="ax-muted">{big(total)} in {days.length} day{days.length === 1 ? "" : "s"} · {rows.length} tool{rows.length === 1 ? "" : "s"}</span></div>
      {!rows.length || !days.length ? <p className="ax-muted ax-tool-activity__empty">No {unit} yet.</p> : (
        <div className="ax-tool-activity__plot">
          <div className="ax-tool-activity__names">{rows.map((r, i) => <span key={r.id} className="ax-cut" title={r.name} data-dim={(spot && spot[0] !== i) || undefined}><i style={{ background: r.color }} />{r.name}</span>)}</div>
          <div ref={field} className="ax-tool-activity__field" role="group" aria-label={`${title}: ${unit} per day and tool. Arrow keys walk the days`} data-fade={faded || undefined} data-in={seen || undefined} onKeyDown={keys} onPointerLeave={() => setAt(null)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAt(null); }}>
            <div style={{ gridTemplateColumns: `repeat(${days.length}, ${step}px)` }}>
              {rows.map((r, i) => r.list.map((n, d) => (
                <button key={`${r.id}/${days[d].label}/${d}`} type="button" data-at={`${i}-${d}`} tabIndex={home[0] === i && home[1] === d ? 0 : -1} aria-label={say(i, d)} data-dim={(spot && spot[0] !== i && spot[1] !== d) || undefined} data-on={(spot && spot[0] === i && spot[1] === d) || undefined}
                  onPointerEnter={() => setAt([i, d])} onClick={() => { setAt([i, d]); setStop([i, d]); }} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) { setAt([i, d]); setStop([i, d]); } }}>
                  <i key={n ? "on" : "off"} data-pop={(n > 0 && !first.current!.has(`${r.id}/${days[d].label}`)) || undefined} style={{ "--c": r.color, "--n": n ? 0.28 + 0.72 * (n / r.most) : 0, "--wait": `${(i + d) * 16}ms` } as CSSProperties} />
                </button>
              )))}
              {days.map((d, i) => <span key={`${d.label}/${i}`} className="ax-num" aria-hidden="true" data-lit={(spot && spot[1] === i) || undefined}>{(days.length - 1 - i) % every === 0 ? d.label : ""}</span>)}
            </div>
          </div>
        </div>
      )}
      <p className="ax-num ax-tool-activity__note" aria-hidden="true">{spot ? <><i style={{ background: rows[spot[0]].color }} />{say(...spot)}</> : <span className="ax-muted">Stronger dots are busier days for that tool</span>}</p>
    </section>
  );
}

const css = /* css */ `
.ax-tool-activity { width: 100%; container-type: inline-size; padding: 10px 14px 12px; }
.ax-tool-activity header { display: flex; align-items: center; gap: 8px; height: 28px; } .ax-tool-activity header b { font-weight: 500; } .ax-tool-activity header .ax-btn { margin-left: auto; margin-right: -6px; } .ax-tool-activity__icon { display: inline-grid; color: var(--aui-orange, #e8713c); }
.ax-tool-activity__sum { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 12px; margin: 8px 0 12px; font-size: 12px; } .ax-tool-activity__sum b { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; }
.ax-tool-activity__plot { display: grid; grid-template-columns: minmax(0, 112px) minmax(0, 1fr); gap: 12px; } .ax-tool-activity__empty { padding: 28px 0; text-align: center; }
.ax-tool-activity__names > span { display: block; height: 24px; font-size: 12px; line-height: 24px; transition: opacity .15s; } .ax-tool-activity__names i, .ax-tool-activity__note i { display: inline-block; width: 7px; height: 7px; margin-right: 7px; border-radius: 50%; } .ax-tool-activity [data-dim] { opacity: .25; }
.ax-tool-activity__field { display: flex; justify-content: flex-end; min-width: 0; overflow: hidden; } .ax-tool-activity__field[data-fade] { -webkit-mask: linear-gradient(90deg, transparent, #000 48px); mask: linear-gradient(90deg, transparent, #000 48px); } .ax-tool-activity__field > div { display: grid; flex: none; }
.ax-tool-activity__field button { display: grid; place-items: center; height: 24px; border-radius: 6px; transition: opacity .15s; } .ax-tool-activity__field button i { width: 13px; height: 13px; border-radius: 50%; background: color-mix(in srgb, var(--c) calc(var(--n) * 100%), var(--ui-aact-off, var(--x-subtle))); transition: background-color .3s, scale .15s; } .ax-tool-activity__field [data-on] i { scale: 1.25; }
.ax-tool-activity__field:not([data-in]) button i { opacity: 0; } .ax-tool-activity__field[data-in] button i { animation: ax-tool-activity-in .3s var(--x-ease) var(--wait) backwards; } .ax-tool-activity__field[data-in] button i[data-pop] { animation: ax-tool-activity-pop .4s var(--x-ease); }
.ax-tool-activity__field div > span { height: 20px; padding-top: 4px; font-size: 11px; line-height: 16px; text-align: center; white-space: nowrap; color: var(--x-faint); display: flex; justify-content: center; } .ax-tool-activity__field [data-lit] { color: var(--x-ink); }
.ax-tool-activity__note { height: 18px; margin: 8px 0 0; font-size: 12px; line-height: 18px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@keyframes ax-tool-activity-in { from { opacity: 0; transform: scale(.3); } }
@keyframes ax-tool-activity-pop { from { transform: scale(.4); } 55% { transform: scale(1.4); } }
@container (max-width: 400px) { .ax-tool-activity__plot { grid-template-columns: 82px minmax(0, 1fr); gap: 8px; } .ax-tool-activity__field button i { width: 10px; height: 10px; } .ax-tool-activity__names i { margin-right: 5px; } }
@media (prefers-reduced-motion: reduce) { .ax-tool-activity__field:not([data-in]) button i { opacity: 1; } }
`;
