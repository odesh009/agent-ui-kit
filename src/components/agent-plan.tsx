"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { AgentStyles, formatDuration, useNow } from "../lib/agent";
import { AxButton, Fold, Icon, Live, Styles, cx, useControllable, useReducedMotion } from "../lib/core";

export type PlanStep = {
  /** Stable: glides, timers and announcements follow it */
  id: string;
  title: string;
  detail?: string;
  /** The tool it uses, as a chip */
  tool?: string;
  status?: "pending" | "active" | "done" | "error" | "skipped";
  /** Ms; measured from when it turned active when left out */
  duration?: number;
  error?: string;
};
export type AgentPlanProps = {
  /** Controlled steps; pair with onChange */
  steps?: PlanStep[];
  /** Initial steps; edits stay inside the component */
  defaultSteps?: PlanStep[];
  /** Steps can only be edited in draft */
  status?: "draft" | "running" | "done";
  /** Every edit: rename, remove, reorder, add */
  onChange?: (steps: PlanStep[]) => void;
  /** Gets the steps in their final order */
  onRun?: (steps: PlanStep[]) => void;
  /** Adds Cancel next to Run plan */
  onCancel?: () => void;
  /** Adds "Retry from here" under a failed step */
  onRetry?: (stepId: string) => void;
  /** The goal */
  title?: string;
  /** Shown in review, "~2 min" */
  estimate?: string;
  className?: string;
};

const NONE: PlanStep[] = [];
const useSafeLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
const WORD = { pending: "Waiting", active: "Running", done: "Done", error: "Failed", skipped: "Skipped" };

