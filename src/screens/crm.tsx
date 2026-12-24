"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Breadcrumb } from "../components/breadcrumb";
import { Button } from "../components/button";
import { DataTable, TagColumnIcon, TextColumnIcon, type DataColumn, type DataRow, type TagTone } from "../components/data-table";
import { Dialog } from "../components/dialog";
import { DropdownMenu } from "../components/dropdown-menu";
import { Select } from "../components/select";
import { TextField } from "../components/text-field";
import { formatCompact, toneColor } from "../lib/agent";
import { AxButton, cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, appNav, EmptyState, Loading, Page, PageHeader, PageToolbar, SearchField, ShellIcon, Skeleton, useNotify, useRove, type ShellIconName, type ShellUser } from "../lib/shell";

/*
 * CRM – one list of companies behind four tables. The views are open as tabs, the pipeline above the table adds up what
 * is in each stage and filters by it, and every cell is edited in place.
 */

export type CrmScreenCompany = { id: string; name: string; category: string; domain: string; owner: string; value: number; stage: string; contact: string; /** Its logo; the first letter shows without one */ logo?: ReactNode };
export type CrmScreenView = "Company CRM" | "Deals" | "Contacts" | "Renewals";
export type CrmScreenProps = {
  /** Companies behind all four tables. Pass a stable array (state) */
  companies?: CrmScreenCompany[];
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray rows under the real column heads */
  loading?: boolean;
  /** No companies yet: path and views stay, the table gives way to an empty state */
  empty?: boolean;
  /** The empty state's button, with the open view. Without it the button opens the screen's own form */
  onAdd?: (view: string) => void;
  /** Every company after a change in a table or a new one */
  onCompaniesChange?: (companies: CrmScreenCompany[]) => void;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: CrmScreenCompany[] = [
  ["Northwind Logistics", "Logistics", "northwind.example", "Alex Morgan", 84000, "Won", "Ingrid Solberg"], ["Halden Health", "Healthcare", "haldenhealth.example", "Priya Shah", 126000, "Proposal", "Marcus Oyelaran"],
  ["Brightfold Studio", "Design", "brightfold.example", "Jonas Weber", 18500, "Qualified", "Lena Hart"], ["Copperline Bank", "Finance", "copperline.example", "Alex Morgan", 240000, "Proposal", "Tomas Rivera"],
  ["Fernway Foods", "Retail", "fernway.example", "Maya Chen", 36000, "Lead", "Sofia Lindqvist"], ["Quayside Energy", "Energy", "quayside.example", "Priya Shah", 158000, "Won", "Daniel Okafor"],
  ["Lumen Schools", "Education", "lumenschools.example", "Maya Chen", 22000, "Won", "Aiko Tanaka"], ["Tallow & Reed", "Retail", "tallowreed.example", "Jonas Weber", 9800, "Lost", "Ben Whitlock"],
  ["Orbital Freight", "Logistics", "orbitalfreight.example", "Alex Morgan", 67000, "Qualified", "Nadia Haddad"], ["Sable Security", "Software", "sablesec.example", "Priya Shah", 92000, "Lead", "Victor Almeida"],
  ["Juniper Clinics", "Healthcare", "juniperclinics.example", "Maya Chen", 54000, "Won", "Hannah Brandt"], ["Pinecrest Hotels", "Travel", "pinecrest.example", "Jonas Weber", 41000, "Lead", "Omar Farouk"],
].map(([name, category, domain, owner, value, stage, contact], i) => ({ id: `c${i + 1}`, name, category, domain, owner, value, stage, contact }) as CrmScreenCompany);

const STAGES: { name: string; tone: TagTone; color: string }[] = [{ name: "Lead", tone: "gray", color: "gray" }, { name: "Qualified", tone: "blue", color: "blue" }, { name: "Proposal", tone: "amber", color: "amber" }, { name: "Won", tone: "green", color: "green" }, { name: "Lost", tone: "pink", color: "pink" }];
const TONES: Record<string, TagTone> = { ...Object.fromEntries(STAGES.map((s) => [s.name, s.tone])), Logistics: "blue", Healthcare: "green", Design: "violet", Finance: "amber", Retail: "pink", Energy: "amber", Education: "violet", Software: "blue", Travel: "green" };
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const text = <TextColumnIcon />, tag = <TagColumnIcon />, person = <Icon name="user" size={14} />;
const COLUMN: Record<string, DataColumn> = {
  name: { key: "name", label: "Company", type: "title", icon: text, width: 210 }, category: { key: "category", label: "Category", type: "tag", icon: tag, width: 130 }, domain: { key: "domain", label: "Domain", type: "link", icon: <Icon name="globe" size={14} /> },
  owner: { key: "owner", label: "Owner", type: "text", icon: person, width: 150 }, value: { key: "value", label: "Value", type: "number", format: money, icon: <ShellIcon name="card" size={14} />, width: 120 },
  stage: { key: "stage", label: "Stage", type: "tag", icon: tag, options: STAGES.map((s) => s.name), width: 120 }, contact: { key: "contact", label: "Contact", type: "text", icon: person, width: 170 },
};
const VIEWS: Record<CrmScreenView, { icon: ShellIconName; columns: DataColumn[]; none: string; hint: string; add: string; only?: (c: CrmScreenCompany) => boolean }> = {
  "Company CRM": { icon: "building", columns: [COLUMN.name, COLUMN.category, COLUMN.domain, COLUMN.owner, COLUMN.value, COLUMN.stage, COLUMN.contact], none: "No companies yet", hint: "Companies you sell to or work with show up here.", add: "Add company" },
  Deals: { icon: "target", columns: [{ ...COLUMN.name, label: "Deal" }, COLUMN.stage, COLUMN.value, COLUMN.owner, COLUMN.category], none: "No deals yet", hint: "Add a company and give it a stage to start a deal.", add: "Add company" },
  Contacts: { icon: "users", columns: [{ ...COLUMN.contact, type: "title", width: 200 }, { ...COLUMN.name, type: "text" }, COLUMN.domain, COLUMN.owner], none: "No contacts yet", hint: "The person you talk to at each company shows up here.", add: "Add contact" },
  Renewals: { icon: "refresh", columns: [COLUMN.name, { ...COLUMN.value, label: "Yearly value", width: 140 }, COLUMN.contact, COLUMN.owner, COLUMN.category], none: "No renewals yet", hint: "Companies you won show up here for their next year.", add: "Add company", only: (c) => c.stage === "Won" },
};
const ALL = Object.keys(VIEWS) as CrmScreenView[];
const amount = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);

