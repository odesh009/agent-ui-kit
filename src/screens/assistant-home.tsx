"use client";

import { useEffect, useRef, useState } from "react";
import { ChatComposer, type ChatApp } from "../components/chat-composer";
import { AxButton, cx, Icon, Live, Styles, type IconName } from "../lib/core";
import { AppShell, ArtifactChips, appNav, Loading, ShellIcon, Skeleton, useNotify, useWorkArea, type ShellArtifact, type ShellChat, type ShellIconName, type ShellUser } from "../lib/shell";

/*
 * AI Chat / Start – the first screen of an assistant: a greeting, the prompt box with its tools and connected apps, and a
 * few prompts to begin with. Sending turns the page into the chat; the work area stays folded until something opens in it.
 */

export type AssistantHomePrompt = { id: string; label: string; /** What is sent */ prompt: string; icon?: IconName | ShellIconName };
export type AssistantHomeScreenProps = {
  /** Called with the label of a sidebar item or project */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** The line over the composer. Default: "What should we do, Alex?" */
  greeting?: string;
  /** Prompts under the composer; a click sends one */
  prompts?: AssistantHomePrompt[];
  /** Apps in the composer's tray */
  apps?: ChatApp[];
  /** A message was sent. Left out, the screen opens a sample chat */
  onSend?: (message: string) => void;
  /** Gray quick prompts and connected apps; the composer stays and sending waits */
  loading?: boolean;
  /** Extra class on the root */
  className?: string;
};

const PROMPTS: AssistantHomePrompt[] = [
  { id: "launch", label: "Plan the spring launch", prompt: "Plan the spring launch: what is left, who does it, and by when?", icon: "list" },
  { id: "budget", label: "Check the launch budget", prompt: "Check the launch budget. Where are we over plan?", icon: "chart" },
  { id: "names", label: "Name a feature", prompt: "Suggest five names for the new sharing feature that follow our naming guide.", icon: "pencil" },
  { id: "mail", label: "Summarize my inbox", prompt: "Summarize the mail I got since yesterday and draft replies to what is urgent.", icon: "mail" },
];
const APPS: ChatApp[] = [{ id: "gmail", name: "Gmail" }, { id: "slack", name: "Slack" }, { id: "notion", name: "Notion" }];
const CHATS: ShellChat[] = [{ id: "c1", title: "Launch email, second draft", folder: "Spring launch" }, { id: "c2", title: "Survey answers by theme", folder: "Research" }, { id: "c3", title: "Pricing page copy", folder: "Website" }];
const CHECKLIST = "Launch checklist.md", GUIDE = "Naming guide.md", BUDGET = "Launch budget.xlsx";
const ARTIFACTS: Record<string, ShellArtifact> = {
  [CHECKLIST]: { updated: "2 hours ago", doc: { title: "Launch checklist", paragraphs: ["Everything that has to be done before the spring launch on March 24."], bullets: ["[x] Agree on the message", "[x] Book the photo shoot", "[ ] Finish the landing page", "[ ] Send the press kit", "[ ] Brief the support team", "[ ] Schedule the launch email"] } },
  [GUIDE]: { updated: "Last week", doc: { title: "Naming guide", paragraphs: ["Names say what a thing does. If a customer needs an explanation, look for a plainer word.", "Use one or two words, in sentence case, without a version number."], bullets: ["Good: Shared folders, Quick reply, Budget view", "Avoid: made-up words, puns and abbreviations", "Ask support which words customers already use"] } },
  [BUDGET]: { updated: "Yesterday", table: [["Item", "Planned", "Spent", "Left"], ["Photo shoot", "4200", "3950", "=B2-C2"], ["Landing page", "6000", "4800", "=B3-C3"], ["Ads", "9000", "9640", "=B4-C4"], ["Press kit", "1500", "700", "=B5-C5"], ["Total", "=SUM(B2:B5)", "=SUM(C2:C5)", "=B6-C6"]], sheet: { widths: { 0: 140 }, styles: Object.fromEntries([1, 2, 3, 4, 5].flatMap((r) => [1, 2, 3].map((c) => [`${r}:${c}`, { format: "currency" as const, bold: r === 5 }]))) } },
};
/** The sample answer: what fits the question, with the file it came from */
const answerTo = (text: string): { text: string; files: string[] } =>
  /budget|cost|spen[dt]/i.test(text) ? { text: "You are $1,610 under plan overall. Only ads are over: $9,640 spent against $9,000 planned. The press kit still has $800 to go.", files: [BUDGET] }
    : /nam(e|ing)/i.test(text) ? { text: "Five that follow the guide: Shared view, Quick share, Guest link, Team link and Open folder. Guest link says best what it does, and support already uses the word.", files: [GUIDE] }
    : /launch|plan|check/i.test(text) ? { text: "Two of six steps are done. The landing page comes first, because the press kit and the launch email both link to it. After that, brief support and schedule the email.", files: [CHECKLIST, BUDGET] }
    : { text: "This is a sample answer. Pass onSend to send the message to your own assistant and show its reply.", files: [] };
