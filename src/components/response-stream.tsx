"use client";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, formatCompact, formatDuration } from "../lib/agent";
import { AxButton, Icon, Live, Styles, copyText, cx, useLatest } from "../lib/core";
import { CodeBlock } from "./code-block";

export type ResponseStatus = "streaming" | "stopped" | "failed" | "done";
export type ResponseSteer = { id: string; text: string; kind: "steer" | "queued" };
/** `at`: character offset in the text where a steer bent the answer */
export type ResponseBend = { at: number; text?: string };
export type ResponseStreamProps = {
  /** The answer so far. A trailing half word waits until it is whole; ``` fences become code blocks */
  text: string;
  status: ResponseStatus;
  /** What went wrong, in one sentence */
  error?: string;
  /** Messages sent while it writes, as chips above the answer */
  steer?: ResponseSteer[];
  /** Where a steer bent the answer */
  bends?: ResponseBend[];
  /** Who answers */
  agent?: { id: string; name: string; color?: string };
  /** Time and tokens in the done footer */
  meta?: { tokens?: number; ms?: number };
  onStop?: () => void;
  /** Continue after a stop: keep appending to the same text */
  onContinue?: () => void;
  /** Retry after a failure, from the text so far */
  onRetry?: () => void;
  /** Called once the stopped answer has faded out */
  onDismiss?: () => void;
  /** The × on a chip */
  onRemoveSteer?: (id: string) => void;
  /** Copy in the done footer; the text is also put on the clipboard */
  onCopy?: (text: string) => void;
  /** Regenerate shows only with it */
  onRegenerate?: () => void;
  /** Esc stops a streaming answer, unless focus is in a text field */
  escToStop?: boolean;
  className?: string;
};

type Part = { at: number } & ({ kind: "text" | "code"; body: string; lang?: string } | { kind: "bend"; note?: string });

/** Cuts the text into paragraphs, code blocks and the places where it was steered */
function parse(text: string, bends: ResponseBend[]): Part[] {
  const parts: Part[] = [];
  const turns = [...bends].filter((b) => Number.isFinite(b.at)).sort((a, b) => a.at - b.at);
  let next = 0;
  const prose = (from: number, to: number) => {
    let at = from;
    const flush = (end: number) => {
      for (const m of text.slice(at, end).matchAll(/(?:(?!\n\s*\n)[\s\S])+/g)) if (m[0].trim()) parts.push({ kind: "text", at: at + m.index, body: m[0].replace(/^\n+|\n+$/g, "") });
      at = end;
    };
    // A bend inside a word or a code block waits for its end
    while (next < turns.length && turns[next].at < to) {
      const end = Math.max(at, turns[next].at) + (/^\S*/.exec(text.slice(Math.max(at, turns[next].at), to))?.[0].length ?? 0);
      flush(turns[next].at <= 0 ? at : end);
      parts.push({ kind: "bend", at, note: turns[next++].text });
    }
    flush(to);
  };
  let from = 0;
  for (const m of text.matchAll(/^```([\w+-]*)[^\n]*(?:\n([\s\S]*?))?(?:^```[^\n]*$|(?![\s\S]))/gm)) {
    prose(from, m.index);
    parts.push({ kind: "code", at: m.index, lang: m[1] || undefined, body: (m[2] ?? "").replace(/\n$/, "") });
    from = m.index + m[0].length;
  }
  prose(from, text.length);
  return parts;
}

