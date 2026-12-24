"use client";
import { Fragment, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Icon, Styles, cx, useControllable } from "../lib/core";
import { clamp, toneColor } from "../lib/agent";
import { Avatar, AvatarGroup } from "./avatar";
import { SegmentedControl } from "./segmented-control";

export type CalendarTone = "blue" | "orange" | "teal" | "red" | "violet" | "gray";
export type CalendarView = "day" | "week" | "month" | "year";
export type CalendarEvent = {
  id: string;
  title: string;
  /** YYYY-MM-DDTHH:mm */
  start: string;
  end: string;
  /** Blue when left out */
  tone?: CalendarTone;
  /** Who is in it */
  people?: { name: string; avatar?: string }[];
  /** The join link at the bottom of the card */
  link?: { label?: string; href: string; icon?: ReactNode };
};
export type CalendarProps = {
  events: CalendarEvent[];
  /** The day shown, YYYY-MM-DD – today when left out */
  date?: string;
  onDateChange?: (date: string) => void;
  /** The view shown – the week when left out */
  view?: CalendarView;
  onViewChange?: (view: CalendarView) => void;
  /** The whole week or Monday to Friday */
  days?: 5 | 7;
  /** The hours on the grid; meetings outside are cut to them */
  startHour?: number;
  endHour?: number;
  /** Where the line for now is, YYYY-MM-DD or with THH:mm – the real now when left out */
  today?: string;
  /** A click on a meeting's title */
  onEventClick?: (event: CalendarEvent) => void;
  /** The bar with the range, the views and ‹ Today ›; without it ‹ › sit in the corner of the grid */
  bar?: boolean;
  className?: string;
};

