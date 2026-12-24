"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Icon, Styles, cx, moveIndex, prefersReduced, useControllable, type IconName } from "../lib/core";
import { AgentStyles, Dot, PixelMark, Tag, toneColor } from "../lib/agent";
import { SegmentedControl } from "./segmented-control";

export type GuardrailExample = {
  id: string;
  /** What was caught */
  text: string;
  /** The part of the text that set it off */
  match?: string;
  /** Shown instead of `match` – the original never reaches the page */
  replace?: string;
  rule?: string;
  at?: string;
  /** Sets the text in mono */
  code?: boolean;
  logo?: ReactNode;
  /** Label of the card's button, e.g. "Allow once" */
  action?: string;
  /** The button was used: true, or a word that says how */
  resolved?: boolean | string;
};
export type GuardrailStage = {
  id: string;
  label: string;
  hint?: string;
  /** How many got through */
  passed: number;
  blocked?: number;
  /** Got through, but changed on the way */
  changed?: number;
  /** "blocked" by default, e.g. "denied" */
  verb?: string;
  /** "changed" by default, e.g. "redacted" */
  changedVerb?: string;
  tone?: string;
  icon?: "requests" | "input" | "pii" | "tool" | "output" | "delivered";
  /** Up to three cards of what it caught */
  examples?: GuardrailExample[];
  /** Up to three rows of what it is made of, shown when it has no examples */
  parts?: { id: string; label: string; value: number; note?: string }[];
};
export type GuardrailFunnelProps = {
  /** In order: the first what came in, the last what got out */
  stages: GuardrailStage[];
  title?: string;
  /** A tag beside the title with the agent's pixel mark */
  agent?: string;
  /** Time ranges to switch between – shown with two or more */
  ranges?: string[];
  range?: string;
  onRangeChange?: (range: string) => void;
  /** A live dot in the bar */
  live?: boolean;
  /** The stage whose catches show first – by default the first that caught something */
  defaultStage?: string;
  onStageChange?: (id: string) => void;
  /** Someone used a card's button – set `resolved` on the example afterwards */
  onAction?: (stageId: string, exampleId: string) => void;
  className?: string;
};

const ICONS: Record<NonNullable<GuardrailStage["icon"]>, IconName> = { requests: "upload", input: "shield", pii: "user", tool: "settings", output: "search", delivered: "check" };
const ORDER = Object.keys(ICONS) as (keyof typeof ICONS)[];
const TONES = ["gray", "pink", "purple", "amber", "orange", "green"];
const num = (n?: number) => (Number.isFinite(n) ? Math.max(0, n!) : 0);
const say = (n: number) => Math.round(n).toLocaleString("en-US");
const share = (n: number, of: number) => { const p = of ? (n / of) * 100 : 0; return `${p > 0 && p < 1 ? "<1" : p.toFixed(p < 10 && p % 1 ? 1 : 0)}%`; };

/** Counts to a new value instead of jumping */
function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || prefersReduced()) { from.current = value; return setShown(value); }
    let frame = 0;
    const began = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - began) / 500); from.current = start + (value - start) * (1 - (1 - k) ** 3); setShown(from.current); if (k < 1) frame = requestAnimationFrame(step); };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="ax-num">{say(shown)}</span>;
}

