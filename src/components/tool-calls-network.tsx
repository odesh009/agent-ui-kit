"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AgentStyles, Dot, PixelMark, clamp, formatCompact, formatDuration, toneColor } from "../lib/agent";
import { AxButton, Icon, Styles, copyText, cx, moveIndex, useControllable, useReducedMotion, useWidth } from "../lib/core";
import { SegmentedControl } from "./segmented-control";
import { Tooltip } from "./tooltip";

export type NetworkAttempt = { start: number; duration: number; code?: number | string; error?: string };
export type NetworkCall = {
  id: string;
  /** The model, or the tool's full name */
  name: string;
  /** What it was for */
  detail?: string;
  kind: "llm" | "tool";
  status: "queued" | "running" | "done" | "failed";
  /** Id of the agent that made it */
  agent: string;
  /** ms from the start of the run */
  start: number;
  /** Left out while the call runs */
  end?: number;
  /** Queued ms, and the wait for the first token */
  phases?: { queued?: number; waiting?: number };
  tokensIn?: number;
  tokensOut?: number;
  bytes?: number;
  code?: number | string;
  icon?: ReactNode;
  /** The real payloads: objects, or strings (JSON is pretty-printed) */
  request?: unknown;
  response?: unknown;
  error?: string;
  /** Earlier attempts, oldest first */
  retries?: NetworkAttempt[];
};
export type NetworkAgent = { id: string; name: string; color?: string };
export type ToolCallsNetworkProps = {
  calls: NetworkCall[];
  agents: NetworkAgent[];
  /** The clock in ms from the start of the run */
  now?: number;
  /** Epoch ms; without `now` the component keeps its own clock while anything runs */
  startedAt?: number;
  /** Whether the run still goes; by default while a call is queued or running */
  live?: boolean;
  /** The call whose details are open, controlled */
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, call?: NetworkCall) => void;
  /** How many rows show before the list scrolls */
  rows?: number;
  /** Names the list for screen readers */
  title?: string;
  className?: string;
};

type SortKey = "name" | "agent" | "status" | "size" | "time" | "start";
type Filter = "all" | "llm" | "tool" | "failed" | "retried";
const ROW = 32, WINDOW = 36e3, TINTS = ["blue", "purple", "green", "orange", "var(--aui-teal, #14a3a3)", "var(--aui-pink, #e0559b)", "amber"];
const bytes = (n: number) => { let i = 0; while (n >= 999.5 && i < 5) { n /= 1000; i++; } return `${i && n < 10 ? n.toFixed(1) : Math.round(n)} ${["B", "KB", "MB", "GB", "TB", "PB"][i]}`; };
const text = (v: unknown) => { try { return JSON.stringify(typeof v === "string" ? JSON.parse(v) : v, null, 2) ?? String(v); } catch { return String(v); } };
const tokens = (c: NetworkCall) => (c.tokensIn ?? 0) + (c.tokensOut ?? 0);
const amount = (c: NetworkCall) => (tokens(c) ? `${formatCompact(tokens(c))} tok` : c.bytes !== undefined ? bytes(c.bytes) : "–");
const word = (c: NetworkCall) => `${{ queued: "Queued", running: "Running", done: "Done", failed: "Failed" }[c.status]}${c.code !== undefined ? ` ${c.code}` : ""}`;

