"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, formatCompact, formatDuration, formatMoney, roveKeys, toneColor } from "../lib/agent";
import { Fold, Icon, Live, Mark, Styles, cx, type IconName } from "../lib/core";

export type ReasonStep = {
  id: string;
  /** search, analyze, code, test, plan, write or a kind of your own */
  kind: string;
  label?: string;
  /** How long it took; leave it out on a running step and it counts on its own */
  ms?: number;
  running?: boolean;
  /** Id of the model that did it */
  model?: string;
};
export type ReasonModel = {
  id: string;
  name: string;
  logo?: ReactNode;
  effort?: "low" | "medium" | "high" | "max";
  role?: string;
  provider?: string;
  tokens?: { input?: number; output?: number };
  /** In dollars */
  cost?: number;
  /** Why it was picked */
  note?: string;
};
export type ReasonSource = { name: string; detail?: string; href?: string; logo?: ReactNode };
export type ReasonKind = { label: string; color: string; icon?: ReactNode };
export type ReasoningSummaryProps = {
  /** Every step in order, one bar segment each */
  steps: ReasonStep[];
  /** One row each; a click opens its details */
  models?: ReasonModel[];
  sources?: ReasonSource[];
  /** When there were more sources than you pass */
  sourceCount?: number;
  /** Still reasoning */
  running?: boolean;
  /** How long it will likely take, in ms */
  estimate?: number;
  /** Kinds of your own, or changes to the built-in ones */
  kinds?: Record<string, ReasonKind>;
  /** The agent behind it */
  agent?: { id: string; color?: string };
  /** Steps open from the start */
  defaultOpen?: boolean;
  className?: string;
};

const KINDS: Record<string, { label: string; color: string; icon: IconName }> = {
  search: { label: "Searching", color: "blue", icon: "search" }, analyze: { label: "Analyzing", color: "purple", icon: "bulb" },
  code: { label: "Coding", color: "amber", icon: "pencil" }, test: { label: "Testing", color: "green", icon: "check" },
  plan: { label: "Planning", color: "teal", icon: "list" }, write: { label: "Writing", color: "pink", icon: "file" },
};
const EFFORT = ["low", "medium", "high", "max"];

