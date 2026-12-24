"use client";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, formatCompact, formatMoney, toneColor } from "../lib/agent";
import { Icon, Mark, Styles, cx, prefersReduced, useControllable, useLatest, useWidth } from "../lib/core";
import { Popover } from "./popover";
import { SegmentedControl } from "./segmented-control";

type Unit = "tokens" | "cost";
export type TokenApp = { name: string; path?: string; icon?: ReactNode; color?: string; tile?: string };
export type TokenSource = {
  id: string;
  label: string;
  /** Picks the icon and the color */
  kind?: "system" | "user" | "agent" | "tool" | "file" | "memory";
  color?: string;
  /** A photo, for a person */
  avatar?: string;
  /** Up to three show as overlapping logos, the rest of `total` as +N */
  apps?: TokenApp[];
  total?: number;
  /** The extension printed on the page */
  file?: string;
};
export type TokenModel = { id: string; label: string; logo?: ReactNode; /** Blended $ per million tokens */ price?: number; color?: string };
export type TokenOutcome = { id: string; label: string; tone?: "delivered" | "retried" | "wasted"; color?: string };
export type TokenLink = { from: string; to: string; tokens: number; /** By default the tokens at the model's price */ cost?: number };
export type TokenFlowProps = {
  sources: TokenSource[];
  models: TokenModel[];
  outcomes: TokenOutcome[];
  /** From a source to a model, or from a model to an outcome; the same pair twice is added up */
  links: TokenLink[];
  /** The last run's totals: the head compares with them once the run is done */
  previous?: { tokens?: number; cost?: number };
  /** What the widths and the big number show */
  unit?: Unit;
  defaultUnit?: Unit;
  onUnitChange?: (unit: Unit) => void;
  /** The run is still going */
  streaming?: boolean;
  title?: string;
  /** The diagram's height in px; it grows with crowded columns */
  height?: number;
  className?: string;
};

type Card = { id: string; key: string; label: string; col: number; color: string; soft?: boolean; source?: TokenSource; model?: TokenModel; outcome?: TokenOutcome };
type Flow = { key: string; from: string; to: string; tokens: number; cost: number };
const KIND = { system: "gray", user: "blue", agent: "purple", tool: "orange", file: "var(--aui-cyan, #1aa5c9)", memory: "green" };
const END = { delivered: { color: "green", icon: "check", word: "Delivered" }, retried: { color: "orange", icon: "refresh", word: "Retried" }, wasted: { color: "red", icon: "close", word: "Wasted" } } as const;
const money = (n: number) => formatMoney(n), GAP = 10;

