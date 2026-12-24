"use client";
import { useId, useState, type ReactNode } from "react";
import { Avatar } from "../components/avatar";
import { PixelMark } from "../lib/agent";
import { AxButton, Fold, Icon } from "../lib/core";
import { SidebarPerson, SidebarRow, SidebarShell, SidebarTool, count, settingsIcon, uniqueItems, useCollapsed, type SidebarCollapse } from "../lib/sidebar";

export type SupportItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** A brand logo on white, or on a solid `color` */
  tile?: { icon: ReactNode; color?: string };
  person?: { avatar?: string; presence?: "online" | "away" | "offline" };
  /** The agent's pixel mark; `busy` makes it twinkle */
  agent?: { id: string; busy?: boolean };
  /** A blue round count */
  badge?: string | number;
  /** A quiet number */
  meta?: string | number;
  /** Unread */
  dot?: boolean;
  /** Related views that hang under it as a tree, one level */
  children?: SupportItem[];
  /** Whether the children start open */
  defaultOpen?: boolean;
};
export type SupportGroup = { id: string; label: string; items: SupportItem[]; defaultOpen?: boolean };
const WORDS = {
  collapse: "Fold the sidebar", expand: "Unfold the sidebar", search: "Search", settings: "Settings", unread: "unread", online: "online", away: "away", offline: "offline", working: "working",
  show: (name: string) => `Show ${name}`, hide: (name: string) => `Hide ${name}`, onTime: "on time", atRisk: "at risk", breached: "breached", noReplies: "No replies yet", empty: "Nothing here yet",
};
export type SupportSidebarLabels = typeof WORDS;
export type SupportSidebarProps = SidebarCollapse & {
  workspace: { name: string; logo?: ReactNode };
  /** Shows a search button in the head */
  onSearch?: () => void;
  /** The queues on top */
  nav?: SupportItem[];
  /** Folding groups below */
  groups?: SupportGroup[];
  /** How replies keep to their SLA */
  sla?: { label: string; value?: string; onTime: number; atRisk?: number; breached?: number; onClick?: () => void };
  user?: { name: string; detail?: string; avatar?: string; onSettings?: () => void };
  /** The place you're in */
  current?: string;
  onSelect?: (id: string) => void;
  /** Words for buttons, presence, the SLA and screen readers */
  labels?: Partial<SupportSidebarLabels>;
  className?: string;
};
type Shared = { words: SupportSidebarLabels; current?: string; onSelect?: (id: string) => void };

