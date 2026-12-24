"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../components/button";
import { DropdownMenu, type DropdownMenuItem } from "../components/dropdown-menu";
import { Dot, type Tone } from "../lib/agent";
import { cx, Icon, Live, Mark, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Loading, Page, PageHeader, Skeleton, SkeletonDetail, SkeletonRows, useRove, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Permissions – how much the agent does without asking: one choice for everything, then red lines, then app by app.
 */

export type AgentPermissionsScreenLevel = "allow" | "ask" | "never";
export type AgentPermissionsScreenPreset = "cautious" | "balanced" | "handsoff";
export type AgentPermissionsScreenApp = { id: string; name: string; account?: string; /** A logo or a 16px icon; the first letter stands in */ icon?: ReactNode };
export type AgentPermissionsScreenRule = {
  id: string;
  /** Id of its app */
  app: string;
  action: string;
  detail?: string;
  icon?: ReactNode;
  /** What it may do now */
  level: AgentPermissionsScreenLevel;
  /** What Reset goes back to; the level it came in with when left out */
  defaultLevel?: AgentPermissionsScreenLevel;
  /** What the presets go by; "write" when left out */
  kind?: "read" | "write" | "risky";
  /** A red line: never on its own, and left alone by the presets */
  locked?: boolean;
  /** On its own up to this amount, asks above */
  limit?: { value: number; unit: string };
  week?: { done?: number; asked?: number; blocked?: number };
  recent?: { what: string; outcome: "done" | "approved" | "declined" | "blocked"; /** Epoch ms */ at: number }[];
};
const LABELS = {
  permissions: "Permissions", intro: "What your agent may do without asking you first.", autonomy: "How much it does on its own", allow: "On its own", ask: "Asks first", never: "Never", allowLong: "Does it without asking", askLong: "Waits for your OK each time", neverLong: "Can't do it, even if asked to", redlines: "Red lines", locked: "These never happen without you, whatever you pick above.", apps: "Apps", app: "App",
  cautious: "Careful", cautiousText: "Reads on its own, asks before any change, never does the risky things.", balanced: "Balanced", balancedText: "Reads and makes everyday changes, asks before the risky ones.", handsoff: "Hands-off", handsoffText: "Does everything on its own, apart from the red lines.",
  reads: "Reads", changes: "Changes", care: "Needs care", reset: "Reset", upTo: "up to", week: "This week", recent: "Lately", emptyTitle: "No apps connected", emptyText: "Connect an app, and what your agent may do in it shows up here.", connect: "Connect app",
};
type Labels = typeof LABELS;
export type AgentPermissionsScreenProps = {
  /** The connected apps, in this order */
  apps?: AgentPermissionsScreenApp[];
  /** Every action. Pass a stable array (state) */
  rules?: AgentPermissionsScreenRule[];
  /** The app open when the screen starts */
  defaultApp?: string | null;
  /** The whole rule after its choice or limit changed; a preset or a group's choice calls it once per rule that moved */
  onChange?: (rule: AgentPermissionsScreenRule) => void;
  /** After a preset has set every rule */
  onPreset?: (preset: AgentPermissionsScreenPreset) => void;
  /** An app was opened */
  onSelect?: (appId: string) => void;
  /** Connect app in the empty list (default: onNavigate("Integrations")) */
  onConnect?: () => void;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Words, e.g. for a translation */
  labels?: Partial<Labels>;
  /** Gray rows and panel */
  loading?: boolean;
  /** No apps connected */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

type Level = AgentPermissionsScreenLevel; type Preset = AgentPermissionsScreenPreset; type Rule = AgentPermissionsScreenRule;
const APPS: AgentPermissionsScreenApp[] = [["gmail", "Gmail", "alex@fieldwork.example"], ["slack", "Slack", "Fieldwork"], ["github", "GitHub", "fieldwork"], ["stripe", "Stripe", "Live account"], ["notion", "Notion", "Team space"], ["calendar", "Calendar", "Alex Morgan"], ["linear", "Linear", "Web team"]].map(([id, name, account]) => ({ id, name, account }));
const on = (day: number, hour: number) => new Date(2026, 5, day, hour, 12).getTime();
const SAMPLE: Rule[] = [
  { id: "mail-read", app: "gmail", action: "Read and search mail", level: "allow", kind: "read", week: { done: 214 } },
  { id: "mail-draft", app: "gmail", action: "Write drafts", level: "allow", kind: "write", week: { done: 31 } },
  { id: "mail-file", app: "gmail", action: "Archive and label", level: "allow", kind: "write", week: { done: 88 } },
  { id: "mail-send", app: "gmail", action: "Send email", detail: "To anyone, from your address", level: "ask", kind: "risky", week: { asked: 9, done: 7 }, recent: [{ what: "Weekly update to Priya Shah", outcome: "approved", at: on(9, 14) }] },
  { id: "mail-delete", app: "gmail", action: "Delete mail for good", level: "never", kind: "risky", locked: true, week: { blocked: 1 } },
  { id: "slack-read", app: "slack", action: "Read channels it is in", level: "allow", kind: "read", week: { done: 97 } }, { id: "slack-post", app: "slack", action: "Post in team channels", level: "allow", kind: "write", week: { done: 12 } }, { id: "slack-dm", app: "slack", action: "Message people directly", level: "ask", kind: "risky", week: { asked: 3 } },
  { id: "git-read", app: "github", action: "Read code and issues", level: "allow", kind: "read", week: { done: 340 } }, { id: "git-pr", app: "github", action: "Open pull requests", level: "allow", kind: "write", week: { done: 14 } }, { id: "git-merge", app: "github", action: "Merge to main", level: "ask", kind: "risky", week: { asked: 6 } }, { id: "git-force", app: "github", action: "Rewrite history", level: "never", kind: "risky", locked: true },
  { id: "pay-read", app: "stripe", action: "Look up payments", level: "allow", kind: "read", week: { done: 63 } },
  { id: "pay-invoice", app: "stripe", action: "Send invoice reminders", detail: "Only for open invoices", level: "allow", kind: "write", week: { done: 8 }, recent: [{ what: "Reminder to Halden, invoice 1042", outcome: "done", at: on(9, 9) }] },
  { id: "pay-refund", app: "stripe", action: "Issue refunds", detail: "Asks above the limit", level: "allow", defaultLevel: "ask", kind: "risky", limit: { value: 50, unit: "$" }, week: { done: 5, asked: 2 }, recent: [{ what: "$48.00 to Nora Lind", outcome: "done", at: on(9, 12) }, { what: "$312.00 to Tomas Berg", outcome: "declined", at: on(8, 16) }] },
  { id: "pay-sub", app: "stripe", action: "Cancel subscriptions", level: "ask", kind: "risky", week: { asked: 1 } },
  { id: "pay-out", app: "stripe", action: "Move money out", detail: "Payouts and transfers", level: "ask", kind: "risky", locked: true, recent: [{ what: "Payout of $4,200.00", outcome: "blocked", at: on(4, 11) }] },
  { id: "note-read", app: "notion", action: "Read shared pages", level: "allow", kind: "read", week: { done: 51 } }, { id: "note-edit", app: "notion", action: "Edit pages", level: "allow", kind: "write", week: { done: 17 } }, { id: "note-share", app: "notion", action: "Share pages outside", level: "ask", kind: "risky" },
  { id: "cal-read", app: "calendar", action: "See your calendar", level: "allow", kind: "read", week: { done: 40 } }, { id: "cal-move", app: "calendar", action: "Move events with your team", level: "allow", kind: "write", week: { done: 6 } }, { id: "cal-guest", app: "calendar", action: "Invite people outside", level: "ask", kind: "risky", week: { asked: 2 } },
  { id: "lin-read", app: "linear", action: "Read issues", level: "allow", kind: "read", week: { done: 122 } }, { id: "lin-edit", app: "linear", action: "Create and update issues", level: "allow", kind: "write", week: { done: 29 } },
];
const LEVELS: Level[] = ["allow", "ask", "never"];
const TONE: Record<Level, Tone> = { allow: "green", ask: "amber", never: "red" };
const PRESETS: Record<Preset, Record<"read" | "write" | "risky", Level>> = { cautious: { read: "allow", write: "ask", risky: "never" }, balanced: { read: "allow", write: "allow", risky: "ask" }, handsoff: { read: "allow", write: "allow", risky: "allow" } };
const OUTCOME = { done: { label: "Done", tone: "green" }, approved: { label: "You approved", tone: "blue" }, declined: { label: "You declined", tone: "gray" }, blocked: { label: "Blocked", tone: "red" } } as const;
const kindOf = (r: Rule) => r.kind ?? "write";
/** A red line never acts on its own, whatever came in */
const levelOf = (r: Rule): Level => (r.locked && r.level === "allow" ? "ask" : LEVELS.includes(r.level) ? r.level : "ask");
const countOf = (rules: Rule[]) => ({ allow: rules.filter((r) => levelOf(r) === "allow").length, ask: rules.filter((r) => levelOf(r) === "ask").length, never: rules.filter((r) => levelOf(r) === "never").length });
const words = (n: Record<Level, number>) => [n.allow && `${n.allow} on its own`, n.ask && `asks before ${n.ask}`, n.never && `never ${n.never}`].filter(Boolean).join(" · ") || "Nothing set yet";
const money = (l: { value: number; unit: string }) => (l.unit.length === 1 ? `${l.unit}${l.value}` : `${l.value} ${l.unit}`);
const dated = (at: number) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "–" : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) }).format(d); };
const Logo = ({ app, size = 22 }: { app?: AgentPermissionsScreenApp; size?: number }) => <Mark name={app?.name ?? "?"} size={size}>{app?.icon}</Mark>;
const Bar = ({ n, className }: { n: Record<Level, number>; className?: string }) => <span className={cx("ax-agent-permissions-bar", className)} aria-hidden="true">{LEVELS.map((l) => <i key={l} style={{ flexGrow: n[l], "--c": `var(--x-${TONE[l]})` } as CSSProperties} data-none={!n[l] || undefined} />)}</span>;

