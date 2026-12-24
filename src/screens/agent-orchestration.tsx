"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { DropdownMenu, type DropdownMenuItem } from "../components/dropdown-menu";
import { clamp, curve, Dot, formatCompact, formatDuration, formatMoney, PixelMark, type Tone } from "../lib/agent";
import { copyText, cx, Icon, Live, Styles, useLatest } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, Loading, PageHeader, PageTabs, ShellIcon, Skeleton, SkeletonDetail, SkeletonRows, useHotkeys, useNotify, useRove, useWorkArea, type ShellIconName, type ShellUser } from "../lib/shell";

/*
 * Orchestration – a live run of many agents as a tree on a canvas you can pan and zoom, with its trace, cost and events below.
 */

export type AoStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";
export type AoTask = { label: string; status?: "todo" | "running" | "done" | "failed"; /** Id of the tool it calls */ tool?: string };
export type AoAgent = {
  id: string;
  /** Id of the agent that started it; the orchestrator has none */
  parent?: string;
  name: string;
  role?: string;
  task?: string;
  model?: string;
  maker?: string;
  /** Your own picture instead of the pixel mark */
  mark?: ReactNode;
  /** Ids of the tools it may use */
  tools?: string[];
  status: AoStatus;
  /** ms from the start of the run */
  start?: number;
  end?: number;
  tokensIn?: number;
  tokensOut?: number;
  /** Part of tokensIn */
  tokensCached?: number;
  /** Its own cost in US dollars; the branch is summed up */
  cost?: number;
  /** What a second adds while it runs */
  rate?: { tokens?: number; cost?: number };
  /** What a waiting agent asks you */
  ask?: string;
  error?: string;
  /** Id of the agent it retries */
  retryOf?: string;
  tasks?: AoTask[];
  /** Tokens in its context window */
  context?: { used: number; limit: number; parts?: { label: string; tokens: number }[] };
};
export type AoTool = { id: string; label: string; icon?: ReactNode };
export type AoSpan = { id: string; agent: string; name: string; kind: "agent" | "llm" | "tool"; start: number; end?: number; status: "running" | "done" | "failed"; detail?: string };
export type AoEvent = { id: string; at: number; agent: string; type: "start" | "handoff" | "tool" | "approval" | "error" | "retry" | "done"; text: string };
export type AoTab = "Trace" | "Tokens & cost" | "Events";
export type AoControl = "start" | "pause" | "resume" | "stop" | "restart";
const LABELS = { start: "Start run", pause: "Pause run", resume: "Resume", stop: "Stop", restart: "Run again" };
export type AgentOrchestrationScreenProps = {
  /** Called with the label of a sidebar item, the project, an earlier run's id or "Compare" */
  onNavigate?: (label: string) => void;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Project in the path */
  project?: string;
  /** The run in the path */
  runId?: string;
  /** Every agent. Pass a stable array (state) */
  agents?: AoAgent[];
  /** The tools agents call */
  tools?: AoTool[];
  /** The trace's bars. Made up from each agent's tasks when left out */
  spans?: AoSpan[];
  /** What happened. Each one shows once the clock reaches its `at` */
  events?: AoEvent[];
  /** How far the run is, in ms; the figures in `agents` describe this moment */
  elapsed?: number;
  /** Whether the clock runs on; false opens it paused */
  live?: boolean;
  /** The run panel's tab at the start */
  defaultTab?: AoTab;
  /** An agent's panel opened; null when it closed */
  onSelect?: (agent: AoAgent | null) => void;
  /** An answer to an agent that waits for you */
  onResolve?: (agent: AoAgent, answer: "approve" | "reject") => void;
  /** A run control was pressed */
  onRunControl?: (action: AoControl) => void;
  /** Words on the run controls */
  labels?: Partial<typeof LABELS>;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray cards and rows; the clock waits */
  loading?: boolean;
  /** A run that hasn't started */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const NONE: never[] = [];
const T = (list: string): AoTask[] => list.split("|").map((t) => { const [label, tool, status] = t.split(";"); return { label, tool: tool || undefined, status: (status || "done") as AoTask["status"] }; });
const AGENTS: AoAgent[] = [
  { id: "lead", name: "Lead", role: "Orchestrator", model: "Claude Opus", maker: "Anthropic", task: "Size the market for shared e-bikes in five cities", status: "running", start: 0, tokensIn: 18400, tokensOut: 2100, tokensCached: 9200, cost: 0.21, rate: { tokens: 24, cost: 0.0006 }, tasks: T("Split the question|Start four agents|Check what comes back;;running|Hand over the report;;todo"), context: { used: 31000, limit: 200000, parts: [{ label: "Instructions", tokens: 4200 }, { label: "Reports from agents", tokens: 21400 }, { label: "Conversation", tokens: 5400 }] } },
  { id: "research", parent: "lead", name: "Research", role: "Finds sources", model: "Claude Sonnet", maker: "Anthropic", tools: ["search", "browser"], task: "Collect ridership and prices per city", status: "running", start: 6000, end: 132000, tokensIn: 26100, tokensOut: 3400, tokensCached: 11800, cost: 0.13, rate: { tokens: 60, cost: 0.0009 }, tasks: T("Search for city reports;search|Sort 41 sources|Wait for the readers;;running"), context: { used: 42000, limit: 200000 } },
  { id: "survey", parent: "lead", name: "Survey", role: "Reads answers", model: "Gemini Flash", maker: "Google", tools: ["sheet"], task: "Read 1,200 survey answers", status: "done", start: 7000, end: 58000, tokensIn: 88200, tokensOut: 2600, cost: 0.06, tasks: T("Open the answers;sheet|Group them by reason|Write five findings"), context: { used: 91000, limit: 1000000 } },
  { id: "model", parent: "lead", name: "Forecast", role: "Builds the numbers", model: "Claude Opus", maker: "Anthropic", tools: ["sheet", "code"], task: "Forecast rides for 2027", status: "waiting", start: 60000, ask: "Use the paid population data set for $40? The free one ends in 2023.", tokensIn: 14900, tokensOut: 1900, tokensCached: 3100, cost: 0.12, rate: { tokens: 70, cost: 0.0014 }, tasks: T("Draft the formula;code|Load population;sheet;running|Run three cases;code;todo"), context: { used: 19000, limit: 200000 } },
  { id: "writer", parent: "lead", name: "Writer", role: "Writes the report", model: "Claude Sonnet", maker: "Anthropic", tools: ["doc"], task: "Write six pages", status: "queued", tasks: T("Outline;;todo|Write;doc;todo") },
  { id: "eu", parent: "research", name: "Reader Berlin", role: "Reads sources", model: "Claude Haiku", maker: "Anthropic", tools: ["browser"], task: "Read 14 sources on Berlin and Lyon", status: "done", start: 14000, end: 71000, tokensIn: 61200, tokensOut: 2200, cost: 0.05, tasks: T("Open 14 pages;browser|Note prices and rides") },
  { id: "us", parent: "research", name: "Reader Austin", role: "Reads sources", model: "Claude Haiku", maker: "Anthropic", tools: ["browser"], task: "Read 11 sources on Austin", status: "failed", start: 14000, end: 39000, error: "The city's open data site was down for 20 seconds.", tokensIn: 12300, tokensOut: 300, cost: 0.01, tasks: T("Open the data portal;browser;failed") },
  { id: "us2", parent: "research", name: "Reader Austin 2", role: "Reads sources", model: "Claude Haiku", maker: "Anthropic", tools: ["browser"], retryOf: "us", task: "Read 11 sources on Austin", status: "running", start: 44000, end: 118000, tokensIn: 39800, tokensOut: 1100, cost: 0.03, rate: { tokens: 310, cost: 0.0004 }, tasks: T("Open the data portal;browser|Read 11 pages;browser;running|Note prices and rides;;todo") },
];
const EVENTS: AoEvent[] = ([[0, "lead", "start", "Run started"], [6000, "lead", "handoff", "Started Research"], [7000, "lead", "handoff", "Started Survey"], [14000, "research", "handoff", "Started two readers"], [39000, "us", "error", "The open data site did not answer"], [44000, "us2", "retry", "Trying Austin again"], [58000, "survey", "done", "Five findings from 1,200 answers"], [60000, "lead", "handoff", "Started Forecast"], [71000, "eu", "done", "14 sources on Berlin and Lyon"], [86000, "model", "approval", "Asks to buy a data set for $40"], [99000, "us2", "tool", "Opened the ridership table"], [118000, "us2", "done", "11 sources on Austin"], [132000, "research", "done", "All sources are in"]] as [number, string, AoEvent["type"], string][]).map(([at, agent, type, text]) => ({ id: `e${at}`, at, agent, type, text }));
const TOOLS: AoTool[] = ([["search", "Web search", "search"], ["browser", "Browser", "globe"], ["sheet", "Sheets", "list"], ["code", "Code", "bolt"], ["doc", "Docs", "file"]] as [string, string, ShellIconName][]).map(([id, label, icon]) => ({ id, label, icon: <ShellIcon name={icon} size={13} /> }));
const STATUS: Record<AoStatus, { label: string; tone: Tone }> = { queued: { label: "Queued", tone: "gray" }, running: { label: "Running", tone: "blue" }, waiting: { label: "Needs you", tone: "amber" }, done: { label: "Done", tone: "green" }, failed: { label: "Failed", tone: "red" }, stopped: { label: "Stopped", tone: "gray" } };
const EVENT: Record<AoEvent["type"], string> = { start: "Start", handoff: "Handoff", tool: "Tool", approval: "Approval", error: "Error", retry: "Retry", done: "Done" };
const EVENT_TONE: Partial<Record<AoEvent["type"], Tone>> = { approval: "amber", error: "red", done: "green", start: "blue", handoff: "purple" };
const W = 212, H = 96, GX = 24, GY = 60, NICE = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 21600, 43200, 86400];
const n0 = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
const tokensText = (n?: number) => (n === undefined || !Number.isFinite(n) ? "-" : formatCompact(Math.round(n))), costText = (n?: number) => (n === undefined || !Number.isFinite(n) ? "-" : formatMoney(n));

