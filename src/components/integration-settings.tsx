"use client";
import { useId, useState, type ReactNode } from "react";
import { Select } from "./select";
import { Switch } from "./switch";
import { TextField } from "./text-field";
import { AxButton, Fold, Live, Mark, Styles, cx } from "../lib/core";

export type IntegrationValues = { enabled: boolean; siteUrl: string; timeZone: string; apiKey: string };
export type IntegrationSettingsProps = {
  name: string;
  logo?: ReactNode;
  count?: number;
  meta?: string;
  /** Line under the name while it is switched off */
  pausedNote?: string;
  defaultValues?: Partial<IntegrationValues>;
  siteLabel?: string;
  siteHint?: string;
  timeZones?: string[];
  onGenerateKey?: () => string | Promise<string>;
  onSave?: (values: IntegrationValues) => void | Promise<void>;
  onToggle?: (enabled: boolean) => void;
  className?: string;
};

export const defaultTimeZones = ["(GMT -08:00) Los Angeles", "(GMT -05:00) New York", "(GMT +00:00) London", "(GMT +01:00) Berlin", "(GMT +05:30) Kolkata", "(GMT +08:00) Singapore", "(GMT +09:00) Tokyo"];
const demoKey = () => `sk_demo_${Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("")}`;
export const isSiteUrl = (v: string) => /^(https?:\/\/)?([a-z\d]([a-z\d-]*[a-z\d])?\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(v.trim());

export function IntegrationSettings({ name, logo, count, meta, pausedNote = "Paused – nothing syncs until you switch it back on", defaultValues, siteLabel = "Site address", siteHint = "The address people use to reach your site", timeZones = defaultTimeZones, onGenerateKey = demoKey, onSave, onToggle, className }: IntegrationSettingsProps) {
  const [saved, setSaved] = useState<IntegrationValues>(() => ({ enabled: true, siteUrl: "", timeZone: timeZones[0] ?? "", apiKey: "", ...defaultValues }));
  const [values, setValues] = useState(saved);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState<"key" | "save" | null>(null);
  const [fresh, setFresh] = useState(false);
  const [failure, setFailure] = useState("");
  const [note, setNote] = useState("");
  const id = useId();
  const set = (change: Partial<IntegrationValues>) => { setValues((v) => ({ ...v, ...change })); setFailure(""); };
  const dirty = values.siteUrl !== saved.siteUrl || values.timeZone !== saved.timeZone || values.apiKey !== saved.apiKey;
  const valid = isSiteUrl(values.siteUrl);

  const generate = async () => {
    setBusy("key");
    try { set({ apiKey: await onGenerateKey() }); setFresh(true); setNote("New key created. Copy it now."); } catch { setFailure("Couldn't create a key. Try again."); }
    setBusy(null);
  };
  const save = async () => {
    setTouched(true);
    if (!valid) { document.getElementById(`${id}-site`)?.focus(); return; }
    setBusy("save");
    try { const next = { ...values, siteUrl: values.siteUrl.trim() }; await onSave?.(next); setSaved(next); setValues(next); setFresh(false); setNote("Settings saved"); } catch (e) { setFailure(e instanceof Error && e.message ? e.message : "Couldn't save. Try again."); }
    setBusy(null);
  };

  return (
    <form className={cx("ax ax-card ax-is", className)} onSubmit={(e) => { e.preventDefault(); if (dirty) save(); }} noValidate>
      <Styles id="is" css={css} />
      <header><span className="ax-is__logo">{logo ?? <Mark name={name} size={28} />}</span><div><b>{name}{count !== undefined && <span className="ax-num">{count}</span>}</b><span className="ax-muted">{values.enabled ? meta : pausedNote}</span></div>
        <Switch aria-label={`${name} enabled`} checked={values.enabled} onChange={(e) => { set({ enabled: e.target.checked }); setSaved((s) => ({ ...s, enabled: e.target.checked })); onToggle?.(e.target.checked); }} /></header>
      <Fold open={values.enabled}>
        <div className="ax-is__fields">
          <div className="ax-is__key"><TextField label="API key" readOnly copyable={!!values.apiKey} value={values.apiKey && !fresh ? `${values.apiKey.slice(0, 7)}••••••••${values.apiKey.slice(-4)}` : values.apiKey} placeholder="No key yet" hint={fresh ? "Copy it now – it is hidden once you save" : "Used to connect from your own code"} /><AxButton tone="secondary" disabled={busy !== null} onClick={generate}>{busy === "key" ? "Creating…" : values.apiKey ? "Replace key" : "Generate key"}</AxButton></div>
          <TextField id={`${id}-site`} label={siteLabel} prefix="https://" hint={siteHint} value={values.siteUrl.replace(/^https?:\/\//, "")} placeholder="example.com" inputMode="url" onChange={(e) => set({ siteUrl: e.target.value })} onBlur={() => setTouched(true)} error={touched && !valid ? "Enter an address like example.com" : undefined} />
          <Select label="Time zone" options={[...new Set([values.timeZone, ...timeZones])].filter(Boolean).map((t) => ({ value: t, label: t }))} value={values.timeZone} onChange={(timeZone) => set({ timeZone })} />
        </div>
      </Fold>
      <Fold open={values.enabled && dirty}><div className="ax-is__save"><span className={failure ? "ax-is__error" : "ax-muted"} role={failure ? "alert" : undefined}>{failure || "Unsaved changes"}</span><AxButton disabled={busy !== null} onClick={() => { setValues(saved); setTouched(false); setFresh(false); setFailure(""); }}>Discard</AxButton><AxButton type="submit" tone="primary" disabled={busy !== null}>{busy === "save" ? "Saving…" : "Save"}</AxButton></div></Fold>
      <Live>{note}</Live>
    </form>
  );
}

const css = /* css */ `
.ax-is { position: relative; width: 100%; max-width: 520px; } .ax-is header { display: flex; align-items: center; gap: 12px; padding: 14px 16px; } .ax-is header > div:nth-child(2) { flex: 1; min-width: 0; display: grid; line-height: 18px; } .ax-is header b { font-weight: 600; } .ax-is header b span { margin-left: 6px; font-weight: 400; color: var(--x-faint); } .ax-is header .ax-muted { font-size: 12px; }
.ax-is__logo { display: grid; place-items: center; width: 40px; height: 40px; flex: none; border-radius: 10px; background: var(--x-surface); box-shadow: var(--x-shadow); } .ax-is__logo > :is(svg, img) { width: 24px; height: 24px; }
.ax-is__fields { display: grid; gap: 16px; padding: 14px 16px 18px; border-top: 1px solid var(--x-border); } .ax-is__key { display: flex; gap: 8px; } .ax-is__key > :first-child { flex: 1; min-width: 0; } .ax-is .ax-is__key .ax-btn { height: 32px; margin-top: 26px; }
.ax-is__save { display: flex; align-items: center; gap: 6px; padding: 10px 12px 10px 16px; border-top: 1px solid var(--x-border); } .ax-is__save > span { flex: 1; font-size: 12px; } .ax-is__error { color: var(--x-danger); }
/* Menus may leave the card once it is open */
.ax-is .ax-fold[data-open] > div { overflow: visible; }
`;