/** The run's clock: given, kept from startedAt while it runs, or simply the last known time */
function useClock(now: number | undefined, startedAt: number | undefined, ticking: boolean, last: number) {
  const [own, setOwn] = useState<number | null>(null);
  const run = ticking && now === undefined && startedAt !== undefined;
  useEffect(() => {
    if (!run) return;
    const tick = () => setOwn(Date.now() - startedAt!);
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [run, startedAt]);
  return Math.max(last, now ?? (run ? own ?? 0 : 0));
}

export function ToolCallsNetwork({ calls, agents, now: nowProp, startedAt, live: liveProp, openId, defaultOpenId = null, onOpenChange, rows = 12, title = "Tool calls", className }: ToolCallsNetworkProps) {
  const list = useMemo(() => calls.filter((c, i) => Number.isFinite(c.start) && calls.findIndex((o) => o.id === c.id) === i), [calls]);
  const live = liveProp ?? list.some((c) => c.status === "queued" || c.status === "running");
  const last = list.reduce((m, c) => Math.max(m, c.end ?? c.start), 0);
  const now = useClock(nowProp, startedAt, live, last);
  const endOf = (c: NetworkCall) => Math.max(c.start, c.end ?? (c.status === "queued" || c.status === "running" ? now : c.start));
  const who = (id: string) => agents.find((a) => a.id === id);
  const tint = (id: string) => who(id)?.color ?? TINTS[Math.max(0, agents.findIndex((a) => a.id === id)) % TINTS.length];

  const [open, setOpen] = useControllable<string | null>(openId, defaultOpenId, (id) => onOpenChange?.(id, list.find((c) => c.id === id)));
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>({ key: "start", down: false });
  const [range, setRange] = useState<[number, number] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [scroll, setScroll] = useState(0);
  const root = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), stick = useRef(true);
  const known = useRef(new Set(list.map((c) => c.id)));
  const width = useWidth(root, 860), reduced = useReducedMotion();
  const full = Math.max(1000, now);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hit = list.filter((c) => (filter === "all" || (filter === "failed" ? c.status === "failed" : filter === "retried" ? !!c.retries?.length : c.kind === filter)) && (!q || `${c.name} ${c.detail ?? ""} ${agents.find((a) => a.id === c.agent)?.name ?? c.agent} ${c.code ?? ""}`.toLowerCase().includes(q)) && (!range || (c.start <= range[1] && endOf(c) >= range[0])));
    const value = (c: NetworkCall): string | number => ({ name: c.name, agent: agents.find((a) => a.id === c.agent)?.name ?? c.agent, status: `${{ failed: 0, running: 1, queued: 2, done: 3 }[c.status]}${c.code ?? ""}`, size: c.bytes ?? tokens(c) * 4, time: endOf(c) - c.start, start: c.start })[sort.key];
    return hit.sort((a, b) => { const x = value(a), y = value(b), d = typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y); return (sort.down ? -d : d) || a.start - b.start; });
  }, [list, agents, filter, query, sort, range, sort.key === "time" || range ? now : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live, it follows the last stretch; done, or with a range picked, it holds still
  const following = live && !range;
  const [v0, v1] = range ?? (following ? [Math.max(0, now - WINDOW), Math.max(now + 1200, 12e3)] : [0, full * 1.01]);
  const pos = (t: number) => ((t - v0) / Math.max(1, v1 - v0)) * 100;
  const count = Math.max(3, Math.round(rows)), height = count * ROW, first = Math.max(0, Math.floor(scroll / ROW) - 4), visible = shown.slice(first, first + count + 9);

  useEffect(() => { const el = body.current; if (el && stick.current && sort.key === "start" && !sort.down) el.scrollTop = el.scrollHeight; }, [shown.length, sort]);
  const current = list.find((c) => c.id === open);
  const at = Math.max(0, shown.findIndex((c) => c.id === active)), stop = shown[at]?.id;
  const go = (index: number, follow = !!current) => {
    const c = shown[index], el = body.current;
    if (!c || !el) return;
    setActive(c.id);
    if (follow) setOpen(c.id);
    const y = index * ROW;
    if (y < el.scrollTop) el.scrollTop = y; else if (y + ROW > el.scrollTop + el.clientHeight) el.scrollTop = y + ROW - el.clientHeight;
    setScroll(el.scrollTop);
    requestAnimationFrame(() => el.querySelector<HTMLElement>(`[data-id="${CSS.escape(c.id)}"]`)?.focus({ preventScroll: true }));
  };
  const close = () => { setOpen(null); go(Math.max(0, shown.findIndex((c) => c.id === open)), false); };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape" && current) { e.preventDefault(); close(); return; }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(open === stop ? null : stop ?? null); return; }
    const next = e.key === "PageDown" ? Math.min(shown.length - 1, at + count - 1) : e.key === "PageUp" ? Math.max(0, at - count + 1) : /Left|Right/.test(e.key) ? null : moveIndex(e.key, at, shown.length);
    if (next !== null) { e.preventDefault(); go(next); }
  };

  const wide = width >= 700, size = width >= 520;
  const grid = `minmax(0, ${size ? 1.5 : 1.7}fr) ${wide ? "112px " : ""}${size ? "74px 72px " : "66px "}56px minmax(0, ${size ? 1.3 : 1}fr)`;
  const heads: [SortKey, string][] = [["name", "Name"], ...(wide ? [["agent", "Agent"]] as [SortKey, string][] : []), ["status", "Status"], ...(size ? [["size", "Size"]] as [SortKey, string][] : []), ["time", "Time"], ["start", "Waterfall"]];
  const failed = list.filter((c) => c.status === "failed").length, sum = list.reduce((s, c) => s + tokens(c), 0);
  const options = [["all", "All"], ["llm", "LLM"], ["tool", "Tools"], ["failed", "Errors"], ["retried", "Retries"]].map(([value, label]) => ({ value: value as Filter, label }));

  return (
    <section ref={root} className={cx("ax ax-card ax-tool-calls-network", className)} aria-label={title}>
      <Styles id="tool-calls-network" css={css} /><AgentStyles />
      <div className="ax-tool-calls-network__bar">
        <SegmentedControl aria-label="Show" size="sm" variant="tray" value={filter} onChange={setFilter} options={options} />
        <label><Icon name="search" size={14} /><input type="search" placeholder="Filter calls" aria-label="Filter calls" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      </div>
      <Strip calls={list} endOf={endOf} full={full} range={range} setRange={setRange} />
      <div className="ax-tool-calls-network__main">
        <div role="treegrid" aria-label={title} aria-rowcount={shown.length + 1} onKeyDown={keys}>
          <div role="row" aria-rowindex={1} className="ax-tool-calls-network__head" style={{ gridTemplateColumns: grid }}>
            {heads.map(([key, label]) => { const on = sort.key === key, button = <button type="button" onKeyDown={(e) => e.stopPropagation()} onClick={() => setSort({ key, down: on ? !sort.down : key === "time" || key === "size" })}>{label}{on && <Icon name="chevron" size={11} style={{ rotate: sort.down ? undefined : "180deg" }} />}</button>;
              return <span key={key} role="columnheader" aria-sort={on ? (sort.down ? "descending" : "ascending") : "none"}>{key === "start" ? <Tooltip content={<span className="ax-tool-calls-network__legend"><i data-phase="queued" />Queued <i data-phase="waiting" />Waiting for the first token <i data-phase="busy" />Streaming or running <i data-phase="retry" />Earlier attempt</span>}>{button}</Tooltip> : button}</span>; })}
          </div>
          <div ref={body} role="rowgroup" className="ax-tool-calls-network__body" style={{ height }} onScroll={(e) => { const el = e.currentTarget; setScroll(el.scrollTop); stick.current = el.scrollTop + el.clientHeight > el.scrollHeight - ROW; }}>
            <div role="presentation" style={{ height: shown.length * ROW }}>
              {visible.map((c, i) => {
                const index = first + i, end = endOf(c), busy = c.status === "running" || c.status === "queued", took = end - c.start, name = who(c.agent)?.name ?? c.agent;
                const queued = clamp(c.phases?.queued ?? 0, 0, took), waiting = clamp(c.phases?.waiting ?? 0, 0, took - queued), part = (ms: number) => `${took ? (ms / took) * 100 : 0}%`;
                return (
                  <div key={c.id} role="row" data-id={c.id} aria-rowindex={index + 2} aria-level={1} aria-expanded={open === c.id} aria-selected={open === c.id} tabIndex={c.id === stop ? 0 : -1} className="ax-tool-calls-network__row" data-failed={c.status === "failed" || undefined} data-busy={busy || undefined} data-new={!known.current.has(c.id) || undefined}
                    aria-label={`${c.name}${c.detail ? ` ${c.detail}` : ""}, ${c.kind === "llm" ? "LLM call" : "Tool call"} by ${name}, ${word(c)}, ${busy ? `${formatDuration(took)} so far` : formatDuration(took)}`} style={{ gridTemplateColumns: grid, top: index * ROW }} onFocus={() => setActive(c.id)} onClick={() => { setActive(c.id); setOpen(open === c.id ? null : c.id); }}>
                    <span role="gridcell" className="ax-tool-calls-network__name" title={`${c.name}${c.detail ? ` · ${c.detail}` : ""}`}>{c.icon ? <span>{c.icon}</span> : <i data-kind={c.kind} />}<span className="ax-cut"><b className={busy ? "ax-shimmer" : undefined}>{c.name}</b> {c.detail && <span className="ax-muted">{c.detail}</span>}</span></span>
                    {wide && <span role="gridcell" className="ax-tool-calls-network__agent" title={name}><PixelMark id={c.agent} color={tint(c.agent)} size={14} active={busy} /><span className="ax-cut">{name}</span></span>}
                    <span role="gridcell" className="ax-num ax-cut ax-tool-calls-network__status">{word(c)}</span>
                    {size && <span role="gridcell" className="ax-num ax-cut">{amount(c)}</span>}
                    <span role="gridcell" className="ax-num ax-cut"><span className={busy ? "ax-shimmer" : undefined}>{formatDuration(took)}</span></span>
                    <span role="gridcell" className="ax-tool-calls-network__track" data-still={(!following && !reduced) || undefined}>
                      {c.retries?.map((r, n) => <i key={n} data-phase="retry" style={{ left: `${pos(r.start)}%`, width: `${pos(r.start + r.duration) - pos(r.start)}%` }} />)}
                      <span data-kind={c.kind} style={{ left: `${pos(c.start)}%`, width: `max(3px, ${pos(end) - pos(c.start)}%)` }}><i data-phase="queued" style={{ width: c.status === "queued" ? "100%" : part(queued) }} /><i data-phase="waiting" style={{ width: part(waiting) }} /><i data-phase="busy" /></span>
                    </span>
                  </div>
                );
              })}
            </div>
            {!shown.length && <p className="ax-muted">{list.length ? "No calls match." : "No calls yet."}{!!list.length && <AxButton onClick={() => { setFilter("all"); setQuery(""); setRange(null); }}>Show all</AxButton>}</p>}
          </div>
        </div>
        {current && <Details key={current.id} call={current} agent={who(current.agent)?.name ?? current.agent} took={endOf(current) - current.start} onClose={close} full={!size} />}
      </div>
      <footer className="ax-num ax-muted">
        <span className="ax-tool-calls-network__marks">{agents.map((a) => <span key={a.id} title={a.name}><PixelMark id={a.id} color={tint(a.id)} size={14} active={list.some((c) => c.agent === a.id && c.status === "running")} /></span>)}</span>
        <span>{shown.length === list.length ? list.length : `${shown.length} / ${list.length}`} calls</span>{sum > 0 && <span className="ax-tool-calls-network__sum">{formatCompact(sum)} tokens</span>}{failed > 0 && <span data-bad>{failed} failed</span>}
        <span className="ax-tool-calls-network__live">{formatDuration(now)}{live && <><Dot tone="green" pulse /><span>Live</span></>}</span>
      </footer>
    </section>
  );
}

