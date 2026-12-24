"use client";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon, Live, Styles, cx, type IconName } from "../lib/core";

export type Command = { id: string; label: string; hint?: string; logo?: ReactNode; icon?: ReactNode; keys?: string[]; keywords?: string };
export type CommandGroup = { id: string; label: string; commands: Command[] };
export type CommandMenuProps = {
  /** The group with id "suggestions" gets ⌘1–⌘5 */
  groups?: CommandGroup[];
  placeholder?: string;
  /** The assistant fallback sends "ask" and the typed text */
  onRun?: (id: string, query?: string) => void;
  /** Esc in an empty field */
  onClose?: () => void;
  autoFocus?: boolean;
  /** Offers "Ask the assistant" when nothing matches */
  askLabel?: string | null;
  /** ⌘K focuses the field from anywhere */
  hotkey?: boolean;
  className?: string;
};

const g = (name: IconName) => <Icon name={name} />;
export const defaultCommandGroups: CommandGroup[] = [
  { id: "suggestions", label: "Suggestions", commands: [
    { id: "issue", label: "Create an issue", hint: "Tracker", icon: g("plus"), keywords: "bug ticket" }, { id: "email", label: "Draft an email", hint: "Mail", icon: g("pencil") }, { id: "summary", label: "Summarize this page", hint: "Assistant", icon: g("spark") } ] },
  { id: "share", label: "Share", commands: [{ id: "copy-link", label: "Copy link", icon: g("link"), keys: ["⌘", "L"] }, { id: "invite", label: "Invite people", icon: g("user"), keywords: "team member" }] },
  { id: "general", label: "General", commands: [{ id: "new-file", label: "New document", icon: g("file"), keys: ["⌘", "N"] }, { id: "settings", label: "Open settings", icon: g("settings"), keys: ["⌘", ","], keywords: "preferences" }] },
  { id: "go", label: "Go to", commands: [{ id: "home", label: "Home", icon: g("home"), keys: ["G", "H"] }, { id: "calendar", label: "Calendar", icon: g("calendar"), keys: ["G", "C"] }] },
];

/** Every typed word has to appear; matches at the start of the label come first */
function score(command: Command, query: string) {
  const text = `${command.label} ${command.hint ?? ""} ${command.keywords ?? ""}`.toLowerCase();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.every((w) => text.includes(w))) return -1;
  return command.label.toLowerCase().startsWith(words[0] ?? "") ? 2 : 1;
}

