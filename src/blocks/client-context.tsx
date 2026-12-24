"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Avatar } from "../components/avatar";
import { SegmentedControl } from "../components/segmented-control";
import { Switch } from "../components/switch";
import { TrendChart } from "../components/trend-chart";
import { AgentStyles, Tag, formatCompact } from "../lib/agent";
import { AxButton, Fold, Icon, Live, Mark, Styles, cx, moveIndex, useOutside } from "../lib/core";
import { uniqueItems } from "../lib/sidebar";

export type ContextKpi = { id: string; label: string; value: string; /** In percent */ change?: number; lowerIsBetter?: boolean; /** Oldest first */ series?: number[]; /** One per value of the series */ labels?: string[] };
export type ContextReport = { id: string; name: string; meta?: string; rows: { label: string; value: string; previous?: string }[] };
export type ContextFile = { name: string; type?: "pdf" | "xlsx" | "csv" | "doc"; size?: string };
export type ContextEntry = { id: string; /** When, as it should read */ at: string; author?: { name: string; avatar?: string } } & (
  | { kind: "note"; /** "@Report name" becomes a mention */ text: string }
  | { kind: "report"; report: string; text?: string }
  | { kind: "files"; files: ContextFile[]; text?: string }
  | { kind: "integration"; integration: { app: string; connected: boolean; syncing?: boolean } }
);
export type ContextClient = { id: string; name: string; /** A quiet line, e.g. the plan or industry */ meta?: string; /** Its logo, or a color for the letter */ mark?: ReactNode; kpis?: ContextKpi[]; reports?: ContextReport[]; context?: ContextEntry[] };
export type ClientContextProps = {
  /** All clients of the switcher – sample clients when left out */
  clients?: ContextClient[];
  /** Author of new context */
  me?: { name: string; avatar?: string };
  onAddContext?: (clientId: string, text: string, files: File[]) => void;
  /** Called when a client is created from the switcher */
  onCreateClient?: (name: string) => void;
  className?: string;
};

const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const lena = { name: "Lena Hart" }, jonas = { name: "Jonas Weber" };
const SAMPLE: ContextClient[] = [
  { id: "harbor", name: "Harbor Coffee", meta: "Retail · 14 shops", kpis: [
      { id: "revenue", label: "Revenue", value: "$482K", change: 8.4, series: [402, 415, 431, 428, 456, 482], labels: MONTHS }, { id: "margin", label: "Gross margin", value: "61.2%", change: 1.9, series: [58, 58.6, 59.1, 60.2, 60.4, 61.2], labels: MONTHS },
      { id: "costs", label: "Overheads", value: "$118K", change: 4.2, lowerIsBetter: true, series: [104, 106, 111, 109, 113, 118], labels: MONTHS }, { id: "cash", label: "Cash", value: "$236K", change: -3.1, series: [251, 248, 262, 255, 244, 236], labels: MONTHS }],
    reports: [{ id: "pl", name: "Profit and loss", meta: "November", rows: [{ label: "Revenue", value: "$482,000", previous: "$456,000" }, { label: "Cost of goods", value: "$187,000", previous: "$180,600" }, { label: "Overheads", value: "$118,000", previous: "$113,200" }, { label: "Net profit", value: "$177,000", previous: "$162,200" }] }, { id: "cash", name: "Cash forecast", meta: "Next 13 weeks", rows: [{ label: "Opening balance", value: "$236,000", previous: "$244,000" }, { label: "Money in", value: "$1,310,000", previous: "$1,262,000" }, { label: "Money out", value: "$1,274,000", previous: "$1,270,000" }] }],
    context: [{ id: "h1", kind: "note", at: "Today, 9:12", author: lena, text: "Two shops open in March. Keep hiring costs apart from overheads in the @Profit and loss." }, { id: "h2", kind: "files", at: "Yesterday", author: jonas, text: "Signed leases", files: [{ name: "lease-canal-street.pdf", type: "pdf", size: "1.2 MB" }, { name: "fit-out-budget.xlsx", type: "xlsx", size: "84 KB" }] }, { id: "h3", kind: "integration", at: "Dec 18", integration: { app: "Bank feed", connected: true, syncing: true } }, { id: "h4", kind: "report", at: "Dec 12", author: jonas, report: "Cash forecast", text: "Updated with the new rent" }] },
  { id: "lumen", name: "Lumen Studio", meta: "Design agency · 22 people", kpis: [{ id: "revenue", label: "Revenue", value: "$96K", change: -2.3, series: [91, 104, 99, 102, 98, 96], labels: MONTHS }, { id: "hours", label: "Billable hours", value: "71%", change: 3.4, series: [64, 66, 65, 69, 68, 71], labels: MONTHS }],
    reports: [{ id: "pl", name: "Profit and loss", meta: "November", rows: [{ label: "Revenue", value: "$96,000", previous: "$98,200" }, { label: "Net profit", value: "$14,100", previous: "$15,900" }] }],
    context: [{ id: "l1", kind: "note", at: "Dec 20", author: lena, text: "Wants to move from hourly to fixed prices next year." }] },
];
const KINDS = [["all", "Everything"], ["note", "Notes"], ["report", "Reports"], ["files", "Files"], ["integration", "Integrations"]] as const;
type Kind = (typeof KINDS)[number][0];
type Tab = "context" | "reports" | "settings";
const SETTINGS = [["agents", "Agents may read this context", "They use it in every answer about this client"], ["digest", "Weekly digest", "A summary of new context, every Monday"], ["share", "Client can see the reports", "Notes and files stay with your team"]] as const;
const typeOf = (name: string): ContextFile["type"] => { const end = name.split(".").pop()?.toLowerCase(); return end === "pdf" ? "pdf" : end === "xlsx" || end === "xls" ? "xlsx" : end === "csv" ? "csv" : "doc"; };
const sizeOf = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const TYPE_TONES = { pdf: "red", xlsx: "green", csv: "teal", doc: "blue" };

