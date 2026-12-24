"use client";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AxButton, Icon, Live, Mark, Styles, copyText, cx, useLatest, useReducedMotion, useWidth } from "../lib/core";

export type AnswerSource = {
  title: string;
  /** Short label on the citation chip */
  name: string;
  href?: string;
  icon?: ReactNode;
  snippet?: string;
};

export type AIAnswerProps = {
  question?: string;
  sources?: AnswerSource[];
  /** Blank lines: paragraphs · "- ": list · **bold** · [1] or [1,2]: citations (1-based) */
  answer: string;
  /** More text is still coming */
  streaming?: boolean;
  /** Stream the text in; false shows it at once */
  animate?: boolean;
  /** Words per second */
  speed?: number;
  followUps?: string[];
  onFollowUp?: (question: string) => void;
  onRegenerate?: () => void;
  onStop?: () => void;
  onFeedback?: (value: "up" | "down", reason?: string) => void;
  feedbackReasons?: string[];
  onCopy?: (text: string) => void;
  /** Its own card; off, it takes on the surface it sits in */
  framed?: boolean;
  className?: string;
};

const REASONS = ["Not accurate", "Wrong source", "Too long", "Out of date"];
const NONE: never[] = [];

export function AIAnswer({
  question, sources = NONE, answer, streaming = false, animate = true, speed = 38, followUps = NONE, onFollowUp,
  onRegenerate, onStop, onFeedback, feedbackReasons = REASONS, onCopy, framed = false, className,
}: AIAnswerProps) {
  const reduced = useReducedMotion();
  const instant = !animate || reduced;
  const words = useMemo(() => answer.match(/\s*\S+/g) ?? [], [answer]);
  const [count, setCount] = useState(instant ? words.length : 0);
  const [run, setRun] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [hot, setHot] = useState<number[]>([]);
  const [all, setAll] = useState(false);
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [reason, setReason] = useState<string>();
  const [note, setNote] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const width = useWidth(root);
  const total = useLatest(words.length);

  // A longer version of the same text goes on; a different text starts over
  const previous = useRef(answer);
  useEffect(() => {
    if (!answer.startsWith(previous.current)) restart();
    previous.current = answer;
  }, [answer]);

  function restart() {
    setCount(0);
    setStopped(false);
    setVote(null);
    setReason(undefined);
    setRun((n) => n + 1);
  }

  useEffect(() => {
    if (instant || stopped) return;
    let timer: ReturnType<typeof setInterval>;
    const wait = setTimeout(() => {
      timer = setInterval(() => setCount((n) => Math.min(total.current, n + 1)), 1000 / Math.max(1, speed));
    }, sources.length ? 400 + Math.min(sources.length, 6) * 120 : 0);
    return () => { clearTimeout(wait); clearInterval(timer); };
    // Sources arriving late don't restart the stream
  }, [instant, stopped, speed, run]);

  const shown = instant && !stopped ? words.length : Math.min(count, words.length);
  const writing = !stopped && (streaming || shown < words.length);
  const reading = writing && shown === 0;
  const blocks = useMemo(() => parse(words.slice(0, shown).join("")), [words, shown]);
  const fit = width < 480 ? 2 : 3;
  const visible = all || sources.length <= fit ? sources : sources.slice(0, fit);
  const hidden = sources.length - visible.length;
  const cited = (i: number) => ({
    onPointerEnter: () => setHot([i]), onPointerLeave: () => setHot([]), onFocus: () => setHot([i]), onBlur: () => setHot([]),
  });

  const copy = async () => {
    const plain = answer.replace(/\*\*/g, "");
    const text = sources.length ? `${plain}\n\n${sources.map((s, i) => `[${i + 1}] ${s.title}${s.href ? ` – ${s.href}` : ""}`).join("\n")}` : plain;
    if (await copyText(text)) { setNote("Copied"); onCopy?.(text); } else setNote("Couldn't copy");
  };

  return (
    <div ref={root} className={cx("ax ax-answer", framed && "ax-card", className)} data-framed={framed || undefined}>
      <Styles id="answer" css={css} />
      {question && <h3 className="ax-answer__q">{question}</h3>}
      {sources.length > 0 && (
        <>
          <p className={cx("ax-answer__label", reading && "ax-shimmer")}>
            {reading ? `Reading ${sources.length} source${sources.length === 1 ? "" : "s"}` : "Sources"}
          </p>
          <ul className="ax-answer__sources" style={{ ["--cols" as string]: fit + (hidden ? 0.45 : 0) }}>
            {visible.map((s, i) => {
              const body = (
                <>
                  <span className="ax-cut ax-answer__title">{s.title}</span>
                  <span className="ax-answer__site"><Mark name={s.name} size={16}>{s.icon}</Mark><span className="ax-cut">{s.name}</span><span className="ax-num">{i + 1}</span></span>
                </>
              );
              const props = { className: "ax-answer__source", "data-hot": hot.includes(i) || undefined, ...cited(i) };
              return (
                <li key={i} className="ax-in" style={{ animationDelay: `${instant ? 0 : i * 90}ms` }}>
                  {s.href ? <a {...props} href={s.href} target="_blank" rel="noreferrer">{body}</a> : <div {...props}>{body}</div>}
                </li>
              );
            })}
            {hidden > 0 && (
              <li className="ax-in">
                <button type="button" className="ax-answer__source ax-answer__more" data-hot={hot.some((i) => i >= visible.length) || undefined}
                  aria-label={`Show ${hidden} more sources`} onClick={() => setAll(true)}
                  onPointerEnter={() => setHot(sources.map((_, i) => i).slice(visible.length))} onPointerLeave={() => setHot([])}>+{hidden}</button>
              </li>
            )}
          </ul>
        </>
      )}

      <div className="ax-answer__text" aria-busy={writing}>
        {blocks.map((block, b) => {
          const last = writing && b === blocks.length - 1;
          const dot = last && <span className="ax-answer__dot" aria-hidden="true" />;
          if (block.type === "p") return <p key={b}><Line parts={block.lines[0]} {...{ sources, hot, setHot }} />{dot}</p>;
          return (
            <ul key={b}>{block.lines.map((line, l) => <li key={l}><Line parts={line} {...{ sources, hot, setHot }} />{l === block.lines.length - 1 && dot}</li>)}</ul>
          );
        })}
        {writing && !blocks.length && <p><span className="ax-answer__dot" aria-hidden="true" /></p>}
      </div>

      <div className="ax-answer__bar">
        {writing ? (
          <AxButton tone="secondary" onClick={() => { setCount(shown); setStopped(true); onStop?.(); }}><Icon name="stop" fill="currentColor" /> Stop</AxButton>
        ) : (
          <>
            <AxButton onClick={copy}><Icon name={note === "Copied" ? "check" : "copy"} /> {note === "Copied" ? "Copied" : "Copy"}</AxButton>
            {onRegenerate && <AxButton onClick={() => { restart(); onRegenerate(); }}><Icon name="refresh" /> Regenerate</AxButton>}
            <span style={{ flex: 1 }} />
            {(["up", "down"] as const).map((v) => (
              <AxButton key={v} square aria-pressed={vote === v} aria-label={v === "up" ? "Good answer" : "Bad answer"}
                onClick={() => { setVote(v); setReason(undefined); setNote("Thanks for the feedback"); onFeedback?.(v); }}>
                <Thumb down={v === "down"} filled={vote === v} />
              </AxButton>
            ))}
          </>
        )}
      </div>
      {!writing && vote === "down" && feedbackReasons.length > 0 && (
        <div className="ax-answer__reasons ax-in" role="group" aria-label="What was wrong?">
          {feedbackReasons.map((r) => (
            <button type="button" key={r} aria-pressed={reason === r} onClick={() => { setReason(r); setNote(`Feedback sent: ${r}`); onFeedback?.("down", r); }}>{r}</button>
          ))}
        </div>
      )}
      {!writing && followUps.length > 0 && (
        <ul className="ax-answer__follow ax-in">
          {followUps.map((q) => <li key={q}><button type="button" onClick={() => onFollowUp?.(q)}><span>{q}</span><Icon name="right" /></button></li>)}
        </ul>
      )}
      <Live>{note}</Live>
    </div>
  );
}

