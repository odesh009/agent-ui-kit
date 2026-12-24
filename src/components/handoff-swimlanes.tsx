"use client";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Live, Styles, cx, useWidth } from "../lib/core";
import { AgentStyles, Dot, PixelMark, toneColor } from "../lib/agent";
import { Popover } from "./popover";

export type SwimLane = {
  id: string;
  name: string;
  /** A person gets a mark in ink, an agent its own, a tool its logo */
  kind?: "person" | "agent" | "tool";
  role?: string;
  logo?: ReactNode;
  color?: string;
  description?: string;
};
export type SwimTask = {
  id: string;
  /** Id of the lane it happens in */
  lane: string;
  title: string;
  status?: "queued" | "active" | "waiting" | "done" | "failed" | "skipped";
  /** A box, an approval diamond, or the run's start and end circles */
  kind?: "task" | "gate" | "start" | "end";
  /** The tasks that hand over to this one – by default the one before it; [] starts a new branch */
  after?: string[];
  duration?: string;
  detail?: string;
};
export type HandoffSwimlanesProps = {
  /** One row per participant, top to bottom */
  lanes: SwimLane[];
  tasks: SwimTask[];
  title?: string;
  /** A box's card opened or closed */
  onSelect?: (task: SwimTask | null) => void;
  /** Shows Approve in the card of a gate that's waiting */
  onApprove?: (task: SwimTask) => void;
  /** Shows Reject in the card of a gate that's waiting */
  onReject?: (task: SwimTask) => void;
  /** Height of a lane in px, 48 at least */
  laneHeight?: number;
  /** Room in height the diagram may fill: instead of scaling down it grows back into it and scrolls sideways */
  fitHeight?: number;
  className?: string;
};

type Placed = SwimTask & { col: number; row: number; from: string[] };
const STATUS = { queued: ["Queued", "gray"], active: ["Running", "blue"], waiting: ["Waiting for approval", "amber"], done: ["Done", "green"], failed: ["Failed", "red"], skipped: ["Skipped", "gray"] } as const;

/** Puts every task into a column after the ones it waits for; loops are cut where they close */
function layout(lanes: SwimLane[], tasks: SwimTask[]) {
  const rows = new Map(lanes.map((l, i) => [l.id, i]));
  const known = new Map<string, SwimTask>();
  tasks.forEach((t) => { if (rows.has(t.lane) && !known.has(t.id)) known.set(t.id, t); });
  const list = [...known.values()], deps = new Map(list.map((t, i) => [t.id, [...new Set((t.after ?? (i ? [list[i - 1].id] : [])).filter((id) => known.has(id) && id !== t.id))]]));
  const col = new Map<string, number>(), open = new Set<string>(), taken = new Set<string>(), out: Placed[] = [];
  const visit = (t: SwimTask): number => {
    const got = col.get(t.id);
    if (got !== undefined) return got;
    open.add(t.id);
    const from = deps.get(t.id)!.filter((id) => !open.has(id));
    let c = Math.max(-1, ...from.map((id) => visit(known.get(id)!))) + 1;
    const row = rows.get(t.lane)!;
    while (taken.has(`${row}:${c}`)) c++;
    taken.add(`${row}:${c}`); col.set(t.id, c); open.delete(t.id);
    out.push({ ...t, col: c, row, from });
    return c;
  };
  list.forEach(visit);
  return { placed: out.sort((a, b) => a.col - b.col || a.row - b.row), columns: Math.max(0, ...out.map((t) => t.col + 1)), taken };
}

/** A line through points with rounded corners */
function rounded(points: [number, number][], radius = 8) {
  const p = points.filter((q, i) => !i || q[0] !== points[i - 1][0] || q[1] !== points[i - 1][1]);
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(radius, l1 / 2, l2 / 2);
    d += `L${b[0] + ((a[0] - b[0]) / l1) * r} ${b[1] + ((a[1] - b[1]) / l1) * r}Q${b[0]} ${b[1]} ${b[0] + ((c[0] - b[0]) / l2) * r} ${b[1] + ((c[1] - b[1]) / l2) * r}`;
  }
  return `${d}L${p.at(-1)![0]} ${p.at(-1)![1]}`;
}