export function ClientContext({ clients: given = SAMPLE, me = { name: "You" }, onAddContext, onCreateClient, className }: ClientContextProps) {
  const [created, setCreated] = useState<ContextClient[]>([]);
  const [added, setAdded] = useState<Record<string, ContextEntry[]>>({});
  const clients = uniqueItems([...given, ...created.filter((c) => !given.some((g) => g.name === c.name))]);
  const [picked, setPicked] = useState("");
  const client = clients.find((c) => c.id === picked) ?? clients[0];
  const [tab, setTab] = useState<Tab>("context");
  const [metric, setMetric] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [settings, setSettings] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState("");
  const uid = useId();
  const choose = (id: string) => { setPicked(id); setMetric(null); setQuery(""); setKind("all"); };
  const create = (name: string) => { const id = `${uid}${created.length}`; setCreated([...created, { id, name, meta: "New client" }]); choose(id); setNote(`${name} created`); onCreateClient?.(name); };
  const reports = uniqueItems(client?.reports), kpis = uniqueItems(client?.kpis);
  const entries = client ? uniqueItems([...(added[client.id] ?? []), ...(client.context ?? [])]) : [];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const shown = entries.filter((e) => (kind === "all" || e.kind === kind) && hit([e.author?.name, "text" in e && e.text, e.kind === "report" && e.report, e.kind === "files" && e.files.map((f) => f.name).join(" "), e.kind === "integration" && e.integration.app].filter(Boolean).join(" ")));
  const list = reports.filter((r) => hit(`${r.name} ${r.meta ?? ""} ${r.rows.map((x) => x.label).join(" ")}`));
  const open = kpis.find((k) => k.id === metric);
  const last = useRef<ContextKpi | undefined>(undefined);
  if (open) last.current = open;
  const chart = open ?? (kpis.some((k) => k.id === last.current?.id) ? last.current : undefined);
  const add = (text: string, files: File[]) => {
    const base = { id: `${uid}n${entries.length}`, at: "Just now", author: me };
    const entry: ContextEntry = files.length ? { ...base, kind: "files", text: text || undefined, files: files.map((f) => ({ name: f.name, type: typeOf(f.name), size: sizeOf(f.size) })) } : { ...base, kind: "note", text };
    setAdded({ ...added, [client.id]: [entry, ...(added[client.id] ?? [])] });
    setKind("all"); setQuery(""); setNote("Context added");
    onAddContext?.(client.id, text, files);
  };
  const showReport = (name: string) => { setTab("reports"); setQuery(name); };
  return (
    <section className={cx("ax ax-client-context", className)} aria-label={client ? `${client.name}, client context` : "Client context"}>
      <Styles id="client-context" css={css} />
      <AgentStyles />
      <Picker clients={clients} client={client} onPick={choose} onCreate={create} />
      {!client ? <p className="ax-client-context__none">No clients yet. Create the first one above.</p> : <>
        {kpis.length > 0 && <div className="ax-client-context__kpis" key={client.id} data-open={!!open || undefined}>{kpis.map((k, i) => (
          <button key={k.id} type="button" className="ax-card" aria-pressed={metric === k.id} style={{ "--i": i } as CSSProperties} onClick={() => setMetric(metric === k.id ? null : k.id)}>
            <span className="ax-cut ax-muted" title={k.label}>{k.label}</span><b className="ax-cut ax-num">{k.value}</b>
            <span className="ax-client-context__trend">{k.change !== undefined && Number.isFinite(k.change) && <Tag tone={!k.change ? "gray" : k.change > 0 !== !!k.lowerIsBetter ? "green" : "red"}><span className="ax-num">{k.change > 0 ? "+" : k.change < 0 ? "−" : ""}{Math.abs(k.change)}%</span></Tag>}{!!k.series?.length && k.series.length > 1 && <Spark values={k.series} />}</span>
          </button>
        ))}</div>}
        <Fold open={!!open}>{chart && <div className="ax-card ax-client-context__chart"><div><b>{chart.label}</b><AxButton square aria-label={`Close ${chart.label}`} onClick={() => setMetric(null)}><Icon name="close" size={14} /></AxButton></div><TrendChart variant="area" height={130} zero={false} label={chart.label} labels={chart.labels ?? (chart.series ?? []).map((_, i) => `${i + 1}`)} format={(n) => (Math.abs(n) < 1000 ? String(+n.toFixed(1)) : formatCompact(n))} series={[{ label: chart.label, values: chart.series ?? [], color: "blue" }]} /></div>}</Fold>
        <div className="ax-client-context__bar">
          <SegmentedControl kind="tabs" variant="tray" aria-label="Client pages" value={tab} onChange={(t) => { setTab(t); setQuery(""); }} options={[{ value: "context", label: "Context", controls: `${uid}p` }, { value: "reports", label: "Reports", controls: `${uid}p` }, { value: "settings", label: "Settings", controls: `${uid}p` }]} />
          {tab !== "settings" && <div className="ax-client-context__find"><label><Icon name="search" size={14} /><input type="search" aria-label={`Search ${tab}`} placeholder={`Search ${tab}`} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
            {tab === "context" && <Listbox label="Filter context" value={kind} options={KINDS.map(([id, label]) => ({ id, label }))} onPick={(id) => setKind(id as Kind)} trigger={kind === "all" ? "Filter" : KINDS.find(([id]) => id === kind)![1]} />}</div>}
        </div>
        <div id={`${uid}p`} role="tabpanel" aria-label={{ context: "Context", reports: "Reports", settings: "Settings" }[tab]}>
          {tab === "context" && <>
            <Composer key={client.id} me={me} reports={reports.map((r) => r.name)} client={client.name} onAdd={add} />
            {shown.length ? <ol className="ax-client-context__line">{shown.map((e) => <Entry key={e.id} entry={e} reports={reports.map((r) => r.name)} onReport={showReport} />)}</ol> : <p className="ax-client-context__none">{entries.length ? "Nothing matches" : "No context yet. Add a goal, a decision or a file."}</p>}
          </>}
          {tab === "reports" && (list.length ? list.map((r) => <Report key={`${client.id}${r.id}`} report={r} start={list.length === 1 || r === reports[0]} />) : <p className="ax-client-context__none">{reports.length ? "Nothing matches" : "No reports yet"}</p>)}
          {tab === "settings" && <div className="ax-client-context__settings">{SETTINGS.map(([id, label, text]) => { const key = `${client.id}:${id}`; return <Switch key={key} placement="end" label={label} description={text} checked={settings[key] ?? id === "agents"} onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })} />; })}</div>}
        </div>
      </>}
      <Live>{note || (query ? `${tab === "context" ? shown.length : list.length} found` : "")}</Live>
    </section>
  );
}

