"use client";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { Live, Mark, Styles, cx, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, curve, formatMoney, toneColor, useBoxes } from "../lib/agent";

export type CascadeItem = {
  id: string;
  /** Id of the tier that settled it – every tier before it saw it too */
  tier: string;
  title?: string;
  /** What came in */
  text?: string;
  /** Where from */
  source?: { name: string; logo?: ReactNode };
  /** The answer it got */
  output?: { name: string; value: string };
};
export type CascadeTier = {
  id: string;
  name: string;
  /** What it does here */
  subtitle?: string;
  /** A model gets a pixel mark from its id, a person the full mark */
  kind?: "model" | "person";
  /** Color of its squares, mark, light and tag – picked in order when left out */
  tone?: "blue" | "purple" | "pink" | "teal" | "orange" | "green";
  /** How long one request takes */
  latencyMs?: number;
  /** What 1,000 requests cost – a person's cost is shown per request */
  costPer1k?: number;
  logo?: ReactNode;
};
export type ModelCascadeProps = {
  /** The latest requests, oldest first – the last one is shown in the input card */
  items: CascadeItem[];
  /** In the order a request goes through them */
  tiers: CascadeTier[];
  /** The tier the sum compares against, as if it took everything – the last model tier by default */
  baseline?: string;
  /** How many of the latest requests are shown and counted */
  window?: number;
  className?: string;
};

const TONES = ["blue", "purple", "pink", "teal", "orange", "green"];
const STRIP = 38;
const time = (ms: number) => (ms < 1000 ? `${ms < 10 ? Number(ms.toFixed(1)) : Math.round(ms)}ms` : ms < 60000 ? `${Number((ms / 1000).toFixed(1))}s` : ms < 3600000 ? `${Math.round(ms / 60000)}m` : `${Number((ms / 3600000).toFixed(1))}h`);
const cash = (n: number) => (n > 0 && n < 0.1 ? `$${Number(n.toPrecision(2))}` : formatMoney(n, "USD"));
/** Every digit is a strip of 0–9 that rolls to its value */
const Roll = ({ text }: { text: string }) => <span className="ax-model-cascade__roll ax-num" aria-hidden="true">{[...text].map((c, i) => (/\d/.test(c) ? <span key={text.length - i} className="ax-model-cascade__digit"><span style={{ transform: `translateY(${-c}em)` }}>{"0123456789"}</span></span> : <span key={text.length - i}>{c}</span>))}</span>;

