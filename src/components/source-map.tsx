"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, toneColor, useBoxes, type Tone } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, useControllable, useLatest, useReducedMotion, useWidth } from "../lib/core";

/** Where the agent looked a value up */
export type SourceMapOrigin = { source: string; logo?: ReactNode; /** The call it made */ call?: string; /** What came back */ record?: string };
export type SourceField = {
  id: string;
  label: string;
  type: string;
  value?: string | number | boolean;
  /** The exact words it came from; without it, or when the text doesn't hold it, the field says Not in input */
  quote?: string;
  from?: SourceMapOrigin;
  /** Marked wrong by a person; `fixed` is the right value */
  flag?: { fixed?: string | number | boolean };
};
export type SourceDoc = { id: string; title: string; text: string; fields: SourceField[]; source?: { name: string; logo?: ReactNode }; meta?: string };
export type SourceMapProps = {
  /** Shown one after another */
  docs: SourceDoc[];
  /** The model that reads them */
  model?: { id: string; name: string; subtitle?: string };
  /** Fills the fields and moves on to the next document by itself */
  autoPlay?: boolean;
  /** Id of the field picked; it stays lit, and the document stays */
  selected?: string | null;
  /** A click on a field; makes the fields buttons you can pick */
  onSelect?: (field: SourceField, doc: SourceDoc) => void;
  /** Each time a field fills: how many are there now */
  onFill?: (count: number, doc: SourceDoc) => void;
  className?: string;
};

const TONES: Tone[] = ["blue", "purple", "teal", "orange", "pink", "green", "amber"];
type Range = { field: number; from: number; to: number };
/** Cuts the text at every quote's edges, so quotes may touch and overlap */
function cut(text: string, ranges: Range[]) {
  const edges = [...new Set([0, text.length, ...ranges.flatMap((r) => [r.from, r.to])])].sort((a, b) => a - b);
  return edges.slice(0, -1).map((from, i) => ({ text: text.slice(from, edges[i + 1]), over: ranges.filter((r) => r.from <= from && r.to >= edges[i + 1]).map((r) => r.field), ends: ranges.filter((r) => r.to === edges[i + 1]).map((r) => r.field) }));
}

