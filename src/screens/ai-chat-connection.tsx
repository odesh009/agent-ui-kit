"use client";

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../components/button";
import { SegmentedControl } from "../components/segmented-control";
import { AgentStyles, Dot, formatDuration, Tag, type Tone } from "../lib/agent";
import { cx, Icon, Live, Mark, Styles, useLatest, useWidth } from "../lib/core";
import { appNav, AppShell, EmptyState, Loading, PageHeader, ShellResizer, Skeleton, SkeletonLines, SkeletonRows, Spinner, useNotify, type ShellChat } from "../lib/shell";
import { ThreadComposer, ThreadLog, ThreadMessages, ThreadSkeleton, useThreadPlayer, type ThreadPlayer } from "./agent-thread";

/*
 * AI Chat / Fix Connection – the assistant tests a broken connection step by step, says what is wrong and changes the
 * field in place. Nothing is saved until every check passes and you say so.
 */

/* ---------- Chat beside a second area ---------- */

export type ChatSplitProps = {
  chat: ReactNode;
  /** What the chat works on */
  children: ReactNode;
  /** Name of the second area, in the switch on phones */
  label: string;
  /** Puts an amber dot on one side of the switch */
  waiting?: "chat" | "side" | null;
  /** Drag the edge; false keeps the width */
  resizable?: boolean;
  className?: string;
};
/** A narrow chat on the left, its subject on the right. Under 700px one of them shows, with a switch */
export function ChatSplit({ chat, children, label, waiting, resizable = true, className }: ChatSplitProps) {
  const box = useRef<HTMLDivElement>(null), width = useWidth(box, 1100);
  const [size, setSize] = useState<number | null>(null);
  const [side, setSide] = useState<"chat" | "side">("chat");
  const phone = width > 0 && width < 700, initial = width < 1000 ? 330 : 380, max = Math.max(300, Math.min(560, width - 420));
  const now = Math.min(size ?? initial, max);
  const dot = (id: "chat" | "side", text: string) => <span className="ax-ai-chat-connection-switch">{text}{waiting === id && <><Dot tone="amber" /><span className="ax-sr">, waits for you</span></>}</span>;
  return (
    <div ref={box} className={cx("ax-ai-chat-connection-split", className)} data-phone={phone || undefined} style={{ "--chat": `${now}px` } as CSSProperties}>
      <Styles id="ai-chat-connection" css={css} />
      <AgentStyles />
      {phone && <div className="ax-ai-chat-connection-tabs"><SegmentedControl kind="tabs" size="sm" variant="tray" fullWidth aria-label="View" value={side} onChange={setSide} options={[{ value: "chat", label: dot("chat", "Chat") }, { value: "side", label: dot("side", label) }]} /></div>}
      <div className="ax-ai-chat-connection-chat" hidden={phone && side !== "chat"}>{chat}{resizable && !phone && <ShellResizer label="Resize chat" value={now} min={300} max={max} initial={initial} onChange={setSize} />}</div>
      <section className="ax-ai-chat-connection-side" aria-label={label} hidden={phone && side !== "side"}>{children}</section>
    </div>
  );
}

/* ---------- Screen ---------- */

export type AiChatConnectionScreenProps = {
  /** The message the screen opens with; the sample plays it */
  prompt?: string;
  onPrompt?: (prompt: string) => void;
  /** The checks run, from the assistant or from Test connection */
  onTest?: () => void;
  /** The assistant's fix was taken: the field and its new value, not saved yet */
  onApply?: (field: string, value: string) => void;
  /** Only offered once every check passes */
  onSave?: () => void;
  /** The chats in the sidebar */
  chats?: ShellChat[];
  loading?: boolean;
  /** Nothing asked yet */
  empty?: boolean;
  /** Workspace name in the sidebar */
  workspace?: string;
  onNavigate?: (label: string) => void;
  className?: string;
};

