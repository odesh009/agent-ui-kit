"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Fold, Styles, cx, prefersReduced, useControllable, useInView } from "../lib/core";
import { AgentStyles, Tag, toneColor } from "../lib/agent";
import { SegmentedControl } from "./segmented-control";
import { chartColor, useGlide } from "./trend-chart";

export type CompactBreakdownItem = {
  /** Give one when labels can change between periods */
  id?: string;
  label: string;
  value: number;
  /** A tone name or any CSS color */
  color?: string;
};
export type CompactBreakdownProps = {
  /** The parts of the shown period; the list ranks them by value */
  items: CompactBreakdownItem[];
  /** Heading of the card */
  title?: string;
  /** Options of the period switch – no switch when left out */
  periods?: { id: string; label: string }[];
  /** Controlled period id */
  period?: string;
  defaultPeriod?: string;
  /** Called with the new period – pass the matching items and delta back in */
  onPeriodChange?: (id: string) => void;
  /** Change against the previous period in percent */
  delta?: number;
  /** Formats every value */
  format?: (value: number) => string;
  /** Line under the big number while nothing is hovered */
  totalLabel?: string;
  /** Replaces the last row of the card; null hides it */
  footer?: ReactNode | null;
  className?: string;
};

const whole = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
const share = (n: number) => (n > 0 && n < 1 ? "<1%" : `${Math.round(n)}%`);

