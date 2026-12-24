"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { AxButton, Icon, Live, Mark, Styles, cx, moveIndex, useInView, useLatest, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, Tag, clamp, formatDuration, toneColor } from "../lib/agent";
import { Popover } from "./popover";

export type CaseStage = { id: string; label: string };
/** `at`: when it comes in, in ms after the case opens */
export type CaseItem = { id: string; label: string; at?: number };
export type CaseTask = {
  id: string;
  /** Id of its stage */
  stage: string;
  label: string;
  /** A person's task waits for approval */
  kind: "agent" | "person" | "tool";
  /** Who does it */
  by: string;
  agentId?: string;
  color?: string;
  photo?: string;
  logo?: ReactNode;
  /** Items, tasks and milestones it waits for, all of them */
  entry?: string[];
  /** Runs only once someone plans it */
  optional?: boolean;
  /** How long it runs, in ms */
  takes?: number;
};
export type CaseMilestone = { id: string; stage: string; label: string; entry?: string[] };
export type CaseFile = { id: string; name: string; detail?: string; color?: string; stages: CaseStage[]; items?: CaseItem[]; tasks: CaseTask[]; milestones?: CaseMilestone[]; planned?: string[] };
export type CaseModelProps = {
  /** Several cases as folder tabs. Leave it out for one case given by the props below */
  cases?: CaseFile[];
  defaultCase?: string;
  onCaseChange?: (caseId: string) => void;
  /** One case: its name, on the folder's tab */
  name?: string;
  detail?: string;
  /** Side by side, in order */
  stages?: CaseStage[];
  /** The case file along the top */
  items?: CaseItem[];
  tasks?: CaseTask[];
  milestones?: CaseMilestone[];
  /** Optional tasks planned from the start */
  planned?: string[];
  /** A person's task approves itself after a moment */
  autoApprove?: boolean;
  /** Opens the case again once it is closed */
  loop?: boolean;
  onApprove?: (taskId: string) => void;
  onPlan?: (taskId: string) => void;
  /** Extra class on the root */
  className?: string;
};

const W = 172, H = 60, PILL = 28, PAD = 14, GAP = 46, ROW = 26, TAKES = 2600, TICK = 100;
const PALETTE = ["blue", "purple", "teal", "orange", "pink", "green"];
const NONE: never[] = [];

type Run = { t: number; start: Record<string, number>; done: Record<string, number>; planned: string[] };
/** One step of the clock: documents come in, tasks whose criterion holds start, finished ones are done */
function advance(file: CaseFile, run: Run, dt: number, auto: boolean): Run {
  const t = run.t + dt, start = { ...run.start }, done = { ...run.done };
  const ids = new Set([...(file.items ?? []), ...file.tasks, ...(file.milestones ?? [])].map((x) => x.id));
  const holds = (entry: string[] = []) => entry.every((id) => id in done || !ids.has(id));
  for (const item of file.items ?? []) if (!(item.id in done) && t >= (item.at ?? 0)) done[item.id] = t;
  for (const task of file.tasks) {
    if (task.id in start && !(task.id in done) && (task.kind !== "person" || auto) && t - start[task.id] >= Math.max(TICK, task.takes ?? TAKES)) done[task.id] = t;
    if (!(task.id in start) && (!task.optional || run.planned.includes(task.id)) && holds(task.entry)) start[task.id] = t;
  }
  for (const m of file.milestones ?? []) if (!(m.id in done) && holds(m.entry)) done[m.id] = t;
  return { t, start, done, planned: run.planned };
}
const fresh = (file: CaseFile): Run => advance(file, { t: 0, start: {}, done: {}, planned: file.planned ?? [] }, 0, false);
const closed = (file: CaseFile, run: Run) => file.tasks.every((t) => t.id in run.done || (t.optional && !run.planned.includes(t.id))) && (file.items ?? []).every((i) => i.id in run.done);