export function CrmScreen({ companies = SAMPLE, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, onAdd, onCompaniesChange, onNavigate, className }: CrmScreenProps) {
  const notify = useNotify();
  // Follows the prop; edits show at once
  const [seen, setSeen] = useState({ companies, empty });
  const [list, setList] = useState(empty ? [] : companies);
  // A new table starts whenever its rows change from outside of it
  const [round, setRound] = useState(0);
  if (seen.companies !== companies || seen.empty !== empty) { setSeen({ companies, empty }); setList(empty ? [] : companies); setRound(round + 1); }
  const [open, setOpen] = useState<CrmScreenView[]>(ALL.slice(0, 3));
  const [view, setView] = useState<CrmScreenView>("Company CRM");
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<string | null>(null);
  const [owner, setOwner] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { columns, none, hint, add, only } = VIEWS[view];

  const words = query.trim().toLowerCase();
  const scoped = list.filter((c) => (!only || only(c)) && (!owner || c.owner === owner) && `${c.name} ${c.contact} ${c.domain} ${c.category}`.toLowerCase().includes(words));
  const shown = scoped.filter((c) => !stage || c.stage === stage);
  const filtered = !!(words || owner || stage);
  const key = `${view}|${words}|${stage}|${owner}|${round}`;
  // What the open table holds – its own edits don't start a new one
  const table = useRef<{ key: string; rows: CrmScreenCompany[] }>({ key: "", rows: [] });
  if (table.current.key !== key) table.current = { key, rows: shown };
  const save = (next: CrmScreenCompany[]) => { setList(next); onCompaniesChange?.(next); };
  const change = (rows: DataRow[]) => {
    const next = rows.map((r) => ({ name: "", category: "", domain: "", owner: "", stage: "Lead", contact: "", value: 0, ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== undefined)) }) as CrmScreenCompany);
    const now = new Map(next.map((c) => [c.id, c])), before = new Set([...table.current.rows.map((c) => c.id)]);
    const kept = list.filter((c) => !before.has(c.id) || now.has(c.id)).map((c) => now.get(c.id) ?? c), have = new Set(kept.map((c) => c.id));
    table.current.rows = next;
    save([...kept, ...next.filter((c) => !have.has(c.id))]);
  };
  const show = (next: CrmScreenView) => { if (!open.includes(next)) setOpen([...open, next]); setView(next); setStage(null); };
  const close = (which: CrmScreenView) => {
    if (open.length < 2) return;
    const at = open.indexOf(which), rest = open.filter((v) => v !== which);
    setOpen(rest);
    if (which === view) { show(rest[Math.min(at, rest.length - 1)]); }
    requestAnimationFrame(() => tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  };
  const tabs = useRef<HTMLDivElement>(null);
  const rove = useRove(tabs, "x");
  const navigate = (label: string) => { if (label in VIEWS) show(label as CrmScreenView); onNavigate?.(label); };
  const create = (company: CrmScreenCompany) => { save([company, ...list]); setRound(round + 1); setQuery(""); setStage(null); setOwner(null); setAdding(false); notify(`${company.name} added`, { kind: "success" }); };
  const closed = ALL.filter((v) => !open.includes(v));
  const owners = [...new Set(list.map((c) => c.owner).filter(Boolean))].sort();
  const sum = (rows: CrmScreenCompany[]) => rows.reduce((n, c) => n + amount(c.value), 0);

  return (
    <AppShell active="CRM" nav={appNav} groups={[{ label: "Views", items: ALL.map((label) => ({ label, icon: VIEWS[label].icon })) }]} sideCards={false} workspace={workspace} user={user} onNavigate={navigate} notify={notify} className={cx("ax-crm", className)}>
      <Styles id="crm" css={css} />
      <PageHeader title={<Breadcrumb items={[{ label: "CRM", onClick: () => show("Company CRM") }, { label: view }]} />} actions={<Button size="sm" variant="primary" icon={<Icon name="plus" size={14} />} aria-label="Add company" disabled={loading} onClick={() => setAdding(true)}><span className="ax-crm-wide">Add company</span></Button>} />
      <div className="ax-crm-views">
        <div ref={tabs} role="tablist" aria-label="Open views" onKeyDown={(e: KeyboardEvent) => { if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); close(view); } else rove(e); }}>
          {open.map((v) => (
            <span key={v} role="presentation" data-on={v === view || undefined}>
              <button type="button" role="tab" data-rove id={`crm-tab-${v}`} aria-selected={v === view} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible") && v !== view) show(v); }} onClick={() => show(v)}><ShellIcon name={VIEWS[v].icon} size={14} />{v}</button>
              {open.length > 1 && <button type="button" tabIndex={-1} aria-label={`Close ${v}`} onClick={() => close(v)}><Icon name="close" size={11} /></button>}
            </span>
          ))}
        </div>
        {closed.length > 0 && <DropdownMenu aria-label="Open a view" items={closed.map((v) => ({ label: v, icon: <ShellIcon name={VIEWS[v].icon} />, onSelect: () => show(v) }))} trigger={({ triggerProps }) => <AxButton square aria-label="Open a view" {...triggerProps}><Icon name="plus" size={14} /></AxButton>} />}
      </div>
      {(loading || list.length > 0) && (
        <PageToolbar label="Filter" end={<SearchField value={query} onChange={setQuery} placeholder="Search companies" />}>
          <DropdownMenu aria-label="Owner" items={[{ label: "Everyone", checked: !owner, onSelect: () => setOwner(null) }, ...owners.map((o) => ({ label: o, checked: o === owner, onSelect: () => setOwner(o) }))]} trigger={({ triggerProps }) => <Button size="sm" variant="secondary" disabled={loading} {...triggerProps} iconRight={<Icon name="chevron" size={12} />}>{owner ?? "Owner"}</Button>} />
          {filtered && <AxButton onClick={() => { setQuery(""); setStage(null); setOwner(null); }}>Clear</AxButton>}
        </PageToolbar>
      )}
      <Page role="tabpanel" aria-label={view}>
        {loading ? (
          <Loading label="Loading companies"><div className="ax-card ax-crm-gray"><div>{columns.map((c) => <span key={c.key} style={{ flexBasis: c.width ?? 180 }}>{c.icon}{c.label}</span>)}</div>{Array.from({ length: 9 }, (_, i) => <div key={i}>{columns.map((c, k) => <span key={c.key} style={{ flexBasis: c.width ?? 180 }}><Skeleton width={`${48 + ((i * 17 + k * 23) % 40)}%`} height={9} /></span>)}</div>)}</div></Loading>
        ) : !list.length || (!filtered && !shown.length) ? (
          <EmptyState title={none} text={hint} icon={<ShellIcon name={VIEWS[view].icon} size={18} />} action={<Button size="sm" variant="secondary" onClick={() => (onAdd ? onAdd(view) : setAdding(true))}>{add}</Button>} />
        ) : <>
          {!only && view !== "Contacts" && (
            <ul className="ax-crm-pipe" aria-label="Pipeline">
              {STAGES.map((s) => { const rows = scoped.filter((c) => c.stage === s.name), total = sum(scoped); return (
                <li key={s.name} style={{ "--c": toneColor(s.color) } as CSSProperties}>
                  <button type="button" aria-pressed={stage === s.name} aria-label={`${s.name}: ${rows.length} for ${money(sum(rows))}`} data-off={(stage && stage !== s.name) || undefined} onClick={() => setStage(stage === s.name ? null : s.name)}>
                    <i><i style={{ width: `${total ? (sum(rows) / total) * 100 : 0}%` }} /></i><span>{s.name}<em className="ax-num">{rows.length}</em></span><b className="ax-num">${formatCompact(sum(rows))}</b>
                  </button>
                </li>
              ); })}
            </ul>
          )}
          {!shown.length && !table.current.rows.length ? <EmptyState bare icon={null} title="Nothing found" text="Try another word or clear the filter." /> : <DataTable key={key} title={view} icon={<ShellIcon name={VIEWS[view].icon} />} columns={columns} rows={table.current.rows} tagTones={TONES} onRowsChange={change} />}
        </>}
      </Page>
      <Live>{loading ? "" : `${view}, ${shown.length} ${shown.length === 1 ? "company" : "companies"}`}</Live>
      <AddCompany open={adding} view={view} onClose={() => setAdding(false)} onCreate={create} taken={list} owner={user.name} />
    </AppShell>
  );
}

