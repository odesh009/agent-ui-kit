"use client";
import { useEffect, useReducer, useRef, useState, type CSSProperties } from "react";
import { AxButton, Icon, Live, Mark, Styles, cx, useLatest, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, toneColor } from "../lib/agent";
import { Popover } from "./popover";

export type PetriPlace = {
  id: string;
  label: string;
  /** Where it sits on the grid – halves are fine */
  col: number;
  row: number;
  /** The tokens it starts with */
  tokens?: number;
  /** The final place, with a check once a token arrives */
  kind?: "end";
};
export type PetriTransition = {
  id: string;
  label: string;
  col: number;
  row: number;
  /** Place ids: it fires when every one holds a token */
  inputs: string[];
  outputs: string[];
  agent?: { id: string; name: string; color?: string };
  /** Makes it a step that waits for approval */
  person?: { name: string; photo?: string };
};
export type PetriNetProps = {
  /** The run's name */
  name: string;
  places: PetriPlace[];
  transitions: PetriTransition[];
  /** Ids to fire by themselves, in order – an array fires several together. Shows Pause and Reset */
  run?: (string | string[])[];
  /** Start the run over when it's done */
  loop?: boolean;
  /** Ms a step takes its tokens and gives them on; the agent works twice as long */
  pace?: number;
  onFire?: (transitionId: string) => void;
  className?: string;
};

type Phase = "take" | "work" | "give";
type Net = { marking: Record<string, number>; active: Record<string, { key: number; phase: Phase }>; log: { key: number; id: string }[]; step: number; begun: string[]; epoch: number };
type Action = { type: "fire"; t: PetriTransition; key: number; auto?: boolean } | { type: "phase"; id: string; key: number; phase: Phase } | { type: "done"; t: PetriTransition; key: number } | { type: "next" } | { type: "reset"; marking: Record<string, number> };

const need = (ids: string[], known: Record<string, number>) => ids.reduce<Record<string, number>>((n, id) => (id in known ? { ...n, [id]: (n[id] ?? 0) + 1 } : n), {});
const canFire = (net: Net, t: PetriTransition) => !net.active[t.id] && Object.entries(need(t.inputs, net.marking)).every(([id, n]) => net.marking[id] >= n);
const move = (marking: Record<string, number>, ids: string[], by: number) => { const next = { ...marking }; ids.forEach((id) => { if (id in next) next[id] += by; }); return next; };

function reducer(net: Net, a: Action): Net {
  if (a.type === "fire") return canFire(net, a.t) ? { ...net, marking: move(net.marking, a.t.inputs, -1), active: { ...net.active, [a.t.id]: { key: a.key, phase: "take" } }, log: [...net.log.slice(-40), { key: a.key, id: a.t.id }], begun: a.auto ? [...net.begun, a.t.id] : net.begun } : net;
  if (a.type === "phase") return net.active[a.id]?.key === a.key ? { ...net, active: { ...net.active, [a.id]: { key: a.key, phase: a.phase } } } : net;
  if (a.type === "done") { if (net.active[a.t.id]?.key !== a.key) return net; const active = { ...net.active }; delete active[a.t.id]; return { ...net, active, marking: move(net.marking, a.t.outputs, 1) }; }
  if (a.type === "next") return { ...net, step: net.step + 1, begun: [] };
  return { marking: a.marking, active: {}, log: [], step: 0, begun: [], epoch: net.epoch + 1 };
}

const COL = 122, ROW = 128, W = 146, H = 92, R = 21, PAD = 14;

