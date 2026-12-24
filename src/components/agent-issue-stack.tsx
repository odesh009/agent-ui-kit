"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AgentStyles, PixelMark, formatCompact } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useInView, useLatest, useReducedMotion } from "../lib/core";

export type AgentIssue = {
  id: string;
  title: string;
  /** What happened and what the agent does about it, two short sentences */
  text?: string;
  /** A small glyph for the kind of work */
  icon?: ReactNode;
  /** The tint of its tile */
  color?: string;
  /** Where the work lives */
  ref?: { kind: "pr" | "merged" | "branch"; label: string };
  /** "4 min ago" */
  time?: string;
  priority?: "urgent" | "high" | "medium" | "low";
  /** How many users it touches */
  users?: number;
  /** The size of the change */
  diff?: { add: number; del: number };
  owner?: { id: string; name: string; color?: string; working?: boolean };
};
export type AgentIssueStackProps = {
  /** In the order they come up */
  issues: AgentIssue[];
  /** stack: the cards behind peek out; cycle: strips above and below the open card */
  variant?: "stack" | "cycle";
  /** Goes on by itself; hover, focus, a hidden tab and reduced motion pause it */
  autoPlay?: boolean;
  /** Ms each issue stays in front, at least 1200 */
  interval?: number;
  /** Names the carousel */
  label?: string;
  /** The issue in front changed */
  onChange?: (issue: AgentIssue, index: number) => void;
  className?: string;
};

const LEVEL = { urgent: 3, high: 3, medium: 2, low: 1 }, WORD = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low" };
const REF = { pr: ["M6 9v12M6 9a3 3 0 100-6 3 3 0 000 6zM18 15V9a3 3 0 00-3-3h-3m3-3l-3 3 3 3M18 21a3 3 0 100-6 3 3 0 000 6z", "Pull request"], merged: ["M6 9v12M6 9a3 3 0 100-6 3 3 0 000 6zM6 9c0 5 4 6 9 6M18 18a3 3 0 100-6 3 3 0 000 6z", "Merged pull request"], branch: ["M6 3v12M6 21a3 3 0 100-6 3 3 0 000 6zM18 9a3 3 0 100-6 3 3 0 000 6zM18 9c0 5-4 6-9 7", "Branch"] };
const mod = (n: number, m: number) => ((n % m) + m) % m;