export function SupportSidebar({ workspace, onSearch, nav = [], groups = [], sla, user, current, onSelect, labels, className, ...fold }: SupportSidebarProps) {
  const words = { ...WORDS, ...labels };
  const seen = new Set<string>();
  const clean = (items?: SupportItem[]): SupportItem[] => uniqueItems(items, seen).map((item) => ({ ...item, children: item.children && uniqueItems(item.children, seen) }));
  const queues = clean(nav), parts = uniqueItems(groups).map((g) => ({ ...g, items: clean(g.items) }));
  const shared = { words, current, onSelect };
  return (
    <SidebarShell slug="support-sidebar" css={css} name={workspace.name} logo={workspace.logo} words={words} className={className} {...fold}
      foldIcon={<svg className="ax-support-sidebar__fold" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 7l-5 5 5 5M18 7l-5 5 5 5" /></svg>}
      tools={onSearch && <SidebarTool label={words.search} onClick={onSearch}><Icon name="search" /></SidebarTool>}
      foot={(sla || user) && <>
        {sla && <Sla sla={sla} words={words} />}
        {user && <div className="ax-support-sidebar__user"><SidebarPerson user={user} action={user.onSettings && { label: words.settings, icon: settingsIcon, onClick: user.onSettings }} /></div>}
      </>}>
      {queues.map((item) => <Item key={item.id} item={item} {...shared} />)}
      {parts.map((group) => <Group key={group.id} group={group} {...shared} />)}
    </SidebarShell>
  );
}

function Group({ group, ...shared }: { group: SupportGroup } & Shared) {
  const [open, setOpen] = useState(group.defaultOpen ?? true);
  const id = useId();
  return (
    <section className="ax-sidebar__section" aria-label={group.label}>
      <button type="button" className="ax-sidebar__heading ax-support-sidebar__heading ax-sidebar__wide" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><span className="ax-cut">{group.label}</span><Icon className="ax-support-sidebar__chevron" name="right" size={13} data-open={open || undefined} /></button>
      <Fold open={open} id={id}>{group.items.length ? group.items.map((item) => <Item key={item.id} item={item} {...shared} />) : <p className="ax-support-sidebar__empty ax-sidebar__wide">{shared.words.empty}</p>}</Fold>
    </section>
  );
}

function Item({ item, words, current, onSelect }: { item: SupportItem } & Shared) {
  const collapsed = useCollapsed();
  const [open, setOpen] = useState(item.defaultOpen ?? true);
  const id = useId();
  const presence = item.person?.presence && ["online", "away", "offline"].includes(item.person.presence) ? item.person.presence : undefined;
  const lead = item.agent ? <PixelMark id={item.agent.id} size={16} active={item.agent.busy} />
    : item.person ? <span className="ax-support-sidebar__person"><Avatar name={item.label} src={item.person.avatar} size={20} aria-hidden="true" />{presence && <i data-presence={presence} />}</span>
    : item.tile ? <span className="ax-sidebar__tile" data-fill={!!item.tile.color || undefined} style={item.tile.color ? { background: item.tile.color, color: "#fff" } : undefined}>{item.tile.icon}</span>
    : item.icon;
  const kids = item.children ?? [];
  const row = (
    <SidebarRow label={item.label} lead={lead} meta={item.meta} badge={item.badge} badgeTone="blue" dot={item.dot ? { label: words.unread } : undefined} say={[presence && words[presence], item.agent?.busy && words.working].filter(Boolean).join(", ") || undefined}
      current={current === item.id} onClick={() => onSelect?.(item.id)}
      action={kids.length > 0 && <AxButton square aria-expanded={open && !collapsed} aria-controls={id} aria-label={open ? words.hide(item.label) : words.show(item.label)} onClick={() => setOpen(!open)}><Icon className="ax-support-sidebar__chevron" name="right" size={13} data-open={open || undefined} /></AxButton>} />
  );
  if (!kids.length) return row;
  return <div>{row}<Fold open={open && !collapsed} id={id}><div className="ax-support-sidebar__tree">{kids.map((kid) => <Item key={kid.id} item={{ ...kid, children: undefined }} words={words} current={current} onSelect={onSelect} />)}</div></Fold></div>;
}

function Sla({ sla, words }: { sla: NonNullable<SupportSidebarProps["sla"]>; words: SupportSidebarLabels }) {
  const parts = [["on", words.onTime, count(sla.onTime)], ["risk", words.atRisk, count(sla.atRisk)], ["late", words.breached, count(sla.breached)]] as const;
  const total = parts.reduce((sum, [, , n]) => sum + n, 0);
  const write = (n: number) => new Intl.NumberFormat("en-US").format(n);
  const say = total ? parts.filter(([, , n]) => n).map(([, word, n]) => `${write(n)} ${word}`).join(", ") : words.noReplies;
  const inner = <>
    <span className="ax-support-sidebar__top"><b className="ax-cut">{sla.label}</b>{sla.value && <span className="ax-num">{sla.value}</span>}</span>
    <span className="ax-support-sidebar__bar">{total > 0 && parts.map(([id, , n]) => n > 0 && <i key={id} data-part={id} style={{ flexGrow: n }} />)}</span>
    <span className="ax-support-sidebar__legend ax-num">{total ? parts.map(([id, word, n]) => n > 0 && <span key={id}><i data-part={id} />{write(n)} {word}</span>) : words.noReplies}</span>
  </>;
  const name = `${sla.label}${sla.value ? ` ${sla.value}` : ""}: ${say}`;
  return sla.onClick ? <button type="button" className="ax-support-sidebar__sla ax-sidebar__wide" aria-label={name} onClick={sla.onClick}>{inner}</button> : <div role="img" className="ax-support-sidebar__sla ax-sidebar__wide" aria-label={name}>{inner}</div>;
}

const css = /* css */ `
.ax-support-sidebar { --w: var(--ui-spsb-w, 272px); background: var(--x-surface); border-radius: var(--x-rl); box-shadow: var(--x-shadow); }
.ax-support-sidebar__fold { transition: transform .32s var(--x-ease); }
.ax-support-sidebar:is([data-collapsed], :dir(rtl)) .ax-support-sidebar__fold { transform: rotate(180deg); }
.ax-support-sidebar[data-collapsed]:dir(rtl) .ax-support-sidebar__fold { transform: none; }
.ax-support-sidebar__heading { width: 100%; justify-content: flex-start; gap: 4px; border-radius: var(--x-r); }
.ax-support-sidebar__heading:hover { color: var(--x-ink); }
.ax-support-sidebar__chevron { flex: none; color: var(--x-faint); transition: transform .28s var(--x-ease); }
.ax-support-sidebar__chevron:dir(rtl) { transform: scaleX(-1); }
.ax-support-sidebar__chevron[data-open] { transform: rotate(90deg); }
.ax-support-sidebar .ax-sidebar__row > .ax-btn { width: 26px; height: 26px; }
.ax-support-sidebar__person { position: relative; display: grid; }
.ax-support-sidebar__person > i { position: absolute; right: -2px; bottom: -2px; width: 7px; height: 7px; border-radius: 50%; box-shadow: 0 0 0 2px var(--x-surface); background: var(--x-green); }
.ax-support-sidebar__person > [data-presence="away"] { background: var(--x-amber); }
.ax-support-sidebar__person > [data-presence="offline"] { background: var(--x-surface); border: 1.5px solid var(--x-faint); }
.ax-support-sidebar__tree { padding-inline-start: 22px; }
.ax-support-sidebar__tree > .ax-sidebar__row { position: relative; }
.ax-support-sidebar__tree > .ax-sidebar__row::before { content: ""; position: absolute; inset-inline-start: -7px; top: -1px; width: 6px; height: 17px; border: solid var(--x-border2); border-width: 0 0 1px; border-inline-start-width: 1px; border-end-start-radius: 6px; pointer-events: none; }
.ax-support-sidebar__tree > .ax-sidebar__row:not(:last-child)::after { content: ""; position: absolute; inset-inline-start: -7px; top: 8px; bottom: 0; border-inline-start: 1px solid var(--x-border2); pointer-events: none; }
.ax-support-sidebar__empty { padding: 4px 8px; font-size: 12px; color: var(--x-muted); }
.ax-support-sidebar__sla { display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; width: 100%; padding: 10px 8px 4px; border-radius: 0; border-top: 1px solid var(--x-border); font-size: 12px; line-height: 16px; }
.ax-support-sidebar__top { display: flex; justify-content: space-between; gap: 8px; }
.ax-support-sidebar__top b { font-weight: 500; }
.ax-support-sidebar__bar { display: flex; gap: 2px; height: 6px; border-radius: 3px; overflow: hidden; background: var(--x-subtle); }
.ax-support-sidebar__bar i { flex-basis: 0; min-width: 3px; border-radius: 1px; transition: flex-grow .4s var(--x-ease); animation: ax-support-sidebar-grow .5s var(--x-ease); }
.ax-support-sidebar__sla [data-part="on"] { background: var(--x-blue); }
.ax-support-sidebar__sla [data-part="risk"] { background: color-mix(in srgb, var(--aui-pink, #e0559b) 45%, var(--x-surface)); }
.ax-support-sidebar__sla [data-part="late"] { background: var(--aui-pink, #e0559b); }
.ax-support-sidebar__legend { display: flex; flex-wrap: wrap; gap: 2px 10px; color: var(--x-muted); }
.ax-support-sidebar__legend span { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.ax-support-sidebar__legend i { width: 6px; height: 6px; border-radius: 2px; }
.ax-support-sidebar:not([data-collapsed]) .ax-support-sidebar__user { padding: 4px; border-radius: 9px; background: var(--x-subtle); }
@keyframes ax-support-sidebar-grow { from { flex-grow: 0; } }
`;
