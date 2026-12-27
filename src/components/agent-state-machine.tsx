"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { AxButton, Icon, Live, Styles, cx, useInView, useReducedMotion, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, Tag, formatCompact, formatDuration, toneColor } from "../lib/agent";
import { Popover } from "./popover";

export type MachineState = {
  id: string;
  label: string;
  /** waiting needs a person, error is red, final ends the run */
  kind?: "normal" | "waiting" | "error" | "final";
  description?: string;
  color?: string;
  tools?: { name: string; logo?: ReactNode }[];
  /** Milliseconds spent here so far */
  time?: number;
  /** How often the run entered it */
  visits?: number;
  /** Pins it in the grid, from 0 */
  col?: number;
  row?: number;
};
export type MachineTransition = {
  from: string;
  to: string;
  /** What triggers it: "needs data" */
  label: string;
  /** How often the run took it */
  count?: number;
  detail?: string;
  id?: string;
};
export type AgentStateMachineProps = {
  /** Every state; the first one is where the run starts */
  states: MachineState[];
  transitions: MachineTransition[];
  /** Id of the state the agent is in */
  current?: string;
  agent?: { id?: string; name: string; model?: string; logo?: ReactNode };
  /** With onReject: answers in the card of a waiting state the agent is in */
  onApprove?: (state: MachineState) => void;
  onReject?: (state: MachineState) => void;
  /** A card opened or closed */
  onSelect?: (selection: { state: MachineState } | { transition: MachineTransition } | null) => void;
  formatTime?: (ms: number) => string;
  /** Heading instead of the agent's name */
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const W = 148, H = 58, ROW = 122, LEFT = 30, RIGHT = 14;
const real = (n?: number): n is number => typeof n === "number" && Number.isFinite(n);
const times = (n: number) => `${n.toLocaleString("en-US")}×`;
const GLYPH = { normal: "bolt", waiting: "user", error: "alert", final: "target" } as const;

export function AgentStateMachine({ states: given, transitions, current, agent, onApprove, onReject, onSelect, formatTime = formatDuration, title, className }: AgentStateMachineProps) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const seen = useInView(root, 0.15);
  const [shown, setShown] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const [open, setOpen] = useState<{ key: string; keyboard: boolean } | null>(null);
  const [light, setLight] = useState<{ key: string; run: number } | null>(null);
  const reduced = useReducedMotion();
  const width = useWidth(stage, 640);
  useEffect(() => { if (seen) setShown(true); }, [seen]);

  const { states, edges, cols, place } = useMemo(() => grid(given, transitions), [given, transitions]);
  // Room widens the gaps, too little of it narrows them, then the whole drawing scales
  const gap = cols > 1 ? Math.min(150, Math.max(64, (width - LEFT - RIGHT - cols * W) / (cols - 1))) : 0;
  const natural = LEFT + RIGHT + cols * W + (cols - 1) * gap;
  const scale = Math.min(1, width / natural);
  const { shapes, height } = useMemo(() => route(states, edges, place, gap), [states, edges, place, gap]);
  const at = (id: string) => ({ x: LEFT + place.get(id)!.col * (W + gap), y: shapes.top + place.get(id)!.row * ROW });
  const now = states.find((s) => s.id === current);
  const transitionCount = edges.reduce((total, edge) => total + Math.max(0, edge.t.count ?? 0), 0);

  const before = useRef(current);
  useEffect(() => {
    const from = before.current;
    before.current = current;
    if (!from || !current || reduced) return;
    const edge = edges.find((e) => e.t.from === from && e.t.to === current && from !== current);
    if (edge) setLight((old) => ({ key: edge.key, run: (old?.run ?? 0) + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const close = () => { setOpen(null); onSelect?.(null); };
  const toggle = (event: MouseEvent<HTMLElement>, key: string, selection: Parameters<NonNullable<typeof onSelect>>[0]) => {
    if (open?.key === key) return close();
    anchor.current = event.currentTarget;
    setOpen({ key, keyboard: event.detail === 0 });
    onSelect?.(selection);
  };
  const point = (id: string) => ({ onPointerEnter: () => setHot(id), onPointerLeave: () => setHot(null), onFocus: () => setHot(id), onBlur: () => setHot(null) });

  const state = states.find((s) => `s:${s.id}` === open?.key);
  const edge = edges.find((e) => `t:${e.key}` === open?.key);
  const name = (id: string) => states.find((s) => s.id === id)?.label || "Untitled";

  return (
    <div ref={root} className={cx("ax ax-card ax-agent-state-machine", className)} data-shown={shown || undefined}>
      <Styles id="agent-state-machine" css={css} /><AgentStyles />
      {(agent || title) && (
        <div className="ax-agent-state-machine__head">
          {agent && <PixelMark id={agent.id ?? agent.name} color="blue" active={!!now && now.kind !== "final"} />}
          <b className="ax-cut">{title ?? agent!.name}</b>
          {agent?.model && <span className="ax-agent-state-machine__model ax-muted">{agent.logo}<span className="ax-cut">{agent.model}</span></span>}
          <span className="ax-agent-state-machine__summary ax-muted ax-num">{transitionCount} {transitionCount === 1 ? "transition" : "transitions"}</span>
          {now && <span className="ax-agent-state-machine__now ax-cut ax-in" key={now.id} data-kind={now.kind}><i />{now.kind === "waiting" ? "Waiting" : now.kind === "final" ? "Done" : "Running"} · {now.label}</span>}
        </div>
      )}
      <div ref={stage} className="ax-agent-state-machine__stage" style={{ height: height * scale }}>
        {!states.length && <p className="ax-muted">No states yet</p>}
        <div className="ax-agent-state-machine__plane" style={{ width: natural, height, transform: `scale(${scale})`, marginLeft: Math.max(0, (width - natural) / 2) }}>
          <svg width={natural} height={height} aria-hidden="true">
            {states[0] && <g className="ax-agent-state-machine__start"><circle cx="7" cy={at(states[0].id).y + H / 2} r="4.500" /><path d={`M12 ${at(states[0].id).y + H / 2}H${LEFT + place.get(states[0].id)!.col * (W + gap) - 5}`} /></g>}
            {shapes.list.map(({ key, t, path, tip }) => (
              <g key={key} className="ax-agent-state-machine__edge" data-taken={(t.count ?? 0) > 0 || undefined} data-dim={(hot && t.from !== hot && t.to !== hot) || undefined} data-hot={(hot && (t.from === hot || t.to === hot)) || undefined}>
                <path d={path} pathLength={1} />
                <path className="ax-agent-state-machine__tip" d="M-6 -3.500L0 0L-6 3.500" transform={`translate(${tip.x} ${tip.y}) rotate(${tip.angle})`} />
                {light?.key === key && [0.3, 0.18, 0.07].map((size) => <path key={`${light.run}-${size}`} className="ax-agent-state-machine__light" d={path} pathLength={1} style={{ "--size": size } as CSSProperties} />)}
              </g>
            ))}
          </svg>
          {states.map((s, i) => {
            const { x, y } = at(s.id), on = s.id === current, tools = s.tools ?? [];
            const shownTools = tools.length > 3 ? tools.slice(0, 2) : tools;
            const tint = s.kind === "waiting" ? "var(--x-amber)" : s.kind === "error" ? "var(--x-red)" : s.kind === "final" ? (on ? "var(--x-green)" : "var(--x-faint)") : toneColor(s.color, s.id);
            const spent = real(s.time) && s.time >= 0 ? formatTime(s.time) : "";
            const visits = real(s.visits) && s.visits > 0 ? s.visits : 0;
            return (
              <button type="button" key={s.id} className="ax-agent-state-machine__state" data-kind={s.kind} data-on={on || undefined} style={{ left: x, top: y, "--tint": tint, "--i": i } as CSSProperties} {...point(s.id)}
                aria-expanded={open?.key === `s:${s.id}`} aria-label={[s.label || "Untitled", on && "current state", visits && `entered ${visits.toLocaleString("en-US")} time${visits === 1 ? "" : "s"}`, spent && `${spent} spent here`].filter(Boolean).join(", ")} onClick={(e) => toggle(e, `s:${s.id}`, { state: s })}>
                <span className="ax-agent-state-machine__title"><i>{on && s.kind !== "final" && s.kind !== "waiting" ? <PixelMark id={agent?.id ?? agent?.name ?? s.id} color="currentColor" size={12} active /> : <Icon name={on && s.kind === "final" ? "check" : GLYPH[s.kind ?? "normal"]} size={12} />}</i><span className="ax-cut" dir="auto">{s.label || "Untitled"}</span></span>
                <span className="ax-agent-state-machine__foot ax-num"><span>{[spent, visits && (visits >= 10_000 ? `${formatCompact(visits)}×` : times(visits))].filter(Boolean).join(" · ") || "Not reached"}</span>
                  {shownTools.length > 0 && <span className="ax-agent-state-machine__tools">{shownTools.map((t, j) => <i key={j}>{t.logo ?? t.name.charAt(0)}</i>)}{shownTools.length < tools.length && <i>+{tools.length - shownTools.length}</i>}</span>}
                </span>
              </button>
            );
          })}
          {shapes.list.map(({ key, t, label }) => (
            <button type="button" key={key} className="ax-agent-state-machine__count ax-num" style={{ left: label.x, top: label.y }} data-dim={(hot && t.from !== hot && t.to !== hot) || undefined} data-taken={(t.count ?? 0) > 0 || undefined} title={t.label}
              aria-expanded={open?.key === `t:${key}`} aria-label={`${t.label}: ${name(t.from)} to ${t.from === t.to ? "itself" : name(t.to)}${real(t.count) ? `, ${t.count.toLocaleString("en-US")} time${t.count === 1 ? "" : "s"}` : ""}`} onClick={(e) => toggle(e, `t:${key}`, { transition: t })}>
              <span key={t.count}>{real(t.count) ? times(Math.max(0, t.count)) : "0×"}</span>
            </button>
          ))}
        </div>
      </div>
      {(state || edge) && (
        <Popover key={open!.key} open onClose={close} anchor={anchor} align="center" width={248} focusOnOpen={open!.keyboard} aria-label={state ? state.label : edge!.t.label}>
          <div className="ax-agent-state-machine__card">
            {state && (
              <>
                <b>{state.label || "Untitled"}</b>
                {state.id === current && <Tag tone={state.kind === "waiting" ? "amber" : state.kind === "final" ? "green" : state.kind === "error" ? "red" : "blue"}>{state.kind === "waiting" ? "Waiting for you" : state.kind === "final" ? "Reached" : "Now"}</Tag>}
                {state.description && <p>{state.description}</p>}
                <p className="ax-muted ax-num">{[real(state.time) && state.time >= 0 && `${formatTime(state.time)} spent here`, real(state.visits) && `entered ${times(state.visits)}`].filter(Boolean).join(" · ") || "Not entered yet"}</p>
                {!!state.tools?.length && <p><span className="ax-muted">Uses </span>{state.tools.map((t) => t.name).join(", ")}</p>}
                {edges.some((e) => e.t.from === state.id) && <ul>{edges.filter((e) => e.t.from === state.id).map((e) => <li key={e.key}><Icon name={e.t.to === state.id ? "refresh" : "right"} size={12} /><span className="ax-cut">{e.t.label}</span><span className="ax-muted ax-cut">{e.t.to === state.id ? "again" : name(e.t.to)}</span></li>)}</ul>}
                {state.kind === "waiting" && state.id === current && (onApprove || onReject) && (
                  <div>{onApprove && <AxButton tone="primary" onClick={() => { close(); onApprove(state); }}>Approve</AxButton>}{onReject && <AxButton tone="secondary" onClick={() => { close(); onReject(state); }}>Reject</AxButton>}</div>
                )}
              </>
            )}
            {edge && (
              <><b>{edge.t.label}</b><p>{name(edge.t.from)} <span className="ax-muted">to</span> {edge.t.from === edge.t.to ? "itself" : name(edge.t.to)}</p>{edge.t.detail && <p>{edge.t.detail}</p>}<p className="ax-muted ax-num">{edge.t.count ? `Taken ${times(edge.t.count)}` : "Not taken yet"}</p></>
            )}
          </div>
        </Popover>
      )}
      <Live>{now ? `Now: ${now.label}` : ""}</Live>
    </div>
  );
}

type Edge = { key: string; t: MachineTransition };
type Spot = { col: number; row: number };
type Point = { x: number; y: number };

/** Columns by how many steps a state is from the start; pinned ones stay, the others take the next free row */
function grid(given: MachineState[], transitions: MachineTransition[]) {
  const states = given.filter((s, i) => given.findIndex((o) => o.id === s.id) === i);
  const ids = new Set(states.map((s) => s.id)), used = new Map<string, number>();
  const edges: Edge[] = transitions.filter((t) => ids.has(t.from) && ids.has(t.to)).map((t) => {
    const base = t.id ?? `${t.from}>${t.to}:${t.label}`, nth = used.get(base) ?? 0;
    used.set(base, nth + 1);
    return { key: nth ? `${base}~${nth}` : base, t };
  }).filter((e, i, all) => !e.t.id || all.findIndex((o) => o.t.id === e.t.id) === i);
  const rank = new Map<string, number>(states[0] ? [[states[0].id, 0]] : []);
  for (const queue = states[0] ? [states[0].id] : []; queue.length;) {
    const id = queue.shift()!;
    for (const { t } of edges) if (t.from === id && !rank.has(t.to)) { rank.set(t.to, rank.get(id)! + 1); queue.push(t.to); }
  }
  let rest = Math.max(-1, ...rank.values());
  const place = new Map<string, Spot>(), taken = new Set<string>();
  const put = (s: MachineState, col: number, row: number) => { while (taken.has(`${col}:${row}`)) row++; taken.add(`${col}:${row}`); place.set(s.id, { col, row }); };
  const whole = (n?: number) => (real(n) ? Math.max(0, Math.floor(n)) : undefined);
  for (const s of states) if (whole(s.col) !== undefined && whole(s.row) !== undefined) put(s, whole(s.col)!, whole(s.row)!);
  for (const s of states) if (!place.has(s.id)) put(s, whole(s.col) ?? rank.get(s.id) ?? ++rest, whole(s.row) ?? 0);
  // No empty columns
  const cols = [...new Set([...place.values()].map((p) => p.col))].sort((a, b) => a - b);
  for (const spot of place.values()) spot.col = cols.indexOf(spot.col);
  return { states, edges, cols: Math.max(1, cols.length), place };
}

/** One cubic curve per transition: straight to the right, over the top or underneath to go back, a loop for a retry */
function route(states: MachineState[], edges: Edge[], place: Map<string, Spot>, gap: number) {
  const filled = new Set([...place.values()].map((p) => `${p.col}:${p.row}`));
  const between = (row: number, a: number, b: number) => { for (let c = Math.min(a, b) + 1; c < Math.max(a, b); c++) if (filled.has(`${c}:${row}`)) return true; return false; };
  const rows = Math.max(1, ...[...place.values()].map((p) => p.row + 1));
  let over = 0, under = 0;
  const ports = new Map<string, number>();
  const port = (id: string, side: string) => { const key = id + side, n = ports.get(key) ?? 0; ports.set(key, n + 1); return n; };
  const raw = edges.map(({ key, t }) => {
    const a = place.get(t.from)!, b = place.get(t.to)!;
    const ax = LEFT + a.col * (W + gap), bx = LEFT + b.col * (W + gap), ay = a.row * ROW, by = b.row * ROW;
    let p: [Point, Point, Point, Point];
    let direction: "loop" | "vertical" | "forward" | "return";
    if (t.from === t.to) {
      direction = "loop";
      const free = !filled.has(`${a.col}:${a.row + 1}`) && a.row > 0, y = free ? ay + H : ay, dir = free ? 1 : -1, x = ax + W / 2 + port(t.from, "loop") * 8;
      if (dir < 0 && a.row === 0) over = Math.max(over, 38); else under = Math.max(under, 38);
      p = [{ x: x - 17, y }, { x: x - 30, y: y + dir * 44 }, { x: x + 30, y: y + dir * 44 }, { x: x + 17, y }];
    } else if (a.col === b.col) {
      direction = "vertical";
      const down = b.row > a.row, x = ax + W / 2 + (down ? -24 : 24) + port(t.from, down ? "s" : "n") * 12;
      p = down ? [{ x, y: ay + H }, { x, y: ay + H + 24 }, { x, y: by - 24 }, { x, y: by }] : [{ x, y: ay }, { x, y: ay - 24 }, { x, y: by + H + 24 }, { x, y: by + H }];
    } else if (b.col > a.col && !(a.row === b.row && between(a.row, a.col, b.col))) {
      direction = "forward";
      const y1 = ay + H / 2 + port(t.from, "e") * 9, y2 = by + H / 2 + port(t.to, "w") * 9, bend = Math.max(30, (bx - ax - W) / 2);
      p = [{ x: ax + W, y: y1 }, { x: ax + W + bend, y: y1 }, { x: bx - bend, y: y2 }, { x: bx, y: y2 }];
    } else {
      direction = "return";
      const back = b.col < a.col, clear = (s: Spot) => { for (let r = 0; r < s.row; r++) if (filled.has(`${s.col}:${r}`)) return false; return true; };
      const top = clear(a) && clear(b), nth = port("", top ? "over" : "under"), lift = 44 + nth * 20 + Math.abs(a.col - b.col) * 6;
      const y1 = top ? ay : ay + H, y2 = top ? by : by + H, edgeY = top ? Math.min(y1, y2) - lift : Math.max(y1, y2) + lift;
      const x1 = ax + W / 2 + (back ? -34 : 34), x2 = bx + W / 2 + (back ? 34 : -34);
      if (top) over = Math.max(over, -Math.min(0, edgeY) * 0.75 + 12); else under = Math.max(under, (edgeY - ((rows - 1) * ROW + H)) * 0.75 + 12);
      p = [{ x: x1, y: y1 }, { x: x1, y: edgeY }, { x: x2, y: edgeY }, { x: x2, y: y2 }];
    }
    return { key, t, p, direction };
  });
  const top = over + 14;
  const list = raw.map(({ key, t, p, direction }) => {
    const q = p.map((o) => ({ x: o.x, y: o.y + top }));
    const [a, b, c, d] = q;
    const angle = (Math.atan2(d.y - c.y, d.x - c.x) * 180) / Math.PI;
    let path: string;
    let label: Point;
    if (direction === "forward") {
      const middle = (a.x + d.x) / 2;
      path = `M${a.x} ${a.y}H${middle}V${d.y}H${d.x}`;
      label = { x: middle, y: (a.y + d.y) / 2 };
    } else if (direction === "vertical") {
      path = `M${a.x} ${a.y}V${d.y}`;
      label = { x: a.x, y: (a.y + d.y) / 2 };
    } else {
      path = `M${a.x} ${a.y}V${b.y}H${c.x}V${d.y}${direction === "loop" ? `H${d.x}` : ""}`;
      label = { x: (a.x + c.x) / 2, y: b.y };
    }
    return { key, t, path, tip: { ...d, angle }, label };
  });
  return { shapes: { list, top }, height: states.length ? top + (rows - 1) * ROW + H + Math.max(under, 0) + 14 : 40 };
}

const css = /* css */ `
.ax-agent-state-machine { width: 100%; container-type: inline-size; }
.ax-agent-state-machine__head { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--x-border); }
.ax-agent-state-machine__head b, .ax-agent-state-machine__card b { font-weight: 600; }
.ax-agent-state-machine__model { display: inline-flex; align-items: center; gap: 5px; min-width: 0; font-size: 12px; }
.ax-agent-state-machine__model svg { width: 14px; height: 14px; flex: none; }
.ax-agent-state-machine__summary { margin-inline-start: auto; font-size: 11px; white-space: nowrap; }
.ax-agent-state-machine__now { display: flex; align-items: center; gap: 5px; padding: 3px 7px; border-radius: 5px; background: color-mix(in srgb, var(--x-blue) 13%, transparent); color: var(--x-blue); font-size: 11px; font-weight: 500; white-space: nowrap; }
.ax-agent-state-machine__now i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.ax-agent-state-machine__now[data-kind="waiting"] { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
@container (max-width: 500px) { .ax-agent-state-machine__summary { display: none; } }
.ax-agent-state-machine__stage { margin: 12px; overflow: visible; }
.ax-agent-state-machine__plane { position: relative; transform-origin: 0 0; }
.ax-agent-state-machine__plane > svg { position: absolute; inset: 0; overflow: visible; }
.ax-agent-state-machine__plane svg path { fill: none; }
.ax-agent-state-machine__start circle { fill: var(--x-ink); }
.ax-agent-state-machine__start path { stroke: var(--x-border2); stroke-width: 1.5; }
.ax-agent-state-machine__edge { color: var(--x-border2); transition: opacity .2s, color .2s; }
.ax-agent-state-machine__edge[data-taken] { color: var(--x-faint); }
.ax-agent-state-machine__edge[data-hot] { color: var(--x-ink); }
.ax-agent-state-machine__edge[data-dim], .ax-agent-state-machine__count[data-dim] { opacity: .25; }
.ax-agent-state-machine__edge path { stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.ax-agent-state-machine__edge > path:first-child { stroke-dasharray: 1; stroke-dashoffset: 1; }
.ax-agent-state-machine[data-shown] .ax-agent-state-machine__edge > path:first-child { stroke-dashoffset: 0; transition: stroke-dashoffset .7s .2s var(--x-ease); }
.ax-agent-state-machine__edge .ax-agent-state-machine__light { stroke: var(--x-blue); stroke-width: 2.5; opacity: 0; stroke-dasharray: var(--size) 2; animation: ax-agent-state-machine-light .9s ease-in-out; }
.ax-agent-state-machine__state { position: absolute; display: flex; flex-direction: column; justify-content: center; gap: 5px; width: ${W}px; height: ${H}px; padding: 0 10px; border-radius: 10px; background: var(--x-surface); box-shadow: var(--x-shadow); opacity: 0; transition: box-shadow .25s; }
.ax-agent-state-machine[data-shown] .ax-agent-state-machine__state { opacity: 1; animation: ax-in .4s calc(var(--i) * 45ms) var(--x-ease) both; }
.ax-agent-state-machine__state:is(:hover, [aria-expanded="true"]) { box-shadow: 0 0 0 1px var(--x-border2), 0 2px 8px -2px rgb(0 0 0 / .12); }
.ax-agent-state-machine__state[data-on] { box-shadow: 0 0 0 1.5px var(--tint), 0 0 0 5px color-mix(in srgb, var(--tint) 16%, transparent), 0 4px 22px -4px color-mix(in srgb, var(--tint) 50%, transparent); }
.ax-agent-state-machine__state[data-on][data-kind="waiting"]::after { content: ""; position: absolute; inset: -5px; border-radius: 15px; border: 2px solid var(--tint); animation: ax-agent-state-machine-breathe 2.4s ease-in-out infinite alternate; pointer-events: none; opacity: .3; }
.ax-agent-state-machine__state[data-on]:not([data-kind]) .ax-agent-state-machine__title > span, .ax-agent-state-machine__state[data-on][data-kind="normal"] .ax-agent-state-machine__title > span { color: transparent; background: linear-gradient(90deg, var(--x-ink) 38%, var(--x-faint) 50%, var(--x-ink) 62%) 100% 0 / 300% 100%; -webkit-background-clip: text; background-clip: text; animation: ax-shimmer 2.2s linear infinite; }
.ax-agent-state-machine__title { display: flex; align-items: center; gap: 7px; min-width: 0; font-weight: 500; line-height: 18px; }
.ax-agent-state-machine__title i { display: grid; place-items: center; width: 18px; height: 18px; flex: none; border-radius: 5px; color: var(--tint); background: color-mix(in srgb, var(--tint) 14%, transparent); }
.ax-agent-state-machine__foot { display: flex; align-items: center; justify-content: space-between; gap: 6px; height: 16px; font-size: 11.5px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-state-machine__tools { display: flex; min-width: 0; overflow: hidden; }
.ax-agent-state-machine__tools i { display: grid; place-items: center; width: 17px; height: 17px; flex: none; margin-left: -4px; border-radius: 5px; background: var(--x-subtle); box-shadow: 0 0 0 1.5px var(--x-surface); font: 600 9px/1 var(--x-mono); overflow: hidden; }
.ax-agent-state-machine__tools i:first-child { margin-left: 2px; }
.ax-agent-state-machine__tools i > * { max-width: 13px; max-height: 13px; }
.ax-agent-state-machine__count { position: absolute; transform: translate(-50%, -50%); min-width: 24px; height: 18px; padding: 0 6px; border-radius: 99px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); color: var(--x-faint); font-size: 11px; line-height: 18px; text-align: center; opacity: 0; transition: opacity .3s .5s; }
.ax-agent-state-machine[data-shown] .ax-agent-state-machine__count { opacity: 1; }
.ax-agent-state-machine[data-shown] .ax-agent-state-machine__count[data-dim] { opacity: .25; transition-delay: 0s; }
.ax-agent-state-machine__count::after { content: ""; position: absolute; inset: -6px; }
.ax-agent-state-machine__count[data-taken] { color: var(--x-ink); font-weight: 500; }
.ax-agent-state-machine__count:is(:hover, [aria-expanded="true"]) { background: var(--x-ink); color: var(--x-surface); }
.ax-agent-state-machine__count span { display: block; animation: ax-in .3s var(--x-ease); }
.ax-agent-state-machine__card { display: grid; gap: 6px; justify-items: start; }
.ax-agent-state-machine__card p { overflow-wrap: anywhere; }
.ax-agent-state-machine__card p.ax-muted { font-size: 12px; }
.ax-agent-state-machine__card ul { width: 100%; padding-top: 6px; border-top: 1px solid var(--x-border); font-size: 12px; }
.ax-agent-state-machine__card li { display: flex; align-items: center; gap: 6px; line-height: 22px; }
.ax-agent-state-machine__card li svg { flex: none; color: var(--x-muted); }
.ax-agent-state-machine__card li > :last-child { margin-inline-start: auto; }
.ax-agent-state-machine__card div { display: flex; gap: 6px; margin-top: 4px; }
@keyframes ax-agent-state-machine-light { 0% { stroke-dashoffset: var(--size); opacity: .35; } 85% { opacity: .5; } 100% { stroke-dashoffset: -1; opacity: 0; } }
@keyframes ax-agent-state-machine-breathe { from { opacity: .1; transform: scale(.99); } to { opacity: .55; transform: scale(1.01); } }
`;
