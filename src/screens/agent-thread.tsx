"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { AwaySummary, type AwayItem } from "../components/away-summary";
import { Button } from "../components/button";
import type { ChatModel } from "../components/chat-composer";
import { DecisionCard, type Decision, type DecisionAnswer } from "../components/decision-card";
import { DropdownMenu } from "../components/dropdown-menu";
import { formatDuration, PixelMark, Tag, useNow } from "../lib/agent";
import { AxButton, cx, Fold, Icon, Live, prefersReduced, Styles, useLatest } from "../lib/core";
import { AppShell, agentNav, ArtifactChips, Detail, DetailSection, EmptyState, Facts, FileGlyph, Loading, PageHeader, Skeleton, SkeletonDetail, SkeletonLines, Spinner, useHotkeys, useWorkArea, type ShellArtifact, type ShellUser, type WorkspaceSource } from "../lib/shell";

/*
 * Agent / Thread – one conversation with an orchestrator. ThreadLog (the scrolling column that follows the answer),
 * ThreadMessages, ThreadComposer and useThreadPlayer (a scripted sample run) are shared by the other chat screens.
 */

/* ---------- Types ---------- */

export type ThreadAttachment = { id: string; name: string; kind: "file" | "image" | "voice"; size?: number; /** Length of a voice note */ ms?: number; file?: File };
export type ThreadTool = { id: string; label: string; icon?: ReactNode; status: "running" | "done" | "failed" | "stopped"; /** Epoch ms, counts up while it runs */ startedAt?: number; ms?: number; error?: string };
export type ThreadTask = { id: string; title: string; /** Where it is, in words */ status: string; steps?: { done: number; total: number }; done?: boolean };
export type ThreadAsk = { id: string; question: string; task?: string; kind?: Decision["kind"] };
export type ThreadPart =
  | { kind: "text"; text: string }
  | { kind: "tools"; id: string; tools: ThreadTool[] }
  | { kind: "task"; task: ThreadTask }
  | { kind: "decision"; ask: ThreadAsk }
  | { kind: "artifacts"; names: string[] }
  | { kind: "error"; text: string; retry?: boolean }
  /** Your own node between the text */
  | { kind: "node"; id: string; node: ReactNode };
export type ThreadMessage =
  | { id: string; role: "user"; text: string; /** Epoch ms */ at: number; attachments?: ThreadAttachment[]; status?: "sent" | "queued" | "sending" | "failed"; /** The decision it answers */ answers?: { id: string; question: string } }
  | { id: string; role: "agent"; at: number; parts: ThreadPart[]; streaming?: boolean; stopped?: boolean };
export type ThreadDecision = Decision & { taskId?: string };
export type ThreadTaskDetail = { goal?: string; project?: string; started?: string; steps?: { label: string; done?: boolean }[]; history?: { text: string; at: string }[]; artifacts?: string[]; decided?: { question: string; answer: string } };
export type AgentThreadLabels = { title: string; orchestrator: string; placeholder: string; offline: string; reconnecting: string; backOnline: string; waiting: string; markRead: string; jump: string; needsYou: string; running: string; open: string; retry: string; stopped: string };
export type AgentThreadScreenProps = {
  /** The conversation. Pass a stable array (state); left out it shows a sample that answers */
  messages?: ThreadMessage[];
  /** A message goes out; written offline it is called once you're back. Attachments are the uploads that finished */
  onSend?: (text: string, attachments: ThreadAttachment[]) => void;
  /** Stop, or Esc in the field, while an answer streams */
  onStop?: () => void;
  /** Retry on a failed message, or on an error line (that answer's id) */
  onRetry?: (messageId: string) => void;
  /** Left out, the screen follows the browser and retries on a countdown */
  connection?: "online" | "offline" | "reconnecting";
  /** Retry now in the banner */
  onReconnect?: () => void;
  /** When you were last here, epoch ms: shows what came after in a card */
  lastSeen?: number;
  /** Minutes in another tab after which coming back shows the card too */
  awayAfter?: number;
  onMarkRead?: () => void;
  /** What waits on you, in order; the first docks above the composer */
  decisions?: ThreadDecision[];
  onDecide?: (id: string, answer: DecisionAnswer) => void;
  onLater?: (id: string) => void;
  /** What a task's tab shows, by task id */
  tasks?: Record<string, ThreadTaskDetail>;
  /** Show in Tasks (default: onNavigate("Tasks")) */
  onShowTask?: (taskId: string) => void;
  /** The counts in the head */
  running?: { running: number; needs: number };
  /** A task opened as a tab */
  onOpenTask?: (taskId: string) => void;
  /** Open the inbox (default: onNavigate("Inbox")) */
  onOpenInbox?: (itemId?: string) => void;
  /** What each artifact chip opens */
  artifacts?: Record<string, ShellArtifact>;
  /** Suggested in a New tab of the work area */
  suggested?: WorkspaceSource[];
  /** Adds a model picker */
  models?: ChatModel[];
  /** Uploads a file: report 0–1, stop on the signal, reject for "Upload failed". Left out it is simulated */
  upload?: ThreadUpload;
  /** Turns a voice note into text. Left out, a sample sentence */
  transcribe?: (clip: ThreadAttachment) => Promise<string>;
  /** Starts in a preset, for previews */
  simulate?: "live" | "scrolled" | "offline" | "uploading" | "dictating" | "away" | "error" | "decision";
  labels?: Partial<AgentThreadLabels>;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray messages and a gray panel; the composer stays, sending waits */
  loading?: boolean;
  /** No chat at all yet */
  empty?: boolean;
  /** Called with the label of a sidebar item, and "Tasks", "Inbox", "New chat" */
  onNavigate?: (label: string) => void;
  className?: string;
};
export type ThreadUpload = (file: File, progress: (p: number) => void, signal: AbortSignal) => Promise<void>;

const LABELS: AgentThreadLabels = { title: "Today", orchestrator: "Orchestrator", placeholder: "Message the orchestrator", offline: "You’re offline. Messages wait here and go out once you’re back.", reconnecting: "Reconnecting…", backOnline: "Back online", waiting: "Waiting to send", markRead: "Mark as read", jump: "Jump to latest", needsYou: "need you", running: "running", open: "Open", retry: "Retry", stopped: "Stopped" };

/* ---------- Sample ---------- */

