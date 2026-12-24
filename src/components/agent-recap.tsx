"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { AgentStyles, Tag, clamp } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useReducedMotion, useWidth } from "../lib/core";

export type RecapEvent = {
  id: string;
  at: Date | string | number;
  kind: "needs" | "failed" | "done";
  title: string;
  detail?: string;
  logo?: ReactNode;
  /** Many small things in one card; also makes its peak taller */
  count?: number;
  /** The main button's word: Approve, or Retry for a failed one */
  action?: string;
  /** Its past tense, "Approved" */
  doneLabel?: string;
};
export type AgentRecapProps = {
  /** Everything that happened, in any order */
  events: RecapEvent[];
  /** When the person left */
  since: Date | string | number;
  /** Now, when left out */
  until?: Date | string | number;
  /** A returned promise shows the card working until it settles; a rejected one puts the card back */
  onAction?: (event: RecapEvent, action: "primary" | "review") => void | Promise<unknown>;
  /** Adds Undo to acted-on and done cards */
  onUndo?: (event: RecapEvent) => void;
  /** Adds Redo after an undo */
  onRedo?: (event: RecapEvent) => void;
  /** Cards per lane at most; every lane keeps room for them */
  limit?: number;
  /** How long the time away replays when it opens, in ms; 0 shows everything at once */
  replay?: number;
  title?: string;
  locale?: string;
  className?: string;
};

type State = "busy" | "acted" | "undone";
const LANES = { needs: ["Needs you", "alert", "Nothing needs you"], failed: ["Failed", "close", "Nothing failed"], done: ["Done", "check", "Nothing finished"] } as const;
const H = 84, BASE = 66;
const ms = (d: Date | string | number) => new Date(d).getTime();

