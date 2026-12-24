"use client";
import { useId, useState, type ReactNode } from "react";
import { Switch } from "../components/switch";
import { Tooltip } from "../components/tooltip";
import { PixelMark } from "../lib/agent";
import { AxButton, Fold, Icon, Mark } from "../lib/core";
import { SidebarPerson, SidebarRow, SidebarSection, SidebarShell, SidebarTool, count as countOf, uniqueItems, useCollapsed, useUnfold, type SidebarCollapse } from "../lib/sidebar";

export type ResearchSidebarItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** An agent works here: its pixel mark in place of an icon */
  agent?: boolean;
  /** A quiet number or time on the right */
  meta?: string | number;
  badge?: string | number;
  shortcut?: string;
  /** A small button beside the row */
  action?: { label: string; onClick: () => void; icon?: ReactNode };
};
const WORDS = {
  collapse: "Fold the sidebar", expand: "Unfold the sidebar", search: "Search", history: "Recent", showAll: "Show all research", more: "Notebook options", model: "Model", deepResearch: "Deep research",
  noHistory: "No research yet", noPages: "No pages yet", sources: (n: number) => `${n.toLocaleString("en-US")} source${n === 1 ? "" : "s"}`,
};
export type ResearchSidebarLabels = typeof WORDS;
export type ResearchSidebarProps = SidebarCollapse & {
  /** The app's name and its mark */
  brand: { name: string; logo?: ReactNode };
  /** The dark button, drawn with the agent's pixel mark; `busy` makes it twinkle */
  primary?: { label: string; shortcut?: string; busy?: boolean; onClick?: () => void };
  /** Shows a search button beside the dark button */
  onSearch?: () => void;
  /** The main places */
  nav?: ResearchSidebarItem[];
  /** The open notebook: a folder row that opens and closes its pages in a tree */
  notebook?: { label?: string; title: string; icon?: ReactNode; items: ResearchSidebarItem[]; defaultOpen?: boolean; onMore?: () => void };
  /** Recent research; `onShowAll` adds the clock button */
  history?: { label?: string; items: ResearchSidebarItem[]; onShowAll?: () => void };
  /** The model at the foot */
  model?: { name: string; logo?: ReactNode; onClick?: () => void };
  deepResearch?: boolean;
  /** Shows the Deep research switch */
  onDeepResearchChange?: (on: boolean) => void;
  /** The connected sources: up to four tiles and the count */
  sources?: { count: number; apps?: ReactNode[]; onClick?: () => void };
  user?: { name: string; detail?: string; avatar?: string; onClick?: () => void };
  /** The place you're in */
  current?: string;
  onSelect?: (id: string) => void;
  /** Words for screen readers and the switch */
  labels?: Partial<ResearchSidebarLabels>;
  className?: string;
};

