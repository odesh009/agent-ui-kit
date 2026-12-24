"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { Dialog } from "../components/dialog";
import { Switch } from "../components/switch";
import { TextArea } from "../components/text-area";
import { TextField } from "../components/text-field";
import { formatCompact, PixelMark, toneColor } from "../lib/agent";
import { cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Loading, Page, PageHeader, PageToolbar, SearchField, ShellIcon, Skeleton, SkeletonDetail, useHotkeys, useNotify, useRove, useWorkArea, type ShellIconName } from "../lib/shell";

/*
 * Agent / Skills – what the agent knows how to do. The skills it has are cards with a switch, the ones it could have
 * are cards with a plus; a card opens when it steps in, what it does and what it needs.
 */

export type AgentSkillsSkill = {
  id: string;
  name: string;
  description: string;
  /** Becomes a filter above */
  category: string;
  /** An icon name or your own 16px node */
  icon?: ShellIconName | ReactNode;
  /** A tone name or any CSS color */
  tone?: string;
  source: "builtin" | "yours" | "community";
  author?: string;
  version?: string;
  installed?: boolean;
  /** On when left out */
  enabled?: boolean;
  /** How often it ran this week */
  uses?: number;
  /** How many people use a community skill */
  installs?: number;
  /** Things you might say that make it step in */
  triggers?: string[];
  steps?: string[];
  /** Apps and rights it uses */
  needs?: string[];
  usedIn?: { task: string; at: string }[];
  /** Runs per day for the last 14 days, oldest first */
  daily?: number[];
};
export type AgentSkillsLabels = { skills: string; installed: string; discover: string; newSkill: string; install: string; installing: string; done: string; runs: string; runsWhen: string; steps: string; needs: string; usedIn: string; remove: string; permissions: string; all: string; search: string };
export type AgentSkillsScreenProps = {
  /** Every skill, installed or not. Pass a stable array (state) */
  skills?: AgentSkillsSkill[];
  /** The skill open on the right at the start */
  defaultSelected?: string | null;
  /** The ring fills for 1.4 seconds at least, and until a returned promise settles */
  onInstall?: (id: string) => void | Promise<unknown>;
  onToggle?: (id: string, enabled: boolean) => void;
  /** Yours and community skills; built-in ones can only be turned off */
  onRemove?: (id: string) => void;
  /** A skill made in New skill */
  onCreate?: (skill: AgentSkillsSkill) => void;
  onSelect?: (id: string) => void;
  /** The label of a sidebar item, "Permissions" from What it needs */
  onNavigate?: (label: string) => void;
  labels?: Partial<AgentSkillsLabels>;
  loading?: boolean;
  /** No skills at all */
  empty?: boolean;
  className?: string;
};

