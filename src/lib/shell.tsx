import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type SVGProps,
} from "react";
import { Avatar } from "../components/avatar";
import { ContextMenu, type ContextMenuItem } from "../components/context-menu";
import { DropdownMenu, type DropdownMenuItem } from "../components/dropdown-menu";
import { EmptyState } from "../components/empty-state";
import { SegmentedControl } from "../components/segmented-control";
import { Loading, Skeleton } from "../components/skeleton";
import { Spinner } from "../components/spinner";
import { TextField, type TextFieldProps } from "../components/text-field";
import { Toaster, toast, type ToastOptions } from "../components/toaster";
import { Tooltip } from "../components/tooltip";
import { AgentStyles, clamp } from "./agent";
import { ArtifactView, FileGlyph, useRove, type ShellArtifact } from "./artifacts";
import { cx, Icon, Live, Mark, moveIndex, Styles, useLatest, useWidth, type IconName } from "./core";

/* The frame and the page parts every screen is made of. How to use them: docs/SHELL.md */

export { ArtifactView, EmptyState, FileGlyph, Loading, Skeleton, Spinner, useRove };
export type { ShellArtifact };

/* ---------- Icons ---------- */

const PATHS = {
  chat: "M20 12a7.500 7.500 0 01-11 6.600L4 20l1.400-4.500A7.500 7.500 0 1120 12z", inbox: "M4 13l2.500-8h11L20 13v6H4zM4 13h5l1.500 2.500h3L15 13h5",
  tasks: "M4 6l1.500 1.500L8 4.500M4 15l1.500 1.500L8 13.500M12 6h8M12 15h8", agents: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z", activity: "M3 12h4l3-7 4 14 3-7h4",
  chart: "M5 20V11M12 20V4M19 20v-6", memory: "M12 7c4.400 0 8-1.100 8-2.500S16.400 2 12 2 4 3.100 4 4.500 7.600 7 12 7zM4 4.500v15C4 20.900 7.600 22 12 22s8-1.100 8-2.500v-15M4 12c0 1.400 3.600 2.500 8 2.500s8-1.100 8-2.500",
  skills: "M9 4h6v4h4v6h-4v6H9v-6H5V8h4z", clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2", board: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v11h-4z", mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  building: "M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3", plug: "M9 3v5M15 3v5M7 8h10v3a5 5 0 01-10 0zM12 16v5", flow: "M4 5h6v5H4zM14 14h6v5h-6zM10 7.500h4a3 3 0 013 3V14",
  bell: "M6 16V11a6 6 0 0112 0v5l1.500 2h-15zM10 21h4", card: "M3 6h18v12H3zM3 10h18M7 15h3", users: "M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM3 19c.5-3 3-4.500 6-4.500s5.500 1.500 6 4.500M16 4.500a3.500 3.500 0 010 6.500M18 14.500c1.700.7 2.700 2.300 3 4.500",
  sidebar: "M4 5h16v14H4zM9.500 5v14", panel: "M4 5h16v14H4zM14.500 5v14", more: "M5 12h.01M12 12h.01M19 12h.01", pin: "M9 4h6l-1 6 3 3v1H7v-1l3-3zM12 14v6", share: "M12 15V4M8 8l4-4 4 4M5 13v6h14v-6", archive: "M4 5h16v4H4zM6 9v10h12V9M10 13h4", logout: "M10 5H5v14h5M15 8l4 4-4 4M19 12H9",
  help: "M12 21a9 9 0 100-18 9 9 0 000 18zM9.500 9.500a2.500 2.500 0 115 0c0 1.700-2.500 2-2.500 3.500M12 16.500v.01", sun: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400", terminal: "M4 5h16v14H4zM7.500 9.500L10 12l-2.500 2.500M12.500 15H16", dot: "M12 14a2 2 0 100-4 2 2 0 000 4z",
} as const;
export type ShellIconName = keyof typeof PATHS | IconName;
/** The icons of the sidebar and of core.tsx, by name */
export const ShellIcon = ({ name, size = 16, ...rest }: { name: ShellIconName; size?: number } & SVGProps<SVGSVGElement>) =>
  !(name in PATHS) ? <Icon name={name as IconName} size={size} {...rest} /> : (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={name === "more" || name === "dot" ? 2.5 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}><path d={PATHS[name as keyof typeof PATHS]} /></svg>
  );
const glyph = (icon: ReactNode) => (typeof icon === "string" ? <ShellIcon name={icon as ShellIconName} /> : icon);

/* ---------- Types ---------- */

export type ShellUser = { name: string; avatar?: string; email?: string };
export type ShellNavItem = { label: string; /** A ShellIconName or your own 16px node */ icon?: ShellIconName | ReactNode; /** Waiting items */ count?: number; /** What onNavigate gets instead of the label */ to?: string };
export type ShellGroup = { label: string; items: ShellNavItem[] };
export type ShellChat = { id: string; title: string; /** The project it belongs to */ folder?: string; pinned?: boolean; unread?: boolean; /** Works right now */ running?: boolean };
export type ShellChatAction = "share" | "copy" | "window" | "archive";
export type ShellSize = { default?: number; min?: number; max?: number };
export type ShellLayout = "inset" | "flat" | "floating" | "island";
export type ShellHeader = { title: ReactNode; actions?: ReactNode };

export type WorkspaceTool = { id: string; label: string; icon?: ShellIconName | ReactNode; shortcut?: string };
export type WorkspaceSource = { id: string; title: string; /** The line under its name */ source?: string; mark?: ReactNode; /** File name of the artifact it opens */ artifact?: string };
export type NewTabOptions = { tools?: WorkspaceTool[]; sources?: WorkspaceSource[]; /** A tool's or a source's id, or what was typed into the address field */ onOpen?: (id: string) => void };
export type WorkAreaTab = {
  id: string;
  title: string;
  /** Shown in the tab instead of the title */
  label?: ReactNode;
  icon?: ShellIconName | ReactNode;
  count?: number;
  content: ReactNode;
} | { artifact: string; from?: string };
export type WorkAreaOptions = {
  /** Your own tabs and artifacts */
  tabs?: WorkAreaTab[];
  /** Ids (or file names) open at the start and after the last tab was closed; "new" is a New tab. Default: every tab, or one New tab */
  defaultTabs?: string[];
  /** When the start differs from defaultTabs */
  initialTabs?: string[];
  /** Open at the start. Default true */
  defaultOpen?: boolean;
  /** Content by file name */
  artifacts?: Record<string, ShellArtifact>;
  onOpenArtifact?: (name: string, from?: string) => void;
  onArtifactChange?: (name: string, artifact: ShellArtifact) => void;
  /** What a New tab offers; false for no New tabs */
  newTab?: NewTabOptions | false;
};
type TabRef = { id: string; kind: "own" | "file" | "new"; name?: string; from?: string };
type AreaState = { tabs: TabRef[]; active: string | null; open: boolean; /** Counts New tabs */ n: number; /** Grows when something asks to be seen, so a narrow screen brings the drawer */ nudge: number };
export type WorkArea = {
  /** Brings an artifact's tab to the front; `from` is the line under its name */
  open: (name: string, from?: string, replace?: string) => void;
  /** Brings one of your own tabs to the front, opening it when it was closed */
  show: (id: string) => void;
  openNew: () => void;
  /** An artifact with every change made to it */
  artifact: (name: string) => ShellArtifact | undefined;
  change: (name: string, artifact: ShellArtifact) => void;
  /** Closes tabs */
  close: (...ids: string[]) => void;
  setOpen: (open: boolean) => void;
  isOpen: boolean;
  /** The id of the tab in front: your own id, "file:<name>" or "new:<n>" */
  active: string | null;
  tabs: TabRef[];
  options: WorkAreaOptions;
  nudge: number;
};

/* ---------- Work area state ---------- */

const refOf = (tab: WorkAreaTab): TabRef => ("artifact" in tab ? { id: `file:${tab.artifact}`, kind: "file", name: tab.artifact, from: tab.from } : { id: tab.id, kind: "own" });
function startTabs(options: WorkAreaOptions, n: number, first = false): Pick<AreaState, "tabs" | "active" | "n"> {
  const own = (options.tabs ?? []).map(refOf);
  const ids = (first ? options.initialTabs : undefined) ?? options.defaultTabs ?? (own.length ? own.map((t) => t.id) : ["new"]);
  const tabs: TabRef[] = [];
  for (const id of ids) {
    const tab: TabRef | undefined = id === "new" ? (options.newTab === false ? undefined : { id: `new:${++n}`, kind: "new" }) : own.find((t) => t.id === id || t.name === id) ?? (options.artifacts && Object.hasOwn(options.artifacts, id) ? { id: `file:${id}`, kind: "file", name: id } : undefined);
    if (tab && !tabs.some((t) => t.id === tab.id)) tabs.push(tab);
  }
  return { tabs, active: tabs[0]?.id ?? null, n };
}
type AreaAction = { type: "put"; tab: TabRef; replace?: string } | { type: "new" } | { type: "close"; ids: string[] } | { type: "open"; open: boolean; options: WorkAreaOptions };
/** Every change of the work area's tabs */
export function workAreaReducer(state: AreaState, action: AreaAction): AreaState {
  const { tabs } = state;
  switch (action.type) {
    case "put": {
      const known = tabs.some((t) => t.id === action.tab.id);
      const at = tabs.findIndex((t) => t.id === action.replace);
      const next = known ? tabs.filter((t, i) => i !== at || t.id === action.tab.id).map((t) => (t.id === action.tab.id && action.tab.from ? action.tab : t)) : at >= 0 ? tabs.with(at, action.tab) : action.tab.kind === "own" ? [action.tab, ...tabs] : [...tabs, action.tab];
      return { ...state, tabs: next, active: action.tab.id, open: true, nudge: state.nudge + 1 };
    }
    case "new": {
      const tab: TabRef = { id: `new:${state.n + 1}`, kind: "new" };
      return { tabs: [...tabs, tab], active: tab.id, open: true, n: state.n + 1, nudge: state.nudge + 1 };
    }
    case "close": {
      const next = tabs.filter((t) => !action.ids.includes(t.id));
      if (next.length === tabs.length) return state;
      const at = tabs.findIndex((t) => t.id === state.active);
      // The neighbour on the right comes to the front, or the one on the left at the end
      const active = next.some((t) => t.id === state.active) ? state.active : (tabs.slice(at + 1).find((t) => next.includes(t)) ?? tabs.slice(0, at).reverse().find((t) => next.includes(t)))?.id ?? null;
      return { ...state, tabs: next, active, open: next.length > 0 && state.open };
    }
    case "open":
      return { ...state, ...(action.open && !tabs.length ? startTabs(action.options, state.n) : null), open: action.open };
  }
}

