"use client";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Styles, cx, moveIndex, useInView, useLatest, useOutside, useReducedMotion, useWidth } from "../lib/core";
import { clamp, formatCompact, toneColor } from "../lib/agent";

export type TrendSeries = {
  label: string;
  /** One value per label – null leaves a gap */
  values: (number | null)[];
  /** A tone name or any CSS color */
  color?: string;
  /** The period before: dashed as a line, faint as a bar */
  previous?: boolean;
};
export type TrendChartProps = {
  /** One label per point; first, middle and last are shown on the axis */
  labels: string[];
  /** Longer labels for the tooltip header, falls back to labels */
  tooltipLabels?: string[];
  series: TrendSeries[];
  /** How the same data is drawn */
  variant?: "line" | "area" | "bar" | "sparkline";
  /** Formats tooltip values – and the axis, unless axisFormat is set */
  format?: (n: number) => string;
  /** Shorter numbers for the axis */
  axisFormat?: (n: number) => string;
  /** Height of the plot in px */
  height?: number;
  /** Value labels and dates, only the dates ("x"), or none */
  axis?: boolean | "x";
  /** The popover or tag with the values */
  tooltip?: boolean;
  /** Start the value axis at zero – bars always do, a sparkline does not on its own */
  zero?: boolean;
  /** The highlighted point, controlled */
  index?: number | null;
  onIndexChange?: (index: number | null) => void;
  /** Point that stays highlighted while nobody hovers */
  defaultIndex?: number;
  /** Name for screen readers */
  label?: string;
  /** Quiet text in the plot when there is nothing to draw */
  emptyText?: string;
  /** Area only: strength of the fill at the line (0–1) and how far down it fades out (0–1) */
  fill?: { opacity?: number; fade?: number };
  className?: string;
};

/** Series colors in a fixed order; neighbours stay apart for color-blind readers */
export const chartColor = (i: number) => (["blue", "orange", "teal", "purple", "green", "pink", "amber"].map((t) => toneColor(t))[i] ?? toneColor("gray"));

const real = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** Numbers that ease to a new target together. Rows are matched by key and stretched to a new length;
    new rows start at `from`. While `on` is false everything waits at `from` */
export function useGlide<K extends string>(target: Record<K, number[]>, { ms = 480, from, on = true }: { ms?: number; from?: number; on?: boolean } = {}): Record<K, number[]> {
  const reduced = useReducedMotion();
  const shown = useRef<Record<string, number[]>>({});
  const [, paint] = useState(0);
  const key = JSON.stringify(target);
  const goal = useLatest(target);
  // The numbers on screen in the shape of the target
  const fit = (to: Record<K, number[]>) => {
    const out = {} as Record<K, number[]>;
    for (const k of Object.keys(to) as K[]) {
      const old = shown.current[k];
      out[k] = to[k].map((v, i) => {
        if (!real(v)) return v;
        if (!old?.length) return from ?? v;
        const at = to[k].length > 1 ? (i / (to[k].length - 1)) * (old.length - 1) : old.length - 1;
        const a = old[Math.floor(at)], b = old[Math.ceil(at)];
        return real(a) && real(b) ? a + (b - a) * (at % 1) : v;
      });
    }
    return out;
  };
  useEffect(() => {
    if (!on) return;
    const to = goal.current;
    const start = fit(to);
    const done = () => { shown.current = to; paint((n) => n + 1); };
    if (reduced || JSON.stringify(start) === key) return done();
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = clamp((now - t0) / ms, 0, 1), e = 1 - (1 - t) ** 4;
      if (t === 1) return done();
      const next = {} as Record<string, number[]>;
      for (const k of Object.keys(to) as K[]) next[k] = to[k].map((v, i) => (real(v) ? start[k][i] + (v - start[k][i]) * e : v));
      shown.current = next;
      paint((n) => n + 1);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // A background tab gets no frames: end there anyway
    const timer = setTimeout(() => { cancelAnimationFrame(frame); done(); }, ms + 120);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, on, reduced]);
  return fit(target);
}

