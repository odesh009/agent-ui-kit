"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { ChatComposer } from "../components/chat-composer";
import { formatCompact, hash } from "../lib/agent";
import { cx, Icon, Styles } from "../lib/core";
import { appNav, AppShell, EmptyState, FileGlyph, Loading, Page, PageHeader, ShellIcon, Skeleton, SkeletonRows, type ShellUser } from "../lib/shell";
import { MiddleName } from "./agent-chat-progress";

/*
 * AI Chat / Overview – the start page for people who come back every day: one composer, and below it what they did, what
 * is left of the plan and what the assistant made.
 */

export type AssistantOverviewScreenProps = {
  /** Called with the label of a sidebar item, and with "Chat" or "Folders" from the cards */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray cards under the composer */
  loading?: boolean;
  /** A new workspace: one empty state instead of the board */
  empty?: boolean;
  className?: string;
};

const DAY = 86_400_000, TODAY = Date.UTC(2026, 10, 19), WEEKS = 26;
// Weeks start on Monday; the last one ends today
const COUNT = (WEEKS - 1) * 7 + ((new Date(TODAY).getUTCDay() + 6) % 7) + 1;
const DAYS = Array.from({ length: COUNT }, (_, i) => {
  const at = TODAY - (COUNT - 1 - i) * DAY, weekend = [0, 6].includes(new Date(at).getUTCDay()), h = hash(`day${i}`);
  return { at, chats: weekend ? (h % 5 ? 0 : h % 3) : h % 9 ? Math.round((h % 7) * (0.7 + i / COUNT)) : 0 };
});
const TOTAL = DAYS.reduce((sum, d) => sum + d.chats, 0), MOST = Math.max(1, ...DAYS.map((d) => d.chats));
const date = (at: number) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(at);
const month = (at: number) => new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(at);
const RECENT = [["Pricing page for the new plan", "12 min"], ["Summary of 8 customer calls", "2 h"], ["Why the weekly export was late", "Yesterday"], ["Interview questions for a designer", "Tue"]];
const FILES = [["pricing-page-copy-for-the-team-plan-v3.md", "12 min"], ["customer-calls-november-summary.md", "2 h"], ["export-times-2026-10-to-11.csv", "Yesterday"]];
const USAGE = { used: 7420, total: 10_000, reset: "December 1" };
const MONTH: { label: string; value: number; before: number; unit?: string }[] = [{ label: "Chats", value: 86, before: 74 }, { label: "Files made", value: 23, before: 25 }, { label: "Hours saved", value: 14, before: 11, unit: " h" }];

function Card({ title, wide, action, children }: { title: string; wide?: boolean; action?: ReactNode; children: ReactNode }) {
  const id = useId();
  return <section className="ax-assistant-overview-card" data-wide={wide || undefined} aria-labelledby={id}><header><h3 id={id}>{title}</h3>{action}</header>{children}</section>;
}

function Activity() {
  const [at, setAt] = useState<number | null>(null);
  const [spoken, setSpoken] = useState(false);
  const day = at === null ? null : DAYS[at];
  const text = day ? `${date(day.at)}: ${day.chats || "no"} ${day.chats === 1 ? "chat" : "chats"}` : "";
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape" && at !== null) { e.preventDefault(); return setAt(null); }
    const from = at ?? COUNT - 1, to = { ArrowLeft: from - 7, ArrowRight: from + 7, ArrowUp: from - 1, ArrowDown: from + 1, Home: 0, End: COUNT - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); setSpoken(true); setAt(at === null && !/Home|End/.test(e.key) ? from : Math.min(COUNT - 1, Math.max(0, to)));
  };
  const heads = Array.from({ length: WEEKS }, (_, w) => month(DAYS[w * 7].at)).map((m, w, all) => (m !== all[w - 1] && w < WEEKS - 1 && (w > 0 || all[1] === m) ? m : ""));
  return (
    <div className="ax-assistant-overview-activity">
      <div className="ax-assistant-overview-months" aria-hidden="true">{heads.map((m, i) => <span key={i}>{m}</span>)}</div>
      <div className="ax-assistant-overview-grid" role="img" tabIndex={0} aria-label={`${TOTAL} chats in the last ${WEEKS} weeks. Arrow keys read the days`} onKeyDown={keys} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}
        onPointerOver={(e) => { const i = (e.target as HTMLElement).dataset.i; setSpoken(false); setAt(i ? +i : null); }} onClick={(e) => { const i = (e.target as HTMLElement).dataset.i; if (i) setAt(+i); }}>
        {DAYS.map((d, i) => <i key={i} data-i={i} data-on={i === at || undefined} data-level={d.chats ? Math.min(4, Math.ceil((d.chats / MOST) * 4)) : 0} />)}
        {day && <span className="ax-assistant-overview-tip" style={{ left: `clamp(70px, ${((Math.floor(at! / 7) + 0.5) / WEEKS) * 100}%, calc(100% - 70px))`, top: `${((at! % 7) / 7) * 100}%` }}>{text}</span>}
      </div>
      <p className="ax-assistant-overview-legend"><span className="ax-num">{TOTAL} chats in 6 months</span><span aria-hidden="true">Less {[0, 1, 2, 3, 4].map((l) => <i key={l} data-level={l} />)} More</span></p>
      <span className="ax-sr" role="status">{spoken ? text : ""}</span>
    </div>
  );
}

