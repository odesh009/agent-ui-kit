"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { Dialog } from "../components/dialog";
import { SegmentedControl } from "../components/segmented-control";
import { AgentStyles, clamp, curve, formatDuration, PixelMark, Tag, toneColor } from "../lib/agent";
import { AxButton, cx, Icon, Mark, Styles, useLatest } from "../lib/core";
import { AppShell, appNav, EmptyState, ShellIcon, ShellResizer, Skeleton, useNotify, type ShellChat, type ShellIconName, type ShellUser } from "../lib/shell";

/*
 * AI Chat / Workflow Builder – a chat that builds an automation on the canvas beside it. The sample puts eight steps in
 * place, tests them with made-up rows, repairs one, and asks before it touches real data. Every step's rows are in the logs.
 */

export type AiChatWorkflowScreenProps = {
  /** The prompt the screen opens with; the sample build plays it. Empty starts without a workflow */
  prompt?: string;
  /** A prompt was sent */
  onPrompt?: (prompt: string) => void;
  /** A run starts. Sample runs use made-up rows, live runs touch real data */
  onRun?: (mode: "sample" | "live") => void;
  /** A question in the chat was answered */
  onResolve?: (block: string, action: string) => void;
  /** Publish was pressed */
  onPublish?: () => void;
  /** The chats in the sidebar */
  chats?: ShellChat[];
  /** Gray lines in the chat, gray steps on the canvas and in the logs */
  loading?: boolean;
  /** No workflow yet: the canvas waits and the assistant offers a first prompt */
  empty?: boolean;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

type Mode = "sample" | "live";
type Rows = string[][];
type Step = { id: string; name: string; task: string; app: string; color: string; icon: ShellIconName; group: string; col: number; row: number; from: string[]; ms: number; data: Record<Mode, { in: Rows; out: Rows }> };
type State = { state: "idle" | "running" | "done" | "failed" | "skipped"; items?: number; mode?: Mode };
type Block = { id: string; by: "user" | "bot"; text: string; sheet?: string; ask?: { options: string[]; answer?: string } };

/* ---------- Sample ---------- */
const PROMPT = "Every Monday, turn the ideas in our content sheet into posts, check the tone and schedule them.";
const GROUPS: Record<string, string> = { Source: "blue", Write: "purple", Post: "green", "Follow-up": "amber" };
const IDEAS: Rows = [["Idea", "Brief", "Channel"], ["Spring colors", "Three looks from the new line", "Instagram"], ["Repair guide", "How to fix a loose seam", "LinkedIn"], ["Shop dog", "", "Instagram"]];
const LIVE: Rows = [...IDEAS, ["Factory visit", "How the wool is spun", "LinkedIn"], ["Customer story", "Nora's ten-year-old coat", "Instagram"], ["Summer hours", "Open until 8 from June", "X"]];
const briefed = (t: Rows) => t.filter((r, i) => !i || r[1]), bare = (t: Rows) => t.filter((r, i) => !i || !r[1]);
const posts = (t: Rows): Rows => [["Idea", "Post", "Characters"], ...briefed(t).slice(1).map((r) => [r[0], `${r[1]}. Come and see it this week.`, String(r[1].length + 30)])];
const tone = (t: Rows, bad?: string): Rows => [["Idea", "Tone", "Result"], ...posts(t).slice(1).map((r) => [r[0], r[0] === bad ? "Too salesy" : "Friendly", r[0] === bad ? "Failed" : "Passed"])];
const BAD = "Summer hours";
const slots = (t: Rows, bad?: string): Rows => [["Idea", "Channel", "Goes out"], ...briefed(t).slice(1).filter((r) => r[0] !== bad).map((r, i) => [r[0], r[2], `${["Tue", "Wed", "Thu", "Fri"][i % 4]} 9:00`])];
const both = (of: (rows: Rows, mode: Mode) => { in: Rows; out: Rows }) => ({ sample: of(IDEAS, "sample"), live: of(LIVE, "live") });
const STEPS: Step[] = [
  { id: "monday", name: "Every Monday", task: "Starts at 9:00", app: "Schedule", color: "blue", icon: "clock", group: "Source", col: 0, row: 0, from: [], ms: 120, data: both(() => ({ in: [], out: [["Started", "Time zone"], ["Mon 9:00", "Europe/Berlin"]] })) },
  { id: "read", name: "Read ideas", task: "Content sheet, tab “Ideas”", app: "Google Sheets", color: "green", icon: "board", group: "Source", col: 1, row: 0, from: ["monday"], ms: 840, data: both((t) => ({ in: [["Sheet", "Tab"], ["Content plan", "Ideas"]], out: t })) },
  { id: "split", name: "Has a brief?", task: "Ideas without one go down", app: "Condition", color: "purple", icon: "flow", group: "Write", col: 2, row: 0, from: ["read"], ms: 90, data: both((t) => ({ in: t, out: [["Idea", "Path"], ...t.slice(1).map((r) => [r[0], r[1] ? "Yes" : "No"])] })) },
  { id: "ask", name: "Ask for a brief", task: "Message to the idea's owner", app: "Slack", color: "amber", icon: "chat", group: "Follow-up", col: 3, row: 1, from: ["split"], ms: 460, data: both((t) => ({ in: bare(t), out: [["Idea", "Asked", "Channel"], ...bare(t).slice(1).map((r) => [r[0], "Jonas", "#content"])] })) },
  { id: "write", name: "Write posts", task: "One post per idea, under 270 characters", app: "Claude", color: "orange", icon: "spark", group: "Write", col: 3, row: 0, from: ["split"], ms: 3200, data: both((t) => ({ in: briefed(t), out: posts(t) })) },
  { id: "check", name: "Check tone", task: "Friendly, no hard selling", app: "Claude", color: "orange", icon: "shield", group: "Write", col: 4, row: 0, from: ["write"], ms: 1400, data: both((t, m) => ({ in: posts(t), out: tone(t, m === "live" ? BAD : undefined) })) },
  { id: "schedule", name: "Schedule posts", task: "Next free slot per channel", app: "Buffer", color: "green", icon: "calendar", group: "Post", col: 5, row: 0, from: ["check"], ms: 620, data: both((t, m) => ({ in: tone(t, m === "live" ? BAD : undefined).filter((r) => r[2] !== "Failed"), out: slots(t, m === "live" ? BAD : undefined) })) },
  { id: "maya", name: "Send to Maya", task: "Posts that failed the check", app: "Slack", color: "amber", icon: "chat", group: "Follow-up", col: 5, row: 1, from: ["check"], ms: 380, data: both((t, m) => ({ in: m === "live" ? tone(t, BAD).filter((r, i) => !i || r[2] === "Failed") : [], out: m === "live" ? [["Idea", "Sent to"], [BAD, "Maya"]] : [] })) },
];
const byId = new Map(STEPS.map((s) => [s.id, s]));
const CHATS: ShellChat[] = [{ id: "posts", title: "Posts from the content sheet" }, { id: "leads", title: "New leads to the CRM" }, { id: "invoices", title: "Remind late invoices" }];
const LIVE_ASK = "live-run", STOP = Symbol("stop");

/* ---------- Geometry ---------- */
const W = 216, H = 78, PX = W + 60, PY = H + 78, PAD = 14, TOP = 32;
/** Side by side, or one under the other in a narrow canvas */
const place = (s: Step, tall: boolean) => (tall ? { x: s.row * (W + 52), y: s.col * PY } : { x: s.col * PX, y: s.row * PY });

export function AiChatWorkflowScreen({ prompt = PROMPT, onPrompt, onRun, onResolve, onPublish, chats = CHATS, loading, empty, workspace = "affectui", user = { name: "Alex Morgan" }, onNavigate, className }: AiChatWorkflowScreenProps) {
  const notify = useNotify();
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [shown, setShown] = useState(0);
  const [states, setStates] = useState<Record<string, State>>({});
  const [now, setNow] = useState<string | null>(null);
  const [changed, setChanged] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [running, setRunning] = useState<Mode | null>(null);
  const [ready, setReady] = useState(false);
  const [published, setPublished] = useState(false);
  const [picked, setPicked] = useState("read");
  const [side, setSide] = useState<"in" | "out">("out");
  const [sheet, setSheet] = useState<{ title: string; rows: Rows } | null>(null);
  const [pane, setPane] = useState<"chat" | "flow">("chat");
  const [draft, setDraft] = useState("");
  const [wide, setWide] = useState(380);
  const run = useRef(0), timers = useRef(new Set<ReturnType<typeof setTimeout>>()), fixed = useRef(false), ids = useRef(0), thread = useRef<HTMLDivElement>(null);
  const calls = useLatest({ onRun });

  const say = (block: Omit<Block, "id"> & { id?: string }) => setBlocks((b) => [...b, { ...block, id: block.id ?? `b${++ids.current}` }]);
  const set = (id: string, state: State) => setStates((s) => ({ ...s, [id]: state }));
  const pause = async (mine: number, ms: number) => {
    await new Promise<void>((done) => { const t = setTimeout(() => { timers.current.delete(t); done(); }, ms); timers.current.add(t); });
    if (run.current !== mine) throw STOP;
  };
  const start = (work: (mine: number) => Promise<void>) => { const mine = ++run.current; work(mine).catch((e) => { if (e !== STOP) throw e; }); };

  const test = async (mine: number, mode: Mode) => {
    setRunning(mode); setStates({}); setReady(false); calls.current.onRun?.(mode);
    for (const step of STEPS) {
      const data = step.data[mode];
      if (step.id !== "monday" && data.in.length < 2) { set(step.id, { state: "skipped", mode }); continue; }
      setNow(step.id); set(step.id, { state: "running", mode });
      await pause(mine, clamp(step.ms, 500, 1300));
      if (step.id === "write" && !fixed.current) {
        set("write", { state: "failed", mode }); setPicked("write");
        await pause(mine, 500);
        fixed.current = true; setChanged("write");
        say({ by: "bot", text: "One post came out at 312 characters, and X stops at 280. I told Write posts to stay under 270 and run it again." });
        await pause(mine, 1300);
        set("write", { state: "running", mode });
        await pause(mine, 1200);
        setChanged(null);
      }
      set(step.id, { state: "done", items: Math.max(0, data.out.length - 1), mode }); setPicked(step.id);
    }
    setNow(null); setRunning(null); setReady(true);
  };
  const build = (text: string) => {
    fixed.current = false; setStates({}); setShown(0); setReady(false); setPublished(false); setRunning(null); setNow(null);
    setBlocks([]); say({ by: "user", text }); setThinking(true);
    start(async (mine) => {
      await pause(mine, 900);
      setThinking(false);
      say({ by: "bot", text: "I will read the sheet, write a post for each idea that has a brief, check the tone and schedule what passes. Ideas without a brief go back to their owner." });
      for (let i = 0; i < STEPS.length; i++) { await pause(mine, i ? 330 : 500); setShown(i + 1); setNow(STEPS[i].id); }
      await pause(mine, 600);
      say({ by: "bot", text: "All eight steps are in place. I am testing them with three made-up rows, so nothing real is touched." });
      await pause(mine, 700);
      await test(mine, "sample");
      say({ by: "bot", id: LIVE_ASK, text: "The test worked: two posts written, one idea sent back for a brief. A live run reads your real sheet and puts posts into your Buffer queue. Should I do that now?", ask: { options: ["Run live", "Not now"] } });
    });
  };
  const resolve = (block: string, action: string) => {
    setBlocks((all) => all.map((b) => (b.id === block && b.ask ? { ...b, ask: { ...b.ask, answer: action } } : b)));
    onResolve?.(block, action);
    if (action !== "Run live") return say({ by: "bot", text: "Fine, nothing real was touched. Once you publish, it runs on its own every Monday at 9:00." });
    start(async (mine) => {
      await pause(mine, 400);
      await test(mine, "live");
      say({ by: "bot", text: "The live run is done. Four posts are scheduled, one went to Maya because it sounded too salesy, and one idea waits for a brief.", sheet: "schedule" });
    });
  };
  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || loading) return;
    setDraft(""); onPrompt?.(text);
    if (!shown && !thinking) return build(text);
    say({ by: "user", text }); say({ by: "bot", text: "This sample builds one workflow. Connect onPrompt to let your own builder change it." });
  };
  const open = useLatest(build);
  useEffect(() => {
    const pending = timers.current, token = run;
    if (loading) return;
    if (empty || !prompt.trim()) { setBlocks([]); setShown(0); setStates({}); setThinking(false); } else open.current(prompt);
    return () => { token.current++; pending.forEach(clearTimeout); pending.clear(); };
  }, [prompt, loading, empty, open]);
  useEffect(() => { const el = thread.current; if (el) el.scrollTop = el.scrollHeight; }, [blocks, thinking]);

  const steps = loading ? [] : STEPS.slice(0, shown), waits = blocks.some((b) => b.ask && !b.ask.answer), built = shown === STEPS.length;
  const showRows = (id: string) => { const s = byId.get(id)!; setSheet({ title: s.name, rows: s.data[states[id]?.mode ?? "sample"].out }); };
  return (
    <AppShell active="Workflows" nav={appNav} chats={chats} sideCards={false} defaultSidebarOpen={false} workspace={workspace} user={user} onNavigate={onNavigate} notify={notify} className={cx("ax-ai-chat-workflow", className)}
      header={{ title: blocks.length ? "Posts from the content sheet" : "New workflow", actions: <>{published && <Tag tone="green"><Icon name="check" size={11} />Live</Tag>}<Button size="sm" variant="primary" disabled={!ready || published} onClick={() => { setPublished(true); onPublish?.(); notify("Workflow published", { kind: "success", description: "It runs every Monday at 9:00." }); }}>Publish</Button></> }}>
      <Styles id="ai-chat-workflow" css={css} />
      <AgentStyles />
      <div className="ax-ai-chat-workflow-switch"><SegmentedControl kind="tabs" size="sm" variant="tray" aria-label="View" value={pane} onChange={setPane} options={[{ value: "chat", label: <>Chat{waits && <i className="ax-ai-chat-workflow-dot" />}</>, ariaLabel: waits ? "Chat, a question waits" : "Chat" }, { value: "flow", label: "Workflow" }]} /></div>
      <div className="ax-ai-chat-workflow-panes" data-pane={pane} style={{ "--chat": `${wide}px` } as CSSProperties}>
        <section className="ax-ai-chat-workflow-chat" aria-label="Chat">
          <div ref={thread} className="ax-ai-chat-workflow-thread" role="log" aria-label="Messages" tabIndex={0} aria-busy={loading || undefined}>
            {loading ? <div className="ax-ai-chat-workflow-gray"><Skeleton width="72%" height={48} radius={14} /><Skeleton width="94%" height={10} /><Skeleton width="86%" height={10} /><Skeleton width="52%" height={10} /></div>
              : !blocks.length ? <div className="ax-ai-chat-workflow-first"><PixelMark id="workflow" color="purple" size={26} /><h2>What should run on its own?</h2><p>Describe it in a sentence. I build it, test it with sample rows and ask before I touch real data.</p><button type="button" onClick={() => send(PROMPT)}>{PROMPT}</button></div>
              : blocks.map((b) => b.by === "user" ? <p key={b.id} className="ax-ai-chat-workflow-user" dir="auto">{b.text}</p> : (
                <div key={b.id} className="ax-ai-chat-workflow-bot"><Words text={b.text} />
                  {b.sheet && <button type="button" className="ax-ai-chat-workflow-card" onClick={() => showRows(b.sheet!)}><ShellIcon name="board" size={16} /><span><b>{byId.get(b.sheet)!.name}</b><small>{byId.get(b.sheet)!.data.live.out.length - 1} rows</small></span></button>}
                  {b.ask && (b.ask.answer ? <span className="ax-ai-chat-workflow-answer"><Icon name="check" size={13} />{b.ask.answer}</span> : <div className="ax-ai-chat-workflow-ask">{b.ask.options.map((o, i) => <Button key={o} size="sm" variant={i ? "secondary" : "primary"} onClick={() => resolve(b.id, o)}>{o}</Button>)}</div>)}
                </div>))}
            {(thinking || running) && !loading && <p className="ax-ai-chat-workflow-work"><PixelMark id="workflow" color="purple" size={16} active /><span className="ax-shimmer">{thinking ? "Planning the steps" : running === "live" ? "Running with your data" : "Testing with sample rows"}</span></p>}
          </div>
          <form className="ax-ai-chat-workflow-composer" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
            <textarea rows={2} value={draft} dir="auto" aria-label="Message" placeholder={blocks.length ? "Ask for a change" : "Every Friday, collect…"} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(draft); } }} />
            <AxButton square tone="primary" type="submit" aria-label="Send" disabled={!draft.trim() || loading}><Icon name="up" size={15} /></AxButton>
          </form>
          <ShellResizer className="ax-ai-chat-workflow-edge" value={wide} min={300} max={560} initial={380} onChange={setWide} label="Resize chat" />
        </section>
        <section className="ax-ai-chat-workflow-flow" aria-label="Workflow">
          <Canvas steps={steps} states={states} now={now} changed={changed} picked={picked} loading={loading} onPick={(id) => setPicked(id)}
            action={<Button size="sm" variant="secondary" disabled={!built || !!running || waits} onClick={() => start((mine) => test(mine, "sample"))}>Test workflow</Button>} />
          <Logs steps={steps} states={states} picked={picked} onPick={setPicked} side={side} onSide={setSide} loading={loading} onOpen={showRows} />
        </section>
      </div>
      <Dialog open={!!sheet} onOpenChange={(next) => !next && setSheet(null)} size="lg" title={sheet?.title ?? "Rows"}>{sheet && <div className="ax ax-ai-chat-workflow-sheet"><Table rows={sheet.rows} label={sheet.title} /></div>}</Dialog>
    </AppShell>
  );
}

