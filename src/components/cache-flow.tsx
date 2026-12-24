"use client";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon, Mark, Styles, cx, useControllable, useInView, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, clamp, curve, formatCompact } from "../lib/agent";
import { SegmentedControl } from "./segmented-control";

export type CacheSource = {
  id: string;
  name: string;
  logo?: ReactNode;
  /** Requests a second */
  rate: number;
  /** Share answered from the cache, 0–1 */
  hitRate: number;
};
export type CacheModel = {
  id: string;
  name: string;
  /** Share of the misses, 0–1; evened out to add up to 1 */
  share: number;
  /** Share of its calls that fail, 0–1 */
  errorRate?: number;
};
export type CacheRange = { id: string; label: string; long?: string };
export type CacheFlowProps = {
  sources: CacheSource[];
  models: CacheModel[];
  title?: string;
  /** Whose traffic it is */
  subtitle?: string;
  /** The assistant's id, for its pixel mark */
  agent?: string;
  /** Hit rate of the period before, 0–1 */
  previousHitRate?: number;
  /** The periods on the switch */
  ranges?: CacheRange[];
  range?: string;
  onRangeChange?: (id: string) => void;
  /** Extra class on the root */
  className?: string;
};

const RANGES: CacheRange[] = [{ id: "24h", label: "24h", long: "Last 24 hours" }, { id: "7d", label: "7d", long: "Last 7 days" }, { id: "30d", label: "30d", long: "Last 30 days" }];
const HEIGHT = 268;
const unit = (n?: number) => (typeof n === "number" && Number.isFinite(n) ? clamp(n, 0, 1) : 0);
const plus = (n?: number) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, n) : 0);
const percent = (n: number) => `${(n * 100).toFixed(1)}%`;
const rate = (n: number) => (n > 0 && n < 10 ? n.toFixed(1) : formatCompact(Math.round(n)));

