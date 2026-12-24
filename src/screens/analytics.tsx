"use client";

import { useState, type CSSProperties } from "react";
import { Button } from "../components/button";
import { KpiChart, type KpiSeries } from "../components/kpi-chart";
import { SegmentedControl } from "../components/segmented-control";
import { TrendChart } from "../components/trend-chart";
import { AgentStyles, formatCompact, Tag, toneColor } from "../lib/agent";
import { cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, appNav, EmptyState, Loading, Page, PageHeader, ShellIcon, Skeleton, useNotify, type ShellUser } from "../lib/shell";

/*
 * Analytics – revenue at a glance: key figures, the lines per channel, what the revenue is made of, the best products
 * and how the weeks compare.
 */

export type AnalyticsScreenStat = { label: string; /** Shown as given */ value: string; /** Shown as given, e.g. "+12.4%" */ delta: string; bars: number[]; /** Which way of the delta is good news */ good?: "up" | "down" };
export type AnalyticsScreenLine = { label: string; value: string; spark: number[]; tone?: "up" | "down" | "flat" };
export type AnalyticsScreenProduct = { label: string; value: string; /** In percent of the best one */ share: number };
export type AnalyticsScreenProps = {
  /** Key figures on top */
  stats?: AnalyticsScreenStat[];
  /** Lines of the revenue breakdown */
  breakdown?: AnalyticsScreenLine[];
  /** Top products */
  products?: AnalyticsScreenProduct[];
  /** Lines of the revenue chart, one value per day, oldest first */
  channels?: KpiSeries[];
  /** One label per day; counted back from the last day when left out */
  days?: string[];
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray placeholders in the same cards */
  loading?: boolean;
  /** No data yet */
  empty?: boolean;
  /** The empty state's Connect store button */
  onConnect?: () => void;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const wave = (base: number, step: number, swing: number, shift: number) => Array.from({ length: 42 }, (_, i) => Math.round(base + i * step + Math.sin((i + shift) / 1.11) * swing + Math.cos(i * 1.9 + shift) * swing * 0.35));
const CHANNELS: KpiSeries[] = [{ label: "Online store", color: "blue", values: wave(2900, 34, 380, 0) }, { label: "Marketplace", color: "teal", values: wave(1700, 12, 240, 2) }, { label: "Retail", color: "amber", values: wave(980, -3, 210, 4) }];
const STATS: AnalyticsScreenStat[] = [
  { label: "Revenue", value: "$201,408", delta: "+12.4%", bars: [28, 31, 30, 34, 33, 38, 41, 40, 44, 47] }, { label: "Orders", value: "3,184", delta: "+8.1%", bars: [30, 29, 33, 31, 35, 36, 34, 38, 39, 41] },
  { label: "Average order", value: "$63.26", delta: "+3.9%", bars: [36, 35, 37, 36, 38, 37, 39, 38, 40, 40] }, { label: "Refund rate", value: "2.1%", delta: "-0.4%", bars: [30, 31, 28, 29, 27, 25, 26, 24, 23, 22], good: "down" },
];
const BREAKDOWN: AnalyticsScreenLine[] = [
  { label: "Gross sales", value: "$225,028", spark: [40, 42, 41, 45, 47, 50, 52], tone: "up" }, { label: "Discounts", value: "−$14,210", spark: [20, 22, 21, 24, 26, 25, 28], tone: "down" }, { label: "Returns", value: "−$9,410", spark: [22, 20, 21, 18, 17, 16, 15], tone: "up" }, { label: "Shipping", value: "$11,680", spark: [30, 31, 30, 31, 30, 30, 31], tone: "flat" }, { label: "Taxes", value: "$18,320", spark: [24, 25, 25, 26, 28, 29, 30], tone: "flat" },
];
const PRODUCTS: AnalyticsScreenProduct[] = [{ label: "Linen shirt", value: "$38,410", share: 100 }, { label: "Canvas tote", value: "$29,960", share: 78 }, { label: "Wool socks, 3 pairs", value: "$21,130", share: 55 }, { label: "Rain jacket", value: "$17,280", share: 45 }, { label: "Travel mug", value: "$11,520", share: 30 }];
const SPANS = { "7": "Week", "14": "2 weeks", "30": "Month" };
type Span = keyof typeof SPANS;
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const real = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
const rose = (delta: string) => (/^\s*[-−–]/.test(delta) ? -1 : /[1-9]/.test(delta) ? 1 : 0);
/** Labels without dates: 12 d ago … yesterday, today */
const count = (n: number) => Array.from({ length: n }, (_, i) => (i === n - 1 ? "Today" : i === n - 2 ? "Yesterday" : `${n - 1 - i} days ago`));

export function AnalyticsScreen({ stats = STATS, breakdown = BREAKDOWN, products = PRODUCTS, channels = CHANNELS, days, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, onConnect, onNavigate, className }: AnalyticsScreenProps) {
  const notify = useNotify();
  const [span, setSpan] = useState<Span>("30");
  const n = Math.max(0, ...channels.map((c) => c.values.length)), labels = days?.length === n ? days : count(n), k = Math.min(n, Number(span));
  const cut = channels.map((c) => ({ ...c, values: c.values.slice(-k) }));
  const sum = (from: number, to: number) => channels.reduce((t, c) => t + c.values.slice(Math.max(0, from), Math.max(0, to)).reduce((a, b) => a + real(b), 0), 0);
  const total = sum(n - k, n), before = n >= 2 * k ? sum(n - 2 * k, n - k) : undefined;
  // Whole weeks, counted back from the last day
  const weeks = Math.floor(n / 7), week = Array.from({ length: weeks }, (_, i) => sum(n - (weeks - i) * 7, n - (weeks - i - 1) * 7));
  const best = Math.max(0, ...week), at = week.indexOf(best);
  const none = !!empty || (!loading && !stats.length && !breakdown.length && !products.length && !n);
  const save = () => {
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [["Day", ...channels.map((c) => c.label)], ...labels.map((d, i) => [d, ...channels.map((c) => c.values[i] ?? "")])].map((r) => r.map(cell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" })), a = document.createElement("a");
    a.href = url; a.download = "revenue-by-channel.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Revenue exported", { kind: "success", description: "revenue-by-channel.csv" });
  };
  return (
    <AppShell active="Analytics" nav={appNav} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} notify={notify} className={cx("ax-analytics", className)}>
      <Styles id="analytics" css={css} />
      <AgentStyles />
      <PageHeader title="Analytics" actions={<Button size="sm" variant="secondary" aria-label="Export" icon={<Icon name="upload" size={14} style={{ rotate: "180deg" }} />} disabled={loading || none} onClick={save}><span className="ax-analytics-wide">Export</span></Button>} />
      <Page width={1080}>
        {loading ? <Gray /> : none ? <EmptyState title="No revenue yet" text="Orders, channels and your best products show up here once a store is connected." icon={<ShellIcon name="chart" size={18} />} action={<Button size="sm" variant="secondary" onClick={onConnect}>Connect store</Button>} /> : (
          <div className="ax-analytics-page">
            <ul className="ax-analytics-stats" aria-label="Key figures">
              {stats.map((s, i) => { const way = rose(s.delta), good = way === 0 ? "gray" : (way > 0) === (s.good !== "down") ? "green" : "red", most = Math.max(1, ...s.bars.map(real)); return (
                <li key={i} className="ax-card"><span className="ax-muted ax-cut">{s.label}</span><p><strong className="ax-num ax-cut" title={s.value}>{s.value}</strong><Tag tone={good}><span className="ax-num">{s.delta}</span></Tag></p>
                  <span className="ax-analytics-bars" aria-hidden="true">{s.bars.map((b, j) => <i key={j} data-last={j === s.bars.length - 1 || undefined} style={{ height: `${Math.max(6, (real(b) / most) * 100)}%`, "--i": j } as CSSProperties} />)}</span></li>
              ); })}
            </ul>
            <div className="ax-analytics-two">
              <div className="ax-analytics-main">
                <SegmentedControl size="sm" variant="tray" aria-label="Period" className="ax-analytics-span" value={span} onChange={setSpan} options={(Object.keys(SPANS) as Span[]).map((s) => ({ value: s, label: SPANS[s] }))} />
                <KpiChart title="Revenue by channel" value={money(total)} delta={before === undefined ? undefined : total - before} labels={labels.slice(-k)} series={cut} format={(v) => `$${formatCompact(v)}`} footer={before === undefined ? undefined : `Against ${money(before)} in the ${k} days before`} emptyText="No revenue in this period" />
              </div>
              <section className="ax-card ax-analytics-card" aria-labelledby="ax-analytics-b"><h2 id="ax-analytics-b">Revenue breakdown</h2>
                <dl>{breakdown.map((b, i) => <div key={i}><dt className="ax-cut">{b.label}</dt><dd className="ax-analytics-spark" aria-hidden="true" style={{ color: toneColor(b.tone === "up" ? "green" : b.tone === "down" ? "red" : "gray") }}><Spark values={b.spark} /></dd><dd className="ax-num">{b.value}<span className="ax-sr">{b.tone === "up" ? ", getting better" : b.tone === "down" ? ", getting worse" : ""}</span></dd></div>)}</dl>{!breakdown.length && <p className="ax-muted">Nothing to break down yet</p>}</section>
            </div>
            <div className="ax-analytics-half">
              <section className="ax-card ax-analytics-card" aria-labelledby="ax-analytics-p"><h2 id="ax-analytics-p">Top products</h2>
                <ol>{products.map((p, i) => <li key={i}><span className="ax-cut" title={p.label}>{p.label}</span><b className="ax-num">{p.value}</b><i><i style={{ width: `${Math.min(100, Math.max(0, real(p.share)))}%` }} /></i></li>)}</ol>{!products.length && <p className="ax-muted">No products sold yet</p>}</section>
              <section className="ax-card ax-analytics-card" aria-labelledby="ax-analytics-w"><h2 id="ax-analytics-w">Revenue by week</h2>
                {weeks > 1 ? <><p className="ax-analytics-note">{at === weeks - 1 ? "This week is the best so far" : `The best week was ${weeks - 1 - at === 1 ? "last week" : `${weeks - 1 - at} weeks ago`}`}, with {money(best)}.</p>
                  <TrendChart variant="bar" label="Revenue by week" height={170} labels={week.map((_, i) => (i === weeks - 1 ? "This week" : i === weeks - 2 ? "Last week" : `${weeks - 1 - i} weeks ago`))} series={[{ label: "Revenue", values: week, color: "blue" }]} format={money} axisFormat={(v) => `$${formatCompact(v)}`} /></> : <p className="ax-muted">Shows up after two full weeks</p>}</section>
            </div>
          </div>
        )}
      </Page>
      <Live>{loading || none ? "" : `${SPANS[span]}: ${money(total)}`}</Live>
    </AppShell>
  );
}

function Spark({ values }: { values: number[] }) {
  const v = values.map(real), low = Math.min(...v), range = Math.max(...v) - low || 1;
  if (v.length < 2) return null;
  return <svg viewBox="0 0 56 18" width="56" height="18"><polyline points={v.map((y, i) => `${(1 + (i / (v.length - 1)) * 54).toFixed(1)},${(16 - ((y - low) / range) * 14).toFixed(1)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

const Gray = () => (
  <Loading label="Loading analytics"><div className="ax-analytics-page">
    <div className="ax-analytics-stats">{[0, 1, 2, 3].map((i) => <div key={i} className="ax-card"><Skeleton width={72} height={9} line={20} /><Skeleton width={108} height={18} line={30} /><Skeleton height={36} radius={4} style={{ marginTop: 12 }} /></div>)}</div>
    <div className="ax-analytics-two"><div className="ax-card ax-analytics-card"><Skeleton width={120} height={9} line={20} /><Skeleton width={140} height={20} line={32} /><Skeleton height={214} radius={8} style={{ marginTop: 14 }} /></div><div className="ax-card ax-analytics-card"><Skeleton width={120} height={9} line={20} />{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} width={`${92 - i * 6}%`} height={9} line={42} />)}</div></div>
    <div className="ax-analytics-half">{[0, 1].map((k) => <div key={k} className="ax-card ax-analytics-card"><Skeleton width={96} height={9} line={20} />{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} width={`${95 - i * 12}%`} height={9} line={40} />)}</div>)}</div>
  </div></Loading>
);

const css = /* css */ `
.ax-analytics-page { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 2px; }
.ax-analytics-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; } .ax-analytics-stats > * { min-width: 0; padding: 12px 14px 14px; } .ax-analytics-stats > li > .ax-cut { display: block; }
.ax-analytics-stats p { display: flex; align-items: center; gap: 8px; min-height: 30px; } .ax-analytics-stats strong { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.02em; }
.ax-analytics-bars { display: flex; align-items: flex-end; gap: 3px; height: 36px; margin-top: 12px; } .ax-analytics-bars i { flex: 1; border-radius: 2px; background: color-mix(in srgb, var(--x-ink) 13%, transparent); transform-origin: bottom; animation: ax-analytics-grow .4s calc(var(--i) * 25ms) var(--x-ease) both; } .ax-analytics-bars i[data-last] { background: var(--x-ink); }
.ax-analytics-two { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); gap: 12px; } .ax-analytics-half { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.ax-analytics-main { position: relative; display: grid; } .ax-analytics-main > :last-child { width: 100%; max-width: none; } .ax-analytics-span { position: absolute !important; top: 12px; right: 12px; z-index: 2; }
.ax-analytics-card { min-width: 0; padding: 14px 16px; } .ax-analytics-card h2 { margin-bottom: 6px; font-size: 13px; font-weight: 600; }
.ax-analytics-card dl > div { display: flex; align-items: center; gap: 10px; min-height: 42px; } .ax-analytics-card dl > div + div { border-top: .5px solid var(--x-border); } .ax-analytics-card dt { flex: 1; color: var(--x-muted); } .ax-analytics-spark { display: grid; } .ax-analytics-card dd:last-child { min-width: 76px; text-align: right; font-weight: 500; }
.ax-analytics-card ol li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 12px; padding: 8px 0; } .ax-analytics-card ol b { font-weight: 500; } .ax-analytics-card ol li > i { grid-column: 1 / 3; height: 4px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-analytics-card ol i > i { display: block; height: 100%; border-radius: inherit; background: var(--x-blue); transform-origin: left; animation: ax-analytics-wide .5s var(--x-ease) both; }
.ax-analytics-note { margin-bottom: 12px; font-size: 12px; color: var(--x-muted); }
@keyframes ax-analytics-grow { from { transform: scaleY(0); } } @keyframes ax-analytics-wide { from { transform: scaleX(0); } }
@container ax-shell-main (max-width: 800px) { .ax-analytics-two, .ax-analytics-half { grid-template-columns: minmax(0, 1fr); } }
@container ax-shell-main (max-width: 460px) { .ax-analytics-wide { display: none; } .ax-analytics-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ax-analytics-stats p { flex-wrap: wrap; } .ax-analytics-span { position: static !important; margin-bottom: 8px; } }
`;