const LABELS: AgentSkillsLabels = { skills: "Skills", installed: "Installed", discover: "Discover", newSkill: "New skill", install: "Install", installing: "Installing", done: "Installed", runs: "Last 14 days", runsWhen: "Steps in when you say", steps: "What it does", needs: "What it needs", usedIn: "Used in", remove: "Remove", permissions: "Open permissions", all: "All", search: "Search skills" };
const SAMPLE: AgentSkillsSkill[] = [
  { id: "voice", name: "Brand voice", description: "Writes the way you do: short sentences, plain words, no hype.", category: "Writing", icon: "pencil", tone: "purple", source: "yours", author: "You", version: "1.4", installed: true, uses: 38, daily: [2, 4, 3, 0, 1, 6, 5, 7, 4, 6, 1, 2, 8, 9], triggers: ["Write the launch email", "Make this sound like us", "Shorten this post"], steps: ["Reads your ten newest posts", "Writes a first version", "Checks it against the list of words you avoid", "Shows you what it changed"], needs: ["Notion: read", "Docs: write"], usedIn: [{ task: "Launch email for scoring", at: "Today" }, { task: "Changelog, week 46", at: "Mon" }] },
  { id: "review", name: "Code review", description: "Reads a pull request, runs the tests and comments on what matters.", category: "Engineering", icon: "terminal", tone: "blue", source: "builtin", version: "3.1", installed: true, uses: 52, daily: [3, 5, 6, 1, 0, 7, 8, 6, 9, 4, 1, 0, 7, 8], triggers: ["Review this pull request", "Is this safe to merge?"], steps: ["Reads the change and the files around it", "Runs the tests", "Comments on lines, at most five"], needs: ["GitHub: read, comment", "Terminal"], usedIn: [{ task: "Limit requests per customer", at: "Today" }] },
  { id: "sheets", name: "Spreadsheet analysis", description: "Finds what stands out in a table and draws the chart that shows it.", category: "Data", icon: "chart", tone: "green", source: "builtin", version: "2.0", installed: true, uses: 17, daily: [1, 0, 2, 0, 0, 3, 1, 2, 2, 1, 0, 0, 3, 2], triggers: ["What changed in these numbers?"], steps: ["Checks the columns", "Looks for jumps and gaps", "Draws one chart"], needs: ["Files: read"] },
  { id: "meeting", name: "Meeting notes", description: "Turns a transcript into decisions, owners and dates.", category: "Writing", icon: "calendar", tone: "amber", source: "community", author: "Marta Lind", version: "0.9", installed: true, enabled: false, installs: 8200, uses: 0, triggers: ["Sum up this call"], steps: ["Finds who said what", "Lists decisions and owners"], needs: ["Calendar: read"] },
  { id: "deck", name: "Slide deck", description: "Builds a deck of ten slides at most from a document.", category: "Design", icon: "panel", tone: "pink", source: "community", author: "Jonas Weber", version: "1.2", installs: 12400, triggers: ["Make slides from this report"], steps: ["Finds the one message", "Drafts the outline", "Lays out the slides"], needs: ["Files: read, write"] },
  { id: "sql", name: "Ask the warehouse", description: "Answers questions with a query you can check.", category: "Data", icon: "memory", tone: "teal", source: "community", author: "Data Guild", version: "2.3", installs: 31000, triggers: ["How many signups came from search?"], steps: ["Reads the table names", "Writes the query", "Runs it read-only"], needs: ["Warehouse: read"] },
  { id: "bugs", name: "Bug reproducer", description: "Turns a report into the smallest test that fails.", category: "Engineering", icon: "alert", tone: "red", source: "community", author: "Priya Shah", version: "1.0", installs: 5400, triggers: ["Reproduce this bug"], steps: ["Reads the report", "Writes a failing test"], needs: ["GitHub: read", "Terminal"] },
  { id: "research", name: "Market research", description: "Compares competitors and names the source of every claim.", category: "Research", icon: "globe", tone: "orange", source: "builtin", version: "1.8", triggers: ["Who else does this?"], steps: ["Searches the web", "Compares what it finds", "Lists the sources"], needs: ["Web: read"] },
];
const SOURCE = { builtin: "Built in", yours: "Yours", community: "Community" };
const from = (s: AgentSkillsSkill) => (s.source === "community" && s.author ? s.author : SOURCE[s.source] ?? s.source);
const glyph = (icon: AgentSkillsSkill["icon"], size = 16) => (typeof icon === "string" ? <ShellIcon name={icon as ShellIconName} size={size} /> : icon ?? <ShellIcon name="skills" size={size} />);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

