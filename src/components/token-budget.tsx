"use client";
import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, Tag, clamp, formatCompact } from "../lib/agent";
import { AxButton, Styles, cx, useWidth } from "../lib/core";

export type BudgetRun = { id: string; tokens: number; /** Id of its model */ model?: string; label?: string };
export type BudgetModel = { id: string; name: string; color?: string };
export type TokenBudgetProps = {
  /** Oldest first, the last one is the latest */
  runs: BudgetRun[];
  /** Tokens per run to stay under */
  limit: number;
  /** The bars' colors and the legend */
  models?: BudgetModel[];
  title?: string;
  /** A small mark before the title; a coin by default */
  icon?: ReactNode;
  actionLabel?: string;
  /** Shows the button on the top right */
  onAction?: () => void;
  /** Formats every count */
  formatTokens?: (n: number) => string;
  className?: string;
};

const H = 116;
const COLORS = ["var(--x-green)", "var(--aui-teal, #14a3a3)", "var(--x-purple)", "var(--x-amber)", "var(--x-blue)"];
const short = (n: number) => formatCompact(n >= 1000 && n < 999_500 ? Math.round(n / 1000) * 1000 : n).replace("K", "k");

export function TokenBudget({ runs, limit, models = [], title = "Token Budget", icon, actionLabel = "Open", onAction, formatTokens = short, className }: TokenBudgetProps) {
  const id = useId();
  const plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 420);
  const [at, setAt] = useState<number | null>(null);
  const known = useRef(new Set(runs.map((r) => r.id)));

  const list = runs.filter((r, i) => Number.isFinite(r.tokens) && r.tokens >= 0 && runs.findIndex((o) => o.id === r.id) === i);
  const max = Number.isFinite(limit) && limit > 0 ? limit : 0;
  const average = list.length ? list.reduce((sum, r) => sum + r.tokens, 0) / list.length : 0;
  const over = max ? list.filter((r) => r.tokens > max).length : 0;
  const sorted = list.map((r) => r.tokens).sort((a, b) => a - b);
  // Room above the usual runs and the limit, not above one outlier
  const top = Math.max(sorted[Math.floor((sorted.length - 1) * 0.9)] ?? 0, max, 1) * 1.18;
  const y = (n: number) => (Math.min(n, top) / top) * H;
  const color = (model?: string) => { const i = models.findIndex((m) => m.id === model); return i < 0 ? "var(--x-faint)" : models[i].color ?? `var(--ui-tbgc-c${i % 5}, ${COLORS[i % 5]})`; };
  const pitch = clamp(width / Math.max(1, list.length), 9, 24), bar = Math.min(14, pitch - 3);
  const fits = Math.floor(width / pitch);
  const picked = at === null ? undefined : list[at];
  const model = (r: BudgetRun) => models.find((m) => m.id === r.model)?.name;
  const say = (r: BudgetRun) => [r.label ?? r.id, model(r), `${formatTokens(r.tokens)} tokens`, max && r.tokens > max ? `${formatTokens(r.tokens - max)} over` : ""].filter(Boolean).join(" · ");
  const first = Math.max(0, list.length - fits);
  const pick = (i: number) => setAt(clamp(i, first, list.length - 1));

  return (
    <section className={cx("ax ax-card ax-token-budget", className)} aria-label={title}>
      <Styles id="token-budget" css={css} /><AgentStyles />
      <header>
        <span className="ax-token-budget__icon" aria-hidden="true">{icon ?? <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75"><ellipse cx="12" cy="7" rx="7" ry="3.5" /><path d="M5 7v10c0 1.9 3.1 3.5 7 3.5s7-1.6 7-3.5V7M5 12c0 1.9 3.1 3.5 7 3.5s7-1.6 7-3.5" /></svg>}</span>
        <b className="ax-cut" title={title}>{title}</b>{onAction && <AxButton onClick={onAction}>{actionLabel}</AxButton>}
      </header>
      <div className="ax-token-budget__top">
        <div className="ax-num"><strong>{list.length ? formatTokens(average) : "–"}</strong><span className="ax-muted">avg per run</span></div>
        {max > 0 && <Tag className="ax-num ax-token-budget__limit">Limit {formatTokens(max)}</Tag>}
      </div>
      <div className="ax-token-budget__chart">
        {max > 0 && <span className="ax-num ax-token-budget__scale" aria-hidden="true" style={{ bottom: y(max) }}>{formatTokens(max)}</span>}
        <div ref={plot} className="ax-token-budget__plot" data-picked={picked ? "" : undefined} data-more={first > 0 || undefined} role="group" aria-roledescription="bar chart" tabIndex={list.length ? 0 : -1} aria-label={`Tokens of the last ${list.length} runs, arrow keys walk them`} aria-describedby={id} dir="ltr"
          onFocus={(e) => { if (at === null && e.target.matches(":focus-visible")) pick(list.length - 1); }} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), i = list.length - 1 - Math.floor((r.right - e.clientX) / (((r.width || 1) / width) * pitch)); setAt(i >= first && i < list.length ? i : null); }}
          onKeyDown={(e) => { const now = at ?? list.length, to = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: first, End: list.length - 1 }[e.key]; if (to !== undefined && list.length) { e.preventDefault(); pick(to); } else if (e.key === "Escape" && at !== null) { e.stopPropagation(); setAt(null); } }}>
          {!list.length && <span className="ax-muted ax-token-budget__empty">No runs yet</span>}
          {list.map((r, i) => (
            <span key={r.id} className="ax-token-budget__bar" data-new={!known.current.has(r.id) || undefined} data-on={i === at || undefined} style={{ width: bar, transform: `translateX(${width - (list.length - i) * pitch + (pitch - bar) / 2}px)`, "--tone": color(r.model), opacity: i < first ? 0 : undefined } as CSSProperties}>
              <i style={{ height: Math.max(2, max ? Math.min(y(r.tokens), y(max)) : y(r.tokens)) }} />{max > 0 && <i data-over style={{ height: Math.max(0, y(r.tokens) - y(max)) }} />}{r.tokens > top && <u />}
            </span>
          ))}
          {max > 0 && <span className="ax-token-budget__line" style={{ bottom: y(max) }} />}
        </div>
      </div>
      <footer className="ax-num">
        {picked ? <span className="ax-cut" aria-hidden="true">{say(picked)}</span> : <>
          <span className="ax-token-budget__legend">{(models.length > 4 ? models.slice(0, 3) : models).map((m) => <span key={m.id}><i style={{ background: color(m.id) }} />{m.name}</span>)}{models.length > 4 && <span className="ax-muted">+{models.length - 3}</span>}</span>
          <span className="ax-muted">{over ? `${over} of ${list.length} over` : list.length ? "All under the limit" : ""}</span>
        </>}
      </footer>
      <span id={id} className="ax-sr" aria-live="polite">{picked ? say(picked) : `Average ${formatTokens(average)} tokens per run, ${over} of ${list.length} over the limit`}</span>
    </section>
  );
}

