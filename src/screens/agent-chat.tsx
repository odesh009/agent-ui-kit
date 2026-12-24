"use client";

import { useRef, useState } from "react";
import { AgentGroup, type GroupAgent } from "../components/agent-group";
import { Button } from "../components/button";
import { TextArea } from "../components/text-area";
import { cx, Icon, Live, Styles } from "../lib/core";
import { appNav, AppShell, Detail, DetailSection, EmptyState, FileGlyph, Loading, PageHeader, SaveField, ShellIcon, Skeleton, SkeletonLines, useNotify, useWorkArea, type ShellArtifact, type ShellChat, type ShellUser } from "../lib/shell";
import { ThreadComposer, ThreadLog, ThreadMessages, ThreadSkeleton, useThreadPlayer, type ThreadComposerHandle, type ThreadMessage } from "./agent-thread";

/*
 * AI Chat / Agents – a chat with an orchestrating agent. The agents at work show in the answer; the brief they fill in
 * sits beside it, and you can write in it too.
 */

export type AgentChatScreenProps = {
  /** Called with the label of a sidebar item, and "New chat" */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** The chat opens from history: gray thread and brief, sending waits */
  loading?: boolean;
  /** No chat yet; loading wins */
  empty?: boolean;
  className?: string;
};

const TITLE = "Autumn launch campaign";
const CHATS: ShellChat[] = [
  { id: "launch", title: TITLE, pinned: true, running: true }, { id: "names", title: "Names for the travel mug", folder: "Launch" }, { id: "press", title: "Press list for October", folder: "Launch", unread: true },
  { id: "faq", title: "Shipping FAQ in German" }, { id: "report", title: "What sold best in August" }, { id: "photos", title: "Alt texts for product photos" },
];
const ARTIFACTS: Record<string, ShellArtifact> = {
  "brand-guide.md": { updated: "3 days ago", doc: { title: "Brand guide", paragraphs: ["We make things for people who carry their coffee with them. We write the way we would talk to a friend who asked.", "Say what it does before how it feels."], bullets: ["Short sentences, no exclamation marks", "Numbers over adjectives", "Never call anything a game changer"] } },
  "launch-budget.csv": { updated: "Yesterday", table: [["Channel", "Planned", "Spent"], ["Search", "4000", "1250"], ["Social", "6000", "2100"], ["Newsletter", "500", "0"], ["Print", "1500", "1500"], ["Total", "=SUM(B2:B5)", "=SUM(C2:C5)"]], sheet: { styles: { "5:0": { bold: true }, "5:1": { bold: true, format: "currency" }, "5:2": { bold: true, format: "currency" } } } },
  "product-photos": { updated: "Mon", files: [{ name: "mug-front.jpg", size: 2_400_000 }, { name: "mug-side.jpg", size: 2_100_000 }, { name: "mug-lid.jpg", size: 1_800_000 }, { name: "Outdoor", files: [{ name: "trail-01.jpg", size: 4_200_000 }, { name: "trail-02.jpg", size: 3_900_000 }] }] },
};
const FIELDS = [
  { id: "goal", label: "Goal", placeholder: "What should happen because of it?" }, { id: "audience", label: "Audience", placeholder: "Who is it for?" }, { id: "message", label: "Message", placeholder: "The one thing they should remember", long: true },
  { id: "channels", label: "Channels", placeholder: "Where does it run?" }, { id: "budget", label: "Budget", placeholder: "How much may it cost?" }, { id: "date", label: "Launch", placeholder: "When does it start?" },
];
type Brief = Record<string, string>;
const BRIEF: Brief = { goal: "500 pre-orders in the first two weeks", audience: "Commuters who already own a cup from us", message: "Stays hot for nine hours and fits every cup holder.", channels: "Newsletter, search, social", budget: "", date: "" };
const team = (state: "working" | "done"): GroupAgent[] => [
  { id: "scout", name: "Scout", color: "teal", task: "Read 214 reviews of the old mug", state: "done" }, { id: "scribe", name: "Scribe", color: "purple", task: "Drafts three messages", state }, { id: "ledger", name: "Ledger", color: "amber", task: "Splits the budget by channel", state },
];
const Team = ({ state }: { state: "working" | "done" }) => <AgentGroup title="Launch brief" lead={{ id: "lead", name: "Lead", color: "blue" }} agents={team(state)} defaultOpen message={{ from: "scout", to: "scribe", text: "It’s the lid" }} />;
const START = Date.UTC(2026, 8, 14, 8, 30);
const SAMPLE: ThreadMessage[] = [
  { id: "u", role: "user", at: START, text: "We launch the new travel mug this autumn. Help me write the brief. Our old campaign is in the brand guide and the budget is in the sheet." },
  { id: "a", role: "agent", at: START + 60_000, parts: [
    { kind: "tools", id: "t", tools: [{ id: "1", label: "Read brand-guide.md", status: "done", ms: 700 }, { id: "2", label: "Read launch-budget.csv", status: "done", ms: 500 }, { id: "3", label: "Looked at 5 product photos", status: "done", ms: 2300 }] },
    { kind: "text", text: "I read your files and started the brief on the right. Goal, audience and channels follow from last year’s campaign, so please check them.\n\nThree agents are on the rest. Scout found that people mention **the lid** four times as often as the color, so I put that into the message." },
    { kind: "node", id: "team", node: <Team state="working" /> },
    { kind: "text", text: "Two things only you can say: what may it cost, and when does it start?" },
  ] },
];
const ACTIVITY = [{ who: "Scribe", text: "wrote the message", at: "2 min" }, { who: "Scout", text: "finished reading reviews", at: "4 min" }, { who: "Lead", text: "filled in goal, audience and channels", at: "6 min" }];

