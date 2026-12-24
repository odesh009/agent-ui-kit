"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Styles, cx, useInView } from "../lib/core";
import { formatCompact, roveKeys, toneColor } from "../lib/agent";
import { Select } from "./select";
import { chartColor, niceScale } from "./trend-chart";

export type BreakdownRecord = Record<string, unknown>;
export type BreakdownDimension = {
  key: string;
  label: string;
  /** Values in order; others found in the records come last */
  values: string[];
  /** Tone names or CSS colors by value */
  colors?: Record<string, string>;
  icons?: Record<string, ReactNode>;
};
export type BreakdownMeasure = {
  key: string;
  label: string;
  unit?: string;
  /** The field to sum – without one records are counted */
  field?: string;
};
export type BreakdownChartProps = {
  /** Flat records with a field per dimension */
  records: BreakdownRecord[];
  dimensions: BreakdownDimension[];
  measures: BreakdownMeasure[];
  /** Heading at the top of the card */
  title?: string;
  /** Measure shown first */
  defaultMeasure?: string;
  /** Dimension along the bars */
  defaultSlice?: string;
  /** Dimension that stacks the bars, or "none" */
  defaultSegment?: string;
  className?: string;
};

const HEIGHT = 190;
const text = (v: unknown) => (v == null || v === "" ? "None" : String(v));
const amount = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(n);

