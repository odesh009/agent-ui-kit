"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DropdownMenu, type DropdownMenuItem } from "./dropdown-menu";
import { AxButton, Icon, Live, Mark, Styles, cx, type IconName } from "../lib/core";

export type ChatModel = { id: string; name: string; logo?: ReactNode; description?: string };
export type ChatApp = { id: string; name: string; logo?: ReactNode };
export type ApprovalMode = "ask" | "auto" | "full";
export type ChatComposerProps = {
  placeholder?: string;
  models?: ChatModel[];
  /** Sample transcript shown word by word while recording – replace with your speech-to-text */
  dictation?: string;
  onSend?: (message: string, details: { model: string; plan: boolean; approval: ApprovalMode; folder: string | null; apps: string[] }) => void;
  onModelChange?: (model: ChatModel) => void;
  onAttach?: (item: string) => void;
  approval?: ApprovalMode;
  onApprovalChange?: (mode: ApprovalMode) => void;
  onLearnMore?: () => void;
  /** An empty list leaves the folder picker out */
  folders?: string[];
  folder?: string;
  onFolderChange?: (folder: string | null) => void;
  apps?: ChatApp[];
  connectedApps?: string[];
  onAppsChange?: (connected: string[]) => void;
  /** Your own last row in place of the folder and the apps */
  foot?: ReactNode;
  /** The gray layer with the folder and the apps */
  tray?: boolean;
  disabled?: boolean;
  className?: string;
};

export const defaultModels: ChatModel[] = [
  { id: "auto", name: "Auto", description: "Picks a model for each message" },
  { id: "claude-opus", name: "Claude Opus 5", description: "Hardest problems" },
  { id: "claude-sonnet", name: "Claude Sonnet 5", description: "Everyday work" },
  { id: "claude-haiku", name: "Claude Haiku 5", description: "Quick and light" },
  { id: "gpt-5", name: "GPT-5", description: "General purpose" },
];
export const defaultFolders = ["Website", "Q3 report", "Research"];
export const defaultApps: ChatApp[] = [{ id: "gmail", name: "Gmail" }, { id: "slack", name: "Slack" }, { id: "clickup", name: "ClickUp" }];

const MODES: Record<ApprovalMode, { label: string; description: string; icon: IconName }> = {
  ask: { label: "Request approval", description: "Asks before it changes anything", icon: "shield" },
  auto: { label: "Approve for me", description: "Only asks when something looks risky", icon: "bolt" },
  full: { label: "Full access", description: "Never asks – use with care", icon: "alert" },
};
const ATTACH: { id: string; label: string; icon: IconName }[] = [
  { id: "files", label: "Add files or photos", icon: "upload" }, { id: "claude", label: "Add from a chat", icon: "spark" }, { id: "folder", label: "Work in a folder", icon: "folder" },
  { id: "goal", label: "Set a goal", icon: "target" }, { id: "plan", label: "Plan mode", icon: "list" }, { id: "skill", label: "Use a skill", icon: "bolt" },
  { id: "draw", label: "Draw a sketch", icon: "pencil" }, { id: "documents", label: "Documents", icon: "file" }, { id: "pdf", label: "PDF", icon: "file" },
];

