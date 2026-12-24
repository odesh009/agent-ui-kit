"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Fold, Icon, Live, Styles, cx, moveIndex, useWidth } from "../lib/core";

export type DecisionOption = {
  id: string;
  title: string;
  /** One line under the title */
  summary?: string;
  /** Marks the agent's own suggestion – at most one */
  recommended?: boolean;
  /** Shown on top of a tile (kind "pick") */
  preview?: ReactNode;
  /** A sketched preview instead of your own: rows of a small wireframe */
  blocks?: ("title" | "text" | "image" | "button" | "columns")[];
};
export type Decision = {
  id: string;
  question: string;
  /** What the question belongs to */
  task?: string;
  /** Rows, tiles with previews, or approve / decline */
  kind?: "decision" | "pick" | "approval";
  options?: DecisionOption[];
  /** Two or three facts for an approval */
  facts?: { label: string; value: string }[];
};
export type DecisionAnswer = { option: string } | { text: string } | "approve" | "decline";
export type DecisionCardLabels = {
  needsYou: string; later: string; show: string; recommended: string; approve: string; decline: string; own: string; send: string; previous: string; next: string;
  waiting: (n: number) => string;
  of: (i: number, n: number) => string;
};
export type DecisionCardProps = {
  /** The open decisions, oldest first – an answered one leaves the card at once */
  decisions: Decision[];
  /** { option } for a row or tile, { text } for own words, "approve" or "decline" */
  onDecide?: (id: string, answer: DecisionAnswer) => void;
  /** Later or Esc folded the card */
  onLater?: (id: string) => void;
  defaultFolded?: boolean;
  /** Change it to bring the card up: it unfolds, pulses once and focuses the selected row */
  reveal?: number;
  labels?: Partial<DecisionCardLabels>;
  className?: string;
};

const LABELS: DecisionCardLabels = {
  needsYou: "Needs your answer", later: "Later", show: "Show", recommended: "Recommended", approve: "Approve", decline: "Decline", own: "Or say it in your own words…", send: "Send", previous: "Previous decision", next: "Next decision",
  waiting: (n) => `${n} decision${n === 1 ? "" : "s"} waiting`,
  of: (i, n) => `${i} of ${n}`,
};