function AddCompany({ open, view, onClose, onCreate, taken, owner }: { open: boolean; view: CrmScreenView; onClose: () => void; onCreate: (c: CrmScreenCompany) => void; taken: CrmScreenCompany[]; owner: string }) {
  const blank = { name: "", domain: "", contact: "", value: "", stage: "Lead" };
  const [draft, setDraft] = useState(blank);
  const [was, setWas] = useState(open);
  if (was !== open) { setWas(open); if (open) setDraft({ ...blank, stage: view === "Renewals" ? "Won" : "Lead" }); }
  const set = (name: keyof typeof blank) => (e: { target: { value: string } }) => setDraft({ ...draft, [name]: e.target.value });
  const create = () => {
    if (!draft.name.trim()) return;
    let n = taken.length + 1;
    while (taken.some((c) => c.id === `new-${n}`)) n++;
    onCreate({ id: `new-${n}`, name: draft.name.trim(), domain: draft.domain.trim(), contact: draft.contact.trim(), value: amount(Number(draft.value.replace(/[$,\s]/g, ""))), stage: draft.stage, category: "", owner });
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()} size="sm" title="Add company" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); create(); } }}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!draft.name.trim()} onClick={create}>Add company</Button></>}>
      <div className="ax ax-crm-form">
        <TextField label="Company" placeholder="e.g. Northwind" autoComplete="off" value={draft.name} onChange={set("name")} />
        <TextField label="Domain" optional placeholder="northwind.example" autoComplete="off" value={draft.domain} onChange={set("domain")} />
        <TextField label="Contact" optional autoComplete="off" value={draft.contact} onChange={set("contact")} />
        <TextField label="Value" optional prefix="$" inputMode="numeric" value={draft.value} onChange={set("value")} />
        <Select label="Stage" value={draft.stage} options={STAGES.map((s) => ({ value: s.name, label: s.name }))} onChange={(next) => setDraft({ ...draft, stage: next })} />
      </div>
    </Dialog>
  );
}

