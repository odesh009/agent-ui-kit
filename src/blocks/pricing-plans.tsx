"use client";
import { useId, useState } from "react";
import { SegmentedControl } from "../components/segmented-control";
import { NumberTicker } from "../motion/number-ticker";
import { AgentStyles, Tag } from "../lib/agent";
import { AxButton, Fold, Icon, Styles, cx } from "../lib/core";

export type PricingPlan = {
  id?: string;
  name: string;
  /** Who it is for */
  description?: string;
  /** Per month; not a number reads "Custom" */
  monthly?: number;
  /** Per month when paid yearly */
  yearly?: number;
  /** After the price, e.g. "per seat / month" */
  unit?: string;
  /** The few numbers that set the plans apart */
  limits?: { label: string; value: string | number }[];
  /** A small chip above the limits, e.g. "Syncs every 5 min" */
  sync?: string;
  /** The longer list, folded away under Details */
  features?: (string | { label: string; included?: boolean })[];
  /** Marks the plan you recommend, e.g. "Popular" */
  badge?: string;
  /** Words on the button */
  action?: string;
  onSelect?: (billing: "monthly" | "yearly") => void;
};
export type PricingPlansProps = {
  plans?: PricingPlan[];
  title?: string;
  /** Line under the heading */
  subtitle?: string;
  /** Billing period shown first */
  defaultBilling?: "monthly" | "yearly";
  /** Symbol in front of the prices, or a three-letter code */
  currency?: string;
  className?: string;
};
const isPrice = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

export function PricingPlans({ plans = [], title = "Choose your plan", subtitle, defaultBilling = "yearly", currency = "$", className }: PricingPlansProps) {
  const [billing, setBilling] = useState<"monthly" | "yearly">(defaultBilling);
  const saving = Math.max(0, ...plans.map((p) => (isPrice(p.monthly) && isPrice(p.yearly) && p.monthly > 0 ? Math.round((1 - p.yearly / p.monthly) * 100) : 0)));
  return (
    <section className={cx("ax ax-pricing-plans", className)} aria-label={title}>
      <Styles id="pricing-plans" css={css} />
      <AgentStyles />
      <header>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
        {plans.length > 0 && <SegmentedControl aria-label="Billing period" variant="tray" value={billing} onChange={setBilling} options={[{ value: "monthly", label: "Monthly" }, { value: "yearly", label: "Yearly", badge: saving > 0 ? `−${saving}%` : undefined }]} />}
      </header>
      {plans.length ? <div className="ax-pricing-plans__grid" data-count={Math.min(plans.length, 4)}>{plans.map((plan, i) => <Plan key={plan.id ?? `${plan.name}${i}`} plan={plan} billing={billing} currency={currency} />)}</div> : <p className="ax-pricing-plans__none">No plans to show yet</p>}
    </section>
  );
}

function Plan({ plan, billing, currency }: { plan: PricingPlan; billing: "monthly" | "yearly"; currency: string }) {
  const [open, setOpen] = useState(false);
  const details = useId();
  const price = billing === "yearly" ? plan.yearly ?? plan.monthly : plan.monthly ?? plan.yearly;
  const code = /^[A-Z]{3}$/.test(currency);
  const digits = isPrice(price) && !Number.isInteger(price) ? 2 : 0;
  const features = (plan.features ?? []).map((f) => (typeof f === "string" ? { label: f, included: true } : { label: f.label, included: f.included !== false }));
  const action = plan.action ?? (isPrice(price) ? "Get started" : "Contact sales");
  return (
    <article className="ax-card ax-pricing-plans__plan" data-top={!!plan.badge || undefined} aria-label={plan.name}>
      <div className="ax-pricing-plans__head"><h3 className="ax-cut" title={plan.name}>{plan.name}</h3>{plan.badge && <Tag tone="blue" className="ax-pricing-plans__badge"><span className="ax-cut" title={plan.badge}>{plan.badge}</span></Tag>}</div>
      {plan.description && <p className="ax-pricing-plans__for">{plan.description}</p>}
      <div className="ax-pricing-plans__price">
        {isPrice(price) ? <><b>{!code && currency}<NumberTicker value={price} locale="en-US" duration={500} format={{ ...(code ? { style: "currency", currency } : {}), minimumFractionDigits: digits, maximumFractionDigits: digits }} /></b><span>{plan.unit ?? "/ month"}</span></> : <b>Custom</b>}
      </div>
      <p className="ax-pricing-plans__note">{!isPrice(price) ? "Priced for your team" : price === 0 ? "Free forever" : billing === "yearly" ? "Billed yearly" : "Billed monthly"}</p>
      <AxButton tone={plan.badge ? "primary" : "secondary"} aria-label={`${action}, ${plan.name}`} title={action} onClick={() => plan.onSelect?.(billing)}><span className="ax-cut">{action}</span></AxButton>
      {plan.sync && <span className="ax-pricing-plans__sync" title={plan.sync}><Icon name="refresh" size={12} /><span className="ax-cut">{plan.sync}</span></span>}
      {!!plan.limits?.length && <dl>{plan.limits.map((l, i) => <div key={i}><dt className="ax-cut" title={l.label}>{l.label}</dt><dd className="ax-num">{typeof l.value === "number" ? l.value.toLocaleString("en-US") : l.value}</dd></div>)}</dl>}
      {features.length > 0 && <div className="ax-pricing-plans__more">
        <button type="button" aria-expanded={open} aria-controls={details} aria-label={`${open ? "Hide" : "Show"} details of ${plan.name}`} onClick={() => setOpen(!open)}>{open ? "Hide details" : "Show details"}<Icon name="chevron" size={14} data-open={open || undefined} /></button>
        <Fold open={open} id={details}><ul>{features.map((f, i) => <li key={i} data-off={!f.included || undefined}><Icon name={f.included ? "check" : "close"} size={14} /><span>{!f.included && <span className="ax-sr">Not included: </span>}{f.label}</span></li>)}</ul></Fold>
      </div>}
    </article>
  );
}

