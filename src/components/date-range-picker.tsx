"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { SegmentedControl } from "./segmented-control";
import { AxButton, Icon, Live, Styles, cx, useControllable, useOutside } from "../lib/core";

export type DateRange = { start: Date; end: Date };
export type CompareMode = "off" | "previous" | "year";
export type RangePreset = { id: string; label: string; range: (today: Date) => DateRange };
export type DateRangePickerProps = {
  value?: DateRange;
  defaultValue?: DateRange;
  /** Called on Apply */
  onChange?: (range: DateRange, compare: DateRange | null, mode: CompareMode) => void;
  presets?: RangePreset[];
  compare?: boolean;
  defaultCompare?: CompareMode;
  weekStartsOn?: 0 | 1;
  min?: Date;
  max?: Date;
  defaultOpen?: boolean;
  today?: Date;
  locale?: string;
  className?: string;
};

/* Calendar days are built from parts and never by adding milliseconds, so clock changes can't shift them */
const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const add = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const month = (d: Date, n = 0) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const shiftMonth = (d: Date, n: number) => { const first = month(d, n); return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate())); };
const same = (a: Date, b: Date) => a.getTime() === b.getTime();
const length = (r: DateRange) => Math.round((Date.UTC(r.end.getFullYear(), r.end.getMonth(), r.end.getDate()) - Date.UTC(r.start.getFullYear(), r.start.getMonth(), r.start.getDate())) / 864e5) + 1;
const order = (a: Date, b: Date): DateRange => (a <= b ? { start: a, end: b } : { start: b, end: a });

export const defaultRangePresets: RangePreset[] = [
  { id: "today", label: "Today", range: (t) => ({ start: t, end: t }) },
  { id: "yesterday", label: "Yesterday", range: (t) => ({ start: add(t, -1), end: add(t, -1) }) },
  { id: "7", label: "Last 7 days", range: (t) => ({ start: add(t, -6), end: t }) },
  { id: "30", label: "Last 30 days", range: (t) => ({ start: add(t, -29), end: t }) },
  { id: "month", label: "This month", range: (t) => ({ start: month(t), end: t }) },
  { id: "last-month", label: "Last month", range: (t) => ({ start: month(t, -1), end: add(month(t), -1) }) },
  { id: "ytd", label: "Year to date", range: (t) => ({ start: new Date(t.getFullYear(), 0, 1), end: t }) },
];
export function compareRange(range: DateRange, mode: CompareMode): DateRange | null {
  if (mode === "off") return null;
  if (mode === "year") return { start: shiftMonth(range.start, -12), end: shiftMonth(range.end, -12) };
  return { start: add(range.start, -length(range)), end: add(range.start, -1) };
}