export function CommandMenu({ groups = defaultCommandGroups, placeholder = "Type a command or search…", onRun, onClose, autoFocus, askLabel = "Ask the assistant", hotkey = true, className }: CommandMenuProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [ran, setRan] = useState<{ id: string; label: string } | null>(null);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const q = query.trim();

  const sections = useMemo(() => {
    const found = groups.map((group) => ({ ...group, commands: q ? group.commands.map((c) => [score(c, q), c] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, c]) => c) : group.commands })).filter((group) => group.commands.length);
    if (!found.length && q && askLabel) return [{ id: "ask", label: "Assistant", commands: [{ id: "ask", label: `${askLabel}: “${q}”`, icon: g("spark") }] as Command[] }];
    return found;
  }, [groups, q, askLabel]);
  const rows = sections.flatMap((s) => s.commands.map((command) => ({ command, section: s.id })));
  const current = Math.min(active, rows.length - 1);

  useEffect(() => { if (autoFocus) input.current?.focus(); }, [autoFocus]);
  useEffect(() => {
    if (!hotkey) return;
    const key = (e: globalThis.KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [hotkey]);
  useEffect(() => { if (!ran) return; const t = setTimeout(() => setRan(null), 1800); return () => clearTimeout(t); }, [ran]);

  const run = (command: Command) => { setRan({ id: command.id, label: command.label }); if (command.id === "ask") onRun?.("ask", q); else onRun?.(command.id); };
  const go = (next: number) => { setActive(next); list.current?.querySelector(`#${CSS.escape(`${id}-${next}`)}`)?.scrollIntoView?.({ block: "nearest" }); };

  const onKey = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const n = rows.length;
    if (e.key === "ArrowDown" && n) { e.preventDefault(); go((current + 1) % n); }
    else if (e.key === "ArrowUp" && n) { e.preventDefault(); go((current - 1 + n) % n); }
    else if (e.key === "Enter" && rows[current]) { e.preventDefault(); run(rows[current].command); }
    else if (e.key === "Tab" && sections.length > 1) {
      // From the last section on (and back from the first) Tab leaves the menu, so nobody is trapped
      const s = sections.findIndex((x) => x.id === rows[current].section) + (e.shiftKey ? -1 : 1);
      if (!sections[s]) return;
      e.preventDefault();
      go(rows.findIndex((r) => r.section === sections[s].id));
    } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (query) { setQuery(""); setActive(0); } else onClose?.(); }
    else if ((e.metaKey || e.ctrlKey) && /^[1-5]$/.test(e.key)) { const c = sections.find((s) => s.id === "suggestions")?.commands[Number(e.key) - 1]; if (c) { e.preventDefault(); run(c); } }
  };

  let index = -1;
  return (
    <div className={cx("ax ax-card ax-cmd", className)} onKeyDown={onKey}>
      <Styles id="cmd" css={css} />
      <label className="ax-cmd__field"><Icon name="search" /><input ref={input} role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={rows.length ? `${id}-${current}` : undefined} aria-label={placeholder} placeholder={placeholder} value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} autoComplete="off" spellCheck={false} /></label>
      <div ref={list} id={`${id}-list`} role="listbox" aria-label="Commands" className="ax-cmd__list">
        {sections.map((section) => (
          <div role="group" key={section.id} aria-labelledby={`${id}-${section.id}`}>
            <div className="ax-cmd__title" id={`${id}-${section.id}`}>{section.label}</div>
            {section.commands.map((c, n) => {
              const i = ++index;
              const keys = section.id === "suggestions" && n < 5 ? ["⌘", `${n + 1}`] : c.keys;
              return (
                <div role="option" key={c.id} id={`${id}-${i}`} aria-selected={i === current} data-ran={ran?.id === c.id || undefined} className="ax-cmd__row" onPointerMove={() => i !== current && setActive(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => run(c)}>
                  <span className="ax-cmd__icon">{c.logo ?? c.icon}</span><span className="ax-cut">{c.label}</span>{c.hint && <span className="ax-cmd__hint">{c.hint}</span>}
                  {keys && <span className="ax-cmd__keys" aria-hidden="true">{keys.map((k) => <kbd className="ax-kbd" key={k}>{k}</kbd>)}</span>}
                </div>
              );
            })}
          </div>
        ))}
        {!rows.length && <p className="ax-cmd__none">No results</p>}
      </div>
      <div className="ax-cmd__foot" aria-hidden="true">{ran ? <span className="ax-in ax-cut"><Icon name="check" size={14} /> {ran.label}</span> : <span><kbd className="ax-kbd">↑</kbd> <kbd className="ax-kbd">↓</kbd> to move</span>}<span><kbd className="ax-kbd">↵</kbd> to run</span></div>
      <Live>{ran ? `${ran.label} – done` : q ? `${rows.length} results` : ""}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-cmd { position: relative; container-type: inline-size; display: flex; flex-direction: column; width: 100%; max-width: 600px; overflow: hidden; }
.ax-cmd__field { display: flex; align-items: center; gap: 10px; padding: 13px 16px; border-bottom: 1px solid var(--x-border); color: var(--x-muted); }
.ax-cmd__field input { flex: 1; font-size: 14px; color: var(--x-ink); }
.ax-cmd__list { max-height: 340px; overflow-y: auto; padding: 6px; }
.ax-cmd__title { padding: 8px 10px 4px; font-size: 12px; line-height: 16px; color: var(--x-faint); }
.ax-cmd__row { display: flex; align-items: center; gap: 10px; min-height: 34px; padding: 0 10px; border-radius: calc(var(--x-rl) - 6px); cursor: pointer; }
.ax-cmd__row[aria-selected="true"] { background: var(--x-subtle); }
.ax-cmd__row[data-ran] { animation: ax-press .22s ease; }
@keyframes ax-press { 50% { transform: scale(.985); } }
.ax-cmd__icon { display: grid; place-items: center; width: 18px; color: var(--x-muted); flex: none; }
.ax-cmd__hint { color: var(--x-faint); white-space: nowrap; }
.ax-cmd__keys { display: flex; gap: 3px; margin-left: auto; } .ax-cmd__row[aria-selected="true"] .ax-kbd { background: var(--x-surface); }
.ax-cmd__none { padding: 28px; text-align: center; color: var(--x-faint); }
.ax-cmd__foot { display: flex; justify-content: space-between; gap: 12px; min-height: 36px; align-items: center; padding: 0 14px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
.ax-cmd__foot svg { vertical-align: -2px; color: var(--x-green); }
@container (max-width: 420px) { .ax-cmd__keys, .ax-cmd__hint { display: none; } }
@media (pointer: coarse) { .ax-cmd__row { min-height: 44px; } }
`;
