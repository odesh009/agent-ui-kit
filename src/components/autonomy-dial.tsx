"use client";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Live, Styles, cx, useControllable, useReducedMotion } from "../lib/core";

export type AutonomyLevel = 0 | 1 | 2;
export type AgentAction = { id: string; label: string; detail?: string; risk: "safe" | "risky" | "destructive"; icon?: ReactNode };
export type AutonomyDialProps = {
  /** What the agent can do */
  actions: AgentAction[];
  /** 0 always ask, 1 if risky, 2 full auto */
  level?: AutonomyLevel;
  defaultLevel?: AutonomyLevel;
  onLevelChange?: (level: AutonomyLevel) => void;
  /** Ids of actions that always ask, whatever the level */
  pinned?: string[];
  defaultPinned?: string[];
  onPinnedChange?: (pinned: string[]) => void;
  title?: string;
  subtitle?: string;
  /** Extra class on the root */
  className?: string;
};

const LEVELS = [["Always ask", "Asks you before every action"], ["If risky", "Safe actions run on their own, the rest asks you first"], ["Full auto", "Everything runs on its own, except what you locked"]] as const;
const NONE: string[] = [];

/** The rule behind the dial. Use the same one when the agent runs */
export const asksFirst = (action: Pick<AgentAction, "id" | "risk">, level: AutonomyLevel, pinned: readonly string[] = []) => pinned.includes(action.id) || level === 0 || (level === 1 && action.risk !== "safe");

