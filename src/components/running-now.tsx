"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { AgentStyles, clamp } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useControllable } from "../lib/core";
import { Popover } from "./popover";

export type RunningTask = {
  id: string;
  title: string;
  /** What it does right now, or what it waits for */
  step: string;
  /** Steps finished */
  done: number;
  total: number;
  state: "running" | "paused" | "needs-you" | "done";
};
export type RunningNowLabels = {
  title: string; running: string; needsYou: string; needsYouOne: string; needsYouBadge: string; paused: string; pausedCount: string; done: string;
  pause: string; resume: string; open: string; openAll: string; empty: string; idle: string;
};
export type RunningNowProps = {
  /** In the order they should be listed; the list keeps it */
  tasks: RunningTask[];
  onPause?: (id: string) => void;
  onResume?: (id: string) => void;
  /** A click on a row, or Open on a task that needs you */
  onOpen?: (id: string) => void;
  /** Shows the footer and runs on click */
  onOpenAll?: () => void;
  /** Starts open */
  defaultOpen?: boolean;
  /** Controls the popover from outside */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Which edge of the trigger the popover lines up with */
  align?: "start" | "end";
  /** Every word */
  labels?: Partial<RunningNowLabels>;
  className?: string;
};

const LABELS: RunningNowLabels = { title: "Background tasks", running: "running", needsYou: "need you", needsYouOne: "needs you", needsYouBadge: "Needs you", paused: "Paused", pausedCount: "paused", done: "Done", pause: "Pause", resume: "Resume", open: "Open", openAll: "Open Tasks", empty: "Nothing runs in the background.", idle: "No tasks running" };
const COLORS = { running: "var(--ui-rnc-teal, var(--aui-teal, #14a3a3))", paused: "var(--x-faint)", "needs-you": "var(--ui-rnc-amber, var(--x-amber))", done: "var(--ui-rnc-blue, var(--x-blue))" };