const Spark = ({ values }: { values: number[] }) => {
  const min = Math.min(...values), span = Math.max(...values) - min || 1;
  return <svg className="ax-client-context__spark" viewBox="0 0 60 20" aria-hidden="true"><path pathLength={1} d={values.map((v, i) => `${i ? "L" : "M"}${(1 + (i / (values.length - 1)) * 58).toFixed(1)} ${(18 - ((v - min) / span) * 16).toFixed(1)}`).join("")} /></svg>;
};

/** A button with a list of options under it: arrows, Home, End, Enter and Escape */
function Listbox({ label, value, options, trigger, onPick, className, foot, wide }: { label: string; value: string; options: { id: string; label: ReactNode }[]; trigger: ReactNode; onPick: (id: string) => void; className?: string; foot?: (close: () => void) => ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const root = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null), button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useOutside(open, root, () => setOpen(false));
  useEffect(() => { if (open) list.current?.focus({ preventScroll: true }); }, [open]);
  const close = () => { setOpen(false); button.current?.focus(); };
  const show = () => { setAt(Math.max(0, options.findIndex((o) => o.id === value))); setOpen(!open); };
  const key = (e: KeyboardEvent) => {
    const next = moveIndex(e.key, at, options.length);
    if (next !== null) { e.preventDefault(); setAt(next); document.getElementById(`${id}${next}`)?.scrollIntoView?.({ block: "nearest" }); }
    if ((e.key === "Enter" || e.key === " ") && options[at]) { e.preventDefault(); onPick(options[at].id); close(); }
  };
  return (
    <div ref={root} className={cx("ax-client-context__box", className)} onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); close(); } }} onBlur={(e) => { if (open && e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button ref={button} type="button" className="ax-btn" data-tone={wide ? undefined : "secondary"} aria-haspopup="listbox" aria-expanded={open} aria-label={typeof trigger === "string" ? `${label}: ${trigger}` : undefined} onClick={show} onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); show(); } }}>{trigger}<Icon name="chevron" size={13} /></button>
      {open && <div className="ax-pop ax-client-context__pop" data-wide={wide || undefined}>
        <ul ref={list} role="listbox" tabIndex={0} aria-label={label} aria-activedescendant={options[at] ? `${id}${at}` : undefined} onKeyDown={key}>{options.map((o, i) => <li key={o.id} id={`${id}${i}`} role="option" aria-selected={o.id === value} data-active={i === at || undefined} onPointerMove={() => setAt(i)} onClick={() => { onPick(o.id); close(); }}>{o.label}{o.id === value && <Icon name="check" size={14} />}</li>)}</ul>
        {foot?.(close)}
      </div>}
    </div>
  );
}