/* Days are YYYY-MM-DD texts and counted in UTC, so no time zone moves a meeting */
const DAY = 1440, HOUR = 52;
const pad = (n: number) => String(n).padStart(2, "0");
const minutes = (text: string) => { const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(text ?? ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)) / 60_000 : NaN; };
const iso = (min: number) => new Date(min * 60_000).toISOString().slice(0, 10);
const add = (day: string, n: number) => iso(minutes(day) + n * DAY);
const addMonths = (day: string, n: number) => { const [y, m, d] = day.split("-").map(Number); const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10); };
const weekday = (day: string) => (new Date(minutes(day) * 60_000).getUTCDay() + 6) % 7;
const monday = (day: string) => add(day, -weekday(day));
const say = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(minutes(day) * 60_000);
const clock = (min: number) => { const h = Math.floor(min / 60) % 24, m = Math.round(min % 60); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`; };
const span = (e: { from: number; to: number }) => { const [a, b] = [clock(e.from), clock(e.to)].map((t) => t.replace(":00", "")); return `${a.slice(-2) === b.slice(-2) && e.to - e.from < 720 ? a.slice(0, -3) : a} – ${b}`; };
const meetings = (n: number) => `${n || "no"} meeting${n === 1 ? "" : "s"}`;

const subscribe = (notify: () => void) => { const timer = setInterval(notify, 20_000); return () => clearInterval(timer); };
const localNow = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

type Item = CalendarEvent & { from: number; to: number };
/** Side by side for two at once; three or more fan out, each a step further in */
function arrange(items: Item[]) {
  const out: { item: Item; left: number; width: number }[] = [];
  let group: { item: Item; lane: number }[] = [], ends: number[] = [];
  const flush = () => { const n = ends.length, step = n > 2 ? Math.min(16, 60 / (n - 1)) : 100 / n; for (const g of group) out.push({ item: g.item, left: g.lane * step, width: n > 2 ? 100 - (n - 1) * step : step }); group = []; ends = []; };
  for (const item of items) {
    if (group.length && item.from >= Math.max(...ends)) flush();
    const free = ends.findIndex((e) => e <= item.from), lane = free < 0 ? ends.length : free;
    ends[lane] = item.to;
    group.push({ item, lane });
  }
  if (group.length) flush();
  return out;
}

export function Calendar({ events, date, onDateChange, view, onViewChange, days = 7, startHour = 8, endHour = 18, today, onEventClick, bar = true, className }: CalendarProps) {
  const root = useRef<HTMLDivElement>(null);
  const clockNow = useSyncExternalStore(subscribe, localNow, () => "");
  const now = !today ? clockNow : today.includes("T") ? today : clockNow && `${today}${clockNow.slice(10)}`;
  // The server doesn't know the day, so it starts at the first meeting
  const todayIso = (today || clockNow || events[0]?.start || "2026-01-01").slice(0, 10);
  const [picked, setPicked] = useControllable(date, "", onDateChange);
  const [mode, setMode] = useControllable<CalendarView>(view, "week", onViewChange);
  const [dir, setDir] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const day = Number.isNaN(minutes(picked)) ? todayIso : picked.slice(0, 10);

  const seen = new Set<string>();
  const items = events.flatMap((e): Item[] => {
    const from = minutes(e.start), end = minutes(e.end);
    if (Number.isNaN(from) || seen.has(e.id)) return [];
    seen.add(e.id);
    return [{ ...e, from, to: end > from ? end : from + 30 }];
  }).sort((a, b) => a.from - b.from || b.to - a.to);
  const on = (d: string) => { const at = minutes(d); return items.filter((e) => e.from < at + DAY && e.to > at); };

  const go = (next: string) => { if (next === day) return; setDir(next > day ? 1 : -1); setPicked(next); };
  const step = (n: 1 | -1) => go(mode === "day" ? add(day, n) : mode === "week" ? add(day, n * 7) : addMonths(day, mode === "month" ? n : n * 12));
  const show = (next: CalendarView, d = day) => { setDir(0); if (d !== day) setPicked(d); if (next !== mode) setMode(next); };
  const unit = mode === "day" ? "day" : mode;

  const from = Number.isFinite(startHour) ? clamp(Math.floor(startHour), 0, 23) : 8, to = clamp(Math.ceil(Number.isFinite(endHour) ? endHour : 18), from + 1, 24);
  const columns = mode === "day" ? [day] : Array.from({ length: days === 5 ? 5 : 7 }, (_, i) => add(monday(day), i));
  const range = mode === "day" ? say(day, { weekday: "long", month: "long", day: "numeric" }) : mode === "year" ? day.slice(0, 4) : mode === "month" ? say(day, { month: "long", year: "numeric" })
    : `${say(columns[0], { month: "short", day: "numeric" })} – ${say(columns[columns.length - 1], columns[0].slice(0, 7) === columns[columns.length - 1].slice(0, 7) ? { day: "numeric" } : { month: "short", day: "numeric" })}, ${columns[0].slice(0, 4)}`;

  const arrows = <><AxButton square aria-label={`Previous ${unit}`} onClick={() => step(-1)}><Icon name="left" /></AxButton>{bar && <AxButton disabled={day === todayIso} onClick={() => go(todayIso)}>Today</AxButton>}<AxButton square aria-label={`Next ${unit}`} onClick={() => step(1)}><Icon name="right" /></AxButton></>;
  // Arrows move by day and week in the month and year views, with one Tab stop
  const gridKeys = (e: KeyboardEvent) => {
    const at = (e.target as HTMLElement).dataset.day, by = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    const next = at && by && root.current?.querySelector<HTMLElement>(`[data-day="${add(at, by)}"]:not([data-out])`);
    if (next) { e.preventDefault(); next.focus(); }
  };

  const card = (e: Item, d: string, left: number, width: number, order: number) => {
    const base = minutes(d), top = clamp(e.from - base, from * 60, to * 60 - 25) - from * 60, bottom = clamp(e.to - base, from * 60 + 25, to * 60) - from * 60;
    const height = Math.max(22, ((bottom - top) / 60) * HOUR - 2), inner = mode === "day", title = <bdi>{e.title}</bdi>;
    const href = e.link && /^(https?:|mailto:|\/|#)/i.test(e.link.href) ? e.link.href : undefined;
    return (
      <article key={e.id} className="ax-calendar__event" data-size={height < 34 ? "s" : height < 72 ? "m" : "l"} data-picked={(inner && chosen === e.id) || undefined} style={{ top: (top / 60) * HOUR + 1, height, left: `${left}%`, width: `calc(${width}% - 3px)`, "--tone": toneColor(e.tone === "violet" ? "purple" : e.tone ?? "blue"), animationDelay: `${Math.min(order, 12) * 30}ms` } as CSSProperties}>
        {inner || onEventClick ? <button type="button" className="ax-calendar__title" aria-pressed={inner ? chosen === e.id : undefined} onClick={() => { if (inner) setChosen(e.id); onEventClick?.(e); }}>{title}</button> : <span className="ax-calendar__title">{title}</span>}
        <span className="ax-calendar__time ax-num ax-cut">{span(e)}</span>
        {!!(e.people?.length || href) && <span className="ax-calendar__foot">
          {!!e.people?.length && <AvatarGroup max={inner ? 4 : 2} size={20}>{e.people.map((p, i) => <Avatar key={i} name={p.name} src={p.avatar} />)}</AvatarGroup>}
          {href && <a href={href} target="_blank" rel="noreferrer" aria-label={`${e.link!.label ?? "Join"}: ${e.title}`}>{e.link!.icon}<span className="ax-calendar__long ax-cut">{e.link!.label ?? "Join"}</span><span className="ax-calendar__short">Join</span></a>}
        </span>}
      </article>
    );
  };

  const nowMin = now ? minutes(now) : NaN;
  const time = () => (
    <div className="ax-calendar__scroll" tabIndex={-1}>
      <div className="ax-calendar__grid" style={{ "--n": columns.length, "--h": `${(to - from) * HOUR}px` } as CSSProperties}>
        <div className="ax-calendar__corner">{!bar && arrows}</div>
        {columns.map((d) => <div key={d} className="ax-calendar__head" data-today={d === todayIso || undefined}>{mode === "week" ? <button type="button" onClick={() => show("day", d)} aria-label={`${say(d, { weekday: "long", month: "long", day: "numeric" })}, ${meetings(on(d).length)}`}>{say(d, { weekday: "short" })} <b>{+d.slice(8)}</b></button> : <span>{say(d, { weekday: "long" })} <b>{+d.slice(8)}</b></span>}</div>)}
        <div className="ax-calendar__hours" aria-hidden="true">{Array.from({ length: to - from }, (_, i) => <span key={i} style={{ top: i * HOUR }}>{i > 0 && `${(from + i) % 12 || 12} ${from + i < 12 ? "AM" : "PM"}`}</span>)}</div>
        {columns.map((d) => { const past = nowMin - minutes(d) - from * 60; return (
          <section key={d} className="ax-calendar__col" aria-label={say(d, { weekday: "long", month: "long", day: "numeric" })}>
            {arrange(on(d)).map((a, i) => card(a.item, d, a.left, a.width, i))}
            {past >= 0 && past <= (to - from) * 60 && d === todayIso && <i className="ax-calendar__now" style={{ top: (past / 60) * HOUR }} aria-hidden="true" />}
          </section>
        ); })}
      </div>
    </div>
  );

  const today0 = on(day), detail = today0.find((e) => e.id === chosen) ?? today0.find((e) => e.to > nowMin) ?? today0[0];
  const side = () => (
    <aside className="ax-calendar__side" aria-label="Meeting" aria-live="polite">
      {!detail ? <p className="ax-calendar__none">No meetings on this day</p> : <Fragment key={detail.id}>
        <i style={{ background: toneColor(detail.tone === "violet" ? "purple" : detail.tone ?? "blue") }} aria-hidden="true" /><h3><bdi>{detail.title}</bdi></h3>
        <p className="ax-num">{span(detail)}</p>
        {detail.link && /^(https?:|mailto:|\/|#)/i.test(detail.link.href) && <a className="ax-btn" data-tone="primary" href={detail.link.href} target="_blank" rel="noreferrer">{detail.link.icon}{detail.link.label ?? "Join"}</a>}
        {!!detail.people?.length && <><h4>{detail.people.length} {detail.people.length === 1 ? "person" : "people"}</h4><ul>{detail.people.map((p, i) => <li key={i}><Avatar name={p.name} src={p.avatar} size={24} aria-hidden="true" /><bdi className="ax-cut">{p.name}</bdi></li>)}</ul></>}
      </Fragment>}
    </aside>
  );

  const first = `${day.slice(0, 7)}-01`;
  const month = () => (
    <div className="ax-calendar__month" onKeyDown={gridKeys}>
      {Array.from({ length: 7 }, (_, i) => <span key={i} className="ax-calendar__wd" aria-hidden="true">{say(add(monday(day), i), { weekday: "short" })}</span>)}
      {Array.from({ length: 42 }, (_, i) => add(monday(first), i)).slice(0, addMonths(first, 1) > add(monday(first), 35) ? 42 : 35).map((d) => { const list = on(d), out = d.slice(0, 7) !== day.slice(0, 7); return (
        <button key={d} type="button" data-day={d} data-out={out || undefined} data-today={d === todayIso || undefined} tabIndex={d === day ? 0 : -1} onClick={() => show("day", d)} aria-label={`${say(d, { month: "long", day: "numeric", year: "numeric" })}, ${meetings(list.length)}`}>
          <b className="ax-num">{+d.slice(8)}</b>
          {list.slice(0, 3).map((e) => <span key={e.id} className="ax-calendar__line" style={{ "--tone": toneColor(e.tone === "violet" ? "purple" : e.tone ?? "blue") } as CSSProperties}><i /><em className="ax-num">{clock(e.from).replace(":00", "").toLowerCase().replace(" ", "")}</em><bdi className="ax-cut">{e.title}</bdi></span>)}
          {list.length > 3 && <span className="ax-calendar__more">+{list.length - 3}<span> more</span></span>}
        </button>
      ); })}
    </div>
  );
  const year = () => (
    <div className="ax-calendar__year" onKeyDown={gridKeys}>{Array.from({ length: 12 }, (_, m) => { const start = `${day.slice(0, 4)}-${pad(m + 1)}-01`, count = (minutes(addMonths(start, 1)) - minutes(start)) / DAY; const list = Array.from({ length: count }, (_, i) => add(start, i)); return (
      <section key={m}><button type="button" className="ax-calendar__name" onClick={() => show("month", start)} aria-label={`${say(start, { month: "long", year: "numeric" })}, ${meetings(items.filter((e) => iso(e.from).slice(0, 7) === start.slice(0, 7)).length)}`}>{say(start, { month: "long" })}</button>
        <div>{list.map((d, i) => { const n = on(d).length; return <button key={d} type="button" data-day={d} data-busy={Math.min(n, 3) || undefined} data-today={d === todayIso || undefined} tabIndex={d === day ? 0 : -1} style={i ? undefined : { gridColumnStart: weekday(d) + 1 }} onClick={() => show("day", d)} aria-label={`${say(d, { month: "long", day: "numeric" })}, ${meetings(n)}`}>{i + 1}</button>; })}</div></section>
    ); })}</div>
  );

  return (
    <div ref={root} className={cx("ax ax-card ax-calendar", className)}>
      <Styles id="calendar" css={css} />
      {bar && <div className="ax-calendar__bar">
        <h2 className="ax-num" aria-live="polite">{range}</h2>
        <SegmentedControl size="sm" variant="tray" aria-label="View" options={(["day", "week", "month", "year"] as const).map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} value={mode} onChange={(v) => show(v)} />
        <div className="ax-calendar__steps">{arrows}</div>
      </div>}
      {!bar && (mode === "month" || mode === "year") && <div className="ax-calendar__steps">{arrows}<span>{range}</span></div>}
      <div key={`${mode}${mode === "day" ? day : mode === "week" ? columns[0] : mode === "month" ? first : first.slice(0, 4)}`} className="ax-calendar__view" data-view={mode} data-slide={dir !== 0 || undefined} style={{ "--dir": dir } as CSSProperties}>
        {mode === "month" ? month() : mode === "year" ? year() : time()}
        {mode === "day" && side()}
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-calendar { --now: var(--aui-pink, #e0559b); width: 100%; container-type: inline-size; overflow: hidden; }
.ax-calendar__bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 12px 10px 16px; border-bottom: 1px solid var(--x-border); } .ax-calendar h2 { font-size: 14px; font-weight: 600; margin-right: auto; } .ax-calendar__steps { display: flex; align-items: center; gap: 2px; } .ax-calendar > .ax-calendar__steps { padding: 8px 12px 0; } .ax-calendar > .ax-calendar__steps span { margin-left: 8px; font-weight: 600; }
.ax-calendar__view { animation: ax-calendar-fade .24s var(--x-ease); } .ax-calendar__view[data-slide] { animation: ax-calendar-slide .32s var(--x-ease); } .ax-calendar__view[data-view="day"] { display: grid; grid-template-columns: minmax(0, 1fr) 220px; }
.ax-calendar__scroll { max-height: 560px; overflow: auto; scrollbar-width: thin; overscroll-behavior: contain; outline: none; } .ax-calendar__grid { position: relative; display: grid; grid-template-columns: 58px repeat(var(--n), minmax(108px, 1fr)); min-width: 100%; width: max-content; } .ax-calendar__view[data-view="day"] .ax-calendar__grid { width: auto; }
.ax-calendar__head, .ax-calendar__corner { position: sticky; top: 0; z-index: 12; display: flex; align-items: center; height: 36px; background: var(--x-surface); border-bottom: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); } .ax-calendar__corner { left: 0; z-index: 14; justify-content: center; } .ax-calendar__corner .ax-btn[data-square] { width: 24px; height: 24px; }
.ax-calendar__head :is(button, span) { padding: 2px 7px; border-radius: var(--x-rs); } .ax-calendar__head button:hover { background: var(--x-subtle); } .ax-calendar b { font-weight: 600; color: var(--x-ink); } .ax-calendar__head[data-today] b, .ax-calendar__month [data-today] > b { color: var(--now); }
.ax-calendar__hours { position: sticky; left: 0; z-index: 11; height: var(--h); background: var(--x-surface); font-size: 11px; color: var(--x-faint); } .ax-calendar__hours span { position: absolute; right: 8px; line-height: 14px; transform: translateY(-7px); white-space: nowrap; }
.ax-calendar__col { position: relative; height: var(--h); border-left: 1px solid var(--x-border); background: repeating-linear-gradient(transparent 0 ${HOUR - 1}px, var(--x-border) ${HOUR - 1}px ${HOUR}px); }
.ax-calendar__event { position: absolute; z-index: 1; display: flex; flex-direction: column; overflow: hidden; margin-left: 2px; padding: 4px 7px 5px 9px; border-radius: var(--x-r); background: color-mix(in srgb, var(--tone) 13%, var(--x-surface)); box-shadow: inset 2.500px 0 0 var(--tone), 0 0 0 1px var(--x-surface); font-size: 12px; line-height: 16px; animation: ax-calendar-fade .34s var(--x-ease) backwards; } .ax-calendar__event:is(:hover, :focus-within) { z-index: 10; } .ax-calendar__event[data-picked] { background: color-mix(in srgb, var(--tone) 24%, var(--x-surface)); }
.ax-calendar__title { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; flex: none; font-weight: 500; color: color-mix(in srgb, var(--tone) 45%, var(--x-ink)); overflow-wrap: anywhere; } button.ax-calendar__title::after { content: ""; position: absolute; inset: 0; } button.ax-calendar__title:focus-visible { outline: none; } button.ax-calendar__title:focus-visible::after { border-radius: var(--x-r); box-shadow: inset 0 0 0 2px var(--x-focus); }
.ax-calendar__time { flex: none; font-size: 11px; line-height: 15px; color: var(--x-muted); } .ax-calendar__foot { position: relative; z-index: 1; display: flex; flex-flow: wrap; flex: none; height: 24px; padding: 2px 0 2px 1px; overflow: hidden; align-items: center; align-content: flex-start; justify-content: space-between; gap: 2px; margin-top: auto; pointer-events: none; } .ax-calendar__foot a { flex: none; pointer-events: auto; display: flex; align-items: center; gap: 4px; min-width: 0; padding: 1px 5px; border-radius: 10px; font-size: 11px; font-weight: 500; background: var(--x-surface); box-shadow: var(--x-shadow); } .ax-calendar__foot a:hover { background: var(--x-subtle); } .ax-calendar__foot svg { width: 12px; height: 12px; flex: none; } .ax-calendar__view[data-view="week"] .ax-calendar__long, .ax-calendar__view[data-view="day"] .ax-calendar__short { display: none; }
.ax-calendar__event:is([data-size="s"], [data-size="m"]) .ax-calendar__foot { display: none; } .ax-calendar__event[data-size="s"] { flex-direction: row; gap: 6px; padding-block: 3px; } .ax-calendar__event[data-size="s"] .ax-calendar__title { display: block; flex: none; max-width: 100%; white-space: nowrap; text-overflow: ellipsis; } .ax-calendar__event[data-size="s"] .ax-calendar__time { flex: 0 1 auto; } .ax-calendar__event[data-size="m"] .ax-calendar__title { -webkit-line-clamp: 1; }
.ax-calendar__now { position: absolute; left: 0; right: 0; z-index: 9; margin-top: -1px; border-top: 1.500px solid var(--now); pointer-events: none; } .ax-calendar__now::before { content: ""; position: absolute; left: -4px; top: -4.500px; width: 7px; height: 7px; border-radius: 50%; background: var(--now); }
.ax-calendar__side { position: relative; padding: 16px; border-left: 1px solid var(--x-border); } .ax-calendar__side > i { display: block; width: 22px; height: 4px; margin-bottom: 10px; border-radius: 2px; } .ax-calendar__side h3 { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; } .ax-calendar__side p { font-size: 12px; color: var(--x-muted); } .ax-calendar__side a.ax-btn { width: 100%; margin-top: 12px; } .ax-calendar__side a svg { width: 14px; height: 14px; } .ax-calendar__side h4 { margin: 16px 0 4px; font-size: 12px; font-weight: 400; color: var(--x-faint); } .ax-calendar__side li { display: flex; align-items: center; gap: 8px; height: 32px; min-width: 0; }
.ax-calendar__month { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); } .ax-calendar__wd { padding: 6px 8px; font-size: 12px; color: var(--x-faint); } .ax-calendar__month > button { display: flex; flex-direction: column; gap: 1px; min-height: 92px; padding: 5px 7px 7px; border-top: 1px solid var(--x-border); text-align: left; font-size: 12px; line-height: 18px; transition: background-color .12s; } .ax-calendar__month > button:not(:nth-child(7n + 1)) { border-left: 1px solid var(--x-border); } .ax-calendar__month > button:hover { background: var(--x-subtle); } .ax-calendar__month > button:focus-visible { outline-offset: -2px; } .ax-calendar__month [data-out] { opacity: .45; }
.ax-calendar__line { display: flex; align-items: center; gap: 5px; width: 100%; min-width: 0; } .ax-calendar__line i { width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--tone); } .ax-calendar__line em { order: 1; margin-left: auto; font-style: normal; font-size: 11px; color: var(--x-faint); } .ax-calendar__more { font-size: 11px; color: var(--x-muted); }
.ax-calendar__year { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 20px 24px; padding: 16px; } .ax-calendar__name { margin-bottom: 5px; padding: 0 4px; border-radius: 4px; font-size: 12px; font-weight: 600; } .ax-calendar__name:hover { background: var(--x-subtle); } .ax-calendar__year div { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 1px; } .ax-calendar__year div button { height: 20px; border-radius: 4px; font-size: 10px; line-height: 20px; text-align: center; font-variant-numeric: tabular-nums; color: var(--x-muted); } .ax-calendar__year div button:hover { box-shadow: inset 0 0 0 1px var(--x-border2); } .ax-calendar__year [data-busy="1"] { background: color-mix(in srgb, var(--x-blue) 12%, transparent); color: var(--x-ink); } .ax-calendar__year [data-busy="2"] { background: color-mix(in srgb, var(--x-blue) 24%, transparent); color: var(--x-ink); } .ax-calendar__year [data-busy="3"] { background: color-mix(in srgb, var(--x-blue) 38%, transparent); color: var(--x-ink); } .ax-calendar__year [data-today] { box-shadow: inset 0 0 0 1.500px var(--now) !important; }
.ax-calendar__none { padding: 24px 0; text-align: center; }
@container (max-width: 640px) { .ax-calendar__year { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; } .ax-calendar__line em { display: none; } .ax-calendar__view[data-view="day"] { grid-template-columns: minmax(0, 1fr); } .ax-calendar__side { border-left: 0; border-top: 1px solid var(--x-border); } }
@container (max-width: 460px) { .ax-calendar h2 { flex-basis: 100%; } .ax-calendar__steps { margin-left: auto; } .ax-calendar > .ax-calendar__steps { margin-left: 0; } .ax-calendar__wd { padding: 6px 0; text-align: center; } .ax-calendar__month > button { flex-flow: row wrap; align-content: flex-start; justify-content: center; gap: 3px; min-height: 48px; padding: 4px 2px; } .ax-calendar__month > button > b { flex-basis: 100%; text-align: center; } .ax-calendar__line { width: auto; } .ax-calendar__line bdi, .ax-calendar__more > span { display: none; } .ax-calendar__more { line-height: 8px; font-size: 10px; } }
@keyframes ax-calendar-fade { from { opacity: 0; } }
@keyframes ax-calendar-slide { from { opacity: 0; transform: translateX(calc(var(--dir) * 28px)); } }
`;