const NOW = Date.UTC(2026, 10, 19, 9, 41);
const min = (n: number) => NOW - n * 60_000;
const SAMPLE: ThreadMessage[] = [
  { id: "u1", role: "user", at: min(46), text: "Where are we on the ingest pipeline? I need something to show Northwind on Thursday." },
  { id: "a1", role: "agent", at: min(45), parts: [
    { kind: "tools", id: "t1", tools: [{ id: "a", label: "Read the pipeline task", status: "done", ms: 900 }, { id: "b", label: "Checked last night’s load test", status: "done", ms: 4200 }, { id: "c", label: "Looked up the Northwind contract", status: "done", ms: 2100 }] },
    { kind: "text", text: "Three of four steps are done. The parser and the retry logic are merged, and last night’s load test held **2,400 events a second**, twice what Northwind asked for.\n\nWhat’s left is the queue. I compared three options and need your call before I build on one." },
    { kind: "task", task: { id: "ingest", title: "Ingest pipeline for Northwind", status: "Waiting for the queue decision", steps: { done: 3, total: 4 } } },
    { kind: "decision", ask: { id: "queue", question: "Which queue should the pipeline run on?", task: "Ingest pipeline" } },
    { kind: "artifacts", names: ["load-test.csv", "queue-options.md"] },
  ] },
  { id: "u2", role: "user", at: min(20), text: "Let me think about it. Meanwhile, draft the summary for Thursday. One page, no jargon." },
  { id: "a2", role: "agent", at: min(18), parts: [
    { kind: "text", text: "On it. The draft covers what works today, the load test in one number, and what happens after Thursday." },
    { kind: "task", task: { id: "summary", title: "One-page summary for Thursday", status: "Done", done: true } },
    { kind: "artifacts", names: ["northwind-summary.md"] },
  ] },
];
const HISTORY: ThreadMessage[] = [
  { id: "h1", role: "user", at: min(1500), text: "Can you check why the nightly export was late?" },
  { id: "h2", role: "agent", at: min(1498), parts: [{ kind: "tools", id: "ht", tools: [{ id: "a", label: "Read the export logs", status: "done", ms: 3100 }] }, { kind: "text", text: "It waited on a lock for 38 minutes. A backfill was writing to the same table.\n\nI moved the export to 03:00, after the backfill window:\n\n- The backfill runs from 01:00 to 02:30\n- The export needs about 12 minutes\n- An alert goes out if it isn’t done by 03:30" }] },
  { id: "h3", role: "user", at: min(1490), text: "Good. Tell the data team." },
  { id: "h4", role: "agent", at: min(1489), parts: [{ kind: "text", text: "Posted in #data with the new times. Priya confirmed it works for them." }] },
];
const DECISIONS: ThreadDecision[] = [
  { id: "queue", taskId: "ingest", task: "Ingest pipeline", question: "Which queue should the pipeline run on?", options: [{ id: "sqs", title: "SQS", summary: "Managed, cheapest, no replay", recommended: true }, { id: "kafka", title: "Kafka", summary: "Replay and ordering, more to run" }, { id: "pg", title: "Postgres table", summary: "Nothing new to run, tops out near 3,000 a second" }] },
  { id: "send", taskId: "summary", kind: "approval", task: "Thursday summary", question: "Send the summary to Northwind on Wednesday evening?", facts: [{ label: "To", value: "Dana Ruiz, Northwind" }, { label: "Length", value: "1 page" }] },
];
const FOUR: ThreadDecision[] = [{ ...DECISIONS[0], options: [...DECISIONS[0].options!, { id: "wait", title: "Decide after Thursday", summary: "Demo runs on the Postgres table" }] }, DECISIONS[1]];
const TASKS: Record<string, ThreadTaskDetail> = {
  ingest: { goal: "Move Northwind’s events into the warehouse within a minute, without losing any.", project: "Northwind", started: "Mon 10:12", steps: [{ label: "Parse the event format", done: true }, { label: "Retry failed batches", done: true }, { label: "Load test", done: true }, { label: "Build on the chosen queue" }], history: [{ text: "Asked which queue to use", at: "08:56" }, { text: "Load test held 2,400 events a second", at: "03:10" }, { text: "Merged retry logic", at: "Tue" }], artifacts: ["load-test.csv", "queue-options.md"] },
  summary: { goal: "One page for Northwind on Thursday, in plain words.", project: "Northwind", started: "09:21", steps: [{ label: "Collect results", done: true }, { label: "Write the page", done: true }], history: [{ text: "Finished the draft", at: "09:23" }], artifacts: ["northwind-summary.md"] },
};
const ARTIFACTS: Record<string, ShellArtifact> = {
  "load-test.csv": { updated: "6 h ago", table: [["Rate per second", "Sent", "Lost", "p95 ms"], ["600", "36000", "0", "41"], ["1200", "72000", "0", "58"], ["2400", "144000", "0", "96"], ["Total", "=SUM(B2:B4)", "=SUM(C2:C4)", "=MAX(D2:D4)"]] },
  "queue-options.md": { updated: "45 min ago", doc: { title: "Queue options", paragraphs: ["Northwind sends about 1,100 events a second at peak. All three options carry that; they differ in replay, cost and upkeep."], bullets: ["SQS: about $90 a month, no replay", "Kafka: about $410 a month, replay for 7 days", "Postgres: no extra cost, near its limit at 3,000 a second"] } },
  "northwind-summary.md": { updated: "18 min ago", doc: { title: "Where the ingest pipeline stands", paragraphs: ["Your events now arrive in the warehouse within a minute.", "In a test we sent twice your busiest hour. Nothing was lost."], bullets: ["Next week: the pipeline goes live for one region", "The week after: all regions"] } },
};
const EMPTY_LIST: never[] = [];

/* ---------- A scripted run ---------- */

export type ThreadPlayer = {
  wait: (ms: number) => Promise<void>;
  /** A message of yours */
  ask: (text: string) => void;
  /** Types an answer a few words at a time */
  say: (text: string) => Promise<void>;
  /** Runs tools at the same time and waits for the slowest */
  tools: (tools: { label: string; ms: number; error?: string }[]) => Promise<void>;
  /** Adds a card, chips or your own node; a node with a known id replaces the old one */
  add: (part: ThreadPart) => void;
};
/** Plays a sample conversation. A new `play` ends the one before; everything stops on unmount */
export function useThreadPlayer(initial: ThreadMessage[]) {
  const [messages, setMessages] = useState(initial);
  const run = useRef({ id: 0, n: 0, timers: new Set<ReturnType<typeof setTimeout>>() });
  const [busy, setBusy] = useState(false);
  const halt = useCallback(() => { const r = run.current; r.id++; r.timers.forEach(clearTimeout); r.timers.clear(); }, []);
  useEffect(() => halt, [halt]);
  const settle = (list: ThreadMessage[]) => list.map((m) => (m.role === "agent" && m.streaming ? { ...m, streaming: false, stopped: true, parts: m.parts.map((p) => (p.kind === "tools" ? { ...p, tools: p.tools.map((t) => (t.status === "running" ? { ...t, status: "stopped" as const } : t)) } : p)) } : m));
  const stop = useCallback(() => { halt(); setBusy(false); setMessages(settle); }, [halt]);
  const play = useCallback((script: (player: ThreadPlayer) => Promise<unknown>, from?: ThreadMessage[]) => {
    halt();
    const r = run.current, me = r.id;
    setMessages((list) => settle(from ?? list));
    setBusy(true);
    let answer: string | null = null;
    const wait = (ms: number) => new Promise<void>((done) => { if (r.id !== me) return; const t = setTimeout(() => { r.timers.delete(t); done(); }, prefersReduced() ? Math.min(ms, 200) : ms); r.timers.add(t); });
    const edit = (change: (parts: ThreadPart[]) => ThreadPart[]) => {
      if (r.id !== me) return;
      if (!answer) { const id = (answer = `play-a${++r.n}`); setMessages((l) => [...l, { id, role: "agent", at: Date.now(), parts: [], streaming: true }]); }
      const id = answer;
      setMessages((l) => l.map((m) => (m.id === id && m.role === "agent" ? { ...m, parts: change(m.parts) } : m)));
    };
    const close = () => { const id = answer; answer = null; if (id && r.id === me) setMessages((l) => l.map((m) => (m.id === id && m.role === "agent" ? { ...m, streaming: false } : m))); };
    const player: ThreadPlayer = {
      wait,
      ask: (text) => { if (r.id !== me) return; close(); const id = `play-u${++r.n}`; setMessages((l) => [...l, { id, role: "user", at: Date.now(), text, status: "sent" }]); },
      say: async (text) => {
        const words = text.split(/(?<=\s)/), step = prefersReduced() ? words.length : 3;
        edit((parts) => [...parts, { kind: "text", text: "" }]);
        for (let i = step; ; i += step) {
          const now = words.slice(0, i).join("");
          edit((parts) => parts.map((p, n) => (n === parts.length - 1 && p.kind === "text" ? { ...p, text: now } : p)));
          if (i >= words.length) return;
          await wait(70);
        }
      },
      tools: async (tools) => {
        const id = `play-t${++r.n}`, at = Date.now();
        edit((parts) => [...parts, { kind: "tools", id, tools: tools.map((t, i) => ({ id: `${i}`, label: t.label, status: "running", startedAt: at })) }]);
        await Promise.all(tools.map((t, i) => wait(t.ms).then(() => edit((parts) => parts.map((p) => (p.kind === "tools" && p.id === id ? { ...p, tools: p.tools.map((x, n) => (n === i ? { ...x, status: t.error ? "failed" as const : "done" as const, ms: t.ms, error: t.error } : x)) } : p))))));
      },
      add: (part) => edit((parts) => (part.kind === "node" && parts.some((p) => p.kind === "node" && p.id === part.id) ? parts.map((p) => (p.kind === "node" && p.id === part.id ? part : p)) : [...parts, part])),
    };
    void script(player).then(() => { if (r.id === me) { close(); setBusy(false); } });
  }, [halt]);
  return { messages, setMessages, play, stop, busy };
}

/* ---------- The column ---------- */

