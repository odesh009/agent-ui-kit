"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AgentBoard, type BoardDestination, type BoardLead, type BoardOutput } from "../components/agent-board";
import { Button } from "../components/button";
import { Dialog } from "../components/dialog";
import { TrendChart } from "../components/trend-chart";
import { Dot, formatAgo, PixelMark, toneColor, useNow } from "../lib/agent";
import { cx, Icon, Mark, Styles } from "../lib/core";
import { AppShell, agentNav, EmptyState, Facts, Loading, Page, PageHeader, ShellIcon, Skeleton, SkeletonRows, useRove, type ShellUser } from "../lib/shell";
import { NumberTicker } from "../motion/number-ticker";

/*
 * HQ – every agent you run on one live board. Hover traces a piece of work; a card opens in a window, where you sign off what waits.
 */

export type HqAgent = { id: string; name: string; /** Without one it gets its pixel mark */ logo?: ReactNode; /** Colors its lines */ tone?: string; model?: string; /** What it's for */ role?: string; /** Follows its updates when left out */ status?: "working" | "idle" };
export type HqProject = { id: string; name: string; /** Where it lives */ source?: { name: string; logo?: ReactNode }; /** Waits for you */ needs?: { agent?: string; text: string }; /** Opens the project */ href?: string };
export type HqUpdate = { id: string; /** Id of the agent */ agent: string; /** Id of the project */ project: string; text: string; /** Id of the output it made */ output?: string; /** Short reference, e.g. "#603" */ ref?: string; at: number | Date | string };
export type HqDecision = { project: HqProject; agent?: HqAgent; approved: boolean };
export type AgentHqScreenProps = {
  /** The agents on top */
  agents?: HqAgent[];
  /** Where they work, and what waits for you. Pass a stable array (state) */
  projects?: HqProject[];
  /** The row above the agents: who hands them work */
  leads?: BoardLead[];
  /** The row below the outputs: where they end up */
  destinations?: BoardDestination[];
  /** What the work turns into */
  outputs?: BoardOutput[];
  /** Every update today, oldest first; numbers and board are drawn from them. Left out, the sample keeps arriving */
  updates?: HqUpdate[];
  /** The sample's updates keep coming; false holds the board still */
  live?: boolean;
  /** Approve or Decline on a project that waits for you */
  onDecide?: (decision: HqDecision) => void;
  /** New agent in the bar */
  onNewAgent?: () => void;
  /** Gray numbers, board and updates */
  loading?: boolean;
  /** No agents yet */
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
type Card = { kind: "agent" | "project" | "output" | "update"; id: string };

const NONE: never[] = [];
const AGENTS: HqAgent[] = [{ id: "claude", name: "Claude Code", tone: "orange", model: "Claude Opus", role: "Writes and reviews code" }, { id: "codex", name: "Codex", tone: "blue", model: "GPT Codex", role: "Fixes bugs from the queue" }, { id: "triage", name: "Triage bot", tone: "purple", model: "Claude Haiku", role: "Answers and sorts support tickets" }, { id: "docs", name: "Docs agent", tone: "teal", model: "Gemini Pro", role: "Keeps the help pages current" }];
const PROJECTS: HqProject[] = [{ id: "billing", name: "billing-api", source: { name: "GitHub" }, needs: { agent: "claude", text: "Sign off the Stripe v2 migration" } }, { id: "design", name: "Design system", source: { name: "GitHub" } }, { id: "support", name: "Support inbox", source: { name: "Intercom" } }, { id: "site", name: "Docs site", source: { name: "Notion" } }];
const OUTPUTS: BoardOutput[] = [{ id: "prs", name: "Pull requests", icon: <ShellIcon name="flow" /> }, { id: "replies", name: "Replies", icon: <ShellIcon name="chat" /> }, { id: "pages", name: "Pages", icon: <Icon name="file" /> }];
const LEADS: BoardLead[] = [{ id: "lead", name: "Orchestrator", tone: "gray", agents: ["claude", "codex", "triage", "docs"] }];
const DESTINATIONS: BoardDestination[] = [{ id: "prod", name: "Production", from: ["prs", "pages"] }, { id: "customers", name: "Customers", from: ["replies"] }];
const T0 = new Date(2026, 5, 9, 14, 30).getTime(), HOUR = 3_600_000, EVERY = 4200;
const SAMPLE: HqUpdate[] = ([[-398, "triage", "support", "Sorted 31 tickets from the night", "replies"], [-342, "codex", "billing", "Fixed the rounding of yen", "prs", "#592"], [-310, "docs", "site", "Renamed 12 outdated pages", "pages"], [-281, "claude", "design", "Reviewed the new button sizes"], [-236, "triage", "support", "Answered 9 login questions", "replies"], [-204, "claude", "billing", "Read the Stripe v2 guide"], [-171, "codex", "billing", "Opened PR #598, retry failed webhooks", "prs", "#598"], [-133, "docs", "support", "Turned a long thread into a help page", "pages", "Refunds"], [-118, "triage", "support", "Answered 14 billing tickets", "replies"], [-84, "claude", "billing", "Drafted the Stripe v2 migration", "prs", "#601"], [-52, "codex", "design", "Removed 40 unused icons", "prs", "#602"], [-31, "docs", "site", "Rewrote the quickstart", "pages", "Quickstart"], [-12, "claude", "design", "Opened PR #603, focus rings for menus", "prs", "#603"]] as [number, string, string, string, string?, string?][]).map(([min, agent, project, text, output, ref], i) => ({ id: `u${i}`, agent, project, text, output, ref, at: T0 + min * 60_000 }));
const NEXT = [["codex", "design", "Moved the tokens to one file", "prs"], ["triage", "support", "Sorted 9 new tickets", "replies"], ["docs", "site", "Added a page on webhooks", "pages"], ["claude", "design", "Fixed the dialog on small screens", "prs"], ["triage", "support", "Answered 6 invoice questions", "replies"], ["codex", "billing", "Added tests for refunds", "prs"]];
const stamp = (at: HqUpdate["at"]) => { const ms = new Date(at).getTime(); return Number.isFinite(ms) ? ms : 0; };
const clock = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export function AgentHqScreen({ agents, projects, leads, destinations, outputs, updates, live = true, onDecide, onNewAgent, loading, empty, workspace, user, onNavigate, className }: AgentHqScreenProps) {
  const sample = !updates, own = !agents && !projects;
  const team = empty ? NONE : agents ?? AGENTS, given = projects ?? (own ? PROJECTS : NONE), made = outputs ?? (own ? OUTPUTS : NONE), above = leads ?? (own ? LEADS : NONE), below = destinations ?? (own ? DESTINATIONS : NONE);
  const [seen, setSeen] = useState(given);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  if (seen !== given) { setSeen(given); setAnswered({}); }
  const places = given.map((p) => (p.needs && answered[p.id] !== undefined ? { ...p, needs: undefined } : p));

  // The sample goes on while someone watches, and stops after a while
  const [extra, setExtra] = useState<HqUpdate[]>([]);
  const arriving = sample && own && live && !loading && !empty;
  useEffect(() => {
    if (!arriving) return;
    const timer = setInterval(() => setExtra((l) => { if (l.length >= 60) return l; const [agent, project, text, output] = NEXT[l.length % NEXT.length]; return [...l, { id: `n${l.length}`, agent, project, text, output, ref: output === "prs" ? `#${604 + l.length}` : undefined, at: T0 + (l.length + 1) * EVERY }]; }), EVERY);
    return () => clearInterval(timer);
  }, [arriving]);
  const all = empty ? NONE : updates ?? (own ? [...SAMPLE, ...extra] : NONE);
  const real = useNow(!sample, 30_000), now = sample ? T0 + extra.length * EVERY : real;

  const [hot, setHot] = useState<string | null>(null);
  const [open, setOpen] = useState<Card | null>(null);
  const [shown, setShown] = useState<Card | null>(null);
  const back = useRef<HTMLElement | null>(null);
  const show = useCallback((card: Card) => { setOpen((was) => { if (!was) back.current = document.activeElement as HTMLElement | null; return card; }); setShown(card); }, []);
  const hide = () => { setOpen(null); requestAnimationFrame(() => { if (back.current?.isConnected) back.current.focus({ preventScroll: true }); }); };

  /* Four numbers, each with its hours */
  const hour = Math.floor(now / HOUR), hours = Array.from({ length: 8 }, (_, i) => hour - 7 + i), perHour = (test: (u: HqUpdate) => boolean) => hours.map((h) => all.filter((u) => Math.floor(stamp(u.at) / HOUR) === h && test(u)).length);
  const waiting = places.filter((p) => p.needs), busy = team.filter((a) => (a.status ? a.status === "working" : all.some((u) => u.agent === a.id && now - stamp(u.at) < HOUR))), shipped = all.filter((u) => u.output);
  const atWork = busy.map((x) => x.id).join("|");
  const staff = useMemo(() => { const on = atWork.split("|"); return team.map((x) => ({ ...x, status: on.includes(x.id) ? "working" as const : "idle" as const })); }, [team, atWork]);
  const figures = [
    { label: "Updates today", value: all.length, values: perHour(() => true), color: "blue" },
    { label: "Finished work", value: shipped.length, values: perHour((u) => !!u.output), color: "green" },
    { label: "Agents at work", value: busy.length, values: hours.map((h) => new Set(all.filter((u) => Math.floor(stamp(u.at) / HOUR) === h).map((u) => u.agent)).size), color: "purple", note: `of ${team.length}` },
    { label: "Waiting for you", value: waiting.length, color: "amber", note: waiting[0]?.name },
  ];
  const agentOf = (id?: string) => team.find((a) => a.id === id), projectOf = (id?: string) => places.find((p) => p.id === id), outputOf = (id?: string) => made.find((o) => o.id === id);
  const mark = (a: HqAgent | undefined, id: string, size: number) => (a?.logo ? <span className="ax-agent-hq-logo" style={{ width: size, height: size }}>{a.logo}</span> : <PixelMark id={id} color={a ? toneColor(a.tone, a.id) : "gray"} size={size} />);
  const decide = (p: HqProject, approved: boolean) => { setAnswered((s) => ({ ...s, [p.id]: approved })); onDecide?.({ project: p, agent: agentOf(p.needs?.agent), approved }); hide(); };

  /* The window */
  const card = open ?? shown;
  const a = card?.kind === "agent" ? agentOf(card.id) : undefined, p = card?.kind === "project" ? projectOf(card.id) : undefined, o = card?.kind === "output" ? outputOf(card.id) : undefined, u = card?.kind === "update" ? all.find((x) => x.id === card.id) : undefined;
  const mine = card ? all.filter((x) => (a ? x.agent === a.id : p ? x.project === p.id : o ? x.output === o.id : false)) : [];
  const names = (ids: (string | undefined)[], find: (id?: string) => { name: string } | undefined) => [...new Set(ids)].map((id) => find(id)?.name).filter(Boolean).join(", ") || undefined;
  const latest = mine.length > 0 && <section className="ax-agent-hq-latest"><h3>Latest</h3><ul>{[...mine].reverse().slice(0, 6).map((x) => <li key={x.id}>{mark(agentOf(x.agent), x.agent, 16)}<span>{x.text}</span><time className="ax-num">{clock(stamp(x.at))}</time></li>)}</ul></section>;
  const go = (kind: Card["kind"], id: string, name: string) => <button type="button" className="ax-agent-hq-go" onClick={() => show({ kind, id })}>{name}</button>;

  return (
    <div className={cx("ax ax-agent-hq", className)}>
      <Styles id="agent-hq" css={css} />
      <AppShell active="Agents" nav={agentNav({ Inbox: !loading && waiting.length ? waiting.length : undefined })} sideCards={false} defaultSidebarOpen={false} workspace={workspace} user={user} onNavigate={onNavigate}>
        <PageHeader title="HQ" actions={<Button size="sm" variant="primary" icon={<Icon name="plus" size={14} />} disabled={loading} onClick={onNewAgent}>New agent</Button>}>{arriving && team.length > 0 && <span className="ax-agent-hq-live"><Dot tone="green" pulse />Live</span>}</PageHeader>
        <Page>
          {loading ? <Loading label="Loading agents"><div className="ax-agent-hq-figures">{[0, 1, 2, 3].map((i) => <div key={i}><Skeleton width={84} height={8} line={18} /><Skeleton width={46} height={16} line={30} /></div>)}</div><div className="ax-agent-hq-main"><div className="ax-agent-hq-ghost">{[1, 4, 4, 3].map((n, i) => <div key={i}>{Array.from({ length: n }, (_, k) => <Skeleton key={k} width={150} height={i === 2 ? 104 : 62} radius={10} />)}</div>)}</div><div className="ax-agent-hq-side"><SkeletonRows count={7} /></div></div></Loading>
            : !team.length ? <EmptyState tall title="No agents yet" text="Add your first agent and its work shows up here as it happens." icon={<ShellIcon name="agents" />} action={<Button size="sm" variant="primary" onClick={onNewAgent}>New agent</Button>} />
            : <>
              <dl className="ax-agent-hq-figures">{figures.map((f) => <div key={f.label}><dt>{f.label}</dt><dd><NumberTicker value={f.value} locale="en-US" />{f.note && <small className="ax-cut" title={f.note}>{f.note}</small>}</dd>{f.values && <TrendChart className="ax-agent-hq-spark" variant="sparkline" height={26} axis={false} tooltip={false} labels={hours.map((h) => clock(h * HOUR))} series={[{ label: f.label, values: f.values, color: f.color }]} label={`${f.label} by hour`} />}</div>)}</dl>
              <div className="ax-agent-hq-main">
                <AgentBoard className="ax-agent-hq-board" title="Agents, projects and outputs" agents={staff} projects={places} outputs={made} leads={above} destinations={below} updates={all} highlight={hot} onHighlight={setHot} onOpen={show} onReview={(x) => show({ kind: "project", id: x.id })} />
                <Updates updates={all} now={now} agentOf={agentOf} projectOf={projectOf} mark={mark} onOpen={(id) => show({ kind: "update", id })} />
              </div>
            </>}
        </Page>
      </AppShell>
      <Dialog contained className="ax-agent-hq-window" open={!!open} onOpenChange={(to) => { if (!to) hide(); }} width={460}
        title={a?.name ?? p?.name ?? o?.name ?? (u ? agentOf(u.agent)?.name ?? "Removed agent" : "Not here anymore")}
        description={a ? a.role : p ? p.source?.name : o ? `${mine.length} today` : u ? `${clock(stamp(u.at))}, ${formatAgo(stamp(u.at), now)}` : undefined}
        footer={p?.needs ? <><Button size="sm" variant="secondary" onClick={() => decide(p, false)}>Decline</Button><Button size="sm" variant="primary" onClick={() => decide(p, true)}>Approve</Button></> : undefined}>
        <div className="ax-agent-hq-body">
          {a && <Facts items={[{ label: "Status", value: <span className="ax-agent-hq-state"><Dot tone={busy.includes(a) ? "green" : "gray"} />{busy.includes(a) ? "Working" : "Idle"}</span> }, { label: "Model", value: a.model }, { label: "Updates today", value: mine.length }, { label: "Works in", value: names(mine.map((x) => x.project), projectOf) }]} />}
          {p && <>{p.needs && <div className="ax-agent-hq-ask"><Icon name="alert" size={15} /><div><b>{p.needs.text}</b><p className="ax-muted">{agentOf(p.needs.agent) ? `${agentOf(p.needs.agent)!.name} waits for your answer` : "Waits for your answer"}</p></div></div>}
            {answered[p.id] !== undefined && !p.needs && <p className="ax-agent-hq-state"><Icon name={answered[p.id] ? "check" : "close"} size={14} />{answered[p.id] ? "You approved it" : "You declined it"}</p>}
            <Facts items={[{ label: "Lives in", value: p.source && <span className="ax-agent-hq-state">{p.source.logo ?? <Mark name={p.source.name} size={16} />}{p.source.name}</span> }, { label: "Updates today", value: mine.length }, { label: "Agents", value: names(mine.map((x) => x.agent), agentOf) }, { label: "Link", value: p.href && <a className="ax-agent-hq-go" href={p.href} target="_blank" rel="noreferrer">Open project</a> }]} /></>}
          {o && <Facts items={[{ label: "Made by", value: names(mine.map((x) => x.agent), agentOf) }, { label: "From", value: names(mine.map((x) => x.project), projectOf) }, { label: "Goes to", value: names(below.filter((d) => d.from.includes(o.id)).map((d) => d.id), (id) => below.find((d) => d.id === id)) }]} />}
          {u && <><p className="ax-agent-hq-said">{u.text}</p><Facts items={[{ label: "Agent", value: agentOf(u.agent) && go("agent", u.agent, agentOf(u.agent)!.name) }, { label: "Project", value: projectOf(u.project) && go("project", u.project, projectOf(u.project)!.name) }, { label: "Output", value: outputOf(u.output) && go("output", u.output!, outputOf(u.output)!.name) }, { label: "Reference", value: u.ref }]} /></>}
          {latest}
        </div>
      </Dialog>
    </div>
  );
}

function Updates({ updates, now, agentOf, projectOf, mark, onOpen }: { updates: HqUpdate[]; now: number; agentOf: (id: string) => HqAgent | undefined; projectOf: (id: string) => HqProject | undefined; mark: (agent: HqAgent | undefined, id: string, size: number) => ReactNode; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLUListElement>(null), rove = useRove(ref, "y");
  const [first] = useState(() => new Set(updates.map((u) => u.id)));
  return (
    <section className="ax-agent-hq-side" aria-label="Updates"><h2>Updates</h2>
      {updates.length ? <ul ref={ref} onKeyDown={rove}>{[...updates].reverse().slice(0, 40).map((u, i, l) => { const who = agentOf(u.agent)?.name ?? "Removed agent", where = projectOf(u.project)?.name ?? "Removed project"; return (
        <li key={`${u.id}${l.findIndex((x) => x.id === u.id) === i ? "" : i}`} data-new={!first.has(u.id) || undefined}><button type="button" data-rove aria-label={`${who} in ${where}: ${u.text}, ${formatAgo(stamp(u.at), now)}`} onClick={() => onOpen(u.id)}>{mark(agentOf(u.agent), u.agent, 20)}<span><span className="ax-agent-hq-text">{u.text}</span><small className="ax-cut">{who} · {where}</small></span><time className="ax-num">{clock(stamp(u.at))}</time></button></li>); })}</ul> : <p className="ax-muted ax-agent-hq-none">Nothing yet today</p>}
    </section>
  );
}

const css = /* css */ `
.ax-agent-hq { position: relative; width: 100%; height: 100%; min-height: 0; overflow: clip; } .ax-agent-hq h2, .ax-agent-hq h3 { font-size: 13px; line-height: 20px; font-weight: 600; } .ax-agent-hq-live, .ax-agent-hq-state { display: inline-flex; align-items: center; gap: 7px; } .ax-agent-hq-live { margin-left: 4px; font-size: 12px; color: var(--x-muted); }
.ax-agent-hq-figures { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding-bottom: 16px; } .ax-agent-hq-figures > div { position: relative; min-width: 0; padding: 0 18px; border-left: .5px solid var(--x-border); } .ax-agent-hq-figures > div:first-child { padding-left: 2px; border: 0; }
.ax-agent-hq-figures dt { font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-agent-hq-figures dd { display: flex; align-items: baseline; gap: 7px; font-size: 22px; line-height: 30px; font-weight: 600; } .ax-agent-hq-figures small { font-size: 12px; font-weight: 400; color: var(--x-muted); } .ax-agent-hq .ax-agent-hq-spark { position: absolute; right: 18px; bottom: 2px; width: min(96px, 42%); }
.ax-agent-hq-main { display: grid; grid-template-columns: minmax(0, 1fr) 288px; gap: 20px; border-top: .5px solid var(--x-border); padding-top: 18px; } .ax-agent-hq-board { min-width: 0; }
.ax-agent-hq-side { position: relative; min-width: 0; min-height: 420px; } .ax-agent-hq-side > ul { position: absolute; inset: 28px -8px 0; overflow: hidden auto; mask-image: linear-gradient(#000 calc(100% - 24px), transparent); padding-bottom: 20px; }
.ax-agent-hq-side li { display: grid; grid-template-rows: 1fr; } .ax-agent-hq-side li > button { min-height: 0; } .ax-agent-hq-side li[data-new] { animation: ax-agent-hq-in .42s var(--x-ease); } .ax-agent-hq-side button { display: flex; align-items: flex-start; gap: 10px; width: 100%; padding: 8px; border-radius: var(--x-r); text-align: left; overflow: hidden; } .ax-agent-hq-side button:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-hq .ax-agent-hq-side button:focus-visible { outline-offset: -2px; } .ax-agent-hq-side button > :first-child { flex: none; margin-top: 1px; } .ax-agent-hq-side button > span:nth-child(2) { flex: 1; min-width: 0; }
.ax-agent-hq-text { display: block; line-height: 18px; overflow-wrap: anywhere; } .ax-agent-hq-side small { display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-agent-hq time { flex: none; font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-agent-hq-none { padding: 10px 0; font-size: 12px; } .ax-agent-hq-logo { display: grid; place-items: center; flex: none; }
.ax-agent-hq-ghost { display: grid; gap: 34px; } .ax-agent-hq-ghost > div { display: flex; justify-content: center; gap: 14px; }
.ax-agent-hq-body { display: grid; gap: 14px; } .ax-agent-hq-ask { display: flex; gap: 10px; padding: 12px; border-radius: var(--x-rl); background: color-mix(in srgb, var(--x-red) 8%, transparent); } .ax-agent-hq-ask svg { flex: none; margin-top: 2px; color: var(--x-red); } .ax-agent-hq-ask b { font-weight: 500; } .ax-agent-hq-said { font-size: 14px; line-height: 21px; }
.ax-agent-hq-latest li { display: flex; align-items: flex-start; gap: 9px; padding: 5px 0; } .ax-agent-hq-latest li > :first-child { flex: none; margin-top: 2px; } .ax-agent-hq-latest li > span:nth-child(2) { flex: 1; min-width: 0; overflow-wrap: anywhere; } .ax-agent-hq-go { text-decoration: underline; text-decoration-color: var(--x-border2); text-underline-offset: 3px; } .ax-agent-hq-go:hover { text-decoration-color: currentColor; }
@keyframes ax-agent-hq-in { from { grid-template-rows: 0fr; opacity: 0; transform: translateY(-8px); } }
@container ax-shell-main (max-width: 980px) { .ax-agent-hq-main { grid-template-columns: minmax(0, 1fr); } .ax-agent-hq-side { min-height: 0; border-top: .5px solid var(--x-border); padding-top: 14px; } .ax-agent-hq-side > ul { position: static; margin: 4px -8px 0; max-height: 420px; } }
@container ax-shell-main (max-width: 700px) { .ax-agent-hq-figures { grid-template-columns: 1fr 1fr; row-gap: 16px; } .ax-agent-hq-figures > div:nth-child(odd) { padding-left: 2px; border: 0; } }
@container ax-shell-main (max-width: 480px) { .ax-agent-hq-figures > div { padding: 0 12px; } .ax-agent-hq .ax-agent-hq-spark { right: 8px; width: 40%; } .ax-agent-hq-ghost > div { flex-wrap: wrap; } }
@media (prefers-reduced-motion: reduce) { .ax-agent-hq .ax-agent-hq-side li { animation: none; } }
`;