/** Time since each running step without `ms` was first seen */
function useElapsed(steps: ReasonStep[]) {
  const from = useRef(new Map<string, number>());
  const [now, setNow] = useState(0);
  const counting = steps.filter((s) => s.running && s.ms === undefined).map((s) => s.id).join("\n");
  useEffect(() => {
    if (!counting) return;
    const start = Date.now();
    counting.split("\n").forEach((id) => { if (!from.current.has(id)) from.current.set(id, start); });
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [counting]);
  return (s: ReasonStep) => (s.ms !== undefined ? (Number.isFinite(s.ms) && s.ms > 0 ? s.ms : 0) : Math.max(0, now - (from.current.get(s.id) ?? now)));
}

export function ReasoningSummary({ steps, models = [], sources = [], sourceCount, running = false, estimate, kinds, agent = { id: "assistant" }, defaultOpen = false, className }: ReasoningSummaryProps) {
  const [open, setOpen] = useState<string | null>(defaultOpen ? "steps" : null);
  const [hot, setHot] = useState<{ kind?: string; model?: string; step?: string } | null>(null);
  const [stops, setStops] = useState({ kind: 0, model: 0 });
  const id = useId();
  const kindList = useRef<HTMLUListElement>(null);
  const modelList = useRef<HTMLUListElement>(null);
  const time = useElapsed(steps);
  const total = steps.reduce((sum, s) => sum + time(s), 0);
  const left = running && Number.isFinite(estimate) ? Math.max(0, estimate! - total) : running ? total * 0.15 : 0;

  const kindOf = (kind: string) => {
    const own = kinds?.[kind], built = Object.hasOwn(KINDS, kind) ? KINDS[kind] : undefined;
    return { label: own?.label ?? built?.label ?? (kind || "Other"), color: toneColor(own?.color ?? built?.color ?? "gray"), icon: own?.icon ?? (built ? <Icon name={built.icon} size={13} /> : <i className="ax-reasoning-summary__square" />) };
  };
  const spent = (list: ReasonStep[]) => list.reduce((sum, s) => sum + time(s), 0);
  const used = [...new Set(steps.map((s) => s.kind))];
  const lit = (s: ReasonStep) => !hot || (hot.step ? s.id === hot.step : hot.kind !== undefined ? s.kind === hot.kind : s.model === hot.model);
  const some = (list: ReasonStep[]) => !hot || list.some(lit);
  const point = (target: typeof hot) => ({ onPointerEnter: () => setHot(target), onPointerLeave: () => setHot(null), onFocus: () => setHot(target), onBlur: () => setHot(null) });
  const toggle = (what: string) => setOpen(open === what ? null : what);
  const count = Math.max(sources.length, sourceCount ?? 0);
  const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
  // Keeps the last details in place while they fold away
  const shown = useRef<string | null>(null);
  if (open?.startsWith("model:")) shown.current = open.slice(6);
  const kindSummary = used.map((k) => `${kindOf(k).label} ${formatDuration(spent(steps.filter((s) => s.kind === k)))}`).join(", ");

  return (
    <section className={cx("ax ax-card ax-reasoning-summary", className)} aria-label="Reasoning" onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(null); } }}>
      <Styles id="reasoning-summary" css={css} /><AgentStyles />
      <header>
        <PixelMark id={agent.id} color={agent.color ?? "blue"} size={16} active={running} />
        <b className={cx(running && "ax-shimmer")}>{running ? "Reasoning" : "Reasoned"}</b>
        <span className="ax-num ax-muted">{formatDuration(total)}</span>
      </header>
      <div className="ax-reasoning-summary__bar" role="img" aria-label={kindSummary || "No steps yet"}>
        {steps.map((s, i) => (
          <span key={`${s.id}-${i}`} title={`${s.label || kindOf(s.kind).label} · ${formatDuration(time(s))}`} data-running={s.running || undefined} data-dim={!lit(s) || undefined}
            style={{ flexGrow: Math.max(time(s), total * 0.004, 1), "--tone": kindOf(s.kind).color } as CSSProperties} onPointerEnter={() => setHot({ step: s.id })} onPointerLeave={() => setHot(null)} />
        ))}
        {left > 0 && <span className="ax-reasoning-summary__left" title={estimate ? `About ${formatDuration(left)} left` : undefined} style={{ flexGrow: left }} />}
      </div>

      {used.length > 0 && <ul ref={kindList} className="ax-reasoning-summary__kinds" aria-label="Time per kind" onKeyDown={roveKeys(kindList)}>
        {used.map((k, i) => {
          const kind = kindOf(k), list = steps.filter((s) => s.kind === k), at = point({ kind: k });
          return (
            <li key={k} data-rove tabIndex={i === Math.min(stops.kind, used.length - 1) ? 0 : -1} data-dim={!some(list) || undefined} {...at} onFocus={() => { at.onFocus(); setStops({ ...stops, kind: i }); }} style={{ "--tone": kind.color } as CSSProperties}>
              <span className="ax-reasoning-summary__icon">{kind.icon}</span><span className="ax-cut" title={kind.label}>{kind.label}</span><span className="ax-num ax-muted">{formatDuration(spent(list))}</span>
            </li>
          );
        })}
      </ul>}

      {models.length > 0 && <ul ref={modelList} className="ax-reasoning-summary__models" aria-label="Models" onKeyDown={roveKeys(modelList)}>
        {models.map((m, i) => {
          const list = steps.filter((s) => s.model === m.id);
          const top = [...new Set(list.map((s) => s.kind))].sort((a, b) => spent(list.filter((s) => s.kind === b)) - spent(list.filter((s) => s.kind === a)))[0];
          const level = m.effort ? EFFORT.indexOf(m.effort) + 1 : 0;
          const key = `model:${m.id}`, at = point({ model: m.id });
          const facts = [m.provider && ["Provider", m.provider], m.tokens && ["Tokens", `${formatCompact(m.tokens.input ?? 0)} in, ${formatCompact(m.tokens.output ?? 0)} out`], m.cost !== undefined && ["Cost", formatMoney(m.cost)], m.effort && ["Effort", m.effort]].filter(Boolean) as string[][];
          return (
            <li key={`${m.id}-${i}`} data-dim={!some(list) || undefined}>
              <button type="button" data-rove tabIndex={i === Math.min(stops.model, models.length - 1) ? 0 : -1} aria-expanded={open === key} aria-controls={`${id}-m${i}`} {...at} onFocus={() => { at.onFocus(); setStops({ ...stops, model: i }); }} onClick={() => toggle(key)}
                aria-label={[m.name, m.role, formatDuration(spent(list)), m.effort && `${m.effort} effort`].filter(Boolean).join(", ")}>
                <Mark name={m.name} size={18}>{m.logo}</Mark>
                <span className="ax-cut ax-reasoning-summary__name" title={m.name}>{m.name}</span>
                {level > 0 && <span className="ax-reasoning-summary__effort" title={`${m.effort} effort`} style={{ "--tone": top ? kindOf(top).color : undefined } as CSSProperties}>{EFFORT.map((e, j) => <i key={e} data-on={j < level || undefined} />)}</span>}
                {m.role && <span className="ax-cut ax-muted ax-reasoning-summary__role" title={m.role}>{m.role}</span>}
                <span className="ax-num ax-muted ax-reasoning-summary__time">{formatDuration(spent(list))}</span>
              </button>
              <Fold open={open === key} id={`${id}-m${i}`}>
                {(open === key || shown.current === m.id) && <div className="ax-reasoning-summary__details">
                  {m.note && <p>{m.note}</p>}
                  <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="ax-num">{v}</dd></div>)}</dl>
                  {!facts.length && !m.note && <p>No details for this model.</p>}
                </div>}
              </Fold>
            </li>
          );
        })}
      </ul>}

      <footer>
        {count > 0 && <button type="button" aria-expanded={open === "sources"} aria-controls={`${id}-sources`} aria-label={plural(count, "source")} onClick={() => toggle("sources")}>
          <span className="ax-reasoning-summary__stack">{sources.slice(0, 4).map((s, i) => <Mark key={i} name={s.name} size={18}>{s.logo}</Mark>)}</span><span className="ax-num">{plural(count, "source")}</span><Icon name="chevron" size={13} />
        </button>}
        <button type="button" aria-expanded={open === "steps"} aria-controls={`${id}-steps`} onClick={() => toggle("steps")}><span className="ax-num">{plural(steps.length, "step")}</span><Icon name="chevron" size={13} /></button>
      </footer>
      <Fold open={open === "sources"} id={`${id}-sources`}>
        <ul className="ax-reasoning-summary__list">
          {sources.map((s, i) => {
            const body = <><Mark name={s.name} size={18}>{s.logo}</Mark><span className="ax-reasoning-summary__name">{s.name}</span><span className="ax-cut ax-muted" title={s.detail}>{s.detail}</span></>;
            return <li key={i}>{s.href ? <a href={s.href} target="_blank" rel="noreferrer">{body}</a> : <span>{body}</span>}</li>;
          })}
          {count > sources.length && <li className="ax-muted ax-num ax-reasoning-summary__more">and {plural(count - sources.length, "more source")}</li>}
        </ul>
      </Fold>
      <Fold open={open === "steps"} id={`${id}-steps`}>
        <ol className="ax-reasoning-summary__list">
          {!steps.length && <li className="ax-muted ax-reasoning-summary__more">No steps yet</li>}
          {steps.map((s, i) => {
            const kind = kindOf(s.kind), label = s.label || kind.label;
            return <li key={`${s.id}-${i}`} data-dim={!lit(s) || undefined} style={{ "--tone": kind.color } as CSSProperties} onPointerEnter={() => setHot({ step: s.id })} onPointerLeave={() => setHot(null)}>
              <span><span className="ax-reasoning-summary__icon">{kind.icon}</span><span className={cx("ax-cut", s.running && "ax-shimmer")} title={label}>{label}</span><span className="ax-num ax-muted ax-reasoning-summary__time">{formatDuration(time(s))}</span></span>
            </li>;
          })}
        </ol>
      </Fold>
      <Live>{!running && steps.length > 0 ? `Reasoned for ${formatDuration(total)}, ${plural(steps.length, "step")}` : ""}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-reasoning-summary { width: 100%; container-type: inline-size; padding: 12px 6px 6px; }
