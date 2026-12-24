"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "../components/avatar";
import { Button } from "../components/button";
import { CommandMenu } from "../components/command-menu";
import { Dialog } from "../components/dialog";
import { DropdownMenu } from "../components/dropdown-menu";
import { Tooltip } from "../components/tooltip";
import { cx, Icon, Live, Mark, Styles } from "../lib/core";
import { AppShell, Detail, DetailSection, EmptyState, Facts, FileGlyph, PageHeader, ShellIcon, Skeleton, SkeletonDetail, Spinner, useNotify, useRove, useWorkArea, type ShellArtifact, type ShellIconName, type ShellUser } from "../lib/shell";
import { ThreadComposer, ThreadLog, ThreadMessages, ThreadSkeleton, useThreadPlayer, type ThreadMessage } from "./agent-thread";

/*
 * AI Chat / Double Sidebar – icons for the sections of the product, the chats of one project next to them, and a search
 * chat whose sources open on the right.
 */

export type AgentChatRailScreenProps = {
  /** Called with the label of an icon, a sidebar item or a project */
  onNavigate?: (label: string) => void;
  /** Its initial tops the icon column and opens its menu */
  workspace?: string;
  /** Its picture is at the bottom of the icon column */
  user?: ShellUser;
  /** Gray thread and panel, sending waits */
  loading?: boolean;
  /** No chats yet; loading wins */
  empty?: boolean;
  className?: string;
};

type Chat = { id: string; title: string; project: string; at: string; unread?: boolean };
const PROJECTS = ["Office move", "Hiring", "Website"];
const CHATS: Chat[] = [
  { id: "heat", title: "Heat pumps for the new office", project: "Office move", at: "Today" }, { id: "desks", title: "Standing desks, 40 people", project: "Office move", at: "Today", unread: true }, { id: "lease", title: "Clauses to check in the lease", project: "Office move", at: "Yesterday" },
  { id: "salary", title: "Salary bands for designers", project: "Hiring", at: "Yesterday" }, { id: "ad", title: "Job ad for a data engineer", project: "Hiring", at: "Last week" }, { id: "wcag", title: "Contrast rules in WCAG 2.2", project: "Website", at: "Last week" }, { id: "fonts", title: "Fonts with Vietnamese support", project: "Website", at: "Last week" },
];
const SECTIONS: { label: string; icon: ShellIconName }[] = [{ label: "Chats", icon: "chat" }, { label: "Tasks", icon: "tasks" }, { label: "Runs", icon: "activity" }, { label: "Files", icon: "folder" }, { label: "Integrations", icon: "plug" }];
const SOURCES = [
  { file: "energy-agency.md", title: "Heat pumps in office buildings", site: "Energy agency", note: "Efficiency by outside temperature" },
  { file: "installer-guide.md", title: "Noise limits at the property line", site: "Installer guide", note: "Distances for outdoor units" },
  { file: "grant-rules.md", title: "Grants for commercial buildings", site: "Grant office", note: "Up to 35% of the cost" },
];
const ARTIFACTS: Record<string, ShellArtifact> = {
  "energy-agency.md": { updated: "Read today", doc: { title: "Heat pumps in office buildings", paragraphs: ["Field data from 60 offices. Air units reach a yearly factor of 3.1, ground units 4.2."], bullets: ["Below −10 °C air units need a backup heater", "Low supply temperatures matter more than the brand"] } },
  "installer-guide.md": { updated: "Read today", doc: { title: "Noise limits at the property line", paragraphs: ["At night 40 dB(A) apply next to homes. A unit with 58 dB(A) needs about 9 metres."] } },
  "grant-rules.md": { updated: "Read today", doc: { title: "Grants for commercial buildings", paragraphs: ["Apply before you sign with an installer. The grant covers up to 35% of the cost."] } },
  "heat-pump-comparison.csv": { updated: "Just now", table: [["Option", "Cost", "Yearly power", "Noise dB"], ["Air, 40 kW", "68000", "9400", "58"], ["Ground, 40 kW", "121000", "6900", "0"], ["Difference", "=B3-B2", "=C3-C2", ""]] },
};
const START = Date.UTC(2026, 10, 19, 9, 5);
const SAMPLE: ThreadMessage[] = [
  { id: "u", role: "user", at: START, text: "We’re moving into a 900 m² office with gas heating. Is a heat pump worth it, and which kind?" },
  { id: "a", role: "agent", at: START + 40_000, parts: [
    { kind: "tools", id: "s", tools: [{ id: "1", label: "Searched “heat pump office 900 m²”", icon: <Icon name="globe" size={14} />, status: "done", ms: 1800 }, { id: "2", label: "Searched “noise limits outdoor unit”", icon: <Icon name="globe" size={14} />, status: "done", ms: 2400 }, { id: "3", label: "Read 3 pages", icon: <Icon name="file" size={14} />, status: "done", ms: 3900 }] },
    { kind: "text", text: "Yes, for that size it pays back in about **nine years**, sooner with a grant.\n\n- An air unit costs around $68,000 and needs 9 metres to the next home because of noise\n- A ground unit costs almost twice as much, makes no noise outside and uses a quarter less power\n\nIf the yard is big enough for the distance, I’d take the air unit. Apply for the grant before you sign anything: afterwards it no longer counts." },
    { kind: "artifacts", names: ["heat-pump-comparison.csv", ...SOURCES.map((s) => s.file)] },
  ] },
];