type Node = { agent: AoAgent; x: number; y: number; depth: number; parent?: string; kids: string[]; index: number; of: number };
/** Children side by side under the middle of whoever started them */
function layout(agents: AoAgent[]) {
  const unique = agents.filter((a, i) => agents.findIndex((b) => b.id === a.id) === i), ids = new Set(unique.map((a) => a.id)), nodes = new Map<string, Node>();
  let next = 0;
  const place = (a: AoAgent, depth: number, parent: string | undefined, index: number, of: number) => {
    const node: Node = { agent: a, x: 0, y: depth * (H + GY), depth, parent, kids: [], index, of };
    nodes.set(a.id, node);
    const kids = unique.filter((k) => k.parent === a.id && !nodes.has(k.id));
    node.kids = kids.map((k) => k.id);
    kids.forEach((k, i) => place(k, depth + 1, a.id, i, kids.length));
    if (kids.length) node.x = (nodes.get(kids[0].id)!.x + nodes.get(kids[kids.length - 1].id)!.x) / 2;
    else { node.x = next; next += W + GX; }
  };
  const roots = unique.filter((a) => !a.parent || !ids.has(a.parent) || a.parent === a.id);
  roots.forEach((a, i) => place(a, 0, undefined, i, roots.length));
  unique.forEach((a) => { if (!nodes.has(a.id)) place(a, 0, undefined, 0, 1); });
  const list = [...nodes.values()];
  return { nodes, list, width: Math.max(W, next - GX), height: Math.max(H, ...list.map((n) => n.y + H)) };
}
type Now = { status: AoStatus; start?: number; end?: number; time?: number; tokensIn?: number; tokensOut?: number; cached?: number; cost?: number };
type Answer = { to: "running" | "stopped"; at: number };

