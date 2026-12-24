"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Mark, Styles, cx, moveIndex, useInView, useOutside, useWidth } from "../lib/core";
import { clamp } from "../lib/agent";
import { Spinner } from "./spinner";
import { niceScale, useGlide } from "./trend-chart";

export type MeteringPart = { label: string; value: number; logo?: ReactNode };
export type MeteringDay = {
  label: string;
  /** Missing or broken leaves an empty slot */
  value?: number | null;
  /** What the day was made of, shown as whole percentages */
  breakdown?: MeteringPart[];
};
export type MeteringTotal = { label: string; value: number; format?: (n: number) => string };
export type MeteringChartProps = {
  /** Heading of the card */
  title: string;
  /** One per day, oldest first */
  data: MeteringDay[];
  /** Figures under the title that roll to their new values */
  totals?: MeteringTotal[];
  /** The span on the right, e.g. "Sep 1 – Sep 21" */
  period?: string;
  /** The last bar is today and still counting */
  live?: boolean;
  /** Text next to the title; empty for none */
  badge?: string;
  /** Formats the tag and the totals */
  format?: (n: number) => string;
  /** Shorter numbers for the value axis */
  axisFormat?: (n: number) => string;
  /** Colors the bars drift through from left to right */
  colors?: string[];
  /** Color of the live bar */
  accent?: string;
  /** Height of the plot in px */
  height?: number;
  /** Quiet text when there is nothing to draw */
  emptyText?: string;
  /** How many parts the tag lists – the smaller ones fold into one row */
  breakdownLimit?: number;
  /** Label of the folded row */
  otherLabel?: string;
  className?: string;
};

const whole = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
const soft = (token: string) => `color-mix(in srgb, ${token} 58%, var(--x-surface))`;
const DRIFT = [soft("var(--x-blue)"), soft("var(--x-purple)"), soft("var(--aui-pink, #e0559b)")];

/** The largest parts in whole percent that add up to 100, the rest folded into one */
function shares(parts: MeteringPart[] = [], limit: number, other: string) {
  const sorted = parts.filter((p) => ok(p.value) && p.value > 0).sort((a, b) => b.value - a.value);
  const rest = sorted.slice(limit);
  const list: MeteringPart[] = rest.length ? [...sorted.slice(0, limit), { label: other, value: rest.reduce((s, p) => s + p.value, 0) }] : sorted;
  const total = list.reduce((s, p) => s + p.value, 0) || 1;
  const exact = list.map((p) => (p.value / total) * 100), out = exact.map(Math.floor);
  const missing = list.length ? 100 - out.reduce((s, n) => s + n, 0) : 0;
  exact.map((n, i) => [n % 1, i]).sort((a, b) => b[0] - a[0]).slice(0, missing).forEach(([, i]) => out[i]++);
  return list.map((p, i) => ({ ...p, percent: out[i], folded: rest.length > 0 && i === limit }));
}

