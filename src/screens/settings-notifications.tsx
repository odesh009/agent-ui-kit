"use client";

import { useState } from "react";
import { Select } from "../components/select";
import { Switch } from "../components/switch";
import { TimePicker } from "../components/time-picker";
import { cx, Icon, Live, Styles } from "../lib/core";
import { EmptyState, Loading, SettingsRow, SettingsSection, SettingsShell, ShellIcon, Skeleton, useNotify, type ShellUser } from "../lib/shell";

/*
 * Settings / Notifications – when the digest comes, where each type of news goes, and the hours nothing may ring.
 */

export type NotificationChannel = "both" | "email" | "mobile" | "inbox";
export type NotificationType = { id: string; title: string; /** When it is sent */ note?: string; channel: NotificationChannel };
export type NotificationValues = {
  /** The daily digest, and its time as HH:mm */
  digest: boolean;
  digestTime: string;
  /** The report on Mondays */
  weekly: boolean;
  types: NotificationType[];
  /** The hours without push and email, as HH:mm */
  quiet: { on: boolean; from: string; to: string };
};
export type SettingsNotificationsScreenProps = {
  /** Every setting – a sample person when left out. Pass a stable object (state) */
  notifications?: NotificationValues;
  /** Called with all settings whenever something changes */
  onSave?: (notifications: NotificationValues) => void;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray shapes for the switches, times and channels */
  loading?: boolean;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: NotificationValues = {
  digest: true, digestTime: "08:30", weekly: false,
  types: [
    { id: "mentions", title: "Mentions", note: "Someone writes your name in a chat or comment", channel: "both" },
    { id: "approvals", title: "Approvals", note: "An agent waits for your yes or no", channel: "both" },
    { id: "failed", title: "Failed runs", note: "An agent you own stops with an error", channel: "mobile" },
    { id: "finished", title: "Finished runs", note: "A long task you started is done", channel: "inbox" },
    { id: "shared", title: "Shared with you", note: "A chat, file or agent is shared with you", channel: "email" },
    { id: "usage", title: "Usage limits", note: "The workspace has used 80% of its credits", channel: "email" },
  ],
  quiet: { on: true, from: "20:00", to: "07:00" },
};
const CHANNELS = [
  { value: "both", label: "Email and mobile", icon: <ShellIcon name="bell" /> }, { value: "email", label: "Email", icon: <ShellIcon name="mail" /> },
  { value: "mobile", label: "Mobile", icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h10v18H7zM11 18h2" /></svg> },
  { value: "inbox", label: "Inbox only", icon: <ShellIcon name="inbox" /> },
];
const minutes = (time: string) => { const [h, m] = time.split(":").map(Number); return (h || 0) * 60 + (m || 0); };
/** How long the night is, across midnight */
const nightText = (from: string, to: string) => { const d = (minutes(to) - minutes(from) + 1440) % 1440; return d ? `${Math.floor(d / 60)} h${d % 60 ? ` ${d % 60} min` : ""}${minutes(to) < minutes(from) ? ", over night" : ""}` : "the whole day"; };

export function SettingsNotificationsScreen({ notifications = SAMPLE, onSave, onNavigate, workspace = "Acme", user, loading, className }: SettingsNotificationsScreenProps) {
  const notify = useNotify();
  const [seen, setSeen] = useState(notifications);
  const [values, setValues] = useState(notifications);
  const [said, setSaid] = useState("");
  if (seen !== notifications) { setSeen(notifications); setValues(notifications); }
  const save = (patch: Partial<NotificationValues>, message = "Saved") => { const next = { ...values, ...patch }; setValues(next); setSaid(message); onSave?.(next); };
  const { types, quiet } = values;
  const same = types.length && types.every((t) => t.channel === types[0].channel) ? types[0].channel : null;
  const label = (channel: string) => CHANNELS.find((c) => c.value === channel)?.label ?? channel;
  const gray = <Skeleton width={36} height={20} radius={10} />;

  return (
    <SettingsShell active="Notifications" description="What reaches you, where, and when it stays quiet." onNavigate={onNavigate} workspace={workspace} user={user} notify={notify} className={cx("ax-settings-notifications", className)}>
      <Styles id="settings-notifications" css={css} />
      {loading ? (
        <Loading label="Loading notifications">
          <SettingsSection title="Summaries">
            <SettingsRow label="Daily digest" hint="One email with everything you missed." inline>{gray}</SettingsRow>
            <SettingsRow label="Send it at"><Skeleton height={32} radius={6} /></SettingsRow>
            <SettingsRow label="Weekly report" hint="What your agents did, every Monday." inline>{gray}</SettingsRow>
          </SettingsSection>
          <SettingsSection title="Types">{Array.from({ length: 6 }, (_, i) => <div key={i} className="ax-settings-notifications-row"><span><Skeleton width={70 + ((i * 29) % 50)} height={10} line={20} /><Skeleton width={170 + ((i * 37) % 60)} height={9} line={18} /></span><span><Skeleton height={32} radius={6} /></span></div>)}</SettingsSection>
          <SettingsSection title="Quiet hours"><SettingsRow label="Quiet at night" hint="Only the inbox collects news." inline>{gray}</SettingsRow></SettingsSection>
        </Loading>
      ) : (<>
        <SettingsSection title="Summaries">
          <SettingsRow label="Daily digest" hint="One email with everything you missed." inline><Switch aria-label="Daily digest" checked={values.digest} onChange={(e) => save({ digest: e.target.checked }, `Daily digest ${e.target.checked ? "on" : "off"}`)} /></SettingsRow>
          {values.digest && <div className="ax-settings-notifications-rise"><SettingsRow label="Send it at" hint="In your time zone, on weekdays."><TimePicker aria-label="Digest time" value={values.digestTime} step={30} locale="en-US" onChange={(t) => t && t !== values.digestTime && save({ digestTime: t }, "Digest time saved")} /></SettingsRow></div>}
          <SettingsRow label="Weekly report" hint="What your agents did, every Monday." inline><Switch aria-label="Weekly report" checked={values.weekly} onChange={(e) => save({ weekly: e.target.checked }, `Weekly report ${e.target.checked ? "on" : "off"}`)} /></SettingsRow>
        </SettingsSection>

        <SettingsSection title="Types" description="Everything also lands in your inbox." plain={!types.length}>
          {!types.length ? <EmptyState title="Nothing to choose" text="Your workspace sends no notifications." icon={<ShellIcon name="bell" />} /> : (
            <div role="table" aria-label="Notification types">
              <div role="rowgroup"><div role="row" className="ax-settings-notifications-row ax-settings-notifications-head">
                <span role="columnheader">Type</span>
                <span role="columnheader"><span>Notify on</span><Select size="sm" aria-label="Notify on, for every type" value={same} placeholder="Mixed" options={CHANNELS} onChange={(c) => save({ types: types.map((t) => ({ ...t, channel: c as NotificationChannel })) }, `Every type goes to ${label(c)}`)} /></span>
              </div></div>
              <div role="rowgroup">
                {types.map((t, i) => (
                  <div key={`${t.id}${i}`} role="row" className="ax-settings-notifications-row">
                    <span role="cell"><b>{t.title}</b>{t.note && <small>{t.note}</small>}</span>
                    <span role="cell"><Select aria-label={`Where to send ${t.title}`} value={t.channel} options={CHANNELS} onChange={(c) => save({ types: types.map((x, j) => (j === i ? { ...x, channel: c as NotificationChannel } : x)) }, `${t.title}: ${label(c)}`)} /></span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SettingsSection>

        <SettingsSection title="Quiet hours">
          <SettingsRow label="Quiet at night" hint="No push and no email. The inbox still collects everything." inline><Switch aria-label="Quiet at night" checked={quiet.on} onChange={(e) => save({ quiet: { ...quiet, on: e.target.checked } }, `Quiet hours ${e.target.checked ? "on" : "off"}`)} /></SettingsRow>
          {quiet.on && <div className="ax-settings-notifications-rise"><SettingsRow label="Hours" hint={<span className="ax-num">Quiet for {nightText(quiet.from, quiet.to)}</span>}>
            <div className="ax-settings-notifications-hours"><TimePicker aria-label="Quiet from" value={quiet.from} step={30} locale="en-US" onChange={(t) => t && t !== quiet.from && save({ quiet: { ...quiet, from: t } }, "Quiet hours saved")} />
            <Icon name="right" size={14} className="ax-settings-notifications-to" />
            <TimePicker aria-label="Quiet until" value={quiet.to} step={30} locale="en-US" onChange={(t) => t && t !== quiet.to && save({ quiet: { ...quiet, to: t } }, "Quiet hours saved")} /></div>
          </SettingsRow></div>}
        </SettingsSection>
      </>)}
      <Live>{said}</Live>
    </SettingsShell>
  );
}

const css = /* css */ `
.ax-settings-notifications-rise { border-top: .5px solid var(--x-border); animation: ax-in .32s var(--x-ease) backwards; } .ax-settings-notifications-rise + .ax-shell-setrow { border-top: .5px solid var(--x-border); }
.ax-settings-notifications-row { display: grid; grid-template-columns: minmax(0, 1fr) 200px; gap: 24px; align-items: center; min-height: 56px; padding: 8px 16px; } .ax-settings-notifications-row + .ax-settings-notifications-row, [role="rowgroup"] + [role="rowgroup"] > .ax-settings-notifications-row:first-child { border-top: .5px solid var(--x-border); }
.ax-settings-notifications-row b { display: block; font-weight: 500; } .ax-settings-notifications-row small { display: block; font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-settings-notifications-head { min-height: 44px; font-size: 12px; color: var(--x-muted); } .ax-settings-notifications-head > :last-child { display: flex; align-items: center; gap: 10px; white-space: nowrap; } .ax-settings-notifications-head > :last-child > :last-child { flex: 1; min-width: 0; }
.ax-settings-notifications-hours { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 6px; align-items: center; } .ax-settings-notifications-to { color: var(--x-faint); }
@container ax-shell-main (max-width: 600px) {
  .ax-settings-notifications-row { grid-template-columns: minmax(0, 1fr); gap: 8px; } .ax-settings-notifications-head > :first-child { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .ax-settings-notifications-hours { grid-template-columns: minmax(0, 1fr); } .ax-settings-notifications-to { display: none; }
}
`;
