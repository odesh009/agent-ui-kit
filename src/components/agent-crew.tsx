"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { AgentStyles, PixelMark, clamp, formatCompact, formatDuration, formatMoney, useBoxes, useNow, type Box } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, useReducedMotion, useWidth } from "../lib/core";
import { Popover } from "./popover";
import { Select } from "./select";

export type CrewStatus = "active" | "idle" | "paused" | "waiting" | "done" | "failed";
export type CrewAgent = {
  id: string;
  name: string;
  status: CrewStatus;
  /** One line: what it does, or resting, what it did last */
  activity?: string;
  /** How full its context window is, 0-1 */
  context?: number;
  /** The window's size in tokens, for "136k / 200k" */
  contextLimit?: number;
  model?: string;
  /** The maker's logo, next to the model in the details */
  modelLogo?: ReactNode;
  tools?: { logo?: ReactNode; name: string }[];
  /** The last thing it was handed */
  last?: { from: string; text: string };
  /** What it was asked, in the details */
  task?: string;
  /** Epoch milliseconds */
  started?: number;
  ended?: number;
  cost?: number;
  /** A mark instead of its pixel pattern */
  logo?: ReactNode;
  children?: CrewAgent[];
};
export type CrewHandoff = { id: string; /** Agent id */ from: string; /** Agent id */ to: string; label?: string };
export type CrewProject = { id: string; name: string; working?: number; needsYou?: number };
export type CrewAction = "message" | "pause" | "stop" | "resume" | "approve" | "decline" | "retry";
export type AgentCrewProps = {
  /** The lead; its children sit below it, their children hang under them as smaller cards */
  root: CrewAgent;
  /** Each new id runs a light along the connectors; the ones there on mount don't run */
  handoffs?: CrewHandoff[];
  title?: string;
  /** A project switcher in place of the title */
  projects?: CrewProject[];
  /** Id of the chosen project; pass its crew as root */
  project?: string;
  onProjectChange?: (id: string) => void;
  /** Adds steering to the details; update the agent from your data */
  onSteer?: (agent: CrewAgent, action: CrewAction, message?: string) => void;
  /** A click or Enter on a card; its details open as well */
  onSelect?: (agent: CrewAgent) => void;
  formatCost?: (amount: number) => string;
  className?: string;
};

const STATUS: Record<CrewStatus, string> = { active: "Working", idle: "Idle", paused: "Paused", waiting: "Needs you", done: "Done", failed: "Failed" };
const DID: Record<CrewAction, string> = { message: "Sent a message to", pause: "Paused", stop: "Stopped", resume: "Resumed", approve: "Approved", decline: "Declined", retry: "Retrying" };
const COLORS = ["purple", "teal", "orange", "pink", "green", "amber"], HOP = 420;
const FALL: Record<string, string> = { blue: "var(--x-blue)", purple: "var(--x-purple)", teal: "var(--aui-teal, #14a3a3)", orange: "var(--aui-orange, #e8703a)", pink: "var(--aui-pink, #e0559b)", green: "var(--x-green)", amber: "var(--x-amber)" };
const palette = (name: string) => `var(--ui-acrc-${name}, ${FALL[name]})`;
const money = (n: number) => (n > 0 && n < 0.01 ? "<$0.01" : formatMoney(n));
const long = (ms: number) => { const h = Math.floor(ms / 3_600_000); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : ms < 1000 ? "0s" : formatDuration(ms); };
const share = (n?: number) => (Number.isFinite(n) ? clamp(n!, 0, 1) : 0);
type Node = { agent: CrewAgent; parent?: Node; depth: number; color: string; kids: Node[] };

function grow(agent: CrewAgent, parent: Node | undefined, color: string, seen: Set<string>): Node {
  seen.add(agent.id);
  const node: Node = { agent, parent, depth: parent ? parent.depth + 1 : 0, color, kids: [] };
  (agent.children ?? []).forEach((c, i) => { if (!seen.has(c.id)) node.kids.push(grow(c, node, parent ? color : palette(COLORS[i % COLORS.length]), seen)); });
  return node;
}
const flat = (n: Node): Node[] => [n, ...n.kids.flatMap(flat)];

