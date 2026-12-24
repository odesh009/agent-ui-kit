"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "../components/button";
import { Dialog } from "../components/dialog";
import { SegmentedControl } from "../components/segmented-control";
import { Select } from "../components/select";
import { TextArea } from "../components/text-area";
import { TextField } from "../components/text-field";
import { Dot, formatCompact, formatMoney, PixelMark, toneColor, type Tone } from "../lib/agent";
import { cx, Icon, Live, Mark, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, Loading, Page, PageHeader, PageTabs, PageToolbar, Skeleton, SkeletonDetail, SkeletonRows, ShellIcon, useHotkeys, useRove, useWorkArea } from "../lib/shell";

/*
 * Agents – the team of agents as cards or rows. One opens in the work area with what it does, its runs and what it may
 * use; New agent draws the pixel mark while you type the name.
 */

export type AgentsScreenStatus = "working" | "idle" | "paused";
export type AgentsScreenAgent = {
  id: string;
  name: string;
  role: string;
  /** A tone name or any CSS color, for its mark */
  color?: string;
  model?: string;
  status: AgentsScreenStatus;
  /** What a working agent does right now */
  doing?: string;
  /** e.g. "2 h ago" – shown for idle and paused agents */
  lastRun?: string;
  /** This week's runs and cost */
  runs?: number;
  cost?: number;
  /** Runs per day, oldest first */
  daily?: number[];
  owner?: string;
  instructions?: string;
  skills?: string[];
  /** The apps it may use: a name, or { name, logo } */
  apps?: (string | { name: string; logo?: React.ReactNode })[];
  recent?: { title: string; state: "done" | "failed" | "running" | "waiting"; at: string }[];
};
export type AgentsScreenProps = {
  /** Every agent. Pass a stable array (state) */
  agents?: AgentsScreenAgent[];
  /** Grid or list when the screen starts */
  defaultView?: "grid" | "list";
  /** The agent open on the right when the screen starts */
  defaultOpen?: string | null;
  /** Pause or Resume on the right */
  onPause?: (agent: AgentsScreenAgent, paused: boolean) => void;
  /** Message on the right – without it the screen calls onNavigate("Thread") */
  onMessage?: (agent: AgentsScreenAgent) => void;
  /** An agent was made in New agent */
  onCreate?: (agent: AgentsScreenAgent) => void;
  /** Gray cards and a gray panel */
  loading?: boolean;
  /** No agents yet */
  empty?: boolean;
  /** Called with the label of a sidebar item, and with "Skills" and "Permissions" from the panel */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: AgentsScreenAgent[] = [
  { id: "builder", name: "Builder", role: "Writes and tests code", color: "blue", model: "Claude Opus", status: "working", doing: "Adding rate limits to the public API", runs: 42, cost: 18.4, daily: [4, 6, 5, 8, 7, 3, 9], owner: "Alex Morgan", instructions: "Work on one issue at a time. Write a failing test first. Ask before you touch migrations.", skills: ["Code review", "Test writing"], apps: ["GitHub", "Linear"], recent: [{ title: "Fix flaky checkout test", state: "done", at: "1 h" }, { title: "Upgrade the queue worker", state: "failed", at: "4 h" }, { title: "Split the billing module", state: "done", at: "1 d" }] },
  { id: "scout", name: "Scout", role: "Researches companies and markets", color: "teal", model: "Gemini Pro", status: "working", doing: "Comparing pricing pages of six vendors", runs: 31, cost: 6.2, daily: [3, 5, 4, 4, 6, 2, 7], owner: "Priya Shah", skills: ["Web research"], apps: ["Notion"], recent: [{ title: "Market note: logistics", state: "done", at: "3 h" }] },
  { id: "scribe", name: "Scribe", role: "Drafts updates and release notes", color: "purple", model: "Claude Sonnet", status: "idle", lastRun: "25 min ago", runs: 18, cost: 2.1, daily: [2, 3, 2, 4, 3, 1, 3], owner: "Alex Morgan", skills: ["House style"], apps: ["Slack", "Notion"], recent: [{ title: "Weekly update", state: "done", at: "25 min" }] },
  { id: "ledger", name: "Ledger", role: "Matches invoices and payments", color: "amber", model: "GPT", status: "paused", lastRun: "2 days ago", runs: 9, cost: 1.35, daily: [3, 4, 2, 0, 0, 0, 0], owner: "Jonas Weber", skills: ["Reconciliation"], apps: ["Stripe"], recent: [{ title: "October close", state: "waiting", at: "2 d" }] },
];
const STATUS: Record<AgentsScreenStatus, { label: string; tone: Tone }> = { working: { label: "Working", tone: "green" }, idle: { label: "Idle", tone: "gray" }, paused: { label: "Paused", tone: "amber" } };
const RUN: Record<string, { label: string; tone: Tone }> = { done: { label: "Done", tone: "green" }, failed: { label: "Failed", tone: "red" }, running: { label: "Running", tone: "blue" }, waiting: { label: "Needs you", tone: "amber" } };
const MODELS = [["Claude", "Anthropic"], ["GPT", "OpenAI"], ["Gemini", "Google"], ["Grok", "xAI"]].map(([value, description]) => ({ value, label: value, description, icon: <Mark name={value} size={16} /> }));
const COLORS: Tone[] = ["blue", "teal", "green", "amber", "orange", "pink", "purple"];
const statusOf = (a: AgentsScreenAgent) => STATUS[a.status] ?? STATUS.idle;
const now = (a: AgentsScreenAgent) => (a.status === "working" ? a.doing ?? "Working" : a.lastRun ? `Last run ${a.lastRun}` : "No runs yet");
const appOf = (app: string | { name: string; logo?: React.ReactNode }) => (typeof app === "string" ? { name: app, logo: undefined } : app);
const Apps = ({ apps = [] }: Pick<AgentsScreenAgent, "apps">) => <span className="ax-agents-apps">{apps.slice(0, 4).map(appOf).map((a, i) => <Mark key={i} name={a.name} size={18}>{a.logo}</Mark>)}</span>;

export function AgentsScreen({ agents = SAMPLE, defaultView = "grid", defaultOpen = "builder", onPause, onMessage, onCreate, loading, empty, onNavigate, className }: AgentsScreenProps) {
  // Follows the prop; pausing and creating show at once
  const [seen, setSeen] = useState(agents);
  const [list, setList] = useState(agents);
  if (seen !== agents) { setSeen(agents); setList(agents); }
  const all = empty ? [] : list;
  const [view, setView] = useState(defaultView);
  const [filter, setFilter] = useState<"all" | AgentsScreenStatus>("all");
  const [openId, setOpenId] = useState(defaultOpen);
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const open = all.find((a) => a.id === openId);
  const count = (status: AgentsScreenStatus) => all.filter((a) => a.status === status).length;
  const shown = filter === "all" ? all : all.filter((a) => a.status === filter);

  const pause = (agent: AgentsScreenAgent) => {
    const paused = agent.status !== "paused";
    setList((l) => l.map((a) => (a.id === agent.id ? { ...a, status: paused ? "paused" : a.doing ? "working" : "idle" } : a)));
    onPause?.(agent, paused);
  };
  const area = useWorkArea({
    newTab: false,
    defaultOpen: !!loading || !!open,
    tabs: [{ id: "agent", title: open?.name ?? "Agent", icon: open && !loading ? <PixelMark id={open.id} color={open.color} size={14} /> : undefined, content: loading ? <SkeletonDetail label="Loading agent" /> : open ? <AgentPanel key={open.id} agent={open} onPause={() => pause(open)} onMessage={() => (onMessage ? onMessage(open) : onNavigate?.("Thread"))} onNavigate={onNavigate} /> : <EmptyState bare tall icon={null} title="No agent open" text="Pick one to see its runs and what it may use." /> }],
  });
  const show = (agent: AgentsScreenAgent) => { setOpenId(agent.id); area.show("agent"); };
  const create = (agent: AgentsScreenAgent) => {
    setList((l) => [agent, ...l]);
    setFilter("all"); setFresh(agent.id); setCreating(false); show(agent);
    onCreate?.(agent);
  };

  const grid = useRef<HTMLUListElement>(null);
  const step = (by: number) => () => {
    const items = [...(grid.current?.querySelectorAll<HTMLElement>("[data-rove]") ?? [])];
    const at = items.findIndex((el) => el === document.activeElement), from = at >= 0 ? at : items.findIndex((el) => el.getAttribute("aria-current") === "true");
    items[Math.min(items.length - 1, Math.max(0, from + by))]?.focus();
  };
  const scope = useHotkeys({ j: step(1), k: step(-1) });
  const rove = useRove(grid);
  const add = <Button size="sm" variant="primary" icon={<Icon name="plus" size={14} />} aria-label="New agent" disabled={loading} onClick={() => setCreating(true)}><span className="ax-agents-wide">New agent</span></Button>;

  return (
    <AppShell active="Agents" nav={agentNav({ Inbox: 5 })} sideCards={false} onNavigate={onNavigate} workArea={area} panelTitle="Agent" className={cx("ax-agents", className)}>
      <Styles id="agents" css={css} />
      <PageHeader title="Agents" count={loading ? undefined : all.length} actions={add} />
      {(loading || all.length > 0) && (
        <PageToolbar label="Filter and view" end={<SegmentedControl size="sm" variant="tray" aria-label="View" value={view} onChange={setView} options={[{ value: "grid", icon: <ShellIcon name="agents" />, ariaLabel: "Grid" }, { value: "list", icon: <Icon name="list" />, ariaLabel: "List" }]} />}>
          <PageTabs label="Show" value={filter} onChange={setFilter} tabs={[{ id: "all", label: "All" }, { id: "working", label: "Working", count: count("working") }, { id: "idle", label: "Idle", count: count("idle") }, { id: "paused", label: "Paused", count: count("paused") }]} />
        </PageToolbar>
      )}
      <Page ref={scope} width={720}>
        {loading ? (
          <Loading label="Loading agents">{view === "list" ? <SkeletonRows count={6} /> : <div className="ax-agents-grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="ax-agents-card"><Skeleton width={28} height={28} radius={6} /><Skeleton width="46%" height={11} line={20} /><Skeleton width="72%" height={9} line={18} /><Skeleton width="58%" height={9} line={18} style={{ marginTop: 14 }} /></div>)}</div>}</Loading>
        ) : !all.length ? (
          <EmptyState title="No agents yet" text="Give an agent a name and a job, and it shows up here." icon={<PixelMark id="new" color="gray" size={18} />} action={<Button size="sm" variant="secondary" onClick={() => setCreating(true)}>New agent</Button>} />
        ) : !shown.length ? (
          <EmptyState bare icon={null} title={`No ${filter} agents`} text="The others are under All." />
        ) : (
          <ul ref={grid} className={view === "grid" ? "ax-agents-grid" : "ax-agents-list"} aria-label="Agents" onKeyDown={rove}>
            {shown.map((a, i) => {
              const s = statusOf(a), current = a.id === openId && area.isOpen;
              return (
                <li key={`${a.id}${i}`} data-fresh={a.id === fresh || undefined}>
                  <button type="button" data-rove className={view === "grid" ? "ax-agents-card" : "ax-agents-row"} aria-current={current ? "true" : undefined} aria-label={`${a.name}, ${a.role}. ${s.label}: ${now(a)}`} onClick={() => show(a)}>
                    {view === "grid" ? <>
                      <span className="ax-agents-top"><PixelMark id={a.id} color={a.color} size={28} active={a.status === "working"} /><Apps apps={a.apps} /></span>
                      <b className="ax-cut">{a.name}</b><span className="ax-muted ax-cut">{a.role}</span>
                      <span className="ax-agents-now"><Dot tone={s.tone} /><span className="ax-cut">{a.status === "working" ? now(a) : `${s.label}${a.lastRun ? ` · ${a.lastRun}` : ""}`}</span></span>
                    </> : <>
                      <PixelMark id={a.id} color={a.color} size={20} active={a.status === "working"} />
                      <b className="ax-cut">{a.name}</b><span className="ax-agents-role ax-muted ax-cut">{a.role}</span><span className="ax-agents-model ax-muted ax-cut">{a.model}</span>
                      <span className="ax-agents-state"><Dot tone={s.tone} />{s.label}</span><span className="ax-agents-num ax-num">{formatCompact(a.runs ?? 0)} runs</span><span className="ax-agents-num ax-num">{formatMoney(a.cost ?? 0)}</span>
                    </>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Page>
      <Live>{loading ? "" : `${count("working")} working, ${count("idle")} idle, ${count("paused")} paused`}</Live>
      <NewAgent open={creating} onClose={() => setCreating(false)} onCreate={create} taken={list.map((a) => a.id)} />
    </AppShell>
  );
}

function AgentPanel({ agent, onPause, onMessage, onNavigate }: { agent: AgentsScreenAgent; onPause: () => void; onMessage: () => void; onNavigate?: (label: string) => void }) {
  const s = statusOf(agent), working = agent.status === "working";
  const daily = (agent.daily ?? []).map((n) => (Number.isFinite(n) ? Math.max(0, n) : 0)), most = Math.max(1, ...daily);
  const link = (label: string) => <button type="button" className="ax-agents-link" onClick={() => onNavigate?.(label)}>{label}<Icon name="right" size={12} /></button>;
  return (
    <Detail leading={<PixelMark id={agent.id} color={agent.color} size={36} active={working} />} title={agent.name} text={agent.role}
      actions={<><Button size="sm" variant="secondary" onClick={onMessage}>Message</Button><Button size="sm" variant="ghost" onClick={onPause}>{agent.status === "paused" ? "Resume" : "Pause"}</Button></>}>
      <p className="ax-agents-doing"><Dot tone={s.tone} pulse={working} /><span><b>{s.label}</b> {working ? agent.doing : agent.lastRun && `Last run ${agent.lastRun}`}</span></p>
      <DetailSection title="This week">
        <div className="ax-agents-week"><p><b className="ax-num">{formatCompact(agent.runs ?? 0)}</b> runs</p><p><b className="ax-num">{formatMoney(agent.cost ?? 0)}</b> spent</p></div>
        {daily.length > 0 && <div className="ax-agents-bars" role="img" aria-label={`Runs per day, oldest first: ${daily.join(", ")}`} style={{ "--c": toneColor(agent.color, agent.id) } as CSSProperties}>{daily.map((n, i) => <i key={i} title={`${n} runs`} style={{ height: `${Math.max(4, (n / most) * 100)}%`, animationDelay: `${i * 40}ms` }} data-last={i === daily.length - 1 || undefined} />)}</div>}
      </DetailSection>
      <DetailSection title="About"><Facts items={[{ label: "Model", value: agent.model }, { label: "Owner", value: agent.owner }]} />{agent.instructions && <p className="ax-agents-text">{agent.instructions}</p>}</DetailSection>
      <DetailSection title="Skills" action={link("Skills")}>{agent.skills?.length ? <p>{agent.skills.join(", ")}</p> : <p className="ax-muted">None yet</p>}</DetailSection>
      <DetailSection title="Apps it may use" action={link("Permissions")}>{agent.apps?.length ? <ul className="ax-agents-may">{agent.apps.map(appOf).map((a, i) => <li key={i}><Mark name={a.name} size={18}>{a.logo}</Mark>{a.name}</li>)}</ul> : <p className="ax-muted">None yet</p>}</DetailSection>
      <DetailSection title="Recent runs">{agent.recent?.length ? <ul className="ax-agents-recent">{agent.recent.map((r, i) => <li key={i}><Dot tone={RUN[r.state]?.tone} /><span className="ax-cut" title={r.title}>{r.title}</span><small>{RUN[r.state]?.label ?? r.state} · {r.at}</small></li>)}</ul> : <p className="ax-muted">No runs yet</p>}</DetailSection>
    </Detail>
  );
}

function NewAgent({ open, onClose, onCreate, taken }: { open: boolean; onClose: () => void; onCreate: (agent: AgentsScreenAgent) => void; taken: string[] }) {
  const blank = { name: "", role: "", model: "Claude", color: "blue" as Tone };
  const [draft, setDraft] = useState(blank);
  const colors = useRef<HTMLDivElement>(null);
  const rove = useRove(colors);
  useEffect(() => { if (open) setDraft(blank); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  const slug = draft.name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "agent";
  let id = slug;
  for (let n = 2; taken.includes(id); n++) id = `${slug}-${n}`;
  const ready = !!draft.name.trim();
  const create = () => ready && onCreate({ ...draft, id, name: draft.name.trim(), role: draft.role.trim() || "New on the team", status: "idle", runs: 0, cost: 0 });
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()} size="sm" title="New agent" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); create(); } }}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!ready} aria-keyshortcuts="Meta+Enter Control+Enter" onClick={create}>Create agent</Button></>}>
      <div className="ax ax-agents-new">
        <div className="ax-agents-draw"><PixelMark id={id} color={draft.color} size={52} active={ready} /></div>
        <TextField label="Name" placeholder="e.g. Scout" maxLength={40} autoComplete="off" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <TextArea label="What it does" placeholder="Reads new tickets and drafts the first reply" minRows={2} maxRows={5} maxLength={160} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} />
        <Select label="Model" value={draft.model} options={MODELS} onChange={(model) => setDraft({ ...draft, model })} />
        <div ref={colors} role="radiogroup" aria-label="Color" className="ax-agents-colors" onKeyDown={rove}>{COLORS.map((c) => <button key={c} type="button" role="radio" data-rove aria-checked={draft.color === c} aria-label={c} style={{ background: toneColor(c) }} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setDraft((d) => ({ ...d, color: c })); }} onClick={() => setDraft({ ...draft, color: c })}>{draft.color === c && <Icon name="check" size={12} strokeWidth={3} />}</button>)}</div>
      </div>
    </Dialog>
  );
}

