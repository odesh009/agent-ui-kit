"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Button } from "../components/button";
import { Switch } from "../components/switch";
import { clamp, formatDuration, formatMoney, Tag, toneColor, type Tone } from "../lib/agent";
import { cx, Icon, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, List, Loading, Page, PageHeader, ShellIcon, Skeleton, SkeletonDetail, SkeletonRows, useNotify, useWorkArea } from "../lib/shell";

/*
 * Agent / Schedules – what the agent does again and again. The hours around now sit on one line that climbs while
 * something runs; below it every schedule with its rhythm, next run and a pause switch.
 */

export type AgentSchedulesItem = {
  id: string;
  name: string;
  project?: string;
  /** A tone name or any CSS color */
  tone?: string;
  /** What the agent is told to do */
  prompt?: string;
  /** Its rhythm in words, e.g. "Every 2 hours" */
  cadence: string;
  /** Past and coming times, epoch ms */
  runs: number[];
  /** How long a run takes, in ms */
  duration?: number;
  paused?: boolean;
  /** How the last runs ended, newest first */
  history?: { at: number; outcome: "done" | "needs" | "failed"; summary: string; cost?: number }[];
  /** What a run costs on average */
  cost?: number;
};
export type AgentSchedulesLabels = { schedules: string; aroundNow: string; runningNow: string; next: string; nothing: string; pause: string; resume: string; runNow: string; skip: string; restore: string; lastRuns: string; coming: string; brief: string };
export type AgentSchedulesScreenProps = {
  /** Every schedule. Pass a stable array (state) */
  schedules?: AgentSchedulesItem[];
  /** The schedule open on the right at the start */
  defaultSelected?: string | null;
  onPause?: (id: string, paused: boolean) => void;
  onRunNow?: (id: string) => void;
  /** One coming run was skipped or restored */
  onSkip?: (id: string, at: number, skipped: boolean) => void;
  onSelect?: (id: string) => void;
  onNavigate?: (label: string) => void;
  labels?: Partial<AgentSchedulesLabels>;
  loading?: boolean;
  /** No schedules at all */
  empty?: boolean;
  className?: string;
};

/** The clock after mounting: null on the server and in the first render, so the markup never differs */
function useScheduleClock(every = 1000, fixed?: number) {
  const [now, setNow] = useState<number | null>(fixed ?? null);
  useEffect(() => {
    if (fixed !== undefined) return setNow(fixed);
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every, fixed]);
  return now;
}