export function AgentChatScreen({ onNavigate, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, className }: AgentChatScreenProps) {
  const notify = useNotify();
  const composer = useRef<ThreadComposerHandle>(null);
  const player = useThreadPlayer(SAMPLE);
  const [brief, setBrief] = useState(BRIEF);
  const [activity, setActivity] = useState(ACTIVITY);
  const [fresh, setFresh] = useState<string | null>(null);
  const [drafted, setDrafted] = useState(false);
  const none = !!empty && !loading;
  const missing = FIELDS.filter((f) => !brief[f.id]?.trim());

  const log = (who: string, text: string) => setActivity((l) => [{ who, text, at: "now" }, ...l]);
  const fill = (id: string, value: string, who = "You") => {
    setBrief((b) => ({ ...b, [id]: value }));
    setFresh(who === "You" ? null : id);
    log(who, `${value ? "changed" : "cleared"} ${FIELDS.find((f) => f.id === id)!.label.toLowerCase()}`);
  };
  const send = (text: string) => player.play(async (p) => {
    p.ask(text);
    await p.wait(500);
    const money = /(?:[$€£]\s?\d[\d,.]*k?|\d[\d,.]*k?\s?(?:dollars|euros?|[$€£]))/i.exec(text)?.[0], date = /\b(?:(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}|\d{1,2}\.?\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)|next \w+|in \w+ weeks?)\b/i.exec(text)?.[0];
    await p.tools([{ label: "Checked the brief", ms: 600 }, { label: "Compared with launch-budget.csv", ms: 1200 }]);
    if (money) fill("budget", money, "Ledger");
    if (date) fill("date", date.charAt(0).toUpperCase() + date.slice(1), "Lead");
    await p.wait(300);
    const left = missing.filter((f) => !(f.id === "budget" && money) && !(f.id === "date" && date)).map((f) => f.label.toLowerCase());
    await p.say(money || date ? `Noted, it’s in the brief. ${left.length ? `Still open: ${left.join(" and ")}.` : "The brief is complete. Press **Draft the campaign** when it reads right to you."}` : `I’ll pass that on to the team. ${left.length ? `For the brief I still need ${left.join(" and ")}, for example “$12,000, October 6”.` : "Nothing is missing in the brief."}`);
  });
  const draft = () => {
    setDrafted(true);
    log("You", "started the draft");
    player.play(async (p) => {
      p.ask("The brief is ready. Draft the campaign.");
      await p.wait(500);
      p.add({ kind: "node", id: "draft", node: <Team state="working" /> });
      await p.wait(2600);
      p.add({ kind: "node", id: "draft", node: <Team state="done" /> });
      await p.say("Here’s the first draft: a newsletter, six search ads and a post for each channel. The newsletter opens with the lid.");
      p.add({ kind: "artifacts", names: ["campaign-draft.md"] });
      log("Scribe", "finished the first draft");
      notify("The first draft is ready", { kind: "success" });
    });
  };

  const area = useWorkArea({
    artifacts: { ...ARTIFACTS, "campaign-draft.md": { updated: "Just now", doc: { title: "Nine hours, one lid", paragraphs: [brief.message || "Stays hot for nine hours.", `For ${brief.audience.charAt(0).toLowerCase()}${brief.audience.slice(1)}. Starts ${brief.date || "soon"}.`], bullets: ["Newsletter: The lid you asked for", "Search: Travel mug that fits your cup holder", "Social: One morning, three trains, still hot"] } } },
    newTab: { sources: none ? [] : Object.keys(ARTIFACTS).map((name) => ({ id: name, title: name, source: ARTIFACTS[name].updated, artifact: name })) },
    tabs: [{ id: "brief", title: "Brief", icon: "list", content: (
      <Detail title={loading ? <Skeleton width={150} height={11} line={21} /> : none ? "Brief" : TITLE} text={loading ? undefined : none ? "No chat open" : missing.length ? `${FIELDS.length - missing.length} of ${FIELDS.length} filled in` : "Complete"}
        foot={!none && !loading && <Button size="sm" variant="primary" disabled={missing.length > 0 || player.busy} title={missing.length ? `Missing: ${missing.map((f) => f.label).join(", ")}` : undefined} onClick={draft}>{drafted ? "Draft again" : "Draft the campaign"}</Button>}>
        <DetailSection title="Brief">{loading ? <Loading label="Loading brief"><SkeletonLines count={7} /></Loading> : none ? <p className="ax-muted">Goal, audience, budget and dates fill in here while you chat.</p> : (
          <div className="ax-agent-chat-fields">{FIELDS.map((f) => (
            <div key={f.id} data-fresh={fresh === f.id || undefined}>
              {f.long ? <TextArea label={f.label} placeholder={f.placeholder} minRows={2} maxRows={6} value={brief[f.id]} onChange={(e) => setBrief({ ...brief, [f.id]: e.target.value })} /> : <SaveField label={f.label} placeholder={f.placeholder} value={brief[f.id]} onSave={(value) => fill(f.id, value)} />}
            </div>
          ))}</div>
        )}</DetailSection>
        <DetailSection title="Assets">{loading ? <Loading label="Loading assets"><SkeletonLines count={3} /></Loading> : none ? <p className="ax-muted">Files you add and what the agents make show up here.</p> : (
          <ul className="ax-agent-chat-assets">{[...Object.keys(ARTIFACTS)].map((name) => <li key={name}><button type="button" onClick={() => area.open(name)}><FileGlyph name={name} artifact={ARTIFACTS[name]} /><span className="ax-cut">{name}</span><small>{ARTIFACTS[name].updated}</small></button></li>)}</ul>
        )}</DetailSection>
        <DetailSection title="Activity">{loading ? <Loading label="Loading activity"><SkeletonLines count={3} /></Loading> : none ? <p className="ax-muted">What each agent did, newest first.</p> : (
          <ul className="ax-agent-chat-activity">{activity.slice(0, 8).map((a, i) => <li key={activity.length - i}><span><b>{a.who}</b> {a.text}</span><small className="ax-num">{a.at}</small></li>)}</ul>
        )}</DetailSection>
      </Detail>
    ) }],
  });
  return (
    <AppShell active={none || loading ? undefined : "launch"} nav={appNav.filter((i) => ["New chat", "Files", "Integrations"].includes(i.label))} projects={["Launch"]} chats={none ? [] : CHATS} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} notify={notify} workArea={area} panelTitle="Brief" panelWidth={{ default: 380 }} className={cx("ax-agent-chat", className)}>
      <Styles id="agent-chat" css={css} />
      <PageHeader title={loading ? <Skeleton width={160} height={11} line={20} /> : none ? "New chat" : TITLE} actions={!none && !loading && <Button size="sm" variant="ghost" icon={<ShellIcon name="share" size={14} />} aria-label="Share chat" onClick={() => notify("Link copied")}><span className="ax-agent-chat-wide">Share</span></Button>} />
      <div className="ax-agent-thread-main">
        {none ? <div className="ax-agent-thread-none"><EmptyState bare icon={<ShellIcon name="chat" />} title="No chats yet" text="Say what you want to make, and the agents write the brief with you." action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.("New chat")}>Start a chat</Button>} /></div> : (
          <ThreadLog key={loading ? "loading" : "chat"} busy={player.busy}>{loading ? <ThreadSkeleton /> : <ThreadMessages messages={player.messages} agent={{ id: "lead", name: "Lead", color: "blue" }} onOpenArtifact={(name) => area.open(name)} />}</ThreadLog>
        )}
        <div className="ax-agent-thread-foot">
          {!none && !loading && !player.busy && missing.length > 0 && <div className="ax-agent-chat-hints">{missing.slice(0, 2).map((f) => <button key={f.id} type="button" onClick={() => composer.current?.fill(f.id === "budget" ? "The budget is $12,000." : f.id === "date" ? "We start on October 6." : `${f.label}: `)}><Icon name="plus" size={12} />Add {f.label.toLowerCase()}</button>)}</div>}
          <ThreadComposer ref={composer} onSend={send} streaming={player.busy} onStop={player.stop} disabled={loading || none} placeholder="Message Lead" />
        </div>
      </div>
      <Live>{fresh ? `${FIELDS.find((f) => f.id === fresh)?.label} filled in: ${brief[fresh]}` : ""}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-agent-chat-fields { display: grid; gap: 12px; } .ax-agent-chat-fields > div { border-radius: var(--x-r); } .ax-agent-chat-fields > [data-fresh] { animation: ax-agent-chat-glow 1.6s ease-out; }
