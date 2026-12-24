"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, clamp } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, useInView, useReducedMotion, useWidth } from "../lib/core";
import { Popover } from "./popover";
import { Tooltip } from "./tooltip";

export type ThreatNode = {
  id: string;
  name: string;
  /** The line under the name */
  detail?: string;
  kind: "person" | "agent" | "store" | "service";
  /** Place on the grid; halves are fine */
  col: number;
  row: number;
  photo?: string;
  logo?: ReactNode;
  color?: string;
  /** Up to three short facts, e.g. "eu-west-1" */
  tags?: string[];
};
export type ThreatBoundary = { id: string; label: string; /** Ids of the nodes inside */ nodes: string[] };
export type ThreatFlow = {
  id: string;
  from: string;
  to: string;
  label: string;
  /** What it carries */
  data?: "pii" | "secret" | "internal" | "public";
  encrypted?: boolean;
  redacted?: boolean;
  risk?: { level: "high" | "medium"; title: string; fix?: string };
};
export type ThreatModelProps = {
  /** What's modelled; names the diagram for screen readers */
  name: string;
  nodes: ThreatNode[];
  /** Trust boundaries, drawn as quiet areas around their nodes */
  boundaries?: ThreatBoundary[];
  flows: ThreatFlow[];
  /** Flow ids in the order a request takes them; every flow in order by default */
  trace?: string[];
  /** Milliseconds per flow while tracing, 500 to 4000 */
  pace?: number;
  /** A risk was marked fixed in its card */
  onResolve?: (flowId: string) => void;
  className?: string;
};

const W = 184, H = 84, DX = 268, DY = 156, PAD = 22, TOP = 34;
const DATA = { pii: "Personal data", secret: "Secrets", internal: "Internal data", public: "Public data" };
type Line = ThreatFlow & { d: string; x: number; y: number; side: "left" | "right" | "top" | "bottom"; ends: [number, number][] };

/** Grid places in px, with room for the boundaries; the ports on one side of a card spread evenly */
function draw(nodes: ThreatNode[], boundaries: ThreatBoundary[], flows: ThreatFlow[]) {
  const num = (n: number) => (Number.isFinite(n) ? n : 0);
  const left = Math.min(0, ...nodes.map((n) => num(n.col))), top = Math.min(0, ...nodes.map((n) => num(n.row)));
  const at = new Map(nodes.map((n) => [n.id, { x: PAD + (num(n.col) - left) * DX, y: TOP + (num(n.row) - top) * DY }] as const));
  const lines = flows.filter((f, i) => at.has(f.from) && at.has(f.to) && f.from !== f.to && flows.findIndex((o) => o.id === f.id) === i);
  const plan = lines.map((f) => {
    const a = at.get(f.from)!, b = at.get(f.to)!, across = Math.abs(b.x - a.x) >= W;
    const out = across ? (b.x > a.x ? "right" : "left") : b.y > a.y ? "bottom" : "top";
    const into = ({ right: "left", left: "right", bottom: "top", top: "bottom" } as const)[out];
    return { f, a, b, across, out, into } as const;
  });
  const slots = new Map<string, { id: string; order: number }[]>();
  for (const p of plan) for (const [node, side, other] of [[p.f.from, p.out, p.b], [p.f.to, p.into, p.a]] as const) slots.set(`${node}/${side}`, [...(slots.get(`${node}/${side}`) ?? []), { id: p.f.id, order: p.across ? other.y : other.x }]);
  const port = (node: string, side: Line["side"], id: string): [number, number] => {
    const p = at.get(node)!, list = [...slots.get(`${node}/${side}`)!].sort((a, b) => a.order - b.order), t = (list.findIndex((s) => s.id === id) + 1) / (list.length + 1);
    return side === "left" ? [p.x, p.y + H * t] : side === "right" ? [p.x + W, p.y + H * t] : [p.x + W * t, side === "top" ? p.y : p.y + H];
  };
  const taken: [number, number][] = [];
  const drawn: Line[] = plan.map(({ f, across, out, into }) => {
    const [x1, y1] = port(f.from, out, f.id), [x2, y2] = port(f.to, into, f.id), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    // The badge sits halfway, or further along its line when another one is already there
    const on = (t: number): [number, number] => { const s = 3 * t * (1 - t) / 2, e = t * t * (3 - 2 * t), l = t ** 3 + s; return across ? [x1 + (x2 - x1) * l, y1 + (y2 - y1) * e] : [x1 + (x2 - x1) * e, y1 + (y2 - y1) * l]; };
    const spots = [0.5, 0.26, 0.74, 0.12, 0.88].map(on), [x, y] = spots.find(([a, b]) => taken.every(([c, d]) => Math.hypot(a - c, b - d) > 27)) ?? spots[0];
    taken.push([x, y]);
    return { ...f, side: into, x, y, ends: [[x1, y1], [x2, y2]], d: across ? `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}` : `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}` };
  });
  const areas = boundaries.map((b) => {
    const inside = b.nodes.map((id) => at.get(id)).filter((p) => p !== undefined);
    const [x, y] = [Math.min(...inside.map((p) => p.x)) - 16, Math.min(...inside.map((p) => p.y)) - 28];
    return { ...b, x, y, w: Math.max(...inside.map((p) => p.x)) + W + 16 - x, h: Math.max(...inside.map((p) => p.y)) + H + 16 - y };
  }).filter((b) => Number.isFinite(b.x));
  const places = [...at.values()];
  return { at, lines: drawn, areas, width: Math.max(W, ...places.map((p) => p.x + W)) + PAD, height: Math.max(H, ...places.map((p) => p.y + H)) + PAD };
}

