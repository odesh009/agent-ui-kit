"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Select } from "../components/select";
import { StatCard } from "../components/stat-card";
import { TrendChart, useGlide } from "../components/trend-chart";
import { AgentStyles, Tag } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useControllable, useInView } from "../lib/core";

type KpiFormat = "money" | "number" | "percent";
export type KpiBoardStat = {
  id: string;
  label: string;
  /** One value per point; the number on the card is their sum */
  values: (number | null)[];
  /** One label per value, e.g. "Mar 4" */
  labels: string[];
  /** Total of the period before – drives the change */
  previous?: number;
  format?: KpiFormat;
  /** A rise is bad news */
  lowerIsBetter?: boolean;
  icon?: ReactNode;
};
export type KpiBoardLines = { values: (number | null)[]; previous?: (number | null)[] };
export type KpiBoardData = {
  /** Three cards on top */
  stats: KpiBoardStat[];
  overview?: KpiBoardLines & {
    label: string;
    labels: string[];
    format?: KpiFormat;
    lowerIsBetter?: boolean;
    /** Lines per segment id; without one the main lines stay */
    segments?: Record<string, KpiBoardLines>;
  };
  focus?: KpiBoardStat & {
    /** After the number, e.g. "licenses" */
    unit?: string;
    /** After a count of exactly 1, for irregular words */
    unitOne?: string;
    /** A quiet line under the name */
    detail?: string;
  };
};
type Option = { id: string; label: string };
export type KpiBoardProps = {
  /** One data set per range id */
  data: Record<string, KpiBoardData>;
  /** Options of the date range picker */
  ranges: Option[];
  range?: string;
  /** The first range when left out */
  defaultRange?: string;
  onRangeChange?: (id: string) => void;
  /** A filter inside the overview card; it only switches that card's lines */
  segments?: Option[];
  segment?: string;
  /** The first segment when left out */
  defaultSegment?: string;
  onSegmentChange?: (id: string) => void;
  /** Words after every change */
  compareLabel?: string;
  /** Name of the main line */
  currentLabel?: string;
  /** Name of the comparison line */
  previousLabel?: string;
  formatMoney?: (value: number) => string;
  /** Icon in the focus card */
  icon?: ReactNode;
  /** Heading on the left of the bar above the cards */
  title?: string;
  /** Small button at the top right of the focus card */
  setup?: { label: string; onClick: () => void };
  /** Button at the bottom of the focus card */
  action?: { label: string; onClick: () => void };
  className?: string;
};
const real = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const sum = (values: (number | null)[] | undefined) => (values ?? []).reduce<number>((a, b) => a + (real(b) ? b : 0), 0);
const changeOf = (now: number, before: number | undefined) => (real(before) && before !== 0 ? ((now - before) / Math.abs(before)) * 100 : undefined);
const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
const plain = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);