const Logo = ({ client, size }: { client: ContextClient; size: number }) => <Mark name={client.name} size={size} color={typeof client.mark === "string" ? client.mark : undefined}>{typeof client.mark === "string" ? undefined : client.mark}</Mark>;

function Picker({ clients, client, onPick, onCreate }: { clients: ContextClient[]; client?: ContextClient; onPick: (id: string) => void; onCreate: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <Listbox wide className="ax-client-context__switch" label="Clients" value={client?.id ?? ""} onPick={onPick}
      options={clients.map((c) => ({ id: c.id, label: <><Logo client={c} size={24} /><span className="ax-client-context__who"><span className="ax-cut">{c.name}</span>{c.meta && <span className="ax-cut ax-muted">{c.meta}</span>}</span></> }))}
      trigger={client ? <><Logo client={client} size={32} /><span className="ax-client-context__who"><b className="ax-cut" title={client.name}>{client.name}</b>{client.meta && <span className="ax-cut ax-muted">{client.meta}</span>}</span></> : "New client"}
      foot={(close) => <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; onCreate(name.trim()); setName(""); close(); }}><input aria-label="Name of the new client" placeholder="New client" value={name} onChange={(e) => setName(e.target.value)} /><AxButton square type="submit" aria-label="Create client" disabled={!name.trim()}><Icon name="plus" size={15} /></AxButton></form>} />
  );
}

