"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { AxButton, Fold, Live, Styles, cx, moveIndex, useControllable, useInView, useOutside } from "../lib/core";
import { AgentStyles, Tag, clamp, toneColor } from "../lib/agent";
import { SegmentedControl } from "./segmented-control";
import { useGlide } from "./trend-chart";

export type UsageState = "ok" | "warn" | "limit";
export type UsagePart = { label: string; value: number; color?: string };
export type UsageLimit = {
  label: string;
  used: number;
  /** Leave out (or null) for unlimited */
  total?: number | null;
  unit?: string;
  decimals?: number;
};
export type UsageDay = { label: string; value: number | null };
export type UsageMeterProps = {
  /** Credits included in the plan – the bar's full width */
  total: number;
  /** What the credits went into in the shown period */
  used: UsagePart[];
  /** Thin meters below, e.g. seats and storage */
  limits?: UsageLimit[];
  /** Options of the period switch */
  periods?: { id: string; label: string }[];
  /** Controlled period id */
  period?: string;
  defaultPeriod?: string;
  onPeriodChange?: (id: string) => void;
  /** When the credits reset */
  resetAt?: Date | string | number;
  /** Usage per day; null for days still to come */
  daily?: UsageDay[];
  /** Called by the button with the current state */
  onUpgrade?: (state: UsageState) => void;
  /** Card title, e.g. the workspace or product name */
  title?: string;
  /** Plan name in front of the reset date */
  plan?: string;
  /** Unit of the main meter */
  unit?: string;
  /** Share (0–1) from which the meter and the limits warn */
  warnAt?: number;
  /** Button text while there is room left */
  upgradeLabel?: string;
  /** Button text near and at the limit */
  topUpLabel?: string;
  className?: string;
};

const num = (n: number, decimals = 0) => new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals }).format(n);
const pos = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);
const DAY = 86_400_000;
/** Tints of the accent, then gray */
const SHADES = [100, 72, 50, 32].map((p) => `color-mix(in srgb, var(--x-blue) ${p}%, var(--x-surface))`);
const TONE = { ok: "gray", warn: "amber", limit: "red" } as const;