export function AssistantOverviewScreen({ onNavigate, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, className }: AssistantOverviewScreenProps) {
  const composer = useRef<HTMLDivElement>(null);
  const none = empty && !loading, go = (label: string) => () => onNavigate?.(label);
  const more = (n: number, to: string, what: string) => <button type="button" className="ax-assistant-overview-more" aria-label={`${n} more ${what}`} onClick={go(to)}>{n} more<Icon name="right" size={12} /></button>;
  const share = USAGE.used / USAGE.total;
  return (
    <AppShell active="Home" nav={appNav} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} className={cx("ax-assistant-overview", className)}>
      <Styles id="assistant-overview" css={css} />
      <PageHeader title="Home" />
      <Page width={1040}>
        <div className="ax-assistant-overview-hello" ref={composer}>
          <h2>What’s next, {user.name.split(" ")[0]}?</h2>
          <ChatComposer placeholder="Ask, or hand over a task" onSend={go("Chat")} />
        </div>
        {none ? <EmptyState className="ax-assistant-overview-none" icon={<ShellIcon name="chat" />} title="Nothing here yet" text="Your chats, files and usage show up here once you’ve started." action={<Button size="sm" variant="secondary" onClick={() => composer.current?.querySelector("textarea")?.focus()}>Start a chat</Button>} /> : (
          <div className="ax-assistant-overview-board">
            <Card title="Activity" wide>{loading ? <Loading label="Loading activity"><Skeleton width="100%" height={150} radius={8} /></Loading> : <Activity />}</Card>
            <Card title="Recent chats" wide action={!loading && more(82, "Chat", "chats")}>{loading ? <Loading label="Loading chats"><SkeletonRows count={4} text={false} leading={false} /></Loading> : <ul className="ax-assistant-overview-rows">{RECENT.map(([title, at]) => <li key={title}><button type="button" onClick={go("Chat")}><span className="ax-cut" title={title}>{title}</span><time className="ax-num">{at}</time></button></li>)}</ul>}</Card>
            <Card title="Usage">{loading ? <Loading label="Loading usage"><Skeleton width="60%" height={18} line={32} /><Skeleton height={6} line={20} /><Skeleton width="70%" height={9} line={18} /></Loading> : <>
              <p className="ax-assistant-overview-big ax-num">{Math.round(share * 100)}%</p>
              <div className="ax-assistant-overview-meter" role="meter" aria-label="Credits used" aria-valuemin={0} aria-valuemax={USAGE.total} aria-valuenow={USAGE.used} aria-valuetext={`${USAGE.used.toLocaleString("en-US")} of ${USAGE.total.toLocaleString("en-US")} credits`} data-over={share > 1 || undefined}><i style={{ width: `${Math.min(100, share * 100)}%` }} /></div>
              <p className="ax-muted ax-num">{share > 1 ? `${formatCompact(USAGE.used - USAGE.total)} credits over the limit` : `${formatCompact(USAGE.total - USAGE.used)} credits left until ${USAGE.reset}`}</p>
            </>}</Card>
            <Card title="Files it made" action={!loading && more(20, "Folders", "files")}>{loading ? <Loading label="Loading files"><SkeletonRows count={3} text={false} meta={false} /></Loading> : <ul className="ax-assistant-overview-rows">{FILES.map(([name, at]) => <li key={name}><button type="button" onClick={go("Folders")}><FileGlyph name={name} /><MiddleName name={name} keep={9} /><time className="ax-num">{at}</time></button></li>)}</ul>}</Card>
            <Card title="This month" wide>{loading ? <Loading label="Loading numbers"><div className="ax-assistant-overview-stats">{MONTH.map((m) => <div key={m.label}><Skeleton width={48} height={18} line={32} /><Skeleton width={64} height={9} line={18} /></div>)}</div></Loading> : <dl className="ax-assistant-overview-stats">{MONTH.map((m) => { const by = m.value - m.before; return <div key={m.label}><dt>{m.label}</dt><dd className="ax-assistant-overview-big ax-num">{m.value}{m.unit}</dd><dd className="ax-num" data-up={by > 0 || undefined}>{by > 0 ? "+" : by < 0 ? "−" : "±"}{Math.abs(by)} on last month</dd></div>; })}</dl>}</Card>
          </div>
        )}
      </Page>
    </AppShell>
  );
}