export function GuardrailFunnel({ stages, title = "Guardrails", agent, ranges, range, onRangeChange, live, defaultStage, onStageChange, onAction, className }: GuardrailFunnelProps) {
  const uid = useId();
  const root = useRef<HTMLUListElement>(null);
  const [picked, setPicked] = useState<string | undefined>(defaultStage);
  const [peek, setPeek] = useState<string | null>(null);
  const [time, setTime] = useControllable(range, ranges?.[0] ?? "", onRangeChange);
  const start = stages.find((s) => s.examples?.length) ?? stages.find((s) => num(s.blocked) + num(s.changed)) ?? stages[0];
  const chosen = stages.find((s) => s.id === picked) ?? start;
  const now = stages.find((s) => s.id === peek) ?? chosen;
  const total = (s: GuardrailStage) => num(s.passed) + num(s.blocked);
  const widest = Math.max(1, ...stages.map(total)), first = stages[0] ? total(stages[0]) : 0;
  const tone = (s: GuardrailStage) => toneColor(s.tone ?? TONES[stages.indexOf(s) === stages.length - 1 ? 5 : stages.indexOf(s) % 5]);
  const caught = (s: GuardrailStage) => [num(s.blocked) > 0 && `${say(num(s.blocked))} ${s.verb ?? "blocked"}`, num(s.changed) > 0 && `${say(num(s.changed))} ${s.changedVerb ?? "changed"}`].filter(Boolean).join(", ");

  const pick = (id: string) => { setPicked(id); setPeek(null); onStageChange?.(id); };
  const keys = (event: KeyboardEvent) => {
    const at = stages.indexOf(now);
    if (event.key === "Escape") { if (now !== chosen) { event.stopPropagation(); setPeek(null); root.current?.querySelectorAll<HTMLElement>("[role=option]")[stages.indexOf(chosen)]?.focus(); } return; }
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); return pick(now.id); }
    if (/Left|Right/.test(event.key)) return;
    const next = moveIndex(event.key, at, stages.length);
    if (next !== null) { event.preventDefault(); setPeek(stages[next].id); root.current?.querySelectorAll<HTMLElement>("[role=option]")[next]?.focus(); }
  };
  const words = (e: GuardrailExample) => {
    if (!e.match || !e.text.includes(e.match)) return e.text;
    const [head, ...rest] = e.text.split(e.match);
    return <>{head}{rest.map((part, i) => <span key={i}><mark data-mask={e.replace !== undefined || undefined}>{e.replace ?? e.match}</mark>{part}</span>)}</>;
  };
  const plain = (e: GuardrailExample) => (e.match && e.replace !== undefined ? e.text.split(e.match).join(e.replace) : e.text);

  return (
    <section className={cx("ax ax-card ax-guardrail-funnel", className)} aria-label={title}>
      <Styles id="guardrail-funnel" css={css} /><AgentStyles />
      <header className="ax-guardrail-funnel__bar">
        <h3 className="ax-cut">{title}</h3>
        {agent && <Tag className="ax-guardrail-funnel__agent"><PixelMark id={agent} size={12} active={live} /><span>{agent}</span></Tag>}
        {live && <span className="ax-guardrail-funnel__live"><Dot tone="green" pulse /><span>Live</span></span>}
        {!!ranges && ranges.length > 1 && <span className="ax-guardrail-funnel__ranges"><SegmentedControl size="sm" variant="tray" aria-label="Time range" options={ranges.map((r) => ({ value: r, label: r }))} value={time} onChange={setTime} /></span>}
      </header>
      {!stages.length ? <p className="ax-guardrail-funnel__empty">No guardrails yet</p> : (
        <div className="ax-guardrail-funnel__grid">
          <ul ref={root} role="listbox" aria-label="Stages" className="ax-guardrail-funnel__stages" onKeyDown={keys} onPointerLeave={() => setPeek(null)}>
            {stages.map((s, i) => {
              const all = total(s), w = (all / widest) * 100, out = (num(s.blocked) / widest) * 50, mid = (Math.min(num(s.changed), num(s.passed)) / widest) * 100, next = stages[i + 1], x = 50 - w / 2, inner = (num(s.passed) / widest) * 50, below = next ? (total(next) / widest) * 50 : 0;
              return (
                <li key={`${s.id}-${i}`} role="option" aria-selected={s === chosen} tabIndex={s === now ? 0 : -1} data-now={s === now || undefined} style={{ "--c": tone(s), "--i": i } as CSSProperties}
                  aria-label={[s.label, s.hint, `${say(num(s.passed))} through`, caught(s) && `${caught(s)}, ${share(num(s.blocked) || num(s.changed), first)} of all requests`].filter(Boolean).join(". ")}
                  onClick={() => pick(s.id)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setPeek(s.id); }} onFocus={(e) => { if (e.target.matches(":focus-visible")) setPeek(s.id); }}>
                  <Icon name={ICONS[s.icon ?? (i === stages.length - 1 ? "delivered" : ORDER[Math.min(i, 4)])]} size={15} />
                  <span className="ax-guardrail-funnel__label"><span className="ax-cut" title={s.label}>{s.label}</span>{(caught(s) || s.hint) && <span className="ax-cut">{caught(s) || s.hint}</span>}</span>
                  <span className="ax-guardrail-funnel__band" aria-hidden="true">
                    <svg viewBox="0 0 100 48" preserveAspectRatio="none">
                      {next && <path className="ax-guardrail-funnel__joint" d={`M${50 - inner} 38H${50 + inner}L${50 + below} 58H${50 - below}Z`} />}
                      <rect className="ax-guardrail-funnel__pass" y="10" height="28" x={x} width={w} />
                      <rect className="ax-guardrail-funnel__mid" y="10" height="28" x={50 - mid / 2} width={mid} />
                      <rect className="ax-guardrail-funnel__out" y="10" height="28" x={x} width={out} /><rect className="ax-guardrail-funnel__out" y="10" height="28" x={50 + w / 2 - out} width={out} />
                    </svg>
                    <i style={{ width: `${w}%` }} />
                  </span>
                  <span className="ax-guardrail-funnel__count"><Count value={num(s.passed)} /><span className="ax-num">{share(num(s.passed), first)}</span></span>
                </li>
              );
            })}
          </ul>
          <section className="ax-guardrail-funnel__panel" aria-live="polite" aria-labelledby={`${uid}p`} style={{ "--c": tone(now) } as CSSProperties}>
            <h4 id={`${uid}p`}><i /><span className="ax-cut" title={now.label}>{now.label}</span><span>{caught(now) || `${say(num(now.passed))} through`}</span></h4>
            <ul key={now.id}>
              {now.examples?.length ? now.examples.slice(0, 3).map((e) => (
                <li key={e.id} className="ax-guardrail-funnel__card" data-code={e.code || undefined}>
                  <p title={plain(e)}>{words(e)}</p>
                  <div>{e.logo && <span className="ax-guardrail-funnel__logo">{e.logo}</span>}<span className="ax-cut" title={e.rule}>{e.rule}</span>{e.at && <span className="ax-guardrail-funnel__at">{e.at}</span>}
                    {e.resolved ? <span className="ax-guardrail-funnel__done"><Icon name="check" size={12} strokeWidth={2.4} />{typeof e.resolved === "string" ? e.resolved : "Resolved"}</span> : e.action && <button type="button" className="ax-cut" title={e.action} onClick={() => onAction?.(now.id, e.id)}>{e.action}</button>}</div>
                </li>
              )) : now.parts?.length ? now.parts.slice(0, 3).map((p) => (
                <li key={p.id} className="ax-guardrail-funnel__part"><span className="ax-cut">{p.label}</span>{p.note && <span className="ax-guardrail-funnel__at">{p.note}</span>}<b className="ax-num">{say(p.value)}</b><i style={{ width: `${Math.min(100, (p.value / Math.max(1, total(now))) * 100)}%` }} /></li>
              )) : <li className="ax-guardrail-funnel__none">{num(now.blocked) + num(now.changed) ? "No examples kept" : "Nothing was stopped here"}</li>}
            </ul>
          </section>
        </div>
      )}
    </section>
  );
}