export function SourceMap({ docs, model = { id: "extractor", name: "Extractor" }, autoPlay = true, selected, onSelect, onFill, className }: SourceMapProps) {
  const reduced = useReducedMotion();
  const plays = autoPlay && !reduced;
  const [current, setCurrent] = useState(0);
  const [count, setCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const [held, setHeld] = useState(false);
  const [picked, setPicked] = useControllable<string | null>(selected, null);
  const [scroll, setScroll] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const width = useWidth(root, 720);
  const fill = useLatest(onFill);
  const index = docs.length ? current % docs.length : 0;
  const doc = docs[index];
  const fields = doc?.fields ?? [];
  const n = plays ? Math.min(count, fields.length) : fields.length;
  const wide = width >= 640;

  const ranges = useMemo(() => {
    const lower = doc?.text.toLowerCase() ?? "";
    return (doc?.fields ?? []).flatMap((f, field) => {
      const at = f.quote ? (doc.text.includes(f.quote) ? doc.text.indexOf(f.quote) : lower.indexOf(f.quote.toLowerCase())) : -1;
      return at < 0 ? [] : [{ field, from: at, to: at + f.quote!.length }];
    });
  }, [doc]);
  const segments = useMemo(() => cut(doc?.text ?? "", ranges), [doc, ranges]);
  const found = (i: number) => ranges.some((r) => r.field === i);
  const boxes = useBoxes(root, [doc, n, width, scroll]);

  const stays = paused || held || hot !== null || (picked !== null && fields.some((f) => f.id === picked));
  useEffect(() => {
    if (!plays || paused || !doc) return;
    // Fields go on filling while one is pointed at; only the next document waits
    if (n >= fields.length && (stays || docs.length < 2)) return;
    const timer = setTimeout(() => { if (n < fields.length) setCount(n + 1); else { setCount(0); setCurrent((c) => c + 1); } }, n === 0 ? 900 : n < fields.length ? 620 : 3600);
    return () => clearTimeout(timer);
  }, [plays, paused, stays, n, fields.length, docs.length, doc]);
  useEffect(() => { if (doc && n) fill.current?.(n, doc); }, [n, doc, fill]);

  const go = (by: number) => { setCurrent((c) => (c + by + docs.length) % docs.length); setCount(Infinity); setPicked(null); setHot(null); };
  const lit = hot ?? picked;
  const color = (i: number) => toneColor(TONES[i % TONES.length]);
  const dim = (ids: string[]) => (lit !== null && fields.some((f) => f.id === lit) && !ids.includes(lit)) || undefined;
  const light = (f: SourceField, scrolls = false) => {
    setHot(f.id);
    const el = scrolls ? text.current?.querySelector<HTMLElement>(`[data-node="${CSS.escape(`q-${f.id}`)}"]`) : null, area = text.current;
    if (el && area && (el.offsetTop < area.scrollTop || el.offsetTop + 24 > area.scrollTop + area.clientHeight)) area.scrollTo({ top: el.offsetTop - area.clientHeight / 2, behavior: reduced ? "auto" : "smooth" });
  };
  const show = (v: SourceField["value"]) => (v === undefined || v === null ? "" : String(v));
  const area = boxes.text, hits = fields.filter((_, i) => found(i)).length;

  return (
    <div ref={root} className={cx("ax ax-source-map", className)} onPointerEnter={() => setHeld(true)} onPointerLeave={() => { setHeld(false); setHot(null); }}>
      <Styles id="source-map" css={css} /><AgentStyles />
      <header>
        <PixelMark id={model.id} color="blue" active={plays && !paused && n < fields.length} /><b className="ax-cut" title={model.name}>{model.name}</b>{model.subtitle && <span className="ax-muted ax-cut">{model.subtitle}</span>}
        <span className="ax-source-map__tools">
          {docs.length > 1 && <span className="ax-num ax-muted">{index + 1} / {docs.length}</span>}
          {(paused || !plays) && docs.length > 1 && <><AxButton square aria-label="Previous document" onClick={() => go(-1)}><Icon name="left" size={14} /></AxButton><AxButton square aria-label="Next document" onClick={() => go(1)}><Icon name="right" size={14} /></AxButton></>}
          {plays && doc && <AxButton square aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused(!paused)}><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d={paused ? "M8 5l11 7-11 7z" : "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"} /></svg></AxButton>}
        </span>
      </header>
      {!doc ? <p className="ax-card ax-source-map__empty">No documents to read yet.</p> : (
        <div className="ax-source-map__body" key={`${doc.id}-${current}`}>
          <article className="ax-card ax-source-map__doc" aria-label={doc.title}>
            <div className="ax-source-map__title">{doc.source && <Mark name={doc.source.name} size={20}>{doc.source.logo}</Mark>}<div className="ax-cut"><b title={doc.title}>{doc.title}</b><br /><span className="ax-muted" title={doc.meta}>{doc.meta ?? doc.source?.name}</span></div></div>
            <div ref={text} data-node="text" className="ax-source-map__text" tabIndex={0} role="group" aria-label="Text of the document" dir="auto" onScroll={(e) => setScroll(e.currentTarget.scrollTop)}>
              {segments.map((s, i) => {
                const on = s.over.filter((f) => f < n);
                const ends = s.ends.map((f) => <i key={f} data-node={`q-${fields[f].id}`} />);
                return on.length ? <mark key={i} data-dim={dim(on.map((f) => fields[f].id))} data-on={on.some((f) => fields[f].id === lit) || undefined} style={{ "--tone": color(on[0]) } as CSSProperties} onPointerEnter={() => light(fields[on[0]])} onPointerLeave={() => setHot(null)}>{s.text}{ends}</mark> : <span key={i}>{s.text}{ends}</span>;
              })}
            </div>
          </article>
          <ul className="ax-card ax-source-map__fields" aria-label="Fields">
            {fields.map((f, i) => {
              const filled = i < n, here = found(i), where = here ? "from the input" : f.from ? `looked up in ${f.from.source}` : null, value = show(f.value) || f.quote || "–";
              const fixed = show(f.flag?.fixed);
              return (
                <li key={`${f.id}-${i}`}>
                  <button type="button" data-node={`f-${f.id}`} data-filled={filled || undefined} data-dim={dim([f.id])} data-on={lit === f.id || undefined} aria-pressed={onSelect ? picked === f.id : undefined} style={{ "--tone": here ? color(i) : "var(--x-faint)" } as CSSProperties}
                    aria-label={!filled ? `${f.label}: not read yet` : where ? `${f.label}: ${value}${f.flag ? `, marked wrong${fixed ? `, right is ${fixed}` : ""}` : ""}, ${where}` : `${f.label}: not in input`} title={f.from && !here ? [f.from.call, f.from.record].filter(Boolean).join(" → ") : undefined}
                    onPointerEnter={() => light(f, true)} onPointerLeave={() => setHot(null)} onFocus={() => light(f, true)} onBlur={() => setHot(null)} onClick={() => { if (!onSelect) return; if (selected === undefined) setPicked(picked === f.id ? null : f.id); onSelect(f, doc); }}>
                    <span className="ax-source-map__key"><code className="ax-cut" title={f.label}>{f.label}</code><small>{f.type}</small></span>
                    {filled && <span className="ax-source-map__value">
                      {where ? <>{f.flag ? <><del className="ax-cut" title={value}>{value}</del>{fixed && <ins className="ax-cut" title={fixed}>{fixed}</ins>}</> : <span className="ax-cut" title={value}>{value}</span>}{!here && f.from && <span className="ax-source-map__origin"><Mark name={f.from.source} size={14}>{f.from.logo}</Mark>{f.from.source}</span>}</> : <em>Not in input</em>}
                    </span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {wide && area && <svg className="ax-source-map__lines" aria-hidden="true">
            {ranges.filter((r) => r.field < n).map((r) => {
              const f = fields[r.field], a = boxes[`q-${f.id}`], b = boxes[`f-${f.id}`];
              if (!a || !b) return null;
              // Words scrolled out of view keep their line at the edge of the text
              const out = a.y < area.y - 8 || a.y > area.y + area.h - 6;
              const y = Math.min(area.y + area.h, Math.max(area.y, a.y + 3)), x = area.x + area.w + 6, to = b.y + b.h / 2, mid = (x + b.x) / 2;
              return <path key={f.id} d={`${out ? `M${x} ${y}` : `M${a.x} ${y}H${x}`}C${mid + 6} ${y} ${mid - 6} ${to} ${b.x} ${to}`} pathLength={1} data-dim={dim([f.id])} data-on={lit === f.id || undefined} style={{ stroke: color(r.field) }} />;
            })}
          </svg>}
        </div>
      )}
      <Live>{doc && n >= fields.length ? `${doc.title}: ${hits} of ${fields.length} fields found in the input` : ""}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-source-map { position: relative; width: 100%; container-type: inline-size; }
.ax-source-map header { display: flex; align-items: center; gap: 8px; min-height: 28px; margin-bottom: 10px; } .ax-source-map header b { font-weight: 600; } .ax-source-map__tools { display: flex; align-items: center; gap: 2px; margin-left: auto; font-size: 12px; white-space: nowrap; } .ax-source-map__tools > .ax-num { margin-right: 6px; }
.ax-source-map__empty { padding: 32px; text-align: center; color: var(--x-muted); }
.ax-source-map__body { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 56px; align-items: center; animation: ax-source-map-in .4s var(--x-ease); }
.ax-source-map__doc { padding: 12px 14px 14px; min-width: 0; } .ax-source-map__title { display: flex; gap: 10px; align-items: center; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 1px solid var(--x-border); font-size: 12px; line-height: 17px; } .ax-source-map__title b { font-size: 13px; font-weight: 600; }
.ax-source-map__text { position: relative; max-height: 260px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 24px; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-source-map__text:focus-visible { border-radius: 4px; } @supports (animation-timeline: scroll()) { .ax-source-map__text { animation: ax-source-map-fade linear both; animation-timeline: scroll(self); } }
.ax-source-map mark { color: inherit; padding: 2px 1px; border-radius: 3px; background: color-mix(in srgb, var(--tone) 17%, transparent); box-shadow: inset 0 -1.5px color-mix(in srgb, var(--tone) 60%, transparent); transition: opacity .2s, background-color .2s; animation: ax-source-map-mark .4s ease-out; -webkit-box-decoration-break: clone; box-decoration-break: clone; } .ax-source-map mark[data-on] { background: color-mix(in srgb, var(--tone) 32%, transparent); }
.ax-source-map__text i { position: absolute; margin-top: 21px; width: 0; height: 0; }
.ax-source-map [data-dim] { opacity: .28; }
.ax-source-map__fields { padding: 5px; min-width: 0; } .ax-source-map__fields button { display: flex; align-items: center; gap: 12px; width: 100%; height: 36px; padding: 0 9px; border-radius: var(--x-r); cursor: default; transition: opacity .2s, background-color .15s; } .ax-source-map__fields button[aria-pressed] { cursor: pointer; } .ax-source-map__fields button[data-on] { background: var(--x-subtle); } .ax-source-map__fields button[aria-pressed="true"] { box-shadow: inset 0 0 0 1px var(--x-border2); }
.ax-source-map__key { display: flex; align-items: baseline; gap: 7px; flex: 0 1 auto; min-width: 64px; } .ax-source-map__key::before { content: ""; align-self: center; width: 6px; height: 6px; flex: none; border-radius: 2px; background: var(--x-border2); transition: background-color .3s; } [data-filled] > .ax-source-map__key::before { background: var(--tone); }
.ax-source-map__key code { font: 12px/18px var(--x-mono); color: var(--x-muted); } .ax-source-map__key small { font-size: 11px; color: var(--x-faint); }
.ax-source-map__value { display: flex; align-items: center; justify-content: flex-end; gap: 7px; flex: 1 1 50%; min-width: 0; margin-left: auto; font-weight: 500; animation: ax-source-map-value .35s ease-out; } .ax-source-map__value em { font-weight: 400; color: var(--x-faint); white-space: nowrap; } .ax-source-map__value del { color: var(--x-red); font-weight: 400; } .ax-source-map__value ins { color: var(--x-green); text-decoration: none; }
.ax-source-map__origin { display: inline-flex; align-items: center; gap: 4px; flex: none; padding: 0 6px 0 3px; border-radius: 5px; background: var(--x-subtle); color: var(--x-muted); font-size: 11.5px; font-weight: 400; line-height: 20px; }
.ax-source-map__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; } .ax-source-map__lines path { fill: none; stroke-width: 1.5; opacity: .55; stroke-dasharray: 1 1; animation: ax-source-map-draw .5s var(--x-ease); transition: opacity .2s; } .ax-source-map__lines path[data-on] { opacity: 1; stroke-width: 2; } .ax-source-map__lines path[data-dim] { opacity: .12; }
@keyframes ax-source-map-in { from { opacity: 0; filter: blur(6px); } }
@keyframes ax-source-map-value { from { opacity: 0; filter: blur(4px); } }
@keyframes ax-source-map-mark { from { background: transparent; box-shadow: inset 0 0 transparent; } }
@keyframes ax-source-map-draw { from { stroke-dashoffset: 1; } }
@keyframes ax-source-map-fade { from, 85% { -webkit-mask: linear-gradient(#000 calc(100% - 28px), transparent); mask: linear-gradient(#000 calc(100% - 28px), transparent); } to { -webkit-mask: linear-gradient(#000 100%, transparent); mask: linear-gradient(#000 100%, transparent); } }
@container (max-width: 639px) { .ax-source-map__body { grid-template-columns: minmax(0, 1fr); gap: 10px; } }
@container (max-width: 380px) { .ax-source-map__key small { display: none; } }
`;
