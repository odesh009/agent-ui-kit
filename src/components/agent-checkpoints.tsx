"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, Tag, formatMoney, roveKeys } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx } from "../lib/core";

export type Checkpoint = {
  id: string;
  title: string;
  /** A small mark before the title, e.g. the logo of the tool it worked with */
  icon?: ReactNode;
  /** The checkpoint it follows; the one before it when left out */
  parent?: string;
  /** stopped: you rewound away while the agent worked toward it */
  status?: "running" | "done" | "failed" | "stopped";
  /** Milliseconds into the run */
  at?: number;
  /** Files changed */
  files?: number;
  cost?: number;
};
export type AgentCheckpointsProps = {
  /** In the order they were taken */
  checkpoints: Checkpoint[];
  /** Id of the checkpoint the agent stands on; the last one by default */
  head?: string;
  /** Rewind was pressed: add a new checkpoint with this one as its parent and move head to it */
  onRewind?: (checkpoint: Checkpoint) => void;
  /** What the run is for, next to the title */
  task?: string;
  formatTime?: (ms: number) => string;
  /** Formats the total in the bar on top */
  formatCost?: (amount: number) => string;
  title?: string;
  className?: string;
};

const ROW = 36, VISIBLE = 14;
const time = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/** The first child keeps its parent's lane, every later child opens a new one */
function layout(list: Checkpoint[]) {
  const at = new Map<string, number>(), taken = new Set<number>();
  let lanes = list.length ? 1 : 0;
  const rows = list.map((c, i) => {
    const known = c.parent === undefined ? undefined : at.get(c.parent);
    const parent = known ?? i - 1;
    if (!at.has(c.id)) at.set(c.id, i);
    return { parent, lane: 0 };
  });
  rows.forEach((r) => {
    if (r.parent < 0) return;
    r.lane = taken.has(r.parent) ? lanes++ : rows[r.parent].lane;
    taken.add(r.parent);
  });
  return { rows, lanes, at };
}

