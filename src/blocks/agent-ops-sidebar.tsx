"use client";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Switch } from "../components/switch";
import { Tooltip } from "../components/tooltip";
import { PixelMark, Tag, toneColor } from "../lib/agent";
import { Icon, Live, moveIndex } from "../lib/core";
import { SidebarPerson, SidebarRow, SidebarSection, SidebarShell, count, settingsIcon, uniqueItems, useCollapsed, type SidebarCollapse } from "../lib/sidebar";

export type AgentOpsNavItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Draws the pixel mark in place of an icon */
  agent?: boolean;
  /** A quiet number on the right */
  meta?: string | number;
  /** A count in a dark pill */
  badge?: string | number;
};
export type AgentOpsTool = { id: string; name: string; icon?: ReactNode; /** Fills the tile */ color?: string };
export type AgentOpsAgent = {
  id: string;
  name: string;
  /** Runs, or is paused */
  on?: boolean;
  /** Works right now: the mark twinkles */
  busy?: boolean;
  color?: string;
  /** Runs today */
  runs?: number;
  /** What it works through, in order */
  tools?: AgentOpsTool[];
};
export type AgentOpsActivity = {
  /** Runs per hour, up to 24; the last is the current hour */
  hours: number[];
  /** Indexes of hours with retries */
  retries?: number[];
  status?: { label: string; tone?: "ok" | "warn" | "error" };
};
const WORDS = {
  collapse: "Fold the sidebar", expand: "Unfold the sidebar", switchWorkspace: "switch workspace", agents: "Pinned agents", filter: "Filter agents", settings: "Settings", activity: "Last 24 hours",
  working: "Working", idle: "Idle", paused: "Paused", noAgents: "No pinned agents yet", noRuns: "No runs yet", thisHour: "This hour", retries: "with retries", toggle: (name: string) => name, runs: (n: number) => `${n.toLocaleString("en-US")} run${n === 1 ? "" : "s"}`,
  worksThrough: (tools: string) => `works through ${tools}`, chart: (total: string, retried: number) => `${total} in the last 24 hours${retried ? `, ${retried} hour${retried === 1 ? "" : "s"} with retries` : ""}`,
};
export type AgentOpsSidebarLabels = typeof WORDS;
export type AgentOpsSidebarProps = SidebarCollapse & {
  /** With `onSwitch` it is a button with the up-down chevron */
  workspace: { name: string; logo?: ReactNode; onSwitch?: () => void };
  /** A search row on top of the list, with its key on the right */
  search?: { label?: string; shortcut?: string; onOpen: () => void };
  /** The main places */
  nav?: AgentOpsNavItem[];
  /** Pinned agents, as cards */
  agents?: AgentOpsAgent[];
  /** Shows the switch on every card */
  onToggleAgent?: (id: string, on: boolean) => void;
  onSelectAgent?: (id: string) => void;
  /** Shows the filter button next to the label */
  onFilterAgents?: () => void;
  activity?: AgentOpsActivity;
  user?: { name: string; detail?: string; avatar?: string; onSettings?: () => void };
  /** The place or agent you're in */
  current?: string;
  /** What a click picks – a place or an agent */
  onSelect?: (id: string) => void;
  /** Words for headings, counts and screen readers */
  labels?: Partial<AgentOpsSidebarLabels>;
  className?: string;
};