const css = /* css */ `
.ax-crm-views { display: flex; align-items: center; gap: 4px; flex: none; padding: 0 18px 8px; border-bottom: .5px solid var(--x-border); margin-bottom: 8px; }
.ax-crm-views > [role="tablist"] { display: flex; gap: 2px; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 2px; }
.ax-crm-views [role="presentation"] { position: relative; display: flex; align-items: center; flex: none; border-radius: var(--x-r); color: var(--x-muted); }
.ax-crm-views [role="presentation"]:hover { background: color-mix(in srgb, var(--x-ink) 4%, transparent); } .ax-crm-views [data-on] { background: color-mix(in srgb, var(--x-ink) 7%, transparent); color: var(--x-ink); }
.ax-crm-views [role="tab"] { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 24px 0 9px; border-radius: inherit; }
.ax-crm-views [role="tab"] + button { position: absolute; right: 5px; display: grid; place-items: center; width: 18px; height: 18px; border-radius: 4px; opacity: 0; } .ax-crm-views :is(:hover, [data-on]) > [role="tab"] + button { opacity: 1; } .ax-crm-views [role="tab"] + button:hover { background: color-mix(in srgb, var(--x-ink) 9%, transparent); }
.ax-crm-pipe { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
.ax-crm-pipe button { display: block; width: 100%; padding: 4px 2px; border-radius: var(--x-r); transition: opacity .16s; } .ax-crm-pipe button[data-off] { opacity: .45; } .ax-crm-pipe button:hover { opacity: 1; }
.ax-crm-pipe button > i { display: block; height: 4px; border-radius: 2px; background: color-mix(in srgb, var(--c) 18%, transparent); overflow: hidden; } .ax-crm-pipe i > i { display: block; height: 100%; border-radius: inherit; background: var(--c); transition: width .4s var(--x-ease); }
.ax-crm-pipe span { display: flex; gap: 6px; margin-top: 7px; font-size: 12px; color: var(--x-muted); } .ax-crm-pipe em { font-style: normal; } .ax-crm-pipe b { font-weight: 600; } .ax-crm-pipe [aria-pressed="true"] span { color: var(--x-ink); font-weight: 500; }
.ax-crm-gray { overflow: hidden; } .ax-crm-gray > div { display: flex; height: 38px; border-bottom: .5px solid var(--x-border); } .ax-crm-gray span:not([class]) { display: flex; align-items: center; gap: 6px; flex: 1 0 auto; padding: 0 12px; font-size: 12px; color: var(--x-muted); }
.ax-crm-form { display: grid; gap: 14px; }
@container ax-shell-main (max-width: 560px) { .ax-crm-wide { display: none; } .ax-crm-pipe { display: flex; overflow-x: auto; scrollbar-width: none; } .ax-crm-pipe li { flex: 0 0 96px; } .ax-crm-views { padding-inline: 12px; } }
`;
