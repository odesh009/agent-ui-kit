"use client";

import { useId, useRef, useState } from "react";
import { Avatar } from "../components/avatar";
import { Button } from "../components/button";
import { Dialog } from "../components/dialog";
import { TextArea } from "../components/text-area";
import { TextField } from "../components/text-field";
import { cx, Styles } from "../lib/core";
import { Loading, SaveField, SettingsRow, SettingsSection, SettingsShell, Skeleton, SkeletonLines, useNotify, type ShellUser } from "../lib/shell";

/*
 * Settings / General – icon, name, address and company context of a workspace, and a danger zone that asks for the
 * name. Text saves on blur or Enter, the icon at once; every save reports the whole workspace.
 */

export type WorkspaceValues = { name: string; slug: string; /** What the assistant knows about the company */ context: string; /** Address of the picture */ icon?: string };

export type SettingsGeneralScreenProps = {
  /** The workspace – a sample when left out */
  workspace?: WorkspaceValues;
  /** Called with the whole workspace whenever something is saved */
  onSave?: (workspace: WorkspaceValues) => void;
  /** Called once the deletion is confirmed by typing the workspace's name */
  onDelete?: () => void;
  /** Called with the label of a settings page, or "Back to app" */
  onNavigate?: (label: string) => void;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray shapes in place of the values */
  loading?: boolean;
  /** Extra class on the root */
  className?: string;
};

const SAMPLE: WorkspaceValues = { name: "Acme", slug: "acme", context: "" };
const MAX_ICON = 1_000_000;

export function SettingsGeneralScreen({ workspace = SAMPLE, onSave, onDelete, onNavigate, user, loading, className }: SettingsGeneralScreenProps) {
  const notify = useNotify();
  const id = useId();
  // Follows the prop when its content changes, and shows what was saved at once
  const key = JSON.stringify(workspace);
  const [own, setOwn] = useState({ key, values: workspace });
  if (own.key !== key) setOwn({ key, values: workspace });
  const values = own.key === key ? own.values : workspace;
  const [context, setContext] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const save = (change: Partial<WorkspaceValues>, message: string) => {
    const next = { ...values, ...change };
    setOwn({ key, values: next });
    onSave?.(next);
    notify(message, { kind: "success" });
  };
  const pickIcon = (picked?: File) => {
    if (!picked) return;
    if (!picked.type.startsWith("image/") || picked.size > MAX_ICON) return notify("Choose a picture under 1 MB", { kind: "error" });
    const reader = new FileReader();
    reader.onload = () => save({ icon: String(reader.result) }, "Icon saved");
    reader.onerror = () => notify("The picture could not be read", { kind: "error" });
    reader.readAsDataURL(picked);
  };
  const saveContext = () => {
    if (context !== null && context !== values.context) save({ context }, "Company context saved");
    setContext(null);
  };
  const remove = () => { setAsking(false); onDelete?.(); notify(`${values.name} will be deleted`); };
  const matches = typed.trim() === values.name.trim() && !!typed.trim();
  const field = <Skeleton height={32} radius={6} />;

  return (
    <SettingsShell active="General" description="How your workspace looks and what its assistant knows." onNavigate={onNavigate} workspace={values.name || "Workspace"} user={user} notify={notify} className={cx("ax-settings-general", className)}>
      <Styles id="settings-general" css={css} />
      {loading ? (
        <Loading label="Loading workspace">
          <SettingsSection title="Workspace">
            <SettingsRow label="Icon" hint="A square picture, up to 1 MB." inline><Skeleton width={40} height={40} radius={9} /></SettingsRow>
            <SettingsRow label="Name" hint="Shown in the sidebar and in invites.">{field}</SettingsRow>
            <SettingsRow label="Address" hint="Links to your workspace start with it.">{field}</SettingsRow>
          </SettingsSection>
          <SettingsSection title="Company context"><SettingsRow label="About your company" stack><div><SkeletonLines count={4} /></div></SettingsRow></SettingsSection>
        </Loading>
      ) : (<>
        <SettingsSection title="Workspace">
          <SettingsRow label="Icon" hint="A square picture, up to 1 MB." inline>
            {values.icon && <Button size="sm" variant="ghost" aria-label="Remove icon" onClick={() => save({ icon: undefined }, "Icon removed")}>Remove</Button>}
            <Button size="sm" variant="secondary" onClick={() => file.current?.click()}>{values.icon ? "Replace" : "Upload"}</Button>
            <Avatar name={values.name} src={values.icon} size={40} shape="square" />
            <input ref={file} type="file" accept="image/*" hidden aria-label="Workspace icon" onChange={(e) => { pickIcon(e.target.files?.[0]); e.target.value = ""; }} />
          </SettingsRow>
          <SettingsRow label="Name" hint="Shown in the sidebar and in invites." htmlFor={`${id}-name`}>
            <SaveField id={`${id}-name`} value={values.name} maxLength={60} autoComplete="off" check={(v) => (v ? undefined : "Give your workspace a name")} onSave={(name) => save({ name }, "Name saved")} />
          </SettingsRow>
          <SettingsRow label="Address" hint="Links to your workspace start with it." htmlFor={`${id}-slug`}>
            <SaveField id={`${id}-slug`} value={values.slug} prefix="agentui.app/" spellCheck={false} autoCapitalize="none" autoComplete="off" maxLength={40}
              check={(v) => (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) ? undefined : "Use lowercase letters, numbers and single dashes")} onSave={(slug) => save({ slug }, "Address saved")} />
          </SettingsRow>
        </SettingsSection>
        <SettingsSection title="Company context" description="The assistant reads this before every chat in the workspace.">
          <SettingsRow label="About your company" htmlFor={`${id}-context`} stack>
            <TextArea id={`${id}-context`} value={context ?? values.context} onChange={(e) => setContext(e.target.value)} onBlur={saveContext} onSubmitShortcut={saveContext} placeholder="What you make, who it is for, words you use and avoid…" maxLength={4000} counter expandable minRows={4} maxRows={10} />
          </SettingsRow>
        </SettingsSection>
        <SettingsSection title="Danger zone" danger>
          <SettingsRow label="Delete workspace" hint="Removes every chat, file and agent for all members. This can't be undone." inline>
            <Button size="sm" variant="destructive" onClick={() => { setTyped(""); setAsking(true); }}>Delete workspace</Button>
          </SettingsRow>
        </SettingsSection>
      </>)}
      <Dialog open={asking} onOpenChange={setAsking} size="sm" title={`Delete ${values.name}?`} description="Every chat, file and agent goes with it. This can't be undone."
        footer={<><Button variant="secondary" onClick={() => setAsking(false)}>Cancel</Button><Button variant="destructive" disabled={!matches} onClick={remove}>Delete workspace</Button></>}>
        <TextField label={<>Type <b>{values.name}</b> to confirm</>} value={typed} autoComplete="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && matches) remove(); }} />
      </Dialog>
    </SettingsShell>
  );
}

const css = /* css */ `
.ax-settings-general .ax-shell-control > button { flex: none; }
`;
