"use client";
import type { ReactNode } from "react";
import { Tooltip } from "../components/tooltip";
import { PixelMark, formatCompact } from "../lib/agent";
import { AxButton, Icon } from "../lib/core";
import { SidebarPerson, SidebarRow, SidebarSection, SidebarShell, SidebarTool, count, settingsIcon, uniqueItems, useCollapsed, type SidebarCollapse } from "../lib/sidebar";

export type AutomationNavItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Quiet text on the right */
  meta?: string | number;
  /** A blue round count */
  badge?: string | number;
  /** Something runs now: a pulsing dot */
  live?: boolean;
};
export type AutomationRunState = "ok" | "failed" | "skipped" | "running";
export type AutomationFlow = {
  id: string;
  label: string;
  /** Brand logos, the trigger first – two are shown */
  apps?: ReactNode[];
  /** An AI agent runs it: its pixel mark, twinkling while `busy` */
  agent?: { id: string; busy?: boolean };
  /** The last runs, oldest first, up to 8 */
  runs?: AutomationRunState[];
  paused?: boolean;
};
const WORDS = {
  collapse: "Fold the sidebar", expand: "Unfold the sidebar", switchWorkspace: "switch workspace", search: "Search", settings: "Settings", flows: "Workflows", add: "Add workflow", noFlows: "No workflows yet",
  live: "running now", paused: "Paused", lastRuns: "Last runs", ok: "succeeded", failed: "failed", skipped: "skipped", running: "running", used: (used: string, limit: string) => `${used} of ${limit}`,
};
export type AutomationSidebarLabels = typeof WORDS;
export type AutomationSidebarProps = SidebarCollapse & {
  /** With its plan; with `onSwitch` it opens a switcher */
  workspace: { name: string; logo?: ReactNode; plan?: string; onSwitch?: () => void };
  /** The main button – the one dark thing in the menu */
  create?: { label: string; onClick: () => void };
  /** Shows a search button next to it */
  onSearch?: () => void;
  /** The places */
  nav?: AutomationNavItem[];
  /** Workflows with the apps they connect and their last runs */
  flows?: { label?: string; items: AutomationFlow[]; onAdd?: () => void };
  /** Task runs this month as a bar – pink from 90% */
  usage?: { label: string; used: number; limit: number; detail?: string; action?: { label: string; onClick: () => void } };
  user?: { name: string; detail?: string; avatar?: string; onSettings?: () => void };
  /** The place you're in */
  current?: string;
  onSelect?: (id: string) => void;
  /** Words for buttons, run states and screen readers */
  labels?: Partial<AutomationSidebarLabels>;
  className?: string;
};
const STATES: AutomationRunState[] = ["ok", "failed", "skipped", "running"];

export function AutomationSidebar({ workspace, create, onSearch, nav = [], flows, usage, user, current, onSelect, labels, className, ...fold }: AutomationSidebarProps) {
  const words = { ...WORDS, ...labels };
  const seen = new Set<string>();
  const places = uniqueItems(nav, seen), items = uniqueItems(flows?.items, seen);
  return (
    <SidebarShell slug="automation-sidebar" css={css} name={workspace.name} logo={workspace.logo} note={workspace.plan} onSwitch={workspace.onSwitch} words={words} className={className} {...fold}
      top={(create || onSearch) && <Top create={create} onSearch={onSearch} search={words.search} />}
      foot={(usage || user) && <>
        {usage && <Usage usage={usage} words={words} />}
        {user && <SidebarPerson user={user} action={user.onSettings && { label: words.settings, icon: settingsIcon, onClick: user.onSettings }} />}
      </>}>
      {places.map((item) => (
        <SidebarRow key={item.id} label={item.label} lead={item.icon} meta={item.meta} badge={item.badge} badgeTone="blue" dot={item.live ? { label: words.live, pulse: true } : undefined} current={current === item.id} onClick={() => onSelect?.(item.id)} />
      ))}
      {flows && (
        <SidebarSection label={flows.label ?? words.flows} action={flows.onAdd && { label: words.add, icon: <Icon name="plus" size={15} />, onClick: flows.onAdd }}>
          {items.map((flow) => {
            const runs = (flow.runs ?? []).filter((r) => STATES.includes(r)).slice(-8);
            const said = STATES.map((s) => [runs.filter((r) => r === s).length, words[s]] as const).filter(([n]) => n).map(([n, word]) => `${n} ${word}`).join(", ");
            return (
              <SidebarRow key={flow.id} label={flow.label} className={flow.paused ? "ax-automation-sidebar__paused" : undefined} current={current === flow.id} onClick={() => onSelect?.(flow.id)}
                lead={<Apps flow={flow} />}
                say={[flow.paused && words.paused, said && `${words.lastRuns}: ${said}`].filter(Boolean).join(". ") || undefined}
                end={flow.paused ? <span className="ax-sidebar__meta" aria-hidden="true">{words.paused}</span> : runs.length > 0 && (
                  <span className="ax-automation-sidebar__runs" aria-hidden="true" title={said}>{runs.map((r, i) => <i key={i} data-run={r} />)}</span>
                )} />
            );
          })}
          {!items.length && <p className="ax-automation-sidebar__empty ax-sidebar__wide">{words.noFlows}</p>}
        </SidebarSection>
      )}
    </SidebarShell>
  );
}