type State = "idle" | "running" | "passed" | "warning" | "failed" | "skipped";
type Check = { id: string; label: string; state: State; found?: string; ms?: number };
type Fields = Record<string, string>;
const PROMPT = "Write post fails with a 401 since this morning. Can you fix the connection?";
const CHATS: ShellChat[] = [{ id: "fix", title: "Write post fails with a 401" }, { id: "slack", title: "Slack channel for alerts" }, { id: "hook", title: "Webhook sends twice" }];
const LABELS: [id: string, label: string, hint?: string][] = [["name", "Name"], ["url", "Address"], ["key", "API key", "Stored in the vault, only the end shows"], ["model", "Model"], ["timeout", "Timeout"]];
const FIELDS: Fields = { name: "OpenAI production", url: "https://api.openai.com/v1", key: "••••••••a91f", model: "gpt-5-pro", timeout: "30 seconds" };
const NEW_KEY = "••••••••7c2e", NEW_MODEL = "gpt-5";
const CHECKS: Check[] = [["reach", "Reach the server"], ["login", "Sign in with the key"], ["model", "Use the model"], ["send", "Send a test request"], ["limit", "Room under the rate limit"]].map(([id, label]) => ({ id, label, state: "idle" }));
const WORD: Record<State, { label: string; tone: Tone }> = { idle: { label: "Not run", tone: "gray" }, running: { label: "Running", tone: "blue" }, passed: { label: "Passed", tone: "green" }, warning: { label: "Check this", tone: "amber" }, failed: { label: "Failed", tone: "red" }, skipped: { label: "Skipped", tone: "gray" } };
/** What each check finds with these settings */
function results(f: Fields): Check[] {
  const key = f.key === NEW_KEY, model = f.model === NEW_MODEL;
  const make = (i: number, state: State, found: string, ms?: number): Check => ({ ...CHECKS[i], state, found, ms });
  return [
    make(0, "passed", "Answered from Frankfurt", 84),
    key ? make(1, "passed", "Key belongs to the project Marketing", 212) : make(1, "failed", "401: this key was replaced on Monday", 190),
    !key ? make(2, "skipped", "Needs a working key") : model ? make(2, "passed", "gpt-5 is on for this project", 160) : make(2, "failed", "404: gpt-5-pro isn’t on for this project", 175),
    key && model ? make(3, "passed", "Wrote one test sentence", 1240) : make(3, "skipped", "Needs the checks above"),
    key && model ? make(4, "passed", "38% used this minute", 60) : make(4, "skipped", "Needs the checks above"),
  ];
}

type Ask = { open: string | null; picked: Record<string, string>; pick: (ask: string, id: string, label: string) => void };
const AskContext = createContext<Ask>({ open: null, picked: {}, pick: () => {} });
/** Quick answers under a question; they close once one was picked */
function Answers({ id, options }: { id: string; options: { id: string; label: string }[] }) {
  const { open, picked, pick } = useContext(AskContext);
  if (picked[id]) return <p className="ax-ai-chat-connection-picked"><Icon name="check" size={13} />{picked[id]}</p>;
  return <div className="ax-ai-chat-connection-answers" role="group" aria-label="Answers">{options.map((o, i) => <Button key={o.id} size="sm" variant={i ? "secondary" : "primary"} disabled={open !== id} onClick={() => pick(id, o.id, o.label)}>{o.label}</Button>)}</div>;
}

