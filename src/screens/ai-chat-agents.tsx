"use client";

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "../components/button";
import { clamp, curve, Dot, formatDuration, PixelMark, toneColor, useBoxes, type Tone } from "../lib/agent";
import { cx, Icon, Live, Styles, useLatest, useWidth } from "../lib/core";
import { appNav, AppShell, EmptyState, Loading, PageHeader, Skeleton, Spinner, type ShellChat } from "../lib/shell";
import { ThreadComposer, ThreadLog, ThreadMessages, ThreadSkeleton, useThreadPlayer } from "./agent-thread";
import { ChatSplit } from "./ai-chat-connection";

/*
 * AI Chat / Agent Run – a narrow chat beside the agents that work on your prompt. One that gets stuck says so in the
 * chat and on its card; either answer moves both on.
 */

export type AgentRunChatScreenProps = {
  /** The prompt the screen opens with; the sample plays it. Empty starts with the team idle */
  prompt?: string;
  onPrompt?: (prompt: string) => void;
  /** A block was answered, in the chat or on the card: ids of the agent, the block and the action */
  onResolve?: (agent: string, block: string, action: string) => void;
  /** The chats in the sidebar */
  chats?: ShellChat[];
  loading?: boolean;
  /** No run yet */
  empty?: boolean;
  /** Workspace name in the sidebar */
  workspace?: string;
  onNavigate?: (label: string) => void;
  className?: string;
};

type Block = { id: string; tone: "wait" | "error"; title: string; text: string; actions: { id: string; label: string; short: string }[] };
type Step = { label: string; state: "running" | "done" | "failed" | "stopped"; ms?: number };
type Member = { id: string; name: string; role: string; color: string; state: "idle" | "working" | "waiting" | "failed" | "done"; doing: string; steps: Step[]; block?: Block };
const STATE: Record<Member["state"], { label: string; tone: Tone }> = { idle: { label: "Idle", tone: "gray" }, working: { label: "Working", tone: "blue" }, waiting: { label: "Needs you", tone: "amber" }, failed: { label: "Failed", tone: "red" }, done: { label: "Done", tone: "green" } };
const PROMPT = "Prepare the Q4 board report: revenue, hiring and the three biggest risks.";
const CHATS: ShellChat[] = [{ id: "run", title: "Q4 board report" }, { id: "q3", title: "Q3 board report" }, { id: "risks", title: "Risk list for the audit" }];
const member = (id: string, name: string, role: string, color: string): Member => ({ id, name, role, color, state: "idle", doing: "Waits for work", steps: [] });
const TEAM: Member[] = [member("lead", "Lead", "Splits the work and checks it", "blue"), member("numbers", "Numbers", "Pulls revenue and costs", "teal"), member("people", "People", "Counts hires and leavers", "pink"), member("charts", "Charts", "Draws the figures", "orange"), member("writer", "Writer", "Writes the pages", "purple")];
const BLOCKS: Record<string, Block & { agent: string }> = {
  ledger: { agent: "numbers", id: "ledger", tone: "wait", title: "NetSuite isn’t connected", text: "Without it the report has revenue, but no costs.", actions: [{ id: "connect", label: "Connect NetSuite", short: "Connect" }, { id: "skip", label: "Go on without costs", short: "Skip" }] },
  export: { agent: "charts", id: "export", tone: "error", title: "The chart export timed out", text: "Two of three charts are done. The hiring chart stopped after 60 seconds.", actions: [{ id: "retry", label: "Try the chart again", short: "Retry" }, { id: "skip", label: "Leave the chart out", short: "Skip" }] },
};