function Choice({ name, value, locked, t, limit, onPick }: { name: string; value: Level | "mixed"; locked?: boolean; t: Labels; limit?: Rule["limit"]; onPick: (level: Level) => void }) {
  const items: DropdownMenuItem[] = LEVELS.filter((l) => !locked || l !== "allow").map((l) => ({ label: t[l], description: t[`${l}Long`], checked: value === l, icon: <Dot tone={TONE[l]} />, onSelect: () => onPick(l) }));
  const text = value === "mixed" ? "Mixed" : value === "allow" && limit ? `${t.allow}, ${t.upTo} ${money(limit)}` : t[value];
  return <DropdownMenu align="end" width={230} items={items} aria-label={name} header={locked ? <p className="ax-agent-permissions-lockednote">{t.locked}</p> : undefined}
    trigger={({ triggerProps }) => <button type="button" {...triggerProps} className="ax-agent-permissions-choice" aria-label={`${name}: ${text}`}><Dot tone={value === "mixed" ? "gray" : TONE[value]} size={6} />{value === "mixed" ? "Mixed" : t[value]}<Icon name="chevron" size={12} /></button>} />;
}

function Limit({ rule, t, onSave }: { rule: Rule; t: Labels; onSave: (value: number) => void }) {
  const limit = rule.limit!;
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? String(limit.value), next = Number(text.replace(/[\s,]/g, ""));
  const save = () => { if (draft !== null && draft.trim() && Number.isFinite(next) && next >= 0 && next !== limit.value) onSave(next); setDraft(null); };
  return (
    <label className="ax-agent-permissions-limit"><span>{t.upTo}</span><span>{limit.unit.length === 1 && limit.unit}<input inputMode="decimal" aria-label={`${rule.action}: ${t.allow} ${t.upTo}`} value={text} style={{ width: `${Math.max(2, text.length) + 0.5}ch` }} onChange={(e) => setDraft(e.target.value)} onBlur={save}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } if (e.key === "Escape" && draft !== null) { e.stopPropagation(); setDraft(null); } }} />{limit.unit.length > 1 && ` ${limit.unit}`}</span></label>
  );
}

