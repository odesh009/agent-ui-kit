"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../components/button";
import { DropdownMenu } from "../components/dropdown-menu";
import { SegmentedControl } from "../components/segmented-control";
import { TrendChart } from "../components/trend-chart";
import { clamp, formatCompact, formatMoney, hash, toneColor } from "../lib/agent";
import { cx, Icon, Live, Mark, Styles } from "../lib/core";
import { AppShell, agentNav, EmptyState, Loading, Page, PageHeader, PageTabs, PageToolbar, Skeleton, ShellIcon, useRove, type ShellUser } from "../lib/shell";

/*
 * Model usage – how a project's agents use AI models: four numbers, tokens per day as a line per model, and a row per model.
 */

export type AanRange = "7d" | "30d" | "90d";
export type AanTab = "models" | "makers";
export type AanModel = {
  id: string;
  name: string;
  maker?: string;
  logo?: ReactNode;
  /** A tone name or any CSS color for its line */
  color?: string;
  runs: number;
  tokens: number;
  cost: number;
  /** 0 to 1 */
  success?: number;
  /** Against the period before, as a share: 0.12 is 12 % more */
  change?: { runs?: number; tokens?: number };
  /** e.g. "2 min ago" */
  lastUsed?: string;
  /** Tokens per day, oldest first; the last one is today */
  daily: number[];
};
export type AgentAnalyticsScreenProps = {
  /** The project in the head */
  project?: string;
  /** The projects in its switch, with a line under each */
  projects?: { name: string; sub?: string }[];
  /** Another project was picked */
  onProject?: (name: string) => void;
  /** The models over the period, or a function that returns them for one. Left out, a sample that scales with the period */
  models?: AanModel[] | ((range: AanRange) => AanModel[]);
  /** The last day of the period */
  today?: Date;
  /** Another tab was picked */
  onTab?: (tab: AanTab) => void;
  /** Export in the head */
  onExport?: (range: AanRange) => void;
  /** Gray numbers, chart and rows */
  loading?: boolean;
  /** No runs yet */
  empty?: boolean;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const DAYS: Record<AanRange, number> = { "7d": 7, "30d": 30, "90d": 90 };
const PROJECTS = [{ name: "Support Copilot", sub: "5 agents" }, { name: "Market research", sub: "3 agents" }, { name: "Evalkit", sub: "2 agents" }];
const BASE: [string, string, string, string, number, number, number, number, number, string][] = [
  ["Claude Opus 5.5", "Anthropic", "orange", "opus", 14_200_000, 26_000, 9, 0.982, 0.14, "just now"], ["Claude Haiku 5.5", "Anthropic", "amber", "haiku", 9_600_000, 6_100, 0.9, 0.971, 0.31, "1 min ago"], ["Gemini Pro", "Google", "blue", "gemini", 6_900_000, 19_000, 3.2, 0.958, -0.08, "4 min ago"], ["GPT", "OpenAI", "teal", "gpt", 4_800_000, 16_500, 5.1, 0.964, 0.03, "12 min ago"], ["Mistral Large", "Mistral", "purple", "mistral", 1_700_000, 11_000, 2, 0.921, -0.22, "3 h ago"],
];
function sample(range: AanRange, project: string): AanModel[] {
  const scale = 0.5 + (hash(project) % 100) / 80;
  return BASE.map(([name, maker, color, id, perDay, perRun, price, success, trend, lastUsed]) => {
    const daily = Array.from({ length: DAYS[range] }, (_, i, { length } = { length: DAYS[range] }) => {
      const back = length - 1 - i, week = [0.55, 1, 1.08, 1.12, 1.05, 0.96, 0.5][(((2 - back) % 7) + 7) % 7];
      return Math.round(perDay * scale * week * (1 - (trend * back) / 90) * (0.88 + (hash(`${id}${back}`) % 100) / 400));
    });
    const tokens = daily.reduce((a, b) => a + b, 0);
    return { id, name, maker, color, daily, tokens, runs: Math.round(tokens / perRun), cost: (tokens / 1e6) * price, success, change: { tokens: trend, runs: trend * 0.8 }, lastUsed };
  });
}
const real = (n?: number) => (Number.isFinite(n) ? n! : 0);
const percent = (n?: number, digits = 1) => (Number.isFinite(n) ? `${(n! * 100).toFixed(digits)}%` : "–");
const sum = (list: AanModel[], key: "runs" | "tokens" | "cost") => list.reduce((n, m) => n + real(m[key]), 0);
/** Weighted by runs; models without a rate don't count */
const successOf = (list: AanModel[]) => { const known = list.filter((m) => Number.isFinite(m.success) && m.runs > 0), runs = sum(known, "runs"); return runs ? known.reduce((n, m) => n + m.success! * m.runs, 0) / runs : undefined; };
/** The change of the sum, worked back from what each one was before */
const changeOf = (list: AanModel[], key: "runs" | "tokens") => {
  const known = list.filter((m) => Number.isFinite(m.change?.[key]) && m.change![key]! > -1), before = known.reduce((n, m) => n + real(m[key]) / (1 + m.change![key]!), 0);
  return before ? sum(known, key) / before - 1 : undefined;
};
const merge = (list: AanModel[]): AanModel[] => [...new Set(list.map((m) => m.maker ?? "Other"))].map((maker) => {
  const of = list.filter((m) => (m.maker ?? "Other") === maker), days = Math.max(...of.map((m) => m.daily.length));
  return { ...of[0], id: `maker:${maker}`, name: maker, maker: of.map((m) => m.name).join(", "), runs: sum(of, "runs"), tokens: sum(of, "tokens"), cost: sum(of, "cost"), success: successOf(of), change: { runs: changeOf(of, "runs"), tokens: changeOf(of, "tokens") }, daily: Array.from({ length: days }, (_, i) => of.reduce((n, m) => n + real(m.daily[m.daily.length - days + i]), 0)) };
});
const Change = ({ value }: { value?: number }) => (!Number.isFinite(value) ? null : <span className="ax-agent-analytics-change ax-num" data-up={value! >= 0.0005 || undefined}>{value! > 0 ? "+" : value! < 0 ? "−" : ""}{Math.abs(value! * 100).toFixed(1)}%</span>);

export function AgentAnalyticsScreen({ project = "Support Copilot", projects = PROJECTS, onProject, models, today, onTab, onExport, loading, empty, workspace, user, onNavigate, className }: AgentAnalyticsScreenProps) {
  const [seen, setSeen] = useState(project);
  const [name, setName] = useState(project);
  if (seen !== project) { setSeen(project); setName(project); }
  const [tab, setTab] = useState<AanTab>("models");
  const [range, setRange] = useState<AanRange>("30d");
  const [hidden, setHidden] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [end] = useState(() => (models ? new Date() : new Date(2026, 5, 9)));

  const raw = empty ? [] : models === undefined ? sample(range, name) : typeof models === "function" ? models(range) : models;
  const rows = (tab === "makers" ? merge(raw) : raw.slice()).sort((a, b) => real(b.tokens) - real(a.tokens));
  const total = sum(rows, "tokens"), days = Math.max(1, ...rows.map((m) => m.daily.length));
  const colorOf = (m: AanModel) => toneColor(m.color, m.id);
  const visible = rows.filter((m) => !hidden.includes(m.id));
  const only = visible.length === 1 && rows.length > 1 ? visible[0].id : null;
  const last = today ?? end;
  const dates = Array.from({ length: days }, (_, i) => new Date(last.getFullYear(), last.getMonth(), last.getDate() - (days - 1 - i)));
  const short = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }), long = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });
  const solo = (id: string) => setHidden(only === id ? [] : rows.filter((m) => m.id !== id).map((m) => m.id));
  const legend = (id: string) => setHidden((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const pick = (next: AanTab) => { setTab(next); setHidden([]); setHover(null); onTab?.(next); };
  const body = useRef<HTMLTableSectionElement>(null);
  const rove = useRove(body, "y");
  const none = !loading && !rows.length;
  const strip = [
    { label: "Runs", value: sum(rows, "runs").toLocaleString("en-US"), change: changeOf(rows, "runs") }, { label: "Success", value: percent(successOf(rows)) },
    { label: "Tokens", value: formatCompact(total), change: changeOf(rows, "tokens") }, { label: "Cost", value: formatMoney(sum(rows, "cost")) },
  ];
  const Logo = ({ m, size }: { m: AanModel; size: number }) => <Mark name={m.name} color={colorOf(m)} size={size}>{tab === "models" && m.logo}</Mark>;
  const kind = tab === "models" ? "Model" : "Maker";

  return (
    <AppShell active="Usage" nav={agentNav({ Inbox: 5 })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} className={cx("ax-agent-analytics", className)}>
      <Styles id="agent-analytics" css={css} />
      <PageHeader title="Model usage" actions={<Button size="sm" variant="secondary" aria-label="Export" disabled={loading || none} icon={<Icon name="upload" size={14} />} onClick={() => onExport?.(range)}><span className="ax-agent-analytics-wide">Export</span></Button>}>
        <DropdownMenu aria-label="Project" width={220} items={(projects.some((p) => p.name === name) ? projects : [{ name }, ...projects]).map((p) => ({ label: p.name, description: "sub" in p ? p.sub : undefined, checked: p.name === name, onSelect: () => { setName(p.name); onProject?.(p.name); } }))}
          trigger={({ triggerProps }) => <button type="button" {...triggerProps} className="ax-agent-analytics-project" aria-label={`Project: ${name}`}><ShellIcon name="folder" size={14} /><span className="ax-cut">{name}</span><Icon name="chevron" size={12} /></button>} />
      </PageHeader>
      <PageToolbar label="View and period" end={<SegmentedControl size="sm" variant="tray" aria-label="Period" value={range} onChange={setRange} options={[{ value: "7d", label: "7 days" }, { value: "30d", label: "30 days" }, { value: "90d", label: "90 days" }]} />}>
        <PageTabs<AanTab> label="Group by" value={tab} onChange={pick} tabs={[{ id: "models", label: "Models" }, { id: "makers", label: "Makers" }]} />
      </PageToolbar>
      <Page width={1040}>
        <dl className="ax-agent-analytics-strip" aria-busy={loading || undefined}>{strip.map((s) => <div key={s.label}><dt>{s.label}</dt><dd className="ax-num">{loading ? <Skeleton width={84} height={18} line={28} /> : none ? "–" : <>{s.value}<Change value={s.change} /></>}</dd></div>)}</dl>
        {loading ? <Loading label="Loading usage"><Skeleton width={260} height={10} line={28} /><Skeleton width="100%" height={220} radius={8} /><div className="ax-agent-analytics-sk">{Array.from({ length: 5 }, (_, i) => <span key={i}><Skeleton width={22} height={22} radius={6} /><Skeleton width={90 + ((i * 31) % 50)} height={10} /><i /><Skeleton width={48} height={10} /><Skeleton width={48} height={10} /></span>)}</div></Loading>
          : none ? <EmptyState title="No runs yet" text="Once an agent of this project runs, its models, tokens and cost show up here." icon={<ShellIcon name="chart" />} />
          : <>
            <section aria-label="Tokens per day">
              <ul className="ax-agent-analytics-legend" aria-label="Lines in the chart">{rows.map((m) => { const on = !hidden.includes(m.id); return <li key={m.id}><button type="button" aria-pressed={on} onClick={() => legend(m.id)} onPointerEnter={() => setHover(m.id)} onPointerLeave={() => setHover(null)}><i style={{ background: colorOf(m) }} />{m.name}</button></li>; })}</ul>
              <TrendChart label={`Tokens per day by ${kind.toLowerCase()}`} height={220} labels={dates.map((d) => short.format(d))} tooltipLabels={dates.map((d) => long.format(d))} format={formatCompact} emptyText="Pick a line above to show it"
                series={visible.map((m) => ({ label: m.name, color: hover && hover !== m.id && visible.some((v) => v.id === hover) ? `color-mix(in srgb, ${colorOf(m)} 20%, transparent)` : colorOf(m), values: [...Array.from({ length: days - m.daily.length }, () => null), ...m.daily.map(real)] }))} />
            </section>
            <table className="ax-agent-analytics-table">
              <thead><tr><th scope="col">{kind}</th><th scope="col" data-end>Runs</th><th scope="col" data-end>Tokens</th><th scope="col" data-col="share">Share</th><th scope="col" data-end data-col="success">Success</th><th scope="col" data-end data-col="cost">Cost</th><th scope="col" data-end data-col="last">Last used</th></tr></thead>
              <tbody ref={body} onKeyDown={rove}>{rows.map((m) => {
                const share = total ? clamp(real(m.tokens) / total, 0, 1) : 0;
                return (
                  <tr key={m.id} data-off={hidden.includes(m.id) || undefined} onPointerEnter={() => setHover(m.id)} onPointerLeave={() => setHover(null)}>
                    <td><button type="button" data-rove className="ax-agent-analytics-name" aria-pressed={only === m.id} onClick={() => solo(m.id)} onFocus={() => setHover(m.id)} onBlur={() => setHover(null)}
                      aria-label={`${m.name}${m.maker ? `, ${m.maker}` : ""}: ${real(m.runs).toLocaleString("en-US")} runs, ${formatCompact(real(m.tokens))} tokens, ${percent(share, 0)} of all, ${percent(m.success)} success, ${formatMoney(real(m.cost))}${m.lastUsed ? `, last used ${m.lastUsed}` : ""}`}>
                      <Logo m={m} size={24} /><span><b className="ax-cut" title={m.name}>{m.name}</b><small className="ax-cut" title={m.maker}>{m.maker}</small></span></button></td>
                    <td data-end className="ax-num">{real(m.runs).toLocaleString("en-US")}</td>
                    <td data-end className="ax-num">{formatCompact(real(m.tokens))}<Change value={m.change?.tokens} /></td>
                    <td data-col="share"><span className="ax-agent-analytics-share"><i><i style={{ width: `${share * 100}%`, "--c": colorOf(m) } as CSSProperties} /></i><span className="ax-num">{percent(share, 0)}</span></span></td>
                    <td data-end data-col="success" className="ax-num">{percent(m.success)}</td>
                    <td data-end data-col="cost" className="ax-num">{formatMoney(real(m.cost))}</td>
                    <td data-end data-col="last" className="ax-muted">{m.lastUsed ?? "–"}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </>}
      </Page>
      <Live>{loading || none ? "" : only ? `Showing ${rows.find((m) => m.id === only)?.name} only` : `${visible.length} of ${rows.length} shown`}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-agent-analytics-project { display: inline-flex; align-items: center; gap: 6px; min-width: 0; height: 28px; margin-left: 4px; padding: 0 8px; border-radius: var(--x-r); color: var(--x-muted); } .ax-agent-analytics-project:hover, .ax-agent-analytics-project[aria-expanded="true"] { background: var(--x-subtle); color: var(--x-ink); } .ax-agent-analytics-project svg { flex: none; }
.ax-agent-analytics-strip { display: grid; grid-template-columns: repeat(4, 1fr); margin-bottom: 26px; border-block: .5px solid var(--x-border); } .ax-agent-analytics-strip > div { padding: 12px 16px; min-width: 0; } .ax-agent-analytics-strip > div + div { border-left: .5px solid var(--x-border); } .ax-agent-analytics-strip > div:first-child { padding-left: 4px; }
.ax-agent-analytics-strip dt { font-size: 12px; color: var(--x-muted); } .ax-agent-analytics-strip dd { margin: 0; font-size: 20px; line-height: 28px; font-weight: 600; white-space: nowrap; }
.ax-agent-analytics-change { margin-left: 7px; font-size: 12px; font-weight: 400; color: var(--x-muted); } .ax-agent-analytics-change[data-up] { color: color-mix(in srgb, var(--x-green) 78%, var(--x-ink)); }
.ax-agent-analytics-legend { display: flex; flex-wrap: wrap; gap: 2px; margin: 0 0 10px -7px; } .ax-agent-analytics-legend button { display: flex; align-items: center; gap: 7px; height: 26px; padding: 0 7px; border-radius: var(--x-rs); font-size: 12px; } .ax-agent-analytics-legend button:hover { background: var(--x-subtle); } .ax-agent-analytics-legend i { width: 10px; height: 3px; border-radius: 2px; } .ax-agent-analytics-legend button[aria-pressed="false"] { color: var(--x-faint); text-decoration: line-through; } .ax-agent-analytics-legend button[aria-pressed="false"] i { opacity: .3; }
.ax-agent-analytics-table { width: 100%; margin-top: 24px; border-collapse: collapse; } .ax-agent-analytics-table th { height: 30px; padding: 0 10px; text-align: left; font-size: 12px; font-weight: 400; color: var(--x-muted); white-space: nowrap; } .ax-agent-analytics-table td { height: 50px; padding: 0 10px; border-top: .5px solid var(--x-border); white-space: nowrap; } .ax-agent-analytics-table [data-end] { text-align: right; } .ax-agent-analytics-table :is(th, td):first-child { width: 34%; max-width: 0; padding-left: 8px; }
.ax-agent-analytics-table tbody tr { position: relative; transition: opacity .15s; } .ax-agent-analytics-table tbody tr:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-analytics-table tr[data-off] { opacity: .5; }
.ax-agent-analytics-name { display: flex; align-items: center; gap: 11px; width: 100%; } .ax-agent-analytics-name > span:last-child { min-width: 0; } .ax-agent-analytics-name :is(b, small) { display: block; } .ax-agent-analytics-name b { font-weight: 500; } .ax-agent-analytics-name small { font-size: 12px; line-height: 17px; color: var(--x-muted); }
.ax-agent-analytics-name::after { content: ""; position: absolute; inset: 0; } .ax-agent-analytics .ax-agent-analytics-name:focus-visible { outline: none; } .ax-agent-analytics-name:focus-visible::after { outline: 2px solid var(--x-focus); outline-offset: -2px; border-radius: var(--x-r); }
.ax-agent-analytics-share { display: flex; align-items: center; gap: 9px; } .ax-agent-analytics-share > i { width: 72px; height: 4px; border-radius: 2px; overflow: hidden; background: var(--x-subtle); } .ax-agent-analytics-share i i { display: block; height: 100%; border-radius: 2px; background: var(--c); transition: width .4s var(--x-ease); } .ax-agent-analytics-share > span { font-size: 12px; color: var(--x-muted); }
.ax-agent-analytics-sk { margin-top: 28px; } .ax-agent-analytics-sk > span { display: flex; align-items: center; gap: 14px; height: 50px; border-top: .5px solid var(--x-border); } .ax-agent-analytics-sk i { flex: 1; }
@container ax-shell-main (max-width: 860px) { .ax-agent-analytics-table :is([data-col="success"], [data-col="last"]) { display: none; } }
@container ax-shell-main (max-width: 700px) { .ax-agent-analytics-strip { grid-template-columns: 1fr 1fr; } .ax-agent-analytics-strip > div:nth-child(odd) { border-left: 0; padding-left: 4px; } .ax-agent-analytics-strip > div:nth-child(n+3) { border-top: .5px solid var(--x-border); } }
@container ax-shell-main (max-width: 520px) { .ax-agent-analytics-wide, .ax-agent-analytics-table :is([data-col="share"], [data-col="cost"]) { display: none; } .ax-agent-analytics-table td .ax-agent-analytics-change { display: none; } .ax-agent-analytics-table :is(th, td) { padding-inline: 6px; } .ax-agent-analytics-table :is(th, td):first-child { width: 56%; } }
`;