export function AgentCrew({ root, handoffs = [], title = "Crew", projects, project, onProjectChange, onSteer, onSelect, formatCost = money, className }: AgentCrewProps) {
  const body = useRef<HTMLDivElement>(null);
  const wide = useWidth(body, 760) >= 700 && (root.children?.length ?? 0) <= 3;
  const boxes = useBoxes(body, [root, wide]);
  const reduced = useReducedMotion();
  const tree = grow(root, undefined, palette("blue"), new Set()), nodes = flat(tree);
  const find = (id: string) => nodes.find((n) => n.agent.id === id);
  const [stop, setStop] = useState(root.id);
  const [open, setOpen] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [runs, setRuns] = useState<{ id: string; hops: { from: Node; to: Node }[] }[]>([]);
  const known = useRef<Set<string> | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const active = find(open ?? "") ? open : null, tab = find(stop) ? stop : root.id;
  known.current ??= new Set(handoffs.map((h) => h.id));

  useEffect(() => {
    for (const h of handoffs) {
      if (known.current!.has(h.id)) continue;
      known.current!.add(h.id);
      const from = find(h.from), to = find(h.to);
      if (!from || !to) continue;
      setSaid(`${from.agent.name} handed to ${to.agent.name}${h.label ? `: ${h.label}` : ""}`);
      if (reduced || from === to) continue;
      // Up to the agent both report to, then down again
      const up: Node[] = [from], down: Node[] = [to], line = new Set<Node>();
      for (let n: Node | undefined = to; n; n = n.parent) line.add(n);
      while (!line.has(up[up.length - 1])) up.push(up[up.length - 1].parent!);
      while (down[0] !== up[up.length - 1]) down.unshift(down[0].parent!);
      const way = [...up, ...down.slice(1)], hops = way.slice(1).map((n, i) => ({ from: way[i], to: n }));
      setRuns((r) => [...r, { id: h.id, hops }]);
      const timer = setTimeout(() => { timers.current.delete(timer); setRuns((r) => r.filter((x) => x.id !== h.id)); }, hops.length * HOP + 1500);
      timers.current.add(timer);
    }
  }, [handoffs, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const all = timers.current; return () => { all.forEach(clearTimeout); all.clear(); }; }, []);

  /** From the parent's bottom edge to the child: side by side a curve, indented an elbow */
  const path = (parent: Node, child: Node) => {
    const a: Box | undefined = boxes[parent.agent.id], b: Box | undefined = boxes[child.agent.id];
    if (!a || !b) return "";
    if (wide && !parent.parent) { const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y = (y1 + b.y) / 2, r = Math.min(10, Math.abs(x2 - x1) / 2) * Math.sign(x2 - x1), q = Math.abs(r); return `M${x1} ${y1}V${y - q}Q${x1} ${y} ${x1 + r} ${y}H${x2 - r}Q${x2} ${y} ${x2} ${y + q}V${b.y}`; }
    const x = a.x + 14, y = b.y + b.h / 2;
    return `M${x} ${a.y + a.h}V${y - 8}Q${x} ${y} ${x + 8} ${y}H${b.x}`;
  };
  const walk = (event: KeyboardEvent) => {
    const el = event.target as HTMLElement, id = el.dataset.node;
    if (!id || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); el.click(); return; }
    const all = [...body.current!.querySelectorAll<HTMLElement>("[role=treeitem]")], i = all.indexOf(el);
    let next: HTMLElement | undefined;
    if (event.key === "Home") next = all[0];
    else if (event.key === "End") next = all[all.length - 1];
    else if (/^Arrow/.test(event.key)) {
      event.preventDefault();
      const from = boxes[id], side = /Left|Right/.test(event.key), sign = /Right|Down/.test(event.key) ? 1 : -1;
      const mid = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
      const ranked = from ? all.filter((x) => x !== el && boxes[x.dataset.node!]).map((x) => {
        const a = mid(from), b = mid(boxes[x.dataset.node!]), along = (side ? b.x - a.x : b.y - a.y) * sign, off = Math.abs(side ? b.y - a.y : b.x - a.x);
        return { x, along, cost: along + off * 2 };
      }).filter((r) => r.along > 8).sort((a, b) => a.cost - b.cost) : [];
      // Indented there is nothing beside a card, so left and right walk the list as well
      next = ranked[0]?.x ?? (side && !wide ? all[i + sign] : undefined);
    }
    if (next) { event.preventDefault(); next.focus(); }
  };

  const working = nodes.filter((n) => n.agent.status === "active").length, needs = nodes.filter((n) => n.agent.status === "waiting").length;
  const sum = [working && `${working} working`, needs && `${needs} ${needs === 1 ? "needs" : "need"} you`, `${nodes.length} ${nodes.length === 1 ? "agent" : "agents"}`].filter(Boolean).join(" · ");
  const lit = (n: Node) => runs.flatMap((r) => r.hops.map((h, i) => ({ ...h, key: r.id, i }))).filter((h) => h.to === n || h.to.agent.id === n.agent.id);

  const render = (n: Node): ReactNode => (
    <div key={n.agent.id} role="none" className="ax-agent-crew__branch" data-depth={Math.min(n.depth, 2)}>
      <CrewCard node={n} open={active === n.agent.id} tab={tab === n.agent.id} glows={lit(n).map((h) => ({ key: `${h.key}-${h.i}`, up: h.from.parent === n || h.from.parent?.agent.id === n.agent.id, delay: (h.i + 0.8) * HOP }))} onFocus={() => setStop(n.agent.id)}
        onToggle={() => { setOpen(active === n.agent.id ? null : n.agent.id); onSelect?.(n.agent); }} onClose={() => setOpen(null)} formatCost={formatCost}
        onSteer={onSteer && ((action, message) => { onSteer(n.agent, action, message); setSaid(`${DID[action]} ${n.agent.name}`); })} />
      {n.kids.length > 0 && <div role="none" className="ax-agent-crew__kids" data-side={(wide && n.depth === 0) || undefined}>{n.kids.map(render)}</div>}
    </div>
  );
  return (
    <div className={cx("ax ax-card ax-agent-crew", className)}>
      <Styles id="agent-crew" css={css} /><AgentStyles />
      <div className="ax-agent-crew__head">
        {projects?.length ? <Select size="sm" className="ax-agent-crew__projects" aria-label="Project" value={project ?? projects[0].id} onChange={(id) => onProjectChange?.(id)}
          options={projects.map((p) => ({ value: p.id, label: p.name, description: [p.working && `${p.working} working`, p.needsYou && `${p.needsYou} ${p.needsYou === 1 ? "needs" : "need"} you`].filter(Boolean).join(" · ") || "Quiet" }))} />
          : <b className="ax-cut" title={title}>{title}</b>}
        <span className="ax-num ax-muted ax-cut ax-agent-crew__sum">{sum}</span>
      </div>
      <div ref={body} className="ax-agent-crew__body" role="tree" aria-label={projects?.find((p) => p.id === project)?.name ?? title} onKeyDown={walk} key={project}>
        <svg className="ax-agent-crew__lines" aria-hidden="true">
          {nodes.filter((n) => n.parent).map((n) => <path key={n.agent.id} d={path(n.parent!, n)} pathLength={1} />)}
          {runs.flatMap((r) => r.hops.map((h, i) => {
            const down = h.to.parent?.agent.id === h.from.agent.id;
            return [0.08, 0.18, 0.3].map((l) => <path key={`${r.id}-${i}-${l}`} className="ax-agent-crew__light" data-up={!down || undefined} d={down ? path(h.from, h.to) : path(h.to, h.from)} pathLength={1} strokeDasharray={`${l} 3`} style={{ stroke: down ? h.from.color : h.to.color, "--l": l, animationDelay: `${i * HOP}ms` } as CSSProperties} />);
          }))}
        </svg>
        {render(tree)}
      </div>
      <Live>{said}</Live>
    </div>
  );
}