type Stuck = { team: Member[]; picked: Record<string, string>; resolve: (block: string, action: string) => void };
const StuckContext = createContext<Stuck>({ team: TEAM, picked: {}, resolve: () => {} });
/** The block in the chat, with its actions in full words */
function ChatBlock({ id, run }: { id: string; run: string }) {
  const { team, picked, resolve } = useContext(StuckContext);
  const b = BLOCKS[id], agent = team.find((m) => m.id === b.agent)!, choice = picked[`${run}:${id}`], open = !choice && agent.block?.id === id;
  return (
    <div className="ax-ai-chat-agents-block" data-tone={open ? b.tone : undefined}>
      <p><PixelMark id={agent.id} color={agent.color} size={14} /><b>{agent.name}</b><span className="ax-muted">{open ? (b.tone === "error" ? "failed" : "needs you") : "was stuck"}</span></p>
      <p><b>{b.title}.</b> {b.text}</p>
      {choice ? <p className="ax-muted"><Icon name="check" size={13} />{b.actions.find((a) => a.id === choice)?.label}</p> : <Actions block={b} disabled={!open} onPick={(a) => resolve(id, a)} />}
    </div>
  );
}
const Actions = ({ block, short, disabled, onPick }: { block: Block; short?: boolean; disabled?: boolean; onPick: (action: string) => void }) => (
  <div className="ax-ai-chat-agents-actions" role="group" aria-label={block.title}>{block.actions.map((a, i) => <Button key={a.id} size="sm" variant={i ? "secondary" : "primary"} disabled={disabled} aria-label={a.label} onClick={() => onPick(a.id)}>{short ? a.short : a.label}</Button>)}</div>
);

