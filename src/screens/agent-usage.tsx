"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Button } from "../components/button";
import { SegmentedControl } from "../components/segmented-control";
import { Tag, toneColor } from "../lib/agent";
import { cx, Icon, Live, moveIndex, Styles, useWidth, type IconName } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, List, Loading, Page, PageHeader, ShellIcon, Skeleton, SkeletonDetail, SkeletonRows, useWorkArea } from "../lib/shell";
import { NumberTicker } from "../motion/number-ticker";

/*
 * Agent / Usage – what the agents cost this month: the sum as a curve against the budget, where it went, and what is
 * worth a look. A finished run rolls the sum up.
 */

export type AgentUsageRow = { id: string; name: string; /** This month */ amount: number; /** Last month, for the change */ last?: number; /** A tone name or any CSS color */ tone?: string; /** Per day, for the bars */ days?: number[]; /** What cost the most */ tasks?: { title: string; runs: number; cost: number }[] };
export type AgentUsageNote = { id: string; kind: "spike" | "jump" | "budget"; text: string; detail?: string; badge?: string };
export type AgentUsageLabels = { usage: string; month: string; monthShort: string; spent: string; onTrack: string; over: string; passed: string; noBudget: string; budget: string; whereItWent: string; projects: string; models: string; worthALook: string; open: string; tasks: string; runs: string; tokens: string; perTask: string; costMost: string; perDay: string };
export type AgentUsageScreenProps = {
  /** What each day of the month cost so far; the last one is today */
  days?: number[];
  daysInMonth?: number;
  /** null for none */
  budget?: number | null;
  /** ISO 4217 code */
  currency?: string;
  projects?: AgentUsageRow[];
  models?: AgentUsageRow[];
  notes?: AgentUsageNote[];
  /** With tasks it also shows the cost per task */
  stats?: { tasks?: number; runs?: number; tokens?: number };
  /** The run that just finished: a new id shows it beside the sum. Update days with it */
  latest?: { id: string; task: string; cost: number } | null;
  defaultView?: "projects" | "models";
  /** The project or model open on the right */
  defaultSelected?: string | null;
  /** Default: onNavigate("Runs") */
  onOpenNote?: (note: AgentUsageNote) => void;
  onSelect?: (view: "projects" | "models", id: string) => void;
  onNavigate?: (label: string) => void;
  /** onTrack, over and passed take {amount}, {budget} and {date} */
  labels?: Partial<AgentUsageLabels>;
  loading?: boolean;
  /** Nothing spent yet */
  empty?: boolean;
  className?: string;
};