export function DateRangePicker({ value, defaultValue, onChange, presets = defaultRangePresets, compare = true, defaultCompare = "previous", weekStartsOn = 1, min, max: maxProp, defaultOpen = false, today: todayProp, locale = "en-US", className }: DateRangePickerProps) {
  const today = day(todayProp ?? new Date());
  const max = day(maxProp ?? today);
  const low = min && day(min);
  const [range, setRange] = useControllable<DateRange>(value, defaultValue ?? { start: add(today, -29), end: today });
  const [mode, setMode] = useState<CompareMode>(compare ? defaultCompare : "off");
  const [open, setOpen] = useState(defaultOpen);
  const [draft, setDraft] = useState<DateRange>({ start: day(range.start), end: day(range.end) });
  const [draftMode, setDraftMode] = useState(mode);
  const [anchor, setAnchor] = useState<Date | null>(null);
  const [focus, setFocus] = useState(() => day(range.end));
  const [view, setView] = useState(() => month(range.end));
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const id = useId();
  const allowed = (d: Date) => d <= max && (!low || d >= low);
  const shown = anchor ? order(anchor, focus) : draft;
  const versus = compareRange(shown, compare ? draftMode : "off");
  const format = (r: DateRange) => { const f = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" }); return same(r.start, r.end) ? f.format(r.start) : f.formatRange(r.start, r.end); };

  const show = () => { const next = { start: day(range.start), end: day(range.end) }; setDraft(next); setDraftMode(mode); setAnchor(null); setFocus(next.end); setView(month(next.end)); moveFocus.current = true; setOpen(true); };
  const hide = () => { setOpen(false); trigger.current?.focus(); };
  const apply = () => { setRange(draft); setMode(draftMode); onChange?.(draft, compareRange(draft, compare ? draftMode : "off"), compare ? draftMode : "off"); hide(); };
  useOutside(open, root, () => setOpen(false));
  useEffect(() => { if (open && moveFocus.current) { moveFocus.current = false; root.current?.querySelector<HTMLElement>('[data-day][tabindex="0"]')?.focus(); } }, [focus, open, view]);

  const go = (d: Date) => {
    const next = d > max ? max : low && d < low ? low : d;
    moveFocus.current = true;
    setFocus(next);
    const at = month(next);
    if (at > view || at < month(view, -1)) setView(at);
  };
  const pick = (d: Date) => { if (!allowed(d)) return; setFocus(d); if (anchor) { setDraft(order(anchor, d)); setAnchor(null); } else setAnchor(d); };
  const onDay = (e: KeyboardEvent) => {
    const weekday = (focus.getDay() - weekStartsOn + 7) % 7;
    const to: Record<string, () => Date> = { ArrowLeft: () => add(focus, -1), ArrowRight: () => add(focus, 1), ArrowUp: () => add(focus, -7), ArrowDown: () => add(focus, 7), PageUp: () => shiftMonth(focus, -1), PageDown: () => shiftMonth(focus, 1), Home: () => add(focus, -weekday), End: () => add(focus, 6 - weekday) };
    if (to[e.key]) { e.preventDefault(); go(to[e.key]()); }
  };
  const preset = presets.find((p) => { const r = p.range(today); return !anchor && same(day(r.start), draft.start) && same(day(r.end), draft.end); });
  const monthName = (d: Date) => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(d);
  const months = [month(view, -1), view];
  const tabDay = months.some((m) => same(month(focus), m)) ? focus : view;

  return (
    <div ref={root} className={cx("ax ax-drp", className)} onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); hide(); } }}>
      <Styles id="drp" css={css} />
      <button ref={trigger} type="button" className="ax-btn ax-drp__trigger" data-tone="secondary" aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={() => (open ? hide() : show())}><Icon name="calendar" />{format(range)}{mode !== "off" && <span className="ax-muted ax-drp__vs">vs {mode === "year" ? "previous year" : "previous period"}</span>}<Icon name="chevron" size={14} /></button>
      {open && (
        <div className="ax-pop ax-drp__panel" id={id} role="dialog" aria-label="Choose a date range">
          <div className="ax-drp__presets">{presets.map((p) => <button type="button" key={p.id} aria-pressed={preset === p} onClick={() => { const r = p.range(today); const next = { start: day(r.start), end: day(r.end) }; setDraft(next); setAnchor(null); setFocus(next.end); setView(month(next.end)); }}>{p.label}</button>)}</div>
          <div className="ax-drp__main">
            <div className="ax-drp__months">
              <AxButton square className="ax-drp__prev" aria-label="Previous month" disabled={!!low && month(view, -1) <= low} onClick={() => setView(month(view, -1))}><Icon name="left" /></AxButton>
              <AxButton square className="ax-drp__next" aria-label="Next month" disabled={month(view, 1) > max} onClick={() => setView(month(view, 1))}><Icon name="right" /></AxButton>
              {months.map((m) => {
                const lead = (m.getDay() - weekStartsOn + 7) % 7;
                const count = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
                const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => add(m, i))];
                while (cells.length % 7) cells.push(null);
                return (
                  <div key={+m} className="ax-drp__month">
                    <h4 id={`${id}-${+m}`}>{monthName(m)}</h4>
                    <div role="grid" aria-labelledby={`${id}-${+m}`} onKeyDown={onDay}>
                      <div role="row" className="ax-drp__week">{Array.from({ length: 7 }, (_, i) => { const d = new Date(2024, 0, 7 + weekStartsOn + i); return <span role="columnheader" key={i} aria-label={new Intl.DateTimeFormat(locale, { weekday: "long" }).format(d)}>{new Intl.DateTimeFormat(locale, { weekday: "short" }).format(d).slice(0, 2)}</span>; })}</div>
                      {Array.from({ length: cells.length / 7 }, (_, w) => (
                        <div role="row" className="ax-drp__week" key={w}>{cells.slice(w * 7, w * 7 + 7).map((d, i) => {
                          if (!d) return <span role="gridcell" key={i} />;
                          const inside = d >= shown.start && d <= shown.end;
                          const edge = same(d, shown.start) || same(d, shown.end);
                          const vs = !!versus && d >= versus.start && d <= versus.end;
                          return (
                            <span role="gridcell" key={i} aria-selected={inside} data-in={inside || undefined} data-preview={!!anchor || undefined} data-first={same(d, shown.start) || undefined} data-last={same(d, shown.end) || undefined} data-vs={(vs && !inside) || undefined}>
                              <button type="button" data-day data-edge={edge || undefined} tabIndex={same(d, tabDay) ? 0 : -1} aria-disabled={!allowed(d)} aria-current={same(d, today) ? "date" : undefined} aria-label={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(d)} onClick={() => pick(d)} onPointerEnter={() => anchor && allowed(d) && setFocus(d)}>{d.getDate()}</button>
                            </span>
                          );
                        })}</div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {compare && <div className="ax-drp__compare"><span className="ax-muted">Compare</span><SegmentedControl size="sm" variant="tray" aria-label="Compare" value={draftMode} onChange={setDraftMode} options={[{ value: "off", label: "Off" }, { value: "previous", label: "Previous period" }, { value: "year", label: "Previous year" }]} /></div>}
            <div className="ax-drp__foot"><div><b>{anchor ? "Pick the end date" : format(draft)}</b>{versus && !anchor && <span className="ax-muted">vs {format(versus)}</span>}</div><AxButton onClick={hide}>Cancel</AxButton><AxButton tone="primary" disabled={!!anchor} onClick={apply}>Apply</AxButton></div>
          </div>
        </div>
      )}
      <Live>{open ? `${monthName(months[0])} and ${monthName(months[1])}` : ""}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-drp { position: relative; display: inline-block; max-width: 100%; container-type: normal; } .ax .ax-drp__trigger { height: 32px; max-width: 100%; flex-shrink: 1; } .ax-drp__vs { font-weight: 400; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ax-drp__panel { top: calc(100% + 6px); left: 0; display: flex; width: var(--ui-drpc-panel-width, min(652px, calc(100vw - 32px))); }
.ax-drp__presets { display: flex; flex-direction: column; gap: 1px; width: 140px; flex: none; padding: 8px; border-right: 1px solid var(--x-border); } .ax-drp__presets button { height: 30px; padding: 0 9px; border-radius: var(--x-r); color: var(--x-muted); white-space: nowrap; } .ax-drp__presets button:is(:hover, [aria-pressed="true"]) { background: var(--x-subtle); color: var(--x-ink); }
.ax-drp__main { flex: 1; min-width: 0; } .ax-drp__months { position: relative; display: flex; gap: 20px; padding: 12px 14px; } .ax-drp__month { flex: 1; animation: ax-in .25s ease; } .ax-drp__month h4 { height: 28px; text-align: center; font-weight: 600; font-size: 13px; line-height: 28px; }
.ax .ax-drp__prev { position: absolute; left: 12px; } .ax .ax-drp__next { position: absolute; right: 12px; }
.ax-drp__week { display: grid; grid-template-columns: repeat(7, 1fr); margin-top: 2px; } .ax-drp__week > * { height: 30px; } .ax-drp__week [role="columnheader"] { font-size: 11px; line-height: 30px; text-align: center; color: var(--x-faint); }
.ax-drp__week button { position: relative; width: 100%; height: 30px; text-align: center; border-radius: var(--x-r); font-size: 12px; font-variant-numeric: tabular-nums; } .ax-drp__week button:hover { box-shadow: inset 0 0 0 1px var(--x-border2); } .ax-drp__week button[aria-disabled="true"] { opacity: .3; cursor: default; box-shadow: none; }
.ax-drp__week [data-in] { background: var(--x-subtle); } .ax-drp__week [data-in][data-preview] { background: color-mix(in srgb, var(--x-subtle) 60%, transparent); } .ax-drp__week [data-vs] { background: color-mix(in srgb, var(--x-blue) 10%, transparent); } .ax-drp__week [data-first] { border-radius: var(--x-r) 0 0 var(--x-r); } .ax-drp__week [data-last] { border-radius: 0 var(--x-r) var(--x-r) 0; } .ax-drp__week [data-first][data-last] { border-radius: var(--x-r); }
.ax-drp__week button[data-edge] { background: var(--x-primary); color: var(--x-on-primary); font-weight: 500; } .ax-drp__week [aria-current]::after { content: ""; position: absolute; bottom: 3px; left: calc(50% - 1.5px); width: 3px; height: 3px; border-radius: 50%; background: var(--x-blue); }
.ax-drp__compare { display: flex; align-items: center; gap: 10px; padding: 0 14px 10px; flex-wrap: wrap; } .ax-drp__foot { display: flex; align-items: center; gap: 6px; padding: 10px 14px; border-top: 1px solid var(--x-border); } .ax-drp__foot > div { flex: 1; display: grid; line-height: 17px; } .ax-drp__foot b { font-weight: 500; } .ax-drp__foot span { font-size: 12px; }
@media (max-width: 660px) { .ax-drp__panel { flex-direction: column; } .ax-drp__presets { width: auto; flex-direction: row; overflow-x: auto; border-right: 0; border-bottom: 1px solid var(--x-border); } .ax-drp__month:nth-of-type(1) { display: none; } .ax-drp__vs { display: none; } .ax-drp__foot { flex-wrap: wrap; } .ax-drp__foot > div { flex-basis: 100%; } }
@media (pointer: coarse) { .ax-drp__week > *, .ax-drp__week button { height: 40px; } }
`;
