"use client";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, formatDuration, roveKeys, type Tone } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, moveIndex, useControllable, useWidth } from "../lib/core";
import { CodeBlock } from "./code-block";

export type AccessCall = {
  id: string;
  status: "running" | "done" | "failed";
  input: unknown;
  output?: unknown;
  error?: string;
  /** When it was made, in ms from the start of the run */
  at?: number;
  /** How long it took, in ms */
  duration?: number;
  /** A call that was run again from here */
  replay?: boolean;
};
export type AccessTool = { id: string; name: string; icon?: ReactNode; description?: string };
/** A tool an agent has access to; its name and icon come from the map's `tools` when they're there */
export type AgentTool = { id: string; name?: string; icon?: ReactNode; description?: string; /** Oldest first */ calls?: AccessCall[] };
export type MapAgent = {
  id: string;
  name: string;
  model?: string;
  /** A photo instead of its pixel mark */
  avatar?: string;
  status: "queued" | "running" | "waiting" | "done" | "failed";
  task?: string;
  tools: AgentTool[];
};
export type ToolAccessMapProps = {
  agents: MapAgent[];
  /** Every tool of the run in the order they're laid out, the first half on the left; the agents' tools together by default */
  tools?: AccessTool[];
  /** Controlled id of the agent on the map */
  agent?: string;
  defaultAgent?: string;
  onAgentChange?: (id: string) => void;
  /** Replay was pressed; the input is the call's own or what it was changed to */
  onReplay?: (call: AccessCall, input: unknown, tool: AccessTool, agent: MapAgent) => void;
  /** Formats when a call was made */
  formatTime?: (ms: number) => string;
  title?: string;
  className?: string;
};