const LABELS: AgentSchedulesLabels = { schedules: "Schedules", aroundNow: "Around now", runningNow: "Running now", next: "Next", nothing: "Nothing runs in the next hours", pause: "Pause", resume: "Resume", runNow: "Run now", skip: "Skip", restore: "Restore", lastRuns: "Last runs", coming: "Next runs", brief: "What it does" };
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, BEFORE = 5 * HOUR, AFTER = 7 * HOUR;
const OUTCOME: Record<"done" | "needs" | "failed", { label: string; tone: Tone }> = { done: { label: "Done", tone: "green" }, needs: { label: "Needs you", tone: "amber" }, failed: { label: "Failed", tone: "red" } };
/** Sample runs around a moment */
function sample(now: number): AgentSchedulesItem[] {
  const every = (step: number, last: number) => Array.from({ length: 12 }, (_, i) => now - last + (i - 5) * step);
  const ended = (runs: number[], cost: number, ...ends: ["done" | "needs" | "failed", string][]) => { const past = runs.filter((r) => r + 10 * MIN < now).reverse(); return ends.slice(0, past.length).map(([outcome, summary], i) => ({ at: past[i], outcome, summary, cost })); };
  const scan = every(2 * HOUR, 2 * MIN), inbox = every(3 * HOUR, 80 * MIN), brief = every(DAY, 3.6 * HOUR), bill = every(30 * DAY, 28.2 * DAY), deps = every(DAY, 20.5 * HOUR);
  return [
    { id: "scan", name: "Competitor scan", project: "Marketing", tone: "blue", cadence: "Every 2 hours", runs: scan, duration: 6 * MIN, cost: 0.31, prompt: "Look at the pricing and changelog pages of our six competitors. Compare them with the last scan. Tell me only what changed, one line each, and link the page. If a price changed, post it in #pricing right away.", history: ended(scan, 0.31, ["done", "Two changelog entries, no price changes"], ["needs", "A pricing page asks for a login"], ["done", "Nothing changed"]) },
    { id: "inbox", name: "Sort the support inbox", project: "Support", tone: "teal", cadence: "Every 3 hours", runs: inbox, duration: 9 * MIN, cost: 0.18, prompt: "Label new tickets by product area and answer the ones the help center covers.", history: ended(inbox, 0.18, ["done", "Sorted 41 tickets, answered 12"], ["done", "Sorted 28 tickets, answered 9"]) },
    { id: "brief", name: "Morning brief", project: "Personal", tone: "amber", cadence: "Every day", runs: brief, duration: 4 * MIN, cost: 0.42, prompt: "Collect my meetings, open decisions and what moved over night. Five bullets at most.", history: ended(brief, 0.42, ["done", "5 bullets, 2 decisions open"], ["done", "4 bullets"]) },
    { id: "deps", name: "Check dependencies", project: "Platform", tone: "purple", cadence: "Every day", runs: deps, duration: 12 * MIN, cost: 0.9, prompt: "List packages with security notes and open a pull request for the small ones.", history: ended(deps, 0.9, ["failed", "The registry didn’t answer for 10 minutes"], ["done", "Opened 1 pull request"]) },
    { id: "bill", name: "Match invoices with payments", project: "Finance", tone: "pink", cadence: "Every month", runs: bill, duration: 40 * MIN, cost: 6.2, paused: true, prompt: "Match every invoice of the last month with its payment and list what is open.", history: ended(bill, 6.2, ["done", "212 matched, 3 open"]) },
  ];
}
const time = (at: number) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(at);
/** "14:20", "Tomorrow 08:00", "Dec 1, 08:00" */
function when(at: number, now: number) {
  const day = (t: number) => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
  const by = day(at) - day(now);
  return by === 0 ? time(at) : by === 1 ? `Tomorrow ${time(at)}` : by === -1 ? `Yesterday ${time(at)}` : `${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(at)}, ${time(at)}`;
}
const money = (n: number) => (n >= 1000 ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(n) : formatMoney(n));
const length = (s: AgentSchedulesItem) => Math.max(1000, s.duration ?? 5 * MIN);

