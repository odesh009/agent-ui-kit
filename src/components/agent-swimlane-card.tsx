"use client";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { AxButton, Styles, cx, useControllable, useReducedMotion, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, clamp, toneColor } from "../lib/agent";
import { DropdownMenu } from "./dropdown-menu";
import { Tooltip } from "./tooltip";

export type LaneAgent = { id: string; name: string; color?: string };
export type LaneStep = {
  id: string;
  /** Id of the agent that does it */
  agent: string;
  label: string;
  /** Seconds into the run */
  start: number;
  /** Without an end it grows with the clock */
  end?: number;
  icon?: ReactNode;
  /** The step, or steps, that hand over to this one */
  from?: string | string[];
};
export type AgentSwimlaneCardProps = {
  title: string;
  /** The task's glyph, a hexagon by default */
  icon?: ReactNode;
  /** The glyph's color */
  color?: string;
  /** One lane each, the orchestrator first */
  agents: LaneAgent[];
  steps: LaneStep[];
  /** Seconds into the run */
  time?: number;
  /** Counts on from `time` by itself */
  running?: boolean;
  /** 0–1; by default the share of the planned work behind now */
  progress?: number;
  /** Seconds the lanes show at full width */
  span?: number;
  priority?: "urgent" | "high" | "medium" | "low";
  menu?: { id: string; label: string; danger?: boolean; onSelect?: () => void }[];
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Extra class on the root */
  className?: string;
};

