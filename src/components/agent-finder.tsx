"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AgentStyles, Dot, PixelMark, clamp, formatCompact, formatMoney } from "../lib/agent";
import { AxButton, Icon, Styles, copyText, cx, useWidth } from "../lib/core";
import { CodeBlock } from "./code-block";
import { ContextMenu, type ContextMenuItem } from "./context-menu";
import { Dialog } from "./dialog";
import { SegmentedControl } from "./segmented-control";

export type FinderStatus = "running" | "waiting" | "failed" | "done" | "idle";
export type FinderFile = {
  id: string;
  name: string;
  /** The name's extension when left out */
  type?: string;
  logo?: ReactNode;
  /** The tool that was called, e.g. "github.search_code" */
  tool?: string;
  detail?: string;
  size?: string;
  duration?: string;
  updated?: string;
  failed?: boolean;
  /** What the tool was sent, shown in Quick Look as it is */
  request?: string;
  /** What came back */
  response?: string;
};
export type FinderAgent = {
  id: string;
  name: string;
  status?: FinderStatus;
  model?: string;
  logo?: ReactNode;
  task?: string;
  tokens?: number;
  cost?: number;
  updated?: string;
  /** 0-1, the bar under a running agent's folder; without it the bar shimmers */
  progress?: number;
  /** Its subagents */
  children?: FinderAgent[];
  /** Its tool calls */
  files?: FinderFile[];
};
export type FinderAction = "open" | "info" | "quick-look" | "pause" | "start" | "restart" | "duplicate" | "copy-id" | "retry" | "copy-request" | "copy-response" | "remove";
export type FinderPositions = Record<string, { x: number; y: number }>;
export type AgentFinderProps = {
  /** The top folder's contents */
  agents: FinderAgent[];
  /** The top folder's name */
  title?: string;
  /** A line under it, e.g. when the run started */
  subtitle?: string;
  defaultView?: "icons" | "list";
  /** An agent's folder was opened */
  onOpen?: (agent: FinderAgent) => void;
  /** A document was opened */
  onOpenFile?: (file: FinderFile, agent: FinderAgent) => void;
  /** An agent, or a document and the agent it belongs to; null when nothing is selected */
  onSelect?: (agent: FinderAgent | null, file?: FinderFile) => void;
  /** Something was picked in the right-click menu */
  onAction?: (action: FinderAction, agent: FinderAgent, file?: FinderFile) => void;
  /** Icons moved in a folder: where every icon in it now sits, in px */
  onArrange?: (positions: FinderPositions, folder: string | null) => void;
  className?: string;
};

type Item = { key: string; agent: FinderAgent; file?: FinderFile };
const LABEL: Record<FinderStatus, string> = { running: "Running", waiting: "Waiting", failed: "Failed", done: "Done", idle: "Idle" };
const TONE: Record<FinderStatus, string> = { running: "blue", waiting: "orange", failed: "red", done: "green", idle: "gray" };
const TYPE: Record<string, string> = { log: "Log file", json: "JSON file", md: "Markdown", pdf: "PDF document", txt: "Text", csv: "Table", png: "Image", diff: "Diff" };
const CW = 98, CH = 112;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const contents = (a: FinderAgent): Item[] => [...(a.children ?? []).map((c) => ({ key: `a:${c.id}`, agent: c })), ...(a.files ?? []).map((f) => ({ key: `f:${a.id}/${f.id}`, agent: a, file: f }))];
const ext = (f: FinderFile) => (f.type ?? (f.name.includes(".") ? f.name.split(".").pop()! : "file")).toLowerCase();
const kind = (i: Item) => (i.file ? TYPE[ext(i.file)] ?? `${ext(i.file).toUpperCase()} file` : "Agent");
const holds = (a: FinderAgent) => [a.children?.length && plural(a.children.length, "subagent"), a.files?.length && plural(a.files.length, "document")].filter(Boolean).join(", ") || "empty";
const say = ({ agent: a, file: f }: Item) => (f ? [f.name, kind({ key: "", agent: a, file: f }), f.failed && "failed"].filter(Boolean).join(", ") : `${a.name}, ${LABEL[a.status ?? "idle"]}, ${holds(a)}`);

