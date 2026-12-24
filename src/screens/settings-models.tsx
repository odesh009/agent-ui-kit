"use client";

import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import { DropdownMenu } from "../components/dropdown-menu";
import { IconButton } from "../components/icon-button";
import { SegmentedControl } from "../components/segmented-control";
import { Select } from "../components/select";
import { Switch } from "../components/switch";
import { TextField } from "../components/text-field";
import { defaultModels, ModelWheel } from "../illustrations/model-wheel";
import { cx, Fold, Icon, Live, Mark, Styles } from "../lib/core";
import { EmptyState, Loading, SearchField, SettingsRow, SettingsSection, SettingsShell, ShellIcon, Skeleton, useNotify, type ShellUser } from "../lib/shell";

/*
 * Settings / Models – which models the workspace may use. The defaults on top, every provider as a card that opens to
 * its models, grouped by where they run, then the workspace's own endpoints and API keys.
 */

export type ProviderModel = {
  id: string;
  name: string;
  kind: "chat" | "image";
  on: boolean;
  /** Who may use it; everyone when left out */
  access?: "everyone" | "editors" | "admins";
};
export type Provider = {
  id: string;
  name: string;
  /** Where its models run */
  region: "eu" | "global" | "custom";
  logo?: ReactNode;
  /** Address of a custom endpoint */
  url?: string;
  models: ProviderModel[];
};
export type SettingsModelsKey = { provider: string; masked: string; added: string };
export type SettingsModelsState = { providers: Provider[]; defaultChat: string; defaultImage: string; keys: SettingsModelsKey[] };
export type SettingsModelsScreenProps = {
  /** Providers with their models – sample data when left out. Pass a stable array (state) */
  providers?: Provider[];
  /** Model id of the default chat model, or "auto" */
  defaultChat?: string;
  /** Model id of the default image model */
  defaultImage?: string;
  /** The workspace's own API keys, already masked. Pass a stable array (state) */
  keys?: SettingsModelsKey[];
  /** Called with everything whenever something changes. A default that is switched off falls back – chat to Auto */
  onSave?: (state: SettingsModelsState) => void;
  /** The one time the full text of a new API key is handed out; onSave only gets it masked */
  onAddKey?: (provider: string, key: string) => void;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray shapes for the defaults, the providers and the keys */
  loading?: boolean;
  /** No models and no keys yet */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const logo = (name: string) => { const m = defaultModels.find((x) => x.name === name); return m && <svg viewBox={m.viewBox} width="16" height="16" fill={m.color} aria-hidden="true"><path d={m.d} /></svg>; };
const model = (id: string, name: string, on = true, kind: ProviderModel["kind"] = "chat", access: ProviderModel["access"] = "everyone"): ProviderModel => ({ id, name, kind, on, access });
/** The sample providers; Settings / Preferences uses them too */
export const settingsModelsProviders: Provider[] = [
  { id: "mistral", name: "Mistral", region: "eu", logo: logo("Mistral"), models: [model("mistral-large", "Mistral Large"), model("mistral-small", "Mistral Small"), model("codestral", "Codestral", false, "chat", "editors")] },
  { id: "anthropic-eu", name: "Anthropic", region: "eu", logo: logo("Claude"), models: [model("claude-sonnet-eu", "Claude Sonnet (EU)"), model("claude-haiku-eu", "Claude Haiku (EU)")] },
  { id: "anthropic", name: "Anthropic", region: "global", logo: logo("Claude"), models: [model("claude-opus", "Claude Opus", true, "chat", "editors"), model("claude-sonnet", "Claude Sonnet"), model("claude-haiku", "Claude Haiku")] },
  { id: "openai", name: "OpenAI", region: "global", logo: logo("ChatGPT"), models: [model("gpt", "GPT"), model("gpt-mini", "GPT Mini"), model("gpt-image", "GPT Image", true, "image")] },
  { id: "google", name: "Google", region: "global", logo: logo("Gemini"), models: [model("gemini-pro", "Gemini Pro"), model("gemini-flash", "Gemini Flash"), model("gemini-image", "Gemini Image", false, "image")] },
  { id: "deepseek", name: "DeepSeek", region: "global", logo: logo("DeepSeek"), models: [model("deepseek-chat", "DeepSeek Chat", false, "chat", "admins")] },
  { id: "acme-vllm", name: "Acme cluster", region: "custom", url: "https://llm.acme.com/v1", models: [model("acme-support", "Support tuned 8B", true, "chat", "admins")] },
];
const REGIONS = [{ id: "eu", title: "Hosted in the EU", text: "Requests stay in EU data centers." }, { id: "global", title: "Hosted worldwide", text: "Requests may leave your region." }, { id: "custom", title: "Custom endpoints", text: "Servers you run yourself." }] as const;
const ACCESS = [{ id: "everyone", label: "Everyone" }, { id: "editors", label: "Editors and admins" }, { id: "admins", label: "Only admins" }] as const;
const NO_KEYS: SettingsModelsKey[] = [];
const allModels = (providers: Provider[]) => providers.flatMap((p) => p.models.map((m) => ({ ...m, provider: p })));
const mask = (key: string) => `${key.slice(0, 3)}…${key.slice(-4)}`;

export function SettingsModelsScreen({ providers = settingsModelsProviders, defaultChat = "auto", defaultImage = "gpt-image", keys = NO_KEYS, onSave, onAddKey, onNavigate, workspace = "Acme", user, loading, empty, className }: SettingsModelsScreenProps) {
  const notify = useNotify();
  const given = JSON.stringify([defaultChat, defaultImage, empty]);
  const [seen, setSeen] = useState({ providers, keys, given });
  const start = (): SettingsModelsState => (empty ? { providers: [], defaultChat: "auto", defaultImage: "", keys: [] } : { providers, defaultChat, defaultImage, keys });
  const [state, setState] = useState(start);
  if (seen.providers !== providers || seen.keys !== keys || seen.given !== given) { setSeen({ providers, keys, given }); setState(start()); }
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<"all" | Provider["region"]>("all");
  const [open, setOpen] = useState<string[]>([]);
  const [form, setForm] = useState<"model" | "key" | null>(null);
  const addModel = useRef<HTMLButtonElement>(null), addKey = useRef<HTMLButtonElement>(null);

  const save = (patch: Partial<SettingsModelsState>, message?: string) => {
    const next = { ...state, ...patch };
    const on = allModels(next.providers).filter((m) => m.on);
    let fell = "";
    if (next.defaultChat !== "auto" && !on.some((m) => m.kind === "chat" && m.id === next.defaultChat)) { next.defaultChat = "auto"; fell = "The default chat model is Auto now"; }
    if (next.defaultImage && !on.some((m) => m.kind === "image" && m.id === next.defaultImage)) { next.defaultImage = on.find((m) => m.kind === "image")?.id ?? ""; fell ||= next.defaultImage ? "Another default image model was picked" : "No image model is on"; }
    setState(next);
    onSave?.(next);
    if (message || fell) notify(message ?? fell, { kind: "success", description: message && fell ? fell : undefined });
  };
  const edit = (provider: string, id: string, patch: Partial<ProviderModel>) => save({ providers: state.providers.map((p) => (p.id === provider ? { ...p, models: p.models.map((m) => (m.id === id ? { ...m, ...patch } : m)) } : p)) });
  const closeForm = () => { const back = form === "key" ? addKey : addModel; setForm(null); requestAnimationFrame(() => back.current?.focus()); };

  const on = allModels(state.providers).filter((m) => m.on);
  const options = (kind: ProviderModel["kind"]) => on.filter((m) => m.kind === kind).map((m) => ({ value: m.id, label: m.name, description: m.provider.name, icon: m.provider.logo ?? <Mark name={m.provider.name} size={16} /> }));
  const words = query.trim().toLowerCase();
  const shown = state.providers.filter((p) => region === "all" || p.region === region)
    .map((p) => ({ ...p, hits: !words || p.name.toLowerCase().includes(words) ? p.models : p.models.filter((m) => m.name.toLowerCase().includes(words)) })).filter((p) => p.hits.length || (!words && !p.models.length));
  const customButton = <Button ref={addModel} size="sm" variant="secondary" icon={<Icon name="plus" size={14} />} aria-expanded={form === "model"} onClick={() => setForm("model")}>Custom model</Button>;
  const keyButton = <Button ref={addKey} size="sm" variant="secondary" icon={<Icon name="plus" size={14} />} aria-expanded={form === "key"} onClick={() => setForm("key")}>Add key</Button>;
  const gray = (n: number) => <div className="ax-settings-models-cards">{Array.from({ length: n }, (_, i) => <div key={i} className="ax-settings-models-card"><div className="ax-settings-models-top"><Skeleton width={24} height={24} radius={6} /><Skeleton width={90 + (i % 3) * 22} height={10} /><Skeleton width={54} height={9} style={{ marginLeft: "auto" }} /></div></div>)}</div>;

  return (
    <SettingsShell active="Models" description="Which models your workspace can use, and who may use them." onNavigate={onNavigate} workspace={workspace} user={user} notify={notify} className={cx("ax-settings-models", className)}>
      <Styles id="settings-models" css={css} />
      {loading ? (
        <Loading label="Loading models">
          <SettingsSection title="Defaults">
            <SettingsRow label="Chat" hint="Used in every new chat."><Skeleton height={32} radius={6} /></SettingsRow>
            <SettingsRow label="Images" hint="Draws the pictures you ask for."><Skeleton height={32} radius={6} /></SettingsRow>
          </SettingsSection>
          <SettingsSection title="Models" plain>{REGIONS.slice(0, 2).map((r, i) => <div key={r.id}><h3 className="ax-settings-models-region">{r.title}</h3>{gray(i ? 4 : 2)}</div>)}</SettingsSection>
          <SettingsSection title="API keys">{[0, 1].map((i) => <div key={i} className="ax-settings-models-key"><Skeleton width={24} height={24} radius={6} /><span><Skeleton width={84} height={10} line={18} /><Skeleton width={128} height={9} line={18} /></span></div>)}</SettingsSection>
        </Loading>
      ) : (<>
        <SettingsSection title="Defaults">
          <SettingsRow label="Chat" hint="Used in every new chat.">
            <Select aria-label="Default chat model" value={state.defaultChat} options={[{ value: "auto", label: "Auto", description: "Picks a model for each message", icon: <Icon name="swap" /> }, ...options("chat")]} onChange={(v) => save({ defaultChat: v }, "Default chat model saved")} />
          </SettingsRow>
          {state.defaultChat === "auto" && (
            <div className="ax-settings-models-auto ax-in">
              <div>
                <b>How Auto picks</b>
                <p>It reads each message and sends it to the best fitting model that is switched on.</p>
                <dl><div><dt>Quick questions</dt><dd>small and fast</dd></div><div><dt>Writing and analysis</dt><dd>balanced</dd></div><div><dt>Code and long tasks</dt><dd>most capable</dd></div></dl>
              </div>
              <div className="ax-settings-models-wheel"><ModelWheel label="Auto picks between the models that are switched on" /></div>
            </div>
          )}
          <SettingsRow label="Images" hint="Draws the pictures you ask for.">
            <Select aria-label="Default image model" value={state.defaultImage || null} placeholder="No image model is on" disabled={!options("image").length} options={options("image")} onChange={(v) => save({ defaultImage: v }, "Default image model saved")} />
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="Models" description={state.providers.length ? `${on.length} of ${allModels(state.providers).length} switched on` : undefined} action={state.providers.length ? customButton : undefined} plain>
          {form === "model" && <CustomForm onClose={closeForm} onAdd={(name, url, id) => {
            const taken = new Set([...state.providers.map((p) => p.id), ...allModels(state.providers).map((m) => m.id)]);
            const free = (want: string) => { let next = want, n = 2; while (taken.has(next)) next = `${want}-${n++}`; taken.add(next); return next; };
            const provider: Provider = { id: free(`custom-${id}`), name: hostOf(url), region: "custom", url, models: [{ id: free(id), name, kind: "chat", on: true, access: "everyone" }] };
            save({ providers: [...state.providers, provider] }, `${name} added`);
            setOpen((o) => [...o, provider.id]); setRegion("all"); setQuery(""); closeForm();
          }} />}
          {!state.providers.length ? (form !== "model" && <EmptyState title="No models yet" text="Connect a server of your own, or add a provider's API key below." icon={<Icon name="bolt" />} action={customButton} />) : (<>
            <div className="ax-settings-models-filter">
              <SearchField value={query} onChange={setQuery} placeholder="Search models" />
              <SegmentedControl size="sm" variant="tray" aria-label="Where models run" value={region} onChange={setRegion} options={[{ value: "all", label: "All" }, { value: "eu", label: "EU" }, { value: "global", label: "Global" }, { value: "custom", label: "Custom" }]} />
            </div>
            {!shown.length && <EmptyState bare icon={null} title="No models found" text={words ? "Try another name or region." : "Nothing runs here yet."} />}
            {REGIONS.map((r) => {
              const list = shown.filter((p) => p.region === r.id);
              return !!list.length && (
                <div key={r.id}>
                  <h3 className="ax-settings-models-region">{r.title}<span>{r.text}</span></h3>
                  <div className="ax-settings-models-cards">
                    {list.map((p, i) => <ProviderCard key={`${p.id}${i}`} provider={p} models={p.hits} open={!!words || open.includes(p.id)} onToggle={() => setOpen((o) => (o.includes(p.id) ? o.filter((x) => x !== p.id) : [...o, p.id]))} onEdit={(id, patch) => edit(p.id, id, patch)}
                      onRemove={p.region === "custom" ? () => { const before = state; save({ providers: state.providers.filter((x) => x !== state.providers.find((y) => y.id === p.id)) }); notify(`${p.name} removed`, { action: { label: "Undo", onClick: () => { setState(before); onSave?.(before); } } }); } : undefined} />)}
                  </div>
                </div>
              );
            })}
          </>)}
        </SettingsSection>

        <SettingsSection title="API keys" description="Use your own contract with a provider. Keys are stored encrypted and never shown again." action={state.keys.length ? keyButton : undefined} plain={!state.keys.length}>
          {form === "key" && <KeyForm providers={[...new Set((state.providers.length ? state.providers : settingsModelsProviders).filter((p) => p.region !== "custom").map((p) => p.name))]} onClose={closeForm} onAdd={(provider, key) => {
            onAddKey?.(provider, key);
            save({ keys: [...state.keys, { provider, masked: mask(key), added: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date()) }] }, `${provider} key added`);
            closeForm();
          }} />}
          {!state.keys.length ? form !== "key" && <EmptyState title="No API keys" text="Without your own keys, usage runs on your plan." icon={<Icon name="key" />} action={keyButton} />
            : <ul aria-label="API keys">{state.keys.map((k, i) => (
              <li key={`${k.provider}${k.masked}${i}`} className="ax-settings-models-key">
                <span className="ax-settings-models-logo">{state.providers.find((p) => p.name === k.provider)?.logo ?? <Mark name={k.provider} size={24} />}</span>
                <span><b className="ax-cut">{k.provider}</b><small className="ax-cut"><code>{k.masked}</code> · Added {k.added}</small></span>
                <IconButton icon={<Icon name="trash" />} label={`Remove ${k.provider} key ${k.masked}`} onClick={() => save({ keys: state.keys.filter((_, j) => j !== i) }, `${k.provider} key removed`)} />
              </li>))}</ul>}
        </SettingsSection>
        <Live>{words ? `${shown.reduce((n, p) => n + p.hits.length, 0)} models found` : ""}</Live>
      </>)}
    </SettingsShell>
  );
}