export function BreakdownChart({ records, dimensions, measures, title = "Workload", defaultMeasure, defaultSlice, defaultSegment, className }: BreakdownChartProps) {
  const root = useRef<HTMLElement>(null), bars = useRef<HTMLDivElement>(null);
  const inView = useInView(root);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (inView) setSeen(true); }, [inView]);
  const [measureKey, setMeasure] = useState(defaultMeasure ?? measures[0]?.key);
  const [sliceKey, setSlice] = useState(defaultSlice ?? dimensions[0]?.key);
  const [segmentKey, setSegment] = useState(defaultSegment ?? dimensions.find((d) => d.key !== sliceKey)?.key ?? "none");
  const [hidden, setHidden] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [stop, setStop] = useState(0);

  const measure = measures.find((m) => m.key === measureKey) ?? measures[0];
  const slice = dimensions.find((d) => d.key === sliceKey) ?? dimensions[0];
  const segment = segmentKey === slice?.key ? undefined : dimensions.find((d) => d.key === segmentKey);

  const { slices, segments, sums } = useMemo(() => {
    const list = (d?: BreakdownDimension) => (d ? [...new Set([...d.values, ...records.map((r) => text(r[d.key]))])] : []);
    const sums = new Map<string, number>();
    for (const r of slice ? records : []) {
      const value = measure?.field ? Number(r[measure.field]) : 1;
      const at = JSON.stringify([text(r[slice!.key]), segment ? text(r[segment.key]) : ""]);
      sums.set(at, (sums.get(at) ?? 0) + (Number.isFinite(value) ? value : 0));
    }
    return { slices: list(slice), segments: segment ? list(segment) : [""], sums };
  }, [records, slice, segment, measure]);

  const sum = (a: string, b: string) => sums.get(JSON.stringify([a, b])) ?? 0;
  const shown = segments.filter((s) => !hidden.includes(`${segment?.key}:${s}`));
  const total = (a: string) => shown.reduce((n, s) => n + sum(a, s), 0);
  const all = slices.reduce((n, s) => n + total(s), 0);
  const max = Math.max(0, ...slices.map(total));
  const scale = niceScale(0, max || 1);
  const color = (s: string) => { const own = segment?.colors?.[s]; return own ? toneColor(own) : chartColor(segment ? segments.indexOf(s) : 0); };
  const name = (s: string) => s || measure?.label || "Total";
  const at = active !== null ? slices.indexOf(active) : -1;
  const unit = measure?.unit ? ` ${measure.unit}` : "";
  const pickSlice = (key: string) => { if (key === segment?.key) setSegment(slice!.key); setSlice(key); setActive(null); setStop(0); };

  return (
    <section ref={root} className={cx("ax ax-card ax-breakdown-chart", className)} aria-label={title}>
      <Styles id="breakdown-chart" css={css} />
      <header>
        <h3 className="ax-cut" title={title}>{title}</h3>
        <div className="ax-breakdown-chart__picks">
          {measures.length > 1 && <Select size="sm" aria-label="Measure" options={measures.map((m) => ({ value: m.key, label: m.label }))} value={measure?.key ?? null} onChange={setMeasure} />}
          {dimensions.length > 1 && <><span>by</span><Select size="sm" aria-label="Slice" options={dimensions.map((d) => ({ value: d.key, label: d.label }))} value={slice?.key ?? null} onChange={pickSlice} />
            <span>split</span><Select size="sm" aria-label="Segment" options={[...dimensions.filter((d) => d.key !== slice?.key).map((d) => ({ value: d.key, label: d.label })), { value: "none", label: "No split" }]} value={segment?.key ?? "none"} onChange={setSegment} /></>}
        </div>
      </header>
      <div className="ax-breakdown-chart__chart" onPointerLeave={() => setActive(null)}>
        <div className="ax-breakdown-chart__axis" aria-hidden="true">{scale.ticks.map((t) => <span key={t} className="ax-num" style={{ bottom: (t / scale.max) * HEIGHT + 28 }}>{max ? formatCompact(t) : ""}</span>)}</div>
        <div className="ax-breakdown-chart__plot">
          {scale.ticks.map((t) => <hr key={t} aria-hidden="true" style={{ bottom: (t / scale.max) * HEIGHT + 28 }} />)}
          <div ref={bars} className="ax-breakdown-chart__bars" data-seen={seen || undefined} role="group" aria-label={`${measure?.label ?? ""} by ${slice?.label ?? ""}`} onKeyDown={roveKeys(bars, "x")}>
            {slices.map((s, i) => (
              <button key={s} type="button" data-rove tabIndex={i === Math.min(stop, slices.length - 1) ? 0 : -1} data-dim={(active !== null && active !== s) || undefined} aria-label={`${s}: ${amount(total(s))}${unit}`} onFocus={() => { setStop(i); setActive(s); }} onBlur={() => setActive(null)} onPointerEnter={() => setActive(s)} onClick={() => setActive(s)}>
                <span className="ax-breakdown-chart__stack">
                  <b className="ax-num" aria-hidden="true">{total(s) ? formatCompact(total(s)) : ""}</b>
                  {[...segments].reverse().map((g) => { const h = shown.includes(g) ? (sum(s, g) / scale.max) * HEIGHT : 0; return <i key={g} data-on={h > 0 || undefined} style={{ height: Math.max(0, h), background: color(g) }} />; })}
                </span>
                <span className="ax-breakdown-chart__name ax-cut" title={s}>{slice?.icons?.[s]}{s}</span>
              </button>
            ))}
          </div>
          {!all && <span className="ax-breakdown-chart__empty">{records.length ? "Nothing to show" : "No records yet"}</span>}
          <div role="status" className="ax-breakdown-chart__tip" data-show={at >= 0 || undefined} data-side={at >= slices.length / 2 ? "left" : "right"} style={{ "--at": `${((Math.max(0, at) + 0.5) / Math.max(1, slices.length)) * 100}%` } as CSSProperties}>
            {active !== null && at >= 0 && <><span className="ax-breakdown-chart__head"><span className="ax-cut">{active}</span><b className="ax-num">{amount(total(active))}{unit}</b></span>
              {segment && shown.filter((g) => sum(active, g)).map((g) => <span key={g}><i style={{ background: color(g) }} /><span className="ax-cut">{g}</span><b className="ax-num">{amount(sum(active, g))}</b><em className="ax-num">{Math.round((sum(active, g) / (total(active) || 1)) * 100)}%</em></span>)}</>}
          </div>
        </div>
      </div>
      {segment && <div className="ax-breakdown-chart__legend" role="group" aria-label={segment.label}>{segments.map((g) => { const id = `${segment.key}:${g}`, on = !hidden.includes(id); return (
        <button key={g} type="button" aria-pressed={on} onClick={() => setHidden(on ? [...hidden, id] : hidden.filter((h) => h !== id))}><i style={{ background: color(g) }} />{segment.icons?.[g]}<span className="ax-cut">{g}</span></button>
      ); })}</div>}
      <div className="ax-breakdown-chart__scroll">
        <table>
          <thead><tr><th scope="col">{slice?.label}</th>{shown.map((g) => <th key={g} scope="col">{name(g)}</th>)}{segment && <th scope="col">Total</th>}</tr></thead>
          <tbody>{slices.map((s) => <tr key={s} data-active={active === s || undefined} onPointerEnter={() => setActive(s)} onPointerLeave={() => setActive(null)}><th scope="row">{s}</th>{shown.map((g) => <td key={g} data-zero={!sum(s, g) || undefined}>{amount(sum(s, g))}</td>)}{segment && <td>{amount(total(s))}</td>}</tr>)}</tbody>
          <tfoot><tr><th scope="row">Total</th>{shown.map((g) => <td key={g}>{amount(slices.reduce((n, s) => n + sum(s, g), 0))}</td>)}{segment && <td>{amount(all)}</td>}</tr></tfoot>
        </table>
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-breakdown-chart { width: 100%; padding: 14px 16px 8px; container-type: inline-size; }
.ax-breakdown-chart header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; } .ax-breakdown-chart h3 { font-size: 13px; font-weight: 600; }
.ax-breakdown-chart__picks { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: 12px; color: var(--x-muted); } .ax-breakdown-chart__picks > div { width: 116px; }
.ax-breakdown-chart__chart { display: grid; grid-template-columns: auto minmax(0, 1fr); margin-top: 22px; }
.ax-breakdown-chart__axis { position: relative; width: 34px; font-size: 11px; line-height: 16px; color: var(--x-faint); } .ax-breakdown-chart__axis span { position: absolute; right: 10px; transform: translateY(50%); }
.ax-breakdown-chart__plot { position: relative; height: ${HEIGHT + 28}px; } .ax-breakdown-chart hr { position: absolute; left: 0; right: 0; margin: 0 0 -1px; border: 0; border-top: 1px solid var(--x-border); }
.ax-breakdown-chart__bars { position: absolute; inset: 0; display: flex; } .ax-breakdown-chart__bars button { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; justify-content: flex-end; border-radius: var(--x-rs); transition: opacity .16s; } .ax-breakdown-chart__bars [data-dim] { opacity: .4; }
.ax-breakdown-chart__stack { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; transform-origin: bottom; transform: scaleY(0); } .ax-breakdown-chart__bars[data-seen] .ax-breakdown-chart__stack { transform: none; animation: ax-breakdown-chart-grow .6s var(--x-ease); }
.ax-breakdown-chart__stack b { margin: -18px 0 4px; font-size: 11px; line-height: 14px; font-weight: 500; color: var(--x-muted); } .ax-breakdown-chart__stack i { width: min(24px, 62%); border-bottom: 0 solid var(--x-surface); background-clip: padding-box !important; transition: height .4s var(--x-ease); } .ax-breakdown-chart__stack i[data-on]:has(~ i[data-on]) { border-bottom-width: 2px; } .ax-breakdown-chart__stack b + i, .ax-breakdown-chart__stack i:not([data-on]) + i { border-radius: 4px 4px 0 0; } .ax-breakdown-chart__stack i[data-on] ~ i { border-radius: 0; }
.ax-breakdown-chart__name { display: flex; align-items: center; justify-content: center; gap: 5px; height: 28px; padding: 4px 3px 0; font-size: 12px; color: var(--x-muted); display: block; text-align: center; } .ax-breakdown-chart__name svg { width: 13px; height: 13px; margin-right: 4px; vertical-align: -2px; }
.ax-breakdown-chart__empty { position: absolute; inset: 0 0 28px; display: grid; place-items: center; font-size: 12px; color: var(--x-faint); }
.ax-breakdown-chart__tip { position: absolute; z-index: 5; top: 0; left: calc(var(--at) + 20px); display: grid; gap: 3px; width: 190px; max-width: 50%; padding: 8px 10px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; line-height: 18px; pointer-events: none; opacity: 0; transition: opacity .12s; } .ax-breakdown-chart__tip[data-side="left"] { left: auto; right: calc(100% - var(--at) + 20px); } .ax-breakdown-chart__tip[data-show] { opacity: 1; }
.ax-breakdown-chart__tip > span { display: flex; align-items: center; gap: 7px; } .ax-breakdown-chart__tip b { margin-left: auto; font-weight: 600; white-space: nowrap; } .ax-breakdown-chart__tip em { width: 30px; text-align: right; font-style: normal; color: var(--x-faint); } .ax-breakdown-chart__tip > span:not(.ax-breakdown-chart__head) > .ax-cut { color: var(--x-muted); } .ax-breakdown-chart__head { font-weight: 500; flex-wrap: wrap; }
.ax-breakdown-chart__tip i, .ax-breakdown-chart__legend i { width: 8px; height: 8px; border-radius: 2px; flex: none; }
.ax-breakdown-chart__legend { display: flex; flex-wrap: wrap; gap: 2px; margin: 8px 0 0 26px; } .ax-breakdown-chart__legend button { display: flex; align-items: center; gap: 6px; max-width: 100%; height: 26px; padding: 0 8px; border-radius: var(--x-rs); font-size: 12px; color: var(--x-muted); } .ax-breakdown-chart__legend button:hover { background: var(--x-subtle); color: var(--x-ink); } .ax-breakdown-chart__legend svg { width: 13px; height: 13px; } .ax-breakdown-chart__legend [aria-pressed="false"] { color: var(--x-faint); text-decoration: line-through; } .ax-breakdown-chart__legend [aria-pressed="false"] i { opacity: .25; }
.ax-breakdown-chart__scroll { margin: 12px -16px 0; padding: 0 16px; overflow-x: auto; scrollbar-width: thin; border-top: 1px solid var(--x-border); }
.ax-breakdown-chart table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; } .ax-breakdown-chart :is(th, td) { height: 30px; padding: 0 8px; text-align: right; white-space: nowrap; font-weight: 400; } .ax-breakdown-chart tr > :first-child { padding-left: 0; text-align: left; } .ax-breakdown-chart tr > :last-child { padding-right: 0; font-weight: 500; } .ax-breakdown-chart thead th { color: var(--x-faint); font-weight: 400 !important; } .ax-breakdown-chart tbody tr > * { border-top: 1px solid var(--x-border); } .ax-breakdown-chart tfoot tr > * { border-top: 1px solid var(--x-border2); font-weight: 500; } .ax-breakdown-chart tbody tr > * { transition: background-color .12s; } .ax-breakdown-chart tr[data-active] > * { background: var(--x-subtle); } .ax-breakdown-chart [data-zero] { color: var(--x-faint); }
@container (max-width: 440px) { .ax-breakdown-chart__tip em { display: none; } .ax-breakdown-chart :is(th, td) { padding: 0 5px; } .ax-breakdown-chart__picks { width: 100%; } .ax-breakdown-chart__picks > div { width: auto; flex: 1; } .ax-breakdown-chart__picks > span { display: none; } .ax-breakdown-chart__legend { margin-left: 0; } }
@media (pointer: coarse) { .ax-breakdown-chart__legend button { height: 36px; } }
@keyframes ax-breakdown-chart-grow { from { transform: scaleY(0); } }
`;