export function DecisionCard({ decisions, onDecide, onLater, defaultFolded = false, reveal, labels, className }: DecisionCardProps) {
  const t = { ...LABELS, ...labels };
  const [answered, setAnswered] = useState<Set<string>>(new Set());
  const [at, setAt] = useState<string>();
  const [folded, setFolded] = useState(defaultFolded);
  const [cursor, setCursor] = useState<{ id: string; i: number }>();
  const [text, setText] = useState("");
  const [said, setSaid] = useState("");
  const [pulse, setPulse] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const inside = useRef(false);
  const uid = useId();
  const narrow = useWidth(root) < 420;

  const open = decisions.filter((d) => !answered.has(d.id));
  const index = Math.max(0, open.findIndex((d) => d.id === at));
  const last = useRef<Decision>(undefined);
  const live = open[index];
  // The last answered decision stays in the DOM while the card folds away
  const now = live ?? last.current;
  useEffect(() => { if (live) last.current = live; });
  const [gone, setGone] = useState(!open.length);
  useEffect(() => {
    if (open.length) return setGone(false);
    const timer = setTimeout(() => setGone(true), 340);
    return () => clearTimeout(timer);
  }, [open.length]);
  // An id your array dropped may come back later as a new question
  useEffect(() => setAnswered((old) => { const keep = [...old].filter((id) => decisions.some((d) => d.id === id)); return keep.length === old.size ? old : new Set(keep); }), [decisions]);

  const approval = now?.kind === "approval";
  const rows: DecisionOption[] = approval ? [{ id: "approve", title: t.approve }, { id: "decline", title: t.decline }] : now?.options ?? [];
  const tiles = now?.kind === "pick" && !narrow;
  const picked = Math.min(rows.length - 1, cursor && cursor.id === now?.id ? cursor.i : Math.max(0, rows.findIndex((o) => o.recommended)));
  const focusRow = (i = picked) => (root.current?.querySelectorAll<HTMLElement>("[role=option]")[i] ?? field.current)?.focus();

  useLayoutEffect(() => {
    setText("");
    const active = document.activeElement;
    if (inside.current && !folded && !active?.closest("[data-pager]")) focusRow();
  }, [live?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(reveal);
  useEffect(() => {
    if (reveal === first.current) return;
    first.current = reveal;
    setFolded(false);
    setPulse((n) => n + 1);
    const frame = requestAnimationFrame(() => focusRow());
    return () => cancelAnimationFrame(frame);
  }, [reveal]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!now || gone) return <div className={cx("ax ax-decision-card", className)}><Styles id="decision-card" css={css} /><Live>{said}</Live></div>;

  const decide = (answer: DecisionAnswer, words: string) => {
    if (!live) return;
    const left = open.length - 1;
    setSaid(`${words}. ${left ? t.waiting(left) : ""}`);
    setAt(open[index + 1]?.id ?? open[0]?.id);
    setAnswered((old) => new Set(old).add(live.id));
    onDecide?.(live.id, answer);
  };
  const choose = (i: number) => { const o = rows[i]; if (o) decide(approval ? (o.id as "approve" | "decline") : { option: o.id }, o.title); };
  const later = () => {
    setFolded(true);
    setSaid(t.waiting(open.length));
    onLater?.(now.id);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-show]")?.focus());
  };
  const page = (step: number) => setAt(open[(index + step + open.length) % open.length].id);
  const keys = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing || folded) return;
    const own = event.target === field.current;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); return later(); }
    if (own) {
      if (event.key === "Enter" && text.trim()) { event.preventDefault(); decide({ text: text.trim() }, text.trim()); }
      if (event.key === "ArrowUp" && !text && rows.length) { event.preventDefault(); focusRow(rows.length - 1); }
      return;
    }
    const n = +event.key;
    if (n >= 1 && n <= rows.length + 1) { event.preventDefault(); return n > rows.length ? field.current?.focus() : choose(n - 1); }
    if ((event.target as HTMLElement).role !== "option" && (event.target as HTMLElement).getAttribute("role") !== "option") return;
    if (event.key === "ArrowDown" && (tiles || picked === rows.length - 1)) { event.preventDefault(); return field.current?.focus(); }
    if (/Arrow/.test(event.key) && /Left|Right/.test(event.key) !== !!tiles) return;
    const next = moveIndex(event.key, picked, rows.length);
    if (next !== null) { event.preventDefault(); focusRow(next); }
  };

  return (
    <div
      ref={root}
      className={cx("ax ax-decision-card", className)}
      role="group"
      aria-labelledby={`${uid}q`}
      onKeyDown={keys}
      onFocus={() => (inside.current = true)}
      onBlur={(event) => (inside.current = !!root.current?.contains(event.relatedTarget))}
    >
      <Styles id="decision-card" css={css} />
      <Live>{said}</Live>
      <Fold open={!!live} className="ax-decision-card__away">
        <div className="ax-card ax-decision-card__card">
          {pulse > 0 && <span key={pulse} className="ax-decision-card__pulse" aria-hidden="true" />}
          <Fold open={folded}>
            <div className="ax-decision-card__folded">
              <span className="ax-num">{t.waiting(open.length)}</span><span aria-hidden="true" className="ax-muted">·</span>
              <button type="button" data-show className="ax-decision-card__show" onClick={() => { setFolded(false); requestAnimationFrame(() => focusRow()); }}>{t.show}</button>
            </div>
          </Fold>
          <Fold open={!folded}>
            <div className="ax-decision-card__body">
              <div className="ax-decision-card__top">
                <span className="ax-cut ax-muted"><b>{t.needsYou}</b>{now.task && <> · {now.task}</>}</span>
                {open.length > 1 && (
                  <span className="ax-decision-card__pager" data-pager>
                    <AxButton square aria-label={t.previous} onClick={() => page(-1)}><Icon name="left" size={14} /></AxButton>
                    <span className="ax-num">{t.of(index + 1, open.length)}</span>
                    <AxButton square aria-label={t.next} onClick={() => page(1)}><Icon name="right" size={14} /></AxButton>
                  </span>
                )}
                <AxButton className="ax-decision-card__later" aria-keyshortcuts="Escape" onClick={later}>{t.later}</AxButton>
              </div>
              <div key={now.id} className="ax-in">
                <p className="ax-decision-card__q" id={`${uid}q`}>{now.question}</p>
                {!!now.facts?.length && <dl className="ax-decision-card__facts">{now.facts.map((f, i) => <div key={i}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}
                {rows.length > 0 && (
                  <div role="listbox" aria-labelledby={`${uid}q`} aria-orientation={tiles ? "horizontal" : "vertical"} className="ax-decision-card__rows" data-tiles={now.kind === "pick" || undefined}>
                    {rows.map((o, i) => (
                      <button key={i} type="button" role="option" aria-selected={i === picked} aria-keyshortcuts={`${i + 1}`} tabIndex={i === picked ? 0 : -1} className="ax-decision-card__row" onFocus={() => setCursor({ id: now.id, i })} onClick={() => choose(i)}>
                        {now.kind === "pick" && (o.preview || o.blocks) && <span className="ax-decision-card__preview" aria-hidden="true">{o.preview ?? o.blocks!.map((b, k) => <i key={k} data-block={b} />)}</span>}
                        <kbd className="ax-kbd" aria-hidden="true">{i + 1}</kbd>
                        <span className="ax-decision-card__words">
                          <span className="ax-decision-card__title"><span>{o.title}</span>{o.recommended && <em>{t.recommended}</em>}</span>
                          {o.summary && <span className="ax-cut ax-muted" title={o.summary}>{o.summary}</span>}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="ax-decision-card__own">
                  <kbd className="ax-kbd" aria-hidden="true">{rows.length + 1}</kbd>
                  <input ref={field} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.own} aria-label={t.own} aria-keyshortcuts={`${rows.length + 1}`} />
                  {text.trim() && <AxButton square tone="primary" aria-label={t.send} onClick={() => decide({ text: text.trim() }, text.trim())}><Icon name="up" size={14} /></AxButton>}
                </div>
              </div>
            </div>
          </Fold>
        </div>
      </Fold>
    </div>
  );
}

const css = /* css */ `
.ax-decision-card { width: 100%; container-type: inline-size; }
.ax-decision-card__away > div { padding: 1px; margin: -1px; }
.ax-decision-card__card { position: relative; overflow: hidden; box-shadow: var(--x-shadow), 0 6px 20px -10px color-mix(in srgb, var(--x-ink) 22%, transparent); margin-bottom: 10px; }
.ax-decision-card__pulse { position: absolute; inset: 0; background: var(--x-ink); opacity: 0; pointer-events: none; animation: ax-decision-card-pulse .9s ease-out; }
@keyframes ax-decision-card-pulse { 30% { opacity: .08; } }
.ax-decision-card__folded { display: flex; align-items: center; gap: 6px; padding: 9px 14px; }
.ax-decision-card__show { font-weight: 500; border-radius: 4px; text-decoration: underline; text-decoration-color: var(--x-border2); text-underline-offset: 3px; position: relative; }
.ax-decision-card__show::after { content: ""; position: absolute; inset: -10px; }
.ax-decision-card__body { padding: 8px; }
.ax-decision-card__top { display: flex; align-items: center; gap: 4px; font-size: 12px; padding-left: 6px; min-height: 28px; }
.ax-decision-card__top > :first-child { flex: 1; }
.ax-decision-card__top b { font-weight: 500; }
.ax-decision-card__pager { display: inline-flex; align-items: center; color: var(--x-muted); white-space: nowrap; }
.ax .ax-decision-card__top .ax-btn { height: 24px; font-size: 12px; position: relative; }
.ax .ax-decision-card__top .ax-btn[data-square] { width: 24px; }
.ax-decision-card__q { font-size: 14px; font-weight: 500; line-height: 21px; padding: 2px 6px 8px; text-wrap: pretty; }
.ax-decision-card__facts { display: flex; flex-wrap: wrap; gap: 6px 24px; padding: 0 6px 10px; }
.ax-decision-card__facts dt { font-size: 12px; color: var(--x-muted); line-height: 16px; }
.ax-decision-card__facts dd { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.ax-decision-card__row { display: flex; align-items: flex-start; gap: 10px; width: 100%; padding: 7px 8px; border-radius: var(--x-r); transition: background-color .14s; }
.ax-decision-card__row[aria-selected="true"], .ax-decision-card__row:hover { background: var(--x-subtle); }
.ax-decision-card__row[aria-selected="true"] .ax-kbd, .ax-decision-card__row:hover .ax-kbd { background: var(--x-surface); color: var(--x-ink); }
.ax-decision-card__row .ax-kbd, .ax-decision-card__own .ax-kbd { margin-top: 1px; flex: none; font-variant-numeric: tabular-nums; }
.ax-decision-card__words { display: grid; flex: 1; min-width: 0; }
.ax-decision-card__title { display: flex; align-items: baseline; gap: 8px; font-weight: 500; }
.ax-decision-card__title > span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ax-decision-card__title em { font-style: normal; font-weight: 400; font-size: 12px; color: var(--x-blue); flex: none; }
.ax-decision-card__words > .ax-cut { font-size: 12px; line-height: 18px; }
.ax-decision-card__own { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 4px 4px 4px 8px; margin-top: 6px; border-radius: var(--x-r); box-shadow: inset 0 0 0 1px var(--x-border); transition: box-shadow .14s; }
.ax-decision-card__own:focus-within { box-shadow: inset 0 0 0 1px var(--x-border2); }
.ax-decision-card__own input { flex: 1; }
.ax-decision-card__preview { display: grid; align-content: center; gap: 5px; height: 92px; padding: 12px; border-radius: 4px; background: var(--x-surface); box-shadow: inset 0 0 0 1px var(--x-border); overflow: hidden; }
.ax-decision-card__preview i { display: block; height: 4px; width: 80%; border-radius: 2px; background: var(--x-border2); }
.ax-decision-card__preview i[data-block="title"] { height: 8px; width: 55%; background: var(--x-faint); }
.ax-decision-card__preview i[data-block="image"] { height: 26px; width: 100%; background: var(--x-border); }
.ax-decision-card__preview i[data-block="button"] { height: 10px; width: 34%; background: var(--x-blue); }
.ax-decision-card__preview i[data-block="columns"] { height: 22px; width: 100%; background: linear-gradient(90deg, var(--x-border) 0 47%, transparent 47% 53%, var(--x-border) 53%); }
@container (min-width: 420px) {
  .ax-decision-card__rows[data-tiles] { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .ax-decision-card__rows[data-tiles] .ax-decision-card__row { flex-wrap: wrap; align-content: flex-start; gap: 8px; padding: 6px; }
  .ax-decision-card__rows[data-tiles] .ax-decision-card__preview { width: 100%; }
  .ax-decision-card__rows[data-tiles] .ax-decision-card__title { flex-direction: column; gap: 0; }
}
@container (max-width: 419.9px) { .ax-decision-card__preview { order: 2; width: 64px; height: 44px; padding: 6px; gap: 3px; } }
@media (pointer: coarse) { .ax-decision-card__row { min-height: 44px; align-items: center; } .ax .ax-decision-card__top .ax-btn { height: 32px; } .ax .ax-decision-card__top .ax-btn::after { content: ""; position: absolute; inset: -4px; } .ax .ax-decision-card__top .ax-btn[data-square] { width: 32px; } }
`;
