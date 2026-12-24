"use client";
import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { AgentStyles, PixelMark, Tag, clamp, formatDuration } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useControllable } from "../lib/core";
import { SegmentedControl } from "./segmented-control";

/** A stretch of text the agent is unsure about */
export type ReviewFlag = { text: string; note: string; source?: string };
export type ReviewText = string | (string | ReviewFlag)[];
export type ReviewFile = { path: string; added?: number; removed?: number; /** Unified diff */ diff?: ReviewText; /** Number of the first line when the diff has no @@ line */ start?: number };
export type ReviewStep = { title: ReviewText; tool?: string; icon?: ReactNode; detail?: ReviewText };
export type ReviewItem = {
  id: string;
  title: string;
  agent: string;
  model?: string;
  icon?: ReactNode;
  type: string;
  risk: "high" | "medium" | "low";
  /** 0–1 */
  confidence: number;
  /** When it started waiting */
  createdAt: number | string | Date;
  /** Why the agent wants it */
  reasoning?: string;
  fields?: { label: string; value: ReviewText }[];
  body?: ReviewText;
  bodyLabel?: string;
  /** "code" shows the body as a diff */
  format?: "text" | "code";
  files?: ReviewFile[];
  steps?: ReviewStep[];
  sources?: { name: string; href?: string }[];
};
export type ReviewResult = { decision: "approved" | "rejected"; reason?: string; /** Only when edited */ text?: string; /** Only when edited, by label */ fields?: Record<string, string> };
export type ReviewFilter = "all" | "high" | "unsure";
export type ReviewDraft = { text?: string; fields?: Record<string, string> };
export type ReviewCenterHandle = {
  approve: () => void; reject: (reason?: string) => void; edit: () => void; setDraft: (draft: ReviewDraft) => void;
  /** Approves with the edits */
  save: () => void; cancel: () => void; skip: () => void; next: () => void; previous: () => void; undo: () => void;
  /** Opens the note of a flag; null closes it */
  peek: (index: number | null) => void; select: (id: string) => void;
};
export type ReviewCenterProps = {
  /** Everything waiting; decided items hide themselves */
  items: ReviewItem[];
  onDecide?: (item: ReviewItem, result: ReviewResult) => void;
  /** The last decision was taken back */
  onUndo?: (item: ReviewItem, result: ReviewResult) => void;
  onSkip?: (item: ReviewItem) => void;
  /** How many were reviewed before; the header counts on from here */
  reviewed?: number;
  /** The total in the header; reviewed + waiting by default */
  total?: number;
  /** How long an item may wait, in ms: amber at 75%, red past it */
  sla?: number;
  /** The clock in epoch ms; the real one by default */
  now?: number;
  /** Below this an item is Unsure */
  lowConfidence?: number;
  /** The quick reasons for a rejection, picked with 1–4 */
  reasons?: string[];
  order?: "risk" | "oldest" | "given";
  filter?: ReviewFilter;
  defaultFilter?: ReviewFilter;
  onFilterChange?: (filter: ReviewFilter) => void;
  title?: string;
  className?: string;
  ref?: Ref<ReviewCenterHandle>;
};

const REASONS = ["Wrong info", "Tone", "Not allowed", "Other"];
const RISK = { high: 0, medium: 1, low: 2 };
const plain = (t?: ReviewText) => (t === undefined ? "" : typeof t === "string" ? t : t.map((p) => (typeof p === "string" ? p : p.text)).join(""));
const flags = (t?: ReviewText) => (Array.isArray(t) ? t.filter((p): p is ReviewFlag => typeof p !== "string") : []);
const allFlags = (item: ReviewItem) => [...(item.fields ?? []).flatMap((f) => flags(f.value)), ...(item.steps ?? []).flatMap((s) => [...flags(s.title), ...flags(s.detail)]), ...flags(item.body), ...(item.files ?? []).flatMap((f) => flags(f.diff))];

