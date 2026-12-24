"use client";

import { useId, useState, type CSSProperties } from "react";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import { AlertDialog, Dialog } from "../components/dialog";
import { IconButton } from "../components/icon-button";
import { SegmentedControl } from "../components/segmented-control";
import { Switch } from "../components/switch";
import { TextField } from "../components/text-field";
import { clamp, formatCompact, formatMoney } from "../lib/agent";
import { cx, Fold, Icon, Live, Styles } from "../lib/core";
import { EmptyState, Loading, SettingsRow, SettingsSection, SettingsShell, ShellIcon, Skeleton, useNotify, type ShellUser } from "../lib/shell";

/*
 * Settings / Billing – the plan and what the next bill will be, what was used, the other plans, who pays with what,
 * and every invoice. All sums come from the same few numbers, so a new plan or period changes them at once.
 */

export type SettingsSubscriptionInvoice = { id: string; date: string; amount: number; status: "paid" | "open" | "failed" };
export type SettingsSubscriptionValues = {
  /** Id of the plan: starter, team or business */
  plan: string;
  cycle: "monthly" | "yearly";
  seats: number;
  /** The add-on is booked */
  addon: boolean;
  /** Usage beyond the plan so far, in the currency */
  extra?: number;
  /** Day of the next bill, e.g. "Jan 1, 2027" */
  renews: string;
  /** Canceled: the plan ends on that day */
  canceled?: boolean;
  usage: { label: string; used: number; total: number; unit?: string }[];
  address: { company: string; street: string; city: string; country: string; vat?: string; email: string };
  card?: { brand: string; last4: string; expires: string };
  invoices: SettingsSubscriptionInvoice[];
};
export type SettingsSubscriptionScreenProps = {
  /** The subscription – a sample when left out. Pass a stable object (state) */
  subscription?: SettingsSubscriptionValues;
  /** Called with everything after a new plan, period, add-on or address, and after cancel or resume */
  onSave?: (subscription: SettingsSubscriptionValues) => void;
  /** Update card was pressed: open your payment provider's page. This screen never asks for card numbers */
  onUpdateCard?: () => void;
  /** Download on an invoice */
  onDownload?: (invoice: SettingsSubscriptionInvoice) => void;
  /** Called with a settings page – "Members" from Manage members and the seats' + – or "Back to app" */
  onNavigate?: (label: string) => void;
  /** Workspace name, used by the shell */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray shapes in the shape of the page */
  loading?: boolean;
  /** A new subscription without invoices */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const PLANS = [
  { id: "starter", name: "Starter", monthly: 12, yearly: 10, text: "For small teams that try things out", points: ["2,000 credits per seat", "3 agents", "7 days of history"] },
  { id: "team", name: "Team", monthly: 29, yearly: 24, text: "For teams that work with agents daily", points: ["10,000 credits per seat", "Unlimited agents", "Shared memory and skills"] },
  { id: "business", name: "Business", monthly: 59, yearly: 49, text: "For companies with rules to follow", points: ["30,000 credits per seat", "SSO and audit log", "EU hosting"] },
];
const ADDON = { name: "Priority runs", monthly: 8, yearly: 6, text: "Agents skip the queue and may run for up to 8 hours" };
const SAMPLE: SettingsSubscriptionValues = {
  plan: "team", cycle: "monthly", seats: 8, addon: false, extra: 14.2, renews: "Jan 1, 2027",
  usage: [{ label: "Credits", used: 61400, total: 80000 }, { label: "Agent runs", used: 1280, total: 5000 }, { label: "Storage", used: 46, total: 50, unit: "GB" }, { label: "Seats", used: 8, total: 10 }],
  address: { company: "Acme GmbH", street: "Lindengasse 12", city: "1070 Vienna", country: "Austria", vat: "ATU12345678", email: "billing@acme.com" },
  card: { brand: "Visa", last4: "4242", expires: "08/28" },
  invoices: [["Dec 1, 2026", 241.6], ["Nov 1, 2026", 232], ["Oct 1, 2026", 232], ["Sep 1, 2026", 203], ["Aug 1, 2026", 203], ["Jul 1, 2026", 174]].map(([date, amount], i) => ({ id: `INV-2026-${String(12 - i).padStart(3, "0")}`, date: date as string, amount: amount as number, status: "paid" })),
};
const STATUS = { paid: { label: "Paid", tone: "success" }, open: { label: "Open", tone: "info" }, failed: { label: "Failed", tone: "danger" } } as const;
const FIELDS = [["company", "Company"], ["street", "Street"], ["city", "Postal code and city"], ["country", "Country"], ["vat", "VAT ID"], ["email", "Invoices go to"]] as const;
const planOf = (id: string) => PLANS.find((p) => p.id === id) ?? PLANS[0];
/** The lines of the next bill */
export function subscriptionLines(s: Pick<SettingsSubscriptionValues, "plan" | "cycle" | "seats" | "addon" | "extra">) {
  const plan = planOf(s.plan), months = s.cycle === "yearly" ? 12 : 1, seats = Math.max(0, s.seats || 0);
  const each = (price: number) => `${seats} ${seats === 1 ? "seat" : "seats"} × ${formatMoney(price)}${months > 1 ? " × 12 months" : ""}`;
  return [
    { label: `${plan.name} plan`, note: each(plan[s.cycle]), amount: plan[s.cycle] * seats * months },
    ...(s.addon ? [{ label: ADDON.name, note: each(ADDON[s.cycle]), amount: ADDON[s.cycle] * seats * months }] : []),
    ...(s.extra ? [{ label: "Extra credits", note: "Used beyond the plan so far", amount: s.extra }] : []),
  ];
}
const NO_INVOICES: SettingsSubscriptionInvoice[] = [];

export function SettingsSubscriptionScreen({ subscription = SAMPLE, onSave, onUpdateCard, onDownload, onNavigate, workspace = "Acme", user, loading, empty, className }: SettingsSubscriptionScreenProps) {
  const id = useId();
  const notify = useNotify();
  const [seen, setSeen] = useState(subscription);
  const [s, setS] = useState(subscription);
  if (seen !== subscription) { setSeen(subscription); setS(subscription); }
  const [details, setDetails] = useState(false);
  const [compare, setCompare] = useState(false);
  const [cycle, setCycle] = useState(s.cycle);
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState<"cancel" | "address" | "bill" | null>(null);
  const save = (patch: Partial<SettingsSubscriptionValues>, message: string) => { const next = { ...s, ...patch }; setS(next); onSave?.(next); notify(message, { kind: "success" }); };

  const plan = planOf(s.plan), lines = subscriptionLines(s), total = lines.reduce((sum, l) => sum + l.amount, 0);
  const invoices = empty ? NO_INVOICES : s.invoices, shown = all ? invoices : invoices.slice(0, 4);
  const bill = (
    <dl className="ax-settings-subscription-lines">
      {lines.map((l) => <div key={l.label}><dt>{l.label}<small className="ax-num">{l.note}</small></dt><dd className="ax-num">{formatMoney(l.amount)}</dd></div>)}
      <div data-total><dt>Total<small>Before tax</small></dt><dd className="ax-num">{formatMoney(total)}</dd></div>
    </dl>
  );
  const compareButton = (word: string) => <Button size="sm" variant="secondary" aria-expanded={compare} aria-controls={`${id}-plans`} onClick={() => { setCompare(!compare); setCycle(s.cycle); }}>{compare ? "Hide plans" : word}</Button>;

  return (
    <SettingsShell active="Billing" description="Your plan, what it costs, and every invoice." width={760} onNavigate={onNavigate} workspace={workspace} user={user} notify={notify} className={cx("ax-settings-subscription", className)}>
      <Styles id="settings-subscription" css={css} />
      {loading ? (
        <Loading label="Loading billing">
          <div className="ax-settings-subscription-top">{[0, 1].map((i) => <div key={i} className="ax-card ax-settings-subscription-box"><Skeleton width={70} height={9} line={18} /><Skeleton width={120} height={20} line={32} /><Skeleton width={160} height={9} line={18} /><footer><Skeleton width={110} height={28} radius={6} /></footer></div>)}</div>
          <SettingsSection title="Usage"><div className="ax-settings-subscription-usage">{[0, 1, 2, 3].map((i) => <div key={i}><Skeleton width={60} height={9} line={18} /><Skeleton width={90} height={11} line={22} /><Skeleton height={4} radius={2} /></div>)}</div></SettingsSection>
          <SettingsSection title="Billing details" plain><div className="ax-settings-subscription-top">{[0, 1].map((i) => <div key={i} className="ax-card ax-settings-subscription-box"><Skeleton width={90} height={10} line={20} /><Skeleton width={140} height={9} line={18} /><Skeleton width={120} height={9} line={18} /></div>)}</div></SettingsSection>
          <SettingsSection title="Invoices">{[0, 1, 2, 3].map((i) => <div key={i} className="ax-settings-subscription-invoice"><Skeleton width={100} height={10} /><Skeleton width={74} height={10} /><Skeleton width={54} height={10} /><Skeleton width={40} height={18} radius={5} /></div>)}</SettingsSection>
        </Loading>
      ) : (<>
        <div className="ax-settings-subscription-top">
          <section className="ax-card ax-settings-subscription-box" aria-label="Your plan">
            <h2>Your plan{s.canceled && <Badge tone="warning">Ends {s.renews}</Badge>}</h2>
            <p className="ax-settings-subscription-big">{plan.name}</p>
            <p className="ax-num">{formatMoney(plan[s.cycle])} per seat a month, billed {s.cycle}</p>
            <div className="ax-settings-subscription-seats"><span className="ax-num">{s.seats} seats</span><IconButton size="sm" variant="secondary" icon={<Icon name="plus" size={14} />} label="Add seats" onClick={() => onNavigate?.("Members")} /></div>
            <footer>{s.canceled ? <Button size="sm" variant="primary" onClick={() => save({ canceled: false }, "Welcome back. Your plan goes on")}>Keep the plan</Button> : compareButton("Compare plans")}<Button size="sm" variant="ghost" onClick={() => onNavigate?.("Members")}>Manage members</Button></footer>
          </section>
          <section className="ax-card ax-settings-subscription-box" aria-label="Upcoming bill">
            <h2>Upcoming bill</h2>
            {s.canceled ? <><p className="ax-settings-subscription-big">None</p><p>Your plan ends on {s.renews}. You can keep using it until then.</p></> : <>
              <p className="ax-settings-subscription-big ax-num">{formatMoney(total)}</p><p>Due on {s.renews}{s.card && `, from ${s.card.brand} ending ${s.card.last4}`}</p>
              <Fold open={details} id={`${id}-bill`}>{bill}</Fold>
              <footer><Button size="sm" variant="ghost" aria-expanded={details} aria-controls={`${id}-bill`} iconRight={<Icon name="chevron" size={14} data-open={details || undefined} />} onClick={() => setDetails(!details)}>{details ? "Hide details" : "Show details"}</Button></footer>
            </>}
          </section>
        </div>

        <Fold open={compare} id={`${id}-plans`} className="ax-settings-subscription-fold">
          <section className="ax-settings-subscription-plans" aria-label="Plans">
            <SegmentedControl variant="tray" size="sm" aria-label="Billing period" value={cycle} onChange={setCycle} options={[{ value: "monthly", label: "Monthly" }, { value: "yearly", label: "Yearly", badge: "Save 17%" }]} />
            <ul>
              {PLANS.map((p) => {
                const current = p.id === s.plan, same = current && cycle === s.cycle;
                return (
                  <li key={p.id} className="ax-card" data-current={current || undefined}>
                    <h3>{p.name}{current && <Badge tone="info">Current</Badge>}</h3><p>{p.text}</p>
                    <p className="ax-num"><b>{formatMoney(p[cycle]).replace(".00", "")}</b> per seat a month</p>
                    <ul>{p.points.map((x) => <li key={x}><Icon name="check" size={14} />{x}</li>)}</ul>
                    <Button size="sm" variant={current && !same ? "primary" : "secondary"} disabled={same} aria-label={`${same ? "Current plan" : current ? `Pay ${cycle}` : `Switch to ${p.name}`}, ${p.name} ${cycle}`} onClick={() => { save({ plan: p.id, cycle, canceled: false }, current ? `You pay ${cycle} now` : `You are on ${p.name} now`); setCompare(false); }}>{same ? "Current plan" : current ? `Pay ${cycle}` : `Switch to ${p.name}`}</Button>
                  </li>
                );
              })}
            </ul>
            <div className="ax-card"><SettingsRow label={ADDON.name} hint={`${ADDON.text}. ${formatMoney(ADDON[cycle]).replace(".00", "")} per seat a month.`} inline><Switch aria-label={ADDON.name} checked={s.addon} onChange={(e) => save({ addon: e.target.checked }, `${ADDON.name} ${e.target.checked ? "added" : "removed"}`)} /></SettingsRow></div>
          </section>
        </Fold>

        <SettingsSection title="Usage" description={`Resets on ${s.renews}`}>
          <div className="ax-settings-subscription-usage">
            {s.usage.map((u, i) => {
              const share = u.total > 0 ? clamp(u.used / u.total, 0, 1) : 0, percent = Math.round(share * 100);
              return <div key={`${u.label}${i}`} data-high={share >= 0.9 || undefined}><span>{u.label}</span><b className="ax-num">{formatCompact(u.used)}<small> of {formatCompact(u.total)}{u.unit && ` ${u.unit}`}</small></b>
                <i role="progressbar" aria-label={`${u.label}, ${percent}% used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={{ "--share": share } as CSSProperties} /></i><span className="ax-num">{percent}% used{share >= 0.9 && ", almost full"}</span></div>;
            })}
          </div>
        </SettingsSection>

        <SettingsSection title="Billing details" plain>
          <div className="ax-settings-subscription-top">
            <div className="ax-card ax-settings-subscription-box"><h3>Address</h3><address>{s.address.company}<br />{s.address.street}<br />{s.address.city}, {s.address.country}{s.address.vat && <><br />VAT {s.address.vat}</>}</address><p className="ax-cut" title={s.address.email}>Invoices go to {s.address.email}</p><footer><Button size="sm" variant="secondary" onClick={() => setAsking("address")}>Edit address</Button></footer></div>
            <div className="ax-card ax-settings-subscription-box"><h3>Payment method</h3>{s.card ? <p className="ax-settings-subscription-card"><ShellIcon name="card" size={18} /><span><b>{s.card.brand} ending {s.card.last4}</b><br />Expires {s.card.expires}</span></p> : <p>No card yet</p>}<footer><Button size="sm" variant="secondary" iconRight={<Icon name="external" size={14} />} onClick={() => { if (onUpdateCard) onUpdateCard(); else notify("This opens your payment provider"); }}>{s.card ? "Update card" : "Add card"}</Button></footer></div>
          </div>
        </SettingsSection>

        <SettingsSection title="Invoices" plain={!invoices.length}>
          {!invoices.length ? <EmptyState title="No invoices yet" text={`Your first one comes on ${s.renews}.`} icon={<Icon name="file" />} action={<Button size="sm" variant="secondary" onClick={() => setAsking("bill")}>Preview first bill</Button>} /> : (<>
            <div role="table" aria-label="Invoices">
              <div role="rowgroup"><div role="row" className="ax-settings-subscription-invoice" data-head><span role="columnheader">Invoice</span><span role="columnheader">Date</span><span role="columnheader">Amount</span><span role="columnheader">Status</span><span role="columnheader"><span className="ax-sr">Download</span></span></div></div>
              <div role="rowgroup">{shown.map((v, i) => { const status = STATUS[v.status] ?? STATUS.open; return (
                <div key={`${v.id}${i}`} role="row" className="ax-settings-subscription-invoice"><span role="cell" className="ax-num ax-cut">{v.id}</span><span role="cell" className="ax-num">{v.date}</span><span role="cell" className="ax-num">{formatMoney(v.amount)}</span><span role="cell"><Badge tone={status.tone}>{status.label}</Badge></span>
                  <span role="cell"><IconButton icon={<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 19h14" /></svg>} label={`Download ${v.id}`} onClick={() => { onDownload?.(v); notify(`${v.id} is on its way`); }} /></span></div>
              ); })}</div>
            </div>
            {invoices.length > 4 && <div className="ax-settings-subscription-more"><Button size="sm" variant="ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${invoices.length}`}</Button></div>}
          </>)}
        </SettingsSection>

        {!s.canceled && <SettingsSection title="Cancel" danger><SettingsRow label="Cancel subscription" hint={`You keep everything until ${s.renews}.`} inline><Button size="sm" variant="destructive" onClick={() => setAsking("cancel")}>Cancel plan</Button></SettingsRow></SettingsSection>}
        <Live>{s.canceled ? "" : `Upcoming bill ${formatMoney(total)}`}</Live>
      </>)}
      <AlertDialog open={asking === "cancel"} onOpenChange={(o) => !o && setAsking(null)} danger title={`Cancel ${plan.name}?`} description={`Agents stop and shared chats lock on ${s.renews}. Your data stays for 30 more days.`} cancelLabel="Keep the plan" confirmLabel="Cancel plan" onConfirm={() => { setAsking(null); setCompare(false); save({ canceled: true }, `Your plan ends on ${s.renews}`); }} />
      <Dialog open={asking === "bill"} onOpenChange={(o) => !o && setAsking(null)} size="sm" title="First bill" description={`Due on ${s.renews}`} footer={<Button variant="secondary" onClick={() => setAsking(null)}>Close</Button>}>{bill}</Dialog>
      {asking === "address" && <AddressDialog value={s.address} onClose={() => setAsking(null)} onSave={(address) => { setAsking(null); save({ address }, "Address saved"); }} />}
    </SettingsShell>
  );
}

function AddressDialog({ value, onSave, onClose }: { value: SettingsSubscriptionValues["address"]; onSave: (address: SettingsSubscriptionValues["address"]) => void; onClose: () => void }) {
  const form = useId();
  const [v, setV] = useState(value);
  const ok = !!v.company.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim());
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} size="sm" title="Billing address" description="It goes on your next invoice." footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form={form} disabled={!ok}>Save address</Button></>}>
      <form id={form} className="ax-settings-subscription-form" onSubmit={(e) => { e.preventDefault(); if (ok) onSave(Object.fromEntries(Object.entries(v).map(([k, t]) => [k, (t ?? "").trim()])) as typeof v); }}>
        {FIELDS.map(([key, label]) => <TextField key={key} label={label} optional={key === "vat"} type={key === "email" ? "email" : "text"} value={v[key] ?? ""} maxLength={120} onChange={(e) => setV({ ...v, [key]: e.target.value })} />)}
      </form>
    </Dialog>
  );
}

