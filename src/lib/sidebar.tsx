import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "../components/avatar";
import { Tooltip } from "../components/tooltip";
import { AgentStyles } from "./agent";
import { AxButton, Icon, Mark, Styles, cx, useControllable } from "./core";

/* Shared parts of the side menus in src/blocks. Every lead (icon, mark, tile) sits in a 32px slot, so it stays
   exactly where it is when the menu folds into its 56px rail. */

export type SidebarCollapse = {
  /** Folded into a rail of 32px squares – leave it out to let the panel button decide */
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
};
export type SidebarUser = { name: string; detail?: string; avatar?: string };

const Collapsed = createContext(false);
const Unfold = createContext(() => {});
/** Opens the menu from its rail */
export const useUnfold = () => useContext(Unfold);
export const useCollapsed = () => useContext(Collapsed);

/** Only items with an id, each id once – `seen` can be shared between lists */
export const uniqueItems = <T extends { id: string }>(items: readonly T[] | undefined, seen = new Set<string>()) =>
  (items ?? []).filter((item) => !!item?.id && !seen.has(item.id) && !!seen.add(item.id));
/** A count that can be drawn: anything that isn't a positive number is 0 */
export const count = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);
const filled = (value: ReactNode) => value !== undefined && value !== null && value !== "" && value !== false;

export type SidebarShellProps = SidebarCollapse & {
  slug: string;
  css: string;
  name: string;
  logo?: ReactNode;
  /** A quiet word after the name, e.g. the plan */
  note?: string;
  onSwitch?: () => void;
  words: { collapse: string; expand: string; switchWorkspace?: string };
  /** Buttons beside the fold key */
  tools?: ReactNode;
  /** Stays under the head while the middle scrolls */
  top?: ReactNode;
  foot?: ReactNode;
  foldIcon?: ReactNode;
  className?: string;
  children: ReactNode;
};

export function SidebarShell({ slug, css, name, logo, note, onSwitch, words, tools, top, foot, foldIcon, collapsed: collapsedProp, defaultCollapsed = false, onCollapsedChange, className, children }: SidebarShellProps) {
  const [collapsed, setCollapsed] = useControllable(collapsedProp, defaultCollapsed, onCollapsedChange);
  const middle = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const measure = () => { const el = middle.current; if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4); };
  useEffect(() => {
    const el = middle.current;
    measure();
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);

  const lead = <span className="ax-sidebar__lead">{logo ? <span className="ax-sidebar__logo">{logo}</span> : <Mark name={name} size={24} />}</span>;
  const words1 = <span className="ax-sidebar__words"><b className="ax-cut" title={name}>{name}</b>{note && <span className="ax-sidebar__note ax-cut" title={note}>{note}</span>}</span>;
  return (
    <Unfold value={() => setCollapsed(false)}><Collapsed value={collapsed}>
      <aside className={cx("ax ax-sidebar", `ax-${slug}`, className)} aria-label={name} data-collapsed={collapsed || undefined}>
        <Styles id="sidebar" css={shellCss} />
        <Styles id={slug} css={css} />
        <AgentStyles />
        <div className="ax-sidebar__head">
          {onSwitch ? (
            <Tooltip content={name} side="right" disabled={!collapsed}>
              <button type="button" className="ax-sidebar__brand" onClick={onSwitch} aria-label={`${name}, ${words.switchWorkspace ?? "switch workspace"}`}>
                {lead}{words1}
                <svg className="ax-sidebar__updown" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 10l4-4 4 4M8 14l4 4 4-4" /></svg>
              </button>
            </Tooltip>
          ) : <div className="ax-sidebar__brand">{lead}{words1}</div>}
          {tools && <span className="ax-sidebar__tools">{tools}</span>}
          <SidebarTool label={collapsed ? words.expand : words.collapse} expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
            {foldIcon ?? <svg className="ax-sidebar__fold" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="3" /><path d="M9.500 5v14" /></svg>}
          </SidebarTool>
        </div>
        {top}
        <div ref={middle} className="ax-sidebar__middle" data-more={more || undefined} onScroll={measure}><div>{children}</div></div>
        {foot && <div className="ax-sidebar__foot">{foot}</div>}
      </aside>
    </Collapsed></Unfold>
  );
}

