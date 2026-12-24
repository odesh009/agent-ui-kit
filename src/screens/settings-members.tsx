"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Avatar, AvatarGroup } from "../components/avatar";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import { Checkbox } from "../components/checkbox";
import { DropdownMenu } from "../components/dropdown-menu";
import { IconButton } from "../components/icon-button";
import { Select } from "../components/select";
import { StatCard } from "../components/stat-card";
import { TagInput } from "../components/tag-input";
import { TextField } from "../components/text-field";
import { clamp } from "../lib/agent";
import { cx, Icon, Live, Styles } from "../lib/core";
import { EmptyState, Loading, PageTabs, SearchField, SettingsShell, ShellIcon, Skeleton, useNotify } from "../lib/shell";

/*
 * Settings / Members – seats at a glance, everyone with role, plan and usage, bulk changes for the ticked rows,
 * and the teams people belong to.
 */

export type MemberRole = "Owner" | "Admin" | "Member" | "Guest";
export type MemberPlan = "Pro" | "Standard";
export type Member = {
  id: string;
  /** Missing until an invite is accepted */
  name?: string;
  email: string;
  avatar?: string;
  role: MemberRole;
  plan: MemberPlan;
  /** Share of this month's credits, 0–1 */
  usage: number;
  /** Has not joined yet */
  invited?: boolean;
};
export type Team = { id: string; name: string; /** Member ids */ members: string[] };
export type SettingsMembersScreenProps = {
  /** Everyone in the workspace – sample members when left out. Pass a stable array (state) */
  members?: Member[];
  /** The teams. Pass a stable array (state) */
  teams?: Team[];
  /** Id of the person looking: marked (You), never removed */
  me?: string;
  /** Tab that is open first */
  defaultTab?: "Members" | "Teams";
  /** Called with everyone and all teams after every change, invites included */
  onChange?: (state: { members: Member[]; teams: Team[] }) => void;
  /** Called with the label of a settings page, or "Back to app" */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Gray numbers, rows and teams, without counts */
  loading?: boolean;
  /** No one yet */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const MEMBERS: Member[] = [
  { id: "alex", name: "Alex Morgan", email: "alex@acme.com", role: "Owner", plan: "Pro", usage: 0.62 }, { id: "priya", name: "Priya Shah", email: "priya@acme.com", role: "Admin", plan: "Pro", usage: 0.88 },
  { id: "jonas", name: "Jonas Weber", email: "jonas@acme.com", role: "Member", plan: "Pro", usage: 0.41 }, { id: "mei", name: "Mei Tanaka", email: "mei@acme.com", role: "Member", plan: "Standard", usage: 0.97 },
  { id: "luca", name: "Luca Rossi", email: "luca@acme.com", role: "Member", plan: "Standard", usage: 0.23 }, { id: "sofia", name: "Sofia Alvarez", email: "sofia@acme.com", role: "Member", plan: "Standard", usage: 0.08 },
  { id: "jamie", email: "jamie@acme.com", role: "Member", plan: "Standard", usage: 0, invited: true }, { id: "noor", name: "Noor Haddad", email: "noor@studio-haddad.com", role: "Guest", plan: "Standard", usage: 0.12 },
];
const TEAMS: Team[] = [{ id: "product", name: "Product", members: ["alex", "priya", "mei"] }, { id: "support", name: "Support", members: ["jonas", "luca", "sofia"] }, { id: "design", name: "Design", members: ["mei", "noor"] }];
const NONE_M: Member[] = [], NONE_T: Team[] = [];
const ROLES: { value: MemberRole; description: string }[] = [{ value: "Owner", description: "Everything, billing included" }, { value: "Admin", description: "Manages members and settings" }, { value: "Member", description: "Works in chats, files and agents" }, { value: "Guest", description: "Only what is shared with them" }];
const PLANS: { value: MemberPlan; description: string }[] = [{ value: "Pro", description: "Every model, 5 times the credits" }, { value: "Standard", description: "For everyday chats" }];
const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
const nameOf = (m: Member) => m.name || m.email;
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
/** A cell a spreadsheet can't mistake for a formula */
const cell = (value: string | number) => { const text = String(value), safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; };
export const membersCsv = (members: Member[]) => [["Name", "Email", "Role", "Plan", "Usage", "Status"], ...members.map((m) => [m.name ?? "", m.email, m.role, m.plan, `${Math.round((m.usage || 0) * 100)}%`, m.invited ? "Invited" : "Active"])].map((row) => row.map(cell).join(",")).join("\n");

export function SettingsMembersScreen({ members = MEMBERS, teams = TEAMS, me = "alex", defaultTab = "Members", onChange, onNavigate, workspace = "Acme", loading, empty, className }: SettingsMembersScreenProps) {
  const notify = useNotify();
  const givenM = empty ? NONE_M : members, givenT = empty ? NONE_T : teams;
  const [seen, setSeen] = useState({ givenM, givenT });
  const [state, setState] = useState({ members: givenM, teams: givenT });
  if (seen.givenM !== givenM || seen.givenT !== givenT) { setSeen({ givenM, givenT }); setState({ members: givenM, teams: givenT }); }
  const latest = useRef(state);
  latest.current = state;
  const [tab, setTab] = useState(defaultTab);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [ticked, setTicked] = useState<string[]>([]);
  const [form, setForm] = useState<"invite" | "team" | null>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const save = (patch: Partial<typeof state>, message?: string, undo?: boolean) => {
    const before = latest.current, next = { ...before, ...patch };
    latest.current = next; setState(next); onChange?.(next);
    if (message) notify(message, { kind: "success", action: undo ? { label: "Undo", onClick: () => { latest.current = before; setState(before); onChange?.(before); } } : undefined });
  };
  const patch = (ids: string[], change: Partial<Member>, message: string) => save({ members: latest.current.members.map((m) => (ids.includes(m.id) ? { ...m, ...change } : m)) }, message);
  const remove = (list: Member[]) => {
    const ids = list.map((m) => m.id);
    save({ members: latest.current.members.filter((m) => !ids.includes(m.id)), teams: latest.current.teams.map((t) => ({ ...t, members: t.members.filter((id) => !ids.includes(id)) })) }, list.length === 1 ? `${nameOf(list[0])} ${list[0].invited ? "is no longer invited" : "was removed"}` : `${people(list.length)} removed`, true);
    setTicked((t) => t.filter((id) => !ids.includes(id)));
  };
  const closeForm = () => { setForm(null); requestAnimationFrame(() => opener.current?.focus()); };
  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([`\uFEFF${membersCsv(shown)}`], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url; link.download = "members.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`Exported ${people(shown.length)}`, { kind: "success" });
  };

  const all = state.members, words = query.trim().toLowerCase();
  const shown = all.filter((m) => (role === "all" || (role === "invited" ? m.invited : m.role === role)) && (!words || `${m.name ?? ""} ${m.email}`.toLowerCase().includes(words)));
  const picked = all.filter((m) => ticked.includes(m.id)), free = shown.filter((m) => m.id !== me);
  const owners = all.filter((m) => m.role === "Owner").length;
  const locked = (m: Member) => m.id === me || (m.role === "Owner" && owners < 2);
  const pro = all.filter((m) => m.plan === "Pro").length, invited = all.filter((m) => m.invited).length;
  const self = all.find((m) => m.id === me);
  const inviteButton = (primary = true) => <Button ref={opener} size="sm" variant={primary ? "primary" : "secondary"} icon={<Icon name="plus" size={14} />} aria-expanded={form === "invite"} disabled={loading} onClick={() => setForm("invite")}>Invite members</Button>;
  const teamButton = <Button ref={opener} size="sm" variant={state.teams.length ? "primary" : "secondary"} icon={<Icon name="plus" size={14} />} aria-expanded={form === "team"} disabled={loading} onClick={() => setForm("team")}>New team</Button>;

  return (
    <SettingsShell active="Members" title="Members" width={860} onNavigate={onNavigate} workspace={workspace} user={self ? { name: nameOf(self), avatar: self.avatar, email: self.email } : undefined} notify={notify} className={cx("ax-settings-members", className)}
      actions={(loading || (tab === "Members" ? all.length : state.teams.length) > 0) && (tab === "Members" ? inviteButton() : teamButton)}>
      <Styles id="settings-members" css={css} />
      <div className="ax-settings-members-tabs"><PageTabs label="Members and teams" value={tab} onChange={(t) => { setTab(t); setForm(null); }} tabs={[{ id: "Members", label: "Members", count: loading ? undefined : all.length }, { id: "Teams", label: "Teams", count: loading ? undefined : state.teams.length }]} /></div>
      {form === "invite" && <InviteForm taken={all.map((m) => m.email.toLowerCase())} onClose={closeForm} onInvite={(emails, role) => {
        save({ members: [...latest.current.members, ...emails.map((email): Member => ({ id: `invite-${email}`, email, role, plan: "Standard", usage: 0, invited: true }))] }, emails.length === 1 ? `Invite sent to ${emails[0]}` : `${emails.length} invites sent`);
        setTab("Members"); setQuery(""); setRole("all"); closeForm();
      }} />}
      {form === "team" && <TeamForm onClose={closeForm} onAdd={(name) => {
        let id = name.toLowerCase().replace(/\W+/g, "-") || "team", n = 2;
        const base = id;
        while (latest.current.teams.some((t) => t.id === id)) id = `${base}-${n++}`;
        save({ teams: [...latest.current.teams, { id, name, members: self ? [me] : [] }] }, `${name} created`); closeForm();
      }} />}

      {tab === "Members" ? (<>
        <div className="ax-settings-members-stats">
          <StatCard label="Seats in use" value={all.length} loading={loading} footer={loading ? undefined : `${all.length - invited} active`} />
          <StatCard label="Pro seats" value={pro} loading={loading} footer={loading ? undefined : `${all.length - pro} on Standard`} />
          <StatCard label="Open invites" value={invited} loading={loading} footer={loading ? undefined : invited ? "Each holds a seat" : "Everyone has joined"} />
        </div>
        {(loading || all.length > 0) && <div className="ax-settings-members-bar">
          <SearchField value={query} onChange={setQuery} placeholder="Search members" />
          <Select size="sm" aria-label="Filter by role" value={role} onChange={setRole} options={[{ value: "all", label: "All roles" }, ...ROLES.map((r) => ({ value: r.value, label: `${r.value}s` })), { value: "invited", label: "Invited" }]} />
          <Button size="sm" variant="secondary" icon={<Icon name="upload" size={14} />} disabled={loading || !shown.length} onClick={exportCsv}>Export</Button>
        </div>}
        {picked.length > 0 && !loading && (
          <div className="ax-settings-members-bulk ax-in" role="group" aria-label="Change the selected members">
            <b className="ax-num">{picked.length} selected</b>
            <DropdownMenu aria-label="Role" items={ROLES.filter((r) => r.value !== "Owner").map((r) => ({ label: r.value, description: r.description, onSelect: () => patch(picked.filter((m) => !locked(m)).map((m) => m.id), { role: r.value }, `${people(picked.filter((m) => !locked(m)).length)} set to ${r.value}`) }))} trigger={({ triggerProps }) => <Button {...triggerProps} size="sm" variant="secondary" iconRight={<Icon name="chevron" size={12} />}>Role</Button>} />
            <DropdownMenu aria-label="Plan" items={PLANS.map((p) => ({ label: p.value, description: p.description, onSelect: () => patch(ticked, { plan: p.value }, `${people(picked.length)} moved to ${p.value}`) }))} trigger={({ triggerProps }) => <Button {...triggerProps} size="sm" variant="secondary" iconRight={<Icon name="chevron" size={12} />}>Plan</Button>} />
            <Button size="sm" variant="destructive" disabled={picked.every(locked)} onClick={() => remove(picked.filter((m) => !locked(m)))}>Remove</Button>
            <IconButton icon={<Icon name="close" />} label="Clear selection" onClick={() => setTicked([])} />
          </div>
        )}
        {!loading && !all.length ? form !== "invite" && <EmptyState title="No members yet" text="Invite your team by email. They pick a name when they join." icon={<ShellIcon name="users" />} action={inviteButton(false)} />
          : !loading && !shown.length ? <EmptyState bare icon={null} title="No members found" text="Try another name or role." /> : (
            <Table loading={loading} head={<Checkbox aria-label="Select everyone shown" disabled={loading || !free.length} checked={free.length > 0 && free.every((m) => ticked.includes(m.id))} indeterminate={free.some((m) => ticked.includes(m.id)) && !free.every((m) => ticked.includes(m.id))} onChange={(e) => setTicked(e.target.checked ? [...new Set([...ticked, ...free.map((m) => m.id)])] : ticked.filter((id) => !free.some((m) => m.id === id)))} />}>
              {shown.map((m, i) => {
                const name = nameOf(m), share = clamp(m.usage || 0, 0, 1), fixed = locked(m);
                return (
                  <div key={`${m.id}${i}`} role="row" className="ax-settings-members-row" data-on={ticked.includes(m.id) || undefined}>
                    <span role="cell"><Checkbox aria-label={`Select ${name}`} disabled={m.id === me} checked={ticked.includes(m.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, m.id] : ticked.filter((id) => id !== m.id))} /></span>
                    <span role="cell" className="ax-settings-members-person"><Avatar name={name} src={m.avatar} seed={m.id} size={32} aria-hidden="true" /><span><b><span className="ax-cut">{name}</span>{m.id === me && <span className="ax-muted">(You)</span>}{m.invited && <Badge tone="warning">Invited</Badge>}</b>{m.name && <small className="ax-cut" title={m.email}>{m.email}</small>}</span></span>
                    <span role="cell"><Pick label={`Role of ${name}`} value={m.role} options={ROLES} disabled={fixed} onPick={(role) => patch([m.id], { role }, `${name} is ${role === "Owner" || role === "Admin" ? "an" : "a"} ${role} now`)} /></span>
                    <span role="cell" className="ax-settings-members-wide"><Pick label={`Plan of ${name}`} value={m.plan} options={PLANS} onPick={(plan) => patch([m.id], { plan }, `${name} is on ${plan} now`)} /></span>
                    <span role="cell" className="ax-settings-members-wide ax-settings-members-usage" data-high={share >= 0.9 || undefined}>{m.invited ? <span className="ax-muted">–</span> : <><i aria-hidden="true"><i style={{ "--share": share } as CSSProperties} /></i><span className="ax-num">{Math.round(share * 100)}%</span></>}</span>
                    <span role="cell"><DropdownMenu align="end" aria-label={`Actions for ${name}`} trigger={({ triggerProps }) => <button type="button" {...triggerProps} className="ax-btn" data-square aria-label={`Actions for ${name}`}><ShellIcon name="more" /></button>} items={[
                      ...(m.invited ? [{ label: "Send invite again", icon: <ShellIcon name="mail" />, onSelect: () => notify(`Invite sent again to ${m.email}`, { kind: "success" }) }] : []),
                      { label: "Teams", icon: <ShellIcon name="users" />, disabled: !state.teams.length, submenu: state.teams.map((t) => ({ label: t.name, type: "checkbox" as const, checked: t.members.includes(m.id), keepOpen: true, onSelect: () => save({ teams: latest.current.teams.map((x) => (x.id === t.id ? { ...x, members: x.members.includes(m.id) ? x.members.filter((id) => id !== m.id) : [...x.members, m.id] } : x)) }) })) },
                      { label: m.invited ? "Take back invite" : "Remove", icon: <Icon name="trash" />, danger: true, divider: true, disabled: fixed, onSelect: () => remove([m]) },
                    ]} /></span>
                  </div>
                );
              })}
            </Table>
          )}
        <Live>{!loading && (words || role !== "all") ? `${people(shown.length)} shown` : ""}</Live>
      </>) : loading ? <Loading label="Loading teams"><div className="ax-settings-members-teams">{[0, 1, 2].map((i) => <div key={i} className="ax-card ax-settings-members-team"><Skeleton width={90 + i * 12} height={10} line={20} /><Skeleton width={56} height={9} line={18} /><Skeleton width={70} height={24} radius={12} /></div>)}</div></Loading>
        : !state.teams.length ? form !== "team" && <div className="ax-settings-members-none"><EmptyState title="No teams yet" text="Group people to share chats and agents with all of them at once." icon={<ShellIcon name="users" />} action={teamButton} /></div>
        : (
          <ul className="ax-settings-members-teams" aria-label="Teams">
            {state.teams.map((t, i) => {
              const inside = all.filter((m) => t.members.includes(m.id));
              return (
                <li key={`${t.id}${i}`} className="ax-card ax-settings-members-team">
                  <b className="ax-cut" title={t.name}>{t.name}</b><small className="ax-num">{inside.length ? people(inside.length) : "No one yet"}</small>
                  <div><AvatarGroup max={5} size={24}>{inside.map((m) => <Avatar key={m.id} name={nameOf(m)} src={m.avatar} seed={m.id} />)}</AvatarGroup>
                    <DropdownMenu align="end" width={220} title="People" empty="Invite members first" trigger={({ triggerProps }) => <Button {...triggerProps} size="sm" variant="secondary" aria-label={`People in ${t.name}`}>People</Button>} items={all.map((m) => ({ label: nameOf(m), type: "checkbox" as const, checked: t.members.includes(m.id), keepOpen: true, onSelect: () => save({ teams: latest.current.teams.map((x) => (x.id === t.id ? { ...x, members: x.members.includes(m.id) ? x.members.filter((id) => id !== m.id) : [...x.members, m.id] } : x)) }) }))} /></div>
                  <IconButton icon={<Icon name="trash" />} label={`Delete ${t.name}`} onClick={() => save({ teams: state.teams.filter((x) => x !== t) }, `${t.name} deleted`, true)} />
                </li>
              );
            })}
          </ul>
        )}
    </SettingsShell>
  );
}

