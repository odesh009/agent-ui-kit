"use client";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { AxButton, Styles, cx, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, Tag, clamp, toneColor, useNow } from "../lib/agent";
import { Popover } from "./popover";

export type BlockedAgent = { id: string; name: string; color?: string };
export type BlockedSpan = {
  id: string;
  /** Id of the agent */
  agent: string;
  kind: "work" | "wait";
  title: string;
  start: number | Date;
  /** Left out while it runs or waits */
  end?: number | Date;
  /** The full question, in the card of a wait */
  ask?: string;
};
export type BlockedOnYouProps = {
  /** One lane each */
  agents: BlockedAgent[];
  spans: BlockedSpan[];
  /** You approved an open wait: set its end to close it. Without it the card has no buttons */
  onResolve?: (span: BlockedSpan) => void;
  /** A clock you control; without it the timeline follows real time */
  now?: number | Date;
  /** Where the timeline starts, by default the earliest span */
  from?: number | Date;
  /** Where it ends, by default a little after now */
  to?: number | Date;
  formatTime?: (t: number) => string;
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const LANE = 42, MIN = 60_000;
const PALETTE = ["blue", "purple", "teal", "orange", "gray", "green"];
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080].map((m) => m * MIN);
const clock = (t: number) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
const span = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60); return h ? `${h}h ${String(m % 60).padStart(2, "0")}m` : m ? `${m}m` : `${s}s`; };