/** The scrolling column. It follows the end until you scroll up; a pill or End brings you back */
export function ThreadLog({ children, busy, label = "Conversation", jump = LABELS.jump, startAt, className }: { children?: ReactNode; /** An answer streams */ busy?: boolean; label?: string; jump?: string; /** Selector of what the thread opens at instead of its end */ startAt?: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const follow = useRef(true), height = useRef(0);
  const [away, setAway] = useState<number | null>(null);
  const toEnd = () => { const el = box.current; if (!el) return; follow.current = true; setAway(null); el.scrollTop = el.scrollHeight; };
  useLayoutEffect(() => {
    const el = box.current, body = inner.current;
    if (!el || !body) return;
    const target = startAt ? body.querySelector<HTMLElement>(startAt) : null;
    if (target) { follow.current = false; el.scrollTop += target.getBoundingClientRect().top - el.getBoundingClientRect().top - 24; height.current = el.scrollHeight; setAway(0); }
    else el.scrollTop = el.scrollHeight;
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => { if (follow.current) el.scrollTop = el.scrollHeight; else setAway((n) => (n === null ? n : Math.max(0, Math.round((el.scrollHeight - height.current) / 20)))); });
    observer.observe(body); observer.observe(el);
    return () => observer.disconnect();
  }, [startAt]);
  const hot = useHotkeys<HTMLDivElement>({ End: toEnd });
  const lines = away ? `, ${away} new ${away === 1 ? "line" : "lines"}` : "";
  return (
    <div className={cx("ax-agent-thread-log", className)} ref={hot}>
      <div ref={box} className="ax-agent-thread-scroll" tabIndex={0} role="log" aria-live="polite" aria-busy={busy || undefined} aria-label={label} onScroll={(e) => {
        const el = e.currentTarget, near = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        if (near === follow.current) return;
        follow.current = near; height.current = el.scrollHeight; setAway(near ? null : 0);
      }}>
        <Styles id="agent-thread" css={css} />
        <div ref={inner} className="ax-agent-thread-col">{children}</div>
      </div>
      {away !== null && <button type="button" className="ax-agent-thread-jump" aria-keyshortcuts="End" aria-label={`${jump}${lines}${busy ? ", still writing" : ""}`} onClick={toEnd}><Icon name="up" size={14} style={{ rotate: "180deg" }} />{jump}{away > 0 && <span className="ax-num">{away}</span>}{busy && <Spinner size={12} />}</button>}
    </div>
  );
}

/** Bold, code, bullets and paragraphs – enough for a chat answer */
function Prose({ text, caret }: { text: string; caret?: boolean }) {
  const inline = (line: string) => line.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((s, i) => (s.startsWith("**") && s.endsWith("**") && s.length > 4 ? <b key={i}>{s.slice(2, -2)}</b> : /^`.+`$/.test(s) ? <code key={i}>{s.slice(1, -1)}</code> : s));
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim());
  const end = caret ? <i className="ax-agent-thread-caret" aria-hidden="true" /> : null;
  if (!blocks.length) return <div className="ax-agent-thread-text">{end}</div>;
  return (
    <div className="ax-agent-thread-text" dir="auto">
      {blocks.map((b, i) => {
        const lines = b.split("\n"), tail = i === blocks.length - 1 ? end : null;
        return lines.every((l) => /^- /.test(l)) ? <ul key={i}>{lines.map((l, n) => <li key={n}>{inline(l.slice(2))}{n === lines.length - 1 && tail}</li>)}</ul> : <p key={i}>{inline(b)}{tail}</p>;
      })}
    </div>
  );
}

const TOOL_WORD = { running: "running", done: "done", failed: "failed", stopped: "stopped" };
/** Parallel tools as rows; a beat after the last one they fold into one line */
export function ThreadTools({ tools }: { tools: ThreadTool[] }) {
  const busy = tools.some((t) => t.status === "running");
  const [open, setOpen] = useState(busy);
  const was = useRef(busy), touched = useRef(false);
  const now = useNow(busy, 100);
  useEffect(() => {
    if (busy) { was.current = true; if (!touched.current) setOpen(true); return; }
    if (!was.current) return;
    was.current = false;
    const timer = setTimeout(() => { if (!touched.current) setOpen(false); }, 900);
    return () => clearTimeout(timer);
  }, [busy]);
  const failed = tools.filter((t) => t.status === "failed").length, stopped = tools.some((t) => t.status === "stopped");
  const total = Math.max(0, ...tools.map((t) => t.ms ?? 0)), n = tools.length;
  const one = n === 1 ? tools[0].label : null;
  const title = busy ? (one ?? `Running ${n} tools`) : stopped ? `Stopped ${n === 1 ? "a tool" : `${n} tools`}` : one ?? `Ran ${n} tools`;
  return (
    <div className="ax-agent-thread-tools" data-busy={busy || undefined}>
      <button type="button" aria-expanded={open} onClick={() => { touched.current = true; setOpen(!open); }}>
        <span className={cx("ax-cut", busy && "ax-shimmer")}>{title}</span>{!busy && total > 0 && <span className="ax-num"> · {formatDuration(total)}</span>}{failed > 0 && <span className="ax-agent-thread-bad"> · {failed} failed</span>}<Icon name="right" size={12} />
      </button>
      <Fold open={open}><ul>{tools.map((t, i) => (
        <li key={`${t.id}${i}`}>
          <span className="ax-agent-thread-tick" data-status={t.status}>{t.status === "running" ? <Spinner size={13} /> : <Icon name={t.status === "done" ? "check" : t.status === "failed" ? "alert" : "stop"} size={13} />}</span>
          {t.icon}<span className={cx("ax-cut", t.status === "running" && "ax-shimmer")} title={t.label}>{t.label}</span><span className="ax-sr">, {TOOL_WORD[t.status]}</span>
          {t.error && <span className="ax-agent-thread-bad ax-cut" title={t.error}>{t.error}</span>}
          <span className="ax-num ax-agent-thread-ms">{t.status === "running" ? (t.startedAt ? formatDuration(Math.max(0, now - t.startedAt)) : "") : t.ms !== undefined ? formatDuration(t.ms) : ""}</span>
        </li>
      ))}</ul></Fold>
    </div>
  );
}

const Ring = ({ done, total }: { done: number; total: number }) => {
  const share = total > 0 ? Math.min(1, done / total) : 0;
  return <svg viewBox="0 0 20 20" width="18" height="18" className="ax-agent-thread-ring" aria-hidden="true"><circle cx="10" cy="10" r="7.500" /><circle cx="10" cy="10" r="7.500" pathLength="1" strokeDasharray={`${share} 1`} transform="rotate(-90 10 10)" data-full={share === 1 || undefined} /></svg>;
};

export type ThreadMessagesProps = {
  messages: ThreadMessage[];
  /** The one who answers; its mark comes from the id */
  agent?: { id: string; name: string; color?: string };
  onOpenTask?: (task: ThreadTask) => void;
  onOpenArtifact?: (name: string) => void;
  onRetry?: (id: string) => void;
  /** The "Asked" line was pressed; `answered` when an answer is below */
  onAsk?: (ask: ThreadAsk, answered: boolean) => void;
  /** Ids of answered decisions */
  answered?: string[];
  /** Something before a message, e.g. a divider */
  before?: (message: ThreadMessage, index: number) => ReactNode;
  labels?: Partial<Pick<AgentThreadLabels, "waiting" | "retry" | "open" | "stopped">>;
};
export function ThreadMessages({ messages, agent = { id: "orchestrator", name: LABELS.orchestrator }, onOpenTask, onOpenArtifact, onRetry, onAsk, answered = [], before, labels }: ThreadMessagesProps) {
  const t = { ...LABELS, ...labels };
  return messages.map((m, i) => {
    if (m.role === "user") return (
      <div key={m.id} className="ax-agent-thread-turn" data-id={m.id}>
        {before?.(m, i)}
        <div className="ax-agent-thread-user" data-answer={m.answers?.id}>
          <span className="ax-sr">You: </span>
          {m.answers && <small className="ax-cut" title={m.answers.question}>Answered: {m.answers.question}</small>}
          {!!m.attachments?.length && <ul className="ax-agent-thread-files">{m.attachments.map((a) => <li key={a.id}><FileGlyph name={a.name} size={14} /><span className="ax-cut">{a.name}</span></li>)}</ul>}
          {m.text && <p dir="auto">{m.text}</p>}
          {m.status === "queued" ? <small className="ax-agent-thread-state"><Icon name="refresh" size={12} />{t.waiting}</small> : m.status === "sending" ? <small className="ax-agent-thread-state"><Spinner size={11} />Sending</small> : m.status === "failed" ? <small className="ax-agent-thread-state ax-agent-thread-bad"><Icon name="alert" size={12} />Not sent<button type="button" onClick={() => onRetry?.(m.id)}>{t.retry}</button></small> : null}
        </div>
      </div>
    );
    const last = m.parts.at(-1);
    return (
      <div key={m.id} className="ax-agent-thread-turn" data-id={m.id}>
        {before?.(m, i)}
        <div className="ax-agent-thread-agent">
          <div className="ax-agent-thread-who"><PixelMark id={agent.id} color={agent.color} size={16} active={m.streaming} /><b>{agent.name}</b></div>
          {m.parts.map((p, n) => {
            switch (p.kind) {
              case "text": return <Prose key={n} text={p.text} caret={m.streaming && p === last} />;
              case "tools": return <ThreadTools key={p.id} tools={p.tools} />;
              case "node": return <div key={p.id} className="ax-agent-thread-node">{p.node}</div>;
              case "artifacts": return <ArtifactChips key={n} names={p.names} onOpen={(name) => onOpenArtifact?.(name)} />;
              case "task": return (
                <div key={n} className="ax-agent-thread-task">
                  {p.task.done ? <span className="ax-agent-thread-done"><Icon name="check" size={12} strokeWidth={2.5} /></span> : <Ring done={p.task.steps?.done ?? 0} total={p.task.steps?.total ?? 0} />}
                  <span className="ax-agent-thread-taskwords"><b className="ax-cut" title={p.task.title}>{p.task.title}</b><small className="ax-cut">{p.task.status}{p.task.steps && <span className="ax-num"> · {p.task.steps.done}/{p.task.steps.total}</span>}</small></span>
                  <Button size="sm" variant="secondary" aria-label={`${t.open} ${p.task.title}, ${p.task.status}`} onClick={() => onOpenTask?.(p.task)}>{t.open}</Button>
                </div>
              );
              case "decision": { const done = answered.includes(p.ask.id); return <button key={n} type="button" className="ax-agent-thread-ask" data-done={done || undefined} onClick={() => onAsk?.(p.ask, done)}><Icon name={done ? "check" : "alert"} size={14} /><span className="ax-cut">Asked: {p.ask.question}</span><span>· {done ? "answered below" : "waiting"}</span></button>; }
              case "error": return <p key={n} className="ax-agent-thread-error" role="alert"><Icon name="alert" size={14} /><span>{p.text}</span>{p.retry !== false && <button type="button" onClick={() => onRetry?.(m.id)}>{t.retry}</button>}</p>;
            }
          })}
          {m.streaming && !m.parts.length && <span className="ax-shimmer">Thinking</span>}
          {m.stopped && <small className="ax-agent-thread-state"><Icon name="stop" size={12} />{t.stopped}</small>}
        </div>
      </div>
    );
  });
}