export function AgentIssueStack({ issues, variant = "stack", autoPlay = true, interval = 3200, label = "Issues", onChange, className }: AgentIssueStackProps) {
  const root = useRef<HTMLDivElement>(null), start = useRef<number | null>(null);
  // Counts on forever; each count is a card of its own, so a card that comes round again never flies across
  const [step, setStep] = useState(0);
  const [hover, setHover] = useState(false), [focus, setFocus] = useState(false), [hidden, setHidden] = useState(false);
  const n = issues.length, index = n ? mod(step, n) : 0, seen = useInView(root), reduced = useReducedMotion();
  const paused = hover || focus, plays = autoPlay && !paused && !hidden && seen && !reduced && n > 1;
  const live = useLatest({ step, issues, onChange });
  const go = (to: number) => { const { issues: list, onChange: tell } = live.current; if (list.length < 2 || to === live.current.step) return; setStep(to); const i = mod(to, list.length); tell?.(list[i], i); };

  useEffect(() => { const see = () => setHidden(document.hidden); see(); document.addEventListener("visibilitychange", see); return () => document.removeEventListener("visibilitychange", see); }, []);
  useEffect(() => { if (!plays) return; const timer = setTimeout(() => go(live.current.step + 1), Math.max(1200, Number.isFinite(interval) ? interval : 3200)); return () => clearTimeout(timer); }, [plays, step, interval]); // eslint-disable-line react-hooks/exhaustive-deps
  const keys = (e: KeyboardEvent) => {
    const to = /ArrowRight|ArrowDown/.test(e.key) ? step + 1 : /ArrowLeft|ArrowUp/.test(e.key) ? step - 1 : e.key === "Home" ? step - index : e.key === "End" ? step - index + n - 1 : null;
    if (to !== null) { e.preventDefault(); go(to); }
  };
  const up = (e: PointerEvent) => { const dx = start.current === null ? 0 : e.clientX - start.current; start.current = null; if (Math.abs(dx) > 40) go(step + (dx < 0 ? 1 : -1)); };

  const offsets = (variant === "stack" ? [-1, 0, 1, 2, 3] : [-2, -1, 0, 1, 2]).filter((o) => o === 0 || n > 1);
  const shown = (o: number) => o === 0 || (variant === "stack" ? o > 0 && o < 3 && o < n : o === 1 || (o === -1 && n > 2));
  const current = issues[index];
  if (!n) return <div className={cx("ax ax-agent-issue-stack", className)}><Styles id="agent-issue-stack" css={css} /><p className="ax-agent-issue-stack__empty">No open issues</p></div>;
  return (
    <div ref={root} className={cx("ax ax-agent-issue-stack", className)} data-variant={variant} onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)} onPointerLeave={() => setHover(false)} onFocus={(e) => (e.target as Element).matches(":focus-visible") && setFocus(true)} onBlur={() => setFocus(false)}>
      <Styles id="agent-issue-stack" css={css} /><AgentStyles />
      <div className="ax-agent-issue-stack__view" role="region" aria-roledescription="carousel" aria-label={label} tabIndex={0} onKeyDown={keys} onPointerDown={(e) => (start.current = e.clientX)} onPointerUp={up} onPointerCancel={() => (start.current = null)}>
        {offsets.map((o) => { const i = mod(step + o, n), it = issues[i], p = it.priority ?? "medium", front = o === 0;
          return (
            <article key={step + o} className="ax-agent-issue-stack__card" data-at={o} data-shown={shown(o) || undefined} role={front ? "group" : undefined} aria-roledescription={front ? "slide" : undefined} aria-label={front ? `${i + 1} of ${n}: ${it.title}` : undefined} aria-hidden={!front || undefined} onClick={front || !shown(o) ? undefined : () => go(step + o)}>
              <header>
                <span className="ax-agent-issue-stack__tile" style={{ "--tint": it.color ?? "var(--x-muted)" } as CSSProperties}>{it.icon ?? <Icon name="target" size={14} />}</span>
                <span className="ax-agent-issue-stack__strip ax-cut">{it.title}</span>
                {it.ref && <span className="ax-agent-issue-stack__ref" title={`${REF[it.ref.kind]?.[1] ?? "Work"} ${it.ref.label}`}><Glyph d={REF[it.ref.kind]?.[0] ?? REF.branch[0]} /><span className="ax-cut">{it.ref.label}</span></span>}
                {it.time && <time>{it.time}</time>}
              </header>
              <div className="ax-agent-issue-stack__body">
                <h3 className="ax-cut" title={it.title}>{it.title}</h3>
                <p>{it.text}</p>
                <footer>
                  <span title={`${WORD[p]} priority`}><svg viewBox="0 0 14 12" width="14" height="12" aria-hidden="true" data-urgent={p === "urgent" || undefined}>{[0, 1, 2].map((b) => <rect key={b} x={b * 5} y={8 - b * 4} width="3.500" height={4 + b * 4} rx="1" opacity={b < LEVEL[p] ? 1 : 0.22} />)}</svg>{WORD[p]}</span>
                  {Number.isFinite(it.users) && <span className="ax-num" title={`${it.users!.toLocaleString("en-US")} users affected`}><Icon name="user" size={13} />{formatCompact(it.users!)}<span className="ax-sr"> users</span></span>}
                  {it.diff && <span className="ax-num" title={`${it.diff.add} lines added, ${it.diff.del} removed`}><ins>+{formatCompact(it.diff.add)}</ins><del>−{formatCompact(it.diff.del)}</del></span>}
                  {it.owner && <span className="ax-agent-issue-stack__owner"><PixelMark id={it.owner.id} color={it.owner.color} size={14} active={it.owner.working && front} /><span className="ax-cut">{it.owner.name}{it.owner.working ? " is on it" : ""}</span></span>}
                </footer>
              </div>
            </article>
          ); })}
      </div>
      {variant === "stack" && n > 1 && <div className="ax-agent-issue-stack__nav"><AxButton square tabIndex={-1} aria-label="Previous issue" onClick={() => go(step - 1)}><Icon name="left" size={15} /></AxButton><span className="ax-num" aria-hidden="true">{index + 1} / {n}</span><AxButton square tabIndex={-1} aria-label="Next issue" onClick={() => go(step + 1)}><Icon name="right" size={15} /></AxButton></div>}
      <Live>{paused && step !== 0 ? `${index + 1} of ${n}: ${current.title}` : ""}</Live>
    </div>
  );
}
const Glyph = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

