"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Icon, Mark, Styles, cx, useInView, useOutside, type IconName } from "../lib/core";
import { AgentStyles, Tag, formatCompact, roveKeys, toneColor } from "../lib/agent";
import { chartColor, niceScale, useGlide } from "./trend-chart";

export type UsageMetric = "tokens" | "cost" | "requests";
export type UsageAmounts = Partial<Record<UsageMetric, number>>;
export type UsageModel = {
  id: string;
  name: string;
  /** What it used in the period – cost in dollars */
  usage: UsageAmounts;
  /** What its usage went into, by task kind */
  tasks?: Record<string, UsageAmounts>;
};
export type UsageCompany = { id: string; name: string; logo?: ReactNode; color?: string; models: UsageModel[] };
export type UsageKind = { label: string; color: string; icon?: ReactNode };
export type ModelUsageProps = {
  /** One bar each, in its color, with its logo and name under it */
  companies: UsageCompany[];
  /** The measures to switch between; one alone hides the switch */
  metrics?: UsageMetric[];
  /** The one shown first */
  defaultMetric?: UsageMetric;
  /** The period's name above the total */
  title?: string;
  /** Last period's totals */
  previous?: UsageAmounts;
  /** What last period is called, after "since" */
  since?: string;
  /** Names, colors and icons for task kinds */
  kinds?: Record<string, UsageKind>;
  className?: string;
};

const METRICS: Record<UsageMetric, string> = { tokens: "Tokens", cost: "Cost", requests: "Requests" };
const kind = (label: string, color: string, icon: IconName): UsageKind => ({ label, color, icon: <Icon name={icon} size={14} /> });
const KINDS: Record<string, UsageKind> = {
  search: kind("Search", "blue", "search"), analyze: kind("Analyze", "purple", "target"), code: kind("Code", "teal", "bolt"), test: kind("Test", "green", "shield"),
  plan: kind("Plan", "amber", "list"), read: kind("Read", "gray", "file"), write: kind("Write", "orange", "pencil"), check: kind("Check", "pink", "check"),
};
const HEIGHT = 176;
const valid = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);
const shade = (color: string, i: number) => `color-mix(in srgb, ${color} ${[100, 70, 48, 32][Math.min(i, 3)]}%, var(--x-surface))`;
const compact = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: n >= 1e9 ? 2 : 1 }).format(n);
const show = (n: number, metric: UsageMetric) => (metric === "cost" ? (n >= 1000 ? `$${compact(n)}` : `$${n.toFixed(2)}`) : compact(n));
const percent = (part: number, whole: number) => { const p = (part / (whole || 1)) * 100; return p > 0 && p < 1 ? "<1%" : `${Math.round(p)}%`; };