/** Words arrive a few at a time; screen readers get the whole text at once */
function Words({ text }: { text: string }) {
  const words = useMemo(() => text.split(/(?<=\s)/), [text]);
  return <p dir="auto"><span className="ax-sr">{text}</span><span aria-hidden="true">{words.map((w, i) => <span key={i} className="ax-ai-chat-workflow-word" style={{ animationDelay: `${Math.floor(i / 3) * 70}ms` }}>{w}</span>)}</span></p>;
}

function Table({ rows, label }: { rows: Rows; label: string }) {
  if (rows.length < 2) return <p className="ax-ai-chat-workflow-none">No rows took this path</p>;
  return <table aria-label={label}><thead><tr>{rows[0].map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead><tbody>{rows.slice(1).map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} dir="auto" title={c}>{c || <span className="ax-muted">–</span>}</td>)}</tr>)}</tbody></table>;
}

const says = (s: State | undefined) => (!s || s.state === "idle" ? "not run yet" : s.state === "running" ? "running" : s.state === "failed" ? "failed" : s.state === "skipped" ? "skipped" : `done, ${s.items} ${s.items === 1 ? "item" : "items"}`);

function Canvas({ steps, states, now, changed, picked, loading, onPick, action }: { steps: Step[]; states: Record<string, State>; now: string | null; changed: string | null; picked: string; loading?: boolean; onPick: (id: string) => void; action: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null), zoomed = useRef(false);
  const [size, setSize] = useState({ w: 800, h: 420 });
  const [view, setView] = useState({ x: 30, y: 50, k: 0.9 });
  const [follow, setFollow] = useState(true);
  const [moving, setMoving] = useState(false);
  const [stop, setStop] = useState("monday");
  const tall = size.w < 520;
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => { if (el.clientWidth) setSize({ w: el.clientWidth, h: el.clientHeight }); });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const full = tall ? { w: 2 * W + 52, h: 5 * PY + H } : { w: 5 * PX + W, h: PY + H };
  const whole = () => { const k = clamp(Math.min((size.w - 56) / full.w, (size.h - 100) / (full.h + TOP)), 0.25, 1); return { k, x: (size.w - full.w * k) / 2, y: (size.h - full.h * k) / 2 + 10 }; };
  const fit = () => { zoomed.current = false; setView(whole()); };
  // About three cards in view, unless all of it fits at that size
  const go = (id: string) => { const s = byId.get(id); if (!s) return; const k = zoomed.current ? view.k : clamp(size.w / ((tall ? 1.6 : 3) * PX), 0.62, 1), all = whole(); if (!zoomed.current && all.k >= k) return setView(all); const p = place(s, tall); setView({ k, x: size.w / 2 - (p.x + W / 2) * k, y: size.h / 2 - (p.y + H / 2 + (tall ? 0 : s.row ? -PY / 3 : PY / 3)) * k }); };
  const move = useLatest(go);
  useEffect(() => { if (follow && now) move.current(now); }, [now, follow, size, move]);
  const last = steps.at(-1)?.id;
  useEffect(() => { if (follow && !now && last) move.current(picked in states ? picked : last); }, [size, tall]); // eslint-disable-line react-hooks/exhaustive-deps
  const zoom = (by: number, cx = size.w / 2, cy = size.h / 2) => { zoomed.current = true; setView((v) => { const k = clamp(v.k * by, 0.25, 1.6); return { k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k }; }); };
  const wheel = useLatest((e: WheelEvent) => { e.preventDefault(); const r = box.current!.getBoundingClientRect(); setFollow(false); if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top); else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY })); });
  useEffect(() => { const el = box.current, on = (e: WheelEvent) => wheel.current(e); el?.addEventListener("wheel", on, { passive: false }); return () => el?.removeEventListener("wheel", on); }, [wheel]);
  const reveal = (id: string) => { const p = place(byId.get(id)!, tall); setView((v) => { const l = p.x * v.k + v.x, t = p.y * v.k + v.y, r = l + W * v.k, b = t + H * v.k; return { ...v, x: v.x + (l < 16 ? 16 - l : r > size.w - 16 ? size.w - 16 - r : 0), y: v.y + (t < 44 ? 44 - t : b > size.h - 56 ? size.h - 56 - b : 0) }; }); };
  const key = (e: KeyboardEvent, from: Step) => {
    let to: Step | undefined;
    if (e.key === "Home") to = steps[0]; else if (e.key === "End") to = steps.at(-1);
    else {
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!dir) return;
      const p = place(from, tall);
      // Nearest card in that direction; being off the line counts double
      to = steps.filter((s) => s !== from).map((s) => { const q = place(s, tall), dx = q.x - p.x, dy = q.y - p.y; return { s, along: dx * dir[0] + dy * dir[1], off: Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]) }; }).filter((c) => c.along > 0).sort((a, b) => a.along + a.off * 2 - (b.along + b.off * 2))[0]?.s;
    }
    e.preventDefault();
    if (to) { setStop(to.id); box.current?.querySelector<HTMLElement>(`[data-step="${to.id}"]`)?.focus({ preventScroll: true }); reveal(to.id); }
  };
  const drop = { onPointerUp: () => { drag.current = null; setMoving(false); }, onPointerCancel: () => { drag.current = null; setMoving(false); } };
  const groups = Object.keys(GROUPS).flatMap((name) => { const at = steps.filter((s) => s.group === name).map((s) => place(s, tall)); if (!at.length) return []; const x = Math.min(...at.map((p) => p.x)), y = Math.min(...at.map((p) => p.y)); return [{ name, x: x - PAD, y: y - TOP, w: Math.max(...at.map((p) => p.x)) - x + W + PAD * 2, h: Math.max(...at.map((p) => p.y)) - y + H + TOP + PAD }]; });
  const tab = steps.some((s) => s.id === stop) ? stop : steps[0]?.id;
  return (
    <div ref={box} className="ax-ai-chat-workflow-canvas" data-moving={moving || undefined} onPointerDown={(e: PointerEvent<HTMLDivElement>) => { if (e.button || (e.target as HTMLElement).closest("button")) return; drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; e.currentTarget.setPointerCapture?.(e.pointerId); setMoving(true); setFollow(false); }}
      onPointerMove={(e) => { const d = drag.current; if (d) setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y })); }} {...drop}>
      {loading ? <div className="ax-ai-chat-workflow-ghosts" role="status" aria-label="Loading the workflow">{[0, 1, 2].map((i) => <div key={i} className="ax-card"><Skeleton width={28} height={28} radius={8} /><span><Skeleton width={96} height={9} /><Skeleton width={130} height={8} /></span></div>)}</div>
        : !steps.length ? <EmptyState bare tall icon={<ShellIcon name="flow" size={18} />} title="No workflow yet" text="The steps show up here as the assistant builds them." /> : (
        <div className="ax-ai-chat-workflow-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          {groups.map((g) => <div key={g.name} className="ax-ai-chat-workflow-group" style={{ left: g.x, top: g.y, width: g.w, height: g.h, "--tint": toneColor(GROUPS[g.name]) } as CSSProperties}><span>{g.name}</span></div>)}
          <svg aria-hidden="true">{steps.flatMap((s) => s.from.map((f) => { const a = place(byId.get(f)!, tall), b = place(s, tall), st = states[s.id]?.state, d = tall ? curve(a.x + W / 2, a.y + H, b.x + W / 2, b.y, "y") : curve(a.x + W, a.y + H / 2, b.x, b.y + H / 2, "x"); return <g key={`${f}-${s.id}`} data-state={st}><path d={d} pathLength={1} />{st === "running" && <path d={d} pathLength={1} data-light />}</g>; }))}</svg>
          <div role="group" aria-label="Steps">{steps.map((s) => { const st = states[s.id], p = place(s, tall); return (
            <button key={s.id} type="button" data-step={s.id} data-state={st?.state} data-changed={changed === s.id || undefined} aria-pressed={picked === s.id} tabIndex={s.id === tab ? 0 : -1} aria-label={`${s.name}, ${says(st)}${st?.state === "done" ? `, ${formatDuration(s.ms)}` : ""}`} className="ax-card ax-ai-chat-workflow-step" style={{ left: p.x, top: p.y, width: W, height: H }} onKeyDown={(e) => key(e, s)} onFocus={() => setStop(s.id)} onClick={() => onPick(s.id)}>
              <Mark name={s.app} color={toneColor(s.color)} size={28}><ShellIcon name={s.icon} size={15} /></Mark>
              <span><b className="ax-cut" dir="auto">{s.name}</b><small className={cx("ax-cut", st?.state === "running" && "ax-shimmer")} dir="auto" title={s.task}>{s.task}</small>
                <em className="ax-num">{st?.state === "done" ? <><Icon name="check" size={11} />{st.items} {st.items === 1 ? "item" : "items"} · {formatDuration(s.ms)}</> : st?.state === "failed" ? <><Icon name="alert" size={11} />Too long</> : st?.state === "running" ? "Running" : st?.state === "skipped" ? "Skipped" : s.app}</em></span>
            </button>
          ); })}</div>
        </div>
      )}
      {steps.length > 0 && <>
        <div className="ax-ai-chat-workflow-test">{action}</div>
        <div className="ax-ai-chat-workflow-tools" role="group" aria-label="Canvas">
          <AxButton square aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}><svg viewBox="0 0 16 16" width="14" height="14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M3.500 8h9" /></svg></AxButton><span className="ax-num" aria-hidden="true">{Math.round(view.k * 100)}%</span><AxButton square aria-label="Zoom in" onClick={() => zoom(1.2)}><Icon name="plus" size={14} /></AxButton>
          <AxButton square aria-label="Fit to view" onClick={() => { setFollow(false); fit(); }}><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.500 6V2.500H6M10 2.500h3.500V6M13.500 10v3.500H10M6 13.500H2.500V10" /></svg></AxButton>
          <AxButton square aria-label="Follow the run" aria-pressed={follow} data-follow={follow || undefined} onClick={() => { setFollow(!follow); zoomed.current = false; if (!follow && !now) go(picked); }}><Icon name="target" size={14} /></AxButton>
        </div>
      </>}
    </div>
  );
}