export function AutonomyDial({ actions: given, level: levelProp, defaultLevel = 1, onLevelChange, pinned: pinnedProp, defaultPinned = NONE, onPinnedChange, title = "Agent permissions", subtitle = "What it may do without asking you", className }: AutonomyDialProps) {
  const [level, setLevel] = useControllable<AutonomyLevel>(levelProp, defaultLevel, onLevelChange);
  const [pinned, setPinned] = useControllable<string[]>(pinnedProp, defaultPinned, onPinnedChange);
  const [say, setSay] = useState(false);
  const id = useId();
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const actions = given.filter((a, i) => given.findIndex((o) => o.id === a.id) === i);
  const asks = actions.filter((a) => asksFirst(a, level, pinned)), runs = actions.filter((a) => !asks.includes(a));

  // Rows glide to their new place, one a beat after the other; the card's height follows
  const before = useRef<{ height: number; spots: Map<string, number>; focus?: string } | null>(null);
  const remember = () => {
    const box = root.current!.getBoundingClientRect();
    before.current = { height: box.height, spots: new Map([...root.current!.querySelectorAll<HTMLElement>("[data-id]")].map((el) => [el.dataset.id!, el.getBoundingClientRect().top - box.top])), focus: document.activeElement?.closest<HTMLElement>("[data-id]")?.dataset.id };
    setSay(true);
  };
  const place = asks.map((a) => a.id).join("\n");
  useLayoutEffect(() => {
    const old = before.current, el = root.current!;
    before.current = null;
    if (!old) return;
    if (old.focus) el.querySelector<HTMLElement>(`[data-id="${CSS.escape(old.focus)}"] button`)?.focus({ preventScroll: true });
    if (reduced) return;
    const easing = "cubic-bezier(.22,1,.36,1)", top = el.getBoundingClientRect().top;
    el.animate([{ height: `${old.height}px`, overflow: "clip" }, { height: `${inner.current!.offsetHeight}px`, overflow: "clip" }], { duration: 420, easing });
    let beat = 0;
    el.querySelectorAll<HTMLElement>("[data-id]").forEach((row) => {
      const from = old.spots.get(row.dataset.id!), dy = from === undefined ? 0 : from - (row.getBoundingClientRect().top - top);
      if (Math.abs(dy) > 1) row.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 420, delay: beat++ * 28, easing, fill: "backwards" });
    });
  }, [place, reduced]);

  const pin = (a: AgentAction) => { remember(); setPinned(pinned.includes(a.id) ? pinned.filter((x) => x !== a.id) : [...pinned, a.id]); };
  const row = (a: AgentAction) => {
    const on = pinned.includes(a.id);
    return (
      <li key={a.id} data-id={a.id}>
        {a.icon && <span className="ax-autonomy-dial__icon" aria-hidden="true">{a.icon}</span>}
        <div><span className="ax-autonomy-dial__name"><span className="ax-cut" title={a.label}>{a.label}</span>{a.risk !== "safe" && <em data-risk={a.risk}><svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path d="M12 4l9 16H3zM12 10v4M12 17v.01" /></svg>{a.risk === "risky" ? "Risky" : "Destructive"}</em>}</span>
          {a.detail && <small className="ax-cut ax-muted">{a.detail}</small>}</div>
        <button type="button" aria-pressed={on} aria-label={`Always ask before: ${a.label}`} title={on ? "Always asks. Unlock" : "Always ask"} onClick={() => pin(a)}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d={on ? "M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 017 0V11" : "M6 11h12v9H6zM8.500 11V7a3.500 3.500 0 016.800-1.200"} /></svg>
        </button>
      </li>
    );
  };
  const group = (key: string, name: string, list: AgentAction[], empty: string) => (
    <section aria-labelledby={`${id}-${key}`}>
      <h3 id={`${id}-${key}`}>{name}<span className="ax-num ax-muted" key={list.length}>{list.length}</span></h3>
      {list.length ? <ul>{list.map(row)}</ul> : <p className="ax-muted">{empty}</p>}
    </section>
  );

  return (
    <div ref={root} className={cx("ax ax-card ax-autonomy-dial", className)}>
      <Styles id="autonomy-dial" css={css} />
      <div ref={inner} className="ax-autonomy-dial__inner">
        <div className="ax-autonomy-dial__head"><b className="ax-cut">{title}</b><span className="ax-muted ax-cut">{subtitle}</span></div>
        <div className="ax-autonomy-dial__dial" role="radiogroup" aria-label="Autonomy" aria-describedby={`${id}-level`} style={{ "--at": level } as CSSProperties}>
          {LEVELS.map(([name], i) => <label key={name} data-on={level === i || undefined}><input type="radio" name={id} checked={level === i} onChange={() => { remember(); setLevel(i as AutonomyLevel); }} />{name}</label>)}
        </div>
        <p id={`${id}-level`} className="ax-autonomy-dial__level ax-muted">{LEVELS[level]?.[1]}</p>
        {group("run", "Runs on its own", runs, "Nothing runs without you")}
        {group("ask", "Asks you first", asks, "Nothing asks you first")}
      </div>
      <Live>{say ? `${LEVELS[level]?.[0]}: ${runs.length} run${runs.length === 1 ? "s" : ""} on ${runs.length === 1 ? "its" : "their"} own, ${asks.length} ask${asks.length === 1 ? "s" : ""} you first` : ""}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-autonomy-dial { width: 100%; max-width: 400px; container-type: inline-size; }
.ax-autonomy-dial__inner { padding: 14px; }
.ax-autonomy-dial__head { display: grid; }
.ax-autonomy-dial__head b { font-weight: 600; }
.ax-autonomy-dial__head span { font-size: 12px; line-height: 17px; }
.ax-autonomy-dial__dial { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); margin-top: 12px; padding: 3px; border-radius: 9px; background: var(--x-subtle); }
.ax-autonomy-dial__dial::before { content: ""; position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 3); border-radius: 7px; background: var(--x-surface); box-shadow: var(--x-shadow); transform: translateX(calc(var(--at) * 100%)); transition: transform .32s var(--x-ease); }
.ax-autonomy-dial__dial:dir(rtl)::before { left: auto; right: 3px; transform: translateX(calc(var(--at) * -100%)); }
.dark .ax-autonomy-dial__dial::before, [data-theme="dark"] .ax-autonomy-dial__dial::before { background: color-mix(in srgb, var(--x-ink) 14%, var(--x-surface)); }
.ax-autonomy-dial__dial label { position: relative; display: grid; place-items: center; height: 28px; border-radius: 7px; font-size: 12px; font-weight: 500; color: var(--x-muted); cursor: pointer; transition: color .2s; white-space: nowrap; }
.ax-autonomy-dial__dial label:is([data-on], :hover) { color: var(--x-ink); }
.ax-autonomy-dial__dial label:has(:focus-visible) { outline: 2px solid var(--x-focus); }
.ax-autonomy-dial__dial input { position: absolute; inset: 0; opacity: 0; appearance: none; cursor: pointer; }
.ax-autonomy-dial__level { margin-top: 8px; font-size: 12px; line-height: 17px; }
.ax-autonomy-dial section { margin-top: 14px; }
.ax-autonomy-dial h3 { display: flex; gap: 6px; padding-bottom: 4px; font-size: 12px; font-weight: 500; }
.ax-autonomy-dial h3 span { animation: ax-in .3s var(--x-ease); }
.ax-autonomy-dial section > p { font-size: 12px; line-height: 34px; border-top: 1px solid var(--x-border); }
.ax-autonomy-dial li { display: flex; align-items: center; gap: 9px; min-height: 38px; padding: 4px 0; border-top: 1px solid var(--x-border); background: var(--x-surface); }
.ax-autonomy-dial__icon { display: grid; place-items: center; width: 16px; flex: none; color: var(--x-muted); }
.ax-autonomy-dial li > div { flex: 1; min-width: 0; display: grid; }
.ax-autonomy-dial__name { display: flex; align-items: center; gap: 7px; min-width: 0; }
.ax-autonomy-dial small { font-size: 12px; line-height: 16px; }
.ax-autonomy-dial em { --tone: var(--x-amber); display: inline-flex; align-items: center; gap: 3px; flex: none; height: 17px; padding: 0 5px; border-radius: 4px; font-style: normal; font-weight: 500; font-size: 11px; line-height: 17px; color: color-mix(in srgb, var(--tone) 74%, var(--x-ink)); background: color-mix(in srgb, var(--tone) 13%, transparent); }
.ax-autonomy-dial em[data-risk="destructive"] { --tone: var(--x-red); }
.ax-autonomy-dial li svg path { fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.ax-autonomy-dial li button { display: grid; place-items: center; width: 26px; height: 26px; flex: none; margin-inline-end: -4px; border-radius: 6px; color: var(--x-faint); opacity: 0; transition: opacity .15s, background-color .15s; }
.ax-autonomy-dial li:is(:hover, :focus-within) button, .ax-autonomy-dial li button[aria-pressed="true"] { opacity: 1; }
.ax-autonomy-dial li button:hover { background: var(--x-subtle); color: var(--x-ink); }
.ax-autonomy-dial li button[aria-pressed="true"] { color: var(--x-ink); }
@container (max-width: 340px) { .ax-autonomy-dial small { display: none; } .ax-autonomy-dial__dial label { font-size: 11.5px; } }
@media (hover: none) { .ax-autonomy-dial li button { opacity: 1; } }
@media (pointer: coarse) { .ax-autonomy-dial li { min-height: 46px; } .ax-autonomy-dial li button { width: 36px; height: 36px; } .ax-autonomy-dial__dial label { height: 36px; } }
`;
