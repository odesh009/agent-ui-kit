"use client";
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Checkbox } from "../components/checkbox";
import { SegmentedControl } from "../components/segmented-control";
import { AgentStyles, Tag, clamp } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx } from "../lib/core";

export type InvoiceLine = {
  id: string;
  name: string;
  qty: number;
  /** Per unit; negative is a discount */
  rate: number;
  /** 0.2 is 20% */
  tax: number;
  /** Lines of a group are listed under its heading */
  group?: string;
};
export type InvoiceParty = { name: string; lines: string[] };
export type InvoiceCreditProps = {
  /** From on both documents */
  seller?: InvoiceParty;
  /** To on both documents */
  buyer?: InvoiceParty;
  invoiceNo?: string;
  creditNo?: string;
  /** Dates as they should read; an empty one leaves its line out */
  invoiceDate?: string;
  dueDate?: string;
  period?: string;
  lines: InvoiceLine[];
  /** A symbol ("$") or an ISO code ("EUR") */
  currency?: string;
  /** The credited amount per line, before tax, and the total with tax */
  onIssue?: (credits: Record<string, number>, total: number) => void;
  className?: string;
};
type Row = InvoiceLine & { key: string; amount: number; taxRate: number };
type Sheet = "invoice" | "credit";
const num = (n: number) => (typeof n === "number" && Number.isFinite(n) ? n : 0);

function moneyIn(currency: string) {
  let intl: Intl.NumberFormat | undefined;
  if (/^[A-Z]{3}$/.test(currency)) try { intl = new Intl.NumberFormat("en-US", { style: "currency", currency }); } catch { /* not a known code: shown in front like a symbol */ }
  const digits = intl?.resolvedOptions().maximumFractionDigits ?? 2;
  const round = (n: number) => { const f = 10 ** digits; return Math.round((n + Math.sign(n) * 1e-9) * f) / f || 0; };
  const plain = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const fine = new Intl.NumberFormat("en-US", { ...(intl ? { style: "currency", currency } : {}), minimumFractionDigits: digits, maximumFractionDigits: 6 });
  /** Unit prices keep fractions of a cent; what isn't a number shows as it is */
  const rate = (n: number) => (Number.isFinite(n) ? (n < 0 ? "−" : "") + (intl ? "" : currency) + fine.format(Math.abs(n)) : String(n ?? "–"));
  return { round, rate, write: (n: number) => { const v = round(n); return (v < 0 ? "−" : "") + (intl ? intl.format(Math.abs(v)) : currency + plain.format(Math.abs(v))); }, plain: (n: number) => round(n).toFixed(digits), code: intl ? ` ${currency}` : "" };
}

