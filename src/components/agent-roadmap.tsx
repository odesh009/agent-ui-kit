"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, clamp } from "../lib/agent";
import { AxButton, Icon, Styles, cx, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type RoadmapHealth = "on-track" | "at-risk" | "off-track" | "waiting" | "done";
export type RoadmapLane = {
  id: string;
  name: string;
  /** Who carries it */
  agent: { id: string; name: string; color?: string };
  /** YYYY-MM-DD */
  start: string;
  /** YYYY-MM-DD */
  target: string;
  /** 0 to 1 */
  progress: number;
  /** When it will really land, YYYY-MM-DD; after the target it draws a dashed tail */
  projected?: string;
  /** "1,002 of 1,284 repos" */
  progressLabel?: string;
  /** How much was done at the end of each week since start, 0 to 1 */
  history?: number[];
  /** Worked out from progress, target and projected when left out */
  health?: RoadmapHealth;
  /** What it does right now */
  status?: string;
  /** An agent is on it right now */
  working?: boolean;
  /** Something a person has to do */
  needs?: { text: string; action?: string } | string;
  /** Ids of the lanes it waits on */
  after?: string | string[];
  milestones?: { date: string; label: string }[];
  icon?: ReactNode;
};
export type AgentRoadmapProps = {
  /** Top to bottom */
  lanes: RoadmapLane[];
  /** First day shown, YYYY-MM-DD; a week before all lanes when left out */
  from?: string;
  /** Last day shown */
  to?: string;
  /** Where the blue line is; the real today when left out */
  today?: string;
  /** In a day view, a dashed line every this many days */
  grid?: number;
  /** The button next to what needs you */
  onAction?: (lane: RoadmapLane) => void;
  /** A lane was clicked */
  onOpen?: (lane: RoadmapLane) => void;
  className?: string;
};

const DAY = 86_400_000, ROW = 58, HEAD = 46;
const day = (s?: string) => { const m = s && /^(\d{4})-(\d\d)-(\d\d)/.exec(s); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : NaN; };
const show = (d: number, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(d * DAY);
const HEALTH: Record<RoadmapHealth, [string, string]> = { "on-track": ["On track", "green"], "at-risk": ["At risk", "amber"], "off-track": ["Off track", "red"], waiting: ["Needs you", "amber"], done: ["Done", "gray"] };
const late = (days: number) => (days >= 14 ? `${Math.round(days / 7)} weeks late` : `${days} ${days === 1 ? "day" : "days"} late`);

export function AgentRoadmap({ lanes: given, from, to, today: todayProp, grid, onAction, onOpen, className }: AgentRoadmapProps) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null), scroller = useRef<HTMLDivElement>(null), anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(root, 720) - 2;
  const [real, setReal] = useState<number>(NaN), [open, setOpen] = useState<string | null>(null), [tab, setTab] = useState(0), [edge, setEdge] = useState({ left: false, right: false });
  useEffect(() => { const d = new Date(); setReal(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); }, []);
  const today = todayProp ? day(todayProp) : real;
  const lanes = given.filter((l, i) => given.findIndex((o) => o.id === l.id) === i && !Number.isNaN(day(l.start)) && !Number.isNaN(day(l.target))).map((l) => {
    const start = day(l.start), target = Math.max(start, day(l.target)), projected = day(l.projected), end = Math.max(target, Number.isNaN(projected) ? target : projected), progress = clamp(Number.isFinite(l.progress) ? l.progress : 0, 0, 1), over = end - target;
    const health: RoadmapHealth = l.needs ? "waiting" : l.health ?? (progress >= 1 ? "done" : over > 7 || today > target ? "off-track" : over > 0 ? "at-risk" : "on-track");
    return { ...l, raw: l, s: start, t: target, end, progress, over, health };
  });
  const first = Number.isNaN(day(from)) ? Math.min(...lanes.map((l) => l.s)) - 7 : day(from), final = Math.max(first + 7, Number.isNaN(day(to)) ? Math.max(...lanes.map((l) => l.end)) + 7 : day(to));
  const days = lanes.length ? final - first + 1 : 1, daily = days <= 56, px = Math.max(daily ? 24 : 7, width / days), W = days * px, H = HEAD + lanes.length * ROW + 10, x = (d: number) => (d - first) * px;
  const ticks = Array.from({ length: lanes.length ? days : 0 }, (_, i) => first + i), date = (d: number) => new Date(d * DAY), months = ticks.filter((d, i) => !i || date(d).getUTCDate() === 1);

  const edges = () => { const el = scroller.current; if (el) setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 }); };
  useEffect(() => { const el = scroller.current; if (el && !Number.isNaN(today)) el.scrollLeft = Math.max(0, x(today) - el.clientWidth * 0.4); edges(); }, [Number.isNaN(today), W > width]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(edges, [W, width]); // eslint-disable-line react-hooks/exhaustive-deps
  const bars = () => [...(scroller.current?.querySelectorAll<HTMLElement>("[data-lane]") ?? [])];
  const toggle = (l: (typeof lanes)[number], el: HTMLElement) => { anchor.current = el; if (open !== l.id) onOpen?.(l.raw); setOpen(open === l.id ? null : l.id); };
  const keys = (e: KeyboardEvent, i: number) => {
    const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? lanes.length - 1 : -1; if (to < 0 || to >= lanes.length) return;
    e.preventDefault(); const el = bars()[to]; el?.focus(); if (open !== null && el) { anchor.current = el; setOpen(lanes[to].id); }
  };
  const seek = (l: (typeof lanes)[number]) => { const el = scroller.current; if (!el) return; const at = x(l.s); if (at < el.scrollLeft + 16 || at > el.scrollLeft + el.clientWidth - 80) el.scrollLeft = Math.max(0, at - 32); };
  const current = lanes.find((l) => l.id === open);

  const pace = (l: (typeof lanes)[number]) => {
    const points = (l.history ?? []).filter(Number.isFinite).map((v, i) => [l.s + (i + 1) * 7, clamp(v, 0, 1)] as const); if (points.length < 2) return null;
    const span = Math.max(1, l.end - l.s), X = (d: number) => clamp((d - l.s) / span, 0, 1) * 226 + 4, Y = (v: number) => 56 - v * 48, tip = points[points.length - 1];
    return <svg viewBox="0 0 234 62" width="100%" role="img" aria-label={`Pace: ${points.map((p) => `${Math.round(p[1] * 100)}%`).join(", ")} at the end of each week, lands ${show(l.end)}`}><path d="M4 8H230" className="ax-agent-roadmap__goal" /><path d={`M${X(l.t)} 4V58`} className="ax-agent-roadmap__goal" /><path d={`M${X(l.s)} ${Y(0)}${points.map((p) => `L${X(p[0])} ${Y(p[1])}`).join("")}`} /><path d={`M${X(tip[0])} ${Y(tip[1])}L${X(l.end)} ${Y(1)}`} strokeDasharray="3 4" data-late={l.over > 0 || undefined} /><circle cx={X(tip[0])} cy={Y(tip[1])} r="3" /></svg>;
  };
  return (
    <div ref={root} className={cx("ax ax-agent-roadmap", className)}>
      <Styles id="agent-roadmap" css={css} /><AgentStyles />
      <div className="ax-card ax-agent-roadmap__card" data-left={edge.left || undefined} data-right={edge.right || undefined}>
        {!lanes.length ? <p className="ax-agent-roadmap__empty">Nothing planned yet</p> :
          <div ref={scroller} className="ax-agent-roadmap__scroll" dir="ltr" onScroll={edges}>
            <div className="ax-agent-roadmap__sheet" data-open={open !== null || undefined} style={{ width: W, height: H }}>
              <div aria-hidden="true" className="ax-agent-roadmap__calendar">
                {months.map((d, i) => { const room = ((months[i + 1] ?? final + 1) - d) * px; return <span key={`m${d}`} data-month style={{ left: x(d), width: room }}><b>{room > 34 ? show(d, room > 110 ? { month: "long", year: "numeric" } : { month: "short" }) : ""}</b></span>; })}
                {ticks.map((d) => { const weekday = date(d).getUTCDay(), number = daily ? px >= 22 : weekday === 1; return number && <span key={d} data-off={(daily && (weekday === 0 || weekday === 6)) || undefined} data-day={daily || undefined} className="ax-num" style={{ left: x(d), width: daily ? px : px * 7 }}>{date(d).getUTCDate()}</span>; })}
                {daily && grid && grid > 0 && ticks.filter((d, i) => i && i % Math.round(grid) === 0 && !months.some((m) => Math.abs(m - d) < 2)).map((d) => <i key={`g${d}`} style={{ left: x(d) }} />)}
                {today >= first && today <= final && <em style={{ left: x(today) + px / 2 }}><span>{show(today)}</span></em>}
              </div>
              <svg aria-hidden="true">
                {lanes.flatMap((l, i) => [l.after ?? []].flat().map((id) => { const k = lanes.findIndex((o) => o.id === id); if (k < 0 || k === i) return null; const a = lanes[k], x1 = x(a.end + 1), y1 = HEAD + k * ROW + 39, x2 = x(l.s), y2 = HEAD + i * ROW + 39, pull = Math.max(18, Math.min(60, Math.abs(x2 - x1) / 2));
                  return <g key={`${id}${l.id}`} data-dim={(open !== null && open !== l.id && open !== id) || undefined}><path d={`M${x1} ${y1}C${x1 + pull} ${y1} ${x2 - pull} ${y2} ${x2 - 3} ${y2}`} pathLength={1} /><path d={`M${x2 - 7} ${y2 - 4}l4 4l-4 4`} /></g>; }))}
              </svg>
              <ul>
                {lanes.map((l, i) => { const [word, tone] = HEALTH[l.health], w = (l.t - l.s + 1) * px, full = (l.end - l.s + 1) * px, done = l.progress * w;
                  return <li key={l.id} style={{ top: HEAD + i * ROW, "--i": i } as CSSProperties} data-dim={(open !== null && open !== l.id) || undefined}>
                    <button type="button" data-lane id={`${uid}${l.id}`} tabIndex={i === Math.min(tab, lanes.length - 1) ? 0 : -1} aria-expanded={open === l.id} aria-haspopup="dialog" style={{ left: x(l.s), width: Math.max(full, 44) }} onFocus={() => { setTab(i); seek(l); }} onKeyDown={(e) => keys(e, i)} onClick={(e) => toggle(l, e.currentTarget)}
                      aria-label={`${l.name}, ${word}, ${Math.round(l.progress * 100)}% done, ${l.agent.name}, target ${show(l.t)}${l.over ? `, ${late(l.over)}` : ""}`}>
                      <span className="ax-agent-roadmap__name" style={{ maxWidth: Math.max(full, Math.min(240, W - x(l.s))) }}><PixelMark id={l.agent.id} color={l.agent.color} size={13} active={l.working} />{l.icon}<b className="ax-cut" dir="auto">{l.name}</b>{(l.health === "waiting" || l.health === "off-track" || l.health === "at-risk") && <Tag tone={tone}>{l.over && l.health !== "waiting" ? late(l.over) : word}</Tag>}</span>
                      <span className="ax-agent-roadmap__bar" style={{ width: w }} data-health={l.health}><i data-working={l.working || undefined} style={{ width: done }} /></span>
                      {l.over > 0 && <span className="ax-agent-roadmap__tail" style={{ left: w, width: l.over * px }} />}
                      {l.milestones?.map((m, k) => { const at = day(m.date); return !Number.isNaN(at) && at >= l.s && at <= l.end && <span key={k} className="ax-agent-roadmap__stone" title={`${m.label}, ${show(at)}`} data-past={at <= today || undefined} style={{ left: (at - l.s + 0.5) * px }} />; })}
                    </button></li>; })}
              </ul>
            </div>
          </div>}
      </div>
      <Popover open={!!current} anchor={anchor} onClose={() => setOpen(null)} width={264} aria-label={current?.name}>
        {current && <div className="ax-agent-roadmap__info"><div className="ax-agent-roadmap__head"><PixelMark id={current.agent.id} color={current.agent.color} size={16} active={current.working} /><span>{current.agent.name}</span><Tag tone={HEALTH[current.health][1]}>{HEALTH[current.health][0]}</Tag></div>
          <b dir="auto">{current.name}</b>{current.status && <p>{current.status}</p>}
          {current.needs && <div className="ax-agent-roadmap__needs"><Icon name="alert" size={14} /><span>{typeof current.needs === "string" ? current.needs : current.needs.text}</span>{onAction && <AxButton tone="secondary" onClick={() => { setOpen(null); onAction(current.raw); }}>{(typeof current.needs === "object" && current.needs.action) || "Open"}</AxButton>}</div>}
          {pace(current)}
          <dl><div><dt>Progress</dt><dd className="ax-num">{Math.round(current.progress * 100)}%{current.progressLabel ? `, ${current.progressLabel}` : ""}</dd></div><div><dt>Planned</dt><dd className="ax-num">{show(current.s)} – {show(current.t)}</dd></div>{current.over > 0 && <div><dt>Lands</dt><dd className="ax-num" data-late>{show(current.end)}, {late(current.over)}</dd></div>}{[current.after ?? []].flat().some((id) => lanes.some((l) => l.id === id)) && <div><dt>Waits on</dt><dd>{[current.after ?? []].flat().map((id) => lanes.find((l) => l.id === id)?.name).filter(Boolean).join(", ")}</dd></div>}{current.milestones?.map((m, k) => !Number.isNaN(day(m.date)) && <div key={k}><dt>{m.label}</dt><dd className="ax-num">{show(day(m.date))}</dd></div>)}</dl></div>}
      </Popover>
    </div>
  );
}

