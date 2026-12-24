"use client";
import { useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, Dot, PixelMark, clamp, formatAgo, toneColor, useNow } from "../lib/agent";
import { Styles, cx } from "../lib/core";

export type FindingAgent = {
  id: string;
  name: string;
  model?: string;
  /** A picture or logo instead of its pixel mark */
  avatar?: ReactNode;
  /** What it checks right now */
  step?: string;
  /** Checks done */
  done: number;
  /** Checks to do */
  total: number;
  /** Running until done reaches total when left out */
  status?: "queued" | "running" | "done" | "failed";
};
export type Finding = {
  id: string;
  agentId: string;
  title: string;
  severity: "critical" | "warning" | "note";
  /** Where, e.g. "auth.ts:42" */
  location?: string;
  at: Date | number | string;
};
export type AgentFindingsProps = {
  /** One row each */
  agents: FindingAgent[];
  /** What they found; the newest come first in the feed */
  findings: Finding[];
  title?: string;
  /** How many findings the feed shows at most */
  rows?: number;
  /** A clock you control for the times, in epoch ms; real time without it */
  now?: number;
  onOpen?: (finding: Finding) => void;
  className?: string;
};

const SEVERITY = { critical: { tone: "red", label: "Critical", d: "M12 3l9 9-9 9-9-9zM12 8v5M12 16v.01" }, warning: { tone: "amber", label: "Warning", d: "M12 4l9.500 16h-19zM12 10v4M12 17v.01" }, note: { tone: "blue", label: "Note", d: "M12 20a8 8 0 100-16 8 8 0 000 16zM12 11v5M12 8v.01" } };
const STATUS = { queued: "Queued", running: "Running", done: "Done", failed: "Failed" };
const ROW = 40;