export function CaseModel({ cases, defaultCase, onCaseChange, name = "Case", detail, stages = NONE, items, tasks = NONE, milestones, planned, autoApprove = true, loop = true, onApprove, onPlan, className }: CaseModelProps) {
  const files = useMemo<CaseFile[]>(() => (cases?.length ? cases : [{ id: "case", name, detail, stages, items, tasks, milestones, planned }]), [cases, name, detail, stages, items, tasks, milestones, planned]);
  const [active, setActive] = useState(defaultCase ?? files[0].id);
  const file = files.find((f) => f.id === active) ?? files[0];
  const [run, setRun] = useState<Run>(() => fresh(file));
  const [paused, setPaused] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [news, setNews] = useState("");
  const [edge, setEdge] = useState({ left: false, right: false });
  const root = useRef<HTMLDivElement>(null), scroller = useRef<HTMLDivElement>(null), tabs = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const seen = useInView(root);
  const width = useWidth(scroller, 720);
  const plan = useMemo(() => layout(file), [file]);
  const scale = clamp(width / plan.width, 0.8, 1);
  const end = closed(file, run);

  const latest = useLatest({ file, autoApprove });
  const ticking = seen && !paused && !open && !end;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setRun((r) => advance(latest.current.file, r, TICK, latest.current.autoApprove)), TICK);
    return () => clearInterval(timer);
  }, [ticking, latest]);
  const restart = (next: CaseFile = file) => { setRun(fresh(next)); setOpen(null); };
  useEffect(() => {
    if (!end || !loop || paused || open || !seen || !file.tasks.length) return;
    const timer = setTimeout(() => setRun(fresh(latest.current.file)), 3200);
    return () => clearTimeout(timer);
  }, [end, loop, paused, open, seen, file, latest]);

  // What just happened, read out
  const before = useRef(run);
  useEffect(() => {
    const old = before.current;
    before.current = run;
    if (run.t <= old.t) return;
    const label = (id: string) => [...file.tasks, ...(file.items ?? []), ...(file.milestones ?? [])].find((x) => x.id === id)?.label;
    const said = [...Object.keys(run.done).filter((id) => !(id in old.done)).map((id) => `${label(id)}: ${file.items?.some((i) => i.id === id) ? "in" : file.milestones?.some((m) => m.id === id) ? "reached" : "done"}`), ...Object.keys(run.start).filter((id) => !(id in old.start)).map((id) => `${label(id)}: started`)];
    if (said.length) setNews(said.join(". "));
  }, [run, file]);

  const measure = () => {
    const el = scroller.current;
    if (el) setEdge((old) => { const next = { left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }; return old.left === next.left && old.right === next.right ? old : next; });
  };
  useEffect(measure, [width, plan]);
  const pick = (next: CaseFile) => { if (next === file) return; setActive(next.id); restart(next); onCaseChange?.(next.id); };
  const tabKeys = (e: KeyboardEvent) => {
    const to = moveIndex(e.key, files.indexOf(file), files.length);
    if (to === null || /Up|Down/.test(e.key)) return;
    e.preventDefault();
    pick(files[to]);
    tabs.current?.querySelectorAll<HTMLElement>("[role=tab]")[to]?.focus();
  };
  const press = (id: string, el: HTMLElement) => { anchor.current = el; setOpen(open === id ? null : id); };
  const act = (id: string, plans: boolean) => {
    setOpen(null);
    setRun((r) => advance(file, plans ? { ...r, planned: [...r.planned, id] } : { ...r, done: { ...r.done, [id]: r.t } }, 0, false));
    (plans ? onPlan : onApprove)?.(id);
  };

  const state = (t: CaseTask) => (t.id in run.done ? "done" : t.id in run.start ? (t.kind === "person" ? "waiting" : "working") : t.optional && !run.planned.includes(t.id) ? "optional" : "next");
  const WORD = { done: "Done", working: "Working", waiting: "Needs approval", optional: "Not planned", next: "Waits for its entry" };
  const face = (t: CaseTask, i: number, on: boolean) => (t.kind === "agent" ? <PixelMark id={t.agentId ?? t.by} color={t.color ?? PALETTE[i % PALETTE.length]} size={18} active={on} /> : t.photo ? <Photo src={t.photo} name={t.by} /> : t.logo ?? <Mark name={t.by} color={t.color && toneColor(t.color)} size={18} />);
  const task = file.tasks.find((t) => t.id === open), mile = file.milestones?.find((m) => m.id === open), shown = task ?? mile;
  const entry = (shown?.entry ?? []).flatMap((id) => { const x = [...(file.items ?? []), ...file.tasks, ...(file.milestones ?? [])].find((o) => o.id === id); return x ? [x] : []; });
  const tint = (f: CaseFile) => toneColor(f.color ?? PALETTE[files.indexOf(f) % PALETTE.length]);
  const several = files.length > 1;

  return (
    <div ref={root} className={cx("ax ax-case-model", className)}>
      <Styles id="case-model" css={css} /><AgentStyles />
      <div className="ax-case-model__bar">
        <div ref={tabs} className="ax-case-model__tabs" role={several ? "tablist" : undefined} aria-label={several ? "Cases" : undefined} onKeyDown={several ? tabKeys : undefined}>
          {files.map((f, i) => {
            const inner = <><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" /></svg><bdi className="ax-cut">{f.name}</bdi></>;
            const style = { "--tint": tint(f), zIndex: f === file ? 20 : 10 - Math.abs(i - files.indexOf(file)), "--away": Math.min(3, Math.abs(i - files.indexOf(file))) } as CSSProperties;
            return several ? <button type="button" role="tab" key={f.id} aria-selected={f === file} tabIndex={f === file ? 0 : -1} title={f.detail ?? f.name} style={style} onClick={() => pick(f)}>{inner}</button> : <span key={f.id} data-on="" title={f.detail ?? f.name} style={style}>{inner}</span>;
          })}
        </div>
        <span className="ax-case-model__controls">
          <AxButton square aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused(!paused)}><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d={paused ? "M8.500 6v12l9-6z" : "M8 6h2.500v12H8zM13.500 6H16v12h-2.500z"} /></svg></AxButton>
          <AxButton square aria-label="Restart" onClick={() => restart()}><Icon name="refresh" size={14} /></AxButton>
        </span>
      </div>
      <div className="ax-case-model__folder" role={several ? "tabpanel" : undefined} aria-label={several ? file.name : undefined}>
        <div ref={scroller} className="ax-case-model__scroll" data-left={edge.left || undefined} data-right={edge.right || undefined} onScroll={() => { measure(); if (open) setOpen(null); }}>
          <div key={file.id} className="ax-case-model__plane" style={{ width: plan.width, height: plan.height, zoom: scale }}>
            {file.stages.map((s, i) => <div key={s.id} className="ax-case-model__stage" style={{ left: plan.stageX(i), top: plan.top, height: plan.height - plan.top }}><bdi className="ax-cut" title={s.label}>{s.label}</bdi></div>)}
            <svg width={plan.width} height={plan.height} aria-hidden="true">
              {plan.links.map((l) => { const on = l.from in run.done; return <g key={l.key} data-on={on || undefined}><path d={l.d} />{on && [40, 22, 9].map((n) => <path key={n} className="ax-case-model__light" d={l.d} style={{ "--size": `${n}px`, "--far": `${-l.length - 10}px` } as CSSProperties} />)}</g>; })}
            </svg>
            {!!file.items?.length && (
              <ul className="ax-case-model__items" aria-label="Case file">
                {file.items.map((x, i) => { const here = x.id in run.done; return <li key={x.id} data-in={here || undefined} data-small={plan.itemW < 74 || undefined} title={x.label} style={{ left: plan.itemX(i), width: plan.itemW }}><Icon name={here ? "file" : "calendar"} size={13} /><bdi className="ax-cut">{x.label}</bdi><span className="ax-sr">{here ? ", in" : ", not in yet"}</span></li>; })}
              </ul>
            )}
            {file.tasks.map((t, i) => {
              const at = plan.spots.get(t.id), now = state(t);
              return at && (
                <button type="button" key={t.id} className="ax-case-model__task" data-state={now} data-optional={t.optional || undefined} data-side={at.side} style={{ left: at.x, top: at.y }} aria-haspopup="dialog" aria-expanded={open === t.id} aria-label={`${t.label}, ${t.by}, ${WORD[now]}${t.optional ? ", optional" : ""}`} onClick={(e) => press(t.id, e.currentTarget)}>
                  {!!t.entry?.length && <i className="ax-case-model__gate" data-on={t.id in run.start || undefined} />}
                  {now === "working" && <i className="ax-case-model__fill" />}
                  {face(t, i, now === "working")}
                  <span><bdi className={cx("ax-cut", now === "working" && "ax-shimmer")} title={t.label}>{t.label}</bdi><small className="ax-cut">{now === "waiting" ? <em>Needs approval</em> : <span className="ax-muted">{t.by}</span>}</small></span>
                  {now === "done" && <Icon name="check" size={14} strokeWidth={2.400} />}
                </button>
              );
            })}
            {file.milestones?.map((m) => { const at = plan.spots.get(m.id), here = m.id in run.done; return at && (
              <button type="button" key={m.id} className="ax-case-model__mile" data-on={here || undefined} data-side={at.side} style={{ left: at.x, top: at.y }} aria-haspopup="dialog" aria-expanded={open === m.id} aria-label={`Milestone ${m.label}, ${here ? "reached" : "not reached"}`} onClick={(e) => press(m.id, e.currentTarget)}>
                {!!m.entry?.length && <i className="ax-case-model__gate" data-on={here || undefined} />}{here ? <Icon name="check" size={13} strokeWidth={2.600} /> : <Icon name="target" size={13} />}<bdi className="ax-cut" title={m.label}>{m.label}</bdi>
              </button>
            ); })}
            {!file.stages.length && <p className="ax-muted">Nothing planned in this case yet</p>}
          </div>
        </div>
      </div>
      {shown && (
        <Popover key={shown.id} open onClose={() => setOpen(null)} anchor={anchor as RefObject<HTMLElement>} width={248} aria-label={shown.label} dir="ltr">
          <div className="ax-case-model__card">
            <b>{shown.label}</b>
            <p className="ax-muted">{file.stages.find((s) => s.id === shown.stage)?.label}{task && ` · ${task.by}`}</p>
            {task ? <Tag tone={{ done: "green", working: "blue", waiting: "amber", optional: "gray", next: "gray" }[state(task)]}>{WORD[state(task)]}</Tag> : <Tag tone={shown.id in run.done ? "green" : "gray"}>{shown.id in run.done ? "Reached" : "Not reached"}</Tag>}
            <p className="ax-num ax-muted">{shown.id in run.done && task ? `Took ${formatDuration(run.done[shown.id] - (run.start[shown.id] ?? 0))}` : shown.id in run.start ? `Started ${formatDuration(run.start[shown.id])} into the case` : shown.id in run.done ? `Reached ${formatDuration(run.done[shown.id])} into the case` : "Not started"}</p>
            {entry.length > 0 && <ul aria-label="Waits for">{entry.map((x) => <li key={x.id} data-on={x.id in run.done || undefined}>{x.id in run.done ? <Icon name="check" size={12} strokeWidth={2.400} /> : <i />}<span className="ax-cut">{x.label}</span><span className="ax-sr">{x.id in run.done ? ", there" : ", not yet"}</span></li>)}</ul>}
            {task && state(task) === "waiting" && <AxButton tone="primary" onClick={() => act(task.id, false)}>Approve</AxButton>}
            {task && state(task) === "optional" && <AxButton tone="primary" onClick={() => act(task.id, true)}>Plan task</AxButton>}
          </div>
        </Popover>
      )}
      <Live>{news}</Live>
    </div>
  );
}

