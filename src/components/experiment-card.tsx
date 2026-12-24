"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AxButton, Fold, Icon, Styles, cx, useControllable, useOutside } from "../lib/core";
import { AgentStyles, Tag, formatCompact, roveKeys, toneColor } from "../lib/agent";
import { SegmentedControl } from "./segmented-control";
import { chartColor, useGlide } from "./trend-chart";

export type ExperimentTone = "red" | "amber" | "green" | "blue" | "violet" | "gray";
export type ExperimentMetric = {
  id: string;
  label: string;
  format?: (n: number) => string;
  lowerIsBetter?: boolean;
};
export type ExperimentVariant = {
  id: string;
  /** The short letter in the badge */
  key: string;
  name: string;
  /** One number per metric id */
  values: Record<string, number>;
  /** What the others are measured against – the first one when none is marked */
  control?: boolean;
  visitors?: number;
  /** Confidence in percent per metric id, from your stats engine */
  confidence?: Record<string, number>;
  color?: string;
};
export type ExperimentCardProps = {
  /** Name of the experiment */
  title: string;
  variants: ExperimentVariant[];
  /** The switch above the rows; no switch with a single metric */
  metrics: ExperimentMetric[];
  /** Controlled metric id */
  metric?: string;
  defaultMetric?: string;
  onMetricChange?: (id: string) => void;
  /** Controlled id of the picked variant */
  winner?: string | null;
  defaultWinner?: string | null;
  /** Called when a variant is picked, or null when the pick is taken back */
  onWinnerChange?: (id: string | null) => void;
  /** The tag under the title */
  status?: { label: string; tone?: ExperimentTone };
  /** Short text next to the status, e.g. "Day 9 of 14" */
  note?: string;
  /** The button in the last row once a winner is picked */
  action?: { label: string | ((variant: ExperimentVariant) => string); onClick: (variant: ExperimentVariant) => void };
  /** The last row while nothing is hovered or picked */
  hint?: ReactNode;
  /** Hover opens under the mouse; taps and the keyboard always toggle */
  trigger?: "hover" | "click";
  /** Controlled open state */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
};