export function KpiBoard({ data, ranges = [], range: rangeProp, defaultRange, onRangeChange, segments = [], segment: segmentProp, defaultSegment, onSegmentChange, compareLabel = "vs. last period", currentLabel = "This period", previousLabel = "Last period", formatMoney = money, icon, title, setup, action, className }: KpiBoardProps) {
  const [range, setRange] = useControllable(rangeProp, defaultRange ?? ranges[0]?.id ?? "", onRangeChange);
  const [segment, setSegment] = useControllable(segmentProp, defaultSegment ?? segments[0]?.id ?? "", onSegmentChange);
  const [note, setNote] = useState("");
  const set = data?.[range];
  const formats: Record<KpiFormat, (n: number) => string> = { money: formatMoney, number: plain, percent: (n) => `${+n.toFixed(1)}%` };
  const pick = (kind: KpiFormat | undefined) => formats[kind ?? "number"] ?? plain;
  const { overview, focus } = set ?? {};
  const lines = overview && (overview.segments?.[segment] ?? overview);
  const rise = (i: number) => ({ "--i": i }) as CSSProperties;
  const choose = (list: Option[]) => list.map((o) => ({ value: o.id, label: o.label }));
  return (
    <section className={cx("ax ax-kpi-board", className)} aria-label={title ?? "Key numbers"}>
      <Styles id="kpi-board" css={css} />
      <AgentStyles />
      {(title || ranges.length > 0) && <div className="ax-kpi-board__bar">{title && <h2 className="ax-cut">{title}</h2>}{ranges.length > 0 && <span className="ax-kpi-board__pick" role="group" aria-label="Date range"><Select size="sm" options={choose(ranges)} value={range} onChange={setRange} /></span>}</div>}
      {!set || (!set.stats?.length && !overview && !focus) ? <p className="ax-card ax-kpi-board__none">No numbers for this range yet</p> : (
        <div className="ax-kpi-board__grid">
          {!!set.stats?.length && <div className="ax-kpi-board__stats">{set.stats.map((stat, i) => {
            const total = sum(stat.values);
            return (
              <div key={stat.id} className="ax-kpi-board__rise" style={rise(i)}>
                <StatCard label={stat.label} icon={stat.icon} value={total} format={pick(stat.format)} change={changeOf(total, stat.previous)} changeLabel={compareLabel} lowerIsBetter={stat.lowerIsBetter}
                  chart={<TrendChart variant="sparkline" height={48} label={`${stat.label}, by day`} labels={stat.labels ?? []} format={(n) => pick(stat.format)(n)} series={[{ label: stat.label, values: stat.values ?? [], color: "blue" }]} />} />
              </div>
            );
          })}</div>}
          {overview && lines && (
            <article className="ax-card ax-kpi-board__overview ax-kpi-board__rise" style={rise(3)} aria-label={overview.label}>
              <div className="ax-kpi-board__head"><h3 className="ax-cut" title={overview.label}>{overview.label}</h3>{segments.length > 0 && <span className="ax-kpi-board__pick" role="group" aria-label={`${overview.label} filter`}><Select size="sm" options={choose(segments)} value={segment} onChange={setSegment} /></span>}</div>
              <Total value={sum(lines.values)} previous={lines.previous && sum(lines.previous)} format={pick(overview.format)} lowerIsBetter={overview.lowerIsBetter} words={compareLabel} />
              <div className="ax-kpi-board__legend"><span><i />{currentLabel}</span>{lines.previous && <span><i data-dash="" />{previousLabel}</span>}</div>
              <TrendChart variant="area" height={188} label={`${overview.label}, ${currentLabel}${lines.previous ? ` and ${previousLabel}` : ""}`} labels={overview.labels ?? []} format={pick(overview.format)} axisFormat={(n) => (overview.format === "money" ? formatMoney(n).replace(/[.,]\d{2}(?=\D*$)/, "") : pick(overview.format)(n))}
                series={[...(lines.previous ? [{ label: previousLabel, values: lines.previous, previous: true }] : []), { label: currentLabel, values: lines.values ?? [], color: "blue" }]} />
            </article>
          )}
          {focus && <Focus focus={focus} format={pick(focus.format)} {...{ icon, setup, action, compareLabel, currentLabel }} style={rise(4)} />}
        </div>
      )}
      <Live>{note}</Live>
      <Announce text={set ? `${ranges.find((r) => r.id === range)?.label ?? range}: ${(set.stats ?? []).map((s) => `${s.label} ${pick(s.format)(sum(s.values))}`).join(", ")}` : ""} say={setNote} />
    </section>
  );
}

/** Says the new totals after a switch, not on the first render */
function Announce({ text, say }: { text: string; say: (text: string) => void }) {
  const last = useRef(text);
  useEffect(() => { if (last.current !== text) say(text); last.current = text; }, [text, say]);
  return null;
}

function Total({ value, previous, format, unit, lowerIsBetter, words }: { value: number; previous?: number; format: (n: number) => string; unit?: string; lowerIsBetter?: boolean; words: string }) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useInView(root);
  const [on, setOn] = useState(false);
  useEffect(() => { if (seen) setOn(true); }, [seen]);
  const roll = useGlide({ n: [value] }, { ms: 800, from: 0, on });
  const change = changeOf(value, previous);
  return (
    <div ref={root} className="ax-kpi-board__total">
      <b className="ax-num" aria-hidden="true">{format(roll.n[0])}{unit && <small className="ax-cut" title={unit}> {unit}</small>}</b><span className="ax-sr">{format(value)} {unit}</span>
      {change !== undefined && <span className="ax-kpi-board__change"><Tag tone={!change ? "gray" : change > 0 !== !!lowerIsBetter ? "green" : "red"}><span aria-hidden="true">{change > 0 ? "▲" : change < 0 ? "▼" : ""}</span><span className="ax-sr">{change > 0 ? "up" : change < 0 ? "down" : ""}</span><span className="ax-num">{Math.abs(change).toFixed(1).replace(/\.0$/, "")}%</span></Tag><span className="ax-cut">{words}</span></span>}
    </div>
  );
}

