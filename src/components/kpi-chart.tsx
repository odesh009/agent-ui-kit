"use client";
import { Styles, cx } from "../lib/core";
import { AgentStyles, Tag, formatCompact, toneColor } from "../lib/agent";
import { TrendChart, chartColor } from "./trend-chart";

export type KpiSeries = {
  label: string;
  /** A tone name or any CSS color – by order when left out */
  color?: string;
  /** One value per label */
  values: number[];
};
export type KpiChartProps = {
  /** Label above the number */
  title: string;
  /** Headline value, already formatted */
  value: string;
  /** Change against the previous period – green when positive, red when negative */
  delta?: number;
  /** One label per point; first, middle and last are shown on the axis */
  labels: string[];
  /** Longer labels for the tooltip header, falls back to labels */
  tooltipLabels?: string[];
  series: KpiSeries[];
  /** Formats axis, tooltip and delta values */
  format?: (n: number) => string;
  /** Line under the chart */
  footer?: string;
  /** Point that stays highlighted while nobody hovers */
  defaultIndex?: number;
  /** Quiet text in the plot when there are no values, or only zeros */
  emptyText?: string;
  className?: string;
};

export function KpiChart({ title, value, delta, labels, tooltipLabels, series, format = formatCompact, footer, defaultIndex, emptyText, className }: KpiChartProps) {
  const change = delta !== undefined && Number.isFinite(delta) ? delta : null;
  return (
    <section className={cx("ax ax-card ax-kpi-chart", className)} aria-label={title}>
      <Styles id="kpi-chart" css={css} />
      <AgentStyles />
      <div className="ax-kpi-chart__title ax-cut" title={title}>{title}</div>
      <div className="ax-kpi-chart__head">
        <strong>{value}</strong>
        {change !== null && <Tag tone={change > 0 ? "green" : change < 0 ? "red" : "gray"}><span className="ax-num">{change > 0 ? "+" : change < 0 ? "−" : ""}{format(Math.abs(change))}</span></Tag>}
      </div>
      <TrendChart label={title} labels={labels} tooltipLabels={tooltipLabels} series={series} format={format} defaultIndex={defaultIndex} emptyText={emptyText} />
      {series.length > 1 && <ul className="ax-kpi-chart__legend">{series.map((s, i) => <li key={i}><i style={{ background: s.color ? toneColor(s.color) : chartColor(i) }} /><span className="ax-cut">{s.label}</span></li>)}</ul>}
      {footer && <div className="ax-kpi-chart__foot">{footer}</div>}
    </section>
  );
}

const css = /* css */ `
.ax-kpi-chart { width: 100%; max-width: 460px; padding: 16px; }
.ax-kpi-chart__title { color: var(--x-muted); }
.ax-kpi-chart__head { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; margin: 2px 0 14px; } .ax-kpi-chart__head strong { font-size: 26px; line-height: 34px; font-weight: 600; letter-spacing: -.02em; overflow-wrap: anywhere; }
.ax-kpi-chart__legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 12px; font-size: 12px; color: var(--x-muted); } .ax-kpi-chart__legend li { display: flex; align-items: center; gap: 6px; min-width: 0; } .ax-kpi-chart__legend i { width: 10px; height: 2px; border-radius: 1px; flex: none; }
.ax-kpi-chart__foot { margin-top: 14px; padding-top: 11px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
`;
