"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Live, Mark, Styles, cx, useControllable, useReducedMotion, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, clamp, curve, useBoxes } from "../lib/agent";

export type GateDecision = {
  id: string;
  /** How sure the model was, 0–1 */
  score: number;
  /** Known afterwards; leave it out while unknown */
  correct?: boolean;
  title?: string;
  text?: string;
  source?: { name: string; logo?: ReactNode };
  /** The model's typed answer */
  output?: { name: string; value: string };
};
export type ConfidenceGateRoute = { label: string; via?: string; logo?: ReactNode };
export type ConfidenceGateProps = {
  /** Oldest first; the last one shows in the input card */
  decisions: GateDecision[];
  model?: { id?: string; name: string; subtitle?: string };
  /** Where a decision at or above the line goes */
  auto?: ConfidenceGateRoute;
  /** Who looks at one below it */
  review?: ConfidenceGateRoute;
  /** 0–1, in steps of 0.01 */
  threshold?: number;
  defaultThreshold?: number;
  onThresholdChange?: (threshold: number) => void;
  /** The lowest score on the scale */
  min?: number;
  /** How many of the latest decisions are shown and counted */
  window?: number;
  /** Extra class on the root */
  className?: string;
};

const PLOT = 112;
const score = (n: number) => (Number.isFinite(n) ? clamp(n, 0, 1) : 0);
const percent = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "–");
const Person = () => <svg viewBox="0 0 12 12" width="18" height="18" aria-hidden="true" style={{ color: "var(--review)" }}><path d="M2 .4v11.200M6 .4v11.200M10 .4v11.200" stroke="currentColor" strokeWidth="3.400" strokeDasharray="3.400 .5" /></svg>;
const Bolt = () => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style={{ color: "var(--x-blue)" }}><path fill="currentColor" d="M13.500 2.500L4.500 13.500h6l-1 8 9-11h-6z" /></svg>;

