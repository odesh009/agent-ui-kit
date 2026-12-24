"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Live, Styles, cx, prefersReduced } from "../lib/core";
import { AgentStyles, PixelMark, curve, toneColor, useBoxes } from "../lib/agent";

export type MemoryFeedback = {
  id: string;
  text: string;
  author?: string;
  source?: { label: string; icon?: ReactNode };
  at?: string;
  /** The rule it became; left out while the agent is still learning from it */
  rule?: string;
};
export type MemoryRule = {
  id: string;
  text: string;
  topic?: string;
  color?: string;
  /** How often the agent applied it since */
  used?: number;
  /** "new" asks Keep or Forget */
  state?: "new" | "kept";
};
export type FeedbackMemoryProps = {
  /** What people told the agent, newest last */
  feedback: MemoryFeedback[];
  rules: MemoryRule[];
  /** Without it the component keeps the rule itself */
  onKeep?: (rule: string) => void;
  /** Without it the component lets the rule go itself */
  onForget?: (rule: string) => void;
  agent?: { id: string; name: string; color?: string };
  /** How many of the newest corrections show; older ones are counted */
  limit?: number;
  /** Read to screen readers only */
  title?: string;
  className?: string;
};

export function FeedbackMemory({ feedback, rules, onKeep, onForget, agent = { id: "writer", name: "Writer" }, limit = 8, title = "Feedback memory", className }: FeedbackMemoryProps) {
  const root = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState<Record<string, "kept" | "gone">>({});
  const [leaving, setLeaving] = useState<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const known = rules.filter((r) => own[r.id] !== "gone");
  const state = (r: MemoryRule) => (own[r.id] === "kept" ? "kept" : r.state ?? "kept");
  const color = (r: MemoryRule) => toneColor(r.color, r.topic ?? r.id);
  const shown = feedback.slice(-Math.max(1, limit)), earlier = feedback.length - shown.length;
  const backs = (id: string) => feedback.filter((f) => f.rule === id).length;
  const learning = feedback.filter((f) => !f.rule).length, waiting = known.filter((r) => state(r) === "new" && !leaving.includes(r.id)).length;
  const spots = [...shown.map((f) => f.id), "|", ...known.map((r) => r.id)].join();
  const boxes = useBoxes(root, [spots]);

  // Cards glide to their new place, new ones come in by themselves
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = root.current, seen = new Map<string, number>();
    if (!el) return;
    const from = el.getBoundingClientRect().top;
    el.querySelectorAll<HTMLElement>("[data-node]").forEach((node) => {
      const id = node.dataset.node!, top = node.getBoundingClientRect().top - from, was = tops.current.get(id);
      seen.set(id, top);
      if (was !== undefined && Math.abs(was - top) > 1 && !prefersReduced()) node.animate([{ transform: `translateY(${was - top}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.22,1,.36,1)" });
    });
    tops.current = seen;
  }, [spots]);

  const keep = (id: string) => { if (!onKeep) setOwn((old) => ({ ...old, [id]: "kept" })); onKeep?.(id); };
  const forget = (id: string) => {
    if (onForget) return onForget(id);
    setLeaving((old) => [...old, id]);
    timers.current.push(setTimeout(() => { setOwn((old) => ({ ...old, [id]: "gone" })); setLeaving((old) => old.filter((x) => x !== id)); }, prefersReduced() ? 0 : 320));
  };

  return (
    <section className={cx("ax ax-feedback-memory", className)} aria-label={title}>
      <Styles id="feedback-memory" css={css} /><AgentStyles />
      <Live>{`${learning ? `${agent.name} is learning from ${learning} correction${learning > 1 ? "s" : ""}. ` : ""}${known.length - waiting} rules kept${waiting ? `, ${waiting} waiting for review` : ""}`}</Live>
      <div ref={root} className="ax-feedback-memory__board">
        <svg className="ax-feedback-memory__lines" aria-hidden="true">
          {shown.map((f) => {
            const rule = known.find((r) => r.id === f.rule), a = boxes[`f-${f.id}`], b = rule && boxes[`r-${rule.id}`];
            if (!rule || !a || !b || b.x < a.x + a.w) return null;
            const d = curve(a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2, "x");
            return <g key={f.id} data-leaving={leaving.includes(rule.id) || undefined} style={{ color: color(rule) }}><path d={d} pathLength={1} /><path d={d} pathLength={1} className="ax-feedback-memory__spark" /></g>;
          })}
        </svg>
        <div className="ax-feedback-memory__col" data-side="feedback">
          <h3>Your feedback{earlier > 0 && <span className="ax-num">+{earlier} earlier</span>}</h3>
          <ul aria-label="Your feedback">
            {!shown.length && <li className="ax-feedback-memory__empty">No feedback yet. Corrections show up here.</li>}
            {shown.map((f) => {
              const rule = known.find((r) => r.id === f.rule && !leaving.includes(r.id));
              return (
                <li key={f.id} data-node={`f-${f.id}`} className="ax-card ax-feedback-memory__card" data-lost={(!!f.rule && !rule) || undefined}>
                  <p className={cx("ax-cut", !f.rule && "ax-shimmer")} title={f.text}>{f.text}</p>
                  <p className="ax-feedback-memory__meta">{f.source?.icon && <span className="ax-feedback-memory__icon">{f.source.icon}</span>}<span className="ax-cut">{[f.author, f.source?.label].filter(Boolean).join(" · ")}</span>{f.at && <span className="ax-feedback-memory__at">{f.at}</span>}</p>
                  <span className="ax-sr">{rule ? `Became the rule: ${rule.text}` : f.rule ? "Not kept" : "Still learning from it"}</span>
                  <i className="ax-feedback-memory__dot" data-learning={!f.rule || undefined} aria-hidden="true" style={{ color: rule ? color(rule) : undefined }} />
                </li>
              );
            })}
          </ul>
        </div>
        <div className="ax-feedback-memory__col" data-side="rules">
          <h3><PixelMark id={agent.id} color={agent.color} size={16} active={learning > 0} /><span className="ax-cut">{agent.name}</span><span>{learning ? "Learning…" : waiting ? `${waiting} to review` : `${known.length} rule${known.length === 1 ? "" : "s"}`}</span></h3>
          <ul aria-label={`What ${agent.name} learned`}>
            {!known.length && <li className="ax-feedback-memory__empty">Nothing learned yet</li>}
            {known.map((r) => {
              const n = backs(r.id), fresh = state(r) === "new";
              return (
                <li key={r.id} data-node={`r-${r.id}`} data-new={fresh || undefined} data-leaving={leaving.includes(r.id) || undefined} className="ax-card ax-feedback-memory__card" style={{ "--c": color(r) } as CSSProperties}>
                  <i key={n} className="ax-feedback-memory__dot" data-pop aria-hidden="true" style={{ color: color(r) }} />
                  <p className="ax-cut" title={r.text}>{r.text}</p>
                  <div className="ax-feedback-memory__meta">
                    <span className="ax-feedback-memory__bars" aria-hidden="true">{Array.from({ length: 4 }, (_, i) => <i key={i} data-on={i < n || undefined} />)}</span>
                    <span className="ax-cut">{r.topic && <>{r.topic} · </>}<span className="ax-num">{n}</span><span className="ax-feedback-memory__long"> correction{n === 1 ? "" : "s"}</span><span className="ax-sr"> behind it</span>{!fresh && r.used !== undefined && <span className="ax-num"> · used {r.used.toLocaleString("en-US")}×</span>}</span>
                    {fresh ? <span className="ax-feedback-memory__ask"><AxButton aria-label={`Forget: ${r.text}`} onClick={() => forget(r.id)}>Forget</AxButton><AxButton tone="secondary" aria-label={`Keep: ${r.text}`} onClick={() => keep(r.id)}>Keep</AxButton></span> : <span className="ax-feedback-memory__kept"><Icon name="check" size={12} strokeWidth={2.4} />Kept</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-feedback-memory { width: 100%; container-type: inline-size; }
.ax-feedback-memory__board { position: relative; display: flex; flex-direction: column-reverse; gap: 20px; }
.ax-feedback-memory__lines { display: none; position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
.ax-feedback-memory__lines path { fill: none; stroke: currentColor; stroke-width: 1.5; opacity: .5; stroke-dasharray: 1; animation: ax-feedback-memory-draw .6s var(--x-ease); transition: d .38s var(--x-ease), stroke-dashoffset .3s ease-in; }
.ax-feedback-memory__lines [data-leaving] path { stroke-dashoffset: 1; }
.ax-feedback-memory__lines .ax-feedback-memory__spark { stroke-width: 3; stroke-linecap: round; opacity: 0; stroke-dasharray: .08 1.2; animation: ax-feedback-memory-spark .8s ease-in-out; }
@keyframes ax-feedback-memory-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-feedback-memory-spark { from { stroke-dashoffset: .08; opacity: 1; } to { stroke-dashoffset: -1; opacity: 1; } }
.ax-feedback-memory__col { min-width: 0; }
.ax-feedback-memory__col h3 { display: flex; align-items: center; gap: 7px; height: 20px; margin-bottom: 8px; font-size: 12px; font-weight: 500; } .ax-feedback-memory__col h3 span:last-child:not(:only-child) { margin-left: auto; font-weight: 400; color: var(--x-muted); white-space: nowrap; }
.ax-feedback-memory__col ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.ax-feedback-memory__card { position: relative; height: 54px; padding: 7px 12px; animation: ax-feedback-memory-in .4s var(--x-ease); transition: opacity .3s, scale .3s; }
@keyframes ax-feedback-memory-in { from { opacity: 0; filter: blur(2px); } }
.ax-feedback-memory__col h3 > .ax-num { font-weight: 400; color: var(--x-muted); }
.ax-feedback-memory__card > p:not([class*="meta"]) { font-weight: 500; }
.ax-feedback-memory__card[data-lost] > p { opacity: .6; } .ax-feedback-memory__card[data-leaving] { opacity: 0; scale: .97; }
.ax-feedback-memory__card[data-pop], [data-side="rules"] .ax-feedback-memory__card::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 40%, transparent); opacity: 0; pointer-events: none; animation: ax-feedback-memory-glow 1s .4s ease-out; } @keyframes ax-feedback-memory-glow { 30% { opacity: 1; } }
.ax-feedback-memory__meta { display: flex; align-items: center; gap: 6px; height: 20px; font-size: 12px; color: var(--x-muted); }
.ax-feedback-memory__icon { width: 14px; height: 14px; flex: none; display: grid; } .ax-feedback-memory__icon > * { width: 100%; height: 100%; } .ax-feedback-memory__at { margin-left: auto; flex: none; color: var(--x-faint); }
.ax-feedback-memory__dot { display: none; position: absolute; top: calc(50% - 4px); width: 8px; height: 8px; border-radius: 50%; background: currentColor; color: var(--x-border2); box-shadow: 0 0 0 2px var(--x-surface); }
[data-side="feedback"] .ax-feedback-memory__dot { right: -4px; } [data-side="rules"] .ax-feedback-memory__dot { left: -4px; }
.ax-feedback-memory__dot[data-pop] { animation: ax-feedback-memory-pop .4s .4s var(--x-ease) backwards; } @keyframes ax-feedback-memory-pop { from { transform: scale(0); } 60% { transform: scale(1.4); } }
.ax-feedback-memory__dot[data-learning] { color: var(--x-blue); } .ax-feedback-memory__dot[data-learning]::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: inherit; animation: ax-pulse 1.8s ease-out infinite; }
.ax-feedback-memory__bars { display: flex; align-items: flex-end; gap: 2px; height: 11px; flex: none; } .ax-feedback-memory__bars i { width: 3px; border-radius: 1px; background: var(--x-border2); height: 5px; transform-origin: 50% 100%; } .ax-feedback-memory__bars i:nth-child(2) { height: 7px; } .ax-feedback-memory__bars i:nth-child(3) { height: 9px; } .ax-feedback-memory__bars i:nth-child(4) { height: 11px; } .ax-feedback-memory__bars [data-on] { background: var(--c); animation: ax-feedback-memory-bar .4s var(--x-ease); } @keyframes ax-feedback-memory-bar { from { transform: scaleY(0); } }
.ax-feedback-memory__kept { display: flex; align-items: center; gap: 3px; margin-left: auto; flex: none; color: var(--x-green); }
.ax-feedback-memory__ask { display: flex; gap: 2px; margin-left: auto; flex: none; } .ax .ax-feedback-memory__ask .ax-btn { height: 22px; padding: 0 8px; font-size: 12px; position: relative; } .ax-feedback-memory__ask .ax-btn::after { content: ""; position: absolute; inset: -6px 0; }
.ax-feedback-memory__empty { padding: 16px 0; font-size: 12px; color: var(--x-muted); }
@container (max-width: 399.9px) { .ax-feedback-memory__long { display: none; } }
@container (min-width: 560px) {
  .ax-feedback-memory__board { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: clamp(48px, 12cqw, 110px); align-items: center; }
  .ax-feedback-memory__lines, .ax-feedback-memory__dot { display: block; }
}
`;