function Logs({ steps, states, picked, onPick, side, onSide, loading, onOpen }: { steps: Step[]; states: Record<string, State>; picked: string; onPick: (id: string) => void; side: "in" | "out"; onSide: (side: "in" | "out") => void; loading?: boolean; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(true);
  const [tall, setTall] = useState(228);
  const [wide, setWide] = useState(220);
  const root = useRef<HTMLElement>(null), drag = useRef<{ y: number; from: number } | null>(null);
  const most = () => Math.max(120, (root.current?.parentElement?.clientHeight ?? 640) - 180);
  // The picked step stays in view while a run walks through the list
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { const ul = list.current, row = ul?.querySelector<HTMLElement>('[aria-pressed="true"]')?.parentElement; if (!ul || !row) return; const a = ul.getBoundingClientRect(), b = row.getBoundingClientRect(); ul.scrollTop += b.bottom > a.bottom ? b.bottom - a.bottom + 6 : b.top < a.top ? b.top - a.top - 6 : 0; ul.scrollLeft += b.right > a.right ? b.right - a.right + 6 : b.left < a.left ? b.left - a.left - 6 : 0; }, [picked, open]);
  const size = (n: number) => setTall(Math.round(clamp(n, 120, most())));
  const step = steps.find((s) => s.id === picked) ?? steps[0], st = step && states[step.id], ran = steps.some((s) => states[s.id]);
  const data = step?.data[st?.mode ?? "sample"][side] ?? [];
  const mode = Object.values(states)[0]?.mode;
  return (
    <section ref={root} className="ax-ai-chat-workflow-logs" aria-label="Logs" style={open ? { height: tall } : undefined}>
      {open && <div className="ax-ai-chat-workflow-grip" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label="Resize logs" aria-valuenow={tall} aria-valuemin={120} aria-valuemax={900} onDoubleClick={() => setTall(228)}
        onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { y: e.clientY, from: tall }; }} onPointerMove={(e) => { if (drag.current) size(drag.current.from + drag.current.y - e.clientY); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        onKeyDown={(e) => { const by = e.shiftKey ? 40 : 8, to = e.key === "ArrowUp" ? tall + by : e.key === "ArrowDown" ? tall - by : e.key === "Home" ? 120 : e.key === "End" ? most() : null; if (to !== null) { e.preventDefault(); size(to); } }} />}
      <header><h2>Logs</h2>{mode && <Tag tone={mode === "live" ? "green" : "gray"}>{mode === "live" ? "Live run" : "Sample rows"}</Tag>}<span /><AxButton square aria-label={open ? "Fold logs" : "Open logs"} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="chevron" size={13} style={{ rotate: open ? "0deg" : "180deg" }} /></AxButton></header>
      {open && (loading ? <div className="ax-ai-chat-workflow-gray">{[70, 84, 62].map((w) => <Skeleton key={w} width={`${w}%`} height={10} />)}</div> : !steps.length || !ran ? <p className="ax-ai-chat-workflow-none">What each step got and gave shows up here after a run.</p> : (
        <div className="ax-ai-chat-workflow-log" style={{ "--list": `${wide}px` } as CSSProperties}>
          <div className="ax-ai-chat-workflow-list"><ul ref={list} aria-label="Steps in this run">{steps.map((s) => { const x = states[s.id]; return <li key={s.id}><button type="button" aria-pressed={s.id === step?.id} aria-label={`${s.name}, ${s.group}, ${says(x)}`} onClick={() => onPick(s.id)}><i style={{ background: toneColor(GROUPS[s.group]) }} title={s.group} /><span className="ax-cut" dir="auto">{s.name}</span><small className="ax-num" data-state={x?.state}>{x?.state === "done" ? <Icon name="check" size={12} /> : x?.state === "failed" ? <Icon name="alert" size={12} /> : x?.state === "running" ? <PixelMark id={s.id} size={12} active /> : x?.state === "skipped" ? "Skipped" : ""}</small></button></li>; })}</ul>
            <ShellResizer value={wide} min={180} max={360} initial={220} onChange={setWide} label="Resize steps list" /></div>
          {step && <div className="ax-ai-chat-workflow-data"><div>
            <SegmentedControl kind="tabs" size="sm" variant="tray" aria-label="Rows" value={side} onChange={onSide} options={[{ value: "in", label: "Input" }, { value: "out", label: "Output" }]} />
            <button type="button" className="ax-cut" disabled={st?.state !== "done" || step.data[st.mode ?? "sample"].out.length < 2} onClick={() => onOpen(step.id)}>{step.name}</button></div>
            <div role="region" aria-label={`${step.name}, ${side === "in" ? "input" : "output"}`} tabIndex={0}>{!st || st.state === "running" || (st.state === "failed" && side === "out") ? <p className="ax-ai-chat-workflow-none">{st?.state === "failed" ? "A post was 312 characters long; X allows 280." : st ? "Working on it" : "Not run yet"}</p> : <Table rows={data} label={`${step.name} rows`} />}</div>
          </div>}
        </div>
      ))}
    </section>
  );
}