function Table({ head, loading, children }: { head: React.ReactNode; loading?: boolean; children: React.ReactNode }) {
  return (
    <div className="ax-card ax-settings-members-table" role="table" aria-label="Members" aria-busy={loading || undefined}>
      <div role="rowgroup"><div role="row" className="ax-settings-members-row ax-settings-members-head"><span role="columnheader">{head}</span><span role="columnheader">Name</span><span role="columnheader">Role</span><span role="columnheader" className="ax-settings-members-wide">Plan</span><span role="columnheader" className="ax-settings-members-wide">Usage</span><span role="columnheader"><span className="ax-sr">Actions</span></span></div></div>
      <div role="rowgroup">{loading ? Array.from({ length: 7 }, (_, i) => <div key={i} role="row" className="ax-settings-members-row"><span role="cell"><Skeleton width={16} height={16} radius={4} /></span><span role="cell" className="ax-settings-members-person"><Skeleton width={32} height={32} radius={16} /><span><Skeleton width={80 + ((i * 31) % 50)} height={10} line={18} /><Skeleton width={120} height={9} line={18} /></span></span><span role="cell"><Skeleton width={52} height={10} /></span><span role="cell" className="ax-settings-members-wide"><Skeleton width={58} height={10} /></span><span role="cell" className="ax-settings-members-wide"><Skeleton width={90} height={8} /></span><span role="cell"><span className="ax-sr">Loading</span></span></div>) : children}</div>
    </div>
  );
}