export function RunningNow({ tasks, onPause, onResume, onOpen, onOpenAll, defaultOpen = false, open, onOpenChange, align = "end", labels, className }: RunningNowProps) {
  const words = { ...LABELS, ...labels, needsYouOne: labels?.needsYouOne ?? labels?.needsYou ?? LABELS.needsYouOne };
  const [shown, setShown] = useControllable(open, defaultOpen, onOpenChange);
  const [said, setSaid] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const focused = useRef<{ index: number; act: boolean } | null>(null);
  const fromEnd = useRef(false);
  const id = useId();

  const count = (state: RunningTask["state"]) => tasks.filter((t) => t.state === state).length;
  const [running, needs, paused] = [count("running"), count("needs-you"), count("paused")];
  const parts = [running && `${running} ${words.running}`, needs && `${needs} ${needs === 1 ? words.needsYouOne : words.needsYou}`].filter(Boolean) as string[];
  const summary = parts.join(", ") || (paused ? `${paused} ${words.pausedCount}` : words.idle);
  const state = (t: RunningTask) => ({ running: words.running, paused: words.paused.toLowerCase(), "needs-you": words.needsYouBadge.toLowerCase(), done: words.done.toLowerCase() })[t.state];
  const rows = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-task]") ?? [])];

  // Says when a task starts waiting for you or finishes
  const before = useRef(new Map(tasks.map((t) => [t.id, t.state])));
  useEffect(() => {
    const news = tasks.filter((t) => { const old = before.current.get(t.id); return old && old !== t.state && (t.state === "needs-you" || t.state === "done"); }).map((t) => `${t.title}: ${t.state === "done" ? words.done : words.needsYouBadge}`);
    before.current = new Map(tasks.map((t) => [t.id, t.state]));
    if (news.length) setSaid(news.join(". "));
  }, [tasks, words.done, words.needsYouBadge]);
  // A row or button that went away hands its focus on
  useLayoutEffect(() => {
    const last = focused.current;
    if (!shown || !last || (document.activeElement !== document.body && document.activeElement)) return;
    const all = rows();
    (all[Math.min(last.index, all.length - 1)] ?? list.current)?.focus();
  }, [tasks, shown]);
  useEffect(() => { if (shown && fromEnd.current) rows().at(-1)?.focus(); fromEnd.current = false; if (!shown) focused.current = null; }, [shown]);

  const keys = (e: KeyboardEvent) => {
    const all = rows(), li = (e.target as HTMLElement).closest("li"), at = all.findIndex((row) => row.closest("li") === li);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined || !all.length) return;
    e.preventDefault();
    all[clamp(to, 0, all.length - 1)].focus();
  };

  return (
    <div className={cx("ax ax-running-now", className)}>
      <Styles id="running-now" css={css} /><AgentStyles />
      <button type="button" className="ax-running-now__trigger" aria-haspopup="dialog" aria-expanded={shown} aria-controls={shown ? id : undefined} aria-label={`${words.title}: ${summary}`} data-two={parts.length > 1 || undefined} data-long={running > 999 || needs > 999 || undefined}
        onClick={() => setShown(!shown)} onKeyDown={(e) => { if (/^Arrow(Up|Down)$/.test(e.key) && !shown) { e.preventDefault(); fromEnd.current = e.key === "ArrowUp"; setShown(true); } }}>
        {parts.length === 0 && <span className="ax-running-now__part"><i style={{ background: COLORS.paused }} /><Swap text={summary} /></span>}
        {running > 0 && <span className="ax-running-now__part"><i data-live style={{ background: COLORS.running }} /><Swap text={`${running}`} /><span>{words.running}</span></span>}
        {needs > 0 && <span className="ax-running-now__part"><i style={{ background: COLORS["needs-you"] }} /><Swap text={`${needs}`} /><span>{needs === 1 ? words.needsYouOne : words.needsYou}</span></span>}
        <Icon name="chevron" size={13} />
      </button>
      <Popover open={shown} onClose={() => setShown(false)} align={align} width="min(var(--ui-rnc-w, 340px), calc(100vw - 32px))" unstyled id={id} aria-label={words.title} className="ax ax-running-now__pop">
        {!tasks.length ? <p className="ax-running-now__empty">{words.empty}</p> : (
          <ul ref={list} tabIndex={-1} onKeyDown={keys} onFocus={(e) => { const li = (e.target as HTMLElement).closest("li"); if (li) focused.current = { index: [...e.currentTarget.children].indexOf(li), act: !(e.target as HTMLElement).dataset.task }; }}>
            {tasks.map((t, i) => {
              const total = Number.isFinite(t.total) && t.total > 0 ? t.total : 0, done = clamp(Number.isFinite(t.done) ? t.done : 0, 0, total);
              const share = t.state === "done" ? 1 : total ? done / total : 0;
              const act = { running: onPause, paused: onResume, "needs-you": onOpen, done: undefined }[t.state];
              return (
                <li key={`${t.id}-${tasks.findIndex((o) => o.id === t.id) === i ? "" : i}`} data-state={t.state}>
                  <button type="button" data-task={t.id} onClick={() => onOpen?.(t.id)} aria-label={`${t.title} – ${state(t)}. ${t.step}. ${done} of ${total} steps`}>
                    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" style={{ color: COLORS[t.state] }}><circle cx="10" cy="10" r="8.5" /><circle cx="10" cy="10" r="3" pathLength={1} strokeDasharray={`${share} 1`} transform="rotate(-90 10 10)" /></svg>
                    <span className="ax-running-now__text" dir="auto"><span className="ax-cut" title={t.title}>{t.title}</span><Swap text={t.state === "paused" ? `${words.paused} · ${t.step}` : t.step} title={t.step} /></span>
                    {t.state === "needs-you" && <em>{words.needsYouBadge}</em>}
                    {t.state === "done" && <span className="ax-running-now__done"><Icon name="check" size={13} strokeWidth={2.4} />{words.done}</span>}
                  </button>
                  {act && (t.state === "needs-you" ? <AxButton tone="secondary" aria-label={`${words.open} ${t.title} – ${words.needsYouBadge.toLowerCase()}`} onClick={() => act(t.id)}>{words.open}</AxButton>
                    : <AxButton key="toggle" square aria-label={`${t.state === "running" ? words.pause : words.resume} ${t.title}`} onClick={() => act(t.id)}><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d={t.state === "paused" ? "M8 5l11 7-11 7z" : "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"} /></svg></AxButton>)}
                </li>
              );
            })}
          </ul>
        )}
        {onOpenAll && <button type="button" className="ax-running-now__all" onClick={onOpenAll}>{words.openAll}<Icon name="right" size={13} /></button>}
      </Popover>
      <Live>{said}</Live>
    </div>
  );
}

/** The old line slides up and out while the new one rises in */
function Swap({ text, title }: { text: string; title?: string }) {
  const [pair, setPair] = useState({ now: text, old: null as string | null, n: 0 });
  if (pair.now !== text) setPair({ now: text, old: pair.now, n: pair.n + 1 });
  return <span className="ax-running-now__swap ax-num" title={title}>{pair.old !== null && <span key={`o${pair.n}`} className="ax-cut" data-out aria-hidden="true">{pair.old}</span>}<span key={pair.n} className="ax-cut" data-in={pair.n > 0 || undefined}>{pair.now}</span></span>;
}