export function PetriNet({ name, places: givenPlaces, transitions: givenSteps, run, loop = true, pace = 650, onFire, className }: PetriNetProps) {
  const root = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(root, 760);
  const places = givenPlaces.filter((p, i) => givenPlaces.findIndex((o) => o.id === p.id) === i), steps = givenSteps.filter((t, i) => givenSteps.findIndex((o) => o.id === t.id) === i);
  const begin = () => Object.fromEntries(places.map((p) => [p.id, Number.isFinite(p.tokens) ? Math.max(0, Math.floor(p.tokens!)) : 0]));
  const [net, dispatch] = useReducer(reducer, null, () => ({ marking: begin(), active: {}, log: [], step: 0, begun: [], epoch: 0 }) as Net);
  const [playing, setPlaying] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const key = useRef(0), told = useRef(0), timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const beat = Math.max(30, Number.isFinite(pace) ? pace : 650);

  const clear = () => { timers.current.forEach(clearTimeout); timers.current.clear(); };
  const reset = () => { clear(); dispatch({ type: "reset", marking: begin() }); };
  const shape = JSON.stringify([places.map((p) => [p.id, p.tokens]), steps.map((t) => [t.id, t.inputs, t.outputs]), run]), was = useRef(shape);
  const latest = useLatest({ reset, onFire, steps, run });
  useEffect(() => { if (was.current !== shape) { was.current = shape; latest.current.reset(); } }, [shape, latest]);
  useEffect(() => { const all = timers.current; return () => { all.forEach(clearTimeout); all.clear(); }; }, []);
  useEffect(() => { net.log.forEach((f) => { if (f.key > told.current) { told.current = f.key; latest.current.onFire?.(f.id); } }); }, [net.log, latest]);

  const fire = (t: PetriTransition, auto = false) => {
    const k = ++key.current;
    const later = (ms: number, action: Action) => { const timer = setTimeout(() => { timers.current.delete(timer); dispatch(action); }, ms); timers.current.add(timer); };
    dispatch({ type: "fire", t, key: k, auto });
    later(beat, { type: "phase", id: t.id, key: k, phase: "work" }); later(beat * 3, { type: "phase", id: t.id, key: k, phase: "give" }); later(beat * 4, { type: "done", t, key: k });
  };

  // The run: fires what is next as soon as it can, a person's step a moment later
  const auto = !!run?.length, over = auto && net.step >= run!.length, idle = Object.keys(net.active).length === 0;
  const group = auto && !over ? [...new Set([run![net.step]].flat())].flatMap((id) => steps.find((t) => t.id === id) ?? []) : [], waiting = group.filter((t) => !net.begun.includes(t.id));
  const fires = useLatest(fire), ready = waiting.filter((t) => canFire(net, t)).map((t) => t.id).join("|");
  useEffect(() => {
    if (!auto || !playing) return;
    const set: ReturnType<typeof setTimeout>[] = [];
    if (over) { if (loop && idle) set.push(setTimeout(() => latest.current.reset(), beat * 4)); }
    else if (!waiting.length) set.push(setTimeout(() => dispatch({ type: "next" }), 0));
    else ready.split("|").filter(Boolean).forEach((id) => { const t = latest.current.steps.find((o) => o.id === id)!; set.push(setTimeout(() => fires.current(t, true), t.person ? beat * 5 : beat * 0.6)); });
    return () => set.forEach(clearTimeout);
  }, [auto, playing, over, loop, idle, waiting.length, ready, beat, net.step, net.epoch, fires, latest]);

  const all = [...places, ...steps], num = (n: number) => (Number.isFinite(n) ? n : 0);
  const minC = Math.min(0, ...all.map((n) => num(n.col))), minR = Math.min(0, ...all.map((n) => num(n.row))), maxC = Math.max(0, ...all.map((n) => num(n.col))), maxR = Math.max(0, ...all.map((n) => num(n.row)));
  const edge = (c: number) => (steps.some((t) => num(t.col) === c) ? W / 2 : 44), x0 = PAD + edge(minC), y0 = PAD + H / 2;
  const at = (n: { col: number; row: number }) => ({ x: x0 + (num(n.col) - minC) * COL, y: y0 + (num(n.row) - minR) * ROW });
  const w = x0 + (maxC - minC) * COL + edge(maxC) + PAD, h = y0 + (maxR - minR) * ROW + H / 2 + PAD, zoom = Math.min(1, Math.max(0.62, width / w));
  const link = (a: { x: number; y: number }, aw: number, b: { x: number; y: number }, bw: number) => {
    const x1 = a.x + aw, x2 = b.x - bw - 5;
    if (x2 >= x1) { const m = (x1 + x2) / 2; return `M${x1} ${a.y}C${m} ${a.y} ${m} ${b.y} ${x2} ${b.y}`; }
    const low = Math.max(a.y, b.y) + 62; // Back to an earlier place: around below
    return `M${x1} ${a.y}C${x1 + 40} ${a.y} ${x1 + 30} ${low} ${(x1 + x2) / 2} ${low}S${x2 - 40} ${b.y} ${x2} ${b.y}`;
  };
  const arcs = steps.flatMap((t) => { const c = at(t); return [...new Set(t.inputs)].flatMap((id) => { const p = places.find((o) => o.id === id); return p ? [{ key: `${id}>${t.id}`, t, into: true, d: link(at(p), R, c, W / 2) }] : []; }).concat([...new Set(t.outputs)].flatMap((id) => { const p = places.find((o) => o.id === id); return p ? [{ key: `${t.id}>${id}`, t, into: false, d: link(c, W / 2, at(p), R) }] : []; })); });
  const color = (t: PetriTransition) => (t.person ? "var(--x-amber)" : toneColor(t.agent?.color, t.agent?.id ?? t.id));
  const fired = (t: PetriTransition) => net.log.some((f) => f.id === t.id);
  const status = (t: PetriTransition) => (net.active[t.id] ? "Working" : canFire(net, t) ? (t.person ? "Waiting for approval" : "Can fire") : fired(t) ? "Fired" : "Waiting for inputs");
  const held = (t: PetriTransition) => { const n = need(t.inputs, net.marking), ids = Object.keys(n); return { have: net.active[t.id] ? ids.length : ids.filter((id) => net.marking[id] >= n[id]).length, of: ids.length }; };
  const who = (t: PetriTransition, size: number) => (t.person ? t.person.photo ? <img src={t.person.photo} alt="" width={size} height={size} /> : <Mark name={t.person.name} size={size} /> : <PixelMark id={t.agent?.id ?? t.id} color={color(t)} size={size} active={!!net.active[t.id]} />);
  const ended = places.some((p) => p.kind === "end" && net.marking[p.id] > 0) && idle, working = steps.filter((t) => net.active[t.id]), asked = steps.filter((t) => t.person && canFire(net, t));
  const total = Object.values(net.marking).reduce((a, b) => a + b, 0), label = (ids: string[]) => ids.map((id) => places.find((p) => p.id === id)?.label).filter(Boolean).join(", ");
  const head = working.length ? `${working.length} working` : asked.length ? `Waiting for ${asked[0].person!.name}` : ended ? "Done" : auto && !playing ? "Paused" : "Ready";
  const chosen = steps.find((t) => t.id === open);

  return (
    <section className={cx("ax ax-card ax-petri-net", className)} aria-label={name}>
      <Styles id="petri-net" css={css} /><AgentStyles />
      <Live>{[working.length > 0 && `Working: ${working.map((t) => t.label).join(", ")}`, asked.length > 0 && `Waiting for ${asked.map((t) => `${t.person!.name} to approve ${t.label}`).join(", ")}`, ended && "Done"].filter(Boolean).join(". ")}</Live>
      <header className="ax-petri-net__head"><h3 className="ax-cut" title={name}>{name}</h3><span className="ax-petri-net__counts"><span>{head}</span><span className="ax-num">{total} {total === 1 ? "token" : "tokens"}</span></span>
        {auto && <span className="ax-petri-net__acts"><AxButton onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</AxButton><AxButton square aria-label="Reset" title="Reset" onClick={reset}><Icon name="refresh" size={14} /></AxButton></span>}</header>
      <div ref={root} className="ax-petri-net__scroll">
        {!all.length ? <p className="ax-petri-net__empty">Nothing in this net yet</p> : (
          <div className="ax-petri-net__net" style={{ width: w, height: h, zoom }}>
            <svg width={w} height={h} aria-hidden="true">{arcs.map((a) => { const phase = net.active[a.t.id]?.phase, lit = a.into ? phase === "take" || phase === "work" : phase === "give"; return <g key={a.key}><path d={a.d} />{lit && <path key={`${net.active[a.t.id].key}`} d={a.d} pathLength={1} className="ax-petri-net__light" style={{ "--c": color(a.t), animationDuration: `${beat}ms`, animationIterationCount: a.into ? "infinite" : 1 } as CSSProperties} />}</g>; })}
              {arcs.map((a) => { const end = a.d.match(/(-?[\d.]+) (-?[\d.]+)$/)!; return <path key={a.key} d={`M${Number(end[1]) - 4} ${Number(end[2]) - 3.5}l4 3.5l-4 3.5`} />; })}</svg>
            {places.map((p) => { const { x, y } = at(p), n = net.marking[p.id] ?? 0, done = p.kind === "end" && n > 0; return (
              <div key={p.id} className="ax-petri-net__place" data-end={p.kind === "end" || undefined} data-done={done || undefined} style={{ left: x, top: y }} title={`${p.label}: ${n} ${n === 1 ? "token" : "tokens"}`} role="img" aria-label={`${p.label}, ${n} ${n === 1 ? "token" : "tokens"}`}>
                <span>{done && n === 1 ? <Icon name="check" size={16} strokeWidth={2.4} /> : n > 4 ? <b key={n} className="ax-num">{n}</b> : Array.from({ length: n }, (_, i) => <i key={i} />)}</span><small>{p.label}</small></div>); })}
            {steps.map((t) => { const { x, y } = at(t), s = status(t), { have, of } = held(t); return (
              <button key={t.id} type="button" className="ax-petri-net__step" data-working={s === "Working" || undefined} data-asks={s === "Waiting for approval" || undefined} style={{ left: x - W / 2, top: y - H / 2, width: W, height: H, "--c": color(t) } as CSSProperties} aria-haspopup="dialog" aria-expanded={open === t.id} aria-label={[t.label, t.person?.name ?? t.agent?.name, s].filter(Boolean).join(", ")} onClick={(e) => { anchor.current = e.currentTarget; setOpen(open === t.id ? null : t.id); }}>
                <span className="ax-petri-net__top"><span className="ax-petri-net__tile">{who(t, 18)}</span><span><b className={cx("ax-cut", s === "Working" && "ax-shimmer")} title={t.label}>{t.label}</b><small className="ax-cut">{t.person?.name ?? t.agent?.name}</small></span></span>
                <span className="ax-petri-net__state"><svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="9" pathLength={1} style={{ strokeDasharray: `${of ? have / of : 1} 1` }} /></svg><span className="ax-num">{have}/{of}</span><span className="ax-cut">{s === "Waiting for approval" ? "Approve?" : s === "Waiting for inputs" ? "inputs" : s}</span></span>
              </button>); })}
          </div>)}
      </div>
      <Popover key={open ?? "none"} open={!!chosen} onClose={() => setOpen(null)} anchor={anchor} align="center" width={236} aria-label={chosen?.label}>
        {chosen && <div className="ax-petri-net__card"><p>{who(chosen, 18)}<span><b>{chosen.label}</b><small>{[chosen.person?.name ?? chosen.agent?.name, status(chosen)].filter(Boolean).join(" · ")}</small></span></p><dl><div><dt>Needs</dt><dd>{label(chosen.inputs) || "Nothing"}</dd></div><div><dt>Gives</dt><dd>{label(chosen.outputs) || "Nothing"}</dd></div></dl>
          {canFire(net, chosen) && <span className="ax"><AxButton tone="primary" onClick={() => { fire(chosen, waiting.some((t) => t.id === chosen.id)); setOpen(null); anchor.current?.focus(); }}>{chosen.person ? "Approve" : "Fire"}</AxButton></span>}</div>}
      </Popover>
    </section>
  );
}