export function InvoiceCredit({ seller, buyer, invoiceNo, creditNo, invoiceDate, dueDate, period, lines = [], currency = "$", onIssue, className }: InvoiceCreditProps) {
  const [sheet, setSheet] = useState<Sheet>("invoice");
  const [credits, setCredits] = useState<Record<string, number>>({});
  const [issued, setIssued] = useState(false);
  const root = useRef<HTMLElement>(null);
  const focus = useRef<string | null>(null);
  const uid = useId();
  const money = moneyIn(currency);
  useEffect(() => {
    if (focus.current) root.current?.querySelector<HTMLElement>(focus.current)?.focus();
    focus.current = null;
  }, [sheet, issued]);

  const rows: Row[] = lines.map((l, i) => ({ ...l, key: `${i}:${l.id}`, amount: money.round(num(l.qty) * num(l.rate)), taxRate: num(l.tax) }));
  const groups: { name?: string; rows: Row[] }[] = [];
  for (const row of rows) { const g = groups.find((x) => x.name === row.group); if (g) g.rows.push(row); else groups.push({ name: row.group, rows: [row] }); }
  const total = (amount: (r: Row) => number) => {
    const net = money.round(rows.reduce((s, r) => s + amount(r), 0)), tax = money.round(rows.reduce((s, r) => s + amount(r) * r.taxRate, 0));
    return { net, tax, sum: money.round(net + tax) };
  };
  const within = (row: Row, n: number) => money.round(clamp(n, Math.min(0, row.amount), Math.max(0, row.amount)));
  const creditOf = (row: Row) => (row.key in credits ? within(row, credits[row.key]) : 0);
  const bill = total((r) => r.amount), credit = total(creditOf);
  const chosen = rows.filter((r) => r.key in credits).length;
  const go = (to: Sheet) => { focus.current = '[role="tab"][aria-selected="true"]'; setSheet(to); };
  const issue = () => {
    const out: Record<string, number> = {};
    for (const r of rows) if (r.key in credits) out[r.id] = money.round((out[r.id] ?? 0) + creditOf(r));
    focus.current = "[data-edit]"; setIssued(true); onIssue?.(out, credit.sum);
  };
  const table = (credited: boolean): ReactNode => groups.map((g, i) => (
    <Fragment key={i}>
      {g.name && <tr className="ax-invoice-credit__group"><th colSpan={credited ? 3 : 5} scope="colgroup">{g.name}</th></tr>}
      {g.rows.map((r) => credited ? (
        <tr key={r.key} data-off={!(r.key in credits) || undefined}>
          <td><Checkbox label={r.name} checked={r.key in credits} disabled={issued || !r.amount} onChange={(e) => { const next = { ...credits }; if (e.target.checked) next[r.key] = r.amount; else delete next[r.key]; setCredits(next); }} /></td>
          <td className="ax-invoice-credit__wide ax-num">{money.write(r.amount)}</td>
          <td><Amount row={r} value={r.key in credits ? creditOf(r) : null} money={money} locked={issued} onCommit={(n) => setCredits({ ...credits, [r.key]: within(r, n) })} /></td>
        </tr>
      ) : (
        <tr key={r.key}>
          <td>{r.name}</td><td className="ax-num">{num(r.qty).toLocaleString("en-US")}</td>
          <td className="ax-invoice-credit__wide ax-num">{money.rate(r.rate)}</td>
          <td className="ax-invoice-credit__wide ax-num">{+(r.taxRate * 100).toFixed(2)}%</td><td className="ax-num">{money.write(r.amount)}</td>
        </tr>
      ))}
    </Fragment>
  ));
  const sums = (t: { net: number; tax: number; sum: number }, label: string, extra?: ReactNode) => (
    <dl className="ax-invoice-credit__sums ax-num"><dt>Subtotal</dt><dd>{money.write(t.net)}</dd><dt>Tax</dt><dd>{money.write(t.tax)}</dd><dt><b>{label}</b></dt><dd><b>{money.write(t.sum)}</b></dd>{extra}</dl>
  );
  const paper = (id: Sheet, body: ReactNode) => (
    <div className="ax-card ax-invoice-credit__sheet" id={`${uid}-${id}`} role="tabpanel" aria-label={id === "invoice" ? "Invoice" : "Credit note"} data-front={sheet === id || undefined} aria-hidden={sheet !== id || undefined} inert={sheet !== id}>
      <div className="ax-invoice-credit__title"><h3>{id === "invoice" ? "Invoice" : "Credit note"}</h3>{id === "credit" ? <Tag tone={issued ? "green" : "gray"}>{issued && <Icon name="check" size={12} />}{issued ? "Issued" : "Draft"}</Tag> : issued && <Tag tone="blue">{credit.sum >= bill.sum ? "Credited" : "Partly credited"}</Tag>}</div>
      <div className="ax-invoice-credit__parties">
        {seller && <Party label="From" party={seller} />}{buyer && <Party label="To" party={buyer} />}
        <div><h4>Terms</h4>{(id === "invoice" ? [["No.", invoiceNo], ["Date", invoiceDate], ["Due", dueDate], ["Period", period]] : [["No.", creditNo], ["For", invoiceNo], ["Date", invoiceDate], ["Period", period]]).map(([k, v]) => v && <p key={k}><span className="ax-muted">{k}</span> {v}</p>)}</div>
      </div>
      {rows.length ? body : <p className="ax-invoice-credit__none">No lines on this invoice</p>}
    </div>
  );
  return (
    <section ref={root} className={cx("ax ax-invoice-credit", className)} aria-label={invoiceNo ? `Invoice ${invoiceNo}` : "Invoice"}>
      <Styles id="invoice-credit" css={css} />
      <AgentStyles />
      <div className="ax-invoice-credit__switch">
        <SegmentedControl kind="tabs" variant="tray" aria-label="Document" value={sheet} onChange={setSheet} options={[{ value: "invoice", label: "Invoice", controls: `${uid}-invoice` }, { value: "credit", label: "Credit note", count: chosen || undefined, controls: `${uid}-credit` }]} />
      </div>
      <div className="ax-invoice-credit__stack" data-sheet={sheet}>
        {paper("invoice", <>
          <table><thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col" className="ax-invoice-credit__wide">Rate</th><th scope="col" className="ax-invoice-credit__wide">Tax</th><th scope="col">Amount</th></tr></thead><tbody>{table(false)}</tbody></table>
          {sums(bill, "Total", issued && <><dt>Credit note {creditNo}</dt><dd>{money.write(-credit.sum)}</dd><dt><b>Amount due</b></dt><dd><b>{money.write(bill.sum - credit.sum)}</b></dd></>)}
          <div className="ax-invoice-credit__actions"><AxButton tone="secondary" onClick={() => go("credit")}>{issued ? "View credit note" : "Credit this invoice"}</AxButton></div>
        </>)}
        {paper("credit", <>
          <table><thead><tr><th scope="col">Line to credit</th><th scope="col" className="ax-invoice-credit__wide">Line total</th><th scope="col">Credit</th></tr></thead><tbody>{table(true)}</tbody></table>
          {sums(credit, issued ? `Applied to ${invoiceNo ?? "invoice"}${money.code}` : `To credit${money.code}`)}
          <div className="ax-invoice-credit__actions">
            <AxButton onClick={() => go("invoice")}>Back to invoice</AxButton>
            {issued ? <AxButton data-edit="" tone="secondary" onClick={() => { focus.current = "[data-issue]"; setIssued(false); }}>Edit</AxButton>
              : <AxButton data-issue="" tone="primary" disabled={!chosen || credit.sum <= 0} onClick={issue}>Issue credit note</AxButton>}
          </div>
        </>)}
      </div>
      <Live>{issued ? `Credit note issued, ${money.write(credit.sum)}` : chosen ? `${chosen} line${chosen === 1 ? "" : "s"} picked, ${money.write(credit.sum)} to credit` : ""}</Live>
    </section>
  );
}

