"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, Dot, PixelMark, curve, toneColor, useBoxes } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, useReducedMotion, useWidth } from "../lib/core";

export type BoardAgent = {
  id: string;
  name: string;
  /** Without one the agent gets its pixel mark */
  logo?: ReactNode;
  /** Colors its lines and sparks */
  tone?: string;
  /** Working while one of its updates is on its way when left out */
  status?: "working" | "idle";
};
export type BoardProject = {
  id: string;
  name: string;
  source?: { name: string; logo?: ReactNode };
  /** Waits for a person: turns the card red with a Review button */
  needs?: { agent?: string; text: string };
};
export type BoardOutput = { id: string; name: string; icon?: ReactNode };
export type BoardLead = {
  id: string;
  name: string;
  logo?: ReactNode;
  tone?: string;
  /** Ids of the agents it hands work to */
  agents: string[];
};
export type BoardDestination = {
  id: string;
  name: string;
  icon?: ReactNode;
  /** Ids of the outputs that end up here */
  from: string[];
};
export type BoardUpdate = {
  id: string;
  agent: string;
  project: string;
  text: string;
  /** Id of the output it made */
  output?: string;
  /** Short reference, e.g. "#603" */
  ref?: string;
};
export type AgentBoardProps = {
  agents: BoardAgent[];
  projects: BoardProject[];
  /** Left out, the board has two rows */
  outputs?: BoardOutput[];
  /** A row above the agents: who hands them work */
  leads?: BoardLead[];
  /** A row below the outputs: where they end up */
  destinations?: BoardDestination[];
  /** Oldest first; they draw the lines, fill the counts and the activity bars */
  updates: BoardUpdate[];
  onReview?: (project: BoardProject) => void;
  /** Turns the cards into buttons */
  onOpen?: (card: { kind: "agent" | "project" | "output"; id: string }) => void;
  /** A card's id: its lines and the cards they join stay, everything else fades back */
  highlight?: string | null;
  /** The pointer or the focus on a card; hand it back as highlight */
  onHighlight?: (id: string | null) => void;
  /** A name for screen readers */
  title?: string;
  className?: string;
};

const LAND = 700, DONE = 1300, BARS = 16;
type Edge = { key: string; from: string; to: string; tone: string };