const Thumb = ({ down, filled }: { down: boolean; filled: boolean }) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true" style={down ? { transform: "rotate(180deg)" } : undefined}>
    <path d="M7 11l4-7c1.500 0 2.500 1 2.500 2.500L13 10h5a2 2 0 012 2.300l-1 6A2 2 0 0117 20H7zM7 11H4v9h3" />
  </svg>
);

type Part = { text: string; bold?: boolean } | { cite: number[] };
type Block = { type: "p" | "ul"; lines: Part[][] };

function parse(text: string): Block[] {
  // Half a citation at the end stays hidden until the rest has arrived
  const clean = text.replace(/\s*\[[\d,\s]*$/, "");
  const blocks: Block[] = [];
  for (const chunk of clean.split(/\n\s*\n/)) {
    let paragraph: string[] = [];
    let list: Block | null = null;
    const flush = () => { if (paragraph.length) blocks.push({ type: "p", lines: [inline(paragraph.join(" "))] }); paragraph = []; };
    for (const line of chunk.split("\n")) {
      const item = /^\s*-\s+(.*)/.exec(line);
      if (item) {
        flush();
        if (!list) blocks.push((list = { type: "ul", lines: [] }));
        list.lines.push(inline(item[1]));
      } else if (line.trim() && line.trim() !== "-") { list = null; paragraph.push(line.trim()); }
    }
    flush();
  }
  return blocks;
}

function inline(line: string): Part[] {
  const parts: Part[] = [];
  let bold = false;
  for (const piece of line.split(/(\*\*|\s*\[\d+(?:\s*,\s*\d+)*\])/)) {
    if (piece === "**") bold = !bold;
    else if (/^\s*\[\d/.test(piece)) parts.push({ cite: piece.match(/\d+/g)!.map(Number) });
    else for (const word of piece.match(/\s*\S+\s*/g) ?? (piece ? [piece] : [])) parts.push({ text: word, bold });
  }
  return parts;
}

type LineProps = { parts: Part[]; sources: AnswerSource[]; hot: number[]; setHot: (i: number[]) => void };
function Line({ parts, sources, hot, setHot }: LineProps) {
  return parts.map((part, i) => {
    if ("text" in part) return part.bold ? <strong key={i} className="ax-answer__w">{part.text}</strong> : <span key={i} className="ax-answer__w">{part.text}</span>;
    // Numbers without a source are skipped, so a made-up citation never shows a broken chip
    const ids = part.cite.map((n) => n - 1).filter((n) => sources[n]);
    return ids.length ? <Cite key={i} ids={ids} {...{ sources, hot, setHot }} /> : null;
  });
}

function Cite({ ids, sources, hot, setHot }: Omit<LineProps, "parts"> & { ids: number[] }) {
  const [open, setOpen] = useState(false);
  const tip = useId();
  const show = () => { setOpen(true); setHot(ids); };
  const hide = () => { setOpen(false); setHot([]); };
  return (
    <span className="ax-answer__cite" onPointerEnter={(e) => e.pointerType === "mouse" && show()} onPointerLeave={(e) => e.pointerType === "mouse" && hide()}>
      <button type="button" aria-label={`Source: ${ids.map((i) => sources[i].title).join(", ")}`} aria-describedby={open ? tip : undefined}
        data-hot={ids.some((i) => hot.includes(i)) || undefined} onFocus={show} onBlur={hide} onClick={show}
        onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); hide(); } }}>
        {sources[ids[0]].name}{ids.length > 1 && ` +${ids.length - 1}`}
      </button>
      {open && (
        <span role="tooltip" id={tip} className="ax-pop ax-answer__tip">
          {ids.map((i) => (
            <span key={i}><b className="ax-cut"><Mark name={sources[i].name} size={16}>{sources[i].icon}</Mark> {sources[i].title}</b>{sources[i].snippet && <span className="ax-muted">{sources[i].snippet}</span>}</span>
          ))}
        </span>
      )}
    </span>
  );
}

