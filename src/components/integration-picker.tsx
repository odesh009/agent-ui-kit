"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Switch } from "./switch";
import { AxButton, Icon, Live, Mark, Styles, cx } from "../lib/core";

export type Integration = {
  id: string;
  name: string;
  domain?: string;
  category?: string;
  description?: string;
  /** What it can do, as short lines */
  features?: string[];
  /** A 24 × 24 logo path, filled with `color` */
  path?: string;
  color?: string;
  icon?: ReactNode;
  connected?: boolean;
};
export type IntegrationPickerProps = {
  integrations?: Integration[];
  appName?: string;
  appIcon?: ReactNode;
  defaultSelected?: string;
  onToggle?: (id: string, connected: boolean) => void;
  onExplore?: (id: string) => void;
  onBack?: () => void;
  onClose?: () => void;
  labels?: { title?: string; search?: string; explore?: string; connect?: string; disconnect?: string };
  /** explore: a switch connects, the button opens onExplore · connect: the button connects */
  action?: "explore" | "connect";
  className?: string;
};

const make = (name: string, category: string, color: string, description: string, features: string[], connected = false): Integration => ({ id: name.toLowerCase().replace(/\W/g, ""), name, domain: `${name.toLowerCase().replace(/\W/g, "")}.com`, category, color, description, features, connected });
export const defaultIntegrations: Integration[] = [
  make("Linear", "Issues", "#5e6ad2", "Turn conversations into issues and keep their status in sync.", ["Create issues", "Sync status", "Link pull requests"], true),
  make("Slack", "Chat", "#b0276a", "Send updates to channels and answer from a thread.", ["Post messages", "Read threads", "Slash commands"], true),
  make("GitHub", "Code", "#57606a", "Follow pull requests and checks next to your work.", ["Read repositories", "Review pull requests"]),
  make("Notion", "Docs", "#787066", "Search pages and write notes back.", ["Search pages", "Create pages"]),
  make("Figma", "Design", "#e0502f", "Preview frames and collect comments.", ["Embed frames", "Read comments"]),
  make("Stripe", "Payments", "#635bff", "See payments and customers in context.", ["Read payments", "Look up customers"]),
  make("Asana", "Tasks", "#e8505f", "Keep tasks and due dates aligned.", ["Create tasks", "Sync due dates"]),
  make("HubSpot", "CRM", "#e8633d", "Bring deals and contacts along.", ["Read contacts", "Update deals"]),
  make("Zoom", "Meetings", "#2d7ff0", "Attach recordings and transcripts.", ["Import transcripts", "Schedule calls"]),
  make("Dropbox", "Files", "#0a6cff", "Pick files without leaving the page.", ["Browse files", "Share links"]),
];

