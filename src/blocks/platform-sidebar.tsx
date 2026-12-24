"use client";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { Spinner } from "../components/spinner";
import { Tooltip } from "../components/tooltip";
import { PixelMark, clamp, roveKeys } from "../lib/agent";
import { Icon } from "../lib/core";
import { SidebarPerson, SidebarRow, SidebarSection, SidebarShell, SidebarTool, uniqueItems, useCollapsed, type SidebarCollapse } from "../lib/sidebar";

export type PlatformNavItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Draws the 3×3 mark in place of an icon */
  agent?: boolean;
  /** A quiet number on the right */
  meta?: string | number;
  /** A count in a dark pill */
  badge?: string | number;
};
export type PlatformGradient = "iris" | "apricot" | "lagoon" | "ember" | "ocean";
export type PlatformDeploy = "live" | "deploying" | "failed";
export type PlatformSpace = {
  id: string;
  label: string;
  /** A white glyph on the square – the first letter without one */
  icon?: ReactNode;
  /** Taken in turn when left out */
  gradient?: PlatformGradient;
  /** How the last deploy stands */
  status?: PlatformDeploy;
  /** A version or time */
  meta?: string;
};
const WORDS = {
  collapse: "Fold the sidebar", expand: "Unfold the sidebar", switchWorkspace: "switch workspace", modes: "View", search: "Search", notifications: "Notifications", unread: (n: number) => `${n} unread`, spaces: "Environments", add: "New environment",
  noSpaces: "No environments yet", live: "Live", deploying: "Deploying", failed: "Failed", used: (percent: number) => `${percent}% used`, account: "Account menu",
};
export type PlatformSidebarLabels = typeof WORDS;
export type PlatformSidebarProps = SidebarCollapse & {
  /** With `onSwitch` it is a button with the up-down chevron */
  workspace: { name: string; logo?: ReactNode; onSwitch?: () => void };
  /** Two views on top – the app and its assistant. Shown only with two */
  modes?: { id: string; label: string; agent?: boolean; icon?: ReactNode }[];
  mode?: string;
  onModeChange?: (id: string) => void;
  onSearch?: () => void;
  /** The bell; unread shows a red dot */
  notifications?: { unread?: number; onOpen: () => void };
  /** The main places */
  nav?: PlatformNavItem[];
  /** Environments as gradient squares */
  spaces?: { label?: string; items: PlatformSpace[]; onAdd?: () => void };
  /** The month's compute as a ring; `value` 0–1, pink from 90% */
  usage?: { label: string; value: number; detail?: string; onClick?: () => void };
  /** Quiet rows above the person */
  links?: { id: string; label: string; icon?: ReactNode; onClick?: () => void }[];
  user?: { name: string; detail?: string; avatar?: string; onMenu?: () => void };
  /** The place you're in */
  current?: string;
  onSelect?: (id: string) => void;
  /** Words for buttons, the status and screen readers */
  labels?: Partial<PlatformSidebarLabels>;
  className?: string;
};
const GRADIENTS: PlatformGradient[] = ["iris", "apricot", "lagoon", "ember", "ocean"];

