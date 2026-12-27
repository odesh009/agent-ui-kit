"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, clamp, toneColor } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type MetroStation = {
  id: string;
  /** One or two words */
  label: string;
  /** Place on the grid, from 0 */
  col: number;
  row: number;
  /** Where its name should go when that side is free */
  labelSide?: "below" | "above" | "left" | "right";
  /** Done and current follow from the trains */
  status?: "waiting" | "failed";
  detail?: string;
  tools?: { name: string; logo?: ReactNode }[];
  /** "2m 10s" */
  duration?: string;
};
export type MetroLine = {
  id: string;
  /** The agent */
  name: string;
  /** Station ids in order */
  stations: string[];
  /** The station its train is at */
  at?: string;
  status?: "running" | "done" | "idle";
  color?: string;
  model?: string;
  logo?: ReactNode;
};
export type AgentMetroMapProps = {
  stations: MetroStation[];
  /** One per agent */
  lines: MetroLine[];
  /** Adds Approve to the card of a waiting station */
  onApprove?: (station: MetroStation) => void;
  /** Adds Reject to the card of a waiting station */
  onReject?: (station: MetroStation) => void;
  /** A card opened, or null when it closed */
  onSelect?: (selected: { station: MetroStation } | { line: MetroLine } | null) => void;
  title?: string;
  className?: string;
};

type Point = [number, number];
const COLORS = ["blue", "purple", "teal", "orange", "pink", "indigo", "amber", "red"];
const length = (p: Point[]) => p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
/** From a to b: straight, or with one stretch at 45° in the middle; `off` moves it aside of a line on the same way */
function way(a: Point, b: Point, off: number): Point[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], ax = Math.abs(dx), ay = Math.abs(dy), sx = Math.sign(dx), sy = Math.sign(dy);
  const mid: Point[] = !dx || !dy || ax === ay ? [] : ax > ay ? [[a[0] + (sx * (ax - ay)) / 2, a[1]], [b[0] - (sx * (ax - ay)) / 2, b[1]]] : [[a[0], a[1] + (sy * (ay - ax)) / 2], [b[0], b[1] - (sy * (ay - ax)) / 2]];
  if (!off) return [a, ...mid, b];
  const len = Math.hypot(dx, dy) || 1, flat = ax >= ay, ends: Point[] = mid.length ? mid : [[a[0] + (dx / len) * 16, a[1] + (dy / len) * 16], [b[0] - (dx / len) * 16, b[1] - (dy / len) * 16]];
  const pre: Point[] = mid.length ? [flat ? [a[0] + sx * Math.abs(off), a[1]] : [a[0], a[1] + sy * Math.abs(off)]] : [], post: Point[] = mid.length ? [flat ? [b[0] - sx * Math.abs(off), b[1]] : [b[0], b[1] - sy * Math.abs(off)]] : [];
  const move = ([x, y]: Point): Point => (flat ? [x, y + off] : [x + off, y]);
  return [a, ...pre.map(move), ...ends.map(move), ...post.map(move), b];
}