function ProviderCard({ provider: p, models, open, onToggle, onEdit, onRemove }: { provider: Provider; models: ProviderModel[]; open: boolean; onToggle: () => void; onEdit: (id: string, patch: Partial<ProviderModel>) => void; onRemove?: () => void }) {
  const id = useId(), on = p.models.filter((m) => m.on).length;
  return (
    <div className="ax-settings-models-card" data-open={open || undefined}>
      <button type="button" className="ax-settings-models-top" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className="ax-settings-models-logo">{p.logo ?? <Mark name={p.name} size={24} />}</span>
        <b className="ax-cut">{p.name}</b>
        <span className="ax-settings-models-count ax-num">{on ? `${on} of ${p.models.length} on` : "All off"}</span><Icon name="chevron" size={14} />
      </button>
      <Fold open={open} id={id}>
        <ul aria-label={`${p.name} models`}>
          {models.map((m, i) => {
            const access = ACCESS.find((a) => a.id === (m.access ?? "everyone")) ?? ACCESS[0];
            return (
              <li key={`${m.id}${i}`} data-off={!m.on || undefined}>
                <span className="ax-settings-models-name"><span className="ax-cut" title={m.name}>{m.name}</span>{m.kind === "image" && <Badge>Image</Badge>}</span>
                <DropdownMenu align="end" aria-label={`Who may use ${m.name}`} items={ACCESS.map((a) => ({ label: a.label, checked: a.id === access.id, onSelect: () => onEdit(m.id, { access: a.id }) }))}
                  trigger={({ triggerProps }) => <button type="button" {...triggerProps} disabled={!m.on} className="ax-settings-models-access" aria-label={`Who may use ${m.name}: ${access.label}`}><ShellIcon name="users" size={14} /><span>{access.label}</span><Icon name="chevron" size={12} /></button>} />
                <Switch size="sm" aria-label={m.name} checked={m.on} onChange={(e) => onEdit(m.id, { on: e.target.checked })} />
              </li>
            );
          })}
        </ul>
        {(p.url || onRemove) && <div className="ax-settings-models-foot"><code className="ax-cut" title={p.url}>{p.url}</code>{onRemove && <Button size="sm" variant="ghost" aria-label={`Remove ${p.name}`} onClick={onRemove}>Remove</Button>}</div>}
      </Fold>
    </div>
  );
}