const LABELS: AgentUsageLabels = { usage: "Usage", month: "November", monthShort: "Nov", spent: "Spent in November", onTrack: "On track for about {amount}, under your budget of {budget}", over: "At this pace you pass {budget} on {date} and end near {amount}", passed: "You are past your budget of {budget}, on the way to {amount}", noBudget: "On track for about {amount}", budget: "Budget", whereItWent: "Where it went", projects: "Projects", models: "Models", worthALook: "Worth a look", open: "Open", tasks: "Tasks", runs: "Runs", tokens: "Tokens", perTask: "Per task", costMost: "What cost the most", perDay: "Per day" };
const DAYS = [9.4, 12.1, 14.8, 11.2, 4.1, 3.2, 15.6, 18.2, 16.4, 19.9, 17.3, 5.2, 3.8, 21.4, 38.6, 19.2, 18.8, 16.1, 7.3];
const part = (share: number) => DAYS.map((d, i) => Math.round(d * share * (0.75 + ((i * 7) % 5) / 8) * 100) / 100);
const PROJECTS: AgentUsageRow[] = [
  { id: "northwind", name: "Northwind", amount: 118.4, last: 84.2, tone: "blue", days: part(0.43), tasks: [{ title: "Move the ingest pipeline", runs: 42, cost: 61.2 }, { title: "Load test for three queues", runs: 9, cost: 33.7 }, { title: "Summary for Thursday", runs: 6, cost: 4.1 }] },
  { id: "platform", name: "Platform", amount: 92.1, last: 101.5, tone: "purple", days: part(0.34), tasks: [{ title: "Limit requests per customer", runs: 31, cost: 48.9 }, { title: "Update dependencies", runs: 14, cost: 12.4 }] },
  { id: "evalkit", name: "Evalkit", amount: 47.7, last: 12.3, tone: "teal", days: part(0.17), tasks: [{ title: "Nightly evals", runs: 19, cost: 39.5 }] },
  { id: "personal", name: "Personal", amount: 14.4, tone: "amber", days: part(0.05), tasks: [{ title: "Morning brief", runs: 19, cost: 7.9 }] },
];
const MODELS: AgentUsageRow[] = [
  { id: "large", name: "Large model", amount: 171.3, last: 120.4, tone: "purple", days: part(0.63), tasks: [{ title: "Planning and code", runs: 88, cost: 140.2 }] },
  { id: "small", name: "Small model", amount: 73.2, last: 70.9, tone: "blue", days: part(0.27), tasks: [{ title: "Reading and sorting", runs: 640, cost: 58.8 }] },
  { id: "embed", name: "Embeddings", amount: 28.1, last: 28.1, tone: "teal", days: part(0.1), tasks: [{ title: "Search index", runs: 210, cost: 28.1 }] },
];
const NOTES: AgentUsageNote[] = [
  { id: "1251", kind: "spike", text: "November 15 cost twice as much as usual", detail: "The load test ran three times after a timeout", badge: "Load test" },
  { id: "1270", kind: "jump", text: "Evalkit costs four times as much as in October", detail: "Nightly evals now use the large model", badge: "Evalkit" },
];
const PLAYS = [{ task: "Ingest pipeline", cost: 0.42 }, { task: "Morning brief", cost: 0.18 }, { task: "Rate limiter", cost: 1.07 }, { task: "Nightly evals", cost: 0.64 }];
const NOTE_ICON: Record<AgentUsageNote["kind"], IconName> = { spike: "bolt", jump: "up", budget: "alert" };
const num = (n: number | undefined) => (Number.isFinite(n) ? n! : 0);
/** Amounts in one currency; an unknown code falls back to a plain number */
function money(currency: string) {
  const make = (more: Intl.NumberFormatOptions) => { try { return new Intl.NumberFormat("en-US", { style: "currency", currency, ...more }); } catch { return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); } };
  const full = make({}), whole = make({ maximumFractionDigits: 0 }), short = make({ notation: "compact", maximumFractionDigits: 2 });
  let code = true; try { new Intl.NumberFormat("en-US", { style: "currency", currency }); } catch { code = false; }
  return { full: (n: number) => full.format(n), whole: (n: number) => whole.format(n), row: (n: number) => (Math.abs(n) >= 100_000 ? short.format(n) : full.format(n)), options: (code ? { style: "currency", currency } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) as Intl.NumberFormatOptions };
}
function change(row: AgentUsageRow) {
  if (row.last === undefined || !Number.isFinite(row.last)) return null;
  if (row.last <= 0) return row.amount > 0 ? { way: "up", text: "New", say: "new this month" } : null;
  const by = (num(row.amount) - row.last) / row.last, pct = Math.round(Math.abs(by) * 100);
  if (!pct) return { way: "same", text: "Same", say: "same as last month" };
  const text = by >= 10 ? `${Math.round(by + 1)}×` : `${pct}%`;
  return { way: by > 0 ? "up" : "down", text: `${by > 0 ? "↑" : "↓"}${text}`, say: `${by > 0 ? "up" : "down"} ${text} on last month` };
}

