"use client";

import { useEffect, useRef, useState } from "react";
import { ApprovalCard } from "../components/approval-card";
import { Button } from "../components/button";
import { InlineDiff } from "../components/inline-diff";
import { ToolCallCard } from "../components/tool-call-card";
import { AgentStyles, formatDuration, PixelMark, Tag } from "../lib/agent";
import { cx, Icon, Live, Styles, useLatest, type IconName } from "../lib/core";
import { AppShell, agentNav, EmptyState, FileGlyph, Loading, Page, Skeleton, useNotify, useWorkArea, type ShellArtifact, type ShellUser } from "../lib/shell";

/*
 * AI Chat / Run – one run of an agent on its own: the plan with every tool call, the approval it waits on, the text it
 * wrote and its files. Built in is a simulation; with autoRun off the steps' own status is shown.
 */

export type RunStep = {
  id: string;
  title: string;
  /** One line under the title */
  detail?: string;
  /** App or tool it works with */
  tool?: string;
  /** Tool calls, in order */
  calls?: { name: string; summary: string; icon?: IconName; args?: unknown; result?: unknown; /** In ms */ duration: number }[];
  /** The run waits here for a yes before the calls */
  approval?: { title: string; description?: string; risk?: "low" | "medium" | "high"; details?: { label: string; value: string }[] };
  /** Where it stands. Used with autoRun off; the simulation sets its own */
  status?: "queued" | "running" | "waiting" | "done" | "stopped";
};
export type AgentRunScreenProps = {
  /** Goal of the run, in the header and above the plan */
  title?: string;
  /** The plan. Pass a stable array (state) */
  steps?: RunStep[];
  /** Text the agent wrote, as an inline diff in the work area */
  draft?: { original: string; suggested: string; label?: string };
  /** What the run wrote and pulled, by file name. Pass a stable object */
  files?: Record<string, ShellArtifact>;
  /** Name of the agent */
  agent?: string;
  /** Plays the built-in simulation; turn it off to drive the steps through their status */
  autoRun?: boolean;
  /** An approval was given; the run carries on */
  onApprove?: (stepId: string) => void;
  /** An approval was denied; the run stops at that step */
  onDeny?: (stepId: string) => void;
  /** Stop run was pressed */
  onStop?: () => void;
  /** Every step is done */
  onDone?: () => void;
  /** Called with the label of a sidebar item; New run in the empty state calls it with "Thread" */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray placeholders; the simulation and the clock wait. Wins over empty */
  loading?: boolean;
  /** No run yet */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

export const defaultRunSteps: RunStep[] = [
  { id: "numbers", title: "Pull the Q3 numbers", detail: "Revenue, costs and headcount", tool: "Stripe", calls: [{ name: "query_revenue", summary: "Read revenue from July to September", icon: "search", args: { from: "2026-07-01", to: "2026-09-30" }, result: { revenue: 1242000, change: 0.142 }, duration: 1400 }, { name: "read_sheet", summary: "Read costs and headcount from the plan", icon: "file", args: { file: "Plan 2026", tab: "Q3" }, result: { costs: 968000, headcount: 34 }, duration: 900 }] },
  { id: "compare", title: "Compare with the plan", detail: "Find what is off by more than 5%", tool: "Spreadsheet", calls: [{ name: "run_formula", summary: "Compared 42 lines with the plan", icon: "list", args: { threshold: 0.05 }, result: "3 lines are off: Ads +14%, Travel −22%, Hiring −9%", duration: 1100 }] },
  { id: "write", title: "Update the board memo", detail: "Only the parts that changed", tool: "Documents", calls: [{ name: "edit_document", summary: "Rewrote two paragraphs of the memo", icon: "pencil", args: { file: "Board memo.md" }, result: "2 paragraphs changed", duration: 1900 }] },
  { id: "send", title: "Send it to the board", detail: "Five people, by mail", tool: "Gmail", approval: { title: "Send the board update", description: "The memo and the numbers go to five people outside the company.", risk: "medium", details: [{ label: "To", value: "board@acme.example, 5 people" }, { label: "Subject", value: "Q3 board update" }, { label: "Attached", value: "Board memo.md, Q3 numbers.xlsx" }] }, calls: [{ name: "send_email", summary: "Sent the update to five people", icon: "external", args: { to: "board@acme.example", subject: "Q3 board update" }, result: { sent: 5 }, duration: 800 }] },
  { id: "file", title: "File everything", detail: "In the Board folder", tool: "Drive", calls: [{ name: "move_files", summary: "Put two files into Board / 2026 / Q3", icon: "folder", args: { folder: "Board/2026/Q3" }, result: { moved: 2 }, duration: 600 }] },
];
export const defaultRunDraft = {
  label: "Board memo, Q3",
  original: "Revenue grew 9% in the quarter, in line with the plan. We expect to hire six people before the end of the year. Ad spend stayed on budget.",
  suggested: "Revenue grew 14.2% in the quarter, well above the plan. We expect to hire four people before the end of the year. Ad spend was 14% over budget because the autumn campaign started early.",
};
export const defaultRunFiles: Record<string, ShellArtifact> = {
  "Board memo.md": { updated: "Just now", doc: { title: "Q3 board update", paragraphs: ["Revenue grew 14.2% in the quarter, well above the plan. We expect to hire four people before the end of the year.", "Ad spend was 14% over budget because the autumn campaign started early."], bullets: ["Revenue: $1.24M", "Costs: $968K", "People: 34"] } },
  "Q3 numbers.xlsx": { updated: "Just now", table: [["Line", "Plan", "Actual", "Off by"], ["Revenue", "1180000", "1242000", "=C2/B2-1"], ["Ads", "96000", "109400", "=C3/B3-1"], ["Travel", "18000", "14000", "=C4/B4-1"], ["Hiring", "44000", "40000", "=C5/B5-1"]], sheet: { widths: { 0: 110 }, styles: Object.fromEntries([1, 2, 3, 4].flatMap((r) => [[`${r}:1`, { format: "currency" as const }], [`${r}:2`, { format: "currency" as const }], [`${r}:3`, { format: "percent" as const }]])) } },
  "compare.sql": { updated: "1 min ago", code: "select line, plan, actual, actual / plan - 1 as off_by\nfrom q3\nwhere abs(actual / plan - 1) > 0.05\norder by abs(actual / plan - 1) desc;" },
};
const KINDS = { queued: ["Next", "gray"], running: ["Running", "blue"], waiting: ["Needs you", "amber"], done: ["Done", "green"], stopped: ["Stopped", "red"] } as const;
type Kind = keyof typeof KINDS;

export function AgentRunScreen({ title = "Prepare the Q3 board update", steps = defaultRunSteps, draft = defaultRunDraft, files = defaultRunFiles, agent = "Board prep", autoRun = true, onApprove, onDeny, onStop, onDone, onNavigate, workspace = "Acme", user = { name: "Alex Morgan" }, loading, empty, className }: AgentRunScreenProps) {
  const notify = useNotify();
  const off = loading || empty || !steps.length;
  // Where the simulation is: the step and the call in it that works
  const [pos, setPos] = useState({ step: 0, call: 0 });
  const [halted, setHalted] = useState<"stopped" | "denied" | null>(null);
  const [allowed, setAllowed] = useState<string[]>([]);
  const [denied, setDenied] = useState<string[]>([]);
  const [seen, setSeen] = useState(steps);
  const [seconds, setSeconds] = useState(0);
  const [reviewed, setReviewed] = useState(false);
  const restart = () => { setPos({ step: 0, call: 0 }); setHalted(null); setAllowed([]); setDenied([]); setSeconds(0); setReviewed(false); };
  if (seen !== steps) { setSeen(steps); if (autoRun) restart(); }

  const step = steps[pos.step], gate = autoRun && !!step?.approval && !allowed.includes(step.id);
  const kindOf = (s: RunStep, i: number): Kind => {
    if (denied.includes(s.id)) return "stopped";
    if (!autoRun) return s.status === "waiting" && allowed.includes(s.id) ? "running" : halted && (s.status === "running" || s.status === "waiting") ? "stopped" : s.status ?? "queued";
    return i < pos.step ? "done" : i > pos.step ? "queued" : halted ? "stopped" : gate ? "waiting" : "running";
  };
  const kinds = off ? [] : steps.map(kindOf), current = kinds.findIndex((k) => k !== "done" && k !== "queued");
  const waiting = kinds.indexOf("waiting"), working = kinds.includes("running"), done = kinds.length > 0 && kinds.every((k) => k === "done"), count = kinds.filter((k) => k === "done").length;
  const state: Kind = done ? "done" : kinds.includes("stopped") || halted ? "stopped" : waiting >= 0 ? "waiting" : working ? "running" : "queued";
  const finished = useLatest(onDone), told = useRef(false);
  useEffect(() => { if (!done) told.current = false; else if (!told.current) { told.current = true; finished.current?.(); } }, [done, finished]);

  const call = step?.calls?.[pos.call];
  useEffect(() => {
    if (off || !autoRun || halted || gate || !step) return;
    const timer = setTimeout(() => setPos((p) => (step.calls && p.call < step.calls.length - 1 ? { step: p.step, call: p.call + 1 } : { step: p.step + 1, call: 0 })), Math.min(2400, Math.max(300, call?.duration ?? 600)));
    return () => clearTimeout(timer);
  }, [off, autoRun, halted, gate, step, call, pos]);
  const ticking = !off && state === "running";
  useEffect(() => { if (!ticking) return; const timer = setInterval(() => setSeconds((s) => s + 1), 1000); return () => clearInterval(timer); }, [ticking]);

  const approve = (s: RunStep) => { setAllowed((l) => [...l, s.id]); onApprove?.(s.id); };
  const deny = (s: RunStep) => { setDenied((l) => [...l, s.id]); setHalted("denied"); onDeny?.(s.id); notify("Run stopped", { description: `“${s.title}” was denied. Nothing was sent.` }); };
  const stop = () => { setHalted("stopped"); onStop?.(); };
  const asks = waiting >= 0 ? steps[waiting] : undefined, open = off ? 0 : (asks ? 1 : 0) + (draft && !reviewed ? 1 : 0);
  const names = Object.keys(files);
  const area = useWorkArea({ artifacts: off ? {} : files, newTab: false, tabs: [{ id: "input", title: "Needs your input", icon: "bell", count: open || undefined, content: (
    <div className="ax-agent-run-input">
      {loading ? <Loading label="Loading what needs you"><Skeleton height={168} radius={10} /><Skeleton height={148} radius={10} style={{ marginTop: 16 }} />{[62, 74, 50].map((w) => <Skeleton key={w} width={`${w}%`} height={10} line={34} />)}</Loading> : off ? <EmptyState bare icon={null} title="Nothing needs you" text="Approvals and drafts show up here while an agent works." /> : <>
        {asks?.approval ? <ApprovalCard key={asks.id} title={asks.approval.title} description={asks.approval.description} risk={asks.approval.risk} details={asks.approval.details} shortcuts onApprove={() => approve(asks)} onDeny={() => deny(asks)} />
          : <p className="ax-agent-run-calm"><Icon name={state === "stopped" ? "stop" : "check"} size={14} />{done ? "The run is done." : state === "stopped" ? "The run was stopped." : "No approval is waiting."}</p>}
        {draft && <section aria-label="Draft"><h3>Draft</h3><InlineDiff original={draft.original} suggested={draft.suggested} label={draft.label} onChange={() => setReviewed(false)} onDone={() => setReviewed(true)} /></section>}
        <section aria-label="Files"><h3>Files</h3>{names.length ? <ul className="ax-agent-run-files">{names.map((n) => <li key={n}><button type="button" onClick={() => area.open(n)}><FileGlyph name={n} /><span className="ax-cut" title={n}>{n}</span><small>{files[n].updated}</small></button></li>)}</ul> : <p className="ax-muted">No files yet</p>}</section>
      </>}
    </div>
  ) }] });

  return (
    <AppShell active="Tasks" nav={agentNav({ Inbox: open || undefined })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Run" panelWidth={{ default: 384, min: 300, max: 640 }} notify={notify} className={cx("ax-agent-run", className)}
      header={{ title: off ? "Run" : title, actions: off ? undefined : <><Tag tone={KINDS[state][1]}>{KINDS[state][0]}</Tag>{(state === "running" || state === "waiting") ? <Button size="sm" variant="secondary" aria-label="Stop run" icon={<Icon name="stop" size={12} />} onClick={stop}><span className="ax-agent-run-wide">Stop run</span></Button> : autoRun && (done || halted) ? <Button size="sm" variant="secondary" aria-label="Run again" icon={<Icon name="refresh" size={13} />} onClick={restart}><span className="ax-agent-run-wide">Run again</span></Button> : null}</> }}>
      <Styles id="agent-run" css={css} />
      <AgentStyles />
      <Page width={720}>
        {loading ? <Loading label="Loading the run"><Skeleton width="58%" height={18} line={30} /><div className="ax-agent-run-gray">{[60, 74, 52].map((w) => <Skeleton key={w} width={w} height={9} />)}</div>{[46, 38, 52, 34, 42].map((w) => <div key={w} className="ax-agent-run-ghost"><Skeleton width={20} height={20} radius={10} /><div><Skeleton width={`${w}%`} height={10} line={20} /><Skeleton height={44} radius={9} /></div></div>)}</Loading>
          : off ? <EmptyState title="No runs yet" text="Give an agent a goal in a chat. Its plan and everything it does show up here." icon={<Icon name="bolt" size={18} />} action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.("Thread")}>New run</Button>} /> : (
          <>
            <header className="ax-agent-run-head"><PixelMark id={agent} size={34} active={working} /><div><h1>{title}</h1><dl><div><dt>Agent</dt><dd>{agent}</dd></div><div><dt>Worked for</dt><dd className="ax-num">{formatDuration(seconds * 1000)}</dd></div><div><dt>Steps</dt><dd className="ax-num">{count} of {steps.length}</dd></div></dl></div></header>
            <div className="ax-agent-run-bar" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={count}><i style={{ width: `${(count / steps.length) * 100}%` }} data-state={state} /></div>
            <ol className="ax-agent-run-plan" aria-label="Plan">{steps.map((s, i) => { const kind = kinds[i], started = (s.calls ?? []).filter((_, k) => kind === "done" || (kind === "running" && (!autoRun || k <= pos.call)) || (autoRun && kind === "stopped" && !denied.includes(s.id) && k < pos.call)); return (
              <li key={s.id} data-kind={kind} aria-current={i === current ? "step" : undefined}>
                <span className="ax-agent-run-mark">{kind === "done" ? <Icon name="check" size={12} strokeWidth={2.400} /> : kind === "running" ? <PixelMark id={s.id} color="blue" size={12} active /> : kind === "waiting" ? <Icon name="shield" size={12} /> : kind === "stopped" ? <Icon name="close" size={11} strokeWidth={2.400} /> : <span className="ax-num">{i + 1}</span>}</span>
                <div>
                  <p><b>{s.title}</b><span className="ax-sr">, {KINDS[kind][0]}</span>{s.tool && <span className="ax-muted">{s.tool}</span>}</p>
                  {s.detail && <p className={cx("ax-muted", kind === "running" && "ax-shimmer")}>{s.detail}</p>}
                  {kind === "waiting" && <p className="ax-agent-run-wait"><span>Waits for your approval</span><Button size="sm" variant="secondary" onClick={() => area.show("input")}>Review</Button></p>}
                  {denied.includes(s.id) && <p className="ax-agent-run-wait"><span>You denied this step</span></p>}
                  {started.length > 0 && <div className="ax-agent-run-calls">{started.map((c, k) => { const live = autoRun && kind === "running" && k === pos.call; return <ToolCallCard key={`${c.name}${k}`} name={c.name} summary={c.summary} icon={<Icon name={c.icon ?? "bolt"} size={14} />} status={live || (!autoRun && kind === "running" && c.result === undefined) ? "running" : "success"} args={c.args} result={live ? undefined : c.result} duration={live ? undefined : c.duration} />; })}</div>}
                </div>
              </li>
            ); })}</ol>
          </>
        )}
      </Page>
      <Live>{off ? "" : done ? "The run is done" : state === "stopped" ? "The run was stopped" : asks ? `Needs your approval: ${asks.approval?.title ?? asks.title}` : current >= 0 ? `Step ${current + 1} of ${steps.length}, ${steps[current].title}` : ""}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-agent-run-head { display: flex; align-items: flex-start; gap: 14px; padding-top: 12px; } .ax-agent-run-head h1 { margin: 0; font-size: 19px; line-height: 27px; font-weight: 600; letter-spacing: -.02em; text-wrap: balance; } .ax-agent-run-head dl { display: flex; flex-wrap: wrap; gap: 2px 18px; margin-top: 3px; font-size: 12px; } .ax-agent-run-head dl div { display: flex; gap: 6px; } .ax-agent-run-head dt { color: var(--x-muted); }
.ax-agent-run-bar { height: 3px; margin: 18px 0 20px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-agent-run-bar i { display: block; height: 100%; border-radius: inherit; background: var(--x-blue); transition: width .5s var(--x-ease), background .3s; } .ax-agent-run-bar i[data-state="done"] { background: var(--x-green); } .ax-agent-run-bar i[data-state="stopped"] { background: var(--x-red); } .ax-agent-run-bar i[data-state="waiting"] { background: var(--x-amber); }
.ax-agent-run-plan li { position: relative; display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 12px; padding-bottom: 20px; } .ax-agent-run-plan li:not(:last-child)::before { content: ""; position: absolute; top: 26px; bottom: 4px; left: 10.5px; width: 1px; background: var(--x-border2); }
.ax-agent-run-mark { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; font-size: 12px; color: var(--x-muted); background: var(--x-subtle); transition: background .25s, color .25s; } [data-kind="done"] > .ax-agent-run-mark { color: var(--x-green); background: color-mix(in srgb, var(--x-green) 14%, transparent); } [data-kind="running"] > .ax-agent-run-mark { background: color-mix(in srgb, var(--x-blue) 14%, transparent); } [data-kind="waiting"] > .ax-agent-run-mark { color: var(--x-amber); background: color-mix(in srgb, var(--x-amber) 16%, transparent); } [data-kind="stopped"] > .ax-agent-run-mark { color: var(--x-red); background: color-mix(in srgb, var(--x-red) 13%, transparent); }
.ax-agent-run-plan li > div > p { line-height: 20px; } .ax-agent-run-plan li > div > p:first-child { display: flex; align-items: baseline; gap: 10px; min-height: 22px; line-height: 22px; } .ax-agent-run-plan b { font-weight: 500; } .ax-agent-run-plan p > .ax-muted { margin-left: auto; font-size: 12px; } .ax-agent-run-plan [data-kind="queued"] b { color: var(--x-muted); }
.ax-agent-run-calls { display: grid; gap: 8px; margin-top: 10px; } .ax-agent-run-calls > * { width: 100%; max-width: none; animation: ax-in .3s var(--x-ease); }
.ax-agent-run-wait { display: flex; align-items: center; gap: 12px; margin-top: 8px; } .ax-agent-run-wait span { color: var(--x-ink); }
.ax-agent-run-input { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 22px; height: 100%; padding: 16px; overflow-y: auto; } .ax-agent-run-input > * { width: 100%; max-width: none; } .ax-agent-run-input h3 { margin-bottom: 8px; font-size: 13px; font-weight: 600; } .ax-agent-run-calm { display: flex; align-items: center; gap: 8px; color: var(--x-muted); }
.ax-agent-run-files li button { display: flex; align-items: center; gap: 10px; width: calc(100% + 16px); height: 36px; margin-left: -8px; padding: 0 8px; border-radius: var(--x-r); } .ax-agent-run-files li button:hover { background: var(--x-subtle); } .ax-agent-run-files .ax-cut { flex: 1; text-align: left; } .ax-agent-run-files small { flex: none; font-size: 12px; color: var(--x-muted); }
.ax-agent-run-gray { display: flex; gap: 18px; margin: 8px 0 34px; } .ax-agent-run-ghost { display: grid; grid-template-columns: 20px minmax(0, 1fr); gap: 14px; margin-bottom: 20px; }
@container ax-shell-main (max-width: 460px) { .ax-agent-run-wide { display: none; } }
`;