export function MeteringChart({ title, data, totals = [], period, live = false, badge = live ? "Real-time" : "", format = whole, axisFormat = format, colors = DRIFT, accent = "color-mix(in srgb, var(--x-blue) 45%, var(--x-purple))", height = 168, emptyText = "No usage yet", breakdownLimit = 4, otherLabel = "Other", className }: MeteringChartProps) {
  const root = useRef<HTMLElement>(null), plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 480);
  const inView = useInView(root, 0.1);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (inView) setSeen(true); }, [inView]);
  const [active, setActive] = useState<number | null>(null);
  useOutside(active !== null, root, () => setActive(null));

  const n = data.length, empty = !data.some((d) => ok(d.value) && d.value > 0);
  const scale = niceScale(0, empty ? 1 : Math.max(...data.map((d) => (ok(d.value) ? d.value : 0))));
  const roll = useGlide({ t: totals.map((t) => (Number.isFinite(t.value) ? t.value : 0)) }, { ms: 900, from: 0, on: seen });
  const tint = (i: number) => {
    if (colors.length < 2) return colors[0] ?? DRIFT[0];
    const at = (n > 1 ? i / (n - 1) : 0) * (colors.length - 1), k = Math.min(Math.floor(at), colors.length - 2);
    return `color-mix(in oklab, ${colors[k + 1]} ${Math.round((at - k) * 100)}%, ${colors[k]})`;
  };
  const day = active !== null ? data[active] : undefined;
  const last = useRef<number>(0);
  if (active !== null) last.current = active;
  const parts = day ? shares(day.breakdown, Math.max(1, breakdownLimit), otherLabel) : [];
  const slot = width / Math.max(1, n), at = slot * (Math.min(last.current, n - 1) + 0.5);
  const dates = [...new Set([0, ...(n > 2 && width > 300 ? [Math.floor((n - 1) / 2)] : []), n - 1])];

  const point = (e: PointerEvent) => {
    if (empty) return;
    const box = plot.current!.getBoundingClientRect();
    setActive(clamp(Math.floor(((e.clientX - box.left) / (box.width || 1)) * n), 0, n - 1));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && active !== null) { e.stopPropagation(); setActive(null); }
    if (empty || /Up|Down/.test(e.key)) return;
    const next = moveIndex(e.key, active ?? (e.key === "ArrowLeft" ? n : n - 2), n);
    if (next !== null) { e.preventDefault(); setActive(next); }
  };

  return (
    <section ref={root} className={cx("ax ax-card ax-metering-chart", className)} aria-label={title}>
      <Styles id="metering-chart" css={css} />
      <header>
        <h3 className="ax-cut" title={title}>{title}</h3>
        {badge && <span className="ax-metering-chart__badge">{live && <Spinner size={11} aria-hidden="true" />}{badge}</span>}
        {period && <span className="ax-metering-chart__period ax-num">{period}</span>}
      </header>
      {totals.length > 0 && <dl>{totals.map((t, i) => { const f = t.format ?? format, fine = Number.isFinite(t.value); return <div key={i}><dt>{t.label}</dt><dd><span aria-hidden="true">{fine ? f(roll.t[i]) : "–"}</span><span className="ax-sr">{fine ? f(t.value) : "–"}</span></dd></div>; })}</dl>}
      <div className="ax-metering-chart__chart" data-seen={seen || undefined} style={{ "--accent": accent } as CSSProperties}>
        <div className="ax-metering-chart__axis" aria-hidden="true" style={{ height }}>{!empty && scale.ticks.map((t) => <span className="ax-num" key={t} style={{ bottom: `${(t / scale.max) * 100}%` }}>{axisFormat(t)}</span>)}<i>{empty ? "" : scale.ticks.map(axisFormat).reduce((a, b) => (b.length > a.length ? b : a), "")}</i></div>
        <div>
          <div ref={plot} className="ax-metering-chart__plot" role="group" aria-roledescription="chart" aria-label={`${title}${period ? `, ${period}` : ""}`} tabIndex={0} style={{ height }} onKeyDown={onKeyDown} onPointerDown={point} onPointerMove={point} onPointerLeave={(e) => e.pointerType !== "touch" && setActive(null)} onFocus={(e) => { if (!empty && active === null && e.currentTarget.matches(":focus-visible")) setActive(n - 1); }} onBlur={() => setActive(null)}>
            {scale.ticks.map((t) => <hr key={t} aria-hidden="true" style={{ bottom: `${(t / scale.max) * 100}%` }} />)}
            <div className="ax-metering-chart__bars" aria-hidden="true">{data.map((d, i) => (
              <span key={i} data-dim={(active !== null && active !== i) || undefined}>{ok(d.value) && d.value > 0 && !empty && <i data-live={(live && i === n - 1) || undefined} style={{ height: `max(2px, ${(d.value / scale.max) * 100}%)`, "--tint": tint(i), animationDelay: `${(i / n) * 360}ms` } as CSSProperties} />}</span>
            ))}</div>
            {empty && <span className="ax-metering-chart__empty">{emptyText}</span>}
            <div role="status" className="ax-metering-chart__tag" data-show={active !== null || undefined} data-wide={parts.length > 0 || undefined} data-side={at > width / 2 ? "left" : "right"} style={{ "--x": `${at}px` } as CSSProperties}>
              {day && <>
                <span className="ax-metering-chart__head"><span>{day.label}{live && active === n - 1 && " · so far"}</span><b className="ax-num">{ok(day.value) ? format(day.value) : "No data"}</b></span>
                {parts.map((p, i) => <span key={i} className="ax-metering-chart__part">
                  {p.folded ? <span className="ax-metering-chart__more" aria-hidden="true">···</span> : <Mark name={p.label} size={16}>{p.logo}</Mark>}
                  <span className="ax-cut">{p.label}</span><span className="ax-metering-chart__share" aria-hidden="true"><i style={{ width: `${p.percent}%` }} /></span><b className="ax-num">{p.percent}%</b>
                </span>)}
              </>}
            </div>
          </div>
          {n > 0 && <div className="ax-metering-chart__x" aria-hidden="true">{dates.map((i) => <span key={i} data-edge={n < 2 ? undefined : i === 0 ? "start" : i === n - 1 ? "end" : undefined} style={i && i < n - 1 ? { left: slot * (i + 0.5) } : undefined}>{live && i === n - 1 ? "Today" : data[i].label}</span>)}</div>}
        </div>
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-metering-chart { width: 100%; padding: 16px; container-type: inline-size; }
.ax-metering-chart header { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; } .ax-metering-chart h3 { font-size: 13px; font-weight: 600; }
.ax-metering-chart__badge { display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 7px; border-radius: 10px; font-size: 12px; font-weight: 500; --tone: var(--aui-pink, #e0559b); color: color-mix(in srgb, var(--tone) 80%, var(--x-ink)); background: color-mix(in srgb, var(--tone) 12%, transparent); }
.ax-metering-chart__period { margin-left: auto; font-size: 12px; color: var(--x-muted); }
.ax-metering-chart dl { display: flex; flex-wrap: wrap; gap: 8px 32px; margin-top: 12px; } .ax-metering-chart dt { font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-metering-chart dd { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.015em; }
.ax-metering-chart__chart { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; margin-top: 20px; }
.ax-metering-chart__axis { position: relative; font-size: 11px; line-height: 16px; color: var(--x-faint); text-align: right; } .ax-metering-chart__axis span { position: absolute; right: 0; transform: translateY(50%); transition: bottom .4s var(--x-ease); } .ax-metering-chart__axis i { visibility: hidden; font-style: normal; }
.ax-metering-chart__plot { position: relative; border-radius: var(--x-rs); touch-action: pan-y; cursor: default; } .ax-metering-chart__plot:focus:not(:focus-visible) { outline: none; }
.ax-metering-chart hr { position: absolute; left: 0; right: 0; margin: 0 0 -1px; border: 0; border-top: 1px solid var(--x-border); }
.ax-metering-chart__bars { position: absolute; inset: 0; display: flex; } .ax-metering-chart__bars > span { flex: 1; min-width: 0; display: flex; align-items: flex-end; justify-content: center; transition: opacity .16s; } .ax-metering-chart__bars > [data-dim] { opacity: .4; }
.ax-metering-chart__bars i { position: relative; overflow: hidden; width: min(11px, 76%); border-radius: 4px 4px 0 0; background: linear-gradient(var(--tint), color-mix(in srgb, var(--tint) 45%, var(--x-surface))); transform-origin: bottom; transform: scaleY(0); transition: height .5s var(--x-ease); }
.ax-metering-chart__chart[data-seen] .ax-metering-chart__bars i { transform: none; animation: ax-metering-chart-rise .6s var(--x-ease) backwards; }
.ax-metering-chart__bars i[data-live] { background: linear-gradient(var(--accent), color-mix(in srgb, var(--accent) 60%, var(--x-surface))); } .ax-metering-chart__bars i[data-live]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(transparent, color-mix(in srgb, var(--x-surface) 65%, transparent), transparent); transform: translateY(100%); animation: ax-metering-chart-sheen 2.6s ease-in-out infinite; }
.ax-metering-chart__empty { position: absolute; inset: 0; display: grid; place-items: center; font-size: 12px; color: var(--x-faint); }
.ax-metering-chart__tag { position: absolute; z-index: 5; left: 0; top: 50%; display: grid; gap: 5px; width: max-content; padding: 6px 10px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; line-height: 18px; pointer-events: none; opacity: 0; transform: translate(calc(var(--x) + 14px), -50%); transition: opacity .12s, transform .16s var(--x-ease); } .ax-metering-chart__tag[data-side="left"] { transform: translate(calc(var(--x) - 100% - 14px), -50%); } .ax-metering-chart__tag[data-show] { opacity: 1; } .ax-metering-chart__tag[data-wide] { width: min(212px, 48cqw); padding: 8px 10px; }
.ax-metering-chart__head { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: 12px; color: var(--x-muted); } .ax-metering-chart__tag b { font-weight: 600; color: var(--x-ink); }
.ax-metering-chart__part { display: flex; align-items: center; gap: 7px; } .ax-metering-chart__part > .ax-cut { flex: 1; } .ax-metering-chart__part b { width: 32px; text-align: right; } .ax-metering-chart__more { width: 16px; flex: none; text-align: center; color: var(--x-faint); line-height: 12px; }
.ax-metering-chart__share { width: 44px; height: 4px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-metering-chart__share i { display: block; height: 100%; border-radius: 2px; background: var(--accent); transition: width .3s var(--x-ease); }
.ax-metering-chart__x { position: relative; height: 16px; margin-top: 7px; font-size: 11px; line-height: 16px; color: var(--x-faint); } .ax-metering-chart__x span { position: absolute; left: 50%; transform: translateX(-50%); white-space: nowrap; } .ax-metering-chart__x [data-edge="start"] { left: 0; transform: none; } .ax-metering-chart__x [data-edge="end"] { left: auto; right: 0; transform: none; }
@container (max-width: 380px) { .ax-metering-chart__period { flex-basis: 100%; margin: 0; } .ax-metering-chart__share { display: none; } }
@keyframes ax-metering-chart-rise { from { transform: scaleY(0); } }
@keyframes ax-metering-chart-sheen { 60%, to { transform: translateY(-100%); } }
@media (prefers-reduced-motion: reduce) { .ax-metering-chart__bars i[data-live]::after { display: none; } }
`;
