"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Live, Mark, Styles, cx, useReducedMotion } from "../lib/core";
import { AgentStyles, PixelMark, Tag, curve, toneColor, useBoxes } from "../lib/agent";

/** Where the agent looked up a value that isn't in the text */
export type FieldOrigin = { source: string; logo?: ReactNode; call?: string; record?: string };
export type ReviewField = {
  id: string;
  label: string;
  type?: string;
  value?: string | number | boolean;
  /** The words it was read from */
  quote?: string;
  from?: FieldOrigin;
};
export type ReviewDoc = {
  id: string;
  /** Names the tab */
  short?: string;
  source?: { name: string; logo?: ReactNode };
  title: string;
  meta?: string;
  text: string;
  fields: ReviewField[];
};
export type FailureCase = {
  id: string;
  field: string;
  source: string;
  wrong: string;
  right?: string;
  reason: string;
  /** What the agent does differently from now on */
  lesson: string;
  logo?: ReactNode;
  /** How often the lesson helped since */
  avoided?: number;
};
export type ExtractionReviewProps = {
  docs: ReviewDoc[];
  model: { id: string; name: string; subtitle?: string };
  /** Failure cases saved before */
  cases?: FailureCase[];
  /** What can go wrong, and what the agent learns from it */
  reasons?: { label: string; lesson: (field: string, source: string) => string }[];
  /** A failure case was saved – send it to the agent's memory */
  onSaveCase?: (failure: FailureCase, doc: ReviewDoc) => void;
  /** The document open at first */
  initialDoc?: string;
  /** The field open at first – by default the selection follows the fields as they fill */
  initialField?: string;
  className?: string;
};

const REASONS = [
  { label: "Wrong record", lesson: (field: string, source: string) => `Match a second detail before taking ${field} from ${source}` },
  { label: "Out of date", lesson: (field: string, source: string) => `Check when ${source} was updated before using ${field}` },
  { label: "Misread", lesson: (field: string, source: string) => `Read ${field} in ${source} twice and compare` },
];
const TONES = ["blue", "purple", "teal", "orange", "pink", "green"];
const show = (value: ReviewField["value"]) => (value === undefined || value === "" ? "–" : String(value));

