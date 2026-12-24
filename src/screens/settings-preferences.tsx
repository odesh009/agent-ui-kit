"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { IconButton } from "../components/icon-button";
import { SegmentedControl } from "../components/segmented-control";
import { Select } from "../components/select";
import { Switch } from "../components/switch";
import { TextArea } from "../components/text-area";
import { ModelWheel } from "../illustrations/model-wheel";
import { cx, Icon, Mark, Styles } from "../lib/core";
import { EmptyState, Loading, SettingsRow, SettingsSection, SettingsShell, ShellIcon, Skeleton, SkeletonLines, useNotify, type ShellUser } from "../lib/shell";
import { settingsModelsProviders, type Provider, type ProviderModel } from "./settings-models";

/*
 * Settings / Preferences – a person's own defaults on top of what the workspace allows: models, language, look,
 * the tools a chat may use, instructions, and what the assistant remembers.
 */

export type PreferenceMemory = { id: string; text: string; /** When it was kept, e.g. "Oct 2" */ at?: string };
export type PreferenceValues = {
  /** A model id, or "auto" */
  chatModel: string;
  imageModel: string;
  language: string;
  theme: "system" | "light" | "dark";
  /** Ask before an app changes something */
  appActions: boolean;
  /** Ids of the chat tools that are on: web, code, images, files, canvas, voice */
  tools: string[];
  instructions: { on: boolean; about: string; style: string };
  memoryOn: boolean;
  memories: PreferenceMemory[];
};
export type SettingsPreferencesScreenProps = {
  /** Every preference – a sample person when left out. Pass a stable object (state) */
  preferences?: PreferenceValues;
  /** The workspace's providers, as in Settings / Models; only models that are on can be picked */
  providers?: Provider[];
  /** Called with all settings whenever something is saved – text on blur, everything else at once */
  onSave?: (preferences: PreferenceValues) => void;
  /** Called with the label of a sidebar item, and with "New chat" from Start a chat */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray shapes in the shape of the settings */
  loading?: boolean;
  /** No instructions and no memories yet */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: PreferenceValues = {
  chatModel: "auto", imageModel: "gpt-image", language: "en", theme: "system", appActions: true, tools: ["web", "code", "files"],
  instructions: { on: true, about: "I lead product at a company that makes scheduling software for clinics.", style: "Short answers first, details after. Use bullet points and plain words." },
  memoryOn: true,
  memories: [
    { id: "m1", text: "Writes release notes every second Thursday", at: "Oct 2" }, { id: "m2", text: "Prefers metric units and 24-hour times", at: "Sep 18" },
    { id: "m3", text: "Works with Priya on the onboarding project", at: "Sep 4" }, { id: "m4", text: "Calls customers “clinics”, not “accounts”", at: "Aug 21" },
  ],
};
const LANGUAGES = [["en", "English"], ["de", "Deutsch"], ["es", "Español"], ["fr", "Français"], ["it", "Italiano"], ["nl", "Nederlands"], ["pt", "Português"], ["ja", "日本語"]].map(([value, label]) => ({ value, label }));
const TOOLS: { id: string; label: string; text: string; icon: ReactNode }[] = [
  { id: "web", label: "Web search", text: "Looks things up and cites them", icon: <Icon name="globe" /> }, { id: "code", label: "Code", text: "Runs scripts and shows results", icon: <ShellIcon name="terminal" /> },
  { id: "images", label: "Images", text: "Draws and edits pictures", icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01" /></svg> },
  { id: "files", label: "Files", text: "Reads what you upload", icon: <Icon name="file" /> }, { id: "canvas", label: "Canvas", text: "Writes documents beside the chat", icon: <Icon name="pencil" /> }, { id: "voice", label: "Voice", text: "Speaks and listens", icon: <Icon name="mic" /> },
];
const SHORT = 4;

export function SettingsPreferencesScreen({ preferences = SAMPLE, providers = settingsModelsProviders, onSave, onNavigate, workspace = "Acme", user, loading, empty, className }: SettingsPreferencesScreenProps) {
  const id = useId();
  const notify = useNotify();
  const start = (): PreferenceValues => (empty ? { ...preferences, instructions: { on: preferences.instructions.on, about: "", style: "" }, memories: [] } : preferences);
  const [seen, setSeen] = useState({ preferences, empty });
  const [values, setValues] = useState(start);
  if (seen.preferences !== preferences || seen.empty !== empty) { setSeen({ preferences, empty }); setValues(start()); }
  const [all, setAll] = useState(false);
  const memories = useRef<HTMLUListElement>(null);
  const latest = useRef(values);
  latest.current = values;
  const save = (patch: Partial<PreferenceValues>, message?: string) => { const next = { ...latest.current, ...patch }; setValues(next); latest.current = next; onSave?.(next); if (message) notify(message, { kind: "success" }); };

  const options = (kind: ProviderModel["kind"]) => providers.flatMap((p) => p.models.filter((m) => m.on && m.kind === kind).map((m) => ({ value: m.id, label: m.name, description: p.name, icon: p.logo ?? <Mark name={p.name} size={16} /> })));
  const chat = [{ value: "auto", label: "Auto", description: "Picks a model for each message", icon: <Icon name="swap" /> }, ...options("chat")], image = options("image");
  // A model the workspace switched off since then counts as Auto
  const chatModel = chat.some((o) => o.value === values.chatModel) ? values.chatModel : "auto";
  const forget = (memory: PreferenceMemory, index: number) => {
    save({ memories: values.memories.filter((_, i) => i !== index) });
    notify("Memory forgotten", { action: { label: "Undo", onClick: () => { const list = [...latest.current.memories]; list.splice(index, 0, memory); save({ memories: list }); } } });
    requestAnimationFrame(() => { const rest = memories.current?.querySelectorAll<HTMLElement>("li button"); rest?.[Math.min(index, rest.length - 1)]?.focus(); });
  };
  const text = (key: "about" | "style", label: string, placeholder: string) => <SavedText id={`${id}-${key}`} label={label} placeholder={placeholder} value={values.instructions[key]} disabled={!values.instructions.on} onSave={(v) => save({ instructions: { ...latest.current.instructions, [key]: v } }, "Instructions saved")} />;
  const field = <Skeleton height={32} radius={6} />, sw = <Skeleton width={36} height={20} radius={10} />;
  const shown = all ? values.memories : values.memories.slice(0, SHORT);

  return (
    <SettingsShell active="Preferences" description="How the assistant works for you. Your workspace sets what is allowed." onNavigate={onNavigate} workspace={workspace} user={user} notify={notify} className={cx("ax-settings-preferences", className)}>
      <Styles id="settings-preferences" css={css} />
      {loading ? (
        <Loading label="Loading preferences">
          <SettingsSection title="Models"><SettingsRow label="Chat">{field}</SettingsRow><SettingsRow label="Images">{field}</SettingsRow></SettingsSection>
          <SettingsSection title="App"><SettingsRow label="Language">{field}</SettingsRow><SettingsRow label="Appearance">{field}</SettingsRow><SettingsRow label="Ask before app actions" inline>{sw}</SettingsRow></SettingsSection>
          <SettingsSection title="Chat tools" plain><div className="ax-settings-preferences-tools">{TOOLS.map((t) => <div key={t.id} className="ax-settings-preferences-tool"><Skeleton width={16} height={16} radius={4} /><span><Skeleton width={64} height={10} line={20} /><Skeleton width={120} height={9} line={18} /></span></div>)}</div></SettingsSection>
          <SettingsSection title="Custom instructions"><SettingsRow label="Use my instructions" inline>{sw}</SettingsRow><SettingsRow label="About you" stack><div><SkeletonLines count={3} /></div></SettingsRow></SettingsSection>
          <SettingsSection title="Memory">{[0, 1, 2].map((i) => <div key={i} className="ax-settings-preferences-memory"><Skeleton width={`${62 - i * 9}%`} height={10} /></div>)}</SettingsSection>
        </Loading>
      ) : (<>
        <SettingsSection title="Models">
          <SettingsRow label="Chat" hint="New chats start with it."><Select aria-label="Chat model" value={chatModel} options={chat} onChange={(v) => save({ chatModel: v }, "Chat model saved")} /></SettingsRow>
          {chatModel === "auto" && <div className="ax-settings-preferences-auto ax-in"><p><b>Auto finds the fitting model.</b> Small and fast for quick questions, a stronger one for code and long tasks.</p><div><ModelWheel label="Auto picks between the workspace's models" /></div></div>}
          <SettingsRow label="Images" hint="Draws the pictures you ask for."><Select aria-label="Image model" value={image.some((o) => o.value === values.imageModel) ? values.imageModel : null} placeholder={image.length ? "Choose a model" : "No image model is on"} disabled={!image.length} options={image} onChange={(v) => save({ imageModel: v }, "Image model saved")} /></SettingsRow>
        </SettingsSection>

        <SettingsSection title="App">
          <SettingsRow label="Language" hint="For menus and buttons. Chats follow what you write."><Select aria-label="Language" value={values.language} options={LANGUAGES} onChange={(v) => save({ language: v }, "Language saved")} /></SettingsRow>
          <SettingsRow label="Appearance"><SegmentedControl fullWidth variant="tray" aria-label="Appearance" value={values.theme} onChange={(theme) => save({ theme }, "Appearance saved")} options={[{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} /></SettingsRow>
          <SettingsRow label="Ask before app actions" hint="Confirm before the assistant sends, books or changes something in a connected app." inline><Switch aria-label="Ask before app actions" checked={values.appActions} onChange={(e) => save({ appActions: e.target.checked })} /></SettingsRow>
        </SettingsSection>

        <SettingsSection title="Chat tools" description="What the assistant may use in your chats." plain>
          <div className="ax-settings-preferences-tools" role="group" aria-label="Chat tools">
            {TOOLS.map((t) => { const on = values.tools.includes(t.id); return (
              <button key={t.id} type="button" role="checkbox" aria-checked={on} aria-label={t.label} aria-describedby={`${id}-${t.id}`} className="ax-settings-preferences-tool" onClick={() => save({ tools: on ? values.tools.filter((x) => x !== t.id) : [...values.tools, t.id] })}>
                {t.icon}<span><b>{t.label}</b><small id={`${id}-${t.id}`}>{t.text}</small></span><i aria-hidden="true">{on && <Icon name="check" size={12} strokeWidth={2.6} />}</i>
              </button>
            ); })}
          </div>
        </SettingsSection>

        <SettingsSection title="Custom instructions">
          <SettingsRow label="Use my instructions" hint={values.instructions.on ? "The assistant reads them before every chat." : "Paused. Your text is kept."} inline><Switch aria-label="Use my instructions" checked={values.instructions.on} onChange={(e) => save({ instructions: { ...values.instructions, on: e.target.checked } })} /></SettingsRow>
          {text("about", "About you", "Your work, your team, what you are busy with…")}
          {text("style", "How it should answer", "Long or short, formal or relaxed, with or without examples…")}
        </SettingsSection>

        <SettingsSection title="Memory" description={values.memoryOn && values.memories.length ? `${values.memories.length} ${values.memories.length === 1 ? "thing" : "things"} it learned from your chats` : undefined}
          action={<Switch size="sm" placement="end" label="Remember things" checked={values.memoryOn} onChange={(e) => save({ memoryOn: e.target.checked })} />} plain={!values.memories.length}>
          {!values.memories.length ? (
            <EmptyState title="No memories yet" icon={<ShellIcon name="memory" />} text={values.memoryOn ? "While you chat, it keeps what helps next time." : "Memory is off, so nothing is kept."}
              action={values.memoryOn ? <Button size="sm" variant="secondary" onClick={() => onNavigate?.("New chat")}>Start a chat</Button> : <Button size="sm" variant="secondary" onClick={() => save({ memoryOn: true }, "Memory is on")}>Turn on memory</Button>} />
          ) : (<>
            <ul ref={memories} aria-label="Memories" data-off={!values.memoryOn || undefined}>
              {shown.map((m, i) => <li key={`${m.id}${i}`} className="ax-settings-preferences-memory"><span>{m.text}</span>{m.at && <time className="ax-num">{m.at}</time>}<IconButton size="sm" icon={<Icon name="close" size={14} />} label={`Forget “${m.text}”`} onClick={() => forget(m, i)} /></li>)}
            </ul>
            {values.memories.length > SHORT && <div className="ax-settings-preferences-more"><Button size="sm" variant="ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${values.memories.length}`}</Button></div>}
          </>)}
        </SettingsSection>
      </>)}
    </SettingsShell>
  );
}

/** Saves on blur or ⌘Enter; Esc takes back */
function SavedText({ id, label, value, onSave, ...rest }: { id: string; label: string; value: string; placeholder: string; disabled: boolean; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => { if (draft !== null && draft !== value) onSave(draft); setDraft(null); };
  return (
    <SettingsRow label={label} htmlFor={id} stack>
      <TextArea {...rest} id={id} value={draft ?? value} minRows={3} maxRows={8} maxLength={1500} counter onChange={(e) => setDraft(e.target.value)} onBlur={save} onSubmitShortcut={save}
        onKeyDown={(e: KeyboardEvent) => { if (e.key === "Escape" && draft !== null) { e.stopPropagation(); setDraft(null); } }} />
    </SettingsRow>
  );
}

const css = /* css */ `
.ax-settings-preferences-auto { display: grid; grid-template-columns: minmax(0, 1fr) 190px; gap: 16px; align-items: center; margin: 0 16px 12px; padding: 0 6px 0 14px; border-radius: 10px; background: var(--x-subtle); font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-settings-preferences-auto b { display: block; font-weight: 500; color: var(--x-ink); }
.ax-settings-preferences-auto > div { position: relative; height: 104px; overflow: hidden; } .ax-settings-preferences-auto > div > * { position: absolute; inset: 50% auto auto 50%; width: 320px; transform: translate(-50%, -50%) scale(.58); }
.ax-settings-preferences-tools { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.ax-settings-preferences-tool { display: flex; align-items: flex-start; gap: 10px; min-width: 0; padding: 12px; border-radius: 10px; background: var(--x-surface); box-shadow: var(--x-shadow); transition: box-shadow .18s, background-color .18s; } .ax-settings-preferences-tool > svg { flex: none; margin-top: 2px; color: var(--x-muted); }
button.ax-settings-preferences-tool:hover { background: var(--x-subtle); } .ax-settings-preferences-tool[aria-checked="true"] { box-shadow: 0 0 0 1.5px var(--x-blue); } .ax-settings-preferences-tool[aria-checked="true"] > svg { color: var(--x-blue); }
.ax-settings-preferences-tool > span { flex: 1; min-width: 0; } .ax-settings-preferences-tool b { display: block; font-weight: 500; } .ax-settings-preferences-tool small { display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); }
.ax-settings-preferences-tool > i { display: grid; place-items: center; width: 16px; height: 16px; flex: none; margin-top: 2px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--x-border2); } .ax-settings-preferences-tool[aria-checked="true"] > i { background: var(--x-blue); box-shadow: none; color: var(--x-surface); }
.ax-settings-preferences-memory { display: flex; align-items: center; gap: 12px; min-height: 42px; padding: 8px 10px 8px 16px; } .ax-settings-preferences-memory + .ax-settings-preferences-memory { border-top: .5px solid var(--x-border); } .ax-settings-preferences-memory > span:first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; } .ax-settings-preferences-memory time { flex: none; font-size: 12px; color: var(--x-muted); }
.ax-settings-preferences ul[data-off] :is(span, time) { color: var(--x-faint); }
.ax-settings-preferences-more { padding: 6px 8px; border-top: .5px solid var(--x-border); }
@container ax-shell-main (max-width: 600px) { .ax-settings-preferences-tools { grid-template-columns: minmax(0, 1fr); } .ax-settings-preferences-auto { grid-template-columns: minmax(0, 1fr); padding: 12px 14px; } }
`;