export function AgentOrchestrationScreen({ onNavigate, workspace, project = "Market research", runId = "run_8f3a2c", agents, tools = TOOLS, spans, events, elapsed = 94000, live = true, defaultTab = "Trace", onSelect, onResolve, onRunControl, labels, user, loading, empty, className }: AgentOrchestrationScreenProps) {
  const t = { ...LABELS, ...labels }, notify = useNotify();
  const source = agents ?? AGENTS, log = events ?? (agents ? NONE : EVENTS);
  const base = Math.max(0, n0(elapsed));
  const [started, setStarted] = useState(false);
  const blank = empty && !started;
  const [seen, setSeen] = useState({ base, source, empty });
  const [clock, setClock] = useState(empty ? 0 : base);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [own, setOwn] = useState<AoEvent[]>([]);
  const [paused, setPaused] = useState(!live);
  const [stopped, setStopped] = useState(false);
  if (seen.base !== base || seen.source !== source || seen.empty !== empty) { setSeen({ base, source, empty }); if (seen.base !== base || seen.empty !== empty) setClock(empty ? 0 : base); if (seen.source !== source) setAnswers({}); if (seen.empty !== empty) setStarted(false); }
  const tree = useMemo(() => layout(source), [source]);

  /** How an agent stands when the clock shows `clock` */
  const stand = (a: AoAgent): Now => {
    const said = answers[a.id];
    if (a.status === "queued" && a.start === undefined) return { status: stopped || said ? "stopped" : "queued" };
    const start = n0(a.start);
    if (start > clock) return { status: stopped ? "stopped" : "queued" };
    let status: AoStatus = said ? said.to : a.end !== undefined && a.end > clock ? "running" : a.end === undefined && clock < base && a.status !== "queued" ? "running" : a.end !== undefined && a.end <= clock && a.status === "running" ? "done" : a.status, end = said?.to === "stopped" ? said.at : a.end !== undefined && a.end <= clock ? a.end : undefined;
    if (stopped && (status === "running" || status === "waiting" || status === "queued")) { status = "stopped"; end = clock; }
    const until = end ?? clock, known = Math.min(a.end ?? base, base), part = until < known ? clamp((until - start) / Math.max(1, known - start), 0, 1) : 1;
    const more = a.status === "waiting" && !said ? 0 : Math.max(0, until - Math.max(base, said?.at ?? 0)) / 1000;
    const grow = (v?: number, rate = 0) => (v === undefined ? undefined : v * part + more * rate);
    return { status, start, end, time: Math.max(0, until - start), tokensIn: grow(a.tokensIn), tokensOut: grow(a.tokensOut, n0(a.rate?.tokens)), cached: grow(a.tokensCached), cost: grow(a.cost, n0(a.rate?.cost)) };
  };
  const now = new Map(tree.list.map((n) => [n.agent.id, stand(n.agent)]));
  const at = (id: string) => now.get(id)!;
  const branch = (id: string): number => n0(at(id).cost) + tree.nodes.get(id)!.kids.reduce((sum, k) => sum + branch(k), 0);
  const any = (status: AoStatus) => tree.list.filter((n) => at(n.agent.id).status === status).length;
  const over = stopped || (tree.list.length > 0 && !any("running") && !any("waiting") && !tree.list.some((n) => n0(n.agent.start) > clock));
  const ticking = !paused && !over && !loading && !blank;
  useEffect(() => { if (!ticking) return; const timer = setInterval(() => setClock((c) => c + 1000), 1000); return () => clearInterval(timer); }, [ticking]);
  const totals = tree.list.reduce((s, { agent }) => { const f = at(agent.id); return { tokens: s.tokens + n0(f.tokensIn) + n0(f.tokensOut), cost: s.cost + n0(f.cost) }; }, { tokens: 0, cost: 0 });
  const run: { label: string; tone: Tone } = blank ? { label: "Not started", tone: "gray" } : stopped ? STATUS.stopped : over ? STATUS.done : paused ? { label: "Paused", tone: "gray" } : STATUS.running;
  const happened = blank ? [] : [...log, ...own].filter((e) => e.at <= clock).sort((a, b) => b.at - a.at), errors = happened.filter((e) => e.type === "error").length;

  /* ---- the open agent ---- */
  const [openId, setOpenId] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [tab, setTab] = useState<"Tasks" | "Context" | "Cost">("Tasks");
  const open = !blank && !loading && openId ? tree.nodes.get(openId)?.agent : undefined;
  const panel = useRef<HTMLDivElement>(null), origin = useRef<HTMLElement | null>(null), into = useRef(false);
  const resolve = (a: AoAgent, answer: "approve" | "reject") => {
    const change: Record<string, Answer> = {}, mark = (id: string) => { change[id] = { to: answer === "approve" ? "running" : "stopped", at: clock }; if (answer === "reject") tree.nodes.get(id)?.kids.forEach(mark); };
    mark(a.id); setAnswers((s) => ({ ...s, ...change })); into.current = true;
    setOwn((s) => [...s, { id: `you${s.length}`, at: clock, agent: a.id, type: "approval", text: answer === "approve" ? "You approved it" : "You rejected it" }]);
    notify(answer === "approve" ? `Approved. ${a.name} goes on` : `Rejected. ${a.name} stopped`); onResolve?.(a, answer);
  };
  const area = useWorkArea({ newTab: false, defaultOpen: false, tabs: [{ id: "agent", title: "Agent", icon: open ? <PixelMark id={open.id} size={14} /> : undefined, content: loading ? <SkeletonDetail label="Loading agent" /> : !open ? <EmptyState bare tall icon={null} title="No agent open" text="Pick one on the canvas." /> : <div ref={panel} className="ax-agent-orchestration-panel">{agentPanel(open)}</div> }] });
  function agentPanel(a: AoAgent) {
    const f = at(a.id), s = STATUS[f.status] ?? STATUS.queued, node = tree.nodes.get(a.id)!, toolOf = (id?: string) => tools.find((x) => x.id === id), c = a.context, sum = c?.parts?.reduce((x, p) => x + n0(p.tokens), 0) || 1;
    const link = (id: string, how: string) => { const other = tree.nodes.get(id)?.agent; return other && <li key={how + id}><button type="button" onClick={() => show(id)}><small>{how}</small><PixelMark id={id} size={14} /><span className="ax-cut" dir="auto">{other.name}</span><span className="ax-agent-orchestration-state"><Dot tone={STATUS[at(id).status].tone} />{STATUS[at(id).status].label}</span></button></li>; };
    return (
      <Detail leading={a.mark ?? <PixelMark id={a.id} size={32} active={f.status === "running" && ticking} />} title={<span dir="auto">{a.name}</span>} text={[a.role, a.model, a.maker].filter(Boolean).join(" · ")}>
        <div className="ax-agent-orchestration-line"><span className="ax-agent-orchestration-state"><Dot tone={s.tone} pulse={f.status === "running" && ticking} />{s.label}</span><span className="ax-num ax-muted">{f.time === undefined ? "Not started" : formatDuration(f.time)}</span></div>
        {f.status === "waiting" && <div className="ax-agent-orchestration-ask"><p>{a.ask ?? "It needs your approval to go on."}</p><div><Button size="sm" variant="primary" onClick={() => resolve(a, "approve")}>Approve</Button><Button size="sm" variant="secondary" onClick={() => resolve(a, "reject")}>Reject</Button></div></div>}
        {f.status === "failed" && a.error && <p className="ax-agent-orchestration-error"><Icon name="alert" size={14} /><span>{a.error}</span></p>}
        <div className="ax-agent-orchestration-tabs"><PageTabs label="About this agent" value={tab} onChange={setTab} tabs={[{ id: "Tasks", label: "Tasks" }, { id: "Context", label: "Context" }, { id: "Cost", label: "Cost" }]} /></div>
        <div tabIndex={0} role="group" aria-label={tab} className="ax-agent-orchestration-tab">
          {tab === "Tasks" ? <>
            {a.task && <p>{a.task}</p>}
            {a.tasks?.length ? <ol className="ax-agent-orchestration-tasks">{a.tasks.map((x, i) => { const status = f.status === "queued" ? "todo" : x.status ?? "todo"; return <li key={i} data-status={status}>{status === "done" ? <Icon name="check" size={14} /> : status === "failed" ? <Icon name="close" size={14} /> : <i />}<span>{x.label}<span className="ax-sr"> ({{ todo: "to do", running: "in progress", done: "done", failed: "failed" }[status]})</span></span>{toolOf(x.tool) && <span className="ax-agent-orchestration-tool" title={toolOf(x.tool)!.label}>{toolOf(x.tool)!.icon}</span>}</li>; })}</ol> : <p className="ax-muted">No tasks yet</p>}
            {(node.parent || node.kids.length > 0 || a.retryOf) && <DetailSection title="Works with"><ul className="ax-agent-orchestration-links">{node.parent && link(node.parent, "From")}{a.retryOf && link(a.retryOf, "Retries")}{node.kids.map((k) => link(k, "To"))}</ul></DetailSection>}
          </> : tab === "Context" ? (c ? <>
            <div className="ax-agent-orchestration-line"><b className="ax-num">{formatCompact(c.used)}</b><span className="ax-muted ax-num">of {formatCompact(c.limit)} tokens</span></div>
            <div className="ax-agent-orchestration-meter" role="meter" aria-label="Context" aria-valuemin={0} aria-valuemax={c.limit} aria-valuenow={Math.min(c.used, c.limit)}><i style={{ width: `${clamp(n0(c.used / c.limit), 0, 1) * 100}%` }} /></div>
            {c.parts?.length ? <ul className="ax-agent-orchestration-parts">{c.parts.map((p) => <li key={p.label}><span>{p.label}</span><span className="ax-agent-orchestration-meter"><i style={{ width: `${(n0(p.tokens) / sum) * 100}%` }} /></span><span className="ax-num ax-muted">{formatCompact(p.tokens)}</span></li>)}</ul> : null}
          </> : <p className="ax-muted">Nothing in its context yet</p>)
          : <Facts items={[{ label: "Own cost", value: costText(f.cost) }, { label: "With its agents", value: node.kids.length ? costText(branch(a.id)) : undefined }, { label: "Tokens in", value: tokensText(f.tokensIn) }, { label: "From cache", value: tokensText(f.cached) }, { label: "Tokens out", value: tokensText(f.tokensOut) }, { label: "Per minute", value: f.status === "running" && a.rate?.cost ? costText(a.rate.cost * 60) : undefined }]} />}
        </div>
      </Detail>
    );
  }
  const show = (id: string, focus = false) => { const a = tree.nodes.get(id)?.agent; if (!a) return; origin.current = document.activeElement as HTMLElement; into.current = focus; setOpenId(id); setCursor(id); area.show("agent"); onSelect?.(a); };
  const hide = () => { area.setOpen(false); origin.current?.focus({ preventScroll: true }); };
  const told = useLatest(onSelect), was = useRef(false);
  useEffect(() => { if (was.current && !area.isOpen) { told.current?.(null); setOpenId(null); } was.current = area.isOpen; }, [area.isOpen, told]);
  useEffect(() => { if (!into.current || !open) return; into.current = false; const box = panel.current?.querySelector(".ax-agent-orchestration-tabs"); (box?.querySelector<HTMLElement>('[tabindex="0"]') ?? box?.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true }); });

  /* ---- the canvas ---- */
  const canvas = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const [glide, setGlide] = useState(false);
  const touched = useRef(false), size = useRef({ w: 0, h: 0 }), hot = useRef(false);
  const fit = useCallback((all: boolean) => {
    const { w, h } = size.current; if (!w || !h) return;
    const z = clamp(Math.min((w - 48) / tree.width, (h - 72) / tree.height), all ? 0.2 : 0.8, 1), root = tree.list[0];
    const wide = tree.width * z > w - 32;
    setView({ z, x: wide && root && !all ? w / 2 - (root.x + W / 2) * z : (w - tree.width * z) / 2, y: tree.height * z > h - 60 ? 24 : Math.max(24, (h - 40 - tree.height * z) / 2) });
  }, [tree]);
  const refit = useLatest(() => { if (!touched.current) fit(false); if (openId && area.isOpen) reveal(openId); });
  useLayoutEffect(() => {
    const el = canvas.current; if (!el) return;
    const read = () => { size.current = { w: el.clientWidth, h: el.clientHeight }; refit.current(); };
    read(); if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read); observer.observe(el); return () => observer.disconnect();
  }, [refit]);
  useEffect(() => { refit.current(); }, [tree, refit]);
  const zoom = useCallback((by: number, px?: number, py?: number) => { touched.current = true; const cxp = px ?? size.current.w / 2, cyp = py ?? size.current.h / 2; setView((v) => { const z = clamp(v.z * by, 0.2, 2); return { z, x: cxp - ((cxp - v.x) / v.z) * z, y: cyp - ((cyp - v.y) / v.z) * z }; }); }, []);
  const pan = useCallback((dx: number, dy: number) => { touched.current = true; setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy })); }, []);
  useEffect(() => {
    const el = canvas.current; if (!el) return;
    const wheel = (e: WheelEvent) => {
      const page = document.scrollingElement, scrolls = !!page && page.scrollHeight > page.clientHeight + 1;
      if (!e.ctrlKey && !e.metaKey && scrolls && !hot.current) return;
      e.preventDefault(); setGlide(false);
      const box = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.01), e.clientX - box.left, e.clientY - box.top); else pan(-(e.shiftKey ? e.deltaY : e.deltaX), e.shiftKey ? 0 : -e.deltaY);
    };
    const away = (e: Event) => { if (!el.contains(e.target as globalThis.Node)) hot.current = false; };
    el.addEventListener("wheel", wheel, { passive: false }); document.addEventListener("pointerdown", away);
    return () => { el.removeEventListener("wheel", wheel); document.removeEventListener("pointerdown", away); };
  }, [zoom, pan]);
  const points = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0);
  const down = (e: PointerEvent) => { if (e.button) return; hot.current = true; if (!points.current.size) moved.current = 0; points.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); setGlide(false); };
  const move = (e: PointerEvent) => {
    const p = points.current.get(e.pointerId); if (!p) return;
    const to = { x: e.clientX, y: e.clientY }, other = [...points.current].find(([id]) => id !== e.pointerId)?.[1];
    if (other) { const box = canvas.current!.getBoundingClientRect(), d = (a: { x: number; y: number }) => Math.hypot(a.x - other.x, a.y - other.y); moved.current = 99; zoom(d(to) / Math.max(1, d(p)), (to.x + other.x) / 2 - box.left, (to.y + other.y) / 2 - box.top); }
    else { moved.current += Math.hypot(to.x - p.x, to.y - p.y); if (moved.current > 4) { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); pan(to.x - p.x, to.y - p.y); } }
    points.current.set(e.pointerId, to);
  };
  const up = (e: PointerEvent) => { points.current.delete(e.pointerId); };
  const reveal = useCallback((id: string) => {
    const n = tree.nodes.get(id), { w, h } = size.current; if (!n || !w) return;
    setView((v) => { const l = v.x + n.x * v.z, tp = v.y + n.y * v.z, cw = W * v.z, ch = H * v.z, dx = l < 20 ? 20 - l : l + cw > w - 20 ? w - 20 - l - cw : 0, dy = tp < 20 ? 20 - tp : tp + ch > h - 56 ? h - 56 - tp - ch : 0; if (!dx && !dy) return v; touched.current = true; return { ...v, x: v.x + dx, y: v.y + dy }; });
    setGlide(true);
  }, [tree]);
  // The canvas has its new width once the panel is in
  useEffect(() => { if (!openId || !area.isOpen) return; const timer = setTimeout(() => reveal(openId), 60); return () => clearTimeout(timer); }, [openId, area.isOpen, reveal]);
  const stop = cursor && tree.nodes.has(cursor) ? cursor : tree.list[0]?.agent.id;
  const step = (id?: string) => { if (!id) return; setCursor(id); reveal(id); canvas.current?.querySelectorAll<HTMLElement>("[data-agent]").forEach((el) => { if (el.dataset.agent === id) el.focus({ preventScroll: true }); }); if (area.isOpen) { setOpenId(id); onSelect?.(tree.nodes.get(id)!.agent); } };
  const near = (n: Node, test: (m: Node) => boolean) => tree.list.filter((m) => m !== n && test(m)).sort((a, b) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y))[0]?.agent.id;
  const cardKeys = (e: KeyboardEvent) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-agent]")?.dataset.agent ?? stop, n = id ? tree.nodes.get(id) : undefined, arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
    if (!n || e.metaKey || e.ctrlKey) return;
    if (arrow && e.altKey) { e.preventDefault(); setGlide(true); const by = e.shiftKey ? 240 : 80; return pan(-arrow[0] * by, -arrow[1] * by); }
    if (e.altKey) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); return show(n.agent.id, true); }
    if (e.key === "Home" || e.key === "End") { e.preventDefault(); return step(tree.list[e.key === "Home" ? 0 : tree.list.length - 1].agent.id); }
    if (!arrow) return;
    e.preventDefault();
    const row = n.parent ? tree.nodes.get(n.parent)!.kids : [];
    if (arrow[1] < 0) step(n.parent); else if (arrow[1] > 0) step(n.kids[0] ?? near(n, (m) => m.y > n.y)); else step(row[n.index + arrow[0]] ?? near(n, (m) => m.y === n.y && (m.x - n.x) * arrow[0] > 0) ?? near(n, (m) => (m.x - n.x) * arrow[0] > 0));
  };
  const fitAll = () => { setGlide(true); touched.current = false; fit(true); touched.current = true; };
  const bigger = () => { setGlide(true); zoom(1.2); }, smaller = () => { setGlide(true); zoom(1 / 1.2); };
  const scope = useHotkeys<HTMLSpanElement>({ "+": bigger, "=": bigger, "-": smaller, "!": fitAll, Escape: area.isOpen ? hide : undefined });

  /* ---- the run panel ---- */
  const [lower, setLower] = useState<AoTab>(defaultTab);
  const [height, setHeight] = useState(244);
  const [folded, setFolded] = useState(false);
  const controls = useRef<HTMLDivElement>(null), refocus = useRef(false);
  useEffect(() => { if (refocus.current) { refocus.current = false; const all = controls.current?.querySelectorAll<HTMLElement>("button"); all?.[all.length - 1]?.focus(); } });
  const control = (action: AoControl) => {
    if (action === "pause" || action === "resume") setPaused(action === "pause");
    else { refocus.current = true; if (action === "stop") setStopped(true); else { setStopped(false); setPaused(false); setAnswers({}); setOwn([]); setClock(0); setStarted(true); } }
    onRunControl?.(action);
  };
  const button = (action: AoControl, icon: "stop" | "refresh" | "bolt" | null, variant: "primary" | "secondary" | "ghost") => <Button key={action} size="sm" variant={variant} disabled={loading} aria-label={t[action]} title={t[action]} icon={icon ? <Icon name={icon} size={14} /> : <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d={action === "pause" ? "M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" : "M8 5l11 7-11 7z"} /></svg>} onClick={() => control(action)}><span className="ax-agent-orchestration-wide">{t[action]}</span></Button>;
  const crumb = (label: string, name: string, items: DropdownMenuItem[]) => <DropdownMenu aria-label={name} items={items} trigger={({ triggerProps }) => <button type="button" {...triggerProps} aria-label={`${name}: ${label}`} className="ax-agent-orchestration-crumb" onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); triggerProps.onClick(); } }}><span className="ax-cut" dir="auto">{label}</span><Icon name="chevron" size={12} /></button>} />;
  const download = () => {
    if (typeof URL.createObjectURL !== "function") return;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ run: runId, elapsed: clock, agents: source.map(({ mark, ...a }) => a), spans: traced, events: happened }, null, 2)], { type: "application/json" })), a = document.createElement("a");
    a.href = url; a.download = `${runId}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  const traced = useMemo<AoSpan[]>(() => spans ?? source.flatMap((a) => {
    const work = (a.tasks ?? []).filter((x) => x.status && x.status !== "todo"); if (!work.length || a.start === undefined) return [];
    const each = Math.max(1, ((a.end ?? base) - a.start) / work.length);
    return work.flatMap((x, i): AoSpan[] => { const from = a.start! + i * each, tool = tools.find((k) => k.id === x.tool), cut = tool ? from + each * 0.3 : from + each, last = a.end === undefined && i === work.length - 1, status = x.status === "failed" ? "failed" : last ? "running" : "done"; return [{ id: `${a.id}:${i}`, agent: a.id, name: tool ? "Thinking" : x.label, kind: "llm", start: from, end: tool || !last ? cut : undefined, status: tool ? "done" : status }, ...(tool ? [{ id: `${a.id}:${i}t`, agent: a.id, name: tool.label, detail: x.label, kind: "tool" as const, start: cut, end: last ? undefined : from + each, status: status as AoSpan["status"] }] : [])]; });
  }), [spans, source, tools, base]);
  const grip = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button) return; e.preventDefault(); const el = e.currentTarget, from = e.clientY, was = height; el.focus({ preventScroll: true }); el.setPointerCapture?.(e.pointerId);
    const drag = (m: globalThis.PointerEvent) => setHeight(clamp(was + from - m.clientY, 120, 480)), end = () => { el.removeEventListener("pointermove", drag); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); };
    el.addEventListener("pointermove", drag); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  };
  const ready = !loading && !blank;
  const live2 = ready && ticking;

  return (
    <AppShell active="Activity" nav={agentNav({ Inbox: ready ? any("waiting") || undefined : undefined })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Agent" notify={notify} className={cx("ax-agent-orchestration", className)}>
      <Styles id="agent-orchestration" css={css} />
      <span ref={scope} hidden />
      <PageHeader title={<span className="ax-agent-orchestration-path">{crumb(project, "Project", [{ label: "Open project", icon: <Icon name="folder" />, onSelect: () => onNavigate?.(project) }, { label: "All runs", icon: <Icon name="list" />, onSelect: () => onNavigate?.("Activity") }])}<i>/</i>{crumb(runId, "Run", [...(agents ? [] : ["run_7be104", "run_6d20f9"]).map((id, i) => ({ label: id, description: i ? "Monday, 9:12" : "Yesterday, 16:40", onSelect: () => onNavigate?.(id) })), { label: "Compare", icon: <Icon name="swap" />, divider: !agents, onSelect: () => onNavigate?.("Compare") }, { label: "Copy run ID", icon: <Icon name="copy" />, onSelect: async () => { if (await copyText(runId)) notify("Run ID copied"); } }, { label: "Download trace", icon: <Icon name="upload" style={{ transform: "scaleY(-1)" }} />, disabled: !ready, onSelect: download }])}</span>}
        actions={<div ref={controls} className="ax-agent-orchestration-controls"><span className="ax-agent-orchestration-clock ax-num"><Dot tone={loading ? "gray" : run.tone} pulse={live2} /><span className="ax-agent-orchestration-wide">{loading ? "Loading" : run.label}</span>{loading ? "" : formatDuration(clock)}</span>{blank ? button("start", null, "primary") : over ? button("restart", "refresh", "secondary") : <>{button("stop", "stop", "ghost")}{button(paused ? "resume" : "pause", null, "secondary")}</>}</div>} />
      <div className="ax-agent-orchestration-stage">
        <div ref={canvas} className="ax-agent-orchestration-canvas" data-live={live2 || undefined} data-glide={glide || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ "--x": `${view.x}px`, "--y": `${view.y}px`, "--grid": `${22 * view.z * (view.z < 0.5 ? 2 : 1)}px` } as CSSProperties}>
          {blank ? <EmptyState tall title="Start the run" text="The agents it starts show up here as a tree." icon={<ShellIcon name="flow" />} action={<Button size="sm" variant="primary" onClick={() => control("start")}>{t.start}</Button>} />
            : !loading && !tree.list.length ? <EmptyState tall title="No agents in this run" icon={<ShellIcon name="flow" />} />
            : <div className="ax-agent-orchestration-world" style={{ width: tree.width, height: tree.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
              <svg width={tree.width} height={tree.height} aria-hidden="true">
                <defs><linearGradient id="ax-agent-orchestration-flow" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H + GY} spreadMethod="repeat"><stop offset="0" stopColor="var(--x-blue)" stopOpacity="0" /><stop offset=".5" stopColor="var(--x-blue)" /><stop offset="1" stopColor="var(--x-blue)" stopOpacity="0" />{live2 && <animateTransform attributeName="gradientTransform" type="translate" from="0 0" to={`0 ${H + GY}`} dur="1.6s" repeatCount="indefinite" />}</linearGradient></defs>
                {tree.list.filter((n) => n.parent).map((n) => { const p = tree.nodes.get(n.parent!)!, d = curve(p.x + W / 2, p.y + H, n.x + W / 2, n.y); return <g key={n.agent.id} data-dim={(!!open && area.isOpen && openId !== n.agent.id && openId !== n.parent) || undefined}><path d={d} />{!loading && at(n.agent.id).status === "running" && <path d={d} className="ax-agent-orchestration-flow" stroke="url(#ax-agent-orchestration-flow)" />}</g>; })}
              </svg>
              {loading ? <Loading label="Loading run">{tree.list.map((n) => <div key={n.agent.id} className="ax-agent-orchestration-card" style={{ left: n.x, top: n.y }}><div className="ax-agent-orchestration-top"><Skeleton width={22} height={22} radius={6} /><span><Skeleton width="60%" height={9} line={17} /><Skeleton width="42%" height={8} line={16} /></span></div><Skeleton width="74%" height={8} line={22} /></div>)}</Loading>
                : <div role="tree" aria-label="Agents" onKeyDown={cardKeys}>{tree.list.map((n) => { const a = n.agent, f = at(a.id), s = STATUS[f.status] ?? STATUS.queued, chosen = openId === a.id && area.isOpen; return (
                  <div key={a.id} data-agent={a.id} role="treeitem" tabIndex={a.id === stop ? 0 : -1} aria-selected={chosen} aria-level={n.depth + 1} aria-posinset={n.index + 1} aria-setsize={n.of} aria-expanded={n.kids.length ? true : undefined} data-status={f.status} data-dim={(!!open && area.isOpen && !chosen) || undefined} className="ax-agent-orchestration-card" style={{ left: n.x, top: n.y }}
                    aria-label={[a.name, a.role, s.label, n.parent && `started by ${tree.nodes.get(n.parent)!.agent.name}`].filter(Boolean).join(", ")} onFocus={() => setCursor(a.id)} onClick={() => { if (moved.current > 4) return; if (chosen) area.setOpen(false); else show(a.id); }}>
                    <div className="ax-agent-orchestration-top">{a.mark ?? <PixelMark id={a.id} size={22} active={f.status === "running" && ticking} />}<span><b className="ax-cut" title={a.name} dir="auto">{a.name}</b><small className="ax-cut" title={a.role}>{a.role}</small></span>{!!a.tools?.length && <span className="ax-agent-orchestration-tools">{a.tools.slice(0, 3).map((id) => { const x = tools.find((k) => k.id === id); return x && <span key={id} title={x.label}>{x.icon}</span>; })}</span>}</div>
                    <p className="ax-cut" title={a.task}>{f.status === "waiting" ? a.ask ?? a.task : f.status === "failed" ? a.error ?? a.task : a.task}</p>
                    <div className="ax-agent-orchestration-meta"><span className="ax-agent-orchestration-state"><Dot tone={s.tone} pulse={f.status === "running" && ticking} />{s.label}</span><span className="ax-num ax-muted">{f.time === undefined ? "" : `${formatDuration(f.time)} · ${costText(f.cost)}`}</span></div>
                  </div>); })}</div>}
            </div>}
          {ready && tree.list.length > 0 && <Toolbar onIn={bigger} onOut={smaller} onFit={fitAll} zoom={view.z} />}
        </div>
        <section className="ax-agent-orchestration-run" aria-label="Run" style={{ height: folded ? 40 : height }}>
          {!folded && <div className="ax-agent-orchestration-grip" role="separator" aria-orientation="horizontal" aria-label="Resize the run panel" tabIndex={0} aria-valuemin={120} aria-valuemax={480} aria-valuenow={height} onPointerDown={grip} onKeyDown={(e) => { const by = e.shiftKey ? 48 : 12, to = ({ ArrowUp: height + by, ArrowDown: height - by, Home: 120, End: 480 } as Record<string, number>)[e.key]; if (to !== undefined) { e.preventDefault(); setHeight(clamp(to, 120, 480)); } }} />}
          <header><PageTabs label={`Run${errors ? `, Events, ${errors} ${errors === 1 ? "error" : "errors"}` : ""}`} value={lower} onChange={(id) => { setLower(id); setFolded(false); }} tabs={[{ id: "Trace", label: "Trace" }, { id: "Tokens & cost", label: "Tokens & cost" }, { id: "Events", label: "Events", count: errors || undefined }]} />
            <span className="ax-shell-space" />{ready && <span className="ax-agent-orchestration-sum ax-num ax-muted">{formatCompact(Math.round(totals.tokens))} tokens · {formatMoney(totals.cost)}</span>}<button type="button" className="ax-shell-icon" aria-label={folded ? "Unfold the run panel" : "Fold the run panel"} aria-expanded={!folded} onClick={() => setFolded(!folded)}><Icon name="chevron" size={14} style={{ transform: folded ? "rotate(180deg)" : undefined }} /></button></header>
          {!folded && <div className="ax-agent-orchestration-scroll">{loading ? <Loading label="Loading trace"><SkeletonRows count={5} text={false} /></Loading>
            : lower === "Trace" ? (blank ? <Nothing text="Bars line up here once the run starts" /> : <Trace tree={tree} spans={traced} at={at} clock={clock} live={live2} current={area.isOpen ? openId : null} onOpen={show} />)
            : lower === "Tokens & cost" ? (blank ? <Nothing text="No tokens used yet" /> : <Costs tree={tree} at={at} branch={branch} totals={totals} current={area.isOpen ? openId : null} onOpen={show} />)
            : happened.length ? <Events events={happened} tree={tree} onOpen={show} /> : <Nothing text="Nothing has happened yet" />}</div>}
        </section>
      </div>
      <Live>{!ready ? "" : any("waiting") ? `${tree.list.filter((n) => at(n.agent.id).status === "waiting").map((n) => n.agent.name).join(", ")} needs you` : run.label}</Live>
    </AppShell>
  );
}

const Nothing = ({ text }: { text: string }) => <p className="ax-agent-orchestration-nothing ax-muted">{text}</p>;
type Tree = ReturnType<typeof layout>;
type Rows = { tree: Tree; at: (id: string) => Now; current: string | null; onOpen: (id: string) => void };

function Toolbar({ onIn, onOut, onFit, zoom }: { onIn: () => void; onOut: () => void; onFit: () => void; zoom: number }) {
  const ref = useRef<HTMLDivElement>(null), rove = useRove(ref, "x");
  const tool = (name: string, keys: string, icon: ReactNode, run: () => void) => <button type="button" data-rove className="ax-shell-icon" aria-label={name} title={`${name} (${keys})`} onClick={run}>{icon}</button>;
  return <div ref={ref} role="toolbar" aria-label="Zoom" className="ax-agent-orchestration-toolbar" onKeyDown={rove} onPointerDown={(e) => e.stopPropagation()}>{tool("Zoom out", "-", <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>, onOut)}<span className="ax-num">{Math.round(zoom * 100)}%</span>{tool("Zoom in", "+", <Icon name="plus" size={14} />, onIn)}{tool("Fit to view", "⇧1", <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg>, onFit)}</div>;
}

function Trace({ tree, spans, at, clock, live, current, onOpen }: Rows & { spans: AoSpan[]; clock: number; live: boolean }) {
  const [shown, setShown] = useState<string[]>([]);
  const ref = useRef<HTMLDivElement>(null), rove = useRove(ref, "y");
  const secs = Math.max(10, (clock / 1000) * (live ? 1.06 : 1.02)), gap = NICE.find((n) => secs / n <= 7) ?? Math.ceil(secs / 7 / 86400) * 86400, span = Math.ceil(secs / gap) * gap * 1000;
  const ticks = Array.from({ length: Math.round(span / gap / 1000) + 1 }, (_, i) => i * gap * 1000), x = (ms: number) => clamp((ms / span) * 100, 0, 100);
  const label = (ms: number) => { const s = Math.round(ms / 1000); return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ""}` : s < 86400 ? `${Math.floor(s / 3600)}h${s % 3600 ? ` ${Math.round((s % 3600) / 60)}m` : ""}` : `${+(s / 86400).toFixed(1)}d`; };
  const go = (id: string) => [...(ref.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])].find((el) => el.dataset.row === id)?.focus();
  const keys = (e: KeyboardEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-row]"), id = el?.dataset.agent; if (!el || !id) return;
    const call = el.dataset.call !== undefined, calls = spans.filter((s) => s.agent === id && s.start <= clock);
    if (e.key === "ArrowRight") { e.preventDefault(); if (call || !calls.length) return; if (shown.includes(id)) go(calls[0].id); else setShown((s) => [...s, id]); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); if (call) go(id); else if (shown.includes(id)) setShown((s) => s.filter((k) => k !== id)); else { const p = tree.nodes.get(id)?.parent; if (p) go(p); } }
    else rove(e);
  };
  const lane = (from: number | undefined, to: number | undefined, status: string, kind: string, time?: number) => { if (from === undefined || from > clock) return <span className="ax-agent-orchestration-lane"><span className="ax-agent-orchestration-took">{status === "queued" ? "Queued" : ""}</span></span>; const b = x(to ?? clock); return <span className="ax-agent-orchestration-lane"><i data-kind={kind} data-status={status} style={{ left: `${x(from)}%`, width: `max(3px, ${b - x(from)}%)` }} /><span className="ax-agent-orchestration-took ax-num" data-in={(b > 82 && x(from) < 30) || undefined} style={b > 82 ? { right: x(from) < 30 ? `calc(${100 - b}% + 7px)` : `calc(${100 - x(from)}% + 6px)` } : { left: `calc(${b}% + 6px)` }}>{status === "failed" ? "Failed · " : ""}{formatDuration(time ?? (to ?? clock) - from)}</span></span>; };
  return (
    <div className="ax-agent-orchestration-trace" data-live={live || undefined}>
      <div className="ax-agent-orchestration-axis" aria-hidden="true"><span className="ax-agent-orchestration-lane">{ticks.map((ms, i) => <span key={ms} data-odd={i % 2 ? "" : undefined} data-end={i === ticks.length - 1 || undefined} className="ax-num" style={{ left: `${x(ms)}%` }}>{label(ms)}</span>)}</span></div>
      <div className="ax-agent-orchestration-marks" aria-hidden="true">{ticks.map((ms) => <i key={ms} style={{ left: `${x(ms)}%` }} />)}{live && <i className="ax-agent-orchestration-now" style={{ left: `${x(clock)}%` }} />}</div>
      <div ref={ref} role="tree" aria-label="Trace" onKeyDown={keys}>{tree.list.map((n) => { const f = at(n.agent.id), calls = spans.filter((s) => s.agent === n.agent.id && s.start <= clock), wide = shown.includes(n.agent.id); return [
        <button key={n.agent.id} type="button" role="treeitem" data-rove data-row={n.agent.id} data-agent={n.agent.id} aria-level={n.depth + 1} aria-expanded={calls.length ? wide : undefined} aria-selected={current === n.agent.id} aria-label={[n.agent.name, (STATUS[f.status] ?? STATUS.queued).label, f.time !== undefined && formatDuration(f.time)].filter(Boolean).join(", ")} onClick={() => onOpen(n.agent.id)}>
          <span className="ax-agent-orchestration-name" style={{ paddingLeft: Math.min(n.depth, 5) * 14 }}>{calls.length ? <span className="ax-agent-orchestration-twist" data-open={wide || undefined} onClick={(e) => { e.stopPropagation(); setShown((s) => (wide ? s.filter((k) => k !== n.agent.id) : [...s, n.agent.id])); }}><Icon name="right" size={12} /></span> : <span className="ax-agent-orchestration-twist" />}<PixelMark id={n.agent.id} size={14} /><span className="ax-cut" dir="auto">{n.agent.name}</span></span>{lane(f.start, f.end, f.status, "agent", f.time)}
        </button>,
        ...(wide ? calls.map((s, i) => { const stop = s.end !== undefined && s.end <= clock ? s.end : f.end, status = s.status === "failed" && stop !== undefined ? "failed" : stop === undefined ? f.status : "done"; return <button key={`${s.id}${i}`} type="button" role="treeitem" data-rove data-row={s.id} data-agent={n.agent.id} data-call="" aria-level={n.depth + 2} aria-selected={false} aria-label={[s.name, s.detail, formatDuration((stop ?? clock) - s.start), status === "failed" && "failed"].filter(Boolean).join(", ")} onClick={() => onOpen(n.agent.id)}><span className="ax-agent-orchestration-name" style={{ paddingLeft: Math.min(n.depth, 5) * 14 + 38 }}><span className="ax-cut">{s.name}{s.detail && <span className="ax-muted"> {s.detail}</span>}</span></span>{lane(s.start, stop, status, s.kind)}</button>; }) : [])]; })}</div>
    </div>
  );
}

