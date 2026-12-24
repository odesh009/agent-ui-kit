"use client";
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { AxButton, Icon, Live, Styles, cx, prefersReduced } from "../lib/core";
import { clamp } from "../lib/agent";

export type DiffSegment = { type: "equal"; text: string } | { type: "change"; remove: string; insert: string };
export type InlineDiffHandle = {
  highlight: (index: number | null) => void;
  accept: (index: number) => void;
  reject: (index: number) => void;
  acceptAll: () => void;
  rejectAll: () => void;
  undo: () => void;
  reset: () => void;
};
export type InlineDiffProps = {
  /** The text as it is now */
  original?: string;
  /** The text the AI suggests – compared word by word */
  suggested?: string;
  /** Ready segments instead of original and suggested */
  changes?: DiffSegment[];
  /** The text so far, on every decision and undo – pending changes keep the original words */
  onChange?: (text: string) => void;
  /** The final text, when the last change is decided */
  onDone?: (text: string) => void;
  /** Small line at the top of the card */
  label?: string;
  className?: string;
  ref?: Ref<InlineDiffHandle>;
};
type Choice = "accepted" | "rejected";

/** Word diff: longest common run of words, spaces between two changes join them */
function diffWords(a: string, b: string): DiffSegment[] {
  const words = (s: string) => s.match(/\s+|[\p{L}\p{N}'’_-]+|[^\s\p{L}\p{N}]/gu) ?? [];
  const x = words(a), y = words(b);
  let head = 0, tail = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  while (tail < x.length - head && tail < y.length - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail++;
  const p = x.slice(head, x.length - tail), q = y.slice(head, y.length - tail), out: DiffSegment[] = [];
  const equal = (text: string) => { const last = out.at(-1); if (!text) return; if (last?.type === "equal") last.text += text; else out.push({ type: "equal", text }); };
  const change = (remove: string, insert: string) => { const last = out.at(-1); if (last?.type === "change") { last.remove += remove; last.insert += insert; } else out.push({ type: "change", remove, insert }); };
  equal(x.slice(0, head).join(""));
  // Texts too long to compare word by word become one change
  if (p.length * q.length > 4e6) change(p.join(""), q.join(""));
  else {
    const w = q.length + 1, lcs = new Uint32Array((p.length + 1) * w);
    for (let i = p.length - 1; i >= 0; i--) for (let j = q.length - 1; j >= 0; j--) lcs[i * w + j] = p[i] === q[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < p.length || j < q.length) {
      if (i < p.length && j < q.length && p[i] === q[j]) { equal(p[i]); i++; j++; }
      else if (j >= q.length || (i < p.length && lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) change(p[i++], "");
      else change("", q[j++]);
    }
  }
  equal(x.slice(x.length - tail).join(""));
  const merged: DiffSegment[] = [];
  for (let i = 0; i < out.length; i++) {
    const last = merged.at(-1), now = out[i], next = out[i + 1];
    if (last?.type === "change" && now.type === "equal" && !now.text.trim() && next?.type === "change") { last.remove += now.text + next.remove; last.insert += now.text + next.insert; i++; } else merged.push({ ...now });
  }
  return merged;
}

export function InlineDiff({ original = "", suggested = "", changes, onChange, onDone, label, className, ref }: InlineDiffProps) {
  const segments = useMemo(() => changes ?? diffWords(original, suggested), [changes, original, suggested]);
  const total = segments.filter((s) => s.type === "change").length;
  // One entry per step, so Undo takes back an Accept all in one go
  const [history, setHistory] = useState<Record<number, Choice>[]>([{}]);
  const [focused, setFocused] = useState<number | null>(null);
  const [lit, setLit] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const [spot, setSpot] = useState({ x: 0, y: 0, ready: false });
  const card = useRef<HTMLDivElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const picks = history.at(-1)!;
  const pending = Array.from({ length: total }, (_, i) => i).filter((i) => !picks[i]);
  const done = total > 0 && !pending.length;
  const wanted = focused ?? lit, open = wanted !== null && pending.includes(wanted) ? wanted : null;
  const source = useRef(segments);
  if (source.current !== segments) { source.current = segments; if (history.length > 1) setHistory([{}]); }

  const text = (choices: Record<number, Choice>) => { let n = 0; return segments.map((s) => (s.type === "equal" ? s.text : choices[n++] === "accepted" ? s.insert : s.remove)).join(""); };
  const el = (i: number) => card.current?.querySelector<HTMLElement>(`[data-change="${i}"]`);
  const after = (i: number, left: number[]) => left.find((n) => n > i) ?? left[0];
  const apply = (which: number[], choice: Choice, words?: string) => {
    const hits = which.filter((i) => pending.includes(i));
    if (!hits.length) return;
    const next = { ...picks, ...Object.fromEntries(hits.map((i) => [i, choice])) }, left = pending.filter((i) => !hits.includes(i));
    const inside = card.current?.contains(document.activeElement), wasLit = focused === null && lit !== null;
    setHistory([...history, next]);
    setSaid(`${words ?? (choice === "accepted" ? "Accepted" : "Rejected")}. ${left.length ? `${left.length} left` : "All changes reviewed"}`);
    onChange?.(text(next));
    if (!left.length) { setLit(null); setFocused(null); onDone?.(text(next)); if (inside) requestAnimationFrame(() => undoButton.current?.focus()); return; }
    const to = after(hits.at(-1)!, left);
    if (wasLit) setLit(to);
    else if (focused !== null) el(to)?.focus();
  };
  const undo = () => {
    if (history.length < 2) return;
    const back = history.at(-2)!, first = Array.from({ length: total }, (_, i) => i).find((i) => picks[i] && !back[i]);
    setHistory(history.slice(0, -1));
    setSaid(`Undone. ${total - Object.keys(back).length} left`);
    onChange?.(text(back));
    if (first !== undefined && card.current?.contains(document.activeElement)) requestAnimationFrame(() => el(first)?.focus());
  };
  const step = (by: number) => {
    if (!pending.length) return;
    const at = open === null ? (by > 0 ? -1 : 0) : pending.indexOf(open), to = pending[(at + by + pending.length) % pending.length], node = el(to);
    setFocused(null); setLit(to);
    const r = node?.getBoundingClientRect();
    if (r && (r.top < 60 || r.bottom > window.innerHeight - 20)) node!.scrollIntoView({ block: "center", behavior: prefersReduced() ? "auto" : "smooth" });
  };
  useImperativeHandle(ref, () => ({
    highlight: setLit, accept: (i) => apply([i], "accepted"), reject: (i) => apply([i], "rejected"), acceptAll: () => apply(pending, "accepted", "All accepted"), rejectAll: () => apply(pending, "rejected", "All rejected"), undo,
    reset: () => { setHistory([{}]); setLit(null); setSaid(""); },
  }));

  // The popover sits above the first line of the change and stays inside the card
  useLayoutEffect(() => {
    const box = card.current, node = open !== null ? el(open) : null;
    if (!box || !node) return setSpot((s) => (s.ready ? { ...s, ready: false } : s));
    const place = () => {
      const r = node.getClientRects()[0] ?? node.getBoundingClientRect(), c = box.getBoundingClientRect(), half = (box.querySelector<HTMLElement>("[data-pop]")?.offsetWidth ?? 150) / 2;
      setSpot({ x: clamp(r.left + r.width / 2 - c.left, half + 8, Math.max(half + 8, c.width - half - 8)), y: r.top - c.top, ready: true });
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(place);
    observer.observe(box);
    return () => observer.disconnect();
  }, [open, history]);
  useEffect(() => { if (lit === null) return; const away = (e: PointerEvent) => { if (!card.current?.contains(e.target as Node)) setLit(null); }; document.addEventListener("pointerdown", away); return () => document.removeEventListener("pointerdown", away); }, [lit]);

  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape" && open !== null) { event.stopPropagation(); setLit(null); if (focused !== null) el(focused)?.blur(); return; }
    if (focused === null || event.metaKey || event.ctrlKey || event.altKey) return;
    const yes = /^(y|Enter)$/i.test(event.key), no = /^(n|Backspace)$/i.test(event.key);
    if (yes || no) { event.preventDefault(); apply([focused], yes ? "accepted" : "rejected"); }
  };

  let n = -1;
  return (
    <div ref={card} className={cx("ax ax-card ax-inline-diff", className)} onKeyDown={keys}>
      <Styles id="inline-diff" css={css} />
      <Live>{said}</Live>
      <div className="ax-inline-diff__bar">
        <div className="ax-inline-diff__tools" data-on={!done || undefined} inert={done}>
          {label && <span className="ax-cut" title={label}>{label}</span>}
          <span className="ax-inline-diff__count ax-num">{total ? `${pending.length} of ${total} left` : "No changes"}</span>
          {total > 0 && <><span className="ax-inline-diff__arrows"><AxButton square aria-label="Previous change" onClick={() => step(-1)}><Icon name="left" size={14} /></AxButton><AxButton square aria-label="Next change" onClick={() => step(1)}><Icon name="right" size={14} /></AxButton></span>
            {history.length > 1 && <AxButton square aria-label="Undo" onClick={undo}><Undo /></AxButton>}
            <AxButton onClick={() => apply(pending, "rejected", "All rejected")}>Reject all</AxButton><AxButton tone="secondary" onClick={() => apply(pending, "accepted", "All accepted")}>Accept all</AxButton></>}
        </div>
        <div className="ax-inline-diff__tools" data-on={done || undefined} inert={!done}>
          <svg className="ax-inline-diff__check" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500" pathLength={1} /></svg><span>All changes reviewed</span>
          <button ref={undoButton} type="button" className="ax-btn ax-inline-diff__undo" onClick={undo}><Undo />Undo</button>
        </div>
      </div>
      <p className="ax-inline-diff__text">
        {segments.map((s, k) => {
          if (s.type === "equal") return <span key={k}>{s.text}</span>;
          const i = ++n, choice = picks[i], what = s.remove.trim() ? (s.insert.trim() ? `replace “${s.remove.trim()}” with “${s.insert.trim()}”` : `delete “${s.remove.trim()}”`) : `add “${s.insert.trim()}”`;
          const sides = <>{s.remove && <del aria-hidden={choice === "accepted" || undefined}>{s.remove}</del>}{s.insert && <ins aria-hidden={choice === "rejected" || undefined}>{s.insert}</ins>}</>;
          return choice ? <span key={k} data-choice={choice} className="ax-inline-diff__change">{sides}</span> : (
            <span key={k} role="button" tabIndex={0} data-change={i} data-open={open === i || undefined} className="ax-inline-diff__change" aria-label={`Suggestion ${i + 1} of ${total}: ${what}. Press Y to accept, N to reject`} onFocus={() => { setFocused(i); setLit(null); }} onBlur={() => setFocused((f) => (f === i ? null : f))}>{sides}</span>
          );
        })}
        {!segments.length && <span className="ax-muted">Nothing to compare</span>}
      </p>
      <div data-pop className="ax-inline-diff__pop" data-on={(open !== null && spot.ready) || undefined} inert={open === null} style={{ left: spot.x, top: spot.y }} onPointerDown={(e) => e.preventDefault()}>
        <button type="button" tabIndex={-1} aria-label="Reject this change" onClick={() => open !== null && apply([open], "rejected")}><Icon name="close" size={13} strokeWidth={2.2} />Reject<kbd className="ax-kbd">N</kbd></button>
        <button type="button" tabIndex={-1} aria-label="Accept this change" onClick={() => open !== null && apply([open], "accepted")}><Icon name="check" size={13} strokeWidth={2.2} />Accept<kbd className="ax-kbd">Y</kbd></button>
      </div>
    </div>
  );
}

const Undo = () => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-4" /></svg>;

const css = /* css */ `
.ax-inline-diff { position: relative; width: 100%; container-type: inline-size; }
.ax-inline-diff__bar { display: grid; min-height: 44px; border-bottom: 1px solid var(--x-border); }
.ax-inline-diff__tools { grid-area: 1 / 1; display: flex; align-items: center; gap: 2px; min-width: 0; padding: 8px 8px 8px 14px; font-size: 12px; opacity: 0; visibility: hidden; transition: opacity .25s, visibility .25s; } .ax-inline-diff__tools[data-on] { opacity: 1; visibility: visible; }
.ax-inline-diff__tools > .ax-cut { font-weight: 500; font-size: 13px; margin-right: 8px; } .ax-inline-diff__count { color: var(--x-muted); white-space: nowrap; margin-right: auto; } .ax .ax-inline-diff__tools .ax-btn { font-size: 12px; } .ax-inline-diff__arrows { display: flex; }
.ax-inline-diff__check { margin-right: 8px; flex: none; } .ax-inline-diff__check path { fill: none; stroke: var(--x-green); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1; } .ax-inline-diff__tools[data-on] .ax-inline-diff__check path { stroke-dashoffset: 0; transition: stroke-dashoffset .4s .15s var(--x-ease); } .ax-inline-diff__undo { margin-left: auto; }
.ax-inline-diff__text { padding: 14px 16px 18px; font-size: 14px; line-height: 26px; white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-inline-diff__change { border-radius: 4px; } .ax-inline-diff__change[role] { cursor: pointer; transition: box-shadow .15s; } .ax-inline-diff__change[data-open] { box-shadow: 0 0 0 2px color-mix(in srgb, var(--x-ink) 16%, transparent); box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.ax-inline-diff__change :is(del, ins) { text-decoration: none; padding: 2px 1px; border-radius: 3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; transition: font-size .28s var(--x-ease), opacity .2s, background-color .4s, color .3s, padding .28s; }
.ax-inline-diff__change del { color: color-mix(in srgb, var(--x-red) 75%, var(--x-ink)); background: color-mix(in srgb, var(--x-red) 11%, transparent); text-decoration: line-through; text-decoration-thickness: 1px; } .ax-inline-diff__change ins { color: color-mix(in srgb, var(--x-green) 72%, var(--x-ink)); background: color-mix(in srgb, var(--x-green) 13%, transparent); }
.ax-inline-diff__change[data-choice="accepted"] ins, .ax-inline-diff__change[data-choice="rejected"] del { background: transparent; color: inherit; text-decoration: none; padding-inline: 0; }
.ax-inline-diff__change[data-choice="accepted"] del, .ax-inline-diff__change[data-choice="rejected"] ins { font-size: 0; opacity: 0; padding: 0; animation: ax-inline-diff-out .28s var(--x-ease); } @keyframes ax-inline-diff-out { from { font-size: 14px; opacity: 1; } }
.ax-inline-diff__pop { position: absolute; z-index: 5; display: flex; padding: 3px; border-radius: 8px; background: var(--x-overlay); box-shadow: var(--x-pop); translate: -50% calc(-100% - 4px); opacity: 0; visibility: hidden; transform: translateY(4px); transition: opacity .15s, transform .2s var(--x-ease), visibility .15s, left .18s var(--x-ease), top .18s var(--x-ease); } .ax-inline-diff__pop[data-on] { opacity: 1; visibility: visible; transform: none; }
.ax-inline-diff__pop button { display: flex; align-items: center; gap: 5px; height: 26px; padding: 0 6px; border-radius: 5px; font-size: 12px; font-weight: 500; white-space: nowrap; } .ax-inline-diff__pop button:hover { background: var(--x-subtle); } .ax-inline-diff__pop button > svg { color: var(--x-red); } .ax-inline-diff__pop button + button > svg { color: var(--x-green); }
@container (max-width: 479.9px) { .ax-inline-diff__tools > .ax-cut { display: none; } } @container (max-width: 359.9px) { .ax-inline-diff__arrows { display: none; } }
@media (pointer: coarse) { .ax-inline-diff__pop button { height: 40px; padding: 0 12px; } .ax-inline-diff__pop kbd { display: none; } }
`;
