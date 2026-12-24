"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AgentBranches } from "../components/agent-branches";
import { Button } from "../components/button";
import { CodeBlock } from "../components/code-block";
import { clamp, formatCompact, formatDuration, formatMoney, PixelMark, Tag, toneColor } from "../lib/agent";
import { copyText, cx, Icon, Live, Mark, moveIndex, Styles, useReducedMotion } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, Loading, Page, PageHeader, Skeleton, SkeletonDetail, SkeletonLines, SkeletonRows, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Investigation – a team of agents looks into an incident: the run as branches that fork and join, every step to open, and the fix to approve.
 */

export type AivAgent = { id: string; name: string; /** Id of the agent that started it; the lead has none */ parent?: string; /** Seconds into the run */ start?: number; /** A tone name or any CSS color */ tone?: string };
export type AivStep = {
  id: string;
  /** Id of the agent */
  agent: string;
  label: string;
  /** Seconds into the run */
  start: number;
  end: number;
  tokens?: number;
  failed?: boolean;
  input?: string;
  output?: string;
  /** A query or a change; a language colors it */
  code?: string | { text: string; language?: string; filename?: string };
  /** Why it failed */
  error?: string;
  /** A short fact */
  detail?: string;
  /** In US dollars */
  cost?: number;
};
export type AivUsage = { model: string; provider?: string; logo?: ReactNode; /** Time to first token in ms */ firstToken?: number; /** Tokens a second */ speed?: number; input?: number; /** Part of the input */ cached?: number; output?: number; cost?: number };
export type AivResult = { finding: string; fix?: string };
export type AgentInvestigationScreenProps = {
  /** What the run looked into */
  title?: string;
  /** The run's id, next to when it started */
  runId?: string;
  /** When it started, in words, e.g. "Today, 14:02" */
  startedAt?: string;
  /** The lead and its sub-agents */
  agents?: AivAgent[];
  /** Every step, in seconds from the start */
  steps?: AivStep[];
  /** What the agents found, and the change they propose. Pass a stable object (state) */
  result?: AivResult;
  /** Model, speed, tokens and cost. Every agent's share comes from its steps' tokens */
  usage?: AivUsage;
  /** Approve the fix */
  onApprove?: (result: AivResult) => void;
  /** Deny the fix */
  onDeny?: (result: AivResult) => void;
  /** Share; without it the button copies the page's address */
  onShare?: () => void;
  /** Gray branches, steps and result */
  loading?: boolean;
  /** The run hasn't started */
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

const AGENTS: AivAgent[] = [{ id: "lead", name: "Lead" }, { id: "metrics", name: "Metrics", parent: "lead", start: 9, tone: "purple" }, { id: "logs", name: "Logs", parent: "lead", start: 9, tone: "teal" }, { id: "deploys", name: "Deploys", parent: "lead", start: 9, tone: "orange" }, { id: "database", name: "Database", parent: "logs", start: 24, tone: "pink" }];
const STEPS: AivStep[] = [
  { id: "s1", agent: "lead", label: "Read the alert", start: 0, end: 4, tokens: 2100, cost: 0.004, input: "p95 latency on checkout-api above 900 ms for 5 minutes", output: "Started at 13:47. Only POST /orders is slow, reads are fine." },
  { id: "s2", agent: "lead", label: "Plan the search", start: 4, end: 8.5, tokens: 3400, cost: 0.007, output: "Three things to check side by side: metrics, logs and what was deployed before 13:47." },
  { id: "s3", agent: "metrics", label: "Compare p95 by route", start: 10, end: 19, tokens: 7800, cost: 0.011, detail: "42× slower on one route", code: { language: "sql", filename: "p95.sql", text: "SELECT route, quantile(0.95)(ms) AS p95\nFROM requests\nWHERE at > now() - INTERVAL 1 HOUR\nGROUP BY route\nORDER BY p95 DESC;" }, output: "POST /orders   1,840 ms   was 44 ms\nGET /orders       38 ms   was 36 ms\nGET /cart         21 ms   was 22 ms" },
  { id: "s4", agent: "logs", label: "Search the slow requests", start: 10, end: 23, tokens: 11200, cost: 0.016, input: "service:checkout-api route:\"/orders\" ms:>1000", output: "3,212 requests. Each one waits on the same query, a lookup in orders by idempotency_key." },
  { id: "s5", agent: "deploys", label: "List deploys since noon", start: 10, end: 16, tokens: 2600, cost: 0.004, output: "13:12  web 4.18.2\n13:44  checkout-api 2.31.0  adds idempotency keys to orders" },
  { id: "s6", agent: "deploys", label: "Read the change", start: 17, end: 29, tokens: 8900, cost: 0.013, detail: "The migration adds a column, but no index", code: { language: "sql", filename: "0142_orders_key.sql", text: "ALTER TABLE orders\n  ADD COLUMN idempotency_key text;" } },
  { id: "s7", agent: "database", label: "Explain the query on the replica", start: 25, end: 30, tokens: 1900, cost: 0.003, failed: true, input: "EXPLAIN ANALYZE SELECT id FROM orders WHERE idempotency_key = $1", error: "The replica canceled the statement after 5 seconds. The agent went on with the plan alone." },
  { id: "s8", agent: "database", label: "Read the query plan", start: 31, end: 38, tokens: 5200, cost: 0.008, code: { language: "text", text: "Seq Scan on orders  (rows=18204113)\n  Filter: (idempotency_key = $1)" }, output: "Every order reads all 18.2M rows." },
  { id: "s9", agent: "lead", label: "Put it together", start: 41, end: 47, tokens: 7300, cost: 0.012, output: "The deploy, the slow route and the full scan point to the same missing index." },
  { id: "s10", agent: "lead", label: "Write the fix", start: 47, end: 53, tokens: 5640, cost: 0.009, code: { language: "sql", filename: "0143_orders_key_index.sql", text: "CREATE INDEX CONCURRENTLY orders_idempotency_key_idx\n  ON orders (idempotency_key);" } },
];
const RESULT: AivResult = { finding: "checkout-api 2.31.0 looks up orders by idempotency key, and that column has no index. Every new order reads 18.2M rows.", fix: "Add an index on orders.idempotency_key. It builds in about 4 minutes and doesn't lock the table." };
const USAGE: AivUsage = { model: "Claude Opus 5.5", provider: "Anthropic", firstToken: 420, speed: 86, input: 46840, cached: 30200, output: 9200, cost: 0.087 };
const mmss = (s: number) => (Number.isFinite(s) ? `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}` : "–");
const took = (s: AivStep) => formatDuration(Math.max(0, s.end - s.start) * 1000);
const share = (part: number, whole: number) => (whole > 0 ? `${Math.max(part > 0 ? 1 : 0, Math.round((part / whole) * 100))}%` : "–");

export function AgentInvestigationScreen({ title = "Latency spike", runId, startedAt, agents, steps, result, usage, onApprove, onDeny, onShare, loading, empty, workspace, user, onNavigate, className }: AgentInvestigationScreenProps) {
  const sample = !steps, team = agents ?? (sample ? AGENTS : []), found = result ?? (sample ? RESULT : undefined), spent = usage ?? (sample ? USAGE : undefined);
  const source = steps ?? STEPS, id = runId ?? (sample ? "run_7c41" : undefined), when = startedAt ?? (sample ? "Today, 14:02" : undefined);
  const all = empty ? [] : [...source].filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end)).sort((a, b) => a.start - b.start || a.end - b.end);
  const total = Math.max(1, ...all.map((s) => s.end));
  const who = (agent: string) => team.find((a) => a.id === agent);
  // The same colors as in the branches
  const kids = team.filter((a) => a.parent && !a.tone);
  const color = (agent: string) => { const a = who(agent); return !a ? "var(--x-muted)" : a.tone ? toneColor(a.tone) : a.parent ? toneColor(["purple", "teal", "orange", "pink", "green", "amber"][kids.indexOf(a) % 6]) : "var(--x-blue)"; };

  const reduced = useReducedMotion();
  const [at, setAt] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const now = reduced || at === null ? total : at;
  const [openId, setOpenId] = useState<string | null>(null);
  const [stop, setStop] = useState(0);
  const [answered, setAnswered] = useState<{ to: AivResult; as: "approved" | "denied" } | null>(null);
  const answer = answered && answered.to === found ? answered.as : null;
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(null), 1600); return () => clearTimeout(timer); }, [copied]);
  const copy = async (what: string, text: string) => { if (await copyText(text)) setCopied(what); };
  const open = all.find((s) => s.id === openId);
  const tokens = all.reduce((sum, s) => sum + (s.tokens ?? 0), 0), costs = all.reduce((sum, s) => sum + (s.cost ?? 0), 0);

  const panel = (s: AivStep) => {
    const code = typeof s.code === "string" ? { text: s.code } : s.code;
    const block = (name: string, text: string) => <DetailSection title={name} action={<button type="button" className="ax-shell-icon" aria-label={copied === name ? "Copied" : `Copy ${name.toLowerCase()}`} onClick={() => copy(name, text)}><Icon name={copied === name ? "check" : "copy"} size={14} /></button>}><pre className="ax-agent-investigation-text" tabIndex={0} aria-label={name} dir="auto">{text}</pre></DetailSection>;
    return (
      <Detail leading={<PixelMark id={s.agent} color={color(s.agent)} size={32} />} title={s.label} text={`${who(s.agent)?.name ?? "Removed agent"} · ${s.failed ? "Failed" : "Done"}`}>
        <div className="ax-agent-investigation-place" role="img" aria-label={`From ${mmss(s.start)} to ${mmss(s.end)} of ${mmss(total)}`}><i style={{ left: `${(s.start / total) * 100}%`, width: `${((s.end - s.start) / total) * 100}%`, background: s.failed ? "var(--x-red)" : color(s.agent) }} /></div>
        <div className="ax-agent-investigation-ends ax-num" aria-hidden="true"><span>0:00</span><span>{mmss(total)}</span></div>
        {s.error && <p className="ax-agent-investigation-error"><Icon name="alert" size={14} /><span>{s.error}</span></p>}
        {s.detail && <p className="ax-agent-investigation-fact">{s.detail}</p>}
        <DetailSection title="Share of the run"><Facts items={[{ label: "Time", value: <Shared text={took(s)} part={share(s.end - s.start, total)} /> }, { label: "Tokens", value: s.tokens === undefined ? undefined : <Shared text={formatCompact(s.tokens)} part={share(s.tokens, tokens)} /> }, { label: "Cost", value: s.cost === undefined ? undefined : <Shared text={`$${s.cost.toFixed(3)}`} part={share(s.cost, costs)} /> }]} /></DetailSection>
        {s.input && block("Input", s.input)}
        {code && <DetailSection title="Code"><CodeBlock code={code.text} language={code.language} filename={code.filename} wrap /></DetailSection>}
        {s.output && block("Output", s.output)}
      </Detail>
    );
  };
  const area = useWorkArea({ newTab: false, defaultOpen: false, tabs: [{ id: "step", title: "Step", icon: open && !loading ? <PixelMark id={open.agent} color={color(open.agent)} size={14} /> : undefined, content: loading ? <SkeletonDetail label="Loading step" /> : open ? panel(open) : <EmptyState bare tall icon={null} title="No step open" text="Pick one from the list." /> }] });
  const rows = useRef<HTMLOListElement>(null);
  const keys = (e: KeyboardEvent) => {
    const next = /Left|Right/.test(e.key) ? null : moveIndex(e.key, Math.min(stop, all.length - 1), all.length);
    if (next === null) return;
    e.preventDefault(); setStop(next); rows.current?.querySelectorAll<HTMLElement>("li > button")[next]?.focus();
  };
  const toggle = (s: AivStep, i: number) => { setStop(i); if (s.id === openId && area.isOpen) return area.setOpen(false); setOpenId(s.id); area.show("step"); };
  const decide = (as: "approved" | "denied") => { if (!found) return; setAnswered({ to: found, as }); (as === "approved" ? onApprove : onDeny)?.(found); };
  const ready = !loading && all.length > 0;

  return (
    <AppShell active="Activity" nav={agentNav({ Inbox: ready && found?.fix && !answer ? 1 : undefined })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Step" className={cx("ax-agent-investigation", className)}>
      <Styles id="agent-investigation" css={css} />
      <PageHeader title={title} count={[id, when].filter(Boolean).join(" · ") || undefined} actions={<>
        <Button size="sm" variant="ghost" aria-label="Replay" disabled={!ready} icon={<Icon name="refresh" size={14} />} onClick={() => { setAt(reduced ? null : 0); setRound((n) => n + 1); }}><span className="ax-agent-investigation-wide">Replay</span></Button>
        <Button size="sm" variant="secondary" aria-label={copied === "share" ? "Link copied" : "Share"} disabled={loading} icon={<Icon name={copied === "share" ? "check" : "external"} size={14} />} onClick={() => (onShare ? onShare() : copy("share", window.location.href))}><span className="ax-agent-investigation-wide">{copied === "share" ? "Link copied" : "Share"}</span></Button></>} />
      <Page>
        {loading ? <Loading label="Loading run"><div className="ax-agent-investigation-grid"><div className="ax-agent-investigation-card ax-agent-investigation-wideload">{[0, 1, 2, 3].map((i) => <div key={i} style={{ paddingLeft: `${i * 13}%` }}><Skeleton width={`${88 - i * 14}%`} height={22} radius={6} line={48} /></div>)}</div><div className="ax-agent-investigation-card"><SkeletonRows count={6} text={false} /></div><div className="ax-agent-investigation-card ax-agent-investigation-usage"><SkeletonLines count={6} /></div><div className="ax-agent-investigation-card ax-agent-investigation-result"><SkeletonLines count={3} /></div></div></Loading>
          : !all.length ? <EmptyState tall title="The run hasn't started" text="Branches, steps and the result show up here as the agents work." icon={<Icon name="search" />} />
          : <div className="ax-agent-investigation-grid">
            <AgentBranches key={`${round}${reduced}`} className="ax-agent-investigation-branches" title="Timeline" duration={total} startAt={reduced ? total : round ? 0 : undefined} speed={3} onTime={setAt} agents={team.map((a) => ({ ...a }))} tasks={all.map((s) => ({ id: s.id, agent: s.agent, label: s.label, start: s.start, end: s.end, failed: s.failed, tokens: s.tokens }))} />
            <section className="ax-agent-investigation-card" aria-label="Steps">
              <header><h2>Steps</h2><span className="ax-num ax-muted">{all.filter((s) => s.end <= now).length} of {all.length}</span></header>
              <ol ref={rows} className="ax-agent-investigation-steps" onKeyDown={keys}>{all.map((s, i) => { const state = now < s.start ? "next" : now < s.end ? "running" : "done", current = s.id === openId && area.isOpen; return (
                <li key={`${s.id}${i}`}><button type="button" data-state={state} tabIndex={i === Math.min(stop, all.length - 1) ? 0 : -1} aria-expanded={current} onFocus={() => setStop(i)} onClick={() => toggle(s, i)} aria-label={[s.label, who(s.agent)?.name ?? "Removed agent", took(s), s.failed && "failed"].filter(Boolean).join(", ")}>
                  <PixelMark id={s.agent} color={color(s.agent)} size={16} active={state === "running" && !reduced} /><span className="ax-cut ax-agent-investigation-label" title={s.label}>{s.label}</span>
                  {state === "running" ? <Tag tone="blue">Running</Tag> : s.failed && state === "done" ? <Tag tone="red">Failed</Tag> : null}
                  <span className="ax-cut ax-agent-investigation-agent">{who(s.agent)?.name ?? "Removed agent"}</span><span className="ax-num ax-agent-investigation-took">{took(s)}</span>
                </button></li>); })}</ol>
            </section>
            {spent && <Usage usage={spent} team={team} steps={all} color={color} />}
            {found && <section className="ax-agent-investigation-card ax-agent-investigation-result" aria-label="Result">
              <div><h2>What they found</h2><p dir="auto">{found.finding}</p>{found.fix && <><h2>Proposed fix</h2><p dir="auto">{found.fix}</p></>}</div>
              {found.fix && (answer ? <p className="ax-agent-investigation-answer ax-in"><Icon name={answer === "approved" ? "check" : "close"} size={14} />{answer === "approved" ? "Approved" : "Denied"}</p> : <div className="ax-agent-investigation-decide"><Button size="sm" variant="secondary" onClick={() => decide("denied")}>Deny</Button><Button size="sm" variant="primary" onClick={() => decide("approved")}>Approve</Button></div>)}
            </section>}
          </div>}
      </Page>
      <Live>{answer ? `Fix ${answer}` : copied ? "Copied" : ""}</Live>
    </AppShell>
  );
}

