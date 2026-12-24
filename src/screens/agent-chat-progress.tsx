"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Button } from "../components/button";
import { ToolCallCard, type ToolCallCardProps } from "../components/tool-call-card";
import { cx, Fold, Icon, Live, Mark, Styles } from "../lib/core";
import { appNav, AppShell, EmptyState, FileGlyph, Loading, PageHeader, ShellIcon, Skeleton, SkeletonLines, SkeletonRows, Spinner, useShell, useWorkArea, type ShellChat, type ShellUser } from "../lib/shell";
import { ThreadComposer, ThreadLog, ThreadMessages, ThreadSkeleton, useThreadPlayer, type ThreadMessage } from "./agent-thread";

/*
 * AI Chat / Progress – a plain chat with what the assistant does beside it: the steps so far, what it made, and what it
 * used. The panel is part of the page and folds away.
 */

export type AgentChatProgressScreenProps = {
  /** Called with the label of a sidebar item, and with "Folders" from an output */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray messages, steps, outputs and sources; sending waits */
  loading?: boolean;
  /** No chat yet; loading wins */
  empty?: boolean;
  className?: string;
};

type Step = { id: string; label: string; state: "done" | "running" };
type Used = { name: string; kind: "Upload" | "App" | "Web" | "Skill"; note: string };
const CHATS: ShellChat[] = [{ id: "churn", title: "Why customers left in Q3" }, { id: "deck", title: "Slides for the board" }, { id: "nps", title: "Survey answers by region", unread: true }, { id: "sql", title: "Query for active accounts" }];
const STEPS: Step[] = ["Read the uploaded export", "Cleaned 38 duplicate rows", "Pulled cancel dates from Stripe", "Matched 412 support tickets", "Grouped the reasons", "Checked three examples per group", "Wrote the summary"].map((label, i) => ({ id: `s${i}`, label, state: "done" }));
const OUTPUTS = ["churn-reasons-by-plan-and-region-2026-q3.csv", "churn-summary-for-the-leadership-team-2026-q3.md", "reasons-chart.png"];
const USED: Used[] = [{ name: "customers-q3.csv", kind: "Upload", note: "1,204 rows" }, { name: "Stripe", kind: "App", note: "3 calls" }, { name: "Zendesk", kind: "App", note: "412 tickets" }, { name: "Web search", kind: "Web", note: "2 pages" }, { name: "Data cleaning", kind: "Skill", note: "Used once" }];
const START = Date.UTC(2026, 9, 6, 13, 20);
const card = (id: string, props: ToolCallCardProps) => ({ kind: "node" as const, id, node: <ToolCallCard {...props} className="ax-agent-chat-progress-call" /> });
const SAMPLE: ThreadMessage[] = [
  { id: "u", role: "user", at: START, text: "Here’s the export of everyone who cancelled in Q3. Why did they leave, and which plan is hit hardest?", attachments: [{ id: "f", name: "customers-q3.csv", kind: "file", size: 184_000 }] },
  { id: "a", role: "agent", at: START + 90_000, parts: [
    { kind: "text", text: "I’ll match the export with your billing data and the support tickets from the last weeks before each cancellation." },
    card("c1", { name: "stripe.list_cancellations", summary: "Pulled cancel dates from Stripe", status: "success", duration: 1840, args: { from: "2026-07-01", to: "2026-09-30", limit: 500 }, result: { count: 186, with_reason: 121 } }),
    card("c2", { name: "zendesk.search_tickets", summary: "Matched 412 support tickets", status: "success", duration: 4210, args: { customers: 186, days_before_cancel: 30 }, result: { tickets: 412, customers_with_tickets: 97 } }),
    { kind: "text", text: "186 customers left. The three main reasons:\n\n- **Exports were too slow** (41%), almost all on the Team plan\n- The price after the trial (27%)\n- A missing calendar connection (14%)\n\nThe Team plan is hit hardest: it lost 6.2% of its customers, twice as many as the others. The slow export was fixed on September 18, so those 41% are worth an email." },
  ] },
];