const Party = ({ label, party }: { label: string; party: InvoiceParty }) => <div><h4>{label}</h4><p><b>{party.name}</b></p>{(party.lines ?? []).map((l, i) => <p key={i} className="ax-muted">{l}</p>)}</div>;

function Amount({ row, value, money, locked, onCommit }: { row: Row; value: number | null; money: ReturnType<typeof moneyIn>; locked: boolean; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (value === null) return <span className="ax-muted">–</span>;
  if (locked) return <span className="ax-num">{money.write(value)}</span>;
  const commit = () => { if (draft === null) return; const n = parseFloat(draft.replace(/[^\d.\-]/g, "")); if (Number.isFinite(n)) onCommit(n); setDraft(null); };
  return <input className="ax-num" inputMode="decimal" aria-label={`Amount to credit for ${row.name}, up to ${money.write(row.amount)}`} value={draft ?? money.plain(value)} onFocus={(e) => e.target.select()} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } else if (e.key === "Escape" && draft !== null) { e.stopPropagation(); setDraft(null); } }} />;
}

const css = /* css */ `
.ax-invoice-credit { container-type: inline-size; width: 100%; max-width: 680px; }
.ax-invoice-credit__switch { display: flex; justify-content: center; margin-bottom: 26px; }
.ax-invoice-credit__stack { display: grid; }
.ax-invoice-credit__sheet { grid-area: 1 / 1; display: flex; flex-direction: column; min-width: 0; padding: 24px 28px; transform: translateY(-12px) scale(.955); transform-origin: top; transition: transform .4s var(--x-ease), background-color .3s; }
.ax-invoice-credit__sheet[data-front] { z-index: 1; transform: none; }
.ax-invoice-credit__sheet > * { transition: opacity .2s; }
.ax-invoice-credit__sheet:not([data-front]) > * { opacity: 0; }
.ax-invoice-credit__title { display: flex; align-items: center; justify-content: space-between; min-height: 28px; }
.ax-invoice-credit h3 { font-size: 18px; font-weight: 600; letter-spacing: -.01em; }
.ax-invoice-credit h4, .ax-invoice-credit thead th { font-size: 10.5px; line-height: 16px; font-weight: 500; letter-spacing: .05em; text-transform: uppercase; color: var(--x-muted); }
.ax-invoice-credit__parties { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 16px; margin: 18px 0 22px; }
.ax-invoice-credit__parties p { overflow-wrap: anywhere; }
.ax-invoice-credit b { font-weight: 600; }
.ax-invoice-credit table { width: 100%; border-collapse: collapse; }
.ax-invoice-credit :is(th, td) { height: 34px; padding: 0 0 0 14px; text-align: end; font-weight: 400; vertical-align: middle; white-space: nowrap; }
.ax-invoice-credit :is(th, td):first-child { padding: 5px 0; text-align: start; white-space: normal; overflow-wrap: anywhere; }
.ax-invoice-credit__group th { padding-top: 14px !important; height: auto; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-invoice-credit tr[data-off] td:nth-child(2) { color: var(--x-muted); }
.ax-invoice-credit td input:not([type="checkbox"]) { width: 104px; height: 28px; padding: 0 8px; border-radius: var(--x-r); text-align: end; background: var(--x-subtle); }
.ax-invoice-credit td input:not([type="checkbox"]):focus { box-shadow: 0 0 0 1.5px var(--x-focus); background: var(--x-surface); }
.ax-invoice-credit__sums { display: grid; grid-template-columns: auto auto; justify-content: end; gap: 5px 28px; margin: 20px 0; }
.ax-invoice-credit__sums dt { color: var(--x-muted); }
.ax-invoice-credit__sums dt b { color: var(--x-ink); }
.ax-invoice-credit__sums dd { text-align: end; }
.ax-invoice-credit__actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: auto; }
.ax-invoice-credit__none { padding: 32px 0; text-align: center; color: var(--x-muted); }
@container (max-width: 560px) {
  .ax-invoice-credit__sheet { padding: 18px 16px; }
  .ax-invoice-credit__parties { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .ax-invoice-credit .ax-invoice-credit__wide { display: none; }
}
@media (pointer: coarse) { .ax-invoice-credit__actions .ax-btn, .ax-invoice-credit td input:not([type="checkbox"]) { height: 36px; } }
`;
