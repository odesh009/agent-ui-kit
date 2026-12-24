"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../components/button";
import { DropdownMenu } from "../components/dropdown-menu";
import { clamp, Tag, type Tone } from "../lib/agent";
import { cx, Icon, Live, Mark, Styles } from "../lib/core";
import { AppShell, appNav, Detail, DetailSection, EmptyState, Facts, Loading, Page, PageHeader, PageToolbar, Skeleton, useRove, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Accounts – the companies a research agent tracks as an airy table: what it found, how the team grew, how well it fits.
 * A row opens the account in a tab of its own in the work area.
 */

export type AccountsDatabaseAccount = {
  id: string;
  name?: string;
  country?: string;
  /** Its logo; the first letter stands in */
  logo?: ReactNode;
  /** What the agent found: hiring, funding, launch, market, growth or leadership. Anything else gets a gray tag */
  signal?: "hiring" | "funding" | "launch" | "market" | "growth" | "leadership" | (string & {});
  /** Size of the team */
  people?: number;
  /** How the team grew, in percent */
  growth?: number;
  /** Hours since the signal was found */
  hours?: number;
  /** 0 to 100 */
  fit?: number;
  domain?: string;
  industry?: string;
  founded?: number;
  stage?: string;
};
export type AccountsDatabaseScreenProps = {
  /** The rows. Pass a stable array (state) */
  accounts?: AccountsDatabaseAccount[];
  /** Open account in the work area */
  onOpen?: (account: AccountsDatabaseAccount) => void;
  /** Gray rows */
  loading?: boolean;
  /** No accounts yet */
  empty?: boolean;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const sample = (rows: [string, string, string, number, number, number, number, string, number, string][]): AccountsDatabaseAccount[] =>
  rows.map(([name, country, signal, people, growth, hours, fit, industry, founded, stage]) => ({ id: name.toLowerCase(), name, country, signal, people, growth, hours, fit, industry, founded, stage, domain: `${name.toLowerCase()}.example` }));
const SAMPLE = sample([
  ["Halden", "Norway", "hiring", 420, 18, 2, 92, "Logistics", 2014, "Series C"], ["Brightwell", "United Kingdom", "funding", 96, 41, 3, 88, "Health", 2019, "Series A"], ["Corvia", "Portugal", "launch", 210, 12, 5, 81, "Payments", 2016, "Series B"],
  ["Nordlicht", "Germany", "market", 1340, 6, 9, 76, "Energy", 2008, "Private"], ["Tamarind", "India", "growth", 580, 34, 11, 90, "Retail", 2015, "Series C"], ["Ostrava", "Czechia", "leadership", 260, -4, 20, 58, "Manufacturing", 2003, "Private"],
  ["Palmera", "Spain", "hiring", 74, 27, 26, 71, "Travel", 2020, "Seed"], ["Quillon", "France", "funding", 145, 52, 30, 85, "Legal", 2018, "Series B"], ["Redfern", "Australia", "launch", 330, 9, 44, 63, "Education", 2012, "Series C"],
  ["Sable", "Canada", "growth", 48, 60, 50, 79, "Security", 2021, "Seed"], ["Tidewater", "United States", "market", 2100, 2, 70, 44, "Shipping", 1998, "Public"], ["Umbra", "Italy", "leadership", 190, 0, 74, 52, "Design", 2011, "Private"],
  ["Verano", "Mexico", "hiring", 640, 22, 90, 83, "Food", 2013, "Series D"], ["Wexford", "Ireland", "funding", 58, 38, 98, 74, "Biotech", 2020, "Series A"], ["Yarrow", "Sweden", "growth", 112, 29, 120, 87, "Climate", 2017, "Series A"],
  ["Zephyr", "Netherlands", "launch", 87, 15, 140, 66, "Mobility", 2018, "Series A"], ["Arbor", "Denmark", "market", 460, 7, 150, 49, "Forestry", 2005, "Private"], ["Bexley", "United States", "hiring", 890, 13, 170, 72, "Insurance", 2009, "Series E"], ["Calder", "Scotland", "leadership", 320, -9, 200, 38, "Spirits", 1987, "Private"],
]);
const SIGNALS: Record<string, { label: string; tone: Tone; why: string }> = {
  hiring: { label: "Hiring", tone: "blue", why: "Opened more roles than usual this month." }, funding: { label: "Funding", tone: "green", why: "Closed a new round and has budget to spend." }, launch: { label: "Launch", tone: "purple", why: "Put a new product on the market." },
  market: { label: "New market", tone: "teal", why: "Started selling in another country." }, growth: { label: "Growth", tone: "orange", why: "The team grows faster than its peers." }, leadership: { label: "Leadership", tone: "pink", why: "Has a new person at the top." },
};
const SIZE = 8;
type Key = "name" | "signal" | "people" | "hours" | "fit";
const COLUMNS: { key: Key; label: string; end?: boolean }[] = [{ key: "name", label: "Company" }, { key: "signal", label: "Signal" }, { key: "people", label: "Team", end: true }, { key: "hours", label: "Found", end: true }, { key: "fit", label: "Fit", end: true }];
const has = (n?: number): n is number => typeof n === "number" && Number.isFinite(n);
const nameOf = (a: AccountsDatabaseAccount) => a.name?.trim() || "Unnamed company";
const signalOf = (a: AccountsDatabaseAccount) => (a.signal ? SIGNALS[a.signal] ?? { label: a.signal, tone: "gray" as Tone, why: "" } : null);
const found = (h?: number) => (!has(h) ? "–" : h < 1 ? "Just now" : h < 24 ? `${Math.round(h)} h ago` : `${Math.floor(h / 24)} d ago`);
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;
const Logo = ({ account, size = 28 }: { account: AccountsDatabaseAccount; size?: number }) => <Mark name={nameOf(account)} size={size}>{account.logo}</Mark>;

function Fit({ value, size = 22 }: { value?: number; size?: number }) {
  if (!has(value)) return <span className="ax-muted" aria-label="Fit unknown">–</span>;
  const n = Math.round(clamp(value, 0, 100));
  return (
    <span className="ax-accounts-database-fit ax-num" role="img" aria-label={`Fit ${n} of 100`}>
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ "--c": `var(--x-${n >= 75 ? "green" : n >= 50 ? "amber" : "faint"})` } as CSSProperties}>
        <circle cx="12" cy="12" r="9.500" /><circle cx="12" cy="12" r="9.500" pathLength={100} strokeDasharray={`${n} 100`} transform="rotate(-90 12 12)" />
      </svg>{n}
    </span>
  );
}

