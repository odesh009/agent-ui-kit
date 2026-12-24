"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { AxButton, Icon, Live, Styles, cx } from "../lib/core";
import { AgentStyles, PixelMark, Tag, formatDuration, roveKeys, toneColor } from "../lib/agent";
import { Popover } from "./popover";

export type SeqParticipant = {
  id: string;
  name: string;
  /** A person gets a full mark in ink, a tool its logo */
  kind?: "person" | "agent" | "tool";
  logo?: ReactNode;
  color?: string;
  model?: string;
  /** One line on what it does, in its card */
  description?: string;
};
export type SeqMessage = {
  id: string;
  from: string;
  to: string;
  label: string;
  /** A call keeps the receiver working until a reply names it in `replyTo` */
  kind?: "call" | "reply";
  replyTo?: string;
  status?: "failed" | "waiting";
  /** Milliseconds since the run started */
  at?: number;
  /** Neighbours with the same frame share one box: "par", "retry", "loop ×3" */
  frame?: string;
  /** What exactly went along, in its card */
  detail?: string;
};
export type AgentSequenceProps = {
  /** One column each, left to right */
  participants: SeqParticipant[];
  /** In order, top to bottom */
  messages: SeqMessage[];
  title?: string;
  /** false once the run is over */
  running?: boolean;
  /** The time gutter; by default it shows when a message has a time or none came in yet */
  times?: boolean;
  /** A message's card opened, or null when it closed */
  onSelect?: (message: SeqMessage | null) => void;
  formatTime?: (ms: number) => string;
  /** Extra class on the root */
  className?: string;
};

const ROW = 46, TOP = 12;
const PALETTE = ["blue", "purple", "teal", "orange", "pink", "green"];
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return s < 3600 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
};
const known = (at?: number): at is number => typeof at === "number" && Number.isFinite(at);

