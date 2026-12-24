"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { StatCard } from "../components/stat-card";
import { Switch } from "../components/switch";
import { TrendChart, useGlide } from "../components/trend-chart";
import { formatCompact, roveKeys } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useInView } from "../lib/core";

export type MetricsDashboardRange = "7d" | "30d" | "90d";
export type MetricsDashboardMetric = "revenue" | "orders" | "aov" | "refunds";
export type MetricsDashboardDay = {
  date: Date;
  revenue: number;
  orders: number;
  /** Orders given back that day */
  refunded: number;
};
export type MetricsDashboardShare = { name: string; /** Share of revenue, 0–1 */ share: number };
export type MetricsDashboardProps = {
  title?: string;
  /** Site or workspace under the title */
  site?: string;
  /** Shown as Week, Month and Quarter */
  defaultRange?: MetricsDashboardRange;
  defaultMetric?: MetricsDashboardMetric;
  /** The button confirms locally either way */
  onExport?: (range: MetricsDashboardRange, metric: MetricsDashboardMetric) => void;
  /** One entry per day, oldest first; 180 days give every range a period before. Sample data when left out */
  data?: MetricsDashboardDay[];
  /** Rows of Top products */
  products?: MetricsDashboardShare[];
  /** Rows of Channels */
  channels?: MetricsDashboardShare[];
  /** ISO currency code */
  currency?: string;
  className?: string;
};
const RANGES: [MetricsDashboardRange, string, number][] = [["7d", "Week", 7], ["30d", "Month", 30], ["90d", "Quarter", 90]];
const METRICS: [MetricsDashboardMetric, string][] = [["revenue", "Revenue"], ["orders", "Orders"], ["aov", "Average order"], ["refunds", "Refund rate"]];
// Fixed days, so server and client draw the same
const SAMPLE: MetricsDashboardDay[] = Array.from({ length: 180 }, (_, i) => {
  const week = [0.78, 0.92, 1, 1.04, 1.1, 1.22, 0.9][i % 7], drift = 0.8 + i * 0.0026, wave = 1 + Math.sin(i / 9) * 0.09 + Math.sin(i * 2.3) * 0.06;
  const orders = Math.round(74 * week * drift * wave), basket = 62 + Math.sin(i / 14) * 5 + i * 0.03;
  return { date: new Date(2026, 4, 25 + i), orders, revenue: Math.round(orders * basket * 100) / 100, refunded: Math.round(orders * (0.052 - i * 0.00011 + Math.sin(i / 5) * 0.012)) };
});
const PRODUCTS = [{ name: "Linen overshirt", share: 0.22 }, { name: "Canvas tote", share: 0.17 }, { name: "Merino crew neck", share: 0.13 }, { name: "Waxed field jacket", share: 0.09 }, { name: "Everyday socks, 3 pack", share: 0.06 }];
const CHANNELS = [{ name: "Direct", share: 0.38 }, { name: "Search", share: 0.27 }, { name: "Email", share: 0.18 }, { name: "Social", share: 0.11 }, { name: "Referral", share: 0.06 }];
const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);

function measure(days: MetricsDashboardDay[], metric: MetricsDashboardMetric) {
  const revenue = days.reduce((s, d) => s + num(d.revenue), 0), orders = days.reduce((s, d) => s + num(d.orders), 0);
  if (metric === "revenue") return revenue;
  if (metric === "orders") return orders;
  if (metric === "aov") return orders ? revenue / orders : 0;
  return orders ? (days.reduce((s, d) => s + num(d.refunded), 0) / orders) * 100 : 0;
}

