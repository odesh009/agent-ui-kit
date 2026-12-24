"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Button } from "../components/button";
import { clamp, Dot, formatCompact, formatDuration, PixelMark, toneColor, type Tone } from "../lib/agent";
import { copyText, cx, Icon, Live, Mark, moveIndex, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, Loading, Page, PageHeader, Skeleton, SkeletonDetail, useHotkeys, useWorkArea, type ShellUser } from "../lib/shell";

/*
 * Run detail – one agent run, step by step, as bars on one time axis. Live while `elapsed` is passed; every step opens on the right.
 */

export type AgentRunDetailStep = {
  id: string;
  label: string;
  /** Thinking, a tool call or a sub-agent */
  kind: "llm" | "tool" | "agent";
  /** Seconds from the start of the run */
  start: number;
  /** Seconds it took; a step without one is still running */
  duration?: number;
  /** 1 puts it under the sub-agent that took it */
  depth?: number;
  /** The app a tool belongs to; its mark stands in front */
  app?: string;
  /** The sub-agent's id or name, for its pixel mark */
  agent?: string;
  failed?: boolean;
  /** Why it failed */
  error?: string;
  tokens?: { in: number; out: number };
  /** In US dollars */
  cost?: number;
  input?: string;
  output?: string;
};
export type AgentRunDetailRun = {
  id: string;
  title: string;
  /** A tone name or any CSS color */
  agent: { id: string; name: string; color?: string };
  model?: string;
  /** In words, e.g. "Today, 14:02" */
  startedAt?: string;
  /** Seconds the whole run took; leave it out while it runs */
  total?: number;
  steps: AgentRunDetailStep[];
};
export type AgentRunDetailScreenProps = {
  /** The run and its steps, in seconds from the start */
  run?: AgentRunDetailRun;
  /** Seconds since the start while the run is live: bars grow and the numbers count. Without it the run is finished */
  elapsed?: number;
  /** The step open on the right when the screen starts */
  defaultOpen?: string | null;
  /** Stop, while the run is live */
  onStop?: () => void;
  /** Rerun, once it is done */
  onRerun?: () => void;
  /** Gray rows, bars and panel */
  loading?: boolean;
  /** A run without any steps yet */
  empty?: boolean;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** The workspace in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Extra class on the root */
  className?: string;
};
type Step = AgentRunDetailStep;