export function AgentPlan({ steps: stepsProp, defaultSteps = NONE, status = "draft", onChange, onRun, onCancel, onRetry, title = "Plan", estimate, className }: AgentPlanProps) {
  const uid = useId();
  const [steps, setSteps] = useControllable(stepsProp, defaultSteps, onChange);
  const list = useRef<HTMLOListElement>(null), reduced = useReducedMotion(), draft = status === "draft";
  const [editing, setEditing] = useState<string | null>(null), [text, setText] = useState(""), [adding, setAdding] = useState(""), [said, setSaid] = useState(""), [tab, setTab] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; dy: number } | null>(null), grab = useRef<{ y: number; top: number } | null>(null);
  const [initial] = useState(() => new Set(steps.map((s) => s.id))), rects = useRef(new Map<string, number>()), count = useRef(0);
  const item = (id: string) => list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`) ?? null;
  const focus = (id?: string) => { if (id !== undefined) setTimeout(() => item(id)?.focus()); };

  // Whatever changed the order, each step glides from where it was
  const order = steps.map((s) => s.id).join("\n");
  useSafeLayout(() => {
    const next = new Map<string, number>();
    list.current?.querySelectorAll<HTMLElement>("[data-id]").forEach((el) => {
      const id = el.dataset.id!, was = rects.current.get(id); next.set(id, el.offsetTop);
      if (was !== undefined && was !== el.offsetTop && !reduced && drag?.id !== id) el.animate([{ transform: `translateY(${was - el.offsetTop}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
    });
    rects.current = next;
  }, [order]);

  // When each step began and how long it took, for those that don't say
  const times = useRef(new Map<string, { from: number; took?: number }>());
  const now = useNow(status === "running", 200), [ran, setRan] = useState<{ from: number; took?: number } | null>(null);
  const states = steps.map((s) => `${s.id}:${s.status ?? "pending"}`).join("\n"), before = useRef(states);
  useEffect(() => {
    for (const s of steps) { const t = times.current.get(s.id); if (s.status === "active") { if (!t || t.took !== undefined) times.current.set(s.id, { from: Date.now() }); } else if (s.status === "done" || s.status === "error") { if (t && t.took === undefined) t.took = Date.now() - t.from; } else times.current.delete(s.id); }
    const old = new Set(before.current.split("\n")), fresh = steps.find((s) => ["active", "done", "error"].includes(s.status ?? "") && !old.has(`${s.id}:${s.status}`));
    before.current = states;
    if (fresh && !draft) setSaid(fresh.status === "active" ? `Running ${fresh.title}` : fresh.status === "done" ? `Done: ${fresh.title}` : `Failed: ${fresh.title}${fresh.error ? `, ${fresh.error}` : ""}`);
  }, [states]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (status === "running") setRan({ from: Date.now() }); else if (status === "done") setRan((r) => (r ? { ...r, took: Date.now() - r.from } : r)); else setRan(null); }, [status]);
  const took = (s: PlanStep) => { const t = times.current.get(s.id); return Number.isFinite(s.duration) ? s.duration! : t ? t.took ?? Math.max(0, now - t.from) : undefined; };

  const move = (id: string, to: number, say = true) => {
    const from = steps.findIndex((s) => s.id === id); if (from < 0 || to < 0 || to >= steps.length || to === from) return;
    const next = [...steps], [step] = next.splice(from, 1); next.splice(to, 0, step); setSteps(next);
    if (say) setSaid(`Moved '${step.title}' to position ${to + 1} of ${steps.length}`);
  };
  const remove = (id: string) => { const i = steps.findIndex((s) => s.id === id), next = steps.filter((s) => s.id !== id); setSteps(next); setSaid(`Removed '${steps[i].title}'`); const near = next[Math.min(i, next.length - 1)]; if (near) focus(near.id); else setTimeout(() => document.getElementById(`${uid}add`)?.focus()); };
  const save = (id: string, back = true) => { const value = text.trim(), step = steps.find((s) => s.id === id); setEditing(null); if (step && value && value !== step.title) { setSteps(steps.map((s) => (s.id === id ? { ...s, title: value } : s))); setSaid(`Renamed to '${value}'`); } if (back) focus(id); };
  const add = () => { const value = adding.trim(); if (!value) return; let id: string; do id = `${uid}step${count.current++}`; while (steps.some((s) => s.id === id)); setSteps([...steps, { id, title: value }]); setAdding(""); setSaid(`Added '${value}'`); };
  const keys = (e: KeyboardEvent, s: PlanStep, i: number) => {
    if (!draft || e.target !== e.currentTarget) return;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && e.altKey) { e.preventDefault(); move(s.id, i + step); focus(s.id); }
    else if (step) { e.preventDefault(); item(steps[i + step]?.id ?? s.id)?.focus(); }
    else if (e.key === "Enter") { e.preventDefault(); setText(s.title); setEditing(s.id); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(s.id); }
  };
  const down = (e: PointerEvent<HTMLElement>, id: string) => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); grab.current = { y: e.clientY, top: item(id)!.offsetTop }; setDrag({ id, dy: 0 }); };
  const dragging = (e: PointerEvent) => {
    if (!drag || !grab.current) return;
    const el = item(drag.id)!, top = grab.current.top + e.clientY - grab.current.y, mid = top + el.offsetHeight / 2, i = steps.findIndex((s) => s.id === drag.id);
    const up = steps[i - 1] && item(steps[i - 1].id)!, next = steps[i + 1] && item(steps[i + 1].id)!;
    // Its own slot moves with the list, so the offset is worked out against the new one
    let slot = el.offsetTop;
    if (up && mid < up.offsetTop + up.offsetHeight / 2) { slot = up.offsetTop; move(drag.id, i - 1, false); } else if (next && mid > next.offsetTop + next.offsetHeight / 2) { slot = next.offsetTop + next.offsetHeight - el.offsetHeight; move(drag.id, i + 1, false); }
    setDrag({ id: drag.id, dy: top - slot });
  };
  const drop = () => { if (!drag) return; const i = steps.findIndex((s) => s.id === drag.id), el = item(drag.id); if (el && !reduced && drag.dy) el.animate([{ transform: `translateY(${drag.dy}px)` }, { transform: "none" }], { duration: 200, easing: "ease-out" }); setDrag(null); if (i >= 0) setSaid(`Moved '${steps[i].title}' to position ${i + 1} of ${steps.length}`); };

  const finished = steps.filter((s) => s.status === "done" || s.status === "skipped").length, at = steps.findIndex((s) => s.status === "active"), failed = steps.some((s) => s.status === "error"), total = ran ? ran.took ?? Math.max(0, now - ran.from) : 0;
  const stop = steps.some((s) => s.id === tab) ? tab : steps[0]?.id;
  return (
    <div className={cx("ax ax-agent-plan", className)} data-status={status}>
      <Styles id="agent-plan" css={css} /><AgentStyles />
      <div className="ax-card">
        <header><b id={`${uid}t`}>{title}</b><span className="ax-num ax-muted">{steps.length} {steps.length === 1 ? "step" : "steps"}{draft && estimate ? `, ${estimate}` : ""}</span></header>
        {!steps.length && <p className="ax-agent-plan__empty">No steps yet</p>}
        {draft && <span id={`${uid}k`} className="ax-sr">Enter renames, Delete removes, Alt and the arrow keys move</span>}
        <ol ref={list} aria-labelledby={`${uid}t`}>
          {steps.map((s, i) => { const st = draft ? "pending" : s.status ?? "pending", time = st === "active" || st === "done" || st === "error" ? took(s) : undefined, held = drag?.id === s.id;
            return (
              <li key={s.id} data-id={s.id} data-state={st} data-new={!initial.has(s.id) || undefined} data-held={held || undefined} tabIndex={draft ? (s.id === stop ? 0 : -1) : undefined} aria-current={st === "active" ? "step" : undefined} aria-describedby={draft ? `${uid}k` : undefined} aria-label={draft ? `${i + 1}, ${s.title}${s.detail ? `, ${s.detail}` : ""}` : undefined} style={held ? { transform: `translateY(${drag!.dy}px)` } : undefined} onFocus={() => setTab(s.id)} onKeyDown={(e) => keys(e, s, i)}>
                <span className="ax-agent-plan__mark"><i className="ax-num">{st === "done" ? <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500" pathLength={1} /></svg> : st === "error" ? <Icon name="close" size={12} strokeWidth={3} /> : st === "active" ? <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="ax-agent-plan__rays">{Array.from({ length: 8 }, (_, k) => <path key={k} d="M12 3v4" transform={`rotate(${k * 45} 12 12)`} opacity={0.2 + k * 0.11} />)}</svg> : i + 1}</i></span>
                <div className="ax-agent-plan__body">
                  {editing === s.id ? <input autoFocus aria-label="Step name" value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} onBlur={() => editing === s.id && save(s.id, false)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); save(s.id); } if (e.key === "Escape") { setEditing(null); focus(s.id); } }} />
                    : <span className={cx("ax-agent-plan__title", st === "active" && "ax-shimmer")} onDoubleClick={draft ? () => { setText(s.title); setEditing(s.id); } : undefined}>{s.title}</span>}
                  {s.detail && <p>{s.detail}</p>}
                  {st === "error" && <div className="ax-agent-plan__error"><span>{s.error ?? "This step failed"}</span>{onRetry && <AxButton tone="secondary" onClick={() => onRetry(s.id)}>Retry from here</AxButton>}</div>}
                </div>
                {s.tool && <span className="ax-agent-plan__tool">{s.tool}</span>}
                {!draft && <span className="ax-agent-plan__time ax-num" suppressHydrationWarning><span className="ax-sr">{WORD[st]}</span>{time !== undefined ? formatDuration(time) : st === "skipped" ? <span aria-hidden="true">Skipped</span> : ""}</span>}
                {draft && <span className="ax-agent-plan__edit"><AxButton square tabIndex={s.id === stop ? 0 : -1} aria-label={`Remove ${s.title}`} onClick={() => remove(s.id)}><Icon name="close" size={13} /></AxButton><span className="ax-agent-plan__grip" aria-hidden="true" onPointerDown={(e) => down(e, s.id)} onPointerMove={dragging} onPointerUp={drop} onPointerCancel={drop}><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg></span></span>}
              </li>
            ); })}
        </ol>
        <Fold open={draft}><div className="ax-agent-plan__add"><Icon name="plus" size={14} /><input id={`${uid}add`} placeholder="Add step" aria-label="Add step" value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} /></div></Fold>
        <footer key={status}>
          {draft ? <><span className="ax-agent-plan__hint ax-muted">Enter renames, drag to reorder</span>{onCancel && <AxButton tone="secondary" onClick={onCancel}>Cancel</AxButton>}<AxButton tone="primary" disabled={!steps.length} onClick={() => onRun?.(steps)}>Run plan</AxButton></>
            : <><span className={cx("ax-num", status === "running" && !failed && "ax-shimmer")} suppressHydrationWarning>{status === "running" ? failed ? "Stopped at a failed step" : `Running, ${Math.min(steps.length, at >= 0 ? at + 1 : finished + 1)} of ${steps.length}` : `Done${total ? ` in ${formatDuration(total)}` : ""}`}</span>{status === "running" && !failed && <span className="ax-agent-plan__clock ax-num ax-muted" suppressHydrationWarning>{formatDuration(Math.floor(total / 1000) * 1000).replace("0ms", "0s").replace(/\.\ds$/, "s")}</span>}{status === "done" && onRun && <AxButton tone="secondary" className="ax-agent-plan__again" onClick={() => onRun(steps)}>Run again</AxButton>}</>}
        </footer>
      </div>
      <Live>{said}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-plan { width: 100%; max-width: 440px; container-type: inline-size; }