export function ModelUsage({ companies, metrics = ["tokens", "cost", "requests"], defaultMetric, title = "This week", previous, since = "last week", kinds, className }: ModelUsageProps) {
  const id = useId();
  const root = useRef<HTMLElement>(null), bars = useRef<HTMLDivElement>(null), tabs = useRef<HTMLDivElement>(null);
  const inView = useInView(root);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (inView) setSeen(true); }, [inView]);
  const [picked, setPicked] = useState(defaultMetric ?? metrics[0] ?? "tokens");
  const metric = metrics.includes(picked) ? picked : metrics[0] ?? "tokens";
  const [active, setActive] = useState<number | null>(null);
  const [stop, setStop] = useState(0);
  useOutside(active !== null, root, () => setActive(null));

  // The order comes from the first measure and stays when switching
  const first = metrics[0] ?? "tokens";
  const list = companies.map((c, i) => {
    const tint = c.color ? toneColor(c.color) : chartColor(i);
    const models = [...(c.models ?? [])].sort((a, b) => valid(b.usage?.[first]) - valid(a.usage?.[first])).map((m, k) => ({ ...m, value: valid(m.usage?.[metric]), tint: shade(tint, k) }));
    return { ...c, models, tint, total: models.reduce((n, m) => n + m.value, 0) };
  });
  const total = list.reduce((n, c) => n + c.total, 0);
  const scale = niceScale(0, Math.max(...list.map((c) => c.total), 0) || 1);
  const roll = useGlide({ total: [total] }, { ms: 620, from: 0, on: seen });
  const before = valid(previous?.[metric]), change = before ? Math.round(((total - before) / before) * 100) : null;
  const on = active !== null ? list[active] : undefined;
  const last = useRef(0);
  if (active !== null) last.current = active;

  const named: Record<string, UsageKind> = { ...KINDS, ...kinds };
  const sums = new Map<string, number>();
  for (const c of companies) for (const m of c.models ?? []) for (const [k, amounts] of Object.entries(m.tasks ?? {})) sums.set(k, (sums.get(k) ?? 0) + (!on || on.id === c.id ? valid(amounts?.[metric]) : 0));
  const tasks = [...sums].map(([k, value]) => ({ k, value, ...(named[k] ?? { label: k, color: "gray", icon: undefined }) })).sort((a, b) => b.value - a.value);
  const spent = tasks.reduce((n, t) => n + t.value, 0);
  const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape" && active !== null) { e.stopPropagation(); setActive(null); } else roveKeys(bars, "x")(e); };

  return (
    <section ref={root} className={cx("ax ax-card ax-model-usage", className)} aria-label={`Model usage, ${title}`}>
      <Styles id="model-usage" css={css} />
      <AgentStyles />
      <header>
        <div><h3>{title}</h3><div className="ax-model-usage__total"><strong aria-hidden="true">{show(roll.total[0], metric)}</strong><span className="ax-sr">{show(total, metric)} {METRICS[metric]}</span>
          {change !== null && <Tag tone={change > 0 ? "green" : change < 0 ? "red" : "gray"}><span className="ax-num">{change > 0 ? "+" : change < 0 ? "−" : ""}{Math.abs(change)}%</span></Tag>}{change !== null && <span className="ax-model-usage__since">since {since}</span>}</div></div>
        {metrics.length > 1 && <div ref={tabs} className="ax-model-usage__switch" role="group" aria-label="Measure" onKeyDown={roveKeys(tabs, "x")}>{metrics.map((m) => <button key={m} type="button" data-rove aria-pressed={m === metric} tabIndex={m === metric ? 0 : -1} onClick={() => setPicked(m)}>{METRICS[m] ?? m}</button>)}</div>}
      </header>
      <div className="ax-model-usage__chart" onPointerLeave={(e) => e.pointerType !== "touch" && setActive(null)}>
        <div className="ax-model-usage__axis" aria-hidden="true">{total > 0 && scale.ticks.map((t) => <span key={t} className="ax-num" style={{ bottom: (t / scale.max) * HEIGHT }}>{metric === "cost" && "$"}{formatCompact(t)}</span>)}</div>
        <div className="ax-model-usage__plot">
          {scale.ticks.map((t) => <hr key={t} aria-hidden="true" style={{ bottom: (t / scale.max) * HEIGHT + 32 }} />)}
          <div ref={bars} className="ax-model-usage__bars" data-seen={seen || undefined} role="group" aria-label={`${METRICS[metric]} by company`} onKeyDown={onKeyDown}>{list.map((c, i) => (
            <button key={`${c.id}${i}`} type="button" data-rove tabIndex={i === Math.min(stop, list.length - 1) ? 0 : -1} aria-label={`${c.name}: ${show(c.total, metric)}`} aria-describedby={active === i ? `${id}-card` : undefined} data-dim={(active !== null && active !== i) || undefined} onPointerEnter={() => setActive(i)} onFocus={() => { setStop(i); setActive(i); }} onBlur={() => setActive(null)} onClick={() => setActive(i)}>
              <b className="ax-num" aria-hidden="true">{c.total ? show(c.total, metric) : "0"}</b>
              <span className="ax-model-usage__stack" style={{ animationDelay: `${i * 70}ms` }}>{[...c.models].reverse().map((m, k) => <i key={`${m.id}${k}`} data-on={m.value > 0 || undefined} style={{ height: m.value ? Math.max(2, (m.value / scale.max) * HEIGHT) : 0, background: m.tint }} />)}</span>
              <span className="ax-model-usage__name" data-logo={!!c.logo || undefined}>{c.logo && <Mark name={c.name} size={18}>{c.logo}</Mark>}<span className="ax-cut" title={c.name}>{c.name}</span></span>
            </button>
          ))}</div>
          {!total && <span className="ax-model-usage__empty">No usage {title.charAt(0).toLowerCase() + title.slice(1)}</span>}
          <div id={`${id}-card`} role="tooltip" className="ax-model-usage__card" data-show={!!on || undefined} data-side={last.current >= list.length / 2 ? "left" : "right"} style={{ "--at": `${((last.current + 0.5) / Math.max(1, list.length)) * 100}%` } as CSSProperties}>
            {on && <><div className="ax-model-usage__head">{on.logo && <Mark name={on.name} size={18}>{on.logo}</Mark>}<span className="ax-cut">{on.name}</span><b className="ax-num">{show(on.total, metric)}</b></div>
              {on.models.map((m, k) => <div key={`${m.id}${k}`}><i style={{ background: m.tint }} /><span className="ax-cut">{m.name}</span><b className="ax-num">{show(m.value, metric)}</b><em className="ax-num">{percent(m.value, on.total)}</em></div>)}
              {!on.models.length && <div>No models</div>}</>}
          </div>
        </div>
      </div>
      {tasks.length > 0 && <div className="ax-model-usage__tasks"><h4 id={`${id}-tasks`}>{on ? on.name : "All models"}{" "}<span>went into</span></h4><ul aria-labelledby={`${id}-tasks`}>{tasks.map((t) => (
        <li key={t.k} style={{ "--tint": toneColor(t.color) } as CSSProperties}><span className="ax-model-usage__kind" aria-hidden="true">{t.icon ?? <i />}</span><span className="ax-cut">{t.label}</span><b className="ax-num">{show(t.value, metric)}</b><em className="ax-num">{percent(t.value, spent)}</em></li>
      ))}</ul></div>}
    </section>
  );
}