export function AgentRunChatScreen({ prompt = PROMPT, onPrompt, onResolve, chats = CHATS, loading, empty, workspace = "AgentUI", onNavigate, className }: AgentRunChatScreenProps) {
  const player = useThreadPlayer([]);
  const [team, setTeam] = useState(TEAM);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const run = useRef(0), waiting = useRef(new Map<string, (action: string) => void>());
  const needs = team.filter((m) => m.block);

  const start = (text: string) => {
    const me = ++run.current;
    waiting.current.clear();
    setTeam(TEAM);
    const set = (id: string, change: Partial<Member>) => { if (run.current === me) setTeam((l) => l.map((m) => (m.id === id ? { ...m, ...change } : m))); };
    player.play(async (p) => {
      const step = async (id: string, label: string, ms: number, fail?: boolean) => {
        const put = (s: Step) => { if (run.current === me) setTeam((l) => l.map((m) => (m.id === id ? { ...m, state: "working", doing: label, steps: [...m.steps.filter((x) => x.label !== label), s] } : m))); };
        put({ label, state: "running" }); await p.wait(ms); put({ label, state: fail ? "failed" : "done", ms });
      };
      const done = (id: string, doing: string) => set(id, { state: "done", doing });
      const stuck = (id: string) => {
        const { agent, ...block } = BLOCKS[id];
        set(agent, { block, state: block.tone === "error" ? "failed" : "waiting", doing: block.title });
        p.add({ kind: "node", id: `${me}:${id}`, node: <ChatBlock id={id} run={`${me}`} /> });
        return new Promise<string>((go) => waiting.current.set(id, go)).then((action) => { set(agent, { block: undefined, state: "working", doing: "Goes on" }); return action; });
      };
      p.ask(text);
      await p.wait(500);
      await step("lead", "Read the prompt and last quarter’s report", 900);
      await step("lead", "Split the work into four parts", 700);
      await p.say("I’ve split this into four parts. Numbers and People collect the figures, Charts draws them, and Writer puts the pages together.");
      set("lead", { doing: "Waits for the parts" });
      const people = (async () => { await step("people", "Counted 14 hires and 3 leavers", 2600); await step("people", "Compared with the plan", 1500); done("people", "4 more hires than planned"); })();
      await step("numbers", "Pulled revenue from Stripe", 1700);
      await step("numbers", "Looked for costs in NetSuite", 1000);
      const costs = (await stuck("ledger")) === "connect";
      await step("numbers", costs ? "Pulled costs from NetSuite" : "Left the costs out", 1500);
      done("numbers", costs ? "Revenue and costs are in" : "Revenue is in, without costs");
      await people;
      await p.say(costs ? "The figures are complete: revenue grew 18%, costs 9%. On to the charts." : "I’ll note in the report that costs are missing. On to the charts.");
      await step("charts", "Drew revenue by month", 1300);
      await step("charts", "Drew hiring against the plan", 1500, true);
      if ((await stuck("export")) === "retry") { await step("charts", "Drew hiring against the plan", 1700); done("charts", "3 charts are ready"); } else done("charts", "2 charts, hiring left out");
      await step("writer", "Wrote revenue and hiring", 1900);
      await step("writer", "Wrote the three biggest risks", 1700);
      done("writer", "6 pages");
      await step("lead", "Checked every number against its source", 1500);
      done("lead", "The report is ready");
      await p.say(`The report is ready: 6 pages, ${costs ? "with" : "without"} costs. The biggest risk is that two customers make up 31% of revenue.`);
      p.add({ kind: "artifacts", names: ["board-report-q4.pdf"] });
    });
  };
  const resolve = (block: string, action: string) => {
    const go = waiting.current.get(block);
    if (!go) return;
    waiting.current.delete(block);
    setPicked((l) => ({ ...l, [`${run.current}:${block}`]: action }));
    onResolve?.(BLOCKS[block].agent, block, action);
    go(action);
  };
  const stop = () => { run.current++; waiting.current.clear(); player.stop(); setTeam((l) => l.map((m) => ({ ...m, block: undefined, state: m.state === "done" ? "done" : "idle", doing: m.state === "done" ? m.doing : "Stopped", steps: m.steps.map((s) => (s.state === "running" ? { ...s, state: "stopped" } : s)) }))); };
  const send = (text: string) => { onPrompt?.(text); start(text); };
  const first = useLatest(() => { player.setMessages([]); setPicked({}); start(prompt); });
  useEffect(() => { if (!loading && !empty && prompt.trim()) first.current(); }, [prompt, loading, empty, first]);

  const idle = !loading && !player.messages.length;
  return (
    <AppShell active={idle || loading ? undefined : "run"} defaultSidebarOpen={false} nav={appNav} chats={chats} sideCards={false} workspace={workspace} onNavigate={onNavigate} className={cx("ax-ai-chat-agents", className)}>
      <Styles id="ai-chat-agents" css={css} />
      <PageHeader title={loading ? <Skeleton width={140} height={11} line={20} /> : idle ? "New run" : "Q4 board report"} />
      <StuckContext value={{ team, picked, resolve }}>
        <ChatSplit label="Agents" waiting={needs.length ? "side" : null} chat={<>
          {idle ? <div className="ax-agent-thread-none"><EmptyState bare icon={<PixelMark id="lead" color="blue" size={18} />} title="What should the team work on?" text="Lead splits the work, and you watch every agent beside the chat." action={<Button size="sm" variant="secondary" onClick={() => send(PROMPT)}>Prepare the board report</Button>} /></div>
            : <ThreadLog key={loading ? "loading" : "chat"} busy={player.busy && !needs.length}>{loading ? <ThreadSkeleton /> : <ThreadMessages messages={player.messages} agent={{ id: "lead", name: "Lead", color: "blue" }} onOpenArtifact={() => onNavigate?.("Files")} />}</ThreadLog>}
          <div className="ax-agent-thread-foot"><ThreadComposer plain onSend={send} streaming={player.busy} onStop={stop} disabled={loading} placeholder="Give the team a task" /></div>
        </>}>
          <Canvas team={team} loading={loading} title={idle ? "The team is idle" : "Q4 board report"} idle={idle} resolve={resolve} />
        </ChatSplit>
      </StuckContext>
      <Live>{needs.map((m) => `${m.name}: ${m.block!.title}`).join(". ")}</Live>
    </AppShell>
  );
}

/* ---------- Canvas ---------- */

