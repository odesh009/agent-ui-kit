"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { AxButton, Icon, Styles, cx, useControllable, useReducedMotion } from "../lib/core";
import { AgentStyles, PixelMark, clamp, toneColor } from "../lib/agent";
import { DropdownMenu } from "./dropdown-menu";

export type TaskAgent = { id: string; name: string; logo?: ReactNode; color?: string };
export type TaskSubtask = {
  id: string;
  label: string;
  done?: boolean;
  /** Id of the agent on it */
  agent?: string;
  /** The agent is on it right now */
  working?: boolean;
  /** How far the working subtask is, 0–1 */
  progress?: number;
  /** What the agent is doing, short lines that take turns */
  activity?: ReactNode[];
  /** Why a try failed: the line forks here */
  retry?: string;
  /** How many times it was tried again */
  retries?: number;
};
export type AgentTaskCardProps = {
  title: string;
  /** The task's glyph, a hexagon by default */
  icon?: ReactNode;
  /** The glyph's color */
  color?: string;
  subtasks: TaskSubtask[];
  agents: TaskAgent[];
  priority?: "urgent" | "high" | "medium" | "low";
  /** Seconds the agents have worked on it */
  runtime?: number;
  /** Shown in the folded card when there is no runtime */
  status?: "todo" | "in-progress" | "in-review" | "done";
  menu?: { id: string; label: string; danger?: boolean; onSelect?: () => void }[];
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Extra class on the root */
  className?: string;
};

