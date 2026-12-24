"use client";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, toneColor } from "../lib/agent";
import { Icon, Mark, Styles, cx, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type TaintParticipant = {
  id: string;
  name: string;
  kind?: "person" | "agent" | "tool" | "source";
  /** You don't control what it says: the taint starts here */
  untrusted?: boolean;
  logo?: ReactNode;
  color?: string;
};
export type TaintMessage = {
  id: string;
  from: string;
  to: string;
  label: string;
  kind?: "call" | "reply";
  /** The call it answers; by default the last open one between the two */
  replyTo?: string;
  /** Marks it tainted whatever its sender */
  tainted?: boolean;
  /** Why the guardrail stopped it; it doesn't land */
  blocked?: string;
  /** What it carried, shown in its card */
  detail?: string;
};
export type TaintFlowProps = {
  /** A column each, in order */
  participants: TaintParticipant[];
  /** The run in order, top to bottom */
  messages: TaintMessage[];
  /** False once the run is over */
  running?: boolean;
  /** The guardrail's name in a blocked message's card */
  guard?: string;
  title?: string;
  className?: string;
};

const ROW = 46, HEAD = 46, COL = 128;
type Bar = { who: number; start: number; end: number | null; call: string; red: number | null };

/** Works out what is tainted and who is busy when */
function trace(participants: TaintParticipant[], messages: TaintMessage[]) {
  const index = new Map(participants.map((p, i) => [p.id, i] as const));
  const seen = new Set<string>();
  const steps = messages.filter((m) => index.has(m.from) && index.has(m.to) && !seen.has(m.id) && seen.add(m.id));
  const red = new Map<number, number>();
  const bars: Bar[] = [];
  const rows = steps.map((m, row) => {
    const from = index.get(m.from)!, to = index.get(m.to)!;
    const tainted = !!m.tainted || !!participants[from].untrusted || red.has(from);
    const lands = m.blocked === undefined;
    if (m.kind === "reply") {
      const bar = m.replyTo !== undefined ? bars.find((b) => b.call === m.replyTo) : bars.findLast((b) => b.end === null && b.who === from && steps.some((s) => s.id === b.call && s.from === m.to));
      if (bar && bar.end === null) bar.end = row;
    } else if (lands && from !== to) bars.push({ who: to, start: row, end: null, call: m.id, red: null });
    // Agents read what reaches them and carry it on; tools and people don't
    if (tainted && lands && participants[to].kind === "agent" && !red.has(to)) red.set(to, row);
    return { m, from, to, tainted };
  });
  // A tool that was handed taint works on it from the start; an agent's bar turns red where it read it
  for (const b of bars) { const call = rows[b.start]; b.red = participants[b.who].kind === "agent" ? red.get(b.who) ?? null : call.tainted || participants[b.who].untrusted ? b.start : null; if (b.red !== null && b.end !== null && b.red > b.end) b.red = null; }
  return { rows, red, bars };
}

export function TaintFlow({ participants, messages, running = true, guard = "Guardrail", title = "Taint flow", className }: TaintFlowProps) {
  const { rows, red, bars } = useMemo(() => trace(participants, messages), [participants, messages]);
  const [open, setOpen] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box, 640);
  const known = useRef(new Set(messages.map((m) => m.id)));
  const col = Math.max(COL, width / Math.max(1, participants.length));
  const x = (i: number) => i * col + col / 2;
  const y = (row: number) => HEAD + row * ROW + 32;
  const height = HEAD + rows.length * ROW + 26;
  const origin = rows.findIndex((r) => r.tainted), blocked = rows.filter((r) => r.m.blocked !== undefined).length, tainted = rows.filter((r) => r.tainted).length;
  const color = (p: TaintParticipant) => toneColor(p.color ?? (p.kind === "agent" ? "blue" : "gray"));
  const status = origin < 0 ? "No untrusted content reached the run" : `Taint came in at step ${origin + 1} from ${participants[rows[origin].from].name}${blocked ? ` · ${blocked} blocked` : ""}`;

  return (
    <section className={cx("ax ax-taint-flow", className)} aria-label={title}>
      <Styles id="taint-flow" css={css} /><AgentStyles />
      <header><b>{title}</b><span role="status" className="ax-num" data-bad={origin >= 0 || undefined}><Icon name={origin < 0 ? "check" : "alert"} size={13} />{status}</span></header>
      <div ref={box} className="ax-taint-flow__scroll" data-more={col * participants.length > width + 1 || undefined}>
        {!participants.length ? <p className="ax-muted ax-taint-flow__empty">Nothing ran yet.</p> : (
          <div className="ax-taint-flow__canvas" style={{ width: col * participants.length, height }}>
            <svg width={col * participants.length} height={height} aria-hidden="true">
              {participants.map((p, i) => {
                const from = red.get(i);
                return <g key={p.id}><path className="ax-taint-flow__life" d={`M${x(i)} ${HEAD - 8}V${height}`} />{from !== undefined && <path className="ax-taint-flow__life" data-red pathLength={1} d={`M${x(i)} ${y(from)}V${height}`} />}</g>;
              })}
            </svg>
            {bars.map((b) => {
              const p = participants[b.who], top = y(b.start), end = b.end === null ? height - (running ? 0 : 14) : y(b.end), cut = b.red === null ? null : Math.max(0, y(b.red) - top);
              return <span key={b.call} aria-hidden="true" className="ax-taint-flow__bar" data-live={(running && b.end === null) || undefined} style={{ left: x(b.who) - 4, top, height: Math.max(6, end - top), "--tone": color(p) } as CSSProperties}>{cut !== null && <i style={{ top: cut }} />}</span>;
            })}
            <ul className="ax-taint-flow__people" aria-label="Participants">
              {participants.map((p, i) => {
                const bad = red.has(i);
                return (
                  <li key={p.id} style={{ left: x(i), maxWidth: col - 12 }} data-bad={bad || undefined} data-untrusted={p.untrusted || undefined} title={p.name}>
                    {p.logo ? <span className="ax-taint-flow__logo">{p.logo}</span> : p.kind === "agent" ? <span className="ax-taint-flow__mark"><PixelMark id={p.id} color={p.color ?? "blue"} size={16} active={running && bars.some((b) => b.who === i && b.end === null)} />{bad && <PixelMark id={p.id} color="red" size={16} />}</span> : p.kind === "source" ? <Icon name="globe" size={15} /> : p.kind === "person" ? <Icon name="user" size={15} /> : <Mark name={p.name} size={16} />}
                    <span className="ax-cut">{p.name}</span><span className="ax-sr">{p.untrusted ? "untrusted" : bad ? "tainted" : ""}</span>
                  </li>
                );
              })}
            </ul>
            <ol aria-label="Messages">
              {rows.map(({ m, from, to, tainted: bad }, row) => {
                const self = from === to, dir = to >= from ? 1 : -1, stop = m.blocked !== undefined;
                const a = x(from) + dir * 6, b = self ? a + col * 0.45 : x(to) - dir * 6, left = Math.min(a, b), length = Math.abs(b - a);
                const state = stop ? "Blocked" : bad ? "Tainted" : "Clean", route = `${participants[from].name} to ${participants[to].name}`;
                return (
                  <li key={m.id} style={{ left, top: y(row) - 31, width: length }} data-new={!known.current.has(m.id) || undefined} data-dir={dir < 0 ? "left" : undefined} data-bad={bad || undefined} data-stop={stop || undefined}>
                    <button type="button" aria-expanded={open === m.id} aria-haspopup="dialog" aria-label={`Step ${row + 1}, ${route}: ${m.label}. ${stop ? `Blocked: ${m.blocked}` : state}`} onClick={() => setOpen(open === m.id ? null : m.id)}>
                      <span className="ax-taint-flow__tag">{bad && <i />}<span className="ax-cut">{m.label}</span></span>
                      <span className="ax-taint-flow__line" data-reply={m.kind === "reply" || undefined} />
                      {stop ? <span className="ax-taint-flow__shield"><Icon name="shield" size={13} /></span> : <span className="ax-taint-flow__head" />}
                    </button>
                    <Popover open={open === m.id} onClose={() => setOpen(null)} focusOnOpen={false} width={272} align="center" aria-label={`Step ${row + 1}: ${m.label}`}>
                      <div className="ax-taint-flow__card">
                        <div><span className="ax-muted ax-num">Step {row + 1} · {route}</span><Tag tone={stop || bad ? "red" : "green"}>{state}</Tag></div>
                        <b>{m.label}</b>
                        {stop && <p><strong>{guard}</strong> stopped it: {m.blocked}</p>}
                        {!stop && bad && <p className="ax-muted">{row === origin ? "The taint starts here." : participants[from].untrusted ? "It comes from a source you don't control." : `${participants[from].name} read tainted content before.`}</p>}
                        {m.detail && <pre>{m.detail}</pre>}
                      </div>
                    </Popover>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>
      {tainted > 0 && <footer className="ax-muted ax-num">{tainted} of {rows.length} messages tainted</footer>}
    </section>
  );
}

const css = /* css */ `
.ax-taint-flow { width: 100%; container-type: inline-size; --bad: var(--x-red); }
.ax-taint-flow header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 12px; margin-bottom: 12px; } .ax-taint-flow header b { font-weight: 600; } .ax-taint-flow header [role="status"] { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--x-muted); } .ax-taint-flow header [data-bad] { color: var(--x-danger); }
.ax-taint-flow footer { margin-top: 8px; font-size: 12px; } .ax-taint-flow__empty { padding: 28px; text-align: center; }
.ax-taint-flow__scroll { padding-top: 2px; overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-taint-flow__scroll[data-more] { -webkit-mask: linear-gradient(90deg, #000 calc(100% - 32px), transparent); mask: linear-gradient(90deg, #000 calc(100% - 32px), transparent); padding-right: 24px; }
.ax-taint-flow__canvas { position: relative; transition: height .4s var(--x-ease); } .ax-taint-flow__canvas > svg { position: absolute; inset: 0; }
.ax-taint-flow__life { fill: none; stroke: var(--x-border2); stroke-width: 1; } .ax-taint-flow__life[data-red] { stroke: var(--bad); stroke-width: 1.5; opacity: .55; stroke-dasharray: 1; animation: ax-taint-flow-life .8s var(--x-ease) .3s backwards; }
.ax-taint-flow__people li { position: absolute; top: 0; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px 0 8px; border-radius: 9px; background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 12px; font-weight: 500; transition: box-shadow .3s .4s; } .ax-taint-flow__people li > svg { flex: none; color: var(--x-muted); }
.ax-taint-flow__people li:is([data-bad], [data-untrusted]) { box-shadow: 0 0 0 1px color-mix(in srgb, var(--bad) 50%, transparent); } .ax-taint-flow__people li[data-untrusted] > svg { color: var(--bad); }
.ax-taint-flow__logo { display: grid; width: 16px; height: 16px; flex: none; } .ax-taint-flow__mark { position: relative; flex: none; } .ax-taint-flow__mark > svg + svg { position: absolute; inset: 0; background: var(--x-surface); animation: ax-taint-flow-turn .7s steps(3) .4s backwards; }
.ax-taint-flow__bar { position: absolute; width: 8px; border-radius: 4px; overflow: hidden; background: color-mix(in srgb, var(--tone) 42%, var(--x-surface)); transition: height .4s var(--x-ease); animation: ax-taint-flow-down .4s var(--x-ease); } .ax-taint-flow__bar i { position: absolute; left: 0; right: 0; bottom: 0; background: var(--bad); animation: ax-taint-flow-down .6s var(--x-ease) .3s backwards; }
.ax-taint-flow__bar[data-live]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(transparent, color-mix(in srgb, var(--x-surface) 75%, transparent), transparent); animation: ax-taint-flow-sweep 1.8s ease-in-out infinite; }
.ax-taint-flow ol li { position: absolute; --line: var(--x-faint); } .ax-taint-flow ol li[data-bad] { --line: var(--bad); }
.ax-taint-flow ol button { position: relative; display: block; width: 100%; height: 38px; border-radius: 6px; } .ax-taint-flow ol button:hover .ax-taint-flow__tag { background: var(--x-subtle); }
.ax-taint-flow__tag { display: flex; align-items: center; gap: 5px; width: fit-content; max-width: 100%; height: 22px; margin: 2px auto 0; padding: 0 6px; border-radius: 5px; font-size: 12px; transition: background-color .15s; } .ax-taint-flow__tag i { width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--bad); } [data-bad] .ax-taint-flow__tag { color: var(--x-danger); } [data-stop] .ax-taint-flow__tag .ax-cut { text-decoration: line-through; }
.ax-taint-flow__line { position: absolute; left: 0; right: 0; top: 30px; height: 0; border-top: 1.5px solid var(--line); } .ax-taint-flow__line[data-reply] { border-top-style: dashed; } [data-stop] .ax-taint-flow__line { right: 22px; } [data-stop][data-dir="left"] .ax-taint-flow__line { right: 0; left: 22px; }
[data-new] .ax-taint-flow__line { animation: ax-taint-flow-across .4s var(--x-ease); } [data-new][data-dir="left"] .ax-taint-flow__line { animation-name: ax-taint-flow-back; } [data-new] .ax-taint-flow__tag { animation: ax-in .35s var(--x-ease); }
.ax-taint-flow__head { position: absolute; right: 0; top: 27px; width: 7px; height: 7px; border: solid var(--line); border-width: 1.5px 1.5px 0 0; transform: rotate(45deg); } [data-dir="left"] .ax-taint-flow__head { right: auto; left: 0; transform: rotate(-135deg); }
[data-new] .ax-taint-flow__head::after { content: ""; position: absolute; inset: -5px; border-radius: 50%; background: var(--line); opacity: 0; animation: ax-taint-flow-ripple .5s ease-out .35s; }
.ax-taint-flow__shield { position: absolute; right: 0; top: 19px; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 7px; color: var(--x-surface); background: var(--bad); } [data-dir="left"] .ax-taint-flow__shield { right: auto; left: 0; } [data-new] .ax-taint-flow__shield { animation: ax-taint-flow-bump .35s var(--x-ease) .3s backwards; }
.ax-taint-flow__card { display: grid; gap: 5px; font-size: 12px; line-height: 18px; } .ax-taint-flow__card > div { display: flex; justify-content: space-between; align-items: center; gap: 8px; } .ax-taint-flow__card b { font-size: 13px; font-weight: 600; overflow-wrap: anywhere; } .ax-taint-flow__card p { margin: 0; } .ax-taint-flow__card pre { margin: 3px 0 0; padding: 7px 9px; border-radius: 7px; background: var(--x-subtle); font: 11.5px/17px var(--x-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
@keyframes ax-taint-flow-life { from { stroke-dashoffset: 1; } }
@keyframes ax-taint-flow-down { from { clip-path: inset(0 0 100%); } to { clip-path: inset(0); } }
@keyframes ax-taint-flow-sweep { from { transform: translateY(-100%); } to { transform: translateY(100%); } }
@keyframes ax-taint-flow-turn { from { clip-path: inset(0 0 100%); } to { clip-path: inset(0); } }
@keyframes ax-taint-flow-across { from { clip-path: inset(-3px 100% -3px 0); } to { clip-path: inset(-3px 0); } }
@keyframes ax-taint-flow-back { from { clip-path: inset(-3px 0 -3px 100%); } to { clip-path: inset(-3px 0); } }
@keyframes ax-taint-flow-ripple { from { opacity: .5; transform: scale(.4); } to { opacity: 0; transform: scale(1.8); } }
@keyframes ax-taint-flow-bump { from { transform: translateX(-10px) scale(.7); opacity: 0; } 60% { transform: translateX(3px) scale(1.1); } }
@media (prefers-reduced-motion: reduce) { .ax-taint-flow__bar[data-live]::after { display: none; } }
`;