export function BlockedOnYou({ agents: given, spans, onResolve, now: nowProp, from, to, formatTime = clock, title = "Blocked on you", className }: BlockedOnYouProps) {
  const plot = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(plot, 480);
  const [open, setOpen] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const own = useNow(nowProp === undefined);
  const agents = given.filter((a, i) => given.findIndex((o) => o.id === a.id) === i).map((a, i) => ({ ...a, tint: toneColor(a.color ?? PALETTE[i % PALETTE.length]) }));
  // Real time only after mounting, so the server draws the same picture
  const known = spans.flatMap((s) => [+s.start, s.end === undefined ? NaN : +s.end]).filter(Number.isFinite);
  const now = nowProp !== undefined ? +nowProp : mounted ? own : Math.max(...known, 0);
  const rows = spans.filter((s, i) => Number.isFinite(+s.start) && +s.start <= now && agents.some((a) => a.id === s.agent) && spans.findIndex((o) => o.id === s.id) === i).map((s) => {
    const ends = s.end !== undefined && Number.isFinite(+s.end), stop = ends ? clamp(+s.end!, +s.start, now) : now;
    return { s, a: +s.start, b: stop, live: !ends || +s.end! > now };
  });
  const start = from !== undefined && Number.isFinite(+from) ? +from : rows.length ? Math.min(...rows.map((r) => r.a)) : now - 30 * MIN;
  const stop = Math.max(start + MIN, to !== undefined && Number.isFinite(+to) ? +to : now + Math.max(MIN, (now - start) * 0.06));
  const pct = (t: number) => clamp(((t - start) / (stop - start)) * 100, 0, 100);
  const px = (a: number, b: number) => ((pct(b) - pct(a)) / 100) * width;

  const every = STEPS.find((s) => (width * s) / (stop - start) >= 62) ?? stop - start;
  const zero = new Date(start).setHours(0, 0, 0, 0), ticks: number[] = [];
  for (let t = zero + Math.ceil((start - zero) / every) * every; t < stop && ticks.length < 40; t += every) ticks.push(t);
  const pill = now >= start && now <= stop;
  const waits = rows.filter((r) => r.s.kind === "wait"), waiting = waits.filter((r) => r.live), lost = waits.reduce((sum, r) => sum + r.b - r.a, 0);
  const shown = waits.find((r) => r.s.id === open);
  const who = (id: string) => agents.find((a) => a.id === id)!;

  return (
    <section className={cx("ax ax-card ax-blocked-on-you", className)} aria-label={title}>
      <Styles id="blocked-on-you" css={css} /><AgentStyles />
      <div className="ax-blocked-on-you__head"><b className="ax-cut">{title}</b>
        <span className="ax-num ax-muted"><span role="status" data-on={waiting.length > 0 || undefined}>{waiting.length ? `${waiting.length} waiting now` : "Nothing waits"}</span>{lost > 0 && <span suppressHydrationWarning> · {span(lost)} in all</span>}</span></div>
      <div className="ax-blocked-on-you__grid">
        <ul className="ax-blocked-on-you__lanes">
          {agents.map((a) => {
            const mine = rows.filter((r) => r.s.agent === a.id), busy = mine.some((r) => r.live && r.s.kind === "work");
            return (
              <li key={a.id}>
                <div className="ax-blocked-on-you__who" title={a.name}><PixelMark id={a.id} color={a.tint} size={18} active={busy} /><span className="ax-cut">{a.name}</span></div>
                <div className="ax-blocked-on-you__lane">
                  {mine.map((r) => {
                    const w = px(r.a, r.b), wait = r.s.kind === "wait", time = span(r.b - r.a);
                    const text = w > 90 ? <><span className="ax-blocked-on-you__title ax-cut">{r.s.title}</span><span className="ax-num">{time}</span></> : w > 34 ? <span className="ax-num" title={r.s.title}>{time}</span> : null;
                    const style = { left: `${pct(r.a)}%`, width: `max(4px, ${pct(r.b) - pct(r.a)}% - 2px)`, "--tint": a.tint } as CSSProperties;
                    return wait ? (
                      <button type="button" key={r.s.id} data-live={r.live || undefined} aria-expanded={open === r.s.id} aria-haspopup="dialog" aria-label={`${a.name} ${r.live ? "waits for you" : "waited"}, ${time}: ${r.s.title}`} style={style} onClick={(e) => { anchor.current = e.currentTarget; setOpen(open === r.s.id ? null : r.s.id); }}>{text}</button>
                    ) : <div key={r.s.id} className="ax-blocked-on-you__work" data-live={r.live || undefined} style={style} title={r.s.title}>{text}<span className="ax-sr">{r.s.title}, worked {time}</span></div>;
                  })}
                </div>
              </li>
            );
          })}
        </ul>
        <div ref={plot} className="ax-blocked-on-you__plot" aria-hidden="true">
          {ticks.map((t) => <i key={t} style={{ left: `${pct(t)}%` }}>{!(pill && Math.abs(px(now, t)) < 44 && Math.abs(pct(t) - pct(now)) * width / 100 < 44) && <span className="ax-num" suppressHydrationWarning>{formatTime(t)}</span>}</i>)}
          {pill && <i data-now="" style={{ left: `${pct(now)}%` }}><span>Now</span></i>}
        </div>
        {!agents.length && <p className="ax-muted">No agents yet</p>}
      </div>
      {shown && (
        <Popover key={shown.s.id} open onClose={() => setOpen(null)} anchor={anchor as RefObject<HTMLElement>} width={Math.min(280, width + 40)} aria-label={`${who(shown.s.agent).name}: ${shown.s.title}`}>
          <div className="ax-blocked-on-you__card">
            <div><PixelMark id={shown.s.agent} color={who(shown.s.agent).tint} size={16} /><b className="ax-cut">{who(shown.s.agent).name}</b><Tag tone={shown.live ? "pink" : "green"}>{shown.live ? "Waiting" : "Resolved"}</Tag></div>
            <p>{shown.s.ask ?? shown.s.title}</p>
            <dl className="ax-num"><div><dt>Asked</dt><dd>{formatTime(shown.a)}</dd></div><div><dt>Waited</dt><dd>{span(shown.b - shown.a)}</dd></div><div><dt>Answered</dt><dd>{shown.live ? "Not yet" : formatTime(shown.b)}</dd></div></dl>
            {shown.live && onResolve && <div><AxButton tone="primary" onClick={() => { setOpen(null); onResolve(shown.s); }}>Approve</AxButton><AxButton onClick={() => setOpen(null)}>Later</AxButton></div>}
          </div>
        </Popover>
      )}
    </section>
  );
}