export function AgentSchedulesScreen({ schedules, defaultSelected = "scan", onPause, onRunNow, onSkip, onSelect, onNavigate, labels, loading, empty, className }: AgentSchedulesScreenProps) {
  const t = { ...LABELS, ...labels };
  const notify = useNotify();
  const now = useScheduleClock(1000), at = now ?? 0;
  const [seen, setSeen] = useState(schedules);
  const [own, setOwn] = useState<AgentSchedulesItem[] | null>(schedules ?? null);
  if (seen !== schedules) { setSeen(schedules); setOwn(schedules ?? null); }
  if (!own && now !== null) setOwn(sample(now));
  const wait = loading || now === null || !own;
  const list = empty || wait ? [] : own;
  const [openId, setOpenId] = useState(defaultSelected);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const isSkipped = (id: string, run: number) => skipped.includes(`${id}:${run}`);
  const running = (s: AgentSchedulesItem) => { const run = s.runs.findLast((r) => r <= at && r + length(s) > at && !isSkipped(s.id, r) && !s.history?.some((h) => Math.abs(h.at - r) < 1000)); return run === undefined ? null : { run, share: (at - run) / length(s) }; };
  const coming = (s: AgentSchedulesItem) => s.runs.filter((r) => r > at).sort((a, b) => a - b);
  const nextOf = (s: AgentSchedulesItem) => (s.paused ? undefined : coming(s).find((r) => !isSkipped(s.id, r)));
  const live = list.map((s) => ({ s, now: running(s) })).filter((x) => x.now);
  const upcoming = list.map((s) => ({ s, at: nextOf(s) })).filter((x) => x.at !== undefined).sort((a, b) => a.at! - b.at!)[0];
  const open = list.find((s) => s.id === openId);

  const patch = (id: string, change: (s: AgentSchedulesItem) => AgentSchedulesItem) => setOwn((l) => l && l.map((s) => (s.id === id ? change(s) : s)));
  const pause = (s: AgentSchedulesItem, paused: boolean) => { patch(s.id, (x) => ({ ...x, paused })); onPause?.(s.id, paused); };
  const start = (s: AgentSchedulesItem) => { const at = Date.now(); patch(s.id, (x) => ({ ...x, runs: [...x.runs, at].sort((a, b) => a - b) })); onRunNow?.(s.id); notify(`${s.name} is running`); };
  const skip = (s: AgentSchedulesItem, run: number) => { const key = `${s.id}:${run}`, on = !skipped.includes(key); setSkipped((l) => (on ? [...l, key] : l.filter((k) => k !== key))); onSkip?.(s.id, run, on); };

  const run = open && running(open);
  const area = useWorkArea({
    newTab: false, defaultOpen: true,
    tabs: [{ id: "schedule", title: "Schedule", icon: "clock", content: wait ? <SkeletonDetail label="Loading schedule" /> : !open ? <EmptyState bare tall icon={null} title="No schedule open" text="Pick one to see its runs and what it does." /> : (
      <Detail key={open.id} leading={<i className="ax-agent-schedules-swatch" style={{ background: toneColor(open.tone, open.id) }} />} title={open.name} text={open.cadence}
        actions={<><Button size="sm" variant="secondary" disabled={!!run} onClick={() => start(open)}>{run ? `Running, ${Math.floor(run.share * 100)}%` : t.runNow}</Button><Button size="sm" variant="ghost" onClick={() => pause(open, !open.paused)}>{open.paused ? t.resume : t.pause}</Button></>}>
        <DetailSection title="About"><Facts items={[{ label: "Project", value: open.project }, { label: "Takes", value: formatDuration(length(open)) }, { label: "Per run", value: open.cost !== undefined && formatMoney(open.cost) }]} /></DetailSection>
        {open.prompt && <DetailSection title={t.brief}><p className="ax-agent-schedules-brief" data-all={all || undefined}>{open.prompt}</p>{open.prompt.length > 240 && <button type="button" className="ax-agent-schedules-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : "Show all"}</button>}</DetailSection>}
        <DetailSection title={t.coming}>{open.paused ? <p className="ax-muted">Paused. Nothing runs until you resume it.</p> : coming(open).length ? <ul className="ax-agent-schedules-list">{coming(open).slice(0, 5).map((r) => { const off = isSkipped(open.id, r); return <li key={r} data-off={off || undefined}><span className="ax-num">{when(r, at)}{off && <span className="ax-muted"> · skipped</span>}</span><button type="button" className="ax-agent-schedules-link" aria-label={`${off ? t.restore : t.skip} ${when(r, at)}`} onClick={() => skip(open, r)}>{off ? t.restore : t.skip}</button></li>; })}</ul> : <p className="ax-muted">No more runs planned</p>}</DetailSection>
        <DetailSection title={t.lastRuns}>{open.history?.length ? <ul className="ax-agent-schedules-list">{open.history.slice(0, 6).map((h, i) => <li key={i} data-tall><div><p>{h.summary}</p><small className="ax-num ax-muted">{when(h.at, at)}{h.cost !== undefined && ` · ${formatMoney(h.cost)}`}</small></div><Tag tone={OUTCOME[h.outcome]?.tone}>{OUTCOME[h.outcome]?.label ?? h.outcome}</Tag></li>)}</ul> : <p className="ax-muted">No runs yet</p>}</DetailSection>
      </Detail>
    ) }],
  });
  const show = (id: string) => { setOpenId(id); setAll(false); area.show("schedule"); onSelect?.(id); };

  return (
    <AppShell active="Schedules" nav={agentNav({ Inbox: 5 })} sideCards={false} onNavigate={onNavigate} notify={notify} workArea={area} panelTitle="Schedule" className={cx("ax-agent-schedules", className)}>
      <Styles id="agent-schedules" css={css} />
      <PageHeader title={t.schedules} count={wait ? undefined : list.length} />
      <Page width={760}>
        {wait ? <Loading label="Loading schedules"><Skeleton height={188} radius={12} /><div style={{ height: 20 }} /><SkeletonRows count={5} text={false} /></Loading>
          : !list.length ? <EmptyState icon={<ShellIcon name="clock" />} title="No schedules yet" text="Ask for something with a rhythm, like “every Monday, sum up the week”." action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.("Thread")}>Ask in Thread</Button>} /> : <>
            <section className="ax-agent-schedules-around" aria-label={t.aroundNow}>
              <header><h2>{t.aroundNow}</h2><p role="status" className="ax-num">{live.length ? `${t.runningNow}: ${live.map((x) => `${x.s.name} · ${Math.floor(x.now!.share * 100)}%`).join(", ")}` : upcoming ? `${t.next}: ${upcoming.s.name}, ${when(upcoming.at!, at)}` : t.nothing}</p></header>
              <Line list={list} now={at} running={running} skipped={isSkipped} openId={openId} onOpen={show} />
            </section>
            <List label={t.schedules}>{list.map((s) => {
              const going = running(s), next = nextOf(s), last = s.history?.[0], color = toneColor(s.tone, s.id);
              const soon = going ? `Running, ${Math.floor(going.share * 100)}%` : s.paused ? "Paused" : next !== undefined ? when(next, at) : "No more runs";
              return (
                <li key={s.id} className="ax-agent-schedules-row" data-selected={(s.id === openId) || undefined} data-paused={s.paused || undefined}>
                  <button type="button" data-rove aria-current={s.id === openId ? "true" : undefined} aria-label={`${s.name}, ${s.cadence}. ${s.paused || going ? soon : `${t.next}: ${soon}`}${last ? `. Last run: ${OUTCOME[last.outcome]?.label}` : ""}`} onClick={() => show(s.id)}>
                    <i className="ax-agent-schedules-swatch" style={{ background: color }} /><b className="ax-cut" title={s.name}>{s.name}</b><span className="ax-cut ax-muted" title={s.cadence}>{s.cadence}</span>
                    <span className="ax-cut ax-num" data-next>{soon}</span><span data-last>{last && <Tag tone={OUTCOME[last.outcome]?.tone}>{OUTCOME[last.outcome]?.label}</Tag>}</span><span className="ax-num ax-muted" data-cost title={s.cost !== undefined ? formatMoney(s.cost) : undefined}>{s.cost !== undefined && money(s.cost)}</span>
                  </button>
                  <Switch size="sm" aria-label={`${s.name}: ${s.paused ? t.resume : t.pause}`} checked={!s.paused} onChange={() => pause(s, !s.paused)} />
                </li>
              );
            })}</List>
          </>}
      </Page>
    </AppShell>
  );
}