/** The whole run at a glance; drag, or use the arrows, to pick a time range */
function Strip({ calls, endOf, full, range, setRange }: { calls: NetworkCall[]; endOf: (c: NetworkCall) => number; full: number; range: [number, number] | null; setRange: (r: [number, number] | null) => void }) {
  const from = useRef<number | null>(null);
  const at = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return clamp((e.clientX - r.left) / (r.width || 1), 0, 1) * full; };
  const lanes = useMemo(() => { const ends: number[] = []; return calls.map((c) => { let lane = ends.findIndex((e) => e <= c.start); if (lane < 0) lane = ends.length < 6 ? ends.length : ends.indexOf(Math.min(...ends)); ends[lane] = c.end ?? Infinity; return lane; }); }, [calls]);
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape" && range) { e.preventDefault(); setRange(null); return; }
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const step = full / 20;
    if (!range) setRange(dir > 0 ? [0, full / 4] : [full * 0.75, full]);
    else if (e.shiftKey) setRange([range[0], clamp(range[1] + dir * step, range[0] + step, full)]);
    else { const by = clamp(dir * step, -range[0], full - range[1]); setRange([range[0] + by, range[1] + by]); }
  };
  const label = range ? `${formatDuration(range[0])} to ${formatDuration(range[1])}` : "Whole run";
  return (
    <div className="ax-tool-calls-network__strip" tabIndex={0} role="slider" aria-label="Time range" aria-valuemin={0} aria-valuemax={Math.round(full)} aria-valuenow={Math.round(range?.[0] ?? 0)} aria-valuetext={label} onKeyDown={keys}
      onPointerDown={(e) => { from.current = at(e); e.currentTarget.setPointerCapture?.(e.pointerId); }} onPointerMove={(e) => { if (from.current === null) return; const t = at(e); if (Math.abs(t - from.current) > full / 100) setRange([Math.min(t, from.current), Math.max(t, from.current)]); }}
      onPointerUp={(e) => { if (from.current !== null && Math.abs(at(e) - from.current) <= full / 100) setRange(null); from.current = null; }} onPointerCancel={() => (from.current = null)}>
      <svg width="100%" height="30" preserveAspectRatio="none" viewBox="0 0 1000 30" aria-hidden="true">{calls.map((c, i) => <rect key={c.id} x={(c.start / full) * 1000} y={3 + lanes[i] * 4} width={Math.max(2, ((endOf(c) - c.start) / full) * 1000)} height="2.5" data-kind={c.status === "failed" ? "failed" : c.kind} />)}</svg>
      {range && <span style={{ left: `${(range[0] / full) * 100}%`, width: `${((range[1] - range[0]) / full) * 100}%` }} />}
      {range && <button type="button" className="ax-num" onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onClick={() => setRange(null)} aria-label={`Clear the range ${label}`}>{label}<Icon name="close" size={11} /></button>}
    </div>
  );
}

