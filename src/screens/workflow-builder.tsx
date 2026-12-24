"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { DropdownMenu, type DropdownMenuItem } from "../components/dropdown-menu";
import { SegmentedControl } from "../components/segmented-control";
import { Select } from "../components/select";
import { TextArea } from "../components/text-area";
import { TextField } from "../components/text-field";
import { Tooltip } from "../components/tooltip";
import { clamp, Dot, formatDuration, Tag, toneColor } from "../lib/agent";
import { AxButton, copyText, cx, Icon, Live, moveIndex, Styles, useLatest, useWidth } from "../lib/core";
import { appNav, AppShell, EmptyState, PageHeader, ShellIcon, useNotify, type ShellIconName, type ShellUser } from "../lib/shell";

/*
 * Workflow Builder – nodes on a canvas joined by curves. The graph is one document with undo; every way to change it
 * (pointer, keyboard, settings panel) goes through `change`. A test run is planned up front by `planRun` and then only
 * played step by step.
 */

export type WorkflowBuilderPort = "out" | "yes" | "no";
export type WorkflowBuilderKind = "trigger" | "agent" | "tool" | "logic" | "action";
export type WorkflowBuilderNode = { id: string; /** One of the palette's types */ type: string; title: string; sub?: string; x: number; y: number; /** What the settings edit; a trigger without `source` is not configured, `status: "paused"` pauses it */ config?: Record<string, string> };
export type WorkflowBuilderEdge = { id: string; from: string; /** A `branch` node has yes and no, every other type out */ port: WorkflowBuilderPort; to: string };
export type WorkflowBuilderComment = { id: string; x: number; y: number; text: string; author?: string };
export type WorkflowBuilderItem = { type: string; label: string; kind: WorkflowBuilderKind; /** A ShellIconName or your own 16px node */ icon: ShellIconName | ReactNode; sub: string; description: string };
export type WorkflowBuilderGroup = { id: string; label: string; items: WorkflowBuilderItem[] };
export type WorkflowBuilderResult = { ms?: number; credits?: number; error?: string };
export type WorkflowBuilderDoc = { nodes: WorkflowBuilderNode[]; edges: WorkflowBuilderEdge[]; comments: WorkflowBuilderComment[] };
export type WorkflowBuilderScreenProps = {
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Organisation in the path and the sidebar's workspace */
  workspace?: string;
  /** Project in the path */
  project?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** A saved workflow is being opened: gray cards and neutral curves, Run off */
  loading?: boolean;
  /** A new workflow: an empty canvas with Add a trigger */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
  /** The nodes to start with; the canvas keeps its own copy from then on */
  nodes?: WorkflowBuilderNode[];
  /** The curves to start with */
  edges?: WorkflowBuilderEdge[];
  /** Branch in the path – Main shows as Production */
  branch?: string;
  /** Comments already on the canvas */
  comments?: WorkflowBuilderComment[];
  /** What each node returns in a test run, by node id – an error stops the run there */
  stepResults?: Record<string, WorkflowBuilderResult>;
  /** Labels, e.g. for a translation */
  labels?: { publish?: string };
  /** The palette's groups */
  palette?: WorkflowBuilderGroup[];
  /** After every change to nodes, connections or comments – save it here */
  onChange?: (doc: WorkflowBuilderDoc) => void;
  /** Publish in the path bar */
  onPublish?: (doc: WorkflowBuilderDoc, branch: string) => void;
};

/* ---------- Sample ---------- */

const PALETTE: WorkflowBuilderGroup[] = [
  { id: "triggers", label: "Triggers", items: [
    { type: "form", label: "Form submitted", kind: "trigger", icon: "file", sub: "When a form comes in", description: "Starts when someone sends a form" },
    { type: "schedule", label: "Schedule", kind: "trigger", icon: "clock", sub: "At a set time", description: "Starts every hour, day or week" },
    { type: "webhook", label: "Webhook", kind: "trigger", icon: "link", sub: "When a call arrives", description: "Starts when another app calls a link" },
  ] },
  { id: "ai", label: "AI", items: [
    { type: "agent", label: "Ask an agent", kind: "agent", icon: "agents", sub: "Works on a task", description: "An agent works on your instructions" },
    { type: "extract", label: "Extract data", kind: "agent", icon: "list", sub: "Text to fields", description: "Pulls fields out of a text" },
  ] },
  { id: "tools", label: "Tools", items: [
    { type: "search", label: "Search files", kind: "tool", icon: "search", sub: "In your workspace", description: "Finds passages in your files" },
    { type: "request", label: "HTTP request", kind: "tool", icon: "globe", sub: "Call an API", description: "Sends a request and reads the answer" },
  ] },
  { id: "logic", label: "Logic", items: [
    { type: "branch", label: "Branch", kind: "logic", icon: "swap", sub: "Yes or no", description: "Goes one way or the other" },
    { type: "wait", label: "Wait", kind: "logic", icon: "clock", sub: "Pause for a while", description: "Holds the run for some time" },
  ] },
  { id: "actions", label: "Actions", items: [
    { type: "email", label: "Send email", kind: "action", icon: "inbox", sub: "To one or more people", description: "Sends an email" },
    { type: "task", label: "Create task", kind: "action", icon: "tasks", sub: "On a board", description: "Adds a card to a board" },
    { type: "message", label: "Post message", kind: "action", icon: "chat", sub: "In a channel", description: "Writes to a team channel" },
  ] },
];
const NODES: WorkflowBuilderNode[] = [
  { id: "form", type: "form", title: "Signup form", sub: "acme.com/start", x: 140, y: 0, config: { source: "Website form", status: "active" } },
  { id: "extract", type: "extract", title: "Read the answers", sub: "Name, company, team size", x: 140, y: 110, config: { prompt: "Take the name, company, team size and goal from the form." } },
  { id: "research", type: "agent", title: "Research the company", sub: "Writes a short brief", x: 140, y: 220, config: { prompt: "Find out what the company does and who we already know there. Five lines at most.", model: "Balanced" } },
  { id: "size", type: "branch", title: "More than 50 people?", sub: "Team size", x: 140, y: 330, config: { when: "team size is greater than 50" } },
  { id: "task", type: "task", title: "Plan a kickoff call", sub: "Board: Customers", x: 0, y: 460, config: { to: "Customers", text: "Kickoff with {{company}}" } },
  { id: "welcome", type: "email", title: "Send the welcome email", sub: "To the new customer", x: 280, y: 460, config: { to: "{{email}}", text: "Welcome to Acme, {{name}}" } },
  { id: "team", type: "message", title: "Tell the sales team", sub: "#new-customers", x: 0, y: 570, config: { to: "#new-customers", text: "{{company}} just signed up. Brief attached." } },
  { id: "wait", type: "wait", title: "Wait two days", sub: "Then check in", x: 280, y: 570, config: { for: "2 days" } },
];
const EDGES: WorkflowBuilderEdge[] = [["form", "out", "extract"], ["extract", "out", "research"], ["research", "out", "size"], ["size", "yes", "task"], ["size", "no", "welcome"], ["task", "out", "team"], ["welcome", "out", "wait"]].map(([from, port, to]) => ({ id: `${from}-${to}`, from, port: port as WorkflowBuilderPort, to }));
const COMMENTS: WorkflowBuilderComment[] = [{ id: "c1", x: 390, y: 236, text: "Can we keep the brief under five lines? Sales reads it on the phone.", author: "Priya Shah" }];
const RESULTS: Record<string, WorkflowBuilderResult> = { form: { ms: 120 }, extract: { ms: 1420, credits: 2 }, research: { ms: 8600, credits: 14 }, size: { ms: 40 }, task: { ms: 640, credits: 1 }, welcome: { ms: 910, credits: 1 }, team: { ms: 380, credits: 1 }, wait: { ms: 60 } };

type Field = { key: string; label: string; kind?: "area" | "select"; options?: string[]; placeholder?: string };
const PROMPT: Field = { key: "prompt", label: "Instructions", kind: "area", placeholder: "What should happen in this step?" };
const FIELDS: Record<string, Field[]> = {
  form: [{ key: "source", label: "Form", kind: "select", options: ["Website form", "Demo request", "Partner form"], placeholder: "Choose a form" }],
  schedule: [{ key: "source", label: "Runs", kind: "select", options: ["Every hour", "Every morning", "Every Monday"], placeholder: "Choose a time" }],
  agent: [PROMPT, { key: "model", label: "Model", kind: "select", options: ["Fast", "Balanced", "Thorough"], placeholder: "Choose a model" }],
  extract: [PROMPT], search: [{ key: "query", label: "Search for", placeholder: "{{company}}" }],
  request: [{ key: "method", label: "Method", kind: "select", options: ["GET", "POST", "PUT", "DELETE"], placeholder: "GET" }, { key: "url", label: "Address", placeholder: "https://api.example.com" }],
  branch: [{ key: "when", label: "Yes, when", placeholder: "amount is greater than 100" }], wait: [{ key: "for", label: "Wait for", placeholder: "2 days" }],
};
const BY_KIND: Record<WorkflowBuilderKind, Field[]> = { trigger: [{ key: "source", label: "Source", placeholder: "Where it starts from" }], agent: [PROMPT], tool: [PROMPT], logic: [{ key: "when", label: "Condition" }], action: [{ key: "to", label: "To", placeholder: "Who or where" }, { key: "text", label: "Text", kind: "area" }] };
const TONE: Record<WorkflowBuilderKind, string> = { trigger: "green", agent: "purple", tool: "blue", logic: "amber", action: "orange" };
const KIND: Record<WorkflowBuilderKind, string> = { trigger: "Trigger", agent: "AI step", tool: "Tool", logic: "Logic", action: "Action" };
const PORT: Record<WorkflowBuilderPort, string> = { out: "Next", yes: "Yes", no: "No" };

/* ---------- The graph, without React ---------- */

