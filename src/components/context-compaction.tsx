"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type ReactNode, type RefObject } from "react";
import { AxButton, Live, Mark, Styles, cx, useReducedMotion } from "../lib/core";
import { AgentStyles, Tag, clamp, formatCompact, roveKeys } from "../lib/agent";
import { Popover } from "./popover";

export type ContextCompactionApp = { name: string; /** A one-color logo on a 24 grid */ path?: string; /** Any other logo */ icon?: ReactNode; color?: string; /** Background of its tile */ tile?: string };
export type ContextEntry = {
  id: string;
  kind: "system" | "tools" | "user" | "assistant" | "tool" | "file" | "summary";
  label: string;
  tokens: number;
  /** On a summary: ids of the entries that went into it */
  replaces?: string[];
  /** On a summary: the tokens they took */
  before?: number;
  /** On a summary: how many they were, when that is not `replaces` */
  count?: number;
  /** Logos on the row, up to three, then +N */
  apps?: ContextCompactionApp[];
  /** How many apps there are in all */
  total?: number;
};
export type ContextCompactionProps = {
  /** In the order they sit in the window */
  entries: ContextEntry[];
  /** The window's size in tokens */
  limit: number;
  /** Share of the limit where it compacts on its own */
  threshold?: number;
  /** Ids of the entries being compacted right now */
  compacting?: string[];
  title?: string;
  /** A small tag beside the title */
  model?: string;
  /** Shows the last row with the colors and Compact now */
  onCompact?: () => void;
  /** Rows the list shows before it scrolls */
  rows?: number;
  /** Extra class on the root */
  className?: string;
};

const FOLD = 700, NONE: string[] = [];
const KINDS: Record<ContextEntry["kind"], { name: string; color: string }> = {
  system: { name: "System", color: "var(--x-faint)" }, tools: { name: "Tools", color: "var(--x-purple)" }, user: { name: "User", color: "var(--x-blue)" }, assistant: { name: "Assistant", color: "var(--aui-teal, #14a3a3)" },
  tool: { name: "Tool result", color: "var(--x-amber)" }, file: { name: "File", color: "var(--x-green)" }, summary: { name: "Summary", color: "var(--aui-pink, #e0559b)" },
};
const kindOf = (e: ContextEntry) => KINDS[e.kind] ?? KINDS.system;
const size = (n: number) => (Number.isFinite(n) ? Math.max(0, n) : 0);

/** A number that follows its target, worked out from the clock */
function useGlide(target: number, calm: boolean) {
  const [value, setValue] = useState(target);
  const now = useRef(target);
  useEffect(() => {
    const from = now.current;
    if (from === target) return;
    if (calm) { now.current = target; setValue(target); return; }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const p = clamp((t - start) / FOLD, 0, 1);
      now.current = from + (target - from) * (1 - (1 - p) ** 3);
      setValue(now.current);
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, calm]);
  return calm ? target : value;
}