/** A round axis around min and max with about `count` steps */
export function niceScale(min: number, max: number, count = 3) {
  if (!(max > min)) { const pad = Math.abs(max) || 1; if (min < 0) min -= pad; else if (min > 0) min = Math.max(0, min - pad / 2); max += pad; }
  const raw = (max - min) / count, power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((s) => s * power >= raw * 0.999) ?? 10) * power;
  const low = Math.floor(min / step + 1e-9) * step, high = Math.ceil(max / step - 1e-9) * step;
  return { min: low, max: high, ticks: Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => +(low + i * step).toPrecision(12)) };
}

/** A smooth line through points that never overshoots them */
export function smoothPath(points: [number, number][]) {
  const n = points.length;
  if (!n) return "";
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0] || 1));
  const tangent = points.map((_, i) => { const a = slope[i - 1], b = slope[i]; return a === undefined ? b ?? 0 : b === undefined ? a : a * b <= 0 ? 0 : (2 * a * b) / (a + b); });
  return points.reduce((d, [x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const [px, py] = points[i - 1], h = (x - px) / 3;
    return `${d}C${px + h} ${py + tangent[i - 1] * h} ${x - h} ${y - tangent[i] * h} ${x} ${y}`;
  }, "");
}

const barPath = (x: number, y: number, w: number, base: number) => {
  const h = base - y, r = Math.min(4, w / 2, Math.abs(h)) * Math.sign(h || 1), c = Math.abs(r);
  return `M${x} ${base}V${y + r}Q${x} ${y} ${x + c} ${y}H${x + w - c}Q${x + w} ${y} ${x + w} ${y + r}V${base}Z`;
};