export function AgentFindings({ agents, findings, title = "Verification", rows = 4, now: nowProp, onOpen, className }: AgentFindingsProps) {
  const [only, setOnly] = useState<string | null>(null);
  const [old] = useState(() => new Set(findings.map((f) => f.id)));
  const status = (a: FindingAgent) => a.status ?? (a.total > 0 && a.done >= a.total ? "done" : "running");
  const running = agents.filter((a) => status(a) === "running").length;
  const real = useNow(nowProp === undefined && findings.length > 0, 15_000), now = nowProp ?? real;
  const filter = agents.find((a) => a.id === only);
  const time = (f: Finding) => { const t = new Date(f.at).getTime(); return Number.isNaN(t) ? 0 : t; };
  const sorted = findings.map((f, i) => ({ f, i })).filter(({ f }) => !filter || f.agentId === filter.id).sort((a, b) => time(b.f) - time(a.f) || b.i - a.i).map(({ f }) => f);
  const feed = sorted.slice(0, Math.max(1, rows)), more = sorted.length - feed.length;
  const count = (s: Finding["severity"]) => findings.filter((f) => f.severity === s).length;

  return (
    <div className={cx("ax ax-card ax-agent-findings", className)}>
      <Styles id="agent-findings" css={css} /><AgentStyles />
      <div className="ax-agent-findings__head"><b className="ax-cut">{title}</b>
        <span className="ax-num ax-muted">{running ? `${running} of ${agents.length} running` : agents.length ? "All done" : "No agents yet"}</span>
        <span className="ax-agent-findings__sum ax-num">{(["critical", "warning", "note"] as const).map((s) => count(s) > 0 && <span key={s} title={SEVERITY[s].label}><Sign severity={s} size={13} /><span className="ax-sr">{SEVERITY[s].label}: </span>{count(s)}</span>)}</span>
      </div>
      <ul className="ax-agent-findings__agents" aria-label="Agents">
        {agents.map((a) => {
          const s = status(a), share = a.total > 0 && Number.isFinite(a.done / a.total) ? clamp(a.done / a.total, 0, 1) : 0, found = findings.filter((f) => f.agentId === a.id).length;
          return (
            <li key={a.id}>
              <button type="button" aria-pressed={only === a.id} onClick={() => setOnly(only === a.id ? null : a.id)} data-off={(filter && filter !== a) || undefined}>
                {a.avatar ? <span className="ax-agent-findings__avatar">{a.avatar}</span> : <PixelMark id={a.id} size={18} active={s === "running"} />}
                <span className="ax-agent-findings__name ax-cut"><b>{a.name}</b>{a.model && <small>{a.model}</small>}</span>
                <span className={cx("ax-cut ax-agent-findings__step", s === "running" && "ax-shimmer")} title={a.step}>{s === "running" && a.step ? a.step : <span className="ax-agent-findings__state">{s !== "running" && <Dot tone={s === "done" ? "green" : s === "failed" ? "red" : "gray"} size={6} />}{STATUS[s]}{s === "done" && found > 0 && `, ${found} found`}</span>}</span>
                <span className="ax-agent-findings__bar" aria-hidden="true"><i style={{ width: `${share * 100}%`, background: s === "failed" ? "var(--x-red)" : s === "done" ? "var(--x-green)" : undefined }} /></span>
                <span className="ax-num ax-agent-findings__checks">{a.done}<span>/{a.total}</span><span className="ax-sr"> checks</span></span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="ax-agent-findings__bar2"><span>{filter ? `Findings by ${filter.name}` : "Findings"}</span>{more > 0 && <span className="ax-num">+{more} older</span>}</div>
      <ul className="ax-agent-findings__feed" aria-label="Findings" aria-live="polite" aria-relevant="additions" style={{ height: Math.max(1, feed.length) * ROW + 8 }}>
        {feed.map((f, i) => {
          const by = agents.find((a) => a.id === f.agentId), sev = SEVERITY[f.severity] ?? SEVERITY.note;
          const body = <>
            <Sign severity={f.severity} size={15} /><span className="ax-sr">{sev.label}: </span>
            <span className="ax-cut ax-agent-findings__title" title={f.title}>{f.title}</span>
            {f.location && <code className="ax-cut">{f.location}</code>}
            <span className="ax-cut ax-agent-findings__by">{by?.name}</span>
            <time className="ax-num" suppressHydrationWarning dateTime={time(f) ? new Date(f.at).toISOString() : undefined}>{formatAgo(f.at, now)}</time>
          </>;
          return <li key={f.id} data-new={!old.has(f.id) || undefined} style={{ transform: `translateY(${i * ROW}px)` } as CSSProperties}>{onOpen ? <button type="button" onClick={() => onOpen(f)}>{body}</button> : <div>{body}</div>}</li>;
        })}
        {!feed.length && <li className="ax-muted"><div>{running ? "Nothing found so far" : "Nothing found"}</div></li>}
      </ul>
    </div>
  );
}
function Sign({ severity, size }: { severity: Finding["severity"]; size: number }) {
  const { tone, d } = SEVERITY[severity] ?? SEVERITY.note;
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={toneColor(tone)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d={d} /></svg>;
}

const css = /* css */ `
.ax-agent-findings { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-agent-findings__head { display: flex; align-items: center; gap: 10px; height: 42px; padding: 0 14px; font-size: 12px; }
.ax-agent-findings__head b { font-size: 13px; font-weight: 600; }
.ax-agent-findings__head > * { flex: none; }
.ax-agent-findings__head > b { flex: 0 1 auto; }
.ax-agent-findings__sum { display: flex; gap: 10px; margin-left: auto; }
.ax-agent-findings__sum > span { display: inline-flex; align-items: center; gap: 4px; }
.ax-agent-findings__agents { padding: 0 6px 6px !important; }
.ax-agent-findings__agents button { display: flex; align-items: center; gap: 10px; width: 100%; height: 36px; padding: 0 8px; border-radius: var(--x-r); transition: background-color .15s, opacity .2s; }
.ax-agent-findings__agents button:hover { background: var(--x-subtle); }
.ax-agent-findings__agents button[aria-pressed="true"] { background: color-mix(in srgb, var(--x-blue) 10%, transparent); }
.ax-agent-findings__agents button[data-off] { opacity: .5; }
.ax-agent-findings__avatar { display: grid; place-items: center; width: 18px; height: 18px; flex: none; }
.ax-agent-findings__name { flex: 0 1 34%; }
.ax-agent-findings__name b { font-weight: 550; }
.ax-agent-findings__name small { margin-left: 6px; font-size: 12px; color: var(--x-faint); }
.ax-agent-findings__step { flex: 1 1 0; color: var(--x-muted); font-size: 12px; }
.ax-agent-findings__state { display: inline-flex; align-items: center; gap: 6px; }
.ax-agent-findings__bar { width: 64px; height: 4px; flex: none; border-radius: 4px; background: var(--x-subtle); overflow: hidden; box-shadow: inset 0 0 0 .5px var(--x-border); }
.ax-agent-findings__bar i { display: block; height: 100%; border-radius: inherit; background: var(--x-blue); transition: width .5s var(--x-ease), background-color .3s; }
.ax-agent-findings__checks { min-width: 44px; text-align: right; font-size: 12px; flex: none; }
.ax-agent-findings__checks span { color: var(--x-faint); }
.ax-agent-findings__bar2 { display: flex; justify-content: space-between; padding: 9px 14px 3px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
.ax-agent-findings__feed { position: relative; overflow: hidden; transition: height .36s var(--x-ease); }
.ax-agent-findings__feed li { position: absolute; left: 6px; right: 6px; top: 0; height: ${ROW}px; transition: transform .36s var(--x-ease); }
.ax-agent-findings__feed li > * { display: flex; align-items: center; gap: 10px; width: 100%; height: ${ROW - 4}px; margin-top: 2px; padding: 0 8px; border-radius: var(--x-r); }
.ax-agent-findings__feed li[data-new] > * { animation: ax-agent-findings-in .45s var(--x-ease) backwards; }
.ax-agent-findings__feed button:hover { background: var(--x-subtle); }
.ax-agent-findings .ax-agent-findings__feed button:focus-visible { outline-offset: -2px; }
.ax-agent-findings__title { flex: 1; }
.ax-agent-findings__feed code { font: 12px/18px var(--x-mono); color: var(--x-muted); max-width: 30%; }
.ax-agent-findings__by { font-size: 12px; color: var(--x-muted); max-width: 24%; }
.ax-agent-findings__feed time { font-size: 12px; color: var(--x-faint); min-width: 26px; text-align: right; flex: none; }
@keyframes ax-agent-findings-in { from { opacity: 0; transform: translateY(-14px); background: color-mix(in srgb, var(--x-blue) 14%, transparent); } }
@container (max-width: 479px) { .ax-agent-findings__checks, .ax-agent-findings__feed code, .ax-agent-findings__name small, .ax-agent-findings__by { display: none; } .ax-agent-findings__bar { width: 40px; } }
`;
