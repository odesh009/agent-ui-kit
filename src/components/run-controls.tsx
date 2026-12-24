"use client";
import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AgentStyles, PixelMark, clamp } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useControllable, type IconName } from "../lib/core";
import { DropdownMenu } from "./dropdown-menu";
import { SegmentedControl } from "./segmented-control";

export type RunControlsStatus = "idle" | "running" | "stopped" | "error" | "done";
export type RunControlsMode = "chat" | "act";
export type RunControlsPermission = "ask" | "edits" | "full";
export type RunControlsProps = {
  agent?: { id: string; name: string };
  /** What was asked */
  prompt?: string;
  /** The answer so far */
  answer?: string;
  status?: RunControlsStatus;
  /** Notes sent while it ran, at the character they landed on */
  steers?: { at: number; text: string }[];
  /** Messages waiting for the run to finish */
  queue?: { id: string; text: string }[];
  /** Chat only answers; Act may change things */
  mode?: RunControlsMode;
  defaultMode?: RunControlsMode;
  onModeChange?: (mode: RunControlsMode) => void;
  /** What the agent may do without asking */
  permission?: RunControlsPermission;
  defaultPermission?: RunControlsPermission;
  onPermissionChange?: (permission: RunControlsPermission) => void;
  /** Share of the context window in use, 0–1 */
  context?: number;
  /** Seconds the run took */
  took?: number;
  /** Enter while idle */
  onSend?: (text: string) => void;
  /** Enter while it runs */
  onSteer?: (text: string) => void;
  /** Alt Enter while it runs */
  onQueue?: (text: string) => void;
  /** The × on a queued message */
  onUnqueue?: (id: string) => void;
  onStop?: () => void;
  onResume?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
  /** Text in the empty field */
  placeholder?: string;
  className?: string;
};

const PERMISSIONS: Record<RunControlsPermission, { label: string; description: string; icon: IconName }> = {
  ask: { label: "Ask first", description: "Asks before every change", icon: "shield" },
  edits: { label: "Allow edits", description: "Edits files, asks for the rest", icon: "pencil" },
  full: { label: "Full access", description: "Does everything without asking", icon: "bolt" },
};
/** Words in any script */
function countWords(text: string) {
  if (typeof Intl === "undefined" || !("Segmenter" in Intl)) return text.split(/\s+/).filter(Boolean).length;
  let n = 0;
  for (const s of new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)) if (s.isWordLike) n++;
  return n;
}