export function ExperimentCard({ title, variants, metrics, metric, defaultMetric, onMetricChange, winner, defaultWinner = null, onWinnerChange, status, note, action, hint = "Pick a winner", trigger = "hover", open, defaultOpen = false, onOpenChange, className }: ExperimentCardProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null), head = useRef<HTMLButtonElement>(null), rows = useRef<HTMLDivElement>(null);
  const [metricId, setMetric] = useControllable(metric, defaultMetric ?? metrics[0]?.id ?? "", onMetricChange);
  const [picked, setPicked] = useControllable<string | null>(winner, defaultWinner, onWinnerChange);
  const [isOpen, setOpen] = useControllable(open, defaultOpen, onOpenChange);
  const [hot, setHot] = useState<string | null>(null);
  const [stop, setStop] = useState(0);
  // Opened by a click or the keyboard: stays when the mouse leaves
  const pinned = useRef(defaultOpen);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (next: boolean, pin = next) => { clearTimeout(timer.current); pinned.current = pin; if (next !== isOpen) setOpen(next); if (!next) setHot(null); };
  useOutside(isOpen, root, () => change(false));

  const shown = metrics.find((m) => m.id === metricId) ?? metrics[0];
  const format = shown?.format ?? formatCompact;
  const value = (v: ExperimentVariant) => { const n = shown ? v.values?.[shown.id] : NaN; return Number.isFinite(n) ? n : 0; };
  const control = variants.find((v) => v.control) ?? variants[0];
  const base = control ? value(control) : 0;
  const lift = (v: ExperimentVariant) => (v === control || !base ? null : ((value(v) - base) / Math.abs(base)) * 100);
  const good = (n: number) => (shown?.lowerIsBetter ? n < 0 : n > 0);
  const percent = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}%`;
  const leader = variants.reduce<ExperimentVariant | undefined>((best, v) => (!best || (shown?.lowerIsBetter ? value(v) < value(best) : value(v) > value(best)) ? v : best), undefined);
  const leadLift = leader ? lift(leader) : null;
  const max = Math.max(1e-9, ...variants.map(value));
  const roll = useGlide({ value: variants.map(value), size: variants.map((v) => Math.max(0, value(v)) / max), lift: variants.map((v) => lift(v) ?? 0) });
  const tint = (v: ExperimentVariant) => (v.color ? toneColor(v.color) : v === control ? "var(--x-faint)" : chartColor(variants.filter((x) => x !== control).indexOf(v)));

  const won = variants.find((v) => v.id === picked), over = variants.find((v) => v.id === hot);
  const facts = (v: ExperimentVariant) => [v === control ? "Baseline" : Number.isFinite(v.confidence?.[shown?.id ?? ""]) && `${v.confidence![shown!.id]}% confidence`, Number.isFinite(v.visitors) && `${v.visitors!.toLocaleString("en-US")} visitors`].filter(Boolean).join(" · ");
  const pick = (v: ExperimentVariant) => setPicked(picked === v.id ? null : v.id);
  const pointer = (on: boolean) => (e: PointerEvent) => {
    if (trigger !== "hover" || e.pointerType !== "mouse") return;
    clearTimeout(timer.current);
    if (!on) setHot(null);
    if (on !== isOpen && !pinned.current) timer.current = setTimeout(() => change(on, false), on ? 80 : 160);
  };
  const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape" && isOpen) { e.stopPropagation(); change(false); head.current?.focus(); } };

  return (
    <div ref={root} className={cx("ax ax-card ax-experiment-card", className)} data-open={isOpen || undefined} onPointerEnter={pointer(true)} onPointerLeave={pointer(false)} onKeyDown={onKeyDown}>
      <Styles id="experiment-card" css={css} />
      <AgentStyles />
      <button ref={head} type="button" className="ax-experiment-card__head" aria-expanded={isOpen} aria-controls={`${id}-body`} onClick={() => change(!(isOpen && pinned.current))}
        aria-label={[title, status?.label, note, leader && shown && (leader === control || leadLift === null ? `${leader.key} (baseline) is ahead in ${shown.label}` : `${leader.key} is ahead in ${shown.label}, ${percent(leadLift)}`)].filter(Boolean).join(", ")}>
        <span className="ax-experiment-card__text">
          <strong className="ax-cut" title={title}>{title}</strong>
          <span className="ax-experiment-card__meta">{status && <Tag tone={status.tone === "violet" ? "purple" : status.tone}>{status.label}</Tag>}{note && <span className="ax-experiment-card__note ax-cut">{note}</span>}</span>
        </span>
        <span className="ax-experiment-card__mini" aria-hidden="true">{variants.map((v, i) => <span key={i} data-dim={(over && over !== v) || undefined} data-hot={over === v || undefined}><i style={{ height: `${Math.max(6, roll.size[i] * 100)}%`, background: tint(v) }} /></span>)}</span>
      </button>
      <Fold open={isOpen} id={`${id}-body`}>
        <div className="ax-experiment-card__body">
          {metrics.length > 1 && <SegmentedControl size="sm" variant="tray" fullWidth aria-label="Metric" options={metrics.map((m) => ({ value: m.id, label: m.label }))} value={shown?.id} onChange={setMetric} />}
          <div ref={rows} role="radiogroup" aria-label="Winner" className="ax-experiment-card__rows" onKeyDown={roveKeys(rows)} onPointerLeave={() => setHot(null)}>
            {variants.map((v, i) => { const on = picked === v.id, delta = lift(v); return (
              <button key={i} type="button" role="radio" aria-checked={on} data-rove tabIndex={i === Math.min(stop, variants.length - 1) ? 0 : -1} data-dim={(over && over !== v) || undefined} onFocus={() => { setStop(i); setHot(v.id); }} onBlur={() => setHot(null)} onPointerEnter={(e) => e.pointerType === "mouse" && setHot(v.id)} onClick={() => pick(v)} style={{ "--tint": tint(v) } as CSSProperties}
                aria-label={`${v.key}, ${v.name}: ${format(value(v))}, ${delta === null ? (v === control ? "baseline" : "no change known") : `${percent(delta)} against the baseline`}`}>
                <span className="ax-experiment-card__key" data-on={on || undefined}>{on ? <Icon name="check" size={13} strokeWidth={2.5} /> : v.key}</span>
                <span className="ax-experiment-card__main"><span className="ax-experiment-card__line"><span className="ax-cut" title={v.name}>{v.name}</span><b className="ax-num">{format(roll.value[i])}</b></span><span className="ax-experiment-card__track"><i style={{ width: `${roll.size[i] * 100}%` }} /></span></span>
                <span className="ax-experiment-card__lift ax-num" data-tone={delta === null || Math.abs(delta) < 0.05 ? undefined : good(delta) ? "good" : "bad"}>{delta === null ? (v === control ? "Base" : "–") : percent(roll.lift[i])}</span>
              </button>
            ); })}
          </div>
          <div className="ax-experiment-card__foot">
            <span role="status" className="ax-cut">{over ? facts(over) || over.name : won ? `${won.key} is the winner` : hint}</span>
            {won && action && <AxButton key={won.id} tone="primary" onClick={() => action.onClick(won)}>{typeof action.label === "function" ? action.label(won) : action.label}</AxButton>}
          </div>
        </div>
      </Fold>
    </div>
  );
}

const css = /* css */ `
.ax-experiment-card { width: 100%; max-width: 340px; container-type: inline-size; }
.ax-experiment-card__head { display: flex; align-items: center; justify-content: space-between; gap: 14px; width: 100%; padding: 12px 14px; border-radius: inherit; text-align: left; } .ax-experiment-card__text { min-width: 0; } .ax-experiment-card__text strong { display: block; font-weight: 600; } .ax-experiment-card__meta { display: flex; align-items: center; gap: 8px; min-height: 20px; margin-top: 4px; } .ax-experiment-card__note { font-size: 12px; color: var(--x-muted); }
.ax-experiment-card__mini { display: flex; align-items: flex-end; gap: 3px; height: 34px; flex: none; } .ax-experiment-card__mini > span { display: flex; align-items: flex-end; width: 8px; height: 100%; transition: width .24s var(--x-ease), opacity .16s; } .ax-experiment-card__mini [data-hot] { width: 16px; } .ax-experiment-card__mini [data-dim], .ax-experiment-card__rows [data-dim] { opacity: .42; } .ax-experiment-card__mini i { width: 100%; border-radius: 3px 3px 0 0; }
.ax-experiment-card__body { padding: 2px 14px 12px; } .ax-experiment-card__rows { margin: 8px -8px 0; }
.ax-experiment-card__rows button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 7px 8px; border-radius: var(--x-r); transition: opacity .16s, background-color .12s; } .ax-experiment-card__rows button:hover { background: var(--x-subtle); } .ax-experiment-card__rows button:focus-visible { outline-offset: -2px; }
.ax-experiment-card__key { display: grid; place-items: center; width: 22px; height: 22px; flex: none; border-radius: var(--x-rs); font-size: 12px; font-weight: 600; line-height: 1; color: color-mix(in srgb, var(--tint) 75%, var(--x-ink)); background: color-mix(in srgb, var(--tint) 15%, transparent); transition: background-color .16s; } .ax-experiment-card__key[data-on] { background: var(--x-green); color: var(--x-surface); } .ax-experiment-card__key svg { animation: ax-pop .22s var(--x-ease); }
.ax-experiment-card__main { flex: 1; min-width: 0; } .ax-experiment-card__line { display: flex; justify-content: space-between; gap: 10px; } .ax-experiment-card__line b { font-weight: 600; } .ax-experiment-card__track { display: block; height: 4px; margin-top: 3px; border-radius: 2px; background: color-mix(in srgb, var(--tint) 14%, transparent); } .ax-experiment-card__track i { display: block; height: 100%; border-radius: 2px; background: var(--tint); }
.ax-experiment-card__lift { width: 50px; flex: none; text-align: right; font-size: 12px; color: var(--x-faint); } .ax-experiment-card__lift[data-tone="good"] { color: color-mix(in srgb, var(--x-green) 80%, var(--x-ink)); } .ax-experiment-card__lift[data-tone="bad"] { color: color-mix(in srgb, var(--x-red) 80%, var(--x-ink)); }
.ax-experiment-card__foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 39px; margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); } .ax-experiment-card__foot .ax-btn { animation: ax-pop .24s var(--x-ease); }
@container (max-width: 300px) { .ax-experiment-card__note { display: none; } .ax-experiment-card__lift { width: 44px; } .ax-experiment-card__rows button { gap: 8px; } }
@media (pointer: coarse) { .ax-experiment-card__rows button { padding: 11px 8px; } }
`;