export function IntegrationPicker({ integrations = defaultIntegrations, appName = "AgentUI", appIcon, defaultSelected, onToggle, onExplore, onBack, onClose, labels, action = "explore", className }: IntegrationPickerProps) {
  const text = { title: "Integrations", search: "Search integrations", explore: "Explore integration", connect: "Connect", disconnect: "Disconnect", ...labels };
  const [state, setState] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState(defaultSelected ?? integrations[0]?.id);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const isOn = (i: Integration) => state[i.id] ?? i.connected ?? false;
  const match = integrations.filter((i) => `${i.name} ${i.category ?? ""} ${i.domain ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const groups = [["Connected", match.filter(isOn)], ["Available", match.filter((i) => !isOn(i))]] as const;
  const rows = groups.flatMap(([, items]) => items);
  const current = rows.find((i) => i.id === picked) ?? rows[0];
  const on = current ? isOn(current) : false;

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "/") { e.preventDefault(); input.current?.focus(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const toggle = (item: Integration) => { const next = !isOn(item); setPicked(item.id); setState((s) => ({ ...s, [item.id]: next })); onToggle?.(item.id, next); };
  const onKey = (e: KeyboardEvent) => {
    const i = rows.indexOf(current);
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length) {
      e.preventDefault();
      const next = rows[(i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length];
      setPicked(next.id);
      document.getElementById(`${id}-${next.id}`)?.scrollIntoView?.({ block: "nearest" });
    } else if (e.key === "Enter" && current) { e.preventDefault(); toggle(current); }
    else if (e.key === "Escape") { e.stopPropagation(); if (query) setQuery(""); else onClose?.(); }
    else if (e.key === "ArrowLeft" && !query && onBack) { e.preventDefault(); onBack(); }
  };
  const logo = (i: Integration, size: number) => <Mark name={i.name} color={i.color} size={size}>{i.icon ?? (i.path && <svg viewBox="0 0 24 24" fill="currentColor"><path d={i.path} /></svg>)}</Mark>;

  return (
    <section className={cx("ax ax-card ax-ip", className)} aria-label={text.title}>
      <Styles id="ip" css={css} />
      <div className="ax-ip__field">
        {onBack && <AxButton square aria-label="Back" onClick={onBack}><Icon name="left" /></AxButton>}
        <Icon name="search" />
        <input ref={input} role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={current && `${id}-${current.id}`} aria-label={text.search} placeholder={`${text.search}…`} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey} autoComplete="off" spellCheck={false} />
      </div>
      <div className="ax-ip__main">
        <div role="listbox" id={`${id}-list`} aria-label={text.title} className="ax-ip__list">
          {groups.map(([label, items]) => items.length > 0 && (
            <div role="group" aria-label={label} key={label}><div className="ax-ip__label" aria-hidden="true">{label}</div>
              {items.map((i) => <div role="option" key={i.id} id={`${id}-${i.id}`} aria-selected={i === current} className="ax-ip__row" onPointerDown={(e) => e.preventDefault()} onClick={() => setPicked(i.id)}>{logo(i, 20)}<span className="ax-cut">{i.name}</span>{isOn(i) && <i title="Connected" />}</div>)}
            </div>
          ))}
          {!rows.length && <p className="ax-ip__none">No results for “{query}”</p>}
        </div>
        {current && (
          <div className="ax-ip__detail">
            <div className="ax-ip__tiles" data-on={on || undefined} aria-hidden="true"><span className="ax-ip__app">{appIcon ?? appName.charAt(0)}</span><Icon name="swap" /><span className="ax-in" key={current.id}>{logo(current, 44)}</span></div>
            <div className="ax-ip__title"><div><h3>{appName} + {current.name}</h3><span className="ax-muted">{[current.category, current.domain].filter(Boolean).join(" · ")}</span></div>
              {action === "explore" && <Switch checked={on} aria-label={`${on ? text.disconnect : text.connect} ${current.name}`} onChange={() => toggle(current)} />}</div>
            {current.description && <p>{current.description}</p>}
            {!!current.features?.length && <ul>{current.features.map((f) => <li key={f}><Icon name="check" size={14} /> {f}</li>)}</ul>}
            {action === "connect" ? <AxButton tone={on ? "secondary" : "primary"} onClick={() => toggle(current)}>{on ? text.disconnect : text.connect}</AxButton> : onExplore && <AxButton tone="secondary" onClick={() => onExplore(current.id)}>{text.explore} <Icon name="right" size={14} /></AxButton>}
          </div>
        )}
      </div>
      <div className="ax-ip__foot" aria-hidden="true"><span><kbd className="ax-kbd">↑</kbd> <kbd className="ax-kbd">↓</kbd> move</span><span><kbd className="ax-kbd">↵</kbd> {on ? text.disconnect.toLowerCase() : text.connect.toLowerCase()}</span></div>
      <Live>{current ? `${current.name}, ${on ? "connected" : "not connected"}. ${current.description ?? ""}` : "No results"}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-ip { position: relative; container-type: inline-size; width: 100%; max-width: 680px; overflow: hidden; }
.ax-ip__field { display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 0 16px; border-bottom: 1px solid var(--x-border); color: var(--x-muted); }
.ax-ip__field input { flex: 1; font-size: 14px; color: var(--x-ink); }
.ax-ip__main { display: grid; grid-template-columns: 220px 1fr; height: 340px; }
.ax-ip__list { overflow-y: auto; padding: 6px; border-right: 1px solid var(--x-border); }
.ax-ip__label { padding: 8px 8px 4px; font-size: 12px; line-height: 16px; color: var(--x-faint); }
.ax-ip__row { display: flex; align-items: center; gap: 9px; height: 34px; padding: 0 8px; border-radius: calc(var(--x-rl) - 6px); cursor: pointer; }
.ax-ip__row:hover { background: color-mix(in srgb, var(--x-subtle) 55%, transparent); } .ax-ip__row[aria-selected="true"] { background: var(--x-subtle); }
.ax-ip__row > i { width: 6px; height: 6px; margin-left: auto; border-radius: 50%; background: var(--x-green); }
.ax-ip__none { padding: 24px 8px; text-align: center; color: var(--x-faint); }
.ax-ip__detail { display: flex; flex-direction: column; gap: 14px; padding: 20px; overflow-y: auto; }
.ax-ip__tiles { display: flex; align-items: center; gap: 12px; color: var(--x-faint); }
.ax-ip__tiles > svg { transition: transform .5s var(--x-ease), color .3s; } .ax-ip__tiles[data-on] > svg { transform: rotate(180deg); color: var(--x-blue); }
.ax-ip__app { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; background: #161618; color: #fff; font-size: 20px; font-weight: 600; box-shadow: 0 0 0 .5px var(--x-border2); }
.ax-ip__tiles > span { position: relative; border-radius: 12px; }
.ax-ip__tiles[data-on] > span::after { content: ""; position: absolute; inset: 0; border-radius: inherit; border: 1px solid var(--x-blue); animation: ax-ring 2.4s ease-out infinite; }
@keyframes ax-ring { from { opacity: .7; } to { opacity: 0; transform: scale(1.35); } }
.ax-ip__title { display: flex; justify-content: space-between; align-items: center; gap: 12px; } .ax-ip__title h3 { font-size: 15px; font-weight: 600; } .ax-ip__title span.ax-muted { font-size: 12px; }
.ax-ip__detail > p { color: var(--x-muted); }
.ax-ip__detail ul { display: grid; gap: 6px; } .ax-ip__detail li { display: flex; align-items: center; gap: 7px; } .ax-ip__detail li svg { color: var(--x-blue); }
.ax-ip__detail > .ax-btn { align-self: flex-start; margin-top: auto; }
.ax-ip__foot { display: flex; gap: 16px; padding: 8px 16px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
@container (max-width: 560px) { .ax-ip__main { grid-template-columns: 1fr; height: auto; } .ax-ip__list { max-height: 190px; border-right: 0; border-bottom: 1px solid var(--x-border); } .ax-ip__foot { display: none; } }
@container (max-width: 400px) { .ax-ip__detail ul { display: none; } }
@media (pointer: coarse) { .ax-ip__row { height: 44px; } }
`;