export function CacheFlow({ sources: given, models: givenModels, title = "Semantic cache", subtitle, agent, previousHitRate, ranges = RANGES, range: rangeProp, onRangeChange, className }: CacheFlowProps) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const seen = useInView(root);
  const width = useWidth(stage, 600);
  const [range, setRange] = useControllable(rangeProp, ranges[0]?.id ?? "", onRangeChange);
  const [follow, setFollow] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);

  const sources = groupSources(given), models = groupModels(givenModels);
  const only = sources.find((s) => s.id === follow);
  const sum = (list: CacheSource[]) => {
    const total = list.reduce((n, s) => n + s.rate, 0), hits = list.reduce((n, s) => n + s.rate * s.hitRate, 0), misses = total - hits;
    return { total, hits, misses, failed: misses * models.reduce((n, m) => n + m.share * m.errorRate!, 0), hitRate: total ? hits / total : 0 };
  };
  const all = sum(sources), now = only ? sum([only]) : all;
  const change = previousHitRate === undefined || !Number.isFinite(previousHitRate) || only ? null : (all.hitRate - unit(previousHitRate)) * 100;

  // Bands as wide as their traffic, stacked where they meet a node
  const slim = width < 520, tag = slim ? 30 : Math.min(118, width * 0.19), cacheW = 78, modelW = slim ? 30 : Math.min(122, width * 0.2), endW = slim ? 30 : 86;
  const cacheX = Math.round(slim ? width * 0.3 : width * 0.34) - (slim ? 10 : 0), modelX = width * (slim ? 0.66 : 0.59), endX = width - endW;
  const scale = 88 / (all.total || 1), band = (n: number) => (n > 0 ? Math.max(1.5, n * scale) : 0);
  const spot = (i: number, n: number, from = 0, to = HEIGHT) => from + ((to - from) * (i + 0.5)) / Math.max(1, n);
  const cacheY = HEIGHT * 0.45, answerY = HEIGHT * 0.2, errorY = HEIGHT - 26;
  const paths: { id: string; d: string; w: number; n: number; tone: string; of?: string; says: string; at: [number, number] }[] = [];
  const add = (id: string, x1: number, y1: number, x2: number, y2: number, n: number, tone: string, says: string, of?: string) => { if (n > 0) paths.push({ id, d: curve(x1, y1, x2, y2, "x"), w: band(n), n, tone, of, says, at: [(x1 + x2) / 2, (y1 + y2) / 2] }); };
  let y = cacheY - (all.total * scale) / 2;
  sources.forEach((s, i) => { const w = s.rate * scale; add(`in-${s.id}`, tag, spot(i, sources.length), cacheX, y + w / 2, s.rate, "blue", `${s.name}: ${rate(s.rate)} requests a second`, s.id); y += w; });
  const f = only ? now : all;
  add("hit", cacheX + cacheW, cacheY - 18, endX, answerY - 12, f.hits, "green", `From the cache: ${rate(f.hits)} a second, ${percent(f.hitRate)}`);
  models.forEach((m, i) => {
    const my = spot(i, models.length, HEIGHT * 0.42, HEIGHT - 4), n = f.misses * m.share, bad = n * m.errorRate!;
    add(`to-${m.id}`, cacheX + cacheW, cacheY + 18 + i * 4, modelX, my, n, "purple", `To ${m.name}: ${rate(n)} a second`);
    add(`ok-${m.id}`, modelX + modelW, my - 4, endX, answerY + 8 + i * 5, n - bad, "purple", `Answered by ${m.name}: ${rate(n - bad)} a second`);
    add(`bad-${m.id}`, modelX + modelW, my + 5, endX, errorY, bad, "red", `${m.name} fails: ${rate(bad)} a second, ${percent(m.errorRate!)}`);
  });
  const hover = paths.find((p) => p.id === hot);
  const nodes = (
    <>
      {sources.map((s, i) => <span key={s.id} className="ax-cache-flow__node" data-dim={(only && only !== s) || undefined} title={s.name} style={{ left: 0, top: spot(i, sources.length), width: tag }}><i>{s.logo ?? <Mark name={s.name} size={16} />}</i><b className="ax-cut">{s.name}</b></span>)}
      <span className="ax-cache-flow__node" data-cache="" style={{ left: cacheX, top: cacheY, width: cacheW }}><b>Cache</b><small className="ax-num">{percent(f.hitRate)}</small></span>
      {models.map((m, i) => <span key={m.id} className="ax-cache-flow__node" title={m.name} style={{ left: modelX, top: spot(i, models.length, HEIGHT * 0.42, HEIGHT - 4), width: modelW }}><i><PixelMark id={m.id} color="purple" size={14} /></i><b className="ax-cut">{m.name}</b></span>)}
      <span className="ax-cache-flow__node" style={{ left: endX, top: answerY, width: endW }}><i><Icon name="check" size={14} style={{ color: "var(--x-green)" }} /></i><b>Answers</b></span>
      <span className="ax-cache-flow__node" style={{ left: endX, top: errorY, width: endW }}><i><Icon name="alert" size={14} style={{ color: "var(--x-red)" }} /></i><b>Errors</b></span>
    </>
  );
  const sentence = `${title}: ${percent(all.hitRate)} answered from the cache. ${sources.map((s) => `${s.name} ${rate(s.rate)} a second`).join(", ")}. ${rate(all.misses)} a second go to a model, ${rate(all.failed)} fail.`;

  return (
    <div ref={root} className={cx("ax ax-card ax-cache-flow", className)} data-still={!seen || undefined}>
      <Styles id="cache-flow" css={css} /><AgentStyles />
      <div className="ax-cache-flow__head">
        {agent && <PixelMark id={agent} size={18} />}<b className="ax-cut">{title}</b>{subtitle && <span className="ax-cache-flow__sub ax-cut ax-muted">{subtitle}</span>}
        {ranges.length > 1 && <SegmentedControl size="sm" variant="tray" aria-label="Period" value={range} onChange={setRange} options={ranges.map((r) => ({ value: r.id, label: r.label, ariaLabel: r.long }))} />}
      </div>
      <div className="ax-cache-flow__big"><Roll text={percent(now.hitRate)} /><span className="ax-muted">{only ? `of ${only.name} from the cache` : "answered from the cache"}</span>
        {change !== null && <span className="ax-num" data-up={change >= 0 || undefined}>{change >= 0 ? "+" : "−"}{Math.abs(change).toFixed(1)} pts<span className="ax-sr"> against the period before</span></span>}</div>
      <div ref={stage} className="ax-cache-flow__stage" style={{ height: HEIGHT }}>
        <div role="img" aria-label={sentence}>
          <svg width={width} height={HEIGHT}>
            {paths.map((p, i) => {
              const strength = clamp(p.n / (all.total || 1), 0.03, 1), off = (only && p.of && p.of !== only.id) || (hot && hot !== p.id);
              return (
                <g key={p.id} data-dim={off || undefined} style={{ "--tint": `var(--x-${p.tone})` } as CSSProperties} onPointerEnter={() => setHot(p.id)} onPointerLeave={() => setHot(null)}>
                  <path d={p.d} className="ax-cache-flow__band" style={{ strokeWidth: p.w }} />
                  <path d={p.d} className="ax-cache-flow__packet" style={{ strokeWidth: p.w, opacity: 0.45 + strength * 0.55, strokeDasharray: `3 3 3 3 3 3 3 3 3 ${Math.round(150 - strength * 90) + 3}`, "--run": `${-(Math.round(150 - strength * 90) + 30)}px`, animationDuration: `${(4.6 - strength * 1.6).toFixed(2)}s`, animationDelay: `${-i * 0.7}s` } as CSSProperties} />
                  <path d={p.d} className="ax-cache-flow__hit" style={{ strokeWidth: Math.max(14, p.w) }} />
                </g>
              );
            })}
          </svg>
          {nodes}
        </div>
        {hover && <span className="ax-cache-flow__tip ax-num" style={{ left: clamp(hover.at[0], 90, Math.max(90, width - 90)), top: hover.at[1] - 10 }}>{hover.says}</span>}
        {!given.length && <p className="ax-cache-flow__none ax-muted">No requests yet</p>}
      </div>
      <div className="ax-cache-flow__chips" role="group" aria-label="Follow a source">
        {sources.map((s) => <button type="button" key={s.id} aria-pressed={follow === s.id} title={s.name} onClick={() => setFollow(follow === s.id ? null : s.id)}><i aria-hidden="true">{s.logo ?? <Mark name={s.name} size={14} />}</i><span className="ax-cut">{s.name}</span><span className="ax-num ax-muted">{percent(s.hitRate)}</span></button>)}
      </div>
      <dl className="ax-cache-flow__sum">
        {([["Requests", now.total], ["From the cache", now.hits], ["To a model", now.misses]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd><Roll text={rate(v)} words={`${rate(v)} a second`} /><span className="ax-muted" aria-hidden="true">/s</span>{k === "To a model" && now.failed > 0 && <small className="ax-num">{rate(now.failed)}/s fail</small>}</dd></div>)}
      </dl>
    </div>
  );
}