const SAMPLE: AgentRunDetailRun = { id: "run_51d0", title: "Compare three CRM vendors", agent: { id: "scout", name: "Scout", color: "teal" }, model: "Claude Opus", startedAt: "Today, 14:02", total: 74, steps: [
  { id: "plan", label: "Plan the comparison", kind: "llm", start: 0, duration: 5.2, tokens: { in: 1840, out: 420 }, cost: 0.011, input: "Compare Attio, HubSpot and Pipedrive for a sales team of 12. Price, email sync, API limits.", output: "1. Find current prices\n2. Read the API docs of each\n3. Check email sync with Google Workspace\n4. Write one page with a pick" },
  { id: "search", label: "Search the web", kind: "tool", app: "Web search", start: 5.4, duration: 3.1, input: "crm pricing per seat 2026 attio hubspot pipedrive", output: "14 results, 6 of them from the vendors" },
  { id: "reader", label: "Read the API docs", kind: "agent", agent: "reader", start: 9, duration: 27, tokens: { in: 48200, out: 2900 }, cost: 0.084, input: "Find the rate limits and the webhooks of the three APIs.", output: "Limits found for all three. Pipedrive counts by plan, the others by app." },
  { id: "docs1", label: "Open the Attio docs", kind: "tool", app: "Browser", depth: 1, start: 9.8, duration: 6.4, input: "docs / rate limits", output: "100 reads and 25 writes a second" },
  { id: "docs2", label: "Open the HubSpot docs", kind: "tool", app: "Browser", depth: 1, start: 16.6, duration: 8.2, input: "docs / usage limits", output: "190 requests in 10 seconds for private apps" },
  { id: "docs3", label: "Sum up the limits", kind: "llm", depth: 1, start: 25.2, duration: 10.4, tokens: { in: 21400, out: 1100 }, cost: 0.031, output: "A table with one row per vendor" },
  { id: "prices", label: "Fetch the price list", kind: "tool", app: "Browser", start: 9.4, duration: 12, failed: true, error: "The page asked for a sign-in after 12 seconds. The agent used the public price page instead.", input: "Pipedrive price list for resellers" },
  { id: "prices2", label: "Read the public prices", kind: "tool", app: "Browser", start: 22, duration: 7.6, input: "pricing page, billed yearly, 12 seats", output: "Three plans per vendor, saved with the date" },
  { id: "sheet", label: "Fill the comparison", kind: "tool", app: "Google Sheets", start: 36.6, duration: 6.8, input: "3 vendors × 9 rows", output: "27 cells written, 2 marked as unsure" },
  { id: "write", label: "Write the summary", kind: "llm", start: 43.8, duration: 22.6, tokens: { in: 9600, out: 1850 }, cost: 0.047, input: "Write one page for the head of sales. Start with the pick and why.", output: "Pick Attio.\n\nIt costs the least for 12 seats, syncs both ways with Google Workspace, and its API limits leave room for your nightly import.\n\nHubSpot is the safer choice if marketing joins next year." },
  { id: "send", label: "Post it for review", kind: "tool", app: "Slack", start: 66.8, duration: 1.4, input: "#sales-tools", output: "Posted, waiting for a reply" },
  { id: "check", label: "Check the links", kind: "tool", app: "Browser", start: 68.4, duration: 5.4, output: "9 of 9 links work" },
] };
const KINDS: Record<string, { label: string; color: string }> = { llm: { label: "Thinking", color: "var(--x-purple)" }, tool: { label: "Tool call", color: "var(--x-blue)" }, agent: { label: "Sub-agent", color: toneColor("teal") } };
const kindOf = (s: Step) => KINDS[s.kind] ?? KINDS.tool;
const NICE = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 21600, 43200, 86400];
const tickText = (s: number) => (s < 60 ? `${+s.toFixed(1)}s` : s < 3600 ? `${Math.floor(s / 60)}m${s % 60 ? ` ${Math.round(s % 60)}s` : ""}` : s < 86400 ? `${Math.floor(s / 3600)}h${s % 3600 ? ` ${Math.round((s % 3600) / 60)}m` : ""}` : `${+(s / 86400).toFixed(1)}d`);
const money = (n: number) => (Number.isFinite(n) ? `$${n.toFixed(n < 1 ? 3 : 2)}` : "–");
const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);