export function AgentUsageScreen({ days = DAYS, daysInMonth = 30, budget = 500, currency = "EUR", projects = PROJECTS, models = MODELS, notes = NOTES, stats, latest, defaultView = "projects", defaultSelected = "northwind", onOpenNote, onSelect, onNavigate, labels, loading, empty, className }: AgentUsageScreenProps) {
  const t = { ...LABELS, ...labels }, m = money(currency), sample = days === DAYS;
  const [view, setView] = useState(defaultView);
  const [openId, setOpenId] = useState(defaultSelected);
  const [plays, setPlays] = useState(0);
  // The sample finishes a run now and then
  useEffect(() => {
    if (!sample || loading || empty || plays >= 12) return;
    const timer = setTimeout(() => setPlays(plays + 1), plays ? 9000 : 3000);
    return () => clearTimeout(timer);
  }, [sample, loading, empty, plays]);
  const extra = Array.from({ length: plays }, (_, i) => PLAYS[i % PLAYS.length].cost).reduce((a, b) => a + b, 0);
  const run = latest !== undefined ? latest : sample && plays ? { id: `play-${plays}`, ...PLAYS[(plays - 1) % PLAYS.length] } : null;
  const [first] = useState(latest?.id), [pulse, setPulse] = useState<typeof run>(null), runId = run?.id;
  const current = useRef(run); useEffect(() => { current.current = run; });
  useEffect(() => { if (!runId || runId === first) return; setPulse(current.current); const timer = setTimeout(() => setPulse(null), 3600); return () => clearTimeout(timer); }, [runId, first]);

  const costs = days.slice(0, Math.max(1, daysInMonth)).map((d) => Math.max(0, num(d)));
  if (sample && costs.length) costs[costs.length - 1] += extra;
  const spent = costs.reduce((a, b) => a + b, 0), none = !loading && (empty || !costs.length || (spent === 0 && !projects.length));
  const pace = costs.length ? spent / costs.length : 0, end = spent + pace * Math.max(0, daysInMonth - costs.length);
  const limit = budget !== null && Number.isFinite(budget) && budget > 0 ? budget : null;
  const passDay = limit !== null && end > limit && spent <= limit && pace > 0 ? Math.min(daysInMonth, costs.length + Math.ceil((limit - spent) / pace)) : null;
  const sentence = (limit === null ? t.noBudget : spent > limit ? t.passed : passDay ? t.over : t.onTrack).replace("{amount}", m.whole(end)).replace("{budget}", m.whole(limit ?? 0)).replace("{date}", `${t.monthShort} ${passDay}`);
  const s = stats ?? (sample ? { tasks: 64, runs: 412 + plays, tokens: 38_400_000 + plays * 21_000 } : {});
  const rows = view === "projects" ? projects : models, sum = rows.reduce((a, r) => a + Math.max(0, num(r.amount)), 0) || 1, top = Math.max(1e-9, ...rows.map((r) => num(r.amount)));
  const open = none || loading ? undefined : [...projects, ...models].find((r) => r.id === openId), moved = open && change(open);

  const area = useWorkArea({
    newTab: false, defaultOpen: true,
    tabs: [{ id: "details", title: "Details", icon: "chart", content: loading ? <SkeletonDetail label="Loading details" /> : !open ? <EmptyState bare tall icon={null} title="Nothing open" text="Pick a project or a model to see what it cost." /> : (
      <Detail key={open.id} leading={<i className="ax-agent-usage-swatch" style={{ background: toneColor(open.tone, open.id) }} />} title={open.name} text={t.month}>
        <DetailSection title="About"><Facts items={[{ label: "This month", value: m.full(num(open.amount)) }, { label: "Last month", value: open.last !== undefined && m.full(open.last) }, { label: "Change", value: moved?.text }]} /></DetailSection>
        {!!open.days?.length && <DetailSection title={t.perDay}><DayBars days={open.days} color={toneColor(open.tone, open.id)} format={m.full} month={t.monthShort} /></DetailSection>}
        {!!open.tasks?.length && <DetailSection title={t.costMost}><ul className="ax-agent-usage-tasks">{open.tasks.map((x, i) => <li key={i}><span><span className="ax-cut" title={x.title}>{x.title}</span><small className="ax-num ax-muted">{x.runs.toLocaleString("en-US")} {x.runs === 1 ? "run" : "runs"}</small></span><span className="ax-num">{m.row(num(x.cost))}</span></li>)}</ul></DetailSection>}
      </Detail>
    ) }],
  });

  return (
    <AppShell active="Usage" nav={agentNav({ Inbox: 5 })} sideCards={false} onNavigate={onNavigate} workArea={area} panelTitle="Details" className={cx("ax-agent-usage", className)}>
      <Styles id="agent-usage" css={css} />
      <PageHeader title={t.usage}><span className="ax-muted ax-agent-usage-month">{t.month}</span></PageHeader>
      <Page width={720}>
        {none ? <EmptyState icon={<ShellIcon name="chart" />} title="Nothing spent yet" text="What your agents cost shows up here as soon as a run finishes." action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.("Tasks")}>Start a task</Button>} /> : <>
          <section className="ax-agent-usage-card" aria-label={t.spent}>
            {loading ? <Loading label="Loading usage"><Skeleton width={110} height={12} /><div style={{ height: 12 }} /><Skeleton width={180} height={30} /><div style={{ height: 24 }} /><Skeleton height={190} radius={10} /></Loading> : <>
              <h2>{t.spent}</h2>
              <p className="ax-agent-usage-sum ax-num"><NumberTicker value={spent} format={m.options} locale="en-US" />{pulse && <span key={pulse.id} className="ax-agent-usage-pulse">+{m.full(num(pulse.cost))} · {pulse.task}</span>}</p>
              <p className="ax-agent-usage-line" data-warn={(limit !== null && end > limit) || undefined}>{limit !== null && end > limit && <Icon name="alert" size={14} />}{sentence}</p>
              <Curve costs={costs} total={daysInMonth} budget={limit} end={end} money={m} month={t.monthShort} budgetLabel={t.budget} label={`${t.spent}: ${m.full(spent)}. ${sentence}`} />
              <dl>{([[t.tasks, s.tasks], [t.runs, s.runs], [t.tokens, s.tokens]] as const).map(([label, value]) => value !== undefined && <div key={label}><dt>{label}</dt><dd className="ax-num"><NumberTicker value={value} locale="en-US" format={value >= 10_000 ? { notation: "compact", maximumFractionDigits: 1 } : {}} /></dd></div>)}{!!s.tasks && <div><dt>{t.perTask}</dt><dd className="ax-num"><NumberTicker value={spent / s.tasks} format={m.options} locale="en-US" /></dd></div>}</dl>
            </>}
          </section>
          <header className="ax-agent-usage-head"><h2>{t.whereItWent}</h2><SegmentedControl kind="tabs" size="sm" aria-label={t.whereItWent} value={view} onChange={setView} options={[{ value: "projects", label: t.projects }, { value: "models", label: t.models }]} /></header>
          {loading ? <Loading label="Loading breakdown"><SkeletonRows count={4} text={false} /></Loading> : rows.length ? <List key={view} label={t.whereItWent}>{rows.map((r, i) => { const by = change(r), share = Math.max(0, num(r.amount)) / sum; return (
            <li key={r.id}><button type="button" data-rove className="ax-agent-usage-row" aria-current={r.id === openId ? "true" : undefined} aria-label={`${r.name}, ${m.full(num(r.amount))}, ${Math.round(share * 100)}%${by ? `, ${by.say}` : ""}`} onClick={() => { setOpenId(r.id); area.show("details"); onSelect?.(view, r.id); }}>
              <span className="ax-cut" title={r.name}>{r.name}</span><span className="ax-agent-usage-bar"><i style={{ width: `${(Math.max(0, num(r.amount)) / top) * 100}%`, background: toneColor(r.tone, r.id), animationDelay: `${i * 50}ms` }} /></span><span className="ax-num" title={m.full(num(r.amount))}>{m.row(num(r.amount))}</span><span className="ax-num ax-muted" data-way={by?.way}>{by?.text ?? "–"}</span>
            </button></li>
          ); })}</List> : <EmptyState bare icon={null} title={`No ${view} yet`} />}
          {!loading && notes.length > 0 && <><header className="ax-agent-usage-head"><h2>{t.worthALook}</h2></header><ul className="ax-agent-usage-notes">{notes.map((n) => <li key={n.id}><Icon name={NOTE_ICON[n.kind] ?? "info"} size={16} /><div><p>{n.text}</p>{n.detail && <p className="ax-muted">{n.detail}</p>}</div><span>{n.badge && <Tag>{n.badge}</Tag>}<Button size="sm" variant="secondary" aria-label={`${t.open}: ${n.text}`} onClick={() => (onOpenNote ? onOpenNote(n) : onNavigate?.("Runs"))}>{t.open}</Button></span></li>)}</ul></>}
        </>}
      </Page>
      <Live>{pulse ? `+${m.full(num(pulse.cost))} · ${pulse.task}` : ""}</Live>
    </AppShell>
  );
}