const css = /* css */ `
.ax-model-usage { width: 100%; padding: 16px; container-type: inline-size; }
.ax-model-usage header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px 16px; } .ax-model-usage h3 { font-size: 13px; font-weight: 400; color: var(--x-muted); }
.ax-model-usage__total { display: flex; flex-wrap: wrap; align-items: center; gap: 0 8px; } .ax-model-usage__total strong { font-size: 26px; line-height: 34px; font-weight: 600; letter-spacing: -.02em; } .ax-model-usage__since { font-size: 12px; color: var(--x-muted); }
.ax-model-usage__switch { display: flex; flex: none; padding: 2px; border-radius: var(--x-r); background: var(--x-subtle); } .ax-model-usage__switch button { flex: 1; height: 22px; padding: 0 9px; border-radius: calc(var(--x-r) - 1px); font-size: 12px; line-height: 22px; text-align: center; color: var(--x-muted); transition: background-color .16s, color .16s; } .ax-model-usage__switch button:hover { color: var(--x-ink); } .ax-model-usage__switch [aria-pressed="true"] { background: var(--x-surface); color: var(--x-ink); box-shadow: var(--x-shadow); }
.ax-model-usage__chart { display: grid; grid-template-columns: auto minmax(0, 1fr); margin-top: 26px; } .ax-model-usage__axis { position: relative; width: 40px; margin-bottom: 32px; font-size: 11px; line-height: 16px; color: var(--x-faint); } .ax-model-usage__axis span { position: absolute; right: 10px; transform: translateY(50%); }
.ax-model-usage__plot { position: relative; height: ${HEIGHT + 32}px; } .ax-model-usage hr { position: absolute; left: 0; right: 0; margin: 0 0 -1px; border: 0; border-top: 1px solid var(--x-border); }
.ax-model-usage__bars { position: absolute; inset: 0; display: flex; } .ax-model-usage__bars > button { position: relative; flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; justify-content: flex-end; border-radius: var(--x-rs); transition: opacity .16s; } .ax-model-usage__bars [data-dim] { opacity: .35; } .ax-model-usage__bars b { margin-top: -18px; font-size: 11px; line-height: 18px; font-weight: 500; text-align: center; color: var(--x-muted); }
.ax-model-usage__stack { display: flex; flex-direction: column; align-items: center; transform: scaleY(0); transform-origin: bottom; } .ax-model-usage__bars[data-seen] .ax-model-usage__stack { transform: none; animation: ax-model-usage-rise .6s var(--x-ease) backwards; }
.ax-model-usage__stack i { width: min(36px, 64%); border-bottom: 0 solid var(--x-surface); background-clip: padding-box !important; transition: height .45s var(--x-ease); } .ax-model-usage__stack i[data-on]:has(~ i[data-on]) { border-bottom-width: 2px; } .ax-model-usage__stack i:first-child, .ax-model-usage__stack i:not([data-on]) + i { border-radius: 4px 4px 0 0; } .ax-model-usage__stack i[data-on] ~ i { border-radius: 0; }
.ax-model-usage__name { display: flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 6px 4px 0; font-size: 12px; color: var(--x-muted); } .ax-model-usage__empty { position: absolute; inset: 0 0 32px; display: grid; place-items: center; font-size: 12px; color: var(--x-faint); }
.ax-model-usage__card { position: absolute; z-index: 5; top: 0; left: calc(var(--at) + 28px); width: 232px; max-width: 60%; padding: 9px 11px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity .14s, visibility .14s; } .ax-model-usage__card[data-side="left"] { left: auto; right: calc(100% - var(--at) + 28px); } .ax-model-usage__card[data-show] { opacity: 1; visibility: visible; }
.ax-model-usage__card > div { display: flex; align-items: center; gap: 7px; line-height: 22px; } .ax-model-usage__card > div:not(.ax-model-usage__head) > .ax-cut { color: var(--x-muted); } .ax-model-usage__card i { width: 8px; height: 8px; flex: none; border-radius: 2px; } .ax-model-usage__head { margin-bottom: 3px; font-weight: 600; } .ax-model-usage :is(b, em) { font-weight: 500; font-style: normal; } .ax-model-usage__card b, .ax-model-usage__tasks b { margin-left: auto; } .ax-model-usage__card em, .ax-model-usage__tasks em { width: 32px; flex: none; text-align: right; color: var(--x-faint); }
.ax-model-usage__tasks { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--x-border); font-size: 12px; } .ax-model-usage h4 { margin-bottom: 4px; font-size: 12px; font-weight: 500; } .ax-model-usage h4 span { font-weight: 400; color: var(--x-muted); } .ax-model-usage ul { display: grid; grid-template-columns: 1fr 1fr; gap: 0 24px; } .ax-model-usage li { display: flex; align-items: center; gap: 8px; min-width: 0; height: 28px; color: var(--x-muted); } .ax-model-usage li b { color: var(--x-ink); }
.ax-model-usage__kind { display: grid; place-items: center; width: 20px; height: 20px; flex: none; border-radius: var(--x-rs); color: var(--tint); background: color-mix(in srgb, var(--tint) 13%, transparent); } .ax-model-usage__kind i { width: 8px; height: 8px; border-radius: 2px; background: currentColor; }
@container (max-width: 420px) { .ax-model-usage header { flex-direction: column; align-items: stretch; } .ax-model-usage__name[data-logo] .ax-cut { display: none; } .ax-model-usage ul { grid-template-columns: 1fr; } .ax-model-usage__card, .ax-model-usage__card[data-side="left"] { left: 0; right: 0; width: auto; max-width: none; } }
@media (pointer: coarse) { .ax-model-usage__switch button { height: 34px; line-height: 34px; } }
@keyframes ax-model-usage-rise { from { transform: scaleY(0); } }
`;