export function ModelCascade({ items, tiers: given, baseline, window: size = 120, className }: ModelCascadeProps) {
  const root = useRef<HTMLDivElement>(null);
  const width = useWidth(root, 760);
  const tiers = given.filter((t, i) => given.findIndex((o) => o.id === t.id) === i);
  const boxes = useBoxes(root, [tiers.length, width < 640, items.at(-1)?.id]);
  const level = (item: CascadeItem) => tiers.findIndex((t) => t.id === item.tier);
  const list = items.filter((m, i) => level(m) >= 0 && items.findIndex((o) => o.id === m.id) === i).slice(-Math.max(1, Math.floor(size) || 120));
  const now = list.at(-1), reached = now ? level(now) : -1;
  const color = (i: number) => (tiers[i]?.tone === "teal" ? "var(--aui-teal, #1a9e96)" : toneColor(tiers[i]?.tone ?? TONES[i % TONES.length]));
  const settled = tiers.map((t) => list.filter((m) => m.tier === t.id));

  // Every tier up to the one that settled a request was paid for it
  const num = (n?: number) => (n !== undefined && Number.isFinite(n) ? Math.max(0, n) : 0);
  const cost = list.reduce((sum, m) => sum + tiers.slice(0, level(m) + 1).reduce((s, t) => s + num(t.costPer1k) / 1000, 0), 0);
  const base = tiers.find((t) => t.id === baseline) ?? tiers.findLast((t) => t.kind !== "person") ?? tiers.at(-1);
  const alone = (num(base?.costPer1k) / 1000) * list.length, saved = alone - cost, share = alone > 0 ? Math.round((Math.abs(saved) / alone) * 100) : 0;

  // One size of square in every tier, as large as the fullest strip allows
  const strip = Math.max(80, (width < 640 ? width - 28 : width * 0.62 - 40) - 24), most = Math.max(1, ...settled.map((s) => s.length));
  let square = 11;
  while (square > 3 && Math.floor((strip + 2) / (square + 2)) * Math.floor((STRIP + 2) / (square + 2)) < most) square--;
  const rows = Math.max(1, Math.floor((STRIP + 2) / (square + 2)));
  const side = width >= 640, from = boxes.in;
  const links = tiers.map((t, i) => {
    const b = boxes[t.id], a = i ? boxes[tiers[i - 1].id] : from;
    if (!a || !b) return null;
    const x = b.x + b.w / 2;
    return !i && side ? curve(a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2, "x") : `M${x} ${a.y + a.h}L${x} ${b.y}`;
  });
  const around = (id: string) => {
    const b = boxes[id];
    if (!b) return [];
    const m = b.x + b.w / 2, r = 10, B = b.y + b.h, R = b.x + b.w;
    return [`M${m} ${b.y}H${b.x + r}Q${b.x} ${b.y} ${b.x} ${b.y + r}V${B - r}Q${b.x} ${B} ${b.x + r} ${B}H${m}`, `M${m} ${b.y}H${R - r}Q${R} ${b.y} ${R} ${b.y + r}V${B - r}Q${R} ${B} ${R - r} ${B}H${m}`];
  };
  const sum = !base || !alone ? `${cash(cost)} for ${list.length} requests` : `${cash(cost)} for ${list.length} requests, ${saved >= 0 ? `${cash(saved)} or ${share}% less` : `${cash(-saved)} or ${share}% more`} than with ${base.name} alone`;

  return (
    <section className={cx("ax ax-card ax-model-cascade", className)} aria-label="Model cascade">
      <Styles id="model-cascade" css={css} /><AgentStyles />
      <Live>{now ? `${tiers[reached].name} answered ${now.title ?? now.id}${now.output ? `: ${now.output.name} ${now.output.value}` : ""}` : ""}</Live>
      <div ref={root} className="ax-model-cascade__flow" data-side={side || undefined}>
        <svg className="ax-model-cascade__lines" aria-hidden="true">
          {links.map((d, i) => d && <path key={i} d={d} />)}
          {now && tiers.slice(0, reached + 1).map((t, i) => links[i] && <g key={`${now.id}${t.id}`} style={{ "--c": color(i), "--at": `${i * 0.85}s` } as CSSProperties}><path d={links[i]!} pathLength={1} className="ax-model-cascade__light" />{around(t.id).map((d, k) => <path key={k} d={d} pathLength={1} className="ax-model-cascade__light ax-model-cascade__around" />)}</g>)}
        </svg>
        <div className="ax-model-cascade__in" data-node="in">
          {now ? <>
            <p className="ax-model-cascade__source" key={`s${now.id}`}>{now.source && <>{now.source.logo ? <span className="ax-model-cascade__logo">{now.source.logo}</span> : <Mark name={now.source.name} size={16} />}<span className="ax-cut">{now.source.name}</span></>}<span className="ax-muted">Newest</span></p>
            <b className="ax-cut" dir="auto" key={`t${now.id}`} title={now.title}>{now.title ?? now.id}</b>
            {now.text && <p className="ax-model-cascade__text" dir="auto" key={`x${now.id}`}>{now.text}</p>}
            <p className="ax-model-cascade__out" key={`o${now.id}`} style={{ "--c": color(reached), "--at": `${reached * 0.85 + 0.6}s` } as CSSProperties}><span className="ax-cut" title={now.output && `${now.output.name}: ${now.output.value}`}>{now.output ? <><span className="ax-muted">{now.output.name}</span> {now.output.value}</> : <span className="ax-muted">No answer kept</span>}</span><span className="ax-model-cascade__tag ax-cut">{tiers[reached].name}</span></p>
          </> : <p className="ax-muted">No requests yet</p>}
        </div>
        <ol className="ax-model-cascade__tiers">
          {tiers.map((t, i) => {
            const n = settled[i].length, pct = list.length ? Math.round((n / list.length) * 100) : 0, cost = t.costPer1k === undefined ? undefined : t.kind === "person" ? `${cash(num(t.costPer1k) / 1000)} each` : `${cash(num(t.costPer1k))} per 1k`;
            return (
              <li key={t.id} data-node={t.id} style={{ "--c": color(i) } as CSSProperties}>
                {now && i <= reached && <i key={now.id} className="ax-model-cascade__tint" style={{ "--at": `${i * 0.85 + 0.3}s` } as CSSProperties} aria-hidden="true" />}
                <div className="ax-model-cascade__top">{t.logo ? <span className="ax-model-cascade__logo" style={{ width: 22, height: 22 }}>{t.logo}</span> : t.kind === "person" ? <PixelMark id="you" color={color(i)} size={22} /> : <PixelMark key={i === reached ? now?.id : "idle"} id={t.id} color={color(i)} size={22} active={i === reached} />}
                  <span className="ax-model-cascade__name"><b className="ax-cut" title={t.name}>{t.name}</b>{t.subtitle && <span className="ax-cut" title={t.subtitle}>{t.subtitle}</span>}</span>
                  <span className="ax-model-cascade__facts">{t.latencyMs !== undefined && <span title="Time for one request"><span className="ax-sr">Time for one request: </span>{time(num(t.latencyMs))}</span>}{cost && <span title={t.kind === "person" ? "Cost of one request" : "Cost of 1,000 requests"}><span className="ax-sr">Cost: </span>{cost}</span>}</span>
                  <span className="ax-model-cascade__share"><Roll text={`${pct}%`} /><span className="ax-sr">{pct}% of requests, {n} in all</span></span></div>
                <div className="ax-model-cascade__strip" aria-hidden="true" style={{ height: STRIP, gridTemplateRows: `repeat(${rows}, ${square}px)`, gridAutoColumns: square }}>{settled[i].map((m) => <i key={m.id} data-new={m === now || undefined} style={{ "--at": `${i * 0.85 + 0.5}s` } as CSSProperties} />)}</div>
              </li>
            );
          })}
        </ol>
      </div>
      <footer className="ax-model-cascade__foot"><span className="ax-sr">{sum}</span><span aria-hidden="true"><Roll text={cash(cost)} /> for {list.length} requests</span>{alone > 0 && <span aria-hidden="true" data-good={saved >= 0 || undefined}><b><Roll text={cash(Math.abs(saved))} /> {saved >= 0 ? "saved" : "more"}</b> <span className="ax-muted">against {base!.name} alone, {share}%</span></span>}</footer>
    </section>
  );
}

