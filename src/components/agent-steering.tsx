"use client";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { AxButton, Icon, Live, Styles, cx, useControllable, useReducedMotion } from "../lib/core";
import { AgentStyles, formatDuration, useNow } from "../lib/agent";

export type SteerNote = {
  id: string;
  text: string;
  /** Set once the agent took it in: at the next step, or right away */
  picked?: "next" | "now";
};
export type SteerStep = {
  id: string;
  title: string;
  status?: "done" | "active" | "pending";
  /** Milliseconds a done step took */
  duration?: number;
  /** When an active step started, for its clock */
  startedAt?: number | Date;
  /** Notes the agent took in here */
  notes?: SteerNote[];
};
export type AgentSteeringProps = {
  title: string;
  /** Name of the agent or model */
  agent?: string;
  steps: SteerStep[];
  /** Notes waiting for the next step. Move one into a step (same id) and it glides over */
  queue?: SteerNote[];
  status?: "running" | "paused" | "done";
  /** When the run started */
  startedAt?: number | Date;
  /** Enter in the field */
  onQueue?: (text: string) => void;
  /** ⌘ Enter in the field, or "Now" on a queued note */
  onInterrupt?: (text: string, queuedId?: string) => void;
  onRemove?: (id: string) => void;
  onPause?: () => void;
  onResume?: () => void;
  /** Controlled text of the field */
  draft?: string;
  onDraftChange?: (text: string) => void;
  placeholder?: string;
  /** Extra class on the root */
  className?: string;
};

const EASE = "cubic-bezier(.22,1,.36,1)";
const since = (from: number | Date | undefined, now: number) => (from === undefined || Number.isNaN(+from) ? "" : formatDuration(Math.max(0, Math.floor((now - +from) / 1000) * 1000)).replace(".0s", "s").replace("0ms", "0s"));