const css = /* css */ `
.ax-pricing-plans { container-type: inline-size; width: 100%; }
.ax-pricing-plans header { display: grid; justify-items: center; text-align: center; margin-bottom: 28px; }
.ax-pricing-plans h2 { font-size: 26px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; text-wrap: balance; }
.ax-pricing-plans header p { margin-top: 6px; font-size: 14px; color: var(--x-muted); text-wrap: balance; }
.ax-pricing-plans header > :last-child:not(h2, p) { margin-top: 18px; }
.ax-pricing-plans__grid { display: grid; grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); gap: 12px; align-items: start; }
.ax-pricing-plans__grid[data-count="1"] { --cols: 1; max-width: 340px; margin: 0 auto; }
.ax-pricing-plans__grid:is([data-count="2"], [data-count="4"]) { --cols: 2; max-width: 760px; margin: 0 auto; }
.ax-pricing-plans__plan { display: grid; grid-template-columns: minmax(0, 1fr); padding: 20px; }
.ax-pricing-plans__plan[data-top] { box-shadow: 0 0 0 1px var(--x-blue), 0 8px 24px -14px color-mix(in srgb, var(--x-blue) 60%, transparent); }
.ax-pricing-plans__head { display: flex; align-items: center; gap: 8px; min-height: 22px; }
.ax-pricing-plans h3 { font-size: 15px; font-weight: 600; }
.ax-pricing-plans .ax-pricing-plans__badge { flex: 0 1 auto; min-width: 48px; }
.ax-pricing-plans__for { margin-top: 2px; min-height: 40px; color: var(--x-muted); }
.ax-pricing-plans__price { display: flex; align-items: baseline; gap: 6px; margin-top: 14px; color: var(--x-muted); white-space: nowrap; }
.ax-pricing-plans__price b { font-size: 32px; line-height: 40px; font-weight: 600; letter-spacing: -.03em; color: var(--x-ink); font-variant-numeric: tabular-nums; }
.ax-pricing-plans__note { font-size: 12px; color: var(--x-muted); }
.ax-pricing-plans__plan > .ax-btn { width: 100%; height: 34px; margin: 16px 0; min-width: 0; }
.ax-pricing-plans__sync { display: inline-flex; align-items: center; justify-self: start; gap: 6px; max-width: 100%; height: 24px; margin-bottom: 8px; padding: 0 9px; border-radius: 99px; background: var(--x-subtle); font-size: 12px; color: var(--x-muted); }
.ax-pricing-plans__sync svg { flex: none; }
.ax-pricing-plans dl > div { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-bottom: 1px solid var(--x-border); }
.ax-pricing-plans dl > div:last-child { border: 0; }
.ax-pricing-plans dt { color: var(--x-muted); }
.ax-pricing-plans dd { flex: none; font-weight: 500; }
.ax-pricing-plans__more > button { display: flex; align-items: center; gap: 4px; margin-top: 6px; padding: 4px 0; border-radius: 4px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-pricing-plans__more > button:hover { color: var(--x-ink); }
.ax-pricing-plans__more > button svg { transition: transform .28s var(--x-ease); }
.ax-pricing-plans__more button > [data-open] { transform: rotate(180deg); }
.ax-pricing-plans__more ul { display: grid; gap: 7px; padding-top: 8px; }
.ax-pricing-plans__more li { display: flex; gap: 8px; }
.ax-pricing-plans__more li svg { flex: none; margin-top: 3px; color: var(--x-blue); }
.ax-pricing-plans__more li[data-off], .ax-pricing-plans__more li[data-off] svg { color: var(--x-faint); }
.ax-pricing-plans__none { padding: 40px 16px; text-align: center; color: var(--x-muted); }
@container (max-width: 860px) { .ax-pricing-plans__grid[data-count] { --cols: 1; max-width: 440px; margin: 0 auto; } .ax-pricing-plans__for { min-height: 0; } }
@media (pointer: coarse) { .ax-pricing-plans__plan > .ax-btn { height: 40px; } .ax-pricing-plans__more > button { min-height: 36px; } }
`;
