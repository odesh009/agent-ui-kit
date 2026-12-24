"use client";
import { useId, useState } from "react";
import { DatePicker } from "./date-picker";
import { DropdownMenu } from "./dropdown-menu";
import { NumberInput } from "./number-input";
import { Select } from "./select";
import { AxButton, Icon, Live, Styles, cx } from "../lib/core";

export type Repeat = "once" | "monthly" | "quarterly" | "yearly";
export type Billed = "start" | "end";
export type CatalogItem = { name: string; repeat: Repeat; price: number };
export type ScheduleLine = {
  id: string;
  /** discount: price is a percentage · minimum: the least the phase bills */
  kind: "product" | "discount" | "minimum";
  name: string;
  repeat?: Repeat;
  /** At the start or the end of each period */
  billed?: Billed;
  price: number;
};
/** duration in months; null runs until canceled */
export type Schedule = { phase: string; start: string; duration: number | null; lines: ScheduleLine[] };
export type BillingScheduleProps = {
  title?: string;
  phase?: string;
  currency?: string;
  catalog?: CatalogItem[];
  defaultLines?: ScheduleLine[];
  /** yyyy-mm-dd */
  defaultStart?: string;
  /** Months; null runs until canceled */
  defaultDuration?: number | null;
  durations?: (number | null)[];
  onChange?: (schedule: Schedule) => void;
  className?: string;
};

export const defaultCatalog: CatalogItem[] = [{ name: "Onboarding", repeat: "once", price: 2500 }, { name: "Platform license", repeat: "monthly", price: 900 }, { name: "Priority support", repeat: "quarterly", price: 600 }, { name: "Security review", repeat: "yearly", price: 1800 }];
const START_LINES: ScheduleLine[] = [{ id: "setup", kind: "product", name: "Onboarding", repeat: "once", billed: "start", price: 2500 }, { id: "license", kind: "product", name: "Platform license", repeat: "monthly", billed: "start", price: 900 }];
const REPEATS: { value: Repeat; label: string; months: number }[] = [{ value: "once", label: "Once", months: 0 }, { value: "monthly", label: "Monthly", months: 1 }, { value: "quarterly", label: "Quarterly", months: 3 }, { value: "yearly", label: "Yearly", months: 12 }];
const parseDay = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** How often a line bills: at period starts, or only for periods that finish inside the phase */
export const occurrences = (line: ScheduleLine, months: number) => {
  const every = REPEATS.find((r) => r.value === (line.repeat ?? "once"))!.months;
  if (!every) return 1;
  return line.billed === "end" ? Math.floor(months / every) : Math.ceil(months / every);
};
/** Totals over the phase; an open-ended phase is counted for 12 months */
export function scheduleTotals(lines: ScheduleLine[], duration: number | null) {
  const months = duration ?? 12;
  const subtotal = lines.filter((l) => l.kind === "product").reduce((sum, l) => sum + l.price * occurrences(l, months), 0);
  const percent = Math.min(100, lines.filter((l) => l.kind === "discount").reduce((sum, l) => sum + l.price, 0));
  const discount = Math.round(subtotal * percent) / 100;
  const minimum = Math.max(0, ...lines.filter((l) => l.kind === "minimum").map((l) => l.price));
  return { subtotal, discount, minimum, total: Math.max(minimum, subtotal - discount) };
}