function Photo({ src, name }: { src: string; name: string }) {
  const [broken, setBroken] = useState(false);
  return broken ? <Mark name={name} size={18} /> : <img src={src} alt="" width={18} height={18} onError={() => setBroken(true)} />;
}

type Spot = { x: number; y: number; h: number; stage: number; order: number; side: "left" | "top" };
/** Where everything goes, and the connectors that run through the gaps between the cards */
function layout(file: CaseFile) {
  const items = file.items ?? [], n = Math.max(1, file.stages.length), slot = W + PAD * 2;
  const top = items.length ? 62 : 0, width = n * slot + (n - 1) * GAP;
  const stageX = (i: number) => i * (slot + GAP);
  const itemW = Math.min(150, (width - (items.length - 1) * 8) / Math.max(1, items.length)), itemX = (i: number) => i * (itemW + 8);
  const spots = new Map<string, Spot>();
  let bottom = top + 60;
  file.stages.forEach((s, i) => {
    let y = top + 38;
    [...file.tasks.filter((t) => t.stage === s.id).map((t) => ({ id: t.id, h: H })), ...(file.milestones ?? []).filter((m) => m.stage === s.id).map((m) => ({ id: m.id, h: PILL }))].forEach((x, order) => {
      if (spots.has(x.id)) return;
      spots.set(x.id, { x: stageX(i) + PAD, y, h: x.h, stage: i, order, side: "left" });
      y += x.h + ROW;
    });
    bottom = Math.max(bottom, y - ROW + PAD);
  });
  const links: { key: string; from: string; d: string; length: number }[] = [];
  for (const x of [...file.tasks, ...(file.milestones ?? [])]) {
    const b = spots.get(x.id);
    if (!b) continue;
    const from = (x.entry ?? []).filter((id) => spots.has(id) || items.some((i) => i.id === id));
    const just = from.length === 1 ? spots.get(from[0]) : undefined;
    if (just && just.stage === b.stage && just.order === b.order - 1) b.side = "top";
    from.forEach((id, k) => {
      const a = spots.get(id), y = b.y + b.h / 2, gutter = stageX(b.stage) - 12 - (k % 3) * 5, hall = top - 12 - (k % 2) * 4;
      let p: [number, number][];
      if (!a) { const cx = itemX(items.findIndex((i) => i.id === id)) + itemW / 2; p = b.stage === 0 ? [[cx, 30], [cx, hall], [stageX(0) + 5, hall], [stageX(0) + 5, y], [b.x - 5, y]] : [[cx, 30], [cx, hall], [gutter, hall], [gutter, y], [b.x - 5, y]]; }
      else if (b.side === "top") p = [[a.x + W / 2, a.y + a.h], [a.x + W / 2, b.y - 5]];
      else if (a.stage === b.stage) { const side = b.x - 9; p = [[a.x, a.y + a.h * 0.75], [side, a.y + a.h * 0.75], [side, y], [b.x - 5, y]]; }
      else if (a.stage === b.stage - 1) p = [[a.x + W, a.y + a.h / 2], [gutter, a.y + a.h / 2], [gutter, y], [b.x - 5, y]];
      else { const out = stageX(a.stage) + slot + 12, over = Math.max(6, hall); p = [[a.x + W, a.y + a.h / 2], [out, a.y + a.h / 2], [out, over], [gutter, over], [gutter, y], [b.x - 5, y]]; }
      links.push({ key: `${id}>${x.id}`, from: id, d: round(p), length: p.slice(1).reduce((sum, q, i) => sum + Math.abs(q[0] - p[i][0]) + Math.abs(q[1] - p[i][1]), 0) });
    });
  }
  return { width, height: bottom, top, stageX, itemX, itemW, spots, links };
}
/** A path of straight lines with round corners */
function round(p: [number, number][]) {
  let d = `M${p[0].join(" ")}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [ax, ay] = p[i - 1], [bx, by] = p[i], [cx, cy] = p[i + 1], r = Math.min(7, Math.hypot(bx - ax, by - ay) / 2, Math.hypot(cx - bx, cy - by) / 2);
    d += `L${bx - Math.sign(bx - ax) * r} ${by - Math.sign(by - ay) * r}Q${bx} ${by} ${bx + Math.sign(cx - bx) * r} ${by + Math.sign(cy - by) * r}`;
  }
  return `${d}L${p[p.length - 1].join(" ")}`;
}

const css = /* css */ `
.ax-case-model { width: 100%; direction: ltr; --folder: var(--x-surface); }
.ax-case-model__bar { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; }
.ax-case-model__tabs { display: flex; min-width: 0; padding-left: 10px; }
.ax-case-model__tabs > * { position: relative; display: flex; align-items: center; gap: 7px; min-width: 0; max-width: 200px; height: 32px; padding: 0 14px 0 10px; margin-left: -7px; border-radius: 10px 10px 0 0; border: 1px solid var(--x-border); border-bottom: 0; background: color-mix(in srgb, var(--x-ink) calc(3% + var(--away) * 2.5%), var(--folder)); color: var(--x-muted); font-size: 12px; font-weight: 500; transform: translateY(2px); transition: background-color .3s, transform .3s var(--x-ease), color .3s; }
.ax-case-model__tabs > :is([aria-selected="true"], [data-on]) { background: var(--folder); color: var(--x-ink); transform: translateY(1px); }
.ax-case-model__tabs > button:focus-visible { outline-offset: -3px; }
.ax-case-model__tabs svg { padding: 2px; width: 18px; height: 18px; flex: none; border-radius: 5px; color: var(--tint); background: color-mix(in srgb, var(--tint) 15%, transparent); }
.ax-case-model__controls { display: flex; flex: none; padding-bottom: 2px; }
.ax-case-model__folder { position: relative; z-index: 11; padding: 14px; border: 1px solid var(--x-border); border-radius: var(--x-rl); background: var(--folder); }
.ax-case-model__scroll { overflow: auto hidden; --l: 0px; --r: 0px; scrollbar-width: thin; mask-image: linear-gradient(90deg, transparent, #000 var(--l), #000 calc(100% - var(--r)), transparent); }
.ax-case-model__scroll[data-left] { --l: 28px; }
.ax-case-model__scroll[data-right] { --r: 28px; }
.ax-case-model__plane { position: relative; margin-inline: auto; animation: ax-case-model-fade .35s ease; }
.ax-case-model__stage { position: absolute; width: ${W + PAD * 2}px; padding: 9px ${PAD}px; border: 1px dashed var(--x-border2); border-radius: 12px; background: color-mix(in srgb, var(--x-ink) 2.5%, transparent); font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-case-model__stage bdi { display: block; }
.ax-case-model__plane > svg { position: absolute; inset: 0; }
.ax-case-model__plane > svg path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; stroke-dasharray: 2 3; transition: stroke .3s; }
.ax-case-model__plane > svg [data-on] path { stroke: color-mix(in srgb, var(--x-blue) 60%, var(--folder)); }
.ax-case-model__plane > svg [data-on] .ax-case-model__light { stroke: var(--x-blue); stroke-width: 2.5; stroke-linecap: round; opacity: 0; stroke-dasharray: var(--size) 4000; animation: ax-case-model-light .9s ease-in-out; }
.ax-case-model__items li { position: absolute; top: 0; display: flex; align-items: center; gap: 6px; height: 30px; padding: 0 9px; border-radius: 8px; border: 1px dashed var(--x-border2); color: var(--x-muted); font-size: 12px; }
.ax-case-model__items li[data-in] { border-style: solid; background: var(--x-surface); color: var(--x-ink); animation: ax-case-model-drift .5s var(--x-ease); }
.ax-case-model__items svg { flex: none; }
.ax-case-model__items li[data-small] { justify-content: center; padding: 0; }
.ax-case-model__items li[data-small] bdi { display: none; }
.ax-case-model__task { position: absolute; display: flex; align-items: center; gap: 9px; width: ${W}px; height: ${H}px; padding: 0 11px; border-radius: 10px; background: var(--x-surface); box-shadow: var(--x-shadow); transition: box-shadow .25s; }
.ax-case-model__task > span { flex: 1; min-width: 0; display: grid; }
.ax-case-model__task bdi { font-weight: 500; }
.ax-case-model__task small { font-size: 12px; line-height: 16px; }
.ax-case-model__task em { font-style: normal; font-weight: 500; color: color-mix(in srgb, var(--x-amber) 75%, var(--x-ink)); }
.ax-case-model__task img { border-radius: 50%; object-fit: cover; }
.ax-case-model__task > :is(svg, img, .ax-mark) { flex: none; position: relative; }
.ax-case-model__task > svg:last-child { color: var(--x-green); animation: ax-case-model-pop .3s var(--x-ease); }
.ax-case-model__task:is(:hover, [aria-expanded="true"]) { box-shadow: 0 0 0 1px var(--x-border2), 0 3px 10px -3px rgb(0 0 0 / .16); }
.ax-case-model__task[data-state="working"] { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--x-blue) 55%, transparent); }
.ax-case-model__task[data-state="waiting"] { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--x-amber) 65%, transparent); }
.ax-case-model__task[data-state="next"] > :not(.ax-case-model__gate) { opacity: .65; }
.ax-case-model__task[data-optional]:not([data-state="working"], [data-state="waiting"]) { box-shadow: none; outline: 1.5px dashed var(--x-border2); outline-offset: -1px; }
.ax-case-model__task[data-optional]:focus-visible { outline: 2px solid var(--x-focus); }
.ax-case-model__task[data-state="optional"] > :not(.ax-case-model__gate) { opacity: .6; }
.ax-case-model__fill { position: absolute; inset: 0; border-radius: inherit; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-blue) 20%, transparent), transparent) no-repeat 0 0 / 60% 100%; animation: ax-case-model-fill .9s ease-out both; }
[data-side="top"] > .ax-case-model__fill { background: linear-gradient(transparent, color-mix(in srgb, var(--x-blue) 20%, transparent), transparent) no-repeat 0 0 / 100% 60%; animation-name: ax-case-model-fall; }
.ax-case-model__gate { position: absolute; left: -5px; top: calc(50% - 5px); width: 10px; height: 10px; transform: rotate(45deg); border-radius: 2px; border: 1.5px solid var(--x-border2); background: var(--folder); transition: background-color .3s .5s, border-color .3s .5s; }
[data-side="top"] > .ax-case-model__gate { left: calc(50% - 5px); top: -5px; }
.ax-case-model__gate[data-on] { background: var(--x-blue); border-color: var(--x-blue); }
.ax-case-model__mile { position: absolute; display: flex; align-items: center; justify-content: center; gap: 6px; width: ${W}px; height: ${PILL}px; padding: 0 12px; border-radius: 99px; border: 1px solid var(--x-border2); background: var(--x-surface); color: var(--x-muted); font-size: 12px; font-weight: 500; }
.ax-case-model__mile[data-on] { color: color-mix(in srgb, var(--x-green) 70%, var(--x-ink)); border-color: color-mix(in srgb, var(--x-green) 45%, transparent); background: color-mix(in srgb, var(--x-green) 9%, var(--x-surface)); }
.ax-case-model__mile > svg { flex: none; }
.ax-case-model__mile[data-on] > svg { animation: ax-case-model-pop .35s var(--x-ease); }
.ax-case-model__card { display: grid; gap: 7px; justify-items: start; }
.ax-case-model__card b { font-weight: 600; }
.ax-case-model__card p { font-size: 12px; line-height: 16px; }
.ax-case-model__card ul { width: 100%; padding-top: 7px; border-top: 1px solid var(--x-border); font-size: 12px; }
.ax-case-model__card li { display: flex; align-items: center; gap: 7px; line-height: 21px; color: var(--x-muted); }
.ax-case-model__card li[data-on] { color: var(--x-ink); }
.ax-case-model__card li svg { color: var(--x-green); flex: none; }
.ax-case-model__card li i { width: 10px; height: 10px; margin: 0 1px; border-radius: 50%; border: 1.5px solid var(--x-border2); flex: none; }
@keyframes ax-case-model-fade { from { opacity: 0; } }
@keyframes ax-case-model-pop { from { transform: scale(0); } }
@keyframes ax-case-model-drift { from { opacity: 0; transform: translateY(-14px); } }
@keyframes ax-case-model-light { from { stroke-dashoffset: var(--size); opacity: .5; } 85% { opacity: .5; } to { stroke-dashoffset: var(--far); opacity: 0; } }
@keyframes ax-case-model-fill { from { background-position: -160% 0; } to { background-position: 260% 0; } }
@keyframes ax-case-model-fall { from { background-position: 0 -160%; } to { background-position: 0 260%; } }
`;
