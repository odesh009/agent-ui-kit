"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { CodeBlock } from "../components/code-block";
import { DropdownMenu } from "../components/dropdown-menu";
import { SegmentedControl } from "../components/segmented-control";
import { clamp, Dot, formatAgo, formatCompact, formatDuration, PixelMark, Tag, useBoxes, useNow, type Box, type Tone } from "../lib/agent";
import { cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, List, Loading, PageHeader, ShellIcon, Skeleton, SkeletonRows, useHotkeys, useNotify, useWorkArea, type ShellIconName } from "../lib/shell";

/*
 * Agent / Tool calls – one agent and its tools as a chart, with a light on the line while a tool is called, over the
 * table of every call. The agent, a tool or a call opens on the right.
 */

export type AgentToolCallsAgent = { id: string; name: string; task: string; model: string; /** e.g. "Anthropic", shown beside the model */ maker?: string };
export type AgentToolCallsMode = "auto" | "ask" | "off";
export type AgentToolCallsTool = {
  id: string;
  name: string;
  /** The function the model calls */
  fn: string;
  /** The app's own mark */
  logo?: ReactNode;
  /** An icon name for tools without a logo */
  icon?: ShellIconName;
  /** The small tag, e.g. "Built in" or "MCP" */
  source: string;
  description: string;
  /** auto runs on its own (default), ask waits for a yes, off doesn't run */
  mode?: AgentToolCallsMode;
  params?: { name: string; type: string; required?: boolean }[];
};
export type AgentToolCallsCall = {
  id: string;
  /** Id of the tool */
  tool: string;
  /** Epoch ms */
  at: number;
  ms?: number;
  status: "running" | "waiting" | "done" | "failed" | "rejected";
  input: Record<string, unknown>;
  output?: unknown;
  error?: string;
  /** What the result added to the agent's context */
  tokens?: number;
  /** The run it belongs to */
  run?: string;
};
export type AgentToolCallsScreenProps = {
  agent?: AgentToolCallsAgent;
  /** Pass a stable array (state) */
  tools?: AgentToolCallsTool[];
  /** In any order. Pass a stable array (state) */
  calls?: AgentToolCallsCall[];
  /** What now is when the screen opens, epoch ms (default: the clock; the sample has its own) */
  now?: number;
  /** The clock runs on; with the sample the agent keeps making calls */
  live?: boolean;
  defaultRange?: "today" | "7d" | "30d";
  /** What opened on the right, null when it closes */
  onSelect?: (selection: { kind: "agent" | "tool" | "call"; id: string } | null) => void;
  onResolve?: (call: AgentToolCallsCall, answer: "approve" | "reject") => void;
  onModeChange?: (tool: AgentToolCallsTool, mode: AgentToolCallsMode) => void;
  /** After a second click to confirm; its calls stay in the table */
  onDisconnect?: (tool: AgentToolCallsTool) => void;
  onAddTool?: () => void;
  onPause?: (paused: boolean) => void;
  loading?: boolean;
  /** An agent without tools */
  empty?: boolean;
  /** org: the agent on top, tools in rows below; compact: tools left and right of it; canvas: full cards to pan and zoom */
  layout?: "org" | "compact" | "canvas";
  /** Workspace name in the sidebar */
  workspace?: string;
  onNavigate?: (label: string) => void;
  className?: string;
};

const T0 = Date.UTC(2026, 10, 19, 9, 41), MIN = 60_000, DAY = 86_400_000;
const AGENT: AgentToolCallsAgent = { id: "researcher", name: "Researcher", task: "Compare pricing pages for the November report", model: "Claude Opus", maker: "Anthropic" };
const TOOLS: AgentToolCallsTool[] = [
  { id: "browser", name: "Browser", fn: "browser.open", icon: "globe", source: "Built in", description: "Opens a page and reads it", params: [{ name: "url", type: "string", required: true }, { name: "wait", type: "number" }] },
  { id: "files", name: "Files", fn: "files.read", icon: "folder", source: "Built in", description: "Reads files in the project folder", params: [{ name: "path", type: "string", required: true }] },
  { id: "docs", name: "Docs", fn: "docs.search", icon: "file", source: "MCP", description: "Finds pages in the team’s notes", params: [{ name: "query", type: "string", required: true }, { name: "limit", type: "number" }] },
  { id: "billing", name: "Billing", fn: "billing.refund", icon: "card", source: "MCP", description: "Looks up invoices and refunds them", mode: "ask", params: [{ name: "invoice", type: "string", required: true }, { name: "amount", type: "number", required: true }] },
  { id: "issues", name: "Issues", fn: "issues.create", icon: "tasks", source: "MCP", description: "Files and updates issues", params: [{ name: "title", type: "string", required: true }] },
  { id: "chat", name: "Team chat", fn: "chat.post", icon: "chat", source: "MCP", description: "Posts in a channel", mode: "ask", params: [{ name: "channel", type: "string", required: true }, { name: "text", type: "string", required: true }] },
  { id: "mail", name: "Mail", fn: "mail.send", icon: "mail", source: "MCP", description: "Sends email in your name", mode: "off", params: [{ name: "to", type: "string", required: true }] },
];
/** What the sample calls, over and over */
const PLAYS: { tool: string; input: Record<string, unknown>; output?: unknown; error?: string; ms: number; tokens?: number }[] = [
  { tool: "browser", input: { url: "northline.example/pricing" }, output: { title: "Pricing", plans: 3 }, ms: 1840, tokens: 2310 },
  { tool: "docs", input: { query: "pricing decisions", limit: 5 }, output: { pages: ["Pricing 2026", "Discount rules"] }, ms: 640, tokens: 880 },
  { tool: "files", input: { path: "reports/november.md" }, output: "# November\nThree competitors changed prices.", ms: 90, tokens: 1420 },
  { tool: "browser", input: { url: "tideline.example/plans", wait: 2 }, error: "The page did not answer within 10 seconds", ms: 10_000 },
  { tool: "issues", input: { title: "Yearly price is missing on mobile" }, output: { id: "WEB-214" }, ms: 720, tokens: 140 },
  { tool: "browser", input: { url: "kite.example/pricing" }, output: { title: "Plans", plans: 4 }, ms: 2160, tokens: 2870 },
];
const CALLS: AgentToolCallsCall[] = [
  { id: "w1", tool: "billing", at: T0 - 2 * MIN, status: "waiting", input: { invoice: "INV-2093", amount: 48 }, run: "1284" },
  { id: "r1", tool: "browser", at: T0 - 1400, status: "running", input: { url: "harbor.example/pricing" }, run: "1284" },
  ...Array.from({ length: 46 }, (_, i): AgentToolCallsCall => { const p = PLAYS[(i * 5 + (i >> 2)) % PLAYS.length]; return { id: `c${i}`, tool: p.tool, at: T0 - (i < 18 ? 3 + i * 9 : 900 + (i - 17) * 1300) * MIN, ms: p.ms + ((i * 97) % 300), status: p.error ? "failed" : "done", input: p.input, output: p.output, error: p.error, tokens: p.tokens, run: `${1284 - (i >> 3)}` }; }),
  { id: "x1", tool: "chat", at: T0 - 64 * MIN, status: "rejected", input: { channel: "#pricing", text: "Prices changed" }, run: "1283" },
];
const STATUS: Record<AgentToolCallsCall["status"], { label: string; tone: Tone }> = { running: { label: "Running", tone: "blue" }, waiting: { label: "Needs approval", tone: "amber" }, done: { label: "Done", tone: "green" }, failed: { label: "Failed", tone: "red" }, rejected: { label: "Rejected", tone: "gray" } };
const MODE: Record<AgentToolCallsMode, string> = { auto: "Allowed", ask: "Ask first", off: "Paused" };
const RANGES = { today: "Today", "7d": "Last 7 days", "30d": "Last 30 days" };
const brief = (input: Record<string, unknown>) => Object.values(input ?? {}).map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join(", ");
const json = (v: unknown) => { try { return typeof v === "string" ? v : JSON.stringify(v, null, 2) ?? ""; } catch { return String(v); } };
const clock = (at: number) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "–" : d.toISOString().slice(11, 19); };