const LANE = 34, BAR = 22, EASE = "cubic-bezier(.22,1,.36,1)";
const PALETTE = ["purple", "blue", "teal", "orange", "pink", "green"];
const PRIORITY = { urgent: ["Urgent", "red", 4], high: ["High", "orange", 3], medium: ["Medium", "amber", 2], low: ["Low", "gray", 1] } as const;
const num = (n: unknown, or = 0) => (typeof n === "number" && Number.isFinite(n) ? n : or);
const clock = (s: number) => { const t = Math.floor(Math.max(0, s)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60; return h ? `${h} h ${m} min` : m ? `${m} min ${t % 60} s` : `${t} s`; };

export function AgentSwimlaneCard({ title, icon, color = "blue", agents: given, steps: all, time = 0, running = false, progress, span = 18, priority = "medium", menu, open: openProp, defaultOpen = false, onOpenChange, className }: AgentSwimlaneCardProps) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const body = useId();
  const now = useClock(num(time), running, open && !reduced);
  const width = useWidth(view, 310);

  const agents = useMemo(() => given.filter((a, i) => given.findIndex((o) => o.id === a.id) === i).map((a, i) => ({ ...a, tint: toneColor(a.color ?? PALETTE[i % PALETTE.length]) })), [given]);
  const lane = (id: string) => agents.findIndex((a) => a.id === id);
  const steps = useMemo(() => all.filter((s, i) => all.findIndex((o) => o.id === s.id) === i && given.some((a) => a.id === s.agent) && Number.isFinite(s.start)), [all, given]);
  const ends = (s: LaneStep) => (Number.isFinite(s.end) ? Math.max(s.start, s.end!) : Math.max(now, s.start + num(span, 18) / 12));
  const total = steps.reduce((max, s) => Math.max(max, ends(s)), 0);
  const work = steps.reduce((sum, s) => sum + ends(s) - s.start, 0);
  const behind = steps.reduce((sum, s) => sum + clamp(now - s.start, 0, ends(s) - s.start), 0);
  const share = clamp(num(progress, work ? behind / work : 0), 0, 1), percent = Math.round(share * 100);
  const state = (s: LaneStep) => (now < s.start ? "next" : Number.isFinite(s.end) && now >= s.end! ? "done" : "now");
  const active = steps.filter((s) => state(s) === "now");
  const handoffs = steps.flatMap((s) => [s.from ?? []].flat().flatMap((id) => { const f = steps.find((o) => o.id === id); return f && f !== s ? [{ key: `${id}-${s.id}`, f, s }] : []; }));

  // Always the same scale: a narrow card shows less time. Now comes to rest at 45%, then the lanes slide
  const pps = 316 / Math.max(1, num(span, 18));
  const shift = clamp(now * pps - width * 0.45, 0, Math.max(0, total * pps + 12 - width));

  const flip = useMorph(root, inner, open, reduced);
  const toggle = (next: boolean) => { flip(); setOpen(next); };
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open || e.defaultPrevented) return;
    e.stopPropagation();
    root.current?.querySelector<HTMLElement>("[data-toggle]")?.focus();
    toggle(false);
  };
  // A run that starts over fades in anew
  const last = useRef(now), [take, setTake] = useState(0);
  useEffect(() => { if (now < last.current - 1) setTake((n) => n + 1); last.current = now; }, [now]);

  const [word, tone, level] = PRIORITY[priority] ?? PRIORITY.medium;
  const signal = <svg data-flip="signal" className="ax-agent-swimlane-card__signal" viewBox="0 0 16 12" width="16" height="12" aria-hidden="true" style={{ color: toneColor(tone) }}>{[0, 1, 2, 3].map((i) => <rect key={i} x={i * 4} y={8 - i * 2.600} width="2.600" height={4 + i * 2.600} rx="1" fill="currentColor" opacity={i < level ? 1 : 0.22} />)}</svg>;
  const watch = <svg data-flip="clock" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.750" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.500" /><path d="M12 7.500V12l3 2" /></svg>;
  const who = active.map((s) => `${agents[lane(s.agent)].name}: ${s.label}`).join(", ");
  const name = `${title}, ${percent}% done, ${who || (now >= total && total ? "finished" : "nobody on it yet")}, runtime ${clock(now)}, ${word.toLowerCase()} priority. Show the lanes`;

  return (
    <div ref={root} className={cx("ax ax-card ax-agent-swimlane-card", className)} data-open={open || undefined} onKeyDown={keys}>
      <Styles id="agent-swimlane-card" css={css} /><AgentStyles />
      <div ref={inner} className="ax-agent-swimlane-card__inner">
        <div className="ax-agent-swimlane-card__head">
          <span className="ax-agent-swimlane-card__glyph" aria-hidden="true" style={{ "--tint": toneColor(color) } as CSSProperties}>{icon ?? <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2.500l8.200 4.750v9.500L12 21.500l-8.200-4.750v-9.500z" /></svg>}</span>
          <button type="button" data-toggle="" className="ax-cut" aria-expanded={open} aria-controls={open ? body : undefined} aria-label={open ? undefined : name} title={title} onClick={() => toggle(!open)}>{title}</button>
          <span className="ax-agent-swimlane-card__bar" role="img" aria-label={`${percent}% done`}><i data-live={(running && share < 1) || undefined} style={{ width: `${share * 100}%` }} /></span>
          <span className="ax-num ax-muted" aria-hidden="true">{percent}%</span>
          {!!menu?.length && <DropdownMenu align="end" aria-label={`Actions for ${title}`} items={menu.map(({ label, danger, onSelect }) => ({ label, danger, onSelect }))} trigger={({ triggerProps }) => <AxButton square aria-label="More" {...triggerProps}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.500" /><circle cx="12" cy="12" r="1.500" /><circle cx="18" cy="12" r="1.500" /></svg></AxButton>} />}
        </div>
        {!open ? (
          <div className="ax-agent-swimlane-card__meta ax-muted">
            {signal}<span>{word}</span>{watch}<span className="ax-num" suppressHydrationWarning>{clock(now)}</span>
            <span className="ax-agent-swimlane-card__marks">{agents.slice(0, 5).map((a) => <span key={a.id} data-flip={`a-${a.id}`} data-off={!active.some((s) => s.agent === a.id) || undefined}><PixelMark id={a.id} color={a.tint} size={16} active={running && active.some((s) => s.agent === a.id)} /></span>)}{agents.length > 5 && <span>+{agents.length - 5}</span>}</span>
          </div>
        ) : (
          <div id={body}>
            <dl className="ax-agent-swimlane-card__facts">
              <div><dt>{watch}<span>Runtime</span></dt><dd className="ax-num">{clock(now)}</dd></div>
              <div><dt>{signal}<span>Priority</span></dt><dd>{word}</dd></div>
              <div><dt><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.750" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500" /></svg><span>Steps</span></dt><dd className="ax-num">{steps.filter((s) => state(s) === "done").length}/{steps.length}</dd></div>
              <div><dt><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.750" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h7v10h9M17 14l3 3-3 3" /></svg><span>Handoffs</span></dt><dd className="ax-num">{handoffs.filter((h) => now >= h.s.start).length}/{handoffs.length}</dd></div>
            </dl>
            <div className="ax-agent-swimlane-card__lanes" style={{ height: Math.max(1, agents.length) * LANE }}>
              <div className="ax-agent-swimlane-card__who">{agents.map((a) => <Tooltip key={a.id} content={a.name} side="left"><button type="button" aria-label={a.name}><span data-flip={`a-${a.id}`}><PixelMark id={a.id} color={a.tint} size={18} active={running && active.some((s) => s.agent === a.id)} /></span></button></Tooltip>)}</div>
              <div ref={view} className="ax-agent-swimlane-card__view" aria-hidden="true">
                {agents.map((a, i) => <i key={a.id} className="ax-agent-swimlane-card__lane" style={{ top: i * LANE + LANE / 2 }} />)}
                <div key={take} className="ax-agent-swimlane-card__track ax-in" style={{ transform: `translateX(${-shift}px)` }}>
                  <svg width={total * pps + 20} height={agents.length * LANE}>
                    {handoffs.map(({ key, f, s }) => {
                      const y1 = lane(f.agent) * LANE + LANE / 2, y2 = lane(s.agent) * LANE + LANE / 2, x2 = s.start * pps, down = y2 > y1 ? 1 : -1;
                      // Leaves the end of the bar – or its edge, when the next step starts before it is over
                      const early = ends(f) * pps > x2 - 4, x1 = early ? x2 - 6 : ends(f) * pps, mx = early ? x2 - 6 : (x1 + x2) / 2, r = Math.min(4, Math.abs(x2 - mx), Math.abs(y2 - y1) / 2);
                      const d = y1 === y2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${early ? y1 + down * (BAR / 2) : y1}${early ? "" : `H${mx - Math.min(r, mx - x1)}Q${mx} ${y1} ${mx} ${y1 + down * r}`}V${y2 - down * r}Q${mx} ${y2} ${mx + r} ${y2}H${x2}`;
                      return <g key={key}><path d={d} /><path d={d} pathLength={1} data-on={now >= s.start - 0.3 || undefined} /></g>;
                    })}
                  </svg>
                  {steps.map((s) => {
                    const x = s.start * pps, w = Math.max(6, (ends(s) - s.start) * pps - 2), i = lane(s.agent), at = state(s);
                    return (
                      <div key={s.id} className="ax-agent-swimlane-card__step" data-state={at} style={{ left: x, width: w, top: i * LANE + (LANE - BAR) / 2, "--tint": agents[i].tint } as CSSProperties}>
                        <i style={{ width: clamp((now - s.start) * pps, 0, w) }} data-live={(at === "now" && running) || undefined} />
                        <span style={{ marginLeft: clamp(shift - x, 0, Math.max(0, w - 40)) }}>{s.icon}<span className="ax-cut">{s.label}</span></span>
                      </div>
                    );
                  })}
                  {!steps.length && <span className="ax-agent-swimlane-card__none ax-muted">No steps planned yet</span>}
                </div>
                {steps.length > 0 && <i className="ax-agent-swimlane-card__now" style={{ transform: `translateX(${Math.min(width - 1, now * pps - shift)}px)` }} />}
              </div>
            </div>
            <ul className="ax-sr">{steps.map((s) => <li key={s.id}>{agents[lane(s.agent)].name}: {s.label}, {{ next: "not started", now: "in progress", done: "done" }[state(s)]}{handoffs.some((h) => h.s === s) && `, handed over by ${handoffs.filter((h) => h.s === s).map((h) => agents[lane(h.f.agent)].name).join(" and ")}`}</li>)}</ul>
          </div>
        )}
      </div>
    </div>
  );
}

/** Seconds that count on from `base`; smooth while the lanes are in sight, once a second otherwise */
function useClock(base: number, running: boolean, smooth: boolean) {
  const [now, setNow] = useState(base);
  const from = useRef({ base, at: 0 });
  useEffect(() => { from.current = { base, at: performance.now() }; setNow(base); }, [base, running]);
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(from.current.base + (performance.now() - from.current.at) / 1000);
    if (!smooth) { const timer = setInterval(tick, 1000); return () => clearInterval(timer); }
    let frame = requestAnimationFrame(function loop() { tick(); frame = requestAnimationFrame(loop); });
    return () => cancelAnimationFrame(frame);
  }, [running, smooth]);
  return now;
}

/** One morph between the folded and the open card: everything with the same `data-flip` flies, the height follows */
function useMorph(root: RefObject<HTMLElement | null>, inner: RefObject<HTMLElement | null>, open: boolean, reduced: boolean) {
  const before = useRef<{ height: number; spots: Map<string, DOMRect> } | null>(null);
  const parts = () => [...(root.current?.querySelectorAll<HTMLElement>("[data-flip]") ?? [])];
  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old || reduced || !root.current || !inner.current) return;
    const timing = { duration: 420, easing: EASE };
    root.current.animate([{ height: `${old.height}px`, overflow: "clip" }, { height: `${inner.current.offsetHeight}px`, overflow: "clip" }], timing);
    for (const el of parts()) {
      const from = old.spots.get(el.dataset.flip!), to = el.getBoundingClientRect();
      if (from && to.width) el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], timing);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return () => { before.current = { height: root.current?.offsetHeight ?? 0, spots: new Map(parts().map((el) => [el.dataset.flip!, el.getBoundingClientRect()])) }; };
}

const css = /* css */ `
.ax-agent-swimlane-card { position: relative; width: 100%; max-width: 380px; container-type: inline-size; }
.ax-agent-swimlane-card:not([data-open]):hover { background: color-mix(in srgb, var(--x-ink) 2%, var(--x-surface)); }
.ax-agent-swimlane-card__inner { padding: 12px; }
.ax-agent-swimlane-card__head { display: flex; align-items: center; gap: 8px; height: 24px; }
.ax-agent-swimlane-card__head [data-toggle] { flex: 1; font-weight: 600; border-radius: 4px; }
.ax-agent-swimlane-card:not([data-open]) [data-toggle]::after { content: ""; position: absolute; inset: 0; border-radius: var(--x-rl); }
.ax-agent-swimlane-card:not([data-open]) [data-toggle]:focus-visible { outline: 0; }
.ax-agent-swimlane-card:not([data-open]) [data-toggle]:focus-visible::after { outline: 2px solid var(--x-focus); outline-offset: 1px; }
.ax-agent-swimlane-card__head .ax-num { min-width: 30px; font-size: 12px; text-align: end; }
.ax-agent-swimlane-card__head > :not([data-toggle]):last-child:not(.ax-num) { position: relative; z-index: 1; margin: -2px -4px -2px -2px; }
.ax-agent-swimlane-card__glyph { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: 7px; color: var(--tint); background: color-mix(in srgb, var(--tint) 14%, transparent); }
.ax-agent-swimlane-card__bar { width: 72px; height: 4px; flex: none; border-radius: 9px; overflow: hidden; background: color-mix(in srgb, var(--x-ink) 9%, transparent); }
.ax-agent-swimlane-card__bar i { display: block; height: 100%; border-radius: 9px; background: var(--x-blue); }
.ax-agent-swimlane-card i[data-live] { background-image: linear-gradient(90deg, transparent 30%, rgb(255 255 255 / .35) 50%, transparent 70%); background-size: 220% 100%; animation: ax-agent-swimlane-card-sheen 2.2s linear infinite; }
.ax-agent-swimlane-card__meta { display: flex; align-items: center; gap: 6px; height: 20px; margin-top: 8px; padding-inline-start: 4px; font-size: 12px; white-space: nowrap; }
.ax-agent-swimlane-card__meta > span + svg { margin-inline-start: 8px; }
.ax-agent-swimlane-card__marks { display: flex; align-items: center; gap: 5px; margin-inline-start: auto; }
.ax-agent-swimlane-card__marks [data-off] { opacity: .45; }
.ax-agent-swimlane-card__facts { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; margin: 12px 0 10px; font-size: 12px; }
.ax-agent-swimlane-card__facts div { display: flex; justify-content: space-between; gap: 8px; }
.ax-agent-swimlane-card__facts dt { display: flex; align-items: center; gap: 6px; color: var(--x-muted); min-width: 0; }
.ax-agent-swimlane-card__facts dd { font-weight: 500; white-space: nowrap; }
.ax-agent-swimlane-card__facts :is(dt span, dd), .ax-agent-swimlane-card__view { animation: ax-in .4s var(--x-ease); }
.ax-agent-swimlane-card__facts dt svg:not([data-flip]) { animation: ax-in .4s var(--x-ease); }
.ax-agent-swimlane-card__lanes { display: flex; gap: 8px; direction: ltr; border-top: 1px solid var(--x-border); padding-top: 6px; box-sizing: content-box; }
.ax-agent-swimlane-card__who { display: grid; grid-auto-rows: ${LANE}px; align-items: center; }
.ax-agent-swimlane-card__who button { padding: 3px; border-radius: 6px; }
.ax-agent-swimlane-card__who span { display: block; }
.ax-agent-swimlane-card__view { position: relative; flex: 1; min-width: 0; overflow: hidden; margin-inline-end: -12px; mask-image: linear-gradient(90deg, transparent, #000 8px calc(100% - 20px), transparent); }
.ax-agent-swimlane-card__lane { position: absolute; left: 0; right: 0; border-top: 1px dashed var(--x-border); }
.ax-agent-swimlane-card__track { position: absolute; inset: 0; will-change: transform; animation-name: ax-agent-swimlane-card-fade; }
.ax-agent-swimlane-card__track svg { position: absolute; overflow: visible; }
.ax-agent-swimlane-card__track svg path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; }
.ax-agent-swimlane-card__track svg path[pathLength] { stroke: var(--x-blue); stroke-dasharray: 1 2; stroke-dashoffset: 1.02; transition: stroke-dashoffset .5s var(--x-ease); }
.ax-agent-swimlane-card__track svg path[data-on] { stroke-dashoffset: 0; }
.ax-agent-swimlane-card__step { position: absolute; height: ${BAR}px; border-radius: 6px; overflow: hidden; background: var(--x-subtle); box-shadow: inset 0 0 0 1px var(--x-border); }
.ax-agent-swimlane-card__step > i { position: absolute; inset: 0 auto 0 0; background-color: color-mix(in srgb, var(--tint) 24%, transparent); }
.ax-agent-swimlane-card__step > span { position: relative; display: flex; align-items: center; gap: 5px; height: 100%; padding: 0 7px; font-size: 11.5px; font-weight: 500; color: var(--x-muted); }
.ax-agent-swimlane-card__step:not([data-state="next"]) > span { color: color-mix(in srgb, var(--tint) 45%, var(--x-ink)); }
.ax-agent-swimlane-card__step svg { width: 12px; height: 12px; flex: none; }
.ax-agent-swimlane-card__now { position: absolute; top: 0; bottom: 0; left: 0; width: 1.5px; background: var(--x-blue); }
.ax-agent-swimlane-card__now::before { content: ""; position: absolute; top: 0; left: -2px; width: 5.5px; height: 5.5px; border-radius: 50%; background: inherit; }
.ax-agent-swimlane-card__none { position: absolute; top: 7px; left: 8px; font-size: 12px; }
@keyframes ax-agent-swimlane-card-sheen { from { background-position: 120% 0; } to { background-position: -100% 0; } }
@keyframes ax-agent-swimlane-card-fade { from { opacity: 0; } }
@container (max-width: 320px) { .ax-agent-swimlane-card__facts { gap: 4px 14px; } .ax-agent-swimlane-card__facts dt svg { display: none; } }
@container (max-width: 250px) { .ax-agent-swimlane-card__bar { display: none; } .ax-agent-swimlane-card__facts { grid-template-columns: 1fr; } }
`;