export function HandoffSwimlanes({ lanes: given, tasks, title = "Handoffs", onSelect, onApprove, onReject, laneHeight = 60, fitHeight, className }: HandoffSwimlanesProps) {
  const root = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(root, 760);
  const [open, setOpen] = useState<string | null>(null);
  const lanes = useMemo(() => given.filter((l, i) => given.findIndex((o) => o.id === l.id) === i), [given]);
  const { placed, columns, taken } = useMemo(() => layout(lanes, tasks), [lanes, tasks]);
  const byId = new Map(placed.map((t) => [t.id, t]));

  // Gaps give way first, then the boxes; what is still too wide is scaled, and scrolls before it gets too small to read
  const H = Math.max(48, laneHeight || 60), side = width < 520 ? 44 : 132, pad = 14, room = Math.max(1, width - side - pad * 2);
  const small = 30, bh = Math.min(40, H - 14), tiny = (t: SwimTask) => t.kind === "gate" || t.kind === "start" || t.kind === "end";
  // A column of only circles and diamonds needs no box's width
  const wide = Array.from({ length: columns }, (_, c) => placed.some((t) => t.col === c && !tiny(t))), full = wide.filter(Boolean).length, fixed = (columns - full) * small;
  const gap = columns > 1 ? Math.min(56, Math.max(22, (room - fixed - full * 132) / (columns - 1))) : 0;
  const box = full ? Math.min(168, Math.max(88, (room - fixed - gap * (columns - 1)) / full)) : 0;
  const need = side + pad * 2 + fixed + full * box + Math.max(0, columns - 1) * gap, inner = Math.max(need, need > width ? 0 : width), tall = lanes.length * H;
  const shrink = Math.min(1, Math.max(0.78, width / need)), scale = fitHeight ? Math.min(1, Math.max(shrink, fitHeight / Math.max(1, tall))) : shrink;
  const spread = columns > 1 ? Math.max(0, (inner - need) / (columns - 1)) : 0;
  const size = (c: number) => (wide[c] ? box : small), colX = (c: number) => wide.slice(0, c).reduce((x, w) => x + (w ? box : small) + gap + spread, side + pad);
  const place = (t: Placed) => { const w = tiny(t) ? small : box, x = colX(t.col) + (size(t.col) - w) / 2, h = tiny(t) ? small : bh; return { x, w, h, y: t.row * H + (H - h) / 2 }; };
  const free = (row: number, a: number, b: number) => { for (let c = a + 1; c < b; c++) if (taken.has(`${row}:${c}`)) return false; return true; };
  const edge = (a: Placed, b: Placed) => {
    const p = place(a), q = place(b), x1 = p.x + p.w, y1 = p.y + p.h / 2, x2 = q.x, y2 = q.y + q.h / 2, g = (gap + spread) / 2;
    const left = colX(a.col) + size(a.col) + g, right = colX(b.col) - g;
    if (a.row === b.row && free(a.row, a.col, b.col)) return rounded([[x1, y1], [x2, y2]]);
    if (a.row !== b.row && free(a.row, a.col, b.col)) return rounded([[x1, y1], [right, y1], [right, y2], [x2, y2]]);
    if (a.row !== b.row && free(b.row, a.col, b.col)) return rounded([[x1, y1], [left, y1], [left, y2], [x2, y2]]);
    // Boxes in the way on both lanes: along the edge between them
    const y = (a.row < b.row ? b.row : a.row === b.row ? a.row + 1 : a.row) * H - 3;
    return rounded([[x1, y1], [left, y1], [left, y], [right, y], [right, y2], [x2, y2]]);
  };
  const lane = (id: string) => lanes.find((l) => l.id === id)!;
  const color = (l: SwimLane) => (l.kind === "person" ? "var(--x-ink)" : l.kind === "tool" ? toneColor(l.color ?? "gray") : toneColor(l.color, l.id));
  const mark = (l: SwimLane, size: number, active = false) => (l.logo ? <span className="ax-handoff-swimlanes__logo" style={{ width: size, height: size }}>{l.logo}</span> : <PixelMark id={l.kind === "person" ? "you" : l.id} color={color(l)} size={size} active={active} />);

  const next = (t: Placed) => placed.filter((o) => o.from.includes(t.id));
  const state = (t: SwimTask) => STATUS[t.status ?? "queued"] ?? STATUS.queued;
  const run = placed.some((t) => t.status === "failed" && !next(t).length) ? ["Failed", "red"] : placed.some((t) => t.status === "waiting") ? ["Waiting for you", "amber"] : placed.some((t) => t.status === "active") ? ["Running", "blue"]
    : placed.length > 0 && placed.every((t) => ["done", "skipped", "failed"].includes(t.status ?? "") || ((t.kind === "start" || t.kind === "end") && !t.status)) ? ["Done", "green"] : ["Queued", "gray"];
  const show = (key: string | null, el?: HTMLElement) => {
    if (el) anchor.current = el;
    setOpen(key);
    const was = open?.startsWith("t:"), task = key?.startsWith("t:") ? byId.get(key.slice(2)) : undefined;
    if (task || was) onSelect?.(task ? tasks.find((t) => t.id === task.id)! : null);
  };
  const answer = (t: SwimTask, act?: (task: SwimTask) => void) => { const el = anchor.current; show(null); act?.(tasks.find((o) => o.id === t.id)!); requestAnimationFrame(() => el?.focus()); };
  const task = open?.startsWith("t:") ? byId.get(open.slice(2)) : undefined, owner = open?.startsWith("l:") ? lanes.find((l) => l.id === open.slice(2)) : undefined;
  const names = (list: (Placed | undefined)[]) => list.filter(Boolean).map((t) => `${t!.title} (${lane(t!.lane).name})`).join(", ");
  const gate = task?.kind === "gate" && task.status === "waiting";

  return (
    <section className={cx("ax ax-card ax-handoff-swimlanes", className)} aria-label={title}>
      <Styles id="handoff-swimlanes" css={css} /><AgentStyles />
      <Live>{placed.length ? run[0] : ""}</Live>
      <header className="ax-handoff-swimlanes__head"><h3 className="ax-cut">{title}</h3>{placed.length > 0 && <span><Dot tone={run[1]} pulse={run[0] === "Running"} />{run[0]}</span>}</header>
      <div ref={root} className="ax-handoff-swimlanes__scroll">
        {!placed.length ? <p className="ax-handoff-swimlanes__empty">Nothing to hand over yet</p> : (
          <div className="ax-handoff-swimlanes__board" style={{ width: inner, height: tall, zoom: scale, "--side": `${side}px`, "--h": `${H}px` } as CSSProperties}>
            {lanes.map((l, i) => (
              <div key={l.id} className="ax-handoff-swimlanes__lane" style={{ top: i * H }}>
                <button type="button" aria-expanded={open === `l:${l.id}`} aria-haspopup="dialog" aria-label={[l.name, l.role].filter(Boolean).join(", ")} onClick={(e) => show(open === `l:${l.id}` ? null : `l:${l.id}`, e.currentTarget)}>
                  {mark(l, 20, placed.some((t) => t.lane === l.id && t.status === "active"))}{side > 60 && <span><b className="ax-cut" dir="auto">{l.name}</b>{l.role && <span className="ax-cut" dir="auto">{l.role}</span>}</span>}
                </button>
              </div>
            ))}
            <svg className="ax-handoff-swimlanes__lines" width={inner} height={tall} aria-hidden="true">
              {placed.flatMap((t) => t.from.map((id) => {
                const a = byId.get(id);
                if (!a) return null;
                const d = edge(a, t), now = (t.status === "active" || t.status === "waiting") && a.status !== "active" && a.lane !== t.lane, q = place(t), past = a.status === "done" && t.status !== "queued" && !!t.status;
                return <g key={`${id}>${t.id}`} data-done={past || undefined} data-off={t.status === "skipped" || undefined} style={{ "--i": t.col, "--c": t.status === "waiting" ? "var(--x-amber)" : color(lane(t.lane)) } as CSSProperties}><path d={d} pathLength={1} className="ax-handoff-swimlanes__line" />{now && <path d={d} pathLength={1} className="ax-handoff-swimlanes__light" />}<path d={`M${q.x - 5} ${q.y + q.h / 2 - 3.5}l3.5 3.5l-3.5 3.5`} className="ax-handoff-swimlanes__tip" /></g>;
              }))}
            </svg>
            {placed.map((t) => {
              const p = place(t), l = lane(t.lane), kind = t.kind ?? "task", key = `t:${t.id}`, [word] = state(t);
              return (
                <button key={t.id} type="button" className="ax-handoff-swimlanes__task" data-kind={kind} data-status={t.status ?? "queued"} aria-expanded={open === key} aria-haspopup="dialog" aria-label={`${t.title} - ${l.name}, ${word}`} title={kind === "task" ? undefined : t.title} style={{ left: p.x, top: p.y, width: p.w, height: p.h, "--c": color(l), "--i": t.col } as CSSProperties} onClick={(e) => show(open === key ? null : key, e.currentTarget)}>
                  {kind === "task" ? <><span className={cx("ax-handoff-swimlanes__words", t.status === "active" && "ax-shimmer")} dir="auto" title={t.title}>{t.title}</span>{t.status === "done" ? <Icon name="check" size={12} strokeWidth={2.4} /> : t.status === "failed" ? <Icon name="close" size={12} strokeWidth={2.4} /> : null}</>
                    : kind === "gate" ? <Icon name={t.status === "done" ? "check" : t.status === "failed" ? "close" : "user"} size={13} strokeWidth={2.1} /> : kind === "end" ? <i /> : <Icon name="right" size={13} strokeWidth={2.2} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <Popover key={open ?? "none"} open={!!(task || owner)} onClose={() => show(null)} anchor={anchor} align="center" width={250} aria-label={task?.title ?? owner?.name}>
        {task && (
          <div className="ax-handoff-swimlanes__card">
            <p>{mark(lane(task.lane), 16)}<span className="ax-cut">{lane(task.lane).name}</span><span><Dot tone={state(task)[1]} />{state(task)[0]}</span></p>
            <b dir="auto">{task.title}</b>
            {task.detail && <div dir="auto">{task.detail}</div>}
            <dl>{task.from.length > 0 && <div><dt>From</dt><dd>{names(task.from.map((id) => byId.get(id)))}</dd></div>}{next(task).length > 0 && <div><dt>Goes to</dt><dd>{names(next(task))}</dd></div>}{task.duration && <div><dt>Took</dt><dd>{task.duration}</dd></div>}</dl>
            {gate && (onApprove || onReject) && <footer className="ax">{onApprove && <AxButton tone="primary" onClick={() => answer(task, onApprove)}>Approve</AxButton>}{onReject && <AxButton tone="secondary" onClick={() => answer(task, onReject)}>Reject</AxButton>}</footer>}
          </div>
        )}
        {owner && <div className="ax-handoff-swimlanes__card"><p>{mark(owner, 16)}<b className="ax-cut" dir="auto">{owner.name}</b></p>{owner.role && <div>{owner.role}</div>}{owner.description && <div dir="auto">{owner.description}</div>}<dl><div><dt>Tasks</dt><dd>{placed.filter((t) => t.lane === owner.id && t.status === "done").length} of {placed.filter((t) => t.lane === owner.id).length} done</dd></div></dl></div>}
      </Popover>
    </section>
  );
}

const css = /* css */ `
.ax-handoff-swimlanes { width: 100%; overflow: hidden; }
.ax-handoff-swimlanes__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; padding: 8px 14px; } .ax-handoff-swimlanes__head h3 { font-size: 13px; font-weight: 600; } .ax-handoff-swimlanes__head > span { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-handoff-swimlanes__scroll { overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-handoff-swimlanes__empty { padding: 28px; text-align: center; color: var(--x-muted); border-top: 1px solid var(--x-border); }
.ax-handoff-swimlanes__board { position: relative; }
.ax-handoff-swimlanes__lane { position: absolute; left: 0; right: 0; height: var(--h); border-top: 1px solid var(--x-border); }
.ax-handoff-swimlanes__lane button { position: sticky; left: 0; z-index: 3; display: flex; align-items: center; gap: 9px; width: var(--side); height: calc(var(--h) - 1px); padding: 0 10px 0 12px; background: var(--x-surface); border-right: 1px solid var(--x-border); } .ax-handoff-swimlanes__lane button:hover { background: linear-gradient(var(--x-subtle), var(--x-subtle)), var(--x-surface); } .ax .ax-handoff-swimlanes__lane button:focus-visible { outline-offset: -2px; }
.ax-handoff-swimlanes__lane button > span:not(.ax-handoff-swimlanes__logo) { display: grid; min-width: 0; font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-handoff-swimlanes__lane b { font-size: 13px; line-height: 18px; font-weight: 500; color: var(--x-ink); }
.ax-handoff-swimlanes__logo { display: grid; flex: none; } .ax-handoff-swimlanes__logo > * { width: 100%; height: 100%; }
.ax-handoff-swimlanes__lines { position: absolute; inset: 0; pointer-events: none; } .ax-handoff-swimlanes__lines path { fill: none; }
.ax-handoff-swimlanes__line { stroke: var(--x-border2); stroke-width: 1.25; stroke-dasharray: 1; animation: ax-handoff-swimlanes-draw .5s calc(var(--i) * 90ms) var(--x-ease) backwards; transition: stroke .3s; } @keyframes ax-handoff-swimlanes-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.ax-handoff-swimlanes__tip { stroke: var(--x-border2); stroke-width: 1.25; stroke-linecap: round; stroke-linejoin: round; } [data-done] > :is(.ax-handoff-swimlanes__line, .ax-handoff-swimlanes__tip) { stroke: var(--x-faint); } [data-off] { opacity: .4; }
.ax-handoff-swimlanes__light { stroke: var(--c); stroke-width: 2.5; stroke-linecap: round; stroke-dasharray: .2 1.2; stroke-dashoffset: .2; animation: ax-handoff-swimlanes-light 1.8s linear infinite; } @keyframes ax-handoff-swimlanes-light { to { stroke-dashoffset: -1; } }
.ax-handoff-swimlanes__task { position: absolute; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 5px; padding: 0 9px; border-radius: 8px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); font-size: 12px; font-weight: 500; animation: ax-in .4s calc(var(--i) * 90ms) var(--x-ease) backwards; transition: box-shadow .2s, background-color .2s; }
.ax-handoff-swimlanes__task svg { flex: none; } .ax-handoff-swimlanes__words { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 15px; text-align: center; overflow-wrap: anywhere; } .ax-handoff-swimlanes__task:hover, .ax-handoff-swimlanes__task[aria-expanded="true"] { box-shadow: 0 0 0 1px var(--x-faint); }
.ax-handoff-swimlanes__task[data-status="queued"][data-kind="task"] { color: var(--x-muted); box-shadow: 0 0 0 1px var(--x-border); } .ax-handoff-swimlanes__task[data-status="skipped"] { color: var(--x-faint); text-decoration: line-through; box-shadow: 0 0 0 1px var(--x-border); }
.ax-handoff-swimlanes__task[data-status="done"] svg { color: var(--x-green); } .ax-handoff-swimlanes__task[data-status="failed"] { color: var(--x-red); box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-red) 55%, transparent); }
.ax-handoff-swimlanes__task[data-status="active"] { background: color-mix(in srgb, var(--c) 7%, var(--x-surface)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--c) 60%, transparent); }
.ax-handoff-swimlanes__task[data-kind="start"], .ax-handoff-swimlanes__task[data-kind="end"] { padding: 0; border-radius: 50%; color: var(--x-muted); } .ax-handoff-swimlanes__task[data-kind="end"] i { width: 12px; height: 12px; border-radius: 50%; background: var(--x-border2); } .ax-handoff-swimlanes__task[data-kind="end"][data-status="done"] i { background: var(--x-green); }
.ax-handoff-swimlanes__task[data-kind="gate"] { padding: 0; background: none; box-shadow: none; color: var(--x-muted); } .ax-handoff-swimlanes__task[data-kind="gate"]::before { content: ""; position: absolute; inset: 4px; z-index: -1; rotate: 45deg; border-radius: 5px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); }
.ax-handoff-swimlanes__task[data-kind="gate"][data-status="waiting"] { color: var(--x-amber); } .ax-handoff-swimlanes__task[data-kind="gate"][data-status="waiting"]::before { background: color-mix(in srgb, var(--x-amber) 14%, var(--x-surface)); box-shadow: 0 0 0 1px var(--x-amber); animation: ax-handoff-swimlanes-breathe 1.8s ease-in-out infinite alternate; } @keyframes ax-handoff-swimlanes-breathe { to { box-shadow: 0 0 0 1px var(--x-amber), 0 0 0 5px color-mix(in srgb, var(--x-amber) 18%, transparent); } }
.ax-handoff-swimlanes__task[data-kind="gate"][data-status="failed"] { color: var(--x-red); }
.ax-handoff-swimlanes__card { font-size: 12px; line-height: 18px; } .ax-handoff-swimlanes__card p { display: flex; align-items: center; gap: 7px; margin: 0 0 6px; } .ax-handoff-swimlanes__card p > span:last-child:not(:nth-child(2)) { display: flex; align-items: center; gap: 6px; margin-left: auto; white-space: nowrap; opacity: .75; } .ax-handoff-swimlanes__card b { font-size: 13px; font-weight: 500; } .ax-handoff-swimlanes__card > div { opacity: .75; }
.ax-handoff-swimlanes__card dl { display: grid; gap: 3px; margin: 8px 0 0; } .ax-handoff-swimlanes__card dl > div { display: grid; grid-template-columns: 58px 1fr; } .ax-handoff-swimlanes__card dt { opacity: .65; } .ax-handoff-swimlanes__card dd { margin: 0; } .ax-handoff-swimlanes__card footer { display: flex; gap: 6px; margin-top: 12px; }
`;
