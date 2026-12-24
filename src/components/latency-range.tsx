"use client";
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Live, Styles, cx, moveIndex, useWidth } from "../lib/core";
import { clamp } from "../lib/agent";

export type LatencyPoint = {
  /** Unique – it keeps the bar in place as new hours come in */
  label: string;
  /** Milliseconds */
  p50: number;
  p95: number;
  runs?: number;
};
export type LatencyRangeProps = {
  /** Oldest first, the last one is now */
  points: LatencyPoint[];
  /** The p95 to stay under, in ms */
  target?: number;
  title?: string;
  /** A small mark before the title – a pulse by default */
  icon?: ReactNode;
  actionLabel?: string;
  /** Shows the button on the top right */
  onAction?: () => void;
  formatMs?: (ms: number) => string;
  className?: string;
};

const SLOT = 20, HEIGHT = 150;
const time = (ms: number) => (ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`);

export function LatencyRange({ points, target, title = "Latency Range", icon, actionLabel = "Open", onAction, formatMs = time, className }: LatencyRangeProps) {
  const uid = useId();
  const chart = useRef<HTMLDivElement>(null);
  const width = useWidth(chart, 420);
  const [at, setAt] = useState<string | null>(null);

  const list = points.filter((p, i) => Number.isFinite(p.p50) && Number.isFinite(p.p95) && points.findIndex((o) => o.label === p.label) === i).map((p) => ({ ...p, p50: Math.max(0, Math.min(p.p50, p.p95)), p95: Math.max(p.p50, p.p95) }));
  // As many hours as fit, plus one that fades out at the left edge
  const shown = list.slice(-Math.max(2, Math.floor((width - 44) / SLOT) + 1)), now = list.at(-1);
  const picked = shown.find((p) => p.label === at);
  const peak = Math.max(1, ...shown.map((p) => p.p95), (target ?? 0) * 1.1);
  const step = [1, 2, 2.5, 5, 10].map((n) => n * 10 ** Math.floor(Math.log10(peak / 2))).find((n) => n * 3 >= peak) ?? peak;
  const top = step * 3, y = (ms: number) => HEIGHT - (clamp(ms, 0, top) / top) * HEIGHT;
  const over = target === undefined ? 0 : shown.filter((p) => p.p95 > target).length;
  const say = (p: LatencyPoint) => `${p.label}${p === now ? ", now" : ""}: p50 ${formatMs(p.p50)}, p95 ${formatMs(p.p95)}${p.runs !== undefined ? `, ${p.runs.toLocaleString("en-US")} runs` : ""}${target !== undefined && p.p95 > target ? ", above the target" : ""}`;

  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape" && at !== null) { event.stopPropagation(); return setAt(null); }
    if (/Up|Down/.test(event.key)) return;
    const i = picked ? shown.indexOf(picked) : event.key === "ArrowLeft" ? shown.length : shown.length - 1, next = moveIndex(event.key, i, shown.length);
    if (next !== null) { event.preventDefault(); setAt(shown[next].label); }
  };
  const big = picked ?? now;
  const every = Math.ceil(26 / SLOT) * (shown.length > 14 ? 2 : 1);

  return (
    <section className={cx("ax ax-card ax-latency-range", className)} aria-label={title}>
      <Styles id="latency-range" css={css} />
      <header className="ax-latency-range__head">
        <span className="ax-latency-range__icon" aria-hidden="true">{icon ?? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h4l3-7 4 14 3-7h4" /></svg>}</span>
        <h3 className="ax-cut" title={title}>{title}</h3>
        {onAction && <AxButton onClick={onAction}>{actionLabel}</AxButton>}
      </header>
      {!now || !big ? <p className="ax-latency-range__empty">No runs measured yet</p> : (
        <div className="ax-latency-range__grid">
          <dl className="ax-latency-range__now" data-over={(target !== undefined && big.p95 > target) || undefined}>
            <div><dt>{picked && picked !== now ? picked.label : "Now"} · p95</dt><dd className="ax-num">{formatMs(big.p95)}</dd></div>
            <div><dt>p50</dt><dd className="ax-num">{formatMs(big.p50)}</dd></div>
            {big.runs !== undefined && <div><dt>Runs</dt><dd className="ax-num">{big.runs.toLocaleString("en-US")}</dd></div>}
            {target !== undefined && <div className="ax-latency-range__verdict">{picked ? (big.p95 > target ? `${formatMs(big.p95 - target)} above target` : "Within target") : over ? `${over} of ${shown.length} hours above target` : "Always within target"}</div>}
          </dl>
          <div ref={chart} className="ax-latency-range__chart" tabIndex={0} role="group" aria-label={`${title}, p50 to p95 per hour. Use the arrow keys to walk the hours`} aria-describedby={picked && `${uid}d`} data-picked={!!picked || undefined} onKeyDown={keys} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}>
            <div className="ax-latency-range__plot" style={{ height: HEIGHT }}>
              {[1, 2, 3].map((n) => <span key={n} className="ax-latency-range__rule" style={{ top: y(step * n) }}>{(target === undefined || Math.abs(y(target) - 9 - (y(step * n) + 9)) > 13) && <i className="ax-num">{formatMs(step * n)}</i>}</span>)}
              {target !== undefined && <span className="ax-latency-range__target" style={{ transform: `translateY(${y(target)}px)` }}><i>Target</i></span>}
              {shown.map((p, i) => {
                const last = p === now, high = Math.max(last ? 14 : 8, y(p.p50) - y(p.p95)), from = Math.min(y(p.p95), HEIGHT - high), cut = target === undefined ? 0 : clamp(y(target) - from, 0, high);
                return (
                  <span key={p.label} className="ax-latency-range__slot" data-at={p === picked || undefined} style={{ width: SLOT, transform: `translateX(${(i - shown.length) * SLOT}px)` }} onPointerEnter={() => setAt(p.label)} onPointerDown={() => setAt(p.label)}>
                    <i data-now={last || undefined} style={{ height: high, transform: `translateY(${from}px)`, "--cut": `${p.p95 > (target ?? Infinity) ? cut : 0}px`, "--i": shown.length - i } as CSSProperties} />
                  </span>
                );
              })}
            </div>
            <div className="ax-latency-range__labels ax-num" aria-hidden="true">{shown.map((p, i) => ((shown.length - 1 - i) % every === 0 || p === picked) && <span key={p.label} data-at={p === picked || p === now || undefined} style={{ width: SLOT, transform: `translateX(${(i - shown.length) * SLOT}px)` }}>{p.label}</span>)}</div>
            <span id={`${uid}d`} className="ax-sr">{picked && say(picked)}</span>
          </div>
        </div>
      )}
      <Live>{picked ? say(picked) : ""}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-latency-range { --pink: var(--aui-pink, #e0559b); --orange: var(--aui-orange, #e8703a); width: 100%; container-type: inline-size; padding: 10px 14px 12px; }
.ax-latency-range__head { display: flex; align-items: center; gap: 8px; min-height: 28px; } .ax-latency-range__head h3 { font-size: 13px; font-weight: 600; } .ax-latency-range__head .ax-btn { margin: 0 -8px 0 auto; font-size: 12px; }
.ax-latency-range__icon { display: grid; width: 16px; height: 16px; flex: none; color: var(--pink); } .ax-latency-range__icon > * { width: 100%; height: 100%; }
.ax-latency-range__empty { padding: 40px 0; text-align: center; color: var(--x-muted); }
.ax-latency-range__grid { display: grid; grid-template-columns: 118px minmax(0, 1fr); gap: 20px; margin-top: 10px; }
.ax-latency-range__now { display: grid; align-content: start; gap: 8px; } .ax-latency-range__now dt { font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-latency-range__now dd { font-size: 15px; font-weight: 500; }
.ax-latency-range__now > :first-child dd { font-size: 30px; line-height: 36px; font-weight: 600; letter-spacing: -.02em; color: var(--x-blue); } .ax-latency-range__now[data-over] > :first-child dd { color: var(--pink); } .ax-latency-range__verdict { font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-latency-range__chart { position: relative; min-width: 0; border-radius: 4px; overflow: hidden; padding-top: 8px; touch-action: pan-y; }
.ax-latency-range__plot { position: relative; mask-image: linear-gradient(90deg, transparent, #000 34px); }
.ax-latency-range__rule { position: absolute; left: 0; right: 0; height: 1px; background: var(--x-border); } .ax-latency-range__rule i { position: absolute; right: 0; top: 2px; font: 400 11px/14px inherit; font-style: normal; font-size: 11px; line-height: 14px; color: var(--x-faint); }
.ax-latency-range__target { position: absolute; z-index: 1; left: 0; right: 0; top: 0; height: 0; border-top: 1px dashed var(--pink); transition: transform .5s var(--x-ease); pointer-events: none; } .ax-latency-range__target i { position: absolute; right: 0; bottom: 2px; font-style: normal; font-size: 11px; line-height: 14px; color: var(--pink); }
.ax-latency-range__slot { position: absolute; left: calc(100% - 40px); top: 0; bottom: 0; transition: transform .5s var(--x-ease), opacity .2s; }
.ax-latency-range__slot i { position: absolute; left: 6px; width: 8px; border-radius: 4px; background: linear-gradient(var(--orange), var(--pink)) 0 0 / 100% var(--cut) no-repeat, color-mix(in srgb, var(--x-ink) 26%, transparent); transition: transform .5s var(--x-ease), height .5s var(--x-ease); animation: ax-latency-range-grow .5s calc(var(--i) * 14ms) var(--x-ease) backwards; } @keyframes ax-latency-range-grow { from { clip-path: inset(50% 0); } }
.ax-latency-range__slot i[data-now] { left: 3px; width: 14px; border-radius: 7px; background: linear-gradient(var(--orange), var(--pink)) 0 0 / 100% var(--cut) no-repeat, var(--x-blue); }
[data-picked] .ax-latency-range__slot:not([data-at]) { opacity: .35; }
.ax-latency-range__labels { position: relative; height: 20px; font-size: 11px; line-height: 20px; color: var(--x-faint); } .ax-latency-range__labels span { position: absolute; left: calc(100% - 40px); text-align: center; white-space: nowrap; transition: transform .5s var(--x-ease); } .ax-latency-range__labels [data-at] { color: var(--x-ink); }
@container (max-width: 399.9px) { .ax-latency-range__grid { grid-template-columns: 88px minmax(0, 1fr); gap: 10px; } .ax-latency-range__now > :first-child dd { font-size: 24px; } }
`;