export function AgentRecap({ events, since, until, onAction, onUndo, onRedo, limit = 3, replay = 1800, title = "While you were away", locale = "en-US", className }: AgentRecapProps) {
  const uid = useId();
  const chart = useRef<HTMLDivElement>(null), root = useRef<HTMLElement>(null);
  const W = Math.max(100, useWidth(chart, 640)), reduced = useReducedMotion();
  const list = events.filter((e, i) => !Number.isNaN(ms(e.at)) && events.findIndex((o) => o.id === e.id) === i).sort((a, b) => ms(a.at) - ms(b.at));
  const [opened, setOpened] = useState<number | null>(null);
  useEffect(() => setOpened(Date.now()), []);
  const from = Number.isNaN(ms(since)) ? (list[0] ? ms(list[0].at) : 0) : ms(since), last = list.length ? ms(list[list.length - 1].at) : from, end = Math.max(from + 60_000, until !== undefined && !Number.isNaN(ms(until)) ? ms(until) : opened ?? last);
  const [p, setP] = useState(replay > 0 ? 0 : 1), [states, setStates] = useState<Record<string, State | undefined>>({}), [hot, setHot] = useState<string | null>(null), [cursor, setCursor] = useState<number | null>(null), [said, setSaid] = useState("");

  useEffect(() => {
    if (reduced || !(replay > 0)) return setP(1);
    let frame = 0, start = 0; const run = (t: number) => { start ||= t; const k = Math.min(1, (t - start) / replay); setP(k); if (k < 1) frame = requestAnimationFrame(run); };
    frame = requestAnimationFrame(run); return () => cancelAnimationFrame(frame);
  }, [replay, reduced]);

  const x = (e: RecapEvent) => 6 + clamp((ms(e.at) - from) / (end - from), 0, 1) * (W - 12);
  const height = (e: RecapEvent) => clamp((e.kind === "done" ? 16 : 27) + Math.log2(Math.max(1, e.count ?? 1)) * 4.5, 14, 46);
  const wide = clamp(W / 46, 6, 13), hills = list.map((e) => ({ x: x(e), h: height(e) })), level = (at: number) => BASE - hills.reduce((top, h) => Math.max(top, h.h * Math.exp(-(((at - h.x) / wide) ** 2))), 0);
  const samples = Math.round(W / 3), line = Array.from({ length: samples + 1 }, (_, i) => `${i ? "L" : "M"}${((i / samples) * W).toFixed(1)} ${level((i / samples) * W).toFixed(1)}`).join("");
  const shown = (e: RecapEvent) => p >= 1 || x(e) <= p * W;
  const clock = (t: number, full = false) => new Intl.DateTimeFormat(locale, full ? { dateStyle: "full", timeStyle: "short" } : { hour: "numeric", minute: "2-digit" }).format(t);
  const hours = (end - from) / 3_600_000, away = hours >= 48 ? `${Math.round(hours / 24)} days` : hours >= 1 ? `${Math.round(hours)} ${Math.round(hours) === 1 ? "hour" : "hours"}` : `${Math.round(hours * 60)} minutes`;

  const set = (e: RecapEvent, state?: State) => setStates((s) => ({ ...s, [e.id]: state }));
  // The button that was pressed is gone afterwards, so the focus goes to the one that took its place
  const want = useRef<string | null>(null), focus = (e: RecapEvent) => { want.current = e.id; };
  useEffect(() => { if (!want.current) return; const card = root.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(want.current)}"]`); want.current = null; (card?.querySelector<HTMLElement>("[data-main]") ?? card)?.focus(); }, [states]);
  const past = (e: RecapEvent) => e.doneLabel ?? (e.kind === "failed" ? "Fixed" : "Done"), word = (e: RecapEvent) => e.action ?? (e.kind === "failed" ? "Retry" : "Approve");
  const act = async (e: RecapEvent) => {
    const result = onAction?.(e, "primary");
    if (result && typeof (result as Promise<unknown>).then === "function") { set(e, "busy"); try { await result; } catch { set(e); setSaid(`${word(e)} didn't work: ${e.title}`); focus(e); return; } }
    set(e, "acted"); setSaid(`${past(e)}: ${e.title}`); focus(e);
  };
  const undo = (e: RecapEvent) => { onUndo?.(e); set(e, e.kind === "done" ? "undone" : undefined); setSaid(`Undone: ${e.title}`); focus(e); };
  const redo = (e: RecapEvent) => { onRedo?.(e); set(e); setSaid(`Redone: ${e.title}`); focus(e); };

  const point = (ev: PointerEvent) => { const r = ev.currentTarget.getBoundingClientRect(), at = ((ev.clientX - r.left) / (r.width || 1)) * W, near = list.filter(shown).reduce<RecapEvent | null>((b, e) => (!b || Math.abs(x(e) - at) < Math.abs(x(b) - at) ? e : b), null), snap = near && Math.abs(x(near) - at) < 14 ? near : null; setHot(snap?.id ?? null); setCursor(snap ? x(snap) : clamp(at, 0, W)); };
  const hit = list.find((e) => e.id === hot);
  return (
    <section ref={root} className={cx("ax ax-agent-recap", className)} aria-labelledby={`${uid}t`}>
      <Styles id="agent-recap" css={css} /><AgentStyles />
      <header><h2 id={`${uid}t`}>{title}</h2><span className="ax-muted" suppressHydrationWarning>{away}</span></header>
      <div ref={chart} className="ax-agent-recap__chart" aria-hidden="true" onPointerMove={point} onPointerLeave={() => { setHot(null); setCursor(null); }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}>
          <defs><linearGradient id={`${uid}g`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--x-faint)" stopOpacity=".28" /><stop offset="1" stopColor="var(--x-faint)" stopOpacity="0" /></linearGradient><clipPath id={`${uid}c`}><rect width={p * W} height={H} /></clipPath></defs>
          <g clipPath={`url(#${uid}c)`}><path d={`${line}L${W} ${BASE + 6}H0Z`} fill={`url(#${uid}g)`} /><path d={line} className="ax-agent-recap__line" /></g>
          {cursor !== null && <path d={`M${cursor} 0V${BASE + 6}`} className="ax-agent-recap__cursor" />}
          {list.filter(shown).map((e) => <circle key={e.id} cx={x(e)} cy={level(x(e))} r={hot === e.id ? 5.5 : 3.5} data-kind={e.kind} />)}
        </svg>
        <span className="ax-num" suppressHydrationWarning>{clock(from)}</span><span className="ax-num" suppressHydrationWarning>{until === undefined ? "now" : clock(end)}</span>
        {cursor !== null && <span className="ax-agent-recap__tip" style={{ left: clamp(cursor, 70, Math.max(70, W - 70)) }}><b className="ax-num" suppressHydrationWarning>{clock(hit ? ms(hit.at) : from + ((cursor - 6) / (W - 12)) * (end - from))}</b>{hit && ` ${hit.title}`}</span>}
      </div>
      <div className="ax-agent-recap__board">
        {(["needs", "failed", "done"] as const).map((kind) => { const all = list.filter((e) => e.kind === kind), so = all.filter(shown), size = (es: RecapEvent[]) => es.length, cards = [...all].reverse().slice(0, Math.max(1, limit)), [name, icon, none] = LANES[kind];
          return <section key={kind} aria-labelledby={`${uid}${kind}`} data-kind={kind}>
            <h3 id={`${uid}${kind}`}><Icon name={icon} size={13} strokeWidth={2.1} />{name} <span className="ax-num">{size(so)}</span>{all.length > cards.length && <small className="ax-num">{all.length - cards.length} more</small>}</h3>
            <ul style={{ "--n": Math.max(1, limit) } as CSSProperties}>
              {!all.length && <li className="ax-agent-recap__none">{none}</li>}
              {cards.map((e) => { const s = states[e.id], act1 = kind !== "done" && !s, tag = s === "busy" ? "Working" : s === "acted" ? past(e) : s === "undone" ? "Undone" : kind === "done" ? past(e) : null;
                return <li key={e.id} data-card={e.id} tabIndex={-1} data-hot={hot === e.id || undefined} data-state={s} data-shown={shown(e) || undefined} onPointerEnter={() => setHot(e.id)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(e.id)} onBlur={() => setHot(null)}>
                  <div className="ax-agent-recap__title">{e.logo && <span>{e.logo}</span>}<b className="ax-cut" title={e.title}>{e.title}</b>{(e.count ?? 1) > 1 && <span className="ax-num ax-agent-recap__count">{e.count!.toLocaleString(locale)}</span>}</div>
                  <p className="ax-cut" title={e.detail}>{e.detail}</p>
                  <div className="ax-agent-recap__end"><time className="ax-num" dateTime={new Date(e.at).toISOString()} title={clock(ms(e.at), true)} suppressHydrationWarning>{clock(ms(e.at))}</time>{tag && <Tag key={tag} tone={s === "busy" ? "blue" : s === "undone" ? "gray" : "green"} className={s === "busy" ? "ax-agent-recap__busy" : undefined}>{tag}</Tag>}
                    <span>{act1 && <><AxButton aria-label={`Review: ${e.title}`} onClick={() => onAction?.(e, "review")}>Review</AxButton><AxButton data-main tone={kind === "needs" ? "primary" : "secondary"} aria-label={`${word(e)}: ${e.title}`} onClick={() => act(e)}>{word(e)}</AxButton></>}
                      {onUndo && (s === "acted" || (kind === "done" && !s)) && <AxButton data-main aria-label={`Undo: ${e.title}`} onClick={() => undo(e)}>Undo</AxButton>}{s === "undone" && onRedo && <AxButton data-main aria-label={`Redo: ${e.title}`} onClick={() => redo(e)}>Redo</AxButton>}</span></div>
                </li>; })}
            </ul>
          </section>; })}
      </div>
      <Live>{said}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-agent-recap { display: block; width: 100%; container-type: inline-size; --needs: var(--ui-rcp-needs, var(--x-amber)); --failed: var(--ui-rcp-failed, var(--x-red)); --done: var(--ui-rcp-done, var(--x-green)); }
.ax-agent-recap > header { display: flex; align-items: baseline; gap: 9px; }
.ax-agent-recap h2 { margin: 0; font-size: 15px; line-height: 22px; font-weight: 550; }
.ax-agent-recap__chart { position: relative; margin: 6px 0 14px; touch-action: pan-y; }
.ax-agent-recap__chart svg { display: block; overflow: visible; }
.ax-agent-recap__line { fill: none; stroke: var(--x-muted); stroke-width: 1.5; stroke-linejoin: round; }
.ax-agent-recap__cursor { stroke: var(--x-border2); }
.ax-agent-recap__chart circle { stroke: var(--x-surface); stroke-width: 1.5; transition: r .2s var(--x-ease); animation: ax-agent-recap-pop .3s var(--x-ease); transform-box: fill-box; transform-origin: center; }
.ax-agent-recap [data-kind="needs"] { --tone: var(--needs); }
.ax-agent-recap [data-kind="failed"] { --tone: var(--failed); }
.ax-agent-recap [data-kind="done"] { --tone: var(--done); }
.ax-agent-recap__chart circle { fill: var(--tone); }
.ax-agent-recap__chart > .ax-num { position: absolute; bottom: -4px; left: 0; font-size: 11px; line-height: 14px; color: var(--x-muted); }
.ax-agent-recap__chart > .ax-num + .ax-num { left: auto; right: 0; }
.ax-agent-recap__tip { position: absolute; top: -8px; max-width: min(240px, 90%); padding: 3px 8px; border-radius: var(--x-rs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 17px; color: var(--x-surface); background: var(--x-ink); transform: translateX(-50%); pointer-events: none; }
.ax-agent-recap__tip b { font-weight: 550; }
.ax-agent-recap__board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.ax-agent-recap h3 { display: flex; align-items: center; gap: 6px; height: 24px; margin: 0 0 5px; font-size: 13px; font-weight: 550; }
.ax-agent-recap h3 svg { color: var(--tone); }
.ax-agent-recap h3 :is(span, small) { font-weight: 400; color: var(--x-muted); }
.ax-agent-recap h3 small { margin-left: auto; font-size: 12px; }
.ax-agent-recap__board ul { display: grid; align-content: start; gap: 8px; min-height: calc(var(--n) * 96px - 8px); }
.ax-agent-recap__board li { height: 88px; min-width: 0; padding: 9px 6px 6px 11px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); opacity: 0; transform: translateY(6px); outline: 0; transition: opacity .3s, transform .3s var(--x-ease), box-shadow .2s; }
.ax-agent-recap__board li:is([data-shown], .ax-agent-recap__none) { opacity: 1; transform: none; }
.ax-agent-recap__board li[data-hot] { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--tone) 55%, transparent); }
.ax-agent-recap__board .ax-agent-recap__none { display: grid; place-items: center; padding: 0; font-size: 12px; color: var(--x-muted); background: none; box-shadow: none; border: 1px dashed var(--x-border2); }
.ax-agent-recap__title { display: flex; align-items: center; gap: 7px; min-width: 0; padding-right: 5px; }
.ax-agent-recap__title > span:first-child { display: grid; flex: none; }
.ax-agent-recap__title b { font-weight: 550; }
.ax-agent-recap li[data-state="undone"] b { font-weight: 400; color: var(--x-muted); text-decoration: line-through; }
.ax-agent-recap__count { margin-left: auto; flex: none; font-size: 12px; color: var(--x-muted); }
.ax-agent-recap__board p { height: 18px; line-height: 18px; font-size: 12px; color: var(--x-muted); padding-right: 5px; }
.ax-agent-recap__end { display: flex; align-items: center; gap: 7px; height: 28px; margin-top: 5px; }
.ax-agent-recap__end time { font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-recap__end > .ax-tag { animation: ax-in .25s var(--x-ease); }
.ax-agent-recap__busy::before { content: ""; width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid; border-right-color: transparent; animation: ax-spin .8s linear infinite; }
.ax-agent-recap__end > span:last-child:not(.ax-tag) { display: flex; gap: 2px; margin-left: auto; }
.ax-agent-recap .ax-agent-recap__end .ax-btn { height: 26px; padding: 0 8px; font-size: 12px; }
@keyframes ax-agent-recap-pop { from { transform: scale(0); } }
@container (max-width: 639px) { .ax-agent-recap__board { grid-template-columns: minmax(0, 1fr); } .ax-agent-recap__board ul { min-height: 0; } }
`;