const css = /* css */ `
.ax-token-budget { width: 100%; container-type: inline-size; padding: 10px 14px 12px; --pink: var(--ui-tbgc-pink, var(--aui-pink, #e0559b)); }
.ax-token-budget header { display: flex; align-items: center; gap: 8px; height: 28px; } .ax-token-budget header b { font-weight: 500; } .ax-token-budget header .ax-btn { margin-left: auto; margin-right: -6px; } .ax-token-budget__icon { display: inline-grid; color: var(--x-green); }
.ax-token-budget__top { display: flex; align-items: center; justify-content: space-between; margin: 8px 0 12px; } .ax-token-budget__top strong { margin-right: 7px; font-size: 26px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; }
.ax-token-budget__chart { position: relative; padding-left: 42px; } .ax-token-budget__scale { position: absolute; left: 0; width: 36px; margin-bottom: -7px; font-size: 11px; line-height: 14px; text-align: right; color: var(--pink); transition: bottom .5s var(--x-ease); }
.ax-token-budget__plot { position: relative; height: ${H}px; overflow: hidden; border-bottom: 1px solid var(--x-border2); } .ax-token-budget__plot[data-more] { -webkit-mask: linear-gradient(90deg, transparent, #000 44px); mask: linear-gradient(90deg, transparent, #000 44px); } .ax-token-budget__plot:focus-visible { border-radius: 4px; }
.ax-token-budget__bar { position: absolute; left: 0; bottom: 0; display: flex; flex-direction: column-reverse; transition: transform .5s var(--x-ease), opacity .2s; } [data-picked] > .ax-token-budget__bar:not([data-on]) { opacity: .3; }
.ax-token-budget__bar i { display: block; background: var(--tone); transition: height .5s var(--x-ease); } .ax-token-budget__bar i[data-over] { background: var(--pink); } .ax-token-budget__bar { border-radius: 3px 3px 0 0; overflow: hidden; } .ax-token-budget__bar { animation: ax-token-budget-grow .6s var(--x-ease); }
.ax-token-budget__bar u { position: absolute; left: -2px; right: -2px; top: 9px; height: 3px; background: var(--x-surface); transform: skewY(-14deg); }
.ax-token-budget__line { position: absolute; left: 0; right: 0; height: 0; border-top: 1.5px dashed var(--pink); transition: bottom .5s var(--x-ease); pointer-events: none; } .ax-token-budget__empty { display: grid; place-items: center; height: 100%; }
.ax-token-budget footer { display: flex; justify-content: space-between; gap: 14px; height: 20px; margin-top: 10px; font-size: 12px; white-space: nowrap; } .ax-token-budget__legend { display: flex; flex-wrap: wrap; gap: 0 12px; height: 20px; overflow: hidden; } .ax-token-budget__legend > span { display: inline-flex; align-items: center; gap: 6px; } .ax-token-budget__legend i { width: 8px; height: 8px; border-radius: 2.5px; }
@keyframes ax-token-budget-grow { from { clip-path: inset(100% 0 0); } to { clip-path: inset(0); } }
@container (max-width: 420px) { .ax-token-budget__limit { display: none; } }
`;