/** A long file name gives way in the middle, so its end stays readable */
export function MiddleName({ name, keep = 12 }: { name: string; keep?: number }) {
  const cut = name.length > keep + 6 ? name.length - keep : name.length;
  return <span className="ax-agent-chat-progress-name" title={name}><Styles id="agent-chat-progress" css={css} /><span className="ax-sr">{name}</span><span aria-hidden="true">{name.slice(0, cut)}</span><span aria-hidden="true">{name.slice(cut)}</span></span>;
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  const [open, setOpen] = useState(true), id = useId();
  return (
    <section className="ax-agent-chat-progress-section" aria-labelledby={`${id}h`}>
      <h3><button type="button" id={`${id}h`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{title}{count !== undefined && <span className="ax-num ax-muted">{count}</span>}<Icon name="right" size={12} /></button></h3>
      <Fold open={open} id={id}>{children}</Fold>
    </section>
  );
}

const Toggle = ({ outputs }: { outputs: number }) => {
  const shell = useShell(), area = shell?.workArea, open = !!area?.isOpen && !shell?.narrow;
  return <Button size="sm" variant="ghost" className="ax-agent-chat-progress-toggle" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} progress${outputs ? `, ${outputs} outputs` : ""}`} icon={<ShellIcon name="tasks" size={14} />} onClick={() => (open ? area!.setOpen(false) : area?.show("progress"))}>Progress{outputs > 0 && <span className="ax-num ax-muted">{outputs}</span>}</Button>;
};

export function AgentChatProgressScreen({ onNavigate, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, className }: AgentChatProgressScreenProps) {
  const none = !!empty && !loading;
  const player = useThreadPlayer(SAMPLE);
  const [steps, setSteps] = useState(STEPS);
  const [outputs, setOutputs] = useState(OUTPUTS);
  const [used, setUsed] = useState(USED);
  const [earlier, setEarlier] = useState(false);
  const n = useRef(0);
  const shownSteps = none ? [] : steps, made = none || loading ? [] : outputs;
  const hidden = earlier ? 0 : Math.max(0, shownSteps.length - 5);

  const send = (text: string) => player.play(async (p) => {
    const run = ++n.current;
    const step = async (label: string, work: Promise<unknown>) => { const id = `r${run}-${label}`; setSteps((l) => [...l, { id, label, state: "running" }]); await work; setSteps((l) => l.map((s) => (s.id === id ? { ...s, state: "done" } : s))); };
    p.ask(text);
    await p.wait(500);
    await p.say("I’ll take the customers who left because of the export and draft one short email.");
    const call = { name: "gmail.create_draft", summary: "Drafting the email", args: { recipients: 76, subject: "The export is fast again" } };
    p.add(card(`d${run}`, { ...call, status: "running", startedAt: Date.now() }));
    await step("Picked 76 customers", p.wait(1400));
    await step("Drafted the email", p.wait(1900));
    p.add(card(`d${run}`, { ...call, summary: "Drafted the email", status: "success", duration: 3300, result: { draft: "saved", recipients: 76 } }));
    setUsed((l) => (l.some((u) => u.name === "Gmail") ? l : [...l, { name: "Gmail", kind: "App", note: "1 draft" }]));
    setOutputs((l) => [...l, `win-back-email-draft${run > 1 ? `-${run}` : ""}.md`]);
    await p.say("The draft is in Gmail, nothing was sent. It says what was slow, since when it’s fixed, and offers one free month.");
  });
  const stop = () => { player.stop(); setSteps((l) => l.filter((s) => s.state === "done")); };

  const panel = (
    <div className="ax-agent-chat-progress-panel">
      <Section title="Progress">{loading ? <Loading label="Loading steps"><SkeletonLines count={5} /></Loading> : !shownSteps.length ? <p className="ax-muted">No steps yet</p> : <>
        {hidden > 0 && <button type="button" className="ax-agent-chat-progress-earlier" onClick={() => setEarlier(true)}>Show {hidden} earlier {hidden === 1 ? "step" : "steps"}</button>}
        <ol aria-live="polite" aria-relevant="additions">{shownSteps.slice(hidden).map((s) => <li key={s.id} data-state={s.state}><span className="ax-agent-chat-progress-mark">{s.state === "done" ? <Icon name="check" size={12} strokeWidth={2.500} /> : <Spinner size={14} />}</span><span className={s.state === "running" ? "ax-shimmer" : undefined}>{s.label}</span><span className="ax-sr">, {s.state}</span></li>)}</ol>
      </>}</Section>
      {(loading || made.length > 0) && <Section title="Outputs" count={loading ? undefined : made.length}>{loading ? <Loading label="Loading outputs"><SkeletonRows count={3} text={false} meta={false} /></Loading> : (
        <ul className="ax-agent-chat-progress-rows">{made.map((name) => <li key={name}><button type="button" onClick={() => onNavigate?.("Folders")}><FileGlyph name={name} /><MiddleName name={name} /></button></li>)}</ul>
      )}</Section>}
      {!none && <Section title="Used in this session">{loading ? <Loading label="Loading sources"><SkeletonRows count={4} text={false} /></Loading> : (
        <ul className="ax-agent-chat-progress-rows">{used.map((u) => <li key={u.name}><div>{u.kind === "Upload" ? <FileGlyph name={u.name} size={18} /> : u.kind === "App" ? <Mark name={u.name} size={18} /> : u.kind === "Web" ? <Icon name="globe" size={18} /> : <ShellIcon name="skills" size={18} />}<MiddleName name={u.name} /><small className="ax-num">{u.kind} · {u.note}</small></div></li>)}</ul>
      )}</Section>}
    </div>
  );
  const area = useWorkArea({ newTab: false, tabs: [{ id: "progress", title: "Progress", content: panel }] });
  return (
    <AppShell layout="flat" active={none || loading ? undefined : "churn"} nav={[...appNav.slice(0, 1), { label: "Folders", icon: "folder" }, { label: "Integrations", icon: "plug" }]} chats={none ? [] : CHATS} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Progress" panelWidth={{ default: 320, min: 260, max: 460 }} className={cx("ax-agent-chat-progress", className)}>
      <Styles id="agent-chat-progress" css={css} />
      <PageHeader title={loading ? <Skeleton width={170} height={11} line={20} /> : none ? "New chat" : "Why customers left in Q3"} actions={<Toggle outputs={made.length} />} />
      <div className="ax-agent-thread-main">
        {none ? <div className="ax-agent-thread-none"><EmptyState bare icon={<ShellIcon name="chat" />} title="No chats yet" text="Hand over a task, and its steps and files show up beside the chat." action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.("New chat")}>Start a chat</Button>} /></div> : (
          <ThreadLog key={loading ? "loading" : "chat"} busy={player.busy}>{loading ? <ThreadSkeleton /> : <ThreadMessages messages={player.messages} agent={{ id: "analyst", name: "Assistant", color: "purple" }} />}</ThreadLog>
        )}
        <div className="ax-agent-thread-foot"><ThreadComposer onSend={send} streaming={player.busy} onStop={stop} disabled={loading || none} placeholder="Reply, or give it the next task" /></div>
      </div>
      <Live>{player.busy ? "" : made.length ? `${made.length} outputs` : ""}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-agent-chat-progress .ax-shell-main > .ax-shell-openpanel { display: none; } .ax-agent-chat-progress.ax-shell .ax-shell-main { --shell-right: 0px; }
.ax-agent-chat-progress .ax-shell-tab { flex: 0 0 auto; min-width: 0; background: none; } .ax-agent-chat-progress .ax-shell-tab > .ax-shell-x { display: none; } .ax-agent-chat-progress .ax-shell-tab > [role="tab"] { padding: 0 8px; font-weight: 600; font-size: 13px; } .ax-agent-chat-progress .ax-shell-tab > [role="tab"] > span { mask-image: none; padding: 0; }
.ax-agent-chat-progress-toggle .ax-num { margin-left: 6px; }
.ax-agent-chat-progress-panel { padding: 4px 16px 24px; }
.ax-agent-chat-progress-section + .ax-agent-chat-progress-section { border-top: .5px solid var(--x-border); } .ax-agent-chat-progress-section { padding: 6px 0 12px; }
.ax-agent-chat-progress-section h3 button { display: flex; align-items: center; gap: 6px; width: 100%; height: 34px; font-size: 13px; font-weight: 500; } .ax-agent-chat-progress-section h3 svg { margin-left: auto; color: var(--x-muted); transition: rotate .2s var(--x-ease); } .ax-agent-chat-progress-section h3 [aria-expanded="true"] svg { rotate: 90deg; } .ax-agent-chat-progress-section h3 .ax-num { font-weight: 400; }
.ax-agent-chat-progress-panel ol li { position: relative; display: flex; gap: 10px; padding: 4px 0; animation: ax-agent-chat-progress-in .3s var(--x-ease); } .ax-agent-chat-progress-panel ol li + li::before { content: ""; position: absolute; left: 8px; top: -7px; height: 13px; border-left: 1px solid var(--x-border2); } .ax-agent-chat-progress-panel ol li[data-state="done"] { color: var(--x-muted); }
.ax-agent-chat-progress-mark { position: relative; display: grid; place-items: center; flex: none; width: 17px; height: 17px; margin-top: 2px; border-radius: 50%; } [data-state="done"] > .ax-agent-chat-progress-mark { color: var(--x-green); background: color-mix(in srgb, var(--x-green) 14%, var(--x-surface)); }
.ax-agent-chat-progress-earlier { padding: 4px 0 8px 27px; font-size: 12px; color: var(--x-muted); } .ax-agent-chat-progress-earlier:hover { color: var(--x-ink); }
.ax-agent-chat-progress-rows { margin: 0 -8px; } .ax-agent-chat-progress-rows :is(button, div) { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 32px; padding: 0 8px; border-radius: var(--x-r); } .ax-agent-chat-progress-rows button:hover { background: var(--x-subtle); } .ax-agent-chat-progress-rows svg { flex: none; } .ax-agent-chat-progress-rows small { flex: none; margin-left: auto; font-size: 12px; color: var(--x-muted); }
.ax-agent-chat-progress-name { display: flex; min-width: 0; } .ax-agent-chat-progress-name > [aria-hidden]:not(:last-child) { overflow: hidden; text-overflow: ellipsis; white-space: pre; } .ax-agent-chat-progress-name > :last-child { flex: none; white-space: pre; }
.ax-agent-chat-progress .ax-agent-chat-progress-call { width: 100%; max-width: none; } .ax-agent-chat-progress .ax-agent-thread-node + .ax-agent-thread-node { margin-top: -4px; }
@keyframes ax-agent-chat-progress-in { from { opacity: 0; transform: translateY(6px); } }
@media (pointer: coarse) { .ax-agent-chat-progress-rows :is(button, div) { min-height: 40px; } }
`;