type View = { x: number; y: number; k: number };
function Canvas({ team, loading, title, idle, resolve }: { team: Member[]; loading?: boolean; title: string; idle: boolean; resolve: (block: string, action: string) => void }) {
  const box = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null);
  const width = useWidth(box, 800), phone = width < 560;
  const [view, setView] = useState<View>({ x: 24, y: 72, k: 1 });
  const [glide, setGlide] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [focused, setFocused] = useState("lead");
  const moved = useRef(false), drag = useRef<{ x: number; y: number; from: View } | null>(null), last = useRef(team[1]?.id);
  const boxes = useBoxes(body, [team, phone, loading]);
  const [lead, ...others] = team, open = loading ? undefined : team.find((m) => m.id === openId);
  const needs = team.filter((m) => m.block), done = others.filter((m) => m.state === "done").length;

  const fit = () => {
    const outer = box.current, inner = body.current;
    if (!outer || !inner || !inner.offsetWidth) return;
    const k = clamp(Math.min((outer.clientWidth - 40) / inner.offsetWidth, (outer.clientHeight - 130) / inner.offsetHeight), 0.4, 1);
    moved.current = false;
    setView({ k, x: (outer.clientWidth - inner.offsetWidth * k) / 2, y: 72 + Math.max(0, (outer.clientHeight - 130 - inner.offsetHeight * k) / 3) });
  };
  const latest = useLatest(fit);
  useEffect(() => {
    if (phone || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => { if (!moved.current) latest.current(); });
    if (box.current) observer.observe(box.current);
    if (body.current) observer.observe(body.current);
    return () => observer.disconnect();
  }, [phone, latest]);
  const zoom = (by: number, cx?: number, cy?: number) => { const el = box.current; if (!el) return; moved.current = true; setView((v) => { const k = clamp(v.k * by, 0.4, 1.6), x = cx ?? el.clientWidth / 2, y = cy ?? el.clientHeight / 2; return { k, x: x - ((x - v.x) / v.k) * k, y: y - ((y - v.y) / v.k) * k }; }); };
  const zoomed = useLatest(zoom);
  useEffect(() => {
    const el = box.current;
    if (!el || phone) return;
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest(".ax-ai-chat-agents-steps")) return;
      e.preventDefault(); setGlide(false);
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomed.current(Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
      else { moved.current = true; setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY })); }
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [phone, zoomed]);
  // A card that gets stuck out of sight comes into view
  const stuck = needs.map((m) => m.id).join();
  useEffect(() => {
    const outer = box.current, card = stuck && outer?.querySelector<HTMLElement>(`[data-node="${stuck.split(",")[0]}"]`)?.closest("li");
    if (!outer || !card) return;
    const a = outer.getBoundingClientRect(), b = card.getBoundingClientRect();
    if (phone) { if (b.bottom > a.bottom || b.top < a.top) outer.scrollTop += b.top - a.top - 60; return; }
    const dx = b.left < a.left ? a.left - b.left + 24 : b.right > a.right ? a.right - b.right - 24 : 0, dy = b.top < a.top + 50 ? a.top + 60 - b.top : b.bottom > a.bottom ? a.bottom - b.bottom - 60 : 0;
    if (moved.current && (dx || dy)) { setGlide(true); setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy })); }
  }, [stuck, phone]);

  const focus = (id: string) => { setFocused(id); body.current?.querySelector<HTMLElement>(`[data-node="${id}"]`)?.focus({ preventScroll: !phone }); };
  const keys = (e: KeyboardEvent) => {
    const id = (e.target as HTMLElement).dataset?.node;
    if (!id) return;
    const i = others.findIndex((m) => m.id === id);
    const to = e.key === "ArrowUp" && i >= 0 ? (phone && i > 0 ? others[i - 1].id : "lead") : e.key === "ArrowDown" ? (i < 0 ? (phone ? others[0].id : last.current) : phone ? others[i + 1]?.id : undefined) : e.key === "ArrowRight" && i >= 0 ? others[i + 1]?.id : e.key === "ArrowLeft" && i >= 0 ? others[i - 1]?.id : undefined;
    if (!to) return;
    e.preventDefault();
    if (i >= 0) last.current = id;
    focus(to);
  };
  const close = () => { const id = openId; setOpenId(null); if (id) focus(id); };
  const pointer = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => { if (phone || e.button || (e.target as Element).closest("button, .ax-ai-chat-agents-steps, .ax-ai-chat-agents-stuck")) return; e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, from: view }; setGlide(false); },
    onPointerMove: (e: PointerEvent) => { const d = drag.current; if (!d) return; moved.current = true; setView({ ...d.from, x: d.from.x + e.clientX - d.x, y: d.from.y + e.clientY - d.y }); },
    onPointerUp: () => { drag.current = null; }, onPointerCancel: () => { drag.current = null; },
  };
  const card = (m: Member) => {
    const s = STATE[m.state];
    return loading ? <div className="ax-ai-chat-agents-card" data-node={m.id}><span className="ax-ai-chat-agents-top"><Skeleton width={24} height={24} radius={6} /><Skeleton width={70} height={10} line={20} /></span><Skeleton width="80%" height={9} line={18} /></div> : (
      <button type="button" data-node={m.id} data-state={m.state} tabIndex={focused === m.id ? 0 : -1} className="ax-ai-chat-agents-card" aria-expanded={openId === m.id} aria-label={`${m.name}, ${m.role}. ${s.label}: ${m.doing}`} onFocus={() => setFocused(m.id)} onClick={() => setOpenId(openId === m.id ? null : m.id)}>
        {m.block && <i key={m.block.id} className="ax-ai-chat-agents-ripple" aria-hidden="true" />}
        <span className="ax-ai-chat-agents-top"><PixelMark id={m.id} color={m.color} size={24} active={m.state === "working"} /><b className="ax-cut">{m.name}</b><span className="ax-ai-chat-agents-state"><Dot tone={s.tone} pulse={m.state === "working"} />{s.label}</span></span>
        <span className={cx("ax-ai-chat-agents-doing", m.state === "working" && "ax-shimmer")}>{m.state === "idle" ? m.role : m.doing}</span>
      </button>
    );
  };
  return (
    <div className="ax-ai-chat-agents-wrap">
      <div ref={box} className="ax-ai-chat-agents-canvas" data-phone={phone || undefined} aria-label="Agents" role="group" {...pointer} onKeyDown={(e) => { if (e.key === "Escape" && openId) { e.preventDefault(); e.stopPropagation(); close(); return; } keys(e); }} style={{ "--k": view.k, "--px": `${view.x}px`, "--py": `${view.y}px` } as CSSProperties}>
        <div ref={body} className="ax-ai-chat-agents-body" data-glide={glide || undefined} style={phone ? undefined : { transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <svg className="ax-ai-chat-agents-lines" aria-hidden="true">{boxes.lead && others.map((m) => {
            const a = boxes.lead, b = boxes[m.id];
            if (!b) return null;
            const d = phone ? `M${a.x + 14} ${a.y + a.h}V${b.y + b.h / 2 - 8}q0 8 8 8H${b.x}` : curve(a.x + a.w / 2, a.y + a.h, b.x + b.w / 2, b.y);
            return <g key={m.id} style={{ color: toneColor(m.color) }}><path d={d} data-state={loading ? undefined : m.state} />{m.state === "working" && !loading && <path d={d} pathLength="1" className="ax-ai-chat-agents-light" />}</g>;
          })}</svg>
          {loading ? <Loading label="Loading agents"><div className="ax-ai-chat-agents-lead">{card(lead)}</div><ul className="ax-ai-chat-agents-row">{others.map((m) => <li key={m.id}>{card(m)}</li>)}</ul></Loading> : <>
            <div className="ax-ai-chat-agents-lead">{card(lead)}</div>
            <ul className="ax-ai-chat-agents-row">{others.map((m) => <li key={m.id}>{card(m)}{m.block && <div className="ax-ai-chat-agents-stuck" data-tone={m.block.tone}><p><Icon name="alert" size={14} /><b>{m.block.title}</b></p><Actions block={m.block} short onPick={(a) => { resolve(m.block!.id, a); focus(m.id); }} /></div>}</li>)}</ul>
          </>}
        </div>
      </div>
      {!loading && <div className="ax-ai-chat-agents-float"><span className="ax-ai-chat-agents-pill"><b className="ax-cut">{title}</b>{!idle && <><i className="ax-shell-meter"><i style={{ width: `${(done / others.length) * 100}%` }} /></i><span className="ax-num ax-muted">{done} of {others.length}</span></>}</span>{needs.length > 0 && <button type="button" className="ax-ai-chat-agents-pill" data-needs onClick={() => focus(needs[0].id)}><Dot tone={needs[0].block!.tone === "error" ? "red" : "amber"} />{needs.length === 1 ? `${needs[0].name} needs you` : `${needs.length} need you`}</button>}</div>}
      {!phone && <div className="ax-ai-chat-agents-zoom" role="group" aria-label="Zoom"><button type="button" className="ax-shell-icon" aria-label="Zoom out" onClick={() => { setGlide(true); zoom(1 / 1.2); }}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.750" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg></button><button type="button" className="ax-num" aria-label={`Fit to view, now ${Math.round(view.k * 100)}%`} onClick={() => { setGlide(true); fit(); }}>{Math.round(view.k * 100)}%</button><button type="button" className="ax-shell-icon" aria-label="Zoom in" onClick={() => { setGlide(true); zoom(1.2); }}><Icon name="plus" /></button></div>}
      {open && <aside className="ax-ai-chat-agents-steps" aria-label={`Steps of ${open.name}`} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }}>
        <header><PixelMark id={open.id} color={open.color} size={20} active={open.state === "working"} /><span><b>{open.name}</b><small className="ax-cut">{open.role}</small></span><button type="button" className="ax-shell-icon" aria-label="Close steps" onClick={close}><Icon name="close" /></button></header>
        {open.steps.length ? <ol aria-live="polite">{open.steps.map((s) => <li key={s.label} data-state={s.state}><span>{s.state === "running" ? <Spinner size={13} /> : <Icon name={s.state === "done" ? "check" : s.state === "failed" ? "alert" : "stop"} size={13} />}</span><span className={s.state === "running" ? "ax-shimmer" : undefined}>{s.label}<span className="ax-sr">, {s.state}</span></span>{s.ms !== undefined && <small className="ax-num">{formatDuration(s.ms)}</small>}</li>)}</ol> : <p className="ax-muted">No steps yet. They show up here while {open.name} works.</p>}
        {open.block && <div className="ax-ai-chat-agents-stuck" data-tone={open.block.tone}><p><Icon name="alert" size={14} /><b>{open.block.title}</b></p><p>{open.block.text}</p><Actions block={open.block} onPick={(a) => resolve(open.block!.id, a)} /></div>}
      </aside>}
    </div>
  );
}