export function AgentRunDetailScreen({ run = SAMPLE, elapsed, defaultOpen = "write", onStop, onRerun, loading, empty, onNavigate, workspace, user, className }: AgentRunDetailScreenProps) {
  const [halt, setHalt] = useState<{ run: AgentRunDetailRun; at: number } | null>(null);
  const stopped = halt?.run === run ? halt.at : undefined;
  const live = elapsed !== undefined && stopped === undefined && !loading && !empty;
  const every = empty ? [] : run.steps.filter((s) => Number.isFinite(s.start)).map((s) => ({ ...s, start: Math.max(0, s.start) }));
  const last = Math.max(0, ...every.map((s) => s.start + num(s.duration)));
  const now = Math.max(0, stopped ?? (elapsed !== undefined ? num(elapsed) : num(run.total) || last));
  const inside = elapsed !== undefined;
  // Children come right after the sub-agent that took them
  const steps = every.filter((s) => !inside || s.start <= now);
  const state = (s: Step) => { const end = s.duration === undefined ? Infinity : s.start + Math.max(0, s.duration), over = inside ? end > now : s.duration === undefined; return { running: over && live, cut: over && !live, end: Math.max(s.start, Math.min(end, Math.max(now, s.start))) }; };
  const spent = (s: Step) => (s.duration ? clamp((state(s).end - s.start) / s.duration, 0, 1) : 1);
  const tokens = steps.reduce((sum, s) => sum + (num(s.tokens?.in) + num(s.tokens?.out)) * spent(s), 0), cost = steps.reduce((sum, s) => sum + num(s.cost) * spent(s), 0);
  const failed = steps.filter((s) => s.failed && !state(s).running).length;

  const reach = Math.max(now * (live ? 1.06 : 1), live ? 10 : 0.5), gap = NICE.find((n) => reach / n <= 7) ?? Math.ceil(reach / 7 / 86400) * 86400;
  const span = live ? Math.ceil(reach / gap) * gap : reach;
  const ticks = Array.from({ length: Math.floor(span / gap + 1e-6) + 1 }, (_, i) => i * gap);
  const x = (s: number) => clamp((s / span) * 100, 0, 100);

  const [openId, setOpenId] = useState<string | null>(defaultOpen);
  const [stop, setStop] = useState<string | null>(null);
  const open = steps.find((s) => s.id === openId);
  const at = Math.max(0, steps.findIndex((s) => s.id === (stop ?? openId)));
  const [copied, setCopied] = useState("");
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(""), 1600); return () => clearTimeout(timer); }, [copied]);

  const words = (s: Step): { label: string; tone: Tone } => { const v = state(s); return v.running ? { label: "Running", tone: "blue" } : s.failed ? { label: "Failed", tone: "red" } : v.cut ? { label: "Stopped", tone: "gray" } : { label: "Done", tone: "green" }; };
  const glyph = (s: Step, size: number) => (s.kind === "agent" ? <PixelMark id={s.agent ?? s.id} color="teal" size={size} active={state(s).running} /> : s.app ? <Mark name={s.app} size={size} /> : <span className="ax-agent-run-detail-glyph" style={{ width: size, height: size, "--c": kindOf(s).color } as CSSProperties}><Icon name={s.kind === "llm" ? "spark" : "bolt"} size={Math.round(size * 0.7)} /></span>);
  const block = (name: string, text?: string) => text && <DetailSection title={name} action={<button type="button" className="ax-shell-icon" aria-label={copied === name ? "Copied" : `Copy ${name.toLowerCase()}`} onClick={async () => { if (await copyText(text)) setCopied(name); }}><Icon name={copied === name ? "check" : "copy"} size={14} /></button>}><pre className="ax-agent-run-detail-text" tabIndex={0} aria-label={name} dir="auto">{text}</pre></DetailSection>;
  const area = useWorkArea({ newTab: false, defaultOpen: !!loading || !!open, tabs: [{ id: "step", title: "Step", icon: open && !loading ? glyph(open, 14) : undefined, content: loading ? <SkeletonDetail label="Loading step" /> : !open ? <EmptyState bare tall icon={null} title="No step open" text="Pick one from the run." /> : (
    <Detail leading={glyph(open, 32)} title={open.label} text={`${kindOf(open).label}${open.app ? ` · ${open.app}` : ""}`}>
      {open.error && !state(open).running && <p className="ax-agent-run-detail-error"><Icon name="alert" size={14} /><span>{open.error}</span></p>}
      <DetailSection title="About"><Facts items={[{ label: "Status", value: <span className="ax-agent-run-detail-state"><Dot tone={words(open).tone} pulse={state(open).running} />{words(open).label}</span> }, { label: "Took", value: <span className="ax-num">{formatDuration((state(open).end - open.start) * 1000)}</span> }, { label: "Started at", value: <span className="ax-num">{formatDuration(open.start * 1000)}</span> }, { label: "Tokens in", value: open.tokens && formatCompact(open.tokens.in) }, { label: "Tokens out", value: open.tokens && formatCompact(open.tokens.out) }, { label: "Cost", value: open.cost === undefined ? undefined : money(open.cost) }]} /></DetailSection>
      {block("Input", open.input)}
      {state(open).running ? <DetailSection title="Output"><p className="ax-muted">Still working on it</p></DetailSection> : block("Output", open.output)}
    </Detail>
  ) }] });

  const rows = useRef<HTMLOListElement>(null);
  const focus = (i: number) => { const s = steps[i]; if (!s) return; setStop(s.id); rows.current?.querySelectorAll<HTMLElement>("li > button")[i]?.focus(); };
  const inList = () => !!rows.current?.contains(document.activeElement);
  const scope = useHotkeys<HTMLSpanElement>({ j: () => focus(inList() ? Math.min(steps.length - 1, at + 1) : at), k: () => focus(inList() ? Math.max(0, at - 1) : at) });
  const keys = (e: KeyboardEvent) => { const next = /Left|Right/.test(e.key) ? null : moveIndex(e.key, at, steps.length); if (next !== null) { e.preventDefault(); focus(next); } };
  const toggle = (s: Step) => { setStop(s.id); if (s.id === openId && area.isOpen) return area.setOpen(false); setOpenId(s.id); area.show("step"); };
  const status: { label: string; tone: Tone } = live ? { label: "Running", tone: "blue" } : stopped !== undefined ? { label: "Stopped", tone: "gray" } : { label: "Done", tone: "green" };
  const ready = !loading && steps.length > 0;
  const figures = [["Time", ready ? formatDuration(now * 1000) : "–"], ["Cost", ready ? money(cost) : "–"], ["Tokens", ready ? formatCompact(Math.round(tokens)) : "–"], ["Steps", ready ? String(steps.length) : "–", failed ? `${failed} failed` : ""]];

  return (
    <AppShell active="Activity" nav={agentNav()} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} workArea={area} panelTitle="Step" className={cx("ax-agent-run-detail", className)}>
      <Styles id="agent-run-detail" css={css} />
      <span ref={scope} hidden />
      <PageHeader title={loading ? <Skeleton width={170} height={11} /> : run.title} onBack={() => onNavigate?.("Activity")} actions={live
        ? <Button size="sm" variant="secondary" aria-label="Stop" icon={<Icon name="stop" size={14} />} onClick={() => { setHalt({ run, at: now }); onStop?.(); }}><span className="ax-agent-run-detail-wide">Stop</span></Button>
        : <Button size="sm" variant="secondary" aria-label="Rerun" disabled={loading || empty} icon={<Icon name="refresh" size={14} />} onClick={() => { setHalt(null); onRerun?.(); }}><span className="ax-agent-run-detail-wide">Rerun</span></Button>} />
      <Page pad={false}>
        <div className="ax-agent-run-detail-top">
          <div className="ax-agent-run-detail-who">{loading ? <Skeleton width={220} height={9} line={20} /> : <><PixelMark id={run.agent.id} color={run.agent.color ?? "gray"} size={18} active={live} /><b>{run.agent.name}</b><span className="ax-muted ax-cut">{[run.model, run.startedAt].filter(Boolean).join(" · ")}</span>{!empty && <span className="ax-agent-run-detail-state"><Dot tone={status.tone} pulse={live} />{status.label}</span>}</>}</div>
          <dl>{figures.map(([label, value, note]) => <div key={label}><dt>{label}</dt><dd className="ax-num">{loading ? <Skeleton width={54} height={14} line={26} /> : value}{note && <small>{note}</small>}</dd></div>)}</dl>
        </div>
        {loading ? <Loading label="Loading run"><div className="ax-agent-run-detail-trace"><div className="ax-agent-run-detail-axis" /><ol>{Array.from({ length: 9 }, (_, i) => <li key={i} className="ax-agent-run-detail-row"><div><span className="ax-agent-run-detail-name"><Skeleton width={16} height={16} radius={4} /><Skeleton width={`${46 + ((i * 17) % 40)}%`} height={9} /></span><span className="ax-agent-run-detail-lane"><span style={{ position: "absolute", top: 12, left: `${i * 9}%`, width: `${12 + ((i * 7) % 16)}%` }}><Skeleton width="100%" height={12} radius={4} /></span></span></div></li>)}</ol></div></Loading>
          : !steps.length ? <EmptyState tall title={live ? "Starting" : "No steps yet"} text="Each thing the agent does shows up here as a bar." icon={<Icon name="list" />} />
          : <div className="ax-agent-run-detail-trace" data-live={live || undefined}>
            <div className="ax-agent-run-detail-axis" aria-hidden="true"><span className="ax-agent-run-detail-lane">{ticks.map((t, i) => <span key={t} className="ax-num" data-odd={i % 2 ? "" : undefined} data-end={x(t) > 94 || undefined} data-near={(live && Math.abs(x(t) - x(now)) < 5) || undefined} style={{ left: `${x(t)}%` }}>{tickText(t)}</span>)}</span></div>
            <div className="ax-agent-run-detail-grid" aria-hidden="true">{ticks.map((t, i) => <i key={t} data-odd={i % 2 ? "" : undefined} style={{ left: `${x(t)}%` }} />)}{live && <i className="ax-agent-run-detail-now" style={{ left: `${x(now)}%` }} />}</div>
            <ol ref={rows} aria-label="Steps" onKeyDown={keys}>{steps.map((s, i) => { const v = state(s), a = x(s.start), b = x(v.end), took = formatDuration((v.end - s.start) * 1000), current = s.id === openId && area.isOpen, w = words(s); return (
              <li key={`${s.id}${i}`} className="ax-agent-run-detail-row"><button type="button" tabIndex={i === at ? 0 : -1} aria-expanded={current} onFocus={() => setStop(s.id)} onClick={() => toggle(s)} aria-label={[s.label, kindOf(s).label, s.app, v.running ? "running" : took, s.failed && !v.running && "failed", v.cut && "stopped"].filter(Boolean).join(", ")}>
                <span className="ax-agent-run-detail-name" style={{ paddingLeft: clamp(num(s.depth), 0, 4) * 18 }}>{glyph(s, 16)}<span className="ax-cut" title={s.label}>{s.label}</span></span>
                <span className="ax-agent-run-detail-lane"><span className="ax-agent-run-detail-bar" data-running={v.running || undefined} data-failed={(s.failed && !v.running) || undefined} style={{ left: `${a}%`, width: `max(3px, ${b - a}%)`, "--c": kindOf(s).color } as CSSProperties} />
                  <span className="ax-agent-run-detail-took ax-num" data-in={(b > 84 && a < 30) || undefined} data-failed={(s.failed && !v.running) || undefined} style={b > 84 ? { right: a < 30 ? `calc(${100 - b}% + 7px)` : `calc(${100 - a}% + 7px)` } : { left: `calc(${b}% + 7px)` }}>{s.failed && !v.running && <Icon name="alert" size={12} />}{w.label === "Failed" ? `Failed · ${took}` : took}</span></span>
              </button></li>); })}</ol>
            <ul className="ax-agent-run-detail-key" aria-hidden="true">{Object.values(KINDS).map((k) => <li key={k.label}><i style={{ background: k.color }} />{k.label}</li>)}</ul>
          </div>}
      </Page>
      <Live>{loading ? "" : copied ? "Copied" : `${status.label}, ${steps.length} ${steps.length === 1 ? "step" : "steps"}`}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-agent-run-detail { --names: 212px; }