/** Gray messages in the shape of the real ones */
export const ThreadSkeleton = ({ label = "Loading conversation" }: { label?: string }) => (
  <Loading label={label}>{[0, 1].map((i) => (
    <div key={i} className="ax-agent-thread-turn"><div className="ax-agent-thread-user"><Skeleton width={i ? 180 : 260} height={10} line={20} /></div>
      <div className="ax-agent-thread-turn ax-agent-thread-agent"><div className="ax-agent-thread-who"><Skeleton width={16} height={16} radius={4} /><Skeleton width={74} height={9} /></div><Skeleton width={128} height={9} line={24} /><SkeletonLines count={i ? 2 : 4} /><Skeleton height={52} radius={10} /></div></div>
  ))}</Loading>
);

/* ---------- Composer ---------- */

type Draft = ThreadAttachment & { state: "uploading" | "done" | "failed" | "waiting"; progress: number };
export type ThreadComposerHandle = { focus: () => void; /** Puts a text into the field */ fill: (text: string) => void };
export type ThreadComposerProps = {
  onSend: (text: string, attachments: ThreadAttachment[]) => void;
  /** An answer streams: Send becomes Stop */
  streaming?: boolean;
  onStop?: () => void;
  /** Sending waits, e.g. while the thread loads */
  disabled?: boolean;
  placeholder?: string;
  /** Uploads and voice notes wait while offline */
  online?: boolean;
  upload?: ThreadUpload;
  transcribe?: (clip: ThreadAttachment) => Promise<string>;
  models?: ChatModel[];
  onModelChange?: (model: ChatModel) => void;
  /** Starts with sample uploads, or recording */
  start?: "uploading" | "dictating";
  /** Leaves out files and dictation */
  plain?: boolean;
  ref?: Ref<ThreadComposerHandle>;
  className?: string;
};
const SPOKEN = "Ask Priya if the export can move to three in the morning.";
const isSample = (file?: File) => !file;