function Composer({ me, reports, client, onAdd }: { me: { name: string; avatar?: string }; reports: string[]; client: string; onAdd: (text: string, files: File[]) => void }) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [caret, setCaret] = useState(0);
  const [hidden, setHidden] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null), picker = useRef<HTMLInputElement>(null);
  const id = useId();
  const typed = /(?:^|\s)@([^@\n]{0,24})$/.exec(text.slice(0, caret))?.[1];
  const names = typed === undefined || hidden ? [] : reports.filter((r) => r.toLowerCase().startsWith(typed.toLowerCase()) && r !== typed.trim());
  const ready = !!text.trim() || files.length > 0;
  const mention = (name: string) => {
    const start = caret - (typed?.length ?? 0), next = `${text.slice(0, start)}${name} ${text.slice(caret)}`;
    setText(next); setCaret(start + name.length + 1); setHidden(true);
    requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(start + name.length + 1, start + name.length + 1); });
  };
  const send = () => { if (!ready) return; onAdd(text.trim(), files); setText(""); setFiles([]); field.current?.focus(); };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); return send(); }
    if (names.length && !e.nativeEvent.isComposing) { if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) { e.preventDefault(); mention(names[0]); } if (e.key === "Escape") { e.stopPropagation(); setHidden(true); } }
  };
  return (
    <div className="ax-card ax-client-context__composer">
      <div className="ax-client-context__write"><Avatar name={me.name} src={me.avatar} size={24} aria-hidden="true" />
        <textarea ref={field} rows={1} value={text} aria-label={`Add context for ${client}`} aria-controls={names.length ? id : undefined} placeholder="Add a goal, a decision or a file. @ names a report" onKeyDown={key} onSelect={(e) => setCaret(e.currentTarget.selectionStart)} onChange={(e) => { setText(e.target.value); setCaret(e.target.selectionStart); setHidden(false); }} /></div>
      {names.length > 0 && <ul id={id} role="listbox" aria-label="Reports" className="ax-pop ax-client-context__names">{names.map((n, i) => <li key={n} role="option" aria-selected={i === 0} data-active={!i || undefined} onPointerDown={(e) => { e.preventDefault(); mention(n); }}><Icon name="file" size={14} />{n}{!i && <kbd className="ax-kbd">↵</kbd>}</li>)}</ul>}
      {files.length > 0 && <ul className="ax-client-context__files">{files.map((f, i) => <FileChip key={i} file={{ name: f.name, type: typeOf(f.name), size: sizeOf(f.size) }} onRemove={() => setFiles(files.filter((_, j) => j !== i))} />)}</ul>}
      <div className="ax-client-context__send"><input ref={picker} type="file" multiple hidden onChange={(e) => { setFiles([...files, ...(e.target.files ?? [])]); e.target.value = ""; }} />
        <AxButton square aria-label="Attach files" onClick={() => picker.current?.click()}><Icon name="link" size={15} /></AxButton><AxButton tone="primary" disabled={!ready} onClick={send}>Add</AxButton></div>
    </div>
  );
}

