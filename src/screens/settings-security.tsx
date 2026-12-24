"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import { AlertDialog } from "../components/dialog";
import { IconButton } from "../components/icon-button";
import { Select } from "../components/select";
import { Switch } from "../components/switch";
import { TextField } from "../components/text-field";
import { hash } from "../lib/agent";
import { cx, Icon, Live, Styles } from "../lib/core";
import { EmptyState, Loading, SaveField, SettingsRow, SettingsSection, SettingsShell, Skeleton, useNotify, type ShellUser } from "../lib/shell";

/*
 * Settings / Security – the domains a workspace owns, how members sign in, which networks may reach it, and the
 * switch that signs everyone out.
 */

export type SecurityDomain = { domain: string; verified?: boolean; /** The TXT value that proves it – made from the domain when left out */ token?: string };
export type SecurityRange = { range: string; /** What it is, e.g. "Office" */ note?: string };
export type SecurityValues = {
  domains: SecurityDomain[];
  /** People with an address at a verified domain join without an invite */
  joinByDomain: boolean;
  sso: boolean;
  /** The identity provider's metadata address */
  metadataUrl: string;
  twoStep: boolean;
  /** Days until someone has to sign in again */
  sessionDays: number;
  /** Only these networks may sign in; empty allows all */
  ipRanges: SecurityRange[];
};
export type SettingsSecurityScreenProps = {
  /** Every setting – a sample workspace when left out. Pass a stable object (state) */
  security?: SecurityValues;
  /** Called with all settings whenever something changes – switches and lists at once, the metadata URL on blur */
  onSave?: (security: SecurityValues) => void;
  /** Checks the domain's TXT record; resolve true once it is found. The demo waits a moment and says yes */
  onVerifyDomain?: (domain: string) => Promise<boolean>;
  /** Signing everyone out was confirmed */
  onSignOutAll?: () => void;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray shapes in the shape of the settings */
  loading?: boolean;
  /** Nothing set up yet */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: SecurityValues = { domains: [{ domain: "acme.com", verified: true }, { domain: "acme.health" }], joinByDomain: true, sso: true, metadataUrl: "https://login.acme.com/saml/metadata", twoStep: true, sessionDays: 30, ipRanges: [{ range: "203.0.113.0/24", note: "Vienna office" }, { range: "198.51.100.17", note: "VPN" }] };
const EMPTY: SecurityValues = { domains: [], joinByDomain: false, sso: false, metadataUrl: "", twoStep: false, sessionDays: 30, ipRanges: [] };
const LENGTHS = [1, 7, 30, 90];
const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const tokenOf = (d: SecurityDomain) => d.token ?? `agentui-verify=${hash(d.domain).toString(36)}${hash(`${d.domain}#`).toString(36)}`;
const cleanDomain = (text: string) => text.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");
const isDomain = (text: string) => /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(text);
/** An IPv4 or IPv6 address, with or without /bits */
export function isIpRange(text: string) {
  const [ip, bits, more] = text.split("/");
  if (more !== undefined || (bits !== undefined && !/^\d{1,3}$/.test(bits))) return false;
  if (/^\d+(\.\d+){3}$/.test(ip)) return ip.split(".").every((p) => +p <= 255 && String(+p) === p) && (bits === undefined || +bits <= 32);
  if (!/^[0-9a-f:]+$/i.test(ip) || !ip.includes(":")) return false;
  const halves = ip.split("::"), groups = halves.flatMap((h) => (h ? h.split(":") : []));
  return halves.length <= 2 && groups.every((g) => /^[0-9a-f]{1,4}$/i.test(g)) && (halves.length === 2 ? groups.length < 8 : groups.length === 8) && (bits === undefined || +bits <= 128);
}

export function SettingsSecurityScreen({ security, onSave, onVerifyDomain, onSignOutAll, onNavigate, workspace = "Acme", user, loading, empty, className }: SettingsSecurityScreenProps) {
  const id = useId();
  const notify = useNotify();
  const given = empty ? EMPTY : security ?? SAMPLE;
  const [seen, setSeen] = useState(given);
  const [values, setValues] = useState(given);
  if (seen !== given) { setSeen(given); setValues(given); }
  const latest = useRef(values);
  latest.current = values;
  const [adding, setAdding] = useState<"domain" | "range" | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const addDomain = useRef<HTMLButtonElement>(null), addRange = useRef<HTMLButtonElement>(null);

  const save = (patch: Partial<SecurityValues>, message?: string) => { const next = { ...latest.current, ...patch }; latest.current = next; setValues(next); onSave?.(next); if (message) notify(message, { kind: "success" }); };
  const close = () => { const back = adding === "range" ? addRange : addDomain; setAdding(null); requestAnimationFrame(() => back.current?.focus()); };
  const verified = values.domains.filter((d) => d.verified);
  const verify = async (domain: string) => {
    setChecking(domain); setMissing(null);
    let ok = false;
    try { ok = await (onVerifyDomain ? onVerifyDomain(domain) : new Promise<boolean>((done) => setTimeout(() => done(true), 900))); } catch { ok = false; }
    setChecking((c) => (c === domain ? null : c));
    if (!latest.current.domains.some((d) => d.domain === domain)) return;
    if (ok) save({ domains: latest.current.domains.map((d) => (d.domain === domain ? { ...d, verified: true } : d)) }, `${domain} is verified`);
    else { setMissing(domain); notify("The TXT record isn't there yet", { kind: "error", description: "New records can take up to an hour." }); }
  };
  const removeDomain = (domain: string) => {
    const domains = latest.current.domains.filter((d) => d.domain !== domain), none = !domains.some((d) => d.verified);
    save({ domains, ...(none ? { joinByDomain: false, sso: false } : {}) }, `${domain} removed`);
  };
  const domainButton = <Button ref={addDomain} size="sm" variant="secondary" icon={<Icon name="plus" size={14} />} onClick={() => setAdding("domain")}>Add domain</Button>;
  const rangeButton = <Button ref={addRange} size="sm" variant="secondary" icon={<Icon name="plus" size={14} />} onClick={() => setAdding("range")}>Add range</Button>;
  const why = verified.length ? undefined : "Verify a domain first.";
  const sw = <Skeleton width={36} height={20} radius={10} />, field = <Skeleton height={32} radius={6} />;
  const lines = (n: number) => Array.from({ length: n }, (_, i) => <div key={i} className="ax-settings-security-item"><Skeleton width={16} height={16} radius={5} /><span><Skeleton width={110 + i * 24} height={10} line={20} /></span><Skeleton width={60} height={18} radius={5} /></div>);

  return (
    <SettingsShell active="Security" description="Who can get in, from where, and for how long." onNavigate={onNavigate} workspace={workspace} user={user} notify={notify} className={cx("ax-settings-security", className)}>
      <Styles id="settings-security" css={css} />
      {loading ? (
        <Loading label="Loading security settings">
          <SettingsSection title="Email domains">{lines(2)}</SettingsSection>
          <SettingsSection title="Sign-in"><SettingsRow label="Join by domain" inline>{sw}</SettingsRow><SettingsRow label="Two-step verification" inline>{sw}</SettingsRow><SettingsRow label="Session length">{field}</SettingsRow></SettingsSection>
          <SettingsSection title="Single sign-on"><SettingsRow label="Sign in with SSO" inline>{sw}</SettingsRow><SettingsRow label="Metadata URL">{field}</SettingsRow></SettingsSection>
          <SettingsSection title="IP allowlist">{lines(2)}</SettingsSection>
        </Loading>
      ) : (<>
        <SettingsSection title="Email domains" description="Prove that a domain is yours to unlock joining and single sign-on." action={values.domains.length ? domainButton : undefined} plain={!values.domains.length && !adding}>
          {adding === "domain" && <AddForm label="Domain" placeholder="example.com" submit="Add domain" onClose={close} onAdd={(text) => {
            const domain = cleanDomain(text);
            if (!isDomain(domain)) return void notify("That is not a domain", { kind: "error", description: "Write it like example.com." });
            if (latest.current.domains.some((d) => d.domain === domain)) return void notify(`${domain} is already in the list`, { kind: "error" });
            save({ domains: [...latest.current.domains, { domain }] }, `${domain} added`); close();
          }} />}
          {!values.domains.length ? adding !== "domain" && <EmptyState title="No domains yet" text="Add the domain your team has its email addresses at." icon={<Icon name="globe" />} action={domainButton} /> : (
            <ul aria-label="Email domains">
              {values.domains.map((d, i) => (
                <li key={`${d.domain}${i}`}>
                  <div className="ax-settings-security-item">
                    <Icon name="globe" /><span><b className="ax-cut" title={d.domain}>{d.domain}</b></span>
                    {d.verified ? <Badge tone="success" size="md" icon={<Icon name="check" size={12} />}>Verified</Badge> : <Button size="sm" variant="secondary" loading={checking === d.domain} aria-label={`Verify ${d.domain}`} onClick={() => verify(d.domain)}>Verify</Button>}
                    <IconButton className="ax-settings-security-remove" icon={<Icon name="trash" />} label={`Remove ${d.domain}`} onClick={() => removeDomain(d.domain)} />
                  </div>
                  {!d.verified && <div className="ax-settings-security-record ax-in">
                    <p>{missing === d.domain ? "Not found yet. Check the record at your DNS provider, then try again." : "Add this TXT record at your DNS provider, then press Verify."}</p>
                    <Copy label={`Record name for ${d.domain}`} title="Name" value={`_agentui.${d.domain}`} /><Copy label={`Record value for ${d.domain}`} title="Value" value={tokenOf(d)} />
                  </div>}
                </li>
              ))}
            </ul>
          )}
        </SettingsSection>

        <SettingsSection title="Sign-in">
          <SettingsRow label="Join by domain" hint={why ?? `Anyone with an address at ${verified.map((d) => d.domain).join(" or ")} joins without an invite.`} inline><Switch aria-label="Join by domain" disabled={!verified.length} checked={values.joinByDomain && !!verified.length} onChange={(e) => save({ joinByDomain: e.target.checked })} /></SettingsRow>
          <SettingsRow label="Two-step verification" hint="Every member needs a code or passkey as well." inline><Switch aria-label="Two-step verification" checked={values.twoStep} onChange={(e) => save({ twoStep: e.target.checked })} /></SettingsRow>
          <SettingsRow label="Session length" hint="Then members sign in again."><Select aria-label="Session length" value={String(values.sessionDays)} options={[...new Set([...LENGTHS, values.sessionDays])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: days(n) }))} onChange={(v) => save({ sessionDays: +v }, "Session length saved")} /></SettingsRow>
        </SettingsSection>

        <SettingsSection title="Single sign-on" description="Members sign in with your identity provider, over SAML 2.0.">
          <SettingsRow label="Sign in with SSO" hint={why ?? "Passwords stop working for members at your verified domains."} inline><Switch aria-label="Sign in with SSO" disabled={!verified.length} checked={values.sso && !!verified.length} onChange={(e) => save({ sso: e.target.checked })} /></SettingsRow>
          {values.sso && !!verified.length && <div className="ax-settings-security-sso ax-in">
            <SettingsRow label="Metadata URL" hint="From your identity provider." htmlFor={`${id}-url`}><SaveField id={`${id}-url`} type="url" value={values.metadataUrl} placeholder="https://" spellCheck={false} autoComplete="off" check={(t) => (/^https:\/\/[^\s/]+\.[^\s]+$/.test(t) ? undefined : "Start with https://")} onSave={(metadataUrl) => save({ metadataUrl }, "Metadata URL saved")} /></SettingsRow>
            <SettingsRow label="Reply URL" hint="Paste both into your provider."><Copy label="Reply URL" value="https://agentui.app/sso/saml/acs" /></SettingsRow>
            <SettingsRow label="Entity ID"><Copy label="Entity ID" value="https://agentui.app/sso/saml" /></SettingsRow>
          </div>}
        </SettingsSection>

        <SettingsSection title="IP allowlist" description={values.ipRanges.length ? "Only these networks can open the workspace." : "Every network can open the workspace."} action={values.ipRanges.length ? rangeButton : undefined} plain={!values.ipRanges.length && !adding}>
          {adding === "range" && <AddForm label="Address or range" placeholder="203.0.113.0/24" note submit="Add range" onClose={close} onAdd={(range, note) => {
            if (!isIpRange(range)) return void notify("That is not an IP range", { kind: "error", description: "Write it like 203.0.113.0/24." });
            if (latest.current.ipRanges.some((r) => r.range === range)) return void notify(`${range} is already in the list`, { kind: "error" });
            save({ ipRanges: [...latest.current.ipRanges, { range, note: note || undefined }] }, `${range} added`); close();
          }} />}
          {!values.ipRanges.length ? adding !== "range" && <EmptyState title="No IP ranges" text="Add your office or VPN to keep every other network out." icon={<Icon name="shield" />} action={rangeButton} /> : (
            <ul aria-label="IP allowlist">{values.ipRanges.map((r, i) => (
              <li key={`${r.range}${i}`} className="ax-settings-security-item"><Icon name="shield" /><span><b className="ax-cut ax-num">{r.range}</b></span>{r.note && <small className="ax-cut">{r.note}</small>}
                <IconButton className="ax-settings-security-remove" icon={<Icon name="trash" />} label={`Remove ${r.range}`} onClick={() => save({ ipRanges: values.ipRanges.filter((_, j) => j !== i) }, `${r.range} removed`)} /></li>
            ))}</ul>
          )}
        </SettingsSection>

        <SettingsSection title="Danger zone" danger><SettingsRow label="Sign everyone out" hint="Every member, on every device, you included." inline><Button size="sm" variant="destructive" onClick={() => setAsking(true)}>Sign out all</Button></SettingsRow></SettingsSection>
        <Live>{checking ? `Checking ${checking}` : ""}</Live>
      </>)}
      <AlertDialog open={asking} onOpenChange={setAsking} danger title="Sign everyone out?" description="All members have to sign in again on every device. Running agents keep working." confirmLabel="Sign out all" onConfirm={() => { setAsking(false); onSignOutAll?.(); notify("Everyone is being signed out"); }} />
    </SettingsShell>
  );
}