const css = /* css */ `
.ax-model-cascade { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-model-cascade__flow { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; padding: 14px; } .ax-model-cascade__flow[data-side] { grid-template-columns: minmax(0, 32fr) minmax(0, 62fr); gap: 6%; align-items: center; }
.ax-model-cascade__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; } .ax-model-cascade__lines path { fill: none; stroke: var(--x-border2); stroke-width: 1.25; } .ax-model-cascade__lines .ax-model-cascade__light { stroke: var(--c); stroke-width: 2; stroke-linecap: round; stroke-dasharray: .3 2; stroke-dashoffset: .31; opacity: 0; animation: ax-model-cascade-light .45s var(--at) ease-in-out both; } .ax-model-cascade__lines .ax-model-cascade__around { animation-delay: calc(var(--at) + .3s); animation-duration: .7s; } @keyframes ax-model-cascade-light { 0% { stroke-dashoffset: .31; opacity: 0; } 20%, 80% { opacity: 1; } 100% { stroke-dashoffset: -1; opacity: 0; } }
.ax-model-cascade__in { display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; padding: 12px; border-radius: 10px; box-shadow: 0 0 0 1px var(--x-border), var(--x-shadow); background: var(--x-surface); } .ax-model-cascade__in > * { animation: ax-model-cascade-swap .45s var(--x-ease) backwards; } .ax-model-cascade__in > :nth-child(2) { animation-delay: 70ms; } .ax-model-cascade__in > :nth-child(3) { animation-delay: 140ms; } @keyframes ax-model-cascade-swap { from { opacity: 0; filter: blur(4px); transform: translateY(5px); } }
.ax-model-cascade__source { display: flex; align-items: center; gap: 7px; font-size: 12px; } .ax-model-cascade__source > .ax-muted { margin-left: auto; } .ax-model-cascade__in b { font-size: 13px; font-weight: 500; } .ax-model-cascade__text { min-height: 54px; font-size: 12px; line-height: 18px; color: var(--x-muted); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.ax-model-cascade__in > .ax-model-cascade__out { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 9px; border-top: 1px solid var(--x-border); font-size: 12px; animation-delay: var(--at); } .ax-model-cascade__tag { flex: none; max-width: 50%; padding: 0 7px; border-radius: 6px; line-height: 20px; color: color-mix(in srgb, var(--c) 82%, var(--x-ink)); background: color-mix(in srgb, var(--c) 13%, transparent); }
.ax-model-cascade__logo { display: grid; width: 16px; height: 16px; flex: none; } .ax-model-cascade__logo > * { width: 100%; height: 100%; }
.ax-model-cascade__tiers { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; list-style: none; } .ax-model-cascade__tiers li { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 11px 12px; border-radius: 10px; background: var(--x-subtle); overflow: hidden; } .ax-model-cascade__tiers li > * { position: relative; }
.ax-model-cascade__tiers li > .ax-model-cascade__tint { position: absolute; inset: 0; background: color-mix(in srgb, var(--c) 9%, transparent); opacity: 0; animation: ax-model-cascade-tint 1.3s var(--at) ease both; } @keyframes ax-model-cascade-tint { 0%, 100% { opacity: 0; } 40% { opacity: 1; } }
.ax-model-cascade__top { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; column-gap: 10px; } .ax-model-cascade__name { display: grid; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-model-cascade__name b { font-size: 13px; line-height: 18px; font-weight: 500; color: var(--x-ink); } .ax-model-cascade__facts { display: flex; gap: 10px; font-size: 12px; color: var(--x-muted); white-space: nowrap; font-variant-numeric: tabular-nums; } .ax-model-cascade__share { min-width: 38px; text-align: right; font-size: 15px; font-weight: 600; }
.ax-model-cascade__strip { display: grid; grid-auto-flow: column; justify-content: start; align-content: start; gap: 2px; overflow: hidden; } .ax-model-cascade__strip i { border-radius: 2px; background: var(--c); opacity: .75; } .ax-model-cascade__strip [data-new] { opacity: 1; animation: ax-model-cascade-land .5s var(--at) var(--x-ease) backwards; } @keyframes ax-model-cascade-land { from { opacity: 0; transform: translateX(26px); } }
.ax-model-cascade__roll { display: inline-flex; line-height: 1; vertical-align: baseline; } .ax-model-cascade__digit { display: inline-block; height: 1em; overflow: hidden; } .ax-model-cascade__digit > span { display: block; width: 1ch; word-break: break-all; white-space: normal; line-height: 1em; transition: transform .6s var(--x-ease); }
.ax-model-cascade__foot { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 14px; padding: 11px 14px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); } .ax-model-cascade__foot b { font-weight: 500; color: var(--x-ink); } .ax-model-cascade__foot [data-good] b { color: var(--x-green); }
@container (max-width: 519.9px) { .ax-model-cascade__top { grid-template-columns: auto minmax(0, 1fr) auto; } .ax-model-cascade__facts { grid-column: 2; grid-row: 2; } .ax-model-cascade__share { grid-column: 3; grid-row: 1; } }
`;
