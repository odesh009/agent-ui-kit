"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DropdownMenu } from "../components/dropdown-menu";
import { Spinner } from "../components/spinner";
import { AxButton, Icon, Mark, Styles, cx, prefersReduced, useLatest } from "../lib/core";
import { uniqueItems } from "../lib/sidebar";

export type AppDirectoryApp = {
  id: string;
  name: string;
  /** Who makes it */
  vendor?: string;
  description?: string;
  /** Category ids */
  categories?: string[];
  logo?: ReactNode;
  /** Tints the logo's tile */
  color?: string;
  /** Listed under Essentials */
  essential?: boolean;
  connected?: boolean;
};
export type AppDirectoryCategory = { id: string; label: string; icon?: ReactNode };
export type AppDirectoryProps = {
  apps: AppDirectoryApp[];
  /** Sidebar entries – Essentials and All apps are built in */
  categories?: AppDirectoryCategory[];
  /** Heading of the block */
  title?: string;
  /** Line under the heading */
  subtitle?: string;
  /** Called after an app was connected or disconnected */
  onToggle?: (app: AppDirectoryApp, connected: boolean) => void;
  className?: string;
};
type Show = "all" | "connected" | "available";
const useIsoLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function AppDirectory({ apps: given, categories = [], title = "Integrations", subtitle, onToggle, className }: AppDirectoryProps) {
  const apps = uniqueItems(given);
  // What was clicked here holds until the app's own `connected` changes
  const [picks, setPicks] = useState<Record<string, { on: boolean; was: boolean }>>({});
  const isOn = (app: AppDirectoryApp) => { const pick = picks[app.id]; return pick && pick.was === !!app.connected ? pick.on : !!app.connected; };
  const groups: AppDirectoryCategory[] = [
    { id: "ax:all", label: "All apps", icon: <Icon name="list" /> },
    ...(apps.some((a) => a.essential) ? [{ id: "ax:essential", label: "Essentials", icon: <Icon name="spark" /> }] : []),
    ...uniqueItems(categories),
  ];
  const [category, setCategory] = useState("ax:all");
  const [show, setShow] = useState<Show>("all");
  const [query, setQuery] = useState("");
  const inCategory = (app: AppDirectoryApp, id: string) => id === "ax:all" || (id === "ax:essential" ? !!app.essential : !!app.categories?.includes(id));
  const active = groups.find((g) => g.id === category) ?? groups[0];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = apps.filter((app) => inCategory(app, active.id) && (show === "all" || isOn(app) === (show === "connected")) && words.every((w) => `${app.name} ${app.vendor ?? ""} ${app.description ?? ""}`.toLowerCase().includes(w)));
  const total = apps.filter(isOn).length;
  const filters: [Show, string, ReactNode][] = [["all", "All apps", <Icon name="list" />], ["connected", "Connected", <Icon name="check" />], ["available", "Not connected", <Icon name="plus" />]];
  const clear = () => { setQuery(""); setShow("all"); setCategory("ax:all"); };
  return (
    <section className={cx("ax ax-app-directory", className)} aria-label={title}>
      <Styles id="app-directory" css={css} />
      <header>
        <div><h2>{title}</h2>{subtitle && <p className="ax-muted">{subtitle}</p>}</div>
        <span className="ax-app-directory__total ax-num ax-muted">{total} connected</span>
      </header>
      <div className="ax-app-directory__tools">
        <label className="ax-app-directory__search"><Icon name="search" /><input type="search" value={query} placeholder="Search apps" aria-label="Search apps" onChange={(e) => setQuery(e.target.value)} />
          {query && <button type="button" aria-label="Clear search" onClick={(e) => { setQuery(""); e.currentTarget.parentElement?.querySelector("input")?.focus(); }}><Icon name="close" size={14} /></button>}</label>
        <DropdownMenu align="end" aria-label="Filter apps" items={filters.map(([id, label, icon]) => ({ label, icon, checked: show === id, onSelect: () => setShow(id) }))}
          trigger={({ triggerProps }) => <button type="button" className="ax-btn" data-tone="secondary" aria-label={`Filter: ${filters.find(([id]) => id === show)![1]}`} {...triggerProps}><Icon name="settings" size={15} /><span>{show === "all" ? "Filter" : filters.find(([id]) => id === show)![1]}</span></button>} />
      </div>
      <div className="ax-app-directory__body">
        <nav aria-label="Categories">
          {groups.map((g) => (
            <button key={g.id} type="button" aria-current={g.id === active.id ? "true" : undefined} onClick={() => setCategory(g.id)}>{g.icon && <span aria-hidden="true">{g.icon}</span>}<span className="ax-cut" title={g.label}>{g.label}</span><span className="ax-num ax-muted">{apps.filter((a) => inCategory(a, g.id)).length}</span></button>
          ))}
        </nav>
        <div className="ax-app-directory__main">
          <h3 aria-live="polite">{active.label} <span className="ax-num">{found.length}</span></h3>
          {found.length ? (
            <ul key={`${active.id}:${show}`}>{found.map((app, i) => <AppCard key={app.id} app={app} index={i} on={isOn(app)} onToggle={(on) => { setPicks((p) => ({ ...p, [app.id]: { on, was: !!app.connected } })); onToggle?.(app, on); }} />)}</ul>
          ) : (
            <div className="ax-app-directory__none"><p>{apps.length ? "No apps match" : "No apps yet"}</p>{apps.length > 0 && <AxButton tone="secondary" onClick={clear}>Show all apps</AxButton>}</div>
          )}
        </div>
      </div>
    </section>
  );
}