const Copy = ({ label, title, value }: { label: string; title?: ReactNode; value: string }) => <TextField readOnly copyable aria-label={label} prefix={title && <span className="ax-settings-security-key">{title}</span>} value={value} onFocus={(e) => e.currentTarget.select()} />;

/** Enter adds, Esc closes; what's wrong comes back as a toast */
function AddForm({ label, placeholder, note, submit, onAdd, onClose }: { label: string; placeholder: string; note?: boolean; submit: string; onAdd: (text: string, note: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [about, setAbout] = useState("");
  return (
    <form className="ax-settings-security-form ax-in" aria-label={submit} noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); onAdd(text.trim(), about.trim()); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <TextField aria-label={label} placeholder={placeholder} value={text} autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setText(e.target.value)} />
      {note && <TextField aria-label="Name" placeholder="Name, e.g. Office" value={about} maxLength={40} onChange={(e) => setAbout(e.target.value)} />}
      <span><Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button><Button size="sm" variant="primary" type="submit" disabled={!text.trim()}>{submit}</Button></span>
    </form>
  );
}

const css = /* css */ `
.ax-settings-security .ax-shell-sethead > button { flex: none; }
.ax-settings-security li + li { border-top: .5px solid var(--x-border); }
.ax-settings-security-item { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 6px 10px 6px 16px; } .ax-settings-security-item + .ax-settings-security-item { border-top: .5px solid var(--x-border); } .ax-settings-security-item > svg { flex: none; color: var(--x-muted); } .ax-settings-security-item > span:nth-child(2) { flex: 1; min-width: 60px; display: grid; } .ax-settings-security-item b { font-weight: 500; } .ax-settings-security-item small { font-size: 12px; color: var(--x-muted); }
.ax-settings-security-key { margin-right: 6px; font-size: 12px; color: var(--x-muted); }
.ax-settings-security-item:has(> small) > span:nth-child(2) { flex: 1 0 auto; }
.ax-settings-security-item > :not(small, span:nth-child(2)) { flex: none; }
@media (hover: hover) { .ax-settings-security-item .ax-settings-security-remove { opacity: 0; transition: opacity .14s; } .ax-settings-security-item:is(:hover, :focus-within) .ax-settings-security-remove { opacity: 1; } }
li:has(> .ax-settings-security-record) { display: flow-root; } .ax-settings-security-record { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; margin: 0 16px 14px; padding: 12px; border-radius: 10px; background: var(--x-subtle); font-size: 12px; } .ax-settings-security-record p { grid-column: 1 / -1; color: var(--x-muted); }
.ax-settings-security-sso { border-top: .5px solid var(--x-border); }
.ax-settings-security-form { display: flex; align-items: center; gap: 8px; padding: 10px 16px; border-bottom: .5px solid var(--x-border); } .ax-settings-security-form > :not(span:last-child) { flex: 1; min-width: 0; } .ax-settings-security-form > span:last-child { display: flex; gap: 6px; flex: none; }
@container ax-shell-main (max-width: 600px) { .ax-settings-security-record { grid-template-columns: minmax(0, 1fr); } .ax-settings-security-form { flex-direction: column; align-items: stretch; } .ax-settings-security-form > span:last-child { justify-content: flex-end; } }
`;