const css = /* css */ `
.ax-agents-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.ax-agents-grid > li { position: relative; min-width: 0; }
.ax-agents-card { display: flex; flex-direction: column; width: 100%; padding: 14px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); transition: box-shadow .16s, background-color .16s; }
.ax-agents-card > b { margin-top: 10px; font-weight: 600; }
button.ax-agents-card:hover { background: color-mix(in srgb, var(--x-ink) 2.5%, var(--x-surface)); }
.ax-agents-card[aria-current="true"] { box-shadow: 0 0 0 1.5px var(--x-ink); }
.ax-agents-top { display: flex; justify-content: space-between; align-items: flex-start; }
.ax-agents-apps { display: flex; gap: 4px; }
.ax-agents-now { display: flex; align-items: center; gap: 7px; min-width: 0; margin-top: 12px; font-size: 12px; color: var(--x-muted); }
.ax-agents-list > li + li { border-top: .5px solid var(--x-border); }
.ax-agents-row { display: flex; align-items: center; gap: 12px; width: 100%; height: 42px; padding: 0 10px; border-radius: var(--x-r); }
.ax-agents-row:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-agents-row[aria-current="true"] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); }
.ax-agents-row > b { flex: 1 0 84px; font-weight: 500; } .ax-agents-role { flex: 3 1 0; } .ax-agents-model { flex: 0 0 92px; }
.ax-agents-state { display: flex; align-items: center; gap: 6px; flex: none; width: 74px; font-size: 12px; } .ax-agents-num { flex: none; width: 58px; text-align: right; font-size: 12px; color: var(--x-muted); }
.ax-agents li[data-fresh] { animation: ax-agents-land .4s var(--x-ease) both; }
.ax-agents li[data-fresh]::after { content: ""; position: absolute; inset: 0; border-radius: var(--x-rl); pointer-events: none; opacity: 0; background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--x-blue) 18%, transparent) 50%, transparent 70%) 150% 0 / 250% 100%; animation: ax-agents-wave .9s .25s ease-out both; }
.ax-agents-doing { display: flex; align-items: baseline; gap: 9px; margin-top: 14px; } .ax-agents-doing b { font-weight: 500; }
.ax-agents-week { display: flex; gap: 24px; color: var(--x-muted); } .ax-agents-week b { color: var(--x-ink); font-weight: 600; }
.ax-agents-bars { display: flex; align-items: flex-end; gap: 5px; height: 56px; margin-top: 10px; }
.ax-agents-bars > i { flex: 1; border-radius: 3px 3px 1px 1px; background: color-mix(in srgb, var(--c) 32%, transparent); transform-origin: bottom; animation: ax-agents-grow .4s var(--x-ease) both; } .ax-agents-bars > i[data-last] { background: var(--c); }
.ax-agents-text { margin-top: 6px; color: var(--x-muted); }
.ax-agents-link { display: inline-flex; align-items: center; gap: 2px; font-size: 12px; color: var(--x-muted); } .ax-agents-link:hover { color: var(--x-ink); }
.ax-agents-may { display: flex; flex-wrap: wrap; gap: 6px 14px; } .ax-agents-may li { display: flex; align-items: center; gap: 7px; }
.ax-agents-recent li { display: flex; align-items: center; gap: 9px; min-height: 28px; } .ax-agents-recent .ax-cut { flex: 1; } .ax-agents-recent small { flex: none; font-size: 12px; color: var(--x-muted); }
.ax-agents-new { display: grid; gap: 14px; } .ax-agents-draw { display: grid; place-items: center; height: 96px; border-radius: var(--x-rl); background: var(--x-subtle); }
.ax-agents-colors { display: flex; gap: 8px; } .ax-agents-colors button { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; color: var(--x-surface); }
@keyframes ax-agents-land { from { opacity: 0; filter: blur(8px); transform: scale(.98); } }
@keyframes ax-agents-wave { from { opacity: 1; background-position: 150% 0; } to { opacity: 0; background-position: -60% 0; } }
@keyframes ax-agents-grow { from { transform: scaleY(0); } }
@container ax-shell-main (max-width: 720px) { .ax-agents-role, .ax-agents-model { display: none; } }
@container ax-shell-main (max-width: 500px) { .ax-agents-num, .ax-agents-wide { display: none; } .ax-agents .ax-shell-end { order: -1; margin-left: 0; width: 100%; } }
@container ax-shell-main (max-width: 460px) { .ax-agents-grid { grid-template-columns: 1fr; } }
@media (pointer: coarse) { .ax-agents-row { height: 48px; } .ax-agents-colors button { width: 36px; height: 36px; } }
`;