/** A square icon button that names itself in a tooltip */
export const SidebarTool = ({ label, expanded, dot, onClick, className, children }: { label: string; expanded?: boolean; dot?: boolean; onClick?: () => void; className?: string; children: ReactNode }) => (
  <Tooltip content={label} side={useCollapsed() ? "right" : "bottom"}>
    <AxButton square className={cx("ax-sidebar__tool", className)} aria-label={label} aria-expanded={expanded} onClick={onClick}>{children}{dot && <i className="ax-sidebar__alert" />}</AxButton>
  </Tooltip>
);

export type SidebarRowProps = {
  label: string;
  /** 16–24px, centered in the slot; none: the row starts with its words, and in the rail with its first letter */
  lead?: ReactNode;
  current?: boolean;
  onClick?: () => void;
  meta?: ReactNode;
  badge?: ReactNode;
  /** dark pill or blue round count */
  badgeTone?: "dark" | "blue";
  shortcut?: string;
  /** Unread, or running: a dot, with the words for screen readers */
  dot?: { label: string; pulse?: boolean };
  /** Said after the label, for what the row only shows */
  say?: string;
  end?: ReactNode;
  /** A control of its own beside the row */
  action?: ReactNode;
  expanded?: boolean;
  controls?: string;
  className?: string;
};
export function SidebarRow({ label, lead, current, onClick, meta, badge, badgeTone = "dark", shortcut, dot, say, end, action, expanded, controls, className }: SidebarRowProps) {
  const collapsed = useCollapsed();
  return (
    <div className={cx("ax-sidebar__row", className)} data-current={current || undefined} data-plain={!lead || undefined}>
      <Tooltip content={label} side="right" disabled={!collapsed}>
        <button type="button" className="ax-sidebar__main" onClick={onClick} aria-current={current ? "page" : undefined} aria-expanded={expanded} aria-controls={controls}>
          <span className="ax-sidebar__lead" aria-hidden="true">{lead ?? <span className="ax-sidebar__initial">{label.trim().charAt(0).toUpperCase()}</span>}</span>
          <span className="ax-sidebar__label ax-cut" title={collapsed ? undefined : label}>{label}</span>
          {end}
          {filled(meta) && <span className="ax-sidebar__meta ax-num ax-cut" title={typeof meta === "string" ? meta : undefined}>{meta}</span>}
          {shortcut && <kbd className="ax-sidebar__meta">{shortcut}</kbd>}
          {filled(badge) && <span className="ax-sidebar__badge ax-num" data-tone={badgeTone}>{badge}</span>}
          {dot && <span className="ax-sidebar__dot" data-pulse={dot.pulse || undefined}><span className="ax-sr">{dot.label}</span></span>}
          {say && <span className="ax-sr">, {say}</span>}
        </button>
      </Tooltip>
      {action}
    </div>
  );
}

/** A labelled part of the menu, with a small button on the right of its heading */
export function SidebarSection({ label, action, children, className }: { label: string; action?: { label: string; icon: ReactNode; onClick: () => void }; children: ReactNode; className?: string }) {
  return (
    <section className={cx("ax-sidebar__section", className)} aria-label={label}>
      <div className="ax-sidebar__heading ax-sidebar__wide"><span className="ax-cut">{label}</span>{action && <SidebarTool label={action.label} onClick={action.onClick}>{action.icon}</SidebarTool>}</div>
      {children}
    </section>
  );
}

