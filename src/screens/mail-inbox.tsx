"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Avatar } from "../components/avatar";
import { Button } from "../components/button";
import { Checkbox } from "../components/checkbox";
import { ContextMenu, type ContextMenuItem } from "../components/context-menu";
import { DropdownMenu } from "../components/dropdown-menu";
import { MailCompose, type MailSegment } from "../components/mail-compose";
import { TextArea } from "../components/text-area";
import { PixelMark, Tag, type Tone } from "../lib/agent";
import { AxButton, cx, Icon, Live, moveIndex, Styles } from "../lib/core";
import { AppShell, appNav, Detail, EmptyState, FileGlyph, Loading, Page, PageHeader, PageToolbar, ShellIcon, SkeletonRows, useNotify, useWorkArea, type ShellArtifact, type ShellUser } from "../lib/shell";

/*
 * Mail / Inbox – a mailbox an agent sorted: what needs you, what it already wrote a reply to, and updates. A mail opens
 * in its own tab on the right with the agent's note and the reply.
 */

export type MailInboxGroup = "needs" | "drafted" | "updates";
export type MailInboxLabel = "customer" | "billing" | "product" | "partner" | "team" | "security";
export type MailInboxMail = {
  id: string;
  from: string;
  email?: string;
  subject: string;
  body: string;
  group: MailInboxGroup;
  label?: MailInboxLabel;
  /** Minutes since it came */
  minutes: number;
  unread?: boolean;
  starred?: boolean;
  /** File name */
  attachment?: string;
  /** The reply the agent wrote */
  draft?: string;
  /** The agent still writes its reply */
  drafting?: boolean;
  /** Why it needs you */
  why?: string;
  /** What it says, in a line */
  summary?: string;
};
export type MailInboxScreenProps = {
  /** The mail. Pass a stable array (state) */
  mail?: MailInboxMail[];
  /** Send or ⌘↵ in the reply under an open mail, with the text */
  onSend?: (mail: MailInboxMail, text: string) => void;
  /** Attachments by file name; each opens in a tab */
  files?: Record<string, ShellArtifact>;
  /** Gray rows */
  loading?: boolean;
  /** No mail – inbox zero */
  empty?: boolean;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: MailInboxMail[] = [
  { id: "m1", from: "Ingrid Solberg", email: "ingrid@northwind.example", subject: "Contract for the second warehouse", body: "Hi Alex,\n\nour lawyers are fine with everything except the notice period. Could we make it 60 days instead of 90? If that works for you I can sign on Friday.\n\nBest\nIngrid", group: "needs", label: "customer", minutes: 12, unread: true, attachment: "contract-v3.md", why: "She asks for a shorter notice period. Only you can agree to that." },
  { id: "m2", from: "Tomas Rivera", email: "tomas@copperline.example", subject: "Discount for a two-year plan?", body: "Hello,\n\nwe would commit to two years if the price per seat comes down a little. What can you offer for 240 seats?\n\nTomas", group: "needs", label: "customer", minutes: 48, unread: true, why: "A discount above 10% needs your approval." },
  { id: "m3", from: "Security team", email: "security@acme.example", subject: "New sign-in from Lisbon", body: "Someone signed in to your account from Lisbon at 08:14.\n\nIf this was you, there is nothing to do.", group: "needs", label: "security", minutes: 95, why: "Your calendar says Berlin today. Please check whether this was you." },
  { id: "m4", from: "Lena Hart", email: "lena@brightfold.example", subject: "How do we export the timeline?", body: "Hi team,\n\nis there a way to get the timeline out as a spreadsheet? We need it for a client on Thursday.\n\nThanks, Lena", group: "drafted", label: "product", minutes: 130, unread: true, draft: "Hi Lena,\n\nyes: open the timeline, then choose Export and Spreadsheet in the menu at the top right. Dates and owners come along.\n\nBest\nAlex" },
  { id: "m5", from: "Marcus Oyelaran", email: "marcus@haldenhealth.example", subject: "Invoice shows the old address", body: "Hello,\n\nour last invoice still has the address from before the move. Can you send a corrected one?\n\nMarcus", group: "drafted", label: "billing", minutes: 210, attachment: "invoice-2043.csv", drafting: true, draft: "Hi Marcus,\n\nsorry about that. The address is updated and a corrected invoice is attached to this mail.\n\nBest\nAlex" },
  { id: "m6", from: "Nadia Haddad", email: "nadia@orbitalfreight.example", subject: "Joint webinar in February", body: "Hi Alex,\n\nwould the second week of February suit you for the webinar? We can bring about 200 people.\n\nNadia", group: "drafted", label: "partner", minutes: 340, draft: "Hi Nadia,\n\nTuesday or Wednesday that week would be great. I will send you an outline by Friday.\n\nBest\nAlex" },
  { id: "m7", from: "Priya Shah", email: "priya@acme.example", subject: "Notes from the planning round", body: "Notes are in the shared folder. The import work moves to January, everything else stays.", group: "updates", label: "team", minutes: 420, summary: "Import work moves to January, nothing else changes." },
  { id: "m8", from: "Payments", email: "no-reply@payments.example", subject: "Your payout is on its way", body: "A payout of $18,240.00 should arrive in two working days.", group: "updates", label: "billing", minutes: 1500, summary: "$18,240 arrives in two working days." },
  { id: "m9", from: "Jonas Weber", email: "jonas@acme.example", subject: "Release 4.2 is out", body: "Release 4.2 went out this morning. No problems so far.", group: "updates", label: "product", minutes: 2900, summary: "4.2 is live, no problems so far." },
];
const FILES: Record<string, ShellArtifact> = {
  "contract-v3.md": { doc: { title: "Service contract, second warehouse", paragraphs: ["This contract covers the use of the service at the second warehouse from January 1.", "Either side can end it in writing with 90 days' notice."], bullets: ["Term: 24 months", "Fee: $7,000 a month", "Support: working days, 8 to 18"] } },
  "invoice-2043.csv": { table: [["Item", "Seats", "Price", "Total"], ["Team plan", "42", "24", "=B2*C2"], ["Extra storage", "1", "90", "=B3*C3"], ["Total", "", "", "=SUM(D2:D3)"]] },
};
const GROUPS: Record<MailInboxGroup, string> = { needs: "Needs you", drafted: "Reply drafted", updates: "Updates" };
const GROUP_IDS = Object.keys(GROUPS) as MailInboxGroup[];
const LABELS: Record<MailInboxLabel, { label: string; tone: Tone }> = { customer: { label: "Customer", tone: "blue" }, billing: { label: "Billing", tone: "amber" }, product: { label: "Product", tone: "purple" }, partner: { label: "Partner", tone: "teal" }, team: { label: "Team", tone: "gray" }, security: { label: "Security", tone: "red" } };
const LABEL_IDS = Object.keys(LABELS) as MailInboxLabel[];
const BOXES = { inbox: "Inbox", starred: "Starred", snoozed: "Snoozed", sent: "Replied", archive: "Archive", trash: "Trash" };
type Box = keyof typeof BOXES;
type Item = MailInboxMail & { box: "inbox" | "snoozed" | "archive" | "trash"; reply?: string };
const items = (mail: MailInboxMail[]): Item[] => mail.map((m) => ({ ...m, box: "inbox" }));
const ago = (n: number) => (!Number.isFinite(n) || n < 1 ? "now" : n < 60 ? `${Math.floor(n)}m` : n < 1440 ? `${Math.floor(n / 60)}h` : `${Math.floor(n / 1440)}d`);
const tabOf = (id: string) => `mail-${id}`;

export function MailInboxScreen({ mail, onSend, files = FILES, loading, empty, workspace = "affectui", user = { name: "Alex Morgan" }, onNavigate, className }: MailInboxScreenProps) {
  const notify = useNotify();
  const given = mail ?? SAMPLE;
  const [seen, setSeen] = useState({ given, empty });
  const [list, setList] = useState<Item[]>(() => (empty ? [] : items(given)));
  if (seen.given !== given || seen.empty !== empty) { setSeen({ given, empty }); setList(empty ? [] : items(given)); }
  const [box, setBox] = useState<Box>("inbox");
  const [labels, setLabels] = useState<MailInboxLabel[]>([]);
  const [folded, setFolded] = useState<MailInboxGroup[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [stop, setStop] = useState<string | null>(null);
  const [openIds, setOpenIds] = useState<string[]>(() => (empty || !given[0] ? [] : [given[0].id]));
  const [composing, setComposing] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  const patch = (ids: string[], change: Partial<Item>) => setList((all) => all.map((m) => (ids.includes(m.id) ? { ...m, ...change } : m)));
  // The sample's agent finishes its last draft while you look
  useEffect(() => { if (mail || loading || empty) return; const timer = setTimeout(() => setList((all) => all.map((m) => (m.drafting ? { ...m, drafting: false } : m))), 4200); return () => clearTimeout(timer); }, [mail, loading, empty]);

  const shown = list.filter((m) => (box === "inbox" ? m.box === "inbox" : box === "starred" ? m.starred && m.box !== "trash" : box === "sent" ? !!m.reply : m.box === box) && (!labels.length || (m.label && labels.includes(m.label))));
  const groups = GROUP_IDS.map((id) => ({ id, rows: shown.filter((m) => (GROUPS[m.group] ? m.group : "updates") === id) })).filter((g) => g.rows.length);
  const visible = groups.flatMap((g) => (folded.includes(g.id) ? [] : g.rows));
  const chosen = picked.filter((id) => shown.some((m) => m.id === id));
  const stopId = visible.some((m) => m.id === stop) ? stop : visible[0]?.id;

  const take = (ids: string[], where: Item["box"], text: string) => {
    const before = list;
    patch(ids, { box: where }); setPicked((p) => p.filter((id) => !ids.includes(id)));
    notify(ids.length > 1 ? `${ids.length} mails ${text}` : `Mail ${text}`, { action: { label: "Undo", onClick: () => setList((all) => all.map((m) => { const old = before.find((b) => b.id === m.id); return ids.includes(m.id) && old ? { ...m, box: old.box } : m; })) } });
  };
  const send = (m: Item, text: string) => { patch([m.id], { reply: text, unread: false }); onSend?.(m, text); notify(`Reply sent to ${m.from}`, { kind: "success" }); };
  const area = useWorkArea({
    artifacts: files, newTab: false, defaultOpen: !loading && openIds.length > 0,
    defaultTabs: openIds.length ? openIds.map(tabOf) : ["none"],
    tabs: [
      ...openIds.flatMap((id) => { const m = list.find((x) => x.id === id); return m ? [{ id: tabOf(id), title: m.subject, icon: "mail" as const, content: <Reader key={id} mail={m} onSend={(text) => send(m, text)} onOpenFile={(name) => area.open(name, `From ${m.from}`)} onArchive={() => take([id], "archive", "archived")} onStar={() => patch([id], { starred: !m.starred })} /> }] : []; }),
      ...(composing ? [{ id: "compose", title: "New mail", icon: "pencil" as const, content: <Compose list={list} user={user} onSent={(to) => { area.close("compose"); setComposing(false); notify(`Mail sent to ${to}`, { kind: "success" }); }} onDiscard={() => { area.close("compose"); setComposing(false); }} /> }] : []),
      ...(!openIds.length && !composing ? [{ id: "none", title: "Mail", content: <EmptyState bare tall icon={null} title="No mail open" text="Pick one from the list to read it and reply." /> }] : []),
    ],
  });
  // Forgets mail whose tab was closed
  const tabKey = area.tabs.map((t) => t.id).join("|");
  useEffect(() => { const has = tabKey.split("|"); setOpenIds((ids) => (ids.every((id) => has.includes(tabOf(id))) ? ids : ids.filter((id) => has.includes(tabOf(id))))); }, [tabKey]);
  const show = (m: Item) => { setOpenIds((ids) => (ids.includes(m.id) ? ids : [...ids, m.id])); if (m.unread) patch([m.id], { unread: false }); setStop(m.id); area.show(tabOf(m.id)); };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const menu = (target: HTMLElement): ContextMenuItem[] => {
    const m = list.find((x) => x.id === target.closest<HTMLElement>("[data-mail]")?.dataset.mail);
    if (!m) return [];
    return [
      { label: "Open", icon: <ShellIcon name="mail" />, onSelect: () => show(m) },
      { label: m.unread ? "Mark as read" : "Mark as unread", icon: <ShellIcon name="dot" />, onSelect: () => patch([m.id], { unread: !m.unread }) },
      { label: m.starred ? "Remove star" : "Star", icon: <Star on={m.starred} />, onSelect: () => patch([m.id], { starred: !m.starred }) },
      { label: "Label", icon: <Icon name="list" />, divider: true, submenu: LABEL_IDS.map((l) => ({ label: LABELS[l].label, checked: m.label === l, onSelect: () => patch([m.id], { label: l }) })) },
      { label: "Move to", icon: <Icon name="folder" />, submenu: GROUP_IDS.map((g) => ({ label: GROUPS[g], checked: m.group === g, onSelect: () => patch([m.id], { group: g }) })) },
      m.box === "snoozed" ? { label: "Back to the inbox", icon: <ShellIcon name="clock" />, onSelect: () => patch([m.id], { box: "inbox" }) } : { label: "Snooze", icon: <ShellIcon name="clock" />, submenu: ["Later today", "Tomorrow", "Next week"].map((when) => ({ label: when, onSelect: () => take([m.id], "snoozed", `snoozed until ${when.toLowerCase()}`) })) },
      m.box === "archive" || m.box === "trash" ? { label: "Move to the inbox", icon: <ShellIcon name="inbox" />, divider: true, onSelect: () => patch([m.id], { box: "inbox" }) } : { label: "Archive", icon: <ShellIcon name="archive" />, divider: true, onSelect: () => take([m.id], "archive", "archived") },
      ...(m.box === "trash" ? [] : [{ label: "Delete", icon: <Icon name="trash" />, danger: true, onSelect: () => take([m.id], "trash", "moved to trash") }]),
    ];
  };
  const onKeyDown = (e: KeyboardEvent, m: Item) => {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter") { e.preventDefault(); show(m); }
    if (e.key === " ") { e.preventDefault(); toggle(m.id); }
    if (/Left|Right/.test(e.key)) return;
    const to = moveIndex(e.key, visible.findIndex((x) => x.id === m.id), visible.length);
    if (to === null) return;
    e.preventDefault(); setStop(visible[to].id);
    table.current?.querySelector<HTMLElement>(`[data-mail="${CSS.escape(visible[to].id)}"]`)?.focus();
  };
  const unread = list.filter((m) => m.unread && m.box === "inbox").length;

  return (
    <AppShell active="Mail" nav={appNav.map((n) => (n.label === "Mail" ? { ...n, count: unread } : n))} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Mail" panelWidth={{ default: 400 }} notify={notify} className={cx("ax-mail-inbox", className)}>
      <Styles id="mail-inbox" css={css} />
      <PageHeader title={<DropdownMenu aria-label="Mailbox" items={(Object.keys(BOXES) as Box[]).map((b) => ({ label: BOXES[b], checked: b === box, onSelect: () => { setBox(b); setPicked([]); } }))} trigger={({ triggerProps }) => <button type="button" className="ax-mail-inbox-box" {...triggerProps}>{BOXES[box]}<Icon name="chevron" size={13} /></button>} />} count={loading ? undefined : shown.length}
        actions={<Button size="sm" variant="primary" icon={<Icon name="pencil" size={14} />} aria-label="New mail" onClick={() => { setComposing(true); area.show("compose"); }}><span className="ax-mail-inbox-wide">New mail</span></Button>} />
      {(loading || list.length > 0) && (
        <PageToolbar label="Mail actions">
          <Checkbox aria-label="Select all" disabled={loading || !shown.length} checked={shown.length > 0 && chosen.length === shown.length} indeterminate={chosen.length > 0 && chosen.length < shown.length} onChange={() => setPicked(chosen.length === shown.length ? [] : shown.map((m) => m.id))} />
          {chosen.length > 0 ? <><span className="ax-num ax-mail-inbox-n">{chosen.length} picked</span><AxButton onClick={() => take(chosen, "archive", "archived")}><ShellIcon name="archive" size={14} />Archive</AxButton><AxButton onClick={() => { patch(chosen, { unread: false }); setPicked([]); }}><Icon name="check" size={14} />Mark as read</AxButton></> : (
            <DropdownMenu aria-label="Filter by label" items={[...LABEL_IDS.map((l) => ({ label: LABELS[l].label, type: "checkbox" as const, keepOpen: true, checked: labels.includes(l), onSelect: () => setLabels(labels.includes(l) ? labels.filter((x) => x !== l) : [...labels, l]) })), ...(labels.length ? [{ label: "Clear filter", divider: true, onSelect: () => setLabels([]) }] : [])]} trigger={({ triggerProps }) => <AxButton disabled={loading} {...triggerProps}>Filter{labels.length > 0 && <span className="ax-num">{labels.length}</span>}<Icon name="chevron" size={12} /></AxButton>} />
          )}
        </PageToolbar>
      )}
      <Page className="ax-mail-inbox-page">
        {loading ? <Loading label="Loading mail"><SkeletonRows count={10} text={false} /></Loading> : !list.length ? <EmptyState title="Inbox zero" text="New mail shows up here, sorted by what needs you." icon={<ShellIcon name="inbox" size={18} />} />
          : !shown.length ? <EmptyState bare icon={null} title={labels.length ? "Nothing with this label" : `Nothing in ${BOXES[box].toLowerCase()}`} text={labels.length ? "Clear the filter to see the rest." : "Mail you put there shows up here."} /> : (
          <ContextMenu aria-label="Mail actions" items={menu}>
            <table ref={table} role="grid" aria-label={BOXES[box]} aria-multiselectable="true">
              <colgroup><col style={{ width: 36 }} /><col style={{ width: 168 }} /><col /><col style={{ width: 196 }} /><col style={{ width: 50 }} /></colgroup>
              <thead className="ax-sr"><tr><th scope="col">Pick</th><th scope="col">From</th><th scope="col">Message</th><th scope="col">Label</th><th scope="col">Came</th></tr></thead>
              {groups.map((g) => { const open = !folded.includes(g.id); return (
                <tbody key={g.id}>
                  <tr className="ax-mail-inbox-group"><th colSpan={5} scope="colgroup"><button type="button" aria-expanded={open} onClick={() => setFolded(open ? [...folded, g.id] : folded.filter((x) => x !== g.id))}><Icon name="right" size={12} />{GROUPS[g.id]}<span className="ax-num">{g.rows.length}</span></button></th></tr>
                  {open && g.rows.map((m) => (
                    <tr key={m.id} data-mail={m.id} className="ax-mail-inbox-row" tabIndex={m.id === stopId ? 0 : -1} aria-selected={picked.includes(m.id)} data-open={(area.isOpen && area.active === tabOf(m.id)) || undefined} data-unread={m.unread || undefined} onFocus={() => setStop(m.id)} onKeyDown={(e) => onKeyDown(e, m)} onClick={(e) => { if (!(e.target as HTMLElement).closest("label, button, input")) show(m); }}>
                      <td><Checkbox tabIndex={-1} aria-label={`Pick ${m.subject}`} checked={picked.includes(m.id)} onChange={() => toggle(m.id)} /></td>
                      <td><span className="ax-mail-inbox-from">{m.unread && <i role="img" aria-label="Unread" />}<span className="ax-cut" dir="auto">{m.from}</span>{m.starred && <><Star on /><span className="ax-sr">Starred</span></>}</span></td>
                      <td><span className="ax-mail-inbox-text"><span className="ax-cut" dir="auto"><b>{m.subject}</b><span className="ax-muted"> {m.body.replace(/\s+/g, " ")}</span></span>{m.attachment && <button type="button" tabIndex={-1} aria-label={`Attachment ${m.attachment}`} title={m.attachment} onClick={() => area.open(m.attachment!, `From ${m.from}`)}><FileGlyph name={m.attachment} size={14} /></button>}</span></td>
                      <td><span className="ax-mail-inbox-state"><State mail={m} />{m.label && LABELS[m.label] && <Tag tone={LABELS[m.label].tone}>{LABELS[m.label].label}</Tag>}</span></td>
                      <td className="ax-num ax-muted">{ago(m.minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              ); })}
            </table>
          </ContextMenu>
        )}
      </Page>
      <Live>{loading ? "" : chosen.length ? `${chosen.length} picked` : ""}</Live>
    </AppShell>
  );
}

const Star = ({ on }: { on?: boolean }) => <svg viewBox="0 0 24 24" width="13" height="13" fill={on ? "var(--x-amber)" : "none"} stroke={on ? "var(--x-amber)" : "currentColor"} strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l2.500 5.200 5.500.8-4 4 1 5.700-5-2.700-5 2.700 1-5.700-4-4 5.500-.8z" /></svg>;
const State = ({ mail: m }: { mail: Item }) => m.reply ? <span className="ax-mail-inbox-ai"><Icon name="check" size={12} />Replied</span> : m.drafting ? <span className="ax-mail-inbox-ai"><PixelMark id="mail" size={12} active /><span className="ax-shimmer">Drafting</span></span> : m.draft ? <span className="ax-mail-inbox-ai"><PixelMark id="mail" size={12} />Draft ready</span> : null;

function Reader({ mail: m, onSend, onOpenFile, onArchive, onStar }: { mail: Item; onSend: (text: string) => void; onOpenFile: (name: string) => void; onArchive: () => void; onStar: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const value = text ?? (m.drafting ? "" : m.draft ?? "");
  const own = text !== null && text !== m.draft;
  const send = () => { if (value.trim() && !m.reply) onSend(value.trim()); };
  const note = m.why ?? m.summary;
  return (
    <Detail leading={<Avatar name={m.from} size={32} aria-hidden="true" />} title={<span dir="auto">{m.subject}</span>} text={<><span dir="auto">{m.from}</span>{m.email && ` · ${m.email}`} · {ago(m.minutes)}</>}
      actions={<><AxButton aria-pressed={!!m.starred} onClick={onStar}><Star on={m.starred} />{m.starred ? "Starred" : "Star"}</AxButton><AxButton onClick={onArchive}><ShellIcon name="archive" size={14} />Archive</AxButton></>}>
      {note && <p className="ax-mail-inbox-note"><PixelMark id="mail" size={16} /><span><b>{m.why ? "Why it needs you" : "In short"}</b>{note}</span></p>}
      <div className="ax-mail-inbox-body" dir="auto">{m.body}</div>
      {m.attachment && <button type="button" className="ax-mail-inbox-file" onClick={() => onOpenFile(m.attachment!)}><FileGlyph name={m.attachment} />{m.attachment}</button>}
      {m.reply ? <div className="ax-mail-inbox-sent"><b>You replied</b><p dir="auto">{m.reply}</p></div> : (
        <div className="ax-mail-inbox-reply">
          <p>{m.drafting && text === null ? <><PixelMark id="mail" size={14} active /><span className="ax-shimmer">Drafting a reply</span></> : m.draft && !own ? <><PixelMark id="mail" size={14} />Draft by your mail agent</> : "Your reply"}</p>
          <TextArea key={m.drafting ? "wait" : "ready"} className={m.draft && !m.drafting ? "ax-mail-inbox-landed" : undefined} aria-label={`Reply to ${m.from}`} placeholder={m.drafting ? "Or write it yourself" : `Reply to ${m.from}`} minRows={4} maxRows={14} value={value} onChange={(e) => setText(e.target.value)} onSubmitShortcut={send} />
          <div>{own && !!m.draft && !m.drafting && <AxButton onClick={() => setText(null)}>Back to the draft</AxButton>}<Button size="sm" variant="primary" disabled={!value.trim()} aria-keyshortcuts="Meta+Enter Control+Enter" onClick={send}>Send</Button></div>
        </div>
      )}
    </Detail>
  );
}

function Compose({ list, user, onSent, onDiscard }: { list: Item[]; user: ShellUser; onSent: (to: string) => void; onDiscard: () => void }) {
  const [draft, setDraft] = useState<{ n: number; subject: string; lines: MailSegment[][] }>({ n: 0, subject: "", lines: [[]] });
  const contacts = [...new Map(list.map((m) => [m.email ?? m.from, { id: m.email ?? m.from, name: m.from, email: m.email }])).values()];
  const write = (prompt: string) => { const topic = prompt.trim().replace(/[.!?]+$/, ""); setDraft({ n: draft.n + 1, subject: topic.charAt(0).toUpperCase() + topic.slice(1), lines: [["Hi ", { variable: "First name" }, ","], [], [`I am writing about this: ${topic}.`], ["Does it work for you? If not, tell me what would, and I will change it."], [], ["Best"], [user.name.split(" ")[0]]] }); };
  return <div className="ax-mail-inbox-compose"><MailCompose key={draft.n} subject={draft.subject} lines={draft.lines} writing={draft.n > 0} from={{ id: "me", name: user.name, email: user.email }} contacts={contacts} agent={{ id: "mail", name: "Mail agent" }} onPrompt={write} promptPlaceholder="What should the mail say?" onSend={(m) => onSent(m.to.map((p) => p.name).join(", ") || "nobody yet")} onDiscard={onDiscard} /></div>;
}

const css = /* css */ `
.ax-mail-inbox-box { display: inline-flex; align-items: center; gap: 5px; height: 28px; margin-left: -8px; padding: 0 8px; border-radius: var(--x-r); font-weight: 600; } .ax-mail-inbox-box:hover { background: var(--x-subtle); }
.ax-mail-inbox .ax-shell-toolbar { min-height: 42px; padding-left: 28px; } .ax-mail-inbox-n { font-size: 12px; color: var(--x-muted); }
.ax-mail-inbox-page table { width: 100%; border-collapse: collapse; table-layout: fixed; } .ax-mail-inbox-page thead th { font-weight: 400; }
.ax-mail-inbox-group th { padding: 10px 0 2px; text-align: left; font-weight: 500; } .ax-mail-inbox-group button { display: inline-flex; align-items: center; gap: 7px; height: 28px; padding: 0 10px; border-radius: var(--x-r); font-size: 12px; font-weight: 500; color: var(--x-muted); } .ax-mail-inbox-group button:hover { background: var(--x-subtle); color: var(--x-ink); }
.ax-mail-inbox-group svg { transition: transform .2s var(--x-ease); } .ax-mail-inbox-group [aria-expanded="true"] svg { transform: rotate(90deg); } .ax-mail-inbox-group .ax-num { font-weight: 400; }
.ax-mail-inbox-row { cursor: default; transition: background-color .14s; } .ax-mail-inbox-row > td { height: 42px; padding: 0 8px; border-bottom: .5px solid var(--x-border); } .ax-mail-inbox-row:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-mail-inbox-row[data-open] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-mail-inbox-row[aria-selected="true"] { background: color-mix(in srgb, var(--x-blue) 8%, transparent); }
.ax-mail-inbox-row:focus-visible { outline: 2px solid var(--x-focus); outline-offset: -2px; }
.ax-mail-inbox-row > td:nth-child(1) { padding-left: 10px; } .ax-mail-inbox-row > td:nth-child(5) { text-align: right; font-size: 12px; padding-right: 10px; }
.ax-mail-inbox-from { position: relative; display: flex; align-items: center; gap: 6px; } .ax-mail-inbox-from > i { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--x-blue); } .ax-mail-inbox-from svg { flex: none; }
.ax-mail-inbox-text { display: flex; align-items: center; gap: 8px; min-width: 0; } .ax-mail-inbox-text > .ax-cut { flex: 1; } .ax-mail-inbox-text b { font-weight: 400; } .ax-mail-inbox-row[data-unread] :is(.ax-mail-inbox-from, b) { font-weight: 600; } .ax-mail-inbox-text button { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 4px; flex: none; } .ax-mail-inbox-text button:hover { background: var(--x-subtle); }
.ax-mail-inbox-state { display: flex; align-items: center; justify-content: flex-end; gap: 8px; } .ax-mail-inbox-ai { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-mail-inbox-note { display: flex; gap: 10px; margin-top: 14px; padding: 10px 12px; border-radius: var(--x-r); background: var(--x-subtle); } .ax-mail-inbox-note svg { margin-top: 2px; } .ax-mail-inbox-note b { display: block; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-mail-inbox-body { margin-top: 16px; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 21px; } .ax-mail-inbox-file { display: inline-flex; align-items: center; gap: 8px; height: 32px; margin-top: 14px; padding: 0 12px; border-radius: var(--x-r); box-shadow: var(--x-shadow); } .ax-mail-inbox-file:hover { background: var(--x-subtle); }
.ax-mail-inbox-reply { margin-top: 20px; padding-top: 14px; border-top: .5px solid var(--x-border); } .ax-mail-inbox-reply > p { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; font-size: 12px; color: var(--x-muted); } .ax-mail-inbox-reply > div:last-child { display: flex; justify-content: flex-end; gap: 6px; margin-top: 8px; } .ax-mail-inbox-landed { animation: ax-in .4s var(--x-ease) both; }
.ax-mail-inbox-sent { margin-top: 20px; padding-left: 12px; border-left: 2px solid var(--x-border2); } .ax-mail-inbox-sent b { font-size: 12px; font-weight: 500; color: var(--x-muted); } .ax-mail-inbox-sent p { white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-mail-inbox-compose { padding: 12px; }
@container ax-shell-main (max-width: 760px) {
  .ax-mail-inbox-page :is(table, tbody) { display: block; } .ax-mail-inbox-group, .ax-mail-inbox-group th { display: block; }
  .ax-mail-inbox-row { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; padding: 8px 4px; border-bottom: .5px solid var(--x-border); } .ax-mail-inbox-row > td { height: auto; padding: 0 4px !important; border: 0; }
  .ax-mail-inbox-row > td:nth-child(1) { grid-row: 1 / 3; } .ax-mail-inbox-row > td:nth-child(5) { grid-area: 1 / 3; } .ax-mail-inbox-row > td:nth-child(3) { grid-area: 2 / 2 / 3 / 4; } .ax-mail-inbox-row > td:nth-child(4) { grid-area: 3 / 2 / 4 / 4; margin-top: 4px; } .ax-mail-inbox-state { justify-content: flex-start; }
}
@container ax-shell-main (max-width: 460px) { .ax-mail-inbox-wide { display: none; } .ax-mail-inbox .ax-shell-toolbar { padding-left: 20px; } }
`;