.ax-reasoning-summary header { display: flex; align-items: center; gap: 8px; padding: 0 8px; }
.ax-reasoning-summary header b { font-weight: 600; } .ax-reasoning-summary header .ax-num { margin-left: auto; }
.ax-reasoning-summary__bar { display: flex; gap: 2px; height: 10px; margin: 10px 8px; }
.ax-reasoning-summary__bar > span { position: relative; flex: 1 1 0; min-width: 2px; overflow: hidden; border-radius: 3px; background: var(--tone); transition: flex-grow .12s linear, opacity .2s; animation: ax-reasoning-summary-in .4s var(--x-ease); transform-origin: left; }
.ax-reasoning-summary__bar > .ax-reasoning-summary__left { background: var(--x-subtle); }
.ax-reasoning-summary__bar > [data-running]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 55%, transparent), transparent); animation: ax-reasoning-summary-sheen 1.5s ease-in-out infinite; }
.ax-reasoning-summary [data-dim] { opacity: .3; }
.ax-reasoning-summary__kinds { display: grid; grid-template-columns: 1fr 1fr; gap: 0 8px; }
.ax-reasoning-summary__kinds li { display: flex; align-items: center; gap: 8px; min-width: 0; height: 28px; padding: 0 8px; border-radius: var(--x-r); transition: opacity .2s; animation: ax-reasoning-summary-grow .3s var(--x-ease); }
.ax-reasoning-summary__kinds li > .ax-num { margin-left: auto; font-size: 12px; }
.ax-reasoning-summary__icon { display: grid; place-items: center; flex: none; width: 18px; height: 18px; border-radius: 5px; color: var(--tone); background: color-mix(in srgb, var(--tone) 13%, transparent); }
.ax-reasoning-summary__square { width: 7px; height: 7px; border-radius: 2px; background: currentColor; }
.ax-reasoning-summary__models { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--x-border); }
.ax-reasoning-summary__models li { transition: opacity .2s; }
.ax-reasoning-summary__models button { display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 8px; border-radius: var(--x-r); }
.ax-reasoning-summary :is(button, a):hover { background: var(--x-subtle); }
.ax-reasoning-summary__name { font-weight: 500; white-space: nowrap; }
.ax-reasoning-summary__models .ax-reasoning-summary__name { flex-shrink: 1; }
.ax-reasoning-summary__effort { display: flex; align-items: flex-end; gap: 1.5px; height: 11px; flex: none; }
.ax-reasoning-summary__effort i { width: 3px; border-radius: 1px; background: var(--x-border2); }
.ax-reasoning-summary__effort i:nth-child(1) { height: 5px; } .ax-reasoning-summary__effort i:nth-child(2) { height: 7px; } .ax-reasoning-summary__effort i:nth-child(3) { height: 9px; } .ax-reasoning-summary__effort i:nth-child(4) { height: 11px; }
.ax-reasoning-summary__effort i[data-on] { background: var(--tone, var(--x-muted)); }
.ax-reasoning-summary__role { flex: 0 50 auto; font-size: 12px; }
.ax-reasoning-summary__time { margin-left: auto; padding-left: 8px; font-size: 12px; flex: none; }
.ax-reasoning-summary__details { margin: 2px 8px 8px 34px; font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-reasoning-summary__details dl { display: flex; flex-wrap: wrap; gap: 4px 20px; margin-top: 4px; }
.ax-reasoning-summary__details dt { color: var(--x-faint); } .ax-reasoning-summary__details dd { color: var(--x-ink); text-transform: capitalize; }
.ax-reasoning-summary footer { display: flex; justify-content: space-between; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--x-border); }
.ax-reasoning-summary footer button { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px; border-radius: var(--x-r); font-size: 12px; color: var(--x-muted); }
.ax-reasoning-summary footer button:last-child { margin-left: auto; }
.ax-reasoning-summary footer svg { transition: transform .2s var(--x-ease); } .ax-reasoning-summary footer [aria-expanded="true"] > svg { transform: rotate(180deg); }
.ax-reasoning-summary__stack { display: flex; } .ax-reasoning-summary__stack > * { box-shadow: 0 0 0 2px var(--x-surface); background-color: var(--x-surface); background-image: linear-gradient(color-mix(in srgb, var(--tint) 14%, transparent) 0 0); } .ax-reasoning-summary__stack > * + * { margin-left: -5px; }
.ax-reasoning-summary__list { padding: 4px 0; }
.ax-reasoning-summary__list li { transition: opacity .2s; }
.ax-reasoning-summary__list li > * { display: flex; align-items: center; gap: 8px; min-height: 28px; padding: 0 8px; border-radius: var(--x-r); font-size: 12px; }
.ax-reasoning-summary__list .ax-reasoning-summary__more { padding: 4px 8px; font-size: 12px; }
@keyframes ax-reasoning-summary-in { from { transform: scaleX(0); } }
@keyframes ax-reasoning-summary-grow { from { height: 0; opacity: 0; } }
@keyframes ax-reasoning-summary-sheen { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@container (max-width: 340px) { .ax-reasoning-summary__role { display: none; } }
@media (pointer: coarse) { .ax-reasoning-summary__models button, .ax-reasoning-summary footer button { height: 40px; } }
`;
