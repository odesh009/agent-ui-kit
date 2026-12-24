"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, Tag, clamp, formatDuration, useNow } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type LaneAgent = { id: string; name: string; model?: string; avatar?: ReactNode };
export type LaneTask = {
  id: string;
  agentId: string;
  title: string;
  status: "done" | "running" | "waiting" | "failed";
  /** Epoch ms */
  start: number;
  /** Epoch ms; without it the block reaches "now" */
  end?: number;
  /** Id of the task that carries this one's work on */
  handoffTo?: string;
  /** What a waiting task needs decided */
  ask?: string;
  /** What got done, two or three short points */
  summary?: string[];
  /** Up to three small logos of the apps it works in */
  tools?: ReactNode[];
};
export type AgentLanesProps = {
  /** One lane each */
  agents: LaneAgent[];
  tasks: LaneTask[];
  /** How much time the lanes show, in ms */
  span?: number;
  /** A clock you control, in epoch ms; real time when left out */
  now?: number;
  /** Without onApprove and onReject the lanes change the status themselves */
  onApprove?: (task: LaneTask) => void;
  onReject?: (task: LaneTask) => void;
  /** Adds an Open link to the tooltip of a block */
  onOpen?: (task: LaneTask) => void;
  title?: string;
  className?: string;
};

const STATUS = { done: "Done", running: "Running", waiting: "Needs you", failed: "Failed" };
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 240, 720, 1440].map((m) => m * 60_000);
const ROW = 38, PAD = 9;