const ROW = 30, STEP = 13, LANES = 4, EASE = "cubic-bezier(.22,1,.36,1)";
const PRIORITY = { urgent: ["Urgent", "red", 4], high: ["High", "orange", 3], medium: ["Medium", "amber", 2], low: ["Low", "gray", 1] } as const;
const STATUS = { todo: "To do", "in-progress": "In progress", "in-review": "In review", done: "Done" };
const clock = (s: number) => { const t = Math.floor(Math.max(0, s)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60; return h ? `${h} h ${m} min` : m ? `${m} min ${t % 60} s` : `${t} s`; };

export function AgentTaskCard({ title, icon, color = "blue", subtasks, agents, priority = "medium", runtime, status = "todo", menu, open: openProp, defaultOpen = false, onOpenChange, className }: AgentTaskCardProps) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const body = useId();
  const flip = useMorph(root, inner, open, reduced);
  const toggle = (next: boolean) => { flip(); setOpen(next); };
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open || e.defaultPrevented) return;
    e.stopPropagation();
    root.current?.querySelector<HTMLElement>("[data-toggle]")?.focus();
    toggle(false);
  };

  const crew = agents.filter((a, i) => agents.findIndex((o) => o.id === a.id) === i);
  const part = (s: TaskSubtask) => (s.done ? 1 : s.working && Number.isFinite(s.progress) ? clamp(s.progress!, 0, 1) : 0);
  const share = subtasks.length ? subtasks.reduce((sum, s) => sum + part(s), 0) / subtasks.length : status === "done" ? 1 : 0;
  const percent = Math.round(share * 100), live = subtasks.some((s) => s.working && !s.done);
  const tint = share < 0.5 ? `color-mix(in oklab, var(--x-amber) ${share * 200}%, var(--x-red))` : `color-mix(in oklab, var(--x-green) ${share * 200 - 100}%, var(--x-amber))`;
  const hasTime = typeof runtime === "number" && Number.isFinite(runtime), when = hasTime ? clock(runtime) : STATUS[status];
  const [word, tone, level] = PRIORITY[priority] ?? PRIORITY.medium;

  const signal = <svg data-flip="signal" viewBox="0 0 16 12" width="16" height="12" aria-hidden="true" style={{ color: toneColor(tone) }}>{[0, 1, 2, 3].map((i) => <rect key={i} x={i * 4} y={8 - i * 2.600} width="2.600" height={4 + i * 2.600} rx="1" fill="currentColor" opacity={i < level ? 1 : 0.22} />)}</svg>;
  const watch = <svg data-flip="clock" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.750" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.500" /><path d="M12 7.500V12l3 2" /></svg>;
  const face = (a: TaskAgent, active = false) => <span className="ax-agent-task-card__face" aria-hidden="true" style={{ color: a.color }}>{a.logo ?? <PixelMark id={a.id} color={a.color} size={14} active={active} />}</span>;
  const name = `${title}, ${percent}% done, ${word.toLowerCase()} priority, ${hasTime ? `runtime ${when}` : when.toLowerCase()}${crew.length ? `, ${crew.map((a) => a.name).join(", ")}` : ""}. Show details`;

  return (
    <div ref={root} className={cx("ax ax-card ax-agent-task-card", className)} data-open={open || undefined} onKeyDown={keys}>
      <Styles id="agent-task-card" css={css} /><AgentStyles />
      <div ref={inner} className="ax-agent-task-card__inner">
        <div className="ax-agent-task-card__head">
          <span className="ax-agent-task-card__glyph" aria-hidden="true" style={{ "--tint": toneColor(color) } as CSSProperties}>{icon ?? <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2.500l8.200 4.750v9.500L12 21.500l-8.200-4.750v-9.500z" /></svg>}</span>
          <button type="button" data-toggle="" className="ax-cut" aria-expanded={open} aria-controls={open ? body : undefined} aria-label={open ? undefined : name} title={title} onClick={() => toggle(!open)}>{title}</button>
          <span className="ax-agent-task-card__bar" role="img" aria-label={`${percent}% done`}><i data-live={live || undefined} style={{ width: `${share * 100}%`, backgroundColor: tint }} /></span>
          <span className="ax-num ax-muted" aria-hidden="true">{percent}%</span>
          {!!menu?.length && <DropdownMenu align="end" aria-label={`Actions for ${title}`} items={menu.map(({ label, danger, onSelect }) => ({ label, danger, onSelect }))} trigger={({ triggerProps }) => <AxButton square aria-label="More" {...triggerProps}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.500" /><circle cx="12" cy="12" r="1.500" /><circle cx="18" cy="12" r="1.500" /></svg></AxButton>} />}
        </div>
        {!open ? (
          <div className="ax-agent-task-card__meta ax-muted">
            {signal}<span>{word}</span>{hasTime && watch}<span className="ax-num" data-time="">{when}</span>
            <span className="ax-agent-task-card__stack">{crew.slice(0, 3).map((a) => <span key={a.id} data-flip={`a-${a.id}`}>{face(a)}</span>)}{crew.length > 3 && <span className="ax-num">+{crew.length - 3}</span>}</span>
          </div>
        ) : (
          <div id={body}>
            <dl className="ax-agent-task-card__facts">
              <div><dt>Priority</dt><dd>{signal}<span>{word}</span></dd></div>
              <div><dt>{hasTime ? "Runtime" : "Status"}</dt><dd className="ax-num">{hasTime && watch}<span>{when}</span></dd></div>
              {crew.length > 0 && <div><dt>Agents</dt><dd>{crew.map((a) => <span key={a.id} className="ax-agent-task-card__chip" title={a.name}><span data-flip={`a-${a.id}`}>{face(a, subtasks.some((s) => s.working && !s.done && s.agent === a.id))}</span><span className="ax-cut">{a.name}</span></span>)}</dd></div>}
            </dl>
            <Trail subtasks={subtasks} crew={crew} face={face} reduced={reduced} />
          </div>
        )}
      </div>
    </div>
  );
}

function Trail({ subtasks, crew, face, reduced }: { subtasks: TaskSubtask[]; crew: TaskAgent[]; face: (a: TaskAgent, active?: boolean) => ReactNode; reduced: boolean }) {
  // Each failed try moves the rest one lane over
  let forks = 0;
  const lanes = subtasks.map((s) => { const lane = Math.min(LANES - 1, forks); if (s.retry) forks++; return lane; });
  const x = (lane: number) => 9 + lane * STEP, y = (i: number) => i * ROW + ROW / 2;
  const busy = subtasks.findIndex((s) => s.working && !s.done), wide = x(Math.max(0, ...lanes)) + 12;
  if (!subtasks.length) return <p className="ax-agent-task-card__none ax-muted">No subtasks yet</p>;
  return (
    <div className="ax-agent-task-card__trail">
      <svg width={wide} height={subtasks.length * ROW} aria-hidden="true">
        {subtasks.slice(0, -1).map((s, i) => {
          const a = x(lanes[i]), b = x(lanes[i + 1]), past = !!s.done && (!!subtasks[i + 1].done || !!subtasks[i + 1].working);
          return a === b
            ? <path key={i} data-past={past || undefined} d={`M${a} ${y(i) + 8}V${y(i + 1) - 8}`} pathLength={1} style={{ "--i": i } as CSSProperties} />
            : <g key={`${i}-fork`}><path className="ax-agent-task-card__stub" d={`M${a} ${y(i) + 8}V${y(i) + ROW * 0.85}`} /><path data-past={past || undefined} d={`M${a} ${y(i) + 8}C${a} ${y(i) + 17} ${b} ${y(i) + 12} ${b} ${y(i + 1) - 8}`} pathLength={1} style={{ "--i": i } as CSSProperties} /></g>;
        })}
      </svg>
      <ol style={{ "--wide": `${wide}px` } as CSSProperties}>
        {subtasks.map((s, i) => {
          const agent = crew.find((a) => a.id === s.agent), working = !!s.working && !s.done, tries = Math.max(s.retry ? 1 : 0, Math.floor(s.retries ?? 0) || 0);
          return (
            <li key={`${s.id}-${i}`} data-state={s.done ? "done" : working ? "working" : "next"} data-faint={(busy >= 0 && i > busy && !s.done) || undefined}>
              <i key={lanes[i]} style={{ insetInlineStart: x(lanes[i]) - 7 }} aria-hidden="true">{s.done && <Icon name="check" size={10} strokeWidth={3} />}</i>
              <span className="ax-agent-task-card__text">{working ? <Activity label={s.label} lines={s.activity} reduced={reduced} /> : <span className="ax-cut" title={s.label}>{s.label}</span>}</span>
              {tries > 0 && <span className="ax-agent-task-card__retry ax-num" title={s.retry} aria-hidden="true"><Icon key={tries} name="refresh" size={13} />{tries > 1 && tries}</span>}
              {agent && <span title={agent.name} className="ax-agent-task-card__by">{face(agent, working)}</span>}
              <span className="ax-sr">{s.done ? "Done" : working ? "In progress" : "Not started"}{agent && `, ${agent.name}`}{tries > 0 && `, retried ${tries} time${tries === 1 ? "" : "s"}${s.retry ? `: ${s.retry}` : ""}`}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Activity({ label, lines = [], reduced }: { label: string; lines?: ReactNode[]; reduced: boolean }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (lines.length < 2) return;
    const timer = setInterval(() => setAt((n) => n + 1), reduced ? 5000 : 2600);
    return () => clearInterval(timer);
  }, [lines.length, reduced]);
  if (!lines.length) return <span className="ax-cut ax-shimmer" title={label}>{label}</span>;
  return <><span className="ax-sr">{label}</span><span className="ax-cut ax-in" aria-hidden="true" title={label} key={at}><span className="ax-shimmer">{lines[at % lines.length]}</span></span></>;
}

/** One morph between the folded and the open card: everything with the same `data-flip` flies, the height follows */
function useMorph(root: RefObject<HTMLElement | null>, inner: RefObject<HTMLElement | null>, open: boolean, reduced: boolean) {
  const before = useRef<{ height: number; spots: Map<string, DOMRect> } | null>(null);
  const parts = () => [...(root.current?.querySelectorAll<HTMLElement>("[data-flip]") ?? [])];
  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old || reduced || !root.current || !inner.current) return;
    const timing = { duration: 420, easing: EASE };
    root.current.animate([{ height: `${old.height}px`, overflow: "clip" }, { height: `${inner.current.offsetHeight}px`, overflow: "clip" }], timing);
    for (const el of parts()) {
      const from = old.spots.get(el.dataset.flip!), to = el.getBoundingClientRect();
      if (from && to.width) el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], timing);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return () => { before.current = { height: root.current?.offsetHeight ?? 0, spots: new Map(parts().map((el) => [el.dataset.flip!, el.getBoundingClientRect()])) }; };
}

const css = /* css */ `
.ax-agent-task-card { position: relative; width: 100%; max-width: 380px; container-type: inline-size; }
.ax-agent-task-card:not([data-open]):hover { background: color-mix(in srgb, var(--x-ink) 2%, var(--x-surface)); }
.ax-agent-task-card__inner { padding: 12px; }
.ax-agent-task-card__head { display: flex; align-items: center; gap: 8px; height: 24px; }
.ax-agent-task-card__head [data-toggle] { flex: 1; font-weight: 600; border-radius: 4px; }
.ax-agent-task-card:not([data-open]) [data-toggle]::after { content: ""; position: absolute; inset: 0; border-radius: var(--x-rl); }
.ax-agent-task-card:not([data-open]) [data-toggle]:focus-visible { outline: 0; }
.ax-agent-task-card:not([data-open]) [data-toggle]:focus-visible::after { outline: 2px solid var(--x-focus); outline-offset: 1px; }
.ax-agent-task-card__head .ax-num { min-width: 30px; font-size: 12px; text-align: end; }
.ax-agent-task-card__head > :not([data-toggle]):last-child:not(.ax-num) { position: relative; z-index: 1; margin: -2px -4px -2px -2px; }
.ax-agent-task-card__glyph { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: 7px; color: var(--tint); background: color-mix(in srgb, var(--tint) 14%, transparent); }
.ax-agent-task-card__bar { width: 72px; height: 4px; flex: none; border-radius: 9px; overflow: hidden; background: color-mix(in srgb, var(--x-ink) 9%, transparent); }
.ax-agent-task-card__bar i { display: block; height: 100%; border-radius: 9px; transition: width .5s var(--x-ease), background-color .5s; }
.ax-agent-task-card__bar i[data-live] { background-image: linear-gradient(90deg, transparent 30%, rgb(255 255 255 / .45) 50%, transparent 70%); background-size: 220% 100%; animation: ax-agent-task-card-sheen 2.2s linear infinite; }
.ax-agent-task-card__meta { display: flex; align-items: center; gap: 6px; height: 20px; margin-top: 8px; padding-inline-start: 4px; font-size: 12px; white-space: nowrap; }
.ax-agent-task-card__meta > span + svg, .ax-agent-task-card__meta > span + [data-time] { margin-inline-start: 8px; }
.ax-agent-task-card__stack { display: flex; align-items: center; margin-inline-start: auto; }
.ax-agent-task-card__stack > [data-flip] { border-radius: 6px; background: var(--x-surface); box-shadow: 0 0 0 1.5px var(--x-surface); }
.ax-agent-task-card__stack > * + * { margin-inline-start: -4px; }
.ax-agent-task-card__stack > .ax-num { margin-inline-start: 5px; }
.ax-agent-task-card__face { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 6px; background: var(--x-subtle); }
.ax-agent-task-card__face > * { max-width: 14px; max-height: 14px; }
.ax-agent-task-card__facts { display: grid; gap: 6px; margin: 12px 0 10px; padding-bottom: 10px; border-bottom: 1px solid var(--x-border); font-size: 12px; }
.ax-agent-task-card__facts > div { display: grid; grid-template-columns: 76px 1fr; align-items: start; }
.ax-agent-task-card__facts dt { padding-inline-start: 4px; color: var(--x-muted); }
.ax-agent-task-card__facts dd { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; min-height: 20px; min-width: 0; }
.ax-agent-task-card__facts :is(dt, dd > span:not([data-flip]):not(.ax-agent-task-card__chip), .ax-agent-task-card__chip > .ax-cut) { animation: ax-in .4s var(--x-ease); }
.ax-agent-task-card__chip { display: inline-flex; align-items: center; gap: 4px; max-width: 130px; height: 20px; padding-inline: 1px 7px; border-radius: 6px; background: var(--x-subtle); }
.ax-agent-task-card__trail { position: relative; margin-bottom: -4px; }
.ax-agent-task-card__trail svg path { fill: none; }
.ax-agent-task-card__trail > svg { position: absolute; top: 0; inset-inline-start: 0; }
.ax-agent-task-card__trail > svg path { stroke: var(--x-border2); stroke-width: 1.5; }
.ax-agent-task-card__trail > svg path[pathLength] { stroke-dasharray: 1; animation: ax-agent-task-card-draw .3s calc(var(--i) * 40ms) ease-out both; }
.ax-agent-task-card__trail > svg path[data-past] { stroke: var(--x-green); }
.ax-agent-task-card__trail > svg .ax-agent-task-card__stub { mask-image: linear-gradient(#000, transparent); stroke-dasharray: 2 3; opacity: .7; }
.ax-agent-task-card:dir(rtl) .ax-agent-task-card__trail > svg { transform: scaleX(-1); }
.ax-agent-task-card__trail li { position: relative; display: flex; align-items: center; gap: 8px; height: ${ROW}px; padding-inline-start: var(--wide); animation: ax-in .4s var(--x-ease); transition: opacity .3s; }
.ax-agent-task-card__trail li > i { position: absolute; display: grid; place-items: center; width: 14px; height: 14px; border-radius: 50%; animation: ax-agent-task-card-pop .35s var(--x-ease); box-shadow: inset 0 0 0 1.5px var(--x-border2); background: var(--x-surface); }
.ax-agent-task-card__trail [data-state="done"] > i { background: var(--x-green); color: var(--x-surface); box-shadow: none; }
.ax-agent-task-card__trail [data-state="working"] > i { box-shadow: none; border: 2px solid color-mix(in srgb, var(--x-blue) 22%, transparent); border-top-color: var(--x-blue); animation: ax-spin .9s linear infinite; }
.ax-agent-task-card__trail [data-state="done"] .ax-cut { color: var(--x-muted); }
.ax-agent-task-card__trail [data-faint] { opacity: .55; }
.ax-agent-task-card__text { flex: 1; display: grid; min-width: 0; }
.ax-agent-task-card__retry { display: inline-flex; align-items: center; gap: 3px; flex: none; color: var(--x-muted); font-size: 11.5px; }
.ax-agent-task-card__retry svg { animation: ax-spin .7s var(--x-ease) 1; }
.ax-agent-task-card__by { flex: none; }
.ax-agent-task-card__none { padding: 6px 4px; font-size: 12px; }
@keyframes ax-agent-task-card-sheen { from { background-position: 120% 0; } to { background-position: -100% 0; } }
@keyframes ax-agent-task-card-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-task-card-pop { from { transform: scale(0); } }
@container (max-width: 250px) { .ax-agent-task-card__bar { display: none; } .ax-agent-task-card__facts > div { grid-template-columns: 62px 1fr; } }
`;