export function ExtractionReview({ docs, model, cases = [], reasons = REASONS, onSaveCase, initialDoc, initialField, className }: ExtractionReviewProps) {
  const still = useReducedMotion();
  const uid = useId();
  const [docId, setDocId] = useState(initialDoc ?? docs[0]?.id);
  const doc = docs.find((d) => d.id === docId) ?? docs[0];
  const fields = doc?.fields ?? [];
  const [filled, setFilled] = useState(0);
  const [picked, setPicked] = useState<string | undefined>(initialField);
  const [form, setForm] = useState(false);
  const [right, setRight] = useState("");
  const [reason, setReason] = useState(0);
  const [saved, setSaved] = useState<{ key: string; failure: FailureCase }[]>([]);
  const [said, setSaid] = useState("");
  const map = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();

  const count = still ? fields.length : Math.min(filled, fields.length);
  useEffect(() => {
    if (still || filled >= fields.length) return;
    const timer = setTimeout(() => setFilled(filled + 1), filled ? 620 : 420);
    return () => clearTimeout(timer);
  }, [filled, fields.length, still, doc?.id]);
  useEffect(() => { if (doc && count === fields.length && fields.length) setSaid(`${doc.title}: ${fields.length} fields read`); }, [count, doc?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = Math.max(0, picked !== undefined && fields.some((f) => f.id === picked) ? fields.findIndex((f) => f.id === picked) : Math.min(count, fields.length - 1));
  const field = fields[at] as ReviewField | undefined, ready = at < count;
  const color = (i: number) => toneColor(TONES[i % TONES.length]);
  const fixOf = (f: ReviewField) => saved.find((s) => s.key === `${doc.id}:${f.id}`)?.failure;
  const origin = (f: ReviewField) => f.from?.source ?? (f.quote && doc.text.includes(f.quote) ? "the input" : undefined);
  const where = (f: ReviewField) => (f.from ? `looked up in ${f.from.source}` : origin(f) ? "from the input" : "not in input");
  const boxes = useBoxes(root, [doc?.id, at, form, count, height]);
  const a = boxes[`f${at}`], b = boxes.card, line = a && b && b.x > a.x + a.w ? curve(a.x + a.w, a.y + a.h / 2, b.x, b.y + Math.min(30, b.h / 2), "x") : "";

  // The card grows and shrinks with what it shows
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const measure = () => setHeight(el.offsetHeight || undefined);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [!!field]);

  if (!doc) return <div className={cx("ax ax-extraction-review", className)}><Styles id="extraction-review" css={css} /><p className="ax-extraction-review__empty">No documents to check.</p></div>;

  const openDoc = (id: string) => { setDocId(id); setFilled(0); setPicked(undefined); setForm(false); };
  const openForm = () => { setRight(""); setReason(0); setForm(true); requestAnimationFrame(() => body.current?.querySelector<HTMLElement>("input")?.focus()); };
  const closeForm = () => { setForm(false); requestAnimationFrame(() => body.current?.querySelector<HTMLElement>("[data-wrong]")?.focus()); };
  const save = () => {
    const source = field!.from?.source ?? doc.source?.name ?? "the input", key = `${doc.id}:${field!.id}`;
    const failure: FailureCase = { id: `${key}:${saved.length}`, field: field!.label, source, wrong: show(field!.value), right: right.trim() || undefined, reason: reasons[reason]?.label ?? "", lesson: reasons[reason]?.lesson(field!.label, source) ?? "", logo: field!.from?.logo ?? doc.source?.logo };
    setSaved((old) => [{ key, failure }, ...old.filter((s) => s.key !== key)]);
    setForm(false); setPicked(field!.id);
    setSaid(`Saved. ${failure.lesson}`);
    onSaveCase?.(failure, doc);
    requestAnimationFrame(() => map.current?.querySelectorAll<HTMLElement>("[data-node]")[at]?.focus());
  };

  // The quotes found in the text, first come first served where they overlap
  const marks = fields.flatMap((f, i) => { const start = f.quote ? doc.text.indexOf(f.quote) : -1; return start < 0 ? [] : [{ i, start, end: start + f.quote!.length }]; }).sort((x, y) => x.start - y.start).filter((m, k, all) => !all.slice(0, k).some((o) => o.end > m.start));
  const words: ReactNode[] = [];
  let pos = 0;
  marks.forEach((m) => { words.push(doc.text.slice(pos, m.start), <mark key={m.i} data-on={m.i < count || undefined} data-lit={m.i === at || undefined} style={{ "--c": color(m.i) } as CSSProperties} onClick={() => setPicked(fields[m.i].id)}>{doc.text.slice(m.start, m.end)}</mark>); pos = m.end; });
  words.push(doc.text.slice(pos));
  const list = [...saved.map((s) => s.failure), ...cases];
  const fix = field && fixOf(field);

  return (
    <div className={cx("ax ax-extraction-review", className)}>
      <Styles id="extraction-review" css={css} /><AgentStyles />
      <Live>{said}</Live>
      {docs.length > 1 && <ul className="ax-extraction-review__tabs" aria-label="Documents">{docs.map((d) => <li key={d.id}><button type="button" aria-current={d.id === doc.id || undefined} onClick={() => openDoc(d.id)}>{d.source && <Mark name={d.source.name} size={16}>{d.source.logo}</Mark>}<span className="ax-cut">{d.short ?? d.title}</span></button></li>)}</ul>}
      <div ref={root} className="ax-extraction-review__grid">
        {line && <svg className="ax-extraction-review__line" aria-hidden="true"><path key={`${doc.id}${at}`} d={line} pathLength={1} style={{ stroke: color(at) }} /></svg>}
        <div ref={map} className="ax-extraction-review__map">
          <section className="ax-card ax-extraction-review__doc" aria-label="Document" key={doc.id}>
            <p className="ax-extraction-review__kicker">{doc.source && <><Mark name={doc.source.name} size={16}>{doc.source.logo}</Mark><span>{doc.source.name}</span></>}{doc.meta && <span className="ax-cut">{doc.meta}</span>}</p>
            <h3 className="ax-cut" title={doc.title}>{doc.title}</h3>
            <p className="ax-extraction-review__text" tabIndex={0}>{words}</p>
          </section>
          <section className="ax-card ax-extraction-review__fields" aria-label="Fields">
            <p className="ax-extraction-review__kicker"><PixelMark id={model.id} size={16} active={count < fields.length} /><b className="ax-cut">{model.name}</b>{model.subtitle && <span className="ax-cut">{model.subtitle}</span>}</p>
            {!fields.length && <p className="ax-extraction-review__none">Nothing to pull out</p>}
            {fields.map((f, i) => {
              const done = i < count, wrong = fixOf(f);
              return (
                <button key={`${f.id}-${i}`} type="button" data-node={`f${i}`} className="ax-extraction-review__field" aria-pressed={i === at} aria-label={`${f.label}: ${done ? `${show(f.value)}, ${where(f)}${wrong ? `, marked wrong${wrong.right ? `, ${wrong.right} instead` : ""}` : ""}` : "being read"}`} style={{ "--c": color(i) } as CSSProperties} onClick={() => { setPicked(f.id); setForm(false); }}>
                  <i aria-hidden="true" data-on={(done && !!origin(f)) || undefined} />
                  <code className="ax-cut" title={f.label}>{f.label}</code>
                  {done ? <span className="ax-extraction-review__value" data-none={!origin(f) || undefined}><span className="ax-cut" title={show(f.value)}>{origin(f) ? (wrong ? <s>{show(f.value)}</s> : show(f.value)) : "Not in input"}</span>{wrong?.right && <b className="ax-cut">{wrong.right}</b>}{f.from && <Mark name={f.from.source} size={14}>{f.from.logo}</Mark>}</span> : <span className="ax-extraction-review__bone" style={{ width: 44 + ((i * 29) % 40) }} />}
                </button>
              );
            })}
          </section>
        </div>
        {field && (
          <section className="ax-card ax-extraction-review__card" data-node="card" aria-label="Where it came from" style={{ height, "--c": color(at) } as CSSProperties}>
            <div ref={body} className="ax-extraction-review__body" onKeyDown={(e) => { if (e.key === "Escape" && form) { e.stopPropagation(); closeForm(); } }}>
              <div aria-live="polite">
                <p className="ax-extraction-review__kicker"><i /><code className="ax-cut">{field.label}</code>{field.type && <span>{field.type}</span>}{fix && <Tag tone="red">Wrong</Tag>}</p>
                {!ready ? <><span className="ax-extraction-review__bone" style={{ width: "50%", height: 16 }} /><span className="ax-extraction-review__bone" style={{ width: "85%", marginTop: 12 }} /><span className="ax-extraction-review__bone" style={{ width: "65%", marginTop: 8 }} /></> : <div key={`${doc.id}${field.id}${form}`} className="ax-extraction-review__in">
                  <p className="ax-extraction-review__big">{fix ? <><s>{show(field.value)}</s> {fix.right}</> : show(field.value)}</p>
                  {!form && (field.from ? (
                    <dl><dt>Looked up in</dt><dd><Mark name={field.from.source} size={16}>{field.from.logo}</Mark>{field.from.source}</dd>{field.from.call && <><dt>Call</dt><dd><code className="ax-cut" title={field.from.call}>{field.from.call}</code></dd></>}{field.from.record && <><dt>Came back</dt><dd className="ax-cut" title={field.from.record}>{field.from.record}</dd></>}</dl>
                  ) : origin(field) ? <blockquote>{field.quote}</blockquote> : <p className="ax-muted">Not in the input, and nothing was looked up.</p>)}
                  {!form && fix && <p className="ax-extraction-review__lesson"><Icon name="bulb" size={14} />{fix.lesson}</p>}
                </div>}
              </div>
              {ready && !form && !fix && <AxButton data-wrong tone="secondary" onClick={openForm}>Mark as wrong</AxButton>}
              {form && (
                <form className="ax-extraction-review__form ax-extraction-review__in" onSubmit={(e) => { e.preventDefault(); save(); }}>
                  <label htmlFor={`${uid}r`}>Right value <span>if you know it</span></label>
                  <input id={`${uid}r`} value={right} onChange={(e) => setRight(e.target.value)} autoComplete="off" />
                  <fieldset><legend>What went wrong?</legend>{reasons.map((r, i) => <label key={r.label} data-on={i === reason || undefined}><input type="radio" name={`${uid}w`} checked={i === reason} onChange={() => setReason(i)} />{r.label}</label>)}</fieldset>
                  <div><AxButton onClick={closeForm}>Cancel</AxButton><AxButton type="submit" tone="primary">Save case</AxButton></div>
                </form>
              )}
            </div>
          </section>
        )}
      </div>
      <section className="ax-card ax-extraction-review__cases" aria-labelledby={`${uid}c`}>
        <h3 id={`${uid}c`}>Failure cases <span className="ax-num">{list.length}</span></h3>
        {list.length ? <ul tabIndex={0} aria-labelledby={`${uid}c`}>{list.map((c, i) => (
          <li key={c.id} title={c.lesson} className={i < saved.length ? "ax-in" : undefined}>
            <Mark name={c.source} size={16}>{c.logo}</Mark><code className="ax-cut">{c.field}</code>
            <span className="ax-extraction-review__swap"><s className="ax-cut">{c.wrong}</s>{c.right && <><Icon name="right" size={12} /><span className="ax-cut">{c.right}</span></>}</span>
            <span className="ax-extraction-review__reason">{c.reason}</span>
            <span className="ax-num ax-extraction-review__avoided">{c.avoided ? <>{c.avoided}×<span> avoided</span></> : "New"}</span>
          </li>
        ))}</ul> : <p className="ax-extraction-review__none">None yet. Mark a wrong value and {model.name} learns from it.</p>}
      </section>
    </div>
  );
}

const css = /* css */ `
.ax-extraction-review { width: 100%; container-type: inline-size; }
.ax-extraction-review__empty { padding: 24px; text-align: center; color: var(--x-muted); }
.ax-extraction-review__tabs { display: flex; gap: 4px; justify-content: safe center; overflow-x: auto; scrollbar-width: none; margin-bottom: 12px; padding: 2px; }
.ax-extraction-review__tabs button { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: var(--x-r); color: var(--x-muted); max-width: 180px; transition: background-color .15s, color .15s; }
.ax-extraction-review__tabs button:hover { color: var(--x-ink); } .ax-extraction-review__tabs [aria-current] { background: var(--x-subtle); color: var(--x-ink); font-weight: 500; }
.ax-extraction-review__grid { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.ax-extraction-review__line { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ax-extraction-review__line path { fill: none; stroke-width: 1.5; opacity: .6; stroke-dasharray: 1; animation: ax-extraction-review-draw .45s var(--x-ease); } @keyframes ax-extraction-review-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.ax-extraction-review__map { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-width: 0; }
.ax-extraction-review__doc, .ax-extraction-review__fields { padding: 12px 14px; min-width: 0; }
.ax-extraction-review__doc { animation: ax-extraction-review-in .35s var(--x-ease); } .ax-extraction-review__in { animation: ax-extraction-review-in .3s var(--x-ease); } @keyframes ax-extraction-review-in { from { opacity: 0; filter: blur(4px); } }
.ax-extraction-review__kicker { display: flex; align-items: center; gap: 6px; min-height: 20px; margin-bottom: 6px; font-size: 12px; color: var(--x-muted); } .ax-extraction-review__kicker b { font-weight: 500; color: var(--x-ink); }
.ax-extraction-review__kicker > span:last-child:not(:first-child) { margin-left: auto; } .ax-extraction-review__kicker i { width: 8px; height: 8px; border-radius: 2.5px; background: var(--c); }
.ax-extraction-review__doc h3 { font-size: 13px; font-weight: 500; margin-bottom: 4px; }
.ax-extraction-review__text { max-height: 220px; overflow-y: auto; white-space: pre-line; color: var(--x-muted); line-height: 22px; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; }
.ax-extraction-review__text mark { color: inherit; background: none; border-radius: 3px; padding: 1px 2px; margin: 0 -2px; transition: background-color .35s, color .35s; }
.ax-extraction-review__text mark[data-on] { color: var(--x-ink); background: color-mix(in srgb, var(--c) 13%, transparent); cursor: pointer; } .ax-extraction-review__text mark[data-lit] { background: color-mix(in srgb, var(--c) 30%, transparent); }
.ax-extraction-review__field { display: grid; grid-template-columns: 8px minmax(0, 1fr) minmax(0, 1.3fr); align-items: center; gap: 8px; width: calc(100% + 12px); height: 32px; margin: 0 -6px; padding: 0 6px; border-radius: var(--x-r); transition: background-color .15s; }
.ax-extraction-review__field:hover { background: var(--x-subtle); } .ax-extraction-review__field[aria-pressed="true"] { background: color-mix(in srgb, var(--c) 10%, transparent); }
.ax-extraction-review__field > i { width: 8px; height: 8px; border-radius: 2.5px; box-shadow: inset 0 0 0 1.5px var(--x-border2); transition: background-color .3s; } .ax-extraction-review__field > i[data-on] { background: var(--c); box-shadow: none; }
.ax-extraction-review code { font: 12px/18px var(--x-mono); } .ax-extraction-review__field code { color: var(--x-muted); }
.ax-extraction-review__value { display: flex; align-items: center; justify-content: flex-end; gap: 6px; min-width: 0; animation: ax-extraction-review-in .35s var(--x-ease); } .ax-extraction-review__value[data-none] { color: var(--x-faint); } .ax-extraction-review__value b { font-weight: 500; }
.ax-extraction-review s { color: var(--x-red); text-decoration-thickness: 1px; }
.ax-extraction-review__bone { display: block; height: 10px; border-radius: 4px; background: var(--x-subtle); } .ax-extraction-review__field .ax-extraction-review__bone { justify-self: end; }
.ax-extraction-review__card { overflow: hidden; min-width: 0; align-self: center; transition: height .3s var(--x-ease); }
.ax-extraction-review__body { padding: 12px 14px 14px; } .ax-extraction-review__body > .ax-btn { margin-top: 12px; }
.ax-extraction-review__big { font-size: 16px; line-height: 24px; font-weight: 500; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; margin-bottom: 6px; }
.ax-extraction-review__card dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 12px; font-size: 12px; } .ax-extraction-review__card dt { color: var(--x-muted); } .ax-extraction-review__card dd { display: flex; align-items: center; gap: 6px; } .ax-extraction-review__card dd.ax-cut { display: block; }
.ax-extraction-review__card blockquote { margin: 0; padding-left: 10px; border-left: 2px solid var(--c); color: var(--x-muted); }
.ax-extraction-review__lesson { display: flex; gap: 6px; margin-top: 10px; font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-extraction-review__lesson svg { flex: none; margin-top: 2px; }
.ax-extraction-review__form { display: grid; gap: 6px; font-size: 12px; margin-top: 4px; } .ax-extraction-review__form > label span { color: var(--x-muted); }
.ax-extraction-review__form > input { height: 32px; padding: 0 10px; border-radius: var(--x-r); box-shadow: inset 0 0 0 1px var(--x-border); } .ax-extraction-review__form > input:focus { box-shadow: inset 0 0 0 1px var(--x-faint); }
.ax-extraction-review__form fieldset { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 0; padding: 0; border: 0; min-width: 0; } .ax-extraction-review__form legend { padding: 0; margin-bottom: 6px; }
.ax-extraction-review__form fieldset label { position: relative; padding: 3px 9px; border-radius: 99px; box-shadow: inset 0 0 0 1px var(--x-border); cursor: pointer; } .ax-extraction-review__form fieldset label[data-on] { box-shadow: inset 0 0 0 1px var(--x-ink); font-weight: 500; }
.ax-extraction-review__form fieldset input { position: absolute; inset: 0; opacity: 0; cursor: pointer; } .ax-extraction-review__form fieldset label:has(:focus-visible) { outline: 2px solid var(--x-focus); outline-offset: 1px; }
.ax-extraction-review__form > div { display: flex; justify-content: flex-end; gap: 6px; margin-top: 6px; }
.ax-extraction-review__cases { margin-top: 12px; padding: 12px 14px 8px; } .ax-extraction-review__cases h3 { font-size: 13px; font-weight: 500; margin-bottom: 4px; } .ax-extraction-review__cases h3 span { color: var(--x-muted); font-weight: 400; }
.ax-extraction-review__cases ul { display: grid; grid-template-columns: 16px minmax(60px, auto) minmax(0, 1fr) auto auto; align-content: start; gap: 0 12px; height: 108px; overflow-y: auto; margin: 0 -6px; padding: 0 6px; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; border-radius: 4px; }
.ax-extraction-review__cases li { display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; align-items: center; height: 36px; font-size: 12px; } .ax-extraction-review__cases li + li { border-top: 1px solid var(--x-border); }
.ax-extraction-review__swap { display: flex; align-items: center; gap: 5px; min-width: 0; } .ax-extraction-review__swap s { flex: 0 5 auto; } .ax-extraction-review__swap svg { flex: none; color: var(--x-faint); }
.ax-extraction-review__reason, .ax-extraction-review__avoided { color: var(--x-muted); white-space: nowrap; } .ax-extraction-review__avoided { min-width: 62px; text-align: right; }
.ax-extraction-review__none { font-size: 12px; color: var(--x-muted); padding: 4px 0 8px; }
@container (max-width: 479.9px) { .ax-extraction-review__reason, .ax-extraction-review__avoided span { display: none; } .ax-extraction-review__avoided { min-width: 0; } }
@container (min-width: 640px) { .ax-extraction-review__map { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 16px; } }
@container (min-width: 1060px) { .ax-extraction-review__grid { grid-template-columns: minmax(0, 2.5fr) minmax(0, 1fr); gap: 48px; align-items: center; } }
`;