export function AgentFinder({ agents, title = "Agents", subtitle, defaultView = "icons", onOpen, onOpenFile, onSelect, onAction, onArrange, className }: AgentFinderProps) {
  const root = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const width = useWidth(root, 720), pane = useWidth(area, 700);
  const [view, setView] = useState<"icons" | "list">(defaultView);
  const [trail, setTrail] = useState<{ list: string[][]; at: number }>({ list: [[]], at: 0 });
  const [picked, setPicked] = useState<string | null>(null);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [moved, setMoved] = useState<Record<string, FinderPositions>>({});
  const [look, setLook] = useState<{ item: Item; info: boolean } | null>(null);
  const [asked, setAsked] = useState(false);
  const drag = useRef<{ key: string; x: number; y: number; dx: number; dy: number; on: boolean; at: FinderPositions } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  // The folder that is open; a path through agents that are gone ends at the last one that is still there
  const folders = useMemo(() => {
    const out: FinderAgent[] = [];
    let level: FinderAgent[] | undefined = agents;
    for (const id of trail.list[trail.at]) { const next: FinderAgent | undefined = level?.find((a) => a.id === id); if (!next) break; out.push(next); level = next.children; }
    return out;
  }, [agents, trail]);
  const here = folders[folders.length - 1], where = here?.id ?? null, path = folders.map((f) => f.id);
  const items: Item[] = here ? contents(here) : agents.map((a) => ({ key: `a:${a.id}`, agent: a }));
  const rows: { item: Item; level: number }[] = [];
  const list = (from: Item[], level: number) => from.forEach((i) => { rows.push({ item: i, level }); if (!i.file && shown.has(i.key) && level < 20) list(contents(i.agent), level + 1); });
  list(items, 1);
  const all = view === "list" ? rows.map((r) => r.item) : items;
  const selected = all.find((i) => i.key === picked);
  const stop = selected?.key ?? all[0]?.key;

  // Icons stay where they were put; only the width pulls them in
  const cols = Math.max(1, Math.floor((pane - 8) / CW)), gap = Math.max(CW, Math.floor((pane - 8) / cols));
  const spot = (i: Item, n: number, at = moved[where ?? ""]) => { const p = at?.[i.key] ?? { x: (n % cols) * gap + (gap - CW) / 2, y: Math.floor(n / cols) * CH }; return { x: clamp(p.x, 0, Math.max(0, pane - CW)), y: Math.max(0, p.y) }; };
  const spots = items.map((i, n) => spot(i, n));
  const place = (): FinderPositions => Object.fromEntries(items.map((i, n) => [i.key, spots[n]]));
  const floor = Math.max(CH * 2, ...spots.map((s) => s.y + CH));

  const select = (i: Item | null) => { if ((i?.key ?? null) === picked) return; setPicked(i?.key ?? null); onSelect?.(i?.agent ?? null, i?.file); };
  const focus = (key?: string) => requestAnimationFrame(() => area.current?.querySelector<HTMLElement>(key ? `[data-key="${CSS.escape(key)}"]` : "[data-key]")?.focus());
  const go = (to: string[], key?: string) => { setTrail((t) => ({ list: [...t.list.slice(0, t.at + 1), to], at: t.at + 1 })); setPicked(key ?? null); focus(key); };
  const step = (by: number) => { const at = clamp(trail.at + by, 0, trail.list.length - 1); if (at !== trail.at) { setTrail((t) => ({ ...t, at })); setPicked(null); focus(); } };
  const up = () => { if (here) go(path.slice(0, -1), `a:${here.id}`); };
  const way = (item: Item): string[] => { const find = (l: FinderAgent[], p: string[]): string[] | null => { for (const a of l) { if (a === item.agent) return [...p, a.id]; const r = find(a.children ?? [], [...p, a.id]); if (r) return r; } return null; }; return find(agents, []) ?? path; };
  const open = (i: Item) => { if (i.file) { setLook({ item: i, info: false }); onOpenFile?.(i.file, i.agent); } else { go(way(i)); onOpen?.(i.agent); } };
  const inspect = (i: Item, info: boolean) => setLook({ item: i, info: info || !i.file });
  const arrange = (at: FinderPositions, done: boolean) => { setMoved((m) => ({ ...m, [where ?? ""]: at })); if (done) onArrange?.(at, where); };

  /** Whoever sits under an icon that was put down makes room */
  const settle = (at: FinderPositions, key: string) => {
    const next = { ...at }, near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < CW * 0.6 && Math.abs(a.y - b.y) < CH * 0.6;
    items.forEach((i) => {
      if (i.key === key || !near(next[i.key], next[key])) return;
      for (let n = 0; n < 400; n++) {
        const free = { x: (n % cols) * gap + (gap - CW) / 2, y: Math.floor(n / cols) * CH };
        if (!Object.entries(next).some(([k, p]) => k !== i.key && near(p, free))) { next[i.key] = free; break; }
      }
    });
    return next;
  };
  const down = (e: PointerEvent, i: Item, n: number) => {
    if (e.button !== 0 || e.pointerType === "touch") return;
    drag.current = { key: i.key, x: e.clientX, y: e.clientY, dx: spots[n].x, dy: spots[n].y, on: false, at: place() };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.on = true; setDragging(d.key);
    d.at = { ...d.at, [d.key]: { x: clamp(d.dx + e.clientX - d.x, 0, Math.max(0, pane - CW)), y: Math.max(0, d.dy + e.clientY - d.y) } };
    arrange(d.at, false);
  };
  const drop = () => { const d = drag.current; drag.current = null; setDragging(null); if (d?.on) arrange(settle(d.at, d.key), true); };

  const keys = (e: KeyboardEvent) => {
    const key = (e.target as HTMLElement).closest<HTMLElement>("[data-key]")?.dataset.key, i = all.findIndex((x) => x.key === key), item = all[i];
    const did = () => e.preventDefault();
    if (e.metaKey || e.ctrlKey) { if (e.key === "ArrowUp") { did(); up(); } else if (e.key === "[") { did(); step(-1); } else if (e.key === "]") { did(); step(1); } else if (e.key === "ArrowDown" && item) { did(); open(item); } return; }
    if (e.key === "Backspace") { did(); return up(); }
    if (!item) return;
    const to = (n: number) => { const x = all[n]; if (!x) return; did(); select(x); area.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(x.key)}"]`)?.focus(); };
    if (e.key === "Enter") { did(); return open(item); }
    if (e.key === " ") { did(); return inspect(item, false); }
    if (view === "list") {
      if (e.key === "ArrowDown") to(Math.min(all.length - 1, i + 1));
      else if (e.key === "ArrowUp") to(Math.max(0, i - 1));
      else if (e.key === "Home") to(0);
      else if (e.key === "End") to(all.length - 1);
      else if (e.key === "ArrowRight" && !item.file) { did(); if (shown.has(item.key)) to(i + 1); else toggle(item); }
      else if (e.key === "ArrowLeft") { did(); if (!item.file && shown.has(item.key)) toggle(item); else for (let n = i - 1; n >= 0; n--) if (rows[n].level < rows[i].level) { to(n); break; } }
      return;
    }
    const order = items.map((_, n) => n).sort((a, b) => Math.round((spots[a].y - spots[b].y) / (CH / 2)) || spots[a].x - spots[b].x);
    if (e.key === "Home") return to(order[0]);
    if (e.key === "End") return to(order[order.length - 1]);
    const [dx, dy] = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key] ?? [0, 0];
    if (!dx && !dy) return;
    did();
    if (e.altKey) { const at = place(); at[item.key] = { x: clamp(at[item.key].x + dx * gap, 0, Math.max(0, pane - CW)), y: Math.max(0, at[item.key].y + dy * CH) }; return arrange(settle(at, item.key), true); }
    const next = items.map((_, n) => { const x = spots[n].x - spots[i].x, y = spots[n].y - spots[i].y, along = x * dx + y * dy; return { n, along, cost: along + 2.5 * Math.abs(dx ? y : x) }; }).filter((c) => c.along > 8).sort((a, b) => a.cost - b.cost)[0];
    if (next) to(next.n);
  };
  const toggle = (i: Item) => setShown((s) => { const next = new Set(s); if (!next.delete(i.key)) next.add(i.key); return next; });

  const menu = (target: HTMLElement): ContextMenuItem[] => {
    const i = all.find((x) => x.key === target.closest<HTMLElement>("[data-key]")?.dataset.key);
    if (!i) return [];
    const act = (label: string, action: FinderAction, run?: () => void, more?: Partial<ContextMenuItem>): ContextMenuItem => ({ label, onSelect: () => { run?.(); onAction?.(action, i.agent, i.file); }, ...more });
    if (i.file) { const f = i.file; return [act("Open", "open", () => open(i)), act("Quick Look", "quick-look", () => inspect(i, false), { shortcut: "Space" }), act("Get Info", "info", () => inspect(i, true)), act("Run again", "retry", undefined, { divider: true }), act("Copy request", "copy-request", () => void copyText(f.request ?? ""), { disabled: !f.request }), act("Copy response", "copy-response", () => void copyText(f.response ?? ""), { disabled: !f.response }), act("Remove", "remove", undefined, { danger: true, divider: true })]; }
    const live = i.agent.status === "running" || i.agent.status === "waiting";
    return [act("Open", "open", () => open(i)), act("Get Info", "info", () => inspect(i, true)), live ? act("Pause", "pause", undefined, { divider: true }) : act("Start", "start", undefined, { divider: true }), act("Restart", "restart"), act("Duplicate", "duplicate"), act("Copy ID", "copy-id", () => void copyText(i.agent.id)), act("Remove", "remove", undefined, { danger: true, divider: true })];
  };
  useEffect(() => { if (look) setAsked(true); }, [look]);

  const art = (i: Item, size = 56) => i.file
    ? <span className="ax-agent-finder__doc" data-failed={i.file.failed || undefined} style={{ width: size * 0.78, height: size }}><span>{i.file.logo ?? <Icon name="file" size={size * 0.3} />}</span>{size > 30 && <em>{ext(i.file).slice(0, 4)}</em>}</span>
    : <span className="ax-agent-finder__folder" style={{ width: size * 1.18, height: size }}><svg viewBox="0 0 66 56" aria-hidden="true"><path d="M2 10a6 6 0 016-6h14c2 0 3.500.8 4.700 2.200L29 9h29a6 6 0 016 6v5H2z" /><path d="M2 17a4 4 0 014-4h54a4 4 0 014 4v29a6 6 0 01-6 6H8a6 6 0 01-6-6z" /></svg><span>{i.agent.logo ?? <PixelMark id={i.agent.id} color="currentColor" size={size * 0.36} active={i.agent.status === "running"} />}</span></span>;
  const status = (a: FinderAgent) => a.status && a.status !== "idle" && <span className="ax-agent-finder__tag"><Dot tone={TONE[a.status]} size={6} />{LABEL[a.status]}</span>;
  const facts = ({ agent: a, file: f }: Item): [string, ReactNode][] => (f
    ? [["Kind", kind({ key: "", agent: a, file: f })], ["Tool", f.tool], ["Agent", a.name], ["Result", f.failed ? "Failed" : undefined], ["Size", f.size], ["Took", f.duration], ["Updated", f.updated]]
    : [["Status", LABEL[a.status ?? "idle"]], ["Progress", Number.isFinite(a.progress) ? `${Math.round(clamp(a.progress!, 0, 1) * 100)}%` : undefined], ["Task", a.task], ["Model", a.model], ["Tokens", Number.isFinite(a.tokens) ? a.tokens!.toLocaleString("en-US") : undefined], ["Cost", Number.isFinite(a.cost) ? formatMoney(a.cost!) : undefined], ["Holds", holds(a)], ["Updated", a.updated]]) as [string, ReactNode][];
  const sheet = (i: Item) => <dl className="ax-agent-finder__facts">{facts(i).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="ax-num">{v}</dd></div>)}</dl>;
  const empty = !items.length && <p className="ax-muted ax-agent-finder__empty">{here ? "This folder is empty" : "No agents yet"}</p>;
  const last = useRef<Item | null>(null);
  if (look) last.current = look.item;
  const shownItem = look?.item ?? last.current;

  return (
    <div ref={root} className={cx("ax ax-card ax-agent-finder", className)}>
      <Styles id="agent-finder" css={css} /><AgentStyles />
      <div className="ax-agent-finder__bar">
        <AxButton square aria-label="Back" disabled={trail.at === 0} onClick={() => step(-1)}><Icon name="left" /></AxButton>
        <AxButton square aria-label="Forward" disabled={trail.at === trail.list.length - 1} onClick={() => step(1)}><Icon name="right" /></AxButton>
        <div className="ax-agent-finder__title"><b className="ax-cut">{here?.name ?? title}</b><span className="ax-cut ax-num">{here ? holds(here) : subtitle ?? plural(agents.length, "agent")}</span></div>
        <SegmentedControl size="sm" variant="tray" aria-label="View" value={view} onChange={setView} options={[{ value: "icons", icon: <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /></svg>, ariaLabel: "Icons" }, { value: "list", icon: <Icon name="list" size={14} />, ariaLabel: "List" }]} />
      </div>
      <div className="ax-agent-finder__main">
        <ContextMenu items={menu} aria-label="Actions" onOpenChange={(o, t) => { const i = o && all.find((x) => x.key === t?.closest<HTMLElement>("[data-key]")?.dataset.key); if (i) select(i); }}>
          <div ref={area} className="ax-agent-finder__area" onKeyDown={keys} onClick={(e) => { if (!(e.target as HTMLElement).closest("[data-key]")) select(null); }}>
            {view === "icons" ? (
              <div key={where} role="listbox" aria-label={here?.name ?? title} className="ax-agent-finder__icons" style={{ height: floor }}>
                {items.map((i, n) => (
                  <div key={i.key} data-key={i.key} role="option" aria-selected={i.key === picked} aria-label={say(i)} tabIndex={i.key === stop ? 0 : -1} className="ax-agent-finder__item" data-drag={dragging === i.key || undefined} style={{ transform: `translate(${spots[n].x}px, ${spots[n].y}px)` }}
                    onFocus={() => select(i)} onDoubleClick={() => open(i)} onPointerDown={(e) => down(e, i, n)} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
                    <div style={{ animationDelay: `${Math.min(n, 12) * 28}ms` }}>
                      <span className="ax-agent-finder__art">{art(i)}</span>
                      <span className="ax-agent-finder__name" title={i.file?.name ?? i.agent.name}>{i.file?.name ?? i.agent.name}</span>
                      {i.file ? i.file.failed && <span className="ax-agent-finder__tag"><Dot tone="red" size={6} />Failed</span>
                        : i.agent.status === "running" ? <span className="ax-agent-finder__progress" data-busy={!Number.isFinite(i.agent.progress) || undefined}><i style={{ width: `${clamp(Number.isFinite(i.agent.progress) ? i.agent.progress! : 1, 0, 1) * 100}%` }} /></span> : status(i.agent)}
                    </div>
                  </div>
                ))}
                {empty}
              </div>
            ) : (
              <div role="treegrid" aria-label={here?.name ?? title} className="ax-agent-finder__list">
                <div role="row" className="ax-agent-finder__row" data-head><span role="columnheader">Name</span><span role="columnheader">Status</span><span role="columnheader" data-col="model">Model or tool</span><span role="columnheader" data-col="tokens">Tokens</span><span role="columnheader" data-col="updated">Updated</span></div>
                {rows.map(({ item: i, level }, n) => {
                  const isOpen = shown.has(i.key), has = !i.file && contents(i.agent).length > 0;
                  return (
                    <div key={`${i.key}-${n}`} role="row" data-key={i.key} aria-level={level} aria-selected={i.key === picked} aria-expanded={has ? isOpen : undefined} aria-label={say(i)} tabIndex={i.key === stop ? 0 : -1} className="ax-agent-finder__row" onFocus={() => select(i)} onDoubleClick={() => open(i)}>
                      <span role="gridcell" style={{ paddingLeft: (level - 1) * 16 }}>{has ? <button type="button" tabIndex={-1} aria-label={isOpen ? "Close" : "Open"} data-open={isOpen || undefined} onClick={() => toggle(i)}><Icon name="right" size={12} /></button> : <i />}{art(i, 18)}<span className="ax-cut" title={i.file?.name ?? i.agent.name}>{i.file?.name ?? i.agent.name}</span></span>
                      <span role="gridcell">{i.file ? i.file.failed ? <span className="ax-agent-finder__tag"><Dot tone="red" size={6} />Failed</span> : "–" : status(i.agent) || "Idle"}</span>
                      <span role="gridcell" data-col="model" className="ax-cut">{i.file?.tool ?? i.agent.model ?? "–"}</span>
                      <span role="gridcell" data-col="tokens" className="ax-num">{i.file ? i.file.size ?? "–" : Number.isFinite(i.agent.tokens) ? formatCompact(i.agent.tokens!) : "–"}</span>
                      <span role="gridcell" data-col="updated" className="ax-cut">{i.file?.updated ?? i.agent.updated ?? "–"}</span>
                    </div>
                  );
                })}
                {empty}
              </div>
            )}
          </div>
        </ContextMenu>
        {width >= 800 && <aside className="ax-agent-finder__preview" aria-label="Preview">{selected ? <div key={selected.key} className="ax-in">{art(selected, 84)}<b>{selected.file?.name ?? selected.agent.name}</b>{sheet(selected)}{selected.file && <AxButton tone="secondary" onClick={() => inspect(selected, false)}>Quick Look</AxButton>}</div> : <p className="ax-muted">Select something to see its details</p>}</aside>}
      </div>
      <nav className="ax-agent-finder__path" aria-label="Folder path">
        {[undefined, ...folders].map((f, n) => <span key={f?.id ?? "top"}>{n > 0 && <Icon name="right" size={11} />}<button type="button" aria-current={n === folders.length ? "location" : undefined} onClick={() => n < folders.length && go(path.slice(0, n))}>{f?.name ?? title}</button></span>)}
      </nav>
      {(asked || look) && shownItem && (
        <Dialog open={!!look} onOpenChange={(o) => { if (!o) { setLook(null); focus(picked ?? undefined); } }} title={shownItem.file?.name ?? shownItem.agent.name} description={shownItem.file ? shownItem.file.tool ?? kind(shownItem) : shownItem.agent.task} size={look?.info === false ? "md" : "sm"}>
          <div className="ax ax-agent-finder__look">
            {look?.info === false && shownItem.file ? <>
              {shownItem.file.failed && <p className="ax-agent-finder__tag"><Dot tone="red" size={6} />This call failed</p>}
              {shownItem.file.detail && <p>{shownItem.file.detail}</p>}
              {shownItem.file.request && <section><h3>Sent</h3><CodeBlock code={shownItem.file.request} language="json" maxHeight={180} wrap /></section>}
              {shownItem.file.response && <section><h3>Came back</h3><CodeBlock code={shownItem.file.response} language="json" maxHeight={240} wrap /></section>}
              {!shownItem.file.request && !shownItem.file.response && <p className="ax-muted">Nothing was recorded for this call</p>}
            </> : sheet(shownItem)}
          </div>
        </Dialog>
      )}
    </div>
  );
}