const hostOf = (url: string) => { try { return new URL(url).host; } catch { return url; } };
const escape = (close: () => void) => (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { e.stopPropagation(); close(); } };

function CustomForm({ onAdd, onClose }: { onAdd: (name: string, url: string, id: string) => void; onClose: () => void }) {
  const [v, setV] = useState({ name: "", url: "", id: "" });
  const [tried, setTried] = useState(false);
  const wrong = { name: v.name.trim() ? undefined : "Give it a name", url: /^https?:\/\/[^\s/]+/.test(v.url.trim()) ? undefined : "Start with https://", id: /^\S+$/.test(v.id.trim()) ? undefined : "The id your server expects" };
  const submit = (e: FormEvent) => { e.preventDefault(); setTried(true); if (!wrong.name && !wrong.url && !wrong.id) onAdd(v.name.trim(), v.url.trim(), v.id.trim()); };
  const field = (key: keyof typeof v, label: string, placeholder: string) => <TextField label={label} placeholder={placeholder} value={v[key]} autoFocus={key === "name"} autoComplete="off" spellCheck={false} error={tried ? wrong[key] : undefined} onChange={(e) => setV({ ...v, [key]: e.target.value })} />;
  return (
    <form className="ax-settings-models-form ax-card ax-in" aria-label="Custom model" noValidate onSubmit={submit} onKeyDown={escape(onClose)}>
      {field("name", "Name", "Support tuned 8B")}{field("id", "Model id", "support-8b")}<div>{field("url", "Endpoint", "https://llm.example.com/v1")}</div>
      <footer><span className="ax-muted">Any server that speaks the OpenAI format.</span><Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button><Button size="sm" variant="primary" type="submit">Add model</Button></footer>
    </form>
  );
}
function KeyForm({ providers, onAdd, onClose }: { providers: string[]; onAdd: (provider: string, key: string) => void; onClose: () => void }) {
  const [provider, setProvider] = useState(providers[0] ?? "OpenAI");
  const [key, setKey] = useState("");
  const [tried, setTried] = useState(false);
  const ok = key.trim().length >= 12;
  return (
    <form className="ax-settings-models-form ax-card ax-in" aria-label="API key" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (ok) onAdd(provider, key.trim()); }} onKeyDown={escape(onClose)}>
      <Select label="Provider" value={provider} onChange={setProvider} options={(providers.length ? providers : ["OpenAI"]).map((p) => ({ value: p, label: p }))} />
      <TextField label="API key" type="password" autoFocus autoComplete="off" spellCheck={false} value={key} error={tried && !ok ? "That key looks too short" : undefined} onChange={(e) => setKey(e.target.value)} />
      <footer><span /><Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button><Button size="sm" variant="primary" type="submit">Add key</Button></footer>
    </form>
  );
}