const css = /* css */ `
.ax-ai-chat-workflow-switch { display: none; padding: 8px 12px; border-bottom: .5px solid var(--x-border); } .ax-ai-chat-workflow-dot { display: inline-block; width: 7px; height: 7px; margin-left: 6px; border-radius: 50%; background: var(--x-amber); }
.ax-ai-chat-workflow-panes { display: grid; grid-template-columns: min(var(--chat), calc(100% - 360px)) minmax(0, 1fr); flex: 1; min-height: 0; }
.ax-ai-chat-workflow-chat { position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; border-right: .5px solid var(--x-border); }
.ax-ai-chat-workflow-thread { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 16px; padding: 16px; line-height: 1.55; } .ax-ai-chat-workflow-thread:focus-visible { outline-offset: -2px; }
.ax-ai-chat-workflow-user { align-self: flex-end; max-width: 88%; padding: 8px 13px; border-radius: 15px; background: var(--x-subtle); overflow-wrap: anywhere; animation: ax-in .3s var(--x-ease); } .ax-ai-chat-workflow-bot { display: grid; justify-items: start; gap: 10px; } .ax-ai-chat-workflow-word { animation: ax-ai-chat-workflow-word .25s both; }
.ax-ai-chat-workflow-ask { display: flex; gap: 8px; } .ax-ai-chat-workflow-answer { display: inline-flex; align-items: center; gap: 6px; color: var(--x-muted); } .ax-ai-chat-workflow-work { display: flex; align-items: center; gap: 8px; color: var(--x-muted); }
.ax-ai-chat-workflow-card { display: flex; align-items: center; gap: 10px; min-width: 200px; padding: 9px 12px; border-radius: var(--x-r); box-shadow: var(--x-shadow); text-align: left; } .ax-ai-chat-workflow-card:hover { background: var(--x-subtle); } .ax-ai-chat-workflow-card svg { color: var(--x-green); } .ax-ai-chat-workflow-card b { display: block; font-weight: 500; } .ax-ai-chat-workflow-card small { font-size: 12px; color: var(--x-muted); }
.ax-ai-chat-workflow-first { display: grid; justify-items: start; gap: 8px; margin: auto 0; color: var(--x-muted); } .ax-ai-chat-workflow-first h2 { margin-top: 6px; font-size: 16px; font-weight: 600; color: var(--x-ink); } .ax-ai-chat-workflow-first button { margin-top: 8px; padding: 10px 13px; border-radius: var(--x-r); box-shadow: var(--x-shadow); color: var(--x-ink); text-align: left; line-height: 1.5; } .ax-ai-chat-workflow-first button:hover { background: var(--x-subtle); }
.ax-ai-chat-workflow-composer { display: flex; align-items: flex-end; gap: 8px; flex: none; margin: 0 12px 12px; padding: 8px 8px 8px 13px; border-radius: 16px; background: var(--x-overlay); box-shadow: var(--x-shadow); } .ax-ai-chat-workflow-composer textarea { flex: 1; min-width: 0; padding: 3px 0; border: 0; outline: 0 !important; background: none; line-height: 20px; resize: none; }
.ax-ai-chat-workflow-gray { display: grid; gap: 12px; padding: 14px; } .ax-ai-chat-workflow-chat .ax-ai-chat-workflow-gray { padding: 0; } .ax-ai-chat-workflow-chat .ax-ai-chat-workflow-gray > :first-child { justify-self: end; }
.ax-ai-chat-workflow-flow { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.ax-ai-chat-workflow-canvas { position: relative; flex: 1; min-height: 0; overflow: hidden; background: radial-gradient(circle, var(--x-border2) .8px, transparent .9px) 0 0 / 20px 20px, color-mix(in srgb, var(--x-ink) 2%, var(--x-surface)); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; } .ax-ai-chat-workflow-canvas[data-moving] { cursor: grabbing; }
.ax-ai-chat-workflow-world { position: absolute; inset: 0 auto auto 0; transform-origin: 0 0; transition: transform .55s var(--x-ease); } .ax-ai-chat-workflow-canvas[data-moving] .ax-ai-chat-workflow-world { transition: none; }
.ax-ai-chat-workflow-group { position: absolute; border-radius: 16px; background: color-mix(in srgb, var(--tint) 7%, transparent); transition: left .4s var(--x-ease), top .4s var(--x-ease), width .4s var(--x-ease), height .4s var(--x-ease); } .ax-ai-chat-workflow-group span { position: absolute; top: 6px; left: 14px; font-size: 12px; font-weight: 500; line-height: 20px; color: color-mix(in srgb, var(--tint) 78%, var(--x-ink)); }
.ax-ai-chat-workflow-world svg:not(button svg) { position: absolute; width: 1px; height: 1px; overflow: visible; pointer-events: none; } .ax-ai-chat-workflow-world > svg path { fill: none; stroke: var(--x-faint); stroke-width: 1.5; stroke-dasharray: 1; animation: ax-ai-chat-workflow-draw .45s var(--x-ease); } .ax-ai-chat-workflow-world g[data-state="done"] path { stroke: var(--x-green); } .ax-ai-chat-workflow-world g[data-state="skipped"] path { stroke-dasharray: .035 .03; opacity: .6; } .ax-ai-chat-workflow-world path[data-light] { stroke: var(--x-blue) !important; stroke-width: 2.500; stroke-dasharray: .25 .75 !important; animation: ax-ai-chat-workflow-light 1s linear infinite !important; }
.ax-ai-chat-workflow-step { position: absolute; display: flex; align-items: flex-start; gap: 10px; padding: 10px 11px; background: var(--x-overlay); text-align: left; animation: ax-ai-chat-workflow-drop .4s var(--x-ease); transition: box-shadow .2s, opacity .2s; } .ax-ai-chat-workflow-step > span:last-child { display: block; flex: 1; min-width: 0; } .ax-ai-chat-workflow-step b { display: block; font-weight: 500; line-height: 18px; } .ax-ai-chat-workflow-step small { display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-ai-chat-workflow-step em { display: flex; align-items: center; gap: 4px; margin-top: 3px; font-size: 12px; font-style: normal; line-height: 17px; color: var(--x-muted); }
.ax-ai-chat-workflow-step[aria-pressed="true"] { box-shadow: 0 0 0 1.5px var(--x-ink); } .ax-ai-chat-workflow-step[data-state="done"] em { color: var(--x-green); } .ax-ai-chat-workflow-step[data-state="failed"] em { color: var(--x-red); } .ax-ai-chat-workflow-step[data-state="running"] { box-shadow: 0 0 0 1.5px var(--x-blue); } .ax-ai-chat-workflow-step[data-state="skipped"] { opacity: .62; } .ax-ai-chat-workflow-step[data-changed] { animation: ax-ai-chat-workflow-glow 1.3s ease-out; }
.ax-ai-chat-workflow-test { position: absolute; top: 10px; right: 10px; } .ax-ai-chat-workflow-test > *, .ax-ai-chat-workflow-tools { background: var(--x-overlay) !important; } .ax-ai-chat-workflow-tools { position: absolute; bottom: 10px; left: 10px; display: flex; align-items: center; padding: 2px; border-radius: var(--x-r); box-shadow: var(--x-shadow); font-size: 12px; } .ax-ai-chat-workflow-tools > span { width: 38px; text-align: center; color: var(--x-muted); } .ax-ai-chat-workflow-tools [data-follow] { color: var(--x-blue); }
.ax-ai-chat-workflow-ghosts { display: flex; align-items: center; justify-content: center; gap: 36px; height: 100%; } .ax-ai-chat-workflow-ghosts > div { display: flex; gap: 10px; width: 190px; flex: none; padding: 14px 12px; } .ax-ai-chat-workflow-ghosts span span { display: block; margin-bottom: 8px; }
.ax-ai-chat-workflow-logs { position: relative; display: flex; flex-direction: column; flex: none; border-top: .5px solid var(--x-border); background: var(--x-surface); } .ax-ai-chat-workflow-grip { position: absolute; z-index: 3; inset: -4px 0 auto; height: 8px; cursor: row-resize; touch-action: none; } .ax-ai-chat-workflow-grip::after { content: ""; position: absolute; inset: 3px 0 auto; height: 2px; background: transparent; transition: background .15s; } .ax-ai-chat-workflow-grip:is(:hover, :focus-visible)::after { background: var(--x-blue); } .ax-ai-chat-workflow-grip:focus-visible { outline: none; }
.ax-ai-chat-workflow-logs > header { display: flex; align-items: center; gap: 8px; flex: none; height: 38px; padding: 0 8px 0 14px; } .ax-ai-chat-workflow-logs h2 { font-size: 13px; font-weight: 600; } .ax-ai-chat-workflow-logs > header > span:not([class]) { flex: 1; }
.ax-ai-chat-workflow-none { padding: 10px 14px; color: var(--x-muted); }
.ax-ai-chat-workflow-log { display: grid; grid-template-columns: min(var(--list), 50%) minmax(0, 1fr); flex: 1; min-height: 0; border-top: .5px solid var(--x-border); } .ax-ai-chat-workflow-list { position: relative; min-height: 0; border-right: .5px solid var(--x-border); } .ax-ai-chat-workflow-list ul { height: 100%; overflow-y: auto; padding: 6px; } .ax-ai-chat-workflow-list li button { display: flex; align-items: center; gap: 8px; width: 100%; height: 30px; padding: 0 8px; border-radius: var(--x-rs); } .ax-ai-chat-workflow-list li button:hover { background: var(--x-subtle); } .ax-ai-chat-workflow-list li button[aria-pressed="true"] { background: var(--x-subtle); font-weight: 500; } .ax-ai-chat-workflow-list li i { width: 7px; height: 7px; flex: none; border-radius: 2px; } .ax-ai-chat-workflow-list li .ax-cut { flex: 1; text-align: start; } .ax-ai-chat-workflow-list small { display: grid; font-size: 12px; font-weight: 400; color: var(--x-muted); } .ax-ai-chat-workflow-list [data-state="done"] { color: var(--x-green); } .ax-ai-chat-workflow-list [data-state="failed"] { color: var(--x-red); }
.ax-ai-chat-workflow-data { display: flex; flex-direction: column; min-width: 0; min-height: 0; } .ax-ai-chat-workflow-data > div:first-child { display: flex; align-items: center; gap: 12px; padding: 7px 10px; } .ax-ai-chat-workflow-data > div:first-child > button:last-child { color: var(--x-muted); } .ax-ai-chat-workflow-data > div:first-child > button:last-child:enabled { color: var(--x-ink); text-decoration: underline; text-decoration-color: var(--x-border2); text-underline-offset: 3px; } .ax-ai-chat-workflow-data [role="region"] { flex: 1; min-height: 0; overflow: auto; } .ax-ai-chat-workflow-data [role="region"]:focus-visible { outline-offset: -2px; }
.ax-ai-chat-workflow table, .ax-ai-chat-workflow-sheet table { width: 100%; border-collapse: collapse; font-size: 12px; } .ax-ai-chat-workflow table :is(th, td), .ax-ai-chat-workflow-sheet :is(th, td) { max-width: 260px; height: 30px; padding: 0 12px; border-bottom: .5px solid var(--x-border); text-align: start; font-weight: 400; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ax-ai-chat-workflow table th, .ax-ai-chat-workflow-sheet th { color: var(--x-muted); } .ax-ai-chat-workflow-sheet { overflow-x: auto; }
@keyframes ax-ai-chat-workflow-word { from { opacity: 0; } } @keyframes ax-ai-chat-workflow-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } } @keyframes ax-ai-chat-workflow-light { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } } @keyframes ax-ai-chat-workflow-drop { from { opacity: 0; transform: translateY(-14px); } } @keyframes ax-ai-chat-workflow-glow { 25% { box-shadow: 0 0 0 2px var(--x-blue), 0 0 26px color-mix(in srgb, var(--x-blue) 50%, transparent); } }
@container ax-shell-main (max-width: 900px) { .ax-ai-chat-workflow-panes { grid-template-columns: min(var(--chat), 330px) minmax(0, 1fr); } }
@container ax-shell-main (max-width: 680px) { .ax-ai-chat-workflow-switch { display: block; } .ax-ai-chat-workflow-panes { grid-template-columns: minmax(0, 1fr); } .ax-ai-chat-workflow-panes[data-pane="chat"] .ax-ai-chat-workflow-flow, .ax-ai-chat-workflow-panes[data-pane="flow"] .ax-ai-chat-workflow-chat { display: none; } .ax-ai-chat-workflow-chat { border: 0; } .ax-ai-chat-workflow-edge { display: none; } .ax-ai-chat-workflow-composer textarea { font-size: 16px; }
  .ax-ai-chat-workflow-log { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); } .ax-ai-chat-workflow-list { border-right: 0; border-bottom: .5px solid var(--x-border); } .ax-ai-chat-workflow-list ul { display: flex; overflow-x: auto; scrollbar-width: none; } .ax-ai-chat-workflow-list li { flex: none; } .ax-ai-chat-workflow-list .ax-shell-resizer { display: none; } }
@media (prefers-reduced-motion: reduce) { .ax-ai-chat-workflow *, .ax-ai-chat-workflow path[data-light] { animation: none !important; } .ax-ai-chat-workflow-world { transition: none; } }
`;
