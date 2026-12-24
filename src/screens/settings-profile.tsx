"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Avatar } from "../components/avatar";
import { Button } from "../components/button";
import { SegmentedControl } from "../components/segmented-control";
import { Select } from "../components/select";
import { TextArea } from "../components/text-area";
import { cx, Live, Styles } from "../lib/core";
import { Loading, SaveField, SettingsRow, SettingsSection, SettingsShell, Skeleton, SkeletonLines, useNotify } from "../lib/shell";

/*
 * Settings / Profile – picture, name, role and email as rows, the time settings, what the assistant should know about
 * you, and the password.
 */

export type ProfileValues = {
  firstName: string;
  lastName: string;
  email: string;
  role?: string;
  /** An IANA name, e.g. "Europe/Vienna" */
  timezone: string;
  weekStart: "Monday" | "Sunday" | "Saturday";
  /** What the assistant should know about you */
  context: string;
  /** URL or data URL of the picture */
  avatar?: string;
  /** false: signed up with Google or a link, and can still set one */
  hasPassword?: boolean;
};
export type SettingsProfileScreenProps = {
  /** The profile – a sample when left out. Pass a stable object (state) */
  profile?: ProfileValues;
  /** Called with the whole profile whenever something is saved – text on blur, choices at once */
  onSave?: (profile: ProfileValues) => void;
  /** Change or Set password was pressed: open your own flow, or mail a link */
  onPassword?: () => void;
  /** Called with the label of a settings page, or "Back to app" */
  onNavigate?: (label: string) => void;
  /** Workspace name, used by the shell */
  workspace?: string;
  /** Gray shapes in the shape of the profile */
  loading?: boolean;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: ProfileValues = { firstName: "Alex", lastName: "Morgan", email: "alex@acme.com", role: "Head of Product", timezone: "Europe/Vienna", weekStart: "Monday", context: "I lead product at Acme and write a lot of briefs. My team is Priya, Jonas and Mei.", hasPassword: true };
const ZONES = ["Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Denver", "America/Chicago", "America/New_York", "America/Sao_Paulo", "Atlantic/Azores", "Europe/London", "Europe/Vienna", "Europe/Athens", "Africa/Nairobi", "Asia/Dubai", "Asia/Karachi", "Asia/Kolkata", "Asia/Dhaka", "Asia/Bangkok", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland"];
const MAX = 2 * 1024 * 1024;
const part = (zone: string, options: Intl.DateTimeFormatOptions, at?: Date) => { try { return new Intl.DateTimeFormat("en-US", { timeZone: zone, ...options }).format(at); } catch { return ""; } };
const city = (zone: string) => zone.split("/").at(-1)!.replaceAll("_", " ");

export function SettingsProfileScreen({ profile = SAMPLE, onSave, onPassword, onNavigate, workspace = "Acme", loading, className }: SettingsProfileScreenProps) {
  const id = useId();
  const notify = useNotify();
  const [seen, setSeen] = useState(profile);
  const [values, setValues] = useState(profile);
  if (seen !== profile) { setSeen(profile); setValues(profile); }
  const latest = useRef(values);
  latest.current = values;
  const file = useRef<HTMLInputElement>(null);
  const [context, setContext] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const timer = setInterval(() => setNow(new Date()), 20_000); return () => clearInterval(timer); }, []);

  const save = (patch: Partial<ProfileValues>, message = "Saved") => { const next = { ...latest.current, ...patch }; latest.current = next; setValues(next); onSave?.(next); notify(message, { kind: "success" }); };
  const saveContext = () => { if (context !== null && context !== values.context) save({ context }, "Personal context saved"); setContext(null); };
  const pick = (picked?: File) => {
    if (!picked) return;
    if (!picked.type.startsWith("image/") || picked.size > MAX) return notify("Choose a picture under 2 MB", { kind: "error" });
    const reader = new FileReader();
    reader.onload = () => save({ avatar: String(reader.result) }, "Picture saved");
    reader.onerror = () => notify("The picture could not be read", { kind: "error" });
    reader.readAsDataURL(picked);
  };
  const name = [values.firstName, values.lastName].filter(Boolean).join(" ") || values.email;
  const zones = ZONES.includes(values.timezone) ? ZONES : [values.timezone, ...ZONES];
  const field = <Skeleton height={32} radius={6} />;
  // The offset follows the season and the clock moves, so both come in the browser only
  const time = now && part(values.timezone, { hour: "numeric", minute: "2-digit", weekday: "long" }, now);

  return (
    <SettingsShell active="Profile" description="How you show up to your team, and what the assistant knows about you." onNavigate={onNavigate} workspace={workspace} user={{ name, avatar: values.avatar, email: values.email }} notify={notify} className={cx("ax-settings-profile", className)}>
      <Styles id="settings-profile" css={css} />
      {loading ? (
        <Loading label="Loading profile">
          <SettingsSection title="About you">
            <SettingsRow label="Picture" hint="A square picture, up to 2 MB." inline><Skeleton width={40} height={40} radius={20} /></SettingsRow>
            {["First name", "Last name", "Role", "Email"].map((l) => <SettingsRow key={l} label={l}>{field}</SettingsRow>)}
          </SettingsSection>
          <SettingsSection title="Time"><SettingsRow label="Time zone">{field}</SettingsRow><SettingsRow label="Week starts on">{field}</SettingsRow></SettingsSection>
          <SettingsSection title="Personal context"><SettingsRow label="What should it know?" stack><div><SkeletonLines count={3} /></div></SettingsRow></SettingsSection>
          <SettingsSection title="Sign-in"><SettingsRow label="Password" inline><Skeleton width={120} height={28} radius={6} /></SettingsRow></SettingsSection>
        </Loading>
      ) : (<>
        <SettingsSection title="About you">
          <SettingsRow label="Picture" hint="A square picture, up to 2 MB." inline>
            {values.avatar && <Button size="sm" variant="ghost" aria-label="Remove picture" onClick={() => save({ avatar: undefined }, "Picture removed")}>Remove</Button>}
            <Button size="sm" variant="secondary" aria-label={values.avatar ? "Replace picture" : "Upload picture"} onClick={() => file.current?.click()}>{values.avatar ? "Replace" : "Upload"}</Button>
            <Avatar name={name} src={values.avatar} size={40} />
            <input ref={file} type="file" accept="image/*" hidden aria-label="Picture" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          </SettingsRow>
          <SettingsRow label="First name" htmlFor={`${id}-first`}><SaveField id={`${id}-first`} value={values.firstName} maxLength={60} autoComplete="given-name" check={(v) => (v ? undefined : "Your team needs a name to call you")} onSave={(firstName) => save({ firstName }, "Name saved")} /></SettingsRow>
          <SettingsRow label="Last name" htmlFor={`${id}-last`}><SaveField id={`${id}-last`} value={values.lastName} maxLength={60} autoComplete="family-name" onSave={(lastName) => save({ lastName }, "Name saved")} /></SettingsRow>
          <SettingsRow label="Role" hint="Shown next to your name." htmlFor={`${id}-role`}><SaveField id={`${id}-role`} value={values.role ?? ""} maxLength={80} placeholder="Head of Product" autoComplete="organization-title" onSave={(role) => save({ role }, "Role saved")} /></SettingsRow>
          <SettingsRow label="Email" hint="You sign in with it." htmlFor={`${id}-email`}><SaveField id={`${id}-email`} type="email" value={values.email} autoComplete="email" spellCheck={false} check={(v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? undefined : "That is not an email address")} onSave={(email) => save({ email }, "Email saved")} /></SettingsRow>
        </SettingsSection>

        <SettingsSection title="Time">
          <SettingsRow label="Time zone" hint={<span className="ax-num">{time ? `It is ${time} there` : "For schedules and reminders"}</span>}>
            <Select aria-label="Time zone" value={values.timezone} options={zones.map((z) => ({ value: z, label: city(z), description: (now && part(z, { timeZoneName: "shortOffset" }, now).split(", ")[1]) || z }))} onChange={(timezone) => save({ timezone }, "Time zone saved")} />
          </SettingsRow>
          <SettingsRow label="Week starts on"><SegmentedControl fullWidth variant="tray" aria-label="Week starts on" value={values.weekStart} onChange={(weekStart) => save({ weekStart }, "Week start saved")} options={(["Monday", "Sunday", "Saturday"] as const).map((d) => ({ value: d, label: d }))} /></SettingsRow>
        </SettingsSection>

        <SettingsSection title="Personal context" description="The assistant reads this before every chat. Only you can see it.">
          <SettingsRow label="What should it know?" htmlFor={`${id}-context`} stack>
            <TextArea id={`${id}-context`} value={context ?? values.context} minRows={4} maxRows={10} maxLength={2000} counter placeholder="Your work, the people you work with, what you are busy with…" onChange={(e) => setContext(e.target.value)} onBlur={saveContext} onSubmitShortcut={saveContext}
              onKeyDown={(e) => { if (e.key === "Escape" && context !== null) { e.stopPropagation(); setContext(null); } }} />
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="Sign-in">
          <SettingsRow label="Password" hint={values.hasPassword === false ? "You sign in without one. Set one to use your email too." : "At least 12 characters. We never show it."} inline>
            <Button size="sm" variant="secondary" onClick={() => onPassword?.()}>{values.hasPassword === false ? "Set password" : "Change password"}</Button>
          </SettingsRow>
        </SettingsSection>
        <Live>{context !== null && context !== values.context ? "Not saved yet" : ""}</Live>
      </>)}
    </SettingsShell>
  );
}

const css = /* css */ `
.ax-settings-profile .ax-shell-control > button { flex: none; }
.ax-settings-profile .ax-shell-setrow:not([data-inline]) .ax-shell-control > button { flex: 1; }
`;
