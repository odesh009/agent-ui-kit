"use client";
import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { Styles, cx, useInView } from "../lib/core";
import { AgentStyles, Tag, formatCompact } from "../lib/agent";
import { useGlide } from "./trend-chart";

export type StatCardProps = {
  /** What the number is */
  label: string;
  /** A number rolls when it changes; a string is shown as it is */
  value: number | string;
  /** Formats a number value */
  format?: (n: number) => string;
  /** Change in percent against the period before */
  change?: number;
  /** Formats the change; gets the absolute value */
  changeFormat?: (n: number) => string;
  /** Quiet text after the change, e.g. "vs last week" */
  changeLabel?: string;
  /** A rise is bad news and a fall good news */
  lowerIsBetter?: boolean;
  /** A 16px icon before the label */
  icon?: ReactNode;
  /** Any chart – a Trend Chart sparkline fits it exactly */
  chart?: ReactNode;
  /** The chart below the number or to its right */
  layout?: "stacked" | "inline";
  /** The card's last row */
  footer?: ReactNode;
  /** Placeholders instead of number, change and chart */
  loading?: boolean;
  /** Makes the whole card a link */
  href?: string;
  /** Makes the whole card a button */
  onClick?: () => void;
  /** Extra attributes for the link or button */
  hitProps?: HTMLAttributes<HTMLElement>;
  /** A small control in the top right corner; stays clickable on a link card */
  action?: ReactNode;
  /** One card of a set is picked: false fades the card's content */
  selected?: boolean;
  className?: string;
  /** Inline styles on the card, e.g. --ui-statc-skel-h */
  style?: CSSProperties;
};

const plain = (n: number) => (Math.abs(n) < 1e6 ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n) : formatCompact(n));
const percent = (n: number) => `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(n)}%`;

export function StatCard({ label, value, format = plain, change, changeFormat = percent, changeLabel, lowerIsBetter = false, icon, chart, layout = "stacked", footer, loading = false, href, onClick, hitProps, action, selected, className, style }: StatCardProps) {
  const root = useRef<HTMLDivElement>(null);
  const inView = useInView(root);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (inView) setSeen(true); }, [inView]);
  const number = typeof value === "number";
  const ok = number && Number.isFinite(value);
  const roll = useGlide({ n: [ok ? value : 0] }, { ms: 800, from: 0, on: seen && !loading });
  const final = number ? (ok ? format(value) : "–") : value;
  const delta = change !== undefined && Number.isFinite(change) ? change : null;
  const spoken = delta === null ? "" : `${delta ? (delta > 0 ? "up " : "down ") + changeFormat(Math.abs(delta)) : "no change"}${changeLabel ? ` ${changeLabel}` : ""}`;
  const name = loading ? `${label}, loading` : [label, final, spoken].filter(Boolean).join(", ");
  const hit = { ...hitProps, className: cx("ax-stat-card__hit", hitProps?.className), "aria-label": hitProps?.["aria-label"] ?? name };

  return (
    <div ref={root} className={cx("ax ax-card ax-stat-card", className)} data-layout={layout} data-faded={selected === false || undefined} data-picked={selected || undefined} data-hit={!!(href || onClick) || undefined} aria-busy={loading || undefined} style={style}>
      <Styles id="stat-card" css={css} />
      <AgentStyles />
      {href ? <a href={href} onClick={onClick} {...hit} /> : onClick && <button type="button" onClick={onClick} {...hit} />}
      <div className="ax-stat-card__label">{icon && <span className="ax-stat-card__icon" aria-hidden="true">{icon}</span>}<span className="ax-cut" title={label}>{label}</span></div>
      {action && <div className="ax-stat-card__action">{action}</div>}
      <div className="ax-stat-card__body">
        <div className="ax-stat-card__figures">
          {loading ? <><span className="ax-stat-card__skel" style={{ width: 96, height: 22, margin: "5px 0" }} /><span className="ax-stat-card__skel" style={{ width: 128, height: 10, margin: "9px 0 5px" }} /></> : <>
            <div className="ax-stat-card__value"><span aria-hidden="true">{ok ? format(roll.n[0]) : final}</span><span className="ax-sr">{final}</span></div>
            {(delta !== null || changeLabel) && <div className="ax-stat-card__change">
              {delta !== null && <Tag tone={!delta ? "gray" : delta > 0 !== lowerIsBetter ? "green" : "red"}><span className="ax-stat-card__delta ax-num" aria-hidden="true">{delta !== 0 && <svg viewBox="0 0 10 10" width="8" height="8"><path d={delta > 0 ? "M5 1.500l4 7H1z" : "M5 8.500l-4-7h8z"} fill="currentColor" /></svg>}{changeFormat(Math.abs(delta))}</span></Tag>}
              {changeLabel && <span className="ax-cut" aria-hidden="true" title={changeLabel}>{changeLabel}</span>}
              <span className="ax-sr">{spoken || changeLabel}</span>
            </div>}
          </>}
        </div>
        {chart && <div className="ax-stat-card__chart">{loading ? <span className="ax-stat-card__skel" style={{ width: "100%", height: "var(--ui-statc-skel-h, 40px)" }} /> : chart}</div>}
      </div>
      {footer && <div className="ax-stat-card__foot">{footer}</div>}
    </div>
  );
}

const css = /* css */ `
.ax-stat-card { position: relative; width: 100%; padding: 14px 16px; transition: background-color .15s; } .ax-stat-card[data-hit]:hover { background: color-mix(in srgb, var(--x-subtle) 55%, var(--x-surface)); } .ax-stat-card[data-picked] { box-shadow: 0 0 0 1px var(--x-border2), var(--x-shadow); }
.ax-stat-card__hit { position: absolute; inset: 0; z-index: 1; width: 100%; border-radius: inherit; }
.ax-stat-card > :not(.ax-stat-card__hit) { transition: opacity .2s; } .ax-stat-card[data-faded] > :not(.ax-stat-card__hit) { opacity: .45; }
.ax-stat-card__label { display: flex; align-items: center; gap: 7px; min-height: 20px; color: var(--x-muted); } .ax-stat-card:has(.ax-stat-card__action) .ax-stat-card__label { padding-right: 32px; } .ax-stat-card__icon { display: grid; flex: none; color: var(--x-faint); } .ax-stat-card__icon > * { width: 16px; height: 16px; }
.ax-stat-card__action { position: absolute; z-index: 2; top: 10px; right: 10px; }
.ax-stat-card__body { display: flex; flex-direction: column; gap: 12px; margin-top: 4px; } .ax-stat-card[data-layout="inline"] .ax-stat-card__body { flex-direction: row; align-items: flex-end; gap: 16px; } .ax-stat-card[data-layout="inline"] .ax-stat-card__chart { flex: 1; }
.ax-stat-card__figures { min-width: 0; } .ax-stat-card__chart { position: relative; z-index: 2; min-width: 0; }
.ax-stat-card__value { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; overflow-wrap: anywhere; }
.ax-stat-card__change { display: flex; align-items: center; gap: 7px; min-height: 24px; font-size: 12px; color: var(--x-muted); } .ax-stat-card__delta { display: inline-flex; align-items: center; gap: 4px; }
.ax-stat-card__foot { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
.ax-stat-card__skel { display: block; border-radius: var(--x-rs); background: linear-gradient(90deg, var(--x-subtle) 40%, var(--x-border) 50%, var(--x-subtle) 60%) 100% 0 / 300% 100%; animation: ax-shimmer 1.8s linear infinite; }
`;