type CardProps = { node: Node; open: boolean; tab: boolean; glows: { key: string; up: boolean; delay: number }[]; onFocus: () => void; onToggle: () => void; onClose: () => void; formatCost: (n: number) => string; onSteer?: (action: CrewAction, message?: string) => void };
function CrewCard({ node, open, tab, glows, onFocus, onToggle, onClose, formatCost, onSteer }: CardProps) {
  const card = useRef<HTMLDivElement>(null);
  const { agent: a, color, depth } = node, full = share(a.context), pct = Math.round(full * 100), tools = a.tools ?? [];
  const known = Number.isFinite(a.context), status = STATUS[a.status] ?? "Idle";
  return (
    <>
      <div ref={card} role="treeitem" aria-level={depth + 1} aria-haspopup="dialog" aria-label={`${a.name}: ${status}${a.activity ? `, ${a.activity}` : ""}${known ? `, context ${pct}%` : ""}`} tabIndex={tab ? 0 : -1} data-node={a.id} data-status={a.status} data-open={open || undefined}
        className="ax-agent-crew__card" data-small={depth > 1 || undefined} style={{ "--c": color } as CSSProperties} onFocus={onFocus} onClick={onToggle}>
        {glows.map((g) => <span key={g.key} className="ax-agent-crew__glow" data-up={g.up || undefined} style={{ animationDelay: `${g.delay}ms` }} />)}
        <div className="ax-agent-crew__name">
          {a.logo ? <span className="ax-agent-crew__logo">{a.logo}</span> : <PixelMark id={a.id} color={color} size={depth > 1 ? 16 : 20} active={a.status === "active"} />}
          <span className="ax-cut"><b title={a.name}>{a.name}</b>{a.model && depth < 2 && <small>{a.model}</small>}</span>
          <span className="ax-agent-crew__status">{status}</span>
        </div>
        <div className={cx("ax-cut ax-agent-crew__activity", a.status === "active" && "ax-shimmer")} title={a.activity}>{a.activity || status}</div>
        {depth < 2 && (
          <div className="ax-agent-crew__foot">
            <span className="ax-agent-crew__bar" title={`Context ${pct}%`}><i style={{ width: `${pct}%` }} data-level={full >= 0.95 ? "red" : full >= 0.8 ? "amber" : undefined} /></span><span className="ax-num">{known ? `${pct}%` : "–"}</span>
            {tools.length > 0 && <span className="ax-agent-crew__tools">{(tools.length > 4 ? tools.slice(0, 3) : tools).map((t, i) => <span key={i} title={t.name}>{t.logo ?? <Mark name={t.name} size={16} />}</span>)}{tools.length > 4 && <em className="ax-num">+{tools.length - 3}</em>}</span>}
          </div>
        )}
        {depth < 2 && <div className="ax-agent-crew__last" title={a.last && `${a.last.from}: ${a.last.text}`}>{a.last ? <><Icon name="right" size={12} /><span className="ax-cut">{a.last.from}</span><span className="ax-cut">{a.last.text}</span></> : <span className="ax-cut">Nothing handed over yet</span>}</div>}
      </div>
      {open && <CrewDetails agent={a} anchor={card} color={color} onClose={onClose} formatCost={formatCost} onSteer={onSteer} />}
    </>
  );
}