export function AgentPermissionsScreen({ apps = APPS, rules, defaultApp = "stripe", onChange, onPreset, onSelect, onConnect, onNavigate, workspace, user, labels, loading, empty, className }: AgentPermissionsScreenProps) {
  const t = { ...LABELS, ...labels };
  const source = rules ?? SAMPLE;
  const [seen, setSeen] = useState(source);
  const [list, setList] = useState(source);
  if (seen !== source) { setSeen(source); setList(source); }
  // What a rule came in with stays its default, even when the app hands the changed rules back
  const [first, setFirst] = useState<Record<string, Level>>({});
  const missing = source.filter((r) => !(r.id in first));
  if (missing.length) setFirst({ ...first, ...Object.fromEntries(missing.map((r) => [r.id, levelOf(r)])) });
  const [openId, setOpenId] = useState(defaultApp);
  const [picked, setPicked] = useState<Preset | null>(null);
  const [said, setSaid] = useState("");

  const shownApps = empty ? [] : apps, all = empty ? [] : list.filter((r) => shownApps.some((a) => a.id === r.app));
  const free = all.filter((r) => !r.locked), red = all.filter((r) => r.locked), total = countOf(all);
  const fits = (p: Preset) => free.filter((r) => levelOf(r) === PRESETS[p][kindOf(r)]).length;
  const best = (Object.keys(PRESETS) as Preset[]).reduce((a, b) => (fits(b) > fits(a) || (fits(b) === fits(a) && b === picked) ? b : a), "cautious");
  const byHand = free.length - fits(best);
  const open = shownApps.find((a) => a.id === openId);

  const apply = (moved: Rule[]) => {
    if (!moved.length) return;
    const by = new Map(moved.map((r) => [r.id, r]));
    setList((l) => l.map((r) => by.get(r.id) ?? r));
    moved.forEach((r) => onChange?.(r));
  };
  const set = (rule: Rule, change: Partial<Rule>) => {
    const next = { ...rule, ...change };
    apply([next]);
    setSaid(`${rule.action}: ${change.limit ? `${t.allow}, ${t.upTo} ${money(change.limit)}` : t[levelOf(next)]}`);
  };
  const preset = (p: Preset) => {
    const moved = free.filter((r) => levelOf(r) !== PRESETS[p][kindOf(r)]).map((r) => ({ ...r, level: PRESETS[p][kindOf(r)] }));
    setPicked(p); apply(moved); onPreset?.(p);
    const by = new Map(moved.map((r) => [r.id, r]));
    setSaid(`${t[p]}: ${words(countOf(all.map((r) => by.get(r.id) ?? r)))}`);
  };
  const group = (of: Rule[], name: string, level: Level) => { apply(of.filter((r) => !r.locked && levelOf(r) !== level).map((r) => ({ ...r, level }))); setSaid(`${name}: ${t[level]}`); };

  const area = useWorkArea({
    newTab: false, defaultOpen: !!loading || !!open,
    tabs: [{ id: "app", title: loading ? t.app : open?.name ?? t.app, icon: open && !loading ? <Logo app={open} size={14} /> : undefined, content: loading ? <SkeletonDetail label="Loading app" /> : open
      ? <AppPanel key={open.id} app={open} rules={all.filter((r) => r.app === open.id)} t={t} first={first} onSet={set} onGroup={group} onReset={(moved) => { apply(moved); setSaid(`${open.name}: ${t.reset}`); }} />
      : <EmptyState bare tall icon={null} title="No app open" text="Pick one to decide action by action." /> }],
  });
  const radios = useRef<HTMLDivElement>(null);
  const rove = useRove(radios);

  return (
    <AppShell active="Permissions" nav={agentNav({ Inbox: 5 })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle={t.app} className={cx("ax-agent-permissions", className)}>
      <Styles id="agent-permissions" css={css} />
      <PageHeader title={t.permissions} />
      <Page width={680}>
        <p className="ax-agent-permissions-intro">{t.intro}</p>
        {loading ? <Loading label="Loading permissions"><Skeleton width="100%" height={92} radius={12} /><div className="ax-agent-permissions-sum"><Skeleton width={180} height={10} line={20} /><Skeleton width="100%" height={6} radius={3} /></div><div className="ax-agent-permissions-block"><SkeletonRows count={2} text={false} /></div><div className="ax-agent-permissions-block"><SkeletonRows count={6} /></div></Loading> : <>
          {!!shownApps.length && <>
            <h2 className="ax-agent-permissions-title">{t.autonomy}</h2>
            <div ref={radios} role="radiogroup" aria-label={t.autonomy} className="ax-agent-permissions-presets" onKeyDown={(e) => { const was = document.activeElement; rove(e); if (document.activeElement !== was) (document.activeElement as HTMLElement).click(); }}>
              {(Object.keys(PRESETS) as Preset[]).map((p) => <button key={p} type="button" role="radio" data-rove aria-checked={p === best} onClick={() => preset(p)}><span className="ax-agent-permissions-radio" /><span><b>{t[p]}</b><small>{t[`${p}Text`]}</small></span></button>)}
            </div>
            <div className="ax-agent-permissions-sum"><p className="ax-num"><b>{total.allow}</b> on its own · asks before <b>{total.ask}</b> · never <b>{total.never}</b>{byHand > 0 && <span className="ax-muted"> · {byHand} changed by hand</span>}</p><Bar n={total} /></div>
            {red.length > 0 && <section className="ax-agent-permissions-block" aria-label={t.redlines}><h2 className="ax-agent-permissions-title">{t.redlines}</h2><p className="ax-agent-permissions-note">{t.locked}</p>
              <ul>{red.map((r, i) => { const app = shownApps.find((a) => a.id === r.app); return <li key={`${r.id}:${i}`} className="ax-agent-permissions-line"><Logo app={app} size={20} /><span className="ax-cut" title={r.action}>{r.action} <span className="ax-muted">{app?.name}</span></span><Choice name={r.action} value={levelOf(r)} locked t={t} onPick={(level) => set(r, { level })} /></li>; })}</ul>
            </section>}
          </>}
          <section className="ax-agent-permissions-block" aria-label={t.apps}><h2 className="ax-agent-permissions-title">{t.apps}</h2>
            {!shownApps.length ? <EmptyState title={t.emptyTitle} text={t.emptyText} icon={<Icon name="link" />} action={<Button size="sm" variant="secondary" onClick={() => (onConnect ? onConnect() : onNavigate?.("Integrations"))}>{t.connect}</Button>} />
              : <ul>{shownApps.map((a, i) => { const n = countOf(all.filter((r) => r.app === a.id)), current = a.id === openId && area.isOpen; return (
                <li key={`${a.id}:${i}`}><button type="button" className="ax-agent-permissions-app" aria-current={current ? "true" : undefined} aria-label={`${a.name}${a.account ? `, ${a.account}` : ""}: ${words(n)}`} onClick={() => { setOpenId(a.id); area.show("app"); onSelect?.(a.id); }}>
                  <Logo app={a} size={28} /><span className="ax-agent-permissions-who"><b className="ax-cut" title={a.name}>{a.name}</b><small className="ax-cut" title={a.account}>{a.account}</small></span><span className="ax-agent-permissions-words ax-num">{words(n)}</span><Bar n={n} className="ax-agent-permissions-small" /><Icon name="right" size={14} />
                </button></li>); })}</ul>}
          </section>
        </>}
      </Page>
      <Live>{said}</Live>
    </AppShell>
  );
}

function AppPanel({ app, rules, t, first, onSet, onGroup, onReset }: { app: AgentPermissionsScreenApp; rules: Rule[]; t: Labels; first: Record<string, Level>; onSet: (rule: Rule, change: Partial<Rule>) => void; onGroup: (rules: Rule[], name: string, level: Level) => void; onReset: (moved: Rule[]) => void }) {
  const back = (r: Rule) => r.defaultLevel ?? first[r.id] ?? levelOf(r);
  const moved = rules.filter((r) => levelOf(r) !== back(r)).map((r) => ({ ...r, level: back(r) }));
  const sum = (key: "done" | "asked" | "blocked") => rules.reduce((n, r) => n + (r.week?.[key] ?? 0), 0);
  const recent = rules.flatMap((r) => (r.recent ?? []).map((x) => ({ ...x, action: r.action }))).sort((a, b) => b.at - a.at).slice(0, 6);
  return (
    <Detail leading={<Logo app={app} size={36} />} title={app.name} text={app.account} actions={moved.length ? <Button size="sm" variant="secondary" icon={<Icon name="refresh" size={14} />} onClick={() => onReset(moved)}>{t.reset}</Button> : undefined}>
      <p className="ax-agent-permissions-week ax-num"><span><b>{sum("done")}</b> done</span><span><b>{sum("asked")}</b> asked</span><span><b>{sum("blocked")}</b> blocked</span><small>{t.week}</small></p>
      {([["read", t.reads], ["write", t.changes], ["risky", t.care]] as const).map(([kind, name]) => {
        const of = rules.filter((r) => kindOf(r) === kind), free = of.filter((r) => !r.locked);
        if (!of.length) return null;
        return (
          <DetailSection key={kind} title={name} action={free.length > 1 ? <Choice name={`${app.name}, ${name}`} value={free.every((r) => levelOf(r) === levelOf(free[0])) ? levelOf(free[0]) : "mixed"} t={t} onPick={(level) => onGroup(of, `${app.name}, ${name}`, level)} /> : undefined}>
            <ul className="ax-agent-permissions-rules">{of.map((r, i) => (
              <li key={`${r.id}:${i}`}><span>{r.icon}<span title={r.action}>{r.action}</span>{(r.detail || r.week) && <small>{[r.detail, r.week && ([r.week.done && `${r.week.done} done`, r.week.asked && `${r.week.asked} asked`, r.week.blocked && `${r.week.blocked} blocked`].filter(Boolean).join(", "))].filter(Boolean).join(" · ")}</small>}
                {r.limit && levelOf(r) === "allow" && <Limit rule={r} t={t} onSave={(value) => onSet(r, { limit: { ...r.limit!, value } })} />}</span>
                <Choice name={r.action} value={levelOf(r)} locked={r.locked} limit={r.limit} t={t} onPick={(level) => onSet(r, { level })} /></li>
            ))}</ul>
          </DetailSection>
        );
      })}
      {!rules.length && <EmptyState bare icon={null} title="Nothing to decide" text="This app has no actions yet." />}
      {recent.length > 0 && <DetailSection title={t.recent}><ul className="ax-agent-permissions-recent">{recent.map((r, i) => <li key={i}><Dot tone={OUTCOME[r.outcome]?.tone} size={6} /><span><span title={r.action}>{r.what}</span><small>{OUTCOME[r.outcome]?.label ?? r.outcome} · {dated(r.at)}</small></span></li>)}</ul></DetailSection>}
    </Detail>
  );
}

const css = /* css */ `
.ax-agent-permissions-intro { margin-bottom: 18px; color: var(--x-muted); } .ax-agent-permissions-title { font-size: 13px; line-height: 20px; font-weight: 600; } .ax-agent-permissions-note { font-size: 12px; color: var(--x-muted); }
.ax-agent-permissions-presets { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: 8px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); overflow: hidden; }
.ax-agent-permissions-presets button { display: flex; gap: 10px; align-items: flex-start; padding: 14px; transition: background-color .14s; } .ax-agent-permissions-presets button + button { border-left: .5px solid var(--x-border); } .ax-agent-permissions-presets button:hover { background: color-mix(in srgb, var(--x-ink) 2.5%, transparent); } .ax-agent-permissions-presets button[aria-checked="true"] { background: color-mix(in srgb, var(--x-ink) 5%, transparent); } .ax-agent-permissions .ax-agent-permissions-presets button:focus-visible { outline-offset: -3px; border-radius: var(--x-rl); }
.ax-agent-permissions-presets b { display: block; font-weight: 500; } .ax-agent-permissions-presets small { display: block; margin-top: 2px; font-size: 12px; line-height: 17px; color: var(--x-muted); }
.ax-agent-permissions-radio { flex: none; width: 14px; height: 14px; margin-top: 3px; border-radius: 50%; border: 1px solid var(--x-border2); transition: border .16s; } [aria-checked="true"] > .ax-agent-permissions-radio { border: 4.5px solid var(--x-ink); }
.ax-agent-permissions-sum { margin-top: 16px; } .ax-agent-permissions-sum b { font-weight: 600; }
.ax-agent-permissions-bar { display: flex; gap: 2px; height: 6px; margin-top: 8px; border-radius: 3px; overflow: hidden; } .ax-agent-permissions-bar i { flex: 0 1 0; min-width: 3px; background: var(--c); transition: flex-grow .4s var(--x-ease); } .ax-agent-permissions-bar i[data-none] { min-width: 0; margin-left: -2px; } .ax-agent-permissions-bar.ax-agent-permissions-small { flex: none; width: 56px; height: 4px; margin: 0; }
.ax-agent-permissions-block { margin-top: 28px; } .ax-agent-permissions-block ul { margin-top: 6px; }
.ax-agent-permissions-line { display: flex; align-items: center; gap: 10px; min-height: 40px; } .ax-agent-permissions-line > .ax-cut { flex: 1; } .ax-agent-permissions-block li + li { border-top: .5px solid var(--x-border); }
.ax-agent-permissions-app { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 0 8px; border-radius: var(--x-r); } .ax-agent-permissions-app:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-permissions-app[aria-current] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-permissions-app > svg { flex: none; color: var(--x-faint); }
.ax-agent-permissions-who { flex: 1; min-width: 0; } .ax-agent-permissions-who b { display: block; font-weight: 500; } .ax-agent-permissions-who small { display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-agent-permissions-words { flex: none; font-size: 12px; color: var(--x-muted); }
.ax-agent-permissions-choice { display: inline-flex; align-items: center; gap: 6px; flex: none; height: 26px; padding: 0 7px; border-radius: var(--x-r); font-size: 12px; white-space: nowrap; } .ax-agent-permissions-choice:hover, .ax-agent-permissions-choice[aria-expanded="true"] { background: var(--x-subtle); } .ax-agent-permissions-choice > svg { color: var(--x-faint); } .ax-agent-permissions-lockednote { padding: 8px 10px 4px; font-size: 12px; line-height: 17px; color: var(--x-muted); }
.ax-agent-permissions-week { display: flex; align-items: baseline; gap: 16px; margin-top: 16px; color: var(--x-muted); } .ax-agent-permissions-week b { color: var(--x-ink); font-weight: 600; } .ax-agent-permissions-week small { margin-left: auto; font-size: 12px; }
.ax-agent-permissions .ax-shell-sectionhead .ax-agent-permissions-choice, .ax-agent-permissions-rules .ax-agent-permissions-choice { margin-right: -7px; }
.ax-agent-permissions-rules li { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 6px 0; } .ax-agent-permissions-rules li > span:first-child { min-width: 0; overflow-wrap: anywhere; padding-top: 3px; } .ax-agent-permissions-rules small { display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); }
.ax-agent-permissions-limit { display: flex; align-items: center; gap: 6px; margin-top: 5px; font-size: 12px; color: var(--x-muted); } .ax-agent-permissions-limit > span:last-child { display: inline-flex; align-items: center; height: 24px; padding: 0 8px; border-radius: var(--x-rs); color: var(--x-ink); box-shadow: inset 0 0 0 .5px var(--x-border2); } .ax-agent-permissions-limit > span:focus-within { box-shadow: inset 0 0 0 1px var(--x-muted); } .ax-agent-permissions-limit input { max-width: 120px; font-variant-numeric: tabular-nums; }
.ax-agent-permissions-recent li { display: flex; gap: 9px; padding: 4px 0; } .ax-agent-permissions-recent .ax-dot { margin-top: 7px; } .ax-agent-permissions-recent li > span:last-child { min-width: 0; overflow-wrap: anywhere; } .ax-agent-permissions-recent small { display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); }
@container ax-shell-main (max-width: 620px) { .ax-agent-permissions-words { display: none; } }
@container ax-shell-main (max-width: 520px) { .ax-agent-permissions-presets { grid-template-columns: 1fr; } .ax-agent-permissions-presets button + button { border-left: 0; border-top: .5px solid var(--x-border); } }
@media (pointer: coarse) { .ax-agent-permissions-choice { height: 36px; } .ax-agent-permissions-limit > span:last-child { height: 36px; } }
`;
