"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../components/button";
import { AlertDialog, Dialog } from "../components/dialog";
import { Switch } from "../components/switch";
import { TextArea } from "../components/text-area";
import { TextField } from "../components/text-field";
import { cx, Icon, Live, Mark, Styles } from "../lib/core";
import { AppShell, appNav, Detail, DetailSection, EmptyState, Facts, List, ListHead, ListRow, Loading, Page, PageHeader, PageTabs, PageToolbar, SearchField, ShellIcon, SkeletonRows, useNotify, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Integrations – the apps to connect, by category. Connect works from the row; a row opens what the app may do on the
 * right. The head with categories and search stays while the list scrolls.
 */

export type IntegrationsScreenApp = {
  id: string;
  name: string;
  description: string;
  category: string;
  logo?: ReactNode;
  /** Tints the letter that stands in for a logo */
  color?: string;
  connected?: boolean;
  /** Who connected it, e.g. "alex@acme.example" */
  account?: string;
  /** What it may do once connected; each can be switched off */
  can?: string[];
};
export type IntegrationsScreenProps = {
  /** The apps. Pass a stable array (state) */
  apps?: IntegrationsScreenApp[];
  /** Connect. A promise keeps the button busy until it settles; a rejection leaves the app unconnected */
  onConnect?: (app: IntegrationsScreenApp) => void | Promise<unknown>;
  onDisconnect?: (app: IntegrationsScreenApp) => void;
  /** The request form was sent */
  onRequest?: (request: { name: string; reason: string }) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Two sections of gray rows; wins over empty */
  loading?: boolean;
  /** No integrations at all */
  empty?: boolean;
  /** Called with the label of a sidebar item or project */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: IntegrationsScreenApp[] = [
  { id: "slack", name: "Slack", category: "Messages", color: "#7c3aed", description: "Post updates and answer questions in channels", connected: true, account: "acme.slack.com", can: ["Read channels it was added to", "Post messages"] },
  { id: "gmail", name: "Gmail", category: "Messages", color: "#d93025", description: "Read, sort and draft mail", connected: true, account: "alex@acme.example", can: ["Read mail", "Write drafts", "Send mail"] },
  { id: "teams", name: "Microsoft Teams", category: "Messages", color: "#4f52b2", description: "Work with chats and meetings", can: ["Read chats", "Post messages"] },
  { id: "notion", name: "Notion", category: "Files", color: "#8a8a8a", description: "Search pages and write new ones", connected: true, account: "Acme workspace", can: ["Read pages", "Create pages", "Edit pages"] },
  { id: "drive", name: "Google Drive", category: "Files", color: "#188038", description: "Find documents, sheets and slides", can: ["Read files", "Create files"] },
  { id: "dropbox", name: "Dropbox", category: "Files", color: "#0061ff", description: "Read and store files", can: ["Read files", "Upload files"] },
  { id: "github", name: "GitHub", category: "Development", color: "#8a8a8a", description: "Read code, open issues and pull requests", can: ["Read repositories", "Open pull requests"] },
  { id: "linear", name: "Linear", category: "Development", color: "#5e6ad2", description: "Create and update issues", can: ["Read issues", "Create issues"] },
  { id: "figma", name: "Figma", category: "Development", color: "#e0559b", description: "Read designs and leave comments", can: ["Read files", "Write comments"] },
  { id: "hubspot", name: "HubSpot", category: "Sales", color: "#e8703a", description: "Keep contacts and deals up to date", can: ["Read contacts", "Update deals"] },
  { id: "salesforce", name: "Salesforce", category: "Sales", color: "#0d9dda", description: "Look up accounts and log activity", can: ["Read accounts", "Log activity"] },
  { id: "stripe", name: "Stripe", category: "Finance", color: "#635bff", description: "Look up payments and invoices", can: ["Read payments", "Read customers"] },
  { id: "xero", name: "Xero", category: "Finance", color: "#0aa5cf", description: "Match invoices with your books", can: ["Read invoices", "Create bills"] },
];
const ALL = "All", ON = "Connected";

export function IntegrationsScreen({ apps = SAMPLE, onConnect, onDisconnect, onRequest, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, onNavigate, className }: IntegrationsScreenProps) {
  const notify = useNotify();
  const [seen, setSeen] = useState(apps);
  const [list, setList] = useState(apps);
  if (seen !== apps) { setSeen(apps); setList(apps); }
  const all = empty ? [] : list;
  const [tab, setTab] = useState(ALL);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [off, setOff] = useState<Record<string, string[]>>({});
  const [leaving, setLeaving] = useState<IntegrationsScreenApp | null>(null);
  const [asking, setAsking] = useState<{ name: string; reason: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const connect = async (app: IntegrationsScreenApp) => {
    if (busy.includes(app.id)) return;
    setBusy((b) => [...b, app.id]);
    try {
      await (onConnect ? onConnect(app) : new Promise((done) => setTimeout(done, 700)));
      if (!alive.current) return;
      setList((l) => l.map((a) => (a.id === app.id ? { ...a, connected: true, account: a.account ?? user.email ?? user.name } : a)));
      notify(`${app.name} connected`, { kind: "success" });
    } catch { if (alive.current) notify(`${app.name} didn't connect`, { kind: "error", description: "Nothing was changed. Try again in a moment.", action: { label: "Try again", onClick: () => void connect(app) } }); }
    if (alive.current) setBusy((b) => b.filter((id) => id !== app.id));
  };
  const disconnect = (app: IntegrationsScreenApp) => { setList((l) => l.map((a) => (a.id === app.id ? { ...a, connected: false } : a))); onDisconnect?.(app); setLeaving(null); notify(`${app.name} disconnected`); };
  const button = (app: IntegrationsScreenApp) => app.connected ? <span className="ax-integrations-on"><Icon name="check" size={13} />Connected</span> : <Button size="sm" variant="secondary" loading={busy.includes(app.id)} aria-label={`Connect ${app.name}`} onClick={() => void connect(app)}>Connect</Button>;

  const categories = [...new Set(all.map((a) => a.category))];
  const words = query.trim().toLowerCase();
  const shown = all.filter((a) => (tab === ALL || (tab === ON ? a.connected : a.category === tab)) && `${a.name} ${a.description} ${a.category}`.toLowerCase().includes(words));
  const open = all.find((a) => a.id === openId);
  const area = useWorkArea({ newTab: false, defaultOpen: false, tabs: [{ id: "app", title: open?.name ?? "Integration", icon: open ? <Mark name={open.name} color={open.color} size={14}>{open.logo}</Mark> : undefined, content: open ? (
    <Detail leading={<Mark name={open.name} color={open.color} size={36}>{open.logo}</Mark>} title={open.name} text={open.description} actions={open.connected ? <Button size="sm" variant="secondary" onClick={() => setLeaving(open)}>Disconnect</Button> : button(open)}>
      <DetailSection title="About"><Facts items={[{ label: "Category", value: open.category }, { label: "Status", value: open.connected ? "Connected" : "Not connected" }, { label: "Account", value: open.connected ? open.account : undefined }]} /></DetailSection>
      {!!open.can?.length && <DetailSection title={open.connected ? "It may" : "Once connected it may"}>{open.connected ? open.can.map((c) => <div key={c} className="ax-integrations-may"><Switch size="sm" placement="end" label={c} checked={!off[open.id]?.includes(c)} onChange={(e) => { const on = e.currentTarget.checked; setOff((o) => ({ ...o, [open.id]: on ? (o[open.id] ?? []).filter((x) => x !== c) : [...(o[open.id] ?? []), c] })); }} /></div>) : <ul className="ax-integrations-can">{open.can.map((c) => <li key={c}><Icon name="check" size={13} />{c}</li>)}</ul>}</DetailSection>}
    </Detail>
  ) : <EmptyState bare tall icon={null} title="No integration open" text="Pick one to see what it may do." /> }] });

  const section = (title: string, rows: IntegrationsScreenApp[]) => rows.length > 0 && (
    <section key={title} className="ax-integrations-set">
      <ListHead count={rows.length}>{title}</ListHead>
      <List label={title} jk={false}>{rows.map((a) => <ListRow key={a.id} leading={<Mark name={a.name} color={a.color} size={28}>{a.logo}</Mark>} title={a.name} text={a.description} selected={a.id === openId && area.isOpen} label={`${a.name}, ${a.description}${a.connected ? ", connected" : ""}`} onOpen={() => { setOpenId(a.id); area.show("app"); }} actions={button(a)} />)}</List>
    </section>
  );
  const request = <Button size="sm" variant="secondary" aria-label="Request integration" icon={<Icon name="plus" size={14} />} onClick={() => setAsking({ name: query.trim(), reason: "" })}><span className="ax-integrations-wide">Request</span></Button>;
  const send = () => { if (!asking?.name.trim()) return; onRequest?.({ name: asking.name.trim(), reason: asking.reason.trim() }); setAsking(null); notify("Request sent", { kind: "success", description: `We will tell you when ${asking.name.trim()} is ready.` }); };
  const tabs = [{ id: ALL, label: ALL }, { id: ON, label: ON, count: all.filter((a) => a.connected).length }, ...(categories.length ? categories : [...new Set(SAMPLE.map((a) => a.category))]).map((c) => ({ id: c, label: c }))];

  return (
    <AppShell active="Integrations" nav={appNav} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Integration" notify={notify} className={cx("ax-integrations", className)}>
      <Styles id="integrations" css={css} />
      <PageHeader title="Integrations" count={loading ? undefined : all.length} actions={request} />
      <PageToolbar label="Category and search" className="ax-integrations-bar" end={<SearchField value={query} onChange={setQuery} placeholder="Search integrations" />}><div className="ax-integrations-tabs"><PageTabs label="Category" value={tab} onChange={setTab} tabs={tabs} /></div></PageToolbar>
      <Page width={760}>
        {loading ? <Loading label="Loading integrations">{[3, 5].map((n) => <div key={n} className="ax-integrations-gray"><SkeletonRows count={n} /></div>)}</Loading>
          : !all.length ? <EmptyState title="No integrations yet" text="Apps you can connect show up here. Tell us which one you need." icon={<ShellIcon name="plug" size={18} />} action={<Button size="sm" variant="secondary" onClick={() => setAsking({ name: "", reason: "" })}>Request integration</Button>} />
          : !shown.length ? <EmptyState bare icon={null} title={words ? `No app called “${query.trim()}”` : "Nothing connected yet"} text={words ? "You can ask for it." : "Connect an app and it shows up here."} action={words ? <Button size="sm" variant="secondary" onClick={() => setAsking({ name: query.trim(), reason: "" })}>Request integration</Button> : undefined} />
          : tab !== ALL ? section(tab, shown) : <>{section(ON, shown.filter((a) => a.connected))}{categories.map((c) => section(c, shown.filter((a) => a.category === c && !a.connected)))}</>}
      </Page>
      <Live>{loading ? "" : `${shown.length} integrations`}</Live>
      <Dialog open={!!asking} onOpenChange={(next) => !next && setAsking(null)} size="sm" title="Request integration" footer={<><Button variant="secondary" onClick={() => setAsking(null)}>Cancel</Button><Button variant="primary" disabled={!asking?.name.trim()} onClick={send}>Send request</Button></>}>
        {asking && <div className="ax ax-integrations-form"><TextField label="App" placeholder="e.g. Airtable" autoComplete="off" value={asking.name} onChange={(e) => setAsking({ ...asking, name: e.target.value })} /><TextArea label="What would you use it for?" optional minRows={3} maxRows={6} value={asking.reason} onChange={(e) => setAsking({ ...asking, reason: e.target.value })} onSubmitShortcut={send} /></div>}
      </Dialog>
      <AlertDialog open={!!leaving} onOpenChange={(next) => !next && setLeaving(null)} title={`Disconnect ${leaving?.name ?? ""}?`} description="Agents stop working with it at once. You can connect it again later." confirmLabel="Disconnect" danger onConfirm={() => { if (leaving) disconnect(leaving); }} />
    </AppShell>
  );
}

const css = /* css */ `
.ax-integrations-bar { flex-wrap: nowrap; border-bottom: .5px solid var(--x-border); } .ax-integrations-tabs { min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 2px; margin: -2px; } .ax-integrations-tabs > * { width: max-content; }
.ax-integrations-set .ax-shell-listhead { position: sticky; top: -8px; z-index: 2; margin-top: 8px; background: var(--x-surface); }
.ax-integrations-set .ax-shell-row > :first-child { min-height: 54px; } .ax-integrations-gray { margin-top: 28px; }
.ax-integrations-on { display: inline-flex; align-items: center; gap: 5px; padding: 0 8px; font-size: 12px; color: var(--x-green); animation: ax-in .3s var(--x-ease); }
.ax-integrations-may { padding: 7px 0; } .ax-integrations-can li { display: flex; align-items: center; gap: 8px; min-height: 26px; } .ax-integrations-can svg { color: var(--x-muted); }
.ax-integrations-form { display: grid; gap: 14px; }
@container ax-shell-main (max-width: 700px) { .ax-integrations-bar { flex-wrap: wrap; } .ax-integrations-tabs { width: 100%; } .ax-integrations .ax-shell-end { width: 100%; margin-left: 0; } .ax-integrations .ax-shell-search { width: 100%; } }
@container ax-shell-main (max-width: 460px) { .ax-integrations-wide { display: none; } }
`;