export function AgentOpsSidebar({ workspace, search, nav = [], agents = [], onToggleAgent, onSelectAgent, onFilterAgents, activity, user, current, onSelect, labels, className, ...fold }: AgentOpsSidebarProps) {
  const words = { ...WORDS, ...labels };
  const seen = new Set<string>();
  const places = uniqueItems(nav, seen), cards = uniqueItems(agents, seen);
  return (
    <SidebarShell slug="agent-ops-sidebar" css={css} name={workspace.name} logo={workspace.logo} onSwitch={workspace.onSwitch} words={words} className={className} {...fold}
      foot={(activity || user) && <>
        {activity && <Activity activity={activity} words={words} />}
        {user && <SidebarPerson user={user} action={user.onSettings && { label: words.settings, icon: settingsIcon, onClick: user.onSettings }} />}
      </>}>
      {search && <SidebarRow label={search.label ?? "Search"} lead={<Icon name="search" />} shortcut={search.shortcut} onClick={search.onOpen} className="ax-agent-ops-sidebar__search" />}
      {places.map((item) => (
        <SidebarRow key={item.id} label={item.label} lead={item.agent ? <PixelMark id={item.id} size={15} /> : item.icon} meta={item.meta} badge={item.badge} current={current === item.id} onClick={() => onSelect?.(item.id)} />
      ))}
      <SidebarSection label={words.agents} action={onFilterAgents && { label: words.filter, onClick: onFilterAgents, icon: <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M8 12h8M10.500 17h3" /></svg> }}>
        <div className="ax-agent-ops-sidebar__cards">
          {cards.map((agent) => <AgentCard key={agent.id} agent={agent} words={words} current={current === agent.id} onToggle={onToggleAgent} onClick={() => { onSelectAgent?.(agent.id); onSelect?.(agent.id); }} />)}
        </div>
        {!cards.length && <p className="ax-agent-ops-sidebar__empty ax-sidebar__wide">{words.noAgents}</p>}
      </SidebarSection>
    </SidebarShell>
  );
}

function AgentCard({ agent, words, current, onClick, onToggle }: { agent: AgentOpsAgent; words: AgentOpsSidebarLabels; current: boolean; onClick: () => void; onToggle?: (id: string, on: boolean) => void }) {
  const collapsed = useCollapsed();
  const on = agent.on !== false, busy = on && !!agent.busy;
  const tools = uniqueItems(agent.tools), shown = tools.length > 4 ? tools.slice(0, 3) : tools;
  const state = !on ? words.paused : busy ? words.working : words.idle;
  const says = [agent.name, state, agent.runs !== undefined && words.runs(count(agent.runs)), tools.length > 0 && words.worksThrough(tools.map((t) => t.name).join(", "))].filter(Boolean).join(", ");
  return (
    <div className="ax-agent-ops-sidebar__card" data-off={!on || undefined} data-current={current || undefined} style={{ "--agent": toneColor(agent.color, agent.id) } as CSSProperties}>
      <Tooltip content={agent.name} side="right" disabled={!collapsed}>
        <button type="button" className="ax-agent-ops-sidebar__open" aria-label={says} aria-current={current ? "page" : undefined} onClick={onClick}>
          <span className="ax-sidebar__lead"><PixelMark id={agent.id} color={agent.color} size={16} active={busy} /></span>
          <span className="ax-agent-ops-sidebar__name ax-cut" data-switch={!!onToggle || undefined} title={collapsed ? undefined : agent.name}>{agent.name}</span>
          <span className="ax-agent-ops-sidebar__line">
            <span className="ax-cut ax-num">{state}{agent.runs !== undefined && ` · ${words.runs(count(agent.runs))}`}</span>
            <span className="ax-agent-ops-sidebar__tools">
              {shown.map((tool) => <span key={tool.id} className="ax-sidebar__tile" data-fill={!!tool.color || undefined} title={tool.name} style={tool.color ? { background: tool.color } : undefined}>{tool.icon ?? tool.name.charAt(0).toUpperCase()}</span>)}
              {shown.length < tools.length && <span className="ax-sidebar__tile ax-num">+{tools.length - shown.length}</span>}
            </span>
          </span>
        </button>
      </Tooltip>
      {onToggle && <span className="ax-agent-ops-sidebar__switch ax-sidebar__wide"><Switch size="sm" checked={on} aria-label={words.toggle(agent.name)} onChange={(e) => onToggle(agent.id, e.target.checked)} /></span>}
    </div>
  );
}

function Activity({ activity, words }: { activity: AgentOpsActivity; words: AgentOpsSidebarLabels }) {
  const [at, setAt] = useState<number | null>(null);
  const chart = useRef<HTMLDivElement>(null);
  const cut = Math.max(0, (activity.hours?.length ?? 0) - 24);
  const hours = (activity.hours ?? []).slice(-24).map(count);
  const retried = new Set((activity.retries ?? []).map((i) => i - cut).filter((i) => i >= 0 && i < hours.length));
  const total = hours.reduce((a, b) => a + b, 0), max = Math.max(1, ...hours), last = hours.length - 1;
  const active = at !== null && at <= last ? at : null;
  // Only read once an hour is picked, never while rendering on the server
  const hour = (i: number) => (i === last ? words.thisHour : new Intl.DateTimeFormat("en-US", { hour: "numeric" }).format(Date.now() - (last - i) * 3_600_000));
  const point = (e: PointerEvent) => {
    const box = chart.current!.getBoundingClientRect();
    const share = (e.clientX - box.left) / (box.width || 1);
    const rtl = getComputedStyle(chart.current!).direction === "rtl";
    setAt(Math.min(last, Math.max(0, Math.floor((rtl ? 1 - share : share) * hours.length))));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape" && at !== null) { e.stopPropagation(); return setAt(null); }
    const next = moveIndex(e.key, active ?? last + (e.key === "ArrowLeft" ? 1 : 0), hours.length);
    if (next !== null) { e.preventDefault(); setAt(next); }
  };
  const tone = { ok: "green", warn: "amber", error: "red" }[activity.status?.tone ?? "ok"];
  return (
    <section className="ax-agent-ops-sidebar__activity ax-sidebar__wide" aria-label={words.activity}>
      <div className="ax-agent-ops-sidebar__sum"><span className="ax-cut ax-num"><b>{words.runs(total)}</b> · {words.activity}</span>{activity.status && <Tag tone={tone}>{activity.status.label}</Tag>}</div>
      {hours.length ? (
        <div ref={chart} className="ax-agent-ops-sidebar__chart" role="img" tabIndex={0} aria-label={words.chart(words.runs(total), retried.size)} data-dim={active !== null || undefined} onPointerMove={point} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
          {hours.map((n, i) => <span key={i} data-on={active === i || undefined} data-retry={retried.has(i) || undefined} data-now={i === last || undefined}><i style={{ height: n ? `${Math.max(8, (n / max) * 100)}%` : 2 }} /></span>)}
          {active !== null && (
            <div className="ax-agent-ops-sidebar__tip ax-num" style={{ insetInlineStart: `clamp(0px, calc(${((active + 0.5) / hours.length) * 100}% - 66px), calc(100% - 132px))` }}>
              <span className="ax-muted">{hour(active)}</span><b>{words.runs(hours[active])}</b>{retried.has(active) && <span data-retry="">{words.retries}</span>}
            </div>
          )}
        </div>
      ) : <p className="ax-muted">{words.noRuns}</p>}
      <Live>{active !== null ? `${hour(active)}: ${words.runs(hours[active])}${retried.has(active) ? ` ${words.retries}` : ""}` : ""}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-agent-ops-sidebar { --w: var(--ui-aosb-w, 272px); }
.ax-agent-ops-sidebar__search { margin-bottom: 6px; color: var(--x-muted); }
.ax-agent-ops-sidebar:not([data-collapsed]) .ax-agent-ops-sidebar__search { background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-agent-ops-sidebar__search .ax-sidebar__label { font-weight: 400; }
.ax-agent-ops-sidebar__cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; padding-top: 2px; }
.ax-agent-ops-sidebar__empty { padding: 4px 8px; font-size: 12px; color: var(--x-muted); }
.ax-agent-ops-sidebar__card { position: relative; border-radius: 9px; background: var(--x-surface); box-shadow: var(--x-shadow); transition: transform .2s var(--x-ease), box-shadow .2s, background-color .2s; }
.ax-agent-ops-sidebar:not([data-collapsed]) .ax-agent-ops-sidebar__card:hover { transform: translateY(-1px); box-shadow: 0 0 0 .5px var(--x-border2), 0 4px 10px -4px rgba(0,0,0,.18); }
.ax-agent-ops-sidebar__card[data-current] { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-agent-ops-sidebar:not([data-collapsed]) .ax-agent-ops-sidebar__card[data-current] { background: color-mix(in srgb, var(--x-ink) 6%, var(--x-surface)); }
.ax-agent-ops-sidebar__open { display: grid; grid-template-columns: 32px minmax(0, 1fr); align-items: center; width: 100%; padding-block: 4px 8px; padding-inline-end: 9px; border-radius: inherit; }
.ax-agent-ops-sidebar__name { font-weight: 500; }
.ax-agent-ops-sidebar__name[data-switch] { padding-inline-end: 38px; }
.ax-agent-ops-sidebar__line { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 22px; padding-inline-start: 9px; font-size: 12px; color: var(--x-muted); }
.ax-agent-ops-sidebar__tools { display: flex; flex: none; transition: filter .25s, opacity .25s; }
.ax-agent-ops-sidebar__tools .ax-sidebar__tile { width: 22px; height: 22px; border-radius: 6px; font-size: 10.5px; box-shadow: 0 0 0 1px var(--x-border), 0 0 0 2px var(--x-surface); }
.ax-agent-ops-sidebar__tools .ax-sidebar__tile + .ax-sidebar__tile { margin-inline-start: -4px; }
.ax-agent-ops-sidebar__tools .ax-sidebar__tile[data-fill] { color: #fff; }
.ax-agent-ops-sidebar__card[data-off] .ax-agent-ops-sidebar__tools { filter: grayscale(1); opacity: .55; }
.ax-agent-ops-sidebar__card[data-off] .ax-pix { filter: grayscale(1); opacity: .6; }
.ax-agent-ops-sidebar__switch { position: absolute; top: 12px; inset-inline-end: 9px; display: flex; }
.ax-agent-ops-sidebar__switch:dir(rtl) { transform: scaleX(-1); }
.ax-agent-ops-sidebar[data-collapsed] .ax-agent-ops-sidebar__card { width: 32px; height: 32px; box-shadow: none; background: color-mix(in srgb, var(--agent) 14%, transparent); }
.ax-agent-ops-sidebar[data-collapsed] .ax-agent-ops-sidebar__card[data-current] { box-shadow: 0 0 0 1.5px var(--agent); }
.ax-agent-ops-sidebar[data-collapsed] .ax-agent-ops-sidebar__open { padding: 0; grid-template-columns: 32px; }
.ax-agent-ops-sidebar[data-collapsed] :is(.ax-agent-ops-sidebar__name, .ax-agent-ops-sidebar__line) { display: none; }
.ax-agent-ops-sidebar__activity { padding: 10px; border-radius: 9px; background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-agent-ops-sidebar__sum { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 20px; margin-bottom: 8px; font-size: 12px; color: var(--x-muted); }
.ax-agent-ops-sidebar__sum b { font-weight: 600; color: var(--x-ink); }
.ax-agent-ops-sidebar__chart { position: relative; display: flex; height: 40px; border-radius: 4px; touch-action: pan-y; }
.ax-agent-ops-sidebar__chart > span { flex: 1; display: flex; align-items: flex-end; padding: 0 1px; }
.ax-agent-ops-sidebar__chart i { width: 100%; border-radius: 2px; background: color-mix(in srgb, var(--x-blue) 60%, transparent); transition: height .4s var(--x-ease), opacity .15s; }
.ax-agent-ops-sidebar__chart [data-retry] i { background: var(--aui-pink, #e0559b); }
.ax-agent-ops-sidebar__chart [data-now] i { background: var(--x-blue); animation: ax-agent-ops-sidebar-now 2s ease-in-out infinite alternate; }
.ax-agent-ops-sidebar__chart[data-dim] > span:not([data-on]) i { opacity: .35; animation: none; }
.ax-agent-ops-sidebar__tip { position: absolute; bottom: calc(100% + 6px); width: 132px; display: grid; gap: 1px; padding: 7px 10px; border-radius: 8px; font-size: 12px; line-height: 17px; background: var(--x-overlay); box-shadow: var(--x-pop); pointer-events: none; animation: ax-pop .18s var(--x-ease); }
.ax-agent-ops-sidebar__tip b { font-weight: 600; }
.ax-agent-ops-sidebar__tip [data-retry] { color: color-mix(in srgb, var(--aui-pink, #e0559b) 75%, var(--x-ink)); }
@keyframes ax-agent-ops-sidebar-now { to { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .ax-agent-ops-sidebar__chart i { animation: none !important; } }
`;
