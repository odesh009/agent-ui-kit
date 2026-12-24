"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import { Checkbox } from "../components/checkbox";
import { AlertDialog } from "../components/dialog";
import { SegmentedControl } from "../components/segmented-control";
import { Switch } from "../components/switch";
import { cx, Fold, Icon, Styles } from "../lib/core";
import { EmptyState, Loading, SettingsRow, SettingsSection, SettingsShell, ShellIcon, Skeleton, useNotify, type ShellUser } from "../lib/shell";

/*
 * Settings / Privacy – what is collected, where you are signed in, which chats others can open, and a way out:
 * export or delete everything.
 */

export type PrivacySession = { id: string; device: "desktop" | "phone" | "tablet"; name: string; /** Place and last use, e.g. "Vienna · 2 h ago" */ meta?: string; /** The device this page is open on */ current?: boolean };
export type PrivacySharedChat = { id: string; title: string; /** public: anyone with the link */ scope: "public" | "workspace"; /** When it was shared, e.g. "Oct 3" */ shared?: string; views?: number };
export type PrivacyValues = {
  /** Anonymous usage data */
  analytics: boolean;
  /** Chats may be used to improve the models */
  training: boolean;
  /** This browser's optional cookies */
  cookies: { preferences: boolean; analytics: boolean; marketing: boolean };
  /** Product news by email */
  emails: boolean;
  sessions: PrivacySession[];
  shared: PrivacySharedChat[];
};
export type SettingsPrivacyScreenProps = {
  /** Every setting – a sample person when left out. Pass a stable object (state) */
  privacy?: PrivacyValues;
  /** Called with all settings whenever something changes, also after a sign-out or a stopped share */
  onSave?: (privacy: PrivacyValues) => void;
  /** An export of every chat and file was requested */
  onExport?: () => void;
  /** Deleting every chat was confirmed */
  onDeleteChats?: () => void;
  /** Called with the label of a sidebar item, and with "New chat" from Open chats */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray shapes in the shape of the settings, without counts */
  loading?: boolean;
  /** Only this device, and nothing shared */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: PrivacyValues = {
  analytics: true, training: false, cookies: { preferences: true, analytics: false, marketing: false }, emails: true,
  sessions: [
    { id: "s1", device: "desktop", name: "Chrome on macOS", meta: "Vienna, Austria · Active now", current: true }, { id: "s2", device: "phone", name: "iPhone app", meta: "Vienna, Austria · 2 hours ago" },
    { id: "s3", device: "tablet", name: "Safari on iPad", meta: "Graz, Austria · 6 days ago" },
  ],
  shared: [
    { id: "c1", title: "Pricing research for the spring launch", scope: "public", shared: "Oct 3", views: 128 }, { id: "c2", title: "Interview questions, support lead", scope: "workspace", shared: "Sep 28", views: 9 },
    { id: "c3", title: "Clinic onboarding checklist", scope: "public", shared: "Sep 14", views: 41 }, { id: "c4", title: "Q3 numbers in plain words", scope: "workspace", shared: "Sep 2", views: 23 },
  ],
};
const THIS: PrivacySession = { id: "this", device: "desktop", name: "This browser", meta: "Active now", current: true };
const COOKIES = [{ key: "preferences", label: "Preferences", text: "Remembers your theme and layout." }, { key: "analytics", label: "Analytics", text: "Counts visits and finds slow pages." }, { key: "marketing", label: "Marketing", text: "Measures which ads work." }] as const;
const DEVICES = { desktop: "M4 5h16v11H4zM9 20h6M12 16v4", phone: "M7 3h10v18H7zM11 18h2", tablet: "M5 3h14v18H5zM11 18h2" };
const Device = ({ kind }: { kind: PrivacySession["device"] }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={DEVICES[kind] ?? DEVICES.desktop} /></svg>;
const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;

export function SettingsPrivacyScreen({ privacy = SAMPLE, onSave, onExport, onDeleteChats, onNavigate, workspace = "Acme", user, loading, empty, className }: SettingsPrivacyScreenProps) {
  const id = useId();
  const notify = useNotify();
  const start = (): PrivacyValues => (empty ? { ...privacy, sessions: [privacy.sessions.find((s) => s.current) ?? THIS], shared: [] } : privacy);
  const [seen, setSeen] = useState({ privacy, empty });
  const [values, setValues] = useState(start);
  if (seen.privacy !== privacy || seen.empty !== empty) { setSeen({ privacy, empty }); setValues(start()); }
  const [cookies, setCookies] = useState(false);
  const [scope, setScope] = useState<"all" | "public" | "workspace">("all");
  const [asking, setAsking] = useState<"chats" | "sessions" | null>(null);
  const [exported, setExported] = useState(false);
  const shares = useRef<HTMLUListElement>(null);
  const save = (patch: Partial<PrivacyValues>, message?: ReactNode) => { const next = { ...values, ...patch }; setValues(next); onSave?.(next); if (message) notify(message, { kind: "success" }); };

  const others = values.sessions.filter((s) => !s.current);
  const shown = values.shared.filter((c) => scope === "all" || c.scope === scope);
  const count = (s: "public" | "workspace") => values.shared.filter((c) => c.scope === s).length;
  const stop = (chat: PrivacySharedChat, index: number) => {
    save({ shared: values.shared.filter((c) => c !== chat) }, chat.scope === "public" ? "The link no longer works" : "The chat is private again");
    requestAnimationFrame(() => { const rest = shares.current?.querySelectorAll("button"); rest?.[Math.min(index, rest.length - 1)]?.focus(); });
  };
  const toggle = (key: "analytics" | "training" | "emails", label: string, hint: string) => <SettingsRow label={label} hint={hint} inline>{loading ? <Skeleton width={36} height={20} radius={10} /> : <Switch aria-label={label} checked={values[key]} onChange={(e) => save({ [key]: e.target.checked })} />}</SettingsRow>;
  const gray = (n: number) => Array.from({ length: n }, (_, i) => <div key={i} className="ax-settings-privacy-item"><Skeleton width={18} height={18} radius={5} /><span><Skeleton width={120 + ((i * 43) % 70)} height={10} line={20} /><Skeleton width={150} height={9} line={18} /></span><Skeleton width={58} height={26} radius={6} /></div>);
  const data = <SettingsSection title="Your data">
    {toggle("analytics", "Share usage data", "Which features you use, never what you write.")}
    {toggle("training", "Improve the models with my chats", "Off means your chats are never used for training.")}
    {!loading && <div className="ax-settings-privacy-cookies">
      <SettingsRow label="Cookies" hint="Optional cookies in this browser." inline><Button size="sm" variant="secondary" aria-expanded={cookies} aria-controls={`${id}-cookies`} iconRight={<Icon name="chevron" size={14} data-open={cookies || undefined} />} onClick={() => setCookies(!cookies)}>Manage cookies</Button></SettingsRow>
      <Fold open={cookies} id={`${id}-cookies`}><div className="ax-settings-privacy-choices">
        <Checkbox checked disabled readOnly label="Needed" description="Keeps you signed in. Always on." />
        {COOKIES.map((c) => <Checkbox key={c.key} label={c.label} description={c.text} checked={!!values.cookies[c.key]} onChange={(e) => save({ cookies: { ...values.cookies, [c.key]: e.target.checked } })} />)}
      </div></Fold>
    </div>}
    {toggle("emails", "Product news by email", "New features and tips, about once a month.")}
  </SettingsSection>;

  return (
    <SettingsShell active="Privacy" description="What we keep, who can see it, and how to take it with you." onNavigate={onNavigate} workspace={workspace} user={user} notify={notify} className={cx("ax-settings-privacy", className)}>
      <Styles id="settings-privacy" css={css} />
      {loading ? <Loading label="Loading privacy settings">{data}<SettingsSection title="Active sessions">{gray(3)}</SettingsSection><SettingsSection title="Shared chats">{gray(4)}</SettingsSection></Loading> : (<>
        {data}
        <SettingsSection title="Active sessions" description="Devices that are signed in to your account." action={others.length ? <Button size="sm" variant="ghost" onClick={() => setAsking("sessions")}>Sign out all others</Button> : undefined}>
          <ul aria-label="Active sessions">
            {values.sessions.map((s, i) => (
              <li key={`${s.id}${i}`} className="ax-settings-privacy-item"><Device kind={s.device} /><span><b className="ax-cut">{s.name}</b>{s.meta && <small className="ax-cut" title={s.meta}>{s.meta}</small>}</span>
                {s.current ? <Badge tone="success" size="md">This device</Badge> : <Button size="sm" variant="secondary" aria-label={`Sign out ${s.name}`} onClick={() => save({ sessions: values.sessions.filter((x) => x !== s) }, `${s.name} was signed out`)}>Sign out</Button>}</li>
            ))}
          </ul>
        </SettingsSection>

        <SettingsSection title="Shared chats" description="Others can read these. Stop sharing to make a chat private again." plain={!shown.length}
          action={values.shared.length ? <SegmentedControl kind="tabs" size="sm" aria-label="Shared chats" value={scope} onChange={setScope} options={[{ value: "all", label: "All" }, { value: "public", label: "Public", count: count("public") }, { value: "workspace", label: "Workspace", count: count("workspace") }]} /> : undefined}>
          {!shown.length ? (
            <EmptyState icon={<Icon name="link" />} title={scope === "public" ? "No public links" : "No shared chats"} text={scope === "workspace" ? "Nothing is shared with your workspace." : "Share a chat from its menu, and it shows up here."} action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.("New chat")}>Open chats</Button>} />
          ) : (
            <ul ref={shares} aria-label="Shared chats">
              {shown.map((c, i) => (
                <li key={`${c.id}${i}`} className="ax-settings-privacy-item">{c.scope === "public" ? <Icon name="globe" size={18} /> : <ShellIcon name="users" size={18} />}
                  <span><b className="ax-cut" title={c.title}>{c.title}</b><small className="ax-cut ax-num">{[c.scope === "public" ? "Anyone with the link" : "Workspace", c.shared && `Shared ${c.shared}`, c.views !== undefined && plural(c.views, "view")].filter(Boolean).join(" · ")}</small></span>
                  <Button size="sm" variant="secondary" aria-label={`Stop sharing ${c.title}`} onClick={() => stop(c, i)}>Stop<span className="ax-settings-privacy-wide"> sharing</span></Button></li>
              ))}
            </ul>
          )}
        </SettingsSection>

        <SettingsSection title="Danger zone" danger>
          <SettingsRow label="Export everything" hint={exported ? "Requested. The link comes by email once it is ready." : "Every chat and file as one ZIP, sent to your email."} inline><Button size="sm" variant="secondary" disabled={exported} onClick={() => { setExported(true); onExport?.(); notify("Export requested", { kind: "success", description: "We email you a link when it is ready." }); }}>{exported ? "Requested" : "Export"}</Button></SettingsRow>
          <SettingsRow label="Delete every chat" hint="Shared links stop working too. This can't be undone." inline><Button size="sm" variant="destructive" onClick={() => setAsking("chats")}>Delete chats</Button></SettingsRow>
        </SettingsSection>
      </>)}
      <AlertDialog open={asking === "chats"} onOpenChange={(o) => !o && setAsking(null)} danger title="Delete every chat?" description="All your chats go, with the files in them and every shared link. This can't be undone." confirmLabel="Delete chats"
        onConfirm={() => { setAsking(null); onDeleteChats?.(); if (values.shared.length) save({ shared: [] }); notify("Your chats are being deleted"); }} />
      <AlertDialog open={asking === "sessions"} onOpenChange={(o) => !o && setAsking(null)} title="Sign out everywhere else?" description={`${plural(others.length, "device")} will have to sign in again. This one stays signed in.`} confirmLabel="Sign out"
        onConfirm={() => { setAsking(null); save({ sessions: values.sessions.filter((s) => s.current) }, "Signed out everywhere else"); }} />
    </SettingsShell>
  );
}

