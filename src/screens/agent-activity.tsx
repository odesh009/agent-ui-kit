"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../components/button";
import { Dot, useNow } from "../lib/agent";
import { cx, Icon, Live, Mark, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, List, ListRow, Loading, Page, PageHeader, PageTabs, PageToolbar, SearchField, SkeletonDetail, SkeletonRows, useHotkeys, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Activity – every step the agent took as a sentence, who let it, and Undo while it can still be taken back.
 */

export type AgentActivityScreenApp = { id: string; name: string; account?: string; /** An SVG, on a white tile or on `tile` */ logo?: ReactNode; /** A brand color behind the logo */ tile?: string; /** Your own 16px icon when there is no logo */ icon?: ReactNode };
export type AgentActivityScreenItem = {
  id: string;
  /** Epoch ms */
  at: number;
  /** Id of the app it happened in */
  app: string;
  /** The step as a sentence */
  text: string;
  task?: string;
  /** Who let it */
  by: "auto" | "approved";
  /** The Permissions rule it acted under */
  rule?: string;
  approvedAt?: number;
  details?: { label: string; value: string }[];
  /** What was sent or written */
  preview?: string;
  /** Can be taken back until then; `how` says what that does */
  undo?: { until: number; how: string };
  /** Why it can't be taken back */
  final?: string;
  undone?: boolean;
  cost?: string;
};
const LABELS = {
  activity: "Activity", all: "All", auto: "On its own", approved: "You approved", undone: "Undone", undo: "Undo", final: "Final", search: "Search activity", today: "Today", yesterday: "Yesterday", step: "Step", happened: "What happened", preview: "Exactly this", showAll: "Show all", showLess: "Show less",
  why: "Why it could", undoTitle: "Take it back", until: "Until", task: "Task", permissions: "Permissions", setPermissions: "Set permissions", tookBack: "Undone:", late: "The time to take this back is over.",
  emptyTitle: "Nothing yet", emptyText: "Every step your agent takes in your apps shows up here, with a way back.",
};
export type AgentActivityScreenProps = {
  /** The apps it works in */
  apps?: AgentActivityScreenApp[];
  /** Everything it did; newest is shown first. Pass a stable array (state) */
  items?: AgentActivityScreenItem[];
  /** The step open on the right when the screen starts */
  defaultSelected?: string | null;
  /** Undo – the row shows Undone right away; pass undone: false again if it fails */
  onUndo?: (item: AgentActivityScreenItem) => void;
  /** The arrow next to the task – without it the screen calls onNavigate("Tasks") */
  onOpenTask?: (task: string) => void;
  /** A step was opened */
  onSelect?: (id: string) => void;
  /** Called with the label of a sidebar item, and with "Permissions" from Why it could */
  onNavigate?: (label: string) => void;
  /** Words, e.g. for a translation */
  labels?: Partial<typeof LABELS>;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray rows and a gray panel */
  loading?: boolean;
  /** No activity at all */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const APPS: AgentActivityScreenApp[] = [["gmail", "Gmail", "alex@fieldwork.example"], ["slack", "Slack", "Fieldwork"], ["github", "GitHub", "fieldwork/web"], ["stripe", "Stripe", "Live account"], ["notion", "Notion", "Team space"], ["calendar", "Calendar", "Alex Morgan"], ["linear", "Linear", "Web team"]].map(([id, name, account]) => ({ id, name, account }));
/** The sample stands still at this moment */
const NOW = new Date(2026, 5, 9, 14, 32).getTime();
const ago = (minutes: number) => NOW - minutes * 60_000;
const SAMPLE: AgentActivityScreenItem[] = [
  { id: "a1", at: ago(6), app: "gmail", text: "Sent the weekly update to Priya Shah", task: "Weekly update", by: "approved", approvedAt: ago(8), rule: "Send email", details: [{ label: "To", value: "Priya Shah" }, { label: "Subject", value: "Week 23: two launches, one slip" }], preview: "Hi Priya,\n\nTwo things went out this week: the new checkout and the export page.\n\nThe import tool slips to Thursday. We found a case where duplicate rows were kept, and the fix needs one more review.\n\nNumbers are in the sheet as always.\n\nNext week we start on the billing page. I will send a first plan on Monday.\n\nBest,\nAlex", undo: { until: ago(-24), how: "Recalls the message. Priya sees that it was taken back." }, cost: "$0.04" },
  { id: "a2", at: ago(21), app: "calendar", text: "Moved the design review to Thursday, 10:00", task: "Weekly update", by: "auto", rule: "Move events with your team", details: [{ label: "Before", value: "Wed, 16:00" }, { label: "After", value: "Thu, 10:00" }, { label: "Guests", value: "Priya Shah, Jonas Weber" }], undo: { until: ago(-900), how: "Moves the review back to Wednesday and tells the guests." }, cost: "$0.01" },
  { id: "a3", at: ago(52), app: "github", text: "Merged the fix for the flaky checkout test", task: "Fix flaky checkout test", by: "approved", approvedAt: ago(55), rule: "Merge pull requests", details: [{ label: "Pull request", value: "#1284" }, { label: "Changes", value: "3 files, +41 −12" }], undo: { until: ago(-600), how: "Opens a pull request that reverts the merge." }, cost: "$0.31" },
  { id: "a4", at: ago(118), app: "stripe", text: "Refunded $48.00 to Nora Lind", task: "Support queue", by: "auto", rule: "Refund up to $50", details: [{ label: "Amount", value: "$48.00" }, { label: "Reason", value: "Charged twice" }], final: "The money has left the account. A refund can't be reversed.", cost: "$0.02" },
  { id: "a5", at: ago(175), app: "slack", text: "Posted the release note in #product", task: "Release 4.2", by: "auto", rule: "Post in team channels", preview: "4.2 is out: faster exports, a calmer editor, and 14 fixes.", undone: true, undo: { until: ago(-300), how: "Deletes the message." } },
  { id: "a6", at: ago(1290), app: "notion", text: "Added six action items to the planning page", task: "Planning notes", by: "auto", rule: "Edit pages you share with it", details: [{ label: "Page", value: "Q3 planning" }], undo: { until: ago(-1400), how: "Removes the six items and leaves the rest of the page alone." }, cost: "$0.03" },
  { id: "a7", at: ago(1345), app: "linear", text: "Closed four issues that the last release fixed", task: "Release 4.2", by: "auto", rule: "Update issues", details: [{ label: "Issues", value: "WEB-311, WEB-318, WEB-320, WEB-327" }], undo: { until: ago(200), how: "Opens the issues again." } },
  { id: "a8", at: ago(1420), app: "gmail", text: "Archived 32 newsletters", task: "Inbox cleanup", by: "auto", rule: "Archive newsletters", undo: { until: ago(-4000), how: "Puts them back in the inbox." }, cost: "$0.02" },
  { id: "a9", at: ago(2850), app: "github", text: "Opened a pull request for the new export page, with tests for empty files, very long names and right-to-left text", task: "Export page", by: "approved", approvedAt: ago(2856), rule: "Open pull requests", details: [{ label: "Pull request", value: "#1279" }], final: "It was merged since. Revert it on GitHub if you need to.", cost: "$1.12" },
];
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => { const d = new Date(ms); return Number.isNaN(d.getTime()) ? "–" : `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dayKey = (ms: number) => new Date(ms).toDateString();
type Filter = "all" | "auto" | "approved" | "undone";

const Lock = ({ size = 13 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3" /></svg>;
const Back = ({ size = 14 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h10a5.500 5.500 0 010 11H9" /></svg>;
function Logo({ app, size = 22 }: { app?: AgentActivityScreenApp; size?: number }) {
  if (!app) return <span className="ax-agent-activity-logo" aria-hidden="true" style={{ width: size, height: size }}><Icon name="globe" size={size * 0.6} /></span>;
  if (!app.logo && !app.icon) return <Mark name={app.name} size={size} />;
  return <span className="ax-agent-activity-logo" aria-hidden="true" data-tile={app.logo ? true : undefined} style={{ width: size, height: size, "--tile": app.tile ?? "#fff" } as CSSProperties}>{app.logo ?? app.icon}</span>;
}

export function AgentActivityScreen({ apps = APPS, items, defaultSelected = "a1", onUndo, onOpenTask, onSelect, onNavigate, labels, workspace, user, loading, empty, className }: AgentActivityScreenProps) {
  const t = { ...LABELS, ...labels };
  const source = items ?? SAMPLE;
  const [seen, setSeen] = useState(source);
  const [list, setList] = useState(source);
  if (seen !== source) { setSeen(source); setList(source); }
  const real = useNow(!!items, 30_000), now = items ? real : NOW;
  const [openId, setOpenId] = useState(defaultSelected);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const page = useRef<HTMLDivElement>(null);

  const all = empty ? [] : [...list].sort((a, b) => (b.at || 0) - (a.at || 0));
  const appOf = (id: string) => apps.find((a) => a.id === id);
  const inFilter = (i: AgentActivityScreenItem, f: Filter) => f === "all" || (f === "undone" ? !!i.undone : i.by === f);
  const words = query.trim().toLowerCase();
  const shown = all.filter((i) => inFilter(i, filter) && (!words || [i.text, i.task, i.rule, appOf(i.app)?.name].some((x) => x?.toLowerCase().includes(words))));
  const open = all.find((i) => i.id === openId);
  const canUndo = (i: AgentActivityScreenItem) => !i.undone && !i.final && !!i.undo && i.undo.until > now;
  const day = (ms: number) => (dayKey(ms) === dayKey(now) ? t.today : dayKey(ms) === dayKey(now - 86_400_000) ? t.yesterday : Number.isNaN(new Date(ms).getTime()) ? "–" : new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", ...(new Date(ms).getFullYear() !== new Date(now).getFullYear() && { year: "numeric" }) }).format(ms));

  const undo = (item?: AgentActivityScreenItem) => {
    if (!item || !canUndo(item)) return;
    setList((l) => l.map((i) => (i.id === item.id ? { ...i, undone: true } : i)));
    setFresh(item.id); setSaid(`${t.tookBack} ${item.text}`);
    // The button goes away under the focus: hand it to the row
    const row = (document.activeElement as HTMLElement | null)?.closest(".ax-shell-row")?.querySelector<HTMLElement>("[data-rove]");
    row?.focus();
    onUndo?.(item);
  };
  const scope = useHotkeys<HTMLSpanElement>({ u: () => {
    const rows = [...(page.current?.querySelectorAll("[data-rove]") ?? [])], at = rows.indexOf(document.activeElement as HTMLElement);
    undo(at >= 0 ? shown[at] : open);
  } });
  const area = useWorkArea({
    newTab: false, defaultOpen: !!loading || !!open,
    tabs: [{ id: "step", title: t.step, icon: open && !loading ? <Logo app={appOf(open.app)} size={14} /> : undefined, content: loading ? <SkeletonDetail label="Loading step" /> : open
      ? <StepPanel key={open.id} item={open} app={appOf(open.app)} when={`${day(open.at)}, ${clock(open.at)}`} t={t} canUndo={canUndo(open)} onUndo={() => undo(open)} onTask={(task) => (onOpenTask ? onOpenTask(task) : onNavigate?.("Tasks"))} onPermissions={() => onNavigate?.("Permissions")} />
      : <EmptyState bare tall icon={null} title="No step open" text="Pick one to see exactly what happened." /> }],
  });
  const show = (item: AgentActivityScreenItem) => { setOpenId(item.id); area.show("step"); onSelect?.(item.id); };
  const count = (f: Filter) => all.filter((i) => inFilter(i, f)).length;

  return (
    <AppShell active="Activity" nav={agentNav({ Inbox: 5 })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle={t.step} className={cx("ax-agent-activity", className)}>
      <Styles id="agent-activity" css={css} />
      <PageHeader title={t.activity} count={loading ? undefined : all.length} />
      <PageToolbar end={<SearchField value={query} onChange={setQuery} placeholder={t.search} />}>
        <PageTabs<Filter> label="Show" value={filter} onChange={setFilter} tabs={[{ id: "all", label: t.all }, { id: "auto", label: t.auto }, { id: "approved", label: t.approved }, { id: "undone", label: t.undone, count: loading ? undefined : count("undone") }]} />
      </PageToolbar>
      <span ref={scope} hidden />
      <Page ref={page} width={760}>
        {loading ? <Loading label="Loading activity">{[4, 3].map((n) => <div key={n}><div className="ax-agent-activity-day"><span className="ax-agent-activity-skday" /></div><SkeletonRows count={n} /></div>)}</Loading>
          : !all.length ? <EmptyState title={t.emptyTitle} text={t.emptyText} icon={<Icon name="list" />} action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.("Permissions")}>{t.setPermissions}</Button>} />
          : !shown.length ? <EmptyState bare icon={null} title="Nothing found" text={words ? "Try another word." : "Nothing here in this view."} />
          : (
            <List label={t.activity}>{shown.flatMap((item, i) => {
              const app = appOf(item.app), who = item.by === "approved" ? t.approved : t.auto, undoable = canUndo(item), first = !i || dayKey(shown[i - 1].at) !== dayKey(item.at);
              return [
                first && <li key={`day${i}`} className="ax-agent-activity-day"><h2>{day(item.at)}</h2></li>,
                <ListRow key={`${item.id}:${i}`} className={cx("ax-agent-activity-row", item.undone && "ax-agent-activity-gone", item.id === fresh && "ax-agent-activity-fresh")} selected={item.id === openId && area.isOpen} onOpen={() => show(item)}
                  label={[clock(item.at), item.text, app?.name, item.task, who, item.undone && t.undone].filter(Boolean).join(", ")}
                  leading={<><time className="ax-agent-activity-time ax-num">{clock(item.at)}</time><Logo app={app} /></>}
                  title={<span className="ax-agent-activity-text" title={item.text} dir="auto">{item.text}</span>}
                  text={<><span className="ax-agent-activity-who"><Dot tone={item.by === "approved" ? "blue" : "green"} size={6} />{who}</span>{item.task && <> · {item.task}</>}</>}
                  actions={<span className="ax-agent-activity-end">{item.undone ? <span className="ax-agent-activity-undone">{t.undone}</span>
                    : undoable ? <Button size="sm" variant="ghost" icon={<Back />} aria-label={`${t.undo}: ${item.text}`} onClick={() => undo(item)}><span className="ax-agent-activity-word">{t.undo}</span></Button>
                    : <span className="ax-agent-activity-final" title={item.final ?? t.late}><Lock /><span className="ax-agent-activity-word">{t.final}</span></span>}</span>} />,
              ];
            })}</List>
          )}
      </Page>
      <Live>{loading ? "" : said}</Live>
    </AppShell>
  );
}

function StepPanel({ item, app, when, t, canUndo, onUndo, onTask, onPermissions }: { item: AgentActivityScreenItem; app?: AgentActivityScreenApp; when: string; t: typeof LABELS; canUndo: boolean; onUndo: () => void; onTask: (task: string) => void; onPermissions: () => void }) {
  const [full, setFull] = useState(false);
  const long = !!item.preview && (item.preview.split("\n").length > 6 || item.preview.length > 320);
  return (
    <Detail leading={<Logo app={app} size={34} />} title={<span dir="auto">{item.text}</span>} text={[app?.name ?? "Unknown app", when].join(" · ")}>
      <DetailSection title={t.happened}><Facts items={[...(item.details ?? []), { label: "Account", value: app?.account }, { label: "Cost", value: item.cost }]} />
        {item.task && <button type="button" className="ax-agent-activity-task" onClick={() => onTask(item.task!)}><span className="ax-muted">{t.task}</span><span className="ax-cut">{item.task}</span><Icon name="right" size={13} /></button>}
      </DetailSection>
      {item.preview && <DetailSection title={t.preview}><p className="ax-agent-activity-preview" data-cut={(long && !full) || undefined} dir="auto">{item.preview}</p>{long && <button type="button" className="ax-agent-activity-link" aria-expanded={full} onClick={() => setFull(!full)}>{full ? t.showLess : t.showAll}</button>}</DetailSection>}
      <DetailSection title={t.why} action={<button type="button" className="ax-agent-activity-link" onClick={onPermissions}>{t.permissions}<Icon name="right" size={12} /></button>}>
        <p className="ax-agent-activity-why"><Dot tone={item.by === "approved" ? "blue" : "green"} /><span>{item.by === "approved" ? <>{t.approved}{item.approvedAt && <span className="ax-num"> at {clock(item.approvedAt)}</span>}</> : t.auto}{item.rule && <small>Rule: {item.rule}</small>}</span></p>
      </DetailSection>
      <DetailSection title={t.undoTitle}>
        {item.undone ? <p className="ax-agent-activity-why"><Icon name="check" size={14} /><span>{t.undone}{item.undo && <small>{item.undo.how}</small>}</span></p>
          : canUndo ? <><p className="ax-muted">{item.undo!.how}</p><div className="ax-agent-activity-back"><Button size="sm" variant="secondary" icon={<Back />} aria-keyshortcuts="U" onClick={onUndo}>{t.undo}</Button><span className="ax-muted ax-num">{t.until} {when.split(",")[0] && clock(item.undo!.until)}</span></div></>
          : <p className="ax-agent-activity-why"><Lock size={14} /><span>{t.final}<small>{item.final ?? t.late}</small></span></p>}
      </DetailSection>
    </Detail>
  );
}

const css = /* css */ `
.ax-agent-activity-day { display: flex; align-items: center; height: 34px; margin-top: 10px; padding: 0 10px; } .ax-agent-activity-day:first-child { margin-top: 0; } .ax-agent-activity-day h2 { font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-agent-activity-skday { width: 62px; height: 8px; border-radius: 4px; background: var(--x-subtle); }
.ax-agent-activity-day + .ax-shell-row::before { display: none; }
.ax-agent-activity-time { flex: none; width: 38px; font-size: 12px; color: var(--x-muted); }
.ax-agent-activity-logo { display: inline-grid; place-items: center; flex: none; border-radius: 28%; color: var(--x-muted); background: var(--x-subtle); } .ax-agent-activity-logo[data-tile] { background: var(--tile); box-shadow: 0 0 0 .5px var(--x-border); } .ax-agent-activity-logo[data-tile] > svg { width: 64%; height: 64%; }
.ax-agent-activity-text { background: linear-gradient(currentColor, currentColor) 0 55% / 0 1px no-repeat; transition: color .3s; }
.ax-agent-activity-gone .ax-agent-activity-text { color: var(--x-muted); font-weight: 400; background-size: 100% 1px; } .ax-agent-activity-fresh .ax-agent-activity-text { animation: ax-agent-activity-strike .36s var(--x-ease) both; }
.ax-agent-activity-who { display: inline-flex; align-items: center; gap: 5px; }
.ax-agent-activity-end { display: flex; justify-content: flex-end; width: 76px; font-size: 12px; } .ax-agent-activity-undone { padding: 0 8px; color: var(--x-muted); } .ax-agent-activity-fresh .ax-agent-activity-undone { animation: ax-agent-activity-pop .28s .22s var(--x-ease) both; }
.ax-agent-activity-final { display: inline-flex; align-items: center; gap: 5px; padding: 0 8px; color: var(--x-faint); }
.ax-agent-activity-task { display: flex; align-items: center; gap: 12px; width: 100%; padding: 4px 0; border-radius: 4px; } .ax-agent-activity-task > :first-child { flex: none; width: 96px; } .ax-agent-activity-task svg { flex: none; margin-left: auto; color: var(--x-muted); } .ax-agent-activity-task:hover .ax-cut { text-decoration: underline; text-underline-offset: 3px; }
.ax-agent-activity-preview { padding: 10px 12px; border-radius: var(--x-r); background: var(--x-subtle); white-space: pre-wrap; overflow-wrap: anywhere; } .ax-agent-activity-preview[data-cut] { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 6; overflow: hidden; padding-bottom: 0; border-bottom: 10px solid var(--x-subtle); }
.ax-agent-activity-link { display: inline-flex; align-items: center; gap: 2px; font-size: 12px; color: var(--x-muted); } .ax-agent-activity-link:hover { color: var(--x-ink); } .ax-agent-activity-preview + .ax-agent-activity-link { margin-top: 6px; }
.ax-agent-activity-why { display: flex; gap: 9px; align-items: flex-start; } .ax-agent-activity-why > .ax-dot { margin-top: 7px; } .ax-agent-activity-why > svg { flex: none; margin-top: 3px; color: var(--x-muted); } .ax-agent-activity-why small { display: block; font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-agent-activity-back { display: flex; align-items: center; gap: 10px; margin-top: 10px; font-size: 12px; }
@keyframes ax-agent-activity-strike { from { background-size: 0 1px; color: var(--x-ink); } } @keyframes ax-agent-activity-pop { from { opacity: 0; transform: scale(.8); } }
@container ax-shell-main (max-width: 480px) {
  .ax-agent-activity-time, .ax-agent-activity-word { display: none; } .ax-agent-activity-end { width: 40px; } .ax-agent-activity-end .ax-agent-activity-undone { padding: 0; } .ax-agent-activity-fresh .ax-agent-activity-end, .ax-agent-activity-gone .ax-agent-activity-end { width: 52px; }
  .ax-agent-activity-row .ax-shell-rowtext b { white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
  .ax-agent-activity .ax-shell-search:not(:focus-within):not(:has(input:not(:placeholder-shown))) { width: 30px; flex: none; } .ax-agent-activity .ax-shell-search:not(:focus-within) input:placeholder-shown { opacity: 0; }
}
`;