export function AgentMetroMap({ stations: given, lines: givenLines, onApprove, onReject, onSelect, title = "Agent metro map", className }: AgentMetroMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const width = Math.max(120, useWidth(root, 720) - 2);
  const [open, setOpen] = useState<string | null>(null), [keyed, setKeyed] = useState(false), [hot, setHot] = useState<string | null>(null);
  const stations = given.filter((s, i) => Number.isFinite(s.col) && Number.isFinite(s.row) && given.findIndex((o) => o.id === s.id) === i), get = (id: string) => stations.find((s) => s.id === id);
  const minCol = Math.min(0, ...stations.map((s) => s.col)), minRow = Math.min(...stations.map((s) => s.row)), cols = Math.max(0, ...stations.map((s) => s.col)) - minCol, rows = Math.max(minRow, ...stations.map((s) => s.row)) - minRow;
  const cw = clamp((width - 110) / Math.max(1, cols), 92, 170), rh = 94, W = cols * cw + 110, scale = Math.min(1, width / W), H = rows * rh + 150, left = Math.max(0, (width - W * scale) / 2), font = clamp(12 / scale, 12, 16);
  const point = (s: MetroStation): Point => [55 + (s.col - minCol) * cw, 50 + (s.row - minRow) * rh];

  const lines = givenLines.filter((l, i) => givenLines.findIndex((o) => o.id === l.id) === i).map((l, i) => {
    const stops = l.stations.filter((id, k) => get(id) && l.stations[k - 1] !== id), status = l.status ?? (l.at ? "running" : "idle");
    return { ...l, raw: l, stops, status, tint: toneColor(l.color ?? COLORS[i % COLORS.length]), index: status === "done" ? stops.length - 1 : Math.max(0, l.at ? stops.indexOf(l.at) : 0) };
  });
  const pair = (a: string, b: string) => [a, b].sort().join("\n"), shared: Record<string, string[]> = {};
  lines.forEach((l) => l.stops.slice(1).forEach((s, i) => { const k = pair(l.stops[i], s); if (!(shared[k] ??= []).includes(l.id)) shared[k].push(l.id); }));
  const drawn = lines.map((l) => {
    const points: Point[] = [], at: number[] = [0]; let total = 0;
    l.stops.forEach((id, i) => { if (!i) { points.push(point(get(id)!)); return; } const same = shared[pair(l.stops[i - 1], id)], part = way(point(get(l.stops[i - 1])!), point(get(id)!), (same.indexOf(l.id) - (same.length - 1) / 2) * 6); points.push(...part.slice(1)); at.push((total += length(part))); });
    return { ...l, points, at, total: total || 1, d: points.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join("") };
  });

  // Names go to the spot around the station that covers the fewest lines, stations and other names
  const dots: Point[] = drawn.flatMap((l) => l.points.slice(1).flatMap((q, i) => { const p = l.points[i], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6); return Array.from({ length: n }, (_, k): Point => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); }));
  const taken: { x: number; y: number; w: number; h: number }[] = stations.map((s) => { const [x, y] = point(s); return { x: x - 11, y: y - 11, w: 22, h: 22 }; });
  const spots = stations.map((s) => {
    const [x, y] = point(s), w = Math.min(font * 8.7, s.label.length * font * 0.56 + 8), h = font * 1.5;
    const all = { below: [x - w / 2, y + 15], above: [x - w / 2, y - 15 - h], right: [x + 15, y - h / 2], left: [x - 15 - w, y - h / 2], a: [x + 8, y + 12], b: [x - 8 - w, y + 12], c: [x + 8, y - 12 - h], d: [x - 8 - w, y - 12 - h] } as Record<string, Point>;
    const order = [s.labelSide ?? "below", ...Object.keys(all)];
    const best = order.map((k, i) => { const [lx, ly] = all[k]; return { x: lx, y: ly, w, cost: i * 0.1 + (lx < -2 || lx + w > W + 2 ? 60 : 0) + dots.filter((d) => d[0] > lx - 1 && d[0] < lx + w + 1 && d[1] > ly - 2 && d[1] < ly + h + 2).length + 12 * taken.filter((t) => lx < t.x + t.w && lx + w > t.x && ly < t.y + t.h && ly + h > t.y).length }; }).sort((p, q) => p.cost - q.cost)[0];
    taken.push({ x: best.x, y: best.y, w, h });
    return best;
  });

  const on = (s: MetroStation) => drawn.filter((l) => l.stops.includes(s.id)), here = (s: MetroStation) => drawn.filter((l) => l.status === "running" && l.stops[l.index] === s.id);
  const passed = (s: MetroStation) => on(s).some((l) => l.status !== "idle" && l.stops.indexOf(s.id) <= l.index);
  const state = (s: MetroStation) => (s.status === "waiting" ? "waiting for you" : s.status === "failed" ? "failed" : here(s).length ? "a train is here" : passed(s) ? "done" : "ahead");
  const lit = (kind: "line" | "station", id: string) => { if (!hot) return true; const k = hot.slice(0, hot.indexOf(":")), h = hot.slice(hot.indexOf(":") + 1); if (k === kind) return h === id; const [l, s] = kind === "line" ? [id, h] : [h, id]; return !!drawn.find((x) => x.id === l)?.stops.includes(s); };
  const show = (key: string | null, what: Parameters<NonNullable<typeof onSelect>>[0], byKey = false) => { setKeyed(byKey); setOpen(key); onSelect?.(what); };
  const hover = (key: string) => ({ onPointerEnter: () => setHot(key), onPointerLeave: () => setHot(null) });
  const news = drawn.filter((l) => l.status !== "idle" && l.stops.length).map((l) => (l.status === "done" ? `${l.name} has arrived` : `${l.name} is at ${get(l.stops[l.index])!.label}`)), last = useRef(news), [said, setSaid] = useState("");
  useEffect(() => { const fresh = news.filter((n) => !last.current.includes(n)); last.current = news; if (fresh.length) setSaid(fresh.join(". ")); }, [news.join("\n")]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section ref={root} className={cx("ax ax-agent-metro-map", className)} aria-label={title}>
      <Styles id="agent-metro-map" css={css} /><AgentStyles />
      <div className="ax-card ax-agent-metro-map__card">
        <header><b className="ax-cut">{title}</b><span className="ax-num ax-muted">{drawn.filter((l) => l.status === "done").length} of {drawn.length} arrived</span></header>
        {!stations.length ? <p className="ax-agent-metro-map__empty">No stations yet</p> :
          <div className="ax-agent-metro-map__stage" style={{ height: H * scale }}>
            <div className="ax-agent-metro-map__map" style={{ width: W, height: H, left, transform: scale < 1 ? `scale(${scale})` : undefined }}>
              <svg aria-hidden="true">
                {drawn.map((l, i) => <g key={l.id} data-dim={!lit("line", l.id) || undefined} style={{ color: l.tint, "--i": i } as CSSProperties}>
                  <path d={l.d} opacity=".28" /><path d={l.d} className="ax-agent-metro-map__done" strokeDasharray={`${l.status === "idle" ? 0 : l.at[l.index] ?? 0} ${l.total + 10}`} opacity={l.status === "idle" ? 0 : 1} />
                  {l.status === "running" && l.index < l.stops.length - 1 && <path key={l.index} d={l.d} className="ax-agent-metro-map__light" strokeDasharray={`18 ${l.total * 2}`} style={{ "--a": -(l.at[l.index] ?? 0), "--b": -((l.at[l.index + 1] ?? 0) - 18) } as CSSProperties} />}
                </g>)}
              </svg>
              {stations.map((s, i) => { const [x, y] = point(s), key = `station:${s.id}`, is = open === key, mine = on(s), many = mine.length > 1, spot = spots[i];
                return (
                  <div key={s.id} className="ax-agent-metro-map__station" data-dim={!lit("station", s.id) || undefined} style={{ left: x, top: y, "--i": i } as CSSProperties} {...hover(key)}>
                    <button type="button" data-many={many || undefined} data-status={s.status} data-passed={passed(s) || undefined} aria-expanded={is} aria-haspopup="dialog" aria-label={`${s.label}, ${many ? "interchange, " : ""}${mine.length ? `${mine.map((l) => l.name).join(" and ")} ${many ? "lines" : "line"}, ` : ""}${state(s)}`} onClick={(e) => (is ? show(null, null) : show(key, { station: s }, e.detail === 0))} style={{ color: many ? undefined : mine[0]?.tint }}>
                      <i>{s.status === "failed" && <Icon name="close" size={11} strokeWidth={3} />}{s.status === "waiting" && <b>!</b>}</i>
                      <span className="ax-cut" style={{ left: spot.x - x, top: spot.y - y, maxWidth: spot.w, minWidth: spot.w, fontSize: font }}>{s.label}</span>
                    </button>
                    <Popover open={is} onClose={() => show(null, null)} width={240} align="center" offset={16} focusOnOpen={keyed} title={s.label} aria-label={s.label}>
                      <div className="ax-agent-metro-map__info">{s.detail && <p>{s.detail}</p>}
                        <p className="ax-num"><Tag tone={s.status === "waiting" ? "amber" : s.status === "failed" ? "red" : here(s).length ? "blue" : passed(s) ? "green" : "gray"}>{s.status === "waiting" ? "Needs you" : s.status === "failed" ? "Failed" : here(s).length ? "Now" : passed(s) ? "Done" : "Ahead"}</Tag>{s.duration && ` ${s.duration}`}</p>
                        <ul>{mine.map((l) => <li key={l.id}><i style={{ background: l.tint }} />{l.name}</li>)}</ul>
                        {!!s.tools?.length && <p className="ax-agent-metro-map__tools">{s.tools.map((t, k) => <span key={k}>{t.logo}{t.name}</span>)}</p>}
                        {s.status === "waiting" && (onApprove || onReject) && <div>{onApprove && <AxButton tone="primary" onClick={() => { show(null, null); onApprove(s); }}>Approve</AxButton>}{onReject && <AxButton tone="secondary" onClick={() => { show(null, null); onReject(s); }}>Reject</AxButton>}</div>}</div>
                    </Popover>
                  </div>
                ); })}
              {drawn.map((l) => { if (l.status !== "running" || !l.stops.length) return null; const crowd = here(get(l.stops[l.index])!);
                return <span key={l.id} className="ax-agent-metro-map__train" aria-hidden="true" data-dim={!lit("line", l.id) || undefined} style={{ color: l.tint, offsetPath: `path("${l.d}")`, offsetDistance: `${l.at[l.index] ?? 0}px`, translate: `${(crowd.findIndex((c) => c.id === l.id) - (crowd.length - 1) / 2) * 24}px 0` } as CSSProperties}><PixelMark id={l.id} color="currentColor" size={14} active /></span>; })}
            </div>
          </div>}
        {drawn.length > 0 && <ul className="ax-agent-metro-map__legend" aria-label="Lines">
          {drawn.map((l) => { const key = `line:${l.id}`, is = open === key, place = l.stops.length ? get(l.stops[l.index])!.label : "", done = l.status === "idle" ? 0 : l.index + 1;
            return <li key={l.id} data-dim={!lit("line", l.id) || undefined} {...hover(key)}>
              <button type="button" aria-expanded={is} aria-haspopup="dialog" aria-label={`${l.name} line${l.model ? `, ${l.model}` : ""}, ${l.status === "done" ? "arrived" : l.status === "idle" ? "not started" : `at ${place}`}, ${done} of ${l.stops.length} stations`} onClick={(e) => (is ? show(null, null) : show(key, { line: l.raw }, e.detail === 0))}><i style={{ background: l.tint }} /><b className="ax-cut">{l.name}</b>{(l.logo || l.model) && <span>{l.logo}<span className="ax-cut">{l.model}</span></span>}</button>
              <Popover open={is} onClose={() => show(null, null)} width={220} side="top" focusOnOpen={keyed} title={l.name} description={l.model} aria-label={`${l.name} line`}><div className="ax-agent-metro-map__info"><ol>{l.stops.map((id, i) => <li key={`${id}${i}`} data-ahead={i >= done || undefined} aria-current={l.status === "running" && i === l.index ? "step" : undefined}><i style={{ background: i < done ? l.tint : undefined, color: l.tint }} />{get(id)!.label}{l.status === "running" && i === l.index && <small>now</small>}</li>)}</ol></div></Popover>
            </li>; })}
        </ul>}
      </div>
      <Live>{said}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-agent-metro-map { display: block; width: 100%; container-type: inline-size; }
.ax-agent-metro-map__card { display: flex; flex-direction: column; }
.ax-agent-metro-map__card > header { order: 0; display: flex; align-items: center; justify-content: space-between; gap: 10px; height: 44px; padding: 0 14px; }
.ax-agent-metro-map__card > header b { font-weight: 550; }
.ax-agent-metro-map__card > header span { font-size: 12px; flex: none; }
.ax-agent-metro-map .ax-agent-metro-map__empty { padding: 24px; text-align: center; color: var(--x-muted); }
.ax-agent-metro-map__stage { order: 2; position: relative; }
.ax-agent-metro-map__map { position: absolute; top: 0; transform-origin: 0 0; }
.ax-agent-metro-map__map > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.ax-agent-metro-map__map path { fill: none; stroke: currentColor; stroke-width: 5; stroke-linejoin: round; stroke-linecap: butt; }
.ax-agent-metro-map__map g { animation: ax-agent-metro-map-fade .5s ease calc(var(--i) * 120ms) backwards; transition: opacity .2s; }
.ax-agent-metro-map :is(g, li, .ax-agent-metro-map__station, .ax-agent-metro-map__train)[data-dim] { opacity: .2; }
.ax-agent-metro-map__map .ax-agent-metro-map__done { transition: stroke-dasharray .9s var(--x-ease); }
.ax-agent-metro-map__map .ax-agent-metro-map__light { stroke-linecap: round; stroke-width: 3; stroke: color-mix(in srgb, currentColor 40%, var(--x-surface)); stroke-dashoffset: var(--b); opacity: 0; animation: ax-agent-metro-map-light 2.6s ease-in-out .5s infinite; }
.ax-agent-metro-map__station { position: absolute; width: 0; height: 0; transition: opacity .2s; }
.ax-agent-metro-map__station > button { position: absolute; left: -12px; top: -12px; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; animation: ax-agent-metro-map-fade .4s ease calc(300ms + var(--i) * 50ms) backwards; }
.ax-agent-metro-map__station > button > i { display: grid; place-items: center; width: 14px; height: 14px; border-radius: 50%; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-surface), inset 0 0 0 2.5px currentColor; transition: transform .2s var(--x-ease); }
.ax-agent-metro-map__station > button[data-many] > i { width: 20px; height: 20px; box-shadow: 0 0 0 1px var(--x-surface), inset 0 0 0 2.5px var(--x-ink); }
.ax-agent-metro-map__station > button:hover > i { transform: scale(1.12); }
.ax-agent-metro-map__station > button:not([data-passed]) > span { color: var(--x-muted); }
.ax-agent-metro-map__station > button[data-status] > i { width: 20px; height: 20px; font-size: 12px; font-style: normal; color: var(--x-surface); background: var(--x-red); box-shadow: 0 0 0 2px var(--x-surface); }
.ax-agent-metro-map__station > button[data-status="waiting"] > i { background: var(--x-amber); animation: ax-agent-metro-map-breathe 1.8s ease-in-out infinite; }
.ax-agent-metro-map__station > button > span { position: absolute; margin: 12px 0 0 12px; padding: 0 3px; border-radius: 4px; line-height: 1.5; font-weight: 500; text-align: center; color: var(--x-ink); background: color-mix(in srgb, var(--x-surface) 82%, transparent); }
.ax-agent-metro-map__station > button[data-status="failed"] > span { color: var(--x-danger); }
.ax-agent-metro-map__station > button[data-status="waiting"] > span { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
.ax-agent-metro-map__train { position: absolute; left: 0; top: 0; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; background: var(--x-surface); box-shadow: 0 0 0 2px currentColor, 0 3px 8px -2px rgb(0 0 0 / .3); offset-rotate: 0deg; pointer-events: none; transition: offset-distance .9s var(--x-ease), translate .3s, opacity .2s; }
.ax-agent-metro-map__legend { order: 1; display: flex; flex-wrap: wrap; gap: 2px 6px; padding: 0 14px 8px !important; border-top: 0; }
.ax-agent-metro-map__legend li { min-width: 0; max-width: 100%; transition: opacity .2s; }
.ax-agent-metro-map__legend li > button { display: flex; align-items: center; gap: 7px; height: 26px; max-width: 100%; padding: 0 8px; border-radius: var(--x-r); background: var(--x-subtle); font-size: 12px; }
.ax-agent-metro-map__legend li > button:is(:hover, [aria-expanded="true"]) { background: var(--x-hover); }
.ax-agent-metro-map__legend li > button > i { width: 14px; height: 5px; border-radius: 3px; flex: none; }
.ax-agent-metro-map__legend b { font-weight: 550; }
.ax-agent-metro-map__legend li > button > span { display: inline-flex; align-items: center; gap: 4px; min-width: 0; color: var(--x-muted); }
.ax-agent-metro-map__info { display: grid; gap: 8px; font-size: 12px; line-height: 18px; }
.ax-agent-metro-map__info > p { color: var(--x-muted); }
.ax-agent-metro-map__info > div { display: flex; gap: 6px; }
.ax-agent-metro-map__info li { display: flex; align-items: center; gap: 8px; min-height: 22px; }
.ax-agent-metro-map__info li small { margin-left: auto; font-size: 12px; color: var(--x-muted); }
.ax-agent-metro-map__info li i { width: 9px; height: 9px; border-radius: 50%; flex: none; box-shadow: inset 0 0 0 2px currentColor; }
.ax-agent-metro-map__info ul li i { width: 14px; height: 5px; border-radius: 3px; box-shadow: none; }
.ax-agent-metro-map__info li[data-ahead] { color: var(--x-muted); }
.ax-agent-metro-map__info .ax-agent-metro-map__tools { display: flex; flex-wrap: wrap; gap: 10px; }
.ax-agent-metro-map__tools span { display: inline-flex; align-items: center; gap: 5px; }
@keyframes ax-agent-metro-map-fade { from { opacity: 0; } }
@keyframes ax-agent-metro-map-light { from { stroke-dashoffset: var(--a); opacity: 0; } 12%, 32% { opacity: .9; } 45%, to { stroke-dashoffset: var(--b); opacity: 0; } }
@keyframes ax-agent-metro-map-breathe { 50% { box-shadow: 0 0 0 2px var(--x-surface), 0 0 0 7px color-mix(in srgb, var(--x-amber) 28%, transparent); } }
`;