function Costs({ tree, at, branch, totals, current, onOpen }: Rows & { branch: (id: string) => number; totals: { tokens: number; cost: number } }) {
  const ref = useRef<HTMLTableSectionElement>(null), rove = useRove(ref, "y");
  return (
    <table className="ax-agent-orchestration-table ax-num">
      <thead><tr><th scope="col">Agent</th><th scope="col" data-wide>Model</th><th scope="col">In</th><th scope="col" data-wide>Cached</th><th scope="col">Out</th><th scope="col">Cost</th><th scope="col" data-wide>With its agents</th></tr></thead>
      <tbody ref={ref} onKeyDown={rove}>{tree.list.map((n) => { const f = at(n.agent.id), id = n.agent.id; return <tr key={id} data-current={current === id || undefined} onClick={() => onOpen(id)}><th scope="row"><button type="button" data-rove className="ax-agent-orchestration-name" style={{ paddingLeft: Math.min(n.depth, 5) * 14 }} aria-label={`${n.agent.name}, in ${tokensText(f.tokensIn)}, out ${tokensText(f.tokensOut)}, cost ${costText(f.cost)}`} onClick={(e) => { e.stopPropagation(); onOpen(id); }}><PixelMark id={id} size={14} /><span className="ax-cut" dir="auto">{n.agent.name}</span></button></th><td data-wide>{n.agent.model ?? "-"}</td><td>{tokensText(f.tokensIn)}</td><td data-wide>{tokensText(f.cached)}</td><td>{tokensText(f.tokensOut)}</td><td>{costText(f.cost)}</td><td data-wide>{n.kids.length ? costText(branch(id)) : "-"}</td></tr>; })}</tbody>
      <tfoot><tr><th scope="row">Total</th><td data-wide /><td colSpan={2} data-tokens>{formatCompact(Math.round(totals.tokens))} tokens</td><td data-wide /><td>{formatMoney(totals.cost)}</td><td data-wide /></tr></tfoot>
    </table>
  );
}