export function SidebarPerson({ user, onClick, action }: { user: SidebarUser; onClick?: () => void; action?: { label: string; icon: ReactNode; onClick: () => void } }) {
  const collapsed = useCollapsed();
  const inner = <>
    <span className="ax-sidebar__lead"><Avatar name={user.name} src={user.avatar} size={24} aria-hidden="true" /></span>
    <span className="ax-sidebar__label ax-cut" title={collapsed ? undefined : [user.name, user.detail].filter(Boolean).join(" · ")}>{user.name}{user.detail && <span className="ax-sidebar__detail"> {user.detail}</span>}</span>
  </>;
  const press = onClick ?? (collapsed ? action?.onClick : undefined);
  return (
    <div className="ax-sidebar__row ax-sidebar__person">
      <Tooltip content={onClick || !press ? user.name : `${user.name} · ${action!.label}`} side="right" disabled={!collapsed}>
        {press ? <button type="button" className="ax-sidebar__main" onClick={press}>{inner}</button> : <div className="ax-sidebar__main">{inner}</div>}
      </Tooltip>
      {action && <SidebarTool className="ax-sidebar__wide" label={action.label} onClick={action.onClick}>{action.icon}</SidebarTool>}
    </div>
  );
}

export const settingsIcon = <Icon name="settings" size={15} />;