.ax-agent-run-detail-top { padding: 14px 20px 18px; } .ax-agent-run-detail-who, .ax-agent-run-detail-state { display: flex; align-items: center; gap: 8px; min-width: 0; } .ax-agent-run-detail-who b { font-weight: 500; } .ax-agent-run-detail-who .ax-agent-run-detail-state { flex: none; margin-left: auto; font-size: 12px; } .ax-agent-run-detail-state { gap: 7px; }
.ax-agent-run-detail-top dl { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 16px; } .ax-agent-run-detail-top dt { font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-agent-run-detail-top dd { font-size: 19px; line-height: 26px; font-weight: 600; white-space: nowrap; } .ax-agent-run-detail-top small { margin-left: 8px; font-size: 12px; font-weight: 400; color: color-mix(in srgb, var(--x-red) 80%, var(--x-ink)); }
.ax-agent-run-detail-trace { position: relative; padding-bottom: 20px; border-top: .5px solid var(--x-border); }
.ax-agent-run-detail-axis { position: sticky; top: 0; z-index: 3; height: 28px; padding: 0 20px 0 calc(var(--names) + 20px); background: var(--x-surface); font-size: 11px; color: var(--x-muted); border-bottom: .5px solid var(--x-border); } .ax-agent-run-detail-axis .ax-agent-run-detail-lane { display: block; height: 100%; } .ax-agent-run-detail-axis .ax-agent-run-detail-lane > span { position: absolute; top: 5px; line-height: 18px; transform: translateX(-50%); white-space: nowrap; } .ax-agent-run-detail-axis .ax-agent-run-detail-lane > span:first-child { transform: none; } .ax-agent-run-detail-axis [data-end] { transform: translateX(-100%) !important; } .ax-agent-run-detail-axis [data-near] { opacity: 0; }
.ax-agent-run-detail-grid { position: absolute; inset: 28px 20px 48px calc(var(--names) + 20px); pointer-events: none; } .ax-agent-run-detail-grid i { position: absolute; top: 0; bottom: 0; border-left: .5px solid var(--x-border); } .ax-agent-run-detail-grid .ax-agent-run-detail-now { z-index: 2; border-left: 1.5px solid var(--x-blue); transition: left 1s linear; }
.ax-agent-run-detail-trace > ol { position: relative; padding: 4px 0; } .ax-agent-run-detail-row > * { display: flex; align-items: center; width: 100%; height: 36px; padding: 0 20px; } .ax-agent-run-detail-row > button:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-run-detail-row > button[aria-expanded="true"] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-run-detail .ax-agent-run-detail-row > button:focus-visible { outline-offset: -2px; border-radius: var(--x-r); }
.ax-agent-run-detail-name { display: flex; align-items: center; gap: 9px; flex: none; width: var(--names); padding-right: 12px; text-align: left; } .ax-agent-run-detail-name > :first-child { flex: none; } .ax-agent-run-detail-glyph { display: grid; place-items: center; flex: none; border-radius: 25%; color: var(--c); background: color-mix(in srgb, var(--c) 15%, transparent); }
.ax-agent-run-detail-lane { position: relative; flex: 1; min-width: 0; height: 36px; }
.ax-agent-run-detail-bar { position: absolute; top: 11px; height: 14px; border-radius: 4px; background: color-mix(in srgb, var(--c) 75%, var(--x-surface)); transform-origin: 0 50%; animation: ax-agent-run-detail-grow .5s var(--x-ease) both; overflow: hidden; } .ax-agent-run-detail-bar[data-failed] { background: repeating-linear-gradient(-45deg, var(--x-red) 0 3px, color-mix(in srgb, var(--x-red) 60%, var(--x-surface)) 3px 6px); }
.ax-agent-run-detail-bar[data-running] { transition: width 1s linear; border-radius: 4px 2px 2px 4px; box-shadow: 3px 0 9px -1px var(--c); } .ax-agent-run-detail-bar[data-running]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgb(255 255 255 / .45), transparent) -100% 0 / 60% 100% no-repeat; animation: ax-agent-run-detail-sheen 1.8s linear infinite; }
.ax-agent-run-detail-took { position: absolute; top: 9px; display: flex; align-items: center; gap: 4px; font-size: 12px; line-height: 18px; color: var(--x-muted); white-space: nowrap; } .ax-agent-run-detail-took[data-failed] { color: color-mix(in srgb, var(--x-red) 80%, var(--x-ink)); }
.ax-agent-run-detail-took[data-in] { padding: 0 5px; border-radius: 3px; font-size: 11px; line-height: 14px; margin-top: 2px; color: var(--x-ink); background: color-mix(in srgb, var(--x-surface) 70%, transparent); }
.ax-agent-run-detail-key { display: flex; gap: 16px; padding: 12px 20px 0 calc(var(--names) + 20px); font-size: 12px; color: var(--x-muted); } .ax-agent-run-detail-key li { display: flex; align-items: center; gap: 6px; } .ax-agent-run-detail-key i { width: 8px; height: 8px; border-radius: 2px; }
.ax-agent-run-detail-error { display: flex; gap: 8px; margin-top: 14px; padding: 9px 11px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-red) 9%, transparent); } .ax-agent-run-detail-error svg { flex: none; margin-top: 3px; color: var(--x-red); }
.ax-agent-run-detail .ax-agent-run-detail-text { margin: 0; padding: 9px 11px; max-height: 280px; overflow: auto; border-radius: var(--x-r); background: var(--x-subtle); font: inherit; line-height: 20px; white-space: pre-wrap; overflow-wrap: anywhere; }
@keyframes ax-agent-run-detail-grow { from { transform: scaleX(0); } } @keyframes ax-agent-run-detail-sheen { to { background-position: 250% 0; } }
@container ax-shell-main (max-width: 640px) { .ax-agent-run-detail .ax-agent-run-detail-trace, .ax-agent-run-detail .ax-agent-run-detail-trace * { --names: 156px; } .ax-agent-run-detail-top dl { grid-template-columns: 1fr 1fr; } [data-odd] { display: none; } }
@container ax-shell-main (max-width: 480px) {
  .ax-agent-run-detail .ax-agent-run-detail-trace, .ax-agent-run-detail .ax-agent-run-detail-trace * { --names: 0px; } .ax-agent-run-detail-wide { display: none; } .ax-agent-run-detail-top { padding-inline: 16px; } .ax-agent-run-detail-axis { padding-inline: 16px; } .ax-agent-run-detail-grid { inset-inline: 16px; } .ax-agent-run-detail-key { padding-inline: 16px; }
  .ax-agent-run-detail-row > * { flex-direction: column; align-items: stretch; height: 50px; padding: 5px 16px 0; } .ax-agent-run-detail .ax-agent-run-detail-row .ax-agent-run-detail-name { width: 100%; padding-right: 0; line-height: 20px; } .ax-agent-run-detail-row .ax-agent-run-detail-lane { flex: none; height: 22px; } .ax-agent-run-detail-bar { top: 5px; height: 12px; } .ax-agent-run-detail-took { top: 2px; }
}
@media (prefers-reduced-motion: reduce) { .ax-agent-run-detail :is(.ax-agent-run-detail-bar, .ax-agent-run-detail-bar::after, .ax-agent-run-detail-now) { animation: none; transition: none; } }
`;