const W = 220, H = 60;
const ports = (type: string): WorkflowBuilderPort[] => (type === "branch" ? ["yes", "no"] : ["out"]);
const portX = (port: WorkflowBuilderPort) => (port === "yes" ? W * 0.27 : port === "no" ? W * 0.73 : W / 2);
/** Leaves downwards and arrives from above, also when the target sits higher up */
const bend = (x1: number, y1: number, x2: number, y2: number) => { const dy = Math.max((y2 - y1) / 2, y2 < y1 + 24 ? 56 : 12); return `M${x1} ${y1}C${x1} ${y1 + dy} ${x2} ${y2 - dy} ${x2} ${y2}`; };
const num = (n: number) => (Number.isFinite(n) ? n : 0);

/** Drops doubled ids and connections that lead nowhere */
function clean(nodes: WorkflowBuilderNode[], edges: WorkflowBuilderEdge[], comments: WorkflowBuilderComment[]): WorkflowBuilderDoc {
  const byId = new Map<string, WorkflowBuilderNode>(), seen = new Set<string>(), kept: WorkflowBuilderEdge[] = [];
  for (const n of nodes) if (!byId.has(n.id)) byId.set(n.id, { ...n, x: num(n.x), y: num(n.y) });
  for (const e of edges) {
    const from = byId.get(e.from);
    if (!from || !byId.has(e.to) || e.from === e.to || seen.has(e.id)) continue;
    seen.add(e.id);
    kept.push(ports(from.type).includes(e.port) ? e : { ...e, port: ports(from.type)[0] });
  }
  return { nodes: [...byId.values()], edges: kept, comments: comments.filter((c, i) => comments.findIndex((o) => o.id === c.id) === i) };
}

/** Is there a way from one node to another along the arrows? */
function leads(edges: WorkflowBuilderEdge[], from: string, to: string) {
  const seen = new Set([from]), todo = [from];
  while (todo.length) { const at = todo.pop()!; if (at === to) return true; for (const e of edges) if (e.from === at && !seen.has(e.to)) { seen.add(e.to); todo.push(e.to); } }
  return false;
}

/** From the triggers down, upper rows first; nodes caught in a circle come last */
export function workflowBuilderOrder({ nodes, edges }: Pick<WorkflowBuilderDoc, "nodes" | "edges">) {
  const left = [...nodes].sort((a, b) => a.y - b.y || a.x - b.x), out: WorkflowBuilderNode[] = [], done = new Set<string>();
  while (left.length) {
    const i = Math.max(0, left.findIndex((n) => edges.every((e) => e.to !== n.id || done.has(e.from))));
    const [n] = left.splice(i, 1);
    done.add(n.id); out.push(n);
  }
  return out;
}

type Step = WorkflowBuilderResult & { id: string; title: string; lit: string[] };
/** The steps a test run takes from one trigger: a branch goes Yes when something hangs there, an error ends the run */
export function workflowBuilderPlan(doc: Pick<WorkflowBuilderDoc, "nodes" | "edges">, start: string, results: Record<string, WorkflowBuilderResult>): Step[] {
  const live = new Set([start]), steps: Step[] = [];
  for (const n of workflowBuilderOrder(doc)) {
    if (!live.has(n.id)) continue;
    const outs = doc.edges.filter((e) => e.from === n.id), way = outs.some((e) => e.port === "yes") ? "yes" : outs[0]?.port;
    const lit = outs.filter((e) => e.port === way), result = results[n.id] ?? {};
    steps.push({ ...result, id: n.id, title: n.title, lit: result.error ? [] : lit.map((e) => e.id) });
    if (result.error) break;
    lit.forEach((e) => live.add(e.to));
  }
  return steps;
}

/* ---------- Screen ---------- */

export function WorkflowBuilderScreen({ onNavigate, workspace = "Acme", project = "Customer onboarding", user, loading, empty, className, ...rest }: WorkflowBuilderScreenProps) {
  const notify = useNotify();
  return (
    <AppShell active="Workflows" nav={appNav} sideCards={false} defaultSidebarOpen={false} workspace={workspace} user={user} onNavigate={onNavigate} notify={notify} className={cx("ax-wfb-shell", className)}>
      <Styles id="workflow-builder" css={css} />
      {/* A workflow that arrives after loading, or another project, starts afresh */}
      <Builder key={`${project}|${!!loading}|${!!empty}`} {...rest} {...{ workspace, project, loading, empty, onNavigate, notify }} />
    </AppShell>
  );
}

type History = { doc: WorkflowBuilderDoc; past: WorkflowBuilderDoc[]; future: WorkflowBuilderDoc[]; tag?: string };
type Pick2 = { x: number; y: number; from?: string; port?: WorkflowBuilderPort };
type Wire = { from: string; port: WorkflowBuilderPort; x: number; y: number; to?: string };
type Run = { steps: Step[]; /** Index of the step that works now; steps.length when it is over */ at: number; stopped?: boolean };