function Curve({ costs, total, budget, end, money: m, month, budgetLabel, label }: { costs: number[]; total: number; budget: number | null; end: number; money: ReturnType<typeof money>; month: string; budgetLabel: string; label: string }) {
  const box = useRef<HTMLDivElement>(null), width = Math.max(200, useWidth(box, 640)), fade = useId();
  const [day, setDay] = useState<number | null>(null), [read, setRead] = useState("");
  const H = 190, base = 168, count = Math.max(total, costs.length, 2);
  let run = 0; const sums = costs.map((c) => (run += c));
  const high = Math.max(budget ?? 0, end, run, 1) * 1.12, x = (d: number) => 6 + ((d - 1) / (count - 1)) * (width - 12), y = (v: number) => base - (v / high) * (base - 12);
  const path = sums.map((v, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join(""), last = costs.length;
  const at = day !== null && day < costs.length ? day : null, say = (i: number) => `${month} ${i + 1}: ${m.full(costs[i])}, ${m.full(sums[i])} so far`;
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape" && day !== null) { e.preventDefault(); e.stopPropagation(); return setDay(null); }
    if (e.metaKey || e.ctrlKey || e.altKey || !/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) return;
    e.preventDefault();
    const next = at === null ? (e.key === "Home" ? 0 : costs.length - 1) : moveIndex(e.key, at, costs.length) ?? at;
    setDay(next); setRead(say(next));
  };
  const ticks = [...new Set([1, 8, 15, 22, count])].filter((d) => d <= count);
  return (
    <div ref={box} className="ax-agent-usage-curve" role="img" tabIndex={0} aria-label={label} onKeyDown={keys} onBlur={() => setDay(null)} onPointerLeave={() => setDay(null)} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setDay(Math.max(0, Math.min(costs.length - 1, Math.round(((e.clientX - r.left - 6) / (width - 12)) * (count - 1))))); }}>
      <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} aria-hidden="true">
        <defs><linearGradient id={fade} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--x-blue)" stopOpacity=".2" /><stop offset="1" stopColor="var(--x-blue)" stopOpacity="0" /></linearGradient></defs>
        <path d={`M0 ${base}H${width}`} className="ax-agent-usage-base" />
        {budget !== null && <><path d={`M0 ${y(budget)}H${width}`} className="ax-agent-usage-budget" /><text x={2} y={y(budget) - 6}>{budgetLabel} {m.whole(budget)}</text></>}
        {last > 1 && <path d={`${path}L${x(last)} ${base}L${x(1)} ${base}Z`} fill={`url(#${fade})`} className="ax-agent-usage-fill" />}
        {last < count && last > 0 && <path d={`M${x(last)} ${y(run)}L${x(count)} ${y(end)}`} className="ax-agent-usage-forecast" />}
        <path d={path} pathLength={1} className="ax-agent-usage-path" />
        {at !== null && <><path d={`M${x(at + 1)} 6V${base}`} className="ax-agent-usage-rule" /><circle cx={x(at + 1)} cy={y(sums[at])} r="4" /></>}
        {ticks.map((d, i) => <text key={d} x={x(d)} y={H - 4} textAnchor={!i ? "start" : i === ticks.length - 1 ? "end" : "middle"}>{i ? d : `${month} 1`}</text>)}
      </svg>
      {last > 0 && <i className="ax-agent-usage-today" aria-hidden="true" style={{ left: x(last), top: y(run) }} />}
      {at !== null && <span className="ax-agent-usage-tip ax-num" aria-hidden="true" style={{ left: Math.max(72, Math.min(width - 72, x(at + 1))) } as CSSProperties}><b>{m.full(costs[at])}</b> on {month} {at + 1}<br />{m.full(sums[at])} so far</span>}
      <Live>{read}</Live>
    </div>
  );
}

