"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Fold, Icon, Styles, cx, useLatest, useReducedMotion } from "../lib/core";

export type ThinkingSource = { label: string; href?: string; icon?: ReactNode };
export type ThinkingStep = {
  kind: "search" | "step";
  label: string;
  sources?: ThinkingSource[];
  /** Hidden behind a "+N more" chip */
  moreSources?: ThinkingSource[];
};
export type ThinkingStateProps = {
  steps: ThinkingStep[];
  /** Header while it works */
  label?: string;
  doneLabel?: string;
  /** Pause between two steps in ms */
  stepMs?: number;
  loop?: boolean;
  collapseOnDone?: boolean;
  onDone?: (seconds: number) => void;
  className?: string;
};

const clock = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`);

export function ThinkingState({ steps, label = "Thinking", doneLabel = "Finished thinking", stepMs = 1300, loop = false, collapseOnDone = false, onDone, className }: ThinkingStateProps) {
  const [shown, setShown] = useState(1);
  const [seconds, setSeconds] = useState(0);
  const [run, setRun] = useState(0);
  const [open, setOpen] = useState(true);
  const reduced = useReducedMotion();
  const start = useRef(0);
  const callback = useLatest(onDone);
  const id = useId();
  const done = shown > steps.length;

  useEffect(() => { start.current = Date.now(); setShown(1); setSeconds(0); setOpen(true); }, [run]);

  useEffect(() => {
    if (done) return;
    const step = setTimeout(() => setShown((n) => n + 1), stepMs);
    return () => clearTimeout(step);
  }, [shown, done, stepMs, run]);

  useEffect(() => {
    if (done) return;
    const tick = setInterval(() => setSeconds(Math.floor((Date.now() - start.current) / 1000)), 250);
    return () => clearInterval(tick);
  }, [done, run]);

  useEffect(() => {
    if (!done) return;
    const total = Math.max(1, Math.round((Date.now() - start.current) / 1000));
    setSeconds(total);
    callback.current?.(total);
    if (collapseOnDone) setOpen(false);
    if (!loop) return;
    const again = setTimeout(() => setRun((n) => n + 1), 3000);
    return () => clearTimeout(again);
  }, [done, loop, collapseOnDone]);

  return (
    <div className={cx("ax ax-think", className)}>
      <Styles id="think" css={css} />
      <button type="button" className="ax-think__head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="ax-think__pixels" data-done={done || undefined} aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 137) % 900}ms` }} />)}</span>
        {done ? <span>Worked for <span className="ax-num">{clock(seconds)}</span></span> : <><span className="ax-shimmer">{label}</span><span className="ax-num ax-think__time" aria-hidden="true">{clock(seconds)}</span></>}
        <Icon name="chevron" size={14} className="ax-think__chev" />
      </button>
      <Fold open={open} id={id}>
        <ol className="ax-think__list" aria-live="polite">
          {steps.slice(0, shown).map((step, i) => (
            <li key={`${run}-${i}`} className="ax-in" data-active={(!done && i === shown - 1) || undefined}>
              <span className="ax-think__node" aria-hidden="true">{step.kind === "search" ? <Icon name="search" size={14} /> : <i />}</span>
              <div><span className={cx(!done && i === shown - 1 && !reduced && "ax-shimmer")}>{step.label}</span><Sources step={step} /></div>
            </li>
          ))}
          {done && <li className="ax-in" data-done><span className="ax-think__node"><Icon name="check" size={14} strokeWidth={2.5} /></span><div>{doneLabel}</div></li>}
        </ol>
      </Fold>
    </div>
  );
}

function Sources({ step }: { step: ThinkingStep }) {
  const [all, setAll] = useState(false);
  const more = step.moreSources ?? [];
  const list = [...(step.sources ?? []), ...(all ? more : [])];
  if (!list.length && !more.length) return null;
  return (
    <span className="ax-think__sources">
      {list.map((s, i) => {
        const body = <>{s.icon}<span className="ax-cut">{s.label}</span></>;
        const style = { animationDelay: `${i * 80}ms` };
        return s.href ? <a key={i} className="ax-in" style={style} href={s.href} data-tip={s.href.replace(/^https?:\/\//, "")} target="_blank" rel="noreferrer">{body}</a> : <span key={i} className="ax-in" style={style}>{body}</span>;
      })}
      {!all && more.length > 0 && <button type="button" onClick={() => setAll(true)}>+{more.length} more</button>}
    </span>
  );
}

const css = /* css */ `
.ax-think { width: 100%; max-width: 560px; }
.ax .ax-think__head, .ax-think__head { display: flex; align-items: center; gap: 8px; min-height: 28px; font-weight: 500; border-radius: var(--x-r); }
.ax-think__head:hover > span:not(.ax-think__pixels) { opacity: .75; }
.ax-think__time { color: var(--x-faint); font-weight: 400; }
.ax-think__chev { color: var(--x-faint); opacity: 0; transition: .2s; }
.ax-think__head:is(:hover, :focus-visible) .ax-think__chev, .ax-think__head[aria-expanded="false"] .ax-think__chev { opacity: 1; }
.ax-think__head[aria-expanded="false"] .ax-think__chev { transform: rotate(-90deg); }
.ax-think__pixels { display: grid; grid-template-columns: repeat(3, 4px); gap: 1px; width: 14px; }
.ax-think__pixels i { height: 4px; border-radius: 1px; background: var(--x-blue); animation: ax-twinkle .9s ease-in-out infinite alternate; }
.ax-think__pixels[data-done] i { animation: none; opacity: .3; }
@keyframes ax-twinkle { from { opacity: .12; } }
.ax-think__list { padding: 6px 0 2px; }
.ax-think__list li { position: relative; display: flex; gap: 9px; padding-bottom: 12px; color: var(--x-muted); }
.ax-think__list li:not(:last-child)::before { content: ""; position: absolute; left: 6.5px; top: 20px; bottom: 0; width: 1px; background: var(--x-border); }
.ax-think__list li[data-active] { color: var(--x-ink); }
.ax-think__node { display: grid; place-items: center; width: 14px; height: 20px; flex: none; }
.ax-think__node i { width: 6px; height: 6px; border-radius: 1.5px; background: var(--x-border2); }
[data-active] > .ax-think__node i { background: var(--x-blue); animation: ax-twinkle .7s ease-in-out infinite alternate; }
.ax-think__list li[data-done] { color: var(--x-ink); padding-bottom: 0; }
.ax-think__list li[data-done] .ax-think__node { color: var(--x-blue); }
.ax-think__sources { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.ax-think__sources > * { position: relative; display: inline-flex; align-items: center; gap: 5px; max-width: 220px; height: 24px; padding: 0 8px; border-radius: 99px; background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 12px; color: var(--x-ink); }
.ax-think__sources [data-tip]:is(:hover, :focus-visible)::after { content: attr(data-tip); position: absolute; z-index: 5; left: 0; bottom: calc(100% + 5px); padding: 3px 8px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); color: var(--x-muted); white-space: nowrap; }
@media (pointer: coarse) { .ax-think__sources > * { height: 32px; } }
`;