function AppCard({ app, index, on, onToggle }: { app: AppDirectoryApp; index: number; on: boolean; onToggle: (on: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const width = useRef(0);
  const toggle = useLatest(onToggle);
  const label = busy ? "Connecting" : on ? "Connected" : "Connect";
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => { setBusy(false); toggle.current(true); }, 900);
    return () => clearTimeout(timer);
  }, [busy, toggle]);
  // Glides to the width of the new label
  useIsoLayout(() => {
    const el = button.current;
    if (!el) return;
    const next = el.offsetWidth, before = width.current;
    width.current = next;
    if (before && before !== next && !prefersReduced()) el.animate?.([{ width: `${before}px` }, { width: `${next}px` }], { duration: 280, easing: "cubic-bezier(.22,1,.36,1)" });
  }, [label]);
  return (
    <li className="ax-card ax-app-directory__card" style={{ "--i": Math.min(index, 11) } as CSSProperties}>
      <div className="ax-app-directory__top">
        <Mark name={app.name} color={app.color} size={36}>{app.logo}</Mark>
        <div className="ax-app-directory__name"><b className="ax-cut" title={app.name}>{app.name}</b>{app.vendor && <span className="ax-cut ax-muted" title={app.vendor}>{app.vendor}</span>}</div>
      </div>
      <p className="ax-app-directory__text" title={app.description}>{app.description}</p>
      <button ref={button} type="button" className="ax-app-directory__connect" data-on={(on && !busy) || undefined} aria-busy={busy || undefined} aria-label={busy ? `Connecting ${app.name}` : on ? `Disconnect ${app.name}` : `Connect ${app.name}`} onClick={() => { if (busy) return; if (on) onToggle(false); else setBusy(true); }}>
        {busy ? <Spinner size={13} /> : on && <Icon name="check" size={13} strokeWidth={2.200} />}
        <span>{label}</span>{on && !busy && <span className="ax-app-directory__off">Disconnect</span>}
      </button>
    </li>
  );
}

