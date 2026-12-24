"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { AxButton, Fold, Icon, Styles, cx, useControllable, useLatest } from "../lib/core";
import { Switch } from "./switch";

export type Memory = {
  id: string;
  text: string;
  category: string;
  /** Shown as given, e.g. "From chat" */
  source?: string;
  /** Shown as given, e.g. "Oct 12" */
  date?: string;
  /** Kept, but not used */
  paused?: boolean;
};
export type MemoryPanelProps = {
  memories: Memory[];
  /** The full list after any change. With it the panel shows exactly the memories you pass; without it changes live inside */
  onChange?: (memories: Memory[]) => void;
  onAdd?: (memory: Memory) => void;
  onEdit?: (id: string, text: string) => void;
  onPause?: (id: string, paused: boolean) => void;
  /** It can still come back with Undo */
  onForget?: (id: string) => void;
  /** Brought back with Undo, at its old place */
  onRestore?: (memory: Memory) => void;
  /** The Use memory switch, controlled */
  enabled?: boolean;
  defaultEnabled?: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  /** Order of the groups and the choices for new memories – by default in the order they appear */
  categories?: string[];
  title?: string;
  /** Height of the list in px before it scrolls */
  maxHeight?: number;
  /** How long Undo stays, in ms */
  undoFor?: number;
  /** Source given to memories added here */
  addedSource?: string;
  /** A button in the last row – Undo takes its place for a moment */
  action?: { label: string; onClick: () => void };
  className?: string;
};

const Pause = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12" /></svg>;
const Play = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>;
/** A number that rolls to its new value */
const Roll = ({ n }: { n: number }) => <span key={n} className="ax-memory-panel__roll ax-num">{n}</span>;

function Writer({ start, label, onSave, onCancel }: { start: string; label: string; onSave: (text: string) => void; onCancel: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(start);
  useLayoutEffect(() => { const el = field.current; if (el) { el.style.height = "0"; el.style.height = `${el.scrollHeight}px`; } }, [text]);
  useEffect(() => { const el = field.current; el?.focus({ preventScroll: true }); el?.setSelectionRange(el.value.length, el.value.length); }, []);
  return (
    <div className="ax-memory-panel__writer">
      <textarea ref={field} rows={1} aria-label={label} placeholder="What should it remember?" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (text.trim()) onSave(text.trim()); } }} />
      <span><AxButton onClick={onCancel}>Cancel</AxButton><AxButton tone="primary" disabled={!text.trim()} onClick={() => onSave(text.trim())}>Save</AxButton></span>
    </div>
  );
}