function Events({ events, tree, onOpen }: { events: AoEvent[]; tree: Tree; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLOListElement>(null), rove = useRove(ref, "y");
  return <ol ref={ref} className="ax-agent-orchestration-events" onKeyDown={rove}>{events.map((e, i) => { const who = tree.nodes.get(e.agent)?.agent.name ?? "Removed agent"; return <li key={`${e.id}${events.length - i}`} className="ax-in"><button type="button" data-rove aria-label={`${formatDuration(e.at)}, ${who}, ${EVENT[e.type] ?? e.type}, ${e.text}`} onClick={() => onOpen(e.agent)}><time className="ax-num">{formatDuration(e.at)}</time><span className="ax-agent-orchestration-kind"><Dot tone={EVENT_TONE[e.type] ?? "gray"} />{EVENT[e.type] ?? e.type}</span><b className="ax-cut" dir="auto">{who}</b><span className="ax-cut ax-agent-orchestration-text" title={e.text}>{e.text}</span></button></li>; })}</ol>;
}

const css = /* css */ `
.ax-agent-orchestration .ax-shell-head h1 { flex: 1 1 auto; min-width: 60px; overflow: visible; } .ax-agent-orchestration .ax-shell-head > .ax-shell-space { display: none; } .ax-agent-orchestration-path { display: flex; align-items: center; gap: 2px; min-width: 0; margin-left: -7px; } .ax-agent-orchestration-path > div { min-width: 0; } .ax-agent-orchestration-path > i { flex: none; font-style: normal; color: var(--x-faint); }
.ax-agent-orchestration-crumb { display: flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%; height: 28px; padding: 0 7px; border-radius: var(--x-r); font-weight: 600; } .ax-agent-orchestration-crumb:hover, .ax-agent-orchestration-crumb[aria-expanded="true"] { background: var(--x-subtle); } .ax-agent-orchestration-crumb svg { flex: none; color: var(--x-muted); }
.ax-agent-orchestration-controls { display: flex; align-items: center; gap: 6px; } .ax-agent-orchestration-clock { display: flex; align-items: center; gap: 7px; min-width: 96px; margin-right: 6px; font-size: 12px; white-space: nowrap; }
.ax-agent-orchestration-stage { display: flex; flex-direction: column; flex: 1; min-height: 0; border-top: .5px solid var(--x-border); }
.ax-agent-orchestration-canvas { position: relative; flex: 1; min-height: 90px; overflow: hidden; cursor: grab; touch-action: none; user-select: none; background: radial-gradient(circle, var(--x-border2) 1px, transparent 1.3px) var(--x) var(--y) / var(--grid) var(--grid); } .ax-agent-orchestration-canvas:active { cursor: grabbing; }
.ax-agent-orchestration-world { position: absolute; top: 0; left: 0; transform-origin: 0 0; } .ax-agent-orchestration-canvas[data-glide] .ax-agent-orchestration-world { transition: transform .32s var(--x-ease); } .ax-agent-orchestration-canvas[data-glide] { transition: background-position .32s var(--x-ease), background-size .32s var(--x-ease); }
.ax-agent-orchestration-world > svg { position: absolute; inset: 0; overflow: visible; } .ax-agent-orchestration-world > :where(svg) path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; } .ax-agent-orchestration-world g { transition: opacity .2s; } .ax-agent-orchestration-world [data-dim] { opacity: .45; } .ax-agent-orchestration-world .ax-agent-orchestration-flow { stroke: url(#ax-agent-orchestration-flow); stroke-width: 2.5; }
.ax-agent-orchestration-card { position: absolute; width: ${W}px; height: ${H}px; padding: 10px 12px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); cursor: pointer; transition: opacity .2s, box-shadow .14s; } .ax-agent-orchestration-card:hover { box-shadow: 0 0 0 1px var(--x-border2), var(--x-shadow); } .ax-agent-orchestration-card[data-status="waiting"] { box-shadow: 0 0 0 1.5px var(--x-amber); } .ax-agent-orchestration-card[aria-selected="true"] { box-shadow: 0 0 0 1.5px var(--x-ink); } .ax-agent-orchestration-card:focus-visible { outline: 2px solid var(--x-focus); outline-offset: 2px; opacity: 1; } .ax-agent-orchestration-card[data-status="queued"] { background: color-mix(in srgb, var(--x-surface) 96%, var(--x-ink)); }
.ax-agent-orchestration-top { display: flex; align-items: center; gap: 9px; } .ax-agent-orchestration-top > :first-child { flex: none; } .ax-agent-orchestration-top > span:nth-child(2) { flex: 1; min-width: 0; } .ax-agent-orchestration-top :is(b, small) { display: block; line-height: 16px; } .ax-agent-orchestration-top b { font-weight: 600; } .ax-agent-orchestration-top small { font-size: 11px; color: var(--x-muted); } .ax-agent-orchestration-tools { display: flex; gap: 3px; flex: none; } .ax-agent-orchestration-tools > span, .ax-agent-orchestration-tool { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 5px; background: var(--x-subtle); color: var(--x-muted); }
.ax-agent-orchestration-card > p { margin-top: 6px; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-agent-orchestration-meta, .ax-agent-orchestration-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; } .ax-agent-orchestration-meta { margin-top: 4px; font-size: 12px; line-height: 17px; white-space: nowrap; } .ax-agent-orchestration-state { display: inline-flex; align-items: center; gap: 6px; flex: none; }
.ax-agent-orchestration-toolbar { position: absolute; left: 12px; bottom: 12px; display: flex; align-items: center; padding: 2px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: var(--x-shadow); cursor: default; } .ax-agent-orchestration-toolbar > span { width: 38px; font-size: 12px; text-align: center; }
.ax-agent-orchestration-run { position: relative; display: flex; flex-direction: column; flex: none; max-height: 62%; border-top: .5px solid var(--x-border); background: var(--x-surface); } .ax-agent-orchestration-grip { position: absolute; z-index: 5; inset: -4px 0 auto; height: 8px; cursor: row-resize; touch-action: none; } .ax-agent-orchestration-grip::after { content: ""; position: absolute; inset: 3px 0 auto; height: 2px; background: transparent; transition: background-color .14s; } .ax-agent-orchestration-grip:hover::after, .ax-agent-orchestration-grip:focus-visible::after { background: var(--x-focus); } .ax-agent-orchestration .ax-agent-orchestration-grip:focus-visible { outline: none; }
.ax-agent-orchestration-run > header { display: flex; align-items: center; gap: 10px; flex: none; height: 40px; padding: 0 12px 0 14px; } .ax-agent-orchestration-sum { font-size: 12px; white-space: nowrap; } .ax-agent-orchestration-scroll { flex: 1; min-height: 0; overflow: auto; } .ax-agent-orchestration-nothing { padding: 28px; text-align: center; font-size: 12px; }
.ax-agent-orchestration-trace { --names: 190px; position: relative; min-height: 100%; padding-bottom: 8px; } .ax-agent-orchestration-axis { position: sticky; top: 0; z-index: 3; height: 24px; padding: 0 18px 0 calc(var(--names) + 18px); background: var(--x-surface); border-bottom: .5px solid var(--x-border); font-size: 11px; color: var(--x-muted); } .ax-agent-orchestration-axis .ax-agent-orchestration-lane { display: block; } .ax-agent-orchestration-axis .ax-agent-orchestration-lane > span { position: absolute; line-height: 22px; transform: translateX(-50%); } .ax-agent-orchestration-axis .ax-agent-orchestration-lane > span:first-child { transform: none; } .ax-agent-orchestration-axis .ax-agent-orchestration-lane > [data-end] { transform: translateX(-100%); }
.ax-agent-orchestration-marks { position: absolute; inset: 24px 18px 0 calc(var(--names) + 18px); pointer-events: none; } .ax-agent-orchestration-marks i { position: absolute; top: 0; bottom: 0; border-left: .5px solid var(--x-border); } .ax-agent-orchestration-marks .ax-agent-orchestration-now { z-index: 2; border-left: 1.5px solid var(--x-blue); transition: left 1s linear; }
.ax-agent-orchestration-trace button { display: flex; align-items: center; width: 100%; height: 28px; padding: 0 18px; scroll-margin-top: 28px; } :is(.ax-agent-orchestration-trace, .ax-agent-orchestration-events) button:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-orchestration-trace button[aria-selected="true"], .ax-agent-orchestration-table tr[data-current] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-orchestration :is(.ax-agent-orchestration-trace, .ax-agent-orchestration-events, .ax-agent-orchestration-table) button:focus-visible { outline-offset: -2px; border-radius: var(--x-r); }
.ax-agent-orchestration-name { display: flex; align-items: center; gap: 7px; flex: none; width: var(--names); padding-right: 10px; text-align: left; } .ax-agent-orchestration-name > :not(.ax-cut) { flex: none; } .ax-agent-orchestration-twist { display: grid; place-items: center; width: 14px; height: 20px; color: var(--x-muted); } .ax-agent-orchestration-twist svg { transition: transform .16s; } .ax-agent-orchestration-twist[data-open] svg { transform: rotate(90deg); }
.ax-agent-orchestration-lane { position: relative; flex: 1; min-width: 0; height: 28px; } .ax-agent-orchestration-lane > i { position: absolute; top: 8px; height: 12px; border-radius: 3px; overflow: hidden; background: color-mix(in srgb, var(--x-ink) 26%, var(--x-surface)); transform-origin: 0 50%; animation: ax-agent-orchestration-grow .4s var(--x-ease) both; } .ax-agent-orchestration-lane > i[data-kind="llm"] { background: color-mix(in srgb, var(--x-purple) 65%, var(--x-surface)); } .ax-agent-orchestration-lane > i[data-kind="tool"] { background: color-mix(in srgb, var(--x-blue) 65%, var(--x-surface)); } .ax-agent-orchestration-lane > i[data-status="failed"] { background: repeating-linear-gradient(-45deg, var(--x-red) 0 3px, color-mix(in srgb, var(--x-red) 55%, var(--x-surface)) 3px 6px); } .ax-agent-orchestration-lane > i[data-status="waiting"] { background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--x-amber) 60%, var(--x-surface)) 0 4px, color-mix(in srgb, var(--x-amber) 28%, var(--x-surface)) 4px 8px); }
.ax-agent-orchestration-trace[data-live] .ax-agent-orchestration-lane > i[data-status="running"] { transition: width 1s linear; box-shadow: 3px 0 9px -1px var(--x-blue); } .ax-agent-orchestration-trace[data-live] .ax-agent-orchestration-lane > i[data-status="running"]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgb(255 255 255 / .5), transparent) -100% 0 / 60% 100% no-repeat; animation: ax-agent-orchestration-sheen 1.8s linear infinite; } .ax-agent-orchestration-took { position: absolute; top: 5px; font-size: 12px; line-height: 18px; color: var(--x-muted); white-space: nowrap; } .ax-agent-orchestration-took[data-in] { padding: 0 5px; border-radius: 3px; line-height: 12px; top: 8px; font-size: 11px; color: var(--x-ink); background: color-mix(in srgb, var(--x-surface) 70%, transparent); }
.ax-agent-orchestration-table { width: 100%; border-collapse: collapse; } .ax-agent-orchestration-table thead th { position: sticky; top: 0; z-index: 1; height: 26px; background: var(--x-surface); font-size: 12px; font-weight: 400; color: var(--x-muted); box-shadow: inset 0 -.5px var(--x-border); } .ax-agent-orchestration-table :is(th, td) { padding: 0 10px; text-align: right; white-space: nowrap; font-weight: 400; } .ax-agent-orchestration-table :is(th:first-child, thead [data-wide]:nth-child(2), tbody td:nth-child(2)) { text-align: left; } .ax-agent-orchestration-table th:first-child { padding-left: 18px; } .ax-agent-orchestration-table :is(th, td):last-child { padding-right: 18px; } .ax-agent-orchestration-table tbody tr { height: 30px; cursor: pointer; } .ax-agent-orchestration-table tbody tr:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-orchestration-table button { scroll-margin: 30px; width: auto; max-width: 200px; height: 26px; } .ax-agent-orchestration-table tfoot :is(th, td) { height: 32px; font-weight: 600; border-top: .5px solid var(--x-border); }
.ax-agent-orchestration-events { padding: 0 6px 8px; } .ax-agent-orchestration-events button { display: flex; align-items: center; gap: 12px; width: 100%; height: 30px; padding: 0 12px; text-align: left; } .ax-agent-orchestration-events time { width: 54px; flex: none; font-size: 12px; color: var(--x-muted); } .ax-agent-orchestration-kind { display: flex; align-items: center; gap: 7px; flex: none; width: 82px; font-size: 12px; } .ax-agent-orchestration-events b { flex: none; width: 116px; font-weight: 500; } .ax-agent-orchestration-text { flex: 1; min-width: 0; color: var(--x-muted); }
.ax-agent-orchestration-panel { display: contents; } .ax-agent-orchestration-line { margin-top: 14px; font-size: 12px; } .ax-agent-orchestration-line b { font-size: 16px; } .ax-agent-orchestration-tabs { margin: 16px 0 12px; } .ax-agent-orchestration-tab { border-radius: var(--x-r); } .ax-agent-orchestration .ax-agent-orchestration-tab:focus-visible { outline-offset: 4px; }
.ax-agent-orchestration-ask { margin-top: 12px; padding: 12px; border-radius: var(--x-rl); background: color-mix(in srgb, var(--x-amber) 11%, var(--x-surface)); } .ax-agent-orchestration-ask div { display: flex; gap: 6px; margin-top: 10px; } .ax-agent-orchestration-error { display: flex; gap: 8px; margin-top: 12px; padding: 9px 11px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-red) 9%, transparent); } .ax-agent-orchestration-error svg { flex: none; margin-top: 3px; color: var(--x-red); }
.ax-agent-orchestration-tasks { margin-top: 8px; } .ax-agent-orchestration-tasks li { display: flex; align-items: center; gap: 9px; min-height: 30px; } .ax-agent-orchestration-tasks li > :is(svg, i) { flex: none; color: var(--x-green); } .ax-agent-orchestration-tasks [data-status="failed"] > svg { color: var(--x-red); } .ax-agent-orchestration-tasks i { width: 8px; height: 8px; margin: 0 3px; border-radius: 50%; border: 1.5px solid var(--x-border2); } .ax-agent-orchestration-tasks [data-status="running"] i { border-color: var(--x-blue); background: var(--x-blue); } .ax-agent-orchestration-tasks [data-status="todo"] { color: var(--x-muted); } .ax-agent-orchestration-tasks .ax-agent-orchestration-tool { margin-left: auto; }
.ax-agent-orchestration-links button { display: flex; align-items: center; gap: 8px; width: calc(100% + 16px); height: 30px; margin: 0 -8px; padding: 0 8px; border-radius: var(--x-r); } .ax-agent-orchestration-links button:hover { background: var(--x-subtle); } .ax-agent-orchestration-links small { flex: none; width: 46px; font-size: 12px; color: var(--x-muted); text-align: left; } .ax-agent-orchestration-links .ax-agent-orchestration-state { margin-left: auto; font-size: 12px; }
.ax-agent-orchestration-meter { display: block; height: 5px; border-radius: 3px; overflow: hidden; background: var(--x-subtle); } .ax-agent-orchestration-line + .ax-agent-orchestration-meter { margin-top: 8px; } .ax-agent-orchestration-meter i { display: block; height: 100%; border-radius: inherit; background: var(--x-blue); } .ax-agent-orchestration-parts { margin-top: 16px; font-size: 12px; } .ax-agent-orchestration-parts li { display: grid; grid-template-columns: 1fr 80px 44px; align-items: center; gap: 10px; min-height: 26px; } .ax-agent-orchestration-parts li > :last-child { text-align: right; }
@keyframes ax-agent-orchestration-grow { from { transform: scaleX(0); } } @keyframes ax-agent-orchestration-sheen { to { background-position: 250% 0; } }
@container ax-shell-main (max-width: 700px) { .ax-agent-orchestration-wide, .ax-agent-orchestration [data-wide] { display: none; } .ax-agent-orchestration-clock { min-width: 0; } }
@container ax-shell-main (max-width: 480px) { .ax-agent-orchestration-path > :not(:last-child) { display: none; } .ax-agent-orchestration-controls { gap: 2px; } .ax-agent-orchestration-sum, .ax-agent-orchestration-axis [data-odd] { display: none; } .ax-agent-orchestration .ax-agent-orchestration-trace, .ax-agent-orchestration .ax-agent-orchestration-trace * { --names: 128px; } .ax-agent-orchestration-axis { padding-right: 14px; } .ax-agent-orchestration-trace button { padding: 0 14px 0 8px; } .ax-agent-orchestration-axis { padding-left: calc(var(--names) + 8px); } .ax-agent-orchestration-marks { inset-inline: calc(var(--names) + 8px) 14px; } .ax-agent-orchestration-events button { gap: 8px; } .ax-agent-orchestration-kind { width: 74px; } .ax-agent-orchestration-events b { display: none; } .ax-agent-orchestration-run > header { padding: 0 6px 0 8px; gap: 4px; } }
@media (pointer: coarse) { .ax-agent-orchestration-toolbar button { width: 36px; height: 36px; } .ax-agent-orchestration-trace button, .ax-agent-orchestration-events button { height: 36px; } }
@media (prefers-reduced-motion: reduce) { .ax-agent-orchestration .ax-agent-orchestration-flow { stroke: var(--x-blue); stroke-opacity: .5; } .ax-agent-orchestration :is(.ax-agent-orchestration-world, .ax-agent-orchestration-canvas, .ax-agent-orchestration-lane > i, .ax-agent-orchestration-lane > i::after, .ax-agent-orchestration-now) { animation: none !important; transition: none !important; } }
`;
