"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, toneColor, useBoxes, type Box } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, useLatest } from "../lib/core";

export type ActivityKind = "read" | "edit" | "tool" | "message" | "test" | "ask" | "done" | "error";
export type ActivityAgent = {
  id: string;
  name: string;
  color?: string;
  /** A person instead of an agent: a letter mark in ink */
  person?: boolean;
};
export type ActivityEntry = {
  id: string;
  kind: ActivityKind;
  /** Id of who did it */
  agent?: string;
  /** What happened, reads on from the name: "read the brief in" */
  action: string;
  /** The file, tool, thread or PR; with href it opens in a new tab */
  chip?: { label: string; icon?: ReactNode; href?: string };
  /** After the chip, e.g. "+62 −8" */
  after?: string;
  /** What was said, as a quote under the sentence */
  quote?: string;
  badge?: string;
  status?: "running" | "done" | "failed";
  /** Set it once a question was answered */
  answer?: "approved" | "denied";
  at?: Date | number | string;
  /** A small heading above the first entry of each group */
  group?: string;
  /** The sub-agent's thread it belongs to; leave out for the main run */
  thread?: string;
  /** On a main entry: threads that join back in here */
  merges?: string[];
};
export type AgentActivityLogProps = {
  /** In the order they happened */
  entries: ActivityEntry[];
  agents?: ActivityAgent[];
  /** Approve or Not now was pressed; without it questions show no buttons */
  onAnswer?: (entry: ActivityEntry, answer: "approved" | "denied") => void;
  /** What the run is for, next to the title */
  task?: string;
  formatTime?: (at: Date) => string;
  title?: string;
  /** Shown without entries */
  empty?: string;
  className?: string;
};

const KIND: Record<ActivityKind, string> = { read: "Read", edit: "Edit", tool: "Tool", message: "Message", test: "Test", ask: "Question", done: "Done", error: "Error" };
const clock = (at: Date) => at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const LANE = 16;
type Line = { id: string; from: string; to: string; bend?: "fork" | "merge" };

/** Lanes and lines from thread and merges alone: a thread takes the first free lane between its fork and its merge */
function layout(entries: ActivityEntry[]) {
  const spans = new Map<string, { from: number; to: number; lane: number }>();
  entries.forEach((e, i) => e.thread && !spans.has(e.thread) && spans.set(e.thread, { from: i, to: Infinity, lane: 0 }));
  entries.forEach((e, i) => !e.thread && e.merges?.forEach((t) => { const s = spans.get(t); if (s && s.from < i && s.to === Infinity) s.to = i; }));
  const placed: { from: number; to: number; lane: number }[] = [];
  for (const s of spans.values()) {
    s.lane = 1;
    while (placed.some((p) => p.lane === s.lane && s.from <= p.to && p.from <= s.to)) s.lane++;
    placed.push(s);
  }
  const lines: Line[] = [], last = new Map<string, string>();
  let main: string | undefined;
  entries.forEach((e, i) => {
    if (e.thread) {
      const before = last.get(e.thread);
      if (before) lines.push({ id: e.id, from: before, to: e.id });
      else if (main) lines.push({ id: e.id, from: main, to: e.id, bend: "fork" });
      last.set(e.thread, e.id);
      return;
    }
    if (main) lines.push({ id: e.id, from: main, to: e.id });
    e.merges?.forEach((t) => { const end = last.get(t); if (end && spans.get(t)?.to === i) lines.push({ id: `${e.id}<${t}`, from: end, to: e.id, bend: "merge" }); });
    main = e.id;
  });
  return { lanes: 1 + Math.max(0, ...placed.map((p) => p.lane)), lane: (e: ActivityEntry) => (e.thread ? spans.get(e.thread)?.lane ?? 0 : 0), lines };
}
function draw(a: Box, b: Box, bend?: "fork" | "merge") {
  const x1 = a.x + a.w / 2, y1 = a.y + a.h / 2, x2 = b.x + b.w / 2, y2 = b.y + b.h / 2;
  const turn = Math.min(16, Math.max(0, y2 - y1 - 10));
  const s = (y: number) => `C${x1} ${y + turn * 0.6} ${x2} ${y + turn * 0.4} ${x2} ${y + turn}`;
  if (bend === "fork") return `M${x1} ${y1}V${y1 + 6}${s(y1 + 6)}V${y2}`;
  if (bend === "merge") return `M${x1} ${y1}V${y2 - 6 - turn}${s(y2 - 6 - turn)}V${y2}`;
  return `M${x1} ${y1}V${y2}`;
}

