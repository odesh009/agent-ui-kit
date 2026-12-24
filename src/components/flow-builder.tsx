"use client";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { AxButton, Icon, Live, Styles, cx, moveIndex, useControllable } from "../lib/core";
import { AgentStyles, PixelMark, formatDuration, useNow } from "../lib/agent";
import { DropdownMenu } from "./dropdown-menu";

export type FlowKind = "trigger" | "action" | "agent" | "branch" | "wait";
export type FlowIcon = "webhook" | "schedule" | "form" | "mail" | "message" | "slack" | "database" | "http" | "wait" | "branch" | "user" | "task" | "flash";
export type FlowPath = { id: string; label: string; steps: FlowStep[] };
export type FlowStep = {
  id: string;
  kind: FlowKind;
  title: string;
  detail?: string;
  /** The line that shimmers while it runs */
  note?: string;
  icon?: FlowIcon;
  /** The paths of a branch, each with its own steps */
  paths?: FlowPath[];
};
export type FlowTemplate = {
  kind: FlowKind;
  title: string;
  detail?: string;
  icon?: FlowIcon;
  /** Names the paths of a new If / else */
  paths?: string[];
};
export type FlowStatus = "idle" | "running" | "done" | "failed" | "skipped";
export type FlowBuilderProps = {
  name?: string;
  /** The first step is the trigger */
  steps?: FlowStep[];
  defaultSteps?: FlowStep[];
  /** Every add, move and remove */
  onStepsChange?: (steps: FlowStep[]) => void;
  /** What the + menu offers */
  templates?: FlowTemplate[];
  /** What Add a trigger offers while the flow is empty */
  triggers?: FlowTemplate[];
  /** The test run by step id; a path id set to skipped fades the whole path */
  status?: Record<string, FlowStatus>;
  selected?: string | null;
  defaultSelected?: string | null;
  onSelect?: (id: string | null) => void;
  /** Run test needs this and at least two steps */
  onRun?: () => void;
  onStop?: () => void;
  /** Height of the canvas in px */
  height?: number;
  className?: string;
};