type Turn = { id: number; ask: string; done: boolean };

export function AssistantHomeScreen({ onNavigate, workspace = "Acme", user = { name: "Alex Morgan" }, greeting, prompts = PROMPTS, apps = APPS, onSend, loading, className }: AssistantHomeScreenProps) {
  const notify = useNotify();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [connected, setConnected] = useState(() => apps.slice(0, 1).map((a) => a.id));
  const end = useRef<HTMLDivElement>(null);
  const area = useWorkArea({ artifacts: ARTIFACTS, defaultOpen: false, newTab: {
    sources: [{ id: "check", title: "Launch checklist", source: "Spring launch", artifact: CHECKLIST }, { id: "guide", title: "Naming guide", source: "Brand", artifact: GUIDE }, { id: "budget", title: "Launch budget", source: "Spring launch", artifact: BUDGET }],
    onOpen: (id) => notify(`${id} opens in your app`),
  } });
  const waiting = turns.some((t) => !t.done), last = turns.at(-1)?.id;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setTurns((all) => all.map((t) => ({ ...t, done: true }))), 1100);
    return () => clearTimeout(timer);
  }, [waiting, last]);
  useEffect(() => { if (last !== undefined) end.current?.scrollIntoView?.({ block: "end" }); }, [last, waiting]);
  const send = (message: string) => {
    const ask = message.trim();
    if (!ask || loading) return;
    onSend?.(ask);
    if (!onSend) setTurns((all) => [...all, { id: (all.at(-1)?.id ?? 0) + 1, ask, done: false }]);
  };
  const go = (label: string) => { if (label === "New chat") setTurns([]); onNavigate?.(label); };
  const started = turns.length > 0;
  const composer = <ChatComposer className="ax-assistant-home-box" placeholder={started ? "Ask something else" : "Ask anything, or describe a task"} onSend={send} apps={apps} connectedApps={connected} onAppsChange={setConnected} folders={["Spring launch", "Website", "Research"]} disabled={loading}
    foot={loading ? <span className="ax-assistant-home-gray"><Skeleton width={92} height={9} /><span /><Skeleton width={18} height={18} radius={6} /><Skeleton width={18} height={18} radius={6} /><Skeleton width={18} height={18} radius={6} /></span> : undefined} />;

  return (
    <AppShell active="New chat" nav={appNav} sideCards={false} projects={["Spring launch", "Website", "Research"]} chats={CHATS} workspace={workspace} user={user} onNavigate={go} workArea={area} panelTitle="Work area" notify={notify} header={{ title: started ? turns[0].ask : "New chat", actions: started ? <AxButton square aria-label="New chat" onClick={() => setTurns([])}><Icon name="plus" size={15} /></AxButton> : undefined }} className={cx("ax-assistant-home", className)}>
      <Styles id="assistant-home" css={css} />
      <div className="ax-assistant-home-page" data-started={started || undefined}>
        {!started ? (
          <div className="ax-assistant-home-start">
            <h1>{greeting ?? `What should we do, ${user.name.trim().split(/\s+/)[0] || "you"}?`}</h1>
            {composer}
            {loading ? <Loading label="Loading suggestions"><div className="ax-assistant-home-prompts">{[118, 132, 86, 124].map((w, i) => <span key={i} className="ax-assistant-home-prompt"><Skeleton width={14} height={14} radius={4} /><Skeleton width={w} height={9} /></span>)}</div></Loading>
              : prompts.length > 0 && <ul className="ax-assistant-home-prompts" aria-label="Quick prompts">{prompts.map((p) => <li key={p.id}><button type="button" className="ax-assistant-home-prompt" title={p.prompt} onClick={() => send(p.prompt)}><ShellIcon name={(p.icon ?? "spark") as ShellIconName} size={15} />{p.label}</button></li>)}</ul>}
          </div>
        ) : (
          <>
            <div className="ax-assistant-home-scroll" tabIndex={0} role="region" aria-label="Conversation"><ol>
              {turns.map((t) => { const answer = answerTo(t.ask); return (
                <li key={t.id}>
                  <p className="ax-assistant-home-ask"><span className="ax-sr">You: </span>{t.ask}</p>
                  {t.done ? <div className="ax-in"><p>{answer.text}</p>{answer.files.length > 0 && <ArtifactChips names={answer.files} onOpen={(name) => area.open(name)} />}</div> : <p className="ax-shimmer">Looking it up{connected.length ? ` in ${apps.filter((a) => connected.includes(a.id)).map((a) => a.name).join(" and ")}` : ""}</p>}
                </li>
              ); })}
            </ol><div ref={end} /></div>
            <div className="ax-assistant-home-foot">{composer}</div>
          </>
        )}
      </div>
      <Live>{waiting ? "Working on it" : started ? answerTo(turns[turns.length - 1].ask).text : ""}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-assistant-home-page { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.ax-assistant-home-start { width: 100%; max-width: 672px; margin: auto; padding: 24px 20px 9vh; } .ax-assistant-home-start h1 { margin: 0 0 22px; font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; text-align: center; text-wrap: balance; }
.ax-assistant-home-page .ax-assistant-home-box.ax { width: 100%; max-width: none; }
.ax-assistant-home-prompts { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 18px; } .ax-assistant-home-prompt { display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 12px; border-radius: 16px; box-shadow: var(--x-shadow); color: var(--x-muted); transition: color .15s, background .15s; } button.ax-assistant-home-prompt:hover { color: var(--x-ink); background: var(--x-subtle); }
.ax-assistant-home-gray { display: flex; align-items: center; gap: 6px; width: 100%; height: 28px; padding: 0 6px; } .ax-assistant-home-gray > span:not([class]) { flex: 1; }
.ax-assistant-home-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 20px; } .ax-assistant-home-scroll:focus-visible { outline-offset: -2px; } .ax-assistant-home-scroll ol { display: grid; gap: 28px; width: 100%; max-width: 672px; margin: 0 auto; } .ax-assistant-home-scroll li { display: grid; gap: 14px; justify-items: start; line-height: 1.6; } .ax-assistant-home-scroll li > div { display: grid; gap: 12px; }
.ax-assistant-home-ask { justify-self: end; max-width: 85%; padding: 8px 14px; border-radius: 16px; background: var(--x-subtle); overflow-wrap: anywhere; }
.ax-assistant-home-foot { flex: none; width: 100%; max-width: 712px; margin: 0 auto; padding: 8px 20px 16px; }
@container ax-shell-main (max-width: 460px) { .ax-assistant-home-start { padding-inline: 12px; } .ax-assistant-home-start h1 { font-size: 21px; line-height: 28px; } .ax-assistant-home-foot { padding-inline: 12px; } }
@media (pointer: coarse) { .ax-assistant-home-prompt { height: 40px; border-radius: 20px; } }
`;