type Draft = { name: string; description: string; steps: string };
/** Name, use and steps out of a SKILL.md: its front matter, else its first heading and paragraph */
export function agentSkillsParse(text: string): Draft {
  const front = /^---\s*\n([\s\S]*?)\n---/.exec(text.replace(/\r/g, "")), body = front ? text.slice(front[0].length) : text;
  const field = (key: string) => front && new RegExp(`^${key}:\\s*(.+)$`, "m").exec(front[1])?.[1].trim().replace(/^(["'])(.*)\1$/, "$2");
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  return { name: field("name") || lines.find((l) => l.startsWith("#"))?.replace(/^#+\s*/, "") || "", description: field("description") || lines.find((l) => !/^([#\-*>]|\d+\.)/.test(l)) || "", steps: lines.filter((l) => /^([-*]|\d+\.)\s/.test(l)).slice(0, 12).map((l) => l.replace(/^([-*]|\d+\.)\s+/, "")).join("\n") };
}
/** A first version to check, from a description in your own words */
function draftOf(text: string): Draft {
  const clean = text.trim().replace(/\s+/g, " "), parts = clean.split(/(?:,? then |[.;\n]|, and )\s*/i).map((p) => p.trim()).filter(Boolean), name = parts[0]?.split(" ").slice(0, 4).join(" ") ?? "";
  const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return { name: upper(name.replace(/[,:]$/, "")), description: upper(clean), steps: [...parts.map(upper), "Shows you the result before it saves"].join("\n") };
}

export function AgentSkillsScreen({ skills = SAMPLE, defaultSelected = "voice", onInstall, onToggle, onRemove, onCreate, onSelect, onNavigate, labels, loading, empty, className }: AgentSkillsScreenProps) {
  const t = { ...LABELS, ...labels };
  const notify = useNotify();
  const [seen, setSeen] = useState(skills);
  const [list, setList] = useState(skills);
  if (seen !== skills) { setSeen(skills); setList(skills); }
  const all = empty || loading ? [] : list;
  const [openId, setOpenId] = useState(defaultSelected);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState<Record<string, "ring" | "check">>({});
  const [fresh, setFresh] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [said, setSaid] = useState("");
  const alive = useRef(true), root = useRef<HTMLDivElement>(null), count = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const rove = useRove(root, "both"), filters = useRef<HTMLDivElement>(null), roveFilters = useRove(filters, "x");

  const categories = [...new Set(all.map((s) => s.category))];
  const active = categories.includes(category) ? category : "";
  const q = query.trim().toLowerCase();
  const shown = all.filter((s) => (!active || s.category === active) && (!q || `${s.name} ${s.description} ${s.category} ${s.author ?? ""}`.toLowerCase().includes(q)));
  const mine = shown.filter((s) => s.installed), rest = shown.filter((s) => !s.installed);
  const open = all.find((s) => s.id === openId);

  const patch = (id: string, change: Partial<AgentSkillsSkill>) => setList((l) => l.map((s) => (s.id === id ? { ...s, ...change } : s)));
  const toggle = (s: AgentSkillsSkill, on: boolean) => { patch(s.id, { enabled: on }); onToggle?.(s.id, on); };
  const reveal = (id: string) => { setFresh(id); requestAnimationFrame(() => [...(root.current?.querySelectorAll<HTMLElement>("[data-skill]") ?? [])].find((el) => el.dataset.skill === id)?.scrollIntoView?.({ block: "nearest" })); };
  const install = async (s: AgentSkillsSkill) => {
    if (busy[s.id]) return;
    const clear = () => setBusy(({ [s.id]: _, ...others }) => others);
    setBusy((b) => ({ ...b, [s.id]: "ring" })); setSaid(`${t.installing} ${s.name}`);
    try { await Promise.all([Promise.resolve().then(() => onInstall?.(s.id)), wait(1400)]); }
    catch { if (alive.current) { clear(); setSaid(""); notify(`${s.name} could not be installed. Try again`); } return; }
    if (!alive.current) return;
    setBusy((b) => ({ ...b, [s.id]: "check" })); setSaid(`${s.name}: ${t.done}`);
    await wait(500);
    if (!alive.current) return;
    clear(); patch(s.id, { installed: true, enabled: true }); reveal(s.id);
  };
  const remove = (s: AgentSkillsSkill) => { if (s.source === "yours") { setList((l) => l.filter((x) => x.id !== s.id)); setOpenId(null); } else patch(s.id, { installed: false }); onRemove?.(s.id); notify(`${s.name} removed`); };
  const create = (d: Draft) => {
    let id: string;
    do id = `skill-${++count.current}`; while (list.some((s) => s.id === id));
    const skill: AgentSkillsSkill = { id, name: d.name.trim(), description: d.description.trim(), category: active || "Yours", icon: "spark", tone: "blue", source: "yours", author: "You", version: "1.0", installed: true, enabled: true, uses: 0, steps: d.steps.split("\n").map((s) => s.trim()).filter(Boolean) };
    setList((l) => [skill, ...l]); setMaking(false); setQuery(""); onCreate?.(skill); setSaid(`${skill.name} created`); show(id); reveal(id);
  };

  const state = open && busy[open.id];
  const area = useWorkArea({
    newTab: false, defaultOpen: true,
    tabs: [{ id: "skill", title: "Skill", icon: "skills", content: loading ? <SkeletonDetail label="Loading skill" /> : !open ? <EmptyState bare tall icon={null} title="No skill open" text="Pick one to see when it steps in and what it needs." /> : (
      <Detail key={open.id} leading={<span className="ax-agent-skills-icon" style={{ "--c": toneColor(open.tone, open.id) } as CSSProperties}>{glyph(open.icon)}</span>} title={open.name} text={[from(open), open.version && `v${open.version}`, open.installs && `${formatCompact(open.installs)} people use it`].filter(Boolean).join(" · ")}
        actions={open.installed ? <Button size="sm" variant="secondary" onClick={() => toggle(open, open.enabled === false)}>{open.enabled === false ? "Turn on" : "Turn off"}</Button> : <Button size="sm" aria-disabled={state ? true : undefined} onClick={() => install(open)}>{state === "check" ? t.done : state ? `${t.installing}…` : t.install}</Button>}
        foot={open.installed && open.source !== "builtin" && <Button size="sm" variant="ghost" icon={<Icon name="trash" size={14} />} onClick={() => remove(open)}>{t.remove}</Button>}>
        <DetailSection title="About"><p>{open.description}</p></DetailSection>
        {open.installed && !!open.daily?.length && <DetailSection title={t.runs}><Bars daily={open.daily} /></DetailSection>}
        {!!open.triggers?.length && <DetailSection title={t.runsWhen}><ul className="ax-agent-skills-says">{open.triggers.map((x, i) => <li key={i}>“{x}”</li>)}</ul></DetailSection>}
        {!!open.steps?.length && <DetailSection title={t.steps}><ol className="ax-agent-skills-steps">{open.steps.map((x, i) => <li key={i}><span className="ax-num ax-muted">{i + 1}</span><span>{x}</span></li>)}</ol></DetailSection>}
        {!!open.needs?.length && <DetailSection title={t.needs}><ul className="ax-agent-skills-needs">{open.needs.map((x, i) => <li key={i}><Icon name="key" size={13} />{x}</li>)}</ul><button type="button" className="ax-agent-skills-link" onClick={() => onNavigate?.("Permissions")}>{t.permissions}</button></DetailSection>}
        {!!open.usedIn?.length && <DetailSection title={t.usedIn}><ul className="ax-agent-skills-used">{open.usedIn.map((x, i) => <li key={i}><span className="ax-cut" title={x.task}>{x.task}</span><span className="ax-muted">{x.at}</span></li>)}</ul></DetailSection>}
      </Detail>
    ) }],
  });
  const show = (id: string) => { setOpenId(id); area.show("skill"); onSelect?.(id); };
  const step = (by: number) => () => { const cards = [...(root.current?.querySelectorAll<HTMLElement>("[data-rove]") ?? [])], at = cards.indexOf(document.activeElement as HTMLElement), card = cards[at < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, at + by))]; card?.focus(); card?.scrollIntoView?.({ block: "nearest" }); };
  const keys = useHotkeys({ j: step(1), k: step(-1) });

  const card = (s: AgentSkillsSkill) => {
    const now = busy[s.id], off = s.installed && s.enabled === false;
    return (
      <li key={s.id} data-skill={s.id} className="ax-agent-skills-card" data-selected={s.id === openId || undefined} data-off={off || undefined} data-fresh={s.id === fresh || undefined} style={{ "--c": toneColor(s.tone, s.id) } as CSSProperties}>
        <span className="ax-agent-skills-icon">{glyph(s.icon)}</span>
        <button type="button" data-rove aria-current={s.id === openId ? "true" : undefined} onClick={() => show(s.id)} aria-label={[s.name, s.description, from(s), s.installed ? `ran ${s.uses ?? 0} times this week` : s.installs && `${formatCompact(s.installs)} people use it`, off && "off"].filter(Boolean).join(", ")}>
          <b className="ax-cut" title={s.name}>{s.name}</b><span className="ax-agent-skills-text">{s.description}</span>
          <small className="ax-cut ax-num">{from(s)}{s.installed ? (off ? " · Off" : s.uses ? ` · ${formatCompact(s.uses)} runs this week` : "") : s.installs ? ` · ${formatCompact(s.installs)}` : ""}</small>
        </button>
        {s.installed ? <Switch size="sm" aria-label={s.name} checked={!off} onChange={() => toggle(s, !!off)} />
          : <button type="button" className="ax-agent-skills-add" data-state={now} aria-disabled={now ? true : undefined} aria-label={now === "check" ? `${s.name}: ${t.done}` : now ? `${t.installing} ${s.name}` : `${t.install} ${s.name}`} title={t.install} onClick={() => install(s)}>{now === "ring" ? <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="7.500" /><circle cx="10" cy="10" r="7.500" pathLength="1" transform="rotate(-90 10 10)" /></svg> : <Icon name={now ? "check" : "plus"} size={15} />}</button>}
      </li>
    );
  };

  return (
    <AppShell active="Skills" nav={agentNav({ Inbox: 5 })} sideCards={false} onNavigate={onNavigate} notify={notify} workArea={area} panelTitle="Skill" className={cx("ax-agent-skills", className)}>
      <Styles id="agent-skills" css={css} />
      <PageHeader title={t.skills} count={loading ? undefined : all.filter((s) => s.installed).length} actions={<Button size="sm" variant="secondary" icon={<Icon name="plus" size={14} />} aria-label={t.newSkill} disabled={loading} onClick={() => setMaking(true)}><span className="ax-agent-skills-new">{t.newSkill}</span></Button>} />
      <PageToolbar>
        <SearchField value={query} onChange={setQuery} placeholder={t.search} />
        <div ref={filters} role="group" aria-label="Category" className="ax-agent-skills-filters" onKeyDown={roveFilters}>{!!categories.length && ["", ...categories].map((c) => <button key={c} type="button" data-rove aria-pressed={c === active} onClick={() => setCategory(c)}>{c || t.all}</button>)}</div>
      </PageToolbar>
      <Page ref={keys} width={940}>
        {loading ? <Loading label="Loading skills"><div className="ax-agent-skills-grid">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} height={104} radius={12} />)}</div></Loading>
          : !all.length ? <EmptyState icon={<ShellIcon name="skills" />} title="No skills yet" text="Describe something you do often, and your agent learns to do it your way." action={<Button size="sm" variant="secondary" onClick={() => setMaking(true)}>{t.newSkill}</Button>} />
          : !shown.length ? <EmptyState bare icon={null} title="Nothing found" text={q ? `No skill matches “${query.trim()}”.` : "No skill in this category."} />
          : <div ref={root} className="ax-shell-list ax-agent-skills-all" onKeyDown={rove}>
            {([[t.installed, mine, "installed"], [t.discover, rest, "discover"]] as const).map(([title, items, id]) => items.length > 0 && <section key={id} data-part={id}><h2>{title}<span className="ax-num ax-muted">{items.length}</span></h2><ul aria-label={title} className="ax-agent-skills-grid">{items.map(card)}</ul></section>)}
          </div>}
      </Page>
      {making && <NewSkill title={t.newSkill} onClose={() => setMaking(false)} onCreate={create} onBrowse={() => { setMaking(false); setQuery(""); setCategory(""); requestAnimationFrame(() => { const el = root.current?.querySelector<HTMLElement>('[data-part="discover"]'); el?.scrollIntoView?.({ block: "start" }); el?.querySelector<HTMLElement>("[data-rove]")?.focus(); }); }} />}
      <Live>{said}</Live>
    </AppShell>
  );
}