function Builder({ nodes = NODES, edges = EDGES, comments = nodes === NODES ? COMMENTS : [], branch = "Main", stepResults = nodes === NODES ? RESULTS : {}, labels, palette = PALETTE, onChange, onPublish, workspace, project, loading, empty, onNavigate, notify }: WorkflowBuilderScreenProps & { project: string; notify: ReturnType<typeof useNotify> }) {
  const [hist, setHist] = useState<History>(() => ({ doc: empty ? { nodes: [], edges: [], comments: [] } : clean(nodes, edges, comments), past: [], future: [] }));
  const [saved, setSaved] = useState<Record<string, WorkflowBuilderDoc>>({ [branch]: hist.doc });
  const [current, setCurrent] = useState(branch);
  const [view, setView] = useState({ x: 40, y: 24, z: 1 });
  const [sel, setSel] = useState<{ node?: string; edge?: string }>({});
  const [settings, setSettings] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [tool, setTool] = useState<"select" | "comment">("select");
  const [picker, setPicker] = useState<Pick2 | null>(null);
  const [wire, setWire] = useState<Wire | null>(null);
  const [ghost, setGhost] = useState<{ item: WorkflowBuilderItem; x: number; y: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; text: string } | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [panel, setPanel] = useState(false);
  const [height, setHeight] = useState(210);
  const [space, setSpace] = useState(false);
  const [glide, setGlide] = useState(false);
  const [said, setSaid] = useState("");

  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLDivElement>(null);
  const narrow = useWidth(root, 1000) < 640;
  const focusOn = useRef<string | null>(null), edgeHome = useRef<string | null>(null), gesture = useRef(0), dragged = useRef(false), touched = useRef(false), engaged = useRef(false);
  const cancel = useRef<(() => void) | null>(null), points = useRef(new Map<number, { x: number; y: number }>());

  const { doc } = hist, order = workflowBuilderOrder(doc), byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const items = palette.flatMap((g) => g.items);
  const itemOf = (type: string): WorkflowBuilderItem => items.find((i) => i.type === type) ?? { type, label: type, kind: "action", icon: "target", sub: "", description: "" };
  const kindOf = (n: WorkflowBuilderNode) => itemOf(n.type).kind;
  const bare = (n: WorkflowBuilderNode) => kindOf(n) === "trigger" && !n.config?.source;
  const active = (sel.node && byId.has(sel.node) ? sel.node : order[0]?.id) ?? null;
  const selected = sel.node ? byId.get(sel.node) : undefined;
  const running = !!run && !run.stopped && run.at < run.steps.length;

  /* ----- Changes, with undo. Changes with the same tag (one drag, one field) undo together ----- */
  const change = (fn: (doc: WorkflowBuilderDoc) => WorkflowBuilderDoc, tag?: string) => {
    if (loading) return;
    if (running && !tag?.startsWith("move")) setRun((r) => r && { ...r, stopped: true });
    setHist((h) => { const doc = fn(h.doc); return doc === h.doc ? h : tag && tag === h.tag ? { ...h, doc } : { doc, past: [...h.past.slice(-59), h.doc], future: [], tag }; });
  };
  const undo = () => { if (hist.past.length) { setHist((h) => (h.past.length ? { doc: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.doc, ...h.future] } : h)); setSaid("Undone"); } };
  const redo = () => { if (hist.future.length) { setHist((h) => (h.future.length ? { doc: h.future[0], past: [...h.past, h.doc], future: h.future.slice(1) } : h)); setSaid("Redone"); } };
  const told = useRef(doc), report = useLatest(onChange);
  useEffect(() => { if (told.current !== doc) { told.current = doc; report.current?.(doc); } }, [doc, report]);

  const fresh = (prefix: string, taken: { id: string }[]) => { let i = taken.length + 1; while (taken.some((t) => t.id === `${prefix}${i}`)) i++; return `${prefix}${i}`; };
  const canJoin = (from: string, port: WorkflowBuilderPort, to: string) => { const n = byId.get(to); return !!n && kindOf(n) !== "trigger" && !doc.edges.some((e) => e.from === from && e.port === port && e.to === to) && !leads(doc.edges, to, from); };
  const join = (from: string, port: WorkflowBuilderPort, to: string) => { if (canJoin(from, port, to)) { change((d) => ({ ...d, edges: [...d.edges, { id: fresh("e", d.edges), from, port, to }] })); setSaid(`Connected ${byId.get(from)?.title} to ${byId.get(to)?.title}`); } };
  const unjoin = (id: string) => { const e = doc.edges.find((o) => o.id === id); change((d) => ({ ...d, edges: d.edges.filter((o) => o.id !== id) })); setSel({ node: e?.from }); setSaid("Connection removed"); return e; };
  const patch = (id: string, to: Partial<WorkflowBuilderNode>, tag: string) => change((d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, ...to } : n)) }), tag);
  const addNode = (item: WorkflowBuilderItem, at?: { x: number; y: number }, from?: { id: string; port: WorkflowBuilderPort }) => {
    if (loading) return;
    const under = !at ? byId.get(active && sel.node ? active : order[order.length - 1]?.id ?? "") : undefined;
    const port = under && ports(under.type).find((p) => !doc.edges.some((e) => e.from === under.id && e.port === p));
    const link = from ?? (under && port ? { id: under.id, port } : undefined);
    let { x, y } = at ?? (under ? { x: under.x + (port && port !== "out" ? portX(port) - W / 2 : 0), y: under.y + H + 50 } : { x: 0, y: 0 });
    x = Math.round(x); y = Math.round(y);
    while (doc.nodes.some((n) => Math.abs(n.x - x) < W + 10 && Math.abs(n.y - y) < H + 10)) x += W + 30;
    const id = fresh("n", doc.nodes);
    change((d) => ({ ...d, nodes: [...d.nodes, { id, type: item.type, title: item.label, sub: item.sub, x, y, config: {} }], edges: link && item.kind !== "trigger" ? [...d.edges, { id: fresh("e", d.edges), from: link.id, port: link.port, to: id }] : d.edges }));
    setSel({ node: id }); setSaid(`${item.label} added`); setSheet(false); show(x, y);
    return id;
  };
  const removeNode = (id: string) => {
    const i = order.findIndex((n) => n.id === id), next = order[i + 1] ?? order[i - 1];
    change((d) => ({ ...d, nodes: d.nodes.filter((n) => n.id !== id), edges: d.edges.filter((e) => e.from !== id && e.to !== id) }));
    setSel({ node: next?.id }); setSettings(false); setSaid(`${byId.get(id)?.title} removed`);
    focusOn.current = next ? `node:${next.id}` : null;
  };

  /* ----- View ----- */
  const size = () => ({ w: canvas.current?.clientWidth ?? 0, h: canvas.current?.clientHeight ?? 0 });
  const below = panel ? height + 60 : 60;
  const fit = (low = 0.3) => {
    const { w, h } = size();
    if (!w || !doc.nodes.length) return;
    const xs = doc.nodes.map((n) => n.x), ys = doc.nodes.map((n) => n.y), x0 = Math.min(...xs), y0 = Math.min(...ys), bw = Math.max(...xs) + W - x0, bh = Math.max(...ys) + H - y0;
    const z = clamp(Math.min((w - 32) / bw, (h - below - 32) / bh), low, 1);
    setView({ z, x: (w - bw * z) / 2 - x0 * z, y: Math.max(20, (h - below - bh * z) / 2) - y0 * z });
  };
  const zoomTo = (z: number, at?: { x: number; y: number }) => { touched.current = true; const { w, h } = size(), p = at ?? { x: w / 2, y: h / 2 }; setView((v) => { const to = clamp(z, 0.25, 2), k = to / v.z; return { z: to, x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k }; }); };
  /** Brings a node into sight without zooming */
  const show = (nx: number, ny: number) => {
    const { w, h } = size();
    if (!w) return;
    const right = w - (settings && !narrow ? 300 : 0), bottom = h - below;
    setView((v) => {
      const x = v.x + nx * v.z, y = v.y + ny * v.z, dx = x < 12 ? 12 - x : Math.min(0, right - 12 - (x + W * v.z)), dy = y < 12 ? 12 - y : Math.min(0, bottom - 12 - (y + H * v.z));
      return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
    });
    setGlide(true);
  };
  useEffect(() => { if (!glide) return; const t = setTimeout(() => setGlide(false), 450); return () => clearTimeout(t); }, [glide, view]);
  const first = useLatest(() => { if (!touched.current) fit(narrow ? 0.62 : 0.9); });
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    first.current();
    if (typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(() => first.current());
    o.observe(el);
    return () => o.disconnect();
  }, [first]);
  const world = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return { x: (e.clientX - r.left - view.x) / view.z, y: (e.clientY - r.top - view.y) / view.z }; };

  const onWheel = useLatest((e: WheelEvent) => {
    const r = canvas.current!.getBoundingClientRect(), page = document.scrollingElement;
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTo(view.z * Math.exp(-clamp(e.deltaY, -60, 60) * 0.008), { x: e.clientX - r.left, y: e.clientY - r.top }); return; }
    if (!engaged.current && page && page.scrollHeight > page.clientHeight + 1) return;
    e.preventDefault(); touched.current = true;
    setView((v) => ({ ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey ? 0 : e.deltaY) }));
  });
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => onWheel.current(e), out = (e: Event) => { if (!el.contains(e.target as Element)) engaged.current = false; };
    el.addEventListener("wheel", wheel, { passive: false });
    document.addEventListener("pointerdown", out);
    return () => { el.removeEventListener("wheel", wheel); document.removeEventListener("pointerdown", out); cancel.current?.(); };
  }, [onWheel]);

  /* ----- Pointer: one gesture at a time ----- */
  const track = (e: PointerEvent, move: (dx: number, dy: number, e: globalThis.PointerEvent) => void, end?: (e: globalThis.PointerEvent | null, moved: boolean) => void) => {
    cancel.current?.();
    const { pointerId, clientX, clientY } = e;
    let moved = false;
    dragged.current = false;
    const onMove = (ev: globalThis.PointerEvent) => { if (ev.pointerId !== pointerId) return; const dx = ev.clientX - clientX, dy = ev.clientY - clientY; if (!moved && Math.hypot(dx, dy) < 4) return; moved = dragged.current = true; move(dx, dy, ev); };
    const stop = (ev: globalThis.PointerEvent | null) => { if (ev && ev.pointerId !== pointerId) return; window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", stop); window.removeEventListener("pointercancel", lost); cancel.current = null; end?.(ev, moved); };
    const lost = (ev: globalThis.PointerEvent) => { if (ev.pointerId === pointerId) stop(null); };
    window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", stop); window.addEventListener("pointercancel", lost);
    cancel.current = () => stop(null);
  };
  const pan = (e: PointerEvent, tap?: () => void) => { const from = view; track(e, (dx, dy) => { touched.current = true; setView((v) => ({ ...v, x: from.x + dx, y: from.y + dy })); }, (ev, moved) => { if (ev && !moved) tap?.(); }); };
  /** Two fingers: pinch and pan. Space or the middle button: pan over anything */
  const captureDown = (e: PointerEvent<HTMLDivElement>) => {
    engaged.current = true;
    if (e.pointerType === "touch") {
      points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.current.size === 2) {
        e.stopPropagation(); cancel.current?.(); touched.current = dragged.current = true;
        const r = canvas.current!.getBoundingClientRect(), from = view;
        const read = () => { const [a, b] = [...points.current.values()]; return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }; }, was = read();
        const move = (ev: globalThis.PointerEvent) => { if (!points.current.has(ev.pointerId)) return; points.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); const now = read(), z = clamp((from.z * now.d) / was.d, 0.25, 2); setView({ z, x: now.x - ((was.x - from.x) * z) / from.z, y: now.y - ((was.y - from.y) * z) / from.z }); };
        const stop = () => { points.current.clear(); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", stop); window.removeEventListener("pointercancel", stop); cancel.current = null; };
        window.addEventListener("pointermove", move); window.addEventListener("pointerup", stop); window.addEventListener("pointercancel", stop);
        cancel.current = stop;
        return;
      }
    }
    if (space || e.button === 1) { e.preventDefault(); e.stopPropagation(); pan(e); dragged.current = true; }
  };
  const canvasDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button || (e.target as Element).closest("[data-solid]")) return;
    const at = world(e);
    pan(e, () => { if (tool === "comment" && !loading) { setDraft({ ...at, text: "" }); setNote(null); setTool("select"); } else { setSel({}); setSettings(false); setNote(null); if (!draft?.text.trim()) setDraft(null); } });
  };
  const nodeDown = (e: PointerEvent, n: WorkflowBuilderNode) => { if (e.button || loading) return; const tag = `move${++gesture.current}`, z = view.z; track(e, (dx, dy) => { setSel({ node: n.id }); patch(n.id, { x: Math.round(n.x + dx / z), y: Math.round(n.y + dy / z) }, tag); }); };
  const pinDown = (e: PointerEvent, c: WorkflowBuilderComment) => { if (e.button) return; const tag = `move${++gesture.current}`, z = view.z; track(e, (dx, dy) => change((d) => ({ ...d, comments: d.comments.map((o) => (o.id === c.id ? { ...o, x: c.x + dx / z, y: c.y + dy / z } : o)) }), tag)); };
  const portDown = (e: PointerEvent, n: WorkflowBuilderNode, port: WorkflowBuilderPort) => {
    if (e.button || loading) return;
    e.stopPropagation();
    let last: Wire | null = null;
    track(e, (_dx, _dy, ev) => {
      const at = world(ev), to = doc.nodes.filter((o) => at.x > o.x - 16 && at.x < o.x + W + 16 && at.y > o.y - 30 && at.y < o.y + H && canJoin(n.id, port, o.id)).sort((a, b) => Math.hypot(a.x + W / 2 - at.x, a.y - at.y) - Math.hypot(b.x + W / 2 - at.x, b.y - at.y))[0];
      last = { from: n.id, port, ...at, to: to?.id };
      setWire(last);
    }, (ev, moved) => {
      setWire(null);
      if (!ev) return;
      if (!moved) openPicker(n, port);
      else if (last?.to) join(n.id, port, last.to);
      else if (last && !doc.nodes.some((o) => last!.x > o.x && last!.x < o.x + W && last!.y > o.y && last!.y < o.y + H)) setPicker({ x: last.x, y: last.y, from: n.id, port });
    });
  };
  const itemDown = (e: PointerEvent, item: WorkflowBuilderItem) => {
    if (e.button || loading) return;
    const place = (ev: globalThis.PointerEvent) => { const r = root.current!.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    track(e, (_dx, _dy, ev) => setGhost({ item, ...place(ev) }), (ev, moved) => {
      setGhost(null);
      if (!ev || !moved) return;
      const r = canvas.current!.getBoundingClientRect(), at = world(ev);
      if (ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom) addNode(item, { x: at.x - W / 2, y: at.y - H / 2 });
    });
  };
  const openPicker = (n: WorkflowBuilderNode, port?: WorkflowBuilderPort) => { const p = port ?? ports(n.type).find((o) => !doc.edges.some((e) => e.from === n.id && e.port === o)) ?? ports(n.type)[0]; setSel({ node: n.id }); setPicker({ x: n.x + portX(p), y: n.y + H + 14, from: n.id, port: p }); };

  /* ----- Focus: set focusOn, and the element with that data-key gets it after the next render ----- */
  useEffect(() => {
    if (!focusOn.current) return;
    const el = [...(root.current?.querySelectorAll<HTMLElement>("[data-key]") ?? [])].find((o) => o.dataset.key === focusOn.current);
    if (el) { focusOn.current = null; el.focus({ preventScroll: true }); }
  });
  const goNode = (n?: WorkflowBuilderNode) => { if (!n) return; focusOn.current = `node:${n.id}`; setSel({ node: n.id }); show(n.x, n.y); };
  const openSettings = (id: string, enter: boolean) => { setSel({ node: id }); setSettings(true); setSheet(false); if (enter || narrow) focusOn.current = "settings"; };
  const closeSettings = () => { setSettings(false); if (sel.node) focusOn.current = `node:${sel.node}`; };

  const nodeKeys = (e: KeyboardEvent, n: WorkflowBuilderNode) => {
    if (e.metaKey || e.ctrlKey) return;
    const arrow = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.key], i = order.findIndex((o) => o.id === n.id);
    const take = () => { e.preventDefault(); e.stopPropagation(); };
    if (arrow && e.altKey) { take(); const by = e.shiftKey ? 50 : 10; patch(n.id, { x: n.x + arrow[0] * by, y: n.y + arrow[1] * by }, `move-key-${n.id}`); return; }
    if (e.altKey) return;
    if (e.key === "ArrowDown") { take(); goNode(byId.get(doc.edges.filter((o) => o.from === n.id).sort((a, b) => portX(a.port) - portX(b.port))[0]?.to ?? "")); }
    else if (e.key === "ArrowUp") { take(); goNode(byId.get(doc.edges.find((o) => o.to === n.id)?.from ?? "")); }
    else if (arrow) { take(); const near = doc.nodes.filter((o) => o.id !== n.id && Math.abs(o.y - n.y) < H && (o.x - n.x) * arrow[0] > 0).sort((a, b) => Math.abs(a.x - n.x) - Math.abs(b.x - n.x))[0]; goNode(near ?? order[i + arrow[0]]); }
    else if (e.key === "Home" || e.key === "End") { take(); goNode(order[e.key === "Home" ? 0 : order.length - 1]); }
    else if (e.key === "Delete" || e.key === "Backspace") { take(); if (!loading) removeNode(n.id); }
    else if (e.key.toLowerCase() === "a" && !loading) { take(); openPicker(n); }
    else if (e.key.toLowerCase() === "e") { take(); const own = doc.edges.find((o) => o.from === n.id) ?? doc.edges.find((o) => o.to === n.id); if (own) { edgeHome.current = n.id; setSel({ edge: own.id }); focusOn.current = `edge:${own.id}`; } else setSaid("No connections"); }
  };
  const edgeKeys = (e: KeyboardEvent, edge: WorkflowBuilderEdge) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const home = edgeHome.current && byId.has(edgeHome.current) ? edgeHome.current : edge.from, own = doc.edges.filter((o) => o.from === home || o.to === home), i = own.findIndex((o) => o.id === edge.id);
    const take = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { take(); const next = own[moveIndex(e.key, i, own.length, true) ?? i]; if (next) { setSel({ edge: next.id }); focusOn.current = `edge:${next.id}`; } }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") { take(); goNode(byId.get(e.key === "ArrowUp" ? edge.from : edge.to)); }
    else if (e.key === "Delete" || e.key === "Backspace") { take(); unjoin(edge.id); focusOn.current = `node:${home}`; }
    else if (e.key === "Escape") { take(); goNode(byId.get(home)); }
  };

  /* ----- Shortcuts for the whole screen ----- */
  const keys = useLatest((e: globalThis.KeyboardEvent) => {
    const el = root.current, target = e.target as HTMLElement | null, shell = el?.closest(".ax-shell");
    if (!el || e.defaultPrevented || (!(target && el.contains(target)) && !(target === document.body && shell && document.querySelectorAll(".ax-shell").length === 1))) return;
    const typing = !!target?.closest("input, textarea, select, [contenteditable=true]"), onCanvas = target === document.body || !!canvas.current?.contains(target);
    const take = () => e.preventDefault();
    if (e.key === "Escape") {
      if (cancel.current) { take(); cancel.current(); }
      else if (draft) { take(); setDraft(null); }
      else if (note) { take(); focusOn.current = `pin:${note}`; setNote(null); }
      else if (settings) { take(); closeSettings(); }
      else if (sheet) { take(); setSheet(false); focusOn.current = "add"; }
      else if (panel) { take(); setPanel(false); focusOn.current = "runs"; }
      else if (tool === "comment") { take(); setTool("select"); }
      else if (sel.node || sel.edge) { take(); setSel({}); }
      return;
    }
    if (typing) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { take(); if (e.shiftKey) redo(); else undo(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === " " && onCanvas) { take(); setSpace(true); return; }
    if ((e.key === "Delete" || e.key === "Backspace") && onCanvas && sel.edge) { take(); unjoin(sel.edge); return; }
    if (e.shiftKey && e.code === "Digit1") { take(); touched.current = true; fit(); return; }
    const act = ({ v: () => setTool("select"), c: () => setTool("comment"), "+": () => zoomTo(view.z * 1.2), "=": () => zoomTo(view.z * 1.2), "-": () => zoomTo(view.z / 1.2) } as Record<string, () => void>)[e.key.toLowerCase()];
    if (act) { take(); act(); }
  });
  useEffect(() => {
    const down = (e: globalThis.KeyboardEvent) => keys.current(e), up = (e: globalThis.KeyboardEvent) => { if (e.key === " ") setSpace((s) => { if (s) e.preventDefault(); return false; }); }, blur = () => setSpace(false);
    document.addEventListener("keydown", down); document.addEventListener("keyup", up); window.addEventListener("blur", blur);
    return () => { document.removeEventListener("keydown", down); document.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, [keys]);

  /* ----- Test run ----- */
  const startRun = () => {
    if (loading) return;
    const triggers = order.filter((n) => kindOf(n) === "trigger"), start = triggers.find((n) => !bare(n));
    if (!start) {
      if (triggers[0]) { notify("Set up the trigger first", { kind: "error", description: `${triggers[0].title} has no source yet.` }); openSettings(triggers[0].id, true); show(triggers[0].x, triggers[0].y); }
      else notify("Add a trigger first", { description: "A workflow starts from one." });
      return;
    }
    setPanel(true); setSettings(false); setNote(null); setSaid("Test run started");
    setRun({ steps: workflowBuilderPlan(doc, start.id, stepResults), at: 0 });
  };
  const step = running ? run.steps[run.at] : undefined;
  const follow = useLatest(() => { const n = step && byId.get(step.id); if (n) show(n.x, n.y); });
  const tick = useLatest(() => {
    if (!run || !step) return;
    const last = run.at === run.steps.length - 1, took = step.ms === undefined ? "" : ` in ${formatDuration(step.ms)}`;
    setSaid(step.error ? `${step.title} failed: ${step.error}. The run stopped.` : `${step.title} done${took}.${last ? " The run is finished." : ""}`);
    setRun({ ...run, at: run.at + 1 });
  });
  const at = running ? run.at : -1;
  useEffect(() => {
    if (at < 0) return;
    follow.current();
    const t = setTimeout(() => tick.current(), clamp(step?.ms ?? 700, 700, 1500));
    return () => clearTimeout(t);
    // One timer per step: the run's index says which
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, run?.steps]);

  const stateOf = (id: string): { word: string; tone: "run" | "done" | "fail" | "wait" } | null => {
    const i = run?.steps.findIndex((s) => s.id === id) ?? -1;
    if (!run || i < 0) return null;
    const s = run.steps[i];
    return i < run.at ? (s.error ? { word: "Failed", tone: "fail" } : { word: s.ms === undefined ? "Done" : formatDuration(s.ms), tone: "done" }) : i === run.at && !run.stopped ? { word: "Running", tone: "run" } : null;
  };
  const describe = (n: WorkflowBuilderNode) => { const s = stateOf(n.id); return s ? (s.tone === "done" ? (s.word === "Done" ? "done" : `done in ${s.word}`) : s.tone === "fail" ? `failed: ${run!.steps.find((o) => o.id === n.id)?.error}` : "running") : bare(n) ? "not configured" : n.config?.status === "paused" ? "paused" : "set up"; };

  /* ----- Branches and publishing ----- */
  const toBranch = (name: string, copy?: boolean) => { const next = copy ? doc : saved[name]; setSaved((s) => ({ ...s, [current]: doc, [name]: next })); setCurrent(name); setHist({ doc: next, past: [], future: [] }); setRun(null); setSel({}); setSettings(false); setSaid(`On branch ${name}`); };
  const names = Object.keys(saved);
  const publish = () => {
    const open = order.find(bare);
    if (!doc.nodes.length) return notify("Nothing to publish yet", { description: "Add a trigger first." });
    if (open) { notify("Set up the trigger first", { kind: "error", description: `${open.title} has no source yet.` }); return openSettings(open.id, true); }
    if (onPublish) onPublish(doc, current); else notify(`${project} is published`, { kind: "success", description: `Branch ${current}, ${doc.nodes.length} ${doc.nodes.length === 1 ? "step" : "steps"}` });
  };
  const pickList = (group: (g: WorkflowBuilderItem) => boolean, pick: (i: WorkflowBuilderItem) => void): DropdownMenuItem[] => palette.flatMap((g, gi) => g.items.filter(group).map((i, k) => ({ label: i.label, divider: k === 0 && gi > 0 && palette.slice(0, gi).some((o) => o.items.some(group)), icon: <KindIcon item={i} bare />, onSelect: () => pick(i) })));

  const line = (e: WorkflowBuilderEdge) => { const a = byId.get(e.from)!, b = byId.get(e.to)!; return bend(a.x + portX(e.port), a.y + H, b.x + W / 2, b.y - 2); };
  const wireFrom = wire && byId.get(wire.from), wireTo = wire?.to ? byId.get(wire.to) : undefined;
  const max = Math.max(160, Math.round((canvas.current?.clientHeight ?? 600) * 0.7));
  const resize = (h: number) => setHeight(clamp(Math.round(h), 120, max));
  const lit = new Set(run?.steps.slice(0, run.at).flatMap((s) => s.lit)), arriving = new Set(running && run.at > 0 ? doc.edges.filter((e) => e.to === step?.id && lit.has(e.id)).map((e) => e.id) : []);

  return (
    <>
      <PageHeader className="ax-wfb-path" title={<span className="ax-sr">{project}</span>} actions={<AxButton tone="primary" disabled={loading} onClick={publish}>{labels?.publish ?? "Publish"}</AxButton>}>
        <nav aria-label="Path">
          <AxButton className="ax-wfb-org" onClick={() => onNavigate?.("Home")}><bdi className="ax-cut">{workspace}</bdi></AxButton><span className="ax-wfb-org ax-muted" aria-hidden="true">/</span>
          <DropdownMenu title="Workflow" trigger={({ triggerProps }) => <AxButton {...triggerProps} title={project}><bdi className="ax-cut">{project}</bdi><Icon name="chevron" size={12} /></AxButton>}
            items={[{ label: project, checked: true }, { label: "Copy as JSON", icon: <Icon name="copy" size={16} />, divider: true, disabled: loading, onSelect: () => void copyText(JSON.stringify(doc, null, 2)).then((ok) => notify(ok ? "Workflow copied" : "Copy did not work", { kind: ok ? "success" : "error" })) }, { label: "Clear the canvas", icon: <Icon name="trash" size={16} />, danger: true, disabled: loading || !doc.nodes.length, onSelect: () => { change(() => ({ nodes: [], edges: [], comments: [] })); setSel({}); setSettings(false); setRun(null); notify("Canvas cleared", { action: { label: "Undo", onClick: () => setHist((h) => (h.past.length ? { doc: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [] } : h)) } }); } }]} />
          <span className="ax-muted" aria-hidden="true">/</span>
          <DropdownMenu title="Branch" trigger={({ triggerProps }) => <AxButton {...triggerProps} aria-label={`Branch ${current === "Main" ? "Production" : current}`}><Dot tone={current === "Main" ? "green" : "amber"} /><span className="ax-cut">{current === "Main" ? "Production" : current}</span><Icon name="chevron" size={12} /></AxButton>}
            items={[...names.map((n) => ({ label: n, description: n === "Main" ? "Production" : undefined, checked: n === current, onSelect: () => { if (n !== current) toBranch(n); } })), { label: "New branch", icon: <Icon name="plus" size={16} />, divider: true, disabled: loading, onSelect: () => { let i = 1; while (names.includes(`Draft ${i}`)) i++; toBranch(`Draft ${i}`, true); } }]} />
        </nav>
      </PageHeader>

      <div ref={root} className="ax ax-wfb" data-narrow={narrow || undefined}>
        {(!narrow || sheet) && <Sheet on={narrow} label="Add a node" className="ax-wfb-palette" onClose={() => { setSheet(false); focusOn.current = "add"; }}><Palette groups={palette} off={loading} onDown={itemDown} onPick={(i) => { if (dragged.current) { dragged.current = false; return; } const id = addNode(i); if (narrow && id) focusOn.current = `node:${id}`; }} /></Sheet>}

        <div ref={canvas} className="ax-wfb-canvas" data-tool={space ? "pan" : tool} data-glide={glide || undefined} onPointerDownCapture={captureDown} onPointerUpCapture={(e) => points.current.delete(e.pointerId)} onPointerCancelCapture={(e) => points.current.delete(e.pointerId)} onPointerDown={canvasDown}
          style={{ backgroundSize: `${22 * view.z}px ${22 * view.z}px`, backgroundPosition: `${view.x}px ${view.y}px` }}>
          <div className="ax-wfb-world" role="group" aria-label={`${project}, ${doc.nodes.length} nodes`} aria-busy={loading || undefined} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
            <svg className="ax-wfb-lines" role="group" aria-label="Connections">
              {doc.edges.map((e) => { const d = line(e), from = byId.get(e.from)!, name = `Connection from ${from.title} to ${byId.get(e.to)!.title}`; return loading ? <path key={e.id} d={d} /> : (
                <g key={e.id} role="button" tabIndex={-1} aria-label={name} aria-pressed={sel.edge === e.id} data-key={`edge:${e.id}`} data-solid="" data-on={sel.edge === e.id || undefined} data-lit={lit.has(e.id) || undefined} style={{ "--tone": toneColor(TONE[kindOf(from)]) } as CSSProperties}
                  onPointerDown={(ev) => { ev.stopPropagation(); dragged.current = false; }} onClick={() => { edgeHome.current = e.from; setSel({ edge: e.id }); setSettings(false); }} onKeyDown={(ev) => edgeKeys(ev, e)}>
                  <path className="ax-wfb-hit" d={d} /><path d={d} />{arriving.has(e.id) && <path className="ax-wfb-flow" d={d} pathLength={1} />}
                </g>
              ); })}
              {wire && wireFrom && <path className="ax-wfb-wire" d={bend(wireFrom.x + portX(wire.port), wireFrom.y + H, wireTo ? wireTo.x + W / 2 : wire.x, wireTo ? wireTo.y : wire.y)} />}
            </svg>
            {doc.edges.filter((e) => e.port !== "out").map((e) => { const a = byId.get(e.from)!; return <span key={e.id} className="ax-wfb-word" aria-hidden="true" style={{ left: a.x + portX(e.port) + (e.port === "yes" ? -34 : 10), top: a.y + H + 8 }}>{PORT[e.port]}</span>; })}
            {(loading ? doc.nodes : order).map((n) => { const item = itemOf(n.type), state = stateOf(n.id), joinable = !!wire && canJoin(wire.from, wire.port, n.id); return loading ? <div key={n.id} className="ax-wfb-node ax-wfb-gray" style={{ left: n.x, top: n.y }}><i /><span><i /><i /></span></div> : (
              <div key={n.id} className="ax-wfb-node" data-solid="" data-on={sel.node === n.id || undefined} data-state={state?.tone} style={{ left: n.x, top: n.y, "--tone": toneColor(TONE[item.kind]) } as CSSProperties}>
                {state?.tone === "run" && <svg className="ax-wfb-trace" aria-hidden="true"><rect x="1" y="1" width={W - 2} height={H - 2} rx="11" pathLength={1} /></svg>}
                <button type="button" data-key={`node:${n.id}`} tabIndex={n.id === active ? 0 : -1} aria-pressed={sel.node === n.id} aria-label={`${n.title}, ${item.label}, ${describe(n)}`} title={n.title}
                  onPointerDown={(e) => nodeDown(e, n)} onKeyDown={(e) => nodeKeys(e, n)} onClick={(e) => { if (dragged.current && e.detail) { dragged.current = false; return; } openSettings(n.id, e.detail === 0); }}>
                  <KindIcon item={item} /><span><b className="ax-cut" dir="auto">{n.title}</b><small className="ax-cut" dir="auto">{n.sub || item.label}</small></span>
                  {state ? <Tag tone={state.tone === "fail" ? "red" : state.tone === "done" ? "green" : "blue"} className="ax-num">{state.tone !== "run" && <Icon name={state.tone === "fail" ? "close" : "check"} size={11} />}{state.word}</Tag> : item.kind === "trigger" && <Tag tone={bare(n) ? "amber" : n.config?.status === "paused" ? "gray" : "green"}>{bare(n) ? "Not configured" : n.config?.status === "paused" ? "Paused" : "Active"}</Tag>}
                </button>
                {item.kind !== "trigger" && <i className="ax-wfb-in" data-can={joinable || undefined} data-snap={wire?.to === n.id || undefined} />}
                {ports(n.type).map((p) => <button key={p} type="button" tabIndex={-1} aria-hidden="true" className="ax-wfb-out" style={{ left: portX(p) }} title="Drag to connect, click to add" onPointerDown={(e) => portDown(e, n, p)} />)}
              </div>
            ); })}
            {!loading && doc.comments.map((c) => (
              <div key={c.id} className="ax-wfb-pin" data-solid="" style={{ left: c.x, top: c.y, transform: `scale(${1 / view.z})`, zIndex: note === c.id ? 5 : undefined }}>
                <button type="button" className="ax-wfb-dot" data-key={`pin:${c.id}`} aria-expanded={note === c.id} aria-label={`Comment by ${c.author ?? "you"}: ${c.text}`} onPointerDown={(e) => pinDown(e, c)} onClick={(e) => { if (dragged.current && e.detail) { dragged.current = false; return; } setNote(note === c.id ? null : c.id); }}
                  onKeyDown={(e) => { const by = e.shiftKey ? 50 : 10, to = ({ ArrowUp: [0, -by], ArrowDown: [0, by], ArrowLeft: [-by, 0], ArrowRight: [by, 0] } as Record<string, number[]>)[e.key]; if (to && !e.altKey) { e.preventDefault(); change((d) => ({ ...d, comments: d.comments.map((o) => (o.id === c.id ? { ...o, x: o.x + to[0], y: o.y + to[1] } : o)) }), `move-pin-${c.id}`); } }}><Icon name="user" size={13} /></button>
                {note === c.id && <div className="ax-wfb-note" role="group" aria-label="Comment"><header><button type="button" aria-expanded onClick={() => { setNote(null); focusOn.current = `pin:${c.id}`; }}><b className="ax-cut">{c.author ?? "You"}</b></button><AxButton square aria-label="Close comment" onClick={() => { setNote(null); focusOn.current = `pin:${c.id}`; }}><Icon name="close" size={13} /></AxButton></header><p dir="auto">{c.text}</p><footer>{(["Delete", "Resolve"] as const).map((w) => <AxButton key={w} tone={w === "Resolve" ? "secondary" : "ghost"} onClick={() => { change((d) => ({ ...d, comments: d.comments.filter((o) => o.id !== c.id) })); setNote(null); setSaid(`Comment ${w.toLowerCase()}d`); if (active) focusOn.current = `node:${active}`; }}>{w}</AxButton>)}</footer></div>}
              </div>
            ))}
            {draft && <div className="ax-wfb-pin" data-solid="" style={{ left: draft.x, top: draft.y, transform: `scale(${1 / view.z})`, zIndex: 5 }}><span className="ax-wfb-dot"><Icon name="user" size={13} /></span>
              <form className="ax-wfb-note" onSubmit={(e) => { e.preventDefault(); const text = draft.text.trim(); if (!text) return; const id = fresh("c", doc.comments); change((d) => ({ ...d, comments: [...d.comments, { id, x: draft.x, y: draft.y, text }] })); setDraft(null); focusOn.current = `pin:${id}`; setSaid("Comment posted"); }}>
                <TextArea autoFocus aria-label="Comment" placeholder="Write a comment" minRows={2} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
                <footer><AxButton onClick={() => setDraft(null)}>Cancel</AxButton><AxButton type="submit" tone="primary" disabled={!draft.text.trim()}>Post</AxButton></footer></form></div>}
            <div className="ax-wfb-picker" data-solid="" style={{ left: picker?.x ?? 0, top: picker?.y ?? 0 }}><DropdownMenu title="Add a step" width={200} open={!!picker} onOpenChange={(o) => { if (!o) { setPicker(null); if (picker?.from) focusOn.current = `node:${picker.from}`; } }} trigger={({ triggerProps }) => <button type="button" {...triggerProps} tabIndex={-1} aria-hidden="true" />}
              items={pickList((i) => i.kind !== "trigger", (i) => { if (!picker) return; const id = addNode(i, { x: picker.x - W / 2, y: picker.y + 20 }, picker.from && picker.port ? { id: picker.from, port: picker.port } : undefined); setPicker(null); if (id) focusOn.current = `node:${id}`; })} /></div>
          </div>

          {!loading && !doc.nodes.length && <div className="ax-wfb-empty" data-solid=""><EmptyState title="Add a trigger" text="It decides when the workflow starts. The steps follow below it." icon={<Icon name="bolt" />} action={<DropdownMenu trigger={({ triggerProps }) => <AxButton {...triggerProps} tone="primary"><Icon name="plus" size={14} />Add trigger</AxButton>} items={pickList((i) => i.kind === "trigger", (i) => { const { w } = size(); const id = addNode(i, { x: w ? (w / 2 - view.x) / view.z - W / 2 : 0, y: (60 - view.y) / view.z }); if (id) focusOn.current = `node:${id}`; })} />} /></div>}

          <div className="ax-wfb-bar" data-solid="" role="toolbar" aria-label="Canvas" style={{ bottom: panel ? height + 12 : 12 }}>
            {narrow && <AxButton data-key="add" aria-haspopup="dialog" aria-expanded={sheet} aria-label="Add node" onClick={() => { setSheet(true); setSettings(false); focusOn.current = "sheet"; }}><Icon name="plus" size={16} /></AxButton>}
            <span className="ax-wfb-wide">{([["select", "Select", "V", "M6 4l5 15 2.4-6.1L19.5 10.5z"], ["comment", "Comment", "C", "M5 5h14v11h-8l-4 3.5V16H5z"]] as const).map(([id, label, key, icon]) => <Tooltip key={id} content={label} shortcut={key}><AxButton square aria-label={label} aria-pressed={tool === id} onClick={() => setTool(id)}><Glyph d={icon} /></AxButton></Tooltip>)}<hr /></span>
            <span className="ax-wfb-wide"><Tooltip content="Undo" shortcut="⌘Z"><AxButton square aria-label="Undo" aria-disabled={!hist.past.length} onClick={undo}><Icon name="refresh" size={15} style={{ transform: "scaleX(-1)" }} /></AxButton></Tooltip><hr />
              <Tooltip content="Zoom out" shortcut="-"><AxButton square aria-label="Zoom out" onClick={() => zoomTo(view.z / 1.2)}><span aria-hidden="true">−</span></AxButton></Tooltip><span className="ax-num ax-wfb-zoom">{Math.round(view.z * 100)}%</span><Tooltip content="Zoom in" shortcut="+"><AxButton square aria-label="Zoom in" onClick={() => zoomTo(view.z * 1.2)}><Icon name="plus" size={14} /></AxButton></Tooltip></span>
            <Tooltip content="Fit to view" shortcut="⇧1"><AxButton square aria-label="Fit to view" onClick={() => { touched.current = true; setGlide(true); fit(); }}><Glyph d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></AxButton></Tooltip><hr />
            <Tooltip content={panel ? "Hide the run panel" : "Show the run panel"}><AxButton square data-key="runs" aria-label="Run panel" aria-expanded={panel} onClick={() => setPanel(!panel)}><ShellIcon name="activity" /></AxButton></Tooltip>
            {running ? <AxButton tone="secondary" onClick={() => { setRun({ ...run, stopped: true }); setSaid("Run stopped"); }}><Icon name="stop" size={13} />Stop</AxButton> : <AxButton tone="primary" disabled={loading} onClick={startRun}><Icon name="bolt" size={13} />Run</AxButton>}
          </div>

          {panel && <RunPanel run={run} running={running} height={height} max={max} onResize={resize} onClose={() => { setPanel(false); focusOn.current = "runs"; }} onOpen={(id) => { const n = byId.get(id); if (n) { openSettings(id, true); show(n.x, n.y); } }} has={(id) => byId.has(id)} total={doc.nodes.length}
            onGrab={(e) => { const from = height; track(e, (_dx, dy) => resize(from - dy)); }} />}
          {settings && selected && <Sheet on={narrow} label={`Settings for ${selected.title}`} className="ax-wfb-settings" onClose={closeSettings}><Settings key={selected.id} node={selected} item={itemOf(selected.type)} doc={doc} error={run?.steps.slice(0, run.at).find((s) => s.id === selected.id)?.error} canJoin={canJoin} onPatch={patch} onJoin={join} onUnjoin={(id) => { unjoin(id); focusOn.current = "settings"; }} onClose={closeSettings} onDelete={() => removeNode(selected.id)} /></Sheet>}
        </div>

        {ghost && <div className="ax-wfb-node ax-wfb-ghost" aria-hidden="true" style={{ left: ghost.x, top: ghost.y, transform: `scale(${view.z}) translate(-50%, -50%)`, "--tone": toneColor(TONE[ghost.item.kind]) } as CSSProperties}><div><KindIcon item={ghost.item} /><span><b className="ax-cut">{ghost.item.label}</b><small className="ax-cut">{ghost.item.sub}</small></span></div></div>}
        <Live>{said}</Live>
      </div>
    </>
  );
}

const Glyph = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const KindIcon = ({ item, bare }: { item: WorkflowBuilderItem; bare?: boolean }) => <i className="ax-wfb-icon" data-bare={bare || undefined} aria-hidden="true" style={{ "--tone": toneColor(TONE[item.kind]) } as CSSProperties}>{typeof item.icon === "string" ? <ShellIcon name={item.icon as ShellIconName} size={16} /> : item.icon}</i>;

/** A side panel; on phones a sheet from the bottom that keeps the focus */
function Sheet({ on, label, className, onClose, children }: { on: boolean; label: string; className: string; onClose: () => void; children: ReactNode }) {
  const keys = (e: KeyboardEvent<HTMLElement>) => {
    if (!on || e.key !== "Tab") return;
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button, input, textarea, a[href]")].filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length), to = e.shiftKey ? all[all.length - 1] : all[0];
    if (to && document.activeElement === (e.shiftKey ? all[0] : all[all.length - 1])) { e.preventDefault(); to.focus(); }
  };
  return <>{on && <div className="ax-wfb-shade" data-solid="" onClick={onClose} />}<section data-solid="" className={className} data-sheet={on || undefined} role={on ? "dialog" : "region"} aria-modal={on || undefined} aria-label={label} onKeyDown={keys}>{children}</section></>;
}

function Palette({ groups, off, onPick, onDown }: { groups: WorkflowBuilderGroup[]; off?: boolean; onPick: (item: WorkflowBuilderItem) => void; onDown: (e: PointerEvent, item: WorkflowBuilderItem) => void }) {
  const [at, setAt] = useState(0);
  let i = -1;
  return (
    <div onKeyDown={(e) => { const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button")], to = moveIndex(e.key, at, all.length); if (to !== null && !e.altKey && !e.metaKey) { e.preventDefault(); setAt(to); all[to]?.focus(); } }}>
      {groups.map((g) => <div key={g.id} role="group" aria-label={g.label}><h2>{g.label}</h2>{g.items.map((item) => { const n = ++i; return <button key={item.type} type="button" data-key={n === at ? "sheet" : undefined} tabIndex={n === at ? 0 : -1} aria-disabled={off || undefined} title={item.description} onFocus={() => setAt(n)} onPointerDown={(e) => onDown(e, item)} onClick={() => onPick(item)}><KindIcon item={item} /><span><b className="ax-cut">{item.label}</b><small className="ax-cut">{item.sub}</small></span></button>; })}</div>)}
    </div>
  );
}

function Settings({ node, item, doc, error, canJoin, onPatch, onJoin, onUnjoin, onClose, onDelete }: { node: WorkflowBuilderNode; item: WorkflowBuilderItem; doc: WorkflowBuilderDoc; error?: string; canJoin: (from: string, port: WorkflowBuilderPort, to: string) => boolean; onPatch: (id: string, to: Partial<WorkflowBuilderNode>, tag: string) => void; onJoin: (from: string, port: WorkflowBuilderPort, to: string) => void; onUnjoin: (id: string) => void; onClose: () => void; onDelete: () => void }) {
  const config = node.config ?? {}, known = FIELDS[item.type] ?? BY_KIND[item.kind];
  const fields: Field[] = [...known, ...Object.keys(config).filter((k) => k !== "status" && !known.some((f) => f.key === k)).map((key) => ({ key, label: key[0].toUpperCase() + key.slice(1) }))];
  const set = (key: string, value: string) => onPatch(node.id, { config: { ...config, [key]: value } }, `field-${node.id}-${key}`);
  const title = (id: string) => doc.nodes.find((n) => n.id === id)?.title ?? id;
  return (
    <>
      <header><KindIcon item={item} /><span><b>{item.label}</b><small>{KIND[item.kind]}</small></span><AxButton square aria-label="Close settings" onClick={onClose}><Icon name="close" size={14} /></AxButton></header>
      <div className="ax-wfb-fields">
        {error && <p className="ax-wfb-error" role="note"><Icon name="alert" size={14} />{error}</p>}
        <TextField data-key="settings" label="Name" value={node.title} onChange={(e) => onPatch(node.id, { title: e.target.value }, `field-${node.id}-title`)} onBlur={() => { if (!node.title.trim()) onPatch(node.id, { title: item.label }, `field-${node.id}-title`); }} />
        {fields.map((f) => { const value = config[f.key] ?? ""; return f.kind === "select" ? <Select key={f.key} label={f.label} placeholder={f.placeholder} value={value || null} onChange={(v) => set(f.key, v)} options={[...new Set([...(f.options ?? []), ...(value ? [value] : [])])].map((v) => ({ value: v, label: v }))} />
          : f.kind === "area" ? <TextArea key={f.key} label={f.label} placeholder={f.placeholder} minRows={3} value={value} onChange={(e) => set(f.key, e.target.value)} /> : <TextField key={f.key} label={f.label} placeholder={f.placeholder} value={value} onChange={(e) => set(f.key, e.target.value)} />; })}
        {item.kind === "trigger" && config.source && <div className="ax-wfb-row"><span>Status</span><SegmentedControl size="sm" aria-label="Status" value={config.status === "paused" ? "paused" : "active"} onChange={(v) => set("status", v)} options={[{ value: "active", label: "Active" }, { value: "paused", label: "Paused" }]} /></div>}
        <h3>Connections</h3>
        {ports(node.type).map((p) => { const outs = doc.edges.filter((e) => e.from === node.id && e.port === p), can = doc.nodes.filter((n) => canJoin(node.id, p, n.id)); return (
          <Fragment key={p}>
            {outs.map((e) => <div key={e.id} className="ax-wfb-row"><small>{PORT[p]}</small><span className="ax-cut" title={title(e.to)}>{title(e.to)}</span><AxButton square aria-label={`Remove connection to ${title(e.to)}`} onClick={() => onUnjoin(e.id)}><Icon name="close" size={13} /></AxButton></div>)}
            <div className="ax-wfb-row">{!outs.length && <small>{PORT[p]}</small>}<DropdownMenu aria-label={`Connect ${PORT[p]} to`} empty="No step left to connect to" trigger={({ triggerProps }) => <AxButton {...triggerProps} aria-label={`${PORT[p]}: connect to…`}><Icon name="plus" size={13} />Connect to…</AxButton>} items={can.map((n) => ({ label: n.title, onSelect: () => onJoin(node.id, p, n.id) }))} /></div>
          </Fragment>
        ); })}
      </div>
      <footer><AxButton className="ax-wfb-delete" onClick={onDelete}><Icon name="trash" size={14} />Delete node</AxButton></footer>
    </>
  );
}

function RunPanel({ run, running, height, max, total, has, onResize, onGrab, onClose, onOpen }: { run: Run | null; running: boolean; height: number; max: number; total: number; has: (id: string) => boolean; onResize: (height: number) => void; onGrab: (e: PointerEvent) => void; onClose: () => void; onOpen: (id: string) => void }) {
  const [tab, setTab] = useState<"steps" | "result">("steps");
  const list = useRef<HTMLOListElement>(null);
  const past = run?.steps.slice(0, run.at) ?? [], shown = run?.steps.slice(0, run.at + (running ? 1 : 0)) ?? [], failed = past.find((s) => s.error);
  const ms = past.reduce((n, s) => n + (s.ms ?? 0), 0), credits = past.reduce((n, s) => n + (s.credits ?? 0), 0), cost = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "credit" : "credits"}`;
  const count = shown.length;
  useEffect(() => { const el = list.current; if (el) el.parentElement!.scrollTop = el.scrollHeight; }, [count]);
  return (
    <section className="ax-wfb-run" data-solid="" aria-label="Test run" style={{ height }}>
      <div className="ax-wfb-edge" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label="Height of the run panel" aria-valuemin={120} aria-valuemax={max} aria-valuenow={height} onPointerDown={onGrab}
        onKeyDown={(e) => { const by = e.shiftKey ? 64 : 16, to = ({ ArrowUp: height + by, ArrowDown: height - by, Home: 120, End: max } as Record<string, number>)[e.key]; if (to !== undefined) { e.preventDefault(); onResize(to); } }} />
      <header>
        <SegmentedControl size="sm" variant="underline" aria-label="Run" value={tab} onChange={setTab} options={[{ value: "steps", label: "Steps" }, { value: "result", label: "Result" }]} />
        <span className="ax-shell-space" />
        {run && <small className="ax-num"><Dot tone={running ? "blue" : failed ? "red" : run.stopped ? "gray" : "green"} pulse={running} />{running ? "Running" : failed ? "Failed" : run.stopped ? "Stopped" : "Done"}<span className="ax-wfb-wide">{past.length} of {run.steps.length} steps</span><span>{formatDuration(ms)}</span><span className="ax-wfb-wide">{cost(credits)}</span></small>}
        <AxButton square aria-label="Close run panel" onClick={onClose}><Icon name="close" size={14} /></AxButton>
      </header>
      <div className="ax-wfb-out-list">
        {tab === "steps" ? (shown.length ? <ol ref={list}>{shown.map((s, i) => { const now = i === run!.at; return (
          <li key={s.id}><button type="button" disabled={!has(s.id)} onClick={() => onOpen(s.id)}>{now ? <Dot tone="blue" pulse /> : <Icon name={s.error ? "close" : "check"} size={14} style={{ color: `var(--x-${s.error ? "red" : "green"})` }} />}<span className="ax-cut" title={s.error ?? s.title}>{s.title}{s.error && <em>{s.error}</em>}</span><span className="ax-num">{now ? "Running" : s.error ? "Failed" : s.ms === undefined ? "Done" : formatDuration(s.ms)}</span><span className="ax-num ax-wfb-wide">{now || !s.credits ? "" : cost(s.credits)}</span></button></li>
        ); })}</ol> : <EmptyState bare title="No steps yet" text="Run the workflow, and every step shows up here with its time." />)
          : running || !run || !past.length ? <EmptyState bare title={running ? "Still running" : "No result yet"} text={running ? "The result is here when the last step is done." : "A test run ends with a result."} />
          : <div className="ax-wfb-result"><b>{failed ? `${failed.title} failed` : run.stopped ? "The run was stopped" : "The workflow ran to the end"}</b><p>{failed ? failed.error : `${past.length} of ${total} nodes took part, in ${formatDuration(ms)} and for ${cost(credits)}.`}</p><p className="ax-muted">{past.map((s) => s.title).join(" → ")}</p>{failed && has(failed.id) && <AxButton tone="secondary" onClick={() => onOpen(failed.id)}>Open its settings</AxButton>}</div>}
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-wfb-path h1 { position: absolute; } .ax-wfb-path nav { display: flex; align-items: center; min-width: 0; } .ax-wfb-path nav > span:not([aria-hidden]) { min-width: 0; } .ax-wfb-path nav .ax-btn { min-width: 0; max-width: 100%; padding: 0 8px; } .ax-wfb-path nav svg { flex: none; }
.ax-wfb { position: relative; display: flex; flex: 1; min-height: 0; border-top: 1px solid var(--x-border); } .ax-wfb button { text-align: left; } .ax-wfb small { font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-wfb b { font-weight: 500; }
.ax-wfb-icon { display: grid; place-items: center; width: 30px; height: 30px; flex: none; border-radius: 8px; color: var(--tone); background: color-mix(in srgb, var(--tone) 13%, transparent); } .ax-wfb-icon[data-bare] { width: 16px; height: 16px; background: none; }
.ax-wfb-palette { width: 204px; flex: none; padding: 4px 8px 12px; overflow-y: auto; border-right: 1px solid var(--x-border); } .ax-wfb-palette h2 { padding: 12px 6px 4px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-wfb-palette button { display: flex; align-items: center; gap: 9px; width: 100%; padding: 5px 6px; border-radius: 8px; cursor: grab; touch-action: pan-y; user-select: none; } .ax-wfb-palette button:hover { background: var(--x-subtle); } .ax-wfb-palette button > span, .ax-wfb-settings header > span { display: grid; min-width: 0; flex: 1; line-height: 18px; } .ax-wfb-palette button[aria-disabled] { cursor: default; }
.ax-wfb-canvas { position: relative; flex: 1; min-width: 0; overflow: hidden; overflow: clip; touch-action: none; cursor: grab; user-select: none; background-color: color-mix(in srgb, var(--x-subtle) 55%, var(--x-surface)); background-image: radial-gradient(circle, var(--x-border2) 1px, transparent 1.2px); } .ax-wfb-canvas:active { cursor: grabbing; } .ax-wfb-canvas[data-tool="comment"] { cursor: crosshair; } .ax-wfb-canvas[data-tool="pan"] * { cursor: grab !important; }
.ax-wfb-world { position: absolute; left: 0; top: 0; transform-origin: 0 0; } .ax-wfb-canvas[data-glide] { transition: background-position .4s var(--x-ease), background-size .4s var(--x-ease); } [data-glide] > .ax-wfb-world { transition: transform .4s var(--x-ease); }
.ax-wfb-lines { position: absolute; width: 1px; height: 1px; overflow: visible; } .ax-wfb-lines path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; } .ax-wfb-lines g { cursor: pointer; outline: none; } .ax-wfb-lines .ax-wfb-hit { stroke: transparent; stroke-width: 16; pointer-events: stroke; } .ax-wfb-lines g:hover path:not(.ax-wfb-hit) { stroke: var(--x-muted); }
.ax-wfb-lines g[data-lit] path:not(.ax-wfb-hit) { stroke: var(--tone); } .ax-wfb-lines g[data-on] path:not(.ax-wfb-hit) { stroke: var(--x-blue); stroke-width: 2.25; } .ax-wfb-lines g:focus-visible .ax-wfb-hit { stroke: color-mix(in srgb, var(--x-blue) 25%, transparent); stroke-width: 9; } .ax-wfb-lines .ax-wfb-wire { stroke: var(--x-blue); stroke-width: 2; stroke-dasharray: 5 5; }
.ax-wfb-lines g .ax-wfb-flow { stroke-width: 4 !important; stroke-linecap: round; stroke-dasharray: .25 1.5; animation: ax-wfb-flow .7s ease-in-out both; opacity: .55; } @keyframes ax-wfb-flow { from { stroke-dashoffset: .25; } to { stroke-dashoffset: -1.05; } }
.ax-wfb-word { position: absolute; font-size: 11px; line-height: 14px; color: var(--x-muted); }
.ax-wfb-node { position: absolute; width: ${W}px; height: ${H}px; border-radius: 12px; background: var(--x-surface); box-shadow: var(--x-shadow); } .ax-wfb-node[data-on] { box-shadow: 0 0 0 1.5px var(--x-blue), var(--x-shadow); z-index: 1; } .ax-wfb-node[data-state="fail"] { box-shadow: 0 0 0 1.5px var(--x-red); }
.ax-wfb-node > button:first-of-type, .ax-wfb-ghost > div { display: flex; align-items: center; gap: 10px; width: 100%; height: 100%; padding: 0 12px; border-radius: 12px; touch-action: none; } .ax-wfb-node > button:first-of-type:focus-visible { outline: 2px solid var(--x-focus); outline-offset: 2px; } .ax-wfb-node > button > span:not(.ax-tag), .ax-wfb-ghost span { display: grid; flex: 1; min-width: 0; line-height: 18px; } .ax-wfb-node .ax-tag { position: absolute; right: 10px; top: -10px; background: linear-gradient(color-mix(in srgb, var(--tone) 14%, transparent), color-mix(in srgb, var(--tone) 14%, transparent)), var(--x-surface); }
.ax-wfb-in, .ax-wfb-out { position: absolute; width: 9px; height: 9px; margin-left: -4.5px; border-radius: 50%; background: var(--x-surface); box-shadow: 0 0 0 1.5px var(--x-border2); } .ax-wfb-in { left: 50%; top: -4.5px; transition: box-shadow .15s; pointer-events: none; } .ax-wfb-in[data-can] { box-shadow: 0 0 0 1.5px var(--x-blue), 0 0 0 5px color-mix(in srgb, var(--x-blue) 20%, transparent); } .ax-wfb-in[data-snap] { background: var(--x-blue); } .ax-wfb-node[data-state="run"] .ax-wfb-in { background: var(--tone); box-shadow: 0 0 0 5px color-mix(in srgb, var(--tone) 24%, transparent); }
.ax-wfb-out { bottom: -4.5px; cursor: crosshair; touch-action: none; } .ax-wfb-out::after { content: ""; position: absolute; inset: -10px; } .ax-wfb-out:hover { background: var(--x-blue); box-shadow: 0 0 0 1.5px var(--x-blue), 0 0 0 5px color-mix(in srgb, var(--x-blue) 20%, transparent); }
.ax-wfb-trace { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; } .ax-wfb-trace rect { fill: none; stroke: var(--tone); stroke-width: 2.5; stroke-dasharray: 1 1; animation: ax-wfb-trace .7s ease-out both; } @keyframes ax-wfb-trace { from { stroke-dashoffset: 1; } }
.ax-wfb-gray { display: flex; align-items: center; gap: 10px; padding: 0 12px; } .ax-wfb-gray i { border-radius: 8px; background: var(--x-subtle); } .ax-wfb-gray > i { width: 30px; height: 30px; } .ax-wfb-gray span { display: grid; gap: 8px; flex: 1; } .ax-wfb-gray span i { width: 75%; height: 9px; } .ax-wfb-gray span i + i { width: 50%; height: 8px; }
.ax-wfb-ghost { z-index: 40; transform-origin: 0 0; box-shadow: var(--x-pop); pointer-events: none; }
.ax-wfb-pin { position: absolute; width: 0; height: 0; transform-origin: 0 0; } .ax-wfb-dot { position: absolute; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 13px 13px 13px 3px; color: var(--x-on-primary); background: var(--x-primary); box-shadow: 0 0 0 2px var(--x-surface); } .ax-wfb-dot:focus-visible { outline: 2px solid var(--x-focus); outline-offset: 3px; }
.ax-wfb-note { position: absolute; left: 34px; top: 0; width: 232px; padding: 8px 10px 10px; border-radius: 12px; background: var(--x-overlay); box-shadow: var(--x-pop); cursor: default; user-select: text; } .ax-wfb-note header, .ax-wfb-note footer { display: flex; align-items: center; } .ax-wfb-note header > button:first-child { flex: 1; min-width: 0; } .ax-wfb-note footer { justify-content: flex-end; gap: 6px; margin-top: 8px; } .ax-wfb-note p { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 160px; overflow-y: auto; }
.ax-wfb-picker { position: absolute; width: 0; height: 0; } .ax-wfb-picker button[aria-hidden] { width: 1px; height: 1px; opacity: 0; } .ax-wfb-empty { position: absolute; left: 50%; top: 42%; width: min(300px, 90%); transform: translate(-50%, -50%); cursor: default; }
.ax-wfb-bar { position: absolute; left: 50%; z-index: 6; display: flex; align-items: center; gap: 2px; padding: 4px; border-radius: 12px; background: var(--x-overlay); box-shadow: var(--x-pop); transform: translateX(-50%); transition: bottom .3s var(--x-ease); cursor: default; white-space: nowrap; } .ax-wfb-bar > span { display: flex; align-items: center; gap: 2px; } .ax-wfb-bar hr { width: 1px; height: 18px; margin: 0 4px; border: 0; background: var(--x-border); } .ax-wfb-bar [aria-pressed="true"] { background: var(--x-subtle); color: var(--x-ink) !important; } .ax-wfb-bar [aria-disabled="true"] { opacity: .4; } .ax-wfb-zoom { width: 38px; justify-content: center; text-align: center; font-size: 12px; color: var(--x-muted); }
.ax-wfb-settings { position: absolute; right: 10px; top: 10px; bottom: 10px; z-index: 8; display: flex; flex-direction: column; width: 288px; height: fit-content; max-height: calc(100% - 20px); border-radius: 12px; background: var(--x-overlay); box-shadow: var(--x-pop); cursor: default; user-select: text; animation: ax-wfb-side .25s var(--x-ease); } @keyframes ax-wfb-side { from { opacity: 0; transform: translateX(14px); } }
.ax-wfb-settings > header { display: flex; align-items: center; gap: 10px; padding: 10px 10px 10px 12px; border-bottom: 1px solid var(--x-border); } .ax-wfb-settings > footer { padding: 6px; border-top: 1px solid var(--x-border); } .ax-wfb-delete { color: var(--x-danger) !important; } .ax-wfb-fields { display: grid; gap: 12px; padding: 12px; overflow-y: auto; } .ax-wfb-fields > * { min-width: 0; } .ax-wfb-fields h3 { margin: 4px 0 -6px; font-size: 13px; font-weight: 500; }
.ax-wfb-row { display: flex; align-items: center; gap: 8px; min-height: 28px; margin-bottom: -6px; } .ax-wfb-row > .ax-cut, .ax-wfb-row > span:first-child:not(:only-child) { flex: 1; } .ax-wfb-row > small { width: 32px; flex: none; } .ax-wfb-error { display: flex; gap: 8px; padding: 8px 10px; border-radius: 8px; color: var(--x-danger); background: color-mix(in srgb, var(--x-red) 9%, transparent); overflow-wrap: anywhere; } .ax-wfb-error svg { flex: none; margin-top: 3px; }
.ax-wfb-run { position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; display: flex; flex-direction: column; max-height: 80%; background: var(--x-surface); border-top: 1px solid var(--x-border); cursor: default; user-select: text; animation: ax-wfb-up .3s var(--x-ease); } @keyframes ax-wfb-up { from { transform: translateY(100%); } }
.ax-wfb-edge { position: absolute; left: 0; right: 0; top: -5px; z-index: 1; height: 10px; cursor: row-resize; touch-action: none; } .ax-wfb-edge:focus-visible { outline: none; box-shadow: inset 0 -5px 0 -3px var(--x-focus), inset 0 5px 0 -3px var(--x-focus); }
.ax-wfb-run > header { display: flex; align-items: center; gap: 10px; flex: none; padding: 6px 10px 4px 14px; } .ax-wfb-run header > :first-child { flex: none; } .ax-wfb-run header small { display: flex; align-items: center; gap: 7px; white-space: nowrap; } .ax-wfb-run header small span:not(.ax-dot) { padding-left: 7px; } .ax-wfb-out-list { flex: 1; min-height: 0; overflow-y: auto; padding: 0 8px 8px; }
.ax-wfb-run li { animation: ax-wfb-in .25s var(--x-ease); } @keyframes ax-wfb-in { from { opacity: 0; transform: translateY(4px); } } .ax-wfb-run li button { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 30px; padding: 0 8px; border-radius: 7px; } .ax-wfb-run li button:hover { background: var(--x-subtle); } .ax-wfb-run li button > .ax-cut { flex: 1; } .ax-wfb-run li button > :first-child { flex: none; } .ax-wfb-run li .ax-dot { margin: 0 3.5px; } .ax-wfb-run li .ax-num { font-size: 12px; text-align: right; color: var(--x-muted); } .ax-wfb-run li .ax-num + .ax-num { width: 72px; } .ax-wfb-run em { margin-left: 8px; font-style: normal; font-size: 12px; color: var(--x-danger); } .ax-wfb-result { display: grid; justify-items: start; gap: 6px; padding: 8px; }
.ax-wfb-shade { position: absolute; inset: 0; z-index: 29; background: rgba(0,0,0,.3); cursor: default; }
.ax-wfb[data-narrow] [data-sheet] { position: absolute; inset: auto 0 0; z-index: 30; width: auto; max-height: 78%; border: 0; border-radius: 16px 16px 0 0; background: var(--x-overlay); box-shadow: var(--x-pop); animation: ax-wfb-up .3s var(--x-ease); } .ax-wfb[data-narrow] .ax-wfb-wide { display: none; } .ax-wfb[data-narrow] .ax-wfb-bar .ax-btn { height: 36px; min-width: 36px; } .ax-wfb[data-narrow] .ax-wfb-palette button { min-height: 44px; } .ax-wfb[data-narrow] :is(input, textarea) { font-size: 16px; }
@container ax-shell-main (max-width: 640px) { .ax-wfb-path .ax-wfb-org, .ax-wfb-path nav svg { display: none; } .ax-wfb-path nav > span:last-child { flex: none; } .ax-wfb-path nav .ax-btn { padding: 0 6px; } }
@media (prefers-reduced-motion: reduce) { .ax-wfb *, .ax-wfb-canvas[data-glide], [data-glide] > .ax-wfb-world { animation: none !important; transition: none !important; } .ax-wfb-lines g .ax-wfb-flow { display: none; } }
`;
