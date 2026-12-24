"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, clamp } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, moveIndex, useReducedMotion } from "../lib/core";

export type RerankChunk = {
  id: string;
  title: string;
  snippet?: string;
  source?: { name: string; icon?: ReactNode };
  /** The vector search's score from 0 to 1; sets the order they come in */
  similarity: number;
  /** The reranker's score from 0 to 1; sets the order they end in */
  relevance: number;
};
export type RerankQuery = { id: string; query: string; chunks: RerankChunk[]; /** Overrides the list's topK */ topK?: number };
export type RerankListProps = {
  /** One question each, with the chunks its search found; several play one after the other */
  queries: RerankQuery[];
  /** The reranker in the head; its pixel mark is drawn from id */
  model?: { id: string; name: string; subtitle?: string };
  /** How many chunks go into the prompt */
  topK?: number;
  /** Plays the scoring; off, it shows the result and arrows step through the questions */
  autoPlay?: boolean;
  className?: string;
};

const ROW = 52, GAP = 26, SHOWN = 10;
const score = (n: number) => (Number.isFinite(n) ? clamp(n, 0, 1) : 0);
/** Position of each chunk when sorted by a score; ties keep the order given */
function places(chunks: RerankChunk[], by: "similarity" | "relevance") {
  const place: number[] = [];
  chunks.map((c, i) => [score(c[by]), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i], rank) => (place[i] = rank));
  return place;
}

