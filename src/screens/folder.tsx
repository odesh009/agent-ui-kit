"use client";

import { useRef, useState, type DragEvent } from "react";
import { Breadcrumb } from "../components/breadcrumb";
import { Button } from "../components/button";
import { ContextMenu, type ContextMenuItem } from "../components/context-menu";
import { AlertDialog } from "../components/dialog";
import { DropdownMenu } from "../components/dropdown-menu";
import { artifactKind, formatBytes } from "../lib/artifacts";
import { AxButton, copyText, cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, appNav, EmptyState, FileGlyph, Loading, Page, PageHeader, ShellIcon, Skeleton, useNotify, useRove, useWorkArea, type ShellArtifact, type ShellUser } from "../lib/shell";
import { FilesScreenPreview } from "./files";

/*
 * Folders / Detail – inside one folder: its files as cards with a small picture of what is in them. A file opens on the
 * right, dropped files are added, and Work in folder starts a chat about it.
 */

export type FolderScreenFile = { name: string; /** What it holds, for the preview and the viewer */ artifact?: ShellArtifact; /** Bytes */ size?: number; /** e.g. "2 h ago" */ changed?: string };
export type FolderScreenProps = {
  /** Folder that is open – title, crumbs and files follow it */
  folder?: string;
  /** The files by folder name */
  files?: Record<string, FolderScreenFile[]>;
  /** Files were dropped or picked */
  onUpload?: (files: File[], folder: string) => void;
  /** Work in folder. Without it the screen calls onNavigate("New chat") */
  onWork?: (folder: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray file cards; title, crumbs and actions stay */
  loading?: boolean;
  /** No files in the folder; uploads still land in the list */
  empty?: boolean;
  /** Called with the label of a sidebar item or project, and with "Files" from the crumbs */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const doc = (title: string, paragraphs: string[], bullets?: string[]): ShellArtifact => ({ doc: { title, paragraphs, bullets } });
const FILES: Record<string, FolderScreenFile[]> = {
  "Q3 Campaign": [
    { name: "campaign-brief.md", size: 8200, changed: "2 h ago", artifact: doc("Campaign brief", ["Reach small clinics that still plan shifts on paper and get 400 of them to try the product.", "The message: a week's plan in ten minutes."], ["Runs September 1 to 30", "Budget: $24,000", "Owner: Maya Chen"]) },
    { name: "budget.csv", size: 2100, changed: "5 h ago", artifact: { table: [["Channel", "Planned", "Spent", "Left"], ["Search", "9000", "7420", "=B2-C2"], ["Social", "8000", "8110", "=B3-C3"], ["Events", "7000", "3900", "=B4-C4"], ["Total", "=SUM(B2:B4)", "=SUM(C2:C4)", "=SUM(D2:D4)"]] } },
    { name: "landing-page.png", size: 418000, changed: "1 d ago", artifact: { image: [{ x: 0, y: 0, w: 120, h: 10, shade: 0.2 }, { x: 10, y: 20, w: 50, h: 7, shade: 0.9 }, { x: 10, y: 30, w: 42, h: 4, shade: 0.35 }, { x: 10, y: 40, w: 20, h: 8, shade: 0.8 }, { x: 70, y: 18, w: 40, h: 34, shade: 0.4 }, { x: 10, y: 62, w: 30, h: 14, shade: 0.2 }, { x: 45, y: 62, w: 30, h: 14, shade: 0.2 }, { x: 80, y: 62, w: 30, h: 14, shade: 0.2 }] } },
    { name: "mail-sequence.md", size: 6400, changed: "1 d ago", artifact: doc("Mail sequence", ["Three mails over ten days. Each one has a single link."], ["[x] Day 1: the ten-minute plan", "[x] Day 4: how a clinic in Leeds does it", "[ ] Day 10: last call"]) },
    { name: "tracking.ts", size: 1300, changed: "3 d ago", artifact: { code: "export const campaign = \"q3-clinics\";\n\nexport function track(event: string) {\n  return fetch(\"/api/events\", {\n    method: \"POST\",\n    body: JSON.stringify({ event, campaign }),\n  });\n}\n" } },
    { name: "interviews.md", size: 15800, changed: "6 d ago", artifact: doc("Interviews", ["Five clinics, 20 minutes each. Four of them plan on paper, one in a spreadsheet.", "What annoys them most is swapping shifts at short notice."]) },
  ],
  Brand: [{ name: "voice.md", size: 5200, changed: "1 d ago", artifact: doc("How we write", ["Short sentences. Everyday words. No exclamation marks."]) }, { name: "colors.csv", size: 700, changed: "9 d ago", artifact: { table: [["Name", "Use"], ["Ink", "Text"], ["Paper", "Background"], ["Blue", "Links"]] } }],
  "Customer research": [{ name: "survey.csv", size: 32100, changed: "2 d ago", artifact: { table: [["Question", "Yes", "No"], ["Plans on paper", "61", "39"], ["Swaps weekly", "74", "26"]] } }],
};
const PROJECTS = Object.keys(FILES);

export function FolderScreen({ folder = "Q3 Campaign", files = FILES, onUpload, onWork, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, onNavigate, className }: FolderScreenProps) {
  // Another folder starts over
  return <Inside key={`${folder}${empty ? 1 : 0}`} {...{ folder, files, onUpload, onWork, workspace, user, loading, empty, onNavigate, className }} />;
}

function Inside({ folder = "", files = FILES, onUpload, onWork, workspace, user, loading, empty, onNavigate, className }: FolderScreenProps) {
  const notify = useNotify();
  const given = files[folder];
  const [seen, setSeen] = useState(given);
  const [list, setList] = useState<FolderScreenFile[]>((!empty && given) || []);
  if (seen !== given) { setSeen(given); setList((!empty && given) || []); }
  const [over, setOver] = useState(false);
  const [doomed, setDoomed] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ name: string; text: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null), grid = useRef<HTMLUListElement>(null);
  const rove = useRove(grid);
  const area = useWorkArea({ newTab: false, defaultOpen: false, artifacts: Object.fromEntries(list.flatMap((f) => (f.artifact ? [[f.name, f.artifact]] : []))) });
  const free = (name: string, taken: string[]) => { if (!taken.includes(name)) return name; const dot = name.lastIndexOf("."), [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""]; let n = 2; while (taken.includes(`${stem} ${n}${ext}`)) n++; return `${stem} ${n}${ext}`; };
  const upload = async (picked: File[]) => {
    if (!picked.length) return;
    const fresh: FolderScreenFile[] = [];
    for (const f of picked) {
      let artifact: ShellArtifact | undefined;
      try {
        const kind = artifactKind(f.name);
        if (f.type.startsWith("image/")) artifact = { image: URL.createObjectURL(f) };
        else if (f.size < 200_000 && /\.(md|txt)$/i.test(f.name)) artifact = { doc: { title: f.name.replace(/\.\w+$/, ""), paragraphs: (await f.text()).split(/\n{2,}/) } };
        else if (f.size < 200_000 && /\.csv$/i.test(f.name)) artifact = { table: (await f.text()).trim().split(/\r?\n/).map((l) => l.split(",")) };
        else if (f.size < 200_000 && kind === "code") artifact = { code: await f.text() };
      } catch { /* it is listed without a preview */ }
      fresh.push({ name: f.name, size: f.size, changed: "just now", artifact });
    }
    setList((all) => { const next = [...all]; for (const f of [...fresh].reverse()) next.unshift({ ...f, name: free(f.name, next.map((x) => x.name)) }); return next; });
    onUpload?.(picked, folder);
    notify(picked.length === 1 ? `${picked[0].name} added` : `${picked.length} files added`, { kind: "success" });
  };
  const work = () => (onWork ? onWork(folder) : onNavigate?.("New chat"));
  const finish = (saved: boolean) => {
    if (saved && renaming?.text.trim() && renaming.text.trim() !== renaming.name) { const name = free(renaming.text.trim(), list.map((f) => f.name)); area.close(`file:${renaming.name}`); setList(list.map((f) => (f.name === renaming.name ? { ...f, name } : f))); }
    setRenaming(null);
  };
  const open = (f: FolderScreenFile) => area.open(f.name, `${folder} · ${formatBytes(f.size) || "File"}`);
  const actions = (f: FolderScreenFile): ContextMenuItem[] => [
    { label: "Open", icon: <Icon name="external" />, onSelect: () => open(f) },
    { label: "Rename", icon: <Icon name="pencil" />, onSelect: () => setTimeout(() => setRenaming({ name: f.name, text: f.name })) },
    { label: "Duplicate", icon: <Icon name="copy" />, onSelect: () => setList(list.flatMap((x) => (x === f ? [x, { ...x, name: free(x.name, list.map((y) => y.name)), changed: "just now" }] : [x]))) },
    { label: "Copy name", icon: <Icon name="link" />, onSelect: async () => notify((await copyText(f.name)) ? "Name copied" : "Couldn't copy the name") },
    { label: "Delete", icon: <Icon name="trash" />, danger: true, divider: true, onSelect: () => setDoomed(f.name) },
  ];
  const drag = {
    onDragOver: (e: DragEvent) => { if ([...e.dataTransfer.types].includes("Files")) { e.preventDefault(); if (!over) setOver(true); } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); },
    onDrop: (e: DragEvent) => { if (!over) return; e.preventDefault(); setOver(false); void upload([...e.dataTransfer.files]); },
  };
  return (
    <AppShell active={folder} nav={appNav} projects={[...new Set([...Object.keys(files), folder])].filter(Boolean)} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="File" panelWidth={{ default: 420, max: 640 }} notify={notify} className={cx("ax-folder", className)}>
      <Styles id="folder" css={css} />
      <PageHeader title={<Breadcrumb items={[{ label: "Folders", onClick: () => onNavigate?.("Files") }, { label: folder }]} />} actions={<><Button size="sm" variant="secondary" icon={<Icon name="upload" size={14} />} aria-label="Upload" onClick={() => picker.current?.click()}><span className="ax-folder-wide">Upload</span></Button><Button size="sm" variant="primary" icon={<ShellIcon name="chat" size={14} />} aria-label="Work in folder" onClick={work}><span className="ax-folder-wide">Work in folder</span></Button></>} />
      <input ref={picker} type="file" multiple hidden aria-label="Files to upload" onChange={(e) => { void upload([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <Page {...drag} width={860} data-over={over || undefined} className="ax-folder-page">
        <div className="ax-folder-head"><Icon name="folder" size={22} /><div><h2>{folder}</h2><p className="ax-num">{loading ? <Skeleton width={90} height={8} line={18} /> : `${list.length} ${list.length === 1 ? "file" : "files"}${list.some((f) => f.size) ? ` · ${formatBytes(list.reduce((n, f) => n + (f.size ?? 0), 0))}` : ""}`}</p></div></div>
        {loading ? <Loading label="Loading files"><div className="ax-folder-grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="ax-folder-card"><Skeleton height={104} radius={6} /><Skeleton width="62%" height={10} line={20} style={{ marginTop: 10 }} /><Skeleton width="40%" height={8} line={18} /></div>)}</div></Loading>
          : !list.length ? <EmptyState title="No files yet" text="Drop files here, or start a chat that writes the first one." icon={<Icon name="folder" size={18} />} action={<Button size="sm" variant="secondary" onClick={work}>Work in folder</Button>} /> : (
          <ContextMenu aria-label="File actions" items={(target) => { const f = list.find((x) => x.name === target.closest<HTMLElement>("[data-file]")?.dataset.file); return f ? actions(f) : [{ label: "Upload files", icon: <Icon name="upload" />, onSelect: () => picker.current?.click() }]; }}>
            <ul ref={grid} className="ax-folder-grid" aria-label={`Files in ${folder}`} onKeyDown={rove}>
              {list.map((f) => (
                <li key={f.name} data-file={f.name}>
                  <button type="button" data-rove className="ax-folder-card" aria-label={`${f.name}${f.changed ? `, changed ${f.changed}` : ""}`} aria-current={area.isOpen && area.active === `file:${f.name}` ? "true" : undefined} onClick={() => open(f)}>
                    {f.artifact ? <FilesScreenPreview artifact={area.artifact(f.name) ?? f.artifact} /> : <span className="ax-folder-plain"><FileGlyph name={f.name} size={26} /></span>}
                    <span className="ax-folder-name"><FileGlyph name={f.name} artifact={f.artifact} size={14} /><b className="ax-cut" title={f.name}>{f.name}</b></span><small className="ax-num">{[formatBytes(f.size), f.changed].filter(Boolean).join(" · ")}</small>
                  </button>
                  {renaming?.name === f.name ? <input autoFocus className="ax-folder-rename" aria-label={`New name for ${f.name}`} value={renaming.text} onFocus={(e) => e.target.setSelectionRange(0, Math.max(0, f.name.lastIndexOf(".")) || f.name.length)} onChange={(e) => setRenaming({ ...renaming, text: e.target.value })} onBlur={() => finish(true)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); }} />
                    : <DropdownMenu align="end" className="ax-folder-more" aria-label={`Actions for ${f.name}`} items={actions(f)} trigger={({ triggerProps }) => <AxButton square tone="secondary" aria-label={`Actions for ${f.name}`} {...triggerProps}><ShellIcon name="more" size={14} /></AxButton>} />}
                </li>
              ))}
            </ul>
          </ContextMenu>
        )}
        {over && <div className="ax-folder-drop" aria-hidden="true"><Icon name="upload" size={20} />Drop to add to {folder}</div>}
      </Page>
      <Live>{over ? `Drop to add to ${folder}` : ""}</Live>
      <AlertDialog open={doomed !== null} onOpenChange={(next) => !next && setDoomed(null)} title={`Delete ${doomed ?? "file"}?`} description="It is removed from this folder for everyone." confirmLabel="Delete file" danger onConfirm={() => { if (doomed) { area.close(`file:${doomed}`); setList((all) => all.filter((f) => f.name !== doomed)); } setDoomed(null); }} />
    </AppShell>
  );
}

const css = /* css */ `
.ax-folder-page { position: relative; } .ax-folder-head { display: flex; align-items: center; gap: 14px; padding: 14px 4px 18px; } .ax-folder-head > svg { flex: none; color: var(--x-muted); } .ax-folder-head h2 { font-size: 18px; line-height: 24px; font-weight: 600; letter-spacing: -.01em; overflow-wrap: anywhere; } .ax-folder-head p { font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-folder-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; } .ax-folder-grid > li { position: relative; min-width: 0; }
.ax-folder-card { display: block; width: 100%; padding: 8px 8px 10px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); transition: background-color .16s; } button.ax-folder-card:hover { background: color-mix(in srgb, var(--x-ink) 2.5%, var(--x-surface)); } .ax .ax-folder-card[aria-current] { box-shadow: 0 0 0 1.5px var(--x-ink); }
.ax-folder-plain { display: grid; place-items: center; height: 104px; border-radius: var(--x-r); background: var(--x-subtle); } .ax-folder-name { display: flex; align-items: center; gap: 7px; min-width: 0; margin: 9px 4px 0; } .ax-folder-name b { font-weight: 500; } .ax-folder-card small { display: block; margin: 0 4px; font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-folder-more { position: absolute; top: 14px; right: 14px; opacity: 0; transition: opacity .14s; } li:is(:hover, :focus-within) > .ax-folder-more { opacity: 1; }
.ax-folder-rename { position: absolute; left: 6px; right: 6px; bottom: 28px; height: 28px; padding: 0 8px !important; border-radius: var(--x-r); background: var(--x-surface) !important; box-shadow: 0 0 0 1.5px var(--x-focus); }
.ax-folder-drop { position: absolute; inset: 8px; z-index: 5; display: flex; align-items: center; justify-content: center; gap: 10px; border-radius: var(--x-rl); border: 1.5px dashed var(--x-blue); background: color-mix(in srgb, var(--x-surface) 88%, var(--x-blue)); font-weight: 500; pointer-events: none; animation: ax-in .2s var(--x-ease); }
@media (hover: none) { .ax-folder-more { opacity: 1; } }
@container ax-shell-main (max-width: 520px) { .ax-folder-wide { display: none; } .ax-folder-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;