/** The work area's state: which tabs are open, the one in front, and every change to an artifact */
export function useWorkArea(options: WorkAreaOptions = {}): WorkArea {
  const latest = useLatest(options);
  const [state, send] = useReducer(workAreaReducer, options, (o): AreaState => { const start = startTabs(o, 0, true); return { ...start, open: (o.defaultOpen ?? true) && start.tabs.length > 0, nudge: 0 }; });
  const [edits, setEdits] = useState<Record<string, ShellArtifact>>({});
  const open = useCallback((name: string, from?: string, replace?: string) => {
    send({ type: "put", tab: { id: `file:${name}`, kind: "file", name, from }, replace });
    latest.current.onOpenArtifact?.(name, from);
  }, [latest]);
  const show = useCallback((id: string) => {
    const known = id.includes(":") && /^(file|new):/.test(id);
    send({ type: "put", tab: { id, kind: known ? (id.startsWith("file:") ? "file" : "new") : "own", ...(id.startsWith("file:") && { name: id.slice(5) }) } });
  }, []);
  const change = useCallback((name: string, artifact: ShellArtifact) => { setEdits((all) => ({ ...all, [name]: artifact })); latest.current.onArtifactChange?.(name, artifact); }, [latest]);
  const setOpen = useCallback((next: boolean) => send({ type: "open", open: next, options: latest.current }), [latest]);
  const openNew = useCallback(() => send({ type: "new" }), []);
  const close = useCallback((...ids: string[]) => send({ type: "close", ids }), []);
  const artifact = (name: string) => edits[name] ?? (options.artifacts && Object.hasOwn(options.artifacts, name) ? options.artifacts[name] : undefined);
  // An own tab that is no longer passed doesn't show
  const tabs = state.tabs.filter((t) => t.kind !== "own" || options.tabs?.some((o) => "id" in o && o.id === t.id));
  const active = tabs.some((t) => t.id === state.active) ? state.active : tabs[0]?.id ?? null;
  return { open, show, openNew, artifact, change, close, setOpen, isOpen: state.open && tabs.length > 0, active, tabs, options, nudge: state.nudge };
}

/* ---------- Context ---------- */

export type ShellNotify = ((title: ReactNode, options?: ToastOptions & { kind?: "success" | "error" | "info" }) => void) & { id: string };
/** Toasts inside the shell: `const notify = useNotify()`, pass it to the shell, then `notify("Saved")` */
export function useNotify(): ShellNotify {
  const id = useId();
  return useMemo(() => Object.assign((title: ReactNode, { kind, ...options }: ToastOptions & { kind?: "success" | "error" | "info" } = {}) => { (kind ? toast[kind] : toast)(title, { ...options, toaster: id }); }, { id }), [id]);
}

type ShellState = { workArea: WorkArea | null; /** Under 900px: the sidebar and the work area are drawers */ narrow: boolean; navigate: (label: string) => void; notify: ShellNotify; openSidebar: () => void };
const ShellContext = createContext<ShellState | null>(null);
/** What a part inside the shell may need. Null outside of one */
export const useShell = () => useContext(ShellContext);
/** The work area from anywhere inside the page */
export const useShellWorkArea = () => useContext(ShellContext)?.workArea ?? null;

/* ---------- Resizer ---------- */

export type ShellResizerProps = {
  value: number;
  min: number;
  max: number;
  /** Double-click goes back to it */
  initial: number;
  onChange: (value: number) => void;
  /** e.g. "Resize sidebar" */
  label: string;
  /** The side of the area the handle sits on: "right" grows to the right (default), "left" to the left */
  side?: "left" | "right";
  className?: string;
};
/** A focusable edge: drag, arrows (Shift for bigger steps), Home, End, double-click. Put it inside a positioned box */
export function ShellResizer({ value, min, max, initial, onChange, label, side = "right", className }: ShellResizerProps) {
  const drag = useRef<{ x: number; from: number } | null>(null);
  const [active, setActive] = useState(false);
  const sign = side === "right" ? 1 : -1;
  const set = (next: number) => { const to = Math.round(clamp(next, min, max)); if (to !== value) onChange(to); };
  const end = () => { drag.current = null; setActive(false); };
  return (
    <div role="separator" tabIndex={0} aria-orientation="vertical" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={min} aria-valuemax={max}
      className={cx("ax-shell-resizer", className)} data-side={side} data-active={active || undefined}
      onPointerDown={(e: PointerEvent<HTMLDivElement>) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, from: value }; setActive(true); }}
      onPointerMove={(e) => { if (drag.current) set(drag.current.from + (e.clientX - drag.current.x) * sign); }}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onDoubleClick={() => set(initial)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 40 : 8;
        const to = e.key === "ArrowRight" ? value + step * sign : e.key === "ArrowLeft" ? value - step * sign : e.key === "Home" ? min : e.key === "End" ? max : null;
        if (to === null) return;
        e.preventDefault(); e.stopPropagation(); set(to);
      }} />
  );
}

/* ---------- Sidebar ---------- */

/** The menu of the agent screens. Pass the counts you know, e.g. agentNav({ Inbox: 5 }) */
export const agentNav = (counts: Record<string, number | undefined> = {}): ShellNavItem[] =>
  ([["Thread", "chat"], ["Inbox", "inbox"], ["Tasks", "tasks"], ["Agents", "agents"], ["Schedules", "clock"], ["Activity", "activity"], ["Usage", "chart"], ["Skills", "skills"], ["Memory", "memory"], ["Permissions", "shield"]] as const).map(([label, icon]) => ({ label, icon, count: counts[label] }));
/** The menu of the other app screens */
export const appNav: ShellNavItem[] = [{ label: "New chat", icon: "pencil" }, { label: "Home", icon: "home" }, { label: "Mail", icon: "mail" }, { label: "Calendar", icon: "calendar" }, { label: "CRM", icon: "building" }, { label: "Board", icon: "board" }, { label: "Files", icon: "folder" }, { label: "Workflows", icon: "flow" }, { label: "Analytics", icon: "chart" }, { label: "Integrations", icon: "plug" }];
const DEFAULT_NAV: ShellNavItem[] = [{ label: "New chat", icon: "pencil" }, { label: "Folders", icon: "folder" }, { label: "Integrations", icon: "plug" }];