function Bars({ daily }: { daily: number[] }) {
  const days = daily.slice(-14).map((n) => (Number.isFinite(n) ? Math.max(0, n) : 0)), top = Math.max(1, ...days), sum = days.reduce((a, b) => a + b, 0);
  return <div className="ax-agent-skills-bars"><div role="img" aria-label={`${sum} runs in ${days.length} days, ${top} on the busiest`}>{days.map((n, i) => <i key={i} title={`${n} runs`} data-zero={!n || undefined} style={{ height: `${Math.max(4, (n / top) * 100)}%`, animationDelay: `${i * 25}ms` }} />)}</div><p className="ax-muted"><span>{days.length - 1} days ago</span><span className="ax-num">{sum} runs</span><span>Today</span></p></div>;
}

const WAYS = [{ id: "describe", icon: "spark", title: "Describe it", text: "Your agent drafts it" }, { id: "write", icon: "pencil", title: "Write it yourself", text: "Name, use and steps" }, { id: "upload", icon: "upload", title: "Upload a file", text: "A SKILL.md you have" }, { id: "browse", icon: "search", title: "Browse skills", text: "Made by others" }] as const;

function NewSkill({ title, onClose, onCreate, onBrowse }: { title: string; onClose: () => void; onCreate: (draft: Draft) => void; onBrowse: () => void }) {
  const errorId = useId();
  const [way, setWay] = useState<(typeof WAYS)[number]["id"]>("describe");
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const ways = useRef<HTMLDivElement>(null), rove = useRove(ways, "y"), timer = useRef<ReturnType<typeof setTimeout>>(undefined), first = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const pick = (id: typeof way) => { if (id === way) return; clearTimeout(timer.current); setWriting(false); setWay(id); setError(""); setDraft(id === "write" ? { name: "", description: "", steps: "" } : null); };
  const write = () => { if (!text.trim() || writing) return; setWriting(true); timer.current = setTimeout(() => { setWriting(false); setDraft(draftOf(text)); }, 1300); };
  const read = async (file?: File) => {
    if (!file) return;
    if (!/\.(md|markdown|txt)$/i.test(file.name) || file.size > 1_000_000) return setError("Pick a Markdown file under 1 MB.");
    try { const d = agentSkillsParse(await file.text()); if (!d.name && !d.description) setError("No name or description found in this file."); else { setError(""); setDraft(d); } } catch { setError("This file could not be read."); }
  };
  const ready = !!draft?.name.trim() && !!draft.description.trim();
  const go = () => { if (draft) { if (ready) onCreate(draft); } else if (way === "describe") write(); };
  const set = (part: Partial<Draft>) => setDraft((d) => ({ name: "", description: "", steps: "", ...d, ...part }));
  return (
    <Dialog open contained width={640} title={title} onOpenChange={(on) => { if (!on) onClose(); }} initialFocus={first}
      footer={way === "browse" ? <Button onClick={onBrowse}>Show skills to discover</Button> : <><Button variant="secondary" onClick={onClose}>Cancel</Button>{draft ? <Button disabled={!ready} onClick={go}>Create skill</Button> : way === "describe" && <Button disabled={!text.trim()} loading={writing} onClick={write}>Write it</Button>}</>}>
      <div className="ax-agent-skills-make" onKeyDown={(e: KeyboardEvent) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } }}>
        <div ref={ways} role="radiogroup" aria-label="How to make it" className="ax-agent-skills-ways" onKeyDown={rove}>{WAYS.map((w) => <button key={w.id} type="button" role="radio" data-rove aria-checked={w.id === way} onFocus={() => pick(w.id)} onClick={() => pick(w.id)}><Icon name={w.icon} size={15} /><span><b>{w.title}</b><small>{w.text}</small></span></button>)}</div>
        <div className="ax-agent-skills-form">
          {writing ? <div className="ax-agent-skills-writing" role="status"><PixelMark id="orchestrator" active size={28} /><p>Drafting your skill</p></div>
            : draft ? <><TextField label="Name" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Weekly report" /><TextArea label="When to use it" minRows={2} maxRows={4} value={draft.description} onChange={(e) => set({ description: e.target.value })} placeholder="When I ask for the numbers of the week" /><TextArea label="Steps" hint="One per line" minRows={4} maxRows={8} value={draft.steps} onChange={(e) => set({ steps: e.target.value })} /></>
            : way === "describe" ? <TextArea ref={first} label="What should it do?" hint="In your own words. You check the draft before it is saved." minRows={7} maxRows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder="Every Friday, collect what we shipped, then write five bullets for the team" />
            : way === "upload" ? <label className="ax-agent-skills-drop" data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files[0]); }}><input type="file" accept=".md,.markdown,.txt" className="ax-sr" aria-describedby={errorId} onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} /><Icon name="upload" size={18} /><b>Drop a SKILL.md here</b><span className="ax-muted">or click to choose one</span><span id={errorId} role="alert">{error}</span></label>
            : <div className="ax-agent-skills-drop" data-plain><Icon name="search" size={18} /><b>Skills other people made</b><span className="ax-muted">Install one and change it to fit how you work.</span></div>}
        </div>
      </div>
    </Dialog>
  );
}