export function ResearchSidebar({ brand, primary, onSearch, nav = [], notebook, history, model, deepResearch = false, onDeepResearchChange, sources, user, current, onSelect, labels, className, ...fold }: ResearchSidebarProps) {
  const words = { ...WORDS, ...labels };
  const seen = new Set<string>();
  const places = uniqueItems(nav, seen), pages = uniqueItems(notebook?.items, seen), recent = uniqueItems(history?.items, seen);
  const row = (item: ResearchSidebarItem) => (
    <SidebarRow key={item.id} label={item.label} lead={item.agent ? <PixelMark id={item.id} size={15} /> : item.icon} meta={item.meta} badge={item.badge} shortcut={item.shortcut} current={current === item.id} onClick={() => onSelect?.(item.id)}
      action={item.action && <SidebarTool label={item.action.label} onClick={item.action.onClick}>{item.action.icon ?? <Icon name="plus" size={15} />}</SidebarTool>} />
  );
  return (
    <SidebarShell slug="research-sidebar" css={css} name={brand.name} logo={brand.logo} words={words} className={className} {...fold}
      top={(primary || onSearch) && <Top primary={primary} onSearch={onSearch} search={words.search} />}
      foot={(sources || model || onDeepResearchChange || user) && <>
        {(sources || model || onDeepResearchChange) && <Foot {...{ sources, model, deepResearch, onDeepResearchChange, words }} />}
        {user && <SidebarPerson user={user} onClick={user.onClick} />}
      </>}>
      {places.map(row)}
      {notebook && <Notebook notebook={notebook} words={words}>{pages.length ? pages.map(row) : <p className="ax-research-sidebar__empty">{words.noPages}</p>}</Notebook>}
      {history && (
        <SidebarSection className="ax-sidebar__wide" label={history.label ?? words.history} action={history.onShowAll && { label: words.showAll, onClick: history.onShowAll, icon: <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.500" /><path d="M12 7.500V12l3 2" /></svg> }}>
          {recent.map(row)}
          {!recent.length && <p className="ax-research-sidebar__empty">{words.noHistory}</p>}
        </SidebarSection>
      )}
    </SidebarShell>
  );
}

function Top({ primary, onSearch, search }: { primary: ResearchSidebarProps["primary"]; onSearch?: () => void; search: string }) {
  const collapsed = useCollapsed();
  return (
    <div className="ax-research-sidebar__top">
      {primary && (
        <Tooltip content={primary.label} shortcut={primary.shortcut} side="right" disabled={!collapsed}>
          <AxButton tone="primary" aria-label={collapsed ? primary.label : undefined} aria-busy={primary.busy || undefined} onClick={primary.onClick}>
            <PixelMark id={primary.label} color="currentColor" size={15} active={primary.busy} />
            {!collapsed && <><span className="ax-cut">{primary.label}</span>{primary.shortcut && <kbd>{primary.shortcut}</kbd>}</>}
          </AxButton>
        </Tooltip>
      )}
      {onSearch && <SidebarTool label={search} onClick={onSearch}><Icon name="search" /></SidebarTool>}
    </div>
  );
}

function Notebook({ notebook, words, children }: { notebook: NonNullable<ResearchSidebarProps["notebook"]>; words: ResearchSidebarLabels; children: ReactNode }) {
  const collapsed = useCollapsed();
  const [open, setOpen] = useState(notebook.defaultOpen ?? true);
  const unfold = useUnfold();
  const list = useId();
  return (
    <section className="ax-sidebar__section" aria-label={notebook.label ?? notebook.title}>
      {notebook.label && <div className="ax-sidebar__heading ax-sidebar__wide"><span className="ax-cut">{notebook.label}</span></div>}
      <SidebarRow label={notebook.title} lead={notebook.icon ?? <Icon name="folder" />} expanded={open && !collapsed} controls={list} onClick={() => { if (collapsed) unfold(); setOpen(collapsed || !open); }}
        end={<Icon className="ax-research-sidebar__chevron" name="right" size={14} data-open={open || undefined} />}
        action={notebook.onMore && <SidebarTool label={words.more} onClick={notebook.onMore}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.500" /><circle cx="12" cy="12" r="1.500" /><circle cx="18" cy="12" r="1.500" /></svg></SidebarTool>} />
      <Fold open={open && !collapsed} id={list}><div className="ax-research-sidebar__tree">{children}</div></Fold>
    </section>
  );
}

function Foot({ sources, model, deepResearch, onDeepResearchChange, words }: Pick<ResearchSidebarProps, "sources" | "model" | "deepResearch" | "onDeepResearchChange"> & { words: ResearchSidebarLabels }) {
  const collapsed = useCollapsed();
  const n = countOf(sources?.count);
  const tiles = (sources?.apps ?? []).slice(0, 4);
  const inner = <><span className="ax-research-sidebar__apps" aria-hidden="true">{tiles.length ? tiles.map((app, i) => <span key={i} className="ax-sidebar__tile">{app}</span>) : <Icon name="globe" />}</span><span className="ax-cut ax-num">{words.sources(n)}</span>{sources?.onClick && <Icon className="ax-research-sidebar__go" name="right" size={14} />}</>;
  const logo = <span className="ax-sidebar__lead">{model && <Mark name={model.name} size={20}>{model.logo}</Mark>}</span>;
  return (
    <div className="ax-research-sidebar__foot">
      {sources && !collapsed && (sources.onClick ? <button type="button" className="ax-research-sidebar__sources" onClick={sources.onClick}>{inner}</button> : <div className="ax-research-sidebar__sources">{inner}</div>)}
      {(model || (onDeepResearchChange && !collapsed)) && (
        <div className="ax-research-sidebar__model">
          {model && (
            <Tooltip content={model.name} side="right" disabled={!collapsed}>
              {model.onClick ? <button type="button" className="ax-research-sidebar__pick" aria-label={`${words.model}: ${model.name}`} onClick={model.onClick}>{logo}{!collapsed && <><span className="ax-cut" title={model.name}>{model.name}</span><Icon name="chevron" size={13} /></>}</button>
                : <div className="ax-research-sidebar__pick">{logo}{!collapsed && <span className="ax-cut" title={model.name}>{model.name}</span>}</div>}
            </Tooltip>
          )}
          {onDeepResearchChange && !collapsed && <span className="ax-research-sidebar__deep"><Switch size="sm" placement="end" label={words.deepResearch} checked={deepResearch} onChange={(e) => onDeepResearchChange(e.target.checked)} /></span>}
        </div>
      )}
    </div>
  );
}

const css = /* css */ `
.ax-research-sidebar { --w: var(--ui-rsbc-w, 272px); }
.ax-research-sidebar__top { display: flex; gap: 6px; padding: 0 12px 10px; }
.ax-research-sidebar__top .ax-btn { height: 32px; }
.ax-research-sidebar__top .ax-btn[data-tone="primary"] { flex: 1; min-width: 0; justify-content: flex-start; padding: 0 9px; }
.ax-research-sidebar__top .ax-btn .ax-cut { flex: 1; text-align: start; }
.ax-research-sidebar__top kbd { font: inherit; font-size: 12px; font-weight: 400; opacity: .65; }
.ax-research-sidebar__top .ax-btn[data-square] { flex: none; width: 32px; }
.ax-research-sidebar__top .ax-btn[data-square]:not(:hover) { background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-research-sidebar[data-collapsed] .ax-research-sidebar__top { flex-direction: column; }
.ax-research-sidebar[data-collapsed] .ax-research-sidebar__top .ax-btn { flex: none; width: 32px; justify-content: center; padding: 0; }
.ax-research-sidebar__chevron { flex: none; margin-inline-end: 8px; color: var(--x-faint); transition: transform .28s var(--x-ease); }
.ax-research-sidebar__chevron:dir(rtl) { transform: scaleX(-1); }
.ax-research-sidebar__chevron[data-open] { transform: rotate(90deg); }
.ax-research-sidebar[data-collapsed] .ax-research-sidebar__chevron { opacity: 0; }
.ax-research-sidebar__tree { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; padding-inline-start: 22px; }
.ax-research-sidebar__tree > .ax-sidebar__row { position: relative; }
.ax-research-sidebar__tree > .ax-sidebar__row::before { content: ""; position: absolute; inset-inline-start: -7px; top: -1px; width: 6px; height: 17px; border: solid var(--x-border2); border-width: 0 0 1px; border-inline-start-width: 1px; border-end-start-radius: 6px; pointer-events: none; }
.ax-research-sidebar__tree > .ax-sidebar__row:not(:last-child)::after { content: ""; position: absolute; inset-inline-start: -7px; top: 8px; bottom: 0; border-inline-start: 1px solid var(--x-border2); pointer-events: none; }
.ax-research-sidebar__empty { padding: 4px 8px; font-size: 12px; color: var(--x-muted); }
.ax-research-sidebar__foot { border-radius: 9px; background: var(--x-surface); box-shadow: var(--x-shadow); overflow: hidden; }
.ax-research-sidebar__sources { display: flex; align-items: center; gap: 8px; width: 100%; height: 36px; padding: 0 9px; border-bottom: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
.ax-research-sidebar__apps { display: flex; gap: 3px; flex: none; }
.ax-research-sidebar__go { margin-inline-start: auto; }
.ax-research-sidebar__go:dir(rtl) { transform: scaleX(-1); }
.ax-research-sidebar__model { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 38px; padding-inline-end: 9px; }
.ax-research-sidebar__pick { display: flex; align-items: center; gap: 4px; min-width: 0; height: 100%; border-radius: var(--x-r); font-weight: 500; }
.ax-research-sidebar__pick > svg { flex: none; color: var(--x-faint); }
.ax-research-sidebar :is(button.ax-research-sidebar__sources, button.ax-research-sidebar__pick):hover { color: var(--x-ink); background: color-mix(in srgb, var(--x-ink) 4%, transparent); }
.ax-research-sidebar :is(.ax-research-sidebar__sources, .ax-research-sidebar__pick):focus-visible { outline-offset: -2px; }
.ax-research-sidebar__deep { flex: none; }
.ax-research-sidebar__deep label, .ax-research-sidebar__deep label * { font-size: 12px; }
.ax-research-sidebar[data-collapsed] .ax-research-sidebar__model { height: 32px; padding: 0; }
`;