export function AgentCheckpoints({ checkpoints, head, onRewind, task, formatTime = time, formatCost = (n) => formatMoney(n), title = "Checkpoints", className }: AgentCheckpointsProps) {
  const list = useRef<HTMLOListElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [old] = useState(() => new Set(checkpoints.map((c) => c.id)));
  const [focus, setFocus] = useState<string | null>(null);
  const { rows, lanes, at } = layout(checkpoints);
  const current = at.get(head ?? "") ?? checkpoints.length - 1;
  const path = new Set<number>();
  for (let i = current; i >= 0; i = rows[i].parent) path.add(i);
  const stop = at.get(focus ?? "") ?? current;
  const step = Math.min(16, 80 / Math.max(1, lanes)), x = (lane: number) => 9 + lane * step, y = (i: number) => i * ROW + ROW / 2;
  const cost = checkpoints.reduce((sum, c) => sum + (Number.isFinite(c.cost) ? c.cost! : 0), 0);
  const count = `${checkpoints.length} ${checkpoints.length === 1 ? "checkpoint" : "checkpoints"}${lanes > 1 ? ` · ${lanes} attempts` : ""}`;

  useEffect(() => {
    const el = scroller.current;
    if (!el || current < 0) return;
    const top = current * ROW;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW > el.scrollTop + VISIBLE * ROW) el.scrollTop = top + ROW - VISIBLE * ROW;
  }, [current, checkpoints.length]);

  const order = rows.map((_, i) => i).filter((i) => rows[i].parent >= 0).sort((a, b) => +path.has(a) - +path.has(b));
  return (
    <div className={cx("ax ax-card ax-agent-checkpoints", className)}>
      <Styles id="agent-checkpoints" css={css} /><AgentStyles />
      <div className="ax-agent-checkpoints__head"><b>{title}</b>{task && <span className="ax-cut ax-muted ax-agent-checkpoints__task" title={task}>{task}</span>}
        <span className="ax-num ax-muted ax-cut ax-agent-checkpoints__sum">{count}{cost > 0 && ` · ${formatCost(cost)}`}</span><Live>{count}</Live></div>
      {!checkpoints.length && <p className="ax-muted ax-agent-checkpoints__empty">No checkpoints yet</p>}
      <div ref={scroller} className="ax-agent-checkpoints__scroll" style={{ height: Math.min(VISIBLE, checkpoints.length) * ROW, overflowY: checkpoints.length > VISIBLE ? "auto" : "hidden" }}>
        <svg aria-hidden="true" height={checkpoints.length * ROW} width={x(lanes) + 8}>
          {order.map((i) => {
            const p = rows[i].parent, x1 = x(rows[p].lane), x2 = x(rows[i].lane);
            const d = x1 === x2 ? `M${x1} ${y(p)}V${y(i)}` : `M${x1} ${y(p)}C${x1} ${y(p) + 14} ${x2} ${y(p) + 8} ${x2} ${y(p) + 24}V${y(i)}`;
            return <path key={`${checkpoints[i].id}-${i}`} d={d} pathLength={1} data-on={path.has(i) || undefined} data-new={!old.has(checkpoints[i].id) || undefined} />;
          })}
        </svg>
        <ol ref={list} aria-label={title} onKeyDown={roveKeys(list, "y")}>
          {checkpoints.map((c, i) => {
            const status = c.status ?? "done", on = path.has(i), can = !!onRewind && i !== current;
            const said = [c.title, lanes > 1 && `attempt ${rows[i].lane + 1}`, status, i === current ? "current" : !on && "left behind", can && "press Enter to rewind"].filter(Boolean).join(", ");
            return (
              <li key={`${c.id}-${i}`} data-on={on || undefined} data-new={!old.has(c.id) || undefined} data-can={can || undefined}>
                <span className="ax-agent-checkpoints__dot" data-status={status} data-current={i === current || undefined} style={{ left: x(rows[i].lane) }} aria-hidden="true" />
                {/* A press with the pointer only selects the row; Enter, Space and screen readers rewind */}
                <button type="button" data-rove className="ax-agent-checkpoints__row" style={{ paddingLeft: x(lanes - 1) + 16 } as CSSProperties} aria-label={said} aria-current={i === current ? "step" : undefined} tabIndex={i === stop ? 0 : -1} onFocus={() => setFocus(c.id)}
                  onClick={(e) => { if (can && e.detail === 0) onRewind!(c); }}>
                  {c.icon && <span className="ax-agent-checkpoints__icon">{c.icon}</span>}
                  <span className={cx("ax-cut ax-agent-checkpoints__title", status === "running" && on && "ax-shimmer")} title={c.title}>{c.title}</span>
                  {status === "failed" && <Tag tone="red">Failed</Tag>}{status === "stopped" && <Tag>Stopped</Tag>}
                  <span className="ax-agent-checkpoints__meta ax-num">{c.files !== undefined && Number.isFinite(c.files) && <span className="ax-agent-checkpoints__files">{c.files} {c.files === 1 ? "file" : "files"}</span>}{c.at !== undefined && Number.isFinite(c.at) && <span>{formatTime(c.at)}</span>}</span>
                </button>
                {can && <AxButton tone="secondary" className="ax-agent-checkpoints__rewind" tabIndex={-1} aria-hidden="true" onClick={() => onRewind!(c)}><Icon name="refresh" size={13} style={{ transform: "scaleX(-1)" }} />Rewind</AxButton>}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-agent-checkpoints { --link: var(--ui-ackc-link, color-mix(in srgb, var(--x-blue) 60%, var(--x-surface))); width: 100%; container-type: inline-size; overflow: hidden; padding-bottom: 6px; }
.ax-agent-checkpoints__head { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border-bottom: 1px solid var(--x-border); margin-bottom: 6px; }
.ax-agent-checkpoints__head b { font-weight: 600; flex: none; }
.ax-agent-checkpoints__sum { margin-left: auto; font-size: 12px; white-space: nowrap; }
.ax-agent-checkpoints__empty { padding: 20px; text-align: center; }
.ax-agent-checkpoints__scroll { position: relative; padding: 0; transition: height .36s var(--x-ease); overscroll-behavior: contain; }
.ax-agent-checkpoints__scroll > svg { position: absolute; left: 6px; top: 0; pointer-events: none; z-index: 1; }
.ax-agent-checkpoints path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; opacity: var(--ui-ackc-dim, .6); transition: stroke .3s, opacity .3s; }
.ax-agent-checkpoints path[data-on] { stroke: var(--link); opacity: 1; }
.ax-agent-checkpoints path[data-new] { stroke-dasharray: 1; animation: ax-agent-checkpoints-draw .42s var(--x-ease) both; }
.ax-agent-checkpoints li { position: relative; height: ${ROW}px; padding: 0 6px; }
.ax-agent-checkpoints li[data-new] { animation: ax-in .36s var(--x-ease) both; }
.ax-agent-checkpoints__dot { position: absolute; z-index: 2; top: 50%; width: 11px; height: 11px; margin: -5.5px 0 0 .5px; border-radius: 50%; border: 2px solid var(--x-surface); background: var(--x-border2); transition: background-color .3s; }
.ax-agent-checkpoints li[data-on] .ax-agent-checkpoints__dot { background: var(--link); }
.ax-agent-checkpoints .ax-agent-checkpoints__dot[data-current] { background: var(--x-blue); box-shadow: 0 0 0 2px color-mix(in srgb, var(--x-blue) 30%, transparent); }
.ax-agent-checkpoints li[data-on] .ax-agent-checkpoints__dot[data-status="failed"] { background: var(--x-red); }
.ax-agent-checkpoints li[data-new] .ax-agent-checkpoints__dot { animation: ax-agent-checkpoints-pop .7s var(--x-ease) .2s backwards; }
.ax-agent-checkpoints__row { display: flex; align-items: center; gap: 8px; width: 100%; height: 100%; padding-right: 8px; border-radius: var(--x-r); cursor: default; }
.ax-agent-checkpoints .ax-agent-checkpoints__row:focus-visible { outline-offset: -2px; }
.ax-agent-checkpoints li:hover .ax-agent-checkpoints__row { background: var(--x-subtle); }
.ax-agent-checkpoints__row > * { transition: opacity .3s; }
.ax-agent-checkpoints li:not([data-on]) .ax-agent-checkpoints__row > * { opacity: var(--ui-ackc-dim, .6); }
.ax-agent-checkpoints__icon { display: grid; place-items: center; width: 16px; height: 16px; flex: none; }
.ax-agent-checkpoints__row[aria-current] .ax-agent-checkpoints__title { font-weight: 550; }
.ax-agent-checkpoints__meta { display: flex; gap: 12px; margin-left: auto; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-checkpoints .ax-agent-checkpoints__rewind { position: absolute; right: 10px; top: 5px; height: 26px; opacity: 0; pointer-events: none; font-size: 12px; }
.ax-agent-checkpoints li[data-can]:hover .ax-agent-checkpoints__rewind, .ax-agent-checkpoints li[data-can]:has(:focus-visible) .ax-agent-checkpoints__rewind { opacity: 1; pointer-events: auto; }
.ax-agent-checkpoints li[data-can]:is(:hover, :has(:focus-visible)) .ax-agent-checkpoints__meta { visibility: hidden; min-width: 78px; }
@keyframes ax-agent-checkpoints-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-checkpoints-pop { from { transform: scale(0); } 40% { transform: scale(1.3); box-shadow: 0 0 0 7px color-mix(in srgb, var(--x-blue) 22%, transparent); } }
@media (hover: none) { .ax-agent-checkpoints li[data-can] .ax-agent-checkpoints__rewind { opacity: 1; pointer-events: auto; } .ax-agent-checkpoints li[data-can] .ax-agent-checkpoints__meta { visibility: hidden; min-width: 78px; } }
@container (max-width: 420px) { .ax-agent-checkpoints__task, .ax-agent-checkpoints__files { display: none; } }
`;