const css = /* css */ `
.ax-assistant-overview-hello { display: grid; justify-items: center; gap: 20px; padding: 44px 0 36px; } .ax-assistant-overview-hello h2 { margin: 0; font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.015em; text-align: center; } .ax-assistant-overview-hello > .ax-composer { max-width: 640px; }
.ax-assistant-overview-none { max-width: 640px; margin: 0 auto; }
.ax-assistant-overview-board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.ax-assistant-overview-card { min-width: 0; padding: 14px 16px 16px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); } .ax-assistant-overview-card[data-wide] { grid-column: span 2; } .ax-assistant-overview-card header { display: flex; align-items: center; justify-content: space-between; min-height: 24px; margin-bottom: 8px; } .ax-assistant-overview-card h3 { font-size: 13px; font-weight: 500; }
.ax-assistant-overview-more { display: flex; align-items: center; gap: 2px; min-height: 24px; font-size: 12px; color: var(--x-muted); } .ax-assistant-overview-more:hover { color: var(--x-ink); }
.ax-assistant-overview-rows { margin: 0 -8px -6px; } .ax-assistant-overview-rows button { display: flex; align-items: center; gap: 8px; width: 100%; height: 36px; padding: 0 8px; border-radius: var(--x-r); } .ax-assistant-overview-rows button:hover { background: var(--x-subtle); } .ax-assistant-overview-rows svg { flex: none; } .ax-assistant-overview-rows time { flex: none; margin-left: auto; padding-left: 6px; font-size: 12px; color: var(--x-muted); }
.ax-assistant-overview-big { font-size: 22px; line-height: 32px; font-weight: 600; letter-spacing: -.01em; }
.ax-assistant-overview-meter { height: 6px; margin: 6px 0 10px; border-radius: 3px; background: var(--x-subtle); overflow: hidden; } .ax-assistant-overview-meter > i { display: block; height: 100%; border-radius: inherit; background: var(--x-blue); } .ax-assistant-overview-meter[data-over] > i { background: var(--x-red); } .ax-assistant-overview-card .ax-muted { font-size: 12px; line-height: 18px; }
.ax-assistant-overview-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; } .ax-assistant-overview-stats dt { font-size: 12px; color: var(--x-muted); } .ax-assistant-overview-stats dd + dd { font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-assistant-overview-stats dd[data-up] { color: color-mix(in srgb, var(--x-green) 75%, var(--x-ink)); }
.ax-assistant-overview-months { display: grid; grid-template-columns: repeat(${WEEKS}, minmax(0, 1fr)); font-size: 11px; line-height: 16px; color: var(--x-muted); } .ax-assistant-overview-months span { overflow: visible; white-space: nowrap; width: 0; }
.ax-assistant-overview-grid { position: relative; display: grid; grid-template-rows: repeat(7, auto); grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 3px; margin-top: 4px; border-radius: 4px; } .ax-assistant-overview-grid:focus-visible { outline: 2px solid var(--x-focus); outline-offset: 4px; }
.ax-assistant-overview-activity i { background: var(--x-subtle); } .ax-assistant-overview-grid > i { aspect-ratio: 1; border-radius: 22%; } .ax-assistant-overview-grid > i[data-on] { box-shadow: 0 0 0 1.5px var(--x-ink); }
${[1, 2, 3, 4].map((l) => `.ax-assistant-overview-activity i[data-level="${l}"] { background: color-mix(in srgb, var(--x-blue) ${[24, 46, 70, 100][l - 1]}%, var(--x-subtle)); }`).join(" ")}
.ax-assistant-overview-tip { position: absolute; z-index: 2; translate: -50% calc(-100% - 6px); padding: 4px 9px; border-radius: var(--x-r); font-size: 12px; line-height: 18px; white-space: nowrap; pointer-events: none; background: var(--x-overlay); box-shadow: var(--x-pop); }
.ax-assistant-overview-legend { display: flex; justify-content: space-between; margin-top: 10px; font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-assistant-overview-legend i { display: inline-block; width: 9px; height: 9px; margin: 0 1px; border-radius: 2px; }
@container ax-shell-main (max-width: 860px) { .ax-assistant-overview-board { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ax-assistant-overview-hello { padding-top: 28px; } }
@container ax-shell-main (max-width: 520px) { .ax-assistant-overview-board { grid-template-columns: minmax(0, 1fr); } .ax-assistant-overview-card[data-wide] { grid-column: auto; } .ax-assistant-overview-grid { gap: 2px; } }
@media (pointer: coarse) { .ax-assistant-overview-rows button { height: 40px; } }
`;