function DayBars({ days, color, format, month }: { days: number[]; color: string; format: (n: number) => string; month: string }) {
  const list = days.map((d) => Math.max(0, num(d))), top = Math.max(1e-9, ...list), best = list.indexOf(Math.max(...list));
  return <div className="ax-agent-usage-days"><div role="img" aria-label={`${days.length} days, the most on ${month} ${best + 1}: ${format(list[best])}`}>{list.map((d, i) => <i key={i} title={`${month} ${i + 1}: ${format(d)}`} style={{ height: `${Math.max(3, (d / top) * 100)}%`, background: color, animationDelay: `${i * 18}ms` }} />)}</div><p className="ax-muted ax-num"><span>{month} 1</span><span>Today</span></p></div>;
}

const css = /* css */ `
.ax-agent-usage-month { margin-left: 8px; font-size: 12px; }
.ax-agent-usage-card { padding: 16px 18px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); } .ax-agent-usage-card h2, .ax-agent-usage-head h2 { font-size: 13px; font-weight: 500; } .ax-agent-usage-card > h2 { color: var(--x-muted); }
.ax-agent-usage-sum { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; margin-top: 2px; font-size: 30px; line-height: 40px; font-weight: 600; letter-spacing: -.02em; }
.ax-agent-usage-pulse { padding: 0 9px; border-radius: 99px; font-size: 12px; line-height: 22px; font-weight: 500; letter-spacing: 0; color: var(--x-blue); background: color-mix(in srgb, var(--x-blue) 12%, transparent); animation: ax-agent-usage-pulse 3.6s var(--x-ease) both; }
.ax-agent-usage-line { display: flex; gap: 6px; color: var(--x-muted); } .ax-agent-usage-line svg { flex: none; margin-top: 3px; color: var(--x-amber); } .ax-agent-usage-line[data-warn] { color: var(--x-ink); }
.ax-agent-usage-curve { position: relative; height: 190px; margin: 14px 0 6px; border-radius: var(--x-r); touch-action: pan-y; } .ax-agent-usage-curve svg { display: block; } .ax-agent-usage-curve path:not(.ax-agent-usage-fill) { fill: none; } .ax-agent-usage-curve text { font-size: 11px; fill: var(--x-muted); font-variant-numeric: tabular-nums; }
.ax-agent-usage-base { stroke: var(--x-border); } .ax-agent-usage-budget { stroke: var(--x-border2); stroke-dasharray: 2 3; } .ax-agent-usage-rule { stroke: var(--x-border2); } .ax-agent-usage-forecast { stroke: var(--x-blue); stroke-width: 1.500; stroke-dasharray: 3 5; opacity: .6; } .ax-agent-usage-path { stroke: var(--x-blue); stroke-width: 2; stroke-linejoin: round; stroke-dasharray: 1 1; animation: ax-agent-usage-draw .4s var(--x-ease); } .ax-agent-usage-fill { animation: ax-agent-usage-fade .4s .2s backwards; } .ax-agent-usage-curve circle { fill: var(--x-blue); stroke: var(--x-surface); stroke-width: 2; }
.ax-agent-usage-today { position: absolute; width: 9px; height: 9px; margin: -4.5px; border-radius: 50%; background: var(--x-blue); box-shadow: 0 0 0 2px var(--x-surface); transition: top .4s var(--x-ease); } .ax-agent-usage-today::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: var(--x-blue); animation: ax-agent-usage-breathe 2.4s ease-out infinite; }
.ax-agent-usage-tip { position: absolute; top: 0; translate: -50% 0; padding: 6px 10px; border-radius: var(--x-r); font-size: 12px; line-height: 17px; white-space: nowrap; pointer-events: none; color: var(--x-muted); background: var(--x-overlay); box-shadow: var(--x-pop); } .ax-agent-usage-tip b { font-weight: 500; color: var(--x-ink); }
.ax-agent-usage-card dl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 12px 0 0; padding-top: 14px; border-top: .5px solid var(--x-border); } .ax-agent-usage-card dt { font-size: 12px; color: var(--x-muted); } .ax-agent-usage-card dd { margin: 2px 0 0; font-size: 15px; font-weight: 500; }
.ax-agent-usage-head { display: flex; align-items: center; justify-content: space-between; min-height: 30px; margin: 26px 2px 8px; }
.ax-agent-usage-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) 92px 52px; align-items: center; gap: 14px; width: 100%; min-height: 40px; padding: 0 10px; border-radius: var(--x-r); text-align: left; } .ax-agent-usage-row:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-agent-usage-row[aria-current] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-usage-row:focus-visible { outline-offset: -2px; } .ax-agent-usage-row .ax-num { text-align: right; } .ax-agent-usage-row [data-way] { font-size: 12px; } 
.ax-agent-usage-bar { height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--x-ink) 5%, transparent); } .ax-agent-usage-bar i { display: block; height: 100%; border-radius: 3px; transform-origin: left; transition: width .4s var(--x-ease); animation: ax-agent-usage-grow .4s var(--x-ease) backwards; }
.ax-agent-usage-notes li { display: flex; align-items: flex-start; gap: 12px; padding: 11px 10px; } .ax-agent-usage-notes li + li { border-top: .5px solid var(--x-border); } .ax-agent-usage-notes li > svg { flex: none; margin-top: 2px; color: var(--x-amber); } .ax-agent-usage-notes li > div { flex: 1; min-width: 0; } .ax-agent-usage-notes li > span { display: flex; align-items: center; gap: 8px; flex: none; }
.ax-agent-usage-swatch { flex: none; width: 10px; height: 10px; border-radius: 3px; } .ax-agent-usage-tasks li { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; } .ax-agent-usage-tasks li > span:first-child { display: grid; min-width: 0; } .ax-agent-usage-tasks small { font-size: 12px; }
.ax-agent-usage-days > div { display: flex; align-items: flex-end; gap: 2px; height: 70px; } .ax-agent-usage-days i { flex: 1; border-radius: 2px 2px 0 0; transform-origin: bottom; animation: ax-agent-usage-rise .4s var(--x-ease) backwards; } .ax-agent-usage-days p { display: flex; justify-content: space-between; margin-top: 5px; font-size: 12px; }
@keyframes ax-agent-usage-draw { from { stroke-dashoffset: 1; } }
@keyframes ax-agent-usage-fade { from { opacity: 0; } }
@keyframes ax-agent-usage-grow { from { transform: scaleX(0); } }
@keyframes ax-agent-usage-rise { from { transform: scaleY(0); } }
@keyframes ax-agent-usage-breathe { 0% { opacity: .5; } 70%, 100% { opacity: 0; transform: scale(3); } }
@keyframes ax-agent-usage-pulse { 0% { opacity: 0; transform: translateY(8px); } 8%, 88% { opacity: 1; transform: none; } 100% { opacity: 0; } }
@container ax-shell-main (max-width: 620px) { .ax-agent-usage-card dl { grid-template-columns: 1fr 1fr; } .ax-agent-usage-row { grid-template-columns: minmax(0, 1fr) 88px 48px; gap: 10px; } .ax-agent-usage-bar { display: none; } .ax-agent-usage-notes li { flex-wrap: wrap; } .ax-agent-usage-notes li > div { flex: 1 0 calc(100% - 28px); } .ax-agent-usage-notes li > span { margin-left: 28px; } }
@media (pointer: coarse) { .ax-agent-usage-row { min-height: 44px; } }
`;