export function TrendChart({ labels, tooltipLabels, series, variant = "line", format = formatCompact, axisFormat = format, height, axis, tooltip = true, zero = variant !== "sparkline", index, onIndexChange, defaultIndex, label = "Chart", emptyText = "No data yet", fill, className }: TrendChartProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const width = useWidth(root, 480);
  const seen = useInView(root, 0.1);
  const [started, setStarted] = useState(false);
  useEffect(() => { if (seen) setStarted(true); }, [seen]);

  const spark = variant === "sparkline", bars = variant === "bar";
  const axes = axis ?? !spark;
  const H = Math.max(16, real(height) ? height : spark ? 40 : 152);
  const n = labels.length;
  const rows = useMemo(() => series.map((s) => ({ ...s, values: labels.map((_, i) => (real(s.values?.[i]) ? s.values[i] : null)) })), [series, labels]);
  const all = rows.flatMap((s) => s.values).filter(real);
  // Only zeros is no data – but 0% is a result
  const empty = !n || !all.length || (all.every((v) => v === 0) && !format(0).endsWith("%"));
  const low = Math.min(...all), high = Math.max(...all);
  const scale = empty ? niceScale(0, 1) : zero || bars ? niceScale(Math.min(0, low), Math.max(0, high)) : niceScale(low, high);
  const domain = spark && !empty ? [zero ? Math.min(0, low) : low, high > low || zero ? Math.max(high, 1e-9) : high + 1] : [scale.min, scale.max];

  const current = useGlide(Object.fromEntries([["domain", domain], ...rows.map((s, i) => [`${i}`, s.values.map((v) => v ?? NaN)])]));
  const [min, max] = current.domain;
  const ticks = axes === true ? scale.ticks.map((v) => ({ v, text: empty ? "" : axisFormat(v) })) : [];
  const left = axes === true && !empty ? Math.max(...ticks.map((t) => t.text.length)) * 6.7 + 10 : spark ? 5 : 1;
  const right = spark || axes !== true ? 5 : 6, top = 6;
  const W = Math.max(40, width), plot = Math.max(1, W - left - right), base = H - (spark ? 5 : 1);
  const y = (v: number) => base - ((v - min) / (max - min || 1)) * (base - top);
  const band = plot / Math.max(1, n);
  const x = (i: number) => (bars ? left + band * (i + 0.5) : left + (n > 1 ? (i / (n - 1)) * plot : plot / 2));
  const floor = y(clamp(0, min, max));

  const order = rows.filter((s) => !s.previous);
  const color = (s: TrendSeries) => (s.color ? toneColor(s.color) : s.previous ? toneColor("gray") : chartColor(order.indexOf(s as (typeof rows)[number])));

  const [own, setOwn] = useState<number | null>(null);
  const hovered = index !== undefined ? index : own;
  const move = (next: number | null) => { if (next === hovered) return; if (index === undefined) setOwn(next); onIndexChange?.(next); };
  const valid = (i: number | null | undefined) => (i != null && i >= 0 && i < n && !empty ? i : null);
  const active = valid(hovered), marked = active ?? valid(defaultIndex);
  useOutside(own !== null, root, () => move(null));

  const point = (e: PointerEvent<HTMLDivElement>) => {
    if (empty) return;
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / (box.width || 1)) * W - left;
    move(clamp(bars ? Math.floor(px / band) : Math.round((px / plot) * (n - 1)), 0, n - 1));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") { if (hovered !== null) { e.stopPropagation(); move(null); } return; }
    if (empty || /Up|Down/.test(e.key)) return;
    const next = moveIndex(e.key, marked ?? n - (e.key === "ArrowLeft" ? 0 : 1), n);
    if (next !== null) { e.preventDefault(); move(next); }
  };

  const runs = (values: number[]) => {
    const out: [number, number][][] = [[]];
    values.forEach((v, i) => (real(v) ? out[out.length - 1].push([x(i), y(v)]) : out[out.length - 1].length && out.push([])));
    return out.filter((r) => r.length);
  };
  const per = rows.length || 1, gap = 2, bar = clamp((band * 0.72 - gap * (per - 1)) / per, 1, 24);
  const start = (bar * per + gap * (per - 1)) / 2;
  const dates = [...new Set([0, ...(n > 2 && width >= 320 ? [Math.floor((n - 1) / 2)] : []), n - 1])].filter((i) => i >= 0);
  const small = axes === false;
  const title = active !== null ? tooltipLabels?.[active] ?? labels[active] : "";
  const peak = marked !== null ? Math.min(base, ...rows.map((_, i) => current[`${i}`][marked]).filter(real).map(y)) : 0;

  return (
    <div ref={root} className={cx("ax ax-trend-chart", className)} data-variant={variant} data-on={started || undefined} data-small={width < 240 || undefined}>
      <Styles id="trend-chart" css={css} />
      <div className="ax-trend-chart__plot" role="group" aria-label={label} aria-roledescription="chart" tabIndex={0} style={{ height: H }} onKeyDown={onKeyDown} onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => e.pointerType !== "touch" && move(null)}
        onFocus={(e) => { if (hovered === null && !empty && e.currentTarget.matches(":focus-visible")) move(marked ?? n - 1); }} onBlur={() => move(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {ticks.map((t) => { const at = base - ((t.v - scale.min) / (scale.max - scale.min)) * (base - top); return (
            <g key={t.v}><line x1={left} x2={W - right} y1={at} y2={at} className="ax-trend-chart__grid" />{t.text && <text x={left - 8} y={at} dy="3.5" textAnchor="end">{t.text}</text>}</g>
          ); })}
          {marked !== null && (bars
            ? <rect className="ax-trend-chart__band" width={band} height={base} style={{ transform: `translateX(${left + band * marked}px)` }} />
            : <line className="ax-trend-chart__guide" y1={spark ? 0 : top} y2={H} style={{ transform: `translateX(${x(marked)}px)` }} />)}
        </svg>
        {!empty && (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="ax-trend-chart__marks">
            {rows.map((s, at) => {
              const values = current[`${at}`], tint = color(s);
              if (bars) return <g key={at} fill={tint} opacity={s.previous ? 0.35 : 1}>{values.map((v, i) => real(v) && v !== 0 && <path key={i} d={barPath(x(i) - start + at * (bar + gap), y(v), bar, floor)} style={{ transformOrigin: `0 ${floor}px`, animationDelay: `${(i / n) * 240}ms` }} />)}</g>;
              return (
                <g key={at} style={{ color: tint }}>
                  {variant === "area" && !s.previous && <>
                    <linearGradient id={`${id}${at}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={Math.min(...values.filter(real).map(y))} y2={floor}><stop stopColor="currentColor" stopOpacity={clamp(fill?.opacity ?? 0.2, 0, 1)} /><stop offset={clamp(fill?.fade ?? 1, 0.01, 1)} stopColor="currentColor" stopOpacity="0" /></linearGradient>
                    {runs(values).map((run, i) => <path key={i} d={`${smoothPath(run)}L${run[run.length - 1][0]} ${floor}L${run[0][0]} ${floor}Z`} fill={`url(#${id}${at})`} />)}
                  </>}
                  {runs(values).map((run, i) => run.length > 1
                    ? <path key={i} d={smoothPath(run)} fill="none" stroke="currentColor" strokeWidth={spark ? 1.5 : 2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={s.previous ? "4 5" : undefined} vectorEffect="non-scaling-stroke" />
                    : <circle key={i} cx={run[0][0]} cy={run[0][1]} r="2.500" fill="currentColor" />)}
                </g>
              );
            })}
          </svg>
        )}
        {marked !== null && !bars && rows.map((s, at) => { const v = current[`${at}`][marked]; return real(v) && <i key={at} className="ax-trend-chart__dot" style={{ background: color(s), transform: `translate(${x(marked) * (width / W)}px, ${y(v)}px)` }} />; })}
        {empty && <span className="ax-trend-chart__empty">{emptyText}</span>}
        <div role="status" className={small ? "ax-trend-chart__tag" : "ax-trend-chart__tip"} data-show={(tooltip && active !== null) || undefined} data-side={active !== null && x(active) > W / 2 ? "left" : "right"}
          style={{ "--x": `${marked !== null ? x(marked) : W / 2}px`, "--y": `${peak}px` } as CSSProperties}>
          {active !== null && (tooltip ? <>
            <span className="ax-trend-chart__title">{title}</span>
            {rows.map((s, at) => <span className="ax-trend-chart__row" key={at}>
              {!small && <i style={{ color: color(s) }} data-dash={s.previous || undefined} />}
              {(!small || rows.length > 1) && <span className="ax-cut">{s.label}</span>}
              <b className="ax-num">{real(s.values[active]) ? format(s.values[active]!) : "–"}</b>
            </span>)}
          </> : <span className="ax-sr">{title}: {rows.map((s) => `${s.label} ${real(s.values[active]) ? format(s.values[active]!) : "–"}`).join(", ")}</span>)}
        </div>
      </div>
      {axes !== false && !empty && <div className="ax-trend-chart__x" aria-hidden="true">{dates.map((i) => <span key={i} data-edge={bars || n < 2 ? undefined : i === 0 ? "start" : i === n - 1 ? "end" : undefined} style={{ left: x(i) }}>{labels[i]}</span>)}</div>}
    </div>
  );
}

const css = /* css */ `
.ax-trend-chart { position: relative; width: 100%; }
.ax-trend-chart__plot { position: relative; border-radius: var(--x-rs); touch-action: pan-y; cursor: default; -webkit-tap-highlight-color: transparent; } .ax-trend-chart__plot:focus:not(:focus-visible) { outline: none; }
.ax-trend-chart__plot > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.ax-trend-chart text { font-size: 11px; fill: var(--x-faint); font-variant-numeric: tabular-nums; }
.ax-trend-chart__grid { stroke: var(--x-border); }
.ax-trend-chart__guide { stroke: var(--x-border2); transition: transform .12s var(--x-ease); }
.ax-trend-chart__band { fill: var(--x-subtle); transition: transform .12s var(--x-ease); }
.ax-trend-chart__marks { clip-path: inset(-8px 100% -8px -8px); } .ax-trend-chart[data-on] .ax-trend-chart__marks { clip-path: none; animation: ax-trend-chart-draw .9s var(--x-ease); }
.ax-trend-chart[data-variant="bar"][data-on] .ax-trend-chart__marks { animation: none; } .ax-trend-chart[data-variant="bar"][data-on] .ax-trend-chart__marks path { animation: ax-trend-chart-grow .5s var(--x-ease) backwards; }
.ax-trend-chart__dot { position: absolute; left: -4px; top: -4px; width: 8px; height: 8px; border-radius: 50%; box-shadow: 0 0 0 2px var(--x-surface); transition: transform .12s var(--x-ease); pointer-events: none; }
.ax-trend-chart__empty { position: absolute; inset: 0; display: grid; place-items: center; color: var(--x-faint); font-size: 12px; }
.ax-trend-chart__tip, .ax-trend-chart__tag { position: absolute; z-index: 5; left: 0; pointer-events: none; opacity: 0; background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; transition: opacity .12s, transform .14s var(--x-ease); } .ax-trend-chart [data-show] { opacity: 1; }
.ax-trend-chart__tip { top: 0; display: grid; gap: 3px; width: max-content; min-width: 116px; max-width: min(240px, 62%); padding: 7px 10px 8px; border-radius: var(--x-r); transform: translateX(calc(var(--x) + 10px)); } .ax-trend-chart__tip[data-side="left"] { transform: translateX(calc(var(--x) - 100% - 10px)); }
.ax-trend-chart__title { color: var(--x-muted); white-space: nowrap; } .ax-trend-chart__row { display: flex; align-items: center; gap: 7px; min-width: 0; line-height: 18px; } .ax-trend-chart__row > .ax-cut { color: var(--x-muted); } .ax-trend-chart__row b { margin-left: auto; padding-left: 8px; font-weight: 600; white-space: nowrap; }
.ax-trend-chart__row i { width: 10px; flex: none; border-top: 2px solid; border-radius: 1px; } .ax-trend-chart__row i[data-dash] { border-top-style: dashed; }
.ax-trend-chart[data-small] .ax-trend-chart__tip .ax-trend-chart__row { flex-wrap: wrap; column-gap: 7px; row-gap: 0; } .ax-trend-chart[data-small] .ax-trend-chart__tip .ax-cut { flex: 1; } .ax-trend-chart[data-small] .ax-trend-chart__tip b { flex-basis: 100%; margin: 0; padding-left: 17px; }
.ax-trend-chart__tag { bottom: calc(100% - var(--y) + 9px); display: flex; gap: 7px; padding: 1px 7px; border-radius: var(--x-rs); white-space: nowrap; line-height: 18px; transform: translateX(calc(var(--x) - 12px)); } .ax-trend-chart__tag[data-side="left"] { transform: translateX(calc(var(--x) - 100% + 12px)); } .ax-trend-chart__tag b { padding: 0; }
.ax-trend-chart__x { position: relative; height: 16px; margin-top: 6px; font-size: 11px; line-height: 16px; color: var(--x-faint); } .ax-trend-chart__x span { position: absolute; white-space: nowrap; transform: translateX(-50%); } .ax-trend-chart__x [data-edge="start"] { transform: none; } .ax-trend-chart__x [data-edge="end"] { transform: translateX(-100%); }
@keyframes ax-trend-chart-draw { from { clip-path: inset(-8px 100% -8px -8px); } to { clip-path: inset(-8px -8px -8px -8px); } }
@keyframes ax-trend-chart-grow { from { transform: scaleY(0); } }
`;