const css = /* css */ `
.ax-app-directory { container-type: inline-size; width: 100%; }
.ax-app-directory header { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
.ax-app-directory h2 { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.01em; }
.ax-app-directory__total { flex: none; font-size: 12px; }
.ax-app-directory__tools { display: flex; gap: 8px; margin: 16px 0; }
.ax-app-directory__tools .ax-btn { height: 34px; }
.ax-app-directory__search { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; height: 34px; padding: 0 10px; border-radius: 8px; background: color-mix(in srgb, var(--x-ink) 5%, transparent); color: var(--x-muted); }
.ax-app-directory__search > svg { flex: none; }
.ax-app-directory__search:focus-within { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-app-directory__search input { flex: 1; color: var(--x-ink); }
.ax-app-directory__search input::-webkit-search-cancel-button { display: none; }
.ax-app-directory__search button { display: grid; border-radius: 4px; }
.ax-app-directory__body { display: grid; grid-template-columns: 176px minmax(0, 1fr); gap: 24px; align-items: start; }
.ax-app-directory nav { display: grid; gap: 1px; }
.ax-app-directory nav button { display: flex; align-items: center; gap: 8px; min-width: 0; height: 32px; padding: 0 8px; border-radius: var(--x-r); font-weight: 500; color: var(--x-muted); }
.ax-app-directory nav button > .ax-cut { flex: 1; }
.ax-app-directory nav button > .ax-num { font-size: 12px; font-weight: 400; }
.ax-app-directory nav button > [aria-hidden] { display: grid; }
.ax-app-directory nav button:hover { color: var(--x-ink); }
.ax-app-directory nav button[aria-current] { color: var(--x-ink); background: color-mix(in srgb, var(--x-ink) 7%, transparent); }
.ax-app-directory h3 { font-size: 13px; line-height: 32px; font-weight: 600; }
.ax-app-directory h3 span { font-weight: 400; color: var(--x-muted); margin-inline-start: 4px; }
.ax-app-directory__main ul { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.ax-app-directory__card { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px; animation: ax-in .36s var(--x-ease) calc(var(--i) * 25ms) both; }
.ax-app-directory__top { display: flex; align-items: center; gap: 10px; width: 100%; }
.ax-app-directory__name { display: grid; min-width: 0; line-height: 18px; }
.ax-app-directory__name b { font-weight: 600; }
.ax-app-directory__name span { font-size: 12px; }
.ax-app-directory__text { flex: 1; min-height: 40px; color: var(--x-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.ax-app-directory__connect { display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 28px; padding: 0 10px; border-radius: var(--x-r); font-size: 12px; font-weight: 500; white-space: nowrap; overflow: hidden; background: var(--x-surface); box-shadow: var(--x-shadow); transition: background-color .15s, color .15s; }
.ax-app-directory__connect svg { flex: none; }
.ax-app-directory__connect:hover { background: var(--x-subtle); }
.ax-app-directory__connect[data-on] { display: inline-grid; grid-template-columns: auto auto; box-shadow: none; background: color-mix(in srgb, var(--x-green) 13%, transparent); color: color-mix(in srgb, var(--x-green) 70%, var(--x-ink)); }
.ax-app-directory__connect[data-on] > svg { grid-area: 1 / 1; }
.ax-app-directory__connect[data-on] > span { grid-area: 1 / 2; }
.ax-app-directory__connect[data-on] > .ax-app-directory__off { grid-area: 1 / 1 / 2 / 3; visibility: hidden; text-align: center; }
@media (hover: hover) {
  .ax-app-directory__connect[data-on]:hover { background: color-mix(in srgb, var(--x-danger) 12%, transparent); color: var(--x-danger); }
  .ax-app-directory__connect[data-on]:hover > * { visibility: hidden; }
  .ax-app-directory__connect[data-on]:hover > .ax-app-directory__off { visibility: visible; }
}
.ax-app-directory__connect[data-on]:focus-visible > * { visibility: hidden; }
.ax-app-directory__connect[data-on]:focus-visible > .ax-app-directory__off { visibility: visible; }
.ax-app-directory__none { display: grid; justify-items: center; gap: 10px; padding: 48px 16px; color: var(--x-muted); }
@container (max-width: 820px) {
  .ax-app-directory__body { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .ax-app-directory nav { display: flex; gap: 6px; margin: -3px; padding: 3px; overflow-x: auto; scrollbar-width: none; }
  .ax-app-directory nav button { flex: none; max-width: 200px; height: 30px; padding: 0 10px; border-radius: 99px; background: var(--x-surface); box-shadow: var(--x-shadow); }
  .ax-app-directory nav button[aria-current] { background: var(--x-primary); color: var(--x-on-primary); }
  .ax-app-directory nav button[aria-current] > .ax-num { color: inherit; opacity: .7; }
  .ax-app-directory__main ul { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 560px) { .ax-app-directory__main ul { grid-template-columns: minmax(0, 1fr); } .ax-app-directory__text { min-height: 0; } }
@media (pointer: coarse) { .ax-app-directory__connect { height: 36px; } .ax-app-directory nav button { height: 36px; } }
`;