const css = /* css */ `
.ax-settings-privacy .ax-shell-sethead > :last-child:not(:first-child) { flex: none; }
.ax-settings-privacy-cookies, .ax-settings-privacy-cookies + .ax-shell-setrow { border-top: .5px solid var(--x-border); }
.ax-settings-privacy-choices { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 20px; margin: 0 16px 14px; padding: 14px; border-radius: 10px; background: var(--x-subtle); }
.ax-settings-privacy-cookies button svg { transition: transform .28s var(--x-ease); } .ax-settings-privacy-cookies button svg[data-open] { transform: rotate(180deg); }
.ax-settings-privacy-item { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px 16px; } .ax-settings-privacy-item + .ax-settings-privacy-item { border-top: .5px solid var(--x-border); }
.ax-settings-privacy-item > svg { flex: none; color: var(--x-muted); } .ax-settings-privacy-item > span:nth-child(2) { display: grid; flex: 1; min-width: 0; } .ax-settings-privacy-item b { font-weight: 500; } .ax-settings-privacy-item small { font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-settings-privacy-item > :last-child { flex: none; }
@container ax-shell-main (max-width: 600px) { .ax-settings-privacy-choices { grid-template-columns: minmax(0, 1fr); } .ax-settings-privacy-wide { display: none; } .ax-settings-privacy .ax-shell-sethead:has([role="tablist"]) { flex-wrap: wrap; } }
`;