const Shared = ({ text, part }: { text: string; part: string }) => <span className="ax-num ax-agent-investigation-shared">{text}<span className="ax-muted">{part}</span></span>;

function Usage({ usage, team, steps, color }: { usage: AivUsage; team: AivAgent[]; steps: AivStep[]; color: (agent: string) => string }) {
  const input = Math.max(0, usage.input ?? 0), cached = clamp(usage.cached ?? 0, 0, input), output = Math.max(0, usage.output ?? 0), sum = input + output;
  const parts = [{ label: "Input", n: input - cached, c: "var(--x-blue)" }, { label: "Cached", n: cached, c: "color-mix(in srgb, var(--x-blue) 35%, var(--x-surface))" }, { label: "Output", n: output, c: "var(--x-purple)" }];
  const own = team.map((a) => ({ a, n: steps.reduce((t, s) => t + (s.agent === a.id ? s.tokens ?? 0 : 0), 0) })).filter((o) => o.n > 0).sort((x, y) => y.n - x.n), most = own.reduce((t, o) => t + o.n, 0);
  const figure = (label: string, value?: string) => value !== undefined && <div key={label}><dt>{label}</dt><dd className="ax-num">{value}</dd></div>;
  return (
    <section className="ax-agent-investigation-card ax-agent-investigation-usage" aria-label="Usage">
      <header>{usage.logo ? <span className="ax-agent-investigation-logo">{usage.logo}</span> : <Mark name={usage.provider ?? usage.model} size={22} />}<div><h2 className="ax-cut" title={usage.model}>{usage.model}</h2>{usage.provider && <p className="ax-muted">{usage.provider}</p>}</div></header>
      <dl className="ax-agent-investigation-figures">{figure("Cost", usage.cost === undefined ? undefined : usage.cost < 1 ? `$${usage.cost.toFixed(3)}` : formatMoney(usage.cost))}{figure("Tokens", sum ? formatCompact(sum) : undefined)}{figure("First token", usage.firstToken === undefined ? undefined : `${Math.round(usage.firstToken)} ms`)}{figure("Speed", usage.speed === undefined ? undefined : `${Math.round(usage.speed)} tok/s`)}</dl>
      {sum > 0 && <><div className="ax-agent-investigation-split" role="img" aria-label={parts.map((p) => `${p.label} ${formatCompact(p.n)}`).join(", ")}>{parts.filter((p) => p.n > 0).map((p) => <i key={p.label} style={{ flexGrow: p.n, background: p.c }} />)}</div>
        <ul className="ax-agent-investigation-key" aria-hidden="true">{parts.map((p) => <li key={p.label}><i style={{ background: p.c }} />{p.label}<span className="ax-num">{formatCompact(p.n)}</span></li>)}</ul></>}
      {own.length > 0 && <ul className="ax-agent-investigation-shares" aria-label="Tokens by agent">{own.map(({ a, n }) => <li key={a.id} style={{ "--c": color(a.id) } as CSSProperties}><span className="ax-cut" title={a.name}>{a.name}</span><span className="ax-agent-investigation-bar" aria-hidden="true"><i style={{ width: `${(n / most) * 100}%` }} /></span><span className="ax-num">{share(n, most)}</span></li>)}</ul>}
    </section>
  );
}