export function AgentSteering({ title, agent, steps, queue = [], status = "running", startedAt, onQueue, onInterrupt, onRemove, onPause, onResume, draft, onDraftChange, placeholder = "Steer the agent…", className }: AgentSteeringProps) {
  const [text, setText] = useControllable(draft, "", onDraftChange);
  const [say, setSay] = useState("");
  const [fresh, setFresh] = useState<string[]>([]);
  const running = status === "running", over = status === "done";
  const now = useNow(running);
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const spots = useRef(new Map<string, DOMRect>());
  const before = useRef<{ height: number; queued: Set<string>; taken: Set<string> } | null>(null);

  const taken = steps.flatMap((s) => (s.notes ?? []).map((n) => ({ ...n, step: s.title })));
  const signature = JSON.stringify([queue.map((n) => n.id), taken.map((n) => n.id), steps.map((s) => s.status)]);

  // The card grows and shrinks with its content, and notes fly from the queue into their step
  useLayoutEffect(() => {
    const el = root.current!, height = inner.current!.offsetHeight, old = before.current;
    if (old && !reduced && Math.abs(old.height - height) > 1) el.animate([{ height: `${old.height}px`, overflow: "clip" }, { height: `${height}px`, overflow: "clip" }], { duration: 340, easing: EASE });
    const landed = old ? taken.filter((n) => old.queued.has(n.id) && !old.taken.has(n.id)) : [];
    for (const n of landed) {
      const from = spots.current.get(n.id), to = el.querySelector<HTMLElement>(`[data-note="${CSS.escape(n.id)}"]`);
      if (!from || !to || reduced) continue;
      const at = to.getBoundingClientRect();
      to.animate([{ transform: `translate(${from.left - at.left}px, ${from.top - at.top}px)`, zIndex: 3 }, { transform: "none", zIndex: 3 }], { duration: 620, easing: EASE });
    }
    const added = old ? taken.filter((n) => !old.taken.has(n.id)) : [];
    if (added.length) { setFresh(added.map((n) => n.id)); setSay(added.map((n) => `Picked up in ${n.step}: ${n.text}`).join(". ")); }
    before.current = { height, queued: new Set(queue.map((n) => n.id)), taken: new Set(taken.map((n) => n.id)) };
    spots.current = new Map([...el.querySelectorAll<HTMLElement>("[data-queued]")].map((q) => [q.dataset.queued!, q.getBoundingClientRect()]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(120, el.scrollHeight)}px`;
    if (before.current && inner.current) before.current.height = inner.current.offsetHeight;
  }, [text]);

  const send = (interrupt: boolean) => {
    const note = text.trim();
    if (!note || over || (interrupt ? !onInterrupt : !onQueue)) return;
    // Positions may have moved with the page since the last change
    if (interrupt) onInterrupt!(note); else onQueue!(note);
    setSay(interrupt ? `Applied now: ${note}` : `Queued for the next step: ${note}`);
    setText("");
  };
  const keys = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape" && text) { e.preventDefault(); e.stopPropagation(); setText(""); }
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    send(e.metaKey || e.ctrlKey);
  };
  useEffect(() => {
    const track = () => root.current?.querySelectorAll<HTMLElement>("[data-queued]").forEach((q) => spots.current.set(q.dataset.queued!, q.getBoundingClientRect()));
    window.addEventListener("scroll", track, { capture: true, passive: true });
    window.addEventListener("resize", track);
    return () => { window.removeEventListener("scroll", track, true); window.removeEventListener("resize", track); };
  }, []);

  const clock = since(startedAt, now);
  return (
    <div ref={root} className={cx("ax ax-card ax-agent-steering", className)} data-status={status}>
      <Styles id="agent-steering" css={css} /><AgentStyles />
      <div ref={inner} className="ax-agent-steering__inner">
        <div className="ax-agent-steering__head">
          <div><b className="ax-cut" title={title}>{title}</b>
            <span className="ax-muted ax-num ax-cut">{agent}{agent && " · "}{status === "running" ? "Running" : status === "paused" ? "Paused" : "Done"}{clock && <span suppressHydrationWarning> · {clock}</span>}</span>
          </div>
          {running && onPause && <AxButton square aria-label="Pause" title="Pause" onClick={onPause}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 6h2.500v12H8zM13.500 6H16v12h-2.500z" /></svg></AxButton>}
          {status === "paused" && onResume && <AxButton square tone="secondary" aria-label="Resume" title="Resume" onClick={onResume}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8.500 6v12l9-6z" /></svg></AxButton>}
        </div>
        <ol className="ax-agent-steering__plan" aria-label="Plan">
          {steps.map((s) => {
            const state = s.status ?? "pending", live = state === "active";
            return (
              <li key={s.id} data-state={state} aria-current={live ? "step" : undefined}>
                <span className="ax-agent-steering__mark" aria-hidden="true">{state === "done" ? <Icon name="check" size={11} strokeWidth={2.600} /> : null}</span>
                <div className="ax-agent-steering__step">
                  <span className={cx("ax-cut", live && running && "ax-shimmer")} title={s.title}>{s.title}</span>
                  <span className="ax-sr">{state === "done" ? "Done" : live ? "In progress" : "Not started"}</span>
                  <span className="ax-num ax-muted" suppressHydrationWarning>{live ? since(s.startedAt, now) : s.duration !== undefined ? formatDuration(s.duration) : ""}</span>
                </div>
                {!!s.notes?.length && <ul>{s.notes.map((n) => <li key={n.id} data-note={n.id} data-fresh={fresh.includes(n.id) || undefined}><Icon name={n.picked === "now" ? "bolt" : "target"} size={12} /><span>{n.text}</span>{n.picked === "now" && <em>Interrupted</em>}</li>)}</ul>}
              </li>
            );
          })}
          {!steps.length && <li className="ax-muted">No steps yet</li>}
        </ol>
        {queue.length > 0 && (
          <div className="ax-agent-steering__queue">
            <span className="ax-muted">{over ? "Not picked up" : "For the next step"}</span>
            <ul aria-label="Queued notes">
              {queue.map((n) => (
                <li key={n.id} data-queued={n.id}>
                  <span>{n.text}</span>
                  {onInterrupt && !over && <button type="button" aria-label={`Apply “${n.text}” now`} onClick={() => { onInterrupt(n.text, n.id); setSay(`Applied now: ${n.text}`); }}>Now</button>}
                  {onRemove && <button type="button" aria-label={`Remove “${n.text}”`} onClick={() => { onRemove(n.id); setSay(`Removed: ${n.text}`); field.current?.focus(); }}><Icon name="close" size={12} /></button>}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="ax-agent-steering__field" data-off={over || undefined}>
          <textarea ref={field} rows={1} value={text} disabled={over} placeholder={over ? "This run is done" : placeholder} aria-label="Steer the agent" aria-description={onInterrupt ? "Enter queues for the next step, Command or Control Enter applies now" : "Enter queues for the next step"} onChange={(e) => setText(e.target.value)} onKeyDown={keys} />
          <AxButton square tone={text.trim() ? "primary" : "ghost"} aria-label="Queue for the next step" title="Queue for the next step" aria-disabled={!text.trim() || over} onClick={() => send(false)}><Icon name="up" size={15} /></AxButton>
        </div>
        {!over && <p className="ax-agent-steering__hint ax-muted" aria-hidden="true"><kbd className="ax-kbd">↵</kbd> next step{onInterrupt && <><kbd className="ax-kbd">⌘↵</kbd> right now</>}</p>}
      </div>
      <Live>{say}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-steering { width: 100%; max-width: 460px; container-type: inline-size; }
.ax-agent-steering__inner { padding: 14px; }
.ax-agent-steering__head { display: flex; align-items: center; gap: 10px; }
.ax-agent-steering__head > div { flex: 1; min-width: 0; display: grid; }
.ax-agent-steering__head b { font-weight: 600; }
.ax-agent-steering__head span { font-size: 12px; line-height: 18px; }
.ax-agent-steering__plan { margin: 12px 0 0; display: grid; }
.ax-agent-steering__plan > li { position: relative; padding: 0 0 10px 26px; }
.ax-agent-steering__plan > li:not(:last-child)::before { content: ""; position: absolute; left: 7.500px; top: 20px; bottom: -1px; border-left: 1px solid var(--x-border2); }
.ax-agent-steering__mark { position: absolute; left: 0; top: 2px; display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--x-border2); }
[data-state="done"] > .ax-agent-steering__mark { background: color-mix(in srgb, var(--x-green) 16%, transparent); color: var(--x-green); box-shadow: none; }
[data-state="done"] > .ax-agent-steering__mark svg { animation: ax-agent-steering-pop .35s var(--x-ease); }
[data-state="active"] > .ax-agent-steering__mark { box-shadow: none; border: 2px solid color-mix(in srgb, var(--x-blue) 22%, transparent); border-top-color: var(--x-blue); animation: ax-spin .9s linear infinite; }
.ax-agent-steering[data-status="paused"] .ax-agent-steering__mark { animation-play-state: paused; }
.ax-agent-steering__step { display: flex; justify-content: space-between; gap: 12px; }
.ax-agent-steering__step .ax-num { font-size: 12px; flex: none; }
[data-state="active"] > .ax-agent-steering__step > .ax-cut { font-weight: 500; }
[data-state="pending"] > .ax-agent-steering__step { color: var(--x-muted); }
.ax-agent-steering__plan ul { display: grid; justify-items: start; gap: 4px; margin-top: 5px; }
.ax-agent-steering__plan ul li { position: relative; display: flex; align-items: flex-start; gap: 6px; max-width: 100%; padding: 4px 9px 4px 7px; border-radius: 8px; background: color-mix(in srgb, var(--x-blue) 9%, var(--x-surface)); font-size: 12px; line-height: 17px; overflow-wrap: anywhere; }
.ax-agent-steering__plan ul li[data-fresh] { animation: ax-agent-steering-land 1.6s .5s ease-out; }
.ax-agent-steering__plan ul svg { flex: none; margin-top: 2px; color: var(--x-blue); }
.ax-agent-steering__plan em { font-style: normal; color: var(--x-muted); white-space: nowrap; }
.ax-agent-steering__queue { margin-bottom: 8px; padding-top: 10px; border-top: 1px dashed var(--x-border2); font-size: 12px; animation: ax-in .3s var(--x-ease); }
.ax-agent-steering__queue ul { display: grid; gap: 4px; margin-top: 5px; }
.ax-agent-steering__queue li { display: flex; align-items: center; gap: 4px; min-height: 30px; padding: 4px 4px 4px 10px; border-radius: 8px; background: var(--x-subtle); animation: ax-in .3s var(--x-ease); }
.ax-agent-steering__queue li > span { flex: 1; min-width: 0; line-height: 17px; overflow-wrap: anywhere; }
.ax-agent-steering__queue button { display: grid; place-items: center; min-width: 22px; height: 22px; border-radius: 5px; color: var(--x-muted); font-weight: 500; }
.ax-agent-steering__queue button:first-of-type:not(:last-child) { padding: 0 7px; }
.ax-agent-steering__queue button:hover { background: color-mix(in srgb, var(--x-ink) 8%, transparent); color: var(--x-ink); }
.ax-agent-steering__field { display: flex; align-items: flex-end; gap: 6px; padding: 5px 5px 5px 11px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--x-border2); transition: box-shadow .15s; }
.ax-agent-steering__field:focus-within { box-shadow: inset 0 0 0 1px var(--x-focus), 0 0 0 3px color-mix(in srgb, var(--x-focus) 20%, transparent); }
.ax-agent-steering__field[data-off] { background: var(--x-subtle); box-shadow: none; }
.ax-agent-steering__field textarea { flex: 1; padding: 4px 0; line-height: 20px; resize: none; }
.ax-agent-steering__hint { display: flex; align-items: center; gap: 5px; margin-top: 8px; font-size: 11.5px; line-height: 18px; }
.ax-agent-steering__hint kbd:not(:first-child) { margin-left: 8px; }
@keyframes ax-agent-steering-pop { from { transform: scale(0); } }
@keyframes ax-agent-steering-land { 25% { background: color-mix(in srgb, var(--x-blue) 26%, var(--x-surface)); box-shadow: 0 0 0 4px color-mix(in srgb, var(--x-blue) 14%, transparent); } }
@container (max-width: 380px) { .ax-agent-steering__inner { padding: 11px; } }
@media (pointer: coarse) { .ax-agent-steering__queue button { min-width: 34px; height: 34px; } .ax-agent-steering__hint { display: none; } }
`;