const css = /* css */ `
.ax-agent-roadmap { width: 100%; container-type: inline-size; }
.ax-agent-roadmap__card { position: relative; overflow: hidden; }
.ax-agent-roadmap__card::before, .ax-agent-roadmap__card::after { content: ""; position: absolute; z-index: 4; top: 0; bottom: 0; left: 0; width: 28px; opacity: 0; background: linear-gradient(90deg, var(--x-surface), transparent); pointer-events: none; transition: opacity .2s; }
.ax-agent-roadmap__card::after { left: auto; right: 0; transform: scaleX(-1); }
.ax-agent-roadmap__card[data-left]::before, .ax-agent-roadmap__card[data-right]::after { opacity: 1; }
.ax-agent-roadmap .ax-agent-roadmap__empty { padding: 28px; text-align: center; color: var(--x-muted); }
.ax-agent-roadmap__scroll { overflow: auto hidden; scrollbar-width: none; }
.ax-agent-roadmap__sheet { position: relative; }
.ax-agent-roadmap__calendar > span { position: absolute; top: 24px; font-size: 11px; line-height: 16px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-roadmap__calendar > span:not([data-month]) { padding-left: 4px; }
.ax-agent-roadmap__calendar > span[data-day] { padding: 0; text-align: center; }
.ax-agent-roadmap__calendar > span[data-off] { color: var(--x-faint); }
.ax-agent-roadmap__calendar > span[data-month] { top: 0; bottom: 0; border-left: 1px solid var(--x-border); }
.ax-agent-roadmap__calendar > span[data-month]:first-child { border: 0; }
.ax-agent-roadmap__calendar b { position: sticky; left: 8px; display: inline-block; padding: 6px 8px 0; font-size: 12px; font-weight: 550; color: var(--x-ink); }
.ax-agent-roadmap__calendar > i { position: absolute; top: 42px; bottom: 0; border-left: 1px dashed var(--x-border); }
.ax-agent-roadmap__calendar em { position: absolute; z-index: 1; top: 34px; bottom: 0; width: 1.5px; margin-left: -.75px; font-style: normal; background: var(--x-blue); }
.ax-agent-roadmap__calendar em span { position: absolute; top: -12px; left: 0; padding: 0 6px; border-radius: 8px; font-size: 11px; line-height: 16px; font-weight: 550; white-space: nowrap; color: #fff; background: var(--x-blue); transform: translateX(-50%); }
.ax-agent-roadmap__sheet > svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ax-agent-roadmap__sheet > svg path { fill: none; stroke: var(--x-faint); stroke-width: 1.25; stroke-linecap: round; }
.ax-agent-roadmap__sheet > svg path[pathLength] { stroke-dasharray: 1; animation: ax-agent-roadmap-draw .6s var(--x-ease) .7s backwards; }
.ax-agent-roadmap__sheet [data-dim] { opacity: .3; }
.ax-agent-roadmap__sheet li { position: absolute; left: 0; height: 58px; transition: opacity .2s; }
.ax-agent-roadmap__sheet li > button { position: absolute; top: 5px; display: flex; align-items: flex-start; height: 48px; text-align: left; border-radius: var(--x-rs); }
.ax-agent-roadmap__sheet li > button:focus-visible { outline-offset: 2px; }
.ax-agent-roadmap__name { position: sticky; left: 10px; z-index: 1; flex: none; display: flex; align-items: center; gap: 6px; width: max-content; height: 22px; padding-right: 6px; border-radius: var(--x-rs); background: var(--x-surface); font-size: 12px; animation: ax-agent-roadmap-fade .35s ease calc(250ms + var(--i) * 70ms) backwards; }
.ax-agent-roadmap__name b { font-weight: 550; }
.ax-agent-roadmap .ax-agent-roadmap__name .ax-tag { height: 18px; line-height: 18px; padding: 0 5px; }
.ax-agent-roadmap__bar { position: absolute; left: 0; top: 24px; height: 20px; overflow: hidden; border-radius: 6px; background: color-mix(in srgb, var(--x-blue) 15%, var(--x-surface)); animation: ax-agent-roadmap-grow .5s var(--x-ease) calc(var(--i) * 70ms) backwards; transform-origin: left; }
.ax-agent-roadmap__bar i { position: absolute; inset: 0 auto 0 0; background: color-mix(in srgb, var(--x-blue) 82%, var(--x-surface)); transition: width .5s var(--x-ease); }
.ax-agent-roadmap__bar[data-health="done"] { background: var(--x-subtle); }
.ax-agent-roadmap__bar[data-health="done"] i { background: var(--x-faint); }
.ax-agent-roadmap__bar i[data-working] { overflow: hidden; box-shadow: 0 0 9px 1px var(--x-blue); }
.ax-agent-roadmap__bar i[data-working]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgb(255 255 255 / .4), transparent); animation: ax-agent-roadmap-run 2.4s ease-in-out infinite; }
.ax-agent-roadmap li > button:is(:hover, [aria-expanded="true"]) .ax-agent-roadmap__bar { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--x-blue) 45%, transparent); }
.ax-agent-roadmap__tail { position: absolute; top: 24px; height: 20px; border: 1.5px dashed var(--aui-pink, #e0559b); border-left: 0; border-radius: 0 6px 6px 0; background: color-mix(in srgb, var(--aui-pink, #e0559b) 8%, transparent); animation: ax-agent-roadmap-fade .4s ease .6s backwards; }
.ax-agent-roadmap__stone { position: absolute; top: 30px; width: 8px; height: 8px; margin-left: -4px; border-radius: 2px; background: var(--x-surface); box-shadow: 0 0 0 1.5px var(--x-ink); transform: rotate(45deg); }
.ax-agent-roadmap__stone[data-past] { background: var(--x-ink); box-shadow: 0 0 0 1.5px var(--x-surface); }
.ax-agent-roadmap__info { display: grid; gap: 7px; font-size: 12px; line-height: 18px; }
.ax-agent-roadmap__info > b { font-size: 13px; font-weight: 550; }
.ax-agent-roadmap__info > p { color: var(--x-muted); }
.ax-agent-roadmap__head { display: flex; align-items: center; gap: 7px; }
.ax-agent-roadmap__head .ax-tag { margin-left: auto; }
.ax-agent-roadmap__needs { display: flex; align-items: center; gap: 7px; padding: 7px 8px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-amber) 11%, transparent); }
.ax-agent-roadmap__needs svg { flex: none; color: var(--x-amber); }
.ax-agent-roadmap__needs span { flex: 1; }
.ax-agent-roadmap .ax-agent-roadmap__needs .ax-btn { height: 26px; font-size: 12px; }
.ax-agent-roadmap__info > svg path { fill: none; stroke: var(--x-blue); stroke-width: 1.5; }
.ax-agent-roadmap__info > svg path[data-late] { stroke: var(--aui-pink, #e0559b); }
.ax-agent-roadmap__info > svg .ax-agent-roadmap__goal { stroke: var(--x-border2); stroke-width: 1; }
.ax-agent-roadmap__info > svg circle { fill: var(--x-blue); }
.ax-agent-roadmap__info dl { margin: 0; }
.ax-agent-roadmap__info dl > div { display: flex; justify-content: space-between; gap: 14px; }
.ax-agent-roadmap__info dt { color: var(--x-muted); flex: none; }
.ax-agent-roadmap__info dd { margin: 0; text-align: right; }
.ax-agent-roadmap__info dd[data-late] { color: color-mix(in srgb, var(--aui-pink, #e0559b) 80%, var(--x-ink)); }
@keyframes ax-agent-roadmap-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-roadmap-fade { from { opacity: 0; } }
@keyframes ax-agent-roadmap-grow { from { opacity: 0; transform: scaleX(0); } }
@keyframes ax-agent-roadmap-run { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
`;
