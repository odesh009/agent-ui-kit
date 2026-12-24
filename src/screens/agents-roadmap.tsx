"use client";

import { useRef, useState } from "react";
import { AgentRoadmap, type RoadmapHealth, type RoadmapLane } from "../components/agent-roadmap";
import { Button } from "../components/button";
import { FilterMenu, type FilterGroup, type FilterValue } from "../components/filter-menu";
import { Popover } from "../components/popover";
import { toneColor } from "../lib/agent";
import { cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, agentNav, EmptyState, Loading, PageHeader, Skeleton, type ShellUser } from "../lib/shell";

/*
 * Roadmap – what the agents work on over the coming weeks, edge to edge. The filter narrows it to states or agents.
 */

export type AgentsRoadmapScreenProps = {
  /** The work on the roadmap, top to bottom */
  lanes?: RoadmapLane[];
  /** The first day shown, YYYY-MM-DD */
  from?: string;
  /** The last day shown; up to eight weeks show single days */
  to?: string;
  /** The line on the roadmap */
  today?: string;
  /** A lane was clicked; it also opens the lane's card */
  onOpen?: (lane: RoadmapLane) => void;
  /** The button in the card of a lane that needs you */
  onAction?: (lane: RoadmapLane) => void;
  /** Gray lines in the roadmap */
  loading?: boolean;
  /** Nothing planned yet */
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

const agent = (id: string, name: string, color: string) => ({ id, name, color });
const MIGRATOR = agent("migrator", "Migrator", "blue"), LINGO = agent("lingo", "Lingo", "purple"), INDEXER = agent("indexer", "Indexer", "orange"), TESTER = agent("tester", "Tester", "green"), SCOUT = agent("scout", "Scout", "teal");
const SAMPLE: RoadmapLane[] = [
  { id: "flaky", name: "Remove flaky tests", agent: TESTER, start: "2026-05-26", target: "2026-06-05", progress: 1, progressLabel: "64 of 64 tests", history: [0.6, 1] },
  { id: "node", name: "Move 420 repos to Node 24", agent: MIGRATOR, start: "2026-05-28", target: "2026-06-16", projected: "2026-06-19", progress: 0.62, progressLabel: "260 of 420 repos", history: [0.3, 0.6], status: "Repo 261, fixing 2 failing tests", working: true, milestones: [{ date: "2026-06-04", label: "Services done" }] },
  { id: "docs", name: "Translate the docs into 6 languages", agent: LINGO, start: "2026-06-01", target: "2026-06-18", progress: 0.45, progressLabel: "82 of 182 pages", working: false, needs: { text: "Pick a tone for Japanese before it goes on", action: "Choose a tone" } },
  { id: "embed", name: "Backfill product embeddings", agent: INDEXER, start: "2026-06-03", target: "2026-06-12", projected: "2026-06-23", progress: 0.3, progressLabel: "1.2M of 4M rows", history: [0.3], status: "Held back by the rate limit until 18:00", working: true },
  { id: "market", name: "Read 300 competitor pages", agent: SCOUT, start: "2026-06-08", target: "2026-06-17", progress: 0.12, progressLabel: "36 of 300 pages", status: "Reading pricing pages", working: true },
  { id: "search", name: "Switch search to the new index", agent: INDEXER, start: "2026-06-24", target: "2026-06-30", progress: 0, after: "embed" },
  { id: "sdk", name: "Release the SDK in 6 languages", agent: LINGO, start: "2026-06-22", target: "2026-07-01", progress: 0, after: ["docs", "node"] },
  { id: "report", name: "Write the market report", agent: SCOUT, start: "2026-06-18", target: "2026-06-25", progress: 0, after: "market" },
];
const HEALTH: [RoadmapHealth, string, string][] = [["on-track", "On track", "green"], ["at-risk", "At risk", "amber"], ["off-track", "Off track", "red"], ["waiting", "Needs you", "amber"], ["done", "Done", "gray"]];
const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
/** The same reading of a lane as Agent Roadmap's own */
function healthOf(lane: RoadmapLane, today: string): RoadmapHealth {
  if (lane.needs) return "waiting";
  if (lane.health) return lane.health;
  if (lane.progress >= 1) return "done";
  const over = lane.projected ? days(lane.target, lane.projected) : 0;
  return over > 7 || days(lane.target, today) > 0 ? "off-track" : over > 0 ? "at-risk" : "on-track";
}

export function AgentsRoadmapScreen({ lanes = SAMPLE, from = "2026-05-25", to = "2026-07-05", today = "2026-06-09", onOpen, onAction, loading, empty, workspace, user, onNavigate, className }: AgentsRoadmapScreenProps) {
  const [value, setValue] = useState<FilterValue>({});
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const all = empty ? [] : lanes;
  // Only the states and agents that occur
  const states = HEALTH.filter(([id]) => all.some((l) => healthOf(l, today) === id)), agents = [...new Map(all.map((l) => [l.agent.id, l.agent])).values()];
  const groups: FilterGroup[] = [{ id: "state", label: "State", options: states.map(([id, label, tone]) => ({ id, label, color: toneColor(tone) })) }, { id: "agent", label: "Agent", options: agents.map((a) => ({ id: a.id, label: a.name, color: toneColor(a.color, a.id) })) }];
  const state = value.state ?? [], who = value.agent ?? [], picked = [...states.filter(([id]) => state.includes(id)).map(([, label]) => label), ...agents.filter((a) => who.includes(a.id)).map((a) => a.name)];
  const shown = all.filter((l) => (!state.length || state.includes(healthOf(l, today))) && (!who.length || who.includes(l.agent.id)));
  const text = picked.length ? `${picked[0]}${picked.length > 1 ? ` +${picked.length - 1}` : ""}` : "Filter";
  const clear = () => { setValue({}); button.current?.focus(); };

  return (
    <AppShell active="Schedules" nav={agentNav({ Inbox: 5 })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} className={cx("ax-agents-roadmap", className)}>
      <Styles id="agents-roadmap" css={css} />
      <PageHeader title="Roadmap" count={loading ? undefined : shown.length} actions={<>
        <Button ref={button} size="sm" variant={picked.length ? "secondary" : "ghost"} disabled={loading || !all.length} aria-haspopup="dialog" aria-expanded={open} aria-label={picked.length ? `Filter: ${picked.join(", ")}` : "Filter"} icon={<Icon name="settings" size={14} />} onClick={() => setOpen(!open)}><span className="ax-agents-roadmap-filter ax-cut">{text}</span></Button>
        {picked.length > 0 && <Button size="sm" variant="ghost" aria-label="Clear filter" icon={<Icon name="close" size={13} />} onClick={clear} />}</>} />
      <Popover open={open} anchor={button} onClose={() => setOpen(false)} width={260} aria-label="Filter the roadmap"><div className="ax-agents-roadmap-menu"><FilterMenu groups={groups} value={value} onChange={setValue} defaultOpen={["state", "agent"]} title="Show only" hints={false} /></div></Popover>
      {/* The months stay on top while the lanes scroll under them */}
      <div className="ax-agents-roadmap-page" onScrollCapture={(e) => e.currentTarget.style.setProperty("--top", `${(e.target as HTMLElement).scrollTop}px`)}>
        {loading ? <Loading label="Loading roadmap"><div className="ax-agents-roadmap-sk"><Skeleton width={120} height={10} line={46} />{Array.from({ length: 8 }, (_, i) => <div key={i} style={{ marginLeft: `${(i * 9) % 48}%`, width: `${26 + ((i * 7) % 22)}%` }}><Skeleton width="60%" height={9} line={20} /><Skeleton width="100%" height={14} radius={7} /></div>)}</div></Loading>
          : !all.length ? <EmptyState tall title="Nothing planned yet" text="Work that takes days rather than minutes lines up here." icon={<Icon name="calendar" />} />
          : !shown.length ? <EmptyState bare tall icon={null} title="No work matches" text={`Nothing is ${picked.join(" and ")}.`} action={<Button size="sm" variant="secondary" onClick={clear}>Clear filter</Button>} />
          : <AgentRoadmap lanes={shown} from={from} to={to} today={today} grid={7} onOpen={onOpen} onAction={onAction} />}
      </div>
      <Live>{loading || !picked.length ? "" : `${shown.length} of ${all.length} shown`}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-agents-roadmap-page { display: flex; flex-direction: column; flex: 1; min-height: 0; border-top: .5px solid var(--x-border); }
.ax-agents-roadmap-page > .ax-agent-roadmap { display: flex; flex: 1; min-height: 0; } .ax-agents-roadmap-page .ax-agent-roadmap__card { flex: 1; min-width: 0; border-radius: 0 0 var(--x-rl) var(--x-rl); box-shadow: none; } .ax-agents-roadmap-page .ax-agent-roadmap__scroll { height: 100%; overflow: auto; } .ax-agents-roadmap-page .ax-agent-roadmap__sheet { min-height: 100%; }
.ax-agents-roadmap-page .ax-agent-roadmap__calendar > span, .ax-agents-roadmap-page .ax-agent-roadmap__calendar::before { z-index: 3; transform: translateY(var(--top, 0)); } .ax-agents-roadmap-page .ax-agent-roadmap__calendar > span[data-month] { z-index: auto; transform: none; } .ax-agents-roadmap-page .ax-agent-roadmap__calendar b { z-index: 3; transform: translateY(var(--top, 0)); }
.ax-agents-roadmap-page .ax-agent-roadmap__calendar::before { content: ""; position: absolute; inset: 0 0 auto; z-index: 2; height: 42px; background: var(--x-surface); } .ax-agents-roadmap-page .ax-agent-roadmap__calendar em { z-index: 3; } .ax-agents-roadmap-page .ax-agent-roadmap__calendar em span { transform: translate(-50%, var(--top, 0)); }
.ax-agents-roadmap-page .ax-agent-roadmap__sheet > ul > li { transition: top .36s var(--x-ease), opacity .2s; }
.ax-agents-roadmap-filter { max-width: 150px; } .ax-agents-roadmap-menu { max-height: min(440px, 70vh); overflow-y: auto; } .ax-agents-roadmap-menu > div { width: 100%; box-shadow: none; border: 0; background: none; }
.ax-agents-roadmap-sk { padding: 0 18px; } .ax-agents-roadmap-sk > div { height: 58px; }
@container ax-shell-main (max-width: 480px) { .ax-agents-roadmap-filter { max-width: 84px; } }
`;