export function MemoryPanel({ memories, onChange, onAdd, onEdit, onPause, onForget, onRestore, enabled, defaultEnabled = true, onEnabledChange, categories, title = "Memory", maxHeight = 360, undoFor = 5000, addedSource = "You added", action, className }: MemoryPanelProps) {
  const uid = useId();
  const root = useRef<HTMLElement>(null);
  const [own, setOwn] = useState(memories);
  const [on, setOn] = useControllable(enabled, defaultEnabled, onEnabledChange);
  const [filter, setFilter] = useState<string | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [gone, setGone] = useState<{ memory: Memory; at: number } | null>(null);
  const [said, setSaid] = useState("");
  const [count, setCount] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useLatest({ onChange });
  useEffect(() => () => clearTimeout(timer.current), []);

  const source = onChange ? memories : own, list = source.filter((m, i) => source.findIndex((o) => o.id === m.id) === i);
  const change = (next: Memory[]) => { setOwn(next); latest.current.onChange?.(next); };
  const groups = [...new Set([...(categories ?? []), ...list.map((m) => m.category)])];
  const shownGroup = filter !== null && groups.includes(filter) ? filter : null;
  const words = (query ?? "").trim().toLowerCase();
  const hits = (m: Memory) => (!shownGroup || m.category === shownGroup) && (!words || `${m.text} ${m.category} ${m.source ?? ""}`.toLowerCase().includes(words));
  // A forgotten memory stays in place while its row folds away
  const rows = [...list];
  if (gone && !list.some((m) => m.id === gone.memory.id)) rows.splice(gone.at, 0, gone.memory);
  const alive = (m: Memory) => list.some((o) => o.id === m.id);
  const visible = rows.filter((m) => alive(m) && hits(m)).length, paused = list.filter((m) => m.paused).length;
  const short = (text: string) => (text.length > 40 ? `${text.slice(0, 38).trimEnd()}…` : text);

  const forget = (m: Memory) => {
    const row = root.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(m.id)}"]`), next = row?.parentElement?.querySelector<HTMLElement>(`[data-id="${CSS.escape(list.filter(hits)[list.filter(hits).indexOf(m) + 1]?.id ?? "")}"] button`);
    clearTimeout(timer.current);
    setGone({ memory: m, at: list.indexOf(m) }); setSaid("");
    change(list.filter((o) => o.id !== m.id)); onForget?.(m.id);
    timer.current = setTimeout(() => setGone(null), undoFor);
    (next ?? root.current?.querySelector<HTMLElement>(".ax-memory-panel__new"))?.focus({ preventScroll: true });
  };
  const undo = () => {
    if (!gone) return;
    clearTimeout(timer.current);
    const next = [...list]; next.splice(gone.at, 0, gone.memory);
    change(next); onRestore?.(gone.memory); setGone(null); setFilter(null); setQuery(null); setSaid("Brought back");
    const id = gone.memory.id;
    requestAnimationFrame(() => { const row = root.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`); row?.scrollIntoView?.({ block: "nearest" }); row?.querySelector("button")?.focus({ preventScroll: true }); });
  };
  const focusRow = (id: string) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] button`)?.focus());
  const save = (m: Memory, text: string) => { setEditing(null); if (text !== m.text) { change(list.map((o) => (o.id === m.id ? { ...o, text } : o))); onEdit?.(m.id, text); setSaid("Saved"); } focusRow(m.id); };
  const create = (text: string) => {
    const memory: Memory = { id: `${uid}${count}`, text, category: adding || groups[0] || "General", source: addedSource, date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }) };
    setCount(count + 1); change([...list, memory]); onAdd?.(memory); setAdding(null); setFilter(null); setQuery(null); setSaid("Added"); focusRow(memory.id);
  };
  const newButton = () => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(".ax-memory-panel__new")?.focus());
  const chips = (options: string[], value: string, pick: (v: string) => void, label: string, counts: boolean) => (
    <div className="ax-memory-panel__chips" role="radiogroup" aria-label={label} onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { const items = [...e.currentTarget.querySelectorAll<HTMLElement>("button")], i = items.indexOf(document.activeElement as HTMLElement), step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; e.preventDefault(); const to = items[(i + step + items.length) % items.length]; to.focus(); to.click(); to.scrollIntoView?.({ block: "nearest", inline: "nearest" }); }}>
      {options.map((o) => <button key={o} type="button" role="radio" aria-checked={o === value} tabIndex={o === value ? 0 : -1} onClick={() => pick(o)}>{o || "All"}{counts && <Roll n={o ? list.filter((m) => m.category === o).length : list.length} />}</button>)}
    </div>
  );
  const status = gone ? `Forgot “${short(gone.memory.text)}”` : editing ? "Enter saves, Esc cancels" : !on ? "Memory is off" : words || shownGroup ? `${visible} of ${list.length} shown` : said || `${list.length} ${list.length === 1 ? "memory" : "memories"}${paused ? `, ${paused} paused` : ""}`;

  return (
    <section ref={root} role="group" className={cx("ax ax-card ax-memory-panel", className)} aria-labelledby={`${uid}t`} data-off={!on || undefined}>
      <Styles id="memory-panel" css={css} />
      <header className="ax-memory-panel__head"><h3 id={`${uid}t`} className="ax-cut">{title}</h3><Roll n={list.length} />
        <Switch size="sm" className="ax-memory-panel__switch" label={<span className="ax-memory-panel__use">Use memory</span>} aria-label="Use memory" aria-controls={`${uid}n`} checked={on} onChange={(e) => setOn(e.target.checked)} /></header>
      <Fold open={!on} id={`${uid}n`}><p className="ax-memory-panel__note">Nothing here is used or added while memory is off. Your memories are kept.</p></Fold>
      <div className="ax-memory-panel__tools">
        {query === null ? chips(["", ...groups], shownGroup ?? "", (v) => setFilter(v || null), "Category", true)
          : <label className="ax-memory-panel__search"><Icon name="search" size={14} /><input autoFocus aria-label="Search memories" placeholder="Search memories" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setQuery(null); requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(".ax-memory-panel__find")?.focus()); } }} /></label>}
        <AxButton square className="ax-memory-panel__find" aria-label={query === null ? "Search memories" : "Close search"} onClick={() => setQuery(query === null ? "" : null)}><Icon name={query === null ? "search" : "close"} size={14} /></AxButton>
      </div>
      <div className="ax-memory-panel__list" style={{ maxHeight }}>
        {groups.map((group, g) => {
          const mine = rows.filter((m) => m.category === group);
          if (!mine.length) return null;
          return (
            <section key={group} aria-labelledby={`${uid}g${g}`}>
              <Fold open={mine.some((m) => alive(m) && hits(m))}><h4 id={`${uid}g${g}`}>{group}</h4></Fold>
              {mine.map((m) => {
                const shows = alive(m) && hits(m);
                return (
                  <Fold key={m.id} open={shows} className={cx("ax-memory-panel__fold", !alive(m) && "ax-memory-panel__gone")}>
                    <div className="ax-memory-panel__row" data-id={m.id} data-paused={m.paused || undefined}>
                      {editing === m.id && shows ? <Writer start={m.text} label="Edit memory" onSave={(t) => save(m, t)} onCancel={() => { setEditing(null); focusRow(m.id); }} /> : <>
                        <div><p dir="auto">{m.text}</p><small>{[m.source, m.date].filter(Boolean).join(" · ")}{m.paused && <span className="ax-memory-panel__tag">Paused</span>}</small></div>
                        <span className="ax-memory-panel__acts">
                          <AxButton square aria-label={`Edit “${short(m.text)}”`} title="Edit" onClick={() => setEditing(m.id)}><Icon name="pencil" size={14} /></AxButton>
                          <AxButton square aria-label={`${m.paused ? "Resume" : "Pause"} “${short(m.text)}”`} title={m.paused ? "Resume" : "Pause"} onClick={() => { change(list.map((o) => (o.id === m.id ? { ...o, paused: !m.paused } : o))); onPause?.(m.id, !m.paused); setSaid(""); }}><span key={String(!!m.paused)} className="ax-memory-panel__swap">{m.paused ? <Play /> : <Pause />}</span></AxButton>
                          <AxButton square aria-label={`Forget “${short(m.text)}”`} title="Forget" onClick={() => forget(m)}><Icon name="trash" size={14} /></AxButton>
                        </span></>}
                    </div>
                  </Fold>
                );
              })}
            </section>
          );
        })}
        {!visible && <p className="ax-memory-panel__empty">{list.length ? "Nothing matches" : "Nothing remembered yet"}</p>}
      </div>
      <div className="ax-memory-panel__add">
        <Fold open={adding === null}><button type="button" className="ax-memory-panel__new" onClick={() => { setAdding(shownGroup ?? groups[0] ?? "General"); setEditing(null); }}><Icon name="plus" size={14} />New memory</button></Fold>
        <Fold open={adding !== null}>{adding !== null && <div className="ax-memory-panel__create">{groups.length > 1 && chips(groups, adding, setAdding, "Category of the new memory", false)}<Writer start="" label="New memory" onSave={create} onCancel={() => { setAdding(null); newButton(); }} /></div>}</Fold>
      </div>
      <footer className="ax-memory-panel__foot"><span role="status" className="ax-cut"><span key={status} className="ax-memory-panel__said">{status}</span></span>{gone ? <AxButton onClick={undo}>Undo</AxButton> : action && <AxButton onClick={action.onClick}>{action.label}</AxButton>}</footer>
    </section>
  );
}