/** The hours around now: a flat line with a hill for each run. The current run climbs at the head */
function Line({ list, now, running, skipped, openId, onOpen }: { list: AgentSchedulesItem[]; now: number; running: (s: AgentSchedulesItem) => { run: number; share: number } | null; skipped: (id: string, run: number) => boolean; openId: string | null; onOpen: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null), fade = useId();
  const from = now - BEFORE, span = BEFORE + AFTER, x = (at: number) => ((at - from) / span) * 1000, head = x(now), FLOOR = 96;
  const marks = list.flatMap((s) => { const live = running(s); return s.runs.filter((r) => r >= from && r <= from + span && (r <= now || !s.paused)).map((r) => ({ s, at: r, share: live?.run === r ? live.share : null, past: r <= now, end: s.history?.find((h) => Math.abs(h.at - r) < 1000)?.outcome, off: skipped(s.id, r) })); }).sort((a, b) => a.at - b.at);
  const hills = marks.filter((m) => m.past && !m.off);
  // Finished runs are hills of a fixed width; the one at work rises with its share
  const height = (px: number) => hills.reduce((h, m) => { const c = x(m.at) + 9, d = (px - c) / 11; return Math.max(h, m.share === null ? 34 * Math.exp(-d * d) : px >= x(m.at) - 14 ? (20 + 36 * m.share) * clamp((px - x(m.at) + 14) / Math.max(14, head - x(m.at) + 14), 0, 1) : 0); }, 0);
  const points = Array.from({ length: 160 }, (_, i) => (i / 159) * head), top = FLOOR - height(head);
  const path = points.map((px, i) => `${i ? "L" : "M"}${px.toFixed(1)} ${(FLOOR - height(px)).toFixed(1)}`).join("");
  const live = marks.filter((m) => m.share !== null), first = Math.ceil(from / HOUR) * HOUR;
  const seen: number[] = [];
  return (
    <div className="ax-agent-schedules-line" ref={box}>
      <svg viewBox="0 0 1000 130" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={fade} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--x-blue)" stopOpacity=".22" /><stop offset="1" stopColor="var(--x-blue)" stopOpacity="0" /></linearGradient></defs>
        <path d={`${path}L${head} ${FLOOR + 14}L0 ${FLOOR + 14}Z`} fill={`url(#${fade})`} />
        <path d={path} className="ax-agent-schedules-past" /><path d={`M${head} ${FLOOR}H1000`} className="ax-agent-schedules-future" />
      </svg>
      <i className="ax-agent-schedules-now" aria-hidden="true" style={{ left: `${head / 10}%` }} />
      <i className="ax-agent-schedules-head" aria-hidden="true" data-live={live.length > 0 || undefined} style={{ left: `${head / 10}%`, top }} />
      {live.length > 0 && <span className="ax-agent-schedules-chip" aria-hidden="true" style={{ left: `${head / 10}%`, top: top - 10 }}>{live[0].s.name}<b className="ax-num">{Math.floor(live[0].share! * 100)}%</b></span>}
      {marks.map((m) => {
        const left = x(m.at) / 10, near = seen.filter((s) => Math.abs(s - left) < 2.6).length; seen.push(left);
        const say = m.off ? "skipped" : m.share !== null ? `running, ${Math.floor(m.share * 100)}%` : m.past ? (m.end ? OUTCOME[m.end].label.toLowerCase() : "ran") : "to come";
        return <button key={`${m.s.id}${m.at}`} type="button" className="ax-agent-schedules-run" data-state={m.off ? "off" : m.share !== null ? "live" : m.past ? m.end ?? "done" : "next"} data-open={m.s.id === openId || undefined} title={`${m.s.name}, ${time(m.at)}`} aria-label={`${m.s.name}, ${time(m.at)}, ${say}`} style={{ left: `${left}%`, top: FLOOR + 18 + near * 19, "--c": toneColor(m.s.tone, m.s.id) } as CSSProperties} onClick={() => onOpen(m.s.id)}>
          {m.share !== null ? <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6" /><circle cx="8" cy="8" r="6" pathLength="1" strokeDasharray={`${m.share} 1`} transform="rotate(-90 8 8)" /></svg> : m.past && !m.off && m.end !== undefined && m.end !== "done" ? <Icon name={m.end === "failed" ? "close" : "alert"} size={9} strokeWidth={3.500} /> : null}
        </button>;
      })}
      <div className="ax-agent-schedules-hours ax-num" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => first + i * HOUR).filter((h) => h < from + span && Math.abs(h - now) > 65 * MIN).map((h, i) => <span key={h} data-odd={i % 2 || undefined} style={{ left: `${x(h) / 10}%` }}>{time(h)}</span>)}<b style={{ left: `${head / 10}%` }}>{time(now)}</b></div>
    </div>
  );
}