export function UsageMeter({ total, used, limits = [], periods = [], period, defaultPeriod, onPeriodChange, resetAt, daily = [], onUpgrade, title = "Usage", plan, unit = "credits", warnAt = 0.8, upgradeLabel = "Upgrade", topUpLabel = "Add credits", className }: UsageMeterProps) {
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const [current, setCurrent] = useControllable(period, defaultPeriod ?? periods[0]?.id ?? "", onPeriodChange);
  const inView = useInView(root);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (inView) setSeen(true); }, [inView]);
  const [part, setPart] = useState<string | null>(null);
  const [day, setDay] = useState<number | null>(null);
  useOutside(part !== null || day !== null, root, () => { setPart(null); setDay(null); });
  // The days left need the clock, so they show after mount; the server renders the date
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), [resetAt]);

  // Labels keep their shade and place when they drop out of a period
  const known = useRef<string[]>([]);
  for (const u of used) if (!known.current.includes(u.label)) known.current.push(u.label);
  const parts = known.current.map((label, i) => {
    const own = used.filter((u) => u.label === label);
    return { label, gone: !own.length, value: own.reduce((n, u) => n + pos(u.value), 0), tint: own[0]?.color ? toneColor(own[0].color) : SHADES[i] ?? "var(--x-faint)" };
  });
  const live = parts.filter((p) => !p.gone);
  const sum = parts.reduce((n, p) => n + p.value, 0), full = pos(total);
  const state = (n: number, max: number): UsageState => (!max ? (n > 0 ? "limit" : "ok") : n >= max ? "limit" : n / max >= warnAt ? "warn" : "ok");
  const status = state(sum, full);
  const roll = useGlide({ sum: [sum], limits: limits.map((l) => pos(l.used)), bars: limits.map((l) => (l.total ? clamp(pos(l.used) / l.total, 0, 1) : 0)), days: daily.map((d) => pos(d.value)), ...Object.fromEntries(parts.map((p) => [`p:${p.label}`, [p.value]])) } as Record<string, number[]>, { ms: 700, from: 0, on: seen });
  // Over the plan the parts share the full bar
  const width = (label: string) => (roll[`p:${label}`][0] / Math.max(full, roll.sum[0], 1)) * 100;

  const hot = live.find((p) => p.label === part);
  const before = hot ? parts.slice(0, parts.findIndex((p) => p.label === hot.label)).reduce((n, p) => n + width(p.label), 0) + width(hot.label) / 2 : 50;
  const peak = Math.max(1, ...roll.days);
  const share = full ? Math.round((sum / full) * 100) : sum ? 100 : 0;
  const reset = resetAt !== undefined ? new Date(resetAt).getTime() : NaN;
  const date = Number.isFinite(reset) ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(reset) : "";
  const left = now === null || !date ? null : Math.ceil((reset - now) / DAY);
  const resets = !date ? "" : left === null ? `Resets ${date}` : left <= 0 ? "Resets today" : left === 1 ? "Resets tomorrow" : `Resets in ${left} days`;
  const message = status === "limit" ? `You've used all your ${unit}` : status === "warn" ? `Only ${num(Math.max(0, full - sum))} ${unit} left` : "";

  const keys = (count: number, at: number, set: (i: number | null) => void) => (e: KeyboardEvent) => {
    if (e.key === "Escape") return set(null);
    if (/Up|Down/.test(e.key)) return;
    const next = moveIndex(e.key, at < 0 && e.key === "ArrowLeft" ? count : at, count);
    if (next !== null) { e.preventDefault(); set(next); }
  };
  const keyboard = (el: Element) => el.matches(":focus-visible");

  return (
    <section ref={root} className={cx("ax ax-card ax-usage-meter", className)} aria-labelledby={`${id}-title`} data-state={status}>
      <Styles id="usage-meter" css={css} />
      <AgentStyles />
      <header>
        <div className="ax-usage-meter__title"><h3 id={`${id}-title`} className="ax-cut" title={title}>{title}</h3>{(plan || resets) && <p className="ax-cut">{plan}{plan && resets && " · "}{resets && <span title={date}>{resets}</span>}</p>}</div>
        {periods.length > 1 && <SegmentedControl size="sm" variant="tray" aria-label="Period" options={periods.map((p) => ({ value: p.id, label: p.label }))} value={current} onChange={(p) => { setPart(null); setDay(null); setCurrent(p); }} />}
      </header>
      <div className="ax-usage-meter__sum" aria-hidden="true"><strong>{num(roll.sum[0])}</strong><span>of {num(full)} {unit}</span><Tag tone={TONE[status]}>{status !== "ok" && <i className="ax-usage-meter__alert" />}<span className="ax-num">{share}%</span></Tag></div>
      <div className="ax-usage-meter__wrap">
        <div className="ax-usage-meter__bar" role="meter" aria-label={`${unit} used`} aria-valuemin={0} aria-valuemax={full} aria-valuenow={Math.min(sum, full)} aria-valuetext={`${num(sum)} of ${num(full)} ${unit}`} tabIndex={0} onPointerLeave={(e) => e.pointerType !== "touch" && setPart(null)}
          onFocus={(e) => { if (!part && keyboard(e.currentTarget)) setPart(live[0]?.label ?? null); }} onBlur={() => setPart(null)} onKeyDown={keys(live.length, live.findIndex((p) => p.label === part), (i) => setPart(i === null ? null : live[i].label))}>
          {parts.map((p) => width(p.label) > 0 && <i key={p.label} data-dim={(hot && hot !== p) || undefined} style={{ width: `${width(p.label)}%`, background: p.tint }} onPointerEnter={() => setPart(p.label)} onPointerDown={() => setPart(p.label)} />)}
        </div>
        <div role="status" className="ax-usage-meter__tip" data-show={!!hot || undefined} style={{ left: `clamp(60px, ${before}%, calc(100% - 60px))` }}>{hot && <><span className="ax-cut">{hot.label}</span><b className="ax-num">{num(hot.value)}</b><em className="ax-num">{sum ? Math.round((hot.value / sum) * 100) : 0}%</em></>}</div>
      </div>
      <ul className="ax-usage-meter__legend">{parts.map((p) => <li key={p.label}><Fold open={!p.gone}><div data-hot={hot === p || undefined} onPointerEnter={() => setPart(p.label)} onPointerDown={() => setPart(p.label)} onPointerLeave={(e) => e.pointerType !== "touch" && setPart(null)}><i style={{ background: p.tint }} /><span className="ax-cut" title={p.label}>{p.label}</span><b className="ax-num" aria-hidden="true">{num(roll[`p:${p.label}`][0])}</b><span className="ax-sr">{num(p.value)} {unit}</span></div></Fold></li>)}</ul>
      {!live.length && <p className="ax-usage-meter__none">Nothing used in this period</p>}
      {daily.length > 0 && <div className="ax-usage-meter__daily">
        <div className="ax-usage-meter__readout"><span>{day !== null && daily[day] ? daily[day].label : "Per day"}</span><b className="ax-num" role="status">{day !== null && daily[day] ? (daily[day].value === null ? "Still to come" : `${num(pos(daily[day].value))} ${unit}`) : ""}</b></div>
        <div className="ax-usage-meter__days" role="group" aria-roledescription="chart" aria-label={`${unit} per day`} tabIndex={0} onPointerLeave={(e) => e.pointerType !== "touch" && setDay(null)} onBlur={() => setDay(null)} onFocus={(e) => { if (day === null && keyboard(e.currentTarget)) setDay(Math.max(0, daily.findLastIndex((d) => d.value !== null))); }} onKeyDown={keys(daily.length, day ?? -1, setDay)}>
          {daily.map((d, i) => <span key={i} data-hot={day === i || undefined} onPointerEnter={() => setDay(i)} onPointerDown={() => setDay(i)}><i data-next={d.value === null || undefined} style={d.value === null ? undefined : { height: `max(2px, ${(roll.days[i] / peak) * 100}%)` }} /></span>)}
        </div>
      </div>}
      {limits.length > 0 && <ul className="ax-usage-meter__limits">{limits.map((l, i) => {
        const open = l.total == null, at = open ? "ok" : state(pos(l.used), pos(l.total)), suffix = l.unit ? ` ${l.unit}` : "", places = l.decimals ?? (Number.isInteger(l.used) ? 0 : 1);
        const words = `${num(pos(l.used), places)} of ${open ? "unlimited" : num(pos(l.total), places)}${suffix}`;
        return <li key={i} data-state={at}>
          <span className="ax-cut" title={l.label}>{l.label}</span>
          <span className="ax-usage-meter__count ax-num" aria-hidden="true"><b>{num(roll.limits[i], places)}</b> of {open ? "∞" : num(pos(l.total), places)}{suffix}</span>
          <div className="ax-usage-meter__thin" data-open={open || undefined} role="meter" aria-label={l.label} aria-valuemin={0} aria-valuemax={pos(l.total) || undefined} aria-valuenow={open ? pos(l.used) : Math.min(pos(l.used), pos(l.total))} aria-valuetext={words + (at === "limit" ? ", limit reached" : at === "warn" ? ", running low" : "")}><i style={{ width: `${roll.bars[i] * 100}%` }} /></div>
        </li>;
      })}</ul>}
      {(onUpgrade || message) && <footer>
        <span key={status} className="ax-usage-meter__note">{message}</span>
        {onUpgrade && <AxButton key={status === "ok" ? "a" : "b"} tone={status === "ok" ? "secondary" : "primary"} className="ax-usage-meter__cta" data-nudge={status !== "ok" || undefined} onClick={() => onUpgrade(status)}>{status === "ok" ? upgradeLabel : topUpLabel}</AxButton>}
      </footer>}
      <Live>{message}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-usage-meter { --state: var(--x-blue); width: 100%; max-width: 460px; padding: 16px; container-type: inline-size; } .ax-usage-meter [data-state="warn"] { --state: var(--x-amber); } .ax-usage-meter [data-state="limit"] { --state: var(--x-red); }
.ax-usage-meter header { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px 12px; } .ax-usage-meter__title { min-width: 0; } .ax-usage-meter h3 { font-size: 13px; font-weight: 600; } .ax-usage-meter__title p { font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-usage-meter__sum { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 6px; margin-top: 14px; color: var(--x-muted); } .ax-usage-meter__sum strong { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; color: var(--x-ink); } .ax-usage-meter__sum > span { white-space: nowrap; } .ax-usage-meter__sum .ax-tag { margin-left: auto; align-self: center; transition: background-color .3s, color .3s; } .ax-usage-meter__alert { width: 6px; height: 6px; border-radius: 50%; background: currentColor; animation: ax-pop .3s var(--x-ease); }
.ax-usage-meter__wrap { position: relative; margin: 8px 0 10px; } .ax-usage-meter__bar { display: flex; gap: 2px; height: 10px; border-radius: 5px; background: color-mix(in srgb, var(--x-blue) 10%, var(--x-surface)); overflow: hidden; } .ax-usage-meter__bar i { flex: none; min-width: 1px; box-shadow: 2px 0 0 var(--x-surface); transition: opacity .16s; } .ax-usage-meter__bar [data-dim] { opacity: .35; }
.ax-usage-meter__tip { position: absolute; z-index: 5; bottom: calc(100% + 7px); display: flex; gap: 8px; max-width: 220px; padding: 3px 9px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; white-space: nowrap; pointer-events: none; opacity: 0; transform: translateX(-50%); transition: opacity .12s, left .2s var(--x-ease); } .ax-usage-meter__tip[data-show] { opacity: 1; } .ax-usage-meter__tip b { font-weight: 600; } .ax-usage-meter__tip em { font-style: normal; color: var(--x-faint); }
.ax-usage-meter__legend { display: grid; grid-template-columns: 1fr 1fr; column-gap: 12px; margin: 0 -6px; } /* A part that left folds away at the end, so it leaves no hole */
.ax-usage-meter__legend li:has(> .ax-fold:not([data-open])) { order: 1; grid-column: 1 / -1; } .ax-usage-meter__legend .ax-fold > div > div { display: flex; align-items: center; gap: 7px; height: 26px; padding: 0 6px; border-radius: var(--x-rs); font-size: 12px; color: var(--x-muted); transition: background-color .12s; } .ax-usage-meter__legend [data-hot] { background: var(--x-subtle); } .ax-usage-meter__legend i { width: 8px; height: 8px; flex: none; border-radius: 2px; box-shadow: inset 0 0 0 .5px var(--x-border2); } .ax-usage-meter__legend b { margin-left: auto; font-weight: 500; color: var(--x-ink); }
.ax-usage-meter__none { font-size: 12px; color: var(--x-faint); }
.ax-usage-meter__daily { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--x-border); } .ax-usage-meter__readout { display: flex; justify-content: space-between; font-size: 12px; color: var(--x-muted); } .ax-usage-meter__readout b { font-weight: 500; color: var(--x-ink); }
.ax-usage-meter__days { display: flex; height: 36px; margin-top: 6px; border-radius: var(--x-rs); } .ax-usage-meter__days span { flex: 1; min-width: 0; display: flex; align-items: flex-end; justify-content: center; } .ax-usage-meter__days i { width: calc(100% - 2px); max-width: 14px; border-radius: 2px 2px 0 0; background: color-mix(in srgb, var(--x-blue) 45%, var(--x-surface)); transition: background-color .12s; } .ax-usage-meter__days i[data-next] { height: 2px; background: var(--x-border2); } .ax-usage-meter__days [data-hot] i { background: var(--x-blue); }
.ax-usage-meter__limits { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 12px 18px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--x-border); font-size: 12px; } .ax-usage-meter__limits li { display: grid; min-width: 0; color: var(--x-muted); } .ax-usage-meter__count { white-space: nowrap; } .ax-usage-meter__count b { font-weight: 500; color: var(--x-ink); }
.ax-usage-meter__thin { height: 4px; margin-top: 5px; border-radius: 2px; overflow: hidden; background: color-mix(in srgb, var(--state) 14%, var(--x-surface)); } .ax-usage-meter__thin i { display: block; height: 100%; border-radius: 2px; background: var(--state); transition: background-color .3s; } .ax-usage-meter__thin[data-open] { background: repeating-linear-gradient(115deg, var(--x-border2) 0 2px, transparent 2px 5px); }
.ax-usage-meter footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 14px; font-size: 12px; } .ax-usage-meter__note { min-width: 0; animation: ax-in .3s var(--x-ease); } .ax-usage-meter__cta { margin-left: auto; overflow: hidden; animation: ax-usage-meter-size .32s var(--x-ease); } .ax-usage-meter__cta[data-nudge] { animation: ax-usage-meter-nudge .5s var(--x-ease); }
@container (max-width: 400px) { .ax-usage-meter header { flex-direction: column; } .ax-usage-meter__limits { grid-template-columns: 1fr; gap: 10px; } .ax-usage-meter__limits li { grid-template-columns: 1fr auto; } .ax-usage-meter__thin { grid-column: 1 / -1; } }
@media (pointer: coarse) { .ax-usage-meter__legend .ax-fold > div > div { height: 36px; } .ax-usage-meter__bar { height: 14px; } }
@keyframes ax-usage-meter-size { from { max-width: 60px; } to { max-width: 240px; } }
@keyframes ax-usage-meter-nudge { 0% { max-width: 60px; } 45% { transform: translateX(-3px); } 75% { transform: translateX(2px); } to { max-width: 240px; } }
`;