export function RunControls({ agent = { id: "agent", name: "Agent" }, prompt, answer = "", status = "idle", steers = [], queue = [], mode, defaultMode = "act", onModeChange, permission, defaultPermission = "ask", onPermissionChange, context, took, onSend, onSteer, onQueue, onUnqueue, onStop, onResume, onRetry, onDismiss, placeholder, className }: RunControlsProps) {
  const [how, setHow] = useControllable(mode, defaultMode, onModeChange);
  const [allowed, setAllowed] = useControllable(permission, defaultPermission, onPermissionChange);
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const hint = useId();
  const running = status === "running";
  const words = useMemo(() => (status === "stopped" || status === "error" ? countWords(answer) : 0), [answer, status]);

  // Follows the text unless someone scrolled up to read
  useEffect(() => { const el = log.current; if (el && stuck.current) el.scrollTop = el.scrollHeight; }, [answer, steers.length, status]);
  useEffect(() => { const el = field.current; if (el) { el.style.height = "0"; el.style.height = `${Math.min(el.scrollHeight, 120)}px`; } }, [text]);

  const submit = (queued = false) => {
    const value = text.trim();
    if (!value) return;
    const run = !running ? onSend : queued ? onQueue : onSteer;
    if (!run) return;
    stuck.current = true;
    run(value);
    setText("");
    field.current?.focus();
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape" && running && !e.defaultPrevented) { e.stopPropagation(); onStop?.(); }
  };

  // The answer with every note at the end of the word it landed on
  const pieces: { text: string; note?: string }[] = [];
  let from = 0;
  for (const s of [...steers].filter((s) => Number.isFinite(s.at)).sort((a, b) => a.at - b.at)) {
    if (s.at > answer.length) continue;
    const at = Math.max(from, s.at);
    const to = at + (/^\S*/.exec(answer.slice(at))?.[0].length ?? 0);
    pieces.push({ text: answer.slice(from, to), note: s.text });
    from = to;
  }
  pieces.push({ text: answer.slice(from) });

  const clock = Number.isFinite(took) ? `${Math.floor(took! / 60)}:${String(Math.floor(took! % 60)).padStart(2, "0")}` : null;
  const label = { idle: "", running: "Writing", stopped: `Stopped at ${words} word${words === 1 ? "" : "s"}`, error: `Lost the connection at ${words} word${words === 1 ? "" : "s"}`, done: clock ? `Done in ${clock}` : "Done" }[status];
  const used = Number.isFinite(context) ? clamp(context!, 0, 1) : null;
  const current = PERMISSIONS[allowed] ?? PERMISSIONS.ask;

  return (
    <section className={cx("ax ax-card ax-run-controls", className)} aria-label={`Chat with ${agent.name}`} onKeyDown={keys}>
      <Styles id="run-controls" css={css} /><AgentStyles />
      <div ref={log} className="ax-run-controls__log" tabIndex={0} role="group" aria-label="Conversation" aria-busy={running} onScroll={(e) => { const el = e.currentTarget; stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24; }}>
        {prompt === undefined ? <div className="ax-run-controls__start"><PixelMark id={agent.id} color="blue" size={26} /><span className="ax-muted">Ask {agent.name} for something</span></div> : <Fragment key={prompt}>
          <p className="ax-run-controls__prompt ax-in" dir="auto">{prompt}</p>
          <div className="ax-run-controls__name"><PixelMark id={agent.id} color="blue" size={16} active={running} /><b className="ax-cut" title={agent.name}>{agent.name}</b></div>
          <div className="ax-run-controls__answer" dir="auto">
            {/* A note is a line of its own, so the text after it needs no line break */}
            {pieces.map((p, i) => <Fragment key={i}>{i ? p.text.trimStart() : p.text}{i === pieces.length - 1 && running && <span className="ax-run-controls__caret" aria-hidden="true" />}{p.note !== undefined && <span className="ax-run-controls__note" role="note" aria-label={`You steered: ${p.note}`}><Icon name="swap" size={12} /><span>{p.note}</span></span>}</Fragment>)}
          </div>
        </Fragment>}
      </div>
      {status !== "idle" && (
        <div className="ax-run-controls__bar" key={status}>
          <span className="ax-num" data-status={status}>{status === "error" ? <Icon name="alert" size={13} /> : status === "done" ? <Icon name="check" size={13} strokeWidth={2.4} /> : null}{running ? <span className="ax-shimmer">Writing</span> : label}</span>
          {(status === "stopped" || status === "error") && <>{onResume && <AxButton tone="secondary" onClick={onResume}>Resume</AxButton>}{onRetry && <AxButton onClick={onRetry}>Retry</AxButton>}{onDismiss && <AxButton onClick={onDismiss}>Dismiss</AxButton>}</>}
          {status === "done" && onRetry && <AxButton onClick={onRetry}><Icon name="refresh" size={13} /> Retry</AxButton>}
          {running && <span className="ax-muted ax-run-controls__esc"><kbd className="ax-kbd">Esc</kbd> stops it</span>}
        </div>
      )}
      {queue.length > 0 && <ul className="ax-run-controls__queue" aria-label="Queued messages">{queue.map((q, i) => (
        <li key={q.id} className="ax-in"><span className="ax-muted">{i ? "Then" : "Next"}</span><span className="ax-cut" title={q.text} dir="auto">{q.text}</span>{onUnqueue && <AxButton square aria-label={`Remove “${q.text}”`} onClick={() => onUnqueue(q.id)}><Icon name="close" size={12} /></AxButton>}</li>
      ))}</ul>}
      <form className="ax-run-controls__composer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <textarea ref={field} rows={1} value={text} aria-label={running ? `Steer ${agent.name}` : `Message ${agent.name}`} aria-describedby={hint} placeholder={placeholder ?? (running ? "Steer it, or queue what's next" : "Ask for something")}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(e.altKey); } }} />
        <span id={hint} className="ax-sr">{running ? "Enter steers now, Alt Enter queues, Shift Enter makes a new line, Escape stops" : "Enter sends, Shift Enter makes a new line"}</span>
        <div className="ax-run-controls__tools">
          <SegmentedControl aria-label="Mode" size="sm" variant="tray" value={how} onChange={setHow} options={[{ value: "chat", label: "Chat" }, { value: "act", label: "Act" }]} />
          {how === "act" && <DropdownMenu side="top" title="Permissions" width={230} items={(Object.keys(PERMISSIONS) as RunControlsPermission[]).map((p) => ({ label: PERMISSIONS[p].label, description: PERMISSIONS[p].description, icon: <Icon name={PERMISSIONS[p].icon} />, checked: p === allowed, danger: p === "full", onSelect: () => setAllowed(p) }))}
            trigger={({ triggerProps }) => <AxButton {...triggerProps} className="ax-run-controls__allow" data-full={allowed === "full" || undefined} aria-label={`Permissions: ${current.label}`}><Icon name={current.icon} size={14} /><span>{current.label}</span></AxButton>} />}
          {used !== null && <span className="ax-num ax-run-controls__context" data-high={used >= 0.8 || undefined} role="img" aria-label={`${Math.round(used * 100)}% of the context used`} title={`${Math.round(used * 100)}% of the context used`}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6.5" /><circle cx="8" cy="8" r="6.5" pathLength={1} strokeDasharray={`${used} 1`} transform="rotate(-90 8 8)" /></svg><span>{Math.round(used * 100)}%</span>
          </span>}
          <span className="ax-run-controls__send">
            {running && text.trim() && onQueue && <AxButton className="ax-in" title="Alt Enter" onClick={() => submit(true)}>Queue</AxButton>}
            {running && text.trim() && onSteer && <AxButton className="ax-in" tone="secondary" title="Enter" type="submit">Steer</AxButton>}
            {running ? <AxButton square tone="primary" aria-label="Stop" onClick={onStop}><Icon name="stop" size={16} fill="currentColor" /></AxButton> : <AxButton square tone="primary" type="submit" aria-label="Send" disabled={!text.trim()}><Icon name="up" size={15} /></AxButton>}
          </span>
        </div>
      </form>
      <Live>{[label, queue.length > 0 && `${queue.length} queued`].filter(Boolean).join(", ")}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-run-controls { width: 100%; container-type: inline-size; }
.ax-run-controls__log { height: var(--ax-run-controls-height, 236px); overflow: auto; padding: 16px 16px 8px; border-radius: var(--x-rl) var(--x-rl) 0 0; font-size: 14px; line-height: 23px; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-run-controls .ax-run-controls__log:focus-visible { outline-offset: -2px; }
.ax-run-controls__start { display: grid; place-content: center; justify-items: center; gap: 10px; height: 100%; }
.ax-run-controls__prompt { width: fit-content; max-width: 82%; margin-inline-start: auto; padding: 7px 13px; border-radius: 14px; background: var(--x-subtle); overflow-wrap: anywhere; white-space: pre-wrap; }
.ax-run-controls__name { display: flex; align-items: center; gap: 8px; margin: 14px 0 4px; font-size: 13px; } .ax-run-controls__name b { font-weight: 600; }
.ax-run-controls__answer { white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-run-controls__note { display: flex; align-items: center; gap: 6px; width: fit-content; max-width: 100%; margin: 7px 0; padding: 3px 10px; border-inline-start: 2px solid var(--x-blue); color: var(--x-muted); font-size: 13px; line-height: 19px; animation: ax-run-controls-drop .35s var(--x-ease); } .ax-run-controls__note svg { flex: none; color: var(--x-blue); }
.ax-run-controls__caret { display: inline-block; width: 2px; height: 15px; margin-inline-start: 2px; vertical-align: -2px; background: var(--x-blue); border-radius: 1px; animation: ax-run-controls-caret .8s ease-in-out infinite alternate; }
.ax-run-controls__bar { display: flex; align-items: center; gap: 4px; height: 38px; padding: 0 10px 0 16px; font-size: 12px; animation: ax-in .25s var(--x-ease); } .ax-run-controls__bar > :first-child { display: inline-flex; align-items: center; gap: 5px; margin-inline-end: auto; color: var(--x-muted); font-weight: 500; }
.ax-run-controls__bar [data-status="error"] { color: var(--x-danger); } .ax-run-controls__bar [data-status="done"] { color: var(--x-green); }
.ax-run-controls__queue { max-height: 132px; margin: 0 12px; padding: 3px 0; overflow: auto; border-radius: 10px 10px 0 0; background: var(--x-subtle); scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-run-controls__queue li { display: flex; align-items: center; gap: 9px; height: 31px; padding: 0 3px 0 12px; font-size: 12px; } .ax-run-controls__queue li .ax-cut { flex: 1; }
.ax-run-controls__composer { margin: 0 8px 8px; padding: 9px 8px 7px 12px; border-radius: 10px; box-shadow: 0 0 0 1px var(--x-border2); background: var(--x-surface); transition: box-shadow .15s; } .ax-run-controls__composer:focus-within { box-shadow: 0 0 0 1.5px var(--x-focus); }
.ax-run-controls textarea { display: block; width: 100%; min-height: 24px; max-height: 120px; resize: none; font-size: 14px; line-height: 22px; }
.ax-run-controls__tools { display: flex; align-items: center; gap: 6px; margin-top: 8px; margin-inline-start: -4px; }
.ax .ax-run-controls__allow[data-full] { color: var(--x-danger); }
.ax-run-controls__context { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--x-muted); } .ax-run-controls__context circle { fill: none; stroke: var(--x-border2); stroke-width: 2; } .ax-run-controls__context circle + circle { stroke: var(--x-muted); transition: stroke-dasharray .4s var(--x-ease); } .ax-run-controls__context[data-high] { color: var(--x-amber); } .ax-run-controls__context[data-high] circle + circle { stroke: var(--x-amber); }
.ax-run-controls__send { display: flex; gap: 4px; margin-inline-start: auto; }
@keyframes ax-run-controls-drop { from { opacity: 0; transform: translateY(-8px); } }
@keyframes ax-run-controls-caret { from { opacity: .25; } }
@media (pointer: coarse) { .ax-run-controls__esc { display: none; } }
@container (max-width: 420px) { .ax-run-controls__allow > span, .ax-run-controls__context > span { display: none; } .ax .ax-run-controls__allow { padding: 0 7px; } .ax-run-controls__send .ax-btn:not([data-square]) { padding: 0 7px; } }
`;