const css = /* css */ `
.ax-agent-schedules-around { margin-bottom: 18px; padding: 14px 16px 12px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); } .ax-agent-schedules-around header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 16px; } .ax-agent-schedules-around h2 { font-size: 13px; font-weight: 500; } .ax-agent-schedules-around header p { font-size: 12px; color: var(--x-muted); }
.ax-agent-schedules-line { position: relative; height: 184px; margin: 0 4px; } .ax-agent-schedules-line > svg { position: absolute; inset: 0 0 auto; width: 100%; height: 130px; overflow: visible; }
.ax-agent-schedules-line path { vector-effect: non-scaling-stroke; } .ax-agent-schedules-past { fill: none; stroke: var(--x-blue); stroke-width: 1.750; stroke-linejoin: round; } .ax-agent-schedules-future { stroke: var(--x-border2); stroke-width: 1.500; stroke-dasharray: 3 4; }
.ax-agent-schedules-now { position: absolute; top: 14px; bottom: 24px; border-left: 1px solid var(--x-border); }
.ax-agent-schedules-head { position: absolute; width: 9px; height: 9px; margin: -4.5px; border-radius: 50%; background: var(--x-blue); box-shadow: 0 0 0 2.5px var(--x-surface); } .ax-agent-schedules-head[data-live]::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: var(--x-blue); animation: ax-agent-schedules-glow 1.8s ease-out infinite; }
.ax-agent-schedules-chip { position: absolute; z-index: 1; display: flex; gap: 6px; max-width: 46%; height: 24px; padding: 0 9px; border-radius: 99px; translate: 10px -60%; font-size: 12px; line-height: 24px; white-space: nowrap; background: var(--x-overlay); box-shadow: var(--x-pop); } .ax-agent-schedules-chip b { font-weight: 500; color: var(--x-blue); }
.ax-agent-schedules-run { position: absolute; display: grid; place-items: center; width: 16px; height: 16px; margin: -8px; border-radius: 50%; color: var(--x-surface); background: var(--c); box-shadow: 0 0 0 2px var(--x-surface); transition: scale .15s; } .ax-agent-schedules-run::after { content: ""; position: absolute; inset: -4px; } .ax-agent-schedules-run:hover { scale: 1.25; } .ax-agent-schedules-run[data-open] { box-shadow: 0 0 0 2px var(--x-surface), 0 0 0 3.5px color-mix(in srgb, var(--c) 45%, transparent); }
.ax-agent-schedules-run[data-state="done"] { scale: .72; } .ax-agent-schedules-run[data-state="next"] { background: var(--x-surface); border: 2px solid var(--c); scale: .82; } .ax-agent-schedules-run[data-state="off"] { background: var(--x-surface); border: 1.5px dashed var(--x-faint); scale: .82; } .ax-agent-schedules-run[data-state="live"] { background: var(--x-surface); } .ax-agent-schedules-run svg circle { fill: none; stroke: color-mix(in srgb, var(--c) 25%, transparent); stroke-width: 3; } .ax-agent-schedules-run svg circle + circle { stroke: var(--c); }
.ax-agent-schedules-hours { position: absolute; left: 0; right: 0; bottom: 0; height: 16px; font-size: 11px; line-height: 16px; color: var(--x-faint); } .ax-agent-schedules-hours > * { position: absolute; translate: -50% 0; } .ax-agent-schedules-hours b { padding: 0 6px; border-radius: 99px; font-weight: 500; color: var(--x-on-primary); background: var(--x-primary); }
.ax-agent-schedules-swatch { flex: none; width: 10px; height: 10px; border-radius: 3px; }
.ax-agent-schedules-row { display: flex; align-items: center; border-radius: var(--x-r); padding-right: 10px; } .ax-agent-schedules-row + .ax-agent-schedules-row { box-shadow: 0 -.5px 0 var(--x-border); } .ax-agent-schedules-row:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-agent-schedules-row[data-selected] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); }
.ax-agent-schedules-row > button { display: grid; grid-template-columns: 10px minmax(0, 1.4fr) minmax(0, 1fr) minmax(76px, .7fr) 76px 46px; align-items: center; gap: 10px; flex: 1; min-width: 0; min-height: 44px; padding: 0 12px 0 10px; border-radius: inherit; } .ax-agent-schedules-row > button:focus-visible { outline-offset: -2px; } .ax-agent-schedules-row b { font-weight: 500; } .ax-agent-schedules-row[data-paused] :is(b, [data-next]) { color: var(--x-muted); } .ax-agent-schedules-row [data-cost] { text-align: right; font-size: 12px; } .ax-agent-schedules-row :is([data-next], .ax-muted) { font-size: 12px; }
.ax-agent-schedules-brief { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 6; overflow: hidden; } .ax-agent-schedules-brief[data-all] { display: block; }
.ax-agent-schedules-link { flex: none; font-size: 12px; color: var(--x-muted); text-decoration: underline; text-underline-offset: 2px; } .ax-agent-schedules-link:hover { color: var(--x-ink); }
.ax-agent-schedules-list li { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 28px; } .ax-agent-schedules-list li[data-tall] { align-items: flex-start; padding: 6px 0; } .ax-agent-schedules-list li > div { min-width: 0; } .ax-agent-schedules-list small { font-size: 12px; } .ax-agent-schedules-list li[data-off] > span:first-letter { color: var(--x-muted); } .ax-agent-schedules-list li[data-off] > span { color: var(--x-faint); }
@keyframes ax-agent-schedules-glow { from { opacity: .6; } to { opacity: 0; transform: scale(3.4); } }
@container ax-shell-main (max-width: 640px) { .ax-agent-schedules-row > button { grid-template-columns: 10px minmax(0, 1.3fr) minmax(0, 1fr) minmax(70px, .7fr); } .ax-agent-schedules-row :is([data-last], [data-cost]) { display: none; } .ax-agent-schedules-hours [data-odd] { display: none; } }
@container ax-shell-main (max-width: 440px) { .ax-agent-schedules-row > button { grid-template-columns: 10px minmax(0, 1fr); gap: 0 10px; padding-block: 9px; } .ax-agent-schedules-row > button > .ax-cut { grid-column: 2; line-height: 19px; } }
@media (pointer: coarse) { .ax-agent-schedules-link { min-height: 36px; } .ax-agent-schedules-run::after { inset: -10px; } }
`;