export function BillingSchedule({ title = "Create a billing schedule", phase: startPhase = "Build-out phase", currency = "$", catalog = defaultCatalog, defaultLines = START_LINES, defaultStart = "2026-01-01", defaultDuration = 6, durations = [1, 3, 6, 12, 24, null], onChange, className }: BillingScheduleProps) {
  const [schedule, setSchedule] = useState<Schedule>({ phase: startPhase, start: defaultStart, duration: defaultDuration, lines: defaultLines });
  const id = useId();
  const { phase, start, duration, lines } = schedule;
  const update = (change: Partial<Schedule>) => { const next = { ...schedule, ...change }; setSchedule(next); onChange?.(next); };
  const edit = (line: string, change: Partial<ScheduleLine>) => update({ lines: lines.map((l) => (l.id === line ? { ...l, ...change } : l)) });
  const add = (line: Omit<ScheduleLine, "id">) => update({ lines: [...lines, { id: crypto.randomUUID(), ...line }] });
  const totals = scheduleTotals(lines, duration);
  const money = (n: number) => `${currency}${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  const show = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const from = parseDay(start);
  // Clamped to the month's length: six months from Aug 31 ends in February, not March
  const last = duration === null ? null : (() => { const m = new Date(from.getFullYear(), from.getMonth() + duration + 1, 0); return new Date(from.getFullYear(), from.getMonth() + duration, Math.min(from.getDate(), m.getDate()) - 1); })();
  const months = (n: number | null) => (n === null ? "Until canceled" : `${n} month${n === 1 ? "" : "s"}`);
  const has = (kind: ScheduleLine["kind"]) => lines.some((l) => l.kind === kind);

  return (
    <section className={cx("ax ax-card ax-bs", className)} aria-labelledby={id}>
      <Styles id="bs" css={css} />
      <h3 id={id}>{title}</h3>
      <div className="ax-bs__phase"><input aria-label="Phase name" value={phase} onChange={(e) => update({ phase: e.target.value })} /><span className="ax-muted ax-in" key={`${start}${duration}`}>{show(from)} – {last ? show(last) : "until canceled"}</span></div>
      <div className="ax-bs__when"><DatePicker label="Start date" locale="en-US" value={from} onChange={(d) => update({ start: isoDay(d) })} /><Select label="Duration" options={durations.map((n) => ({ value: String(n), label: months(n) }))} value={String(duration)} onChange={(v) => update({ duration: v === "null" ? null : Number(v) })} /></div>
      <table>
        <thead><tr><th>Item</th><th className="ax-bs__rep">Repeats</th><th>Billed</th><th className="ax-bs__price">Price</th><th><span className="ax-sr">Remove</span></th></tr></thead>
        <tbody>{lines.map((l) => (
          <tr key={l.id} className="ax-in">
            <td>{l.kind === "product" ? <span className="ax-bs__name">{l.name}</span> : <span className="ax-bs__name" data-kind={l.kind}>{l.name}</span>}</td>
            <td className="ax-bs__rep">{l.kind === "product" && <Select size="sm" aria-label={`${l.name} repeats`} options={REPEATS} value={l.repeat ?? "once"} onChange={(v) => edit(l.id, { repeat: v as Repeat })} />}</td>
            <td>{l.kind === "product" ? <Select size="sm" aria-label={`${l.name} billed`} options={[{ value: "start", label: "At start" }, { value: "end", label: "At end" }]} value={l.billed ?? "start"} onChange={(v) => edit(l.id, { billed: v as Billed })} /> : <span className="ax-muted">Whole phase</span>}</td>
            <td className="ax-bs__price"><NumberInput size="sm" aria-label={`${l.name} ${l.kind === "discount" ? "percent" : "price"}`} min={0} max={l.kind === "discount" ? 100 : undefined} prefix={l.kind === "discount" ? undefined : currency} unit={l.kind === "discount" ? "%" : undefined} value={l.price} onValueChange={(v) => edit(l.id, { price: v ?? 0 })} /></td>
            <td><AxButton square aria-label={`Remove ${l.name}`} onClick={() => update({ lines: lines.filter((x) => x.id !== l.id) })}><Icon name="trash" size={14} /></AxButton></td>
          </tr>
        ))}{!lines.length && <tr><td colSpan={5} className="ax-bs__none">Nothing billed yet – add a product</td></tr>}</tbody>
      </table>
      <div className="ax-bs__add">
        <DropdownMenu aria-label="Add product" items={catalog.map((c) => ({ label: c.name, description: `${money(c.price)} · ${REPEATS.find((r) => r.value === c.repeat)!.label}`, onSelect: () => add({ kind: "product", billed: "start", ...c }) }))} trigger={({ triggerProps }) => <button type="button" className="ax-btn" data-tone="secondary" {...triggerProps}><Icon name="plus" size={14} /> Add product</button>} />
        {!has("discount") && <AxButton onClick={() => add({ kind: "discount", name: "Discount", price: 10 })}>Add discount</AxButton>}
        {!has("minimum") && <AxButton onClick={() => add({ kind: "minimum", name: "Minimum", price: 5000 })}>Add minimum</AxButton>}
      </div>
      <dl aria-live="polite">
        <div><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div>
        {totals.discount > 0 && <div><dt>Discount</dt><dd>−{money(totals.discount)}</dd></div>}
        {has("minimum") && totals.total > totals.subtotal - totals.discount && <div><dt>Raised to minimum</dt><dd>+{money(totals.total - totals.subtotal + totals.discount)}</dd></div>}
        <div><dt>{duration === null ? "Total, first 12 months" : "Total"}</dt><dd>{money(totals.total)}</dd></div>
      </dl>
      <Live>{`Total ${money(totals.total)}`}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-bs { position: relative; container-type: inline-size; width: 100%; max-width: 560px; padding: 16px; } .ax-bs h3 { font-size: 15px; font-weight: 600; }
.ax-bs__phase { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; margin: 12px 0; padding: 9px 12px; border-radius: calc(var(--x-rl) - 4px); background: var(--x-subtle); } .ax-bs__phase input { flex: 1 1 140px; font-weight: 500; border-radius: 3px; } .ax-bs__phase input:focus-visible { outline: 2px solid var(--x-focus); outline-offset: 3px; } .ax-bs__phase span { font-size: 12px; }
.ax-bs__when { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .ax-bs table { width: 100%; margin-top: 14px; border-collapse: collapse; } .ax-bs th { padding: 0 4px 6px; font-size: 12px; font-weight: 400; text-align: left; color: var(--x-faint); } .ax-bs td { padding: 5px 4px; border-top: 1px solid var(--x-border); } .ax-bs :is(th, td):first-child { padding-left: 0; } .ax-bs td:last-child { width: 28px; padding-right: 0; } .ax-bs__rep { width: 112px; } .ax-bs__price { width: 128px; }
.ax-bs__name { font-weight: 500; overflow-wrap: anywhere; } .ax-bs__name[data-kind="discount"] { color: var(--x-green); } .ax-bs__none { padding: 20px 0; text-align: center; color: var(--x-faint); } .ax-bs__add { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
.ax-bs dl { display: grid; gap: 4px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--x-border); } .ax-bs dl > div { display: flex; justify-content: space-between; color: var(--x-muted); font-variant-numeric: tabular-nums; } .ax-bs dl > div:last-child { color: var(--x-ink); font-weight: 600; }
@container (max-width: 440px) { .ax-bs__when { grid-template-columns: 1fr; } .ax-bs__rep { display: none; } .ax-bs thead { display: none; } .ax-bs tr { display: flex; flex-wrap: wrap; align-items: center; gap: 0 8px; padding: 8px 0; border-top: 1px solid var(--x-border); } .ax-bs td { padding: 3px 0; border-top: 0; } .ax-bs td:first-child { flex: 1 0 100%; } .ax-bs td:last-child { margin-left: auto; } .ax-bs__price { width: 128px; } }
`;