export function RerankList({ queries, model = { id: "reranker", name: "Reranker" }, topK = 3, autoPlay = true, className }: RerankListProps) {
  const reduced = useReducedMotion();
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(0);
  const [step, setStep] = useState(0);
  const [focus, setFocus] = useState<number | null>(null);
  const list = useRef<HTMLUListElement>(null);

  const index = queries.length ? current % queries.length : 0;
  const query = queries[index];
  const chunks = useMemo(() => query?.chunks ?? [], [query]);
  const [before, after] = useMemo(() => [places(chunks, "similarity"), places(chunks, "relevance")], [chunks]);
  const n = chunks.length;
  const keep = clamp(Math.floor(query?.topK ?? topK) || 0, 0, n);
  const plays = autoPlay && !reduced;
  // Step 0: just in · 1…n: scoring · n + 1: in their new places
  const ranked = !plays || step > n;
  const place = ranked ? after : before;
  const line = keep > 0 && keep < n;

  useEffect(() => {
    if (!plays || paused || held || !n) return;
    const wait = step === 0 ? 900 : step <= n ? clamp(2600 / n, 140, 420) : 5200;
    const timer = setTimeout(() => {
      if (step <= n) return setStep(step + 1);
      setStep(0);
      setCurrent((c) => c + 1);
    }, wait);
    return () => clearTimeout(timer);
  }, [plays, paused, held, step, n]);

  const go = (by: number) => { setCurrent((c) => (c + by + queries.length) % queries.length); setStep(n + 1); setFocus(null); if (list.current) list.current.scrollTop = 0; };
  const top = (rank: number) => rank * ROW + (ranked && line && rank >= keep ? GAP : 0);
  const kept = chunks.filter((_, i) => after[i] < keep);
  const stop = focus !== null && focus < n ? focus : place.indexOf(0);
  const height = n * ROW + (line ? GAP : 0);
  const [more, setMore] = useState(true);

  return (
    <section className={cx("ax ax-card ax-rerank-list", className)} aria-label={`Reranked by ${model.name}`}>
      <Styles id="rerank-list" css={css} /><AgentStyles />
      <header>
        <PixelMark id={model.id} color="blue" active={plays && !paused && !held && step > 0 && step <= n} />
        <div className="ax-cut"><b>{model.name}</b> <span className="ax-muted">{model.subtitle ?? "Reranker"}</span></div>
        <span className="ax-rerank-list__tools">
          {queries.length > 1 && <span className="ax-num ax-muted">{index + 1} / {queries.length}</span>}
          {plays && n > 0 && <AxButton square aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused(!paused)}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d={paused ? "M8 5l11 7-11 7z" : "M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"} /></svg>
          </AxButton>}
          {(!plays || paused) && queries.length > 1 && <>
            <AxButton square aria-label="Previous question" onClick={() => go(-1)}><Icon name="left" size={14} /></AxButton>
            <AxButton square aria-label="Next question" onClick={() => go(1)}><Icon name="right" size={14} /></AxButton>
          </>}
        </span>
      </header>
      {query && <p key={`${query.id}-${current}`} className="ax-rerank-list__query" dir="auto" title={query.query}><Icon name="search" size={14} /><span className="ax-cut">{query.query}</span></p>}
      {!n ? <p className="ax-rerank-list__empty">The search found nothing for this question.</p> : (
        <div className="ax-rerank-list__scroll" data-more={(n > SHOWN && more) || undefined}>
          <ul ref={list} key={`${query.id}-${current}`} aria-label="Chunks found" style={{ maxHeight: ROW * SHOWN + GAP }}
            onScroll={(e) => setMore(e.currentTarget.scrollTop + e.currentTarget.clientHeight < e.currentTarget.scrollHeight - 4)}
            onPointerEnter={() => setHeld((h) => h | 1)} onPointerLeave={() => setHeld((h) => h & ~1)} onFocus={() => setHeld((h) => h | 2)}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setHeld((h) => h & ~2); setFocus(null); } }}
            onKeyDown={(e) => {
              const next = /Left|Right/.test(e.key) ? null : moveIndex(e.key, place[stop], n);
              if (next === null) return;
              e.preventDefault();
              list.current?.querySelector<HTMLElement>(`[data-rank="${next}"]`)?.focus();
            }}>
            <li role="presentation" aria-hidden="true" style={{ height }} />
            {line && <li role="presentation" aria-hidden="true" className="ax-rerank-list__line" data-on={ranked || undefined} style={{ top: keep * ROW }}><span className="ax-num">Top {keep} go into the prompt</span><i /></li>}
            {chunks.map((c, i) => {
              const scored = ranked || step > before[i] + 1;
              const reading = !ranked && step === before[i] + 1;
              const value = score(scored || reading ? c.relevance : c.similarity);
              const moved = before[i] - after[i];
              const inPrompt = after[i] < keep;
              return (
                <li key={`${c.id}-${i}`} tabIndex={i === stop ? 0 : -1} data-rank={place[i]} aria-posinset={place[i] + 1} aria-setsize={n} onFocus={() => setFocus(i)}
                  data-kept={(ranked && inPrompt) || undefined} data-out={(ranked && !inPrompt) || undefined} data-reading={reading || undefined} data-scored={scored || reading || undefined}
                  aria-label={`${c.title}${c.source ? `, ${c.source.name}` : ""}, ${scored ? "relevance" : "similarity"} ${value.toFixed(2)}, rank ${place[i] + 1}${ranked ? (inPrompt ? ", goes into the prompt" : ", left out") : ""}`}
                  style={{ transform: `translateY(${top(place[i])}px)`, "--i": before[i] } as CSSProperties}>
                  <div className="ax-rerank-list__row">
                    <span className="ax-num ax-muted ax-rerank-list__rank" dir="ltr">{place[i] + 1}</span>
                    <Mark name={c.source?.name ?? c.title} size={20}>{c.source?.icon}</Mark>
                    <div className="ax-rerank-list__text">
                      <div className="ax-cut" dir="auto" title={c.title}>{c.title}</div>
                      <div className="ax-cut ax-muted" dir="auto" title={c.snippet}>{c.snippet || c.source?.name}</div>
                    </div>
                    <span className="ax-num ax-rerank-list__moved" data-up={moved > 0 || undefined}>{ranked && moved !== 0 && <><Icon name="up" size={11} strokeWidth={2.2} style={moved < 0 ? { transform: "rotate(180deg)" } : undefined} />{Math.abs(moved)}</>}</span>
                    <span className="ax-rerank-list__bar" dir="ltr"><i style={{ width: `${value * 100}%` }} /></span>
                    <span className="ax-num ax-rerank-list__score" dir="ltr">{value.toFixed(2)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <Live>{ranked && n > 0 ? (kept.length ? `Into the prompt: ${kept.sort((a, b) => score(b.relevance) - score(a.relevance)).map((c) => c.title).join(", ")}` : "No chunk goes into the prompt") : ""}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-rerank-list { width: 100%; container-type: inline-size; padding: 10px; background: var(--x-subtle); }
.ax-rerank-list header { display: flex; align-items: center; gap: 9px; min-height: 28px; padding: 0 0 0 6px; }
.ax-rerank-list header b { font-weight: 600; }
.ax-rerank-list__tools { display: flex; align-items: center; gap: 2px; margin-left: auto; font-size: 12px; }
.ax-rerank-list__tools > .ax-num { margin-right: 6px; }
.ax-rerank-list__query { display: flex; align-items: center; gap: 8px; margin: 8px 0; padding: 8px 10px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: var(--x-shadow); font-weight: 500; animation: ax-in .4s var(--x-ease); }
.ax-rerank-list__query svg { flex: none; color: var(--x-faint); }
.ax-rerank-list__empty { padding: 28px 12px; text-align: center; color: var(--x-muted); }
.ax-rerank-list__scroll[data-more] { -webkit-mask: linear-gradient(#000 calc(100% - 44px), transparent); mask: linear-gradient(#000 calc(100% - 44px), transparent); }
.ax-rerank-list ul { scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; position: relative; overflow: hidden auto; margin: 0 -4px; padding: 0 4px; }
.ax-rerank-list li[data-rank] { position: absolute; inset: 0 4px auto; height: ${ROW}px; padding: 2px 0; outline: 0; transition: transform .6s var(--x-ease); }
.ax-rerank-list__row { position: relative; display: flex; align-items: center; gap: 10px; height: 100%; padding: 0 10px; border-radius: 8px; overflow: hidden; transition: background-color .35s, box-shadow .35s, opacity .35s; animation: ax-in .4s var(--x-ease) calc(var(--i) * 40ms) backwards; }
.ax-rerank-list li:focus-visible .ax-rerank-list__row { outline: 2px solid var(--x-focus); outline-offset: -2px; opacity: 1; }
.ax-rerank-list li[data-kept] { z-index: 1; }
.ax-rerank-list li[data-kept] .ax-rerank-list__row { background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-rerank-list li[data-out] .ax-rerank-list__row { opacity: .6; }
.ax-rerank-list li[data-out]:hover .ax-rerank-list__row { opacity: 1; }
.ax-rerank-list li[data-reading] .ax-rerank-list__row::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 25%, color-mix(in srgb, var(--x-blue) 14%, transparent) 50%, transparent 75%); animation: ax-rerank-list-sheen .45s linear both; }
.ax-rerank-list__rank { width: 16px; text-align: right; font-size: 12px; flex: none; }
.ax-rerank-list__text { flex: 1; min-width: 0; line-height: 18px; }
.ax-rerank-list__text > :first-child { font-weight: 500; } .ax-rerank-list__text > :last-child { font-size: 12px; }
.ax-rerank-list__moved { display: flex; align-items: center; justify-content: flex-end; gap: 1px; width: 26px; font-size: 11px; color: var(--x-faint); flex: none; }
.ax-rerank-list__moved[data-up] { color: var(--x-green); }
.ax-rerank-list__bar { width: 84px; height: 5px; border-radius: 3px; background: var(--x-border); overflow: hidden; flex: none; }
.ax-rerank-list__bar i { display: block; height: 100%; border-radius: 3px; background: var(--x-border2); transition: width .5s var(--x-ease), background-color .3s; }
.ax-rerank-list [data-scored] .ax-rerank-list__bar i { background: var(--ui-rklc-rel-bg, var(--x-blue)); }
.ax-rerank-list__score { width: 28px; text-align: right; font-size: 12px; flex: none; }
.ax-rerank-list__line { position: absolute; left: 14px; right: 14px; height: ${GAP}px; display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: var(--x-blue); opacity: 0; transition: opacity .3s; }
.ax-rerank-list__line[data-on] { opacity: 1; transition-delay: .3s; }
.ax-rerank-list__line i { position: relative; flex: 1; height: 1px; background: currentColor; opacity: .5; transform: scaleX(0); transform-origin: left; transition: transform .5s var(--x-ease); }
.ax-rerank-list__line[data-on] i { transform: none; transition-delay: .35s; }
.ax-rerank-list__line i::before, .ax-rerank-list__line i::after { content: ""; position: absolute; top: -2px; left: 0; width: 5px; height: 5px; background: currentColor; }
.ax-rerank-list__line i::after { left: auto; right: 0; }
@keyframes ax-rerank-list-sheen { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@container (max-width: 480px) { .ax-rerank-list__bar, .ax-rerank-list__moved { display: none; } }
`;