export function AgentSequence({ participants, messages, title, running = true, times, onSelect, formatTime = clock, className }: AgentSequenceProps) {
  const [open, setOpen] = useState<{ type: "p" | "m"; key: string } | null>(null);
  const [focus, setFocus] = useState(0);
  const [edge, setEdge] = useState({ left: false, right: false });
  const [news, setNews] = useState("");
  const anchor = useRef<HTMLElement | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const last = useRef<string | undefined>(undefined);

  const { people, index, rows, bars, frames, height } = useMemo(() => layout(participants, messages), [participants, messages]);
  const n = Math.max(1, people.length);
  const mid = (i: number) => ((i + 0.5) / n) * 100;
  const color = (i: number) => people[i].tint;
  const working = new Set(running ? bars.filter((b) => b.open).map((b) => b.col) : []);
  const busy = people.filter((p, i) => working.has(i) && p.kind !== "tool" && p.kind !== "person").length;
  const failed = rows.filter((r) => r.m.status === "failed").length;
  const stamps = rows.map((r) => r.m.at).filter(known);
  const gutter = times ?? (!rows.length || stamps.length > 0);
  const total = stamps.reduce((max, at) => Math.max(max, at), 0);
  const wide = gutter && total >= 3_600_000;
  const say = (r: Row) => `${people[r.a].name} to ${r.a === r.b ? "itself" : people[r.b].name}: ${r.m.label || "no text"}${r.m.kind === "reply" ? ", reply" : ""}${r.m.status ? `, ${r.m.status === "failed" ? "Failed" : "Waiting for you"}` : ""}${known(r.m.at) ? `, ${formatTime(Math.max(0, r.m.at))}` : ""}`;

  const newest = rows[rows.length - 1];
  useEffect(() => {
    if (last.current !== undefined && newest && newest.key !== last.current) setNews(say(newest));
    last.current = newest?.key ?? "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newest?.key]);

  const measure = () => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 2, right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdge((old) => (old.left === left && old.right === right ? old : { left, right }));
  };
  useEffect(() => {
    measure();
    if (typeof ResizeObserver === "undefined" || !scroller.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(scroller.current);
    return () => observer.disconnect();
  }, [n]);

  const close = () => { if (open?.type === "m") onSelect?.(null); setOpen(null); };
  const toggle = (type: "p" | "m", key: string, el: HTMLElement, m?: SeqMessage) => {
    if (open?.type === type && open.key === key) return close();
    if (open?.type === "m" && !m) onSelect?.(null);
    anchor.current = el;
    setOpen({ type, key });
    if (m) onSelect?.(m);
  };
  const scrolled = () => {
    measure();
    const a = open && anchor.current?.getBoundingClientRect(), box = scroller.current?.getBoundingClientRect();
    if (a && box && (a.right < box.left || a.left > box.right)) close();
  };

  const row = open?.type === "m" ? rows.find((r) => r.key === open.key) : undefined;
  const person = open?.type === "p" ? people.find((p) => p.id === open.key) : undefined;

  return (
    <div className={cx("ax ax-card ax-agent-sequence", className)}>
      <Styles id="agent-sequence" css={css} /><AgentStyles />
      <div className="ax-agent-sequence__head">
        {title && <b className="ax-cut" title={title}>{title}</b>}
        <span className="ax-num ax-muted">
          {busy > 0 && <><span className="ax-shimmer">{busy} working</span> · </>}
          {failed > 0 && <><span className="ax-agent-sequence__bad">{failed} failed</span> · </>}
          {rows.length} message{rows.length === 1 ? "" : "s"}{stamps.length > 0 && ` · ${formatTime(total)}`}
        </span>
      </div>
      <div ref={scroller} className="ax-agent-sequence__scroll" data-left={edge.left || undefined} data-right={edge.right || undefined} onScroll={scrolled}>
        <div className="ax-agent-sequence__plane" data-gutter={gutter ? (wide ? "wide" : "") : undefined} style={{ "--n": n } as CSSProperties}>
          <div className="ax-agent-sequence__top">
            {people.map((p) => (
              <button type="button" key={p.id} aria-haspopup="dialog" aria-expanded={open?.type === "p" && open.key === p.id} title={p.name} onClick={(e) => toggle("p", p.id, e.currentTarget)}>
                <ParticipantMark p={p} active={working.has(index.get(p.id)!)} /><span className="ax-cut">{p.name}</span>
              </button>
            ))}
          </div>
          <div className="ax-agent-sequence__body" style={{ height }}>
            {frames.map((f) => (
              <div key={f.key} className="ax-agent-sequence__frame" style={{ top: f.top, height: f.height, left: `calc(${mid(f.a)}% - 26px)`, right: `calc(${100 - mid(f.b)}% - ${f.loop ? 116 : 26}px)` }}><span>{f.name}</span></div>
            ))}
            {people.map((p, i) => <i key={p.id} className="ax-agent-sequence__life" style={{ left: `${mid(i)}%` }} />)}
            {bars.map((b) => (
              <i key={b.key} className="ax-agent-sequence__bar" data-open={(b.open && running) || undefined} style={{ left: `calc(${mid(b.col)}% + ${b.depth * 4}px)`, top: b.top, height: b.height, "--tint": color(b.col) } as CSSProperties} />
            ))}
            {!rows.length && <p className="ax-agent-sequence__empty ax-muted">{running ? "Waiting for the first message" : "No messages"}</p>}
            <ol ref={list} aria-label={title ? `Messages of ${title}` : "Messages"} onKeyDown={roveKeys(list, "y")}>
              {rows.map((r, i) => {
                const { a, b, m } = r, self = a === b, flip = self && a === n - 1 && n > 1;
                const tint = m.status === "failed" ? "var(--x-red)" : m.status === "waiting" ? "var(--x-amber)" : color(people[a].kind === "tool" && people[b].kind !== "tool" ? b : a);
                const from = Math.min(mid(a), mid(b)), to = Math.max(mid(a), mid(b));
                return (
                  <li key={r.key} style={{ top: r.y, "--tint": tint } as CSSProperties} data-status={m.status}>
                    {gutter && <time className="ax-num" aria-hidden="true">{known(m.at) ? formatTime(Math.max(0, m.at)) : ""}</time>}
                    {self ? (
                      <svg className="ax-agent-sequence__loop" data-flip={flip || undefined} style={{ left: `${mid(a)}%` }} width="26" height="24" viewBox="0 0 26 24" aria-hidden="true"><path d="M5 4h9a8 8 0 010 16H7" pathLength={1} /><path className="ax-agent-sequence__tip" d="M10.500 16.500L6 20l4.500 3.500" /></svg>
                    ) : (
                      <span className="ax-agent-sequence__line" data-back={b < a || undefined} data-kind={m.kind} style={{ left: `calc(${from}% + 6px)`, width: `calc(${to - from}% - 12px)` }} aria-hidden="true">
                        <i /><svg viewBox="0 0 10 10" width="9" height="9">{m.status === "failed" ? <path d="M2 2l6 6M8 2l-6 6" /> : <path d="M3 1l5 4-5 4" />}</svg>
                      </span>
                    )}
                    <button type="button" data-rove="" data-self={self ? (flip ? "left" : "right") : undefined} data-empty={!m.label || undefined} tabIndex={i === Math.min(focus, rows.length - 1) ? 0 : -1} onFocus={() => setFocus(i)}
                      aria-haspopup="dialog" aria-expanded={row === r} aria-label={say(r)} title={m.label || undefined} style={{ left: `${self ? mid(a) : (from + to) / 2}%`, "--span": `${to - from}%` } as CSSProperties} onClick={(e) => toggle("m", r.key, e.currentTarget, m)}>
                      <span className="ax-cut">{m.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
      {(row || person) && (
        <Popover key={open!.key} open onClose={close} anchor={anchor as RefObject<HTMLElement>} side={row ? "right" : "bottom"} align={row ? "start" : "center"} width={256} aria-label={row ? say(row) : person!.name}>
          <div className="ax-agent-sequence__card">
            <div className="ax-agent-sequence__cardhead"><ParticipantMark p={row ? people[row.a] : person!} /><b className="ax-cut">{row ? people[row.a].name : person!.name}</b>
              {row && row.a !== row.b && <><Icon name="right" size={12} /><ParticipantMark p={people[row.b]} /><b className="ax-cut">{people[row.b].name}</b></>}
              {person?.model && <Tag>{person.model}</Tag>}
              <AxButton square aria-label="Close" onClick={close}><Icon name="close" size={14} /></AxButton>
            </div>
            {row ? <MessageCard row={row} rows={rows} formatTime={formatTime} /> : <PersonCard p={person!} rows={rows} col={index.get(person!.id)!} working={working.has(index.get(person!.id)!)} />}
          </div>
        </Popover>
      )}
      <Live>{news}</Live>
    </div>
  );
}

function ParticipantMark({ p, active }: { p: SeqParticipant & { tint: string }; active?: boolean }) {
  if (p.logo) return <span className="ax-agent-sequence__logo" aria-hidden="true">{p.logo}</span>;
  if (p.kind === "person") return <svg viewBox="0 0 12 12" width="16" height="16" aria-hidden="true"><path d="M2 .4v11.200M6 .4v11.200M10 .4v11.200" stroke="currentColor" strokeWidth="3.400" strokeDasharray="3.400 .5" /></svg>;
  return <PixelMark id={p.id} color={p.tint} size={16} active={active} />;
}

function MessageCard({ row: { m }, rows, formatTime }: { row: Row; rows: Row[]; formatTime: (ms: number) => string }) {
  const other = m.kind === "reply" ? rows.find((r) => r.m.id === m.replyTo)?.m : rows.find((r) => r.m.replyTo === m.id)?.m;
  const took = other && known(m.at) && known(other.at) ? Math.abs(m.at - other.at) : null;
  return (
    <>
      {m.label && <p>{m.label}</p>}
      {m.detail && <pre>{m.detail}</pre>}
      <p className="ax-agent-sequence__meta ax-num">
        {m.status && <Tag tone={m.status === "failed" ? "red" : "amber"}>{m.status === "failed" ? "Failed" : "Waiting for you"}</Tag>}
        <span>{[m.kind === "reply" ? "Reply" : "Call", known(m.at) && `at ${formatTime(Math.max(0, m.at))}`, took !== null && `${m.kind === "reply" ? "took" : "answered in"} ${formatDuration(took)}`].filter(Boolean).join(" · ")}</span>
      </p>
    </>
  );
}
function PersonCard({ p, rows, col, working }: { p: SeqParticipant; rows: Row[]; col: number; working: boolean }) {
  const sent = rows.filter((r) => r.a === col).length, got = rows.filter((r) => r.b === col && r.a !== col).length;
  return <>{p.description && <p>{p.description}</p>}<p className="ax-agent-sequence__meta ax-num"><span>{working ? "Working · " : ""}{sent} sent · {got} received</span></p></>;
}

type Row = { m: SeqMessage; key: string; a: number; b: number; y: number };
/** Rows and frames only ever grow downwards: a new message moves nothing above it */
function layout(participants: SeqParticipant[], messages: SeqMessage[]) {
  const index = new Map<string, number>();
  const people: (SeqParticipant & { tint: string })[] = [];
  let agents = 0;
  for (const p of participants) {
    if (index.has(p.id)) continue;
    index.set(p.id, people.length);
    const tint = p.color ?? (p.kind === "person" ? "var(--x-ink)" : p.kind === "tool" ? "gray" : PALETTE[agents++ % PALETTE.length]);
    people.push({ ...p, tint: toneColor(tint) });
  }
  const rows: Row[] = [], seen = new Map<string, number>();
  const frames: { key: string; name: string; top: number; height: number; a: number; b: number; loop: boolean }[] = [];
  let y = TOP, current: (typeof frames)[number] | null = null;
  for (const m of messages) {
    const a = index.get(m.from), b = index.get(m.to);
    if (a === undefined || b === undefined) continue;
    if (current && m.frame !== current.name) { y += 14; current = null; }
    if (m.frame && !current) { frames.push((current = { key: `${m.frame}-${m.id}-${rows.length}`, name: m.frame, top: y, height: 0, a: people.length, b: 0, loop: false })); y += 22; }
    const nth = seen.get(m.id) ?? 0;
    seen.set(m.id, nth + 1);
    rows.push({ m, key: nth ? `${m.id}~${nth}` : m.id, a, b, y });
    y += ROW;
    if (current) { current.height = y - current.top + 4; current.a = Math.min(current.a, a, b); current.b = Math.max(current.b, a, b); if (a === b && b === current.b && b < people.length - 1) current.loop = true; }
  }
  const height = y + (current ? 24 : 18);
  const bars: { key: string; col: number; top: number; height: number; open: boolean; depth: number }[] = [];
  rows.forEach((r, i) => {
    if (r.m.kind === "reply" || r.a === r.b || r.m.status === "failed" || people[r.b].kind === "person") return;
    const end = rows.slice(i + 1).find((o) => o.m.kind === "reply" && o.m.replyTo === r.m.id);
    const top = r.y + 32, bottom = end ? end.y + 32 : height;
    const depth = bars.filter((b) => b.col === r.b && b.top < top && b.top + b.height > top).length;
    bars.push({ key: r.key, col: r.b, top, height: Math.max(8, bottom - top), open: !end, depth });
  });
  return { people, index, rows, bars, frames, height };
}

const css = /* css */ `
.ax-agent-sequence { container-type: inline-size; width: 100%; overflow: hidden; }
.ax-agent-sequence__head { display: flex; align-items: center; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; padding: 10px 14px; border-bottom: 1px solid var(--x-border); }
.ax-agent-sequence__head b, .ax-agent-sequence__cardhead b { font-weight: 600; }
.ax-agent-sequence__head > span { font-size: 12px; margin-inline-start: auto; }
.ax-agent-sequence__bad { color: var(--x-danger); }
.ax-agent-sequence__scroll { overflow-x: auto; overflow-y: hidden; --l: 0px; --r: 0px; scrollbar-width: thin; mask-image: linear-gradient(90deg, transparent, #000 var(--l), #000 calc(100% - var(--r)), transparent); }
.ax-agent-sequence__scroll[data-left] { --l: 28px; }
.ax-agent-sequence__scroll[data-right] { --r: 28px; }
.ax-agent-sequence__plane { --col: 104px; --gut: 0px; position: relative; min-width: calc(var(--gut) + var(--n) * var(--col)); padding-left: var(--gut); }
.ax-agent-sequence__plane[data-gutter] { --gut: 48px; }
.ax-agent-sequence__plane[data-gutter="wide"] { --gut: 64px; }
.ax-agent-sequence__top { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); padding-top: 10px; }
.ax-agent-sequence__top button { position: relative; justify-self: center; display: flex; align-items: center; gap: 6px; max-width: calc(100% - 8px); height: 28px; padding: 0 9px 0 7px; border-radius: 99px; background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 12px; font-weight: 500; }
.ax-agent-sequence__top button:is(:hover, [aria-expanded="true"]) { background: var(--x-subtle); }
.ax-agent-sequence__logo { display: grid; place-items: center; width: 16px; height: 16px; flex: none; }
.ax-agent-sequence__logo > * { max-width: 100%; max-height: 100%; }
.ax-agent-sequence__body { position: relative; }
.ax-agent-sequence__life { position: absolute; top: 4px; bottom: 0; width: 0; border-left: 1px dashed var(--x-border2); }
.ax-agent-sequence__bar { position: absolute; width: 6px; margin-left: -3px; border-radius: 3px; overflow: hidden; background: color-mix(in srgb, var(--tint) 38%, var(--x-surface)); transform-origin: top; animation: ax-agent-sequence-grow .4s .25s var(--x-ease) both; transition: height .35s var(--x-ease); }
.ax-agent-sequence__bar[data-open] { border-radius: 3px 3px 0 0; }
.ax-agent-sequence__bar[data-open]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(transparent, var(--tint), transparent) 0 0 / 100% 70px no-repeat; animation: ax-agent-sequence-sweep 2.2s linear infinite; }
.ax-agent-sequence__frame { position: absolute; border: 1px solid var(--x-border2); border-radius: 8px; background: var(--x-surface); }
.ax-agent-sequence__frame span { position: absolute; z-index: 1; top: -1px; left: -1px; padding: 0 7px; border-radius: 8px 0 6px; background: var(--x-subtle); border: 1px solid var(--x-border2); color: var(--x-muted); font-size: 11px; line-height: 17px; font-weight: 500; white-space: nowrap; }
.ax-agent-sequence li { position: absolute; left: 0; right: 0; height: ${ROW}px; border-radius: 6px; }
.ax-agent-sequence li:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); }
.ax-agent-sequence li:has(:focus-visible) { box-shadow: inset 0 0 0 2px var(--x-focus); }
.ax-agent-sequence time { position: absolute; right: 100%; top: 22px; width: var(--gut); padding-right: 8px; text-align: right; font-size: 11px; line-height: 20px; color: var(--x-muted); }
.ax-agent-sequence li button:focus-visible { outline: 0; }
.ax-agent-sequence li button { position: absolute; top: 5px; height: 18px; max-width: max(var(--span) + 24px, 96px); padding: 0 6px; border-radius: 5px; transform: translateX(-50%); background: color-mix(in srgb, var(--tint) 13%, var(--x-surface)); color: color-mix(in srgb, var(--tint) 70%, var(--x-ink)); font-size: 11.5px; line-height: 18px; font-weight: 500; animation: ax-agent-sequence-tag .35s .12s var(--x-ease) both; }
.ax-agent-sequence li button > span { position: static; display: block; }
.ax-agent-sequence li button::after { content: ""; position: absolute; inset: -5px -40px -${ROW - 23}px; }
.ax-agent-sequence li button[data-empty] { opacity: 0; width: 40px; }
.ax-agent-sequence li button[data-self] { top: 23px; max-width: 150px; transform: translateX(32px); animation: none; }
.ax-agent-sequence li button[data-self="left"] { transform: translateX(calc(-100% - 32px)); }
.ax-agent-sequence__line { position: absolute; top: 31px; height: 2px; color: var(--tint); }
.ax-agent-sequence__line[data-back] { transform: scaleX(-1); }
.ax-agent-sequence__line i { position: absolute; inset: 0 2px 0 0; background: linear-gradient(90deg, color-mix(in srgb, var(--tint) 25%, transparent), var(--tint)); height: 1.5px; animation: ax-agent-sequence-draw .5s var(--x-ease) both; }
.ax-agent-sequence__line[data-kind="reply"] i { mask-image: repeating-linear-gradient(90deg, #000 0 5px, transparent 5px 9px); }
.ax-agent-sequence__line::before { content: ""; position: absolute; top: -3px; left: calc(100% - 8px); width: 8px; height: 8px; border-radius: 50%; background: var(--tint); filter: blur(2px); opacity: 0; animation: ax-agent-sequence-tip .5s var(--x-ease); }
.ax-agent-sequence__line::after { content: ""; position: absolute; top: -5px; right: -6px; width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid var(--tint); opacity: 0; animation: ax-agent-sequence-ring .5s .4s ease-out; }
.ax-agent-sequence__line svg { position: absolute; right: -1px; top: -3.700px; }
.ax-agent-sequence li svg path { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.ax-agent-sequence__loop { position: absolute; top: 19px; color: var(--tint); }
.ax-agent-sequence__loop[data-flip] { transform: translateX(-100%) scaleX(-1); }
.ax-agent-sequence__loop path:first-child { stroke-dasharray: 1; animation: ax-agent-sequence-loop .5s var(--x-ease) both; }
.ax-agent-sequence__empty { position: absolute; inset: 6px 0 auto; text-align: center; font-size: 12px; }
.ax-agent-sequence__card { display: grid; gap: 8px; }
.ax-agent-sequence__card p { overflow-wrap: anywhere; }
.ax-agent-sequence__cardhead { display: flex; align-items: center; gap: 6px; }
.ax-agent-sequence__cardhead > :last-child { margin: -4px -6px -4px auto; }
.ax-agent-sequence__cardhead > svg { flex: none; }
.ax-agent-sequence__card pre { margin: 0; padding: 8px; border-radius: 6px; background: var(--x-subtle); font: 11.5px/17px var(--x-mono); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 160px; overflow: auto; }
.ax-agent-sequence__meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; font-size: 12px; color: var(--x-muted); }
@keyframes ax-agent-sequence-grow { from { transform: scaleY(0); } }
@keyframes ax-agent-sequence-sweep { from { background-position: 0 -70px; } to { background-position: 0 calc(100% + 70px); } }
@keyframes ax-agent-sequence-tag { from { opacity: 0; transform: translate(-50%, 5px); } }
@keyframes ax-agent-sequence-draw { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
@keyframes ax-agent-sequence-tip { from { left: 0; opacity: 1; } 70% { opacity: 1; } }
@keyframes ax-agent-sequence-ring { from { transform: scale(.3); opacity: .8; } to { transform: scale(1.5); opacity: 0; } }
@keyframes ax-agent-sequence-loop { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@container (max-width: 480px) { .ax-agent-sequence__plane { --col: 88px; } .ax-agent-sequence__plane[data-gutter] { --gut: 38px; } .ax-agent-sequence__plane[data-gutter="wide"] { --gut: 54px; } .ax-agent-sequence time { font-size: 10px; padding-right: 6px; } }
@media (pointer: coarse) { .ax-agent-sequence__top button::after { content: ""; position: absolute; inset: -8px -4px; } }
`;