export function ConfidenceGate({ decisions: given, model = { name: "Model" }, auto = { label: "On its own" }, review = { label: "Human review" }, threshold: thresholdProp, defaultThreshold = 0.85, onThresholdChange, min: minProp = 0.5, window: size = 80, className }: ConfidenceGateProps) {
  const root = useRef<HTMLDivElement>(null), plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 320), calm = useReducedMotion();
  const min = clamp(Number.isFinite(minProp) ? minProp : 0.5, 0, 0.95);
  const [raw, setLine] = useControllable(thresholdProp, defaultThreshold, onThresholdChange);
  const line = Math.round(clamp(Number.isFinite(raw) ? raw : 0.85, min, 1) * 100) / 100;
  const list = given.filter((d, i) => given.findLastIndex((o) => o.id === d.id) === i).slice(-Math.max(1, Math.floor(size) || 80));
  const newest = list[list.length - 1];
  const passes = (d: GateDecision) => score(d.score) >= line - 1e-9;

  // The first picture stands still; only what comes in later runs through
  const first = useRef(newest?.id);
  const arrives = !calm && newest !== undefined && newest.id !== first.current;
  const [thinking, setThinking] = useState(false);
  useEffect(() => { if (!arrives) return; setThinking(true); const t = setTimeout(() => setThinking(false), 1600); return () => clearTimeout(t); }, [newest?.id, arrives]);
  const [news, setNews] = useState("");
  useEffect(() => { if (newest && newest.id !== first.current) setNews(`${newest.title ?? newest.output?.value ?? "New decision"}, ${score(newest.score).toFixed(2)}: ${passes(newest) ? auto.label : review.label}`); }, [newest?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const own = list.filter(passes), wrong = list.filter((d) => d.correct === false), known = own.filter((d) => d.correct !== undefined);
  const caught = wrong.filter((d) => !passes(d)).length;
  // One column per few hundredths; the squares shrink until the tallest one fits
  const bins = clamp(Math.round((1 - min) / 0.025), 5, 24), col = width / bins;
  const columns = Array.from({ length: bins }, () => [] as GateDecision[]);
  list.forEach((d) => columns[clamp(Math.floor(((score(d.score) - min) / (1 - min)) * bins + 1e-9), 0, bins - 1)].push(d));
  const tall = Math.max(1, ...columns.map((c) => c.length)), cell = Math.max(2, Math.min(col, PLOT / tall, 14)), x = ((line - min) / (1 - min)) * 100;
  const boxes = useBoxes(root, [width, list.length > 0]);
  const wires = (["input", "auto", "review"] as const).flatMap((id) => {
    const a = boxes[id === "input" ? "input" : "gate"], b = boxes[id === "input" ? "gate" : id];
    if (!a || !b || b.x < a.x + a.w) return [];
    const y1 = a.y + a.h / 2, y2 = b.y + b.h / 2;
    return [{ id, d: curve(a.x + a.w, id === "input" ? y2 : y1, b.x, y2, "x"), on: id === "input" || (newest && passes(newest) === (id === "auto")), delay: id === "input" ? 0 : 1.15 }];
  });
  const side = (route: ConfidenceGateRoute, id: "auto" | "review", n: number) => (
    <div className="ax-card ax-confidence-gate__side" data-node={id}>
      <i>{route.logo ?? (id === "auto" ? <Bolt /> : <Person />)}</i>
      <div><b className="ax-cut" title={route.label}>{route.label}</b>{route.via && <span className="ax-cut ax-muted" title={route.via}>{route.via}</span>}</div>
      <Roll text={String(n)} />
    </div>
  );

  return (
    <div ref={root} className={cx("ax ax-confidence-gate", className)}>
      <Styles id="confidence-gate" css={css} /><AgentStyles />
      <div className="ax-confidence-gate__grid">
        <div className="ax-card ax-confidence-gate__input" data-node="input">
          {newest ? (
            <div key={newest.id} data-fresh={arrives || undefined}>
              {newest.source && <span className="ax-confidence-gate__source ax-muted"><i>{newest.source.logo ?? <Mark name={newest.source.name} size={14} />}</i><span className="ax-cut">{newest.source.name}</span></span>}
              {newest.title && <b className="ax-cut" title={newest.title}>{newest.title}</b>}
              {newest.text && <p title={newest.text}>{newest.text}</p>}
              {newest.output && <code title={`${newest.output.name}: ${newest.output.value}`}><span className="ax-muted">{newest.output.name}:</span> {newest.output.value}</code>}
            </div>
          ) : <p>No decisions yet</p>}
        </div>
        <div className="ax-card ax-confidence-gate__gate" data-node="gate">
          <div className="ax-confidence-gate__head"><PixelMark id={model.id ?? model.name} color="purple" size={20} active={thinking} /><b className="ax-cut">{model.name}</b>{model.subtitle && <span className="ax-cut ax-muted">{model.subtitle}</span>}</div>
          <div className="ax-confidence-gate__names"><span className="ax-cut">{review.label}</span><span className="ax-cut">{auto.label}</span></div>
          <div className="ax-confidence-gate__chart" style={{ "--x": `${x}%` } as CSSProperties}>
            <div ref={plot} style={{ height: PLOT }} aria-hidden="true">
              {columns.flatMap((c, i) => c.map((d, k) => <i key={d.id} data-side={passes(d) ? "auto" : "review"} data-wrong={d.correct === false || undefined} data-new={(d === newest && arrives) || undefined} style={{ width: cell - 1.5, height: cell - 1.5, left: (i + 0.5) * col - cell / 2, bottom: k * cell }} />))}
              <span className="ax-confidence-gate__line"><b className="ax-num">{line.toFixed(2)}</b></span>
            </div>
            <input type="range" min={min} max={1} step={0.01} value={line} aria-label="Threshold" aria-valuetext={`${line.toFixed(2)}, ${percent(own.length, list.length)} runs on its own`} onChange={(e) => setLine(Math.round(Number(e.target.value) * 100) / 100)} />
            <div className="ax-confidence-gate__scale ax-num" aria-hidden="true"><span>{min.toFixed(2)}</span><span>1.00</span></div>
          </div>
          <dl>
            {([["On its own", percent(own.length, list.length), `${own.length} of ${list.length}`], ["Accuracy", percent(known.filter((d) => d.correct).length, known.length), "of what ran on its own"], ["Caught", wrong.length ? `${caught}/${wrong.length}` : "–", "mistakes a person sees"]] as const).map(([k, v, hint]) => <div key={k} title={hint}><dt>{k}</dt><dd><Roll text={v} /></dd></div>)}
          </dl>
        </div>
        <div className="ax-confidence-gate__out">{side(auto, "auto", own.length)}{side(review, "review", list.length - own.length)}</div>
      </div>
      <svg className="ax-confidence-gate__wires" aria-hidden="true">
        {wires.map((w) => <g key={w.id} data-id={w.id}><path d={w.d} />{arrives && w.on && [0.5, 0.28, 0.12].map((n) => <path key={`${newest.id}${n}`} className="ax-confidence-gate__light" d={w.d} pathLength={1} style={{ "--size": n, animationDelay: `${w.delay}s` } as CSSProperties} />)}</g>)}
      </svg>
      <Live>{news}</Live>
    </div>
  );
}

const Roll = ({ text }: { text: string }) => <span className="ax-confidence-gate__roll ax-num"><span aria-hidden="true">{[...text].map((c, i) => <span key={`${text.length - i}${c}`}>{c}</span>)}</span><span className="ax-sr">{text}</span></span>;

const css = /* css */ `
.ax-confidence-gate { position: relative; width: 100%; container-type: inline-size; --review: var(--aui-pink, #e0559b); }
.ax-confidence-gate__grid { display: grid; gap: 12px; }
.ax-confidence-gate b { font-weight: 600; }
.ax-confidence-gate__input { padding: 12px 14px; }
.ax-confidence-gate__input > div { display: grid; gap: 6px; justify-items: start; }
.ax-confidence-gate__input > div > * { max-width: 100%; }
.ax-confidence-gate__input [data-fresh] > * { animation: ax-confidence-gate-blur .45s var(--x-ease) backwards; }
.ax-confidence-gate__input [data-fresh] > :nth-child(2) { animation-delay: .07s; }
.ax-confidence-gate__input [data-fresh] > :nth-child(3) { animation-delay: .14s; }
.ax-confidence-gate__input [data-fresh] > :nth-child(4) { animation-delay: 1s; }
.ax-confidence-gate__source { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.ax-confidence-gate i { display: grid; place-items: center; flex: none; font-style: normal; }
.ax-confidence-gate__source i { width: 14px; height: 14px; }
.ax-confidence-gate p { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; font-size: 12px; line-height: 17px; color: var(--x-muted); overflow-wrap: anywhere; }
.ax-confidence-gate code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 7px; border-radius: 5px; background: var(--x-subtle); font-family: var(--x-mono); font-size: 11.5px; line-height: 22px; }
.ax-confidence-gate__gate { padding: 12px 16px; }
.ax-confidence-gate__head { display: flex; align-items: center; gap: 8px; }
.ax-confidence-gate__head .ax-muted { font-size: 12px; }
.ax-confidence-gate__names { display: flex; justify-content: space-between; gap: 12px; margin: 10px 0 24px; font-size: 12px; font-weight: 500; color: color-mix(in srgb, var(--review) 75%, var(--x-ink)); }
.ax-confidence-gate__names span:last-child { color: color-mix(in srgb, var(--x-blue) 80%, var(--x-ink)); }
.ax-confidence-gate__chart { position: relative; direction: ltr; }
.ax-confidence-gate__chart > div:first-child { position: relative; border-bottom: 1px solid var(--x-border2); }
.ax-confidence-gate__chart > div > i { position: absolute; border-radius: 25%; background: color-mix(in srgb, var(--x-blue) 55%, var(--x-surface)); transition: background-color .25s, bottom .4s var(--x-ease), left .4s var(--x-ease); }
.ax-confidence-gate__chart > div > i[data-side="review"] { background: color-mix(in srgb, var(--review) 32%, var(--x-surface)); }
.ax-confidence-gate__chart > div > i[data-wrong] { background: var(--x-red); }
.ax-confidence-gate__chart > div > i[data-new] { animation: ax-confidence-gate-drop .5s .65s var(--x-ease) backwards; }
.ax-confidence-gate__line { position: absolute; left: var(--x); top: -4px; bottom: 0; width: 2px; margin-left: -1px; border-radius: 2px; background: var(--x-ink); pointer-events: none; }
.ax-confidence-gate__line b { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); padding: 0 7px; border-radius: 99px; background: var(--x-primary); color: var(--x-on-primary); font-size: 11.5px; line-height: 19px; }
.ax-confidence-gate__chart > div:has(+ input:focus-visible) .ax-confidence-gate__line b { outline: 2px solid var(--x-focus); outline-offset: 2px; }
.ax-confidence-gate__chart input { position: absolute; z-index: 1; inset: -23px -12px auto; width: calc(100% + 24px); height: ${PLOT + 23}px; margin: 0; opacity: 0; cursor: ew-resize; touch-action: pan-y; }
.ax-confidence-gate__chart input::-webkit-slider-runnable-track { height: 100%; }
.ax-confidence-gate__chart input::-webkit-slider-thumb { width: 24px; height: ${PLOT + 23}px; }
.ax-confidence-gate__chart input::-moz-range-thumb { width: 24px; height: ${PLOT + 23}px; border: 0; }
.ax-confidence-gate__scale { display: flex; justify-content: space-between; margin-top: 3px; font-size: 11px; color: var(--x-muted); }
.ax-confidence-gate dl { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--x-border); }
.ax-confidence-gate dt { font-size: 12px; color: var(--x-muted); }
.ax-confidence-gate dd { font-size: 16px; font-weight: 600; }
.ax-confidence-gate__out { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.ax-confidence-gate__side { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 11px 13px; }
.ax-confidence-gate__side > i { width: 20px; height: 20px; }
.ax-confidence-gate__side > div { flex: 1; display: grid; min-width: 0; }
.ax-confidence-gate__side > div span { font-size: 12px; }
.ax-confidence-gate__side > .ax-num { font-weight: 600; }
.ax-confidence-gate__roll > span:first-child { display: inline-flex; overflow: hidden; vertical-align: bottom; }
.ax-confidence-gate__roll > span:first-child > span { animation: ax-confidence-gate-roll .35s var(--x-ease); }
.ax-confidence-gate__wires { display: none; position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
.ax-confidence-gate__wires path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; }
.ax-confidence-gate__wires .ax-confidence-gate__light { stroke: var(--x-blue); stroke-width: 2.5; stroke-linecap: round; opacity: 0; stroke-dasharray: var(--size) 3; stroke-dashoffset: var(--size); animation: ax-confidence-gate-light .6s ease-in-out backwards; }
.ax-confidence-gate__wires [data-id="review"] .ax-confidence-gate__light { stroke: var(--review); }
@keyframes ax-confidence-gate-light { from { stroke-dashoffset: var(--size); opacity: .5; } 90% { opacity: .5; } to { stroke-dashoffset: -1; opacity: 0; } }
@keyframes ax-confidence-gate-drop { from { transform: translateY(-${PLOT}px); opacity: 0; } }
@keyframes ax-confidence-gate-blur { from { opacity: 0; filter: blur(4px); transform: translateY(6px); } }
@keyframes ax-confidence-gate-roll { from { transform: translateY(70%); opacity: 0; } }
@container (min-width: 760px) { .ax-confidence-gate__grid { grid-template-columns: 210px minmax(0, 1fr) 210px; gap: 40px; align-items: center; } .ax-confidence-gate__out { grid-template-columns: minmax(0, 1fr); gap: 28px; } .ax-confidence-gate__wires { display: block; } }
@container (max-width: 419px) { .ax-confidence-gate__out { grid-template-columns: minmax(0, 1fr); } .ax-confidence-gate__head .ax-muted { display: none; } }
`;