const ICONS: Record<FlowIcon, string> = {
  webhook: "M9 8a3.500 3.500 0 116 2.500L18 16M12 8l-4 8M8 17h8M6 14a3 3 0 102 5M18 14a3 3 0 11-1 5.500", schedule: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2", form: "M5 4h14v16H5zM8 9h8M8 13h8M8 17h4",
  mail: "M3 6h18v12H3zM3 7l9 7 9-7", message: "M4 5h16v11H9l-5 4z", slack: "M9 4v16M15 4v16M4 9h16M4 15h16", database: "M5 6c0-4 14-4 14 0v12c0 4-14 4-14 0zM5 6c0 4 14 4 14 0M5 12c0 4 14 4 14 0",
  http: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14", wait: "M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9", branch: "M12 3v6M12 9c0 5-7 3-7 9M12 9c0 5 7 3 7 9M3 18h4M17 18h4", user: "M12 12a4 4 0 100-8 4 4 0 000 8zM5 20c.5-3.500 3.500-5 7-5s6.500 1.500 7 5", task: "M4 4h16v16H4zM8 12l3 3 5-6", flash: "M13 3L5 14h6l-1 7 8-11h-6z",
};
const FALLBACK: Record<FlowKind, FlowIcon> = { trigger: "flash", action: "task", agent: "user", branch: "branch", wait: "wait" };
const Glyph = ({ step, size = 16 }: { step: { kind: FlowKind; icon?: FlowIcon }; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[step.icon ?? FALLBACK[step.kind]] ?? ICONS.task} /></svg>;

const TEMPLATES: FlowTemplate[] = [
  { kind: "agent", title: "Ask an agent", detail: "Hands it a task" }, { kind: "action", title: "Send an email", detail: "Choose an account", icon: "mail" }, { kind: "action", title: "Post a message", detail: "Choose a channel", icon: "message" }, { kind: "action", title: "Call an API", detail: "Set the URL", icon: "http" },
  { kind: "wait", title: "Wait", detail: "1 hour" }, { kind: "branch", title: "If / else", detail: "Set a condition", paths: ["Yes", "No"] },
];
const TRIGGERS: FlowTemplate[] = [{ kind: "trigger", title: "Webhook", detail: "Set the event", icon: "webhook" }, { kind: "trigger", title: "Schedule", detail: "Every day at 9:00", icon: "schedule" }, { kind: "trigger", title: "Form sent", detail: "Choose a form", icon: "form" }];
const WORD: Partial<Record<FlowStatus, string>> = { running: "Running", done: "Passed", failed: "Failed", skipped: "Skipped" };

/* The flow is a tree: these return a changed copy and leave the given one alone */
const flat = (steps: FlowStep[]): FlowStep[] => steps.flatMap((s) => [s, ...(s.paths ?? []).flatMap((p) => flat(p.steps))]);
/** Applies `change` to the list of steps that belongs to a path – null is the main line */
const inPath = (steps: FlowStep[], path: string | null, change: (list: FlowStep[]) => FlowStep[]): FlowStep[] =>
  path === null ? change(steps) : steps.map((s) => (s.paths ? { ...s, paths: s.paths.map((p) => (p.id === path ? { ...p, steps: change(p.steps) } : { ...p, steps: inPath(p.steps, path, change) })) } : s));
/** The path and place of a step */
function find(steps: FlowStep[], id: string, path: string | null = null): { path: string | null; index: number; list: FlowStep[] } | null {
  const index = steps.findIndex((s) => s.id === id);
  if (index >= 0) return { path, index, list: steps };
  for (const s of steps) for (const p of s.paths ?? []) { const hit = find(p.steps, id, p.id); if (hit) return hit; }
  return null;
}

export function FlowBuilder({ name = "Untitled workflow", steps: controlled, defaultSteps = [], onStepsChange, templates = TEMPLATES, triggers = TRIGGERS, status = {}, selected: picked, defaultSelected = null, onSelect, onRun, onStop, height = 420, className }: FlowBuilderProps) {
  const [steps, setSteps] = useControllable(controlled, defaultSteps, onStepsChange);
  const [selected, select] = useControllable<string | null>(picked, defaultSelected, onSelect);
  const [past, setPast] = useState<FlowStep[][]>([]);
  const [said, setSaid] = useState("");
  const [at, setAt] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const all = flat(steps), running = Object.values(status).includes("running");

  // Times are measured from the status that comes in
  const [times, setTimes] = useState<Record<string, { from: number; to?: number }>>({});
  const now = useNow(running, 100);
  const key = JSON.stringify(status);
  useEffect(() => {
    setTimes((old) => {
      const next: typeof old = {};
      for (const [id, s] of Object.entries(status)) {
        if (s === "running") next[id] = old[id] && old[id].to === undefined ? old[id] : { from: Date.now() };
        else if ((s === "done" || s === "failed") && old[id]) next[id] = old[id].to === undefined ? { ...old[id], to: Date.now() } : old[id];
      }
      return next;
    });
    const active = all.find((s) => status[s.id] === "running"), failed = all.find((s) => status[s.id] === "failed");
    setSaid(failed ? `${failed.title} failed` : active ? `${active.title} is running` : all.length > 0 && Object.values(status).includes("done") ? "Test run passed" : "");
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opens centred on the flow
  const empty = !steps.length;
  useEffect(() => { const el = canvas.current; if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; }, [empty]);

  const focus = (id?: string) => requestAnimationFrame(() => (id ? root.current?.querySelector<HTMLElement>(`[data-step="${CSS.escape(id)}"]`) : root.current?.querySelector<HTMLElement>(".ax-flow-builder__start button"))?.focus());
  const change = (next: FlowStep[], words: string) => { setPast((old) => [...old.slice(-49), steps]); setSteps(next); setSaid(words); };
  const undo = () => { const last = past.at(-1); if (!last) return; setPast(past.slice(0, -1)); setSteps(last); setSaid("Undone"); };
  const add = (t: FlowTemplate, path: string | null, index: number) => {
    const taken = new Set(all.flatMap((s) => [s.id, ...(s.paths ?? []).map((p) => p.id)]));
    let n = all.length + 1;
    while (taken.has(`step-${n}`)) n++;
    const id = `step-${n}`;
    const step: FlowStep = { id, kind: t.kind, title: t.title, detail: t.detail, icon: t.icon, ...(t.kind === "branch" ? { paths: (t.paths?.length ? t.paths : ["Yes", "No"]).map((label, i) => ({ id: `${id}-${i + 1}`, label, steps: [] })) } : {}) };
    change(inPath(steps, path, (list) => list.toSpliced(index, 0, step)), `${t.title} added`);
    select(id); focus(id);
  };
  const remove = (id: string) => {
    const spot = find(steps, id);
    if (!spot) return;
    const step = spot.list[spot.index], before = all[all.findIndex((s) => s.id === id) - 1];
    const next = inPath(steps, spot.path, (list) => list.toSpliced(spot.index, 1, ...(step.paths?.[0]?.steps ?? [])));
    change(next, `${step.title} removed`);
    if (selected === id) select(null);
    focus(before?.id ?? next[0]?.id);
  };
  const move = (id: string, by: number) => {
    const spot = find(steps, id), first = spot?.path === null ? 1 : 0;
    if (!spot || spot.index < first || spot.index + by < first || spot.index + by >= spot.list.length) return;
    change(inPath(steps, spot.path, (list) => { const copy = [...list], [step] = copy.splice(spot.index, 1); copy.splice(spot.index + by, 0, step); return copy; }), `${spot.list[spot.index].title} moved ${by < 0 ? "up" : "down"}`);
    focus(id);
  };
  const keys = (event: KeyboardEvent) => {
    if ((event.target as Element).closest("[role^=menu]")) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && !event.shiftKey) { event.preventDefault(); return undo(); }
    if (event.key === "Escape" && selected !== null) { event.stopPropagation(); return select(null); }
    const id = (event.target as HTMLElement).dataset.step;
    if (!id || event.metaKey || event.ctrlKey) return;
    if (event.altKey) { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); move(id, event.key === "ArrowUp" ? -1 : 1); } return; }
    if (event.key === "Backspace" || event.key === "Delete") { event.preventDefault(); return remove(id); }
    if (/Left|Right/.test(event.key)) return;
    const next = moveIndex(event.key, all.findIndex((s) => s.id === id), all.length);
    if (next !== null) { event.preventDefault(); focus(all[next].id); }
  };
  const pan = (event: PointerEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    if (event.button || event.pointerType !== "mouse" || (event.target as Element).closest("button, [role^=menu]")) return;
    const x = event.clientX + el.scrollLeft, y = event.clientY + el.scrollTop;
    el.setPointerCapture(event.pointerId);
    el.dataset.panning = "";
    const drag = (e: globalThis.PointerEvent) => { el.scrollLeft = x - e.clientX; el.scrollTop = y - e.clientY; };
    const end = () => { delete el.dataset.panning; el.removeEventListener("pointermove", drag); };
    el.addEventListener("pointermove", drag);
    el.addEventListener("pointerup", end, { once: true }); el.addEventListener("pointercancel", end, { once: true });
  };

  const menu = (list: FlowTemplate[]) => (path: string | null, index: number) => list.map((t) => ({ label: t.title, description: t.detail, icon: t.kind === "agent" ? <PixelMark id={t.title} size={16} /> : <Glyph step={t} />, onSelect: () => add(t, path, index) }));
  const plus = (path: string | null, index: number, label: string, to?: string) => {
    const s = to ? status[to] : undefined;
    return (
      <div className="ax-flow-builder__link" data-live={s === "running" || undefined} data-done={s === "done" || undefined}>
        <DropdownMenu align="start" width={230} aria-label={label} items={menu(templates)(path, index)} trigger={({ triggerProps }) => <button type="button" {...triggerProps} className="ax-flow-builder__plus" aria-label={label}><Icon name="plus" size={12} strokeWidth={2.2} /></button>} />
      </div>
    );
  };
  let nth = 0;
  const draw = (list: FlowStep[], path: string | null, label?: string, faded = false) => (
    <>
      {list.map((step, i) => {
        const s = faded ? "skipped" : status[step.id] ?? "idle", time = times[step.id], took = time ? Math.max(0, (time.to ?? now) - time.from) : undefined;
        return (
          <Fragment key={step.id}>
            {(i > 0 || path !== null) && plus(path, i, i ? `Add a step after ${list[i - 1].title}` : `Add a step at the start of ${label}`, step.id)}
            <button type="button" data-step={step.id} className="ax-flow-builder__step" data-status={s} aria-pressed={selected === step.id} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Backspace" tabIndex={0} style={{ "--i": Math.min(nth++, 12) } as CSSProperties} onFocus={() => setAt(step.id)} onBlur={() => setAt(null)} onClick={() => select(selected === step.id ? null : step.id)}>
              <span className="ax-flow-builder__tile">{step.kind === "agent" ? <PixelMark id={step.id} size={18} active={s === "running"} /> : <Glyph step={step} />}</span>
              <span className="ax-flow-builder__words"><b className="ax-cut" title={step.title}>{step.title}</b>{WORD[s] && <span key={s} className="ax-flow-builder__tag">{WORD[s]}{took !== undefined && <span className="ax-num"> {formatDuration(took)}</span>}</span>}<span className={cx("ax-cut", s === "running" && "ax-shimmer")} title={step.note ?? step.detail}>{(s === "running" ? step.note : undefined) ?? step.detail ?? step.note}</span></span>
              {s === "running" && <i className="ax-flow-builder__sweep" aria-hidden="true" />}
            </button>
            {!!step.paths?.length && (
              <div className="ax-flow-builder__fork">
                {step.paths.map((p) => { const off = faded || status[p.id] === "skipped" || s === "skipped"; return (
                  <div key={p.id} className="ax-flow-builder__path" role="group" aria-label={p.label} data-off={off || undefined}>
                    <i className="ax-flow-builder__drop" /><span className="ax-flow-builder__label ax-cut" title={p.label}>{p.label}</span>
                    {p.steps.length ? <>{draw(p.steps, p.id, p.label, off)}<span className="ax-flow-builder__tail" /></> : <>{plus(p.id, 0, `Add a step at the start of ${p.label}`)}<span className="ax-flow-builder__tail" /></>}
                  </div>
                ); })}
              </div>
            )}
          </Fragment>
        );
      })}
      {list.length > 0 && plus(path, list.length, `Add a step after ${list.at(-1)!.title}`)}
    </>
  );

  return (
    <section ref={root} className={cx("ax ax-card ax-flow-builder", className)} aria-label={name} onKeyDown={keys}>
      <Styles id="flow-builder" css={css} /><AgentStyles />
      <Live>{said}</Live>
      <header className="ax-flow-builder__bar">
        <h3 className="ax-cut" title={name}>{name}</h3><span className="ax-num ax-muted">{all.length} step{all.length === 1 ? "" : "s"}</span>
        <span className="ax-flow-builder__hint" aria-hidden="true">{at && <><kbd className="ax-kbd">⌥↑↓</kbd> move <kbd className="ax-kbd">⌫</kbd> remove</>}</span>
        {past.length > 0 && <AxButton aria-keyshortcuts="Meta+Z Control+Z" onClick={undo}>Undo</AxButton>}
        {running && onStop ? <AxButton tone="secondary" onClick={onStop}><Icon name="stop" size={14} />Stop</AxButton> : onRun && <AxButton tone="secondary" disabled={all.length < 2 || running} onClick={onRun}>Run test</AxButton>}
      </header>
      <div ref={canvas} className="ax-flow-builder__canvas" style={{ height }} onPointerDown={pan} onClick={(e) => { if (!(e.target as Element).closest("button, [role^=menu]") && selected !== null) select(null); }}>
        <div className="ax-flow-builder__flow">
          {empty ? (
            <div className="ax-flow-builder__start"><p>Every workflow starts with a trigger.</p><DropdownMenu width={230} items={menu(triggers)(null, 0)} trigger={({ triggerProps }) => <AxButton tone="secondary" {...triggerProps}><Icon name="plus" size={14} />Add a trigger</AxButton>} /></div>
          ) : draw(steps, null)}
        </div>
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-flow-builder { --w: 236px; --line: var(--x-border2); width: 100%; container-type: inline-size; overflow: hidden; background: none; }
.ax-flow-builder__bar { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 8px 8px 14px; border-bottom: 1px solid var(--x-border); font-size: 12px; }
.ax-flow-builder__bar h3 { font-size: 13px; font-weight: 600; } .ax-flow-builder__bar > .ax-num { flex: none; }
.ax-flow-builder__hint { margin-inline-start: auto; color: var(--x-muted); white-space: nowrap; } .ax-flow-builder__hint kbd { font-family: inherit; margin-inline-start: 6px; }
.ax-flow-builder__canvas { overflow: auto; cursor: grab; scrollbar-width: none; overscroll-behavior: contain; mask-image: linear-gradient(transparent, #000 14px calc(100% - 24px), transparent), linear-gradient(90deg, transparent, #000 14px calc(100% - 14px), transparent); mask-composite: intersect; }
.ax-flow-builder__canvas[data-panning] { cursor: grabbing; user-select: none; }
.ax-flow-builder__flow, .ax-flow-builder__path { display: flex; flex-direction: column; align-items: center; } .ax-flow-builder__flow { min-width: 100%; width: max-content; padding: 24px 24px 60px; cursor: inherit; }
.ax-flow-builder__start { display: grid; justify-items: center; gap: 12px; margin-top: 90px; color: var(--x-muted); }
.ax-flow-builder__step { position: relative; display: flex; align-items: center; gap: 10px; width: var(--w); height: 54px; padding: 0 10px; flex: none; border-radius: 10px; background: var(--x-surface); box-shadow: var(--x-shadow); overflow: hidden; transition: box-shadow .2s, opacity .3s; animation: ax-in .4s calc(var(--i) * 50ms) var(--x-ease) backwards; }
.ax-flow-builder__step:hover { box-shadow: 0 0 0 1px var(--x-border2); } .ax-flow-builder__step[aria-pressed="true"] { box-shadow: 0 0 0 1.5px var(--x-blue); }
.ax-flow-builder__tile { display: grid; place-items: center; width: 30px; height: 30px; flex: none; border-radius: 8px; background: var(--x-subtle); color: var(--x-muted); }
.ax-flow-builder__words { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 6px; flex: 1; min-width: 0; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-flow-builder__words b { font-size: 13px; line-height: 18px; font-weight: 500; color: var(--x-ink); }
.ax-flow-builder__words > .ax-cut:last-child { grid-column: 1 / -1; }
.ax-flow-builder__tag { font-size: 11px; line-height: 18px; white-space: nowrap; color: var(--x-muted); animation: ax-pop .25s var(--x-ease); }
.ax-flow-builder__step[data-status="done"] .ax-flow-builder__tag { color: var(--x-green); } .ax-flow-builder__step[data-status="failed"] .ax-flow-builder__tag { color: var(--x-red); } .ax-flow-builder__step[data-status="running"] .ax-flow-builder__tag { color: var(--x-blue); }
.ax-flow-builder__step[data-status="failed"] { box-shadow: 0 0 0 1px var(--x-red); }
.ax-flow-builder__step[data-status="running"] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-blue) 45%, transparent); } .ax-flow-builder__step[data-status="running"]::before { content: ""; position: absolute; inset: 0; background: radial-gradient(80% 120% at 50% 0, color-mix(in srgb, var(--x-blue) 16%, transparent), transparent); animation: ax-flow-builder-floor .5s var(--x-ease); } @keyframes ax-flow-builder-floor { from { opacity: 0; transform: translateY(-100%); } }
.ax-flow-builder__step[data-status="skipped"] > * { opacity: .5; } .ax-flow-builder__step[data-status="skipped"] b { text-decoration: line-through; }
.ax-flow-builder__sweep { position: absolute; left: 0; bottom: 0; width: 40%; height: 2px; background: linear-gradient(90deg, transparent, var(--x-blue), transparent); animation: ax-flow-builder-sweep 1.3s linear infinite; } @keyframes ax-flow-builder-sweep { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
.ax-flow-builder__link { position: relative; display: grid; place-items: center; height: 40px; width: 30px; flex: none; }
.ax-flow-builder__link::before { content: ""; position: absolute; inset-block: 0; left: calc(50% - .5px); width: 1px; background: var(--line); transform-origin: 0 0; animation: ax-flow-builder-grow .4s var(--x-ease); } @keyframes ax-flow-builder-grow { from { transform: scaleY(0); } }
.ax-flow-builder__link[data-done]::before { background: var(--x-green); } .ax-flow-builder__link[data-live]::before { background: color-mix(in srgb, var(--x-blue) 50%, var(--line)); }
.ax-flow-builder__link[data-live]::after { content: ""; position: absolute; left: calc(50% - 2px); top: 0; width: 4px; height: 12px; border-radius: 2px; background: var(--x-blue); opacity: 0; animation: ax-flow-builder-fall .6s ease-in; } @keyframes ax-flow-builder-fall { from { top: 0; opacity: 1; } to { top: calc(100% - 12px); opacity: 1; } }
.ax-flow-builder__plus { position: relative; z-index: 1; display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); color: var(--x-muted); transition: transform .15s var(--x-ease), background-color .15s, color .15s; animation: ax-pop .3s .3s var(--x-ease) backwards; }
.ax-flow-builder__plus::after { content: ""; position: absolute; inset: -7px; } .ax-flow-builder__plus:is(:hover, [aria-expanded="true"]) { background: var(--x-primary); color: var(--x-on-primary); transform: scale(1.15); }
.ax-flow-builder__fork { display: flex; align-items: stretch; margin-top: 16px; position: relative; } .ax-flow-builder__fork::before { content: ""; position: absolute; top: -16px; height: 16px; left: calc(50% - .5px); width: 1px; background: var(--line); }
.ax-flow-builder__path { position: relative; padding: 16px 12px 16px; min-width: calc(var(--w) + 24px); transition: opacity .3s; }
.ax-flow-builder__path::before, .ax-flow-builder__path::after { content: ""; position: absolute; inset-inline: 0; height: 1px; background: var(--line); } .ax-flow-builder__path::before { top: 0; } .ax-flow-builder__path::after { bottom: 0; }
.ax-flow-builder__path:first-child::before, .ax-flow-builder__path:first-child::after { inset-inline-start: 50%; } .ax-flow-builder__path:last-child::before, .ax-flow-builder__path:last-child::after { inset-inline-end: 50%; }
.ax-flow-builder__path > .ax-flow-builder__drop { position: absolute; top: 0; left: calc(50% - .5px); width: 1px; height: 16px; background: var(--line); }
.ax-flow-builder__label { position: relative; max-width: var(--w); padding: 1px 8px; border-radius: 99px; font-size: 12px; background: var(--x-subtle); color: var(--x-muted); }
.ax-flow-builder__path > .ax-flow-builder__label + .ax-flow-builder__link { height: 34px; }
.ax-flow-builder__tail { flex: 1; width: 1px; margin-bottom: -16px; background: var(--line); }
.ax-flow-builder__path[data-off] > :not(.ax-flow-builder__step, .ax-flow-builder__fork) { opacity: .45; } .ax-flow-builder__path[data-off] > .ax-flow-builder__label { text-decoration: line-through; }
@container (max-width: 479.9px) { .ax-flow-builder__step, .ax-flow-builder__path, .ax-flow-builder__label { --w: 142px; } .ax-flow-builder__step { gap: 8px; padding: 0 8px; } .ax-flow-builder__tag .ax-num { display: none; } .ax-flow-builder__path { padding-inline: 5px; min-width: calc(var(--w) + 10px); } .ax-flow-builder__hint { visibility: hidden; } .ax-flow-builder__flow { padding-inline: 8px; } }
@media (pointer: coarse) { .ax-flow-builder__hint { visibility: hidden; } .ax-flow-builder__plus { width: 24px; height: 24px; } .ax-flow-builder__plus::after { inset: -10px; } }
`;
