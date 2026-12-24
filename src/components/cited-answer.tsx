"use client";
import { Fragment, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Fold, Icon, Live, Mark, Styles, copyText, cx, moveIndex, useWidth } from "../lib/core";

export type CitedSegment = {
  text: string;
  /** Source ids, one marker each */
  cite?: string[];
  /** Starts a new paragraph */
  paragraph?: boolean;
};
export type CitedSource = {
  id: string;
  title: string;
  site: string;
  url?: string;
  date?: string;
  /** The passage your retrieval step used */
  quote?: string;
  /** Exact phrases to mark in the quote */
  highlight?: string[];
  icon?: ReactNode;
};
export type CitedAnswerProps = {
  segments: CitedSegment[];
  sources: CitedSource[];
  pagesRead?: number;
  defaultOpen?: string;
  onOpenSource?: (source: CitedSource) => void;
  onPreviewChange?: (id: string | null) => void;
  action?: { label: string; onClick: () => void };
  className?: string;
};

export function CitedAnswer({ segments, sources, pagesRead, defaultOpen, onOpenSource, onPreviewChange, action, className }: CitedAnswerProps) {
  const [open, setOpen] = useState<string | null>(defaultOpen ?? null);
  const [hot, setHot] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [note, setNote] = useState("");
  const panel = useId();
  const root = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const width = useWidth(root, 460);
  const index = (id: string) => sources.findIndex((s) => s.id === id);
  const active = sources.find((s) => s.id === open);
  // Keeps the last source on screen while the preview folds away
  const lastActive = useRef<CitedSource | undefined>(active);
  if (active) lastActive.current = active;
  const preview = active ?? lastActive.current;

  const toggle = (id: string | null) => {
    const next = id === open ? null : id;
    setOpen(next);
    setNote("");
    onPreviewChange?.(next);
  };
  const close = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !open) return;
    event.stopPropagation();
    const chip = chips.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(open)}"]`);
    toggle(null);
    chip?.focus();
  };
  const point = (id: string) => ({ onPointerEnter: () => setHot(id), onPointerLeave: () => setHot(null), onFocus: () => setHot(id), onBlur: () => setHot(null) });

  const fit = Math.max(1, Math.floor((width - 80) / 128));
  const visible = all || sources.length <= fit ? sources : sources.slice(0, fit);
  const paragraphs: CitedSegment[][] = [];
  segments.forEach((s, i) => (i === 0 || s.paragraph ? paragraphs.push([s]) : paragraphs[paragraphs.length - 1].push(s)));
  const pointed = sources.find((s) => s.id === hot);
  const line = note || (pointed ? `${pointed.site} · ${pointed.title}` : "Point at a citation to see its source");

  const citing = (id: string) => segments.filter((s) => s.cite?.includes(id)).map((s) => s.text).join(" ");

  return (
    <div ref={root} className={cx("ax ax-card ax-cited", className)} onKeyDown={close}>
      <Styles id="cited" css={css} />
      <div className="ax-cited__head ax-num">{sources.length} source{sources.length === 1 ? "" : "s"}{pagesRead !== undefined && ` · ${pagesRead} pages read`}</div>
      <div className="ax-cited__text" data-dim={hot ? "" : undefined}>
        {paragraphs.map((p, i) => (
          <p key={i}>
            {p.map((s, j) => {
              const ids = (s.cite ?? []).filter((id) => index(id) >= 0);
              const [, before, body, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s.text)!;
              const cut = body.lastIndexOf(" ") + 1;
              return (
                <Fragment key={j}>
                  {before}
                  <span className="ax-cited__seg" data-on={(hot && ids.includes(hot)) || undefined}>
                    {ids.length ? body.slice(0, cut) : body}
                    {ids.length > 0 && (
                      // The last word stays on the line with its markers
                      <span style={{ whiteSpace: "nowrap" }}>
                        {body.slice(cut)}
                        {ids.map((id) => {
                          const n = index(id);
                          return <button type="button" key={id} className="ax-cited__ref" {...point(id)} data-on={open === id || undefined} aria-expanded={open === id} aria-controls={panel}
                            aria-label={`Source ${n + 1}: ${sources[n].site} - ${sources[n].title}`} onClick={() => toggle(id)}>{n + 1}</button>;
                        })}
                      </span>
                    )}
                  </span>
                  {after}
                </Fragment>
              );
            })}
          </p>
        ))}
      </div>

      <div ref={chips} className="ax-cited__chips" data-wrap={all || undefined} role="group" aria-label="Sources"
        onKeyDown={(e) => {
          const items = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
          const next = moveIndex(e.key, items.indexOf(document.activeElement as HTMLElement), items.length);
          if (next !== null) { e.preventDefault(); items[next].focus(); }
        }}>
        {visible.map((s) => (
          <button type="button" key={s.id} data-id={s.id} {...point(s.id)} data-on={hot === s.id || open === s.id || undefined} aria-expanded={open === s.id} aria-controls={panel}
            aria-label={`Source ${index(s.id) + 1}: ${s.site} - ${s.title}`} onClick={() => toggle(s.id)}>
            <Mark name={s.site} size={16}>{s.icon}</Mark><span className="ax-cut">{s.site}</span><span className="ax-num ax-muted">{index(s.id) + 1}</span>
          </button>
        ))}
        {visible.length < sources.length && <button type="button" aria-label={`Show ${sources.length - visible.length} more sources`} onClick={() => setAll(true)}>+{sources.length - visible.length}</button>}
      </div>

      <Fold open={!!active} id={panel}>
        {preview && (
          <section className="ax-cited__preview" aria-label={`Preview of ${preview.title}`} key={preview.id}>
            <div className="ax-cited__title"><span className="ax-cited__n ax-num">{index(preview.id) + 1}</span><b className="ax-cut" title={preview.title}>{preview.title}</b>{preview.date && <span className="ax-muted">{preview.date}</span>}</div>
            {preview.quote && <blockquote>{mark(preview.quote, preview.highlight, citing(preview.id))}</blockquote>}
            <div className="ax-cited__actions">
              {(preview.url || onOpenSource) && (
                <a className="ax-btn" data-tone="secondary" href={preview.url ?? "#"} target="_blank" rel="noreferrer" onClick={(e) => { if (onOpenSource) { e.preventDefault(); onOpenSource(preview); } }}><Icon name="external" size={14} /> Open source</a>
              )}
              {preview.quote && <AxButton onClick={async () => setNote((await copyText(preview.quote!)) ? "Quote copied" : "Couldn't copy the quote")}><Icon name="copy" size={14} /> Copy quote</AxButton>}
            </div>
          </section>
        )}
      </Fold>

      <div className="ax-cited__foot"><span className="ax-cut ax-in" key={line} aria-hidden="true">{line}</span><Live>{note || (pointed ? line : "")}</Live>
        {action && <AxButton tone="secondary" onClick={action.onClick}>{action.label}</AxButton>}
      </div>
    </div>
  );
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Marks the given phrases – or, without any, the longer words the quote shares with the sentences citing it */
function mark(quote: string, phrases: string[] | undefined, sentence: string) {
  const terms = phrases?.filter(Boolean) ?? [...new Set(sentence.toLowerCase().match(/[\p{L}]{5,}|\d+/gu) ?? [])];
  if (!terms.length) return quote;
  const list = [...terms].sort((a, b) => b.length - a.length).map(escape).join("|");
  const pattern = phrases ? new RegExp(`(${list})`, "gi") : new RegExp(`(?<![\\p{L}\\d])(${list})(?![\\p{L}\\d])`, "giu");
  return quote.split(pattern).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

const css = /* css */ `
.ax-cited { width: 100%; max-width: 460px; padding: 14px 16px 10px; }
.ax-cited__head { font-size: 12px; color: var(--x-muted); margin-bottom: 8px; }
.ax-cited__text { font-size: 14px; line-height: 23px; display: grid; gap: 10px; }
.ax-cited__seg { border-radius: 4px; transition: background-color .18s, opacity .18s; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.ax-cited__text[data-dim] .ax-cited__seg:not([data-on]) { opacity: .42; }
.ax-cited__seg[data-on] { background: color-mix(in srgb, var(--x-blue) 13%, transparent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--x-blue) 13%, transparent); }
.ax-cited__ref { position: relative; min-width: 16px; height: 16px; margin-left: 3px; padding: 0 4px; border-radius: 5px; background: var(--x-subtle); color: var(--x-muted); font-size: 10.5px; line-height: 16px; font-weight: 600; text-align: center; vertical-align: 2px; font-variant-numeric: tabular-nums; }
.ax-cited__ref::after { content: ""; position: absolute; inset: -6px -3px; }
.ax-cited__ref:is(:hover, [data-on]) { background: var(--x-blue); color: #fff; }
.ax-cited__chips { display: flex; gap: 6px; margin-top: 14px; }
.ax-cited__chips[data-wrap] { flex-wrap: wrap; }
.ax-cited__chips button { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 170px; height: 28px; padding: 0 9px 0 6px; border-radius: 99px; background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 12px; font-weight: 500; transition: box-shadow .15s; }
.ax-cited__chips button:last-child:not([data-id]) { padding: 0 10px; color: var(--x-muted); flex: none; }
.ax-cited__chips button:is(:hover, [data-on]) { box-shadow: 0 0 0 1.5px var(--x-blue); }
.ax-cited__preview { margin-top: 10px; padding: 12px; border-radius: calc(var(--x-rl) - 4px); background: var(--x-subtle); animation: ax-in .25s ease; }
.ax-cited__title { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.ax-cited__title b { flex: 1; font-weight: 600; }
.ax-cited__title .ax-muted { font-size: 12px; white-space: nowrap; }
.ax-cited__n { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 5px; background: var(--x-blue); color: #fff; font-size: 11px; font-weight: 600; }
.ax-cited blockquote { margin: 8px 0 10px; color: var(--x-muted); }
.ax-cited mark { background: color-mix(in srgb, var(--x-amber) 28%, transparent); color: var(--x-ink); border-radius: 3px; padding: 0 1px; }
.ax-cited__actions { display: flex; gap: 4px; }
.ax-cited__foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 28px; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
@media (pointer: coarse) { .ax-cited__chips button { height: 34px; } }
`;