export function AgentChatRailScreen({ onNavigate, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, className }: AgentChatRailScreenProps) {
  const none = !!empty && !loading;
  const notify = useNotify();
  const player = useThreadPlayer(SAMPLE);
  const [chats, setChats] = useState(CHATS);
  const [project, setProject] = useState<string | null>(null);
  const [openId, setOpenId] = useState("heat");
  const [searching, setSearching] = useState(false);
  const rail = useRef<HTMLUListElement>(null), column = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null);
  const railKeys = useRove(rail, "y"), columnKeys = useRove(column, "y");
  const open = chats.find((c) => c.id === openId);
  const shown = none ? [] : chats.filter((c) => !project || c.project === project);
  const days = [...new Set(shown.map((c) => c.at))];
  const pristine = openId === "heat";

  useEffect(() => {
    // ⌘K belongs to this screen: with the focus in it, or nowhere
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey) return;
      const shell = page.current?.closest(".ax-shell"), at = e.target as Node;
      if (!shell || (at !== document.body && !shell.contains(at))) return;
      e.preventDefault(); setSearching((s) => !s);
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);
  const go = (chat: Chat) => {
    setSearching(false);
    if (chat.id === openId) return;
    player.stop();
    setOpenId(chat.id);
    setChats((l) => l.map((c) => (c.id === chat.id ? { ...c, unread: false } : c)));
    player.setMessages(chat.id === "heat" ? SAMPLE : chat.id.startsWith("new") ? [] : [{ id: `${chat.id}u`, role: "user", at: START, text: chat.title }, { id: `${chat.id}a`, role: "agent", at: START, parts: [{ kind: "text", text: `Here’s where we left off with **${chat.title.toLowerCase()}**. Ask on, and I’ll search again with what we know.` }] }]);
    onNavigate?.(chat.title);
  };
  const fresh = () => {
    const chat = { id: `new${chats.length}`, title: "New chat", project: project ?? PROJECTS[0], at: "Today" };
    setChats((l) => [chat, ...l]); player.stop(); player.setMessages([]); setOpenId(chat.id); onNavigate?.("New chat");
  };
  const send = (text: string) => {
    setChats((l) => l.map((c) => (c.id === openId && c.title === "New chat" ? { ...c, title: text.slice(0, 48) } : c)));
    player.play(async (p) => {
      p.ask(text);
      await p.wait(500);
      await p.tools([{ label: `Searched “${text.split(/\s+/).slice(0, 5).join(" ")}”`, ms: 1500 }, { label: "Searched for newer sources", ms: 2200 }, { label: "Read 2 pages", ms: 2900 }]);
      await p.wait(600);
      await p.say("The sources agree on the main point: **the distance to the next home decides**, not the model. Measure that first.\n\nWith less than 9 metres, a quieter unit or a ground unit is the way to go. I’ve kept both pages for you.");
      p.add({ kind: "artifacts", names: ["installer-guide.md", "energy-agency.md"] });
    });
  };
  const area = useWorkArea({
    artifacts: none ? {} : ARTIFACTS, newTab: { sources: none ? [] : SOURCES.map((s) => ({ id: s.file, title: s.title, source: s.site, artifact: s.file })) },
    tabs: [{ id: "task", title: "Task", icon: "tasks", content: loading ? <SkeletonDetail label="Loading task" /> : none || !pristine ? <EmptyState bare tall icon={null} title="No files yet" text="What the assistant finds and makes opens here." /> : (
      <Detail title="Heat pump for the new office" text={open?.project}>
        <DetailSection title="About"><Facts items={[{ label: "Asked", value: "Is it worth it, and which kind?" }, { label: "Searches", value: "2" }, { label: "Took", value: "8 seconds" }]} /></DetailSection>
        <DetailSection title="Made"><ul className="ax-agent-chat-rail-found"><li><button type="button" onClick={() => area.open("heat-pump-comparison.csv")}><FileGlyph name="heat-pump-comparison.csv" /><span><b className="ax-cut">heat-pump-comparison.csv</b><small>2 options side by side</small></span></button></li></ul></DetailSection>
        <DetailSection title="Found"><ul className="ax-agent-chat-rail-found">{SOURCES.map((s) => <li key={s.file}><button type="button" onClick={() => area.open(s.file, s.site)}><Mark name={s.site} size={18} /><span><b className="ax-cut" title={s.title}>{s.title}</b><small className="ax-cut">{s.site} · {s.note}</small></span></button></li>)}</ul></DetailSection>
      </Detail>
    ) }],
  });

  const icons = <>
    <DropdownMenu aria-label="Workspace" header={<b className="ax-agent-chat-rail-name">{workspace}</b>} items={[{ label: "Settings", icon: <Icon name="settings" /> }, { label: "Members", icon: <ShellIcon name="users" /> }, { label: "New workspace", icon: <Icon name="plus" />, divider: true }].map((i) => ({ ...i, onSelect: () => onNavigate?.(i.label) }))}
      trigger={({ triggerProps }) => <button type="button" className="ax-agent-chat-rail-icon" aria-label={`Workspace: ${workspace}`} {...triggerProps}><Mark name={workspace} size={24} color="var(--x-ink)" /></button>} />
    <Tooltip content="Search" shortcut="⌘K" side="right"><button type="button" className="ax-agent-chat-rail-icon" aria-label="Search" aria-keyshortcuts="Meta+K Control+K" onClick={() => setSearching(true)}><Icon name="search" size={18} /></button></Tooltip>
    <nav aria-label="Sections"><ul ref={rail} onKeyDown={railKeys}>{SECTIONS.map((s) => <li key={s.label}><Tooltip content={s.label} side="right"><button type="button" data-rove className="ax-agent-chat-rail-icon" aria-label={s.label} aria-current={s.label === "Chats" ? "page" : undefined} onClick={() => onNavigate?.(s.label)}><ShellIcon name={s.icon} size={18} /></button></Tooltip></li>)}</ul></nav>
    <span className="ax-shell-space" />
    <DropdownMenu side="top" aria-label="Account" header={<b className="ax-agent-chat-rail-name">{user.name}</b>} items={[{ label: "Settings", icon: <Icon name="settings" /> }, { label: "Help", icon: <ShellIcon name="help" /> }, { label: "Log out", icon: <ShellIcon name="logout" />, divider: true }].map((i) => ({ ...i, onSelect: () => onNavigate?.(i.label) }))}
      trigger={({ triggerProps }) => <button type="button" className="ax-agent-chat-rail-icon" aria-label={`Account: ${user.name}`} {...triggerProps}><Avatar name={user.name} src={user.avatar} size={24} aria-hidden="true" /></button>} />
  </>;
  const list = (
    <div className="ax-agent-chat-rail-chats" ref={column} onKeyDown={columnKeys}>
      <div className="ax-agent-chat-rail-top">
        <DropdownMenu aria-label="Project" width={220} items={[{ label: "All projects", icon: <ShellIcon name="chat" />, checked: !project, onSelect: () => setProject(null) }, ...PROJECTS.map((p, i) => ({ label: p, icon: <Icon name="folder" />, checked: project === p, divider: !i, onSelect: () => { setProject(p); onNavigate?.(p); } }))]}
          trigger={({ triggerProps }) => <button type="button" className="ax-shell-item" aria-label={`Project: ${project ?? "All projects"}`} {...triggerProps}><Icon name="folder" /><span className="ax-cut">{project ?? "All projects"}</span><Icon name="chevron" size={12} /></button>} />
        <Tooltip content="New chat" side="bottom"><button type="button" className="ax-shell-icon" aria-label="New chat" onClick={fresh}><Icon name="pencil" /></button></Tooltip>
      </div>
      {!shown.length ? <p className="ax-agent-chat-rail-none">{none || !project ? "No chats yet" : `No chats in ${project} yet`}</p> : days.map((day) => (
        <section key={day}><h3 className="ax-shell-label">{day}</h3><ul>{shown.filter((c) => c.at === day).map((c) => (
          <li key={c.id}><button type="button" data-rove className="ax-shell-item" data-unread={c.unread || undefined} aria-current={c.id === openId ? "page" : undefined} title={c.title} onClick={() => go(c)}><span className="ax-cut">{c.title}</span>{c.id === openId && player.busy ? <><Spinner size={12} /><span className="ax-sr">running</span></> : c.unread && <><i className="ax-shell-dot" /><span className="ax-sr">unread</span></>}</button></li>
        ))}</ul></section>
      ))}
    </div>
  );
  return (
    <AppShell active="Chats" rail={icons} sidebar={list} nav={SECTIONS} sidebarWidth={{ default: 300, min: 252, max: 420 }} sideCards={false} workspace="Chats" user={user} notify={notify} onNavigate={onNavigate} workArea={area} panelTitle="Task" className={cx("ax-agent-chat-rail", className)}>
      <Styles id="agent-chat-rail" css={css} />
      <PageHeader title={loading ? <Skeleton width={170} height={11} line={20} /> : none ? "New chat" : open?.title ?? "New chat"} />
      <div className="ax-agent-thread-main" ref={page}>
        {!loading && (none || !player.messages.length) ? <div className="ax-agent-thread-none"><EmptyState bare icon={<Icon name="globe" />} title={none ? "No chats yet" : "What do you want to know?"} text={none ? "Your first question starts one." : "The assistant searches the web and keeps its sources."} action={none && <Button size="sm" variant="secondary" onClick={() => onNavigate?.("New chat")}>Start a chat</Button>} /></div> : (
          <ThreadLog key={loading ? "loading" : openId} busy={player.busy}>{loading ? <ThreadSkeleton /> : <ThreadMessages messages={player.messages} agent={{ id: "assistant", name: "Assistant", color: "teal" }} onOpenArtifact={(name) => area.open(name, SOURCES.find((s) => s.file === name)?.site)} />}</ThreadLog>
        )}
        <div className="ax-agent-thread-foot"><ThreadComposer onSend={send} streaming={player.busy} onStop={player.stop} disabled={loading || none} placeholder="Ask anything" /></div>
      </div>
      <Dialog open={searching} onOpenChange={setSearching} title="Search" size="md" closeButton={false}>
        <CommandMenu autoFocus hotkey={false} askLabel={null} placeholder="Search chats and sections" onClose={() => setSearching(false)} onRun={(id) => { const chat = chats.find((c) => `chat:${c.id}` === id); if (chat) return go(chat); setSearching(false); onNavigate?.(id); }}
          groups={[...(none ? [] : [{ id: "chats", label: "Chats", commands: chats.map((c) => ({ id: `chat:${c.id}`, label: c.title, hint: c.project, icon: <ShellIcon name="chat" /> })) }]), { id: "sections", label: "Go to", commands: SECTIONS.map((s) => ({ id: s.label, label: s.label, icon: <ShellIcon name={s.icon} /> })) }]} />
      </Dialog>
      <Live>{project ? `${shown.length} chats in ${project}` : ""}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-agent-chat-rail .ax-shell-sidebody .ax-shell-bottom, .ax-agent-chat-rail .ax-shell-sidebody .ax-shell-bar > .ax-mark { display: none; }
.ax-agent-chat-rail .ax-shell-iconrail { border: 0; }
.ax-agent-chat-rail .ax-shell-side:not([data-rail]) .ax-shell-sidebody { margin: 8px 0; border-radius: var(--x-rl) 0 0 var(--x-rl); background: color-mix(in srgb, var(--x-subtle) 45%, var(--x-surface)); box-shadow: var(--x-shadow); }
.ax-agent-chat-rail .ax-shell-side[data-rail] { width: 52px; } .ax-agent-chat-rail .ax-shell-side[data-rail] .ax-shell-sidebody { position: absolute; left: 100%; top: 8px; z-index: 6; width: 44px; } .ax-agent-chat-rail .ax-shell-side[data-rail] .ax-shell-nav { display: none; } .ax-agent-chat-rail[data-side="rail"]:not([data-narrow]) .ax-shell-main { --shell-left: 34px; margin-left: 0; }
.ax-agent-chat-rail[data-side="open"]:not([data-narrow]) .ax-shell-main { margin-left: 0; border-radius: 0 var(--x-rl) var(--x-rl) 0; }
.ax-agent-chat-rail-icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: var(--x-r); color: var(--x-muted); transition: background-color .14s, color .14s; } .ax-agent-chat-rail-icon:hover { color: var(--x-ink); background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-chat-rail-icon[aria-current] { color: var(--x-ink); background: color-mix(in srgb, var(--x-ink) 9%, transparent); }
.ax-agent-chat-rail .ax-shell-iconrail ul { display: grid; gap: 4px; }
.ax-agent-chat-rail-name { display: block; padding: 6px 8px; font-weight: 600; }
.ax-agent-chat-rail-top { display: flex; align-items: center; gap: 4px; margin-bottom: 10px; } .ax-agent-chat-rail-top > :first-child { flex: 1; min-width: 0; }
.ax-agent-chat-rail-chats section + section { margin-top: 12px; } .ax-agent-chat-rail-none { padding: 6px 8px; color: var(--x-muted); }
.ax-agent-chat-rail-found { margin: 0 -8px; } .ax-agent-chat-rail-found button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 6px 8px; border-radius: var(--x-r); } .ax-agent-chat-rail-found button:hover { background: var(--x-subtle); } .ax-agent-chat-rail-found svg { flex: none; } .ax-agent-chat-rail-found button > span:last-child { flex: 1; min-width: 0; } .ax-agent-chat-rail-found :is(b, small) { display: block; } .ax-agent-chat-rail-found b { font-weight: 500; } .ax-agent-chat-rail-found small { font-size: 12px; line-height: 18px; color: var(--x-muted); }
@media (pointer: coarse) { .ax-agent-chat-rail-icon { width: 40px; height: 40px; } }
`;