/** Digits that roll to their new value; read as one text */
const Roll = ({ text, words = text }: { text: string; words?: string }) => <span className="ax-cache-flow__roll ax-num"><span aria-hidden="true">{[...text].map((c, i) => <span key={`${text.length - i}${c}`}>{c}</span>)}</span><span className="ax-sr">{words}</span></span>;

function groupSources(given: CacheSource[]) {
  const list = given.filter((s, i) => given.findIndex((o) => o.id === s.id) === i).map((s) => ({ ...s, rate: plus(s.rate), hitRate: unit(s.hitRate) }));
  if (list.length <= 6) return list;
  const top = [...list].sort((a, b) => b.rate - a.rate).slice(0, 5), rest = list.filter((s) => !top.includes(s)), total = rest.reduce((n, s) => n + s.rate, 0);
  return [...list.filter((s) => top.includes(s)), { id: "\u0000others", name: `${rest.length} others`, logo: undefined, rate: total, hitRate: total ? rest.reduce((n, s) => n + s.rate * s.hitRate, 0) / total : 0 }];
}
function groupModels(given: CacheModel[]) {
  const list = given.filter((m, i) => given.findIndex((o) => o.id === m.id) === i), sum = list.reduce((n, m) => n + plus(m.share), 0);
  const even = list.map((m) => ({ ...m, share: sum ? plus(m.share) / sum : 1 / list.length, errorRate: unit(m.errorRate) }));
  if (even.length <= 4) return even;
  const top = [...even].sort((a, b) => b.share - a.share).slice(0, 3), rest = even.filter((m) => !top.includes(m)), share = rest.reduce((n, m) => n + m.share, 0);
  return [...even.filter((m) => top.includes(m)), { id: "\u0000others", name: `${rest.length} others`, share, errorRate: share ? rest.reduce((n, m) => n + m.share * m.errorRate, 0) / share : 0 }];
}