function Top({ create, onSearch, search }: { create?: { label: string; onClick: () => void }; onSearch?: () => void; search: string }) {
  const collapsed = useCollapsed();
  return (
    <div className="ax-automation-sidebar__top">
      {create && <Tooltip content={create.label} side="right" disabled={!collapsed}><AxButton tone="primary" aria-label={collapsed ? create.label : undefined} onClick={create.onClick}><Icon name="plus" size={15} />{!collapsed && <span className="ax-cut">{create.label}</span>}</AxButton></Tooltip>}
      {onSearch && <SidebarTool label={search} onClick={onSearch}><Icon name="search" /></SidebarTool>}
    </div>
  );
}

function Apps({ flow }: { flow: AutomationFlow }) {
  if (flow.agent) return <PixelMark id={flow.agent.id} size={16} active={flow.agent.busy && !flow.paused} />;
  const apps = (flow.apps ?? []).slice(0, 2);
  if (!apps.length) return <Icon name="bolt" />;
  return <span className="ax-automation-sidebar__apps" data-two={apps.length > 1 || undefined}>{apps.map((app, i) => <span key={i} className="ax-sidebar__tile">{app}</span>)}</span>;
}

function Usage({ usage, words }: { usage: NonNullable<AutomationSidebarProps["usage"]>; words: AutomationSidebarLabels }) {
  const used = count(usage.used), limit = count(usage.limit);
  const share = limit ? Math.min(1, used / limit) : 0;
  const full = (n: number) => n.toLocaleString("en-US"), short = (n: number) => (n >= 100_000 ? formatCompact(n) : full(n));
  return (
    <section className="ax-automation-sidebar__usage ax-sidebar__wide" aria-label={usage.label}>
      <div className="ax-automation-sidebar__line"><b className="ax-cut">{usage.label}</b><span className="ax-num ax-muted" title={words.used(full(used), full(limit))}>{words.used(short(used), short(limit))}</span></div>
      <div className="ax-automation-sidebar__bar" role="progressbar" aria-label={usage.label} aria-valuemin={0} aria-valuemax={limit || 1} aria-valuenow={Math.min(used, limit || 0)} aria-valuetext={words.used(full(used), full(limit))} data-high={share >= 0.9 || undefined}><i style={{ width: `${share * 100}%` }} /></div>
      {(usage.detail || usage.action) && <div className="ax-automation-sidebar__line"><span className="ax-cut ax-muted">{usage.detail}</span>{usage.action && <button type="button" onClick={usage.action.onClick}>{usage.action.label}</button>}</div>}
    </section>
  );
}