export function ThreatModel({ name, nodes, boundaries = [], flows, trace, pace = 1300, onResolve, className }: ThreatModelProps) {
  const { at, lines, areas, width, height } = useMemo(() => draw(nodes, boundaries, flows), [nodes, boundaries, flows]);
  const box = useRef<HTMLDivElement>(null);
  const room = useWidth(box, 860);
  const seen = useInView(box);
  const reduced = useReducedMotion();
  const [open, setOpen] = useState<{ id: string; keys: boolean } | null>(null);
  const [step, setStep] = useState(0);
  const [fixed, setFixed] = useState<string[]>([]);
  const card = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: true });

  const scale = clamp(room / width, 0.62, 1), scrolls = width * scale > room + 1;
  const order = (trace ?? lines.map((l) => l.id)).map((id) => lines.find((l) => l.id === id)).filter((l) => l !== undefined);
  const ms = clamp(Number.isFinite(pace) ? pace : 1300, 500, 4000);
  const runs = !reduced && seen && order.length > 0;
  const live = runs ? order[step % order.length] : undefined;
  useEffect(() => {
    if (!runs || open) return;
    const timer = setTimeout(() => setStep((s) => s + 1), ms);
    return () => clearTimeout(timer);
  }, [runs, open, step, ms]);

  const node = (id: string) => nodes.find((n) => n.id === id)!;
  const risk = (f: ThreatFlow) => (fixed.includes(f.id) ? undefined : f.risk);
  const within = (id: string) => boundaries.filter((b) => b.nodes.includes(id)).map((b) => b.label);
  const crosses = (f: ThreatFlow) => { const a = within(f.from), b = within(f.to); return [...a.filter((l) => !b.includes(l)).map((l) => `leaves ${l}`), ...b.filter((l) => !a.includes(l)).map((l) => `enters ${l}`)].join(", "); };
  const touching = (id: string) => lines.filter((l) => l.from === id || l.to === id);
  const personal = (id: string) => lines.some((l) => l.to === id && l.data === "pii" && !l.redacted);
  const tone = (f?: ThreatFlow) => { const r = f && risk(f); return r ? (r.level === "high" ? "var(--bad)" : "var(--warn)") : undefined; };
  const toggle = (id: string) => (e: MouseEvent) => setOpen(open?.id === id ? null : { id, keys: e.detail === 0 });
  const resolve = (id: string) => { setFixed((f) => [...f, id]); onResolve?.(id); card.current?.focus(); };

  return (
    <div className={cx("ax ax-threat-model", className)} role="group" aria-label={`Threat model of ${name}`}>
      <Styles id="threat-model" css={css} /><AgentStyles />
      <div ref={box} className="ax-threat-model__scroll" data-left={(scrolls && edge.left) || undefined} data-right={(scrolls && edge.right) || undefined}
        onScroll={(e) => { const el = e.currentTarget; setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 }); setOpen(null); }}>
        {!nodes.length ? <p className="ax-muted ax-threat-model__empty">Nothing to show yet.</p> : (
          <div style={{ width: width * scale, height: height * scale, margin: "0 auto" }}>
            <div className="ax-threat-model__canvas" style={{ width, height, transform: `scale(${scale})` }}>
              {areas.map((b) => <div key={b.id} className="ax-threat-model__area" style={{ left: b.x, top: b.y, width: b.w, height: b.h }}><span className="ax-cut">{b.label}</span></div>)}
              <svg width={width} height={height} aria-hidden="true">
                {lines.map((l) => { const on = live?.id === l.id; return <g key={l.id} data-on={on || undefined} style={{ "--tone": tone(l) ?? "var(--x-blue)" } as CSSProperties}><path d={l.d} />{on && <path key={step} className="ax-threat-model__light" d={l.d} pathLength={1} style={{ animationDuration: `${ms * 0.62}ms` }} />}{l.ends.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" />)}</g>; })}
              </svg>
              <ul aria-label="Parts">
                {nodes.map((n, i) => {
                  const p = at.get(n.id)!, own = touching(n.id), risks = own.filter(risk), high = risks.some((f) => risk(f)!.level === "high"), key = `node:${n.id}`, hit = live?.to === n.id;
                  if (nodes.findIndex((o) => o.id === n.id) !== i) return null;
                  return (
                    <li key={n.id} style={{ left: p.x, top: p.y }}>
                      <button type="button" className="ax-threat-model__node" aria-haspopup="dialog" aria-expanded={open?.id === key} onClick={toggle(key)}
                        aria-label={`${n.name}${n.detail ? `, ${n.detail}` : ""}, ${n.kind}, ${own.length} flow${own.length === 1 ? "" : "s"}${risks.length ? `, ${risks.length} open risk${risks.length > 1 ? "s" : ""}` : ""}`}>
                        {hit && <span key={step} className="ax-threat-model__fill" data-from={live!.side} style={{ "--tone": tone(live) ?? "var(--x-blue)", animationDelay: `${ms * 0.5}ms`, animationDuration: `${ms * 0.5}ms` } as CSSProperties} />}
                        <span className="ax-threat-model__who"><Tile node={n} active={live?.from === n.id} /><span className="ax-cut"><bdi title={n.name}>{n.name}</bdi><small className="ax-cut" title={n.detail}>{n.detail ?? { person: "Person", agent: "Agent", store: "Data store", service: "Service" }[n.kind]}</small></span></span>
                        <span className="ax-threat-model__facts">{personal(n.id) && <em data-pii>PII</em>}{n.tags?.slice(0, 3).map((t) => <em key={t} className="ax-cut">{t}</em>)}
                          <span className="ax-num" style={{ color: risks.length ? (high ? "var(--bad)" : "var(--warn)") : undefined }}>{risks.length ? `${risks.length} risk${risks.length > 1 ? "s" : ""}` : `${own.length} flow${own.length === 1 ? "" : "s"}`}</span></span>
                      </button>
                      <Popover open={open?.id === key} onClose={() => setOpen(null)} focusOnOpen={open?.keys} width={284} title={n.name} description={n.detail}>
                        <div className="ax-threat-model__card">
                          <dl><dt>Boundary</dt><dd>{within(n.id).join(", ") || "Outside"}</dd><dt>Personal data</dt><dd>{personal(n.id) ? "Reaches it" : "None"}</dd>{!!n.tags?.length && <><dt>Facts</dt><dd>{n.tags.join(", ")}</dd></>}</dl>
                          {own.map((f) => <button type="button" key={f.id} onClick={(e) => setOpen({ id: `flow:${f.id}`, keys: e.detail === 0 })}><Icon name={f.from === n.id ? "right" : "left"} size={13} /><span className="ax-cut">{f.label}</span><span className="ax-cut ax-muted">{f.from === n.id ? "to" : "from"} {node(f.from === n.id ? f.to : f.from).name}</span>{risk(f) && <Icon name="alert" size={13} style={{ color: tone(f) }} />}</button>)}
                          {!own.length && <p className="ax-muted">Nothing goes in or out.</p>}
                        </div>
                      </Popover>
                    </li>
                  );
                })}
              </ul>
              <ul aria-label="Flows">
                {lines.map((l) => {
                  const r = risk(l), key = `flow:${l.id}`, crossing = crosses(l);
                  return (
                    <li key={l.id} style={{ left: l.x - 12, top: l.y - 12 }}>
                      <Tooltip content={l.label} disabled={open?.id === key} delay={80}>
                        <button type="button" className="ax-threat-model__flow" data-risk={r?.level} data-on={live?.id === l.id || undefined} aria-haspopup="dialog" aria-expanded={open?.id === key} onClick={toggle(key)}
                          aria-label={`${l.label}, ${node(l.from).name} to ${node(l.to).name}, ${DATA[l.data ?? "internal"].toLowerCase()}${l.redacted ? " redacted" : ""}${l.encrypted ? ", encrypted" : ""}${r ? `. ${r.level === "high" ? "High" : "Medium"} risk: ${r.title}` : ""}`}>
                          <Icon size={13} name={r ? "alert" : "right"} style={!r && l.encrypted ? { display: "none" } : undefined} />{!r && l.encrypted && <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" /></svg>}
                        </button>
                      </Tooltip>
                      <Popover open={open?.id === key} onClose={() => setOpen(null)} focusOnOpen={open?.keys} width={284} align="center" title={l.label}>
                        <div ref={card} tabIndex={-1} className="ax-threat-model__card">
                          <p dir="ltr" className="ax-threat-model__route"><bdi>{node(l.from).name}</bdi><Icon name="right" size={12} /><bdi>{node(l.to).name}</bdi></p>
                          <dl><dt>Carries</dt><dd>{DATA[l.data ?? "internal"]}{l.data === "pii" && (l.redacted ? ", redacted" : ", unredacted")}</dd><dt>Encrypted</dt><dd>{l.encrypted ? "Yes" : "No"}</dd><dt>Boundary</dt><dd>{crossing ? crossing[0].toUpperCase() + crossing.slice(1) : "Stays inside"}</dd></dl>
                          {l.risk && <div className="ax-threat-model__risk" style={{ "--tone": r ? tone(l) : "var(--x-green)" } as CSSProperties}><Tag tone={r ? (r.level === "high" ? "red" : "amber") : "green"}>{r ? `${r.level === "high" ? "High" : "Medium"} risk` : "Fixed"}</Tag><b>{l.risk.title}</b>{l.risk.fix && <p className="ax-muted">Fix: {l.risk.fix}</p>}{r && <AxButton tone="secondary" onClick={() => resolve(l.id)}><Icon name="check" size={14} /> Mark fixed</AxButton>}</div>}
                        </div>
                      </Popover>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
      </div>
      <Live>{live && !open ? `${live.label}, ${node(live.from).name} to ${node(live.to).name}${risk(live) ? `, risk: ${risk(live)!.title}` : ""}` : ""}</Live>
    </div>
  );
}

function Tile({ node: n, active }: { node: ThreatNode; active?: boolean }) {
  if (n.kind === "agent") return <span className="ax-threat-model__tile"><PixelMark id={n.id} color={n.color ?? "blue"} size={18} active={active} /></span>;
  if (n.photo) return <img className="ax-threat-model__tile" src={n.photo} alt="" />;
  if (n.logo) return <span className="ax-threat-model__tile" data-logo>{n.logo}</span>;
  if (n.kind === "store") return <span className="ax-threat-model__tile"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" /></svg></span>;
  return <Mark name={n.name} color={n.color} size={30} />;
}

const css = /* css */ `
.ax-threat-model { width: 100%; --bad: var(--ui-tmc-bad, var(--x-red)); --warn: var(--ui-tmc-warn, var(--x-amber)); }
.ax-threat-model__scroll { overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; --l: #000; --r: #000; } .ax-threat-model__scroll[data-left] { --l: transparent; } .ax-threat-model__scroll[data-right] { --r: transparent; } .ax-threat-model__scroll:is([data-left], [data-right]) { -webkit-mask: linear-gradient(90deg, var(--l), #000 36px calc(100% - 36px), var(--r)); mask: linear-gradient(90deg, var(--l), #000 36px calc(100% - 36px), var(--r)); }
.ax-threat-model__empty { padding: 30px; text-align: center; }
.ax-threat-model__canvas { position: relative; transform-origin: 0 0; } .ax-threat-model__canvas > svg { position: absolute; inset: 0; } .ax-threat-model__canvas > ul > li { position: absolute; }
.ax-threat-model__area { position: absolute; border-radius: 16px; background: var(--x-subtle); box-shadow: inset 0 0 0 1px var(--x-border); } .ax-threat-model__area > span { position: absolute; left: 12px; top: 5px; max-width: calc(100% - 24px); font-size: 11.5px; line-height: 17px; font-weight: 500; color: var(--x-muted); }
.ax-threat-model__canvas path { fill: none; stroke-linecap: round; } .ax-threat-model__canvas > svg path { stroke: var(--x-border2); stroke-width: 1.5; transition: stroke .3s; } .ax-threat-model__canvas > svg [data-on] > path { stroke: color-mix(in srgb, var(--tone) 40%, var(--x-border2)); }
.ax-threat-model__canvas > svg .ax-threat-model__light { stroke: var(--tone) !important; stroke-width: 2.5; stroke-dasharray: .3 1.4; stroke-dashoffset: -1.1; filter: drop-shadow(0 0 3px var(--tone)); animation: ax-threat-model-run 1s ease-in-out backwards; }
.ax-threat-model__canvas circle { fill: var(--x-surface); stroke: var(--x-border2); stroke-width: 1.5; transition: stroke .3s; } .ax-threat-model__canvas [data-on] > circle { stroke: var(--tone); }
.ax-threat-model__node { position: relative; display: flex; flex-direction: column; justify-content: space-between; width: ${W}px; height: ${H}px; padding: 10px 11px 9px; border-radius: 12px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 1px 3px color-mix(in srgb, var(--x-ink) 7%, transparent); overflow: hidden; transition: box-shadow .15s; } .ax-threat-model__node:is(:hover, [aria-expanded="true"]) { box-shadow: 0 0 0 1px var(--x-border2), 0 3px 10px color-mix(in srgb, var(--x-ink) 9%, transparent); } .ax-threat-model__node > * { position: relative; }
.ax-threat-model__node > .ax-threat-model__fill { position: absolute; inset: 0; opacity: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--tone) 24%, transparent), transparent); animation: ax-threat-model-right .6s ease-out; } .ax-threat-model__fill[data-from="right"] { animation-name: ax-threat-model-left !important; } .ax-threat-model__fill[data-from="top"] { background: linear-gradient(transparent, color-mix(in srgb, var(--tone) 24%, transparent), transparent) !important; animation-name: ax-threat-model-down !important; } .ax-threat-model__fill[data-from="bottom"] { background: linear-gradient(transparent, color-mix(in srgb, var(--tone) 24%, transparent), transparent) !important; animation-name: ax-threat-model-up !important; }
.ax-threat-model__who { display: flex; align-items: center; gap: 9px; min-width: 0; font-weight: 600; line-height: 17px; } .ax-threat-model__who small { display: block; font-size: 11.5px; font-weight: 400; line-height: 15px; color: var(--x-muted); }
.ax-threat-model__tile { display: grid; place-items: center; width: 30px; height: 30px; flex: none; border-radius: 8px; background: var(--x-subtle); color: var(--x-muted); object-fit: cover; } .ax-threat-model__tile[data-logo] > * { width: 18px; height: 18px; }
.ax-threat-model__facts { display: flex; align-items: center; gap: 4px; font-size: 11px; line-height: 16px; color: var(--x-muted); } .ax-threat-model__facts em { font-style: normal; padding: 0 5px; border-radius: 4px; background: var(--x-subtle); } .ax-threat-model__facts em[data-pii] { flex: none; color: color-mix(in srgb, var(--x-purple) 80%, var(--x-ink)); background: color-mix(in srgb, var(--x-purple) 13%, transparent); font-weight: 600; } .ax-threat-model__facts > .ax-num { margin-left: auto; white-space: nowrap; font-weight: 500; }
.ax-threat-model__flow { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 7px; background: var(--x-surface); color: var(--x-muted); box-shadow: 0 0 0 1px var(--x-border2); transition: box-shadow .2s, color .2s; } .ax-threat-model__flow:hover { color: var(--x-ink); } .ax-threat-model__flow[data-on] { box-shadow: 0 0 0 1.5px var(--x-blue); color: var(--x-blue); } .ax-threat-model__flow[data-risk] { color: var(--x-surface); background: var(--bad); box-shadow: 0 0 0 3px color-mix(in srgb, var(--bad) 20%, transparent); } .ax-threat-model__flow[data-risk="medium"] { background: var(--warn); box-shadow: 0 0 0 3px color-mix(in srgb, var(--warn) 22%, transparent); }
.ax-threat-model__card { display: grid; gap: 2px; font-size: 12px; line-height: 18px; outline: 0; } .ax-threat-model__card dl { display: grid; grid-template-columns: 88px minmax(0, 1fr); gap: 3px 8px; margin: 4px 0 6px; } .ax-threat-model__card dt { color: var(--x-muted); } .ax-threat-model__card dd { margin: 0; overflow-wrap: anywhere; } .ax-threat-model__card p { margin: 0; }
.ax-threat-model__card > button { display: flex; align-items: center; gap: 7px; height: 30px; margin: 0 -7px; padding: 0 7px; border-radius: var(--x-r); } .ax-threat-model__card > button:hover { background: var(--x-subtle); } .ax-threat-model__card > button svg { flex: none; color: var(--x-faint); } .ax-threat-model__card > button > :nth-child(2) { font-weight: 500; flex-shrink: .5; } .ax-threat-model__card > button > :last-child:is(svg) { margin-left: auto; }
.ax-threat-model__route { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; color: var(--x-muted); }
.ax-threat-model__risk { display: grid; justify-items: start; gap: 5px; margin-top: 4px; padding: 10px; border-radius: 9px; background: color-mix(in srgb, var(--tone) 8%, transparent); } .ax-threat-model__risk b { font-weight: 600; }
@keyframes ax-threat-model-run { from { stroke-dashoffset: .3; } to { stroke-dashoffset: -1.1; } }
@keyframes ax-threat-model-right { from { opacity: 1; transform: translateX(-100%); } to { opacity: 1; transform: translateX(100%); } }
@keyframes ax-threat-model-left { from { opacity: 1; transform: translateX(100%); } to { opacity: 1; transform: translateX(-100%); } }
@keyframes ax-threat-model-down { from { opacity: 1; transform: translateY(-100%); } to { opacity: 1; transform: translateY(100%); } }
@keyframes ax-threat-model-up { from { opacity: 1; transform: translateY(100%); } to { opacity: 1; transform: translateY(-100%); } }
`;