const css = /* css */ `
.ax-running-now { display: inline-block; position: relative; max-width: 100%; }
.ax-running-now__trigger { display: inline-flex; align-items: center; gap: 10px; height: 30px; max-width: 100%; padding: 0 9px 0 11px; border-radius: 99px; background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 12.5px; font-weight: 500; white-space: nowrap; transition: background-color .15s; } .ax-running-now__trigger:is(:hover, [aria-expanded="true"]) { background: var(--x-subtle); }
.ax-running-now__trigger > svg { color: var(--x-faint); transition: transform .2s var(--x-ease); } .ax-running-now__trigger[aria-expanded="true"] > svg { transform: rotate(180deg); }
.ax-running-now__part { display: inline-flex; align-items: center; gap: 5px; } .ax-running-now__part i { width: 7px; height: 7px; margin-right: 2px; border-radius: 50%; } .ax-running-now__part i[data-live] { animation: ax-running-now-live 1.6s ease-in-out infinite alternate; }
.ax-running-now__swap { position: relative; display: grid; min-width: 0; overflow: hidden; } .ax-running-now__swap > span { grid-area: 1 / 1; } .ax-running-now__swap > [data-in] { animation: ax-running-now-in .28s var(--x-ease); } .ax-running-now__swap > [data-out] { position: absolute; inset: 0; opacity: 0; animation: ax-running-now-out .28s var(--x-ease); }
.ax-running-now__pop { padding: 5px; border-radius: var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-pop); }
.ax-running-now__pop ul { max-height: min(286px, calc(100vh - 140px)); overflow: auto; outline: 0; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; }
.ax-running-now__pop li { display: flex; align-items: center; gap: 4px; height: 52px; padding-right: 6px; border-radius: var(--x-r); } .ax-running-now__pop li:hover { background: var(--x-subtle); }
.ax-running-now__pop li > [data-task] { display: flex; flex: 1; align-items: center; gap: 10px; min-width: 0; height: 100%; padding: 0 6px 0 9px; border-radius: var(--x-r); } .ax-running-now__pop [data-task]:focus-visible { outline-offset: -2px; }
.ax-running-now__pop li circle { fill: none; stroke: currentColor; stroke-width: 1.5; opacity: .45; transition: stroke .3s; } .ax-running-now__pop li circle + circle { stroke-width: 6; opacity: 1; transition: stroke-dasharray .5s var(--x-ease); } .ax-running-now__pop li svg { flex: none; }
.ax-running-now__text { flex: 1; min-width: 0; line-height: 18px; } .ax-running-now__text > :first-child { display: block; font-weight: 500; } .ax-running-now__text > :last-child { font-size: 12px; color: var(--x-muted); }
.ax-running-now__pop em { font-style: normal; font-size: 11.5px; line-height: 19px; font-weight: 500; padding: 0 7px; border-radius: 99px; white-space: nowrap; color: color-mix(in srgb, var(--x-amber) 78%, var(--x-ink)); background: color-mix(in srgb, var(--x-amber) 15%, transparent); }
.ax-running-now__done { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; color: var(--x-blue); }
.ax-running-now__empty { padding: 22px 12px; text-align: center; color: var(--x-muted); }
.ax-running-now__all { display: flex; align-items: center; justify-content: space-between; width: 100%; height: 34px; margin-top: 5px; padding: 0 10px; border-radius: var(--x-r); font-weight: 500; box-shadow: 0 -5px 0 -4px var(--x-border); } .ax-running-now__all:hover { background: var(--x-subtle); } .ax-running-now__all svg { color: var(--x-faint); }
@keyframes ax-running-now-live { from { opacity: .4; } }
@keyframes ax-running-now-in { from { opacity: 0; transform: translateY(80%); } }
@keyframes ax-running-now-out { from { opacity: 1; } to { opacity: 0; transform: translateY(-80%); } }
@media (max-width: 359px) { .ax-running-now__trigger[data-two] .ax-running-now__part > :last-child:not(.ax-running-now__swap) { display: none; } }
@media (max-width: 419px) { .ax-running-now__trigger[data-two][data-long] .ax-running-now__part > :last-child:not(.ax-running-now__swap) { display: none; } }
@media (pointer: coarse) { .ax-running-now__trigger { height: 36px; } .ax-running-now__pop li { height: 56px; } .ax .ax-running-now__pop .ax-btn, .ax-running-now__pop .ax-btn { height: 36px; } .ax-running-now__pop .ax-btn[data-square] { width: 36px; } }
`;