function Details({ call: c, agent, took, full, onClose }: { call: NetworkCall; agent: string; took: number; full: boolean; onClose: () => void }) {
  const tabs = ["Request", "Response", "Timing", ...(c.retries?.length ? ["Retries"] : [])];
  const [tab, setTab] = useState(c.status === "failed" ? "Response" : "Request");
  const queued = c.phases?.queued ?? 0, waiting = c.phases?.waiting ?? 0;
  const times = ([["Started at", c.start], ["Queued", queued], ["Waiting", waiting], [c.kind === "llm" ? "Streaming" : "Running", Math.max(0, took - queued - waiting)], ["Total", took]] as [string, number][]).filter(([k, v]) => v > 0 || k === "Total" || k === "Started at");
  return (
    <aside className="ax-tool-calls-network__details" data-full={full || undefined} aria-label={`Details of ${c.name}`} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } }}>
      <div className="ax-tool-calls-network__title"><b className="ax-cut" title={c.name}>{c.name}</b><span className="ax-num" data-bad={c.status === "failed" || undefined}>{word(c)}</span><AxButton square aria-label="Close" onClick={onClose}><Icon name="close" size={14} /></AxButton></div>
      <div role="tablist" aria-label="Details" onKeyDown={(e) => { const next = /Up|Down/.test(e.key) ? null : moveIndex(e.key, tabs.indexOf(tab), tabs.length, true); if (next !== null) { e.preventDefault(); setTab(tabs[next]); (e.currentTarget.children[next] as HTMLElement).focus(); } }}>
        {tabs.map((t) => <button key={t} type="button" role="tab" aria-selected={t === tab} tabIndex={t === tab ? 0 : -1} onClick={() => setTab(t)}>{t}{t === "Retries" && <span className="ax-num"> {c.retries!.length}</span>}</button>)}
      </div>
      <div role="tabpanel" aria-label={tab}>
        {tab === "Request" && <Payload label="Request" value={c.request} none="The request wasn't recorded." />}
        {tab === "Response" && <>{c.error && <p className="ax-tool-calls-network__error">{c.error}</p>}{(c.response !== undefined || !c.error) && <Payload label="Response" value={c.response} none={c.end === undefined && c.status !== "failed" ? "Waiting for the response." : "Nothing came back."} />}</>}
        {tab === "Timing" && <dl className="ax-num">{times.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{formatDuration(v)}</dd></div>)}<div><dt>Agent</dt><dd>{agent}</dd></div>{c.tokensIn !== undefined && <div><dt>Tokens in</dt><dd>{c.tokensIn.toLocaleString("en-US")}</dd></div>}{c.tokensOut !== undefined && <div><dt>Tokens out</dt><dd>{c.tokensOut.toLocaleString("en-US")}</dd></div>}{c.bytes !== undefined && <div><dt>Size</dt><dd>{bytes(c.bytes)}</dd></div>}</dl>}
        {tab === "Retries" && <ol>{c.retries!.map((r, i) => <li key={i}><span><b>Attempt {i + 1}</b><span className="ax-num ax-muted">{r.code !== undefined ? `${r.code} · ` : ""}{formatDuration(r.duration)}</span></span>{r.error && <p className="ax-muted">{r.error}</p>}</li>)}</ol>}
      </div>
    </aside>
  );
}