export function AccountsDatabaseScreen({ accounts = SAMPLE, onOpen, loading, empty, workspace, user, onNavigate, className }: AccountsDatabaseScreenProps) {
  const all = (empty ? [] : accounts).map((account, i) => ({ account, tab: `account-${i}-${account.id}` }));
  const [company, setCompany] = useState<string | null>(null);
  const [signals, setSignals] = useState<string[]>([]);
  const [sort, setSort] = useState<{ key: Key; down: boolean }>({ key: "hours", down: false });
  const [page, setPage] = useState(0);

  const area = useWorkArea({
    newTab: false, defaultOpen: false, defaultTabs: ["none"],
    tabs: [
      { id: "none", title: "Account", content: <EmptyState bare tall icon={null} title="No account open" text="Pick a row to see what the agent knows about it." action={<Button size="sm" variant="secondary" onClick={() => area.setOpen(false)}>Hide panel</Button>} /> },
      ...all.map(({ account, tab }) => ({ id: tab, title: nameOf(account), icon: <Logo account={account} size={14} />, content: <AccountPanel account={account} onOpen={onOpen && (() => onOpen(account))} /> })),
    ],
  });
  const open = (tab: string) => { area.show(tab); area.close("none"); };

  const known = [...new Set(all.map((r) => r.account.signal).filter((s): s is string => !!s))];
  const rows = all.filter((r) => (!company || r.tab === company) && (!signals.length || signals.includes(r.account.signal ?? "")));
  // Missing values stay at the end, whichever way it is sorted
  const value = (a: AccountsDatabaseAccount) => (sort.key === "name" ? nameOf(a) : sort.key === "signal" ? signalOf(a)?.label : has(a[sort.key]) ? a[sort.key] : undefined);
  rows.sort((x, y) => {
    const a = value(x.account), b = value(y.account);
    if (a === undefined || b === undefined) return +(a === undefined) - +(b === undefined);
    return (typeof a === "string" ? a.localeCompare(String(b)) : a - (b as number)) * (sort.down ? -1 : 1);
  });
  const pages = Math.max(1, Math.ceil(rows.length / SIZE)), at = Math.min(page, pages - 1);
  const shown = rows.slice(at * SIZE, at * SIZE + SIZE);
  const range = rows.length ? `${at * SIZE + 1}–${at * SIZE + shown.length} of ${rows.length}` : "0 of 0";
  const body = useRef<HTMLTableSectionElement>(null);
  const rove = useRove(body, "y");

  const picked = all.find((r) => r.tab === company);
  const filterName = signals.length ? `Filter: ${SIGNALS[signals[0]]?.label ?? signals[0]}${signals.length > 1 ? ` +${signals.length - 1}` : ""}` : "Filter";
  const reset = () => { setCompany(null); setSignals([]); setPage(0); };

  return (
    <AppShell active="CRM" nav={appNav} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Account" className={cx("ax-accounts-database", className)}>
      <Styles id="accounts-database" css={css} />
      <PageHeader title="Accounts" count={loading ? undefined : all.length} />
      <PageToolbar label="Company and filter" end={
        <DropdownMenu align="end" title="Signal" items={[...known.map((s) => ({ label: SIGNALS[s]?.label ?? s, checked: signals.includes(s), type: "checkbox" as const, keepOpen: true, onSelect: () => { setSignals((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s])); setPage(0); } })), ...(signals.length ? [{ label: "Clear", divider: true, onSelect: () => setSignals([]) }] : [])]}
          trigger={({ triggerProps }) => <Button {...triggerProps} size="sm" variant="ghost" disabled={loading || !all.length} icon={<Icon name="settings" size={14} />}>{filterName}</Button>} />}>
        <DropdownMenu aria-label="Company" width={220} menuClassName="ax-accounts-database-menu" items={[{ label: "All companies", checked: !company, onSelect: () => { setCompany(null); setPage(0); } }, ...all.map(({ account, tab }, i) => ({ label: nameOf(account), logo: <Logo account={account} size={16} />, checked: tab === company, divider: i === 0, onSelect: () => { setCompany(tab); setPage(0); } }))]}
          trigger={({ triggerProps }) => <Button {...triggerProps} size="sm" variant="secondary" disabled={loading || !all.length} icon={picked && <Logo account={picked.account} size={16} />} iconRight={<Icon name="chevron" size={12} />}>{picked ? nameOf(picked.account) : "All companies"}</Button>} />
      </PageToolbar>
      <Page pad={false}>
        {!loading && !all.length ? <EmptyState tall title="No accounts yet" text="Companies show up here as soon as your agent finds one worth a look." icon={<Icon name="search" />} />
          : !loading && !rows.length ? <EmptyState bare icon={null} title="No matches" text="No company has this signal." action={<Button size="sm" variant="secondary" onClick={reset}>Clear filter</Button>} />
          : (
            <Wrap loading={loading}>
              <table className="ax-accounts-database-table">
                <thead><tr>{COLUMNS.map((c) => {
                  const on = sort.key === c.key;
                  return <th key={c.key} scope="col" data-col={c.key} aria-sort={on ? (sort.down ? "descending" : "ascending") : undefined}><button type="button" disabled={loading} onClick={() => { setSort({ key: c.key, down: on ? !sort.down : c.key === "fit" || c.key === "people" }); setPage(0); }}>{c.label}<Icon name="up" size={12} data-on={on || undefined} style={{ transform: on && sort.down ? "rotate(180deg)" : undefined }} /></button></th>;
                })}</tr></thead>
                <tbody ref={body} onKeyDown={rove}>
                  {loading ? Array.from({ length: SIZE }, (_, i) => <tr key={i}><td data-col="name"><span className="ax-accounts-database-name"><Skeleton width={28} height={28} radius={8} /><span><Skeleton width={90 + ((i * 37) % 50)} height={10} line={20} /><Skeleton width={56} height={8} line={18} /></span></span></td>{COLUMNS.slice(1).map((c) => <td key={c.key} data-col={c.key}><Skeleton width={c.key === "signal" ? 58 : 36} height={10} /></td>)}</tr>)
                    : shown.map(({ account: a, tab }) => {
                      const signal = signalOf(a), current = area.isOpen && area.active === tab;
                      return (
                        <tr key={tab} data-current={current || undefined}>
                          <td data-col="name"><button type="button" data-rove className="ax-accounts-database-name" aria-current={current ? "true" : undefined} onClick={() => open(tab)}><Logo account={a} /><span><b className="ax-cut" dir="auto" title={nameOf(a)}>{nameOf(a)}</b><small className="ax-cut" dir="auto">{a.country ?? "–"}</small></span></button></td>
                          <td data-col="signal">{signal ? <Tag tone={signal.tone}>{signal.label}</Tag> : "–"}</td>
                          <td data-col="people" className="ax-num">{has(a.people) ? a.people.toLocaleString("en-US") : "–"}{has(a.growth) && <small data-up={a.growth > 0 || undefined}>{signed(a.growth)}</small>}</td>
                          <td data-col="hours" className="ax-num ax-muted">{found(a.hours)}</td>
                          <td data-col="fit"><Fit value={a.fit} /></td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </Wrap>
          )}
      </Page>
      {!loading && rows.length > 0 && (
        <nav className="ax-accounts-database-pages" aria-label="Pages"><span className="ax-muted ax-num">{range}</span>
          <Button size="sm" variant="ghost" aria-label="Previous page" disabled={at === 0} icon={<Icon name="left" size={14} />} onClick={() => setPage(at - 1)} />
          <Button size="sm" variant="ghost" aria-label="Next page" disabled={at >= pages - 1} icon={<Icon name="right" size={14} />} onClick={() => setPage(at + 1)} />
        </nav>
      )}
      <Live>{loading ? "" : `Accounts ${range}`}</Live>
    </AppShell>
  );
}
const Wrap = ({ loading, children }: { loading?: boolean; children: ReactNode }) => (loading ? <Loading label="Loading accounts">{children}</Loading> : children);

function AccountPanel({ account: a, onOpen }: { account: AccountsDatabaseAccount; onOpen?: () => void }) {
  const signal = signalOf(a);
  return (
    <Detail leading={<Logo account={a} size={36} />} title={<span dir="auto">{nameOf(a)}</span>} text={[a.industry, a.country].filter(Boolean).join(" · ") || "No details yet"} actions={onOpen && <Button size="sm" variant="secondary" onClick={onOpen}>Open account</Button>}>
      <DetailSection title="Signal">{signal ? <><p className="ax-accounts-database-signal"><Tag tone={signal.tone}>{signal.label}</Tag><span className="ax-muted">{found(a.hours)}</span></p>{signal.why && <p>{signal.why}</p>}</> : <p className="ax-muted">Nothing found yet</p>}</DetailSection>
      <DetailSection title="How well it fits">
        <div className="ax-accounts-database-fitrow"><Fit value={a.fit} size={40} /><span className="ax-muted">{!has(a.fit) ? "Not scored yet" : a.fit >= 75 ? "A strong match. Look at this one first." : a.fit >= 50 ? "Could fit. Worth a second look." : "A weak match for now."}</span></div>
      </DetailSection>
      <DetailSection title="Company"><Facts items={[{ label: "Website", value: a.domain }, { label: "Team", value: has(a.people) ? `${a.people.toLocaleString("en-US")} people` : undefined }, { label: "Growth", value: has(a.growth) ? `${signed(a.growth)} in a year` : undefined }, { label: "Stage", value: a.stage }, { label: "Founded", value: a.founded }]} /></DetailSection>
    </Detail>
  );
}

const css = /* css */ `
.ax-accounts-database .ax-shell-page { overflow: auto; }
.ax-accounts-database-menu { max-height: 340px; overflow-y: auto; }
.ax-accounts-database-table { width: 100%; min-width: 560px; border-collapse: collapse; text-align: left; }
.ax-accounts-database-table th { position: sticky; top: 0; z-index: 2; height: 34px; padding: 0 14px; font-weight: 400; background: var(--x-surface); box-shadow: inset 0 -.5px 0 var(--x-border); white-space: nowrap; }
.ax-accounts-database-table th button { display: inline-flex; align-items: center; gap: 4px; height: 24px; font-size: 12px; color: var(--x-muted); border-radius: 4px; } .ax-accounts-database-table th button:hover, .ax-accounts-database-table th[aria-sort] button { color: var(--x-ink); }
.ax-accounts-database-table th svg { opacity: 0; transition: opacity .15s, transform .2s var(--x-ease); } .ax-accounts-database-table th button:hover svg { opacity: .4; } .ax-accounts-database-table th svg[data-on] { opacity: 1; }
.ax-accounts-database-table td { height: 60px; padding: 0 14px; white-space: nowrap; }
.ax-accounts-database-table :is(th, td):first-child { padding-left: 28px; } .ax-accounts-database-table :is(th, td):last-child { padding-right: 28px; }
.ax-accounts-database-table :is([data-col="people"], [data-col="hours"], [data-col="fit"]) { text-align: right; }
.ax-accounts-database-table tbody tr { position: relative; transition: background-color .14s; } .ax-accounts-database-table tbody tr + tr td { border-top: .5px solid var(--x-border); }
.ax-accounts-database-table tbody tr:hover { background: color-mix(in srgb, var(--x-ink) 2.5%, transparent); } .ax-accounts-database-table tbody tr[data-current] { background: color-mix(in srgb, var(--x-ink) 5%, transparent); }
.ax-accounts-database-table td small { margin-left: 8px; font-size: 12px; color: var(--x-muted); } .ax-accounts-database-table td small[data-up] { color: color-mix(in srgb, var(--x-green) 78%, var(--x-ink)); }
.ax-accounts-database-name { display: flex; align-items: center; gap: 12px; max-width: 220px; } .ax-accounts-database-name > span:last-child { min-width: 0; } .ax-accounts-database-name b { display: block; font-weight: 500; }
.ax-accounts-database-table td .ax-accounts-database-name small { display: block; margin: 0; }
button.ax-accounts-database-name::after { content: ""; position: absolute; inset: 0; } .ax-accounts-database button.ax-accounts-database-name:focus-visible { outline: none; } button.ax-accounts-database-name:focus-visible::after { outline: 2px solid var(--x-focus); outline-offset: -2px; border-radius: var(--x-r); }
.ax-accounts-database-fit { display: inline-flex; vertical-align: middle; align-items: center; gap: 8px; font-weight: 500; } .ax-accounts-database-fit circle { fill: none; stroke: var(--x-border); stroke-width: 3; } .ax-accounts-database-fit circle + circle { stroke: var(--c); stroke-linecap: round; }
.ax-accounts-database-fitrow { display: flex; align-items: center; gap: 14px; } .ax-accounts-database-fitrow .ax-accounts-database-fit { font-size: 18px; flex: none; }
.ax-accounts-database-signal { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 12px; }
.ax-accounts-database-pages { display: flex; align-items: center; justify-content: flex-end; gap: 4px; flex: none; height: 44px; padding: 0 18px; border-top: .5px solid var(--x-border); font-size: 12px; } .ax-accounts-database-pages > span { margin-right: 8px; }
@container ax-shell-main (max-width: 480px) { .ax-accounts-database-table { min-width: 440px; } .ax-accounts-database-table [data-col="hours"] { display: none; } .ax-accounts-database-table :is(th, td):first-child { padding-left: 16px; } .ax-accounts-database-table :is(th, td):last-child { padding-right: 16px; } }
`;