const shellCss = /* css */ `
.ax-sidebar { --w: 272px; position: relative; display: flex; flex-direction: column; width: var(--w); max-width: 100%; height: 100%; min-height: 0; padding: 12px 0; overflow: hidden; background: var(--x-subtle); transition: width .32s var(--x-ease); }
.ax-sidebar[data-collapsed] { width: 56px; }
.ax-sidebar__head { display: flex; align-items: center; gap: 2px; padding: 0 12px 10px; flex: none; }
.ax-sidebar[data-collapsed] .ax-sidebar__head { flex-direction: column; gap: 4px; }
.ax-sidebar__brand { display: flex; align-items: center; flex: 1; min-width: 0; height: 32px; border-radius: var(--x-r); }
.ax-sidebar[data-collapsed] .ax-sidebar__brand { flex: none; width: 32px; overflow: hidden; }
button.ax-sidebar__brand:hover { background: color-mix(in srgb, var(--x-ink) 5%, transparent); }
.ax-sidebar__logo { display: grid; place-items: center; width: 24px; height: 24px; }
.ax-sidebar__logo > :is(svg, img) { max-width: 100%; max-height: 100%; }
.ax-sidebar__words { display: flex; align-items: baseline; gap: 6px; min-width: 0; padding-inline-start: 4px; }
.ax-sidebar__words b { font-weight: 600; flex: 0 1 auto; }
.ax-sidebar__note { color: var(--x-muted); font-size: 12px; flex: 0 100 auto; }
.ax-sidebar__updown { flex: none; margin-inline: 4px; color: var(--x-faint); }
.ax-sidebar__tools { display: flex; gap: 2px; }
.ax-sidebar[data-collapsed] .ax-sidebar__tools { flex-direction: column; }
.ax-sidebar .ax-sidebar__tool { position: relative; }
.ax-sidebar .ax-sidebar__tool:hover { background: color-mix(in srgb, var(--x-ink) 6%, transparent); }
.ax-sidebar[data-collapsed] .ax-sidebar__head .ax-sidebar__tool { width: 32px; height: 32px; }
.ax-sidebar__fold:dir(rtl) { transform: scaleX(-1); }
.ax-sidebar__alert { position: absolute; top: 5px; inset-inline-end: 5px; width: 7px; height: 7px; border-radius: 50%; background: var(--x-red); box-shadow: 0 0 0 2px var(--x-subtle); }
.ax-sidebar__middle { flex: 1; min-height: 0; overflow: hidden auto; padding: 2px 12px 8px; scrollbar-width: none; overscroll-behavior: contain; }
.ax-sidebar__middle[data-more] { -webkit-mask-image: linear-gradient(#000 calc(100% - 36px), transparent); mask-image: linear-gradient(#000 calc(100% - 36px), transparent); }
.ax-sidebar__middle > div { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; }
.ax-sidebar__foot { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 8px 12px 0; flex: none; }
.ax-sidebar__section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; margin-top: 14px; }
.ax-sidebar[data-collapsed] .ax-sidebar__section { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--x-border); }
.ax-sidebar__heading { display: flex; align-items: center; justify-content: space-between; min-height: 26px; padding-inline: 8px 0; font-size: 12px; font-weight: 500; color: var(--x-muted); white-space: nowrap; }
.ax-sidebar .ax-sidebar__heading .ax-btn { width: 24px; height: 24px; }
.ax-sidebar__row { display: flex; align-items: center; min-width: 0; height: 32px; border-radius: var(--x-r); transition: background-color .14s; }
.ax-sidebar__row:hover { background: color-mix(in srgb, var(--x-ink) 4%, transparent); }
.ax-sidebar__row[data-current] { background: color-mix(in srgb, var(--x-ink) 8%, transparent); }
.ax-sidebar__main { display: flex; align-items: center; flex: 1; min-width: 0; height: 100%; border-radius: inherit; overflow: hidden; }
.ax-sidebar__row > .ax-btn { margin-inline-end: 2px; }
.ax-sidebar__lead { position: relative; display: grid; place-items: center; width: 32px; height: 32px; flex: none; color: var(--x-muted); }
.ax-sidebar__lead > svg:not(.ax-pix) { width: 16px; height: 16px; }
[data-current] > .ax-sidebar__main > .ax-sidebar__lead { color: var(--x-ink); }
.ax-sidebar__initial { display: none; font-size: 12px; font-weight: 500; }
.ax-sidebar[data-collapsed] .ax-sidebar__initial { display: inline; }
.ax-sidebar:not([data-collapsed]) [data-plain] .ax-sidebar__lead { width: 8px; }
.ax-sidebar__label { flex: 1; font-weight: 500; padding-inline-end: 8px; }
.ax-sidebar__detail { font-weight: 400; color: var(--x-muted); }
.ax-sidebar__meta { flex: 0 20 auto; padding-inline-end: 8px; font: inherit; font-size: 12px; color: var(--x-muted); }
.ax-sidebar__badge { flex: none; min-width: 18px; height: 18px; margin-inline-end: 7px; padding: 0 5px; border-radius: 9px; font-size: 11px; line-height: 18px; font-weight: 600; text-align: center; background: var(--x-primary); color: var(--x-on-primary); }
.ax-sidebar__badge[data-tone="blue"] { background: color-mix(in srgb, var(--x-blue) 16%, transparent); color: color-mix(in srgb, var(--x-blue) 80%, var(--x-ink)); }
.ax-sidebar__dot { position: relative; flex: none; width: 7px; height: 7px; margin-inline: 4px 12px; border-radius: 50%; background: var(--x-blue); }
.ax-sidebar__dot[data-pulse]::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: inherit; animation: ax-pulse 1.8s ease-out infinite; }
.ax-sidebar__words, .ax-sidebar__updown, .ax-sidebar__label, .ax-sidebar__meta, .ax-sidebar__badge { transition: opacity .2s; }
.ax-sidebar[data-collapsed] :is(.ax-sidebar__words, .ax-sidebar__updown, .ax-sidebar__label, .ax-sidebar__meta, .ax-sidebar__badge) { opacity: 0; }
.ax-sidebar[data-collapsed] .ax-sidebar__row { position: relative; width: 32px; }
.ax-sidebar[data-collapsed] .ax-sidebar__main { flex: none; width: 32px; }
.ax-sidebar[data-collapsed] .ax-sidebar__dot { position: absolute; top: 4px; inset-inline-end: 4px; margin: 0; }
.ax-sidebar[data-collapsed] :is(.ax-sidebar__row > .ax-btn, .ax-sidebar__wide) { display: none; }
.ax-sidebar__card { border-radius: var(--x-r); background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-sidebar__tile { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 5px; background: var(--x-surface); box-shadow: var(--x-shadow); color: var(--x-ink); overflow: hidden; font-size: 11px; font-weight: 600; }
.ax-sidebar__tile > :is(svg, img) { width: 13px; height: 13px; object-fit: contain; }
@media (pointer: coarse) { .ax-sidebar__row { height: 38px; } }
@media (prefers-reduced-motion: reduce) { .ax-sidebar__dot::after { animation: none !important; } }
`;