const css = /* css */ `
.ax-guardrail-funnel { --ui-gdfc-t-pink: var(--aui-pink, #e0559b); width: 100%; container-type: inline-size; overflow: hidden; }
.ax-guardrail-funnel__bar { display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 8px 10px 8px 14px; border-bottom: 1px solid var(--x-border); }
.ax-guardrail-funnel__bar h3 { font-size: 13px; font-weight: 600; flex: 0 1 auto; } .ax-guardrail-funnel__live { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--x-muted); } .ax-guardrail-funnel__ranges { margin-left: auto; }
.ax-guardrail-funnel__empty { padding: 28px; text-align: center; color: var(--x-muted); }
.ax-guardrail-funnel__stages { padding: 6px; }
.ax-guardrail-funnel__stages > li { display: grid; grid-template-columns: 16px minmax(0, 1fr) minmax(0, 1.15fr) 52px; align-items: center; gap: 9px; height: 48px; padding: 0 8px; border-radius: var(--x-r); cursor: pointer; transition: background-color .15s; }
.ax-guardrail-funnel__stages > li[data-now] { background: var(--x-subtle); } .ax .ax-guardrail-funnel__stages > li:focus-visible { outline-offset: -2px; } .ax-guardrail-funnel__stages > li > svg { color: var(--x-muted); }
.ax-guardrail-funnel__label { display: grid; min-width: 0; line-height: 17px; } .ax-guardrail-funnel__label > :first-child { font-weight: 500; } .ax-guardrail-funnel__label > :nth-child(2) { font-size: 12px; color: var(--x-muted); font-variant-numeric: tabular-nums; }
.ax-guardrail-funnel__stages > li[aria-selected="true"] .ax-guardrail-funnel__label > :first-child::after { content: ""; display: inline-block; width: 5px; height: 5px; border-radius: 50%; margin-left: 6px; vertical-align: 2px; background: var(--c); }
.ax-guardrail-funnel__band { position: relative; height: 48px; } .ax-guardrail-funnel__band svg { display: block; width: 100%; height: 100%; overflow: visible; animation: ax-guardrail-funnel-grow .6s calc(var(--i) * 80ms) var(--x-ease) backwards; } @keyframes ax-guardrail-funnel-grow { from { transform: scaleX(0); } }
.ax-guardrail-funnel__band :is(rect, path) { transition: x .5s var(--x-ease), width .5s var(--x-ease), d .5s var(--x-ease); }
.ax-guardrail-funnel__pass { fill: color-mix(in srgb, var(--x-blue) 26%, var(--x-surface)); } .ax-guardrail-funnel__joint { fill: color-mix(in srgb, var(--x-blue) 9%, transparent); } .ax-guardrail-funnel__out { fill: var(--c); } .ax-guardrail-funnel__mid { fill: color-mix(in srgb, var(--c) 55%, var(--x-surface)); }
.ax-guardrail-funnel__band i { position: absolute; top: 10px; height: 28px; left: 50%; translate: -50% 0; overflow: hidden; } .ax-guardrail-funnel__band i::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 55%, transparent), transparent); transform: translateX(-100%); animation: ax-guardrail-funnel-sheen 7s calc(1s + var(--i) * .35s) linear infinite; } @keyframes ax-guardrail-funnel-sheen { 18%, to { transform: translateX(100%); } }
.ax-guardrail-funnel__count { display: grid; text-align: right; line-height: 17px; font-weight: 500; } .ax-guardrail-funnel__count > :last-child { font-size: 12px; font-weight: 400; color: var(--x-muted); }
.ax-guardrail-funnel__panel { padding: 10px 14px 14px; border-top: 1px solid var(--x-border); min-width: 0; }
.ax-guardrail-funnel__panel h4 { display: flex; align-items: center; gap: 7px; height: 28px; font-size: 12px; font-weight: 500; } .ax-guardrail-funnel__panel h4 i { width: 8px; height: 8px; border-radius: 2px; background: var(--c); flex: none; } .ax-guardrail-funnel__panel h4 > :last-child { margin-left: auto; font-weight: 400; color: var(--x-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.ax-guardrail-funnel__panel ul { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 8px; height: 238px; animation: ax-guardrail-funnel-in .25s ease; } @keyframes ax-guardrail-funnel-in { from { opacity: 0; } }
.ax-guardrail-funnel__card { display: flex; flex-direction: column; justify-content: space-between; height: 74px; padding: 8px 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--x-border); font-size: 12px; line-height: 18px; min-width: 0; }
.ax-guardrail-funnel__card p { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; } .ax-guardrail-funnel__card[data-code] p { font-family: var(--x-mono); font-size: 11.500px; }
.ax-guardrail-funnel__card mark { color: inherit; border-radius: 3px; background: color-mix(in srgb, var(--c) 24%, transparent); padding: 0 2px; margin: 0 -1px; } .ax-guardrail-funnel__card mark[data-mask] { font-family: var(--x-mono); font-size: 11px; }
.ax-guardrail-funnel__card > div { display: flex; align-items: center; gap: 7px; color: var(--x-muted); height: 20px; } .ax-guardrail-funnel__logo { width: 14px; height: 14px; flex: none; } .ax-guardrail-funnel__logo > * { width: 100%; height: 100%; } .ax-guardrail-funnel__at { flex: none; color: var(--x-faint); }
.ax-guardrail-funnel__card button { position: relative; margin-left: auto; flex: none; max-width: 40%; font-weight: 500; color: var(--x-ink); padding: 0 6px; margin-right: -6px; border-radius: 4px; } .ax-guardrail-funnel__card button:hover { background: var(--x-subtle); } .ax-guardrail-funnel__done { display: flex; align-items: center; gap: 3px; margin-left: auto; color: var(--x-green); flex: none; }
.ax-guardrail-funnel__part { position: relative; display: flex; align-items: center; gap: 8px; height: 40px; font-size: 12px; box-shadow: inset 0 -1px var(--x-border); } .ax-guardrail-funnel__part b { margin-left: auto; font-weight: 500; } .ax-guardrail-funnel__part i { position: absolute; left: 0; bottom: 0; height: 2px; background: var(--c); border-radius: 1px; }
.ax-guardrail-funnel__none { font-size: 12px; color: var(--x-muted); padding: 6px 0; }
@container (min-width: 720px) { .ax-guardrail-funnel__grid { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); } .ax-guardrail-funnel__panel { border-top: 0; border-left: 1px solid var(--x-border); } }
@container (max-width: 439.9px) { .ax-guardrail-funnel__stages > li { grid-template-columns: 16px minmax(0, 1.3fr) minmax(0, .9fr) 48px; } .ax-guardrail-funnel__agent > span, .ax-guardrail-funnel__live > span:last-child, .ax-guardrail-funnel__at { display: none; } }
@media (pointer: coarse) { .ax-guardrail-funnel__card button::after { content: ""; position: absolute; inset: -10px; } }
`;