export function ReviewCenter({ items, onDecide, onUndo, onSkip, reviewed = 0, total, sla = 1_800_000, now, lowConfidence = 0.7, reasons = REASONS, order = "risk", filter, defaultFilter = "all", onFilterChange, title = "Review center", className, ref }: ReviewCenterProps) {
  const [view, setView] = useControllable(filter, defaultFilter, onFilterChange);
  const [decided, setDecided] = useState<{ item: ReviewItem; result: ReviewResult }[]>([]);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [mode, setMode] = useState<"view" | "edit" | "reject">("view");
  const [draft, setDraft] = useState<ReviewDraft>({});
  const [note, setNote] = useState<number | null>(null);
  const [slide, setSlide] = useState(1);
  const [said, setSaid] = useState("");
  const [tick, setTick] = useState<number>();
  const root = useRef<HTMLElement>(null);
  const known = useRef(new Set(items.map((i) => i.id)));
  const refocus = useRef<"row" | "root" | null>(null);

  useEffect(() => {
    if (now !== undefined) return;
    setTick(Date.now());
    const timer = setInterval(() => setTick(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, [now]);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), 320);
    return () => clearTimeout(timer);
  }, [leaving]);

  const time = now ?? tick;
  const born = (i: ReviewItem) => new Date(i.createdAt).getTime() || 0;
  const unsure = (i: ReviewItem) => !(i.confidence >= lowConfidence);
  const gone = useMemo(() => new Set(decided.map((d) => d.item.id)), [decided]);
  const waiting = items.filter((i, at) => !gone.has(i.id) && items.findIndex((o) => o.id === i.id) === at);
  const matches = (i: ReviewItem) => view === "all" || (view === "high" ? i.risk === "high" : unsure(i));
  const sort = (list: ReviewItem[]) => (order === "given" ? list : [...list].sort((a, b) => (order === "risk" ? (RISK[a.risk] ?? 1) - (RISK[b.risk] ?? 1) : 0) || born(a) - born(b)));
  const queue = sort(waiting.filter(matches));
  const ghost = leaving ? decided.find((d) => d.item.id === leaving) : undefined;
  const rows = ghost && matches(ghost.item) ? sort([...queue, ghost.item]) : queue;
  const current = queue.find((i) => i.id === picked) ?? queue[0];
  const done = reviewed + decided.length, all = Math.max(total ?? done + waiting.length, done);
  const marks = current ? allFlags(current) : [];

  const open = (item: ReviewItem | undefined, way = 1) => { setPicked(item?.id ?? null); setSlide(way); setMode("view"); setNote(null); setDraft({}); };
  const neighbour = (step: number) => queue[queue.indexOf(current) + step];
  const walk = (step: number) => { const to = neighbour(step); if (to) { if (root.current?.querySelector("ul")?.contains(document.activeElement)) refocus.current = "row"; open(to, step); } };
  const decide = (result: ReviewResult) => {
    if (!current) return;
    refocus.current = root.current?.querySelector("ul")?.contains(document.activeElement) ? "row" : root.current?.contains(document.activeElement) ? "root" : null;
    setDecided((d) => [...d, { item: current, result }]);
    setLeaving(current.id);
    const left = queue.length - 1;
    setSaid(`${current.title} ${result.decision}${result.reason ? `: ${result.reason}` : ""}. ${left} left.`);
    open(neighbour(1) ?? neighbour(-1));
    onDecide?.(current, result);
  };
  const approve = () => {
    if (!current) return;
    const text = draft.text !== undefined && draft.text !== plain(current.body) ? draft.text : undefined;
    const fields = Object.fromEntries(Object.entries(draft.fields ?? {}).filter(([label, value]) => value !== plain(current.fields?.find((f) => f.label === label)?.value)));
    decide({ decision: "approved", ...(text !== undefined && { text }), ...(Object.keys(fields).length && { fields }) });
  };
  const reject = (reason?: string) => { if (reason) decide({ decision: "rejected", reason }); else setMode("reject"); };
  const editable = !!current && (current.body !== undefined || !!current.fields?.length);
  const edit = () => { if (editable) { setNote(null); setMode("edit"); } };
  const cancel = () => { if (mode !== "view") refocus.current = "root"; setMode("view"); setDraft({}); setNote(null); };
  const skip = () => {
    if (!current) return;
    setSkipped((s) => [...new Set([...s, current.id])]);
    setSaid(`${current.title} skipped. ${queue.length} left.`);
    onSkip?.(current);
    if (queue.length > 1) open(neighbour(1) ?? queue[0]);
  };
  const undo = () => {
    const last = decided.at(-1);
    if (!last) return;
    setDecided((d) => d.slice(0, -1));
    setLeaving(null);
    open(last.item, -1);
    setSaid(`Undone. ${last.item.title} is back, ${queue.length + 1} left.`);
    onUndo?.(last.item, last.result);
  };
  useImperativeHandle(ref, () => ({ approve, reject, edit, setDraft: (d) => { edit(); setDraft((old) => ({ ...old, ...d, fields: { ...old.fields, ...d.fields } })); }, save: approve, cancel, skip, next: () => walk(1), previous: () => walk(-1), undo, peek: setNote, select: (id) => open(items.find((i) => i.id === id)) }));

  // Focus goes to what comes next instead of getting lost
  useEffect(() => {
    if (!refocus.current) return;
    const row = root.current?.querySelector<HTMLElement>("[aria-current]");
    (refocus.current === "row" ? row ?? root.current : root.current)?.focus({ preventScroll: true });
    refocus.current = null;
  });
  useEffect(() => { root.current?.querySelector("[aria-current]")?.scrollIntoView?.({ block: "nearest" }); }, [current?.id]);
  useEffect(() => { if (mode === "edit") root.current?.querySelector<HTMLElement>(".ax-review-center__item :is(textarea, input)")?.focus(); }, [mode]);

  const keys = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase(), command = e.metaKey || e.ctrlKey;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
    const act = (run: () => void) => { e.preventDefault(); e.stopPropagation(); run(); };
    if (key === "escape") return void ((mode !== "view" || note !== null) && act(cancel));
    if (mode === "edit" && command && key === "enter") return act(approve);
    if (typing || e.altKey) return;
    if (key === "z" && (!e.shiftKey || !command)) return act(undo);
    if (command) return;
    if (mode === "reject" && reasons[+key - 1]) return act(() => reject(reasons[+key - 1]));
    if (/^arrow/.test(key) && (e.target as HTMLElement).closest("[role=radiogroup], pre")) return;
    const run = { a: approve, e: edit, r: () => setMode("reject"), s: skip, j: () => walk(1), arrowdown: () => walk(1), k: () => walk(-1), arrowup: () => walk(-1), f: () => marks.length && setNote(note === null || note >= marks.length - 1 ? (note === null ? 0 : null) : note + 1) }[key];
    if (run && mode !== "edit") act(run);
  };

  const wait = (i: ReviewItem) => (time === undefined ? NaN : Math.max(0, time - born(i)));
  const waitText = (i: ReviewItem) => { const ms = wait(i); return Number.isNaN(ms) ? "–" : ms < 60_000 ? "now" : formatDuration(ms).replace(/ \d+s$/, ""); };
  const confidence = (i: ReviewItem) => `${Math.round(clamp(Number.isFinite(i.confidence) ? i.confidence : 0, 0, 1) * 100)}%`;
  let flag = 0;
  const text = (t: ReviewText) => (typeof t === "string" ? t : t.map((p, i) => (typeof p === "string" ? p : <Flag key={i} {...p} open={note === flag} index={flag++} onOpen={setNote} />)));
  const flagged = (t: ReviewText | undefined) => flags(t).length > 0;

  return (
    <section ref={root} tabIndex={-1} className={cx("ax ax-card ax-review-center", className)} aria-label={title} onKeyDown={keys}>
      <Styles id="review-center" css={css} /><AgentStyles />
      <header>
        <b>{title}</b>
        <span className="ax-num ax-muted">{done} of {all}</span>
        <span className="ax-review-center__progress" role="progressbar" aria-label="Reviewed" aria-valuenow={done} aria-valuemin={0} aria-valuemax={all}><i style={{ width: `${all ? (done / all) * 100 : 0}%` }} /></span>
        <AxButton square aria-label="Undo the last decision" aria-keyshortcuts="Z" title="Undo (Z)" disabled={!decided.length} onClick={undo}><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" /></svg></AxButton>
      </header>
      <div className="ax-review-center__body">
        <div className="ax-review-center__queue">
          <SegmentedControl aria-label="Show" size="sm" variant="underline" value={view} onChange={setView} options={[{ value: "all", label: "All", count: waiting.length }, { value: "high", label: "High risk", count: waiting.filter((i) => i.risk === "high").length }, { value: "unsure", label: "Unsure", count: waiting.filter(unsure).length }]} />
          <ul aria-label="Waiting for review">
            {rows.map((i) => {
              const out = ghost?.item.id === i.id, ms = wait(i);
              return (
                <li key={i.id} data-leaving={out || undefined} data-new={!known.current.has(i.id) || undefined} inert={out}>
                  <button type="button" aria-current={(!out && i === current) || undefined} onClick={() => open(i, queue.indexOf(i) >= queue.indexOf(current) ? 1 : -1)}
                    aria-label={`${i.title}, ${i.type}, ${i.risk} risk, ${confidence(i)} confident, waiting ${waitText(i)}${skipped.includes(i.id) ? ", skipped" : ""}`}>
                    <span className="ax-cut" title={i.title}>{i.title}</span>
                    <span className="ax-review-center__meta"><span className="ax-cut">{i.type}{skipped.includes(i.id) && " · Skipped"}</span>
                      {out ? <Icon name={ghost!.result.decision === "approved" ? "check" : "close"} size={13} strokeWidth={2.4} style={{ color: `var(--x-${ghost!.result.decision === "approved" ? "green" : "red"})` }} /> : <time className="ax-num" data-late={ms > sla ? "over" : ms > sla * 0.75 ? "soon" : undefined} title={ms > sla ? "Past its deadline" : undefined}>{waitText(i)}{ms > sla && " !"}</time>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        {!current ? (
          <div className="ax-review-center__empty"><Icon name="check" size={22} /><b>{waiting.length ? "Nothing here" : "All reviewed"}</b><span className="ax-muted">{waiting.length ? "Other items are waiting under All." : "New items show up as your agents send them."}</span></div>
        ) : (
          <div className="ax-review-center__pane">
            <div key={current.id} className="ax-review-center__item" style={{ "--way": `${slide * 10}px` } as CSSProperties}>
              <h3>{current.title}</h3>
              <div className="ax-review-center__agent">
                {current.icon ?? <PixelMark id={current.agent} size={16} />}<span>{current.agent}</span>{current.model && <span className="ax-muted">{current.model}</span>}
                <span className="ax-num" data-low={unsure(current) || undefined}>{confidence(current)} sure</span>
                {current.risk !== "low" && <Tag tone={current.risk === "high" ? "red" : "amber"}>{current.risk === "high" ? "High risk" : "Medium risk"}</Tag>}
                {marks.length > 0 && mode !== "edit" && <button type="button" className="ax-review-center__flags" aria-keyshortcuts="F" onClick={() => setNote(note === null ? 0 : (note + 1) % marks.length)}><Icon name="alert" size={13} /> {marks.length} to check <kbd className="ax-kbd">F</kbd></button>}
              </div>
              {current.reasoning && <p className="ax-muted">{current.reasoning}</p>}
              {!!current.fields?.length && <dl>{current.fields.map((f, i) => <div key={i}><dt>{f.label}</dt><dd>{mode === "edit" ? <input aria-label={f.label} value={draft.fields?.[f.label] ?? plain(f.value)} onChange={(e) => setDraft({ ...draft, fields: { ...draft.fields, [f.label]: e.target.value } })} /> : text(f.value)}</dd></div>)}</dl>}
              {!!current.steps?.length && <ol className="ax-review-center__steps">{current.steps.map((s, i) => <li key={i}><span className="ax-num" data-flag={flagged(s.title) || flagged(s.detail) || undefined}>{i + 1}</span><div><div>{text(s.title)}{s.tool && <span className="ax-review-center__tool">{s.icon}{s.tool}</span>}</div>{s.detail && <div className="ax-muted">{text(s.detail)}</div>}</div></li>)}</ol>}
              {current.body !== undefined && <div className="ax-review-center__text">
                {current.bodyLabel && <h4>{current.bodyLabel}</h4>}
                {mode === "edit" ? <textarea aria-label={current.bodyLabel ?? "Proposal"} data-code={current.format === "code" || undefined} value={draft.text ?? plain(current.body)} rows={Math.min(14, plain(current.body).split("\n").length + 3)} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
                  : current.format === "code" ? <Diff text={current.body} render={text} /> : <div className="ax-review-center__letter">{text(current.body)}</div>}
              </div>}
              {!!current.files?.length && <>
                <ul className="ax-review-center__files">{current.files.map((f, i) => <li key={i}><Icon name="file" size={13} /><code className="ax-cut" title={f.path}>{f.path}</code><span className="ax-num"><em>+{f.added ?? 0}</em> <del>−{f.removed ?? 0}</del></span></li>)}</ul>
                {current.files.map((f, i) => f.diff !== undefined && <div key={i} className="ax-review-center__text"><h4>{f.path}</h4><Diff text={f.diff} start={f.start} render={text} /></div>)}
              </>}
              {!!current.sources?.length && <p className="ax-review-center__sources ax-muted">Based on {current.sources.map((s, i) => <span key={i}>{i > 0 && ", "}{s.href ? <a href={s.href} target="_blank" rel="noreferrer">{s.name}</a> : s.name}</span>)}</p>}
            </div>
            <footer data-flash={leaving ? ghost?.result.decision : undefined}>
              {mode === "reject" ? <div role="group" aria-label="Why reject it?"><span className="ax-muted">Why?</span>{reasons.map((r, i) => <AxButton key={r} tone="secondary" aria-keyshortcuts={i < 9 ? `${i + 1}` : undefined} onClick={() => reject(r)}><kbd className="ax-kbd">{i + 1}</kbd> {r}</AxButton>)}<AxButton onClick={cancel}>Cancel</AxButton></div>
                : mode === "edit" ? <div><AxButton tone="primary" aria-keyshortcuts="Meta+Enter Control+Enter" onClick={approve}>Approve edits <kbd className="ax-kbd">⌘↵</kbd></AxButton><AxButton onClick={cancel}>Cancel <kbd className="ax-kbd">Esc</kbd></AxButton></div>
                : <div>
                  <AxButton tone="primary" aria-keyshortcuts="A" onClick={approve}><Icon name="check" size={14} /> Approve <kbd className="ax-kbd">A</kbd></AxButton>
                  {editable && <AxButton tone="secondary" aria-keyshortcuts="E" onClick={edit}><Icon name="pencil" size={14} /> Edit <kbd className="ax-kbd">E</kbd></AxButton>}
                  <AxButton tone="secondary" aria-keyshortcuts="R" onClick={() => setMode("reject")}><Icon name="close" size={14} /> Reject <kbd className="ax-kbd">R</kbd></AxButton>
                  <AxButton aria-keyshortcuts="S" onClick={skip}>Skip <kbd className="ax-kbd">S</kbd></AxButton>
                </div>}
            </footer>
          </div>
        )}
      </div>
      <Live>{said}</Live>
    </section>
  );
}

function Flag({ text, note, source, open, index, onOpen }: ReviewFlag & { open: boolean; index: number; onOpen: (index: number | null) => void }) {
  const id = useId();
  const mark = useRef<HTMLElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  // In the top layer, so the scrolling pane doesn't cut it
  useEffect(() => {
    const el = tip.current, at = mark.current;
    if (!open || !el || !at) return;
    at.scrollIntoView?.({ block: "nearest" });
    el.showPopover?.();
    const place = () => {
      const r = at.getClientRects()[0] ?? at.getBoundingClientRect();
      el.style.left = `${clamp(r.left, 8, Math.max(8, innerWidth - el.offsetWidth - 8))}px`;
      el.style.top = `${r.bottom + 6 + el.offsetHeight > innerHeight ? r.top - el.offsetHeight - 6 : r.bottom + 6}px`;
    };
    place();
    window.addEventListener("scroll", place, true);
    return () => window.removeEventListener("scroll", place, true);
  }, [open]);
  return <>
    <mark ref={mark} tabIndex={0} aria-describedby={id} data-open={open || undefined} onPointerEnter={() => onOpen(index)} onPointerLeave={() => onOpen(null)} onFocus={() => onOpen(index)} onBlur={() => onOpen(null)}>{text}</mark>
    <span ref={tip} id={id} role="tooltip" popover="manual" hidden={!open} className="ax-review-center__note">{note}{source && <span className="ax-muted">{source}</span>}</span>
  </>;
}

const TOKENS = /(\/\/.*|#(?![0-9a-f]{3,8}\b).*|--\s.*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|\b(const|let|var|return|if|else|for|while|function|import|export|from|await|async|new|class|def|type|null|true|false|undefined|SELECT|UPDATE|DELETE|INSERT|INTO|FROM|WHERE|SET|ALTER|TABLE|DROP|ADD|COLUMN|CREATE|INDEX|NOT|NULL|DEFAULT)\b|\b(\d[\d_.]*)\b/g;
/** Comments, strings, keywords and numbers in a light tint */
function tint(code: string) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of code.matchAll(TOKENS)) {
    out.push(code.slice(last, m.index), <i key={m.index} data-t={m[1] ? "comment" : m[2] ? "string" : m[3] ? "word" : "number"}>{m[0]}</i>);
    last = m.index + m[0].length;
  }
  return [...out, code.slice(last)];
}
function Diff({ text, start = 1, render }: { text: ReviewText; start?: number; render: (t: ReviewText) => ReactNode }) {
  const lines: (string | ReviewFlag)[][] = [[]];
  for (const part of typeof text === "string" ? [text] : text) {
    const flag = typeof part === "string" ? null : part;
    (flag ? flag.text : (part as string)).split("\n").forEach((s, i) => { if (i) lines.push([]); if (s) lines.at(-1)!.push(flag ? { ...flag, text: s } : s); });
  }
  let [a, b] = [start, start];
  return (
    <pre tabIndex={0} aria-label="Changes"><code>{lines.map((line, i) => {
      const head = typeof line[0] === "string" ? line[0] : "";
      const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(head);
      if (hunk) { a = +hunk[1]; b = +hunk[2]; return <span key={i} data-kind="hunk"><b /><b />{head}</span>; }
      if (/^(diff |index |--- |\+\+\+ )/.test(head)) return null;
      const sign = /^[+-]/.exec(head)?.[0];
      const rest = head && /^[+\- ]/.test(head) ? [head.slice(1), ...line.slice(1)] : line;
      const [left, right] = [sign === "+" ? "" : a++, sign === "-" ? "" : b++];
      return <span key={i} data-kind={sign}><b>{left}</b><b>{right}</b><u aria-label={sign === "+" ? "added" : sign ? "removed" : undefined}>{sign ?? " "}</u>{rest.map((p, j) => <span key={j}>{typeof p === "string" ? tint(p) : render([p])}</span>)}{"\n"}</span>;
    })}</code></pre>
  );
}

const css = /* css */ `
.ax-review-center { width: 100%; container-type: inline-size; overflow: hidden; outline: 0; --flag: var(--ui-rvcc-flag-bg, color-mix(in srgb, var(--x-amber) 20%, transparent)); --edge: var(--ui-rvcc-flag-edge, var(--x-amber)); }
.ax-review-center > header { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 8px 0 14px; border-bottom: 1px solid var(--x-border); } .ax-review-center > header b { font-weight: 600; } .ax-review-center > header .ax-num { margin-left: auto; font-size: 12px; }
.ax-review-center__progress { width: 90px; height: 4px; border-radius: 2px; background: var(--x-border); overflow: hidden; } .ax-review-center__progress i { display: block; height: 100%; border-radius: 2px; background: var(--x-green); transition: width .4s var(--x-ease); }
.ax-review-center__body { display: grid; grid-template-columns: 232px minmax(0, 1fr); height: var(--ui-rvcc-height, 520px); }
.ax-review-center__queue { display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--x-border); padding: 6px 6px 0; }
.ax-review-center__queue ul { scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; flex: 1; overflow: auto; padding: 6px 0; }
.ax-review-center__queue li { height: 50px; } .ax-review-center__queue li[data-new] { animation: ax-review-center-new .8s var(--x-ease); } .ax-review-center__queue li[data-leaving] { height: 0; opacity: 0; overflow: hidden; animation: ax-review-center-leave .32s var(--x-ease); }
.ax-review-center__queue li button { display: grid; align-content: center; width: 100%; height: 48px; padding: 0 9px; border-radius: var(--x-r); line-height: 18px; transition: background-color .15s; } .ax-review-center__queue li button:hover { background: var(--x-subtle); } .ax-review-center .ax-review-center__queue li button:focus-visible { outline-offset: -2px; }
.ax-review-center__queue [aria-current] { background: var(--x-subtle); } .ax-review-center__queue [aria-current] > :first-child { font-weight: 500; }
.ax-review-center__meta { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; color: var(--x-muted); } .ax-review-center__meta [data-late="soon"] { color: var(--x-amber); } .ax-review-center__meta [data-late="over"] { color: var(--x-danger); font-weight: 500; }
.ax-review-center__pane { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.ax-review-center__item { scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; flex: 1; overflow: auto; padding: 14px 16px; animation: ax-review-center-item .32s var(--x-ease) .06s backwards; }
.ax-review-center__item > * + * { margin-top: 12px; } .ax-review-center h3 { font-size: 15px; line-height: 21px; font-weight: 600; } .ax-review-center h4 { margin-bottom: 5px; font-size: 12px; font-weight: 500; color: var(--x-muted); overflow-wrap: anywhere; }
.ax-review-center .ax-review-center__agent { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-top: 5px; font-size: 12px; } .ax-review-center__agent [data-low] { color: var(--x-amber); font-weight: 500; }
.ax-review-center__flags { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; color: var(--x-muted); border-radius: 4px; } .ax-review-center__flags svg { color: var(--edge); }
.ax-review-center dl { display: grid; gap: 1px; } .ax-review-center dl > div { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 10px; min-height: 26px; align-items: center; } .ax-review-center dt { color: var(--x-muted); } .ax-review-center dd { overflow-wrap: anywhere; }
.ax-review-center :is(input, textarea) { width: 100%; padding: 3px 8px; border-radius: var(--x-r); box-shadow: inset 0 0 0 1px var(--x-border2); background: var(--x-surface); } .ax-review-center :is(input, textarea):focus { box-shadow: inset 0 0 0 1.5px var(--x-blue); } .ax-review-center textarea { padding: 9px 11px; resize: vertical; display: block; } .ax-review-center textarea[data-code] { font: 12px/19px var(--x-mono); white-space: pre; overflow-x: auto; }
.ax-review-center__letter { padding: 10px 12px; border-radius: 8px; background: var(--x-subtle); white-space: pre-wrap; overflow-wrap: anywhere; line-height: 21px; }
.ax-review-center mark { color: inherit; background: var(--flag); border-radius: 3px; padding: 1px 2px; box-shadow: inset 0 -1.5px var(--edge); cursor: help; } .ax-review-center mark[data-open] { background: color-mix(in srgb, var(--edge) 38%, transparent); } .ax-review-center mark:focus-visible { outline: 2px solid var(--x-focus); }
.ax-review-center__note { position: fixed; inset: auto; margin: 0; border: 0; width: max-content; max-width: 260px; padding: 8px 11px; border-radius: 9px; background: var(--x-overlay); color: var(--x-ink); box-shadow: var(--x-pop); font: 12px/17px var(--aui-font, ui-sans-serif, system-ui, sans-serif); white-space: normal; animation: ax-pop .18s var(--x-ease); } .ax-review-center__note[hidden] { display: none; } .ax-review-center__note > span { display: block; margin-top: 3px; }
.ax-review-center__steps li { display: flex; gap: 10px; padding: 6px 0; } .ax-review-center__steps li > .ax-num { display: grid; place-items: center; width: 20px; height: 20px; flex: none; border-radius: 6px; background: var(--x-subtle); font-size: 11.5px; font-weight: 600; color: var(--x-muted); } .ax-review-center__steps [data-flag] { background: var(--flag) !important; color: var(--x-ink) !important; }
.ax-review-center__tool { display: inline-flex; align-items: center; gap: 4px; margin-left: 7px; padding: 0 6px; border-radius: 4px; background: var(--x-subtle); color: var(--x-muted); font: 11.5px/18px var(--x-mono); }
.ax-review-center__files { border-radius: 8px; box-shadow: inset 0 0 0 1px var(--x-border); padding: 3px 0; } .ax-review-center__files li { display: flex; align-items: center; gap: 7px; padding: 4px 11px; color: var(--x-muted); } .ax-review-center__files code { font: 12px/18px var(--x-mono); color: var(--x-ink); } .ax-review-center__files li > span { margin-left: auto; font-size: 12px; white-space: nowrap; } .ax-review-center__files em { font-style: normal; color: var(--x-green); } .ax-review-center__files del { text-decoration: none; color: var(--x-red); }
.ax-review-center pre { scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; margin: 0; padding: 7px 0; overflow: auto; border-radius: 8px; background: var(--x-subtle); font: 12px/19px var(--x-mono); } .ax-review-center pre:focus-visible { outline: 2px solid var(--x-focus); } .ax-review-center pre code { display: block; min-width: max-content; font: inherit; }
.ax-review-center code > span { display: block; padding-right: 12px; white-space: pre; } .ax-review-center code [data-kind="+"] { background: color-mix(in srgb, var(--x-green) 14%, transparent); } .ax-review-center code [data-kind="-"] { background: color-mix(in srgb, var(--x-red) 11%, transparent); } .ax-review-center code [data-kind="hunk"] { color: var(--x-faint); }
.ax-review-center code b { display: inline-block; width: 30px; padding-right: 6px; text-align: right; font-weight: 400; color: var(--x-faint); user-select: none; } .ax-review-center code u { display: inline-block; width: 16px; text-align: center; text-decoration: none; color: var(--x-muted); }
.ax-review-center [data-t] { font-style: normal; } .ax-review-center [data-t="comment"] { color: var(--x-faint); } .ax-review-center [data-t="string"] { color: color-mix(in srgb, var(--x-green) 70%, var(--x-ink)); } .ax-review-center [data-t="word"] { color: color-mix(in srgb, var(--x-purple) 80%, var(--x-ink)); } .ax-review-center [data-t="number"] { color: color-mix(in srgb, var(--x-blue) 80%, var(--x-ink)); }
.ax-review-center__sources { font-size: 12px; } .ax-review-center__sources a { text-decoration: underline; text-underline-offset: 2px; }
.ax-review-center__pane > footer { padding: 10px 14px; border-top: 1px solid var(--x-border); transition: background-color .3s; } .ax-review-center__pane > footer[data-flash="approved"] { background: color-mix(in srgb, var(--x-green) 10%, transparent); } .ax-review-center__pane > footer[data-flash="rejected"] { background: color-mix(in srgb, var(--x-red) 9%, transparent); }
.ax-review-center__pane > footer > div { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } .ax-review-center .ax-btn[data-tone="primary"] kbd { background: color-mix(in srgb, var(--x-on-primary) 20%, transparent); color: inherit; }
.ax-review-center__empty { display: grid; place-content: center; justify-items: center; gap: 4px; padding: 24px; text-align: center; } .ax-review-center__empty svg { color: var(--x-green); margin-bottom: 4px; } .ax-review-center__empty b { font-weight: 600; }
@keyframes ax-review-center-new { from { height: 0; opacity: 0; background: color-mix(in srgb, var(--x-blue) 14%, transparent); } 40% { height: 50px; opacity: 1; } }
@keyframes ax-review-center-leave { 0%, 35% { height: 50px; opacity: 1; } }
@keyframes ax-review-center-item { from { opacity: 0; transform: translateY(var(--way)); } }
@container (max-width: 640px) {
  .ax-review-center__body { display: block; height: auto; } .ax-review-center__queue { border: 0; border-bottom: 1px solid var(--x-border); } .ax-review-center__queue ul { max-height: 162px; }
  .ax-review-center__pane > footer .ax-btn { flex: 1; } .ax-review-center__pane > footer [role="group"] .ax-btn { flex: none; }
}
@container (max-width: 420px) { .ax-review-center__flags, .ax-review-center__pane > footer .ax-btn > svg, .ax-review-center__progress { display: none; } .ax-review-center__pane > footer .ax-btn { padding: 0 6px; } .ax-review-center dl > div { grid-template-columns: 76px minmax(0, 1fr); } }
`;