/** Straight lines with round corners */
function elbow(points: [number, number][], r = 10) {
  const p = points.filter((a, i) => !i || Math.abs(a[0] - points[i - 1][0]) + Math.abs(a[1] - points[i - 1][1]) > 0.5);
  return p.map(([x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const next = p[i + 1];
    if (!next) return `L${x} ${y}`;
    const cut = (to: [number, number]) => { const d = Math.hypot(to[0] - x, to[1] - y) || 1, k = Math.min(r, d / 2) / d; return `${x + (to[0] - x) * k} ${y + (to[1] - y) * k}`; };
    return `L${cut(p[i - 1])}Q${x} ${y} ${cut(next)}`;
  }).join("");
}
/** From the agent to every tool: down to a line above the row, passing earlier rows between two cards */
function wires(boxes: Record<string, Box>, ids: string[], compact: boolean) {
  const a = boxes.agent, out: Record<string, string> = {}, known = ids.filter((id) => boxes[`tool:${id}`]);
  if (!a) return out;
  if (compact) { for (const id of known) { const b = boxes[`tool:${id}`], right = b.x > a.x, x1 = right ? a.x + a.w : a.x, x2 = right ? b.x : b.x + b.w, m = (x1 + x2) / 2; out[id] = elbow([[x1, a.y + a.h / 2], [m, a.y + a.h / 2], [m, b.y + b.h / 2], [x2, b.y + b.h / 2]]); } return out; }
  const rows: Box[][] = [];
  for (const id of known) { const b = boxes[`tool:${id}`], row = rows.find((r) => Math.abs(r[0].y - b.y) < 4); if (row) row.push(b); else rows.push([b]); }
  rows.sort((x, y) => x[0].y - y[0].y);
  const mid = a.x + a.w / 2, start = a.y + a.h;
  for (const id of known) {
    const b = boxes[`tool:${id}`], points: [number, number][] = [[mid, start]];
    let x = mid, above = start;
    for (const row of rows) {
      const line = (above + row[0].y) / 2;
      points.push([x, line]);
      if (row.includes(b)) { points.push([b.x + b.w / 2, line], [b.x + b.w / 2, b.y]); break; }
      const s = [...row].sort((m, n) => m.x - n.x), gaps = s.slice(1).map((c, i) => (s[i].x + s[i].w + c.x) / 2);
      x = (gaps.length ? gaps : [s[0].x - 10]).reduce((best, g) => (Math.abs(g - mid) < Math.abs(best - mid) ? g : best));
      points.push([x, line]); above = Math.max(...row.map((c) => c.y + c.h));
    }
    out[id] = elbow(points);
  }
  return out;
}

export type SplitEdgeProps = { /** Height of the area under the edge */ value: number; min: number; max: number; /** Double-click goes back to it */ initial: number; onChange: (value: number) => void; label: string };
/** The top edge of a bottom area: drag, arrows (Shift for bigger steps), Home, End, double-click. Put it inside that positioned area */
export function SplitEdge({ value, min, max, initial, onChange, label }: SplitEdgeProps) {
  const drag = useRef<{ y: number; from: number } | null>(null), set = (to: number) => onChange(Math.round(clamp(to, min, Math.max(min, max))));
  return <div role="separator" tabIndex={0} aria-orientation="horizontal" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={min} aria-valuemax={Math.max(min, max)} className="ax-agent-tool-calls-edge" onDoubleClick={() => set(initial)}
    onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { y: e.clientY, from: value }; }} onPointerMove={(e) => { if (drag.current) set(drag.current.from + drag.current.y - e.clientY); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    onKeyDown={(e) => { const by = e.shiftKey ? 60 : 16, to = { ArrowUp: value + by, ArrowDown: value - by, Home: min, End: max }[e.key]; if (to !== undefined) { e.preventDefault(); set(to); } }}><Styles id="agent-tool-calls-edge" css={edgeCss} /></div>;
}

export function AgentToolCallsScreen({ agent = AGENT, tools = TOOLS, calls = CALLS, now: nowProp, live = true, defaultRange = "today", onSelect, onResolve, onModeChange, onDisconnect, onAddTool, onPause, loading, empty, layout = "org", workspace = "AgentUI", onNavigate, className }: AgentToolCallsScreenProps) {
  const notify = useNotify(), sample = calls === CALLS;
  const [seen, setSeen] = useState({ tools, calls });
  const [own, setOwn] = useState(tools);
  const [log, setLog] = useState(calls);
  if (seen.tools !== tools || seen.calls !== calls) { setSeen({ tools, calls }); if (seen.tools !== tools) setOwn(tools); if (seen.calls !== calls) setLog(calls); }
  const kit = empty || loading ? [] : own, all = empty || loading ? [] : log;
  const [range, setRange] = useState(defaultRange);
  const [open, setOpen] = useState<{ kind: "agent" | "tool" | "call"; id: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const [sure, setSure] = useState(false);
  const [height, setHeight] = useState(270);
  const [limit, setLimit] = useState(60);
  const [said, setSaid] = useState("");
  const moving = live && all.some((c) => c.status === "running");
  const real = useNow(live, moving ? 100 : 1000), [mounted] = useState(() => Date.now()), base = nowProp ?? (sample ? T0 : null);
  const now = base !== null ? base + Math.max(0, real - mounted) : real || Math.max(0, ...calls.map((c) => c.at));
  const clockNow = useRef(now); useEffect(() => { clockNow.current = now; });

  // The sample's agent keeps working: a call every few seconds, done after a moment
  useEffect(() => {
    if (!sample || !live || paused || empty || loading) return;
    let n = 0, end: ReturnType<typeof setTimeout>;
    const finish = (id: string, p: (typeof PLAYS)[number]) => setLog((l) => l.map((c) => (c.id === id && c.status === "running" ? { ...c, status: p.error ? "failed" : "done", ms: Math.max(p.ms, clockNow.current - c.at), output: p.output, error: p.error, tokens: p.tokens } : c)));
    end = setTimeout(() => finish("r1", PLAYS[0]), 1500);
    const timer = setInterval(() => {
      const p = PLAYS[(n * 5 + 1) % PLAYS.length], id = `live-${Date.now()}-${n++}`;
      setLog((l) => [{ id, tool: p.tool, at: clockNow.current, status: "running", input: p.input, run: "1284" } satisfies AgentToolCallsCall, ...l].slice(0, 400));
      end = setTimeout(() => finish(id, p), 1300 + (n % 3) * 500);
    }, 4200);
    return () => { clearInterval(timer); clearTimeout(end); setLog((l) => (l.some((c) => c.status === "running") ? l.map((c) => (c.status === "running" ? { ...c, status: "done", ms: Math.max(0, clockNow.current - c.at) } : c)) : l)); };
  }, [sample, live, paused, empty, loading]);

  const since = range === "today" ? Math.floor(now / DAY) * DAY : now - (range === "7d" ? 7 : 30) * DAY;
  const shown = useMemo(() => all.filter((c) => c.at >= since || c.status === "running" || c.status === "waiting").sort((a, b) => b.at - a.at), [all, since]);
  const byTool = useMemo(() => { const map = new Map<string, AgentToolCallsCall[]>(); shown.forEach((c) => map.set(c.tool, [...(map.get(c.tool) ?? []), c])); return map; }, [shown]);
  const failed = shown.filter((c) => c.status === "failed").length, waiting = shown.filter((c) => c.status === "waiting").length;
  const average = (l: AgentToolCallsCall[]) => { const t = l.flatMap((c) => (Number.isFinite(c.ms) ? [c.ms!] : [])); return t.length ? formatDuration(t.reduce((a, b) => a + b, 0) / t.length) : "–"; };
  const toolOf = (id: string) => own.find((t) => t.id === id) ?? tools.find((t) => t.id === id);
  const tool = open?.kind === "tool" ? kit.find((t) => t.id === open.id) : undefined, call = open?.kind === "call" ? all.find((c) => c.id === open.id) : undefined;

  const took = (c: AgentToolCallsCall) => (c.status === "running" ? formatDuration(Math.max(0, now - c.at)) : c.ms !== undefined ? formatDuration(c.ms) : "–");
  const setMode = (t: AgentToolCallsTool, mode: AgentToolCallsMode) => { setOwn((l) => l.map((x) => (x.id === t.id ? { ...x, mode } : x))); onModeChange?.(t, mode); };
  const resolve = (c: AgentToolCallsCall, answer: "approve" | "reject") => { setLog((l) => l.map((x) => (x.id === c.id ? { ...x, status: answer === "approve" ? (sample ? "done" : "running") : "rejected", ...(sample && answer === "approve" && { ms: 910, output: { ok: true }, tokens: 60 }) } : x))); onResolve?.(c, answer); setSaid(answer === "approve" ? "Approved" : "Rejected"); };
  const pause = () => { setPaused(!paused); onPause?.(!paused); };
  const row = (c: AgentToolCallsCall) => <><time className="ax-num">{range === "today" ? clock(c.at) : formatAgo(c.at, now)}</time><span className="ax-agent-tool-calls-tool">{glyph(toolOf(c.tool), 14)}<span className="ax-cut">{toolOf(c.tool)?.name ?? c.tool}</span></span></>;
  const access = (t: AgentToolCallsTool) => <SegmentedControl<AgentToolCallsMode> size="sm" fullWidth aria-label={`Access for ${t.name}`} value={t.mode ?? "auto"} onChange={(m) => setMode(t, m)} options={(["auto", "ask", "off"] as const).map((m) => ({ value: m, label: MODE[m] }))} />;

  const area = useWorkArea({
    newTab: false, defaultOpen: false,
    tabs: [{ id: "detail", title: open?.kind === "call" ? "Call" : open?.kind === "tool" ? "Tool" : "Agent", icon: open?.kind === "call" ? "activity" : open?.kind === "tool" ? "plug" : "agents", content: call ? (
      <Detail key={call.id} leading={<span className="ax-agent-tool-calls-glyph">{glyph(toolOf(call.tool))}</span>} title={toolOf(call.tool)?.name ?? call.tool} text={<code>{toolOf(call.tool)?.fn ?? call.tool}</code>} actions={call.status === "waiting" && <><Button size="sm" onClick={() => resolve(call, "approve")}>Approve</Button><Button size="sm" variant="secondary" onClick={() => resolve(call, "reject")}>Reject</Button></>}>
        <DetailSection title="About"><Facts items={[{ label: "Status", value: <Tag tone={STATUS[call.status]?.tone}>{STATUS[call.status]?.label ?? call.status}</Tag> }, { label: "Started", value: clock(call.at) }, { label: "Took", value: took(call) }, { label: "Added", value: call.tokens !== undefined && `${formatCompact(call.tokens)} tokens` }, { label: "Run", value: call.run && `#${call.run}` }]} /></DetailSection>
        <DetailSection title="Input"><CodeBlock code={json(call.input)} language="json" wrap maxHeight={220} /></DetailSection>
        {call.error ? <DetailSection title="Error"><p className="ax-agent-tool-calls-error"><Icon name="alert" size={14} />{call.error}</p></DetailSection> : call.output !== undefined && <DetailSection title="Output"><CodeBlock code={json(call.output)} language={typeof call.output === "string" ? "text" : "json"} wrap maxHeight={260} /></DetailSection>}
      </Detail>
    ) : tool ? (
      <Detail key={tool.id} leading={<span className="ax-agent-tool-calls-glyph">{glyph(tool)}</span>} title={tool.name} text={tool.description} foot={<Button size="sm" variant={sure ? "destructive" : "ghost"} onBlur={() => setSure(false)} onClick={() => { if (!sure) { setSure(true); setSaid("Click again to disconnect"); return; } setOwn((l) => l.filter((t) => t.id !== tool.id)); setSure(false); close(); onDisconnect?.(tool); notify(`${tool.name} disconnected`); }}>{sure ? "Click again to disconnect" : "Disconnect"}</Button>}>
        <DetailSection title="Access">{access(tool)}<p className="ax-muted ax-agent-tool-calls-note">{{ auto: "It runs on its own.", ask: "Someone approves each call.", off: "The agent can’t use it." }[tool.mode ?? "auto"]}</p></DetailSection>
        <DetailSection title={RANGES[range]}><Facts items={[{ label: "Calls", value: byTool.get(tool.id)?.length ?? 0 }, { label: "Failed", value: byTool.get(tool.id)?.filter((c) => c.status === "failed").length ?? 0 }, { label: "On average", value: average(byTool.get(tool.id) ?? []) }, { label: "Source", value: tool.source }]} /></DetailSection>
        <DetailSection title="Function"><p><code>{tool.fn}</code></p>{!!tool.params?.length && <ul className="ax-agent-tool-calls-params">{tool.params.map((p) => <li key={p.name}><code>{p.name}</code><span className="ax-muted">{p.type}{p.required ? ", required" : ""}</span></li>)}</ul>}</DetailSection>
      </Detail>
    ) : (
      <Detail leading={<PixelMark id={agent.id} size={28} />} title={agent.name} text={agent.task} actions={<><Button size="sm" variant="secondary" onClick={onAddTool}>Connect tool</Button><Button size="sm" variant="ghost" onClick={pause}>{paused ? "Resume" : "Pause agent"}</Button></>}>
        <DetailSection title="About"><Facts items={[{ label: "Model", value: [agent.model, agent.maker].filter(Boolean).join(", ") }, { label: "Status", value: paused ? "Paused" : waiting ? "Waits for you" : "Working" }, { label: "Calls", value: shown.length }]} /></DetailSection>
        <DetailSection title="Tools">{kit.length ? <ul className="ax-agent-tool-calls-params">{kit.map((t) => <li key={t.id}><span>{t.name}</span><span className="ax-muted">{MODE[t.mode ?? "auto"]}</span></li>)}</ul> : <p className="ax-muted">None yet</p>}</DetailSection>
      </Detail>
    ) }],
  });
  const was = useRef(false), from = useRef<HTMLElement | null>(null), told = useRef(onSelect); useEffect(() => { told.current = onSelect; });
  useEffect(() => { if (was.current && !area.isOpen) { setOpen(null); told.current?.(null); } was.current = area.isOpen; }, [area.isOpen]);
  const close = () => { area.setOpen(false); from.current?.focus(); };
  const show = (kind: "agent" | "tool" | "call", id: string) => {
    from.current = document.activeElement as HTMLElement;
    if (area.isOpen && open?.kind === kind && open.id === id) return close();
    setOpen({ kind, id }); setSure(false); area.show("detail"); onSelect?.({ kind, id });
  };
  const keys = useHotkeys({ Escape: area.isOpen ? close : undefined });
  const body = useRef<HTMLDivElement>(null), [room, setRoom] = useState(700);
  useEffect(() => { const el = body.current; if (!el || typeof ResizeObserver === "undefined") return; const o = new ResizeObserver(() => { if (el.clientHeight) setRoom(el.clientHeight); }); o.observe(el); return () => o.disconnect(); }, []);
  const max = Math.max(140, Math.round(room / 2)), tall = Math.min(height, max);

  return (
    <AppShell active="Agents" nav={agentNav({ Inbox: loading ? undefined : waiting })} sideCards={false} workspace={workspace} onNavigate={onNavigate} notify={notify} workArea={area} panelTitle="Details" className={cx("ax-agent-tool-calls", className)}>
      <Styles id="agent-tool-calls" css={css} />
      <PageHeader title={agent.name} actions={<>
        <Button size="sm" variant="ghost" aria-label={paused ? "Resume" : "Pause agent"} disabled={loading} icon={<Icon name={paused ? "bolt" : "stop"} size={13} />} onClick={pause}><span className="ax-agent-tool-calls-word">{paused ? "Resume" : "Pause agent"}</span></Button>
        <Button size="sm" variant="secondary" aria-label="Connect tool" icon={<Icon name="plus" size={14} />} onClick={onAddTool}><span className="ax-agent-tool-calls-word">Connect tool</span></Button>
      </>}>
        <DropdownMenu aria-label="Time range" items={(["today", "7d", "30d"] as const).map((r) => ({ label: RANGES[r], checked: r === range, onSelect: () => { setRange(r); setLimit(60); } }))} trigger={({ triggerProps }) => <button type="button" className="ax-btn ax-agent-tool-calls-range" aria-label={`Time range: ${RANGES[range]}`} {...triggerProps}>{RANGES[range]}<Icon name="chevron" size={12} /></button>} />
      </PageHeader>
      <div ref={body} className="ax-agent-tool-calls-body">
        <div ref={keys} className="ax-agent-tool-calls-top">
          {!loading && !empty && <p className="ax-agent-tool-calls-sum ax-num"><span><b>{formatCompact(shown.length)}</b> calls</span><span><b>{average(shown)}</b> on average</span><span data-bad={failed > 0 || undefined}><b>{failed}</b> failed</span>{waiting > 0 && <button type="button" onClick={() => show("call", shown.find((c) => c.status === "waiting")!.id)}><Dot tone="amber" size={7} /><b>{waiting}</b> {waiting === 1 ? "needs" : "need"} approval</button>}</p>}
          <Chart agent={agent} tools={kit} calls={byTool} layout={layout} open={open} paused={paused} loading={loading} onOpen={show} onAddTool={onAddTool} />
        </div>
        <section className="ax-agent-tool-calls-table" style={{ height: tall }} aria-label="Calls">
          <SplitEdge value={tall} min={120} max={max} initial={270} onChange={setHeight} label="Height of the calls" />
          <div className="ax-agent-tool-calls-scroll">
            <div className="ax-agent-tool-calls-cols" aria-hidden="true"><span>Time</span><span>Tool</span><span data-col="input">Input</span><span>Status</span><span>Took</span><span data-col="tokens">Tokens</span><span data-col="run">Run</span></div>
            {loading ? <Loading label="Loading calls"><SkeletonRows count={5} text={false} /></Loading>
              : !shown.length ? <EmptyState bare icon={null} title="No calls yet" text={kit.length ? `Nothing was called ${range === "today" ? "today" : "in this time"}.` : "Give the agent its first tool."} action={!kit.length && <Button size="sm" variant="secondary" onClick={onAddTool}>Connect tool</Button>} />
              : <><List label="Calls">{shown.slice(0, limit).map((c) => <li key={c.id}><button type="button" data-rove className="ax-agent-tool-calls-row" data-live={c.id.startsWith("live-") || undefined} aria-current={open?.kind === "call" && open.id === c.id ? "true" : undefined} aria-label={`${clock(c.at)}, ${toolOf(c.tool)?.name ?? c.tool}, ${STATUS[c.status]?.label}, ${c.status === "running" ? "" : `${took(c)}, `}${brief(c.input)}`} onClick={() => show("call", c.id)}>
                {row(c)}<span data-col="input" className="ax-cut" title={brief(c.input)}>{brief(c.input)}</span><span className="ax-agent-tool-calls-state"><Dot tone={STATUS[c.status]?.tone} size={7} /><span className="ax-cut">{STATUS[c.status]?.label ?? c.status}</span></span><span className="ax-num">{took(c)}</span><span data-col="tokens" className="ax-num">{c.tokens !== undefined ? formatCompact(c.tokens) : "–"}</span><span data-col="run" className="ax-num">{c.run ? `#${c.run}` : "–"}</span>
              </button></li>)}</List>{shown.length > limit && <Button size="sm" variant="ghost" onClick={() => setLimit(limit + 100)}>Show more</Button>}</>}
          </div>
        </section>
      </div>
      <Live>{said}</Live>
    </AppShell>
  );
}

const glyph = (tool: AgentToolCallsTool | undefined, size = 18) => tool?.logo ?? <ShellIcon name={tool?.icon ?? "plug"} size={size} />;

function Chart({ agent, tools, calls, layout, open, paused, loading, onOpen, onAddTool }: { agent: AgentToolCallsAgent; tools: AgentToolCallsTool[]; calls: Map<string, AgentToolCallsCall[]>; layout: "org" | "compact" | "canvas"; open: { kind: string; id: string } | null; paused: boolean; loading?: boolean; onOpen: (kind: "agent" | "tool", id: string) => void; onAddTool?: () => void }) {
  const root = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), canvas = layout === "canvas", compact = layout === "compact";
  const [stop, setStop] = useState("agent");
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const boxes = useBoxes(root, [tools, layout, loading]), lines = wires(boxes, loading ? ["0", "1", "2", "3", "4", "5"] : tools.length ? tools.map((t) => t.id) : ["first"], compact);
  const at = stop === "agent" || tools.some((t) => `tool:${t.id}` === stop) ? stop : "agent";
  const zoom = (by: number) => setView((v) => ({ ...v, k: clamp(v.k * by, 0.4, 2) }));
  useEffect(() => {
    const el = frame.current;
    if (!canvas || !el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); setView((v) => (e.ctrlKey || e.metaKey ? { ...v, k: clamp(v.k * Math.exp(-e.deltaY / 200), 0.4, 2) } : { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY })); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [canvas]);
  const keys = (e: KeyboardEvent) => {
    if (canvas) {
      const pan = e.altKey && { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
      if (pan) { e.preventDefault(); return setView((v) => ({ ...v, x: v.x + pan[0], y: v.y + pan[1] })); }
      if (!e.metaKey && !e.ctrlKey && (e.key === "+" || e.key === "-")) { e.preventDefault(); return zoom(e.key === "+" ? 1.2 : 1 / 1.2); }
      if (e.shiftKey && e.code === "Digit1") { e.preventDefault(); return setView({ x: 0, y: 0, k: 1 }); }
    }
    if (e.metaKey || e.ctrlKey || e.altKey || !/^(Arrow|Home|End)/.test(e.key)) return;
    e.preventDefault();
    const ids = ["agent", ...tools.map((t) => `tool:${t.id}`)], here = boxes[at], c = (b: Box) => [b.x + b.w / 2, b.y + b.h / 2];
    let to: string | undefined = e.key === "Home" ? ids[0] : e.key === "End" ? ids.at(-1) : undefined;
    if (!to && here) {
      const side = /Left|Right/.test(e.key), sign = /Right|Down/.test(e.key) ? 1 : -1, [x, y] = c(here);
      to = ids.flatMap((id) => { if (id === at || !boxes[id]) return []; const [bx, by] = c(boxes[id]), along = (side ? bx - x : by - y) * sign, off = Math.abs(side ? by - y : bx - x); return along > 4 && (!side || off < here.h) ? [{ id, d: along + off * 2 }] : []; }).sort((a, b) => a.d - b.d)[0]?.id;
    }
    if (to) { setStop(to); [...(root.current?.querySelectorAll<HTMLElement>("[data-node]") ?? [])].find((el) => el.dataset.node === to)?.focus(); }
  };
  const running = tools.filter((t) => calls.get(t.id)?.some((c) => c.status === "running")).map((t) => t.id);
  const order = (id: string) => (open?.kind === "tool" && open.id === id ? 2 : running.includes(id) ? 1 : 0);
  const card = (t: AgentToolCallsTool) => {
    const mine = calls.get(t.id) ?? [], wait = mine.filter((c) => c.status === "waiting").length, bad = mine.filter((c) => c.status === "failed").length, mode = t.mode ?? "auto", busy = running.includes(t.id);
    const state = busy ? "Running" : wait ? "Needs approval" : mode === "off" ? "Paused" : mode === "ask" ? "Ask first" : `${formatCompact(mine.length)} ${mine.length === 1 ? "call" : "calls"}`;
    return <li key={t.id}><button type="button" data-node={`tool:${t.id}`} tabIndex={at === `tool:${t.id}` ? 0 : -1} onFocus={() => setStop(`tool:${t.id}`)} className="ax-agent-tool-calls-card" data-busy={busy || undefined} data-off={mode === "off" || undefined} data-dim={(open?.kind === "tool" && open.id !== t.id) || undefined} aria-pressed={open?.kind === "tool" && open.id === t.id} aria-label={`${t.name}, ${t.source}, ${busy ? "running, " : wait ? "needs approval, " : ""}${MODE[mode]}, ${mine.length} calls${bad ? `, ${bad} failed` : ""}`} onClick={() => onOpen("tool", t.id)}>
      <span className="ax-agent-tool-calls-glyph">{glyph(t)}</span><span><b className="ax-cut" title={t.name}>{t.name}</b><small className="ax-cut ax-num">{(busy || wait > 0) && <Dot tone={busy ? "blue" : "amber"} size={6} />}{state}</small></span>{canvas && <span className="ax-agent-tool-calls-more"><span>{t.description}</span><Tag>{t.source}</Tag></span>}
    </button></li>;
  };
  const half = Math.ceil(tools.length / 2), ghosts = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => <li key={i}><div className="ax-agent-tool-calls-card" data-node={`tool:${from + i}`} data-ghost><Skeleton width={30} height={30} radius={8} /><span><Skeleton width={70} height={10} /></span></div></li>);
  const first = !loading && !tools.length && <li><button type="button" data-node="tool:first" className="ax-agent-tool-calls-card" data-first onClick={onAddTool}><Icon name="plus" size={16} /><span><b>Connect a tool</b></span></button></li>;
  return (
    <div ref={frame} className="ax-agent-tool-calls-chart" data-layout={layout} data-loading={loading || undefined} onPointerDown={(e) => { if (!canvas || (e.target as Element).closest("button")) return; e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX - view.x, y: e.clientY - view.y }; }} onPointerMove={(e) => { const d = drag.current; if (d) setView((v) => ({ ...v, x: e.clientX - d.x, y: e.clientY - d.y })); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <div ref={root} className="ax-agent-tool-calls-plane" onKeyDown={keys} style={canvas ? { transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` } : undefined}>
        <svg aria-hidden="true">{Object.entries(lines).sort(([a], [b]) => order(a) - order(b)).map(([id, d]) => <g key={id} data-on={running.includes(id) || (open?.kind === "tool" && open.id === id) || undefined} data-dim={(open?.kind === "tool" && open.id !== id) || undefined}><path d={d} />{running.includes(id) && <path d={d} pathLength={1} className="ax-agent-tool-calls-light" />}</g>)}</svg>
        {compact && <ul aria-label="Tools">{loading ? ghosts(0, 3) : tools.slice(0, half).map(card)}</ul>}
        {loading ? <div className="ax-agent-tool-calls-agent" data-node="agent"><Skeleton width={34} height={34} radius={9} /><span><Skeleton width={96} height={11} /></span></div>
          : <button type="button" data-node="agent" tabIndex={at === "agent" ? 0 : -1} onFocus={() => setStop("agent")} className="ax-agent-tool-calls-agent" aria-pressed={open?.kind === "agent"} aria-label={`${agent.name}, ${paused ? "paused" : agent.task}, ${agent.model}, ${tools.length} tools`} onClick={() => onOpen("agent", agent.id)}><PixelMark id={agent.id} size={30} active={running.length > 0 && !paused} /><span><b className="ax-cut">{agent.name}</b><small className="ax-cut">{paused ? "Paused" : agent.model}</small></span></button>}
        <ul aria-label={compact ? "More tools" : "Tools"}>{loading ? ghosts(compact ? 3 : 0, 6) : tools.slice(compact ? half : 0).map(card)}{first}</ul>
      </div>
      {canvas && <div className="ax-agent-tool-calls-zoom" role="group" aria-label="Zoom"><button type="button" className="ax-shell-icon" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}>−</button><button type="button" className="ax-num" aria-label="Fit the chart" onClick={() => setView({ x: 0, y: 0, k: 1 })}>{Math.round(view.k * 100)}%</button><button type="button" className="ax-shell-icon" aria-label="Zoom in" onClick={() => zoom(1.2)}><Icon name="plus" size={14} /></button></div>}
    </div>
  );
}

const edgeCss = /* css */ `
.ax-agent-tool-calls-edge { position: absolute; z-index: 2; left: 0; right: 0; top: -5px; height: 10px; cursor: row-resize; touch-action: none; } .ax-agent-tool-calls-edge::after { content: ""; position: absolute; inset: 4px 0; height: 2px; transition: background .15s; } .ax-agent-tool-calls-edge:hover::after { background: var(--x-border2); } .ax-agent-tool-calls-edge:focus-visible { outline: none; } .ax-agent-tool-calls-edge:focus-visible::after { background: var(--x-focus); }
`;
const css = /* css */ `
.ax-agent-tool-calls-range { gap: 6px; margin-left: 8px; color: var(--x-muted); }
.ax-agent-tool-calls-body { display: flex; flex-direction: column; flex: 1; min-height: 0; } .ax-agent-tool-calls-top { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.ax-agent-tool-calls-sum { display: flex; flex-wrap: wrap; gap: 4px 18px; padding: 8px 18px 0; font-size: 12px; color: var(--x-muted); } .ax-agent-tool-calls-sum b { font-weight: 500; color: var(--x-ink); } .ax-agent-tool-calls-sum [data-bad] b { color: var(--x-red); } .ax-agent-tool-calls-sum button { display: inline-flex; align-items: center; gap: 5px; } .ax-agent-tool-calls-sum button:hover { color: var(--x-ink); }
.ax-agent-tool-calls-chart { position: relative; display: grid; flex: 1; min-height: 0; overflow: auto; } .ax-agent-tool-calls-chart[data-layout="canvas"] { overflow: hidden; cursor: grab; touch-action: none; background: radial-gradient(var(--x-border2) 1px, transparent 1px) 0 0 / 18px 18px; }
.ax-agent-tool-calls-plane { position: relative; display: flex; flex-direction: column; align-items: center; gap: 44px; margin: auto; width: 100%; max-width: 860px; padding: 18px 16px 22px; } .ax-agent-tool-calls-plane > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-agent-tool-calls-plane > :where(svg) path { fill: none; stroke: color-mix(in srgb, var(--x-ink) 17%, var(--x-surface)); stroke-width: 1.500; } .ax-agent-tool-calls-plane g { transition: opacity .2s; } .ax-agent-tool-calls-plane > :where(svg) g[data-on] path { stroke: var(--x-blue); } .ax-agent-tool-calls-plane g[data-dim] { opacity: .3; } .ax-agent-tool-calls-plane path.ax-agent-tool-calls-light { stroke: color-mix(in srgb, var(--x-blue) 45%, var(--x-surface)) !important; stroke-width: 3; stroke-linecap: round; stroke-dasharray: .12 1.12; animation: ax-agent-tool-calls-flow 1.2s linear infinite; }
.ax-agent-tool-calls-plane ul { position: relative; display: flex; flex-wrap: wrap; justify-content: center; gap: 34px 14px; } .ax-agent-tool-calls-plane li { width: 178px; }
.ax-agent-tool-calls-card, .ax-agent-tool-calls-agent { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; width: 100%; padding: 9px 10px; border-radius: var(--x-rl); text-align: left; background: var(--x-surface); box-shadow: var(--x-shadow); transition: opacity .2s, box-shadow .2s; } button.ax-agent-tool-calls-card:hover, button.ax-agent-tool-calls-agent:hover { box-shadow: 0 0 0 1px var(--x-border2), 0 3px 10px rgba(0,0,0,.06); } .ax-agent-tool-calls-agent { flex: none; width: 236px; max-width: 100%; padding: 11px 13px; }
:is(.ax-agent-tool-calls-card, .ax-agent-tool-calls-agent) > span:nth-child(2) { flex: 1; min-width: 0; } :is(.ax-agent-tool-calls-card, .ax-agent-tool-calls-agent) :is(b, small) { display: block; } :is(.ax-agent-tool-calls-card, .ax-agent-tool-calls-agent) b { font-weight: 500; } :is(.ax-agent-tool-calls-card, .ax-agent-tool-calls-agent) small { font-size: 12px; color: var(--x-muted); } .ax-agent-tool-calls-card small > .ax-dot { margin-right: 5px; }
:is(.ax-agent-tool-calls-card, .ax-agent-tool-calls-agent)[aria-pressed="true"], .ax-agent-tool-calls-card[data-busy] { box-shadow: 0 0 0 1.5px var(--x-blue); } .ax-agent-tool-calls-card[data-dim] { opacity: .5; } .ax-agent-tool-calls-card[data-off] :is(b, .ax-agent-tool-calls-glyph) { opacity: .5; } .ax-agent-tool-calls-card[data-first] { justify-content: center; border: 1px dashed var(--x-border2); box-shadow: none; color: var(--x-muted); }
.ax-agent-tool-calls-glyph { display: grid; place-items: center; flex: none; width: 30px; height: 30px; border-radius: 8px; background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-tool-calls-more { flex: 1 0 100%; font-size: 12px; color: var(--x-muted); } .ax-agent-tool-calls-more > span:first-child { display: block; margin-bottom: 8px; }
[data-layout="canvas"] .ax-agent-tool-calls-plane li { width: 196px; }
[data-layout="compact"] .ax-agent-tool-calls-plane { flex-direction: row; justify-content: center; gap: 56px; } [data-layout="compact"] .ax-agent-tool-calls-plane ul { flex-direction: column; flex-wrap: nowrap; gap: 10px; flex: 0 1 178px; min-width: 0; } [data-layout="compact"] .ax-agent-tool-calls-plane li { width: 100%; } [data-layout="compact"] .ax-agent-tool-calls-agent { flex: 0 1 200px; min-width: 0; }
.ax-agent-tool-calls-zoom { position: absolute; right: 12px; bottom: 12px; display: flex; align-items: center; padding: 2px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); cursor: default; } .ax-agent-tool-calls-zoom > .ax-num { min-width: 44px; font-size: 12px; }
.ax-agent-tool-calls-table { position: relative; display: flex; flex-direction: column; flex: none; border-top: .5px solid var(--x-border2); } .ax-agent-tool-calls-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 0 8px 8px; } .ax-agent-tool-calls-scroll > .ax-btn { margin: 6px 8px; }
.ax-agent-tool-calls-cols, .ax-agent-tool-calls-row { display: grid; grid-template-columns: 62px 120px minmax(0, 1fr) 118px 56px 52px 50px; align-items: center; gap: 12px; } .ax-agent-tool-calls-cols { position: sticky; top: 0; z-index: 1; height: 32px; padding: 0 10px; background: var(--x-surface); font-size: 12px; color: var(--x-muted); } .ax-agent-tool-calls-row { width: 100%; height: 34px; padding: 0 10px; border-radius: var(--x-r); text-align: left; font-size: 12.5px; } .ax-agent-tool-calls-row:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-agent-tool-calls-row[aria-current] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-tool-calls-row:focus-visible { outline-offset: -2px; } .ax-agent-tool-calls-row[data-live] { animation: ax-agent-tool-calls-rise .3s var(--x-ease); }
.ax-agent-tool-calls-row :is(time, [data-col]) { color: var(--x-muted); } .ax-agent-tool-calls-tool, .ax-agent-tool-calls-state { display: flex; align-items: center; gap: 7px; min-width: 0; } .ax-agent-tool-calls-tool svg { flex: none; color: var(--x-muted); }
.ax-agent-tool-calls-note { margin-top: 8px; font-size: 12px; } .ax-agent-tool-calls-params li { display: flex; justify-content: space-between; gap: 12px; min-height: 28px; align-items: center; } .ax-agent-tool-calls-error { display: flex; gap: 8px; color: var(--x-red); } .ax-agent-tool-calls-error svg { flex: none; margin-top: 3px; } .ax-agent-tool-calls code { font-size: 12px; }
@keyframes ax-agent-tool-calls-flow { from { stroke-dashoffset: .12; } to { stroke-dashoffset: -1; } }
@keyframes ax-agent-tool-calls-rise { from { opacity: 0; transform: translateY(8px); } }
@container ax-shell-main (max-width: 760px) { .ax-agent-tool-calls [data-col="run"] { display: none; } .ax-agent-tool-calls-cols, .ax-agent-tool-calls-row { grid-template-columns: 62px 110px minmax(0, 1fr) 118px 56px 52px; } }
@container ax-shell-main (max-width: 640px) { .ax-agent-tool-calls [data-col="tokens"] { display: none; } .ax-agent-tool-calls-cols, .ax-agent-tool-calls-row { grid-template-columns: 62px 100px minmax(0, 1fr) 116px 52px; } .ax-agent-tool-calls-plane li { width: 150px; } .ax-agent-tool-calls-word { display: none; } }
@container ax-shell-main (max-width: 480px) { .ax-agent-tool-calls [data-col] { display: none; } .ax-agent-tool-calls-cols, .ax-agent-tool-calls-row { grid-template-columns: 56px minmax(0, 1fr) minmax(0, 1fr) 46px; gap: 8px; } .ax-agent-tool-calls-plane ul { gap: 28px 12px; } .ax-agent-tool-calls-plane li { width: 134px; } .ax-agent-tool-calls-plane { gap: 32px; padding-inline: 10px; } .ax-agent-tool-calls-card { gap: 8px; padding: 8px; } [data-layout="compact"] .ax-agent-tool-calls-plane { gap: 14px; } [data-layout="compact"] .ax-agent-tool-calls-glyph { display: none; } .ax-agent-tool-calls-range { margin-left: 2px; } }
`;