function CrewDetails({ agent: a, anchor, color, onClose, formatCost, onSteer }: { agent: CrewAgent; anchor: RefObject<HTMLDivElement | null>; color: string; onClose: () => void; formatCost: (n: number) => string; onSteer?: CardProps["onSteer"] }) {
  const live = a.status === "active" && !a.ended, now = useNow(live && a.started !== undefined);
  const [draft, setDraft] = useState<string | null>(null);
  const steer = useRef<HTMLDivElement>(null);
  const back = () => requestAnimationFrame(() => steer.current?.querySelector<HTMLElement>("button:last-child")?.focus());
  const [width] = useState(() => Math.max(232, anchor.current?.offsetWidth ?? 260));
  const time = Number.isFinite(a.started) ? long(Math.max(0, (a.ended ?? now) - a.started!)) : undefined;
  const tokens = Number.isFinite(a.contextLimit) ? `${formatCompact(Math.round(share(a.context) * a.contextLimit!)).toLowerCase()} / ${formatCompact(a.contextLimit!).toLowerCase()}` : undefined;
  const usage = [time, Number.isFinite(a.cost) && formatCost(a.cost!), tokens && `${tokens} tokens`].filter(Boolean).join(" · ");
  const actions: [CrewAction, string][] = a.status === "active" ? [["pause", "Pause"], ["stop", "Stop"]] : a.status === "paused" ? [["resume", "Resume"]] : a.status === "waiting" ? [["approve", "Approve"], ["decline", "Decline"]] : a.status === "failed" ? [["retry", "Retry"]] : [];
  const send = () => { if (draft?.trim()) onSteer!("message", draft.trim()); setDraft(null); back(); };
  const row = (label: string, value: ReactNode) => value && <><dt>{label}</dt><dd>{value}</dd></>;
  return (
    <Popover open onClose={() => { if (draft !== null) { setDraft(null); back(); } else onClose(); }} anchor={anchor} width={width} aria-label={a.name} unstyled className="ax-agent-crew__details" style={{ "--c": color } as CSSProperties}>
      <div onClick={(e) => e.stopPropagation()}>
        <div className="ax-agent-crew__name"><b className="ax-cut">{a.name}</b><span className="ax-agent-crew__status" data-status={a.status}>{STATUS[a.status]}</span><AxButton square aria-label="Close" onClick={() => { onClose(); anchor.current?.focus(); }}><Icon name="close" size={14} /></AxButton></div>
        <dl>
          {row("Task", a.task)}
          {row("Model", a.model && <span className="ax-agent-crew__model">{a.modelLogo}{a.model}</span>)}
          {row("Usage", usage && <span className="ax-num">{usage}</span>)}
          {row("Tools", a.tools?.map((t) => t.name).join(", "))}
          {row("Last handed", a.last && `${a.last.from}: ${a.last.text}`)}
        </dl>
        {onSteer && (draft !== null
          ? <form className="ax-agent-crew__form" onSubmit={(e) => { e.preventDefault(); send(); }}><input autoFocus aria-label={`Message to ${a.name}`} placeholder="A short instruction" value={draft} onChange={(e) => setDraft(e.target.value)} /><AxButton type="submit" tone="primary" square aria-label="Send" disabled={!draft.trim()}><Icon name="up" size={14} /></AxButton></form>
          : <div ref={steer} className="ax-agent-crew__steer">{actions.map(([id, label]) => <AxButton key={id} tone={id === "approve" ? "primary" : "secondary"} onClick={() => onSteer(id)}>{label}</AxButton>)}<AxButton tone="secondary" onClick={() => setDraft("")}>Message</AxButton></div>)}
      </div>
    </Popover>
  );
}