function Focus({ focus, format, icon, setup, action, compareLabel, currentLabel, style }: { focus: NonNullable<KpiBoardData["focus"]>; format: (n: number) => string; style: CSSProperties } & Pick<KpiBoardProps, "icon" | "setup" | "action" | "compareLabel" | "currentLabel">) {
  const [at, setAt] = useState<number | null>(null);
  const total = sum(focus.values);
  const unitFor = (n: number) => (!focus.unit ? undefined : n === 1 ? focus.unitOne ?? focus.unit.replace(/s$/, "") : focus.unit);
  const day = at !== null && at < (focus.values?.length ?? 0) ? at : null;
  const value = day !== null ? focus.values[day] : null;
  return (
    <article className="ax-card ax-kpi-board__focus ax-kpi-board__rise" style={style} aria-label={focus.label}>
      <div className="ax-kpi-board__head">
        <span className="ax-kpi-board__icon" aria-hidden="true">{icon ?? focus.icon ?? <Icon name="target" />}</span>
        <div className="ax-kpi-board__name"><h3 className="ax-cut" title={focus.label}>{focus.label}</h3>{focus.detail && <span className="ax-cut ax-muted" title={focus.detail}>{focus.detail}</span>}</div>
        {setup && <AxButton tone="secondary" className="ax-kpi-board__setup" onClick={setup.onClick}>{setup.label}</AxButton>}
      </div>
      <Total value={total} previous={focus.previous} format={format} unit={unitFor(total)} lowerIsBetter={focus.lowerIsBetter} words={compareLabel!} />
      <div className="ax-kpi-board__spark"><TrendChart variant="area" axis={false} height={112} tooltip={false} label={`${focus.label}, by day`} labels={focus.labels ?? []} format={format} index={at} onIndexChange={setAt} series={[{ label: currentLabel!, values: focus.values ?? [], color: "purple" }]} /></div>
      <p className="ax-kpi-board__day ax-num" aria-hidden="true"><span className="ax-cut">{day !== null ? focus.labels?.[day] : currentLabel}</span><b>{day !== null ? (real(value) ? `${format(value)} ${unitFor(value) ?? ""}` : "–") : `${format(total)} ${unitFor(total) ?? ""}`}</b></p>
      {action && <AxButton tone="secondary" onClick={action.onClick}>{action.label}</AxButton>}
    </article>
  );
}

const css = /* css */ `
.ax-kpi-board { container-type: inline-size; width: 100%; }
.ax-kpi-board__bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.ax-kpi-board h2 { font-size: 16px; line-height: 28px; font-weight: 600; }
.ax-kpi-board h3 { font-size: 13px; font-weight: 500; }
.ax-kpi-board__pick { flex: 0 0 auto; min-width: 128px; max-width: 60%; margin-inline-start: auto; }
.ax-kpi-board__none { padding: 48px 16px; text-align: center; color: var(--x-muted); }
.ax-kpi-board__grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 12px; }
.ax-kpi-board__stats { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.ax-kpi-board__rise { min-width: 0; animation: ax-in .4s var(--x-ease) calc(var(--i) * 60ms) both; }
.ax-kpi-board__stats .ax-stat-card { height: 100%; }
.ax-kpi-board :is(.ax-kpi-board__overview, .ax-kpi-board__focus) { padding: 14px 16px; }
.ax-kpi-board__head { display: flex; align-items: center; gap: 10px; min-height: 28px; }
.ax-kpi-board__overview h3 { color: var(--x-muted); }
.ax-kpi-board__icon { display: grid; place-items: center; width: 32px; height: 32px; flex: none; border-radius: 8px; color: var(--x-purple); background: color-mix(in srgb, var(--x-purple) 13%, transparent); }
.ax-kpi-board__name { display: grid; flex: 1; min-width: 0; line-height: 17px; }
.ax-kpi-board__name span { font-size: 12px; }
.ax-kpi-board__setup { height: 26px !important; }
.ax-kpi-board__total { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; margin-top: 4px; }
.ax-kpi-board__total b { max-width: 100%; font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; overflow-wrap: anywhere; }
.ax-kpi-board__total small { font-size: 13px; font-weight: 400; letter-spacing: 0; color: var(--x-muted); }
.ax-kpi-board__change { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: 12px; color: var(--x-muted); }
.ax-kpi-board__change [aria-hidden] { font-size: 8px; }
.ax-kpi-board__legend { display: flex; flex-wrap: wrap; gap: 2px 14px; margin: 6px 0 10px; font-size: 12px; color: var(--x-muted); }
.ax-kpi-board__legend span { display: inline-flex; align-items: center; gap: 6px; }
.ax-kpi-board__legend i { width: 12px; border-top: 2px solid var(--x-blue); border-radius: 1px; }
.ax-kpi-board__legend [data-dash] { border-top: 2px dashed var(--x-faint); }
.ax-kpi-board__focus { display: flex; flex-direction: column; }
.ax-kpi-board__spark { margin: auto 0 0; padding-top: 14px; }
.ax-kpi-board__day { display: flex; justify-content: space-between; gap: 10px; margin: 8px 0 12px; padding-top: 8px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
.ax-kpi-board__day b { flex: none; font-weight: 500; color: var(--x-ink); }
@container (max-width: 820px) { .ax-kpi-board__grid { grid-template-columns: minmax(0, 1fr); } }
@container (max-width: 600px) { .ax-kpi-board__stats { grid-template-columns: minmax(0, 1fr); } }
`;
