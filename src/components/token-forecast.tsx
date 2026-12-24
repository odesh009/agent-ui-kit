"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Mark, Styles, cx, moveIndex, useControllable, useInView, useOutside, useWidth } from "../lib/core";
import { clamp, roveKeys } from "../lib/agent";
import { niceScale, smoothPath, useGlide } from "./trend-chart";

export type ForecastPoint = {
  label: string;
  /** What was used – the last point with a value is now */
  value?: number;
  /** What is to come */
  forecast?: number;
  /** The likely range of a forecast week; the possible one is twice as wide */
  low?: number;
  high?: number;
  /** A label on the x-axis */
  tick?: string;
};
export type ForecastEvent = {
  /** Index of the point */
  at: number;
  /** What changed, e.g. "Claude added" */
  label: string;
  logo?: ReactNode;
};
export type TokenForecastProps = {
  /** The chart's name, top left */
  title: string;
  /** One per week */
  points: ForecastPoint[];
  /** What changed and at which point */
  events?: ForecastEvent[];
  /** The periods in the switch – two or more, or no switch */
  periods?: { id: string; label: string }[];
  /** The period shown */
  period?: string;
  /** Called with the period picked; pass the points for it */
  onPeriodChange?: (id: string) => void;
  /** The first number's name */
  usedLabel?: string;
  /** The second number's name */
  forecastLabel?: string;
  /** The fan's inner part */
  likelyLabel?: string;
  /** The fan's outer part */
  possibleLabel?: string;
  /** After the numbers */
  unit?: string;
  /** Formats every value */
  format?: (n: number) => string;
  className?: string;
};

const short = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n).replace("K", "k");
const real = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const growth = (to: number, from: number) => { if (!from) return null; const p = Math.round((to / from - 1) * 100); return `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p)}%`; };
const H = 230, TOP = 46, FLOOR = H - 1;