export function AgentBoard({ agents, projects, outputs = [], leads = [], destinations = [], updates, onReview, onOpen, highlight, onHighlight, title = "Agent board", className }: AgentBoardProps) {
  const root = useRef<HTMLDivElement>(null);
  const wide = useWidth(root, 720) >= 640;
  const reduced = useReducedMotion();
  const boxes = useBoxes(root, [agents, projects, outputs, leads, destinations, wide]);
  // How far each update is: 0 on its way, 1 in its project, 2 through. The ones there at first are through
  const [stage, setStage] = useState<Record<string, number>>(() => Object.fromEntries(updates.map((u) => [u.id, 2])));
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>[]>());
  const [said, setSaid] = useState("");
  const at = (u: BoardUpdate) => stage[u.id] ?? 0;

  useEffect(() => {
    const fresh = updates.filter((u) => stage[u.id] === undefined && !timers.current.has(u.id));
    if (!fresh.length) return;
    const set = (id: string, to: number) => setStage((s) => ({ ...s, [id]: to }));
    fresh.forEach((u) => {
      const instant = reduced || !wide;
      timers.current.set(u.id, instant ? [] : [setTimeout(() => set(u.id, 1), LAND), setTimeout(() => { set(u.id, 2); timers.current.delete(u.id); }, DONE)]);
      if (instant) set(u.id, 2);
    });
    const u = fresh[fresh.length - 1];
    setSaid(`${agents.find((a) => a.id === u.agent)?.name ?? u.agent}: ${u.text} in ${projects.find((p) => p.id === u.project)?.name ?? u.project}`);
  }, [updates, stage, reduced, wide, agents, projects]);
  useEffect(() => { const all = timers.current; return () => { all.forEach((t) => t.forEach(clearTimeout)); all.clear(); }; }, []);

  const tone = (id: string) => { const a = agents.find((x) => x.id === id); return toneColor(a?.tone, id); };
  const chain = (u: Pick<BoardUpdate, "agent" | "project" | "output">) => {
    const lead = leads.find((l) => l.agents.includes(u.agent)), dest = u.output ? destinations.find((d) => d.from.includes(u.output!)) : undefined;
    return [lead && `lead:${lead.id}`, `agent:${u.agent}`, `project:${u.project}`, u.output && `output:${u.output}`, dest && `destination:${dest.id}`].filter(Boolean) as string[];
  };
  const edges = new Map<string, Edge>();
  const link = (from: string, to: string, color: string) => { const key = `${from}>${to}`; if (!edges.has(key)) edges.set(key, { key, from, to, tone: color }); };
  leads.forEach((l) => l.agents.forEach((a) => link(`lead:${l.id}`, `agent:${a}`, toneColor(l.tone, l.id))));
  destinations.forEach((d) => d.from.forEach((o) => link(`output:${o}`, `destination:${d.id}`, "var(--x-border2)")));
  const work = [...updates, ...projects.filter((p) => p.needs?.agent).map((p) => ({ agent: p.needs!.agent!, project: p.id, output: undefined }))];
  work.forEach((u) => { link(`agent:${u.agent}`, `project:${u.project}`, tone(u.agent)); if (u.output) link(`project:${u.project}`, `output:${u.output}`, tone(u.agent)); });

  // Everything that shares a piece of work with the highlighted card
  const lit = new Set<string>(), litEdges = new Set<string>();
  if (highlight) {
    const is = (node: string) => node.slice(node.indexOf(":") + 1) === highlight;
    [...work.map(chain), ...[...edges.values()].map((e) => [e.from, e.to])].forEach((c) => {
      if (c.some(is)) c.forEach((n, i) => { lit.add(n); if (i) litEdges.add(`${c[i - 1]}>${n}`); });
    });
    ["lead", "agent", "project", "output", "destination"].forEach((k) => lit.add(`${k}:${highlight}`));
  }
  /** Out of the bottom of one card into the top of the next, behind the ones in between */
  const path = (nodes: string[]) => nodes.slice(1).map((n, i) => {
    const a = boxes[nodes[i]], b = boxes[n], d = curve(a.x + a.w / 2, a.y + a.h, b.x + b.w / 2, b.y);
    return i ? d.replace("M", "L") : d;
  }).join("");

  const card = (kind: "lead" | "agent" | "project" | "output" | "destination", id: string, label: string, children: ReactNode, alert?: boolean) => {
    const opens = onOpen && (kind === "agent" || kind === "project" || kind === "output");
    return (
      <li key={id} data-node={`${kind}:${id}`} data-kind={kind} data-alert={alert || undefined} data-dim={(highlight && !lit.has(`${kind}:${id}`)) || undefined} className="ax-agent-board__card"
        {...(opens ? {} : { tabIndex: 0, "aria-label": label })}
        onPointerEnter={() => onHighlight?.(id)} onPointerLeave={() => onHighlight?.(null)} onFocus={() => onHighlight?.(id)} onBlur={() => onHighlight?.(null)}>
        {opens && <button type="button" className="ax-agent-board__open" aria-label={label} onClick={() => onOpen({ kind: kind as "agent", id })} />}
        {children}
      </li>
    );
  };
  const row = (name: string, count: number, children: ReactNode) => count > 0 && <ul aria-label={name} data-row={name} style={{ "--n": count } as CSSProperties}>{children}</ul>;
  const name = (mark: ReactNode, text: string, aside?: ReactNode) => <div className="ax-agent-board__name">{mark}<b className="ax-cut" title={text}>{text}</b>{aside}</div>;
  const landed = (n: number, test: (u: BoardUpdate) => boolean) => updates.filter((u) => at(u) >= n && test(u));

  return (
    <div className={cx("ax ax-agent-board", className)} role="group" aria-label={title}>
      <Styles id="agent-board" css={css} /><AgentStyles />
      <div ref={root} className="ax-agent-board__rows">
        {wide && (
          <svg className="ax-agent-board__lines" aria-hidden="true">
            {[...edges.values()].sort((a, b) => +litEdges.has(a.key) - +litEdges.has(b.key)).map((e) => boxes[e.from] && boxes[e.to] && (
              <path key={e.key} d={path([e.from, e.to])} pathLength={1} stroke={e.tone} data-lit={litEdges.has(e.key) || undefined} data-dim={(highlight && !litEdges.has(e.key)) || undefined} />
            ))}
            {!reduced && updates.filter((u) => at(u) < 2).map((u) => {
              const nodes = chain(u);
              if (nodes.some((n) => !boxes[n])) return null;
              const d = path(nodes);
              return <g key={u.id} stroke={tone(u.agent)}>{[0.05, 0.1, 0.17].map((n) => <path key={n} className="ax-agent-board__spark" d={d} pathLength={1} strokeDasharray={`${n} 3`} style={{ "--l": n } as CSSProperties} />)}</g>;
            })}
          </svg>
        )}
        {row("Leads", leads.length, leads.map((l) => card("lead", l.id, `${l.name}: leads ${l.agents.length} ${l.agents.length === 1 ? "agent" : "agents"}`, name(l.logo ?? <PixelMark id={l.id} color={toneColor(l.tone, l.id)} size={18} />, l.name))))}
        {row("Agents", agents.length, agents.map((a) => {
          const n = landed(1, (u) => u.agent === a.id).length, working = a.status ? a.status === "working" : updates.some((u) => u.agent === a.id && at(u) < 2);
          return card("agent", a.id, `${a.name}: ${working ? "working" : "idle"}, ${n} ${n === 1 ? "update" : "updates"}`, <>
            {name(a.logo ? <span className="ax-agent-board__logo">{a.logo}</span> : <PixelMark id={a.id} color={toneColor(a.tone, a.id)} size={18} active={working} />, a.name, <Dot tone={working ? "green" : "gray"} pulse={working} />)}
            <div className="ax-agent-board__meta ax-num">{n} {n === 1 ? "update" : "updates"}</div>
          </>);
        }))}
        {row("Projects", projects.length, projects.map((p) => {
          const mine = landed(1, (u) => u.project === p.id), last = mine[mine.length - 1];
          const text = p.needs?.text ?? last?.text;
          return card("project", p.id, `${p.name}${p.needs ? `, needs you: ${p.needs.text}` : last ? `: ${last.text}` : ": no updates yet"}`, <>
            {name(p.source?.logo ? <span className="ax-agent-board__logo">{p.source.logo}</span> : <Mark name={p.source?.name ?? p.name} size={18} />, p.name)}
            {p.source && <div className="ax-cut ax-agent-board__source">{p.source.name}</div>}
            <p className="ax-agent-board__last ax-in" key={p.needs ? "needs" : last?.id} title={text}>{p.needs && <b><Icon name="alert" size={13} /> Needs you </b>}{text ?? "No updates yet"}</p>
            {p.needs && onReview ? <AxButton tone="secondary" className="ax-agent-board__review" aria-label={`Review ${p.name}`} onClick={() => onReview(p)}>Review</AxButton>
              : <div className="ax-agent-board__bars" aria-hidden="true">{Array.from({ length: BARS }, (_, i) => { const u = mine.slice(-BARS)[i - (BARS - Math.min(BARS, mine.length))]; return <i key={i} style={{ background: u ? tone(u.agent) : "var(--x-subtle)" }} />; })}</div>}
          </>, !!p.needs);
        }))}
        {row("Outputs", outputs.length, outputs.map((o) => {
          const mine = landed(2, (u) => u.output === o.id), ref = [...mine].reverse().find((u) => u.ref)?.ref;
          return card("output", o.id, `${o.name}: ${mine.length}${ref ? `, latest ${ref}` : ""}`, <>
            {name(<span className="ax-agent-board__logo">{o.icon ?? <Icon name="folder" />}</span>, o.name, <span className="ax-num ax-agent-board__n" key={mine.length}>{mine.length}</span>)}
            <div className="ax-agent-board__meta ax-num"><span className="ax-cut ax-in" key={ref}>{ref ? `${mine.length} today · ${ref}` : "Nothing yet"}</span></div>
          </>);
        }))}
        {row("Destinations", destinations.length, destinations.map((d) => card("destination", d.id, `${d.name}, from ${d.from.map((f) => outputs.find((o) => o.id === f)?.name ?? f).join(", ")}`, name(<span className="ax-agent-board__logo">{d.icon ?? <Icon name="external" />}</span>, d.name))))}
        {!agents.length && !projects.length && <p className="ax-muted">No agents yet</p>}
      </div>
      <Live>{said}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-board { width: 100%; container-type: inline-size; position: relative; }
.ax-agent-board__rows { position: relative; display: grid; gap: 44px; }
.ax-agent-board ul { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 12px; }
.ax-agent-board__lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-agent-board__lines path { fill: none; stroke-width: 1.5; opacity: .45; stroke-dasharray: 1; animation: ax-agent-board-draw .7s var(--x-ease) backwards; transition: opacity .2s, stroke-width .2s; }
.ax-agent-board__lines path[data-lit] { opacity: 1; stroke-width: 2; }
.ax-agent-board__lines path[data-dim] { opacity: .1; }
.ax-agent-board__lines .ax-agent-board__spark { stroke-width: 3; opacity: .5; stroke-dashoffset: calc(var(--l) - 1.2); animation: ax-agent-board-spark ${DONE}ms linear both; }
.ax-agent-board__card { position: relative; min-width: 0; padding: 10px 12px; background: var(--x-surface); border-radius: calc(var(--x-rl) - 2px); box-shadow: var(--x-shadow); transition: opacity .2s, box-shadow .2s; }
.ax-agent-board__card[data-kind="agent"],.ax-agent-board__card[data-kind="output"] { padding: 9px 10px; }
.ax-agent-board__card[data-kind="agent"] .ax-agent-board__meta,.ax-agent-board__card[data-kind="output"] .ax-agent-board__meta { margin-top: 2px; }
.ax-agent-board__card[data-dim] > * { opacity: .35; }
.ax-agent-board__card > * { transition: opacity .2s; }
.ax-agent-board__card[data-alert] { background: color-mix(in srgb, var(--x-red) 6%, var(--x-surface)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-red) 55%, transparent); }
.ax-agent-board__open { position: absolute; inset: 0; border-radius: inherit; }
.ax-agent-board__card:has(.ax-agent-board__open:hover) { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-agent-board__name { display: flex; align-items: center; gap: 8px; min-width: 0; pointer-events: none; }
.ax-agent-board__name b { font-weight: 550; flex: 1; }
.ax-agent-board__logo { display: grid; place-items: center; width: 18px; height: 18px; flex: none; color: var(--x-muted); }
.ax-agent-board__logo > :is(svg, img) { max-width: 100%; max-height: 100%; }
.ax-agent-board__meta { display: flex; align-items: center; gap: 6px; margin-top: 6px; font-size: 12px; color: var(--x-muted); pointer-events: none; }
.ax-agent-board__n { margin-left: auto; font-size: 12px; font-weight: 600; color: var(--x-ink); animation: ax-agent-board-tick .3s var(--x-ease); }
.ax-agent-board__source { font-size: 12px; color: var(--x-muted); padding-left: 26px; margin-top: -2px; pointer-events: none; }
.ax-agent-board__last { margin: 6px 0 8px; font-size: 12px; line-height: 17px; height: 34px; color: var(--x-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ax-agent-board__last b { color: color-mix(in srgb, var(--x-red) 85%, var(--x-ink)); font-weight: 600; }
.ax-agent-board__last svg { vertical-align: -2px; }
.ax-agent-board .ax-agent-board__review { position: relative; width: 100%; height: 26px; color: color-mix(in srgb, var(--x-red) 85%, var(--x-ink)); }
.ax-agent-board__bars { display: flex; align-items: flex-end; gap: 2px; height: 12px; pointer-events: none; }
.ax-agent-board__bars i { flex: 0 1 4px; height: 100%; border-radius: 1px; opacity: .75; transform-origin: bottom; animation: ax-agent-board-grow .4s var(--x-ease); }
.ax-agent-board__card[data-alert] .ax-agent-board__bars { margin: 7px 0; }
@keyframes ax-agent-board-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-board-spark { from { stroke-dashoffset: var(--l); } to { stroke-dashoffset: calc(var(--l) - 1.2); } }
@keyframes ax-agent-board-tick { from { transform: translateY(5px); opacity: 0; } }
@keyframes ax-agent-board-grow { from { transform: scaleY(0); } }
@container (max-width: 639px) {
  .ax-agent-board__rows { gap: 16px; }
  .ax-agent-board ul { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .ax-agent-board ul[data-row="Projects"] { grid-template-columns: minmax(0, 1fr); }
  .ax-agent-board__last { height: auto; }
}
`;