const css = /* css */ `
.ax-petri-net { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-petri-net__head { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 14px; min-height: 46px; padding: 7px 8px 7px 14px; } .ax-petri-net__head h3 { flex: 1; font-size: 13px; font-weight: 600; } .ax-petri-net__counts { display: flex; gap: 12px; font-size: 12px; line-height: 28px; color: var(--x-muted); } .ax-petri-net__acts { display: flex; } .ax-petri-net__empty { padding: 32px; text-align: center; color: var(--x-muted); }
.ax-petri-net__scroll { overflow-x: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; border-top: 1px solid var(--x-border); } .ax-petri-net__net { position: relative; margin: 0 auto; } .ax-petri-net__net > svg { position: absolute; inset: 0; } .ax-petri-net__net > svg path { fill: none; stroke: var(--x-border2); stroke-width: 1.25; stroke-linecap: round; stroke-linejoin: round; }
.ax-petri-net__net > svg .ax-petri-net__light { stroke: var(--c); stroke-width: 2.25; stroke-dasharray: .3 2; stroke-dashoffset: .3; animation: ax-petri-net-light 1s linear infinite both; } @keyframes ax-petri-net-light { 0% { stroke-dashoffset: .3; opacity: 0; } 25%, 70% { opacity: 1; } 100% { stroke-dashoffset: -1; opacity: 0; } }
.ax-petri-net__place { position: absolute; width: 0; height: 0; } .ax-petri-net__place > span { position: absolute; left: -${R}px; top: -${R}px; display: flex; flex-wrap: wrap; place-content: center; gap: 3px; width: ${R * 2}px; height: ${R * 2}px; padding: 10px; border-radius: 50%; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2), var(--x-shadow); } .ax-petri-net__place i { width: 8px; height: 8px; border-radius: 2px; background: var(--ui-pnc-token, var(--x-ink)); animation: ax-pop .35s var(--x-ease); } .ax-petri-net__place b { font-size: 12px; font-weight: 600; line-height: 22px; } .ax-petri-net__place svg { flex: none; color: var(--x-green); animation: ax-pop .35s var(--x-ease); } .ax-petri-net__place[data-end] > span { box-shadow: 0 0 0 1px var(--x-border2), 0 0 0 4px var(--x-surface), 0 0 0 5px var(--x-border2); } .ax-petri-net__place[data-done] > span { box-shadow: 0 0 0 1px var(--x-green), 0 0 0 4px var(--x-surface), 0 0 0 5px color-mix(in srgb, var(--x-green) 40%, transparent); }
.ax-petri-net__place small { position: absolute; top: ${R + 8}px; left: -46px; width: 92px; text-align: center; font-size: 12px; line-height: 15px; color: var(--x-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ax-petri-net__step { position: absolute; display: flex; flex-direction: column; justify-content: space-between; padding: 9px 10px 8px; overflow: hidden; border-radius: 11px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2), var(--x-shadow); transition: box-shadow .2s; } .ax-petri-net__step:hover, .ax-petri-net__step[aria-expanded="true"] { box-shadow: 0 0 0 1px var(--x-faint), var(--x-shadow); } .ax-petri-net__step > * { position: relative; }
.ax-petri-net__step::before { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 25%, color-mix(in srgb, var(--c) 20%, transparent) 50%, transparent 75%) 0 0 / 220% 100% no-repeat; opacity: 0; } .ax-petri-net__step[data-working]::before { opacity: 1; animation: ax-petri-net-sweep 1.5s linear infinite; } .ax-petri-net__step[data-asks]::before { opacity: 1; animation: ax-petri-net-sweep 3s linear infinite; } @keyframes ax-petri-net-sweep { from { background-position: 190% 0; } to { background-position: -90% 0; } }
.ax-petri-net__top { display: flex; align-items: center; gap: 9px; min-width: 0; } .ax-petri-net__top > span:last-child { display: grid; min-width: 0; line-height: 16px; } .ax-petri-net__top b { font-size: 13px; line-height: 17px; font-weight: 500; } .ax-petri-net__top small { font-size: 12px; color: var(--x-muted); } .ax-petri-net__tile { display: grid; place-items: center; width: 30px; height: 30px; flex: none; border-radius: 8px; overflow: hidden; background: color-mix(in srgb, var(--c) 13%, transparent); } .ax-petri-net__tile img { width: 100%; height: 100%; object-fit: cover; } [data-asks] .ax-petri-net__tile { animation: ax-petri-net-pulse 1.6s ease-in-out infinite alternate; } @keyframes ax-petri-net-pulse { to { box-shadow: 0 0 0 3px color-mix(in srgb, var(--x-amber) 28%, transparent); } }
.ax-petri-net__state { display: flex; align-items: center; gap: 5px; font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-petri-net__state svg { flex: none; rotate: -90deg; } .ax-petri-net__state circle { fill: none; stroke: var(--x-border2); stroke-width: 3; } .ax-petri-net__state circle + circle { stroke: var(--x-ink); transition: stroke-dasharray .3s; }
.ax-petri-net__card { font-size: 12px; line-height: 17px; } .ax-petri-net__card p { display: flex; align-items: center; gap: 9px; margin: 0; } .ax-petri-net__card p > span:last-child { display: grid; } .ax-petri-net__card b { font-size: 13px; font-weight: 500; } .ax-petri-net__card small { font-size: 12px; opacity: .7; } .ax-petri-net__card dl { display: grid; gap: 3px; margin: 9px 0 0; } .ax-petri-net__card dl > div { display: grid; grid-template-columns: 48px 1fr; } .ax-petri-net__card dt { opacity: .65; } .ax-petri-net__card dd { margin: 0; } .ax-petri-net__card > .ax { display: block; margin-top: 11px; }
@container (max-width: 459.9px) { .ax-petri-net__head h3 { flex-basis: 100%; line-height: 26px; } .ax-petri-net__counts { flex: 1; } }
`;