export function MetricsDashboard({ title = "Sales", site = "Northwind Store", defaultRange = "30d", defaultMetric = "revenue", onExport, data = SAMPLE, products = PRODUCTS, channels = CHANNELS, currency = "USD", className }: MetricsDashboardProps) {
  const [range, setRange] = useState(defaultRange);
  const [metric, setMetric] = useState(defaultMetric);
  const [kind, setKind] = useState<"area" | "bar">("area");
  const [compare, setCompare] = useState(true);
  const [done, setDone] = useState(false);
  const cards = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!done) return; const timer = setTimeout(() => setDone(false), 1800); return () => clearTimeout(timer); }, [done]);

  const days = RANGES.find(([id]) => id === range)?.[2] ?? 30;
  const now = data.slice(-days), before = data.length > days ? data.slice(-2 * days, -days) : [];
  const whole = before.length === now.length && now.length > 0;
  const money = (digits: number, compact = false) => (n: number) => { try { return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: compact ? 0 : digits, maximumFractionDigits: compact ? 1 : digits, notation: compact ? "compact" : "standard" }).format(n); } catch { return `${compact ? formatCompact(n) : n.toFixed(digits)} ${currency}`; } };
  const formats: Record<MetricsDashboardMetric, (n: number) => string> = { revenue: money(0), orders: (n) => Math.round(n).toLocaleString("en-US"), aov: money(2), refunds: (n) => `${n.toFixed(1)}%` };
  const axis: Record<MetricsDashboardMetric, (n: number) => string> = { revenue: money(0, true), orders: formatCompact, aov: money(0, true), refunds: (n) => `${+n.toFixed(1)}%` };

  // 90 days in steps of three, so there are never more than 30 points
  const step = Math.max(1, Math.ceil(days / 30));
  const chunks = (list: MetricsDashboardDay[]) => { const out: MetricsDashboardDay[][] = []; for (let end = list.length; end > 0; end -= step) out.unshift(list.slice(Math.max(0, end - step), end)); return out; };
  const points = chunks(now), old = chunks(before);
  const day = (d: Date | undefined) => { const t = new Date(d as Date); return Number.isNaN(t.getTime()) ? "–" : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(t); };
  const label = METRICS.find(([id]) => id === metric)![1], rangeLabel = RANGES.find(([id]) => id === range)![1];
  const pickCard = (e: KeyboardEvent) => roveKeys(cards, "both", (i) => setMetric(METRICS[i][0]))(e);
  return (
    <section className={cx("ax ax-metrics-dashboard", className)} aria-label={`${title}, ${site}`}>
      <Styles id="metrics-dashboard" css={css} />
      <header>
        <div className="ax-metrics-dashboard__name"><h2 className="ax-cut">{title}</h2><p className="ax-cut ax-muted">{site}</p></div>
        <Pressed label="Period" value={range} options={RANGES.map(([id, text]) => [id, text])} onPick={setRange} />
        <AxButton tone="secondary" onClick={() => { onExport?.(range, metric); setDone(true); }}><Icon name={done ? "check" : "upload"} size={14} />{done ? "Exported" : "Export"}</AxButton>
      </header>
      <div ref={cards} className="ax-metrics-dashboard__cards" role="tablist" aria-label="Metric" onKeyDown={pickCard}>
        {METRICS.map(([id, text]) => {
          const value = measure(now, id), past = whole ? measure(before, id) : 0;
          return <StatCard key={id} label={text} value={value} format={formats[id]} change={past ? ((value - past) / past) * 100 : undefined} lowerIsBetter={id === "refunds"} selected={metric === id} onClick={() => setMetric(id)}
            hitProps={{ role: "tab", "aria-selected": metric === id, tabIndex: metric === id ? 0 : -1, "data-rove": "" } as object} />;
        })}
      </div>
      <div className="ax-card ax-metrics-dashboard__chart" role="tabpanel" aria-label={label}>
        <div className="ax-metrics-dashboard__tools">
          <h3 className="ax-cut">{label}</h3>
          {whole && <Switch size="sm" placement="end" label="Compare" checked={compare} onChange={(e) => setCompare(e.target.checked)} />}
          <Pressed label="Chart type" value={kind} options={[["area", "Line"], ["bar", "Bars"]]} onPick={setKind} />
        </div>
        <TrendChart variant={kind} height={220} label={`${label}, ${rangeLabel.toLowerCase()}`} labels={points.map((p) => day(p[0]?.date))} tooltipLabels={points.map((p) => (p.length > 1 ? `${day(p[0].date)} – ${day(p[p.length - 1].date)}` : day(p[0]?.date)))} format={formats[metric]} axisFormat={axis[metric]}
          series={[...(whole && compare ? [{ label: "Period before", values: old.map((p) => measure(p, metric)), previous: true }] : []), { label, values: points.map((p) => measure(p, metric)), color: "blue" }]} />
      </div>
      <div className="ax-metrics-dashboard__lists">
        <Shares title="Top products" rows={products} total={measure(now, "revenue")} format={formats.revenue} empty="No products sold yet" />
        <Shares title="Channels" rows={channels} total={measure(now, "revenue")} format={formats.revenue} empty="No channels yet" />
      </div>
      <Live>{done ? `${label} exported` : ""}</Live>
    </section>
  );
}