const STATUS: Record<MapAgent["status"], [string, Tone]> = { queued: ["Queued", "gray"], running: ["Running", "blue"], waiting: ["Needs you", "amber"], done: ["Done", "green"], failed: ["Failed", "red"] };
const CALL: Record<AccessCall["status"], [string, Tone]> = { running: ["Running", "blue"], done: ["Done", "green"], failed: ["Failed", "red"] };
const CARD = 54, GAP = 12, HUB = 118;
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const pretty = (v: unknown) => { if (typeof v === "string") return v; try { return JSON.stringify(v, null, 2) ?? "undefined"; } catch { return String(v); } };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function ToolAccessMap({ agents, tools, agent: agentProp, defaultAgent, onAgentChange, onReplay, formatTime = clock, title = "Tool access", className }: ToolAccessMapProps) {
  const uid = useId();
  const [picked, setPicked] = useControllable<string>(agentProp, defaultAgent ?? agents[0]?.id ?? "", onAgentChange);
  const agent = agents.find((a) => a.id === picked) ?? agents[0];
  const [openId, setOpenId] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box, 720), wide = width >= 540;

  const all = useMemo(() => {
    const seen = new Map<string, AccessTool>();
    for (const t of tools ?? agents.flatMap((a) => a.tools)) if (!seen.has(t.id)) seen.set(t.id, { ...t, name: t.name ?? t.id });
    // A tool only an agent names still belongs on the map
    for (const t of agents.flatMap((a) => a.tools)) if (!seen.has(t.id)) seen.set(t.id, { ...t, name: t.name ?? t.id });
    return [...seen.values()];
  }, [agents, tools]);
  const access = new Map(agent?.tools.map((t) => [t.id, t.calls ?? []] as const));
  const open = openId !== null && access.get(openId)?.length ? all.find((t) => t.id === openId) : undefined;
  const calls = [...access.values()].flat(), running = calls.filter((c) => c.status === "running").length, failed = calls.filter((c) => c.status === "failed").length;

  const back = () => { const id = openId; setOpenId(null); requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-tool="${CSS.escape(id ?? "")}"]`)?.focus()); };
  const pick = (id: string) => { setPicked(id); setOpenId(null); };

  // First half on the left, the rest on the right; both columns are centered on the agent
  const half = Math.ceil(all.length / 2), tall = (n: number) => n * (CARD + GAP) - GAP;
  const height = Math.max(tall(half), HUB) + 40, cw = Math.min(190, (width - 40) * 0.29), hub = Math.min(200, (width - 40) * 0.3);
  const spot = (i: number) => { const right = i >= half, n = right ? all.length - half : half, row = right ? i - half : i, y = (height - tall(n)) / 2 + row * (CARD + GAP); return { right, x: right ? width - 20 - cw : 20, y, port: height / 2 + (row - (n - 1) / 2) * Math.min(13, (HUB - 36) / Math.max(1, n - 1)) }; };

  return (
    <section className={cx("ax ax-card ax-tool-access-map", className)} aria-label={title}>
      <Styles id="tool-access-map" css={css} /><AgentStyles />
      <header>
        <b className="ax-cut">{title}</b>
        {running > 0 && <Tag tone="blue">{running} running</Tag>}
        <span className="ax-num ax-muted ax-tool-access-map__counts"><span>{access.size}/{all.length} tools</span><span>{plural(calls.length, "call")}</span>{failed > 0 && <span data-bad>{failed} failed</span>}</span>
        <Live>{agent ? `${agent.name}: ${plural(calls.length, "call")}, ${running} running, ${failed} failed` : ""}</Live>
      </header>
      {agents.length > 1 && (
        <div role="tablist" aria-label="Agents" className="ax-tool-access-map__tabs" onKeyDown={(e) => {
          const next = moveIndex(e.key, agents.findIndex((a) => a.id === agent.id), agents.length, true);
          if (next === null || /Up|Down/.test(e.key)) return;
          e.preventDefault(); pick(agents[next].id); e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
        }}>
          {agents.map((a) => <button key={a.id} type="button" role="tab" id={`${uid}-${a.id}`} aria-controls={`${uid}-panel`} aria-selected={a.id === agent.id} tabIndex={a.id === agent.id ? 0 : -1} onClick={() => pick(a.id)}><Face agent={a} size={14} /><span className="ax-cut">{a.name}</span></button>)}
        </div>
      )}
      <div ref={box} id={`${uid}-panel`} role={agents.length > 1 ? "tabpanel" : "group"} aria-label={agent ? `Tools of ${agent.name}` : title} className="ax-tool-access-map__stage" onKeyDown={(e) => { if (e.key === "Escape" && open) { e.preventDefault(); back(); } }}>
        {!agent ? <p className="ax-muted ax-tool-access-map__empty">No agents yet.</p> : (
          <div className="ax-tool-access-map__map" data-wide={wide || undefined} style={wide ? { height } : undefined} inert={!!open}>
            {wide && <svg width={width} height={height} aria-hidden="true">
              {all.map((t, i) => {
                const s = spot(i), x1 = width / 2 + (s.right ? hub / 2 : -hub / 2), x2 = s.right ? s.x : s.x + cw, y2 = s.y + CARD / 2, m = (x1 + x2) / 2, d = `M${x1} ${s.port}C${m} ${s.port} ${m} ${y2} ${x2} ${y2}`, mine = access.get(t.id);
                return <g key={t.id}><path d={d} className="ax-tool-access-map__off" />{mine && <path key={agent.id} d={d} pathLength={1} className="ax-tool-access-map__on" />}{mine?.some((c) => c.status === "running") && <path d={d} pathLength={1} className="ax-tool-access-map__glint" />}</g>;
              })}
            </svg>}
            <div className="ax-tool-access-map__hub" style={wide ? { left: (width - hub) / 2, top: (height - HUB) / 2, width: hub, height: HUB } : undefined}>
              <div key={agent.id}><span className="ax-tool-access-map__who"><Face agent={agent} size={22} /><span className="ax-cut"><b title={agent.name}>{agent.name}</b><small className="ax-cut">{agent.model ?? "Agent"}</small></span></span>
                <p title={agent.task}>{agent.task}</p><Tag tone={STATUS[agent.status][1]}>{STATUS[agent.status][0]}</Tag></div>
            </div>
            <ul aria-label="Tools">
              {all.map((t, i) => {
                const mine = access.get(t.id), s = spot(i), busy = mine?.some((c) => c.status === "running"), last = mine?.at(-1), bad = mine?.filter((c) => c.status === "failed").length ?? 0;
                const state = !mine ? "No access" : busy ? "Running" : last?.status === "failed" ? "Failed" : mine.length ? plural(mine.length, "call") : "Not used yet";
                return (
                  <li key={t.id} style={wide ? { left: s.x, top: s.y, width: cw } : undefined}>
                    <button type="button" data-tool={t.id} aria-disabled={!mine?.length || undefined} data-off={!mine || undefined} data-busy={busy || undefined} title={t.description ? `${t.name}: ${t.description}` : t.name} onClick={() => mine?.length && setOpenId(t.id)}
                      aria-label={`${t.name}, ${state}${mine?.length && (busy || last?.status === "failed") ? `, ${plural(mine.length, "call")}` : ""}${bad ? `, ${bad} failed` : ""}`}>
                      <span className="ax-tool-access-map__icon">{t.icon ?? <Mark name={t.name} size={26} />}</span>
                      <span className="ax-tool-access-map__name"><span className="ax-cut">{t.name}</span><small className="ax-num ax-cut">{busy || last?.status === "failed" ? <Tag tone={busy ? "blue" : "red"}>{state}</Tag> : state}{busy || last?.status === "failed" ? <em>{mine!.length}</em> : null}</small></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {open && agent && <Calls key={`${agent.id}/${open.id}`} tool={open} agent={agent} calls={access.get(open.id)!} onBack={back} onReplay={onReplay} formatTime={formatTime} />}
      </div>
    </section>
  );
}

const Face = ({ agent, size }: { agent: MapAgent; size: number }) => (agent.avatar ? <img src={agent.avatar} alt="" width={size} height={size} style={{ borderRadius: "50%", objectFit: "cover", flex: "none" }} /> : <PixelMark id={agent.id} color="blue" size={size} active={agent.status === "running"} />);

function Calls({ tool, agent, calls, onBack, onReplay, formatTime }: { tool: AccessTool; agent: MapAgent; calls: AccessCall[]; onBack: () => void; onReplay: ToolAccessMapProps["onReplay"]; formatTime: (ms: number) => string }) {
  const [id, setId] = useState(calls.at(-1)!.id);
  const [draft, setDraft] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const count = useRef(calls.length);
  const call = calls.find((c) => c.id === id) ?? calls.at(-1)!;
  useEffect(() => { list.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus({ preventScroll: true }); }, []);
  // A replay comes in as a new call: show it
  useEffect(() => { if (calls.length > count.current && calls.at(-1)!.replay) setId(calls.at(-1)!.id); count.current = calls.length; }, [calls]);
  const show = (next: string) => { setId(next); setDraft(null); setWrong(null); };
  const run = () => {
    if (draft === null) return;
    let input: unknown = draft;
    if (typeof call.input !== "string") try { input = JSON.parse(draft); } catch (e) { setWrong(`This isn't valid JSON: ${(e as Error).message}`); return; }
    setDraft(null); setWrong(null);
    onReplay?.(call, input, tool, agent);
  };
  return (
    <div className="ax-tool-access-map__calls" role="region" aria-label={`Calls of ${tool.name}`}>
      <div className="ax-tool-access-map__bar"><AxButton square aria-label="Back to the map" onClick={onBack}><Icon name="left" size={15} /></AxButton><span className="ax-tool-access-map__icon">{tool.icon ?? <Mark name={tool.name} size={22} />}</span><b className="ax-cut">{tool.name}</b><span className="ax-muted ax-cut">{tool.description ?? agent.name}</span></div>
      <div className="ax-tool-access-map__split">
        <ul ref={list} aria-label="Calls" onKeyDown={roveKeys(list, "y")}>
          {calls.map((c, i) => <li key={c.id}><button type="button" data-rove tabIndex={c.id === call.id ? 0 : -1} aria-current={c.id === call.id || undefined} onClick={() => show(c.id)} onFocus={() => c.id !== call.id && show(c.id)}>
            <Icon name={c.status === "done" ? "check" : c.status === "failed" ? "alert" : "refresh"} size={13} className={`ax-tool-access-map__${c.status}`} /><span className="ax-num">{c.at !== undefined ? formatTime(c.at) : `Call ${i + 1}`}</span>{c.replay && <Tag>Replay</Tag>}<span className="ax-num ax-muted">{c.status === "running" ? "Running" : c.duration !== undefined ? formatDuration(c.duration) : CALL[c.status][0]}</span></button></li>)}
        </ul>
        <div className="ax-tool-access-map__call" key={call.id}>
          <div className="ax-tool-access-map__row"><Tag tone={CALL[call.status][1]}>{CALL[call.status][0]}</Tag>{call.duration !== undefined && <span className="ax-muted ax-num">{formatDuration(call.duration)}</span>}
            {onReplay && draft === null && <span><AxButton onClick={() => setDraft(pretty(call.input))}><Icon name="pencil" size={13} /> Edit input</AxButton><AxButton tone="secondary" disabled={call.status === "running"} onClick={() => onReplay(call, call.input, tool, agent)}><Icon name="refresh" size={13} /> Replay</AxButton></span>}</div>
          <h4>Input</h4>
          {draft === null ? <CodeBlock code={pretty(call.input)} language={typeof call.input === "string" ? "text" : "json"} /> : (
            <div className="ax-tool-access-map__edit">
              <textarea autoFocus aria-label="Input" aria-invalid={!!wrong || undefined} spellCheck={false} rows={Math.min(12, Math.max(3, draft.split("\n").length))} value={draft} onChange={(e) => { setDraft(e.target.value); setWrong(null); }} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); } else if (e.key === "Escape") { e.stopPropagation(); setDraft(null); setWrong(null); } }} />
              {wrong && <p role="alert">{wrong}</p>}
              <span><AxButton onClick={() => { setDraft(null); setWrong(null); }}>Cancel</AxButton><AxButton tone="primary" onClick={run}>Run <kbd>⌘↵</kbd></AxButton></span>
            </div>
          )}
          <h4>{call.status === "failed" ? "Error" : "Output"}</h4>
          {call.status === "running" ? <p className="ax-muted ax-shimmer">Waiting for the result</p> : call.status === "failed" ? <p className="ax-tool-access-map__error">{call.error ?? "The call failed."}</p> : call.output === undefined ? <p className="ax-muted">Nothing came back.</p> : <CodeBlock code={pretty(call.output)} language={typeof call.output === "string" ? "text" : "json"} />}
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-tool-access-map { width: 100%; container-type: inline-size; overflow: hidden; --used: var(--ui-tamc-used, color-mix(in srgb, var(--x-blue) 38%, var(--x-surface))); --off: var(--ui-tamc-off, var(--x-border2)); --glint: var(--ui-tamc-glint, var(--x-blue)); }
.ax-tool-access-map header { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 16px; } .ax-tool-access-map header b { flex: 1; font-weight: 600; } .ax-tool-access-map__counts { display: flex; gap: 12px; font-size: 12px; white-space: nowrap; } .ax-tool-access-map__counts > span { min-width: 5ch; text-align: right; } .ax-tool-access-map__counts [data-bad] { color: var(--x-danger); }
.ax-tool-access-map__tabs { display: flex; gap: 4px; padding: 0 12px 10px; overflow-x: auto; scrollbar-width: none; } .ax-tool-access-map__tabs button { display: flex; align-items: center; gap: 7px; flex: none; max-width: 180px; height: 28px; padding: 0 10px; border-radius: var(--x-r); color: var(--x-muted); font-size: 12.5px; transition: background-color .15s, color .15s; } .ax-tool-access-map__tabs button:is(:hover, [aria-selected="true"]) { background: var(--x-subtle); color: var(--x-ink); } .ax-tool-access-map__tabs [aria-selected="true"] { font-weight: 500; }
.ax-tool-access-map__stage { display: grid; border-top: 1px solid var(--x-border); background: color-mix(in srgb, var(--x-subtle) 55%, var(--x-surface)); overflow: hidden; } .ax-tool-access-map__stage > * { grid-area: 1 / 1; min-width: 0; } .ax-tool-access-map__empty { padding: 32px; text-align: center; }
.ax-tool-access-map__map { position: relative; padding: 14px; } .ax-tool-access-map__map[data-wide] { padding: 0; } .ax-tool-access-map__map > svg { position: absolute; inset: 0; } .ax-tool-access-map__map path { fill: none; stroke-width: 1.75; stroke-linecap: round; }
.ax-tool-access-map__off { stroke: var(--off); stroke-dasharray: 3 5; } .ax-tool-access-map__on { stroke: var(--used); stroke-dasharray: 1; animation: ax-tool-access-map-draw .6s var(--x-ease); } .ax-tool-access-map__glint { stroke: var(--glint); stroke-dasharray: .25 1.25; animation: ax-tool-access-map-run 1.5s linear infinite; }
.ax-tool-access-map__hub { padding: 12px 13px; border-radius: 14px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 2px 8px color-mix(in srgb, var(--x-ink) 7%, transparent); overflow: hidden; } [data-wide] .ax-tool-access-map__hub { position: absolute; } .ax-tool-access-map__hub > div { animation: ax-in .35s var(--x-ease); }
.ax-tool-access-map__hub p { height: 36px; margin: 6px 0 7px; font-size: 12px; line-height: 18px; color: var(--x-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; } .ax-tool-access-map__who { display: flex; align-items: center; gap: 9px; line-height: 16px; } .ax-tool-access-map__who b { font-weight: 600; } .ax-tool-access-map__who small { display: block; font-size: 11.5px; color: var(--x-muted); }
.ax-tool-access-map__map[data-wide] li { position: absolute; } .ax-tool-access-map__map:not([data-wide]) ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
.ax-tool-access-map li > [data-tool] { display: flex; align-items: center; gap: 9px; width: 100%; height: ${CARD}px; padding: 0 10px; border-radius: 11px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); transition: box-shadow .2s, opacity .35s, filter .35s; } .ax-tool-access-map [data-tool]:not([aria-disabled]):hover { box-shadow: 0 0 0 1px var(--x-border2), 0 2px 8px color-mix(in srgb, var(--x-ink) 8%, transparent); } .ax-tool-access-map [data-tool][aria-disabled] { cursor: default; } .ax-tool-access-map [data-tool][data-busy] { box-shadow: 0 0 0 1.5px var(--used); } .ax-tool-access-map [data-tool][data-off] { opacity: var(--ui-tamc-dim, .5); filter: grayscale(1); }
.ax-tool-access-map__icon { display: grid; place-items: center; min-width: 22px; flex: none; } .ax-tool-access-map__name { min-width: 0; flex: 1; font-weight: 500; line-height: 18px; } .ax-tool-access-map__name > span { display: block; } .ax-tool-access-map__name small { display: flex; align-items: center; justify-content: space-between; gap: 6px; height: 18px; font-size: 11.5px; font-weight: 400; color: var(--x-muted); } .ax-tool-access-map__name small .ax-tag { height: 17px; padding: 0 5px; font-size: 11px; line-height: 17px; } .ax-tool-access-map__name em { font-style: normal; }
.ax-tool-access-map__calls { z-index: 1; margin: 8px; border-radius: 12px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 6px 20px color-mix(in srgb, var(--x-ink) 10%, transparent); animation: ax-tool-access-map-slide .32s var(--x-ease); } .ax-tool-access-map__bar { display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 12px 0 8px; border-bottom: 1px solid var(--x-border); } .ax-tool-access-map__bar b { font-weight: 600; flex-shrink: 0; max-width: 60%; }
.ax-tool-access-map__split { display: grid; grid-template-columns: 190px minmax(0, 1fr); } .ax-tool-access-map__split > ul { padding: 8px; border-right: 1px solid var(--x-border); max-height: 420px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-tool-access-map__split li button { display: flex; align-items: center; gap: 7px; width: 100%; height: 30px; padding: 0 8px; border-radius: var(--x-r); font-size: 12px; } .ax-tool-access-map__split li button:is(:hover, [aria-current]) { background: var(--x-subtle); } .ax-tool-access-map__split li button > :last-child { margin-left: auto; white-space: nowrap; } .ax-tool-access-map__split li .ax-tag { height: 17px; padding: 0 5px; font-size: 11px; }
.ax-tool-access-map__split svg { flex: none; } .ax-tool-access-map__done { color: var(--x-green); } .ax-tool-access-map__failed { color: var(--x-danger); } .ax-tool-access-map__running { color: var(--x-blue); animation: ax-spin 1.4s linear infinite; }
.ax-tool-access-map__call { padding: 12px 14px 14px; animation: ax-in .25s var(--x-ease); } .ax-tool-access-map__call h4 { margin: 12px 0 6px; font-size: 12px; font-weight: 500; color: var(--x-muted); } .ax-tool-access-map__call p { margin: 0; font-size: 12.5px; } .ax-tool-access-map__row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 28px; font-size: 12px; } .ax-tool-access-map__row > span:last-child:not(.ax-muted, .ax-tag) { display: flex; gap: 4px; margin-left: auto; }
.ax-tool-access-map__call .ax-tool-access-map__error { padding: 9px 11px; border-radius: var(--x-r); color: var(--x-danger); background: color-mix(in srgb, var(--x-red) 9%, transparent); overflow-wrap: anywhere; }
.ax-tool-access-map__edit textarea { display: block; width: 100%; padding: 10px 12px; border: 0; border-radius: 9px; resize: vertical; color: inherit; background: var(--x-surface); box-shadow: inset 0 0 0 1px var(--x-border2); font: 12px/19px var(--x-mono); } .ax-tool-access-map__edit textarea:focus { outline: 0; box-shadow: inset 0 0 0 1.5px var(--x-blue); } .ax-tool-access-map__edit [role="alert"] { margin-top: 6px; color: var(--x-danger); } .ax-tool-access-map__edit > span { display: flex; justify-content: flex-end; gap: 6px; margin-top: 8px; } .ax-tool-access-map__edit kbd { font: inherit; font-size: 11px; opacity: .65; }
@keyframes ax-tool-access-map-draw { from { stroke-dashoffset: 1; } }
@keyframes ax-tool-access-map-run { from { stroke-dashoffset: .25; } to { stroke-dashoffset: -1.25; } }
@keyframes ax-tool-access-map-slide { from { opacity: 0; transform: translateX(28px); } }
@container (max-width: 539px) { .ax-tool-access-map__split { grid-template-columns: minmax(0, 1fr); } .ax-tool-access-map__split > ul { max-height: 132px; border-right: 0; border-bottom: 1px solid var(--x-border); } }
@container (max-width: 420px) { .ax-tool-access-map__counts > :first-child { display: none; } .ax-tool-access-map header { padding: 0 14px; } }
@media (prefers-reduced-motion: reduce) { .ax-tool-access-map__glint { display: none; } }
`;