export function AgentLanes({ agents, tasks: given, span: spanProp = 1_800_000, now: nowProp, onApprove, onReject, onOpen, title = "Agents", className }: AgentLanesProps) {
  const uid = useId();
  const track = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null);
  const width = useWidth(track, 560);
  const [mounted, setMounted] = useState(false), [open, setOpen] = useState<string | null>(null);
  const [own, setOwn] = useState<Record<string, LaneTask["status"]>>({});
  useEffect(() => setMounted(true), []);
  const clock = useNow(nowProp === undefined);
  const lanes = agents.filter((a, i) => agents.findIndex((b) => b.id === a.id) === i);
  const tasks = given.filter((t, i) => Number.isFinite(t.start) && given.findIndex((o) => o.id === t.id) === i).map((t) => (t.status === "waiting" && own[t.id] ? { ...t, status: own[t.id] } : t));
  // Until it is mounted the last known moment stands in, so server and client draw the same
  const now = nowProp ?? (mounted ? clock : Math.max(0, ...tasks.map((t) => t.end ?? t.start)));
  const span = Number.isFinite(spanProp) && spanProp > 0 ? spanProp : 1_800_000;
  const room = Math.max(40, width - 14), x = (t: number) => ((t - (now - span)) / span) * room;
  const end = (t: LaneTask) => Math.max(t.start, t.end ?? now);

  const boxes: Record<string, { x: number; w: number; y: number }> = {}, tops: number[] = [];
  let height = 0;
  const rows = lanes.map((a) => {
    const mine = tasks.filter((t) => t.agentId === a.id && end(t) > now - span - span * 0.05 && t.start <= now).sort((p, q) => p.start - q.start), ends: number[] = [];
    tops.push(height);
    for (const t of mine) { let r = ends.findIndex((e) => e <= t.start); if (r < 0) r = ends.length; ends[r] = end(t); boxes[t.id] = { x: x(t.start), w: Math.max(8, x(end(t)) - x(t.start) - 2), y: height + PAD + r * ROW }; }
    height += Math.max(1, ends.length) * ROW + PAD * 2 - 6;
    return mine;
  });
  tops.push(height);
  const step = STEPS.find((s) => (s / span) * room >= 74) ?? span, ticks: number[] = [];
  if (mounted || nowProp !== undefined) for (let t = Math.ceil((now - span) / step) * step; t <= now; t += step) ticks.push(t);
  const waiting = tasks.filter((t) => t.status === "waiting" && lanes.some((a) => a.id === t.agentId)).length;
  const decide = (t: LaneTask, yes: boolean) => { setOpen(null); if (onApprove || onReject) (yes ? onApprove : onReject)?.(t); else setOwn((o) => ({ ...o, [t.id]: yes ? "running" : "failed" })); };

  return (
    <div ref={root} className={cx("ax ax-agent-lanes", className)}>
      <Styles id="agent-lanes" css={css} /><AgentStyles />
      <div className="ax-card ax-agent-lanes__card">
        <header><b className="ax-cut">{title}</b>{waiting > 0 && <Tag tone="amber">{waiting} {waiting === 1 ? "needs" : "need"} you</Tag>}<span className="ax-agent-lanes__span ax-num">Last {formatDuration(span).replace(/ 00[ms]/, "")}</span></header>
        {!lanes.length ? <p className="ax-agent-lanes__empty">No agents yet</p> : <div className="ax-agent-lanes__grid">
          <div className="ax-agent-lanes__names">
            {lanes.map((a, i) => { const active = rows[i].some((t) => t.status === "running"), asks = rows[i].some((t) => t.status === "waiting");
              return <div key={a.id} className="ax-agent-lanes__name" style={{ height: tops[i + 1] - tops[i] }} title={a.name}><span className="ax-agent-lanes__avatar" data-logo={!!a.avatar || undefined} data-asks={asks || undefined}>{a.avatar ?? <Mark name={a.name} size={24}>{a.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</Mark>}</span>
                <span className="ax-agent-lanes__who"><b className="ax-cut">{a.name}</b>{asks ? <small data-asks>Needs you</small> : !active ? <small>Idle</small> : a.model && <small className="ax-cut">{a.model}</small>}</span></div>; })}
          </div>
          <div ref={track} className="ax-agent-lanes__track" style={{ height: height + 24 }}>
            {ticks.map((t) => <span key={t} className="ax-agent-lanes__tick ax-num" aria-hidden="true" style={{ transform: `translateX(${x(t)}px)`, opacity: x(t) > room - 40 ? 0 : undefined }}><i suppressHydrationWarning>{new Date(t).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</i></span>)}
            <span className="ax-agent-lanes__now" style={{ left: room }} aria-hidden="true"><i>now</i></span>
            <svg className="ax-agent-lanes__curves" aria-hidden="true">
              {tasks.map((t) => { const a = boxes[t.id], to = t.handoffTo ? tasks.find((o) => o.id === t.handoffTo) : undefined, b = to && boxes[to.id];
                if (!a || !to || !b) return null;
                const x1 = a.x + a.w, y1 = a.y + 16, x2 = b.x, y2 = b.y + 16, pull = Math.max(14, Math.abs(x2 - x1) / 2), d = `M${x1} ${y1}C${x1 + pull} ${y1} ${x2 - pull} ${y2} ${x2} ${y2}`;
                return <g key={t.id} data-live={to.status === "running" || undefined}><path d={d} /><path d={d} className="ax-agent-lanes__flow" /><circle cx={x2} cy={y2} r="2.500" /></g>; })}
            </svg>
            {lanes.map((a, i) => <ul key={a.id} aria-label={a.name} style={{ top: tops[i], height: tops[i + 1] - tops[i] }}>
              {rows[i].map((t) => { const b = boxes[t.id], is = open === t.id, took = formatDuration(end(t) - t.start), left = clamp(-b.x, 0, Math.max(0, b.w - 30));
                return <li key={t.id} style={{ transform: `translate(${b.x}px, ${b.y - tops[i]}px)`, width: b.w }}>
                  <button type="button" id={`${uid}${t.id}`} className="ax-agent-lanes__block" data-status={t.status} data-tiny={b.w < 46 || undefined} aria-expanded={is} aria-haspopup="dialog" aria-label={`${a.name}: ${t.title}, ${STATUS[t.status]}, ${took}`} suppressHydrationWarning onClick={() => setOpen(is ? null : t.id)} style={{ paddingLeft: 9 + left } as CSSProperties}>
                    {t.status === "waiting" ? <Icon name="alert" size={13} /> : t.status === "failed" ? <Icon name="close" size={13} /> : null}
                    {t.tools?.slice(0, 3).map((tool, k) => <span key={k} className="ax-agent-lanes__tool">{tool}</span>)}
                    <span className={cx("ax-cut", t.status === "running" && "ax-shimmer")}>{t.title}</span>
                  </button>
                  <Popover open={is} onClose={() => setOpen(null)} align={b.x > room / 2 ? "end" : "start"} unstyled={t.status !== "waiting"} width={t.status === "waiting" ? 260 : undefined} focusOnOpen={t.status === "waiting"} aria-label={t.title} className={t.status === "waiting" ? undefined : "ax-agent-lanes__tip"}>
                    {t.status === "waiting" ? <div className="ax-agent-lanes__ask"><b>{t.title}</b><p>{t.ask ?? "This task waits for your decision."}</p><div><AxButton tone="primary" onClick={() => decide(t, true)}>Approve</AxButton><AxButton tone="secondary" onClick={() => decide(t, false)}>Reject</AxButton></div></div>
                      : <><p><b>{t.title}</b></p><p className="ax-num" suppressHydrationWarning>{STATUS[t.status]}, {took}</p>{!!t.summary?.length && <ul>{t.summary.map((s, k) => <li key={k}>{s}</li>)}</ul>}{onOpen && <button type="button" onClick={() => { setOpen(null); onOpen(t); }}>Open <Icon name="right" size={12} /></button>}</>}
                  </Popover>
                </li>; })}
            </ul>)}
          </div>
        </div>}
      </div>
      <Live>{waiting ? `${waiting} ${waiting === 1 ? "task needs" : "tasks need"} you` : ""}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-lanes { width: 100%; max-width: 760px; container-type: inline-size; }
.ax-agent-lanes__card { overflow: hidden; }
.ax-agent-lanes__card > header { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 14px; border-bottom: 1px solid var(--x-border); }
.ax-agent-lanes__card > header b { font-weight: 550; }
.ax-agent-lanes__span { margin-left: auto; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-lanes .ax-agent-lanes__empty { padding: 28px; text-align: center; color: var(--x-muted); }
.ax-agent-lanes__grid { display: grid; grid-template-columns: 156px minmax(0, 1fr); }
.ax-agent-lanes__names { border-right: 1px solid var(--x-border); }
.ax-agent-lanes__name { display: flex; align-items: center; gap: 9px; padding: 0 12px; min-width: 0; border-bottom: 1px solid var(--x-border); }
.ax-agent-lanes__avatar { position: relative; display: grid; place-items: center; width: 24px; height: 24px; flex: none; }
.ax-agent-lanes__avatar[data-logo] { border-radius: var(--x-rs); background: var(--x-subtle); box-shadow: 0 0 0 1px var(--x-border); }
.ax-agent-lanes__avatar[data-asks]::after { content: ""; position: absolute; right: -3px; top: -3px; width: 8px; height: 8px; border-radius: 50%; background: var(--x-amber); box-shadow: 0 0 0 2px var(--x-surface); }
.ax-agent-lanes__who { display: grid; min-width: 0; line-height: 16px; }
.ax-agent-lanes__who b { font-weight: 500; }
.ax-agent-lanes__who small { font-size: 12px; color: var(--x-muted); }
.ax-agent-lanes__who small[data-asks] { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
.ax-agent-lanes__track { position: relative; overflow: hidden; }
.ax-agent-lanes__track > ul { position: absolute; left: 0; right: 0; border-bottom: 1px solid var(--x-border); }
.ax-agent-lanes__track > ul > li { position: absolute; top: 0; left: 0; }
.ax-agent-lanes__track::before { content: ""; position: absolute; z-index: 2; inset: 0 auto 0 0; width: 22px; background: linear-gradient(90deg, var(--x-surface), transparent); pointer-events: none; }
.ax-agent-lanes__tick, .ax-agent-lanes__now { position: absolute; top: 0; bottom: 0; left: 0; width: 0; border-left: 1px solid var(--x-border); font-size: 11px; color: var(--x-muted); }
.ax-agent-lanes__tick { border-left-style: dashed; }
.ax-agent-lanes__tick i, .ax-agent-lanes__now i { position: absolute; bottom: 4px; font-style: normal; line-height: 16px; transform: translateX(-50%); background: var(--x-surface); padding: 0 3px; }
.ax-agent-lanes__now { border-color: var(--x-blue); color: color-mix(in srgb, var(--x-blue) 85%, var(--x-ink)); }
.ax-agent-lanes__now i { transform: translateX(-70%); }
.ax-agent-lanes__curves { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ax-agent-lanes__curves path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; }
.ax-agent-lanes__curves circle { fill: var(--x-border2); }
.ax-agent-lanes__curves .ax-agent-lanes__flow { opacity: 0; }
.ax-agent-lanes__curves [data-live] .ax-agent-lanes__flow { opacity: 1; stroke: var(--x-blue); stroke-dasharray: 4 6; animation: ax-agent-lanes-flow .9s linear infinite; }
.ax-agent-lanes__curves [data-live] circle { fill: var(--x-blue); }
.ax-agent-lanes__block { --tone: var(--x-muted); display: flex; align-items: center; gap: 6px; width: 100%; height: 32px; padding: 0 9px; overflow: hidden; border-radius: var(--x-r); font-size: 12px; font-weight: 500; text-align: left; background: color-mix(in srgb, var(--tone) 9%, var(--x-surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 24%, transparent); transition: background .15s; }
.ax-agent-lanes__block:hover, .ax-agent-lanes__block[aria-expanded="true"] { background: color-mix(in srgb, var(--tone) 17%, var(--x-surface)); }
.ax-agent-lanes__block:focus-visible { outline-offset: -2px; }
.ax-agent-lanes__block[data-status="running"] { --tone: var(--x-blue); border-radius: var(--x-r) 3px 3px var(--x-r); }
.ax-agent-lanes__block[data-status="waiting"] { --tone: var(--x-amber); color: color-mix(in srgb, var(--x-amber) 70%, var(--x-ink)); }
.ax-agent-lanes__block[data-status="failed"] { --tone: var(--x-red); color: color-mix(in srgb, var(--x-red) 78%, var(--x-ink)); }
.ax-agent-lanes__block > svg { flex: none; }
.ax-agent-lanes__block[data-status="waiting"] > svg { animation: ax-agent-lanes-flag 1.2s ease-in-out infinite alternate; }
.ax-agent-lanes__block[data-tiny] { justify-content: center; padding: 0 !important; }
.ax-agent-lanes__block[data-tiny] > span { display: none; }
.ax-agent-lanes__tool { display: grid; place-items: center; width: 18px; height: 18px; flex: none; border-radius: 5px; background: var(--x-subtle); box-shadow: 0 0 0 1px var(--x-border); }
.ax-agent-lanes__tool + .ax-agent-lanes__tool { margin-left: -10px; }
.ax-agent-lanes__tip { max-width: 240px; padding: 9px 11px; border-radius: var(--x-r); font-size: 12px; line-height: 17px; color: var(--x-surface); background: var(--x-ink); }
.ax-agent-lanes__tip p:nth-child(2) { opacity: .7; }
.ax-agent-lanes__tip b { font-weight: 550; }
.ax-agent-lanes__tip ul { margin-top: 5px !important; padding-left: 13px !important; list-style: disc !important; }
.ax-agent-lanes__tip button { display: inline-flex; align-items: center; gap: 3px; margin-top: 6px; font-weight: 550; }
.ax-agent-lanes__ask b { font-weight: 550; }
.ax-agent-lanes__ask p { margin: 3px 0 11px; color: var(--x-muted); line-height: 18px; }
.ax-agent-lanes__ask div { display: flex; gap: 6px; }
@keyframes ax-agent-lanes-flow { to { stroke-dashoffset: -10; } }
@keyframes ax-agent-lanes-flag { to { opacity: .4; } }
@container (max-width: 519px) { .ax-agent-lanes__grid { grid-template-columns: 48px minmax(0, 1fr); } .ax-agent-lanes__who { display: none; } }
`;