const css = /* css */ `
.ax-answer { position: relative; width: 100%; max-width: 640px; }
.ax-answer[data-framed] { padding: 18px 20px 14px; }
.ax-answer__q { font-size: 17px; line-height: 24px; font-weight: 600; margin-bottom: 14px; }
.ax-answer__label { display: inline-block; font-size: 12px; font-weight: 500; color: var(--x-muted); margin-bottom: 6px; }
.ax-answer__label.ax-shimmer { color: transparent; }
.ax-answer__sources { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.ax-answer__sources li { flex: 1 1 calc(100% / var(--cols) - 8px); min-width: 0; max-width: 100%; }
.ax-answer__sources li:has(.ax-answer__more) { flex: 0 0 48px; }
.ax-answer__source { display: flex; flex-direction: column; gap: 6px; justify-content: space-between; width: 100%; height: 100%; padding: 9px 10px; border-radius: calc(var(--x-rl) - 4px); background: var(--x-subtle); transition: box-shadow .16s; }
.ax-answer__source[data-hot], a.ax-answer__source:hover, .ax-answer__more:hover { box-shadow: 0 0 0 1.5px var(--x-blue); }
.ax-answer__more { align-items: center; justify-content: center; color: var(--x-muted); font-weight: 500; }
.ax-answer__title { font-size: 12px; font-weight: 500; }
.ax-answer__site { display: flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-answer__site > :last-child { margin-left: auto; color: var(--x-faint); }
.ax-answer__text { font-size: 14px; line-height: 23px; display: grid; gap: 12px; }
.ax-answer__text ul { display: grid; gap: 6px; }
.ax-answer__text li { position: relative; padding-left: 16px; }
.ax-answer__text li::before { content: ""; position: absolute; left: 4px; top: 10px; width: 4px; height: 4px; border-radius: 50%; background: var(--x-faint); }
.ax-answer__w { white-space: pre-wrap; animation: ax-word .4s ease both; }
@keyframes ax-word { from { opacity: 0; filter: blur(3px); } }
.ax-answer__dot { display: inline-block; width: 8px; height: 8px; margin-left: 4px; border-radius: 50%; background: var(--x-blue); animation: ax-dot 1s ease-in-out infinite alternate; }
@keyframes ax-dot { to { opacity: .3; transform: scale(.75); } }
.ax-answer__cite { position: relative; display: inline-block; margin-left: 2px; }
.ax-answer__cite > button { height: 18px; padding: 0 6px; border-radius: 9px; font-size: 11px; line-height: 18px; font-weight: 500; color: var(--x-muted); background: var(--x-subtle); vertical-align: 1px; transition: .14s; }
.ax-answer__cite > button[data-hot] { background: color-mix(in srgb, var(--x-blue) 15%, transparent); color: var(--x-blue); }
.ax-answer__tip { left: 50%; bottom: calc(100% + 6px); translate: -50% 0; width: 250px; padding: 10px 12px; display: grid; gap: 10px; font-size: 12px; line-height: 17px; }
.ax-answer__tip > span { display: grid; gap: 4px; }
.ax-answer__tip b { font-weight: 600; }
.ax-answer__bar { display: flex; align-items: center; gap: 2px; margin: 12px -8px 0; min-height: 28px; }
.ax-answer__bar [aria-pressed="true"] { color: var(--x-ink) !important; }
.ax-answer__reasons { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.ax-answer__reasons button { padding: 3px 10px; border-radius: 99px; font-size: 12px; box-shadow: var(--x-shadow); }
.ax-answer__reasons button[aria-pressed="true"] { background: var(--x-primary) !important; color: var(--x-on-primary) !important; }
.ax-answer__follow { margin-top: 12px; border-top: 1px solid var(--x-border); padding-top: 4px; }
.ax-answer__follow button { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; padding: 8px 0; color: var(--x-muted); }
.ax-answer__follow button:hover { color: var(--x-ink); }
`;