/** A list of sidebar buttons – the shell's own menu, or a custom sidebar's */
export function ShellNav({ items, active, onNavigate, label, rail }: { items: ShellNavItem[]; active?: string; onNavigate: (label: string) => void; /** Shown over the list */ label?: string; /** Icons only */ rail?: boolean }) {
  const root = useRef<HTMLDivElement>(null), id = useId();
  return (
    <div className="ax-shell-group" ref={root} onKeyDown={useRove(root, "y")}>
      {label && !rail && <h3 id={id} className="ax-shell-label">{label}</h3>}
      <ul aria-labelledby={label && !rail ? id : undefined}>
        {items.map((item, i) => (
          <li key={`${item.label}${i}`}>
            <Tooltip content={item.label} side="right" disabled={!rail}>
              <button type="button" className="ax-shell-item" data-rove aria-label={rail || item.count ? `${item.label}${item.count ? `, ${item.count}` : ""}` : undefined} aria-current={item.label === active ? "page" : undefined} onClick={() => onNavigate(item.to ?? item.label)}>
                {item.icon ? glyph(item.icon) : <Mark name={item.label} size={16} />}
                {!rail && <span className="ax-cut">{item.label}</span>}
                {!!item.count && <span className="ax-shell-count ax-num">{rail ? "" : item.count}</span>}
              </button>
            </Tooltip>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ShellChats({ chats: given, projects = [], active, onOpen, onChange, onAction }: { chats: ShellChat[]; projects?: string[]; active?: string; onOpen: (chat: ShellChat) => void; onChange?: (chats: ShellChat[]) => void; onAction?: (action: ShellChatAction, chat: ShellChat) => void }) {
  // Follows the prop when its content changes and keeps its own changes in between
  const key = JSON.stringify(given);
  const [own, setOwn] = useState({ key, list: given });
  if (own.key !== key) setOwn({ key, list: given });
  const chats = own.key === key ? own.list : given;
  const [closed, setClosed] = useState<string[]>([]);
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  const [drop, setDrop] = useState<string | null>(null);
  const dragged = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const rove = useRove(root, "y");
  const update = (list: ShellChat[]) => { setOwn({ key, list }); onChange?.(list); };
  const patch = (id: string, change: Partial<ShellChat>) => update(chats.map((c) => (c.id === id ? { ...c, ...change } : c)));
  const sections = [
    { id: "pinned", label: "Pinned", folder: false, list: chats.filter((c) => c.pinned) },
    ...projects.map((p) => ({ id: `project:${p}`, label: p, folder: true, list: chats.filter((c) => !c.pinned && c.folder === p) })),
    { id: "chats", label: "Chats", folder: false, list: chats.filter((c) => !c.pinned && !projects.includes(c.folder ?? "")) },
  ].filter((s) => s.folder || s.list.length || s.id === "chats");
  const place = (section: string): Partial<ShellChat> => (section === "pinned" ? { pinned: true } : { pinned: false, folder: section.startsWith("project:") ? section.slice(8) : undefined });
  const onDrop = (e: DragEvent, section: string, before?: string) => {
    e.preventDefault(); e.stopPropagation();
    const id = dragged.current, chat = chats.find((c) => c.id === id);
    setDrop(null);
    if (!chat || before === id) return;
    const rest = chats.filter((c) => c.id !== id), at = before ? rest.findIndex((c) => c.id === before) : rest.length;
    update(rest.toSpliced(at, 0, { ...chat, ...place(section) }));
  };
  const over = (e: DragEvent, target: string) => { if (!dragged.current) return; e.preventDefault(); e.stopPropagation(); if (drop !== target) setDrop(target); };
  const swap = (list: ShellChat[], chat: ShellChat, by: number) => { const other = list[list.indexOf(chat) + by]; if (other) update(chats.map((c) => (c.id === chat.id ? other : c.id === other.id ? chat : c))); };
  const finish = (save: boolean) => { if (save && renaming?.text.trim()) patch(renaming.id, { title: renaming.text.trim() }); setRenaming(null); };
  const actions = (chat: ShellChat, list: ShellChat[]): DropdownMenuItem[] => [
    { label: "Rename", icon: <Icon name="pencil" />, onSelect: () => setRenaming({ id: chat.id, text: chat.title }) },
    { label: chat.pinned ? "Unpin" : "Pin", icon: <ShellIcon name="pin" />, onSelect: () => patch(chat.id, { pinned: !chat.pinned }) },
    { label: chat.unread ? "Mark as read" : "Mark as unread", icon: <ShellIcon name="dot" />, onSelect: () => patch(chat.id, { unread: !chat.unread }) },
    ...(projects.length ? [{ label: "Move to project", icon: <Icon name="folder" />, submenu: [...projects.map((p) => ({ label: p, checked: chat.folder === p, onSelect: () => patch(chat.id, { folder: p }) })), { label: "No project", checked: !chat.folder, onSelect: () => patch(chat.id, { folder: undefined }) }] }] : []),
    { label: "Move up", icon: <Icon name="up" />, disabled: list[0]?.id === chat.id, onSelect: () => swap(list, chat, -1) },
    { label: "Move down", icon: <Icon name="up" style={{ rotate: "180deg" }} />, disabled: list.at(-1)?.id === chat.id, onSelect: () => swap(list, chat, 1) },
    { label: "Share", icon: <ShellIcon name="share" />, divider: true, onSelect: () => onAction?.("share", chat) },
    { label: "Copy link", icon: <Icon name="link" />, onSelect: () => onAction?.("copy", chat) },
    { label: "Open in new window", icon: <Icon name="external" />, onSelect: () => onAction?.("window", chat) },
    { label: "Archive", icon: <ShellIcon name="archive" />, divider: true, onSelect: () => { update(chats.filter((c) => c.id !== chat.id)); onAction?.("archive", chat); } },
  ];
  return (
    <div ref={root} onKeyDown={rove} onDragEnd={() => { dragged.current = null; setDrop(null); }}>
      {sections.map((s) => {
        const open = !s.folder || !closed.includes(s.label);
        return (
          <div key={s.id} className="ax-shell-group" data-drop={drop === s.id || undefined} onDragOver={(e) => over(e, s.id)} onDrop={(e) => onDrop(e, s.id)}>
            {s.folder ? <button type="button" className="ax-shell-item" data-rove aria-expanded={open} onClick={() => setClosed(open ? [...closed, s.label] : closed.filter((l) => l !== s.label))}><Icon name="folder" /><span className="ax-cut">{s.label}</span><Icon name="right" size={12} className="ax-shell-turn" /></button>
              : <h3 className="ax-shell-label">{s.label}</h3>}
            {open && (
              <ul data-inside={s.folder || undefined}>
                {s.list.map((chat) => (
                  <li key={chat.id} className="ax-shell-chat" data-drop={drop === chat.id || undefined} draggable={!renaming} onDragStart={(e) => { dragged.current = chat.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", chat.title); }} onDragOver={(e) => over(e, chat.id)} onDrop={(e) => onDrop(e, s.id, chat.id)}>
                    {renaming?.id === chat.id ? <input autoFocus aria-label={`New name for ${chat.title}`} value={renaming.text} onFocus={(e) => e.target.select()} onChange={(e) => setRenaming({ ...renaming, text: e.target.value })} onBlur={() => finish(true)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); }} /> : <>
                      <button type="button" className="ax-shell-item" data-rove data-unread={chat.unread || undefined} aria-current={chat.id === active || chat.title === active ? "page" : undefined} onClick={() => { if (chat.unread) setOwn({ key, list: chats.map((c) => (c.id === chat.id ? { ...c, unread: false } : c)) }); onOpen(chat); }}>
                        <span className="ax-cut">{chat.title}</span>
                        {chat.running ? <><Spinner size={12} /><span className="ax-sr">running</span></> : chat.unread && <><i className="ax-shell-dot" /><span className="ax-sr">unread</span></>}
                      </button>
                      <span className="ax-shell-more">
                        <button type="button" aria-label={`${chat.pinned ? "Unpin" : "Pin"} ${chat.title}`} onClick={() => patch(chat.id, { pinned: !chat.pinned })}><ShellIcon name="pin" size={14} /></button>
                        <DropdownMenu aria-label={`Actions for ${chat.title}`} items={actions(chat, s.list)} trigger={({ triggerProps }) => <button type="button" aria-label={`More for ${chat.title}`} {...triggerProps}><ShellIcon name="more" size={14} /></button>} />
                      </span></>}
                  </li>
                ))}
                {!s.list.length && <li className="ax-shell-none">{s.folder ? "No chats in here" : "No chats yet"}</li>}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

const LANGUAGES = ["English", "Deutsch", "Français", "Español"];
function Account({ user, rail, onNavigate, onPreference }: { user: ShellUser; rail: boolean; onNavigate: (label: string) => void; onPreference?: AppShellProps["onPreference"] }) {
  const [language, setLanguage] = useState("English");
  const [look, setLook] = useState("System");
  const to = (label: string, icon: ShellIconName, divider?: boolean): DropdownMenuItem => ({ label, icon: <ShellIcon name={icon} />, divider, onSelect: () => onNavigate(label) });
  return (
    <DropdownMenu side="top" width={232} aria-label="Account" className="ax-shell-account"
      header={<div className="ax-shell-who"><Avatar name={user.name} src={user.avatar} size={32} aria-hidden="true" /><span><b className="ax-cut">{user.name}</b>{user.email && <small className="ax-cut">{user.email}</small>}</span></div>}
      items={[
        { label: "Language", icon: <Icon name="globe" />, submenu: LANGUAGES.map((l) => ({ label: l, checked: l === language, onSelect: () => { setLanguage(l); onPreference?.("language", l); } })) },
        { label: "Appearance", icon: <ShellIcon name="sun" />, submenu: ["System", "Light", "Dark"].map((l) => ({ label: l, checked: l === look, onSelect: () => { setLook(l); onPreference?.("appearance", l.toLowerCase()); } })) },
        to("Integrations", "plug", true), to("Settings", "settings"), to("Apps", "agents"), to("Changelog", "list", true), to("Help", "help"), to("Log out", "logout", true),
      ]}
      trigger={({ triggerProps }) => <button type="button" className="ax-shell-item" aria-label={`Account: ${user.name}`} {...triggerProps}><Avatar name={user.name} src={user.avatar} size={20} aria-hidden="true" />{!rail && <span className="ax-cut">{user.name}</span>}</button>} />
  );
}

/* ---------- Work area ---------- */

function NewTab({ id, area }: { id: string; area: WorkArea }) {
  const { tools = [{ id: "terminal", label: "Terminal", icon: "terminal", shortcut: "⌃`" }, { id: "browser", label: "Browser", icon: "globe" }, { id: "notes", label: "Notes", icon: "pencil" }], sources = [], onOpen } = area.options.newTab || {};
  const [text, setText] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const go = (what: string) => { if (area.artifact(what)) area.open(what, undefined, id); else onOpen?.(what); };
  return (
    <div className="ax-shell-newtab" ref={root} onKeyDown={useRove(root, "y")}>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) go(text.trim()); }}><Icon name="search" size={14} /><input aria-label="Search or enter an address" placeholder="Search or enter an address" value={text} onChange={(e) => setText(e.target.value)} /></form>
      {tools.length > 0 && <><h3 className="ax-shell-label">Tools</h3><ul>{tools.map((t) => <li key={t.id}><button type="button" className="ax-shell-item" data-rove onClick={() => onOpen?.(t.id)}>{glyph(t.icon ?? "dot")}<span className="ax-cut">{t.label}</span>{t.shortcut && <kbd className="ax-kbd">{t.shortcut}</kbd>}</button></li>)}</ul></>}
      {sources.length > 0 && <><h3 className="ax-shell-label">Suggested</h3><ul>{sources.map((s) => (
        <li key={s.id}><button type="button" className="ax-shell-item" data-two data-rove onClick={() => { if (s.artifact) area.open(s.artifact, s.source, id); onOpen?.(s.id); }}>{s.mark ?? <FileGlyph name={s.artifact ?? s.title} artifact={s.artifact ? area.artifact(s.artifact) : undefined} />}<span><b className="ax-cut">{s.title}</b>{s.source && <small className="ax-cut">{s.source}</small>}</span></button></li>
      ))}</ul></>}
    </div>
  );
}

function WorkAreaPanel({ area, title, onFold }: { area: WorkArea; title: string; onFold: (focus: boolean) => void }) {
  const uid = useId();
  const strip = useRef<HTMLDivElement>(null);
  const focusNext = useRef(false);
  const seen = useRef(new Set<string>());
  if (area.active) seen.current.add(area.active);
  const { tabs, active } = area;
  const about = (t: TabRef) => { const own = t.kind === "own" ? area.options.tabs?.find((o) => "id" in o && o.id === t.id) : undefined; return own && "id" in own ? own : { title: t.kind === "new" ? "New tab" : t.name!, label: undefined, icon: undefined, count: undefined, content: null }; };

  useEffect(() => {
    const tab = strip.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    // Only the strip scrolls – scrollIntoView would also move the frame around a closed drawer
    const box = strip.current, own = tab?.parentElement;
    if (box && own) { const left = own.offsetLeft - box.offsetLeft; if (left < box.scrollLeft) box.scrollLeft = left; else if (left + own.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = left + own.offsetWidth - box.clientWidth; }
    if (!focusNext.current) return;
    focusNext.current = false;
    tab?.focus({ preventScroll: true });
  }, [active, tabs.length]);
  const close = (ids: string[], focus = true) => {
    if (ids.length >= tabs.length) { area.close(...ids); onFold(true); return; }
    focusNext.current = focus;
    area.close(...ids);
  };
  const key = (e: KeyboardEvent, t: TabRef, i: number) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); return close([t.id]); }
    if (/Up|Down/.test(e.key)) return;
    const to = moveIndex(e.key, i, tabs.length);
    if (to === null) return;
    e.preventDefault();
    if (to !== i) { focusNext.current = true; area.show(tabs[to].id); }
  };
  const menu = (target: HTMLElement): ContextMenuItem[] => {
    const id = target.closest<HTMLElement>("[data-tab]")?.dataset.tab, at = tabs.findIndex((t) => t.id === id);
    if (at < 0) return [];
    const ids = tabs.map((t) => t.id);
    return [
      { label: "Close", icon: <Icon name="close" />, shortcut: "⌫", onSelect: () => close([id!]) },
      { label: "Close others", icon: <ShellIcon name="panel" />, disabled: tabs.length < 2, onSelect: () => close(ids.filter((x) => x !== id)) },
      { label: "Close tabs to the right", icon: <Icon name="right" />, disabled: at === tabs.length - 1, onSelect: () => close(ids.slice(at + 1)) },
      { label: "Close all", icon: <Icon name="trash" />, divider: true, onSelect: () => close(ids) },
    ];
  };
  return (
    <>
      <div className="ax-shell-bar ax-shell-tabbar">
        <ContextMenu aria-label="Tab actions" items={menu}>
          <div className="ax-shell-tabs" role="tablist" aria-label={title} ref={strip}>
            {tabs.map((t, i) => {
              const a = about(t), on = t.id === active;
              return (
                <div key={t.id} className="ax-shell-tab" role="presentation" data-tab={t.id} data-on={on || undefined}>
                  <button type="button" role="tab" id={`${uid}-tab-${t.id}`} aria-selected={on} aria-controls={on ? `${uid}-panel-${t.id}` : undefined} tabIndex={on ? 0 : -1} title={a.title} onClick={() => area.show(t.id)} onKeyDown={(e) => key(e, t, i)}>
                    {a.icon ? glyph(a.icon) : t.kind === "file" ? <FileGlyph name={t.name!} artifact={area.artifact(t.name!)} size={14} /> : null}
                    <span>{a.label ?? a.title}</span>{!!a.count && <em className="ax-num">{a.count}</em>}
                  </button>
                  <button type="button" className="ax-shell-x" tabIndex={-1} aria-label={`Close ${a.title}`} onClick={() => close([t.id])}><Icon name="close" size={12} /></button>
                </div>
              );
            })}
          </div>
        </ContextMenu>
        {area.options.newTab !== false && <Tooltip content="New tab" side="bottom"><button type="button" className="ax-shell-icon" aria-label="New tab" onClick={() => { focusNext.current = true; area.openNew(); }}><Icon name="plus" /></button></Tooltip>}
        <span className="ax-shell-space" />
        <Tooltip content={`Close ${title}`} side="bottom"><button type="button" className="ax-shell-icon" aria-label={`Close ${title}`} onClick={() => onFold(true)}><ShellIcon name="panel" /></button></Tooltip>
      </div>
      {tabs.filter((t) => seen.current.has(t.id)).map((t) => (
        <div key={t.id} role="tabpanel" id={`${uid}-panel-${t.id}`} aria-labelledby={`${uid}-tab-${t.id}`} className="ax-shell-tabpanel" hidden={t.id !== active}>
          {t.kind === "new" ? <NewTab id={t.id} area={area} /> : t.kind === "file" ? (
            <>{t.from && <p className="ax-shell-from ax-cut">{t.from}</p>}<ArtifactView name={t.name!} artifact={area.artifact(t.name!)} onChange={(next) => area.change(t.name!, next)} onOpen={(name, from) => area.open(name, from)} lookup={area.artifact} /></>
          ) : about(t).content}
        </div>
      ))}
    </>
  );
}

/* ---------- App Shell ---------- */

export type AppShellProps = {
  /** The page shown next to the sidebar */
  children?: ReactNode;
  /** Label of the menu item or project (or id of the chat) that is open */
  active?: string;
  /** Called with the label of a menu item, a project or an entry of the account menu */
  onNavigate?: (label: string) => void;
  /** Workspace name; its first letter becomes the logo */
  workspace?: string;
  /** Account at the bottom; its menu shows picture, name and email */
  user?: ShellUser;
  /** Menu items */
  nav?: ShellNavItem[];
  /** Project list under the menu; with chats they become folders */
  projects?: string[];
  /** Chats in the sidebar */
  chats?: ShellChat[];
  /** A chat was clicked (default: onNavigate with its title) */
  onOpenChat?: (chat: ShellChat) => void;
  /** Every change made in the sidebar: rename, pin, unread, project, order, archive */
  onChatsChange?: (chats: ShellChat[]) => void;
  /** Share, copy link, open in a new window or archive from a chat's menu */
  onChatAction?: (action: ShellChatAction, chat: ShellChat) => void;
  /** Lists under the menu instead of projects */
  groups?: ShellGroup[];
  /** Your own content in place of menu, projects and chats, e.g. a settings menu. The folded rail still shows `nav` */
  sidebar?: ReactNode;
  /** A narrow column of icons left of the sidebar, for a double sidebar */
  rail?: ReactNode;
  /** Sidebar width in px */
  sidebarWidth?: ShellSize;
  /** Start with the full sidebar; false starts with the rail of icons */
  defaultSidebarOpen?: boolean;
  /** Called with the search button next to the workspace; the button shows only with it */
  onSearch?: () => void;
  /** A header across the app: the page's title and actions, in one line with the sidebar's head and the work area's tabs */
  header?: ShellHeader | false;
  /** The cards at the bottom of the sidebar: what's new and Getting started */
  sideCards?: boolean;
  /** The work area on the right: its options, or the result of useWorkArea(options) */
  workArea?: WorkAreaOptions | WorkArea;
  /** Plain content for the work area – its one tab */
  panel?: ReactNode;
  /** Name of the work area */
  panelTitle?: string;
  /** What the tab of a plain panel shows instead of panelTitle */
  panelHeading?: ReactNode;
  /** Start with the work area open. With useWorkArea pass defaultOpen there */
  defaultPanelOpen?: boolean;
  /** Width of the work area in px; default and max grow on apps wider than 1440px */
  panelWidth?: ShellSize;
  /** inset: page as a card on gray · flat: edge to edge · floating: sidebar as a white card · island: sidebar as a gray panel on white. Without it, data-shell="flat" on an ancestor makes it flat */
  layout?: ShellLayout;
  /** Language or appearance was picked in the account menu */
  onPreference?: (name: "language" | "appearance", value: string) => void;
  /** From useNotify(), when the screen shows toasts itself */
  notify?: ShellNotify;
  /** Extra class on the root */
  className?: string;
};

export function AppShell({
  children, active, onNavigate, workspace = "AgentUI", user = { name: "Alex Morgan" }, nav = DEFAULT_NAV, projects, chats, onOpenChat, onChatsChange, onChatAction, groups, sidebar, rail: iconRail, sidebarWidth, defaultSidebarOpen = true, onSearch,
  header, sideCards = true, workArea, panel, panelTitle = "Workspace", panelHeading, defaultPanelOpen = true, panelWidth, layout, onPreference, notify: givenNotify, className,
}: AppShellProps) {
  const root = useRef<HTMLDivElement>(null), side = useRef<HTMLElement>(null), aside = useRef<HTMLElement>(null);
  const width = useWidth(root, 1200);
  const narrow = width > 0 && width < 900;
  const given = workArea && "isOpen" in workArea ? workArea : null;
  const own = useWorkArea(given ? {} : (workArea as WorkAreaOptions | undefined) ? { defaultOpen: defaultPanelOpen, ...(workArea as WorkAreaOptions) } : { defaultOpen: defaultPanelOpen, newTab: false, tabs: panel !== undefined && panel !== null ? [{ id: "panel", title: panelTitle, label: panelHeading, content: panel }] : [] });
  const area = given ?? (workArea || panel ? own : null);
  const [sideOpen, setSideOpen] = useState(defaultSidebarOpen);
  const [drawer, setDrawer] = useState<"side" | "panel" | null>(null);
  const ownNotify = useNotify();
  const notify = givenNotify ?? ownNotify;

  const s = { default: 272, min: 220, max: 380, ...sidebarWidth };
  const grow = Math.max(1, width / 1440);
  const p = { default: 360, min: 280, max: 560, ...panelWidth };
  const [sideSize, setSideSize] = useState(s.default);
  const [panelSize, setPanelSize] = useState<number | null>(null);
  const panelDefault = Math.round(p.default * grow);
  const sideNow = sideOpen ? clamp(sideSize, s.min, s.max) : 53;
  // The page keeps 320px while both sides are open
  const panelMax = Math.max(p.min, Math.min(Math.round(p.max * grow), width - sideNow - 320));
  const panelNow = clamp(panelSize ?? panelDefault, p.min, panelMax);
  const isRail = !sideOpen && !narrow;
  const panelShown = !!area && (narrow ? drawer === "panel" : area.isOpen);

  const nudge = area?.nudge ?? 0, nudged = useRef(nudge);
  useEffect(() => { if (nudge !== nudged.current) { nudged.current = nudge; if (narrow) setDrawer("panel"); } }, [nudge, narrow]);
  useEffect(() => { if (!narrow) setDrawer(null); }, [narrow]);
  // The focus goes into an opened drawer; what closes it gives it back to the page's button
  useEffect(() => {
    if (drawer) (drawer === "side" ? side : aside).current?.querySelector<HTMLElement>(drawer === "side" ? "[data-shell-fold]" : '[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
  }, [drawer]);
  const focusOpener = (which: "side" | "panel") => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-shell-open="${which}"]`)?.focus());

  const navigate = (label: string) => { if (drawer === "side") setDrawer(null); onNavigate?.(label); };
  const foldSide = () => { if (narrow) { setDrawer(null); focusOpener("side"); } else setSideOpen(!sideOpen); };
  const foldPanel = (focus: boolean) => { if (narrow) setDrawer(null); else area?.setOpen(false); if (focus) focusOpener("panel"); };
  const openPanel = () => { area?.setOpen(true); if (narrow) setDrawer("panel"); else requestAnimationFrame(() => aside.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()); };
  const context: ShellState = { workArea: area, narrow, navigate, notify, openSidebar: () => (narrow ? setDrawer("side") : setSideOpen(true)) };
  const projectItems = projects && !chats ? [{ label: "Projects", items: projects.map((label): ShellNavItem => ({ label, icon: "folder" })) }] : [];

  return (
    <div ref={root} className={cx("ax ax-shell", className)} data-layout={layout} data-header={header ? true : undefined} data-narrow={narrow || undefined} data-drawer={drawer ?? undefined} data-side={sideOpen ? "open" : "rail"} data-panel={area ? (area.isOpen ? "open" : "closed") : undefined}
      style={{ "--side": `${sideNow}px`, "--panel": `${panelNow}px` } as CSSProperties}
      onKeyDown={(e) => { if (e.key === "Escape" && drawer && !e.defaultPrevented) { e.preventDefault(); const was = drawer; setDrawer(null); focusOpener(was); } }}>
      <Styles id="shell" css={css} />
      <AgentStyles />
      <ShellContext.Provider value={context}>
        <div className="ax-shell-frame">
          <aside ref={side} className="ax-shell-side" aria-label="Sidebar" inert={narrow && drawer !== "side"} data-rail={isRail || undefined}>
            {iconRail && <div className="ax-shell-iconrail">{iconRail}</div>}
            <div className="ax-shell-sidebody">
              <div className="ax-shell-bar">
                {!isRail && <><Mark name={workspace} size={22} color="var(--x-ink)" /><strong className="ax-cut">{workspace}</strong><span className="ax-shell-space" />{onSearch && <Tooltip content="Search" shortcut="⌘K" side="bottom"><button type="button" className="ax-shell-icon" aria-label="Search" onClick={onSearch}><Icon name="search" /></button></Tooltip>}</>}
                <Tooltip content={isRail ? "Open sidebar" : "Close sidebar"} side={isRail ? "right" : "bottom"}><button type="button" className="ax-shell-icon" data-shell-fold aria-label={isRail ? "Open sidebar" : "Close sidebar"} onClick={foldSide}><ShellIcon name="sidebar" /></button></Tooltip>
              </div>
              <nav className="ax-shell-nav" aria-label="Main">
                {sidebar !== undefined && !isRail ? sidebar : <>
                  <ShellNav items={nav} active={active} onNavigate={navigate} rail={isRail} />
                  {!isRail && (groups ?? projectItems).map((g, i) => <ShellNav key={i} label={g.label} items={g.items} active={active} onNavigate={navigate} />)}
                  {!isRail && chats && <ShellChats chats={chats} projects={projects} active={active} onChange={onChatsChange} onAction={onChatAction} onOpen={(chat) => { if (drawer) setDrawer(null); if (onOpenChat) onOpenChat(chat); else onNavigate?.(chat.title); }} />}
                </>}
              </nav>
              {sideCards && !isRail && sidebar === undefined && <SideCards onNavigate={navigate} />}
              <div className="ax-shell-bottom"><Account user={user} rail={isRail} onNavigate={navigate} onPreference={onPreference} /></div>
            </div>
            {sideOpen && !narrow && <ShellResizer label="Resize sidebar" value={sideNow} min={s.min} max={s.max} initial={s.default} onChange={setSideSize} />}
          </aside>
          <main className="ax-shell-main" inert={!!drawer}>
            <button type="button" className="ax-shell-icon ax-shell-openside" data-shell-open="side" aria-label="Open sidebar" onClick={() => setDrawer("side")}><ShellIcon name="sidebar" /></button>
            {header && <PageHeader title={header.title} actions={header.actions} />}
            <div className="ax-shell-content">{children}</div>
            {area && <button type="button" className="ax-shell-icon ax-shell-openpanel" data-shell-open="panel" aria-label={`Open ${panelTitle}`} onClick={openPanel}><ShellIcon name="panel" /></button>}
          </main>
          {area && (
            <aside ref={aside} className="ax-shell-panel" aria-label={panelTitle} inert={!panelShown}>
              <div className="ax-shell-panelbody"><WorkAreaPanel area={area} title={panelTitle} onFold={foldPanel} /></div>
              {!narrow && panelShown && <ShellResizer side="left" label={`Resize ${panelTitle}`} value={panelNow} min={p.min} max={panelMax} initial={panelDefault} onChange={setPanelSize} />}
            </aside>
          )}
          {drawer && <div className="ax-shell-scrim" aria-hidden="true" onPointerDown={() => { const was = drawer; setDrawer(null); focusOpener(was); }} />}
          <Toaster inline id={notify.id} hotkey={null} position="bottom-center" />
        </div>
      </ShellContext.Provider>
    </div>
  );
}

function SideCards({ onNavigate }: { onNavigate: (label: string) => void }) {
  const [news, setNews] = useState(true);
  return (
    <div className="ax-shell-cards">
      {news && <div className="ax-shell-card"><button type="button" onClick={() => onNavigate("Changelog")}><b>What’s new</b><small>Tabs, sheets and folders in the work area</small></button><button type="button" className="ax-shell-x" aria-label="Dismiss what’s new" onClick={() => setNews(false)}><Icon name="close" size={12} /></button></div>}
      <div className="ax-shell-card"><button type="button" onClick={() => onNavigate("Getting started")}><b>Getting started <span className="ax-muted ax-num">2 of 5</span></b><i className="ax-shell-meter"><i style={{ width: "40%" }} /></i></button></div>
    </div>
  );
}

/* ---------- Page parts ---------- */

/** The page's head: one 44px line with title, count and actions. It moves clear of the shell's own buttons */
export function PageHeader({ title, count, icon, onBack, children, actions, className }: {
  title: ReactNode;
  /** A quiet number after the title */
  count?: ReactNode;
  icon?: ReactNode;
  /** Shows a back button */
  onBack?: () => void;
  /** Between the title and the actions, e.g. a status */
  children?: ReactNode;
  /** Buttons on the right */
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cx("ax-shell-bar ax-shell-head", className)}>
      {onBack && <button type="button" className="ax-shell-icon" aria-label="Back" onClick={onBack}><Icon name="left" /></button>}
      {icon}<h1 className="ax-cut">{title}</h1>{count !== undefined && <span className="ax-muted ax-num">{count}</span>}
      {children}<span className="ax-shell-space" />{actions && <div className="ax-shell-actions">{actions}</div>}
    </header>
  );
}

/** The line under the head: tabs or filters on the left, `end` on the right; it wraps on narrow pages */
export const PageToolbar = ({ children, end, label = "View", className }: { children?: ReactNode; /** Search, sort and view on the right */ end?: ReactNode; /** Names the group */ label?: string; className?: string }) => (
  <div className={cx("ax-shell-toolbar", className)} role="group" aria-label={label}>{children}{end && <div className="ax-shell-end">{end}</div>}</div>
);

export type PageTab<T extends string = string> = { id: T; label: string; count?: number };
/** Tabs or filters over a list; ← → move between them */
export function PageTabs<T extends string>({ tabs, value, onChange, label }: { tabs: PageTab<T>[]; value: T; onChange: (id: T) => void; /** Names the tabs, e.g. "Show" */ label: string }) {
  return <SegmentedControl<T> kind="tabs" size="sm" aria-label={label} value={value} onChange={onChange} options={tabs.map((t) => ({ value: t.id, label: t.label, count: t.count }))} />;
}

/** A small search field. / focuses it from anywhere in the screen, Esc empties it, ↓ steps into the List */
export function SearchField({ value, onChange, placeholder = "Search", ref, className }: { value: string; onChange: (value: string) => void; placeholder?: string; ref?: React.Ref<HTMLInputElement>; className?: string }) {
  const box = useHotkeys<HTMLLabelElement>({ "/": () => box.current?.querySelector("input")?.focus() });
  return (
    <label ref={box} className={cx("ax-shell-search", className)}>
      <Icon name="search" size={14} />
      <input ref={ref} type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => {
        if (e.key === "Escape") { e.stopPropagation(); if (value) onChange(""); else e.currentTarget.blur(); }
        if (e.key === "ArrowDown") { const row = e.currentTarget.closest(".ax-shell-main")?.querySelector<HTMLElement>('.ax-shell-list [data-rove][tabindex="0"]'); if (row) { e.preventDefault(); row.focus(); } }
      }} />
    </label>
  );
}

/** The scrolling part of a page. `width` centers the content in a column */
export function Page({ width, pad = true, className, children, ...rest }: ComponentPropsWithRef<"div"> & { /** Widest column in px, e.g. 720; left out it fills the page */ width?: number; /** Space around the content */ pad?: boolean }) {
  return <div {...rest} className={cx("ax-shell-page", className)} data-pad={pad || undefined}>{width ? <div className="ax-shell-column" style={{ maxWidth: width }}>{children}</div> : children}</div>;
}

const typing = (el: Element | null) => !!el?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="grid"], [role="menu"], dialog');
/** Keys that work anywhere in the screen while nobody types: `const ref = useHotkeys({ "/": focusSearch, u: undo })`,
    and put the ref on any element inside the shell */
export function useHotkeys<T extends HTMLElement = HTMLDivElement>(keys: Record<string, ((event: globalThis.KeyboardEvent) => void) | undefined>): RefObject<T | null> {
  const ref = useRef<T>(null);
  const latest = useLatest(keys);
  useEffect(() => {
    const down = (e: globalThis.KeyboardEvent) => {
      const screen = ref.current?.closest(".ax-shell") ?? ref.current, target = e.target as Element | null;
      if (!screen || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || typing(target)) return;
      // With the focus nowhere it belongs to the only screen on the page
      if (!(target && screen.contains(target)) && !(target === document.body && document.querySelectorAll(".ax-shell").length === 1)) return;
      const run = latest.current[e.key] ?? latest.current[e.key.toLowerCase()];
      if (run) { e.preventDefault(); run(e); }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [latest]);
  return ref;
}

/** A list with one Tab stop: ↑ ↓ Home End inside, J and K from anywhere in the screen */
export function List({ label, follow, jk = true, className, children }: { /** Names the list */ label: string; /** Moving to a row also opens it, like in a mail app */ follow?: boolean; /** J and K move too */ jk?: boolean; className?: string; children?: ReactNode }) {
  const step = (by: number) => () => {
    const rows = [...(ref.current?.querySelectorAll<HTMLElement>("[data-rove]") ?? [])];
    if (!rows.length) return;
    const focused = rows.indexOf(document.activeElement as HTMLElement), at = focused >= 0 ? focused : rows.findIndex((r) => r.getAttribute("aria-current") === "true");
    const row = rows[at < 0 ? 0 : clamp(at + by, 0, rows.length - 1)];
    row.focus();
    row.scrollIntoView?.({ block: "nearest" });
    if (follow) row.click();
  };
  const ref = useHotkeys<HTMLUListElement>(jk ? { j: step(1), k: step(-1) } : {});
  const rove = useRove(ref, "y");
  return <ul ref={ref} className={cx("ax-shell-list", className)} aria-label={label} onKeyDown={(e) => { const was = document.activeElement; rove(e); if (follow && document.activeElement !== was) (document.activeElement as HTMLElement).click(); }}>{children}</ul>;
}

export type ListRowProps = {
  /** The row is a button: click or Enter */
  onOpen?: (event: MouseEvent) => void;
  /** The one open on the right */
  selected?: boolean;
  /** A logo, mark or status dot */
  leading?: ReactNode;
  title: ReactNode;
  /** A quiet second line */
  text?: ReactNode;
  /** Quiet text at the end, e.g. a time. It stays inside the button */
  meta?: ReactNode;
  /** Buttons after the row – never inside its button */
  actions?: ReactNode;
  /** Bold title and a dot */
  unread?: boolean;
  /** The row's whole name for screen readers, when the visible text isn't enough */
  label?: string;
  className?: string;
};
export function ListRow({ onOpen, selected, leading, title, text, meta, actions, unread, label, className }: ListRowProps) {
  const inner = <>{leading}<span className="ax-shell-rowtext"><b className="ax-cut">{title}</b>{text && <small className="ax-cut">{text}</small>}</span>{meta !== undefined && <span className="ax-shell-meta ax-num">{meta}</span>}{unread && <><i className="ax-shell-dot" /><span className="ax-sr">unread</span></>}</>;
  return (
    <li className={cx("ax-shell-row", className)} data-selected={selected || undefined} data-unread={unread || undefined}>
      {onOpen ? <button type="button" data-rove aria-label={label} aria-current={selected ? "true" : undefined} onClick={onOpen}>{inner}</button> : <div>{inner}</div>}
      {actions && <span className="ax-shell-rowactions">{actions}</span>}
    </li>
  );
}
/** A small heading over a group of rows, e.g. a day. Use it between two Lists */
export const ListHead = ({ children, count, action }: { children: ReactNode; count?: number; action?: ReactNode }) => (
  <div className="ax-shell-listhead"><h2>{children}</h2>{count !== undefined && <span className="ax-num">{count}</span>}<span className="ax-shell-space" />{action}</div>
);

/** What a work area tab shows about one thing: a head and sections that scroll, a foot that stays */
export function Detail({ leading, title, text, actions, foot, children, className }: { /** A mark or logo */ leading?: ReactNode; title: ReactNode; /** One quiet line under the title */ text?: ReactNode; /** Buttons under the head */ actions?: ReactNode; /** Stays at the bottom, e.g. the main action */ foot?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cx("ax-shell-detail", className)}>
      <div className="ax-shell-detailbody">
        <div className="ax-shell-detailhead">{leading}<div><h2>{title}</h2>{text && <p>{text}</p>}</div></div>
        {actions && <div className="ax-shell-actions">{actions}</div>}
        {children}
      </div>
      {foot && <div className="ax-shell-detailfoot">{foot}</div>}
    </div>
  );
}
export const DetailSection = ({ title, action, children }: { title?: ReactNode; /** On the right of the title */ action?: ReactNode; children?: ReactNode }) => (
  <section className="ax-shell-section">{title && <div className="ax-shell-sectionhead"><h3>{title}</h3>{action}</div>}{children}</section>
);
/** Labels and values, one line each. Rows without a value stay away */
export const Facts = ({ items }: { items: { label: string; value?: ReactNode }[] }) => (
  <dl className="ax-shell-facts">{items.filter((i) => i.value !== undefined && i.value !== null && i.value !== "").map((i, n) => <div key={`${i.label}${n}`}><dt>{i.label}</dt><dd>{i.value}</dd></div>)}</dl>
);

/** Files as chips; a click opens one */
export const ArtifactChips = ({ names, onOpen }: { names: string[]; onOpen: (name: string) => void }) => (
  <ul className="ax-shell-chips">{names.map((name, i) => <li key={`${name}${i}`}><button type="button" onClick={() => onOpen(name)}><FileGlyph name={name} size={14} /><span className="ax-cut">{name}</span></button></li>)}</ul>
);

/* ---------- Loading ---------- */

const WIDTHS = [62, 44, 71, 53, 38, 66, 49, 58];
/** Gray rows in the shape of ListRow */
export const SkeletonRows = ({ count = 6, leading = true, text = true, meta = true }: { count?: number; /** A round shape in front */ leading?: boolean; /** The second line */ text?: boolean; meta?: boolean }) => (
  <div className="ax-shell-skrows">{Array.from({ length: count }, (_, i) => (
    <div key={i} data-two={text || undefined}>{leading && <Skeleton width={20} height={20} radius={6} />}<span><Skeleton width={`${WIDTHS[i % 8]}%`} height={10} line={20} />{text && <Skeleton width={`${WIDTHS[(i + 3) % 8] - 14}%`} height={8} line={18} />}</span>{meta && <Skeleton width={28} height={8} />}</div>
  ))}</div>
);
/** Gray lines of text */
export const SkeletonLines = ({ count = 3 }: { count?: number }) => <div>{Array.from({ length: count }, (_, i) => <Skeleton key={i} width={i === count - 1 ? "46%" : `${100 - WIDTHS[i % 8] / 5}%`} height={9} line={20} />)}</div>;
/** A detail panel while its data loads */
export const SkeletonDetail = ({ label = "Loading details" }: { label?: string }) => (
  <Loading label={label}><div className="ax-shell-detailbody"><div className="ax-shell-detailhead"><Skeleton width={32} height={32} radius={8} /><div style={{ flex: 1 }}><Skeleton width="50%" height={11} line={20} /><Skeleton width="34%" height={8} line={18} /></div></div>{[3, 4, 2].map((n, i) => <section key={i} className="ax-shell-section"><Skeleton width={72} height={8} line={20} /><SkeletonLines count={n} /></section>)}</div></Loading>
);

/* ---------- Settings ---------- */

const SETTINGS: ShellGroup[] = [
  { label: "Account", items: [{ label: "Profile", icon: "user" }, { label: "Preferences", icon: "settings" }, { label: "Notifications", icon: "bell" }, { label: "Privacy", icon: "shield" }] },
  { label: "Workspace", items: [{ label: "General", icon: "building" }, { label: "Members", icon: "users" }, { label: "Billing", icon: "card" }, { label: "Models", icon: "bolt" }, { label: "Security", icon: "key" }, { label: "Integrations", icon: "plug" }] },
];
export type SettingsShellProps = Pick<AppShellProps, "onNavigate" | "workspace" | "user" | "notify" | "layout" | "className" | "children"> & {
  /** Label of the open page: Profile, Preferences, Notifications, Privacy, General, Members, Billing, Models, Security or Integrations */
  active: string;
  /** The page's heading – `active` when left out */
  title?: ReactNode;
  /** A quiet line under it */
  description?: ReactNode;
  /** Buttons next to the heading */
  actions?: ReactNode;
  /** Widest column in px */
  width?: number;
};
/** A settings page: the settings menu with "Back to app", the heading and a centered column of SettingsSections */
export function SettingsShell({ active, title = active, description, actions, width = 680, onNavigate, children, ...shell }: SettingsShellProps) {
  return (
    <AppShell {...shell} active={active} onNavigate={onNavigate} sideCards={false} nav={[{ label: "Back to app", icon: "left" }, ...SETTINGS.flatMap((g) => g.items)]}
      sidebar={<SettingsMenu active={active} />}>
      <div className="ax-shell-settingsbar" aria-hidden="true">Settings</div>
      <Page width={width}>
        <div className="ax-shell-settingshead"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="ax-shell-actions">{actions}</div>}</div>
        {children}
      </Page>
    </AppShell>
  );
}
function SettingsMenu({ active }: { active: string }) {
  const go = useShell()!.navigate;
  return <><ShellNav items={[{ label: "Back to app", icon: "left" }]} onNavigate={go} />{SETTINGS.map((g) => <ShellNav key={g.label} label={g.label} items={g.items} active={active} onNavigate={go} />)}</>;
}

/** A titled group of SettingsRows, split by hairlines */
export function SettingsSection({ title, description, action, danger, plain, children }: { title?: ReactNode; description?: ReactNode; /** On the right of the title */ action?: ReactNode; /** Red title, for what can't be undone */ danger?: boolean; /** No card around the content – for tables, grids or an EmptyState */ plain?: boolean; children?: ReactNode }) {
  const id = useId();
  return (
    <section className="ax-shell-set" data-danger={danger || undefined} aria-labelledby={title ? id : undefined}>
      {(title || action) && <div className="ax-shell-sethead"><div>{title && <h2 id={id}>{title}</h2>}{description && <p>{description}</p>}</div>{action}</div>}
      <div className="ax-shell-setbody" data-plain={plain || undefined}>{children}</div>
    </section>
  );
}
/** Label and hint on the left, the control on the right; under 600px the control moves below */
export function SettingsRow({ label, hint, htmlFor, inline, stack, children }: { label: ReactNode; hint?: ReactNode; /** Id of the control, so the label belongs to it */ htmlFor?: string; /** Stays on one line on narrow pages, for switches and buttons */ inline?: boolean; /** The control always below, full width – for a text area */ stack?: boolean; children?: ReactNode }) {
  return (
    <div className="ax-shell-setrow" data-inline={inline || undefined} data-stack={stack || undefined}>
      <div>{htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}{hint && <p>{hint}</p>}</div>
      <div className="ax-shell-control">{children}</div>
    </div>
  );
}
/** A text field that saves on blur or Enter and takes back on Esc. `onSave` gets the trimmed text only when it changed;
    `check` returns an error to show instead of saving */
export function SaveField({ value, onSave, check, ...field }: Omit<TextFieldProps, "value" | "defaultValue" | "onChange" | "onBlur" | "error"> & { value: string; onSave: (value: string) => void; check?: (value: string) => string | undefined }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const cancelled = useRef(false);
  const save = () => {
    if (cancelled.current) { cancelled.current = false; return; }
    if (draft === null) return;
    const next = draft.trim(), wrong = next === value ? undefined : check?.(next);
    setError(wrong);
    if (wrong) return;
    setDraft(null);
    if (next !== value) onSave(next);
  };
  return <TextField {...field} value={draft ?? value} error={error} onChange={(e) => { setDraft(e.target.value); setError(undefined); }} onBlur={save} onKeyDown={(e) => {
    field.onKeyDown?.(e);
    if (e.key === "Enter" && !e.nativeEvent.isComposing) save();
    if (e.key === "Escape" && draft !== null) { e.stopPropagation(); setDraft(null); setError(undefined); cancelled.current = true; e.currentTarget.blur(); cancelled.current = false; }
  }} />;
}

/* ---------- Styles ---------- */

const flat = "--s-root: var(--x-surface); --s-side: var(--x-subtle); --s-gap: 0px; --s-main-r: 0px; --s-side-r: 0px; --s-main-sh: none; --s-side-sh: none; --s-panel-bg: var(--x-surface); --s-line: .5px; --s-panel-line: .5px;";
const css = /* css */ `
.ax-shell { container: ax-shell / inline-size; width: 100%; height: 100%; min-height: 0; overflow: clip;
  --s-root: var(--x-subtle); --s-side: transparent; --s-gap: 8px; --s-main-r: var(--x-rl); --s-side-r: 0px; --s-main-sh: var(--x-shadow); --s-side-sh: none; --s-main: var(--x-surface); --s-panel-bg: var(--x-surface); --s-panel-r: var(--x-rl); --s-panel-sh: var(--x-shadow); --s-line: 0px; --s-panel-line: 0px; --s-side-m: 0px; --s-main-m: 8px 8px 8px 0; --s-panel-m: 8px 8px 8px 0; background: var(--s-root); }
:where([data-shell="flat"]) .ax-shell:not([data-layout]), .ax-shell[data-layout="flat"] { ${flat} --s-panel-r: 0px; --s-panel-sh: none; --s-main-m: 0px; --s-panel-m: 0px; }
.ax-shell[data-layout="floating"] { --s-side: var(--x-surface); --s-side-r: var(--x-rl); --s-side-sh: var(--x-shadow); --s-side-m: 8px 0 8px 8px; --s-main: transparent; --s-main-r: 0px; --s-main-sh: none; --s-main-m: 0px; }
.ax-shell[data-layout="island"] { --s-root: var(--x-surface); --s-side: var(--x-subtle); --s-side-r: var(--x-rl); --s-side-m: 8px 0 8px 8px; --s-main-r: 0px; --s-main-sh: none; --s-main-m: 0px; --s-panel-bg: var(--x-subtle); --s-panel-sh: none; }
:where(.dark, [data-theme="dark"]) .ax-shell { color-scheme: dark; }
.ax-shell-frame { position: relative; display: flex; width: 100%; height: 100%; min-height: 0; overflow: clip; }
.ax-shell-side { position: relative; display: flex; flex: none; width: var(--side); margin: var(--s-side-m); min-height: 0; background: var(--s-side); border-radius: var(--s-side-r); box-shadow: var(--s-side-sh); border-right: var(--s-line) solid var(--x-border); transition: width .28s var(--x-ease); }
.ax-shell:has(.ax-shell-resizer[data-active]) :is(.ax-shell-side, .ax-shell-panel) { transition: none; }
.ax-shell-iconrail { display: flex; flex-direction: column; align-items: center; gap: 4px; flex: none; width: 52px; padding: 8px 0; border-right: .5px solid var(--x-border); }
.ax-shell-sidebody { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
.ax-shell-bar { display: flex; align-items: center; gap: 8px; flex: none; height: 44px; padding: 0 8px 0 14px; }
.ax-shell-bar strong { font-weight: 600; }
.ax-shell-side[data-rail] .ax-shell-bar { padding: 0; justify-content: center; }
.ax-shell[data-header] .ax-shell-bar { border-bottom: .5px solid var(--x-border); }
.ax-shell-space { flex: 1; min-width: 0; }
.ax-shell-icon { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: var(--x-r); color: var(--x-muted); transition: background-color .14s, color .14s; }
.ax-shell-icon:hover { background: color-mix(in srgb, var(--x-ink) 6%, transparent); color: var(--x-ink); }
.ax-shell-nav { flex: 1; min-height: 0; overflow: hidden auto; padding: 4px 8px 12px; scrollbar-width: thin; }
.ax-shell-group + .ax-shell-group, .ax-shell-group + div > .ax-shell-group:first-child { margin-top: 14px; }
.ax-shell-group + .ax-shell-group:has(> .ax-shell-item):not(:has(> .ax-shell-label)) { margin-top: 1px; }
.ax-shell-group[data-drop] { border-radius: var(--x-r); box-shadow: inset 0 0 0 1.5px var(--x-focus); }
.ax-shell-label { padding: 0 8px; font-size: 12px; line-height: 24px; font-weight: 500; color: var(--x-muted); }
.ax-shell-item { position: relative; display: flex; align-items: center; gap: 9px; width: 100%; min-width: 0; height: 30px; padding: 0 8px; border-radius: var(--x-r); color: var(--x-ink); transition: background-color .14s; }
.ax-shell-item > svg { flex: none; color: var(--x-muted); }
.ax-shell-item > .ax-cut { flex: 1; }
.ax-shell-item:hover { background: color-mix(in srgb, var(--x-ink) 5%, transparent); }
.ax-shell-item[aria-current="page"] { background: color-mix(in srgb, var(--x-ink) 8%, transparent); font-weight: 500; }
.ax-shell-item[aria-current="page"] > svg { color: var(--x-ink); }
.ax-shell-item:focus-visible { outline-offset: -2px; }
.ax-shell-side[data-rail] .ax-shell-item { justify-content: center; width: 36px; padding: 0; }
.ax-shell-count { font-size: 12px; color: var(--x-muted); font-weight: 400; }
.ax-shell-side[data-rail] .ax-shell-count { position: absolute; top: 5px; right: 6px; width: 6px; height: 6px; border-radius: 50%; background: var(--x-blue); }
.ax-shell-turn { transition: transform .2s var(--x-ease); }
.ax-shell-item[aria-expanded="true"] > .ax-shell-turn { transform: rotate(90deg); }
.ax-shell-chat { position: relative; }
.ax-shell-chat[data-drop]::before { content: ""; position: absolute; inset: -1px 4px auto; height: 2px; border-radius: 1px; background: var(--x-blue); }
.ax-shell ul[data-inside] .ax-shell-item { padding-left: 33px; }
.ax-shell-item[data-unread] { font-weight: 600; }
.ax-shell-chat > input { width: 100%; height: 30px; padding: 0 8px; border-radius: var(--x-r); box-shadow: inset 0 0 0 1.5px var(--x-focus); background: var(--x-surface); }
.ax-shell-more { position: absolute; top: 3px; right: 4px; display: flex; opacity: 0; }
.ax-shell-more button { display: grid; place-items: center; width: 24px; height: 24px; border-radius: var(--x-rs); color: var(--x-muted); }
.ax-shell-more button:hover { color: var(--x-ink); background: color-mix(in srgb, var(--x-ink) 7%, transparent); }
.ax-shell-chat:is(:hover, :focus-within, :has([aria-expanded="true"])) .ax-shell-more { opacity: 1; }
.ax-shell-chat:is(:hover, :focus-within, :has([aria-expanded="true"])) > .ax-shell-item { padding-right: 56px; }
.ax-shell-chat:is(:hover, :focus-within) .ax-shell-dot { display: none; }
.ax-shell-none { padding: 4px 8px 4px 33px; font-size: 12px; color: var(--x-muted); }
.ax-shell-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--x-blue); }
.ax-shell-cards { display: grid; gap: 6px; padding: 8px; }
.ax-shell-card { position: relative; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-ink) 4%, transparent); }
.ax-shell-card > button:first-child { display: block; width: 100%; padding: 8px 10px; }
.ax-shell-card b { display: flex; justify-content: space-between; font-size: 12px; line-height: 18px; font-weight: 500; }
.ax-shell-card small { display: block; padding-right: 12px; font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-shell-card .ax-shell-x { position: absolute; top: 5px; right: 5px; }
.ax-shell-meter { display: block; height: 3px; margin: 6px 0 2px; border-radius: 2px; background: var(--x-border); overflow: hidden; }
.ax-shell-meter > i { display: block; height: 100%; border-radius: inherit; background: var(--x-ink); }
.ax-shell-bottom { padding: 6px 8px 8px; }
.ax-shell-account { display: block; }
.ax-shell-who { display: flex; align-items: center; gap: 10px; padding: 6px 8px 8px; }
.ax-shell-who span { min-width: 0; } .ax-shell-who :is(b, small) { display: block; font-size: 13px; line-height: 18px; } .ax-shell-who b { font-weight: 600; } .ax-shell-who small { font-size: 12px; opacity: .65; }

.ax-shell-main { --shell-left: 0px; --shell-right: 0px; position: relative; display: flex; flex-direction: column; flex: 1; min-width: 0; margin: var(--s-main-m); background: var(--s-main); border-radius: var(--s-main-r); box-shadow: var(--s-main-sh); container: ax-shell-main / inline-size; }
.ax-shell[data-panel="closed"] .ax-shell-main { --shell-right: 34px; }
.ax-shell-content { display: flex; flex-direction: column; flex: 1; min-height: 0; border-radius: inherit; }
.ax-shell-openside, .ax-shell-openpanel { position: absolute; top: 8px; z-index: 6; }
.ax-shell-openside { left: 8px; display: none; } .ax-shell-openpanel { right: 8px; display: none; }
.ax-shell[data-panel="closed"] .ax-shell-openpanel { display: grid; }
.ax-shell-panel { position: relative; flex: none; width: var(--panel); margin: var(--s-panel-m); min-height: 0; background: var(--s-panel-bg); border-radius: var(--s-panel-r); box-shadow: var(--s-panel-sh); border-left: var(--s-panel-line) solid var(--x-border); transition: width .28s var(--x-ease), opacity .2s; }
.ax-shell-panelbody { position: absolute; inset: 0; display: flex; flex-direction: column; border-radius: inherit; overflow: hidden; }
.ax-shell[data-panel="closed"] .ax-shell-panel { width: 0; margin-left: 0; margin-right: 0; border: 0; opacity: 0; visibility: hidden; }
.ax-shell-resizer { position: absolute; top: 0; bottom: 0; z-index: 7; width: 9px; cursor: col-resize; touch-action: none; }
.ax-shell-resizer[data-side="right"] { right: -5px; } .ax-shell-resizer[data-side="left"] { left: -9px; }
.ax-shell-resizer::after { content: ""; position: absolute; inset: 8px 4px; width: 1.5px; border-radius: 1px; background: transparent; transition: background-color .14s; }
.ax-shell-resizer:is(:hover, [data-active])::after { background: var(--x-border2); }
.ax-shell .ax-shell-resizer:focus-visible { outline: 0; } .ax-shell-resizer:focus-visible::after { background: var(--x-focus); }
.ax-shell-scrim { position: absolute; inset: 0; z-index: 19; background: rgba(0,0,0,.24); animation: ax-shell-fade .2s; }
@keyframes ax-shell-fade { from { opacity: 0; } }

.ax-shell-tabbar { gap: 4px; padding: 0 8px; border-bottom: .5px solid var(--x-border); }
.ax-shell-tabs { display: flex; gap: 2px; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 2px; }
.ax-shell-tab { position: relative; display: flex; align-items: center; flex: 0 1 156px; min-width: 92px; height: 28px; border-radius: var(--x-r); color: var(--x-muted); }
.ax-shell-tab > [role="tab"] { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; height: 100%; padding: 0 20px 0 9px; border-radius: inherit; font-size: 12.5px; }
.ax-shell-tab > [role="tab"] > svg { flex: none; }
.ax-shell-tab > [role="tab"] > span { overflow: hidden; white-space: nowrap; mask-image: linear-gradient(90deg, #000 calc(100% - 12px), transparent); flex: 1; padding-right: 10px; }
.ax-shell-tab em { font-style: normal; font-size: 11px; }
.ax-shell-tab:hover { background: color-mix(in srgb, var(--x-ink) 4%, transparent); }
.ax-shell-tab[data-on] { background: color-mix(in srgb, var(--x-ink) 7%, transparent); color: var(--x-ink); }
.ax-shell-x { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 4px; color: var(--x-muted); }
.ax-shell-x:hover { background: color-mix(in srgb, var(--x-ink) 9%, transparent); color: var(--x-ink); }
.ax-shell-tab > .ax-shell-x { position: absolute; right: 5px; opacity: 0; }
.ax-shell-tab:is(:hover, [data-on], :focus-within) > .ax-shell-x { opacity: 1; }
.ax-shell-tabpanel { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden auto; container-type: inline-size; }
.ax-shell-tabpanel[hidden] { display: none; }
.ax-shell-tabpanel > .ax-art { flex: 1; }
.ax-shell-from { flex: none; padding: 6px 14px; font-size: 12px; line-height: 16px; color: var(--x-muted); border-bottom: .5px solid var(--x-border); }
.ax-shell-newtab { padding: 14px 10px; }
.ax-shell-newtab form { display: flex; align-items: center; gap: 8px; height: 34px; margin-bottom: 14px; padding: 0 10px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-ink) 5%, transparent); color: var(--x-muted); }
.ax-shell-newtab form:focus-within { box-shadow: 0 0 0 1.5px var(--x-focus); } .ax-shell-newtab input { flex: 1; color: var(--x-ink); }
.ax-shell-newtab ul { margin-bottom: 12px; }
.ax-shell-item[data-two] { height: 44px; } .ax-shell-item[data-two] > span { min-width: 0; } .ax-shell-item[data-two] :is(b, small) { display: block; line-height: 18px; font-weight: 400; } .ax-shell-item[data-two] small { font-size: 12px; color: var(--x-muted); }

.ax-shell-head { padding: 0 calc(12px + var(--shell-right, 0px)) 0 calc(18px + var(--shell-left, 0px)); }
.ax-shell-head h1 { margin: 0; font-size: 14px; line-height: 20px; font-weight: 600; }
.ax-shell-actions { display: flex; align-items: center; gap: 6px; flex: none; }
.ax-shell-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; flex: none; padding: 4px 18px 10px; }
.ax-shell-end { display: flex; align-items: center; gap: 6px; margin-left: auto; min-width: 0; }
.ax-shell-search { display: flex; align-items: center; gap: 7px; width: 200px; min-width: 0; height: 28px; padding: 0 9px; border-radius: var(--x-r); color: var(--x-muted); box-shadow: inset 0 0 0 .5px var(--x-border2); transition: box-shadow .14s; }
.ax-shell-search:focus-within { box-shadow: inset 0 0 0 1px var(--x-muted); } .ax-shell-search > svg { flex: none; } .ax-shell-search input { flex: 1; width: 100%; min-width: 0; color: var(--x-ink); appearance: none; } .ax-shell-search input::-webkit-search-cancel-button { display: none; }
.ax-shell-page { flex: 1; min-height: 0; overflow: hidden auto; }
.ax-shell-page[data-pad] { padding: 8px 18px 40px; }
.ax-shell-column { width: 100%; margin: 0 auto; }
.ax-shell-row { position: relative; display: flex; align-items: center; border-radius: var(--x-r); }
.ax-shell-row + .ax-shell-row::before { content: ""; position: absolute; inset: 0 10px auto; border-top: .5px solid var(--x-border); }
.ax-shell-row > :first-child { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; min-height: 40px; padding: 7px 10px; border-radius: inherit; }
.ax-shell-row > button:first-child:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); }
.ax-shell-row[data-selected] > button:first-child { background: color-mix(in srgb, var(--x-ink) 6%, transparent); }
.ax-shell-row > button:first-child:focus-visible { outline-offset: -2px; }
.ax-shell-row > :first-child > svg { flex: none; }
.ax-shell-rowtext { flex: 1; min-width: 0; } .ax-shell-rowtext :is(b, small) { display: block; } .ax-shell-rowtext b { font-weight: 500; } .ax-shell-rowtext small { font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-shell-row[data-unread] b { font-weight: 600; }
.ax-shell-meta { flex: none; font-size: 12px; color: var(--x-muted); }
.ax-shell-rowactions { display: flex; align-items: center; gap: 4px; flex: none; padding: 0 8px 0 4px; }
.ax-shell-listhead { display: flex; align-items: center; gap: 8px; min-height: 32px; margin-top: 12px; padding: 0 10px; color: var(--x-muted); font-size: 12px; } .ax-shell-listhead h2 { font-size: 12px; font-weight: 500; }
.ax-shell-detail { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.ax-shell-detailbody { flex: 1; min-height: 0; overflow: hidden auto; padding: 16px; }
.ax-shell-detailhead { display: flex; align-items: center; gap: 12px; min-height: 40px; } .ax-shell-detailhead > div { min-width: 0; } .ax-shell-detailhead h2 { font-size: 15px; line-height: 21px; font-weight: 600; overflow-wrap: anywhere; } .ax-shell-detailhead p { font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-shell-detailhead + .ax-shell-actions { flex-wrap: wrap; margin-top: 12px; }
.ax-shell-detailfoot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex: none; padding: 10px 16px; border-top: .5px solid var(--x-border); }
.ax-shell-section { margin-top: 18px; padding-top: 14px; border-top: .5px solid var(--x-border); }
.ax-shell-sectionhead { display: flex; align-items: center; justify-content: space-between; min-height: 20px; margin-bottom: 6px; } .ax-shell-sectionhead h3 { font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-shell-facts > div { display: flex; gap: 12px; padding: 4px 0; } .ax-shell-facts dt { flex: none; width: 96px; color: var(--x-muted); } .ax-shell-facts dd { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.ax-shell-chips { display: flex; flex-wrap: wrap; gap: 6px; } .ax-shell-chips li { max-width: 100%; } .ax-shell-chips button { display: flex; align-items: center; gap: 6px; max-width: 220px; height: 26px; padding: 0 9px; border-radius: var(--x-r); background: var(--x-subtle); font-size: 12px; } .ax-shell-chips button:hover { background: color-mix(in srgb, var(--x-ink) 9%, transparent); }
.ax-shell-skrows > div { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 7px 10px; } .ax-shell-skrows > div > span:not([class]) { flex: 1; min-width: 0; }

.ax-shell-settingshead { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; padding: 28px 0 8px; } .ax-shell-settingshead h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.01em; } .ax-shell-settingshead p { color: var(--x-muted); }
.ax-shell-set { margin-top: 24px; }
.ax-shell-sethead { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: 8px; } .ax-shell-sethead h2 { font-size: 13px; font-weight: 600; } .ax-shell-sethead p { font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-shell-set[data-danger] h2 { color: var(--x-danger); }
.ax-shell-setbody:not([data-plain]) { border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-shell-setrow { display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 52px; padding: 10px 16px; } .ax-shell-setrow + .ax-shell-setrow { border-top: .5px solid var(--x-border); }
.ax-shell-setrow > :first-child { min-width: 0; } .ax-shell-setrow > :first-child > :is(label, span) { font-weight: 500; } .ax-shell-setrow p { font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-shell-control { flex: none; display: flex; align-items: center; justify-content: flex-end; gap: 8px; width: 280px; max-width: 55%; min-width: 0; } .ax-shell-control > * { min-width: 0; }
.ax-shell-setrow:not([data-inline]) .ax-shell-control > * { flex: 1; }
.ax-shell-setrow[data-inline] .ax-shell-control { width: auto; }
.ax-shell-setrow[data-stack] { flex-direction: column; align-items: stretch; gap: 8px; } .ax-shell-setrow[data-stack] .ax-shell-control { width: 100%; max-width: none; } .ax-shell-setrow[data-stack] .ax-shell-control > * { flex: 1; }

.ax-shell-settingsbar { display: none; }
@container ax-shell (max-width: 899.98px) {
  .ax-shell-settingsbar { display: flex; align-items: center; flex: none; height: 44px; padding-left: calc(14px + var(--shell-left)); font-weight: 500; border-bottom: 1px solid var(--x-border); }
  .ax-shell-settingsbar ~ * .ax-shell-settingshead { padding-top: 0; margin-top: 0; }
  .ax-shell-main { --shell-left: 32px; margin: 0; border-radius: 0; box-shadow: none; }
  .ax-shell-frame[class] > .ax-shell-main { background: var(--x-surface); }
  .ax-shell[data-panel] .ax-shell-main { --shell-right: 34px; }
  .ax-shell-openside, .ax-shell-openpanel { display: grid; }
  .ax-shell .ax-shell-frame > :is(.ax-shell-side, .ax-shell-panel) { position: absolute; top: 0; bottom: 0; z-index: 20; margin: 0; border: 0; border-radius: 0; opacity: 1; background: var(--x-surface); box-shadow: none; visibility: hidden; transition: transform .3s var(--x-ease), visibility .3s; }
  .ax-shell .ax-shell-frame > .ax-shell-side { left: 0; width: min(292px, calc(100% - 36px)); transform: translateX(-101%); }
  .ax-shell .ax-shell-frame > .ax-shell-side:has(.ax-shell-iconrail) { width: min(344px, calc(100% - 36px)); }
  .ax-shell .ax-shell-frame > .ax-shell-panel { right: 0; width: min(440px, calc(100% - 28px)); transform: translateX(101%); }
  .ax-shell[data-drawer="side"] .ax-shell-frame > .ax-shell-side, .ax-shell[data-drawer="panel"] .ax-shell-frame > .ax-shell-panel { transform: none; visibility: visible; box-shadow: var(--x-pop); }
}
@container ax-shell-main (max-width: 600px) {
  .ax-shell-setrow:not([data-inline]) { flex-direction: column; align-items: stretch; gap: 8px; } .ax-shell-setrow:not([data-inline]) .ax-shell-control { width: 100%; max-width: none; justify-content: flex-start; } .ax-shell-setrow:not([data-inline]) .ax-shell-control > * { flex: 1; }
  .ax-shell-toolbar { padding-inline: 12px; } .ax-shell-page[data-pad] { padding-inline: 12px; }
  .ax-shell-settingshead { padding-top: 48px; }
}
@media (pointer: coarse) { .ax-shell-icon { width: 36px; height: 36px; } .ax-shell-openside, .ax-shell-openpanel { top: 4px; } .ax-shell-item { height: 36px; } .ax-shell-more { opacity: 1; } .ax-shell-search { height: 36px; } }
`;