const css = /* css */ `
.ax-blocked-on-you { width: 100%; container-type: inline-size; --wait: var(--aui-pink, #e0559b); --side: 148px; }
.ax-blocked-on-you__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px; border-bottom: 1px solid var(--x-border); }
.ax-blocked-on-you__head b, .ax-blocked-on-you__card b { font-weight: 600; }
.ax-blocked-on-you__head > span { font-size: 12px; white-space: nowrap; }
.ax-blocked-on-you__head [data-on] { color: color-mix(in srgb, var(--wait) 75%, var(--x-ink)); font-weight: 500; }
.ax-blocked-on-you__grid { position: relative; direction: ltr; padding: 6px 14px 28px; }
.ax-blocked-on-you__lanes li { display: flex; align-items: center; height: ${LANE}px; }
.ax-blocked-on-you__who { display: flex; align-items: center; gap: 8px; width: var(--side); flex: none; padding-right: 12px; font-weight: 500; }
.ax-blocked-on-you__lane { position: relative; z-index: 1; flex: 1; height: 28px; }
.ax-blocked-on-you__lane > * { position: absolute; top: 0; display: flex; align-items: center; justify-content: space-between; gap: 6px; height: 28px; padding: 0 8px; border-radius: 6px; overflow: hidden; font-size: 11.5px; white-space: nowrap; animation: ax-blocked-on-you-in .4s var(--x-ease); transition: width .3s linear, left .3s linear; }
.ax-blocked-on-you__lane > :not(:has(.ax-num)) { padding: 0; }
.ax-blocked-on-you__lane .ax-num { opacity: .85; flex: none; }
.ax-blocked-on-you__work { background: color-mix(in srgb, var(--tint) 15%, var(--x-surface)); color: color-mix(in srgb, var(--tint) 55%, var(--x-ink)); }
.ax-blocked-on-you__work[data-live] { box-shadow: 4px 0 10px -4px var(--tint); border-top-right-radius: 2px; border-bottom-right-radius: 2px; }
.ax-blocked-on-you__work[data-live]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 35%, color-mix(in srgb, var(--tint) 22%, transparent) 50%, transparent 65%) 0 0 / 250% 100%; animation: ax-blocked-on-you-sweep 2.4s linear infinite; }
.ax-blocked-on-you__lane button { font-weight: 500; color: color-mix(in srgb, var(--wait) 55%, var(--x-ink)); background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--wait) 20%, var(--x-surface)) 0 5px, color-mix(in srgb, var(--wait) 32%, var(--x-surface)) 5px 10px); background-size: 14.142px 14.142px; }
.ax-blocked-on-you__lane button:is(:hover, [aria-expanded="true"]) { box-shadow: 0 0 0 1.5px var(--wait); }
.ax-blocked-on-you__lane button[data-live] { border-right: 2.5px solid var(--wait); border-top-right-radius: 2px; border-bottom-right-radius: 2px; box-shadow: 5px 0 12px -4px var(--wait); animation: ax-blocked-on-you-in .4s var(--x-ease), ax-blocked-on-you-march 1.2s linear infinite; }
.ax-blocked-on-you__plot { position: absolute; top: 0; bottom: 0; left: calc(var(--side) + 14px); right: 14px; pointer-events: none; }
.ax-blocked-on-you__plot i { position: absolute; top: 0; bottom: 24px; border-left: 1px solid var(--x-border); font-style: normal; }
.ax-blocked-on-you__plot i span { position: absolute; top: calc(100% + 3px); transform: translateX(-50%); font-size: 11px; line-height: 16px; color: var(--x-muted); }
.ax-blocked-on-you__plot i[data-now] { z-index: 2; border-color: var(--x-ink); }
.ax-blocked-on-you__plot i[data-now] span { padding: 0 6px; border-radius: 99px; background: var(--x-primary); color: var(--x-on-primary); font-weight: 500; }
.ax-blocked-on-you__card { display: grid; gap: 10px; }
.ax-blocked-on-you__card > div { display: flex; align-items: center; gap: 7px; }
.ax-blocked-on-you__card .ax-tag { margin-left: auto; }
.ax-blocked-on-you__card dl { display: grid; gap: 3px; font-size: 12px; }
.ax-blocked-on-you__card dl div { display: flex; justify-content: space-between; }
.ax-blocked-on-you__card dt { color: var(--x-muted); }
@keyframes ax-blocked-on-you-in { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(-12px); } }
@keyframes ax-blocked-on-you-march { to { background-position: 14.142px 0; } }
@keyframes ax-blocked-on-you-sweep { from { background-position: 100% 0; } to { background-position: -60% 0; } }
@container (max-width: 559px) { .ax-blocked-on-you__grid { --side: 30px; } .ax-blocked-on-you__who > .ax-cut, .ax-blocked-on-you__title { display: none; } }
@media (pointer: coarse) { .ax-blocked-on-you__lane button::before { content: ""; position: absolute; inset: -7px 0; } }
`;