const css = /* css */ `
.ax-settings-models .ax-shell-sethead > button { flex: none; }
.ax-settings-models-auto { display: grid; grid-template-columns: minmax(0, 1fr) 200px; gap: 16px; align-items: center; margin: 0 16px 12px; padding: 12px 14px; border-radius: 10px; background: var(--x-subtle); font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-settings-models-auto b { color: var(--x-ink); font-weight: 500; } .ax-settings-models-auto dl { display: grid; gap: 2px; margin-top: 8px; } .ax-settings-models-auto dl div { display: flex; gap: 8px; } .ax-settings-models-auto dt { width: 130px; flex: none; color: var(--x-ink); }
.ax-settings-models-wheel { position: relative; height: 128px; overflow: hidden; } .ax-settings-models-wheel > * { position: absolute; inset: 50% auto auto 50%; width: 320px; transform: translate(-50%, -50%) scale(.62); }
.ax-settings-models-filter { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 4px; }
.ax-settings-models-region { display: flex; flex-wrap: wrap; gap: 0 8px; margin: 14px 0 6px; font-size: 12px; font-weight: 500; } .ax-settings-models-region span { font-weight: 400; color: var(--x-muted); }
.ax-settings-models-cards { border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); } .ax-settings-models-card + .ax-settings-models-card { border-top: .5px solid var(--x-border); }
.ax-settings-models-top { display: flex; align-items: center; gap: 10px; width: 100%; height: 48px; padding: 0 16px; border-radius: var(--x-rl); transition: background-color .14s; } button.ax-settings-models-top:hover { background: var(--x-subtle); } .ax-settings-models-top b { font-weight: 500; }
.ax-settings-models-top > svg { color: var(--x-faint); transition: transform .28s var(--x-ease); } .ax-settings-models-card[data-open] .ax-settings-models-top > svg { transform: rotate(180deg); }
.ax-settings-models-count { margin-left: auto; flex: none; font-size: 12px; color: var(--x-muted); }
.ax-settings-models-logo { display: grid; place-items: center; width: 24px; height: 24px; flex: none; }
.ax-settings-models-card ul { padding: 0 16px 6px 50px; } .ax-settings-models-card li { display: flex; align-items: center; gap: 12px; min-height: 36px; } .ax-settings-models-card li[data-off] .ax-settings-models-name { color: var(--x-muted); }
.ax-settings-models-name { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; }
.ax-settings-models-access { display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 6px; border-radius: var(--x-r); font-size: 12px; color: var(--x-muted); white-space: nowrap; } .ax-settings-models-access:hover:not(:disabled) { background: var(--x-subtle); color: var(--x-ink); } .ax-settings-models-access:disabled { opacity: .45; cursor: default; }
.ax-settings-models-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 10px 10px 50px; } .ax-settings-models code { font: 12px/18px var(--x-mono); color: var(--x-muted); }
.ax-settings-models-form { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; margin-bottom: 12px; padding: 14px 16px; } .ax-settings-models-form > :is(div:has(> *):not(:first-child):nth-child(3), footer) { grid-column: 1 / -1; }
.ax-settings-models-form footer { display: flex; align-items: center; gap: 8px; font-size: 12px; } .ax-settings-models-form footer > span { flex: 1; }
.ax-shell-setbody:not([data-plain]) > .ax-settings-models-form { box-shadow: none; border-radius: 0; margin: 0; border-bottom: .5px solid var(--x-border); background: none; }
.ax-settings-models-key { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 12px 8px 16px; } .ax-settings-models-key + .ax-settings-models-key { border-top: .5px solid var(--x-border); } .ax-settings-models-key > span:nth-child(2) { display: grid; flex: 1; min-width: 0; line-height: 18px; } .ax-settings-models-key b { font-weight: 500; } .ax-settings-models-key small { font-size: 12px; color: var(--x-muted); }
@container ax-shell-main (max-width: 600px) {
  .ax-settings-models-auto { grid-template-columns: minmax(0, 1fr); } .ax-settings-models-wheel { order: -1; height: 104px; }
  .ax-settings-models-filter > * { width: 100%; } .ax-settings-models-form { grid-template-columns: minmax(0, 1fr); } .ax-settings-models-form > * { grid-column: 1 / -1; } .ax-settings-models-form footer { flex-wrap: wrap; } .ax-settings-models-form footer > span:not(:empty) { flex-basis: 100%; }
  .ax-settings-models-card ul { padding-left: 16px; } .ax-settings-models-foot { padding-left: 16px; } .ax-settings-models-access span { display: none; }
}
`;
