"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { defaultIntegrations } from "../components/integration-picker";
import { SegmentedControl } from "../components/segmented-control";
import { Select } from "../components/select";
import { Switch } from "../components/switch";
import { TagInput } from "../components/tag-input";
import { TextField } from "../components/text-field";
import { AgentStyles, PixelMark } from "../lib/agent";
import { cx, Icon, Live, Mark, moveIndex, Styles } from "../lib/core";
import { appNav, AppShell, ShellIcon, useNotify, type ShellIconName, type ShellUser } from "../lib/shell";

/*
 * Onboarding – the first minutes in a workspace: its name, the tools, the team and a first agent. The steps are the
 * checklist on the left, so people can jump, skip and come back.
 */

export type OnboardingValues = {
  workspace: string;
  slug: string;
  teamSize: string;
  /** Ids of the connected tools */
  tools: string[];
  invites: string[];
  /** Role the invited people get */
  role: string;
  /** The first agent's template – null when the last step was skipped */
  template: string | null;
};
export type OnboardingScreenProps = {
  /** Step shown first; the ones before it count as done */
  defaultStep?: 1 | 2 | 3 | 4;
  /** Addresses already in the invite field */
  defaultInvites?: string[];
  /** Called after Create agent, or after skipping the last step */
  onComplete?: (values: OnboardingValues) => void;
  /** Called with the label of a sidebar item or a next step: Chat, Integrations, Analytics */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar, the greeting and the first field */
  workspace?: string;
  /** Account at the bottom of the sidebar; the first name is in the greeting */
  user?: ShellUser;
  /** Extra class on the root */
  className?: string;
};

const STEPS = [
  { title: "Set up your workspace", text: "A name and an address", head: "Name your workspace", intro: "Your team sees it in the sidebar and in invites." },
  { title: "Connect your tools", text: "So agents can do real work", head: "Connect your tools", intro: "Agents only see what you allow. You can change this any time." },
  { title: "Invite your team", text: "Better with company", head: "Invite your team", intro: "They get an email with a link to join." },
  { title: "Create your first agent", text: "Pick a job to start with", head: "Create your first agent", intro: "Start from a template and change anything later." },
];
const SIZES = ["1", "2–10", "11–50", "51+"];
const ROLES = [{ value: "Member", label: "Member", description: "Works in chats, files and agents" }, { value: "Admin", label: "Admin", description: "Manages members and settings too" }, { value: "Guest", label: "Guest", description: "Only what is shared with them" }];
const TEMPLATES = [
  { id: "scout", name: "Researcher", color: "teal", text: "Reads the web and your files, then writes a note with sources", needs: "Notion" }, { id: "scribe", name: "Writer", color: "purple", text: "Drafts updates and release notes in your voice", needs: "Slack" },
  { id: "triage", name: "Support helper", color: "amber", text: "Sorts new requests and suggests answers", needs: "HubSpot" }, { id: "builder", name: "Code reviewer", color: "blue", text: "Reads pull requests and points out risks", needs: "GitHub" },
];
const NEXT: { to: string; title: string; text: string; icon: ShellIconName }[] = [{ to: "Chat", title: "Start a chat", text: "Ask your new agent something", icon: "chat" }, { to: "Integrations", title: "Add more tools", text: "Over a hundred to choose from", icon: "plug" }, { to: "Analytics", title: "See what happens", text: "Runs, cost and time saved", icon: "chart" }];
const TOOLS = defaultIntegrations.slice(0, 6);
const slugOf = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const DEFAULT_INVITES = ["jamie@acme.com"];