const css = /* css */ `
.ax-memory-panel { width: 100%; max-width: 400px; container-type: inline-size; overflow: hidden; }
.ax-memory-panel__head { display: flex; align-items: center; gap: 8px; height: 48px; padding: 0 14px; } .ax-memory-panel__head h3 { font-size: 13px; font-weight: 600; } .ax-memory-panel__head > .ax-memory-panel__roll { font-size: 12px; color: var(--x-muted); } .ax-memory-panel__switch { margin-left: auto; } .ax-memory-panel__use { font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-memory-panel__roll { display: inline-block; animation: ax-memory-panel-roll .3s var(--x-ease); } @keyframes ax-memory-panel-roll { from { transform: translateY(50%); opacity: 0; } }
.ax-memory-panel__note { padding: 0 14px 12px; font-size: 12px; line-height: 17px; color: var(--x-muted); }
.ax-memory-panel__tools { display: flex; align-items: center; gap: 4px; height: 36px; padding: 0 8px 6px 12px; } .ax-memory-panel__chips { display: flex; flex: 1; gap: 4px; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 3px; margin: -3px; mask-image: linear-gradient(90deg, #000 calc(100% - 20px), transparent); padding-right: 20px; }
.ax-memory-panel__chips button { flex: none; display: flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px; border-radius: 13px; font-size: 12px; color: var(--x-muted); transition: background-color .15s, color .15s; } .ax-memory-panel__chips button:hover { color: var(--x-ink); } .ax-memory-panel__chips [aria-checked="true"] { background: var(--x-subtle); box-shadow: inset 0 0 0 1px var(--x-border); color: var(--x-ink); } .ax-memory-panel__chips .ax-memory-panel__roll { color: var(--x-faint); }
.ax-memory-panel__search { display: flex; align-items: center; gap: 8px; flex: 1; height: 28px; color: var(--x-muted); animation: ax-memory-panel-in .2s ease; } .ax-memory-panel__search input { flex: 1; min-width: 0; border: 0; outline: none; background: none; color: var(--x-ink); font-size: 13px; } @keyframes ax-memory-panel-in { from { opacity: 0; } }
.ax-memory-panel__list { overflow-y: auto; border-top: 1px solid var(--x-border); padding: 4px 6px 8px; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; transition: opacity .25s; } .ax-memory-panel[data-off] .ax-memory-panel__list { opacity: .5; } .ax-memory-panel__list h4 { padding: 10px 8px 4px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-memory-panel__fold { transition-property: grid-template-rows, opacity, filter, visibility; } .ax-memory-panel__gone { filter: blur(3px); }
.ax-memory-panel__row { position: relative; display: flex; align-items: flex-start; gap: 8px; padding: 7px 8px; border-radius: 8px; } .ax-memory-panel__row:hover, .ax-memory-panel__row:focus-within { background: var(--x-subtle); } .ax-memory-panel__row > div:first-child { flex: 1; min-width: 0; } .ax-memory-panel__row p { font-size: 13px; line-height: 18px; overflow-wrap: anywhere; transition: color .2s; } .ax-memory-panel__row[data-paused] p { color: var(--x-faint); } .ax-memory-panel__row small { display: flex; align-items: center; gap: 6px; min-height: 18px; font-size: 12px; color: var(--x-muted); } .ax-memory-panel__tag { padding: 0 6px; border-radius: 5px; line-height: 16px; box-shadow: inset 0 0 0 1px var(--x-border2); animation: ax-memory-panel-in .25s ease; }
.ax-memory-panel__acts { position: absolute; top: 4px; right: 5px; display: flex; border-radius: 7px; background: var(--x-subtle); box-shadow: -10px 0 10px var(--x-subtle); opacity: 0; transition: opacity .15s; } .ax-memory-panel__row:hover .ax-memory-panel__acts, .ax-memory-panel__row:focus-within .ax-memory-panel__acts { opacity: 1; } .ax-memory-panel__acts .ax-btn { width: 26px; height: 26px; } .ax-memory-panel__swap { display: grid; animation: ax-pop .2s var(--x-ease); } @media (hover: none) { .ax-memory-panel__acts { position: static; background: none; box-shadow: none; opacity: 1; } .ax-memory-panel__acts .ax-btn { width: 32px; height: 36px; } }
.ax-memory-panel__writer { width: 100%; } .ax-memory-panel__writer textarea { display: block; width: 100%; padding: 7px 9px; border: 0; border-radius: 7px; outline: none; resize: none; overflow: hidden; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); color: var(--x-ink); font-size: 13px; line-height: 18px; } .ax-memory-panel__writer textarea:focus { box-shadow: 0 0 0 1px var(--x-faint); } .ax-memory-panel__writer > span { display: flex; justify-content: flex-end; gap: 4px; margin-top: 6px; }
.ax-memory-panel__empty { padding: 28px 8px; text-align: center; color: var(--x-muted); }
.ax-memory-panel__add { border-top: 1px solid var(--x-border); } .ax-memory-panel__new { display: flex; align-items: center; gap: 7px; width: 100%; height: 40px; padding: 0 14px; font-size: 13px; color: var(--x-muted); } .ax-memory-panel__new:hover { color: var(--x-ink); background: var(--x-subtle); } .ax .ax-memory-panel__new:focus-visible { outline-offset: -2px; } .ax-memory-panel__create { padding: 10px 12px; } .ax-memory-panel__create .ax-memory-panel__chips { margin-bottom: 7px; }
.ax-memory-panel__foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 40px; padding: 4px 6px 4px 14px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); } .ax-memory-panel__said { animation: ax-memory-panel-in .25s ease; }
@container (max-width: 359.9px) { .ax-memory-panel__chips .ax-memory-panel__roll { display: none; } } @container (max-width: 319.9px) { .ax-memory-panel__use { display: none; } }
`;