export function AgentActivityLog({ entries, agents = [], onAnswer, task, formatTime = clock, title = "Activity", empty = "Nothing happened yet", className }: AgentActivityLogProps) {
  const heading = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const boxes = useBoxes(body, [entries]);
  const [old] = useState(() => new Set(entries.map((e) => e.id)));
  const [edge, setEdge] = useState({ top: false, bottom: false });
  const stick = useRef(true);
  const { lanes, lane, lines } = layout(entries);
  const working = entries.some((e) => e.status === "running");
  const who = new Map(agents.map((a) => [a.id, a]));
  const solo = agents.filter((a) => !a.person).length === 1;
  const color = (id?: string) => { const a = who.get(id ?? ""); return a?.person ? "var(--x-ink)" : a?.color ? toneColor(a.color) : solo ? "var(--x-blue)" : toneColor(undefined, id ?? ""); };

  const look = useLatest(() => {
    const el = scroller.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.clientHeight - el.scrollTop > 4, top = el.scrollTop > 4;
    setEdge((e) => (e.top === top && e.bottom === bottom ? e : { top, bottom }));
  });
  const follow = useLatest(() => { const el = scroller.current; if (el && stick.current) el.scrollTop = el.scrollHeight; look.current(); });
  useLayoutEffect(() => follow.current(), [entries, follow]);
  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !body.current) return;
    const observer = new ResizeObserver(() => follow.current());
    observer.observe(body.current);
    return () => observer.disconnect();
  }, [follow]);

  return (
    <div className={cx("ax ax-card ax-agent-activity-log", className)}>
      <Styles id="agent-activity-log" css={css} /><AgentStyles />
      <div className="ax-agent-activity-log__head">
        <b id={heading}>{title}</b>{task && <span className="ax-cut ax-muted ax-agent-activity-log__task" title={task}>{task}</span>}
        <span className="ax-muted ax-num ax-agent-activity-log__count" aria-hidden="true">{working ? "Working" : `${entries.length} ${entries.length === 1 ? "event" : "events"}`}</span>
        <Live>{working ? "Working" : `${entries.length} ${entries.length === 1 ? "event" : "events"}`}</Live>
      </div>
      <div ref={scroller} className="ax-agent-activity-log__scroll" tabIndex={0} role="region" aria-labelledby={heading} data-top={edge.top || undefined} data-bottom={edge.bottom || undefined}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.clientHeight - el.scrollTop < 24; look.current(); }}>
        <div ref={body} className="ax-agent-activity-log__body" style={{ "--rail": `${lanes * LANE + 8}px` } as CSSProperties}>
          <svg className="ax-agent-activity-log__lines" aria-hidden="true">
            {lines.map((l, i) => {
              if (!boxes[l.from] || !boxes[l.to]) return null;
              const d = draw(boxes[l.from], boxes[l.to], l.bend), fresh = !old.has(l.id.split("<")[0]);
              return (
                <g key={`${l.id}-${i}`}>
                  <path d={d} pathLength={1} data-new={fresh || undefined} />
                  {fresh && [0.1, 0.2, 0.32].map((n) => <path key={n} className="ax-agent-activity-log__spark" d={d} pathLength={1} strokeDasharray={`${n} 3`} style={{ "--l": n } as CSSProperties} />)}
                </g>
              );
            })}
          </svg>
          {!entries.length && <p className="ax-muted ax-agent-activity-log__empty">{empty}</p>}
          <ol>
            {entries.map((e, i) => {
              const a = who.get(e.agent ?? ""), failed = e.status === "failed" || e.kind === "error", at = e.at === undefined ? null : new Date(e.at);
              const chip = e.chip && <>{e.chip.icon ?? <Icon name={e.chip.href ? "link" : "file"} size={12} />}<span className="ax-cut">{e.chip.label}</span></>;
              const badge = e.badge ?? (failed ? "Failed" : undefined);
              return (
                <li key={`${e.id}-${i}`} data-status={e.status} data-new={!old.has(e.id) || undefined}>
                  {e.group && e.group !== entries[i - 1]?.group && <div className="ax-agent-activity-log__group">{e.group}</div>}
                  <div className="ax-agent-activity-log__row">
                    <span className="ax-agent-activity-log__dot" data-node={e.id} data-tone={failed ? "red" : e.status === "running" ? "now" : e.kind === "ask" && !e.answer ? "amber" : undefined} style={{ left: lane(e) * LANE + 4 }} aria-hidden="true" />
                    <div className="ax-agent-activity-log__text">
                      <span className="ax-sr">{KIND[e.kind] ?? "Event"}: </span>
                      {a && <span className="ax-agent-activity-log__who">{a.person ? <Mark name={a.name} color="var(--x-ink)" size={15} /> : <PixelMark id={a.id} color={color(a.id)} size={14} active={e.status === "running"} />}<b>{a.name}</b></span>}{" "}
                      <span className="ax-agent-activity-log__action">{e.action}</span>{" "}
                      {e.chip && (e.chip.href ? <a className="ax-agent-activity-log__chip" href={e.chip.href} target="_blank" rel="noreferrer" title={e.chip.label}>{chip}<span className="ax-sr"> (opens in a new tab)</span></a> : <span className="ax-agent-activity-log__chip" title={e.chip.label}>{chip}</span>)}{" "}
                      {e.after && <span className="ax-muted ax-num">{e.after}</span>}{" "}
                      {badge && <Tag tone={failed ? "red" : "gray"}>{badge}</Tag>}
                      {e.quote && <blockquote>{e.quote}</blockquote>}
                      {e.kind === "ask" && (e.answer
                        ? <div className="ax-agent-activity-log__answer ax-muted"><Icon name={e.answer === "approved" ? "check" : "close"} size={13} />{e.answer === "approved" ? "Approved" : "Not now"}</div>
                        : onAnswer && <div className="ax-agent-activity-log__ask" role="group" aria-label={`Answer: ${e.action} ${e.chip?.label ?? ""}`}><AxButton tone="primary" onClick={() => onAnswer(e, "approved")}>Approve</AxButton><AxButton tone="secondary" onClick={() => onAnswer(e, "denied")}>Not now</AxButton></div>)}
                    </div>
                    {at && !Number.isNaN(at.getTime()) && <time className="ax-num" dateTime={at.toISOString()} suppressHydrationWarning>{formatTime(at)}</time>}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-agent-activity-log { --link: var(--ui-aalc-link, color-mix(in srgb, var(--x-blue) 50%, var(--x-surface))); --now: var(--ui-aalc-head, var(--x-blue)); width: 100%; container-type: inline-size; overflow: hidden; }
.ax-agent-activity-log:has(> .ax-agent-activity-log__scroll:focus-visible) { outline: 2px solid var(--x-focus); outline-offset: 1px; }
.ax-agent-activity-log__head { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border-bottom: 1px solid var(--x-border); }
.ax-agent-activity-log__head b { font-weight: 600; flex: none; }
.ax-agent-activity-log__count { margin-left: auto; font-size: 12px; flex: none; }
.ax-agent-activity-log__scroll { max-height: var(--ui-aalc-max, 420px); overflow-y: auto; overscroll-behavior: contain; outline: 0 !important; --a: 0px; --b: 0px; mask-image: linear-gradient(transparent, #000 var(--a), #000 calc(100% - var(--b)), transparent); }
.ax-agent-activity-log__scroll[data-top] { --a: 28px; }
.ax-agent-activity-log__scroll[data-bottom] { --b: 28px; }
.ax-agent-activity-log__body { position: relative; padding: 8px 8px 10px; }
.ax-agent-activity-log__empty { padding: 20px 6px; text-align: center; }
.ax-agent-activity-log__lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-agent-activity-log__lines path { fill: none; stroke: var(--link); stroke-width: 1.5; }
.ax-agent-activity-log__lines path[data-new] { stroke-dasharray: 1; animation: ax-agent-activity-log-draw .45s var(--x-ease) both; }
.ax-agent-activity-log__lines .ax-agent-activity-log__spark { stroke: var(--now); stroke-width: 2.5; stroke-linecap: butt; stroke-opacity: .4; stroke-dashoffset: calc(var(--l) - 1.4); animation: ax-agent-activity-log-spark .6s ease-out backwards; }
.ax-agent-activity-log__group { padding: 10px 6px 2px calc(var(--rail) + 6px); font-size: 12px; color: var(--x-muted); font-weight: 500; }
.ax-agent-activity-log li:first-child .ax-agent-activity-log__group { padding-top: 2px; }
.ax-agent-activity-log__row { position: relative; display: flex; align-items: flex-start; gap: 10px; padding: 5px 6px 5px calc(var(--rail) + 6px); border-radius: var(--x-r); line-height: 22px; overflow: hidden; }
.ax-agent-activity-log__dot { position: absolute; top: 11px; width: 10px; height: 10px; border-radius: 50%; background: var(--link); border: 2px solid var(--x-surface); }
.ax-agent-activity-log__dot[data-tone="red"] { background: var(--x-red); }
.ax-agent-activity-log__dot[data-tone="amber"] { background: var(--x-amber); }
.ax-agent-activity-log__dot[data-tone="now"] { background: var(--now); animation: ax-agent-activity-log-pulse 1.8s ease-out infinite; }
.ax-agent-activity-log li[data-new] .ax-agent-activity-log__dot { animation: ax-agent-activity-log-pop .3s var(--x-ease) .3s backwards; }
.ax-agent-activity-log li[data-new] .ax-agent-activity-log__dot[data-tone="now"] { animation: ax-agent-activity-log-pop .3s var(--x-ease) .3s backwards, ax-agent-activity-log-pulse 1.8s ease-out .6s infinite; }
.ax-agent-activity-log li[data-new] :is(.ax-agent-activity-log__text, time, .ax-agent-activity-log__group) { animation: ax-in .36s var(--x-ease) both; }
.ax-agent-activity-log li[data-status="running"] .ax-agent-activity-log__row::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(100deg, transparent 35%, color-mix(in srgb, var(--now) 10%, transparent) 50%, transparent 65%) 0 0 / 300% 100%; animation: ax-agent-activity-log-sweep 2.4s linear infinite; }
.ax-agent-activity-log__text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.ax-agent-activity-log__who { display: inline-flex; align-items: center; gap: 6px; vertical-align: top; }
.ax-agent-activity-log__who b { font-weight: 550; }
.ax-agent-activity-log__action { color: var(--x-muted); }
.ax-agent-activity-log__chip { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; height: 20px; padding: 0 6px; border-radius: var(--x-rs); background: var(--x-subtle); font-size: 12px; font-weight: 500; vertical-align: top; margin-top: 1px; }
.ax-agent-activity-log__chip svg { flex: none; width: 12px; height: 12px; color: var(--x-muted); }
a.ax-agent-activity-log__chip:hover { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-agent-activity-log blockquote { margin: 4px 0 2px; padding: 6px 10px; border-radius: var(--x-r); background: var(--x-subtle); line-height: 20px; }
.ax-agent-activity-log__ask { display: flex; gap: 6px; margin: 6px 0 4px; }
.ax-agent-activity-log__answer { display: flex; align-items: center; gap: 5px; font-size: 12px; }
.ax-agent-activity-log time { flex: none; font-size: 12px; color: var(--x-faint); }
@keyframes ax-agent-activity-log-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-activity-log-spark { from { stroke-dashoffset: var(--l); } to { stroke-dashoffset: calc(var(--l) - 1.4); } }
@keyframes ax-agent-activity-log-pop { from { transform: scale(0); } 70% { transform: scale(1.25); } }
@keyframes ax-agent-activity-log-pulse { from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--now) 45%, transparent); } 80%, to { box-shadow: 0 0 0 6px transparent; } }
@keyframes ax-agent-activity-log-sweep { from { background-position: 100% 0; } to { background-position: 0 0; } }
@container (max-width: 440px) {
  .ax-agent-activity-log__task { display: none; }
  .ax-agent-activity-log__row { flex-direction: column; gap: 0; }
  .ax-agent-activity-log__text { width: 100%; }
}
`;