.ax-agent-plan header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 13px 14px 9px; }
.ax-agent-plan header b { font-weight: 550; }
.ax-agent-plan header .ax-num { font-size: 12px; flex: none; }
.ax-agent-plan .ax-agent-plan__empty { padding: 6px 14px 14px; color: var(--x-muted); }
.ax-agent-plan ol { position: relative; padding: 0 6px !important; }
.ax-agent-plan li { position: relative; display: flex; gap: 10px; padding: 8px; border-radius: var(--x-r); background: var(--x-surface); }
.ax-agent-plan li:focus-visible { outline: 2px solid var(--x-ring, var(--x-blue)); outline-offset: -2px; }
.ax-agent-plan[data-status="draft"] li:hover { background: var(--x-hover); }
.ax-agent-plan li[data-new] { animation: ax-in .3s var(--x-ease); }
.ax-agent-plan li[data-held] { z-index: 2; box-shadow: 0 0 0 1px var(--x-border2), 0 10px 22px -10px rgb(0 0 0 / .3); }
.ax-agent-plan__mark { position: relative; width: 22px; flex: none; }
.ax-agent-plan__mark i { position: relative; z-index: 1; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; font-style: normal; font-size: 11px; color: var(--x-muted); background: var(--x-surface); box-shadow: inset 0 0 0 1px var(--x-border2); transition: background .3s, color .3s, box-shadow .3s; }
.ax-agent-plan li:not(:last-child) .ax-agent-plan__mark::before, .ax-agent-plan li:not(:last-child) .ax-agent-plan__mark::after { content: ""; position: absolute; left: 10.5px; top: 24px; bottom: -14px; width: 1.5px; border-radius: 1px; background: var(--x-border); }
.ax-agent-plan li:not(:last-child) .ax-agent-plan__mark::after { background: var(--x-blue); transform: scaleY(0); transform-origin: top; transition: transform .4s var(--x-ease); }
.ax-agent-plan li[data-state="done"] .ax-agent-plan__mark::after { transform: none !important; }
.ax-agent-plan li[data-held] .ax-agent-plan__mark::before { opacity: 0; }
.ax-agent-plan li[data-state="done"] i { color: var(--x-surface); background: var(--x-blue); box-shadow: none; }
.ax-agent-plan li[data-state="done"] i path { stroke-dasharray: 1; animation: ax-agent-plan-check .35s var(--x-ease) backwards; }
.ax-agent-plan li[data-state="error"] i { color: var(--x-surface); background: var(--x-red); box-shadow: none; }
.ax-agent-plan li[data-state="active"] i { color: var(--x-blue); box-shadow: none; }
.ax-agent-plan__rays { animation: ax-spin 1s steps(8) infinite; }
.ax-agent-plan__body { flex: 1; min-width: 0; line-height: 18px; padding-top: 2px; }
.ax-agent-plan__title { overflow-wrap: anywhere; font-weight: 500; }
.ax-agent-plan li:is([data-state="skipped"]) .ax-agent-plan__title { color: var(--x-muted); text-decoration: line-through; }
.ax-agent-plan:not([data-status="draft"]) li[data-state="pending"] .ax-agent-plan__title { color: var(--x-muted); }
.ax-agent-plan__body p { font-size: 12px; color: var(--x-muted); }
.ax-agent-plan input { width: 100%; padding: 0; border: 0; outline: 0; background: none; font: inherit; color: inherit; }
.ax-agent-plan__body input { font-weight: 500; line-height: 18px; box-shadow: 0 1px 0 var(--x-blue); }
.ax-agent-plan__error { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: 4px; font-size: 12px; color: var(--x-danger); }
.ax-agent-plan .ax-agent-plan__error .ax-btn { height: 24px; font-size: 12px; }
.ax-agent-plan__tool { align-self: flex-start; margin-top: 1px; padding: 0 6px; border-radius: var(--x-rs); font-size: 12px; line-height: 20px; white-space: nowrap; color: var(--x-muted); background: var(--x-subtle); }
.ax-agent-plan__time { font-size: 12px; line-height: 22px; min-width: 38px; text-align: right; color: var(--x-muted); flex: none; }
.ax-agent-plan__edit { display: flex; align-items: center; height: 22px; flex: none; opacity: 0; transition: opacity .15s; }
.ax-agent-plan li:is(:hover, :focus-within, :focus-visible, [data-held]) .ax-agent-plan__edit { opacity: 1; }
.ax-agent-plan .ax-agent-plan__edit .ax-btn { width: 22px; height: 22px; }
.ax-agent-plan__grip { display: grid; place-items: center; width: 20px; height: 22px; color: var(--x-faint); cursor: grab; touch-action: none; }
.ax-agent-plan li[data-held] .ax-agent-plan__grip { cursor: grabbing; }
.ax-agent-plan__add { display: flex; align-items: center; gap: 14px; padding: 7px 18px 9px; color: var(--x-muted); }
.ax-agent-plan__add input { color: var(--x-ink); height: 22px; }
.ax-agent-plan__add input::placeholder { color: var(--x-muted); }
.ax-agent-plan footer { display: flex; align-items: center; gap: 6px; height: 48px; padding: 0 10px 0 14px; border-top: 1px solid var(--x-border); animation: ax-in .25s var(--x-ease); }
.ax-agent-plan__hint { margin-right: auto; font-size: 12px; }
.ax-agent-plan footer > .ax-btn:first-child { margin-left: auto; }
.ax-agent-plan :is(.ax-agent-plan__clock, .ax-agent-plan__again) { margin-left: auto; }
.ax-agent-plan__clock { font-size: 12px; padding-right: 6px; }
@media (hover: none) { .ax-agent-plan__edit { opacity: 1; } }
@keyframes ax-agent-plan-check { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@container (max-width: 399px) { .ax-agent-plan__hint { display: none; } .ax-agent-plan footer > .ax-btn:nth-child(2) { margin-left: auto; } }
@container (max-width: 339px) { .ax-agent-plan li { gap: 8px; padding: 8px 5px; } }
`;