export function OnboardingScreen({ defaultStep = 2, defaultInvites = DEFAULT_INVITES, onComplete, onNavigate, workspace = "Acme", user = { name: "Alex Morgan" }, className }: OnboardingScreenProps) {
  const id = useId();
  const notify = useNotify();
  const first = Math.min(4, Math.max(1, Math.round(defaultStep) || 1)) - 1;
  const [at, setAt] = useState(first);
  const [state, setState] = useState<Record<number, "done" | "skipped">>(() => Object.fromEntries(Array.from({ length: first }, (_, i) => [i, "done"])));
  const [finished, setFinished] = useState(false);
  const [values, setValues] = useState<OnboardingValues>(() => ({ workspace, slug: slugOf(workspace), teamSize: SIZES[1], tools: TOOLS.filter((t) => t.connected).map((t) => t.id), invites: defaultInvites, role: "Member", template: TEMPLATES[0].id }));
  const [ownSlug, setOwnSlug] = useState(false);
  const [tried, setTried] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const set = (patch: Partial<OnboardingValues>) => setValues((v) => ({ ...v, ...patch }));
  useEffect(() => { if (moved.current) heading.current?.focus(); }, [at, finished]);

  const go = (step: number) => { moved.current = true; setTried(false); setFinished(false); setAt(step); };
  const slugOk = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(values.slug), nameOk = !!values.workspace.trim();
  const leave = (how: "done" | "skipped") => {
    const next = { ...state, [at]: how };
    setState(next);
    if (at < 3) return go(at + 1);
    const result = { ...values, workspace: values.workspace.trim(), template: how === "done" ? values.template : null };
    moved.current = true; setFinished(true);
    onComplete?.(result);
    notify(how === "done" ? `${TEMPLATES.find((t) => t.id === values.template)?.name ?? "Your agent"} is ready` : "Your workspace is ready", { kind: "success" });
  };
  const submit = (event: FormEvent) => { event.preventDefault(); if (at === 0 && !(nameOk && slugOk)) return setTried(true); leave("done"); };
  const done = Object.keys(state).length, step = STEPS[at];
  const open = STEPS.findIndex((_, i) => state[i] !== "done");
  const template = TEMPLATES.find((t) => t.id === values.template) ?? TEMPLATES[0];
  const action = ["Continue", "Continue", values.invites.length ? `Send ${values.invites.length} ${values.invites.length === 1 ? "invite" : "invites"}` : "Continue", "Create agent"][at];

  const body: ReactNode = at === 0 ? (<>
    <TextField label="Workspace name" value={values.workspace} maxLength={60} autoComplete="organization" error={tried && !nameOk ? "Give your workspace a name" : undefined} onChange={(e) => set({ workspace: e.target.value, ...(ownSlug ? {} : { slug: slugOf(e.target.value) }) })} />
    <TextField label="Address" prefix="agentui.app/" value={values.slug} maxLength={40} spellCheck={false} autoCapitalize="none" autoComplete="off" error={tried && !slugOk ? "Use lowercase letters, numbers and single dashes" : undefined} onChange={(e) => { setOwnSlug(true); set({ slug: e.target.value }); }} />
    <div><span id={`${id}-size`} className="ax-onboarding-label">How many of you are there?</span><SegmentedControl fullWidth variant="tray" aria-labelledby={`${id}-size`} value={values.teamSize} onChange={(teamSize) => set({ teamSize })} options={SIZES.map((s) => ({ value: s, label: s === "1" ? "Just me" : s }))} /></div>
  </>) : at === 1 ? (
    <ul className="ax-onboarding-tools" aria-label="Tools">{TOOLS.map((t) => { const on = values.tools.includes(t.id); return (
      <li key={t.id} data-on={on || undefined}><Mark name={t.name} color={t.color} size={28}>{t.icon ?? (t.path ? <svg viewBox="0 0 24 24" fill="currentColor"><path d={t.path} /></svg> : undefined)}</Mark>
        <Switch placement="end" label={t.name} description={t.category} aria-label={`Connect ${t.name}`} checked={on} onChange={(e) => set({ tools: e.target.checked ? [...values.tools, t.id] : values.tools.filter((x) => x !== t.id) })} /></li>
    ); })}</ul>
  ) : at === 2 ? (<>
    <TagInput label="Email addresses" avatar splitOnSpace max={30} value={values.invites} onChange={(invites) => set({ invites })} placeholder="name@company.com" hint="Press Enter after each one" normalize={(t) => t.trim().toLowerCase()} validate={(t) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) || `${t} is not an email address`} />
    <Select label="They join as" value={values.role} options={ROLES} onChange={(role) => set({ role })} />
  </>) : (
    <div role="radiogroup" aria-label="Template" className="ax-onboarding-templates" onKeyDown={(e) => {
      const next = moveIndex(e.key, TEMPLATES.indexOf(template), TEMPLATES.length, true);
      if (next !== null) { e.preventDefault(); set({ template: TEMPLATES[next].id }); (e.currentTarget.children[next] as HTMLElement).focus(); }
      else if (e.key === "Enter") { e.preventDefault(); e.currentTarget.closest("form")?.requestSubmit(); }
    }}>
      {TEMPLATES.map((t) => { const on = t === template, tool = TOOLS.find((x) => x.name === t.needs), linked = !tool || values.tools.includes(tool.id); return (
        <button key={t.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => set({ template: t.id })}><PixelMark id={t.id} color={t.color} size={24} active={on} /><b>{t.name}</b><span>{t.text}</span><small>{linked ? `Works with ${t.needs}` : `Best with ${t.needs}, not connected yet`}</small></button>
      ); })}
    </div>
  );

  return (
    <AppShell active="Home" nav={appNav} sideCards={false} workspace={values.workspace.trim() || workspace} user={user} onNavigate={onNavigate} notify={notify} className={cx("ax-onboarding", className)}>
      <Styles id="onboarding" css={css} /><AgentStyles />
      <div className="ax-onboarding-page"><div className="ax-onboarding-grid">
        <aside aria-label="Getting started">
          <h1>Welcome to {values.workspace.trim() || workspace}, {user.name.split(" ")[0]}</h1>
          <p>{finished && done === 4 ? "Everything is set. Have fun." : "Four short steps, and your first agent is at work."}</p>
          <div className="ax-onboarding-progress" role="progressbar" aria-label="Setup" aria-valuemin={0} aria-valuemax={4} aria-valuenow={done}><i style={{ transform: `scaleX(${done / 4})` }} /></div>
          <ol>{STEPS.map((s, i) => { const status = state[i], current = !finished && i === at; return (
            <li key={s.title}><button type="button" aria-current={current ? "step" : undefined} data-state={status} onClick={() => go(i)}>
              <i aria-hidden="true">{status === "done" ? <Icon key="done" name="check" size={12} strokeWidth={2.6} /> : i + 1}</i>
              <span><b>{s.title}</b><small>{status === "skipped" ? "Skipped, come back any time" : s.text}</small></span>{status === "done" && <span className="ax-sr">Done</span>}
            </button></li>
          ); })}</ol>
        </aside>
        {finished ? (
          <section key="end" className="ax-card ax-onboarding-card" aria-labelledby={`${id}-head`}>
            <div className="ax-onboarding-end">{state[3] === "done" ? <PixelMark id={template.id} color={template.color} size={40} active /> : <Icon name="check" size={28} />}
              <h2 id={`${id}-head`} ref={heading} tabIndex={-1}>{state[3] === "done" ? `Meet your ${template.name.toLowerCase()}` : "You're all set"}</h2><p>{open < 0 ? "Your workspace is ready. What's next?" : "Your workspace is ready. Skipped steps stay on the left."}</p></div>
            <ul className="ax-onboarding-next">{NEXT.map((n) => <li key={n.to}><button type="button" onClick={() => onNavigate?.(n.to)}><ShellIcon name={n.icon} /><span><b>{n.title}</b><small>{n.text}</small></span><Icon name="right" size={14} /></button></li>)}</ul>
          </section>
        ) : (
          <form key={at} className="ax-card ax-onboarding-card" aria-labelledby={`${id}-head`} noValidate onSubmit={submit}>
            <header><span className="ax-num">Step {at + 1} of 4</span><h2 id={`${id}-head`} ref={heading} tabIndex={-1}>{step.head}</h2><p>{step.intro}</p></header>
            <div className="ax-onboarding-body">{body}</div>
            <footer>{at > 0 && <Button variant="ghost" onClick={() => go(at - 1)}>Back</Button>}<span />{at > 0 && <Button variant="ghost" onClick={() => leave("skipped")}>Skip</Button>}<Button variant="primary" type="submit">{action}</Button></footer>
          </form>
        )}
      </div></div>
      <Live>{finished ? "Setup finished" : `Step ${at + 1} of 4`}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-onboarding-page { flex: 1; min-height: 0; overflow: hidden auto; padding: 56px 24px 40px; }
.ax-onboarding-grid { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 48px; align-items: start; max-width: 860px; margin: 0 auto; }
.ax-onboarding aside h1 { margin: 0; font-size: 22px; line-height: 28px; font-weight: 600; letter-spacing: -.02em; text-wrap: balance; overflow-wrap: anywhere; } .ax-onboarding aside > p { margin-top: 6px; color: var(--x-muted); }
.ax-onboarding-progress { height: 4px; margin: 20px 0 12px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-onboarding-progress i { display: block; height: 100%; border-radius: 2px; background: var(--x-green); transform-origin: 0 0; transition: transform .4s var(--x-ease); }
.ax-onboarding aside ol { margin: 0 -10px; } .ax-onboarding aside li button { display: flex; gap: 10px; width: 100%; padding: 9px 10px; border-radius: 10px; transition: background-color .14s; } .ax-onboarding aside li button:is(:hover, [aria-current]) { background: var(--x-subtle); }
.ax-onboarding aside li i { display: grid; place-items: center; width: 20px; height: 20px; flex: none; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--x-border2); font-size: 11px; font-style: normal; color: var(--x-muted); } .ax-onboarding aside [aria-current] i { box-shadow: inset 0 0 0 1.5px var(--x-blue); color: var(--x-blue); } .ax-onboarding aside [data-state="done"] i { background: var(--x-green); box-shadow: none; color: var(--x-surface); } .ax-onboarding aside li svg { animation: ax-pop .3s var(--x-ease); }
.ax-onboarding :is(aside li, .ax-onboarding-next) b { display: block; font-weight: 500; } .ax-onboarding :is(aside li, .ax-onboarding-next) small { display: block; font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-onboarding aside [data-state="done"] b { color: var(--x-muted); }
.ax-onboarding-card { animation: ax-in .36s var(--x-ease) backwards; } .ax-onboarding-card header { padding: 20px 20px 0; } .ax-onboarding-card header > span { font-size: 12px; color: var(--x-muted); } .ax-onboarding-card h2 { font-size: 17px; line-height: 24px; font-weight: 600; outline: none; } .ax-onboarding-card :is(header p, .ax-onboarding-end p) { margin-top: 2px; color: var(--x-muted); }
.ax-onboarding-body { display: grid; gap: 16px; padding: 20px; } .ax-onboarding-label { display: block; margin-bottom: 6px; font-weight: 500; }
.ax-onboarding-card footer { display: flex; align-items: center; gap: 6px; padding: 12px 20px; border-top: .5px solid var(--x-border); } .ax-onboarding-card footer > span { flex: 1; } .ax-onboarding-card footer > button { flex: none; }
.ax-onboarding-tools { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .ax-onboarding-tools li { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 10px 12px; border-radius: 10px; box-shadow: 0 0 0 1px var(--x-border); transition: box-shadow .18s; } .ax-onboarding-tools li[data-on] { box-shadow: 0 0 0 1px var(--x-border2); } .ax-onboarding-tools li > :last-child { flex: 1; min-width: 0; }
.ax-onboarding-templates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .ax-onboarding-templates button { display: flex; flex-direction: column; align-items: flex-start; padding: 14px; border-radius: 10px; box-shadow: 0 0 0 1px var(--x-border); transition: box-shadow .18s, background-color .18s; } .ax-onboarding-templates button:hover { background: var(--x-subtle); } .ax-onboarding-templates [aria-checked="true"] { box-shadow: 0 0 0 1.5px var(--x-blue); }
.ax-onboarding-templates b { margin-top: 10px; font-weight: 500; } .ax-onboarding-templates span { font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-onboarding-templates small { margin-top: auto; padding-top: 8px; font-size: 12px; color: var(--x-faint); }
.ax-onboarding-end { display: grid; justify-items: center; padding: 40px 24px 24px; text-align: center; } .ax-onboarding-end > svg:not(.ax-pix) { color: var(--x-green); } .ax-onboarding-end h2 { margin-top: 14px; }
.ax-onboarding-next { padding: 0 8px 8px; } .ax-onboarding-next button { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 8px; } .ax-onboarding-next button:hover { background: var(--x-subtle); } .ax-onboarding-next span { flex: 1; min-width: 0; } .ax-onboarding-next svg { flex: none; color: var(--x-muted); }
@container ax-shell-main (max-width: 760px) {
  .ax-onboarding-page { padding: 52px 14px 28px; } .ax-onboarding-grid { grid-template-columns: minmax(0, 1fr); gap: 20px; max-width: 520px; }
  .ax-onboarding aside ol { display: flex; margin: 0; gap: 4px; } .ax-onboarding aside li { flex: 1 1 0; min-width: 0; } .ax-onboarding aside li button { justify-content: center; padding: 6px; } .ax-onboarding aside li span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
@container ax-shell-main (max-width: 460px) { .ax-onboarding-tools, .ax-onboarding-templates { grid-template-columns: minmax(0, 1fr); } .ax-onboarding-body, .ax-onboarding-card footer { padding-inline: 14px; } .ax-onboarding-card header { padding: 16px 14px 0; } }
`;