const FileChip = ({ file, onRemove }: { file: ContextFile; onRemove?: () => void }) => <li><Tag tone={TYPE_TONES[file.type ?? "doc"] ?? "gray"}>{(file.type ?? "doc").toUpperCase()}</Tag><span className="ax-cut" title={file.name}>{file.name}</span>{file.size && <span className="ax-muted ax-num">{file.size}</span>}{onRemove && <button type="button" aria-label={`Remove ${file.name}`} onClick={onRemove}><Icon name="close" size={12} /></button>}</li>;

function Entry({ entry: e, reports, onReport }: { entry: ContextEntry; reports: string[]; onReport: (name: string) => void }) {
  const chip = (name: string, key?: number) => <button key={key} type="button" className="ax-client-context__mention" onClick={() => onReport(name)}>{name}</button>;
  const rich = (text: string) => {
    const names = [...reports].sort((a, b) => b.length - a.length).map((r) => r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    return names.length ? text.split(new RegExp(`@(${names.join("|")})`)).map((part, i) => (i % 2 ? chip(part, i) : part)) : text;
  };
  const text = "text" in e && e.text;
  const act = { note: "added a note", report: "added a report", files: `added ${e.kind === "files" && e.files.length > 1 ? `${e.files.length} files` : "a file"}`, integration: "" }[e.kind];
  return (
    <li className="ax-client-context__entry">
      <span className="ax-client-context__dot" aria-hidden="true">{e.author ? <Avatar name={e.author.name} src={e.author.avatar} size={24} /> : <Icon name="link" size={13} />}</span>
      <div>
        <p className="ax-client-context__by">{e.kind === "integration" ? <><b>{e.integration.app}</b> {e.integration.connected ? "connected" : "disconnected"}</> : <><b>{e.author?.name ?? "Someone"}</b> {act}</>}<time className="ax-num">{e.at}</time></p>
        {text && <p>{rich(text)}</p>}
        {e.kind === "report" && <p>{reports.includes(e.report) ? chip(e.report) : e.report}</p>}
        {e.kind === "files" && <ul className="ax-client-context__files">{e.files.map((f, i) => <FileChip key={i} file={f} />)}</ul>}
        {e.kind === "integration" && <p className="ax-client-context__sync ax-muted"><Icon name={e.integration.connected ? "refresh" : "close"} size={13} data-spin={(e.integration.connected && e.integration.syncing) || undefined} />{!e.integration.connected ? "No longer syncing" : e.integration.syncing ? "Syncing now" : "Up to date"}</p>}
      </div>
    </li>
  );
}

function Report({ report, start }: { report: ContextReport; start: boolean }) {
  const [open, setOpen] = useState(start);
  const [row, setRow] = useState<number | null>(null);
  const id = useId();
  const num = (s?: string) => parseFloat((s ?? "").replace(/[^\d.\-]/g, ""));
  return (
    <div className="ax-card ax-client-context__report">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><Icon name="file" size={15} /><b className="ax-cut">{report.name}</b>{report.meta && <span className="ax-cut ax-muted">{report.meta}</span>}<Icon name="chevron" size={14} data-open={open || undefined} /></button>
      <Fold open={open} id={id}><div className="ax-client-context__rows">{report.rows.map((r, i) => {
        const change = (num(r.value) / num(r.previous) - 1) * 100;
        return <button key={i} type="button" aria-pressed={row === i} onClick={() => setRow(row === i ? null : i)}><span className="ax-cut">{r.label}</span>{row === i && r.previous && <span className="ax-num ax-muted ax-in">before {r.previous}{Number.isFinite(change) && ` · ${change < 0 ? "−" : "+"}${Math.abs(change).toFixed(1)}%`}</span>}<b className="ax-num">{r.value}</b></button>;
      })}</div></Fold>
    </div>
  );
}

const css = /* css */ `
.ax-client-context { container-type: inline-size; width: 100%; }
.ax-client-context b { font-weight: 600; }
.ax-client-context__none { padding: 36px 16px; text-align: center; color: var(--x-muted); }
.ax-client-context__box { position: relative; flex: none; }
.ax-client-context__switch { width: fit-content; max-width: 100%; margin: 0 0 12px -6px; }
.ax-client-context__switch > .ax-btn { height: 44px !important; max-width: 100%; padding: 0 8px 0 6px !important; gap: 10px; color: var(--x-ink) !important; font-weight: 400; }
.ax-client-context__who { display: grid; min-width: 0; line-height: 18px; text-align: start; }
.ax-client-context__who b { font-size: 15px; line-height: 20px; }
.ax-client-context__who .ax-muted { font-size: 12px; }
.ax-client-context__pop { top: calc(100% + 4px); inset-inline-end: 0; min-width: 160px; padding: 4px; transform-origin: top right; }
.ax-client-context__pop[data-wide] { inset-inline: 0 auto; width: max-content; min-width: 260px; max-width: min(340px, 100cqw); transform-origin: top left; }
.ax-client-context__pop ul { max-height: 260px; overflow: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; outline: 0 !important; }
.ax-client-context :is(.ax-client-context__pop, .ax-client-context__names) li { display: flex; align-items: center; gap: 9px; min-height: 30px; padding: 4px 8px; border-radius: var(--x-r); cursor: pointer; }
.ax-client-context__pop li > svg { margin-inline-start: auto; flex: none; color: var(--x-muted); }
.ax-client-context li[data-active] { background: var(--x-subtle); }
.ax-client-context__pop form { display: flex; gap: 4px; margin-top: 4px; padding: 5px 0 1px 8px; border-top: 1px solid var(--x-border); }
.ax-client-context__pop form input { flex: 1; }
.ax-client-context__kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.ax-client-context__kpis > button { display: grid; grid-template-columns: minmax(0, 1fr); padding: 11px 14px 12px; text-align: start; animation: ax-in .4s var(--x-ease) calc(var(--i) * 50ms) backwards; transition: opacity .2s, background-color .15s; }
.ax-client-context__kpis > button:hover { background: color-mix(in srgb, var(--x-subtle) 55%, var(--x-surface)); }
.ax-client-context__kpis[data-open] > [aria-pressed="false"] { opacity: .5; }
.ax-client-context__kpis .ax-muted { font-size: 12px; }
.ax-client-context__kpis b { font-size: 20px; line-height: 28px; letter-spacing: -.02em; }
.ax-client-context__trend { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 22px; margin-top: 2px; }
.ax-client-context__spark { width: 60px; height: 20px; overflow: visible; fill: none; stroke: var(--x-blue); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.ax-client-context__spark path { stroke-dasharray: 1; animation: ax-client-context-draw .8s var(--x-ease) .15s backwards; }
.ax-client-context__chart { margin: 10px 1px 2px; padding: 10px 14px 12px; }
.ax-client-context__chart > div:first-child { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.ax-client-context__bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin: 18px 0 12px; }
.ax-client-context__find { display: flex; gap: 6px; min-width: 0; }
.ax-client-context__find label { display: flex; align-items: center; gap: 7px; flex: 1; width: 180px; min-width: 0; height: 28px; padding: 0 9px; border-radius: var(--x-r); color: var(--x-muted); background: color-mix(in srgb, var(--x-ink) 5%, transparent); }
.ax-client-context__find label:focus-within, .ax-client-context__composer:focus-within { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-client-context__find label > svg { flex: none; }
.ax-client-context__find input { width: 100%; color: var(--x-ink); }
.ax-client-context__composer { position: relative; padding: 10px; }
.ax-client-context__write { display: flex; gap: 10px; }
.ax-client-context__write textarea { flex: 1; min-height: 24px; max-height: 160px; padding: 2px 0; resize: none; field-sizing: content; }
.ax-client-context__names { top: 40px; inset-inline-start: 40px; min-width: 220px; padding: 4px; }
.ax-client-context__names li svg { flex: none; color: var(--x-muted); }
.ax-client-context__names kbd { margin-inline-start: auto; font-family: inherit; }
.ax-client-context__send { display: flex; justify-content: flex-end; gap: 4px; margin-top: 6px; }
.ax-client-context__files { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.ax-client-context__write ~ .ax-client-context__files { margin-inline-start: 34px; }
.ax-client-context__files li { display: inline-flex; align-items: center; gap: 7px; max-width: 100%; height: 30px; padding: 0 9px 0 5px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--x-border); font-size: 12px; }
.ax-client-context__files .ax-tag { height: 18px; padding: 0 5px; font-size: 10px; line-height: 18px; }
.ax-client-context__files button { display: grid; padding: 2px; border-radius: 4px; color: var(--x-muted); }
@media (hover: hover) { .ax-client-context__files button { opacity: 0; } .ax-client-context__files li:hover button, .ax-client-context__files button:focus-visible { opacity: 1; } }
.ax-client-context__line { margin-top: 18px; }
.ax-client-context__entry { position: relative; display: flex; gap: 12px; padding: 0 10px 20px; animation: ax-client-context-in .36s var(--x-ease); }
.ax-client-context__entry:not(:last-child)::before { content: ""; position: absolute; inset-inline-start: 21.5px; top: 28px; bottom: 4px; width: 1px; background: var(--x-border); }
.ax-client-context__entry > div { flex: 1; min-width: 0; padding-top: 2px; overflow-wrap: anywhere; }
.ax-client-context__dot { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: 50%; background: var(--x-subtle); color: var(--x-muted); }
.ax-client-context__by { display: flex; flex-wrap: wrap; gap: 0 4px; color: var(--x-muted); }
.ax-client-context__by b { font-weight: 500; color: var(--x-ink); }
.ax-client-context__by time { margin-inline-start: auto; font-size: 12px; }
.ax-client-context__mention { padding: 0 5px; border-radius: 4px; font-weight: 500; color: color-mix(in srgb, var(--x-blue) 80%, var(--x-ink)); background: color-mix(in srgb, var(--x-blue) 11%, transparent); }
.ax-client-context__sync { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.ax-client-context__sync [data-spin] { animation: ax-spin 1.4s linear infinite; }
.ax-client-context__report { margin-bottom: 8px; }
.ax-client-context__report > button { display: flex; align-items: center; gap: 9px; width: 100%; height: 42px; padding: 0 12px; border-radius: inherit; }
.ax-client-context__report > button > svg { flex: none; color: var(--x-muted); }
.ax-client-context__report > button > svg:last-child { margin-inline-start: auto; transition: transform .28s var(--x-ease); }
.ax-client-context__report [data-open]:is(svg) { transform: rotate(180deg); }
.ax-client-context__report .ax-muted { font-size: 12px; }
.ax-client-context__rows { padding: 0 4px 5px; }
.ax-client-context__rows button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 34px; padding: 0 8px; border-radius: var(--x-r); }
.ax-client-context__rows button > .ax-cut { flex: 1; }
.ax-client-context__rows button:hover, .ax-client-context__rows [aria-pressed="true"] { background: var(--x-subtle); }
.ax-client-context__rows b { font-weight: 500; }
.ax-client-context__settings { display: grid; gap: 14px; padding: 6px 2px; }
@container (max-width: 680px) {
  .ax-client-context__kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ax-client-context__bar > :first-child, .ax-client-context__find { width: 100%; }
  .ax-client-context__bar [role="tablist"], .ax-client-context__bar [role="tablist"] [role="tab"] { flex: 1; justify-content: center; }
}
@media (pointer: coarse) { .ax-client-context__find label { height: 36px; } .ax-client-context :is(.ax-client-context__pop, .ax-client-context__names) li { min-height: 40px; } }
@keyframes ax-client-context-draw { from { stroke-dashoffset: 1; } }
@keyframes ax-client-context-in { from { opacity: 0; transform: translateY(-10px); } }
@media (prefers-reduced-motion: reduce) { .ax-client-context__sync [data-spin] { animation: none !important; } }
`;