const css = /* css */ `
.ax-agent-skills-filters { display: flex; gap: 2px; flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 2px; } .ax-agent-skills-filters button { flex: none; height: 26px; padding: 0 10px; border-radius: 99px; font-size: 12px; color: var(--x-muted); } .ax-agent-skills-filters button:hover { color: var(--x-ink); } .ax-agent-skills-filters button[aria-pressed="true"] { color: var(--x-ink); font-weight: 500; background: color-mix(in srgb, var(--x-ink) 7%, transparent); } .ax-agent-skills-filters button:focus-visible { outline-offset: -2px; }
.ax-agent-skills-all { display: grid; gap: 26px; box-shadow: none; border: 0; background: none; border-radius: 0; overflow: visible; } .ax-agent-skills-all h2 { display: flex; gap: 6px; margin: 0 2px 10px; font-size: 13px; font-weight: 500; } .ax-agent-skills-all h2 span { font-weight: 400; }
.ax-agent-skills-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 10px; }
.ax-agent-skills-card { position: relative; display: flex; align-items: flex-start; gap: 11px; padding: 13px; border-radius: var(--x-rl); box-shadow: 0 0 0 .5px var(--x-border2); transition: background .15s, box-shadow .15s; } .ax-agent-skills-card:hover { background: color-mix(in srgb, var(--x-ink) 2.5%, transparent); } .ax-agent-skills-card[data-selected] { background: color-mix(in srgb, var(--x-ink) 5%, transparent); }
.ax-agent-skills-card > button[data-rove] { display: grid; flex: 1; min-width: 0; text-align: left; } .ax-agent-skills-card > button[data-rove]:focus-visible { outline: none; } .ax-agent-skills-card > button[data-rove]::after { content: ""; position: absolute; inset: 0; border-radius: inherit; } .ax-agent-skills-card > button[data-rove]:focus-visible::after { outline: 2px solid var(--x-focus); outline-offset: -2px; border-radius: var(--x-rl); }
.ax-agent-skills-card > :not([data-rove]) { position: relative; z-index: 1; } .ax-agent-skills-card > .ax-agent-skills-icon { z-index: 0; }
.ax-agent-skills-card b { font-weight: 500; } .ax-agent-skills-text { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 36px; margin-top: 2px; font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-agent-skills-card small { margin-top: 7px; font-size: 12px; color: var(--x-faint); }
.ax-agent-skills-card[data-off] :is(b, .ax-agent-skills-icon) { opacity: .55; } .ax-agent-skills-card[data-fresh] { animation: ax-agent-skills-land .4s var(--x-ease), ax-agent-skills-lit 1.6s ease-out; }
.ax-agent-skills-icon { display: grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 9px; color: var(--c); background: color-mix(in srgb, var(--c) 13%, transparent); }
.ax-agent-skills-add { display: grid; place-items: center; flex: none; width: 28px; height: 28px; margin: -3px -3px 0 0; border-radius: 50%; color: var(--x-muted); background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-skills-add:hover { color: var(--x-ink); background: color-mix(in srgb, var(--x-ink) 11%, transparent); } .ax-agent-skills-add[data-state="ring"] { background: none; } .ax-agent-skills-add[data-state="check"] { color: var(--x-surface); background: var(--x-green); animation: ax-agent-skills-pop .3s var(--x-ease); }
.ax-agent-skills-add circle { fill: none; stroke: var(--x-border2); stroke-width: 2.500; } .ax-agent-skills-add circle + circle { stroke: var(--x-blue); stroke-linecap: round; stroke-dasharray: 1 1; animation: ax-agent-skills-ring 1.4s cubic-bezier(.4,.1,.4,1) both; }
.ax-agent-skills-bars > div { display: flex; align-items: flex-end; gap: 3px; height: 64px; } .ax-agent-skills-bars i { flex: 1; border-radius: 3px 3px 1px 1px; background: var(--x-blue); transform-origin: bottom; animation: ax-agent-skills-grow .4s var(--x-ease) backwards; } .ax-agent-skills-bars i[data-zero] { background: var(--x-border2); } .ax-agent-skills-bars p { display: flex; justify-content: space-between; margin-top: 6px; font-size: 12px; }
.ax-agent-skills-says { display: grid; gap: 6px; justify-items: start; } .ax-agent-skills-says li { padding: 4px 10px; border-radius: 10px; background: color-mix(in srgb, var(--x-ink) 5%, transparent); } .ax-agent-skills-steps li { display: flex; gap: 10px; padding: 3px 0; }
.ax-agent-skills-needs li { display: flex; align-items: center; gap: 8px; min-height: 26px; } .ax-agent-skills-needs svg { color: var(--x-muted); } .ax-agent-skills-link { margin-top: 6px; font-size: 12px; color: var(--x-muted); text-decoration: underline; text-underline-offset: 2px; } .ax-agent-skills-link:hover { color: var(--x-ink); } .ax-agent-skills-used li { display: flex; justify-content: space-between; gap: 12px; min-height: 26px; align-items: center; } .ax-agent-skills-used .ax-muted { flex: none; font-size: 12px; }
.ax-agent-skills-make { display: flex; gap: 20px; min-height: 280px; container-type: inline-size; } .ax-agent-skills-ways { flex: none; width: 184px; } .ax-agent-skills-ways button { display: flex; gap: 10px; width: 100%; padding: 8px 10px; border-radius: var(--x-r); text-align: left; } .ax-agent-skills-ways button:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-agent-skills-ways button[aria-checked="true"] { background: color-mix(in srgb, var(--x-ink) 7%, transparent); } .ax-agent-skills-ways svg { flex: none; margin-top: 2px; color: var(--x-muted); } .ax-agent-skills-ways :is(b, small) { display: block; font-weight: 500; } .ax-agent-skills-ways small { font-size: 12px; font-weight: 400; color: var(--x-muted); }
.ax-agent-skills-form { display: grid; align-content: start; gap: 12px; flex: 1; min-width: 0; } .ax-agent-skills-writing { display: grid; place-items: center; align-content: center; gap: 12px; min-height: 260px; color: var(--x-muted); }
.ax-agent-skills-drop { display: grid; place-items: center; align-content: center; gap: 4px; min-height: 260px; padding: 20px; border-radius: var(--x-rl); text-align: center; border: 1px dashed var(--x-border2); cursor: pointer; } .ax-agent-skills-drop[data-plain] { border: 0; cursor: default; } .ax-agent-skills-drop:is(:hover, [data-over]):not([data-plain]) { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-skills-drop:focus-within { border-color: var(--x-focus); } .ax-agent-skills-drop b { margin-top: 6px; font-weight: 500; } .ax-agent-skills-drop [role="alert"] { color: var(--x-red); font-size: 12px; }
@keyframes ax-agent-skills-land { from { opacity: 0; filter: blur(8px); transform: scale(.97); } }
@keyframes ax-agent-skills-lit { 0%, 40% { box-shadow: 0 0 0 1.5px var(--x-blue), 0 0 24px color-mix(in srgb, var(--x-blue) 30%, transparent); } }
@keyframes ax-agent-skills-pop { from { transform: scale(.5); } 60% { transform: scale(1.12); } }
@keyframes ax-agent-skills-ring { from { stroke-dasharray: 0 1; } }
@keyframes ax-agent-skills-grow { from { transform: scaleY(0); } }
@container ax-shell-main (max-width: 560px) { .ax-agent-skills-new { display: none; } }
@media (max-width: 560px) { .ax-agent-skills-make { flex-direction: column; } .ax-agent-skills-ways { display: grid; grid-template-columns: 1fr 1fr; width: auto; } .ax-agent-skills-ways small { display: none; } }
@media (pointer: coarse) { .ax-agent-skills-filters button, .ax-agent-skills-add { min-height: 36px; min-width: 36px; } }
`;