/** Eases every number toward its target by the clock, so the bands and the numbers move together */
function useEased(target: Record<string, number>) {
  const [shown, setShown] = useState(target);
  const now = useRef(target);
  const sign = JSON.stringify(target);
  useEffect(() => {
    if (prefersReduced()) { now.current = target; setShown(target); return; }
    let frame = 0, last = performance.now();
    const step = (time: number) => {
      const k = 1 - Math.exp(-(time - last) / 130);
      last = time;
      let moving = false;
      const next: Record<string, number> = {};
      for (const key in target) { const from = now.current[key] ?? 0, gap = target[key] - from; next[key] = Math.abs(gap) <= Math.abs(target[key]) * 0.002 + 1e-7 ? target[key] : ((moving = true), from + gap * k); }
      now.current = next;
      setShown(next);
      if (moving) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [sign]); // eslint-disable-line react-hooks/exhaustive-deps
  return shown;
}

export function TokenFlow({ sources, models, outcomes, links, previous, unit: unitProp, defaultUnit = "tokens", onUnitChange, streaming, title = "Token flow", height = 400, className }: TokenFlowProps) {
  const uid = useId().replace(/[^\w-]/g, "");
  const [unit, setUnit] = useControllable<Unit>(unitProp, defaultUnit, onUnitChange);
  const [lit, setLit] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [band, setBand] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box, 720), narrow = width < 600, tiny = width < 420;

  const { cards, flows } = useMemo(() => {
    const once = <T extends { id: string }>(list: T[]) => list.filter((x, i) => list.findIndex((y) => y.id === x.id) === i);
    const cards: Card[] = [
      ...once(sources).map((s) => ({ id: s.id, key: `0/${s.id}`, label: s.label, col: 0, source: s, color: s.color ? toneColor(s.color) : `var(--ui-tflc-k-${s.kind ?? "system"}, ${toneColor(KIND[s.kind ?? "system"])})` })),
      ...once(models).map((m) => ({ id: m.id, key: `1/${m.id}`, label: m.label, col: 1, model: m, soft: !m.color, color: m.color ? toneColor(m.color) : "var(--x-faint)" })),
      ...once(outcomes).map((o) => ({ id: o.id, key: `2/${o.id}`, label: o.label, col: 2, outcome: o, color: toneColor(o.color ?? END[o.tone ?? "delivered"].color) })),
    ];
    const sum = new Map<string, Flow>();
    for (const l of links) {
      const tokens = Number.isFinite(l.tokens) ? Math.max(0, l.tokens) : 0;
      const model = models.find((m) => m.id === l.to) && sources.some((s) => s.id === l.from) ? l.to : models.some((m) => m.id === l.from) && outcomes.some((o) => o.id === l.to) ? l.from : null;
      if (model === null || !tokens) continue;
      const from = model === l.to ? `0/${l.from}` : `1/${l.from}`, to = model === l.to ? `1/${l.to}` : `2/${l.to}`, key = `${from}>${to}`;
      const cost = l.cost ?? (tokens * (models.find((m) => m.id === model)!.price ?? 0)) / 1e6, old = sum.get(key);
      sum.set(key, { key, from, to, tokens: tokens + (old?.tokens ?? 0), cost: (Number.isFinite(cost) ? cost : 0) + (old?.cost ?? 0) });
    }
    return { cards, flows: [...sum.values()] };
  }, [sources, models, outcomes, links]);

  const target: Record<string, number> = {};
  for (const f of flows) { target[`w ${f.key}`] = f[unit]; target[`t ${f.key}`] = f.tokens; target[`c ${f.key}`] = f.cost; }
  const eased = useEased(target);
  const value = (f: Flow, what: "w" | "t" | "c" = "w") => eased[`${what} ${f.key}`] ?? 0;
  const total = (key: string, what: "w" | "t" | "c") => { let into = 0, out = 0; for (const f of flows) { if (f.to === key) into += value(f, what); if (f.from === key) out += value(f, what); } return Math.max(into, out); };

  // One scale for all columns: the largest that still fits each of them, however small some cards are
  const columns = [0, 1, 2].map((c) => cards.filter((card) => card.col === c));
  const least = (n: number) => (n > 7 ? 30 : tiny ? 54 : narrow ? 40 : 48);
  const H = Math.max(Number.isFinite(height) ? height : 400, ...columns.map((c) => c.length * (least(c.length) + GAP) - GAP));
  const size = (card: Card, k: number) => Math.max(least(columns[card.col].length), total(card.key, "w") * k);
  let low = 0, high = H / Math.max(1e-9, ...cards.map((c) => total(c.key, "w")));
  for (let i = 0; i < 24; i++) { const k = (low + high) / 2; if (columns.every((c) => c.reduce((s, card) => s + size(card, k) + GAP, -GAP) <= H)) low = k; else high = k; }
  const cw = narrow ? Math.max(62, width * 0.23) : Math.min(196, width * 0.25), left = [0, (width - cw) / 2, width - cw];
  const place: Record<string, { y: number; h: number }> = {};
  for (const c of columns) { const tall = c.reduce((s, card) => s + size(card, low) + GAP, -GAP); let y = (H - tall) / 2; for (const card of c) { place[card.key] = { y, h: size(card, low) }; y += place[card.key].h + GAP; } }

  const side = (key: string, end: "from" | "to") => flows.filter((f) => f[end] === key).sort((a, b) => { const o = end === "from" ? "to" : "from"; return place[a[o]].y - place[b[o]].y; });
  const offset = (f: Flow, end: "from" | "to") => { const list = side(f[end], end), all = list.reduce((s, x) => s + value(x) * low, 0), p = place[f[end]]; let y = p.y + (p.h - all) / 2; for (const x of list) { if (x === f) break; y += value(x) * low; } return y; };
  const card = (key: string) => cards.find((c) => c.key === key)!;
  const drawn = flows.map((f) => {
    const w = Math.max(1.5, value(f) * low), a = card(f.from), b = card(f.to), x1 = left[a.col] + cw, x2 = left[b.col], y1 = offset(f, "from"), y2 = offset(f, "to"), m = (x1 + x2) / 2;
    return { f, a, b, x: m, y: (y1 + y2 + w) / 2, d: `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}V${y2 + w}C${m} ${y2 + w} ${m} ${y1 + w} ${x1} ${y1 + w}Z`, x1, x2 };
  });

  const focus = open ?? lit;
  const near = (f: Flow) => (band ? f.key === band : !focus || f.from === focus || f.to === focus);
  const bright = (key: string) => (!focus && !band) || key === focus || flows.some((f) => (f.from === key || f.to === key) && near(f));
  // Every model counts once, by its larger side
  const sum = (what: "t" | "c") => columns[1].reduce((s, c) => s + total(c.key, what), 0);
  const all = sum(unit === "tokens" ? "t" : "c"), before = previous?.[unit];
  const change = !streaming && before && before > 0 ? Math.round((all / before - 1) * 100) : null;
  const show = (tokens: number, cost: number) => (unit === "tokens" ? formatCompact(Math.round(tokens)) : money(cost));

  const keys = (e: KeyboardEvent, c: Card) => {
    const list = columns[c.col], at = list.indexOf(c), step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    let to: Card | undefined;
    if (step) { const mid = place[c.key].y + place[c.key].h / 2; to = columns[c.col + step]?.toSorted((a, b) => Math.abs(place[a.key].y + place[a.key].h / 2 - mid) - Math.abs(place[b.key].y + place[b.key].h / 2 - mid))[0]; }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") to = list[at + (e.key === "ArrowUp" ? -1 : 1)];
    else if (e.key === "Home") to = cards[0];
    else if (e.key === "End") to = cards.at(-1);
    else return;
    e.preventDefault();
    if (to) { setOpen(null); box.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(to.key)}"]`)?.focus(); }
  };
  const release = useLatest(() => { setLit(null); setBand(null); });
  useEffect(() => { const esc = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") release.current(); }; document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc); }, [release]);

  const tag = drawn.find((d) => d.f.key === band);
  return (
    <section className={cx("ax ax-card ax-token-flow", className)} aria-label={title} data-streaming={streaming || undefined}>
      <Styles id="token-flow" css={css} /><AgentStyles />
      <header>
        <div><div className="ax-cut ax-token-flow__title" title={title}>{title}</div><div className="ax-num ax-token-flow__total"><b>{show(all, all)}</b>{unit === "tokens" && <span className="ax-muted">tokens</span>}{change !== null && <Tag tone={change > 0 ? "red" : change < 0 ? "green" : "gray"}>{change > 0 ? "+" : change < 0 ? "−" : "±"}{Math.abs(change)}% <span className="ax-token-flow__vs">vs last run</span></Tag>}</div></div>
        <SegmentedControl aria-label="Show" variant="tray" size="sm" value={unit} onChange={(u) => setUnit(u as Unit)} options={[{ value: "tokens", label: "Tokens" }, { value: "cost", label: "$", ariaLabel: "Cost in dollars" }]} />
      </header>
      <div ref={box} className="ax-token-flow__box" style={{ height: H }} data-narrow={narrow || undefined} data-tiny={tiny || undefined}>
        {!flows.length && <p className="ax-muted ax-token-flow__empty">No tokens yet.</p>}
        <svg width={width} height={H} aria-hidden="true">
          <defs>
            {drawn.map(({ f, a, b, x1, x2 }, i) => <linearGradient key={f.key} id={`${uid}g${i}`} gradientUnits="userSpaceOnUse" x1={x1} x2={x2}><stop style={{ stopColor: a.color }} stopOpacity={a.soft ? 0.16 : 0.42} /><stop offset="1" style={{ stopColor: b.color }} stopOpacity={b.soft ? 0.16 : 0.42} /></linearGradient>)}
            <clipPath id={`${uid}c`}>{drawn.map(({ f, d }) => <path key={f.key} d={d} />)}</clipPath>
            <linearGradient id={`${uid}w`}><stop stopColor="var(--x-surface)" stopOpacity="0" /><stop offset=".5" stopColor="var(--x-surface)" stopOpacity=".55" /><stop offset="1" stopColor="var(--x-surface)" stopOpacity="0" /></linearGradient>
          </defs>
          {drawn.map(({ f, d }, i) => <path key={f.key} d={d} fill={`url(#${uid}g${i})`} className="ax-token-flow__band" data-dim={!near(f) || undefined} onPointerEnter={() => setBand(f.key)} onPointerLeave={() => setBand(null)} />)}
          <g clipPath={`url(#${uid}c)`} pointerEvents="none"><rect className="ax-token-flow__wave" width={width * 0.4} height={H} fill={`url(#${uid}w)`} style={{ "--go": `${width}px` } as CSSProperties} /></g>
        </svg>
        <ul>
          {cards.map((c) => {
            const p = place[c.key], tokens = total(c.key, "t"), cost = total(c.key, "c"), whole = sum(unit === "tokens" ? "t" : "c"), share = whole ? Math.round(((unit === "tokens" ? tokens : cost) / whole) * 100) : 0;
            const into = side(c.key, "to"), out = side(c.key, "from"), line = columns[c.col].length > 7, price = c.model?.price !== undefined ? `$${+(c.model.price / 1000).toPrecision(2)} / 1K` : null;
            const list = (flows: Flow[], end: "from" | "to") => flows.map((f) => `${card(f[end]).label} ${show(f.tokens, f.cost)}`).join(", ");
            return (
              <li key={c.key} style={{ left: left[c.col], top: p.y, width: cw, height: p.h, "--tone": c.color } as CSSProperties}>
                <button type="button" data-card={c.key} data-line={line || undefined} data-model={c.col === 1 || undefined} data-dim={!bright(c.key) || undefined} aria-haspopup="dialog" aria-expanded={open === c.key} title={open ? undefined : c.label}
                  aria-label={`${c.label}, ${formatCompact(Math.round(tokens))} tokens, ${money(cost)}, ${share}% of all${price ? `, ${price}` : ""}${out.length ? ` - to ${list(out, "to")}` : into.length ? ` - from ${list(into, "from")}` : ""}`}
                  onPointerEnter={() => setLit(c.key)} onPointerLeave={() => setLit(null)} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setLit(c.key); }} onBlur={() => setLit(null)} onKeyDown={(e) => keys(e, c)} onClick={() => setOpen(open === c.key ? null : c.key)}>
                  <Face card={c} active={streaming} small={line || narrow} />
                  <span className="ax-token-flow__text"><span className="ax-cut">{c.label}</span><span className="ax-num ax-cut">{show(tokens, cost)}{!narrow && !line && <i>{share}%</i>}</span></span>
                </button>
                <Popover open={open === c.key} onClose={() => setOpen(null)} focusOnOpen={false} width={248} side={c.col === 1 ? "bottom" : c.col ? "left" : "right"} aria-label={c.label}>
                  <div className="ax-token-flow__details">
                    <b>{c.label}</b>
                    <dl className="ax-num"><dt>Tokens</dt><dd>{Math.round(tokens).toLocaleString("en-US")}</dd><dt>Cost</dt><dd>{money(cost)}</dd><dt>Share</dt><dd>{share}%</dd>{price && <><dt>Price</dt><dd>{price}</dd></>}</dl>
                    {[["In from", into, "from"], ["Out to", out, "to"]].map(([word, fs, end]) => !!(fs as Flow[]).length && <dl key={word as string} className="ax-num"><dt className="ax-token-flow__way">{word as string}</dt>{(fs as Flow[]).map((f) => <div key={f.key}><dt><i style={{ background: card(f[end as "from"]).color }} /><span className="ax-cut">{card(f[end as "from"]).label}</span></dt><dd>{show(f.tokens, f.cost)}</dd></div>)}</dl>)}
                  </div>
                </Popover>
              </li>
            );
          })}
        </ul>
        {tag && <span className="ax-token-flow__tag ax-num" aria-hidden="true" style={{ left: tag.x, top: tag.y }}>{show(tag.f.tokens, tag.f.cost)}<small>{tag.a.label} → {tag.b.label}</small></span>}
      </div>
    </section>
  );
}

function Face({ card: c, active, small }: { card: Card; active?: boolean; small: boolean }) {
  const px = small ? 20 : 26, s = c.source;
  if (c.model) return <span className="ax-token-flow__logo" style={{ width: px, height: px }}>{c.model.logo ?? <Mark name={c.label} size={px} />}</span>;
  if (c.outcome) return <span className="ax-token-flow__icon" style={{ width: px, height: px }}><Icon name={END[c.outcome.tone ?? "delivered"].icon} size={small ? 12 : 14} /><span className="ax-sr">{END[c.outcome.tone ?? "delivered"].word}</span></span>;
  if (s?.avatar) return <img className="ax-token-flow__photo" src={s.avatar} alt="" width={px} height={px} />;
  if (s?.apps?.length) {
    const shown = s.apps.slice(0, small ? 1 : 3), more = Math.max(s.total ?? 0, s.apps.length) - shown.length;
    return <span className="ax-token-flow__apps">{shown.map((a) => <span key={a.name} title={a.name} style={{ background: a.tile }}>{a.icon ?? (a.path ? <svg viewBox="0 0 24 24" width="12" height="12" style={{ fill: a.color ?? "#1b1f24" }}><path d={a.path} /></svg> : <Mark name={a.name} color={a.color} size={20} />)}</span>)}{more > 0 && !small && <em className="ax-num">+{more}</em>}</span>;
  }
  if (s?.kind === "agent") return <PixelMark id={s.id} color={s.color ?? "purple"} size={small ? 16 : 20} active={active} />;
  return <span className="ax-token-flow__icon" style={{ width: px, height: px }}>{s?.file ? <small>{s.file.replace(/^\./, "").slice(0, 4)}</small> : <Icon name={({ system: "settings", user: "user", tool: "bolt", file: "file", memory: "list" } as const)[s?.kind as "system"] ?? "settings"} size={small ? 12 : 14} />}</span>;
}

const css = /* css */ `
.ax-token-flow { width: 100%; padding: 14px 16px 16px; }
.ax-token-flow header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; } .ax-token-flow header > :first-child { min-width: 0; } .ax-token-flow header > :last-child { flex: none; } .ax-token-flow__title { font-weight: 500; }
.ax-token-flow__total { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 7px; } .ax-token-flow__total b { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; } .ax-token-flow__total .ax-tag { align-self: center; } .ax-token-flow__vs { opacity: .8; }
.ax-token-flow__box { position: relative; } .ax-token-flow__box > svg { position: absolute; inset: 0; } .ax-token-flow__empty { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; }
.ax-token-flow__band { transition: opacity .2s; } .ax-token-flow__band[data-dim] { opacity: .16; }
.ax-token-flow__wave { animation: ax-token-flow-wave 5.5s ease-in-out infinite; } [data-streaming] .ax-token-flow__wave { animation-duration: 2.4s; }
.ax-token-flow__box li { position: absolute; }
.ax-token-flow__box li > button { display: flex; align-items: center; gap: 9px; width: 100%; height: 100%; padding: 0 10px; border-radius: 10px; background: color-mix(in srgb, var(--tone) 7%, var(--x-surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 26%, var(--x-border)); transition: opacity .2s, box-shadow .15s; } .ax-token-flow__box li > button:is(:hover, [aria-expanded="true"]) { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 60%, var(--x-border2)); } .ax-token-flow__box li > button[data-dim] { opacity: .35; }
.ax-token-flow__text { min-width: 0; flex: 1; font-size: 12px; line-height: 17px; } .ax-token-flow__text > * { display: block; } .ax-token-flow__text > :first-child { font-weight: 500; font-size: 12.5px; } .ax-token-flow__text > :last-child { color: var(--x-muted); } .ax-token-flow__text i { margin-left: 6px; font-style: normal; color: var(--x-faint); }
[data-line] .ax-token-flow__text { display: flex; gap: 8px; } [data-line] .ax-token-flow__text > :first-child { flex: 1; }
.ax-token-flow__icon { display: grid; place-items: center; flex: none; border-radius: 7px; color: var(--tone); background: color-mix(in srgb, var(--tone) 15%, transparent); } .ax-token-flow__icon small { font-size: 8px; font-weight: 700; text-transform: uppercase; }
.ax-token-flow__logo { display: grid; place-items: center; flex: none; } .ax-token-flow__photo { flex: none; border-radius: 50%; object-fit: cover; }
.ax-token-flow__apps { display: flex; align-items: center; flex: none; } .ax-token-flow__apps > span { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 7px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); overflow: hidden; } .ax-token-flow__apps > span + span { margin-left: -9px; } .ax-token-flow__apps em { margin-left: 4px; font-size: 11px; font-style: normal; color: var(--x-muted); }
[data-narrow] li > button { gap: 6px; padding: 0 6px; } [data-narrow] button:not([data-model]) .ax-token-flow__text > :first-child { display: none; } [data-narrow] .ax-token-flow__text { font-size: 11.5px; line-height: 15px; } [data-narrow] .ax-token-flow__text > :first-child { font-size: 11.5px; }
[data-tiny] button:not([data-line]) { flex-direction: column; justify-content: center; gap: 2px; padding: 0 4px; text-align: center; } [data-tiny] button:not([data-line]) .ax-token-flow__text { flex: none; width: 100%; }
[data-tiny] button[data-line] .ax-token-flow__text > :first-child { display: none; }
.ax-token-flow__tag { position: absolute; z-index: 1; transform: translate(-50%, -50%); padding: 4px 9px; border-radius: 8px; background: var(--x-ink); color: var(--x-surface); font-size: 12px; line-height: 16px; font-weight: 600; text-align: center; white-space: nowrap; pointer-events: none; } .ax-token-flow__tag small { display: block; font-size: 11px; font-weight: 400; opacity: .75; }
.ax-token-flow__details { font-size: 12px; line-height: 19px; } .ax-token-flow__details b { font-size: 13px; font-weight: 600; } .ax-token-flow__details dl { display: grid; gap: 2px; margin: 6px 0 0; } .ax-token-flow__details dl:first-of-type { grid-template-columns: auto auto; } .ax-token-flow__details dt { min-width: 0; color: var(--x-muted); } .ax-token-flow__details dd { margin: 0; text-align: right; font-weight: 500; } .ax-token-flow__details div { display: flex; justify-content: space-between; gap: 10px; } .ax-token-flow__details div dt { display: flex; align-items: center; gap: 6px; color: var(--x-ink); } .ax-token-flow__details i { width: 7px; height: 7px; flex: none; border-radius: 2px; }
.ax-token-flow__way { margin-top: 4px; padding-top: 6px; border-top: 1px solid var(--x-border); }
@keyframes ax-token-flow-wave { 0% { transform: translateX(-45%); opacity: 0; } 25% { opacity: 1; } 60% { opacity: 1; } 85%, 100% { transform: translateX(var(--go)); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ax-token-flow__wave { display: none; } }
`;