const css = /* css */ `
.ax-automation-sidebar { --w: var(--ui-amsb-w, 272px); }
.ax-automation-sidebar__top { display: flex; gap: 6px; padding: 0 12px 10px; }
.ax-automation-sidebar__top .ax-btn { height: 32px; }
.ax-automation-sidebar__top .ax-btn[data-tone] { flex: 1; min-width: 0; }
.ax-automation-sidebar__top .ax-btn[data-square] { flex: none; width: 32px; }
.ax-automation-sidebar__top .ax-btn[data-square]:not(:hover) { background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-automation-sidebar[data-collapsed] .ax-automation-sidebar__top { flex-direction: column; }
.ax-automation-sidebar[data-collapsed] .ax-automation-sidebar__top .ax-btn { flex: none; width: 32px; padding: 0; }
.ax-automation-sidebar__apps { position: relative; display: block; width: 24px; height: 24px; }
.ax-automation-sidebar__apps .ax-sidebar__tile { position: absolute; top: 2px; inset-inline-start: 2px; transition: transform .32s var(--x-ease); }
.ax-automation-sidebar__apps[data-two] .ax-sidebar__tile { width: 17px; height: 17px; }
.ax-automation-sidebar__apps[data-two] .ax-sidebar__tile > :is(svg, img) { width: 11px; height: 11px; }
.ax-automation-sidebar__apps[data-two] .ax-sidebar__tile:first-child { z-index: 1; top: 0; inset-inline-start: 0; box-shadow: 0 0 0 1px var(--x-border), 0 0 0 2px var(--x-subtle); }
.ax-automation-sidebar__apps[data-two] .ax-sidebar__tile:last-child { top: 7px; inset-inline-start: 7px; }
.ax-automation-sidebar[data-collapsed] .ax-automation-sidebar__apps[data-two] .ax-sidebar__tile:first-child { transform: translate(3px, 3px); }
.ax-automation-sidebar[data-collapsed] .ax-automation-sidebar__apps[data-two] .ax-sidebar__tile:last-child { transform: translate(-4px, -4px); }
.ax-automation-sidebar__paused :is(.ax-sidebar__label, .ax-sidebar__lead) { opacity: .55; }
.ax-automation-sidebar__runs { display: flex; align-items: center; gap: 2px; flex: none; padding-inline-end: 9px; }
.ax-automation-sidebar__runs i { width: 3px; height: 12px; border-radius: 2px; background: color-mix(in srgb, var(--x-green) 75%, transparent); }
.ax-automation-sidebar__runs [data-run="failed"] { background: var(--aui-pink, #e0559b); height: 16px; }
.ax-automation-sidebar__runs [data-run="skipped"] { background: var(--x-border2); height: 6px; }
.ax-automation-sidebar__runs [data-run="running"] { background: var(--x-blue); animation: ax-automation-sidebar-breathe 1.1s ease-in-out infinite alternate; }
.ax-automation-sidebar[data-collapsed] .ax-automation-sidebar__runs { opacity: 0; }
.ax-automation-sidebar__empty { padding: 4px 8px; font-size: 12px; color: var(--x-muted); }
.ax-automation-sidebar__usage { display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; padding: 10px; border-radius: 9px; background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 12px; line-height: 16px; }
.ax-automation-sidebar__line { display: flex; justify-content: space-between; gap: 8px; }
.ax-automation-sidebar__line b { font-weight: 500; }
.ax-automation-sidebar__line button { flex: none; font-weight: 500; border-radius: 3px; }
.ax-automation-sidebar__line button:hover { text-decoration: underline; text-underline-offset: 3px; }
.ax-automation-sidebar__bar { height: 5px; border-radius: 3px; background: color-mix(in srgb, var(--x-ink) 8%, transparent); overflow: hidden; }
.ax-automation-sidebar__bar i { display: block; height: 100%; border-radius: 3px; background: var(--x-blue); transition: width .4s var(--x-ease); }
.ax-automation-sidebar__bar[data-high] i { background: var(--aui-pink, #e0559b); }
@keyframes ax-automation-sidebar-breathe { from { opacity: .3; } }
@media (prefers-reduced-motion: reduce) { .ax-automation-sidebar__runs i { animation: none !important; } }
`;
