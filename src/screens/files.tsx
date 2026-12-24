"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../components/button";
import { ContextMenu, type ContextMenuItem } from "../components/context-menu";
import { Dialog } from "../components/dialog";
import { DropdownMenu } from "../components/dropdown-menu";
import { SegmentedControl } from "../components/segmented-control";
import { Select } from "../components/select";
import { TextField } from "../components/text-field";
import { toneColor } from "../lib/agent";
import { AxButton, cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, appNav, EmptyState, FileGlyph, ListHead, Loading, Page, PageHeader, PageTabs, PageToolbar, SearchField, ShellIcon, Skeleton, SkeletonRows, useNotify, useRove, useWorkArea, type ShellArtifact, type ShellUser } from "../lib/shell";

/*
 * Folders / Overview – every folder as a small drawn folder (or a row), and the templates to start a file from. A folder
 * goes to its page; a template opens as a new file on the right.
 */

export type FilesScreenFolder = { id: string; name: string; /** Number of files */ files: number; /** Hours since the last change */ hours?: number; /** A tone name or any CSS color */ color?: string; starred?: boolean; /** Who it is shared with */ shared?: number };
export type FilesScreenTemplate = { id: string; name: string; description?: string; /** Name of the file it starts */ file: string; artifact: ShellArtifact };
export type FilesScreenProps = {
  /** The folders. Pass a stable array (state) */
  folders?: FilesScreenFolder[];
  /** File templates under the folders */
  templates?: FilesScreenTemplate[];
  /** Every folder after one was made, renamed, starred or deleted */
  onFoldersChange?: (folders: FilesScreenFolder[]) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray cards in both sections */
  loading?: boolean;
  /** No folders and no templates yet */
  empty?: boolean;
  /** Called with the label of a sidebar item, or the name of a folder that was opened */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const FOLDERS: FilesScreenFolder[] = [
  { id: "q3", name: "Q3 Campaign", files: 6, hours: 2, color: "blue", starred: true, shared: 4 }, { id: "brand", name: "Brand", files: 23, hours: 26, color: "purple", shared: 6 }, { id: "research", name: "Customer research", files: 14, hours: 50, color: "teal", starred: true },
  { id: "contracts", name: "Contracts", files: 31, hours: 74, color: "amber" }, { id: "board", name: "Board meetings", files: 12, hours: 190, color: "orange", shared: 3 }, { id: "hiring", name: "Hiring", files: 9, hours: 420, color: "pink" },
];
const TEMPLATES: FilesScreenTemplate[] = [
  { id: "brief", name: "Project brief", description: "Goal, people and dates on one page", file: "project-brief.md", artifact: { doc: { title: "Project brief", paragraphs: ["What we want to reach, for whom, and how we know it worked."], bullets: ["[ ] Goal", "[ ] People", "[ ] Dates", "[ ] Budget"] } } },
  { id: "budget", name: "Budget", description: "Costs by month, with totals", file: "budget.csv", artifact: { table: [["Item", "January", "February", "Total"], ["Tools", "400", "400", "=B2+C2"], ["Ads", "1200", "900", "=B3+C3"], ["Total", "=SUM(B2:B3)", "=SUM(C2:C3)", "=SUM(D2:D3)"]] } },
  { id: "notes", name: "Meeting notes", description: "What was decided and who does what", file: "meeting-notes.md", artifact: { doc: { title: "Meeting notes", paragraphs: ["Date and who was there."], bullets: ["Decided:", "Open:", "[ ] Next step"] } } },
  { id: "launch", name: "Launch checklist", description: "The last week before a launch", file: "launch-checklist.md", artifact: { doc: { title: "Launch checklist", bullets: ["[ ] Texts are final", "[ ] Links work", "[ ] Support knows", "[ ] Someone watches the numbers"] } } },
];
const TABS = [{ id: "all", label: "All" }, { id: "starred", label: "Starred" }, { id: "shared", label: "Shared" }] as const;
type Tab = (typeof TABS)[number]["id"];
const SORTS = { recent: "Last changed", name: "Name", files: "Most files" };
type Sort = keyof typeof SORTS;
const COLORS = ["blue", "teal", "green", "amber", "orange", "pink", "purple"];
const ago = (h?: number) => (h === undefined || !Number.isFinite(h) ? "" : h < 1 ? "just now" : h < 24 ? `${Math.floor(h)} h ago` : h < 24 * 7 ? `${Math.floor(h / 24)} d ago` : `${Math.floor(h / 168)} wk ago`);
const count = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;

const Folder = ({ color, seed, files }: { color?: string; seed: string; files: number }) => <span className="ax-files-folder" aria-hidden="true" style={{ "--c": toneColor(color, seed) } as CSSProperties}>{files > 0 && <><i /><i /></>}<b /></span>;

/** A small picture of a file: lines of text, a grid, or its blocks */
export function FilesScreenPreview({ artifact }: { artifact: ShellArtifact }) {
  const { doc, table, code, image } = artifact;
  let inner: ReactNode = null;
  if (doc) inner = <><b>{doc.title}</b>{[...(doc.paragraphs ?? []), ...(doc.bullets ?? []).map((b) => b.replace(/^\[([ x])\] /, (_, x) => (x === "x" ? "☑ " : "☐ ")))].slice(0, 7).map((p, i) => <p key={i}>{p}</p>)}</>;
  else if (table) inner = <table><tbody>{table.slice(0, 7).map((r, i) => <tr key={i}>{r.slice(0, 4).map((c, k) => <td key={k}>{c.startsWith("=") ? "" : c}</td>)}</tr>)}</tbody></table>;
  else if (code !== undefined) inner = <pre>{code.split("\n").slice(0, 9).join("\n")}</pre>;
  else if (typeof image === "string") inner = <img src={image} alt="" />;
  else if (image) inner = <svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice">{image.map((b, i) => <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="2" fill="currentColor" opacity={0.08 + (b.shade ?? 0.3) * 0.6} />)}</svg>;
  return <span className="ax-files-preview" aria-hidden="true" data-full={image ? true : undefined}><Styles id="files-preview" css={previewCss} />{inner}</span>;
}

export function FilesScreen({ folders = FOLDERS, templates = TEMPLATES, onFoldersChange, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, onNavigate, className }: FilesScreenProps) {
  const notify = useNotify();
  const [seen, setSeen] = useState({ folders, empty });
  const [list, setList] = useState(empty ? [] : folders);
  if (seen.folders !== folders || seen.empty !== empty) { setSeen({ folders, empty }); setList(empty ? [] : folders); }
  const [added, setAdded] = useState<FilesScreenTemplate[]>([]);
  const kinds = [...(empty ? [] : templates), ...added];
  const [tab, setTab] = useState<Tab>("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState<Sort>("recent");
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ kind: "folder" | "template"; id?: string; name: string; color: string; type: string } | null>(null);
  const area = useWorkArea({ defaultOpen: false, artifacts: Object.fromEntries(kinds.map((t) => [t.file, t.artifact])), newTab: { tools: [], sources: kinds.map((t) => ({ id: t.id, title: t.name, source: t.description, artifact: t.file })) } });
  const save = (next: FilesScreenFolder[]) => { setList(next); onFoldersChange?.(next); };
  const patch = (id: string, change: Partial<FilesScreenFolder>) => save(list.map((f) => (f.id === id ? { ...f, ...change } : f)));
  const words = query.trim().toLowerCase();
  const shown = list.filter((f) => (tab === "all" || (tab === "starred" ? f.starred : !!f.shared)) && f.name.toLowerCase().includes(words)).sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "files" ? b.files - a.files : (a.hours ?? Infinity) - (b.hours ?? Infinity)));
  const found = tab === "all" ? kinds.filter((t) => `${t.name} ${t.description ?? ""}`.toLowerCase().includes(words)) : [];
  const start = (kind: "folder" | "template") => setForm({ kind, name: "", color: COLORS[list.length % COLORS.length], type: "doc" });
  const submit = () => {
    const name = form?.name.trim();
    if (!form || !name) return;
    if (form.kind === "template") {
      const file = `${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}.${form.type === "sheet" ? "csv" : "md"}`;
      setAdded([...added, { id: `t${added.length + 1}-${file}`, name, file, artifact: form.type === "sheet" ? { table: [["Item", "Value"], ["", ""], ["", ""]] } : { doc: { title: name, paragraphs: [""] } } }]);
      notify(`Template ${name} added`, { kind: "success" });
    } else if (form.id) patch(form.id, { name, color: form.color });
    else { let n = list.length + 1; while (list.some((f) => f.id === `folder-${n}`)) n++; save([{ id: `folder-${n}`, name, files: 0, hours: 0, color: form.color }, ...list]); setTab("all"); setQuery(""); notify(`Folder ${name} made`, { kind: "success" }); }
    setForm(null);
  };
  const remove = (f: FilesScreenFolder) => { const before = list; save(list.filter((x) => x.id !== f.id)); notify(`${f.name} deleted`, { action: { label: "Undo", onClick: () => save(before) } }); };
  const actions = (f: FilesScreenFolder): ContextMenuItem[] => [
    { label: "Open", icon: <Icon name="folder" />, onSelect: () => onNavigate?.(f.name) },
    { label: "Rename", icon: <Icon name="pencil" />, onSelect: () => setForm({ kind: "folder", id: f.id, name: f.name, color: f.color ?? "blue", type: "doc" }) },
    { label: f.starred ? "Remove star" : "Star", icon: <ShellIcon name="pin" />, onSelect: () => patch(f.id, { starred: !f.starred }) },
    { label: "Delete", icon: <Icon name="trash" />, danger: true, divider: true, onSelect: () => remove(f) },
  ];
  const grid = useRef<HTMLUListElement>(null), second = useRef<HTMLUListElement>(null);
  const rove = useRove(grid), rove2 = useRove(second);
  const gray = (n: number) => <div className="ax-files-grid">{Array.from({ length: n }, (_, i) => <div key={i} className="ax-files-card"><Skeleton height={86} radius={8} /><Skeleton width="58%" height={10} line={20} style={{ marginTop: 10 }} /><Skeleton width="38%" height={8} line={18} /></div>)}</div>;

  return (
    <AppShell active="Files" nav={appNav} projects={loading ? undefined : list.map((f) => f.name)} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="File" notify={notify} className={cx("ax-files", className)}>
      <Styles id="files" css={css} />
      <PageHeader title="Folders" count={loading ? undefined : list.length} actions={<Button size="sm" variant="primary" icon={<Icon name="plus" size={14} />} aria-label="New folder" disabled={loading} onClick={() => start("folder")}><span className="ax-files-wide">New folder</span></Button>} />
      <PageToolbar label="Filter, sort and view" end={<>
        <SearchField value={query} onChange={setQuery} placeholder="Search folders" />
        <DropdownMenu align="end" aria-label="Sort by" items={(Object.keys(SORTS) as Sort[]).map((s) => ({ label: SORTS[s], checked: s === sort, onSelect: () => setSort(s) }))} trigger={({ triggerProps }) => <Button size="sm" variant="secondary" aria-label={`Sort by ${SORTS[sort].toLowerCase()}`} iconRight={<Icon name="chevron" size={12} />} {...triggerProps}>{SORTS[sort]}</Button>} />
        <SegmentedControl size="sm" variant="tray" aria-label="View" value={view} onChange={setView} options={[{ value: "grid", icon: <ShellIcon name="agents" />, ariaLabel: "Grid" }, { value: "list", icon: <Icon name="list" />, ariaLabel: "List" }]} />
      </>}>
        <PageTabs label="Show" value={tab} onChange={setTab} tabs={[...TABS]} />
      </PageToolbar>
      <Page width={860}>
        <ListHead count={loading ? undefined : shown.length}>Folders</ListHead>
        {loading ? <Loading label="Loading folders">{view === "grid" ? gray(6) : <SkeletonRows count={6} text={false} />}</Loading>
          : !list.length ? <EmptyState title="No folders yet" text="Keep files that belong together in one folder." icon={<Icon name="folder" size={18} />} action={<Button size="sm" variant="secondary" onClick={() => start("folder")}>New folder</Button>} />
          : !shown.length ? <EmptyState bare icon={null} title={words ? "Nothing found" : tab === "starred" ? "No starred folders" : "No shared folders"} text={words ? "Try another word." : "The others are under All."} /> : (
          <ContextMenu aria-label="Folder actions" items={(target) => { const f = list.find((x) => x.id === target.closest<HTMLElement>("[data-folder]")?.dataset.folder); return f ? actions(f) : []; }}>
            <ul ref={grid} className={view === "grid" ? "ax-files-grid" : "ax-files-list"} aria-label="Folders" onKeyDown={rove}>
              {shown.map((f) => (
                <li key={f.id} data-folder={f.id}>
                  <button type="button" data-rove className={view === "grid" ? "ax-files-card" : "ax-files-row"} aria-label={`${f.name}, ${count(f.files)}${f.starred ? ", starred" : ""}`} onClick={() => onNavigate?.(f.name)}>
                    {view === "grid" ? <><Folder color={f.color} seed={f.id} files={f.files} /><b className="ax-cut">{f.name}</b><small className="ax-num ax-cut">{count(f.files)}{f.hours !== undefined && ` · ${ago(f.hours)}`}</small></>
                      : <><Icon name="folder" style={{ color: toneColor(f.color, f.id) }} /><b className="ax-cut">{f.name}</b><small className="ax-files-extra">{f.shared ? `Shared with ${f.shared}` : ""}</small><small className="ax-num">{count(f.files)}</small><small className="ax-files-extra ax-num">{ago(f.hours)}</small></>}
                  </button>
                  <DropdownMenu align="end" className="ax-files-more" aria-label={`Actions for ${f.name}`} items={actions(f)} trigger={({ triggerProps }) => <AxButton square aria-label={`Actions for ${f.name}`} {...triggerProps}><ShellIcon name="more" size={14} /></AxButton>} />
                </li>
              ))}
            </ul>
          </ContextMenu>
        )}
        {(loading || tab === "all") && <>
          <ListHead count={loading ? undefined : found.length} action={!loading && kinds.length > 0 && <AxButton onClick={() => start("template")}><Icon name="plus" size={13} />Add template</AxButton>}>File templates</ListHead>
          {loading ? <Loading label="Loading templates">{gray(3)}</Loading>
            : !kinds.length ? <EmptyState title="No templates yet" text="Save a file you start from often as a template." action={<Button size="sm" variant="secondary" onClick={() => start("template")}>Add template</Button>} />
            : !found.length ? <EmptyState bare icon={null} title="Nothing found" text="No template has this word." /> : (
            <ul ref={second} className={view === "grid" ? "ax-files-grid" : "ax-files-list"} aria-label="File templates" onKeyDown={rove2}>
              {found.map((t) => <li key={t.id}><button type="button" data-rove className={view === "grid" ? "ax-files-card" : "ax-files-row"} aria-label={`${t.name}${t.description ? `, ${t.description}` : ""}`} onClick={() => area.open(t.file, `New from ${t.name}`)}>{view === "grid" ? <><FilesScreenPreview artifact={t.artifact} /><b className="ax-cut">{t.name}</b><small className="ax-cut">{t.description}</small></> : <><FileGlyph name={t.file} artifact={t.artifact} /><b className="ax-cut">{t.name}</b><small className="ax-files-extra ax-cut">{t.description}</small></>}</button></li>)}
            </ul>
          )}
        </>}
      </Page>
      <Live>{loading ? "" : `${shown.length} folders`}</Live>
      <Dialog open={!!form} onOpenChange={(next) => !next && setForm(null)} size="sm" title={form?.id ? "Rename folder" : form?.kind === "template" ? "Add template" : "New folder"}
        footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" disabled={!form?.name.trim()} onClick={submit}>{form?.id ? "Save" : form?.kind === "template" ? "Add template" : "Make folder"}</Button></>}>
        {form && <div className="ax ax-files-form">
          <TextField label="Name" autoComplete="off" maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
          {form.kind === "template" ? <Select label="Kind" value={form.type} options={[{ value: "doc", label: "Document" }, { value: "sheet", label: "Spreadsheet" }]} onChange={(type) => setForm({ ...form, type })} /> : <Select label="Color" value={form.color} options={COLORS.map((c) => ({ value: c, label: c.charAt(0).toUpperCase() + c.slice(1), icon: <i className="ax-files-dot" style={{ background: toneColor(c) }} /> }))} onChange={(color) => setForm({ ...form, color })} />}
        </div>}
      </Dialog>
    </AppShell>
  );
}