export function CompactBreakdown({ items, title = "Breakdown", periods = [], period, defaultPeriod, onPeriodChange, delta, format = whole, totalLabel = "Total", footer, className }: CompactBreakdownProps) {
  const id = useId();
  const root = useRef<HTMLElement>(null), list = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useControllable(period, defaultPeriod ?? periods[0]?.id ?? "", onPeriodChange);
  const [hot, setHot] = useState<string | null>(null);
  const inView = useInView(root);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (inView) setSeen(true); }, [inView]);

  // Every part ever shown keeps its place in the bar and its color; one that is gone folds away
  const known = useRef<(CompactBreakdownItem & { key: string })[]>([]);
  const now = new Map<string, CompactBreakdownItem>();
  for (const item of items) {
    const key = item.id ?? item.label;
    if (!now.has(key)) now.set(key, { ...item, value: Number.isFinite(item.value) && item.value > 0 ? item.value : 0 });
  }
  for (const [key, item] of now) {
    const at = known.current.findIndex((k) => k.key === key);
    if (at < 0) known.current.push({ ...item, key });
    else known.current[at] = { ...item, key };
  }
  const parts = known.current.map((k, i) => ({ ...k, value: now.get(k.key)?.value ?? 0, gone: !now.has(k.key), tint: k.color ? toneColor(k.color) : chartColor(i) }));
  const ranked = [...parts].sort((a, b) => Number(a.gone) - Number(b.gone) || b.value - a.value);
  const total = parts.reduce((n, p) => n + p.value, 0);
  const picked = parts.find((p) => p.key === hot && !p.gone);

  const roll = useGlide(Object.fromEntries(parts.map((p) => [p.key, [p.value]])), { ms: 620, from: 0, on: seen });
  const head = useGlide({ n: [picked ? picked.value : total] }, { ms: picked ? 280 : 620, from: 0, on: seen });
  const rolling = parts.reduce((n, p) => n + roll[p.key][0], 0) || 1;

  // Rows slide from their old rank to the new one
  const order = ranked.map((p) => p.key).join("\n");
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    list.current?.querySelectorAll<HTMLElement>("[data-key]").forEach((row) => {
      const key = row.dataset.key!, from = tops.current.get(key);
      next.set(key, row.offsetTop);
      if (from !== undefined && from !== row.offsetTop && !prefersReduced()) row.animate([{ transform: `translateY(${from - row.offsetTop}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
    });
    tops.current = next;
  }, [order]);

  const change = delta !== undefined && Number.isFinite(delta) ? delta : null;
  const changeText = change === null ? "" : `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
  const largest = ranked[0] && total > 0 ? ranked[0].label : null;

  return (
    <section ref={root} className={cx("ax ax-card ax-compact-breakdown", className)} aria-labelledby={`${id}-title`} onPointerLeave={() => setHot(null)}>
      <Styles id="compact-breakdown" css={css} />
      <AgentStyles />
      <header><h3 id={`${id}-title`} className="ax-cut" title={title}>{title}</h3>{periods.length > 1 && <SegmentedControl size="sm" variant="tray" aria-label="Period" options={periods.map((p) => ({ value: p.id, label: p.label }))} value={current} onChange={setCurrent} />}</header>
      <div className="ax-compact-breakdown__head" aria-hidden="true">
        <strong>{format(head.n[0])}</strong>
        {change !== null && <span key={changeText} className="ax-compact-breakdown__delta" data-off={!!picked || undefined}><Tag tone={change > 0 ? "green" : change < 0 ? "red" : "gray"}><span className="ax-num">{changeText}</span></Tag></span>}
      </div>
      <div className="ax-compact-breakdown__label ax-cut" aria-hidden="true">{picked ? `${picked.label} · ${share((picked.value / (total || 1)) * 100)}` : totalLabel}</div>
      <p className="ax-sr" role="status">{totalLabel}: {format(total)}{change !== null && `, ${change ? `${change > 0 ? "up" : "down"} ${Math.abs(change)}%` : "no change"} against the previous period`}</p>
      <div className="ax-compact-breakdown__bar" aria-hidden="true">{parts.map((p) => roll[p.key][0] > 0 && <i key={p.key} data-dim={(picked && picked.key !== p.key) || undefined} data-hot={picked?.key === p.key || undefined} onPointerEnter={() => setHot(p.key)} style={{ width: `${(roll[p.key][0] / rolling) * 100}%`, background: p.tint }} />)}</div>
      {!now.size ? <p className="ax-compact-breakdown__empty">Nothing in this period</p> : (
        <ul ref={list} onBlur={() => setHot(null)}>{ranked.map((p) => (
          <li key={p.key} data-key={p.key} aria-hidden={p.gone || undefined}><Fold open={!p.gone}>
            <div className="ax-compact-breakdown__row" tabIndex={0} role="group" aria-label={`${p.label}: ${format(p.value)}, ${share((p.value / (total || 1)) * 100)}`} data-dim={(picked && picked.key !== p.key) || undefined} data-hot={picked?.key === p.key || undefined} onPointerEnter={() => setHot(p.key)} onFocus={() => setHot(p.key)} style={{ "--tint": p.tint } as CSSProperties}>
              <i /><span className="ax-cut" title={p.label}>{p.label}</span><b className="ax-num">{format(roll[p.key][0])}</b><span className="ax-compact-breakdown__share ax-num">{share((roll[p.key][0] / rolling) * 100)}</span>
            </div>
          </Fold></li>
        ))}</ul>
      )}
      {footer !== null && (footer !== undefined || largest) && <footer>{footer ?? <>Largest: <span>{largest}</span></>}</footer>}
    </section>
  );
}

const css = /* css */ `
.ax-compact-breakdown { width: 100%; max-width: 360px; padding: 14px 16px 12px; container-type: inline-size; }
.ax-compact-breakdown header { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 24px; } .ax-compact-breakdown h3 { font-size: 13px; font-weight: 500; }
.ax-compact-breakdown__head { display: flex; flex-wrap: wrap; align-items: center; gap: 0 8px; margin-top: 10px; } .ax-compact-breakdown__head strong { font-size: 26px; line-height: 34px; font-weight: 600; letter-spacing: -.02em; }
.ax-compact-breakdown__delta { animation: ax-pop .24s var(--x-ease); transition: opacity .16s; } .ax-compact-breakdown__delta[data-off] { opacity: .35; }
.ax-compact-breakdown__label { font-size: 12px; color: var(--x-muted); }
.ax-compact-breakdown__bar { display: flex; gap: 2px; height: 16px; margin: 10px 0 6px; padding: 4px 0; } .ax-compact-breakdown__bar i { min-width: 2px; border-radius: 2px; transition: opacity .16s, transform .2s var(--x-ease); } .ax-compact-breakdown__bar i:first-child { border-radius: 4px 2px 2px 4px; } .ax-compact-breakdown__bar i:last-child { border-radius: 2px 4px 4px 2px; } .ax-compact-breakdown__bar [data-dim], .ax-compact-breakdown__row[data-dim] { opacity: .4; } .ax-compact-breakdown__bar [data-hot] { transform: scaleY(1.5); }
.ax-compact-breakdown ul { margin: 0 -8px; }
.ax-compact-breakdown__row { display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 8px; border-radius: var(--x-rs); transition: opacity .16s, background-color .12s; } .ax-compact-breakdown__row[data-hot] { background: var(--x-subtle); } .ax-compact-breakdown__row:focus-visible { outline-offset: -2px !important; }
.ax-compact-breakdown__row > i { width: 8px; height: 8px; border-radius: 2px; flex: none; background: var(--tint); } .ax-compact-breakdown__row b { margin-left: auto; font-weight: 500; } .ax-compact-breakdown__share { width: 34px; flex: none; text-align: right; font-size: 12px; color: var(--x-faint); }
.ax-compact-breakdown__empty { padding: 14px 0; color: var(--x-faint); font-size: 12px; }
.ax-compact-breakdown footer { margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); } .ax-compact-breakdown footer > span { color: var(--x-ink); }
@container (max-width: 217px) { .ax-compact-breakdown__share { display: none; } .ax-compact-breakdown header { flex-wrap: wrap; } }
@media (pointer: coarse) { .ax-compact-breakdown__row { height: 40px; } }
`;