export function TokenForecast({ title, points, events = [], periods = [], period, onPeriodChange, usedLabel = "This week", forecastLabel = "Forecast", likelyLabel = "Likely", possibleLabel = "Possible", unit = "tokens", format = short, className }: TokenForecastProps) {
  const id = useId();
  const root = useRef<HTMLElement>(null), plot = useRef<HTMLDivElement>(null), tabs = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 560);
  const inView = useInView(root);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (inView) setSeen(true); }, [inView]);
  const [current, setCurrent] = useControllable(period, periods[0]?.id ?? "", onPeriodChange);
  const [active, setActive] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  useOutside(active !== null || open !== null, root, () => { setActive(null); setOpen(null); });

  const n = points.length;
  const now = points.findLastIndex((p) => real(p.value));
  const nowValue = now >= 0 ? points[now].value! : 0;
  const weeks = points.map((p, i) => {
    if (i <= now || !real(p.forecast)) return { ...p, forecast: undefined, likely: undefined, possible: undefined };
    const f = p.forecast, low = real(p.low) ? Math.min(p.low, f) : f, high = real(p.high) ? Math.max(p.high, f) : f;
    return { ...p, value: undefined, forecast: f, likely: [Math.max(0, low), high], possible: [Math.max(0, f - (f - low) * 2), f + (high - f) * 2] };
  });
  const end = weeks.findLast((w) => w.forecast !== undefined);
  const scale = niceScale(0, Math.max(0, ...weeks.map((w) => Math.max(real(w.value) ? w.value : 0, w.possible?.[1] ?? 0))) || 1);
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * (width - 12) + 6 : width / 2);
  const y = (v: number) => FLOOR - (v / scale.max) * (FLOOR - TOP);

  const marks = events.filter((e) => Number.isInteger(e.at) && e.at >= 0 && e.at < n).sort((a, b) => a.at - b.at);
  const used = weeks.flatMap((w, i) => (i <= now && real(w.value) ? [{ i, at: [x(i), y(w.value)] as [number, number] }] : []));
  const turn = marks.find((e) => e.at <= now)?.at ?? Infinity;
  const line = (list: typeof used) => smoothPath(list.map((p) => p.at));
  const area = (list: typeof used) => (list.length > 1 ? `${line(list)}V${FLOOR}H${list[0].at[0]}Z` : "");
  const before = used.filter((p) => p.i <= turn), after = used.filter((p) => p.i >= turn);
  const ahead = weeks.flatMap((w, i) => (w.forecast !== undefined ? [{ ...w, i }] : []));
  const from: [number, number] | null = now >= 0 ? [x(now), y(nowValue)] : null;
  const fan = (key: "likely" | "possible") => {
    if (!ahead.length) return "";
    const lead = from ? [from] : [];
    const top = smoothPath([...lead, ...ahead.map((w): [number, number] => [x(w.i), y(w[key]![1])])]);
    const bottom = smoothPath([...ahead.map((w): [number, number] => [x(w.i), y(w[key]![0])]).reverse(), ...lead]);
    return `${top}${bottom.replace("M", "L")}Z`;
  };

  const last = now > 0 ? weeks.slice(0, now).findLast((w) => real(w.value))?.value : undefined;
  const roll = useGlide({ n: [nowValue, end?.forecast ?? 0] }, { ms: 800, from: 0, on: seen });
  const cards = [
    now >= 0 && { name: usedLabel, value: nowValue, shown: format(roll.n[0]), note: last ? `${growth(nowValue, last)} on last week` : "" },
    end && { name: forecastLabel, value: end.forecast!, shown: format(roll.n[1]), note: nowValue ? `${growth(end.forecast!, nowValue)} on now` : end.label },
    end?.likely && end.likely[1] > end.likely[0] && { name: likelyLabel, value: NaN, shown: `${format(end.likely[0])}–${format(end.likely[1])}`, note: end.label },
  ].filter((c) => !!c);

  const point = (e: PointerEvent) => { if (n) { const box = plot.current!.getBoundingClientRect(); setActive(clamp(Math.round((((e.clientX - box.left) / (box.width || 1)) * width - 6) / ((width - 12) / Math.max(1, n - 1))), 0, n - 1)); } };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") return setActive(null);
    if (/Up|Down/.test(e.key)) return;
    const next = moveIndex(e.key, active ?? Math.max(0, now) + (e.key === "ArrowLeft" ? 1 : -1), n);
    if (next !== null) { e.preventDefault(); setActive(next); }
  };
  const week = active !== null ? weeks[active] : undefined;
  const at = week ? week.value ?? week.forecast : undefined;
  const event = open !== null ? marks[open] : undefined;
  const since = (e: ForecastEvent) => { const v = weeks[e.at]?.value; return real(v) && now > e.at ? growth(nowValue, v) : null; };
  const left = (px: number, size: number) => clamp(px - size / 2, 0, Math.max(0, width - size));
  const range = (r?: number[]) => (r ? `${format(r[0])}–${format(r[1])}` : "");

  return (
    <section ref={root} className={cx("ax ax-card ax-token-forecast", className)} aria-labelledby={`${id}-title`}>
      <Styles id="token-forecast" css={css} />
      <header>
        <h3 id={`${id}-title`} className="ax-cut" title={title} dir="auto">{title}</h3>
        {periods.length > 1 && <div ref={tabs} className="ax-token-forecast__switch" role="group" aria-label="Period" onKeyDown={roveKeys(tabs, "x")}>{periods.map((p) => <button key={p.id} type="button" data-rove aria-pressed={p.id === current} tabIndex={p.id === current ? 0 : -1} onClick={() => { setActive(null); setCurrent(p.id); }}>{p.label}</button>)}</div>}
      </header>
      {cards.length > 0 && <dl>{cards.map((c, i) => <div key={i}><dt className="ax-cut" title={c.name}>{c.name}</dt><dd><strong aria-hidden="true">{c.shown}</strong><span className="ax-sr">{real(c.value) ? format(c.value) : c.shown}</span> <span>{unit}</span></dd>{c.note && <dd className="ax-token-forecast__note ax-num ax-cut">{c.note}</dd>}</div>)}</dl>}
      <div className="ax-token-forecast__wrap" data-seen={seen || undefined} dir="ltr">
        <div ref={plot} className="ax-token-forecast__plot" role="group" aria-roledescription="chart" aria-label={`${title}, ${unit} per week`} tabIndex={0} onKeyDown={onKeyDown} onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => e.pointerType !== "touch" && setActive(null)} onFocus={(e) => { if (active === null && n && e.currentTarget.matches(":focus-visible")) setActive(Math.max(0, now)); }} onBlur={() => setActive(null)}>
          <svg viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {scale.ticks.map((t) => <line key={t} className="ax-token-forecast__grid" x1="0" x2={width} y1={y(t)} y2={y(t)} />)}
            {marks.map((e, i) => <line key={i} className="ax-token-forecast__mark" x1={x(e.at)} x2={x(e.at)} y1="26" y2={FLOOR} />)}
            {active !== null && <line className="ax-token-forecast__guide" x1={x(active)} x2={x(active)} y1={TOP - 10} y2={FLOOR} />}
          </svg>
          <svg key={`a${current}`} className="ax-token-forecast__used" viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              {["blue", "pink"].map((c) => <pattern key={c} id={`${id}-${c}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.500" height="6" className={`ax-token-forecast__${c}`} /></pattern>)}
              <linearGradient id={`${id}-fade`} x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".5" /><stop offset="1" stopColor="#fff" stopOpacity=".04" /></linearGradient>
              <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={H}><rect y={TOP} width={width} height={H - TOP} fill={`url(#${id}-fade)`} /></mask>
            </defs>
            <g mask={`url(#${id}-mask)`}><path d={area(before)} fill={`url(#${id}-blue)`} /><path d={area(after)} fill={`url(#${id}-pink)`} /></g>
            <path d={line(before)} className="ax-token-forecast__line" /><path d={line(after)} className="ax-token-forecast__line" data-pink />
          </svg>
          <svg key={`b${current}`} className="ax-token-forecast__ahead" viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            <path d={fan("possible")} className="ax-token-forecast__fan" /><path d={fan("likely")} className="ax-token-forecast__fan" />
            {ahead.length > 0 && <path d={smoothPath([...(from ? [from] : []), ...ahead.map((w): [number, number] => [x(w.i), y(w.forecast!)])])} className="ax-token-forecast__line" data-pink={turn < Infinity || undefined} strokeDasharray="4 5" />}
          </svg>
          {after.slice(1).map((p, k) => p.i !== now && <i key={`${current}${p.i}`} className="ax-token-forecast__step" style={{ left: p.at[0], top: p.at[1], animationDelay: `${600 + k * 60}ms` }} />)}
          {from && <i className="ax-token-forecast__now" data-pink={turn < Infinity || undefined} style={{ left: from[0], top: from[1] }} />}
          {active !== null && at !== undefined && <i className="ax-token-forecast__dot" data-pink={active >= turn || undefined} style={{ left: x(active), top: y(at) }} />}
          {!used.length && !ahead.length && <span className="ax-token-forecast__empty">No usage yet</span>}
          {scale.ticks.slice(1).map((t) => (used.length > 0 || ahead.length > 0) && <span key={t} className="ax-token-forecast__scale ax-num" aria-hidden="true" style={{ top: y(t) }}>{format(t)}</span>)}
          <div role="status" className="ax-token-forecast__tip" data-show={!!week || undefined} style={{ "--x": `${active === null ? 0 : x(active) > width / 2 ? x(active) - 188 - 12 : x(active) + 12}px` } as CSSProperties}>
            {week && <><span className="ax-cut">{week.label}</span>
              <span>{week.forecast !== undefined ? forecastLabel : active === now ? usedLabel : "Used"}<b className="ax-num">{at === undefined ? "–" : `${format(at)} ${unit}`}</b></span>
              {week.likely && <><span><i />{likelyLabel}<b className="ax-num">{range(week.likely)}</b></span><span><i data-wide />{possibleLabel}<b className="ax-num">{range(week.possible)}</b></span></>}</>}
          </div>
        </div>
        {marks.map((e, i) => (
          <button key={i} type="button" className="ax-token-forecast__event" style={{ left: x(e.at), animationDelay: `${500 + i * 120}ms` }} aria-label={[e.label, weeks[e.at].label, since(e) && `${since(e)} since`].filter(Boolean).join(", ")} onPointerEnter={() => setOpen(i)} onPointerLeave={() => setOpen(null)} onFocus={() => setOpen(i)} onBlur={() => setOpen(null)} onClick={() => setOpen(i)} onKeyDown={(k) => k.key === "Escape" && setOpen(null)}><Mark name={e.label} size={18}>{e.logo}</Mark></button>
        ))}
        {event && <div className="ax-token-forecast__card" aria-hidden="true" style={{ left: left(x(event.at), 180) }}><strong className="ax-cut">{event.label}</strong><span className="ax-cut">{weeks[event.at].label}</span>{since(event) && <span><b className="ax-num">{since(event)}</b> since then</span>}</div>}
        <div className="ax-token-forecast__x" aria-hidden="true">{weeks.map((w, i) => w.tick && <span key={i} style={{ left: x(i) }}>{w.tick}</span>)}</div>
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-token-forecast { --pink: var(--aui-pink, #e0559b); width: 100%; padding: 16px; container-type: inline-size; }
.ax-token-forecast header { display: flex; align-items: center; justify-content: space-between; gap: 8px 16px; } .ax-token-forecast h3 { font-size: 13px; font-weight: 600; }
.ax-token-forecast__switch { display: flex; flex: none; padding: 2px; border-radius: var(--x-r); background: var(--x-subtle); } .ax-token-forecast__switch button { height: 22px; padding: 0 9px; border-radius: calc(var(--x-r) - 1px); font-size: 12px; line-height: 22px; color: var(--x-muted); transition: background-color .16s, color .16s; } .ax-token-forecast__switch button:hover { color: var(--x-ink); } .ax-token-forecast__switch [aria-pressed="true"] { background: var(--x-surface); color: var(--x-ink); box-shadow: var(--x-shadow); }
.ax-token-forecast dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(128px, 1fr)); gap: 12px 20px; margin-top: 12px; } .ax-token-forecast dl > div { min-width: 0; } .ax-token-forecast dt, .ax-token-forecast dd { font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-token-forecast dd strong { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.015em; color: var(--x-ink); } .ax-token-forecast__note { color: var(--x-faint) !important; }
.ax-token-forecast__wrap { position: relative; margin-top: 14px; } .ax-token-forecast__plot { position: relative; height: ${H}px; border-radius: var(--x-rs); touch-action: pan-y; } .ax-token-forecast__plot:focus:not(:focus-visible) { outline: none; } .ax-token-forecast__plot > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.ax-token-forecast__grid { stroke: var(--x-border); } .ax-token-forecast__guide { stroke: var(--x-border2); } .ax-token-forecast__mark { stroke: color-mix(in srgb, var(--pink) 55%, transparent); } .ax-token-forecast__blue { fill: var(--x-blue); } .ax-token-forecast__pink { fill: var(--pink); }
.ax-token-forecast__line { fill: none; stroke: var(--x-blue); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; } .ax-token-forecast__line[data-pink] { stroke: var(--pink); } .ax-token-forecast__fan { fill: color-mix(in srgb, var(--pink) 13%, transparent); }
.ax-token-forecast__used, .ax-token-forecast__ahead { clip-path: inset(0 100% 0 0); } [data-seen] > * > .ax-token-forecast__used { clip-path: none; animation: ax-token-forecast-draw 1s var(--x-ease) backwards; } [data-seen] > * > .ax-token-forecast__ahead { clip-path: none; animation: ax-token-forecast-draw .9s var(--x-ease) .75s backwards; }
.ax-token-forecast__plot > i { position: absolute; width: 8px; height: 8px; margin: -4px; border-radius: 50%; background: var(--x-blue); box-shadow: 0 0 0 2px var(--x-surface); pointer-events: none; } .ax-token-forecast__plot > i[data-pink] { background: var(--pink); }
.ax-token-forecast__plot > .ax-token-forecast__step { width: 5px; height: 5px; margin: -2.500px; background: var(--pink); box-shadow: 0 0 0 1.500px var(--x-surface); } [data-seen] .ax-token-forecast__step { animation: ax-token-forecast-dot .3s var(--x-ease) backwards; } .ax-token-forecast__now::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: inherit; animation: ax-pulse 2.2s ease-out infinite; }
.ax-token-forecast__scale { position: absolute; left: 0; font-size: 11px; line-height: 14px; color: var(--x-faint); transform: translateY(-15px); pointer-events: none; } .ax-token-forecast__empty { position: absolute; inset: 0; display: grid; place-items: center; font-size: 12px; color: var(--x-faint); }
.ax-token-forecast__tip, .ax-token-forecast__card { position: absolute; z-index: 5; display: grid; gap: 2px; padding: 7px 10px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; line-height: 18px; pointer-events: none; } .ax-token-forecast__tip { left: 0; top: ${TOP + 4}px; width: 188px; opacity: 0; transform: translateX(var(--x)); transition: opacity .12s, transform .14s var(--x-ease); } .ax-token-forecast__tip[data-show] { opacity: 1; }
.ax-token-forecast__tip > span { display: flex; align-items: center; gap: 6px; color: var(--x-muted); } .ax-token-forecast__tip > span:first-child { display: block; } .ax-token-forecast :is(.ax-token-forecast__tip, .ax-token-forecast__card) b { font-weight: 600; color: var(--x-ink); white-space: nowrap; } .ax-token-forecast__tip b { margin-left: auto; } .ax-token-forecast__tip i { width: 8px; height: 8px; border-radius: 2px; background: color-mix(in srgb, var(--pink) 34%, transparent); } .ax-token-forecast__tip i[data-wide] { background: color-mix(in srgb, var(--pink) 16%, transparent); }
.ax-token-forecast__event { position: absolute; top: 0; display: grid; place-items: center; width: 26px; height: 26px; margin-left: -13px; border-radius: 8px; background: var(--x-overlay); box-shadow: var(--x-shadow); transition: transform .16s var(--x-ease); animation: ax-token-forecast-drop .45s var(--x-ease) backwards; } .ax-token-forecast__event:hover { transform: translateY(-1px); } .ax-token-forecast__event::after { content: ""; position: absolute; inset: -5px; }
.ax-token-forecast__card { top: 34px; width: 180px; color: var(--x-muted); animation: ax-pop .16s var(--x-ease); } .ax-token-forecast__card strong { font-weight: 600; color: var(--x-ink); }
.ax-token-forecast__x { position: relative; height: 16px; margin-top: 7px; font-size: 11px; line-height: 16px; color: var(--x-faint); overflow: hidden; } .ax-token-forecast__x span { position: absolute; white-space: nowrap; }
@container (max-width: 440px) { .ax-token-forecast header { flex-direction: column; align-items: flex-start; } .ax-token-forecast dl { grid-template-columns: 1fr 1fr; gap: 10px 14px; } .ax-token-forecast dd strong { font-size: 18px; } }
@media (pointer: coarse) { .ax-token-forecast__switch button { height: 34px; line-height: 34px; } }
@keyframes ax-token-forecast-draw { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 -8px 0 -8px); } }
@keyframes ax-token-forecast-dot { from { opacity: 0; transform: scale(.3); } }
@keyframes ax-token-forecast-drop { from { opacity: 0; transform: translateY(-14px); } }
`;