const css = /* css */ `
.ax-agent-investigation .ax-shell-head h1 + * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ax-agent-investigation-grid { display: grid; grid-template-columns: minmax(0, 1fr) 272px; gap: 14px; max-width: 1080px; margin: 0 auto; } .ax-agent-investigation-branches, .ax-agent-investigation-result, .ax-agent-investigation-wideload { grid-column: 1 / -1; }
.ax-agent-investigation-card { display: flex; flex-direction: column; min-width: 0; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); overflow: hidden; } .ax-agent-investigation-wideload, .ax-agent-investigation-card.ax-agent-investigation-usage, .ax-agent-investigation-card.ax-agent-investigation-result { padding: 14px 16px; } .ax-agent-investigation .ax-agent-investigation-card h2 { font-size: 13px; line-height: 20px; font-weight: 600; }
.ax-agent-investigation-card > header { display: flex; align-items: center; justify-content: space-between; padding: 11px 16px 7px; font-size: 12px; } .ax-agent-investigation-usage > header { justify-content: flex-start; gap: 10px; padding: 0; } .ax-agent-investigation-usage > header > div { min-width: 0; } .ax-agent-investigation-usage > header p { line-height: 16px; } .ax-agent-investigation-logo { display: grid; place-items: center; width: 22px; height: 22px; }
.ax-agent-investigation-steps { flex: 1 1 0; min-height: 280px; overflow: hidden auto; padding: 0 6px 6px; }
.ax-agent-investigation-steps button { display: flex; align-items: center; gap: 10px; width: 100%; height: 34px; padding: 0 10px; border-radius: var(--x-r); transition: opacity .25s, background-color .14s; } .ax-agent-investigation-steps button:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-investigation-steps button[aria-expanded="true"] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-investigation-steps button[data-state="next"] { opacity: .5; } .ax-agent-investigation-steps button:focus-visible { outline-offset: -2px; opacity: 1; }
.ax-agent-investigation-label { flex: 1; min-width: 0; text-align: left; } .ax-agent-investigation-agent { width: 76px; font-size: 12px; color: var(--x-muted); text-align: left; } .ax-agent-investigation-took { width: 40px; font-size: 12px; text-align: right; color: var(--x-muted); }
.ax-agent-investigation-figures { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 14px; } .ax-agent-investigation-figures dt { font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-agent-investigation-figures dd { font-size: 16px; line-height: 22px; font-weight: 600; }
.ax-agent-investigation-split { display: flex; gap: 2px; height: 8px; margin-top: 16px; } .ax-agent-investigation-split i { min-width: 3px; border-radius: 2px; } .ax-agent-investigation-key { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 8px; font-size: 12px; } .ax-agent-investigation-key li { display: flex; align-items: center; gap: 6px; } .ax-agent-investigation-key i { width: 8px; height: 8px; border-radius: 2px; } .ax-agent-investigation-key span { color: var(--x-muted); }
.ax-agent-investigation-shares { display: grid; gap: 4px; margin-top: 14px; padding-top: 12px !important; border-top: .5px solid var(--x-border); font-size: 12px; } .ax-agent-investigation-shares li { display: grid; grid-template-columns: 68px 1fr 32px; align-items: center; gap: 10px; line-height: 20px; } .ax-agent-investigation-shares li > :last-child { text-align: right; color: var(--x-muted); } .ax-agent-investigation-bar { height: 4px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-agent-investigation-bar i { display: block; height: 100%; border-radius: inherit; background: var(--c); }
.ax-agent-investigation .ax-agent-investigation-result { flex-direction: row; align-items: flex-end; justify-content: space-between; gap: 24px; } .ax-agent-investigation-result p { max-width: 66ch; } .ax-agent-investigation-result p + h2 { margin-top: 10px; } .ax-agent-investigation-decide { display: flex; flex: none; gap: 6px; } .ax-agent-investigation-answer { display: flex; align-items: center; gap: 6px; flex: none; height: 28px; font-weight: 500; }
.ax-agent-investigation-place { position: relative; height: 10px; margin-top: 18px; border-radius: 3px; background: var(--x-subtle); overflow: hidden; } .ax-agent-investigation-place i { position: absolute; top: 0; bottom: 0; min-width: 3px; border-radius: 3px; } .ax-agent-investigation-ends { display: flex; justify-content: space-between; margin-top: 4px; font-size: 11px; color: var(--x-muted); }
.ax-agent-investigation-shared { display: flex; justify-content: space-between; } .ax-agent-investigation-fact { margin-top: 12px; font-weight: 500; } .ax-agent-investigation-error { display: flex; gap: 8px; margin-top: 12px; padding: 9px 11px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-red) 9%, transparent); } .ax-agent-investigation-error svg { flex: none; margin-top: 3px; color: var(--x-red); }
.ax-agent-investigation .ax-agent-investigation-text { margin: 0; padding: 9px 11px; max-height: 240px; overflow: auto; border-radius: var(--x-r); background: var(--x-subtle); font: inherit; font-size: 12px; line-height: 18px; white-space: pre-wrap; overflow-wrap: anywhere; }
@container ax-shell-main (max-width: 700px) { .ax-agent-investigation-grid { grid-template-columns: minmax(0, 1fr); } .ax-agent-investigation-steps { flex: none; min-height: 0; max-height: 320px; } .ax-agent-investigation-figures { grid-template-columns: repeat(4, auto); } }
@container ax-shell-main (max-width: 480px) { .ax-agent-investigation-wide, .ax-agent-investigation-agent, .ax-agent-investigation .ax-shell-head h1 + * { display: none; } .ax-agent-investigation-figures { grid-template-columns: 1fr 1fr; } .ax-agent-investigation .ax-agent-investigation-result { flex-direction: column; align-items: stretch; gap: 14px; } .ax-agent-investigation-decide > * { flex: 1; } }
@media (pointer: coarse) { .ax-agent-investigation-steps button { height: 40px; } }
`;
