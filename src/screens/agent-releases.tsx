"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "../components/button";
import { clamp, Dot, formatAgo, formatDuration, hash, PixelMark, toneColor, useNow, type Tone } from "../lib/agent";
import { cx, Icon, Live, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, Loading, Page, PageHeader, Skeleton, SkeletonDetail, SkeletonRows, useNotify, useRove, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Releases – a new agent version takes over step by step, next to the one it replaces. Gates say when to hold it back.
 */

export type ArlAgent = { id: string; name: string; /** A tone name or any CSS color */ color?: string };
export type ArlStatus = "canary" | "paused" | "live" | "rolled-back" | "retired";
export type ArlRelease = {
  id: string;
  /** e.g. "v15" */
  version: string;
  summary: string;
  author?: string;
  /** Epoch ms */
  at: number;
  status: ArlStatus;
  /** 0 to 1, the share of runs while it rolls out */
  share?: number;
  changes?: string[];
  /** The prompt line by line: "+ " added, "- " removed, anything else stays */
  diff?: string;
  /** What happened during its rollout */
  steps?: { share: number; /** Epoch ms */ at: number }[];
  /** Why it was rolled back */
  reason?: string;
};
export type ArlMetric = {
  id: string;
  label: string;
  unit: "%" | "s" | "$" | (string & {});
  stable: number;
  canary: number;
  better: "higher" | "lower";
  /** The value the new version may not fall behind */
  gate?: number;
};
export type AgentReleasesScreenProps = {
  /** The page's title */
  title?: string;
  /** The agent */
  agent?: ArlAgent;
  /** Every release, newest first. Left out, a sample whose rollout plays from 5 % to everyone. Pass a stable array (state) */
  releases?: ArlRelease[];
  /** The live version and the new one side by side */
  metrics?: ArlMetric[];
  /** Runs on each version since the rollout started */
  runs?: { stable: number; canary: number };
  /** The steps of a rollout, as shares of the runs */
  stages?: number[];
  /** When the next step comes, epoch ms */
  nextStepAt?: number;
  /** Where now stands, epoch ms; the clock when left out */
  now?: number;
  /** The release open when the screen starts */
  defaultOpen?: string | null;
  /** Promote to the next step, or Finish with share 1 */
  onPromote?: (release: ArlRelease, share: number) => void;
  /** Pause or resume the rollout */
  onPause?: (release: ArlRelease, paused: boolean) => void;
  /** Roll back; the live version serves everyone again */
  onRollback?: (release: ArlRelease) => void;
  /** New release in the bar */
  onNewRelease?: () => void;
  /** Gray rollout, rows and panel */
  loading?: boolean;
  /** No releases yet */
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

const T0 = new Date(2026, 5, 9, 14, 30).getTime(), H = 3_600_000, STEP = 16;
const SAMPLE: ArlRelease[] = [
  { id: "r15", version: "v15", summary: "Answers refund questions without a handoff", author: "Priya Shah", at: T0 - 2 * H, status: "canary", share: 0.05, changes: ["New section in the prompt on refunds", "Tool: look up a payment by email", "Same model as before"], steps: [{ share: 0.05, at: T0 - 2 * H }],
    diff: "  You help customers of Fieldwork with their orders.\n  Answer in the language of the customer.\n- Hand every question about a refund to a person.\n+ Look up the payment first. Refunds up to $50 are yours to give.\n+ Above $50, collect the reason and hand it to a person.\n  Never promise a delivery date." },
  { id: "r14", version: "v14", summary: "Shorter first replies", author: "Alex Morgan", at: T0 - 190 * H, status: "live", changes: ["First reply is at most four sentences", "Lower thinking budget"], steps: [{ share: 0.05, at: T0 - 190 * H }, { share: 0.25, at: T0 - 186 * H }, { share: 0.5, at: T0 - 180 * H }, { share: 1, at: T0 - 172 * H }], diff: "- Explain every step in detail.\n+ Keep the first reply to four sentences.\n+ Offer the details, and give them when asked.\n  Never promise a delivery date." },
  { id: "r13", version: "v13", summary: "Tried a smaller model for simple tickets", author: "Jonas Weber", at: T0 - 260 * H, status: "rolled-back", reason: "Success fell to 88.1 % at 25 % of runs, below the gate of 92 %.", changes: ["Model: Claude Haiku for short tickets"], steps: [{ share: 0.05, at: T0 - 260 * H }, { share: 0.25, at: T0 - 255 * H }, { share: 0, at: T0 - 254 * H }] },
  { id: "r12", version: "v12", summary: "Reads order history before it answers", author: "Alex Morgan", at: T0 - 410 * H, status: "retired", changes: ["Tool: order history"], diff: "+ Check the last five orders before you answer.\n  Never promise a delivery date." },
  { id: "r11", version: "v11", summary: "Moves to Claude Sonnet", author: "Priya Shah", at: T0 - 700 * H, status: "retired", changes: ["Model: Claude Sonnet"] },
];
const METRICS: ArlMetric[] = [{ id: "success", label: "Solved without a person", unit: "%", stable: 93.4, canary: 95.8, better: "higher", gate: 92 }, { id: "csat", label: "Good feedback", unit: "%", stable: 88.2, canary: 89.6, better: "higher", gate: 86 }, { id: "latency", label: "Time to first reply", unit: "s", stable: 2.4, canary: 2.7, better: "lower", gate: 3.2 }, { id: "cost", label: "Cost per ticket", unit: "$", stable: 0.061, canary: 0.066, better: "lower", gate: 0.08 }];
const STATUS: Record<ArlStatus, { label: string; tone: Tone }> = { canary: { label: "Rolling out", tone: "blue" }, paused: { label: "Paused", tone: "amber" }, live: { label: "Live", tone: "green" }, "rolled-back": { label: "Rolled back", tone: "red" }, retired: { label: "Retired", tone: "gray" } };
const statusOf = (r: ArlRelease) => STATUS[r.status] ?? STATUS.retired;
const pct = (n = 0) => `${Math.round(clamp(Number.isFinite(n) ? n : 0, 0, 1) * 100)}%`;
const show = (n: number, unit: string) => (!Number.isFinite(n) ? "–" : unit === "$" ? `$${n.toFixed(Math.abs(n) < 1 ? 3 : 2)}` : unit === "%" ? `${n.toFixed(1)}%` : `${n.toFixed(1)}${unit.length > 1 ? " " : ""}${unit}`);
const failed = (m: ArlMetric) => m.gate !== undefined && Number.isFinite(m.canary) && (m.better === "higher" ? m.canary < m.gate : m.canary > m.gate);
const ago = (at: number, now: number) => { const a = formatAgo(at, now); return a === "now" ? "just now" : /^\d/.test(a) ? `${a} ago` : a; };

export function AgentReleasesScreen({ title = "Releases", agent = { id: "support", name: "Support agent", color: "blue" }, releases, metrics, runs, stages = [0.05, 0.25, 0.5, 1], nextStepAt, now: nowProp, defaultOpen = "r15", onPromote, onPause, onRollback, onNewRelease, loading, empty, workspace, user, onNavigate, className }: AgentReleasesScreenProps) {
  const notify = useNotify();
  const sample = !releases, source = releases ?? SAMPLE;
  const [seen, setSeen] = useState(source);
  const [list, setList] = useState(source);
  if (seen !== source) { setSeen(source); setList(source); }
  const all = empty ? [] : list;
  const rolling = all.find((r) => r.status === "canary" || r.status === "paused"), stable = all.find((r) => r.status === "live");
  const running = rolling?.status === "canary" && !loading;
  const real = useNow(!sample && nowProp === undefined && !loading);
  const [tick, setTick] = useState(0);
  const [stepped, setStepped] = useState(0);
  const [counted, setCounted] = useState({ stable: 18_240, canary: 960 });
  const now = nowProp ?? (sample ? T0 + tick * 1000 : real);
  const steps = [...new Set(stages.filter((s) => s > 0 && s < 1))].sort((a, b) => a - b).concat(1);
  const next = steps.find((s) => s > (rolling?.share ?? 0) + 1e-9) ?? 1;

  const move = (release: ArlRelease, share: number) => {
    setStepped(tick);
    setList((l) => l.map((r) => (r.id === release.id ? { ...r, status: share >= 1 ? "live" : "canary", share: share >= 1 ? undefined : share, steps: [...(r.steps ?? []), { share, at: now }] } : r.status === "live" && share >= 1 ? { ...r, status: "retired" } : r)));
  };
  useEffect(() => {
    if (!sample || !running) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [sample, running]);
  // The sample goes on by itself
  const last = useRef(0);
  useEffect(() => {
    if (!sample || !rolling || !tick || last.current === tick) return;
    last.current = tick;
    const share = rolling.share ?? 0;
    setCounted((c) => ({ stable: c.stable + Math.round(90 * (1 - share)), canary: c.canary + Math.round(90 * share) }));
    if (tick - stepped >= STEP) move(rolling, next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample, tick]);

  const count = runs ?? (sample ? counted : undefined), stepAt = nextStepAt ?? (sample ? T0 + (stepped + STEP) * 1000 : undefined);
  // The fewer runs, the more the sample's numbers move
  const measured = metrics ?? (sample ? METRICS.map((m, i) => ({ ...m, canary: m.canary + (((hash(`${m.id}${Math.floor(tick / 2)}`) % 200) / 100 - 1) * m.canary * (i > 1 ? 0.7 : 0.25)) / Math.sqrt(counted.canary / 20) })) : []);
  const broken = rolling ? measured.filter(failed) : [];

  const promote = (r: ArlRelease) => { move(r, next); notify(next >= 1 ? `${r.version} is live for everyone` : `${r.version} now takes ${pct(next)} of runs`, { kind: "success" }); onPromote?.(r, next); };
  const pause = (r: ArlRelease) => { const paused = r.status !== "paused"; setStepped(tick); setList((l) => l.map((x) => (x.id === r.id ? { ...x, status: paused ? "paused" : "canary" } : x))); onPause?.(r, paused); };
  const rollback = (r: ArlRelease) => {
    setList((l) => l.map((x) => (x.id === r.id ? { ...x, status: "rolled-back", share: 0, reason: x.reason ?? "Rolled back by hand.", steps: [...(x.steps ?? []), { share: 0, at: now }] } : x)));
    notify(`${r.version} was rolled back`, { description: stable && `${stable.version} serves everyone again.` }); onRollback?.(r);
  };

  const [openId, setOpenId] = useState(defaultOpen);
  const open = all.find((r) => r.id === openId);
  const area = useWorkArea({
    newTab: false, defaultOpen: !!loading || !!open,
    tabs: [{ id: "release", title: open && !loading ? open.version : "Release", icon: "flow", content: loading ? <SkeletonDetail label="Loading release" /> : open ? <ReleasePanel release={open} now={now} /> : <EmptyState bare tall icon={null} title="No release open" text="Pick one to see what changed in its prompt." /> }],
  });
  const ul = useRef<HTMLUListElement>(null);
  const rove = useRove(ul, "y");
  const toggle = (r: ArlRelease) => { if (r.id === openId && area.isOpen) return area.setOpen(false); setOpenId(r.id); area.show("release"); };

  return (
    <AppShell active="Agents" nav={agentNav({ Inbox: 5 })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} notify={notify} workArea={area} panelTitle="Release" className={cx("ax-agent-releases", className)}>
      <Styles id="agent-releases" css={css} />
      <PageHeader title={title} count={loading ? undefined : all.length} actions={<Button size="sm" variant="primary" aria-label="New release" disabled={loading} icon={<Icon name="plus" size={14} />} onClick={onNewRelease}><span className="ax-agent-releases-wide">New release</span></Button>}><span className="ax-agent-releases-agent"><PixelMark id={agent.id} color={agent.color} size={14} active={running} /><span className="ax-cut">{agent.name}</span></span></PageHeader>
      <Page width={860}>
        {loading ? <Loading label="Loading releases"><Skeleton width={220} height={12} line={28} /><Skeleton width="100%" height={12} radius={6} /><div style={{ margin: "30px 0" }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} width={`${90 - i * 7}%`} height={10} line={38} />)}</div><SkeletonRows count={5} /></Loading>
          : !all.length ? <EmptyState title="No releases yet" text="Ship a change to a few runs first, and widen it while the numbers hold." icon={<Icon name="up" />} action={onNewRelease && <Button size="sm" variant="secondary" onClick={onNewRelease}>New release</Button>} />
          : <>
            {rolling ? (
              <section className="ax-agent-releases-rollout" aria-label={`Rollout of ${rolling.version}`}>
                <div className="ax-agent-releases-top"><div><h2>{rolling.version} {rolling.status === "paused" ? "is paused at" : "takes"} {pct(rolling.share)} of runs</h2><p className="ax-num">{rolling.status === "paused" ? "No further steps until you resume" : stepAt ? <>{next >= 1 ? "Everyone" : pct(next)} in {formatDuration(Math.max(0, stepAt - now))}</> : `Next step: ${next >= 1 ? "everyone" : pct(next)}`}</p></div>
                  <div className="ax-agent-releases-acts"><Button size="sm" variant="ghost" onClick={() => rollback(rolling)}>Roll back</Button><Button size="sm" variant="secondary" onClick={() => pause(rolling)}>{rolling.status === "paused" ? "Resume" : "Pause"}</Button><Button size="sm" variant="primary" onClick={() => promote(rolling)}>{next >= 1 ? "Finish" : `Promote to ${pct(next)}`}</Button></div></div>
                <div className="ax-agent-releases-bar" role="img" aria-label={`${pct(rolling.share)} of runs on ${rolling.version}, the rest on ${stable?.version ?? "the live version"}`} data-live={running || undefined} style={{ "--c": toneColor(rolling.status === "paused" ? "amber" : agent.color ?? "blue") } as CSSProperties}><i style={{ width: pct(rolling.share) }} />{steps.slice(0, -1).map((s) => <s key={s} style={{ left: pct(s) }} />)}</div>
                <div className="ax-agent-releases-marks ax-num" aria-hidden="true">{steps.map((s) => <span key={s} data-done={(rolling.share ?? 0) >= s || undefined} style={{ left: pct(s) }}>{pct(s)}</span>)}</div>
                {broken.length > 0 && <p className="ax-agent-releases-broken"><Icon name="alert" size={14} /><span>{broken.map((m) => m.label).join(", ")} {broken.length === 1 ? "is" : "are"} past the gate. Pause or roll back.</span></p>}
              </section>
            ) : <p className="ax-agent-releases-calm"><Icon name="check" size={14} />{stable ? `${stable.version} serves every run. Nothing is rolling out.` : "Nothing is rolling out."}</p>}
            {rolling && measured.length > 0 && (
              <table className="ax-agent-releases-table"><thead><tr><th scope="col">Since the rollout started</th><th scope="col">{stable?.version ?? "Live"}{count && <small className="ax-num">{count.stable.toLocaleString("en-US")} runs</small>}</th><th scope="col">{rolling.version}{count && <small className="ax-num">{count.canary.toLocaleString("en-US")} runs</small>}</th><th scope="col">Change</th><th scope="col" data-col="gate">Gate</th></tr></thead>
                <tbody>{measured.map((m) => {
                  const by = m.stable ? (m.canary - m.stable) / Math.abs(m.stable) : 0, good = m.better === "higher" ? by >= 0 : by <= 0, bad = failed(m);
                  return <tr key={m.id}><th scope="row">{m.label}</th><td className="ax-num">{show(m.stable, m.unit)}</td><td className="ax-num"><b>{show(m.canary, m.unit)}</b></td><td className="ax-num" data-good={good || undefined}>{by > 0 ? "+" : by < 0 ? "−" : ""}{Math.abs(by * 100).toFixed(1)}%<span className="ax-sr">{good ? " better" : " worse"}</span></td><td data-col="gate" data-bad={bad || undefined}><span>{m.gate === undefined ? "–" : <><Icon name={bad ? "alert" : "check"} size={13} />{bad ? "Past" : m.better === "higher" ? "Over" : "Under"} {show(m.gate, m.unit)}</>}</span></td></tr>;
                })}</tbody></table>
            )}
            <h2 className="ax-agent-releases-title">All releases</h2>
            <ul ref={ul} aria-label="Releases" onKeyDown={rove}>{all.map((r, i) => {
              const s = statusOf(r), current = r.id === openId && area.isOpen;
              return <li key={`${r.id}:${i}`}><button type="button" data-rove className="ax-agent-releases-row" aria-current={current ? "true" : undefined} aria-label={[r.version, r.summary, s.label, r.author, ago(r.at, now)].filter(Boolean).join(", ")} onClick={() => toggle(r)}><b className="ax-num">{r.version}</b><span className="ax-agent-releases-sum ax-cut" title={r.summary}>{r.summary}</span><span className="ax-agent-releases-state"><Dot tone={s.tone} size={6} />{s.label}{r.status === "canary" && r.share !== undefined && ` ${pct(r.share)}`}</span><span className="ax-agent-releases-author ax-cut">{r.author}</span><time className="ax-num">{formatAgo(r.at, now)}</time></button></li>;
            })}</ul>
          </>}
      </Page>
      <Live>{broken.length ? `${broken.map((m) => m.label).join(", ")} past the gate` : ""}</Live>
    </AppShell>
  );
}

function ReleasePanel({ release: r, now }: { release: ArlRelease; now: number }) {
  const s = statusOf(r), lines = r.diff?.split("\n") ?? [];
  return (
    <Detail title={`${r.version}: ${r.summary}`} text={[r.author, ago(r.at, now)].filter(Boolean).join(" · ")}>
      <p className="ax-agent-releases-state ax-agent-releases-big"><Dot tone={s.tone} />{s.label}{(r.status === "canary" || r.status === "paused") && <span className="ax-muted">at {pct(r.share)} of runs</span>}</p>
      {r.reason && <DetailSection title="Why it was rolled back"><p>{r.reason}</p></DetailSection>}
      <DetailSection title="What changed">{r.changes?.length ? <ul className="ax-agent-releases-changes">{r.changes.map((c, i) => <li key={i}>{c}</li>)}</ul> : <p className="ax-muted">Nothing written down</p>}</DetailSection>
      <DetailSection title="Prompt" action={lines.length > 0 && <span className="ax-agent-releases-stat ax-num" aria-hidden="true"><b>+{lines.filter((l) => l.startsWith("+")).length}</b> <i>−{lines.filter((l) => l.startsWith("-")).length}</i></span>}>
        {lines.length ? <div className="ax-agent-releases-diff">{lines.map((l, i) => { const kind = l.startsWith("+") ? "add" : l.startsWith("-") ? "del" : undefined; return <p key={i} data-kind={kind} dir="auto"><span aria-hidden="true">{kind === "add" ? "+" : kind === "del" ? "−" : ""}</span>{kind && <span className="ax-sr">{kind === "add" ? "Added: " : "Removed: "}</span>}{l.replace(/^[+\- ] ?/, "")}</p>; })}</div> : <p className="ax-muted">The prompt stayed the same</p>}
      </DetailSection>
      {!!r.steps?.length && <DetailSection title="Rollout"><Facts items={r.steps.map((x) => ({ label: x.share <= 0 ? "Rolled back" : x.share >= 1 ? "Everyone" : pct(x.share), value: <span className="ax-num ax-muted">{ago(x.at, now)}</span> }))} /></DetailSection>}
    </Detail>
  );
}

const css = /* css */ `
.ax-agent-releases-agent { display: inline-flex; align-items: center; gap: 7px; min-width: 0; margin-left: 6px; font-size: 12px; color: var(--x-muted); }
.ax-agent-releases-rollout { padding: 6px 4px 0; } .ax-agent-releases-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px 16px; flex-wrap: wrap; } .ax-agent-releases-top h2 { font-size: 15px; line-height: 22px; font-weight: 600; } .ax-agent-releases-top p { font-size: 12px; color: var(--x-muted); } .ax-agent-releases-acts { display: flex; gap: 6px; }
.ax-agent-releases-bar { position: relative; height: 12px; margin-top: 16px; border-radius: 6px; background: var(--x-subtle); } .ax-agent-releases-bar > i { position: absolute; inset: 0 auto 0 0; min-width: 8px; border-radius: inherit; overflow: hidden; background: var(--c); transition: width .9s var(--x-ease); } .ax-agent-releases-bar > s { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--x-surface); }
.ax-agent-releases-bar[data-live] > i { box-shadow: 0 0 10px color-mix(in srgb, var(--c) 55%, transparent); } .ax-agent-releases-bar[data-live] > i::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgb(255 255 255 / .5), transparent) 0 0 / 60% 100% no-repeat; animation: ax-agent-releases-sheen 2.2s linear infinite; }
.ax-agent-releases-marks { position: relative; height: 18px; margin-top: 5px; font-size: 11px; color: var(--x-faint); } .ax-agent-releases-marks span { position: absolute; transform: translateX(-50%); } .ax-agent-releases-marks span:last-child { transform: translateX(-100%); } .ax-agent-releases-marks span[data-done] { color: var(--x-ink); }
.ax-agent-releases-broken { display: flex; gap: 8px; margin-top: 10px; padding: 9px 12px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-red) 9%, transparent); } .ax-agent-releases-broken svg { flex: none; margin-top: 3px; color: var(--x-red); }
.ax-agent-releases-calm { display: flex; align-items: center; gap: 8px; padding: 8px 4px; } .ax-agent-releases-calm svg { color: var(--x-green); }
.ax-agent-releases-table { width: 100%; margin-top: 18px; border-collapse: collapse; text-align: right; } .ax-agent-releases-table th { font-weight: 400; } .ax-agent-releases-table thead th { padding: 0 8px 6px; vertical-align: top; font-size: 12px; color: var(--x-muted); white-space: nowrap; } .ax-agent-releases-table thead small { display: block; font-size: 11px; line-height: 15px; color: var(--x-faint); } .ax-agent-releases-table :is(th, td):first-child { padding-left: 4px; text-align: left; } .ax-agent-releases-table tbody :is(th, td) { height: 38px; padding: 0 8px; border-top: .5px solid var(--x-border); white-space: nowrap; } .ax-agent-releases-table tbody th { white-space: normal; } .ax-agent-releases-table b { font-weight: 600; }
.ax-agent-releases-table td:nth-child(4) { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); } .ax-agent-releases-table td[data-good] { color: color-mix(in srgb, var(--x-green) 78%, var(--x-ink)); } .ax-agent-releases-table [data-col="gate"] { width: 116px; } .ax-agent-releases-table [data-col="gate"] span { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--x-muted); } .ax-agent-releases-table [data-bad] span { color: var(--x-red); font-weight: 500; }
.ax-agent-releases-title { margin: 28px 0 6px 4px; font-size: 13px; font-weight: 600; }
.ax-agent-releases li + li > .ax-agent-releases-row::before { content: ""; position: absolute; inset: 0 4px auto; border-top: .5px solid var(--x-border); } .ax-agent-releases-row { position: relative; display: flex; align-items: center; gap: 14px; width: 100%; min-height: 42px; padding: 0 8px 0 4px; border-radius: var(--x-r); } .ax-agent-releases-row:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-releases-row[aria-current] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-releases .ax-agent-releases-row:focus-visible { outline-offset: -2px; } .ax-agent-releases-row > b { flex: none; width: 32px; font-weight: 600; } .ax-agent-releases-sum { flex: 1; } .ax-agent-releases-row time { flex: none; width: 48px; text-align: right; font-size: 12px; color: var(--x-muted); } .ax-agent-releases-author { flex: none; width: 92px; font-size: 12px; color: var(--x-muted); }
.ax-agent-releases-state { display: inline-flex; align-items: center; gap: 7px; flex: none; width: 118px; font-size: 12px; white-space: nowrap; } .ax-agent-releases-big { width: auto; margin-top: 14px; font-size: 13px; }
.ax-agent-releases-changes { display: grid; gap: 4px; } .ax-agent-releases-changes li { position: relative; padding-left: 14px; } .ax-agent-releases-changes li::before { content: ""; position: absolute; left: 2px; top: 9px; width: 4px; height: 4px; border-radius: 50%; background: var(--x-faint); }
.ax-agent-releases-diff { border-radius: var(--x-r); overflow: hidden; box-shadow: 0 0 0 .5px var(--x-border); font: 12px/18px var(--x-mono); } .ax-agent-releases-diff p { position: relative; padding: 3px 10px 3px 26px; overflow-wrap: anywhere; color: var(--x-muted); } .ax-agent-releases-diff p > span:first-child { position: absolute; left: 10px; } .ax-agent-releases-diff [data-kind="add"] { color: var(--x-ink); background: color-mix(in srgb, var(--x-green) 13%, transparent); } .ax-agent-releases-diff [data-kind="del"] { color: var(--x-ink); background: color-mix(in srgb, var(--x-red) 11%, transparent); }
.ax-agent-releases-stat { font-size: 12px; } .ax-agent-releases-stat b { font-weight: 500; color: var(--x-green); } .ax-agent-releases-stat i { font-style: normal; color: var(--x-red); }
@keyframes ax-agent-releases-sheen { from { background-position: -150% 0; } to { background-position: 250% 0; } }
@container ax-shell-main (max-width: 700px) { .ax-agent-releases-author { display: none; } }
@container ax-shell-main (max-width: 520px) { .ax-agent-releases-table [data-col="gate"] { display: none; } }
@container ax-shell-main (max-width: 480px) { .ax-agent-releases-wide, .ax-agent-releases-agent { display: none; } .ax-agent-releases-acts { width: 100%; } .ax-agent-releases-acts > * { flex: 1; } .ax-agent-releases-table thead th { white-space: normal; } .ax-agent-releases-row { flex-wrap: wrap; gap: 0 10px; padding-block: 7px; } .ax-agent-releases-sum { flex-basis: calc(100% - 50px); } .ax-agent-releases-row .ax-agent-releases-state { width: auto; margin-left: 42px; color: var(--x-muted); } .ax-agent-releases-row time { width: auto; } }
`;