const css = /* css */ `
.ax-settings-subscription-top { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: start; } .ax-shell-settingshead + * + .ax-settings-subscription-top, .ax-shell-settingshead ~ .ax-settings-subscription-top { margin-top: 20px; }
.ax-settings-subscription-box { display: flex; flex-direction: column; min-height: 100%; padding: 16px; } .ax-settings-subscription-box :is(p, address) { font-size: 12px; font-style: normal; line-height: 18px; color: var(--x-muted); }
.ax-settings-subscription-box :is(h2, h3) { display: flex; align-items: center; justify-content: space-between; min-height: 20px; margin-bottom: 4px; font-size: 13px; font-weight: 600; }
.ax-settings-subscription-box .ax-settings-subscription-big { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; color: var(--x-ink); }
.ax-settings-subscription-box footer { display: flex; flex-wrap: wrap; gap: 6px; margin-top: auto; padding-top: 14px; } .ax-settings-subscription-box footer svg { transition: transform .28s var(--x-ease); } .ax-settings-subscription-box footer svg[data-open] { transform: rotate(180deg); }
.ax-settings-subscription-seats { display: flex; align-items: center; gap: 8px; margin-top: 10px; font-weight: 500; }
.ax-settings-subscription-card { display: flex; gap: 10px; } .ax-settings-subscription-card svg { flex: none; } .ax-settings-subscription-card b { font-weight: 500; color: var(--x-ink); }
.ax-settings-subscription-lines { padding-top: 12px; } .ax-settings-subscription-lines > div { display: flex; justify-content: space-between; gap: 16px; padding: 7px 0; border-top: .5px solid var(--x-border); } .ax-settings-subscription-lines small { display: block; font-size: 12px; line-height: 16px; font-weight: 400; color: var(--x-muted); } .ax-settings-subscription-lines [data-total] { font-weight: 600; }
.ax-settings-subscription-fold > div { margin: 0 -3px; padding: 0 3px; }
.ax-settings-subscription-plans { display: grid; justify-items: center; gap: 12px; padding: 20px 0 4px; } .ax-settings-subscription-plans > * { max-width: 100%; } .ax-settings-subscription-plans > :is(ul, .ax-card) { width: 100%; }
.ax-settings-subscription-plans > ul { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; } .ax-settings-subscription-plans > ul > li { display: flex; flex-direction: column; padding: 16px; } .ax-settings-subscription-plans > ul > li[data-current] { box-shadow: 0 0 0 1.5px var(--x-blue); }
.ax-settings-subscription-plans h3 { display: flex; align-items: center; justify-content: space-between; font-size: 14px; font-weight: 600; } .ax-settings-subscription-plans li p { font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-settings-subscription-plans li p b { font-size: 20px; line-height: 32px; font-weight: 600; color: var(--x-ink); }
.ax-settings-subscription-plans li ul { display: grid; gap: 4px; margin: 10px 0 14px; font-size: 12px; line-height: 18px; } .ax-settings-subscription-plans li li { display: flex; gap: 6px; } .ax-settings-subscription-plans li li svg { flex: none; margin-top: 2px; color: var(--x-green); } .ax-settings-subscription-plans li > button { margin-top: auto; width: 100%; }
.ax-settings-subscription-usage { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 20px; padding: 16px; font-size: 12px; color: var(--x-muted); } .ax-settings-subscription-usage b { display: block; margin-bottom: 6px; font-size: 15px; line-height: 22px; font-weight: 600; color: var(--x-ink); } .ax-settings-subscription-usage b small { font-size: 12px; font-weight: 400; color: var(--x-muted); }
.ax-settings-subscription-usage [role="progressbar"] { display: block; height: 4px; margin-bottom: 4px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-settings-subscription-usage i > i { display: block; height: 100%; border-radius: 2px; background: var(--x-blue); transform-origin: 0 0; transform: scaleX(var(--share)); } .ax-settings-subscription-usage [data-high] i > i { background: var(--x-amber); }
.ax-settings-subscription-invoice { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1.2fr) minmax(0, 1fr) 70px 28px; gap: 12px; align-items: center; min-height: 44px; padding: 6px 10px 6px 16px; } .ax-settings-subscription-invoice[data-head] { min-height: 36px; font-size: 12px; color: var(--x-muted); } .ax-settings-subscription-invoice + .ax-settings-subscription-invoice, [role="rowgroup"] + [role="rowgroup"] > .ax-settings-subscription-invoice:first-child { border-top: .5px solid var(--x-border); }
.ax-settings-subscription-more { padding: 6px 8px; border-top: .5px solid var(--x-border); }
.ax-settings-subscription-form { display: grid; gap: 12px; }
@container ax-shell-main (max-width: 640px) {
  .ax-settings-subscription-top, .ax-settings-subscription-plans > ul { grid-template-columns: minmax(0, 1fr); } .ax-settings-subscription-usage { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ax-settings-subscription-invoice { grid-template-columns: minmax(0, 1fr) auto 44px 28px; gap: 10px; padding-left: 12px; } .ax-settings-subscription-invoice > :first-child { display: none; }
}
`;