.ax-agent-chat-assets { margin: 0 -8px; } .ax-agent-chat-assets button { display: flex; align-items: center; gap: 9px; width: 100%; height: 32px; padding: 0 8px; border-radius: var(--x-r); } .ax-agent-chat-assets button:hover { background: var(--x-subtle); } .ax-agent-chat-assets svg { flex: none; } .ax-agent-chat-assets .ax-cut { flex: 1; } .ax-agent-chat-assets small, .ax-agent-chat-activity small { flex: none; font-size: 12px; color: var(--x-muted); }
.ax-agent-chat-activity li { display: flex; gap: 12px; padding: 4px 0; } .ax-agent-chat-activity span { flex: 1; min-width: 0; color: var(--x-muted); } .ax-agent-chat-activity b { font-weight: 500; color: var(--x-ink); }
.ax-agent-chat-hints { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; } .ax-agent-chat-hints button { display: flex; align-items: center; gap: 5px; height: 28px; padding: 0 10px; border-radius: 99px; font-size: 12px; color: var(--x-muted); box-shadow: inset 0 0 0 .5px var(--x-border2); } .ax-agent-chat-hints button:hover { color: var(--x-ink); background: var(--x-subtle); }
.ax-agent-chat .ax-agent-thread-node > * { width: 100%; max-width: none; }
@keyframes ax-agent-chat-glow { from { box-shadow: 0 0 0 4px color-mix(in srgb, var(--x-blue) 28%, transparent); } to { box-shadow: 0 0 0 10px transparent; } }
@container ax-shell-main (max-width: 560px) { .ax-agent-chat-wide { display: none; } }
@media (pointer: coarse) { .ax-agent-chat-hints button, .ax-agent-chat-assets button { height: 36px; } }
`;