/** The field under a chat: grows, takes files, records a voice note, and turns Send into Stop while an answer comes in */
export function ThreadComposer({ onSend, streaming, onStop, disabled, placeholder = "Write a message", online = true, upload, transcribe, models, onModelChange, start, plain, ref, className }: ThreadComposerProps) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Draft[]>([]);
  const [model, setModel] = useState(models?.[0]?.id);
  const [since, setSince] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const field = useRef<HTMLTextAreaElement>(null), picker = useRef<HTMLInputElement>(null);
  const count = useRef(0), aborts = useRef(new Map<string, AbortController>()), recorder = useRef<MediaRecorder | null>(null);
  const isOnline = useLatest(online), send = useLatest({ upload, transcribe });
  const now = useNow(since !== null, 200);
  const current = models?.find((m) => m.id === model) ?? models?.[0];
  useImperativeHandle(ref, () => ({ focus: () => field.current?.focus(), fill: (t) => { setText(t); field.current?.focus(); } }), []);
  useLayoutEffect(() => { const el = field.current; if (!el) return; el.style.height = "auto"; if (el.scrollHeight) el.style.height = `${Math.min(el.scrollHeight, 208)}px`; }, [text, since]);

  const patch = (id: string, change: Partial<Draft>) => setFiles((l) => l.map((f) => (f.id === id ? { ...f, ...change } : f)));
  const begin = (draft: Draft) => {
    const abort = new AbortController();
    aborts.current.set(draft.id, abort);
    patch(draft.id, { state: "uploading", progress: 0 });
    const progress = (p: number) => { if (!abort.signal.aborted) patch(draft.id, { progress: Math.min(1, Math.max(0, p)) }); };
    // 3 MB a second, and it pauses while offline
    const pretend = () => new Promise<void>((done) => { let sent = 0; const size = Math.max(1, draft.size ?? 1); const timer = setInterval(() => { if (isOnline.current) sent += 300_000; progress(sent / size); if (sent >= size) { clearInterval(timer); done(); } }, 100); abort.signal.addEventListener("abort", () => clearInterval(timer)); });
    (send.current.upload && !isSample(draft.file) ? send.current.upload(draft.file!, progress, abort.signal) : pretend()).then(() => { if (!abort.signal.aborted) patch(draft.id, { state: "done", progress: 1 }); }, () => { if (!abort.signal.aborted) { patch(draft.id, { state: "failed" }); setNote(`Upload failed: ${draft.name}`); } });
  };
  const attach = (list: { name: string; size: number; type?: string; file?: File }[]) => {
    const drafts = list.map((f): Draft => ({ id: `file${++count.current}`, name: f.name, size: f.size, file: f.file, kind: f.type?.startsWith("image/") ? "image" : "file", state: "uploading", progress: 0 }));
    setFiles((l) => [...l, ...drafts]);
    drafts.forEach(begin);
  };
  const take = (list: FileList | null | undefined) => { if (!disabled && list?.length) attach([...list].map((file) => ({ name: file.name, size: file.size, type: file.type, file }))); };
  const drop = (id: string) => { aborts.current.get(id)?.abort(); aborts.current.delete(id); setFiles((l) => l.filter((f) => f.id !== id)); };
  useEffect(() => {
    if (start === "uploading") attach([{ name: "northwind-contract.pdf", size: 9_400_000 }, { name: "whiteboard.png", size: 24_000_000, type: "image/png" }]);
    if (start === "dictating") setSince(Date.now());
    const running = aborts.current;
    return () => { running.forEach((a) => a.abort()); running.clear(); setFiles([]); if (recorder.current?.state === "recording") recorder.current.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  const hear = (clip: ThreadAttachment) => (send.current.transcribe ? send.current.transcribe(clip) : Promise.resolve(SPOKEN)).then((words) => { setText((t) => `${t}${t && !/\s$/.test(t) ? " " : ""}${words}`); setFiles((l) => l.filter((f) => f.id !== clip.id)); setNote("Voice note added as text"); }, () => { patch(clip.id, { state: "failed" }); setNote("The voice note couldn’t be transcribed"); });
  // Voice notes recorded offline are written down once you're back
  useEffect(() => { if (online) files.filter((f) => f.kind === "voice" && f.state === "waiting").forEach((f) => { patch(f.id, { state: "uploading", progress: 0.5 }); void hear(f); }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [online]);
  const record = async () => {
    setSince(Date.now());
    // The microphone is only asked for when someone can use the sound
    if (!transcribe || typeof MediaRecorder === "undefined" || !navigator.mediaDevices) return;
    try { const r = new MediaRecorder(await navigator.mediaDevices.getUserMedia({ audio: true })); recorder.current = r; r.start(); }
    catch { setSince(null); setNote("The microphone isn’t available"); }
  };
  const finish = async (keep: boolean) => {
    const ms = since === null ? 0 : Date.now() - since, r = recorder.current;
    recorder.current = null;
    setSince(null);
    requestAnimationFrame(() => field.current?.focus());
    let file: File | undefined;
    if (r) { file = await new Promise<File>((done) => { r.ondataavailable = (e) => done(new File([e.data], "voice.webm", { type: e.data.type })); r.stop(); }); r.stream.getTracks().forEach((t) => t.stop()); }
    if (!keep) return setNote("Voice note discarded");
    const clip: Draft = { id: `file${++count.current}`, name: "Voice note", kind: "voice", ms, file, state: online ? "uploading" : "waiting", progress: 0.5 };
    setFiles((l) => [...l, clip]);
    if (online) void hear(clip);
  };
  const ready = files.filter((f) => f.state === "done"), can = !disabled && (!!text.trim() || ready.length > 0);
  const submit = () => {
    if (!can) return;
    onSend(text.trim(), ready.map(({ state: _s, progress: _p, ...a }) => a));
    setText(""); setFiles((l) => l.filter((f) => f.state !== "done"));
  };
  return (
    <div className={cx("ax-agent-thread-composer", className)} onDragOver={(e) => { if (!plain && e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={(e) => { if (!plain && e.dataTransfer.files.length) { e.preventDefault(); take(e.dataTransfer.files); } }} onKeyDown={(e) => { if (e.key === "Escape" && since !== null) { e.preventDefault(); e.stopPropagation(); void finish(false); } }}>
      <Styles id="agent-thread" css={css} />
      {files.length > 0 && <ul className="ax-agent-thread-drafts">{files.map((f) => (
        <li key={f.id} data-state={f.state}>
          {f.kind === "voice" ? <Icon name="mic" size={14} /> : <FileGlyph name={f.name} size={14} />}<span className="ax-cut" title={f.name}>{f.name}</span>
          <small className="ax-num">{f.kind === "voice" ? (f.state === "waiting" ? "Transcribed once you’re back" : f.state === "failed" ? "Failed" : "Transcribing") : f.state === "failed" ? "Upload failed" : f.state === "uploading" ? (online ? `${Math.round(f.progress * 100)}%` : "Paused") : ""}</small>
          {f.state === "failed" && <button type="button" onClick={() => { if (f.kind === "voice") { patch(f.id, { state: "uploading" }); void hear(f); } else begin(f); }}>Retry</button>}
          <button type="button" className="ax-shell-x" aria-label={`${f.state === "uploading" ? "Cancel" : "Remove"} ${f.name}`} onClick={() => drop(f.id)}><Icon name="close" size={12} /></button>
          {f.state === "uploading" && <i style={{ width: `${f.progress * 100}%` }} />}
        </li>
      ))}</ul>}
      {since === null ? <textarea ref={field} rows={1} value={text} placeholder={placeholder} aria-label="Message" aria-keyshortcuts="/" onChange={(e) => setText(e.target.value)} onPaste={(e) => { if (!plain && e.clipboardData.files.length) { e.preventDefault(); take(e.clipboardData.files); } }} onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
        if (e.key === "Escape" && streaming) { e.preventDefault(); e.stopPropagation(); onStop?.(); }
      }} /> : <div className="ax-agent-thread-wave" role="img" aria-label="Recording">{Array.from({ length: 48 }, (_, i) => <i key={i} style={{ animationDelay: `${-((i * 173) % 900)}ms` }} />)}<span className="ax-num" suppressHydrationWarning>{formatDuration(Math.floor(Math.max(0, now - since) / 1000) * 1000 || 0)}</span></div>}
      <div className="ax-agent-thread-bar">
        {!plain && <><input ref={picker} type="file" multiple hidden onChange={(e) => { take(e.target.files); e.target.value = ""; }} /><AxButton square aria-label="Attach files" disabled={disabled} onClick={() => picker.current?.click()}><Icon name="plus" /></AxButton></>}
        {current && <DropdownMenu side="top" aria-label="Model" items={models!.map((m) => ({ label: m.name, description: m.description, checked: m.id === current.id, onSelect: () => { setModel(m.id); onModelChange?.(m); } }))} trigger={({ triggerProps }) => <button type="button" className="ax-btn" aria-label={`Model: ${current.name}`} {...triggerProps}>{current.name}<Icon name="chevron" size={14} /></button>} />}
        <span className="ax-shell-space" />
        {since !== null ? <><AxButton square aria-label="Discard voice note" onClick={() => void finish(false)}><Icon name="close" /></AxButton><AxButton square tone="primary" autoFocus={start !== "dictating"} aria-label="Use voice note" onClick={() => void finish(true)}><Icon name="check" /></AxButton></> : <>
          {!plain && <AxButton square aria-label="Dictate" disabled={disabled} onClick={() => void record()}><Icon name="mic" /></AxButton>}
          {streaming && !can ? <AxButton square tone="primary" aria-label="Stop" onClick={onStop}><Icon name="stop" fill="currentColor" /></AxButton> : <AxButton square tone="primary" aria-label="Send message" disabled={!can} onClick={submit}><Icon name="up" /></AxButton>}
        </>}
      </div>
      <Live>{note}</Live>
    </div>
  );
}

/* ---------- Connection ---------- */

const PAUSES = [5, 10, 20, 30];
function useConnection(given: AgentThreadScreenProps["connection"], startOffline: boolean, onReconnect?: () => void) {
  const [state, setState] = useState<"online" | "offline" | "reconnecting">(startOffline ? "offline" : "online");
  const [tries, setTries] = useState(0);
  const [left, setLeft] = useState(PAUSES[0]);
  const [back, setBack] = useState(false);
  const now = given ?? state, before = useRef(now);
  useEffect(() => {
    if (given || startOffline) return;
    const off = () => { setTries(0); setState("offline"); }, on = () => setState("online");
    if (navigator.onLine === false) off();
    window.addEventListener("offline", off); window.addEventListener("online", on);
    return () => { window.removeEventListener("offline", off); window.removeEventListener("online", on); };
  }, [given, startOffline]);
  useEffect(() => {
    if (given || state !== "offline") return;
    let n = PAUSES[Math.min(tries, PAUSES.length - 1)];
    setLeft(n);
    const timer = setInterval(() => { n -= 1; setLeft(n); if (n <= 0) setState("reconnecting"); }, 1000);
    return () => clearInterval(timer);
  }, [given, state, tries]);
  useEffect(() => {
    if (given || state !== "reconnecting") return;
    const timer = setTimeout(() => { if (navigator.onLine === false) { setTries((t) => t + 1); setState("offline"); } else setState("online"); }, 1200);
    return () => clearTimeout(timer);
  }, [given, state]);
  useEffect(() => {
    const was = before.current; before.current = now;
    if (now !== "online") return setBack(false);
    if (was === "online") return;
    setBack(true);
    const timer = setTimeout(() => setBack(false), 2600);
    return () => clearTimeout(timer);
  }, [now]);
  return { now, back, left: given ? null : left, retry: () => { onReconnect?.(); if (!given) setState("reconnecting"); } };
}

/* ---------- Screen ---------- */

const STORY = "Is the queue decision blocking anything else?";
export function AgentThreadScreen({
  messages, onSend, onStop, onRetry, connection, onReconnect, lastSeen, awayAfter = 5, onMarkRead, decisions, onDecide, onLater, tasks = TASKS, onShowTask, running = { running: 9, needs: 5 }, onOpenTask, onOpenInbox,
  artifacts = ARTIFACTS, suggested, models, upload, transcribe, simulate, labels, workspace = "AgentUI", user, loading, empty, onNavigate, className,
}: AgentThreadScreenProps) {
  const t = { ...LABELS, ...labels };
  const sample = !messages;
  const first = simulate === "scrolled" || simulate === "away" ? [...HISTORY, ...SAMPLE] : simulate === "live" ? HISTORY : simulate === "error" ? [...SAMPLE, { id: "e1", role: "user" as const, at: min(3), text: "Compare the costs over a year.", status: "sent" as const }, { id: "e2", role: "agent" as const, at: min(3), parts: [{ kind: "text" as const, text: "SQS comes to about $1,080 a year. Kafka" }, { kind: "error" as const, text: "The answer broke off: the model didn’t respond." }] }, { id: "e3", role: "user" as const, at: min(1), text: "And with two regions?", status: "failed" as const }] : SAMPLE;
  const player = useThreadPlayer(first);
  // Answers to decisions, and what waits for the connection
  const [extra, setExtra] = useState<ThreadMessage[]>(simulate === "offline" && sample ? [{ id: "q0", role: "user", at: NOW, text: "Also add the cost per month to the summary.", status: "queued" }] : []);
  const n = useRef(0), composer = useRef<ThreadComposerHandle>(null);
  const net = useConnection(connection, simulate === "offline", onReconnect);
  const online = net.now === "online";
  const base = empty ? [] : messages ?? player.messages;
  const list = empty ? [] : [...base, ...extra].map((m, i) => [m, i] as const).sort((a, b) => (a[0].at || 0) - (b[0].at || 0) || a[1] - b[1]).map(([m]) => m);
  const busy = list.some((m) => m.role === "agent" && m.streaming);

  const reply = (text: string) => player.play(async (p) => {
    await p.wait(400);
    if (/queue|kafka|sqs|block/i.test(text)) {
      await p.tools([{ label: "Checked every task that depends on the queue", ms: 1500 }, { label: "Read the project plan", ms: 900 }, { label: "Looked at Priya’s calendar", ms: 2300 }]);
      await p.wait(500);
      await p.say("Only one thing: the **dashboard task** starts once events arrive. It can wait until Friday without moving the date.\n\nIf you decide today, the pipeline is ready to show on Thursday morning.");
      p.add({ kind: "task", task: { id: "ingest", title: "Ingest pipeline for Northwind", status: "Waiting for the queue decision", steps: { done: 3, total: 4 } } });
    } else {
      await p.tools([{ label: "Searched the project", ms: 1100 }, { label: "Read 3 related files", ms: 1700 }]);
      await p.wait(400);
      await p.say("Got it. I’ve added that to the plan and handed it to an agent. You’ll see it under Tasks, and I’ll only come back if I need a decision.");
    }
  });
  const play = useLatest(() => {
    if (simulate === "live") player.play(async (p) => {
      await p.wait(500); p.ask("Where are we on the ingest pipeline?"); await p.wait(600);
      await p.tools([{ label: "Read the pipeline task", ms: 900 }, { label: "Checked last night’s load test", ms: 2600 }, { label: "Looked up the Northwind contract", ms: 1700 }]);
      await p.wait(700);
      await p.say("Three of four steps are done, and last night’s load test held **2,400 events a second**. What’s left is the queue, and I need your call on it.");
      p.add({ kind: "task", task: { id: "ingest", title: "Ingest pipeline for Northwind", status: "Waiting for the queue decision", steps: { done: 3, total: 4 } } });
      p.add({ kind: "decision", ask: { id: "queue", question: DECISIONS[0].question, task: "Ingest pipeline" } });
      setDocked(true);
    }, HISTORY);
    if (simulate === "scrolled") player.play(async (p) => { await p.wait(700); p.ask(STORY); await p.say(Array(4).fill("Only the dashboard task waits for it, and it can wait until Friday. Everything else runs on: the parser is merged, the retries are merged, and the load test is done.").join("\n\n")); }, first);
  });
  const [docked, setDocked] = useState(!simulate || simulate === "decision" || simulate === "away");
  useEffect(() => { if (!sample || loading || empty) return; play.current(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [simulate, loading, empty, sample]);

  const deliver = (text: string, attachments: ThreadAttachment[]) => {
    onSend?.(text, attachments);
    if (!sample) return;
    player.setMessages((l) => [...l, { id: `me${++n.current}`, role: "user", at: Date.now(), text, attachments, status: "sent" }]);
    reply(text);
  };
  const send = (text: string, attachments: ThreadAttachment[]) => {
    if (online) deliver(text, attachments);
    else setExtra((l) => [...l, { id: `wait${++n.current}`, role: "user", at: Date.now(), text, attachments, status: "queued" }]);
  };
  // Back online: what waited goes out in order
  const flush = useLatest(() => { const waiting = extra.filter((m) => m.role === "user" && m.status === "queued"); if (!waiting.length) return; setExtra((l) => l.filter((m) => !waiting.includes(m))); waiting.forEach((m) => { if (m.role === "user") deliver(m.text, m.attachments ?? []); }); });
  useEffect(() => { if (online) flush.current(); }, [online, flush]);
  const retry = (id: string) => {
    onRetry?.(id);
    if (!sample) return;
    const m = list.find((x) => x.id === id);
    player.setMessages((l) => l.map((x) => (x.id !== id ? x : x.role === "user" ? { ...x, status: "sent" } : { ...x, parts: x.parts.filter((p) => p.kind !== "error"), stopped: true })));
    reply(m?.role === "user" ? m.text : "Compare the costs");
  };

  /* Decisions */
  const asked = empty || loading || !docked ? EMPTY_LIST : decisions ?? (sample ? (simulate === "decision" ? FOUR : DECISIONS) : EMPTY_LIST);
  const [answered, setAnswered] = useState<string[]>([]);
  const [reveal, setReveal] = useState(0);
  const [said, setSaid] = useState("");
  const open = asked.filter((d) => !answered.includes(d.id));
  const decide = (id: string, answer: DecisionAnswer) => {
    const d = asked.find((x) => x.id === id);
    const words = answer === "approve" ? "Approve" : answer === "decline" ? "Decline" : "text" in answer ? answer.text : d?.options?.find((o) => o.id === answer.option)?.title ?? answer.option;
    setAnswered((l) => [...l, id]);
    setExtra((l) => [...l, { id: `answer-${id}`, role: "user", at: Date.now(), text: words, answers: { id, question: d?.question ?? "" } }]);
    setSaid(`Answered: ${words}`);
    if (open.length <= 1 && document.activeElement?.closest(".ax-decision-card")) requestAnimationFrame(() => composer.current?.focus());
    onDecide?.(id, answer);
  };
  const needs = Math.max(0, running.needs - answered.length);
  const inbox = (id?: string) => (onOpenInbox ? onOpenInbox(id) : onNavigate?.("Inbox"));

  /* Tasks in the work area */
  const known = list.flatMap((m) => (m.role === "agent" ? m.parts.flatMap((p) => (p.kind === "task" ? [p.task] : [])) : []));
  const [taskId, setTaskId] = useState<string | null>(known[0]?.id ?? "ingest");
  const task = known.findLast((x) => x.id === taskId), detail = taskId && Object.hasOwn(tasks, taskId) ? tasks[taskId] : undefined;
  const showTask = (id: string) => { setTaskId(id); area.show("task"); onOpenTask?.(id); };
  const area = useWorkArea({
    artifacts, defaultOpen: loading || known.length > 0,
    newTab: { sources: suggested ?? Object.keys(artifacts).slice(0, 4).map((name) => ({ id: name, title: name, artifact: name })) },
    tabs: [{ id: "task", title: "Task", icon: "tasks", content: loading ? <SkeletonDetail label="Loading task" /> : !empty && taskId && (task || detail) ? (
      <Detail title={task?.title ?? taskId} text={detail?.project} foot={<Button size="sm" variant="secondary" onClick={() => (onShowTask ? onShowTask(taskId) : onNavigate?.("Tasks"))}>Show in Tasks</Button>}>
        {detail?.goal && <p className="ax-agent-thread-goal">{detail.goal}</p>}
        <DetailSection title="About"><Facts items={[{ label: "Status", value: task?.done ? <Tag tone="green">Done</Tag> : task?.status }, { label: "Started", value: detail?.started }, { label: "You decided", value: detail?.decided && `${detail.decided.question} ${detail.decided.answer}` }]} /></DetailSection>
        {!!detail?.steps?.length && <DetailSection title="Steps"><ul className="ax-agent-thread-steps">{detail.steps.map((s, i) => <li key={i} data-done={s.done || undefined}>{s.done ? <Icon name="check" size={13} /> : <i />}{s.label}<span className="ax-sr">, {s.done ? "done" : "to do"}</span></li>)}</ul></DetailSection>}
        {!!detail?.artifacts?.length && <DetailSection title="Made so far"><ArtifactChips names={detail.artifacts} onOpen={(name) => area.open(name, task?.title)} /></DetailSection>}
        {!!detail?.history?.length && <DetailSection title="What happened"><ul className="ax-agent-thread-history">{detail.history.map((h, i) => <li key={i}><span>{h.text}</span><time className="ax-num">{h.at}</time></li>)}</ul></DetailSection>}
      </Detail>
    ) : <EmptyState bare tall icon={null} title="No task open" text="Open one from the conversation." /> }],
  });

  /* While you were away */
  const [seen, setSeen] = useState<number | null>(lastSeen ?? (simulate === "away" ? min(120) : null));
  const [prop, setProp] = useState(lastSeen);
  if (prop !== lastSeen) { setProp(lastSeen); setSeen(lastSeen ?? null); }
  useEffect(() => {
    let left = 0;
    const change = () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > awayAfter * 60_000) setSeen(left); };
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, [awayAfter]);
  const newFrom = seen === null ? -1 : list.findIndex((m) => m.at > seen);
  const news = newFrom < 0 ? [] : list.slice(newFrom).flatMap((m) => (m.role === "agent" ? m.parts : []));
  const awayItems: AwayItem[] = [...open.map((d) => ({ id: `ask:${d.id}`, title: d.question, kind: "needs-you" as const, detail: d.task })), ...news.flatMap((p): AwayItem[] => (p.kind === "task" && p.task.done ? [{ id: `task:${p.task.id}`, title: p.task.title, kind: "done", detail: p.task.status }] : p.kind === "error" ? [{ id: `error:${p.text}`, title: p.text, kind: "failed", action: false }] : []))];
  const awayCard = (m: ThreadMessage, i: number) => i === newFrom && awayItems.length > 0 && (
    <div className="ax-agent-thread-away" data-away>
      <AwaySummary since={seen!} now={sample ? NOW : undefined} items={awayItems} onAction={(id) => { const [kind, ...rest] = id.split(":"), key = rest.join(":"); if (kind === "task") showTask(key); else setReveal((r) => r + 1); }} onDismiss={() => { setSeen(null); onMarkRead?.(); }} />
      <p><span>New since you left</span><button type="button" onClick={() => { setSeen(null); onMarkRead?.(); }}>{t.markRead}</button><button type="button" onClick={() => inbox()}>Open Inbox</button></p>
    </div>
  );
  const scope = useHotkeys<HTMLDivElement>({ "/": () => composer.current?.focus() });

  return (
    <AppShell active="Thread" nav={agentNav({ Inbox: empty || loading ? undefined : needs })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Task" className={cx("ax-agent-thread", className)}>
      <Styles id="agent-thread" css={css} />
      <PageHeader title={t.title}>
        {!loading && !empty && <span className="ax-agent-thread-counts ax-num">
          <button type="button" onClick={() => onNavigate?.("Tasks")}>{running.running} {t.running}</button>{needs > 0 && <><i aria-hidden="true">·</i><button type="button" data-needs onClick={() => (open.length ? setReveal((r) => r + 1) : inbox())}>{needs} {t.needsYou}</button></>}
        </span>}
      </PageHeader>
      <div className="ax-agent-thread-banner" role="status" data-state={net.now} data-show={!online || net.back || undefined}>{!online ? <><Icon name={net.now === "offline" ? "alert" : "refresh"} size={14} /><span>{net.now === "offline" ? t.offline : t.reconnecting}</span>{net.now === "offline" && <>{net.left !== null && <small className="ax-num" aria-hidden="true">Trying again in {Math.max(0, net.left)}s</small>}<button type="button" onClick={net.retry}>Retry now</button></>}</> : net.back ? <><Icon name="check" size={14} /><span>{t.backOnline}</span></> : null}</div>
      <div className="ax-agent-thread-main" ref={scope}>
        {empty && !loading ? <div className="ax-agent-thread-none"><EmptyState bare icon={null} title="No chats yet" text="What you ask and what the agents make shows up here." action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.("New chat")}>Start a chat</Button>} /></div> : (
          <ThreadLog key={loading ? "loading" : simulate ?? "thread"} busy={busy} jump={t.jump} startAt={loading ? undefined : seen !== null ? "[data-away]" : simulate === "scrolled" ? "[data-id=\"h3\"]" : undefined}>
            {loading ? <ThreadSkeleton /> : <ThreadMessages messages={list} agent={{ id: "orchestrator", name: t.orchestrator }} labels={t} answered={answered} before={awayCard} onOpenTask={(x) => showTask(x.id)} onOpenArtifact={(name) => area.open(name)} onRetry={retry}
              onAsk={(ask, done) => { if (done) { const el = scope.current?.querySelector<HTMLElement>(`[data-answer="${CSS.escape(ask.id)}"]`); el?.scrollIntoView({ block: "center", behavior: prefersReduced() ? "auto" : "smooth" }); } else if (open.some((d) => d.id === ask.id)) setReveal((r) => r + 1); else inbox(ask.id); }} />}
          </ThreadLog>
        )}
        <div className="ax-agent-thread-foot">
          <DecisionCard decisions={open} defaultFolded={simulate === "away"} onDecide={decide} onLater={onLater} reveal={reveal} />
          <ThreadComposer key={simulate} ref={composer} onSend={send} streaming={busy} onStop={() => { onStop?.(); if (sample) player.stop(); }} disabled={loading || empty} placeholder={t.placeholder} online={online} upload={upload} transcribe={transcribe} models={models} start={simulate === "uploading" || simulate === "dictating" ? simulate : undefined} />
        </div>
      </div>
      <Live>{said}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-agent-thread-counts { display: flex; align-items: center; gap: 5px; min-width: 0; margin-left: 4px; font-size: 12px; color: var(--x-muted); white-space: nowrap; } .ax-agent-thread-counts button:hover { color: var(--x-ink); } .ax-agent-thread-counts [data-needs] { color: color-mix(in srgb, var(--x-amber) 75%, var(--x-ink)); font-weight: 500; } .ax-agent-thread-counts i { font-style: normal; }
.ax-agent-thread-banner { display: none; align-items: center; gap: 8px; flex: none; margin: 0 18px 6px; padding: 7px 12px; border-radius: var(--x-r); font-size: 12px; line-height: 18px; background: color-mix(in srgb, var(--x-amber) 12%, transparent); animation: ax-agent-thread-drop .3s var(--x-ease); } .ax-agent-thread-banner[data-show] { display: flex; flex-wrap: wrap; } .ax-agent-thread-banner[data-state="online"] { background: color-mix(in srgb, var(--x-green) 12%, transparent); }
.ax-agent-thread-banner > svg { flex: none; } .ax-agent-thread-banner > span { flex: 1 1 160px; } .ax-agent-thread-banner small { color: var(--x-muted); font-size: 12px; } .ax-agent-thread-banner button { font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }
.ax-agent-thread-main { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.ax-agent-thread-log { position: relative; flex: 1 0 110px; min-height: 0; }
.ax-agent-thread-scroll { height: 100%; overflow: hidden auto; padding: 12px 18px 20px; } .ax-agent-thread-scroll:focus-visible { outline-offset: -2px; }
.ax-agent-thread-col { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; max-width: var(--th-col, 680px); margin: 0 auto; }
.ax-agent-thread-turn { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; animation: ax-agent-thread-rise .3s var(--x-ease); }
.ui-sklc-loading > .ax-agent-thread-turn + .ax-agent-thread-turn { margin-top: 22px; }
.ax-agent-thread-user { justify-self: end; max-width: 80%; min-width: 0; padding: 8px 12px; border-radius: 14px; background: var(--x-subtle); } .ax-agent-thread-user > p { white-space: pre-wrap; overflow-wrap: anywhere; } .ax-agent-thread-user > small { display: block; font-size: 12px; line-height: 18px; color: var(--x-muted); }
small.ax-agent-thread-state, .ax-agent-thread-user > small.ax-agent-thread-state { display: flex; align-items: center; gap: 5px; font-size: 12px; color: var(--x-muted); } .ax-agent-thread-user > .ax-agent-thread-state { margin-top: 3px; } .ax-agent-thread-state button { font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }
.ax-agent-thread-files { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-bottom: 4px; } .ax-agent-thread-files li { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: 12px; }
.ax-agent-thread-agent { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.ax-agent-thread-who { display: flex; align-items: center; gap: 8px; } .ax-agent-thread-who b { font-size: 12px; font-weight: 500; }
.ax-agent-thread-text { min-height: 20px; line-height: 21px; overflow-wrap: anywhere; } .ax-agent-thread-text > * + * { margin-top: 10px; } .ax-agent-thread-text b { font-weight: 600; } .ax-agent-thread-text code { padding: 1px 4px; border-radius: 4px; background: var(--x-subtle); font: 12px var(--x-mono); }
.ax-agent-thread-text li { position: relative; padding-left: 16px; } .ax-agent-thread-text li + li { margin-top: 3px; } .ax-agent-thread-text li::before { content: ""; position: absolute; left: 4px; top: 9px; width: 4px; height: 4px; border-radius: 50%; background: var(--x-faint); }
.ax-agent-thread-caret { display: inline-block; width: 7px; height: 14px; margin-left: 3px; border-radius: 2px; vertical-align: -2px; background: var(--x-muted); animation: ax-agent-thread-breathe 1s ease-in-out infinite alternate; }
.ax-agent-thread-tools { min-width: 0; color: var(--x-muted); } .ax-agent-thread-tools > button { display: flex; align-items: center; max-width: 100%; min-height: 24px; border-radius: var(--x-rs); white-space: pre; } .ax-agent-thread-tools > button:hover { color: var(--x-ink); } .ax-agent-thread-tools > button > svg { flex: none; margin-left: 4px; transition: rotate .2s var(--x-ease); } .ax-agent-thread-tools > button[aria-expanded="true"] > svg { rotate: 90deg; }
.ax-agent-thread-tools ul { padding: 4px 0 2px 2px; } .ax-agent-thread-tools li { display: flex; align-items: center; gap: 8px; min-height: 26px; } .ax-agent-thread-tools li > .ax-cut { flex: 0 1 auto; } .ax-agent-thread-ms { margin-left: auto; font-size: 12px; }
.ax-agent-thread-tick { display: grid; place-items: center; flex: none; width: 16px; } .ax-agent-thread-tick[data-status="done"] { color: var(--x-green); animation: ax-agent-thread-pop .25s var(--x-ease); } .ax-agent-thread-tick[data-status="failed"], .ax-agent-thread-bad { color: var(--x-danger); }
.ax-agent-thread-task { display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 14px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); background: var(--x-surface); } .ax-agent-thread-taskwords { flex: 1; min-width: 0; } .ax-agent-thread-taskwords > * { display: block; } .ax-agent-thread-taskwords b { font-weight: 500; } .ax-agent-thread-taskwords small { font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-agent-thread-ring { flex: none; fill: none; stroke: var(--x-border2); stroke-width: 2.500; } .ax-agent-thread-ring circle + circle { stroke: var(--x-blue); transition: stroke-dasharray .4s var(--x-ease); } .ax-agent-thread-ring [data-full] { stroke: var(--x-green) !important; }
.ax-agent-thread-done { display: grid; place-items: center; flex: none; width: 18px; height: 18px; border-radius: 50%; color: var(--x-surface); background: var(--x-green); }
.ax-agent-thread-ask { display: flex; align-items: center; gap: 6px; justify-self: start; max-width: 100%; min-height: 24px; color: color-mix(in srgb, var(--x-amber) 70%, var(--x-ink)); } .ax-agent-thread-ask > svg, .ax-agent-thread-ask > :last-child { flex: none; } .ax-agent-thread-ask[data-done] { color: var(--x-muted); } .ax-agent-thread-ask:hover { text-decoration: underline; text-underline-offset: 2px; }
.ax-agent-thread-error { display: flex; align-items: flex-start; gap: 7px; color: var(--x-danger); } .ax-agent-thread-error > svg { flex: none; margin-top: 3px; } .ax-agent-thread-error button { flex: none; font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }
.ax-agent-thread-away { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; } .ax-agent-thread-away > p { display: flex; flex-wrap: wrap; gap: 4px 14px; padding-top: 8px; border-top: .5px solid var(--x-border2); font-size: 12px; color: var(--x-muted); } .ax-agent-thread-away > p > span { flex: 1; } .ax-agent-thread-away > p button { font-weight: 500; } .ax-agent-thread-away > p button:hover { color: var(--x-ink); }
.ax-agent-thread-jump { position: absolute; left: 50%; bottom: 10px; z-index: 3; display: flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 99px; translate: -50% 0; font-size: 12px; font-weight: 500; white-space: nowrap; background: var(--x-overlay); box-shadow: var(--x-pop); animation: ax-agent-thread-rise .25s var(--x-ease); } .ax-agent-thread-jump span { color: var(--x-muted); }
.ax-agent-thread-foot { display: flex; flex-direction: column; flex: 0 1 auto; min-height: 0; width: 100%; max-width: calc(var(--th-col, 680px) + 36px); margin: 0 auto; padding: 0 18px 14px; } .ax-agent-thread-foot .ax-decision-card__card { margin-bottom: 8px; } .ax-agent-thread-foot > .ax-decision-card { flex: 0 1 auto; width: auto; max-width: none; min-height: 0; margin: 0 -4px; padding: 0 4px; overflow: hidden auto; scrollbar-width: none; } .ax-agent-thread-foot > .ax-agent-thread-composer { flex: none; }
.ax-agent-thread-none { display: grid; place-items: center; flex: 1; min-height: 0; padding: 18px; }
.ax-agent-thread-composer { position: relative; padding: 10px; border-radius: 16px; background: var(--x-surface); box-shadow: 0 0 0 .5px var(--x-border2), 0 1px 3px rgba(0,0,0,.05); transition: box-shadow .16s; } .ax-agent-thread-composer:focus-within { box-shadow: 0 0 0 1px var(--x-border2), 0 2px 8px rgba(0,0,0,.06); }
.ax-agent-thread-composer textarea { display: block; width: 100%; min-height: 24px; max-height: 208px; padding: 2px 4px; resize: none; }
.ax-agent-thread-bar { display: flex; align-items: center; gap: 4px; margin-top: 8px; }
.ax-agent-thread-drafts { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; } .ax-agent-thread-drafts li { position: relative; display: flex; align-items: center; gap: 6px; max-width: 100%; height: 28px; padding: 0 5px 0 9px; border-radius: var(--x-r); overflow: hidden; font-size: 12px; background: var(--x-subtle); } .ax-agent-thread-drafts small { flex: none; font-size: 12px; color: var(--x-muted); } .ax-agent-thread-drafts li[data-state="failed"] small { color: var(--x-danger); } .ax-agent-thread-drafts li > button:not([class]) { font-weight: 500; } .ax-agent-thread-drafts li > i { position: absolute; left: 0; bottom: 0; height: 2px; background: var(--x-blue); transition: width .15s linear; }
.ax-agent-thread-wave { display: flex; align-items: center; gap: 3px; height: 24px; padding: 0 4px; overflow: hidden; } .ax-agent-thread-wave i { flex: 0 1 2px; min-width: 1px; height: 16px; border-radius: 1px; background: var(--x-muted); animation: ax-agent-thread-wave .9s ease-in-out infinite alternate; } .ax-agent-thread-wave span { margin-left: auto; font-size: 12px; color: var(--x-muted); }
.ax-agent-thread-goal { margin-top: 10px; }
.ax-agent-thread-steps li { display: flex; align-items: center; gap: 8px; min-height: 26px; } .ax-agent-thread-steps li[data-done] { color: var(--x-muted); } .ax-agent-thread-steps svg { flex: none; color: var(--x-green); } .ax-agent-thread-steps i { flex: none; width: 13px; height: 13px; border: 1.5px dashed var(--x-border2); border-radius: 50%; }
.ax-agent-thread-history li { display: flex; gap: 12px; padding: 4px 0; } .ax-agent-thread-history span { flex: 1; min-width: 0; } .ax-agent-thread-history time { flex: none; font-size: 12px; color: var(--x-muted); }
@keyframes ax-agent-thread-rise { from { opacity: 0; transform: translateY(8px); } }
@keyframes ax-agent-thread-drop { from { opacity: 0; transform: translateY(-6px); } }
@keyframes ax-agent-thread-pop { from { opacity: 0; transform: scale(.4); } }
@keyframes ax-agent-thread-breathe { from { opacity: .25; } to { opacity: .8; } }
@keyframes ax-agent-thread-wave { from { transform: scaleY(.15); opacity: .4; } }
@container ax-shell-main (max-width: 560px) { .ax-agent-thread-scroll { padding-inline: 12px; } .ax-agent-thread-user { max-width: 88%; } .ax-agent-thread-foot { padding: 0 8px 8px; } .ax-agent-thread-banner { margin-inline: 12px; } }
@media (pointer: coarse) { .ax-agent-thread-composer .ax-btn { height: 36px; min-width: 36px; } .ax-agent-thread-tools > button, .ax-agent-thread-ask { min-height: 36px; } }
`;