export function ChatComposer({
  placeholder = "Start by typing...", models = defaultModels, dictation = "Draft a short update for the team about the launch next week.", onSend, onModelChange, onAttach,
  approval = "ask", onApprovalChange, onLearnMore, folders = defaultFolders, folder: startFolder, onFolderChange, apps = defaultApps, connectedApps = ["gmail"], onAppsChange,
  foot, tray = true, disabled = false, className,
}: ChatComposerProps) {
  const [text, setText] = useState("");
  const [model, setModel] = useState<string | undefined>(models[0]?.id);
  const [mode, setMode] = useState<ApprovalMode>(approval);
  const [plan, setPlan] = useState(false);
  const [folder, setFolder] = useState<string | null>(startFolder ?? null);
  const [folderOpen, setFolderOpen] = useState(false);
  const [connected, setConnected] = useState(connectedApps);
  const [heard, setHeard] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const recording = heard !== null;
  const words = dictation.split(" ");
  const current = models.find((m) => m.id === model) ?? models[0];

  useEffect(() => setMode(approval), [approval]);
  useEffect(() => setFolder(startFolder ?? null), [startFolder]);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setHeard((n) => (n === null ? null : Math.min(n + 1, words.length))), 220);
    return () => clearInterval(timer);
  }, [recording, words.length]);

  const stop = (keep: boolean) => {
    if (keep && heard) setText((t) => `${t}${t && !/\s$/.test(t) ? " " : ""}${words.slice(0, heard).join(" ")}`);
    setHeard(null);
    setNote(keep ? "Dictation added" : "Recording discarded");
    requestAnimationFrame(() => area.current?.focus());
  };
  const send = () => {
    const message = text.trim();
    if (!message || disabled) return;
    onSend?.(message, { model: current?.id ?? "", plan, approval: mode, folder, apps: connected });
    setText("");
    setNote("Message sent");
  };
  const toggleApp = (app: ChatApp) => {
    const next = connected.includes(app.id) ? connected.filter((id) => id !== app.id) : [...connected, app.id];
    setConnected(next);
    setNote(`${app.name} ${next.includes(app.id) ? "connected" : "disconnected"}`);
    onAppsChange?.(next);
  };
  const appItems: DropdownMenuItem[] = apps.map((app) => ({ label: app.name, logo: <Mark name={app.name} size={16}>{app.logo}</Mark>, checked: connected.includes(app.id), type: "checkbox", keepOpen: true, onSelect: () => toggleApp(app) }));
  const showTray = tray && (foot !== undefined || folders.length > 0 || apps.length > 0);

  const attach: DropdownMenuItem[] = ATTACH.filter((a) => a.id !== "folder" || (tray && foot === undefined && folders.length > 0)).map((a) => ({
    label: a.label, icon: <Icon name={a.icon} />, divider: a.id === "goal" || a.id === "documents",
    ...(a.id === "plan" ? { checked: plan, type: "checkbox" as const } : {}),
    onSelect: () => {
      if (a.id === "plan") { setPlan(!plan); setNote(`Plan mode ${plan ? "off" : "on"}`); }
      if (a.id === "folder") setTimeout(() => setFolderOpen(true));
      onAttach?.(a.id);
    },
  }));
  // Without the tray the apps move in here
  if (!tray && appItems.length) attach.push({ label: "Connect apps", icon: <Icon name="link" />, divider: true, submenu: appItems });

  return (
    <div className={cx("ax ax-composer", className)} data-tray={showTray || undefined} data-disabled={disabled || undefined}>
      <Styles id="composer" css={css} />
      <div className="ax-composer__box" onClick={(e) => { if (e.target === e.currentTarget) area.current?.focus(); }}>
        {recording ? (
          <p className="ax-composer__heard" aria-hidden="true">{text && <span>{text} </span>}{words.slice(0, heard).map((w, i) => <span key={i} data-new={i >= heard! - 3 || undefined}>{w} </span>)}{heard === 0 && "Listening…"}</p>
        ) : (
          <textarea ref={area} rows={1} value={text} disabled={disabled} placeholder={placeholder} aria-label="Message" onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        )}
        <div className="ax-composer__bar" onKeyDown={(e) => { if (e.key === "Escape" && recording) stop(false); }}>
          <DropdownMenu items={attach} aria-label="Add to message" side="top" trigger={({ triggerProps }) => <button type="button" className="ax-btn" data-square aria-label="Add" disabled={disabled} {...triggerProps}><Icon name="plus" /></button>} />
          {plan && !recording && <button type="button" className="ax-composer__plan ax-in" onClick={() => setPlan(false)} aria-label="Turn plan mode off"><Icon name="list" size={14} /> Plan <Icon name="close" size={12} /></button>}
          {!recording && (
            <DropdownMenu aria-label="Approval" side="top" width={250}
              items={[...(Object.keys(MODES) as ApprovalMode[]).map((m) => ({ label: MODES[m].label, description: MODES[m].description, icon: <Icon name={MODES[m].icon} />, checked: mode === m, onSelect: () => { setMode(m); setNote(MODES[m].label); onApprovalChange?.(m); } })),
                ...(onLearnMore ? [{ label: "Learn more", divider: true, onSelect: onLearnMore }] : [])]}
              trigger={({ triggerProps }) => <button type="button" className="ax-btn ax-composer__mode" data-mode={mode} disabled={disabled} aria-label={`Approval: ${MODES[mode].label}`} {...triggerProps}><Icon key={mode} className="ax-in" name={MODES[mode].icon} size={14} /><span key={`${mode}l`} className="ax-in">{MODES[mode].label}</span></button>} />
          )}
          {recording && <div className="ax-composer__wave" aria-hidden="true">{Array.from({ length: 40 }, (_, i) => <i key={i} style={{ animationDelay: `${-((i * 173) % 900)}ms` }} />)}</div>}
          <span style={{ flex: recording ? 0 : 1 }} />
          {recording ? (
            <><AxButton square autoFocus aria-label="Discard recording" onClick={() => stop(false)}><Icon name="close" /></AxButton><AxButton square tone="primary" aria-label="Use recording" onClick={() => stop(true)}><Icon name="check" /></AxButton></>
          ) : (
            <>
              {current && <DropdownMenu align="end" side="top" aria-label="Model" width={230} items={models.map((m) => ({ label: m.name, description: m.description, logo: <Mark name={m.name} size={16}>{m.logo}</Mark>, checked: m.id === current.id, onSelect: () => { setModel(m.id); setNote(m.name); onModelChange?.(m); } }))}
                trigger={({ triggerProps }) => <button type="button" className="ax-btn" disabled={disabled} aria-label={`Model: ${current.name}`} {...triggerProps}><span className="ax-cut" style={{ maxWidth: 120 }}>{current.name}</span><Icon name="chevron" size={14} /></button>} />}
              {dictation && <AxButton square aria-label="Dictate" disabled={disabled} onClick={() => setHeard(0)}><Icon name="mic" /></AxButton>}
              <AxButton square tone="primary" aria-label="Send message" disabled={disabled || !text.trim()} onClick={send}><Icon name="up" /></AxButton>
            </>
          )}
        </div>
      </div>
      {showTray && (
        <div className="ax-composer__tray">
          {foot ?? (
            <>
              {folders.length > 0 && <DropdownMenu open={folderOpen} onOpenChange={setFolderOpen} aria-label="Folder"
                items={folders.map((f) => ({ label: f, icon: <Icon name="folder" />, checked: folder === f, onSelect: () => { const next = folder === f ? null : f; setFolder(next); setNote(next ? `Working in ${f}` : "No folder"); onFolderChange?.(next); } }))}
                trigger={({ triggerProps }) => <button type="button" className="ax-btn" title={folder ?? undefined} {...triggerProps}><Icon name="folder" size={14} /><span className="ax-cut" style={{ maxWidth: 180 }}>{folder ?? "Work in a folder"}</span></button>} />}
              <span style={{ flex: 1 }} />
              {apps.length > 0 && <DropdownMenu align="end" aria-label="Apps" items={appItems} trigger={({ triggerProps }) => <button type="button" className="ax-btn" {...triggerProps}>Connect apps<span className="ax-composer__marks">{apps.slice(0, 3).map((a) => <span key={a.id} data-on={connected.includes(a.id) || undefined}><Mark name={a.name} size={18}>{a.logo}</Mark></span>)}</span></button>} />}
            </>
          )}
        </div>
      )}
      <Live>{note}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-composer { position: relative; container-type: inline-size; width: 100%; max-width: 560px; border-radius: calc(var(--x-rl) + 4px); }
.ax-composer[data-tray] { background: var(--x-subtle); }
.ax-composer[data-disabled] { opacity: .6; }
.ax-composer__box { padding: 12px 10px 10px; border-radius: calc(var(--x-rl) + 4px); background: var(--x-surface); box-shadow: var(--x-shadow); cursor: text; transition: box-shadow .16s; }
.ax-composer__box:focus-within { box-shadow: 0 0 0 1px var(--x-border2), 0 2px 8px rgba(0,0,0,.05); }
.ax-composer textarea { display: block; width: 100%; resize: none; padding: 2px 6px; min-height: 44px; }
.ax-composer__heard { padding: 2px 6px; min-height: 44px; }
.ax-composer__heard [data-new], .ax-composer__heard:not(:has(span)) { color: var(--x-faint); }
.ax-composer__bar { display: flex; align-items: center; gap: 4px; margin-top: 8px; }
.ax-composer__plan { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border-radius: 99px; font-size: 12px; font-weight: 500; color: var(--x-blue); background: color-mix(in srgb, var(--x-blue) 11%, transparent); }
.ax .ax-composer__mode[data-mode="full"] { color: var(--x-danger); }
.ax-composer__wave { flex: 1; display: flex; align-items: center; justify-content: flex-end; gap: 3px; height: 20px; overflow: hidden; }
.ax-composer__wave i { width: 2px; height: 14px; flex: none; border-radius: 1px; background: var(--x-muted); animation: ax-wave .9s ease-in-out infinite alternate; }
@keyframes ax-wave { from { transform: scaleY(.15); opacity: .4; } }
.ax-composer__tray { display: flex; align-items: center; padding: 5px 8px; }
.ax-composer__marks { display: flex; }
.ax-composer__marks > span { margin-left: -4px; border-radius: 6px; background: var(--x-surface); box-shadow: 0 0 0 1.5px var(--x-subtle); filter: grayscale(1); opacity: .6; }
.ax-composer__marks > [data-on] { filter: none; opacity: 1; }
@container (max-width: 400px) { .ax-composer__mode > span { display: none; } }
`;