export function AiChatConnectionScreen({ prompt = PROMPT, onPrompt, onTest, onApply, onSave, chats = CHATS, loading, empty, workspace = "AgentUI", onNavigate, className }: AiChatConnectionScreenProps) {
  const notify = useNotify();
  const player = useThreadPlayer([]);
  const [saved, setSaved] = useState(FIELDS);
  const [fields, setFields] = useState(FIELDS);
  const [checks, setChecks] = useState(CHECKS);
  const [fresh, setFresh] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const now = useRef(FIELDS), answer = useRef<((id: string) => void) | null>(null), n = useRef(0);
  const passed = checks.every((c) => c.state === "passed"), testing = checks.some((c) => c.state === "running");
  const changed = LABELS.some(([id]) => fields[id] !== saved[id]);
  const problem = checks.find((c) => c.state === "failed");

  const apply = (id: string, value: string) => { now.current = { ...now.current, [id]: value }; setFields(now.current); setFresh(id); setChecks(CHECKS); onApply?.(id, value); };
  const test = async (p: ThreadPlayer) => {
    onTest?.();
    const found = results(now.current);
    setChecks(CHECKS);
    for (const c of found) {
      if (c.state !== "skipped") { setChecks((l) => l.map((x) => (x.id === c.id ? { ...x, state: "running" } : x))); await p.wait(Math.min(1100, 500 + (c.ms ?? 0))); }
      setChecks((l) => l.map((x) => (x.id === c.id ? c : x)));
    }
    return found.find((c) => c.state === "failed");
  };
  const ask = (p: ThreadPlayer, options: { id: string; label: string }[]) => {
    const id = `ask${++n.current}`;
    p.add({ kind: "node", id, node: <Answers id={id} options={options} /> });
    setOpen(id);
    return new Promise<string>((done) => { answer.current = done; });
  };
  const pick = (id: string, option: string, label: string) => { setPicked((l) => ({ ...l, [id]: label })); setOpen(null); answer.current?.(option); answer.current = null; };
  const save = () => { setSaved(now.current); setFresh(null); onSave?.(); notify("Connection saved", { kind: "success", description: "Write post runs again with the next trigger." }); };

  // Tests, explains and offers a fix until everything passes
  const repair = async (p: ThreadPlayer) => {
    for (;;) {
      const wrong = await test(p);
      if (!wrong) break;
      if (wrong.id === "login") {
        await p.say("The server answers, but it turns the key down. The one ending in **a91f** was replaced on Monday. The vault has its successor, ending in **7c2e**, made by Priya for the same project.");
        const choice = await ask(p, [{ id: "fix", label: "Use the new key" }, { id: "no", label: "Leave it" }]);
        if (choice !== "fix") return p.say("Then I’ll leave it as it is. Write post keeps failing until the key changes.");
        apply("key", NEW_KEY);
        await p.say("Changed, not saved yet. I’ll test again.");
      } else {
        await p.say("The key works now. One more thing: this project may not use `gpt-5-pro`. It can use `gpt-5`, which is what Write post ran on until last week.");
        const choice = await ask(p, [{ id: "fix", label: "Switch to gpt-5" }, { id: "no", label: "Leave it" }]);
        if (choice !== "fix") return p.say("OK. Ask an admin to turn on `gpt-5-pro` for the project Marketing, then test again.");
        apply("model", NEW_MODEL);
        await p.say("Switched. Testing everything once more.");
      }
      await p.wait(300);
    }
    await p.say("All five checks pass. Shall I save the connection?");
    if ((await ask(p, [{ id: "save", label: "Save connection" }, { id: "no", label: "Not yet" }])) === "save") { save(); await p.say("Saved. The 3 failed runs of Write post can be started again from Runs."); }
    else await p.say("Nothing is saved. The button on the right stays ready.");
  };
  const start = (text: string) => {
    setOpen(null); answer.current = null;
    player.play(async (p) => {
      p.ask(text);
      await p.wait(500);
      await p.say(/thank|great/i.test(text) ? "You’re welcome." : "I’ll test the connection step by step. You can follow along beside the chat.");
      if (!/thank|great/i.test(text)) await repair(p);
    });
  };
  const send = (text: string) => { onPrompt?.(text); start(text); };
  const again = () => { setOpen(null); answer.current = null; player.play(async (p) => { await repair(p); }); };
  const first = useLatest(() => { now.current = FIELDS; setFields(FIELDS); setSaved(FIELDS); setChecks(CHECKS); setPicked({}); player.setMessages([]); start(prompt); });
  useEffect(() => { if (!loading && !empty && prompt) first.current(); }, [prompt, loading, empty, first]);

  const idle = !loading && !player.messages.length;
  const chat = <>
    {idle ? <div className="ax-agent-thread-none"><EmptyState bare icon={<Icon name="link" />} title="Something not connecting?" text="I test the connection step by step and tell you what’s wrong." action={<Button size="sm" variant="secondary" onClick={() => send("Test the connection.")}>Test the connection</Button>} /></div>
      : <ThreadLog key={loading ? "loading" : "chat"} busy={player.busy && !open}>{loading ? <ThreadSkeleton /> : <AskContext value={{ open, picked, pick }}><ThreadMessages messages={player.messages} agent={{ id: "fixer", name: "Assistant", color: "blue" }} /></AskContext>}</ThreadLog>}
    <div className="ax-agent-thread-foot"><ThreadComposer plain onSend={send} streaming={player.busy && !open} onStop={() => { player.stop(); setChecks((l) => l.map((c) => (c.state === "running" ? { ...c, state: "idle" } : c))); }} disabled={loading} placeholder="Ask about the connection" /></div>
  </>;
  return (
    <AppShell active={loading ? undefined : "fix"} defaultSidebarOpen={false} nav={appNav} chats={chats} sideCards={false} workspace={workspace} onNavigate={onNavigate} notify={notify} className={cx("ax-ai-chat-connection", className)}>
      <PageHeader title={loading ? <Skeleton width={180} height={11} line={20} /> : "Fix a connection"} />
      <ChatSplit chat={chat} label="Connection" waiting={open ? "chat" : null}>
        <div className="ax-ai-chat-connection-page">
          <div className="ax-ai-chat-connection-head">
            {loading ? <Skeleton width={36} height={36} radius={9} /> : <Mark name="OpenAI" size={36} />}
            <div><h2>{loading ? <Skeleton width={130} height={11} line={22} /> : fields.name}</h2><p role="status">{loading ? <Skeleton width={90} height={9} line={18} /> : <><Dot tone={testing ? "blue" : passed ? "green" : problem ? "red" : "gray"} />{testing ? "Testing" : passed ? (changed ? "Works, not saved yet" : "Connected") : problem ? "Not working" : "Not tested yet"}</>}</p></div>
            <span className="ax-shell-space" />
            <Button size="sm" variant="secondary" disabled={loading || player.busy && !open} onClick={again}>Test connection</Button>
            {passed && changed && <Button size="sm" onClick={() => { if (open && player.busy) pick(open, "save", "Save connection"); else save(); }}>Save</Button>}
          </div>
          <h3>Settings</h3>
          {loading ? <Loading label="Loading connection"><SkeletonLines count={5} /></Loading> : <dl className="ax-ai-chat-connection-fields">{LABELS.map(([id, label, hint]) => {
            const was = saved[id], value = fields[id], diff = was !== value;
            return <div key={id} data-fresh={fresh === id || undefined}><dt>{label}{hint && <small>{hint}</small>}</dt><dd dir="auto">{diff && <del><span className="ax-sr">Before: </span>{was}</del>}<span key={value}>{diff && <span className="ax-sr">Now: </span>}{value}</span>{diff && !player.busy && <button type="button" aria-label={`Take back ${label}`} onClick={() => { now.current = { ...now.current, [id]: was }; setFields(now.current); setChecks(CHECKS); }}>Undo</button>}</dd></div>;
          })}</dl>}
          <h3>Checks</h3>
          {loading ? <Loading label="Loading checks"><SkeletonRows count={5} text={false} /></Loading> : <ol className="ax-ai-chat-connection-checks">{checks.map((c, i) => (
            <li key={c.id} data-state={c.state} aria-label={`${c.label}: ${WORD[c.state].label}${c.found ? `. ${c.found}` : ""}`}>
              <span className="ax-ai-chat-connection-mark">{c.state === "running" ? <Spinner size={15} /> : c.state === "passed" ? <Icon name="check" size={13} strokeWidth={2.500} /> : c.state === "failed" ? <Icon name="close" size={13} strokeWidth={2.500} /> : <span className="ax-num">{i + 1}</span>}</span>
              <span className="ax-ai-chat-connection-words"><b className={c.state === "running" ? "ax-shimmer" : undefined}>{c.label}</b>{c.found && <small className="ax-cut" dir="auto" title={c.found}>{c.found}</small>}</span>
              {c.ms !== undefined && <span className="ax-num ax-muted">{formatDuration(c.ms)}</span>}{c.state !== "idle" && c.state !== "running" && <Tag key={c.state} tone={WORD[c.state].tone} className="ax-ai-chat-connection-badge">{WORD[c.state].label}</Tag>}
            </li>
          ))}</ol>}
          {!loading && <p className="ax-ai-chat-connection-note">{passed ? (changed ? "Every check passes. Save to use these settings." : "Used by Write post, Weekly digest and Alt texts.") : "Nothing is saved until every check passes."}</p>}
        </div>
      </ChatSplit>
      <Live>{testing || !checks.some((c) => c.state !== "idle") ? "" : passed ? "All checks passed" : problem ? `${problem.label} failed. ${problem.found}` : ""}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-ai-chat-connection-split { position: relative; display: flex; flex: 1; min-height: 0; border-top: .5px solid var(--x-border); } .ax-ai-chat-connection-split[data-phone] { flex-direction: column; }
.ax-ai-chat-connection-chat { position: relative; display: flex; flex-direction: column; flex: none; width: var(--chat); min-height: 0; border-right: .5px solid var(--x-border); } .ax-ai-chat-connection-side { position: relative; display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
[data-phone] > .ax-ai-chat-connection-chat { flex: 1; width: 100%; border: 0; } .ax-ai-chat-connection-split > [hidden] { display: none; }
.ax-ai-chat-connection-tabs { flex: none; padding: 8px 12px 6px; } .ax-ai-chat-connection-switch { display: inline-flex; align-items: center; gap: 6px; }
.ax-ai-chat-connection-chat .ax-agent-thread-scroll { padding-inline: 16px; } .ax-ai-chat-connection-chat .ax-agent-thread-foot { padding: 0 10px 10px; }
.ax-ai-chat-connection-answers { display: flex; flex-wrap: wrap; gap: 6px; } .ax-ai-chat-connection-picked { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--x-muted); }
.ax-ai-chat-connection-page { flex: 1; min-height: 0; overflow: hidden auto; container-type: inline-size; padding: 24px 28px 32px; } .ax-ai-chat-connection-page > * { max-width: 640px; margin-inline: auto; }
.ax-ai-chat-connection-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; } .ax-ai-chat-connection-head h2 { font-size: 15px; line-height: 22px; font-weight: 600; } .ax-ai-chat-connection-head p { display: flex; align-items: center; gap: 7px; font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-ai-chat-connection-page > h3 { margin-top: 26px; margin-bottom: 6px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-ai-chat-connection-fields > div { display: flex; gap: 6px 20px; padding: 10px 0; border-radius: var(--x-rs); } .ax-ai-chat-connection-fields > div + div { border-top: .5px solid var(--x-border); } .ax-ai-chat-connection-fields dt { flex: 0 0 190px; color: var(--x-muted); } .ax-ai-chat-connection-fields dt small { display: block; font-size: 12px; line-height: 16px; color: var(--x-faint); } .ax-ai-chat-connection-fields dd { display: flex; flex-wrap: wrap; gap: 2px 10px; flex: 1; min-width: 0; overflow-wrap: anywhere; } .ax-ai-chat-connection-fields del { color: var(--x-faint); } .ax-ai-chat-connection-fields dd button { margin-left: auto; font-size: 12px; color: var(--x-muted); text-decoration: underline; text-underline-offset: 2px; }
.ax-ai-chat-connection-fields [data-fresh] { animation: ax-ai-chat-connection-glow 1.8s ease-out; }
.ax-ai-chat-connection-checks li { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 6px 0; } .ax-ai-chat-connection-checks li + li { border-top: .5px solid var(--x-border); }
.ax-ai-chat-connection-mark { display: grid; place-items: center; flex: none; width: 24px; height: 24px; border-radius: 50%; font-size: 12px; color: var(--x-muted); background: var(--x-subtle); } [data-state="passed"] > .ax-ai-chat-connection-mark { color: var(--x-green); background: color-mix(in srgb, var(--x-green) 14%, transparent); } [data-state="failed"] > .ax-ai-chat-connection-mark { color: var(--x-red); background: color-mix(in srgb, var(--x-red) 14%, transparent); } [data-state="running"] > .ax-ai-chat-connection-mark { background: none; }
.ax-ai-chat-connection-words { flex: 1; min-width: 0; } .ax-ai-chat-connection-words > * { display: block; } .ax-ai-chat-connection-words b { width: fit-content; font-weight: 500; } .ax-ai-chat-connection-words small { font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-ai-chat-connection-checks .ax-num { font-size: 12px; }
.ax-ai-chat-connection-badge { animation: ax-ai-chat-connection-pop .25s var(--x-ease); } .ax-ai-chat-connection-note { padding-top: 14px; font-size: 12px; color: var(--x-muted); }
@keyframes ax-ai-chat-connection-pop { from { opacity: 0; transform: scale(.7); } }
@keyframes ax-ai-chat-connection-glow { from { background: color-mix(in srgb, var(--x-blue) 20%, transparent); box-shadow: 0 0 0 6px color-mix(in srgb, var(--x-blue) 20%, transparent); } to { background: transparent; box-shadow: 0 0 0 6px transparent; } }
@container (max-width: 480px) { .ax-ai-chat-connection-page { padding: 18px 14px; } .ax-ai-chat-connection-fields > div { flex-direction: column; } .ax-ai-chat-connection-fields dt { flex: none; } .ax-ai-chat-connection-checks li > .ax-muted { display: none; } }
`;