const css = /* css */ `
.ax-ai-chat-agents-wrap { position: relative; flex: 1; min-height: 0; overflow: hidden; container-type: inline-size; }
.ax-ai-chat-agents-canvas { position: absolute; inset: 0; overflow: hidden; cursor: grab; touch-action: none; background: radial-gradient(circle, var(--x-border2) calc(1px * var(--k)), transparent calc(1.2px * var(--k))) var(--px) var(--py) / calc(20px * var(--k)) calc(20px * var(--k)) color-mix(in srgb, var(--x-subtle) 55%, var(--x-surface)); } .ax-ai-chat-agents-canvas:active { cursor: grabbing; }
.ax-ai-chat-agents-canvas[data-phone] { overflow: hidden auto; cursor: auto; touch-action: auto; padding: 60px 14px 24px; --k: 1 !important; }
.ax-ai-chat-agents-body { position: absolute; top: 0; left: 0; width: max-content; transform-origin: 0 0; } .ax-ai-chat-agents-body[data-glide] { transition: transform .4s var(--x-ease); } [data-phone] > .ax-ai-chat-agents-body { position: relative; width: 100%; }
.ax-ai-chat-agents-lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; fill: none; } .ax-ai-chat-agents-lines path { stroke: var(--x-border2); stroke-width: 1.500; } .ax-ai-chat-agents-lines [data-state="working"] { stroke: color-mix(in srgb, currentColor 35%, var(--x-surface)); } .ax-ai-chat-agents-lines :is([data-state="waiting"], [data-state="failed"]) { stroke: var(--x-amber); stroke-dasharray: 4 4; } .ax-ai-chat-agents-lines [data-state="failed"] { stroke: var(--x-red); }
.ax-ai-chat-agents-lines .ax-ai-chat-agents-light { stroke: currentColor; stroke-width: 2.500; stroke-linecap: round; stroke-dasharray: .14 1.2; animation: ax-ai-chat-agents-run 1.5s ease-in infinite; }
.ax-ai-chat-agents-lead { position: relative; width: 260px; margin: 0 auto 64px; } .ax-ai-chat-agents-row { position: relative; display: flex; align-items: flex-start; gap: 20px; } .ax-ai-chat-agents-row > li { width: 212px; } [data-phone] .ax-ai-chat-agents-lead { width: 100%; margin-bottom: 14px; } [data-phone] .ax-ai-chat-agents-row { flex-direction: column; gap: 12px; padding-left: 34px; } [data-phone] .ax-ai-chat-agents-row > li { width: 100%; }
.ax-ai-chat-agents-card { position: relative; display: block; width: 100%; min-height: 84px; padding: 12px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); transition: box-shadow .16s; } button.ax-ai-chat-agents-card:hover { box-shadow: 0 0 0 1px var(--x-border2); } .ax-ai-chat-agents-card[aria-expanded="true"] { box-shadow: 0 0 0 1.5px var(--x-ink); } .ax-ai-chat-agents-card[data-state="waiting"] { box-shadow: 0 0 0 1.5px var(--x-amber); } .ax-ai-chat-agents-card[data-state="failed"] { box-shadow: 0 0 0 1.5px var(--x-red); }
.ax-ai-chat-agents-top { display: flex; align-items: center; gap: 8px; } .ax-ai-chat-agents-top b { flex: 1; font-weight: 600; } .ax-ai-chat-agents-state { display: flex; align-items: center; gap: 6px; flex: none; font-size: 12px; color: var(--x-muted); }
.ax-ai-chat-agents-doing { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 8px; font-size: 12px; line-height: 17px; } .ax-ai-chat-agents-doing:not(.ax-shimmer) { color: var(--x-muted); }
.ax-ai-chat-agents-ripple { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0; background: radial-gradient(circle at 50% 0, color-mix(in srgb, var(--x-amber) 30%, transparent), transparent 60%); animation: ax-ai-chat-agents-ripple 1.1s ease-out; } [data-state="failed"] > .ax-ai-chat-agents-ripple { background: radial-gradient(circle at 50% 0, color-mix(in srgb, var(--x-red) 30%, transparent), transparent 60%); }
.ax-ai-chat-agents-stuck { display: grid; gap: 9px; margin-top: 8px; padding: 10px 12px; border-radius: var(--x-rl); font-size: 12px; line-height: 17px; background: color-mix(in srgb, var(--x-amber) 13%, var(--x-surface)); cursor: auto; animation: ax-ai-chat-agents-drop .35s var(--x-ease); } .ax-ai-chat-agents-stuck[data-tone="error"] { background: color-mix(in srgb, var(--x-red) 11%, var(--x-surface)); } .ax-ai-chat-agents-stuck p:first-child { display: flex; gap: 6px; } .ax-ai-chat-agents-stuck svg { flex: none; margin-top: 1px; } .ax-ai-chat-agents-stuck b { font-weight: 500; }
.ax-ai-chat-agents-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.ax-ai-chat-agents-block { display: grid; gap: 8px; padding: 12px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); } .ax-ai-chat-agents-block[data-tone] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-amber) 65%, transparent); } .ax-ai-chat-agents-block[data-tone="error"] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-red) 60%, transparent); } .ax-ai-chat-agents-block > p:first-child { display: flex; align-items: center; gap: 7px; font-size: 12px; } .ax-ai-chat-agents-block > p.ax-muted { display: flex; align-items: center; gap: 6px; font-size: 12px; } .ax-ai-chat-agents-block b { font-weight: 500; }
.ax-ai-chat-agents-float { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; flex-wrap: wrap; gap: 8px; pointer-events: none; } .ax-ai-chat-agents-pill { display: flex; white-space: nowrap; align-items: center; gap: 9px; min-width: 0; height: 32px; padding: 0 12px; border-radius: 99px; font-size: 12px; background: var(--x-surface); box-shadow: var(--x-shadow); pointer-events: auto; } .ax-ai-chat-agents-pill b { font-weight: 500; } .ax-ai-chat-agents-pill .ax-shell-meter { width: 48px; margin: 0; } .ax-ai-chat-agents-pill .ax-shell-meter > i { transition: width .4s var(--x-ease); } .ax-ai-chat-agents-pill[data-needs]:hover { background: var(--x-subtle); }
.ax-ai-chat-agents-zoom { position: absolute; left: 12px; bottom: 12px; display: flex; align-items: center; padding: 2px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: var(--x-shadow); } .ax-ai-chat-agents-zoom > .ax-num { min-width: 44px; height: 28px; border-radius: var(--x-r); text-align: center; font-size: 12px; color: var(--x-muted); }
.ax-ai-chat-agents-steps { position: absolute; top: 8px; right: 8px; bottom: 8px; width: min(320px, calc(100% - 16px)); padding: 14px; overflow: hidden auto; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-pop); animation: ax-ai-chat-agents-slide .3s var(--x-ease); } .ax-ai-chat-agents-steps header { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; } .ax-ai-chat-agents-steps header > span { flex: 1; min-width: 0; } .ax-ai-chat-agents-steps header :is(b, small) { display: block; } .ax-ai-chat-agents-steps header b { font-weight: 600; } .ax-ai-chat-agents-steps header small { font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-ai-chat-agents-steps li { display: flex; gap: 9px; padding: 6px 0; } .ax-ai-chat-agents-steps li > span:first-child { flex: none; width: 16px; padding-top: 3px; color: var(--x-muted); } .ax-ai-chat-agents-steps li[data-state="done"] > span:first-child { color: var(--x-green); } .ax-ai-chat-agents-steps li[data-state="failed"] > span:first-child { color: var(--x-red); } .ax-ai-chat-agents-steps li > span:nth-child(2) { flex: 1; min-width: 0; } .ax-ai-chat-agents-steps li small { font-size: 12px; color: var(--x-muted); }
@keyframes ax-ai-chat-agents-run { from { stroke-dashoffset: .14; opacity: 1; } 75% { opacity: .9; } to { stroke-dashoffset: -1; opacity: 0; } }
@keyframes ax-ai-chat-agents-ripple { from { opacity: 1; transform: scaleY(.4); transform-origin: top; } to { opacity: 0; transform: none; transform-origin: top; } }
@keyframes ax-ai-chat-agents-drop { from { opacity: 0; transform: translateY(-8px); } }
@keyframes ax-ai-chat-agents-slide { from { opacity: 0; transform: translateX(16px); } }
@container (max-width: 560px) { .ax-ai-chat-agents-float { flex-wrap: nowrap; gap: 6px; } .ax-ai-chat-agents-float .ax-shell-meter { display: none; } .ax-ai-chat-agents-pill { padding: 0 10px; } .ax-ai-chat-agents-pill[data-needs] { flex: none; } }
@media (prefers-reduced-motion: reduce) { .ax-ai-chat-agents-light { display: none; } }
`;