export function PlatformSidebar({ workspace, modes, mode, onModeChange, onSearch, notifications, nav = [], spaces, usage, links = [], user, current, onSelect, labels, className, ...fold }: PlatformSidebarProps) {
  const words = { ...WORDS, ...labels };
  const seen = new Set<string>();
  const places = uniqueItems(nav, seen), envs = uniqueItems(spaces?.items, seen), quiet = uniqueItems(links, seen);
  const views = uniqueItems(modes);
  const unread = notifications?.unread && notifications.unread > 0 ? notifications.unread : 0;
  return (
    <SidebarShell slug="platform-sidebar" css={css} name={workspace.name} logo={workspace.logo} onSwitch={workspace.onSwitch} words={words} className={className} {...fold}
      tools={(onSearch || notifications) && <>
        {onSearch && <SidebarTool label={words.search} onClick={onSearch}><Icon name="search" /></SidebarTool>}
        {notifications && <SidebarTool label={unread ? `${words.notifications}, ${words.unread(unread)}` : words.notifications} dot={unread > 0} onClick={notifications.onOpen}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0112 0v5l1.500 2h-15zM10 21h4" /></svg>
        </SidebarTool>}
      </>}
      top={views.length === 2 && <Modes views={views} mode={mode} onChange={onModeChange} label={words.modes} />}
      foot={(usage || quiet.length > 0 || user) && <>
        {quiet.length > 0 && <div>{quiet.map((link) => <SidebarRow key={link.id} className="ax-platform-sidebar__link" label={link.label} lead={link.icon} current={current === link.id} onClick={() => { link.onClick?.(); onSelect?.(link.id); }} />)}</div>}
        {usage && <Ring usage={usage} words={words} />}
        {user && <SidebarPerson user={user} action={user.onMenu && { label: words.account, onClick: user.onMenu, icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.500" /><circle cx="12" cy="12" r="1.500" /><circle cx="18" cy="12" r="1.500" /></svg> }} />}
      </>}>
      {places.map((item) => <SidebarRow key={item.id} label={item.label} lead={item.agent ? <PixelMark id={item.id} size={15} /> : item.icon} meta={item.meta} badge={item.badge} current={current === item.id} onClick={() => onSelect?.(item.id)} />)}
      {spaces && (
        <SidebarSection label={spaces.label ?? words.spaces} action={spaces.onAdd && { label: words.add, icon: <Icon name="plus" size={15} />, onClick: spaces.onAdd }}>
          {envs.map((space, i) => {
            const status = space.status && ["live", "deploying", "failed"].includes(space.status) ? space.status : undefined;
            const gradient = space.gradient && GRADIENTS.includes(space.gradient) ? space.gradient : GRADIENTS[i % GRADIENTS.length];
            return (
              <SidebarRow key={space.id} label={space.label} meta={space.meta ?? (status && words[status])} say={status && space.meta ? words[status] : undefined} current={current === space.id} onClick={() => onSelect?.(space.id)}
                lead={<span className="ax-platform-sidebar__square" data-gradient={gradient}>{space.icon ?? space.label.trim().charAt(0).toUpperCase()}{status && <i data-status={status} />}</span>}
                end={status && (
                  <span className="ax-platform-sidebar__status" data-status={status} aria-hidden="true" title={words[status]}>
                    {status === "deploying" ? <Spinner size={12} /> : status === "failed" ? <Icon name="alert" size={13} /> : <i />}
                  </span>
                )} />
            );
          })}
          {!envs.length && <p className="ax-platform-sidebar__empty ax-sidebar__wide">{words.noSpaces}</p>}
        </SidebarSection>
      )}
    </SidebarShell>
  );
}

function Modes({ views, mode, onChange, label }: { views: NonNullable<PlatformSidebarProps["modes"]>; mode?: string; onChange?: (id: string) => void; label: string }) {
  const collapsed = useCollapsed();
  const root = useRef<HTMLDivElement>(null);
  const at = Math.max(0, views.findIndex((v) => v.id === mode));
  return (
    <div className="ax-platform-sidebar__modes" role="tablist" aria-label={label} aria-orientation={collapsed ? "vertical" : "horizontal"} ref={root} style={{ "--at": at } as CSSProperties} onKeyDown={roveKeys(root, "both", (i) => onChange?.(views[i].id))}>
      <i aria-hidden="true" />
      {views.map((view, i) => (
        <Tooltip key={view.id} content={view.label} side="right" disabled={!collapsed}>
          <button type="button" role="tab" data-rove="" aria-selected={i === at} aria-label={view.label} tabIndex={i === at ? 0 : -1} onClick={() => onChange?.(view.id)}>
            {view.agent ? <PixelMark id={view.id} size={14} color={i === at ? undefined : "gray"} /> : view.icon ?? <Icon name="home" size={15} />}
            {!collapsed && <span className="ax-cut">{view.label}</span>}
          </button>
        </Tooltip>
      ))}
    </div>
  );
}

function Ring({ usage, words }: { usage: NonNullable<PlatformSidebarProps["usage"]>; words: PlatformSidebarLabels }) {
  const collapsed = useCollapsed();
  const value = Number.isFinite(usage.value) ? clamp(usage.value, 0, 1) : 0, percent = Math.round(value * 100);
  const inner = <>
    <span className="ax-sidebar__lead">
      <svg className="ax-platform-sidebar__ring" viewBox="0 0 24 24" data-high={value >= 0.9 || undefined} aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="9" pathLength={100} strokeDasharray={`${value * 100} 100`} opacity={value ? 1 : 0} /></svg>
    </span>
    <span className="ax-sidebar__label ax-cut">{usage.label}{usage.detail && <span className="ax-sidebar__detail"> {usage.detail}</span>}</span>
    <span className="ax-sidebar__meta ax-num">{percent}%</span>
  </>;
  const say = `${usage.label}${usage.detail ? ` ${usage.detail}` : ""}, ${words.used(percent)}`;
  return (
    <div className="ax-sidebar__row ax-sidebar__card ax-platform-sidebar__usage">
      <Tooltip content={say} side="right" disabled={!collapsed}>
        {usage.onClick ? <button type="button" className="ax-sidebar__main" aria-label={say} onClick={usage.onClick}>{inner}</button> : <div className="ax-sidebar__main" role="img" aria-label={say}>{inner}</div>}
      </Tooltip>
    </div>
  );
}

const css = /* css */ `
.ax-platform-sidebar { --w: var(--ui-pfsb-w, 272px); }
.ax-platform-sidebar__modes { position: relative; display: grid; grid-template-columns: 1fr 1fr; flex: none; margin: 0 12px 10px; padding: 2px; border-radius: 8px; background: color-mix(in srgb, var(--x-ink) 7%, transparent); }
.ax-platform-sidebar__modes > i { position: absolute; top: 2px; inset-inline-start: 2px; width: calc(50% - 2px); height: 28px; border-radius: 6px; background: var(--x-surface); box-shadow: var(--x-shadow); transform: translateX(calc(var(--at) * 100%)); transition: transform .28s var(--x-ease); }
.ax-platform-sidebar__modes:dir(rtl) > i { transform: translateX(calc(var(--at) * -100%)); }
.ax-platform-sidebar__modes button { position: relative; display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; height: 28px; padding: 0 8px; border-radius: 6px; font-weight: 500; color: var(--x-muted); transition: color .2s; }
.ax-platform-sidebar__modes [aria-selected="true"] { color: var(--x-ink); }
.ax-platform-sidebar[data-collapsed] .ax-platform-sidebar__modes { grid-template-columns: 28px; width: 32px; }
.ax-platform-sidebar[data-collapsed] .ax-platform-sidebar__modes > i { width: 28px; transform: translateY(calc(var(--at) * 100%)); }
.ax-platform-sidebar__square { position: relative; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; color: #fff; font-size: 11px; font-weight: 600; box-shadow: inset 0 0 0 .5px rgba(0,0,0,.14); }
.ax-platform-sidebar__square > svg { width: 13px; height: 13px; }
.ax-platform-sidebar__square[data-gradient="iris"] { background: var(--ui-pfsb-iris, linear-gradient(140deg, #8d6bff, #4a3bd8)); }
.ax-platform-sidebar__square[data-gradient="apricot"] { background: var(--ui-pfsb-apricot, linear-gradient(140deg, #f08a4b, #c4482f)); }
.ax-platform-sidebar__square[data-gradient="lagoon"] { background: var(--ui-pfsb-lagoon, linear-gradient(140deg, #22a99a, #0e6a86)); }
.ax-platform-sidebar__square[data-gradient="ember"] { background: var(--ui-pfsb-ember, linear-gradient(140deg, #e8557a, #97276b)); }
.ax-platform-sidebar__square[data-gradient="ocean"] { background: var(--ui-pfsb-ocean, linear-gradient(140deg, #3f8df5, #2347b8)); }
.ax-platform-sidebar__square > i { display: none; position: absolute; right: -3px; bottom: -3px; width: 8px; height: 8px; border-radius: 50%; background: var(--x-green); box-shadow: 0 0 0 2px var(--x-subtle); }
.ax-platform-sidebar__square > [data-status="deploying"] { background: var(--x-blue); }
.ax-platform-sidebar__square > [data-status="failed"] { background: var(--x-red); }
.ax-platform-sidebar[data-collapsed] .ax-platform-sidebar__square > i { display: block; }
.ax-platform-sidebar__status { display: grid; place-items: center; width: 14px; height: 14px; flex: none; margin-inline-end: 6px; color: var(--x-muted); }
.ax-platform-sidebar__status[data-status="failed"] { color: var(--x-red); }
.ax-platform-sidebar__status > i { position: relative; width: 6px; height: 6px; border-radius: 50%; background: var(--x-green); }
.ax-platform-sidebar__status > i::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: inherit; animation: ax-pulse 2.4s ease-out infinite; }
.ax-platform-sidebar[data-collapsed] .ax-platform-sidebar__status { display: none; }
.ax-platform-sidebar__link .ax-sidebar__label { font-weight: 400; color: var(--x-muted); }
.ax-platform-sidebar__usage { height: 40px; }
.ax-platform-sidebar:not([data-collapsed]) .ax-platform-sidebar__usage { padding-inline-start: 3px; }
.ax-platform-sidebar[data-collapsed] .ax-platform-sidebar__usage { height: 32px; }
.ax-platform-sidebar .ax-platform-sidebar__ring { width: 20px; height: 20px; fill: none; stroke: color-mix(in srgb, var(--x-ink) 10%, transparent); stroke-width: 3.5; transform: rotate(-90deg); }
.ax-platform-sidebar__ring:dir(rtl) { transform: rotate(-90deg) scaleY(-1); }
.ax-platform-sidebar__ring circle + circle { stroke: var(--x-blue); stroke-linecap: round; transition: stroke-dasharray .4s var(--x-ease); animation: ax-platform-sidebar-ring .5s var(--x-ease); }
.ax-platform-sidebar__ring[data-high] circle + circle { stroke: var(--aui-pink, #e0559b); }
.ax-platform-sidebar__empty { padding: 4px 8px; font-size: 12px; color: var(--x-muted); }
@keyframes ax-platform-sidebar-ring { from { stroke-dasharray: 0 100; } }
@media (prefers-reduced-motion: reduce) { .ax-platform-sidebar__status > i::after { animation: none !important; } }
`;