const css = /* css */ `
.ax-cache-flow { width: 100%; container-type: inline-size; padding: 12px 16px 14px; }
.ax-cache-flow__head { display: flex; align-items: center; gap: 8px; min-height: 30px; }
.ax-cache-flow__head b { font-weight: 600; }
.ax-cache-flow__head > :last-child:not(b) { margin-inline-start: auto; flex: none; }
.ax-cache-flow__big { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 8px; margin: 6px 0 10px; }
.ax-cache-flow__big > :first-child { font-size: 26px; line-height: 34px; font-weight: 600; letter-spacing: -.02em; }
.ax-cache-flow__big > .ax-num:last-child:not(:first-child) { color: var(--x-danger); font-size: 12px; font-weight: 500; }
.ax-cache-flow__big > .ax-num[data-up]:last-child { color: color-mix(in srgb, var(--x-green) 80%, var(--x-ink)); }
.ax-cache-flow__stage { position: relative; direction: ltr; }
.ax-cache-flow__stage > div > svg { position: absolute; inset: 0; overflow: visible; }
.ax-cache-flow__stage path { fill: none; stroke: var(--tint); }
.ax-cache-flow__stage g { transition: opacity .25s; }
.ax-cache-flow__stage [data-dim] { opacity: .16; }
.ax-cache-flow__stage .ax-cache-flow__band { opacity: .2; stroke-dasharray: 3 3; transition: stroke-width .4s var(--x-ease); }
.ax-cache-flow__stage .ax-cache-flow__packet { animation: ax-cache-flow-run 4s linear infinite; transition: stroke-width .4s var(--x-ease); }
.ax-cache-flow[data-still] .ax-cache-flow__packet { animation-play-state: paused; }
.ax-cache-flow__stage .ax-cache-flow__hit { stroke: transparent; pointer-events: stroke; }
.ax-cache-flow__node { position: absolute; display: flex; align-items: center; gap: 6px; height: 30px; padding: 0 8px; transform: translateY(-50%); border-radius: 8px; background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 12px; transition: opacity .25s; }
.ax-cache-flow__node b { font-weight: 500; }
.ax-cache-flow__node i, .ax-cache-flow__chips i { display: grid; place-items: center; flex: none; width: 16px; height: 16px; }
.ax-cache-flow__node i > *, .ax-cache-flow__chips i > * { max-width: 100%; max-height: 100%; }
.ax-cache-flow__node[data-cache] { flex-direction: column; justify-content: center; gap: 0; height: 104px; background: color-mix(in srgb, var(--x-green) 7%, var(--x-surface)); }
.ax-cache-flow__node[data-cache] b { font-weight: 600; }
.ax-cache-flow__node small { font-size: 11.5px; line-height: 16px; color: var(--x-muted); }
.ax-cache-flow__tip { position: absolute; z-index: 2; max-width: 180px; width: max-content; padding: 4px 9px; transform: translate(-50%, -100%); border-radius: 7px; background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; line-height: 17px; pointer-events: none; animation: ax-cache-flow-tip .15s ease; }
.ax-cache-flow__none { position: absolute; inset: 0; display: grid; place-items: center; font-size: 12px; }
.ax-cache-flow__chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.ax-cache-flow__chips button { display: inline-flex; align-items: center; gap: 6px; max-width: 170px; height: 28px; padding: 0 9px 0 7px; border-radius: 99px; box-shadow: var(--x-shadow); font-size: 12px; font-weight: 500; }
.ax-cache-flow__chips button:hover { background: var(--x-subtle); }
.ax-cache-flow__chips button[aria-pressed="true"] { box-shadow: 0 0 0 1.5px var(--x-blue); }
.ax-cache-flow__sum { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--x-border); }
.ax-cache-flow__sum dt { font-size: 12px; color: var(--x-muted); }
.ax-cache-flow__sum dd { font-size: 16px; font-weight: 600; }
.ax-cache-flow__sum dd > .ax-muted { font-size: 12px; font-weight: 400; margin-inline-start: 2px; }
.ax-cache-flow__sum small { margin-inline-start: 8px; font-size: 12px; font-weight: 500; color: var(--x-danger); white-space: nowrap; }
.ax-cache-flow__roll { display: inline-block; white-space: nowrap; direction: ltr; }
.ax-cache-flow__roll > span:first-child { display: inline-flex; overflow: hidden; vertical-align: bottom; }
.ax-cache-flow__roll > span:first-child > span { animation: ax-cache-flow-roll .4s var(--x-ease); }
@keyframes ax-cache-flow-run { to { stroke-dashoffset: var(--run); } }
@keyframes ax-cache-flow-roll { from { transform: translateY(80%); opacity: 0; } }
@keyframes ax-cache-flow-tip { from { opacity: 0; } }
@container (max-width: 551px) { .ax-cache-flow__node { justify-content: center; padding: 0; } .ax-cache-flow__node:not([data-cache]) b { display: none; } }
@container (max-width: 420px) { .ax-cache-flow__sub { display: none; } .ax-cache-flow__sum { grid-template-columns: 1fr; gap: 4px; } .ax-cache-flow__sum > div { display: flex; align-items: baseline; justify-content: space-between; } .ax-cache-flow__sum dd { font-size: 14px; } }
@media (pointer: coarse) { .ax-cache-flow__chips button { height: 36px; } }
@media (prefers-reduced-motion: reduce) { .ax-cache-flow__packet { animation: none !important; } }
`;