const css = /* css */ `
.ax-agent-issue-stack { width: 100%; max-width: 360px; container-type: inline-size; }
.ax-agent-issue-stack__view { position: relative; height: 180px; border-radius: var(--x-rl); touch-action: pan-y; }
.ax-agent-issue-stack[data-variant="cycle"] .ax-agent-issue-stack__view { height: 256px; overflow: hidden; margin: -4px; }
.ax-agent-issue-stack__empty { padding: 24px; text-align: center; color: var(--x-muted); border: 1px dashed var(--x-border2); border-radius: var(--x-rl); }
.ax-agent-issue-stack__card { position: absolute; inset: 20px 0 auto; height: 158px; padding: 12px 14px; overflow: hidden; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); opacity: 0; pointer-events: none; transition: transform .45s var(--x-ease), opacity .35s, top .45s var(--x-ease), height .45s var(--x-ease), padding .45s var(--x-ease); }
.ax-agent-issue-stack__card[data-shown] { opacity: 1; pointer-events: auto; }
.ax-agent-issue-stack__card[data-at="0"] { z-index: 4; }
[data-variant="stack"] > * > .ax-agent-issue-stack__card { transform: translateY(-20px) scale(.88); transform-origin: top; }
[data-variant="stack"] > * > .ax-agent-issue-stack__card[data-at="-1"] { z-index: 5; transform: translateY(26px) scale(.98); }
[data-variant="stack"] > * > .ax-agent-issue-stack__card[data-at="0"] { transform: none; }
[data-variant="stack"] > * > .ax-agent-issue-stack__card[data-at="1"] { z-index: 3; transform: translateY(-9px) scale(.95); cursor: pointer; }
[data-variant="stack"] > * > .ax-agent-issue-stack__card[data-at="2"] { z-index: 2; transform: translateY(-17px) scale(.9); cursor: pointer; }
[data-variant="stack"] > * > .ax-agent-issue-stack__card:not([data-at="0"]) > * { opacity: .35; }
.ax-agent-issue-stack__card > * { transition: opacity .3s; }
[data-variant="cycle"] > * > .ax-agent-issue-stack__card { inset: -44px 4px auto; height: 40px; padding: 7px 10px; cursor: pointer; }
[data-variant="cycle"] > * > .ax-agent-issue-stack__card[data-at="1"] { top: 4px; }
[data-variant="cycle"] > * > .ax-agent-issue-stack__card[data-at="0"] { top: 50px; height: 156px; padding: 12px 14px; cursor: default; }
[data-variant="cycle"] > * > .ax-agent-issue-stack__card[data-at="-1"] { top: 212px; }
[data-variant="cycle"] > * > .ax-agent-issue-stack__card[data-at="-2"] { top: 262px; }
.ax-agent-issue-stack__card header { display: flex; align-items: center; gap: 8px; min-width: 0; height: 26px; font-size: 12px; color: var(--x-muted); }
.ax-agent-issue-stack__card time { margin-left: auto; padding-left: 6px; flex: none; }
.ax-agent-issue-stack__tile { display: grid; place-items: center; width: 26px; height: 26px; flex: none; border-radius: var(--x-r); color: var(--tint); background: color-mix(in srgb, var(--tint) 13%, transparent); }
.ax-agent-issue-stack__strip { display: none; flex: 0 1 auto; color: var(--x-ink); font-size: 13px; }
[data-variant="cycle"] > * > .ax-agent-issue-stack__card:not([data-at="0"]) .ax-agent-issue-stack__strip { display: block; animation: ax-agent-issue-stack-in .3s var(--x-ease) .15s backwards; }
.ax-agent-issue-stack__ref { display: inline-flex; align-items: center; gap: 4px; min-width: 24px; }
.ax-agent-issue-stack__ref svg { flex: none; }
.ax-agent-issue-stack__body { padding-top: 9px; }
[data-variant="cycle"] > * > .ax-agent-issue-stack__card:not([data-at="0"]) .ax-agent-issue-stack__body { opacity: 0; }
[data-variant="cycle"] > * > .ax-agent-issue-stack__card[data-at="0"] .ax-agent-issue-stack__body { animation: ax-agent-issue-stack-in .35s var(--x-ease) .22s backwards; }
.ax-agent-issue-stack__body h3 { font-size: 13px; line-height: 18px; font-weight: 550; margin: 0; }
.ax-agent-issue-stack .ax-agent-issue-stack__body p { height: 36px; margin-top: 3px; line-height: 18px; color: var(--x-muted); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.ax-agent-issue-stack__body footer { display: flex; align-items: center; gap: 12px; margin-top: 13px; font-size: 12px; line-height: 16px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-issue-stack__body footer > span { display: inline-flex; align-items: center; gap: 5px; flex: none; }
.ax-agent-issue-stack__body footer rect { fill: currentColor; }
.ax-agent-issue-stack__body footer [data-urgent] { color: var(--x-red); }
.ax-agent-issue-stack__body ins { text-decoration: none; color: color-mix(in srgb, var(--x-green) 80%, var(--x-ink)); }
.ax-agent-issue-stack__body del { text-decoration: none; color: var(--x-danger); }
.ax-agent-issue-stack__body footer .ax-agent-issue-stack__owner { margin-left: auto; flex: 0 1 auto; min-width: 0; color: var(--x-ink); }
.ax-agent-issue-stack__nav { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 8px; font-size: 12px; color: var(--x-muted); }
@keyframes ax-agent-issue-stack-in { from { opacity: 0; filter: blur(5px); } }
@container (max-width: 319px) { [data-variant="cycle"] > * > .ax-agent-issue-stack__card:not([data-at="0"]) :is(.ax-agent-issue-stack__ref, time) { display: none; } }
`;