const css = /* css */ `
.ax-agent-crew { width: 100%; container-type: inline-size; }
.ax-agent-crew__head { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 14px; border-bottom: 1px solid var(--x-border); }
.ax-agent-crew__head > b { font-weight: 600; }
.ax-agent-crew__projects { width: 210px; flex: 0 0 auto; max-width: 55%; margin-left: -6px; }
.ax-agent-crew__sum { margin-left: auto; font-size: 12px; white-space: nowrap; }
.ax-agent-crew__body { position: relative; padding: 18px 14px; }
.ax-agent-crew__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ax-agent-crew__lines path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; stroke-dasharray: 1; animation: ax-agent-crew-draw .6s var(--x-ease) .1s backwards; }
.ax-agent-crew__lines .ax-agent-crew__light { stroke-width: 2.5; opacity: .4; stroke-dashoffset: 1; animation: ax-agent-crew-light ${HOP}ms linear both; }
.ax-agent-crew__lines .ax-agent-crew__light[data-up] { animation-direction: reverse; }
.ax-agent-crew__branch { min-width: 0; }
.ax-agent-crew__kids { display: grid; gap: 12px; margin-top: 12px; padding-left: 30px; }
.ax-agent-crew__kids[data-side] { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 14px; align-items: start; margin-top: 36px; padding: 0; }
.ax-agent-crew__branch:has(> .ax-agent-crew__kids[data-side]) > .ax-agent-crew__card { max-width: 206px; margin-inline: auto; }
.ax-agent-crew__kids[data-side] > .ax-agent-crew__branch { width: 100%; max-width: 206px; justify-self: center; }
.ax-agent-crew__card { position: relative; padding: 10px 12px; border-radius: calc(var(--x-rl) - 2px); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 1px 2px rgb(0 0 0 / .04); cursor: pointer; overflow: hidden; animation: ax-in .4s var(--x-ease) backwards; }
.ax-agent-crew__branch[data-depth="1"] > .ax-agent-crew__card { animation-delay: 70ms; }
.ax-agent-crew__branch[data-depth="2"] > .ax-agent-crew__card { animation-delay: 140ms; }
.ax-agent-crew__card:is(:hover, [data-open]) { box-shadow: 0 0 0 1px var(--x-border2), 0 1px 2px rgb(0 0 0 / .04); }
.ax-agent-crew__card > * { position: relative; }
.ax-agent-crew .ax-agent-crew__glow { position: absolute; inset: 0; opacity: 0; background: linear-gradient(to bottom, color-mix(in srgb, var(--c) 38%, transparent), color-mix(in srgb, var(--c) 10%, transparent) 45%, transparent 85%) 0 0 / 100% 100% no-repeat; animation: ax-agent-crew-glow 1.3s ease-out both; }
.ax-agent-crew .ax-agent-crew__glow[data-up] { transform: scaleY(-1); }
.ax-agent-crew__name { display: flex; align-items: center; gap: 9px; min-width: 0; height: 32px; }
.ax-agent-crew__card[data-small] { padding: 6px 10px; }
.ax-agent-crew__card[data-small] .ax-agent-crew__name { height: 20px; }
.ax-agent-crew__name > .ax-cut { flex: 1; line-height: 16px; }
.ax-agent-crew__name b { font-weight: 550; }
.ax-agent-crew__name small { display: block; font-size: 12px; color: var(--x-muted); overflow: hidden; text-overflow: ellipsis; }
.ax-agent-crew__logo { display: grid; place-items: center; width: 20px; height: 20px; flex: none; }
.ax-agent-crew__status { flex: none; font-size: 12px; color: var(--x-muted); }
:is(.ax-agent-crew__card[data-status="waiting"], .ax-agent-crew__name) .ax-agent-crew__status[data-status="waiting"], .ax-agent-crew__card[data-status="waiting"] .ax-agent-crew__status { color: color-mix(in srgb, var(--x-amber) 75%, var(--x-ink)); font-weight: 550; }
.ax-agent-crew__card[data-status="failed"] .ax-agent-crew__status, .ax-agent-crew__status[data-status="failed"] { color: var(--x-danger); font-weight: 550; }
.ax-agent-crew__activity { height: 20px; margin-top: 2px; color: var(--x-muted); }
.ax-agent-crew__foot { display: flex; align-items: center; gap: 8px; height: 20px; margin-top: 4px; font-size: 12px; color: var(--x-muted); }
.ax-agent-crew__bar { flex: 1; max-width: 90px; height: 4px; border-radius: 4px; background: var(--x-subtle); overflow: hidden; }
.ax-agent-crew__bar i { display: block; height: 100%; border-radius: inherit; background: var(--c); transition: width .5s var(--x-ease), background-color .3s; }
.ax-agent-crew__bar i[data-level="amber"] { background: var(--x-amber); }
.ax-agent-crew__bar i[data-level="red"] { background: var(--x-red); }
.ax-agent-crew__tools { display: flex; align-items: center; gap: 3px; margin-left: auto; }
.ax-agent-crew__tools > span { display: grid; place-items: center; width: 16px; height: 16px; }
.ax-agent-crew__tools em { font-style: normal; font-size: 11px; }
.ax-agent-crew__last { display: flex; align-items: center; gap: 5px; height: 20px; margin-top: 4px; font-size: 12px; color: var(--x-faint); }
.ax-agent-crew__last svg { flex: none; }
.ax-agent-crew__last .ax-cut:first-of-type { flex: 0 100 auto; font-weight: 500; color: var(--x-muted); }
.ax-agent-crew__last .ax-cut:only-of-type { font-weight: 400; color: var(--x-faint); }
.ax-agent-crew__details { padding: 6px 8px 10px 12px; border: 0; border-radius: var(--x-rl); background: var(--x-overlay); color: var(--x-ink); box-shadow: var(--x-pop); outline: 0; cursor: auto; }
.ax-agent-crew__details .ax-agent-crew__name b { flex: 1; font-weight: 600; }
.ax-agent-crew__details dl { display: grid; gap: 1px; padding-right: 4px; }
.ax-agent-crew__details dt { font-size: 12px; color: var(--x-muted); }
.ax-agent-crew__details dd { margin-bottom: 6px !important; overflow-wrap: anywhere; }
.ax-agent-crew__model { display: inline-flex; align-items: center; gap: 6px; }
.ax-agent-crew__steer { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.ax-agent-crew__form { display: flex; align-items: center; gap: 4px; padding: 3px 3px 3px 9px; border-radius: var(--x-r); box-shadow: 0 0 0 1px var(--x-border2); margin-right: 4px; }
.ax-agent-crew__form:focus-within { box-shadow: 0 0 0 1px var(--x-muted); }
.ax-agent-crew__form input { flex: 1; }
@keyframes ax-agent-crew-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-crew-light { from { stroke-dashoffset: calc(var(--l) / 2 + .15); } to { stroke-dashoffset: calc(var(--l) / 2 - 1.15); } }
@keyframes ax-agent-crew-glow { 0% { opacity: 0; background-size: 100% 20%; } 18% { opacity: 1; background-size: 100% 55%; } to { opacity: 0; background-size: 100% 130%; } }
@media (prefers-reduced-motion: reduce) { .ax-agent-crew__glow { display: none; } }
`;