const previewCss = /* css */ `
.ax-files-preview { position: relative; display: block; width: 100%; height: 104px; padding: 12px 14px 0; border-radius: var(--x-r); background: var(--x-subtle); overflow: hidden; font-size: 8px; line-height: 12px; color: var(--x-muted); text-align: start; }
.ax-files-preview::after { content: ""; position: absolute; inset: 60% 0 0; background: linear-gradient(transparent, var(--x-subtle)); } .ax-files-preview[data-full] { padding: 0; } .ax-files-preview[data-full]::after { display: none; }
.ax-files-preview > b { display: block; margin-bottom: 3px; font-size: 10px; line-height: 14px; font-weight: 600; color: var(--x-ink); } .ax-files-preview > pre { margin: 0; font: 7.5px/11px var(--x-mono); } .ax-files-preview > :is(svg, img) { width: 100%; height: 100%; object-fit: cover; color: var(--x-ink); }
.ax-files-preview table { width: 100%; table-layout: fixed; border-collapse: collapse; background: var(--x-surface); } .ax-files-preview td { height: 14px; padding: 0 4px; border: .5px solid var(--x-border); overflow: hidden; white-space: nowrap; } .ax-files-preview tr:first-child { font-weight: 600; color: var(--x-ink); }
`;
const css = /* css */ `
.ax-files-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; } .ax-files-grid > li, .ax-files-list > li { position: relative; min-width: 0; }
.ax-files-card { display: flex; flex-direction: column; width: 100%; padding: 10px 10px 11px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); transition: background-color .16s; } button.ax-files-card:hover { background: color-mix(in srgb, var(--x-ink) 2.5%, var(--x-surface)); }
.ax-files-card > b { margin: 10px 4px 0; font-weight: 500; } .ax-files-card > small, .ax-files-row small { font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-files-card > small { margin: 0 4px; }
.ax-files-folder { position: relative; display: block; width: 84px; height: 62px; margin: 14px auto 10px; } .ax-files-folder::before { content: ""; position: absolute; inset: 0 0 6px; border-radius: 7px; background: color-mix(in srgb, var(--c) 55%, var(--x-surface)); clip-path: polygon(0 0, 38% 0, 47% 9px, 100% 9px, 100% 100%, 0 100%); }
.ax-files-folder > i { position: absolute; left: 11px; right: 11px; top: 13px; height: 34px; border-radius: 3px; background: var(--x-surface); box-shadow: var(--x-shadow); transition: transform .28s var(--x-ease); } .ax-files-folder > i + i { left: 8px; right: 14px; top: 17px; }
.ax-files-folder > b { position: absolute; inset: 24px 0 0; border-radius: 7px; background: linear-gradient(color-mix(in srgb, var(--c) 34%, var(--x-surface)), color-mix(in srgb, var(--c) 46%, var(--x-surface))); transform-origin: bottom; transition: transform .28s var(--x-ease); }
:is(button:hover, button:focus-visible) > .ax-files-folder > i { transform: translateY(-6px) rotate(3deg); } :is(button:hover, button:focus-visible) > .ax-files-folder > i + i { transform: translateY(-4px) rotate(-3deg); } :is(button:hover, button:focus-visible) > .ax-files-folder > b { transform: perspective(160px) rotateX(-14deg); }
.ax-files-list > li + li { border-top: .5px solid var(--x-border); } .ax-files-row { display: flex; align-items: center; gap: 12px; width: 100%; height: 42px; padding: 0 42px 0 10px; border-radius: var(--x-r); } .ax-files-row:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-files-row > svg { flex: none; } .ax-files-row > b { flex: 1; font-weight: 500; } .ax-files-row > small:not(.ax-cut) { flex: none; width: 92px; text-align: end; }
.ax-files-row:focus-visible { outline-offset: -2px; } .ax-files-more { position: absolute; top: 6px; right: 6px; opacity: 0; transition: opacity .14s; } li:is(:hover, :focus-within) > .ax-files-more { opacity: 1; }
.ax-files-form { display: grid; gap: 14px; } .ax-files-dot { width: 10px; height: 10px; border-radius: 50%; }
@media (hover: none) { .ax-files-more { opacity: 1; } }
@container ax-shell-main (max-width: 640px) { .ax-files .ax-shell-end { margin-left: 0; } .ax-files-extra { display: none; } }
@container ax-shell-main (max-width: 460px) { .ax-files-wide { display: none; } .ax-files-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ax-files .ax-shell-search { width: 100px; flex: 1; } .ax-files .ax-shell-end { width: 100%; } }
`;