const Pick = <T extends string>({ label, value, options, disabled, onPick }: { label: string; value: T; options: { value: T; description: string }[]; disabled?: boolean; onPick: (value: T) => void }) => (
  <DropdownMenu aria-label={label} width={240} items={options.map((o) => ({ label: o.value, description: o.description, checked: o.value === value, onSelect: () => { if (o.value !== value) onPick(o.value); } }))}
    trigger={({ triggerProps }) => <button type="button" {...triggerProps} disabled={disabled} className="ax-settings-members-pick" aria-label={`${label}: ${value}`}>{value}{!disabled && <Icon name="chevron" size={12} />}</button>} />
);

function InviteForm({ taken, onInvite, onClose }: { taken: string[]; onInvite: (emails: string[], role: MemberRole) => void; onClose: () => void }) {
  const [emails, setEmails] = useState<string[]>([]);
  const [role, setRole] = useState<MemberRole>("Member");
  const box = useRef<HTMLFormElement>(null);
  return (
    <form ref={box} className="ax-card ax-settings-members-form ax-in" aria-label="Invite members" noValidate onSubmit={(e) => { e.preventDefault(); if (emails.length) onInvite(emails, role); }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) { e.stopPropagation(); onClose(); }
        const input = e.target as HTMLInputElement;
        if (e.key === "Enter" && input.tagName === "INPUT" && !input.value.trim() && !e.nativeEvent.isComposing) { e.preventDefault(); box.current?.requestSubmit(); }
      }}>
      <TagInput ref={(el) => { if (el && !el.dataset.seen) { el.dataset.seen = "1"; el.focus(); } }} label="Email addresses" value={emails} onChange={setEmails} splitOnSpace avatar max={50} placeholder="name@company.com" normalize={(t) => t.trim().toLowerCase()} validate={(t) => (!isEmail(t) ? `${t} is not an email address` : taken.includes(t) ? `${t} is already here` : true)} />
      <Select label="Role" value={role} onChange={(r) => setRole(r as MemberRole)} options={ROLES.filter((r) => r.value !== "Owner").map((r) => ({ value: r.value, label: r.value, description: r.description }))} />
      <footer><span className="ax-muted">Enter adds an address. Enter again sends.</span><Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button><Button size="sm" variant="primary" type="submit" disabled={!emails.length}>{emails.length > 1 ? `Send ${emails.length} invites` : "Send invite"}</Button></footer>
    </form>
  );
}
function TeamForm({ onAdd, onClose }: { onAdd: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  return (
    <form className="ax-card ax-settings-members-form ax-in" data-one aria-label="New team" noValidate onSubmit={(e) => { e.preventDefault(); if (name.trim()) onAdd(name.trim()); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <TextField label="Team name" value={name} autoFocus autoComplete="off" maxLength={40} placeholder="Marketing" onChange={(e) => setName(e.target.value)} />
      <footer><span /><Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button><Button size="sm" variant="primary" type="submit" disabled={!name.trim()}>Create team</Button></footer>
    </form>
  );
}

const css = /* css */ `
.ax-settings-members-tabs { margin: 6px 0 16px; }
.ax-settings-members-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px; }
.ax-settings-members-bar { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; } .ax-settings-members-bar > :first-child { flex: 1; max-width: 280px; } .ax-settings-members-bar > :nth-child(2) { width: 130px; margin-left: auto; } .ax-settings-members-bar > button { flex: none; }
.ax-settings-members-bulk { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; padding: 6px 6px 6px 16px; border-radius: 10px; background: var(--x-subtle); } .ax-settings-members-bulk b { flex: 1; font-weight: 500; white-space: nowrap; }
.ax-settings-members-row { display: grid; grid-template-columns: 16px minmax(0, 1fr) 96px 104px 130px 28px; gap: 14px; align-items: center; min-height: 54px; padding: 6px 10px 6px 16px; } .ax-settings-members-row > span { min-width: 0; }
.ax-settings-members-row + .ax-settings-members-row, [role="rowgroup"] + [role="rowgroup"] > .ax-settings-members-row:first-child { border-top: .5px solid var(--x-border); } .ax-settings-members-row[data-on] { background: color-mix(in srgb, var(--x-blue) 6%, transparent); }
.ax-settings-members-head { min-height: 36px; font-size: 12px; color: var(--x-muted); }
.ax-settings-members-person { display: flex; align-items: center; gap: 10px; } .ax-settings-members-person > span:last-child { flex: 1; min-width: 0; } .ax-settings-members-person b { display: flex; align-items: center; gap: 6px; font-weight: 500; } .ax-settings-members-person b > :not(:first-child) { flex: none; font-weight: 400; } .ax-settings-members-person small { display: block; font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-settings-members-pick { display: inline-flex; align-items: center; gap: 4px; height: 26px; margin-left: -6px; padding: 0 6px; border-radius: var(--x-r); } .ax-settings-members-pick:not(:disabled):hover { background: var(--x-subtle); } .ax-settings-members-pick:disabled { cursor: default; color: var(--x-muted); } .ax-settings-members-pick svg { color: var(--x-faint); }
.ax-settings-members-usage { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--x-muted); } .ax-settings-members-usage > i { flex: 1; height: 4px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-settings-members-usage > i > i { display: block; height: 100%; border-radius: 2px; background: var(--x-blue); transform-origin: 0 0; transform: scaleX(var(--share)); transition: transform .4s var(--x-ease); } .ax-settings-members-usage > span { width: 32px; text-align: right; }
.ax-settings-members-usage[data-high] > i > i { background: var(--x-amber); } .ax-settings-members-usage[data-high] > span { color: var(--x-ink); font-weight: 500; }
.ax-settings-members-form { display: grid; grid-template-columns: minmax(0, 1fr) 170px; gap: 12px; align-items: start; margin-bottom: 16px; padding: 14px 16px; } .ax-settings-members-form[data-one] { grid-template-columns: minmax(0, 1fr); } .ax-settings-members-form footer { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; font-size: 12px; } .ax-settings-members-form footer > span { flex: 1; }
.ax-settings-members-teams { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; }
.ax-settings-members-team { position: relative; display: grid; gap: 2px; padding: 14px 16px; } .ax-settings-members-team b { padding-right: 28px; font-weight: 500; } .ax-settings-members-team small { font-size: 12px; color: var(--x-muted); } .ax-settings-members-team > div { display: flex; align-items: center; justify-content: space-between; min-height: 28px; margin-top: 12px; } .ax-settings-members-team > button { position: absolute; top: 10px; right: 10px; }
@container ax-shell-main (max-width: 680px) {
  .ax-settings-members-row { grid-template-columns: 16px minmax(0, 1fr) auto 28px; gap: 10px; padding-left: 12px; } .ax-settings-members-wide { display: none !important; }
  .ax-settings-members-form { grid-template-columns: minmax(0, 1fr); }
}
@container ax-shell-main (max-width: 480px) {
  .ax-settings-members-stats { grid-template-columns: minmax(0, 1fr); } .ax-settings-members-bar { flex-wrap: wrap; } .ax-settings-members-bar > :first-child { flex: 1 0 100%; max-width: none; } .ax-settings-members-bar > :nth-child(2) { margin: 0 auto 0 0; }
  .ax-settings-members-form footer { flex-wrap: wrap; } .ax-settings-members-form footer > span:not(:empty) { flex-basis: 100%; }
  .ax-settings-members-person > :first-child { display: none; }
}
`;