const inline = (word: string, key: number): ReactNode => {
  const m = /^([\s\S]*?)(\*\*|`)([\s\S]+?)\2([\s\S]*)$/.exec(word);
  return m ? <Fragment key={key}>{m[1]}{m[2] === "`" ? <code>{m[3]}</code> : <strong>{m[3]}</strong>}{m[4]}</Fragment> : word;
};

export function ResponseStream({ text, status, error, steer = [], bends = [], agent = { id: "assistant", name: "Assistant" }, meta, onStop, onContinue, onRetry, onDismiss, onRemoveSteer, onCopy, onRegenerate, escToStop = true, className }: ResponseStreamProps) {
  const [all, setAll] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [said, setSaid] = useState("");
  // What was there from the start doesn't blur in
  const first = useRef(status === "streaming" ? 0 : text.length);
  const read = useRef(status === "streaming" ? 0 : text.length);
  const streaming = status === "streaming";
  const stop = useLatest(onStop);
  const dismiss = useLatest(onDismiss);

  const visible = streaming ? text.slice(0, text.search(/\S*$/)) : text;
  const parts = useMemo(() => parse(visible, bends), [visible, bends]);

  useEffect(() => {
    if (!streaming || !escToStop) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || (e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;
      stop.current?.();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [streaming, escToStop, stop]);
  useEffect(() => { if (status !== "stopped" && status !== "failed") setLeaving(false); }, [status]);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => dismiss.current?.(), 260);
    return () => clearTimeout(timer);
  }, [leaving, dismiss]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  // Only whole sentences are read out
  useEffect(() => {
    if (visible.length < read.current) read.current = 0;
    const fresh = visible.slice(read.current);
    const end = streaming ? Math.max(...[...fresh.matchAll(/[.!?:…]["')\]]*\s/g)].map((m) => m.index + m[0].length), 0) : fresh.length;
    if (!end) return;
    read.current += end;
    setSaid(fresh.slice(0, end).replace(/[`*]+/g, "").trim());
  }, [visible, streaming]);

  const shown = all ? steer : steer.slice(0, 3);
  const firstQueued = steer.find((s) => s.kind === "queued")?.id;
  const spoken = { streaming: "", stopped: "Answer stopped", failed: `Answer failed. ${error ?? ""}`, done: "Answer finished" }[status];

  return (
    <article className={cx("ax ax-response-stream", className)} aria-busy={streaming} aria-label={`Answer from ${agent.name}`} data-leaving={leaving || undefined}>
      <Styles id="response-stream" css={css} /><AgentStyles />
      {steer.length > 0 && <ul className="ax-response-stream__steer" aria-label="Messages sent while it writes">
        {shown.map((s) => (
          <li key={s.id} className="ax-in" data-kind={s.kind}>
            <b>{s.kind === "steer" ? "Steer" : s.id === firstQueued ? "Next" : "Queued"}</b><span className="ax-cut" title={s.text}>{s.text}</span>
            {onRemoveSteer && <button type="button" aria-label={`Remove “${s.text}”`} onClick={() => onRemoveSteer(s.id)}><Icon name="close" size={12} /></button>}
          </li>
        ))}
        {!all && steer.length > 3 && <li><button type="button" onClick={() => setAll(true)}>+ {steer.length - 3} more</button></li>}
      </ul>}
      <div className="ax-response-stream__main">
        <PixelMark id={agent.id} color={agent.color ?? "blue"} active={streaming} />
        <div className="ax-response-stream__body">
          <b className="ax-response-stream__name">{agent.name}</b>
          {parts.map((p, i) => {
            const caret = streaming && i === parts.length - 1 && <span className="ax-response-stream__caret" aria-hidden="true" />;
            if (p.kind === "bend") return <Fragment key={`b${i}`}><div className="ax-response-stream__bend" role="separator" aria-label={`Steered${p.note ? `: ${p.note}` : ""}`}><span className="ax-cut" title={p.note}><Icon name="swap" size={12} /> Steered{p.note && ` · ${p.note}`}</span></div>{caret}</Fragment>;
            if (p.kind === "code") return <Fragment key={p.at}><CodeBlock code={p.body || " "} language={p.lang} />{caret}</Fragment>;
            let at = p.at;
            return (
              <p key={p.at}>
                {/* Spans of bold or code stay one piece */}
                {(p.body.match(/\s+|(?:\*\*[^*]+\*\*|`[^`]+`|\S)+/g) ?? []).map((word) => {
                  const start = at;
                  at += word.length;
                  return start < first.current || !word.trim() ? inline(word, start) : <span key={start} className="ax-response-stream__word">{inline(word, 0)}</span>;
                })}{caret}
              </p>
            );
          })}
          {!parts.length && streaming && <p><span className="ax-response-stream__caret" aria-hidden="true" /></p>}
          {status === "failed" && <p className="ax-response-stream__error"><Icon name="alert" size={14} />{error ?? "Something went wrong."}</p>}
          <footer key={status}>
            {streaming && onStop && <><AxButton tone="secondary" onClick={onStop}><Icon name="stop" size={14} fill="currentColor" /> Stop</AxButton>{escToStop && <span className="ax-muted ax-response-stream__esc"><kbd className="ax-kbd">Esc</kbd></span>}</>}
            {status === "stopped" && <><Tag>Stopped</Tag>{onContinue && <AxButton tone="secondary" onClick={onContinue}>Continue</AxButton>}</>}
            {status === "failed" && <><Tag tone="red">Failed</Tag>{onRetry && <AxButton tone="secondary" onClick={onRetry}><Icon name="refresh" size={14} /> Retry from here</AxButton>}</>}
            {(status === "stopped" || status === "failed") && onDismiss && <AxButton onClick={() => setLeaving(true)}>Dismiss</AxButton>}
            {status === "done" && <>
              <AxButton onClick={async () => { onCopy?.(text); setCopied(await copyText(text)); }}><Icon name={copied ? "check" : "copy"} size={14} /> {copied ? "Copied" : "Copy"}</AxButton>
              {onRegenerate && <AxButton onClick={onRegenerate}><Icon name="refresh" size={14} /> Regenerate</AxButton>}
              <span className="ax-num ax-muted ax-response-stream__meta">{[meta?.ms !== undefined && formatDuration(meta.ms), meta?.tokens !== undefined && `${formatCompact(meta.tokens)} tokens`].filter(Boolean).join(" · ")}</span>
            </>}
          </footer>
        </div>
      </div>
      <Live>{said}</Live><Live>{spoken}</Live>
    </article>
  );
}

const css = /* css */ `
.ax-response-stream { width: 100%; container-type: inline-size; transition: opacity .24s, transform .24s var(--x-ease); }
.ax-response-stream[data-leaving] { opacity: 0; transform: translateY(-4px); }
.ax-response-stream__steer { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px 30px; }
.ax-response-stream__steer li { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; height: 26px; padding: 0 9px; border-radius: 99px; background: var(--x-subtle); font-size: 12px; }
.ax-response-stream__steer li b { font-weight: 600; color: var(--x-muted); } .ax-response-stream__steer li[data-kind="steer"] b { color: var(--x-blue); }
.ax-response-stream__steer li > button { display: inline-flex; align-items: center; color: var(--x-muted); border-radius: 4px; } .ax-response-stream__steer li > button:hover { color: var(--x-ink); }
.ax-response-stream__main { display: flex; gap: 10px; }
.ax-response-stream__body { flex: 1; min-width: 0; font-size: 14px; line-height: 23px; }
.ax-response-stream__name { display: block; font-size: 13px; line-height: 20px; font-weight: 600; margin-bottom: 4px; }
.ax-response-stream__body > p { margin-bottom: 10px; white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-response-stream__body > div { margin-bottom: 10px; }
.ax-response-stream__body p code { padding: 1px 5px; border-radius: 4px; background: var(--x-subtle); font: 12.5px var(--x-mono); }
.ax-response-stream__word { animation: ax-response-stream-word .18s ease-out; }
.ax-response-stream__caret { display: inline-block; width: 2px; height: 15px; margin-left: 2px; vertical-align: -2px; border-radius: 1px; background: var(--x-blue); box-shadow: 0 0 8px var(--x-blue); animation: ax-response-stream-caret .9s ease-in-out infinite alternate; }
.ax-response-stream .ax-response-stream__bend { display: flex; align-items: center; gap: 10px; margin: 4px 0 12px; font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-response-stream__bend::after { content: ""; flex: 1; min-width: 16px; height: 1px; background: var(--x-border); } .ax-response-stream__bend svg { vertical-align: -2px; }
.ax-response-stream__body > .ax-response-stream__error { display: flex; gap: 6px; color: var(--x-danger); font-size: 13px; line-height: 20px; margin-bottom: 6px; } .ax-response-stream__error svg { flex: none; margin-top: 3px; }
.ax-response-stream footer { display: flex; align-items: center; gap: 4px; min-height: 34px; margin-left: -1px; font-size: 13px; line-height: 20px; animation: ax-response-stream-word .2s ease-out; }
.ax-response-stream footer > .ax-tag { margin-right: 4px; } .ax-response-stream__esc { margin-left: 4px; }
.ax-response-stream__meta { margin-left: auto; font-size: 12px; }
@keyframes ax-response-stream-word { from { opacity: 0; filter: blur(4px); } }
@keyframes ax-response-stream-caret { from { opacity: .35; } }
@container (max-width: 360px) { .ax-response-stream__main > .ax-pix { display: none; } .ax-response-stream__steer { margin-left: 0; } .ax-response-stream footer { flex-wrap: wrap; } }
@media (prefers-reduced-motion: reduce) { .ax-response-stream__caret { animation: none; } }
`;