/** Pressed buttons in a track: one Tab stop, the arrows pick */
function Pressed<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (id: T) => void }) {
  const root = useRef<HTMLDivElement>(null);
  return (
    <div ref={root} className="ax-metrics-dashboard__track" role="group" aria-label={label} onKeyDown={roveKeys(root, "both", (i) => onPick(options[i][0]))}>
      {options.map(([id, text]) => <button key={id} type="button" data-rove="" aria-pressed={id === value} tabIndex={id === value ? 0 : -1} onClick={() => onPick(id)}>{text}</button>)}
    </div>
  );
}

function Shares({ title, rows, total, format, empty }: { title: string; rows: MetricsDashboardShare[]; total: number; format: (n: number) => string; empty: string }) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useInView(root);
  const [on, setOn] = useState(false);
  useEffect(() => { if (seen) setOn(true); }, [seen]);
  const shares = rows.map((r) => Math.max(0, num(r.share))), top = Math.max(...shares, 0) || 1;
  const roll = useGlide({ n: shares.map((s) => s * total) }, { ms: 700, from: 0, on });
  return (
    <div ref={root} className="ax-card ax-metrics-dashboard__list">
      <h3>{title}</h3>
      {rows.length ? <ul>{rows.map((r, i) => (
        <li key={i}><i style={{ width: `${on ? (shares[i] / top) * 100 : 0}%` }} aria-hidden="true" /><span className="ax-cut" title={r.name}>{r.name}</span><span className="ax-num ax-muted">{Math.round(shares[i] * 100)}%</span><b className="ax-num">{format(roll.n[i])}</b></li>
      ))}</ul> : <p className="ax-muted">{empty}</p>}
    </div>
  );
}

const css = /* css */ `
.ax-metrics-dashboard { container-type: inline-size; width: 100%; }
.ax-metrics-dashboard header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 14px; }
.ax-metrics-dashboard__name { flex: 1 1 140px; min-width: 0; }
.ax-metrics-dashboard h2 { font-size: 18px; line-height: 24px; font-weight: 600; letter-spacing: -.01em; }
.ax-metrics-dashboard h3 { font-size: 13px; font-weight: 600; }
.ax-metrics-dashboard__track { display: inline-flex; flex: none; padding: 2px; border-radius: 8px; background: color-mix(in srgb, var(--x-ink) 6%, transparent); }
.ax-metrics-dashboard__track button { flex: 1; height: 24px; padding: 0 10px; border-radius: 6px; font-size: 12px; font-weight: 500; text-align: center; color: var(--x-muted); transition: background-color .18s, color .18s, box-shadow .18s; }
.ax-metrics-dashboard__track button:hover { color: var(--x-ink); }
.ax-metrics-dashboard__track [aria-pressed="true"] { background: var(--x-surface); color: var(--x-ink); box-shadow: var(--x-shadow); }
.ax-metrics-dashboard__cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.ax-metrics-dashboard__chart { margin: 10px 0; padding: 12px 16px 14px; }
.ax-metrics-dashboard__tools { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; }
.ax-metrics-dashboard__tools h3 { flex: 1; }
.ax-metrics-dashboard__lists { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; align-items: start; }
.ax-metrics-dashboard__list { padding: 12px 10px 10px; }
.ax-metrics-dashboard__list :is(h3, p) { padding: 0 6px 8px; }
.ax-metrics-dashboard__list li { position: relative; display: flex; align-items: center; gap: 10px; height: 32px; padding: 0 8px; margin-top: 2px; }
.ax-metrics-dashboard__list li > i { position: absolute; inset-block: 0; inset-inline-start: 0; border-radius: 6px; background: color-mix(in srgb, var(--x-blue) 11%, transparent); transition: width .6s var(--x-ease); }
.ax-metrics-dashboard__list li > :not(i) { position: relative; }
.ax-metrics-dashboard__list li > .ax-cut { flex: 1; }
.ax-metrics-dashboard__list li > .ax-muted { font-size: 12px; }
.ax-metrics-dashboard__list b { min-width: 58px; text-align: end; font-weight: 500; }
@container (max-width: 640px) { .ax-metrics-dashboard__cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ax-metrics-dashboard__lists { grid-template-columns: minmax(0, 1fr); } }
@container (max-width: 460px) { .ax-metrics-dashboard__name { order: -2; } .ax-metrics-dashboard header > .ax-btn { order: -1; } .ax-metrics-dashboard header > .ax-metrics-dashboard__track { width: 100%; } .ax-metrics-dashboard__chart .ax-trend-chart__plot { height: 168px !important; } }
@media (pointer: coarse) { .ax-metrics-dashboard__track button { height: 34px; } .ax-metrics-dashboard__list li { height: 40px; } }
`;