function Payload({ label, value, none }: { label: string; value: unknown; none: string }) {
  const [all, setAll] = useState(false), [copied, setCopied] = useState(false);
  const body = useMemo(() => (value === undefined ? "" : text(value)), [value]);
  if (value === undefined) return <p className="ax-muted">{none}</p>;
  const cut = !all && body.length > 4000, shown = cut ? body.slice(0, 4000) : body;
  const parts = shown.split(/("(?:\\.|[^"\\])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?\b)/);
  return (
    <div className="ax-tool-calls-network__payload">
      <AxButton square aria-label={copied ? "Copied" : `Copy the ${label.toLowerCase()}`} onClick={() => { void copyText(body); setCopied(true); setTimeout(() => setCopied(false), 1500); }}><Icon name={copied ? "check" : "copy"} size={13} /></AxButton>
      <pre tabIndex={0} aria-label={label}>{parts.map((p, i) => (i % 2 ? <span key={i} data-token={p.endsWith(":") ? "key" : p[0] === '"' ? "string" : "value"}>{p}</span> : p))}{cut && "\n…"}</pre>
      {cut && <AxButton tone="secondary" onClick={() => setAll(true)}>Show all, {bytes(body.length)}</AxButton>}
    </div>
  );
}

const css = /* css */ `
.ax-tool-calls-network { width: 100%; container-type: inline-size; overflow: hidden; --llm: var(--ui-tcnc-llm, var(--x-purple)); --tool: var(--ui-tcnc-tool, var(--aui-teal, #14a3a3)); --bad: var(--ui-tcnc-bad, var(--x-red)); } .ax-tool-calls-network [data-kind="llm"] { --c: var(--llm); } .ax-tool-calls-network [data-kind="tool"] { --c: var(--tool); } .ax-tool-calls-network [data-kind="failed"] { --c: var(--bad); }
.ax-tool-calls-network__bar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding: 10px 12px; } .ax-tool-calls-network__bar label { display: flex; align-items: center; gap: 7px; flex: 0 1 200px; height: 30px; padding: 0 9px; border-radius: var(--x-r); box-shadow: inset 0 0 0 1px var(--x-border); color: var(--x-faint); transition: box-shadow .15s; } .ax-tool-calls-network__bar label:focus-within { box-shadow: inset 0 0 0 1px var(--x-faint); } .ax-tool-calls-network__bar input { flex: 1; min-width: 0; border: 0; padding: 0; background: none; color: var(--x-ink); font: inherit; font-size: 12.5px; outline: 0; } .ax-tool-calls-network__bar input::placeholder { color: var(--x-faint); }
.ax-tool-calls-network__strip { position: relative; height: 30px; border-block: 1px solid var(--x-border); background: color-mix(in srgb, var(--x-subtle) 50%, transparent); cursor: crosshair; touch-action: pan-y; direction: ltr; } .ax-tool-calls-network__strip svg { display: block; } .ax-tool-calls-network__strip rect { fill: var(--c); opacity: .75; } .ax-tool-calls-network__strip > span { position: absolute; top: 0; bottom: 0; background: color-mix(in srgb, var(--x-blue) 13%, transparent); box-shadow: inset 1.5px 0 var(--x-blue), inset -1.5px 0 var(--x-blue); pointer-events: none; }
.ax-tool-calls-network__strip > button { position: absolute; right: 6px; top: 4px; display: flex; align-items: center; gap: 5px; height: 20px; padding: 0 7px; border-radius: 6px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); font-size: 11px; }
.ax-tool-calls-network__main { position: relative; overflow: hidden; font-size: 12px; } .ax-tool-calls-network__head, .ax-tool-calls-network__row { display: grid; align-items: center; column-gap: 10px; padding: 0 12px; } .ax-tool-calls-network__head { height: 28px; border-bottom: 1px solid var(--x-border); color: var(--x-muted); } .ax-tool-calls-network__head button { display: inline-flex; align-items: center; gap: 3px; height: 22px; margin: 0 -4px; padding: 0 4px; border-radius: 5px; font-size: 11.5px; } .ax-tool-calls-network__head button:hover, .ax-tool-calls-network__head [aria-sort$="cending"] button { color: var(--x-ink); }
.ax-tool-calls-network__legend { display: inline-grid; grid-template-columns: 14px auto; align-items: center; gap: 3px 7px; text-align: left; } .ax-tool-calls-network__legend i { height: 7px; border-radius: 2px; --c: var(--llm, #7c5cf0); }
.ax-tool-calls-network__body { position: relative; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-tool-calls-network__body > div { position: relative; } .ax-tool-calls-network__body > p { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 8px; margin: 0; }
.ax-tool-calls-network__row { position: absolute; left: 0; right: 0; height: ${ROW}px; cursor: default; transition: top .3s var(--x-ease), background-color .12s; outline-offset: -2px; } .ax-tool-calls-network__row:hover { background: color-mix(in srgb, var(--x-subtle) 60%, transparent); } .ax-tool-calls-network__row[aria-selected="true"] { background: var(--x-subtle); } .ax-tool-calls-network__row[data-new] { animation: ax-in .3s var(--x-ease); } .ax-tool-calls-network__row[data-failed] :is(b, .ax-tool-calls-network__status) { color: var(--x-danger); }
.ax-tool-calls-network__row > * { min-width: 0; } .ax-tool-calls-network__name, .ax-tool-calls-network__agent { display: flex; align-items: center; gap: 8px; } .ax-tool-calls-network__name b { font-weight: 500; } .ax-tool-calls-network__name > i { width: 9px; height: 9px; flex: none; border-radius: 3px; background: var(--c); } .ax-tool-calls-network__name > :first-child:not(i) { display: grid; place-items: center; width: 16px; height: 16px; flex: none; } .ax-tool-calls-network__agent, .ax-tool-calls-network__status { color: var(--x-muted); }
.ax-tool-calls-network__track { position: relative; height: 100%; overflow: hidden; direction: ltr; } .ax-tool-calls-network__track > * { position: absolute; top: 11px; height: 10px; border-radius: 3px; } .ax-tool-calls-network__track[data-still] > * { transition: left .35s var(--x-ease), width .35s var(--x-ease); } .ax-tool-calls-network__track > span { display: flex; overflow: hidden; transform-origin: 0 50%; } [data-new] .ax-tool-calls-network__track > span { animation: ax-tool-calls-network-grow .35s var(--x-ease); } .ax-tool-calls-network__track > span > i { height: 100%; flex: none; }
.ax-tool-calls-network [data-phase="queued"] { background: var(--x-border2); } .ax-tool-calls-network [data-phase="waiting"] { background: color-mix(in srgb, var(--c) 35%, var(--x-surface)); } .ax-tool-calls-network .ax-tool-calls-network__track [data-phase="busy"] { flex: 1; } .ax-tool-calls-network [data-phase="busy"] { background: var(--c); } [data-failed] .ax-tool-calls-network__track { --c: var(--bad); } [data-failed] .ax-tool-calls-network__track > span { --c: var(--bad); } .ax-tool-calls-network [data-phase="retry"] { background: repeating-linear-gradient(-45deg, var(--bad) 0 2px, transparent 2px 5px); opacity: .7; }
[data-busy] .ax-tool-calls-network__track > span { overflow: visible; box-shadow: 3px 0 8px -1px var(--c); } [data-busy] .ax-tool-calls-network__track > span::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 60%, transparent), transparent) 0 / 200% 100%; animation: ax-tool-calls-network-sheen 1.6s linear infinite; }
.ax-tool-calls-network__details { position: absolute; z-index: 1; inset: 0 0 0 46%; display: flex; flex-direction: column; background: var(--x-surface); box-shadow: -1px 0 var(--x-border), -8px 0 24px color-mix(in srgb, var(--x-ink) 8%, transparent); animation: ax-tool-calls-network-slide .28s var(--x-ease); } .ax-tool-calls-network__details[data-full] { left: 0; }
.ax-tool-calls-network__title { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 8px 0 14px; } .ax-tool-calls-network__title b { flex: 1; font-size: 13px; font-weight: 600; } .ax-tool-calls-network__title [data-bad] { color: var(--x-danger); }
.ax-tool-calls-network__details [role="tablist"] { display: flex; gap: 14px; padding: 0 14px; border-bottom: 1px solid var(--x-border); } .ax-tool-calls-network__details [role="tab"] { height: 28px; color: var(--x-muted); border-bottom: 1.5px solid transparent; transition: color .15s; } .ax-tool-calls-network__details [aria-selected="true"] { color: var(--x-ink); font-weight: 500; border-color: currentColor; } .ax-tool-calls-network__details [role="tabpanel"] { flex: 1; min-height: 0; padding: 12px 14px; overflow: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-tool-calls-network__details p { margin: 0; }
.ax-tool-calls-network__payload { position: relative; } .ax-tool-calls-network__payload > :first-child { position: absolute; right: 4px; top: 4px; } .ax-tool-calls-network__payload pre { margin: 0 0 8px; padding: 10px 36px 10px 12px; border-radius: 8px; background: var(--x-subtle); font: 11.5px/18px var(--x-mono); white-space: pre-wrap; overflow-wrap: anywhere; } .ax-tool-calls-network [data-token="key"] { color: var(--x-muted); } .ax-tool-calls-network [data-token="string"] { color: color-mix(in srgb, var(--x-green) 75%, var(--x-ink)); } .ax-tool-calls-network [data-token="value"] { color: color-mix(in srgb, var(--x-blue) 80%, var(--x-ink)); }
.ax-tool-calls-network__details .ax-tool-calls-network__error { margin-bottom: 10px; padding: 9px 11px; border-radius: 8px; background: color-mix(in srgb, var(--bad) 9%, transparent); color: var(--x-danger); line-height: 18px; overflow-wrap: anywhere; } .ax-tool-calls-network__details dl { margin: 0; } .ax-tool-calls-network__details dl > div { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; border-bottom: 1px solid var(--x-border); } .ax-tool-calls-network__details dt { color: var(--x-muted); } .ax-tool-calls-network__details dd { margin: 0; } .ax-tool-calls-network__details li { padding: 7px 0; border-bottom: 1px solid var(--x-border); } .ax-tool-calls-network__details li > span { display: flex; justify-content: space-between; } .ax-tool-calls-network__details li b { font-weight: 500; }
.ax-tool-calls-network footer { display: flex; align-items: center; gap: 14px; height: 36px; padding: 0 12px; border-top: 1px solid var(--x-border); font-size: 12px; white-space: nowrap; overflow: hidden; } .ax-tool-calls-network footer [data-bad] { color: var(--x-danger); } .ax-tool-calls-network__marks { display: flex; gap: 5px; } .ax-tool-calls-network__live { display: flex; align-items: center; gap: 7px; margin-left: auto; }
@keyframes ax-tool-calls-network-grow { from { transform: scaleX(0); } }
@keyframes ax-tool-calls-network-sheen { from { background-position: 150% 0; } to { background-position: -50% 0; } }
@keyframes ax-tool-calls-network-slide { from { opacity: 0; transform: translateX(32px); } }
@container (max-width: 519px) { .ax-tool-calls-network__bar label { flex: 1 1 100%; } .ax-tool-calls-network__head, .ax-tool-calls-network__row { column-gap: 7px; padding: 0 10px; } .ax-tool-calls-network footer { gap: 9px; padding: 0 10px; } .ax-tool-calls-network__live > :last-child:not(:only-child) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
@container (max-width: 360px) { .ax-tool-calls-network__sum { display: none; } }
@media (prefers-reduced-motion: reduce) { [data-busy] .ax-tool-calls-network__track > span::after { display: none; } }
`;