export function ContextCompaction({ entries: given, limit: limitProp, threshold = 0.8, compacting = NONE, title = "Context", model, onCompact, rows = 7, className }: ContextCompactionProps) {
  const calm = useReducedMotion();
  const entries = given.filter((e, i) => given.findIndex((o) => o.id === e.id) === i);
  const used = entries.reduce((n, e) => n + size(e.tokens), 0), limit = size(limitProp) || Math.max(1, used);
  const shown = useGlide(used, calm);
  const [ghosts, setGhosts] = useState<{ into: string; entry: ContextEntry }[]>([]);
  const [at, setAt] = useState<string | null>(null);
  const [card, setCard] = useState<{ id: string; pinned: boolean } | null>(null);
  const [news, setNews] = useState("");
  const list = useRef<HTMLUListElement>(null), anchor = useRef<HTMLElement | null>(null);
  const before = useRef(entries), known = useRef(new Map<string, ContextEntry>()), stuck = useRef(true);

  const signature = entries.map((e) => `${e.id}:${e.replaces?.length ?? 0}`).join("\n");
  useLayoutEffect(() => {
    const old = before.current, here = new Set(entries.map((e) => e.id));
    before.current = entries;
    entries.forEach((e) => known.current.set(e.id, e));
    const folds = entries.filter((e) => !old.some((o) => o.id === e.id) && e.replaces?.length).flatMap((e) => old.filter((o) => e.replaces!.includes(o.id) && !here.has(o.id)).map((entry) => ({ into: e.id, entry })));
    if (!folds.length) return;
    const was = folds.reduce((n, g) => n + size(g.entry.tokens), 0), now = [...new Set(folds.map((g) => g.into))].reduce((n, id) => n + size(entries.find((e) => e.id === id)!.tokens), 0);
    setNews(`Compacted ${folds.length} entries, from ${formatCompact(was)} to ${formatCompact(now)} tokens`);
    if (calm) return;
    setGhosts(folds);
    const timer = setTimeout(() => setGhosts([]), FOLD);
    return () => { clearTimeout(timer); setGhosts([]); };
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { const el = list.current; if (el && stuck.current) el.scrollTop = el.scrollHeight; }, [signature]);

  const current = entries.some((e) => e.id === at) ? at : entries[entries.length - 1]?.id;
  const all = entries.flatMap((e) => [{ entry: e, ghost: false }, ...ghosts.filter((g) => g.into === e.id).map((g) => ({ entry: g.entry, ghost: true }))]);
  const share = used / limit, busy = entries.some((e) => compacting.includes(e.id));
  const opens = (e: ContextEntry) => e.kind === "summary" || !!e.apps?.length;
  const show = (e: ContextEntry, el: HTMLElement, pinned: boolean) => { if (!opens(e)) { if (!card?.pinned) setCard(null); return; } anchor.current = el; setCard({ id: e.id, pinned }); };
  const count = (e: ContextEntry) => e.count ?? e.replaces?.length ?? 0;
  const words = (e: ContextEntry) => `${kindOf(e).name}: ${e.label}, ${formatCompact(size(e.tokens))} tokens${e.before !== undefined ? `, ${count(e)} entries that were ${formatCompact(e.before)}` : ""}${compacting.includes(e.id) ? ", compacting" : ""}`;
  const open = card && entries.find((e) => e.id === card.id && opens(e));
  const logo = (a: ContextCompactionApp, i: number) => <i key={i} className="ax-context-compaction__app" style={{ background: a.tile, color: a.color }}>{a.icon ?? (a.path ? <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d={a.path} /></svg> : <Mark name={a.name} size={16} />)}</i>;

  return (
    <section className={cx("ax ax-card ax-context-compaction", className)} aria-label={title} data-lit={at && entries.some((e) => e.id === at) ? "" : undefined} style={{ "--rows": Math.max(1, rows) } as CSSProperties} onBlur={(e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setAt(null); }} onPointerLeave={() => { if (!list.current?.contains(document.activeElement)) setAt(null); if (!card?.pinned) setCard(null); }}>
      <Styles id="context-compaction" css={css} /><AgentStyles />
      <div className="ax-context-compaction__head"><b className="ax-cut">{title}</b>{model && <Tag>{model}</Tag>}
        <span className="ax-num ax-muted">{busy && <span className="ax-shimmer">Compacting</span>}<span>{formatCompact(Math.round(shown))} / {formatCompact(limit)}</span><b data-warn={share >= threshold || undefined}>{Math.round((shown / limit) * 100)}%</b></span></div>
      <div className="ax-context-compaction__bar" role="meter" aria-label={title} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} aria-valuetext={`${formatCompact(used)} of ${formatCompact(limit)} tokens`}>
        {all.map(({ entry: e, ghost }) => <i key={e.id} data-ghost={ghost || undefined} data-busy={(!ghost && compacting.includes(e.id)) || undefined} data-on={(!ghost && at === e.id) || undefined} style={{ "--tint": kindOf(e).color, "--w": `${(size(e.tokens) / Math.max(limit, used)) * 100}%` } as CSSProperties} />)}
        {threshold > 0 && threshold < 1 && <span style={{ left: `${threshold * 100}%` }} />}
      </div>
      {!entries.length && <p className="ax-context-compaction__none ax-muted">Nothing in the context yet</p>}
      <ul ref={list} aria-label="Entries" onScroll={(e) => { const el = e.currentTarget; stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24; if (card) setCard(null); }}
        onKeyDown={(e) => { const x = entries.find((o) => o.id === current); if ((e.key === "Enter" || e.key === " ") && x && opens(x)) { e.preventDefault(); if (card?.id === x.id && card.pinned) setCard(null); else show(x, e.target as HTMLElement, true); } else if (e.key === "Escape" && card) { e.stopPropagation(); setCard(null); } else roveKeys(list, "y")(e); }}>
        {all.map(({ entry: e, ghost }) => (
          <li key={e.id} data-ghost={ghost || undefined} aria-hidden={ghost || undefined}>
            <div className="ax-context-compaction__row" {...(!ghost && { "data-rove": "", tabIndex: current === e.id ? 0 : -1, role: opens(e) ? "button" : "group", "aria-expanded": opens(e) ? open?.id === e.id : undefined, "aria-label": words(e) })} data-busy={compacting.includes(e.id) || undefined}
              onFocus={(ev) => { setAt(e.id); show(e, ev.currentTarget, false); }} onPointerEnter={(ev) => { if (ghost || ev.pointerType === "touch") return; setAt(e.id); if (!card?.pinned) show(e, ev.currentTarget, false); }} onClick={(ev) => { if (!ghost) show(e, ev.currentTarget, !(card?.id === e.id && card.pinned)); }}>
              <i style={{ background: kindOf(e).color }} /><span className="ax-context-compaction__kind">{kindOf(e).name}</span>
              <span className={cx("ax-cut", compacting.includes(e.id) && "ax-shimmer")} title={e.label}>{e.label}</span>
              {!!e.apps?.length && <span className="ax-context-compaction__apps" aria-hidden="true">{e.apps.slice(0, 3).map(logo)}{Math.max(e.total ?? 0, e.apps.length) > 3 && <small className="ax-num">+{Math.max(e.total ?? 0, e.apps.length) - 3}</small>}</span>}
              <span className="ax-num">{e.before !== undefined && <s>{formatCompact(e.before)}</s>}{formatCompact(size(e.tokens))}</span>
            </div>
          </li>
        ))}
      </ul>
      {onCompact && <div className="ax-context-compaction__foot"><span className="ax-context-compaction__legend">{[...new Set(entries.map((e) => e.kind))].map((k) => <span key={k}><i style={{ background: (KINDS[k] ?? KINDS.system).color }} />{(KINDS[k] ?? KINDS.system).name}</span>)}</span><AxButton tone="secondary" disabled={busy || !entries.length} onClick={onCompact}>{busy ? "Compacting…" : "Compact now"}</AxButton></div>}
      {open && (
        <Popover key={open.id} open onClose={() => setCard(null)} anchor={anchor as RefObject<HTMLElement>} width={256} align="end" aria-label={open.label}>
          <div className="ax-context-compaction__card"><b>{open.kind === "summary" ? `${count(open)} entries in this summary` : open.label}</b>
            <ul>{open.kind === "summary" && !open.apps ? (open.replaces ?? []).map((id) => { const e = known.current.get(id); return e && <li key={id}><i style={{ background: kindOf(e).color }} /><span className="ax-cut">{e.label}</span><span className="ax-num ax-muted">{formatCompact(size(e.tokens))}</span></li>; }) : open.apps?.map((a, i) => <li key={i}>{logo(a, i)}<span className="ax-cut">{a.name}</span></li>)}</ul>
            {open.before !== undefined && <p className="ax-num ax-muted">{formatCompact(open.before)} tokens before, {formatCompact(size(open.tokens))} now</p>}
            {!!open.apps && (open.total ?? 0) > open.apps.length && <p className="ax-muted">and {open.total! - open.apps.length} more</p>}
          </div>
        </Popover>
      )}
      <Live>{news}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-context-compaction { width: 100%; max-width: 560px; container-type: inline-size; padding-bottom: 6px; }
.ax-context-compaction b { font-weight: 600; }
.ax-context-compaction__head { display: flex; align-items: center; gap: 8px; padding: 11px 14px 9px; }
.ax-context-compaction__head > .ax-num { display: flex; gap: 10px; margin-inline-start: auto; font-size: 12px; white-space: nowrap; }
.ax-context-compaction__head .ax-num b { color: var(--x-ink); min-width: 30px; text-align: end; }
.ax-context-compaction__head .ax-num b[data-warn] { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
.ax-context-compaction__bar { position: relative; display: flex; direction: ltr; height: 14px; margin: 0 14px 8px; border-radius: 5px; background: var(--x-subtle); }
.ax-context-compaction__bar > i { width: var(--w); min-width: 1px; flex: none; background: var(--tint); box-shadow: inset -1px 0 0 var(--x-surface); animation: ax-context-compaction-grow ${FOLD}ms var(--x-ease); transition: width ${FOLD}ms var(--x-ease), opacity .2s; }
.ax-context-compaction__bar > i:first-child { border-radius: 5px 0 0 5px; }
.ax-context-compaction__bar > i[data-ghost] { min-width: 0; animation: ax-context-compaction-shrink ${FOLD}ms var(--x-ease) forwards; }
.ax-context-compaction__bar > i[data-busy] { animation: ax-context-compaction-breathe .7s ease-in-out infinite alternate; }
.ax-context-compaction[data-lit] .ax-context-compaction__bar > i:not([data-on]) { opacity: .35; }
.ax-context-compaction__bar > span { position: absolute; top: -3px; bottom: -3px; border-left: 1.5px dashed var(--x-muted); }
.ax-context-compaction > ul { max-height: calc(var(--rows) * 32px); overflow-y: auto; padding: 0 6px; scrollbar-width: thin; }
.ax-context-compaction > ul > li { height: 32px; animation: ax-in .35s var(--x-ease); }
.ax-context-compaction > ul > li[data-ghost] { overflow: hidden; animation: ax-context-compaction-fold ${FOLD}ms var(--x-ease) forwards; }
.ax-context-compaction__row { display: flex; align-items: center; gap: 9px; height: 32px; padding: 0 8px; border-radius: 7px; cursor: default; outline-offset: -2px; }
.ax-context-compaction__row:hover { background: var(--x-subtle); }
.ax-context-compaction__row > .ax-cut { flex: 1; }
.ax-context-compaction :is(.ax-context-compaction__row, .ax-context-compaction__legend span) > i, .ax-context-compaction__card li > i:not(.ax-context-compaction__app) { width: 8px; height: 8px; flex: none; border-radius: 2.5px; }
.ax-context-compaction__kind { width: 68px; flex: none; font-size: 12px; color: var(--x-muted); }
.ax-context-compaction__row > .ax-num { font-size: 12px; font-weight: 500; }
.ax-context-compaction s { margin-inline-end: 7px; font-weight: 400; color: var(--x-muted); }
.ax-context-compaction__apps { display: flex; align-items: center; }
.ax-context-compaction__apps small { margin-inline-start: 5px; font-size: 11.5px; color: var(--x-muted); }
.ax-context-compaction__app { display: grid; place-items: center; width: 18px; height: 18px; flex: none; border-radius: 5px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 0 0 2px var(--x-surface); }
.ax-context-compaction__app + .ax-context-compaction__app { margin-inline-start: -5px; }
.ax-context-compaction__app > * { max-width: 14px; max-height: 14px; }
.ax-context-compaction__none { padding: 6px 14px 10px; }
.ax-context-compaction__foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 6px; padding: 8px 8px 2px 14px; border-top: 1px solid var(--x-border); }
.ax-context-compaction__legend { display: flex; flex-wrap: wrap; gap: 2px 12px; font-size: 12px; color: var(--x-muted); }
.ax-context-compaction__legend span { display: inline-flex; align-items: center; gap: 5px; }
.ax-context-compaction__card { display: grid; gap: 6px; font-size: 12px; }
.ax-context-compaction__card b { font-weight: 600; font-size: 13px; }
.ax-context-compaction__card ul { max-height: 190px; overflow-y: auto; }
.ax-context-compaction__card li { display: flex; align-items: center; gap: 8px; line-height: 23px; }
.ax-context-compaction__card li .ax-cut { flex: 1; }
@keyframes ax-context-compaction-grow { from { width: 0; } }
@keyframes ax-context-compaction-shrink { from { width: var(--w); } to { width: 0; } }
@keyframes ax-context-compaction-breathe { from { opacity: .4; } }
@keyframes ax-context-compaction-fold { from { height: 32px; opacity: 1; } 60% { opacity: 0; } to { height: 0; opacity: 0; transform: translateY(-24px); } }
@container (max-width: 420px) { .ax-context-compaction__legend, .ax-context-compaction s, .ax-context-compaction__kind { display: none; } .ax-context-compaction__foot > .ax-btn { margin-inline-start: auto; } }
@media (pointer: coarse) { .ax-context-compaction__foot .ax-btn { height: 40px; } }
`;