const css = /* css */ `
.ax-agent-finder { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-agent-finder__bar { display: flex; align-items: center; gap: 4px; height: 50px; padding: 0 12px 0 8px; border-bottom: 1px solid var(--x-border); }
.ax-agent-finder__title { flex: 1; min-width: 0; display: grid; line-height: 17px; margin-left: 4px; }
.ax-agent-finder__title b { font-weight: 600; }
.ax-agent-finder__title span { font-size: 12px; color: var(--x-muted); }
.ax-agent-finder__main { display: flex; }
.ax-agent-finder__area { flex: 1; min-width: 0; height: 340px; overflow: auto; padding: 14px 0 0 0; overscroll-behavior: contain; }
.ax-agent-finder__icons { position: relative; min-height: 100%; }
.ax-agent-finder__item { position: absolute; left: 0; top: 0; width: ${CW}px; height: ${CH}px; outline: 0; cursor: default; user-select: none; -webkit-user-select: none; transition: transform .3s var(--x-ease); }
.ax-agent-finder__item[data-drag] { z-index: 2; transition: none; opacity: .85; }
.ax-agent-finder__item > div { display: flex; flex-direction: column; align-items: center; animation: ax-agent-finder-in .3s var(--x-ease) backwards; }
.ax-agent-finder__art { display: grid; place-items: center; width: 78px; height: 66px; border-radius: 8px; }
.ax-agent-finder__item[aria-selected="true"] .ax-agent-finder__art { background: var(--x-subtle); }
.ax-agent-finder__item:focus-visible .ax-agent-finder__art { outline: 2px solid var(--x-focus); }
.ax-agent-finder__name { max-width: 96px; padding: 0 5px; border-radius: 4px; font-size: 12px; line-height: 15px; text-align: center; margin-top: 2px; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ax-agent-finder__item[aria-selected="true"] .ax-agent-finder__name { background: var(--x-blue); color: var(--x-surface); }
.ax-agent-finder__folder { position: relative; display: inline-grid; place-items: center; flex: none; --f: color-mix(in srgb, var(--x-blue) 48%, var(--x-surface)); }
.ax-agent-finder__folder > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.ax-agent-finder__folder > svg path:first-child { fill: color-mix(in srgb, var(--f) 82%, var(--x-blue)); }
.ax-agent-finder__folder > svg path:last-child { fill: var(--f); }
.ax-agent-finder__folder > span { position: relative; margin-top: 14%; width: 36%; display: grid; place-items: center; color: color-mix(in srgb, var(--x-blue) 80%, var(--x-ink)); }
.ax-agent-finder__doc { position: relative; display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; flex: none; border-radius: 12%/9%; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2), 0 1px 3px rgb(0 0 0 / .08); color: var(--x-muted); }
.ax-agent-finder__doc > span { display: grid; place-items: center; width: 45%; }
.ax-agent-finder__doc > span > svg { max-width: 100%; height: auto; }
.ax-agent-finder__doc em { font: 600 9px/1 var(--x-mono); text-transform: uppercase; }
.ax-agent-finder__doc[data-failed] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-red) 60%, transparent); }
.ax-agent-finder__tag { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-agent-finder__progress { width: 52px; height: 4px; margin-top: 5px; border-radius: 4px; background: var(--x-subtle); overflow: hidden; box-shadow: inset 0 0 0 .5px var(--x-border); }
.ax-agent-finder__progress i { display: block; height: 100%; border-radius: inherit; background: var(--x-blue); transition: width .6s var(--x-ease); }
.ax-agent-finder__progress[data-busy] i { background: linear-gradient(90deg, transparent 20%, var(--x-blue) 50%, transparent 80%) 0 0 / 200% 100%; animation: ax-agent-finder-busy 1.5s linear infinite; }
.ax-agent-finder__empty { padding: 60px 20px !important; text-align: center; }
.ax-agent-finder__list { margin-top: -14px; }
.ax-agent-finder__row { display: grid; grid-template-columns: minmax(0, 1fr) 84px 130px 64px 100px; align-items: center; gap: 10px; height: 30px; padding: 0 12px; font-size: 12px; color: var(--x-muted); cursor: default; }
.ax-agent-finder__row[data-head] { position: sticky; top: -14px; z-index: 1; height: 28px; background: var(--x-surface); border-bottom: 1px solid var(--x-border); }
.ax-agent-finder__row:nth-child(odd):not([data-head]) { background: color-mix(in srgb, var(--x-subtle) 50%, transparent); }
.ax-agent-finder .ax-agent-finder__row[aria-selected="true"] { background: color-mix(in srgb, var(--x-blue) 14%, transparent); }
.ax-agent-finder .ax-agent-finder__row:focus-visible { outline-offset: -2px; }
.ax-agent-finder__row > span:first-child { display: flex; align-items: center; gap: 6px; min-width: 0; }
.ax-agent-finder__row:not([data-head]) > span:first-child > .ax-cut { font-size: 13px; color: var(--x-ink); }
.ax-agent-finder__row > span:first-child > i { width: 14px; flex: none; }
.ax-agent-finder__row[data-head] > span:first-child { padding-left: 20px; }
.ax-agent-finder__row button { display: grid; place-items: center; width: 14px; height: 20px; flex: none; }
.ax-agent-finder__row button svg { transition: transform .2s var(--x-ease); }
.ax-agent-finder__row button[data-open] svg { transform: rotate(90deg); }
.ax-agent-finder__preview { width: 240px; flex: none; height: 340px; overflow: auto; padding: 24px 16px; border-left: 1px solid var(--x-border); text-align: center; }
.ax-agent-finder__preview > div { display: grid; justify-items: center; gap: 10px; }
.ax-agent-finder__preview b { font-weight: 600; overflow-wrap: anywhere; }
.ax-agent-finder__facts { width: 100%; text-align: left; font-size: 12px; }
.ax-agent-finder__facts > div { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; border-top: 1px solid var(--x-border); }
.ax-agent-finder__facts dt { color: var(--x-muted); }
.ax-agent-finder__facts dd { text-align: right; overflow-wrap: anywhere; }
.ax-agent-finder__path { display: flex; align-items: center; height: 30px; padding: 0 12px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); overflow: hidden; white-space: nowrap; }
.ax-agent-finder__path span { display: inline-flex; align-items: center; gap: 4px; min-width: 0; }
.ax-agent-finder__path button { overflow: hidden; text-overflow: ellipsis; padding: 2px 4px; border-radius: 4px; }
.ax-agent-finder__path button:hover { color: var(--x-ink); }
.ax-agent-finder__path button[aria-current] { color: var(--x-ink); }
.ax-agent-finder__look { display: grid; gap: 12px; }
.ax-agent-finder__look h3 { font-size: 12px; font-weight: 500; color: var(--x-muted); margin-bottom: 4px; }
@keyframes ax-agent-finder-in { from { opacity: 0; transform: scale(.8); } }
@keyframes ax-agent-finder-busy { from { background-position: 100% 0; } to { background-position: -100% 0; } }
@container (max-width: 640px) { .ax-agent-finder__row { grid-template-columns: minmax(0, 1fr) 84px 64px 90px; } .ax-agent-finder__row [data-col="model"] { display: none; } }
@container (max-width: 460px) { .ax-agent-finder__row { grid-template-columns: minmax(0, 1fr) 76px; } .ax-agent-finder__row [data-col] { display: none; } }
`;
