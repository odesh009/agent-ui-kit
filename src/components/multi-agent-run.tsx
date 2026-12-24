"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Fold, Icon, Live, Styles, cx, prefersReduced } from "../lib/core";
import { AgentStyles, PixelMark, formatDuration, useNow } from "../lib/agent";

export type RunAgent = {
  id: string;
  name: string;
  /** Without one it gets a pixel mark */
  logo?: ReactNode;
  color?: string;
  task?: string;
  state?: "queued" | "working" | "done";
};
export type AgentRun = {
  id: string;
  title: string;
  lead: { id: string; name: string; logo?: ReactNode; color?: string };
  agents: RunAgent[];
  /** Replaces the line under the title once all of them are done */
  result?: string;
};
export type MultiAgentRunProps = {
  /** The goal all of them work on */
  title: string;
  /** One lead with its subagents each */
  runs: AgentRun[];
  state?: "running" | "done" | "stopped";
  startedAt?: number | Date;
  /** The clock counts between the two, or up to now while it runs */
  endedAt?: number | Date;
  /** Your own numbers next to the clock */
  stats?: { label: string; value: string; icon?: ReactNode }[];
  /** The list's height in px, 120 at least */
  height?: number;
  /** Shows Stop while it runs */
  onStop?: () => void;
  /** Shows Run again once it is over */
  onRestart?: () => void;
  className?: string;
};

const unique = <T extends { id: string }>(list: T[]) => list.filter((m, i) => list.findIndex((o) => o.id === m.id) === i);
const Ring = () => <svg className="ax-multi-agent-run__ring" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity=".22" /><path d="M12 3a9 9 0 019 9" /></svg>;

export function MultiAgentRun({ title, runs: given, state = "running", startedAt, endedAt, stats = [], height = 336, onStop, onRestart, className }: MultiAgentRunProps) {
  const list = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLOListElement>(null);
  const runs = unique(given).map((r) => ({ ...r, agents: unique(r.agents) }));
  const [shut, setShut] = useState<string[]>([]);
  const [away, setAway] = useState(false);
  const following = useRef(true);
  // Opened on a long run: what is there stands still, only what comes later moves in
  const [still] = useState(() => new Set(runs.reduce((n, r) => n + r.agents.length, 0) > 60 ? runs.flatMap((r) => [r.id, ...r.agents.map((a) => `${r.id}/${a.id}`)]) : []));
  const running = state === "running", now = useNow(running && startedAt !== undefined && endedAt === undefined, 1000);
  const from = startedAt === undefined ? NaN : Number(startedAt), to = endedAt !== undefined ? Number(endedAt) : now, elapsed = to ? to - from : NaN;

  const follow = (on: boolean) => { following.current = on; setAway(!on && !!list.current && list.current.scrollHeight - list.current.clientHeight - list.current.scrollTop > 12); };
  const toEnd = (smooth = true) => list.current?.scrollTo?.({ top: list.current.scrollHeight, behavior: smooth && !prefersReduced() ? "smooth" : "instant" as ScrollBehavior });
  useEffect(() => {
    const el = inner.current;
    if (!el) return;
    toEnd(false);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => { if (following.current) toEnd(); else follow(false); });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const total = runs.flatMap((r) => r.agents), done = total.filter((a) => a.state === "done").length;
  const label = state === "done" ? "Done" : state === "stopped" ? "Stopped" : "Running";
  const mark = (a: { id: string; logo?: ReactNode; color?: string }, size: number, active: boolean) => (a.logo ? <span className="ax-multi-agent-run__logo" style={{ width: size, height: size }}>{a.logo}</span> : <PixelMark id={a.id} color={a.color} size={size} active={active} />);
  const word = (a: RunAgent) => (a.state === "done" ? "done" : a.state === "working" ? (state === "stopped" ? "stopped" : "at work") : "queued");

  return (
    <section className={cx("ax ax-card ax-multi-agent-run", className)} aria-label={title}>
      <Styles id="multi-agent-run" css={css} /><AgentStyles />
      <Live>{running ? "" : `${title}: ${label}`}</Live>
      <header className="ax-multi-agent-run__head"><h3 className="ax-cut" title={title} dir="auto">{title}</h3><span className="ax-multi-agent-run__state" data-state={state}>{running ? <Ring /> : state === "done" ? <Icon name="check" size={12} strokeWidth={2.4} /> : <i />}{label}</span></header>
      <div className="ax-multi-agent-run__wrap">
        <div ref={list} className="ax-multi-agent-run__list" style={{ height: Math.max(120, height || 336) }} tabIndex={0} role="group" aria-label="Agents" onFocus={(e) => { if (e.target.matches?.(":focus-visible")) follow(false); }} onWheel={(e) => { if (e.deltaY < 0) follow(false); }} onTouchMove={() => follow(false)} onKeyDown={(e) => { if (/^(Arrow|Page|Home)/.test(e.key)) follow(false); }}
          onScroll={(e) => { const el = e.currentTarget, end = el.scrollHeight - el.clientHeight - el.scrollTop < 12; if (end) follow(true); else if (!following.current) setAway(true); }}>
          <ol ref={inner} className="ax-multi-agent-run__runs">
            {runs.map((run) => {
              const open = !shut.includes(run.id), ready = run.agents.filter((a) => a.state === "done").length, all = run.agents.length > 0 && ready === run.agents.length, busy = running && run.agents.some((a) => a.state === "working");
              return (
                <li key={run.id} className="ax-multi-agent-run__run" data-still={still.has(run.id) || undefined}><div>
                  <button type="button" className="ax-multi-agent-run__lead" aria-expanded={open} onClick={() => setShut(open ? [...shut, run.id] : shut.filter((id) => id !== run.id))}>
                    {mark(run.lead, 24, busy)}
                    <span><b className="ax-cut" dir="auto" title={run.title}>{run.title}</b><span className="ax-cut" key={String(all)} title={all ? run.result : undefined}>{all && run.result ? run.result : `${run.lead.name} · ${run.agents.length ? `${ready} of ${run.agents.length} done` : "starting"}`}</span></span>
                    <Icon name="chevron" size={14} />
                  </button>
                  <Fold open={open}><ul className="ax-multi-agent-run__agents">{run.agents.map((a, i) => (
                    <li key={a.id} data-still={still.has(`${run.id}/${a.id}`) || undefined} data-state={a.state ?? "queued"} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
                      <span className="ax-sr">{a.name}, {word(a)}{a.task ? `: ${a.task}` : ""}</span>
                      <span className="ax-multi-agent-run__agent" aria-hidden="true">{mark(a, 16, running && a.state === "working")}<b className="ax-cut" title={a.name}>{a.name}</b><span className={cx("ax-cut", running && a.state === "working" && "ax-shimmer")} title={a.task}>{a.task}</span>
                        <span className="ax-multi-agent-run__mark" key={word(a)}>{a.state === "done" ? <Icon name="check" size={13} strokeWidth={2.2} /> : a.state === "working" ? running ? <Ring /> : <i className="ax-multi-agent-run__stop" /> : <i className="ax-multi-agent-run__wait" />}</span></span>
                    </li>))}</ul></Fold>
                </div></li>
              );
            })}
          </ol>
          {!runs.length && <p className="ax-multi-agent-run__empty">{running ? "The first agents are starting" : "No agents ran"}</p>}
        </div>
        {away && <button type="button" className="ax-multi-agent-run__down" aria-label="Go to the newest agents" onClick={() => { follow(true); toEnd(); list.current?.focus({ preventScroll: true }); follow(true); }}><Icon name="chevron" size={15} /></button>}
      </div>
      <footer className="ax-multi-agent-run__foot">
        {Number.isFinite(elapsed) && <span title="Time"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg><span className="ax-sr">Time </span><span className="ax-num">{formatDuration(Math.max(0, elapsed))}</span></span>}
        <span title="Subagents done"><Icon name="user" size={13} /><span className="ax-num">{done}/{total.length}</span><span className="ax-sr"> subagents done</span></span>
        {stats.map((s) => <span key={s.label} title={s.label}>{s.icon}<span className="ax-sr">{s.label} </span><span className="ax-num">{s.value}</span></span>)}
        {running ? onStop && <AxButton tone="secondary" onClick={onStop}><i className="ax-multi-agent-run__stop" />Stop</AxButton> : onRestart && <AxButton tone="secondary" onClick={onRestart}><Icon name="refresh" size={13} />Run again</AxButton>}
      </footer>
    </section>
  );
}

const css = /* css */ `
.ax-multi-agent-run { width: 100%; max-width: 380px; container-type: inline-size; overflow: hidden; }
.ax-multi-agent-run__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 46px; padding: 0 14px; border-bottom: 1px solid var(--x-border); } .ax-multi-agent-run__head h3 { font-size: 13px; font-weight: 600; } .ax-multi-agent-run__state { display: flex; align-items: center; gap: 6px; flex: none; font-size: 12px; color: var(--x-muted); } .ax-multi-agent-run__state svg { color: var(--x-blue); } .ax-multi-agent-run__state[data-state="done"] svg { color: var(--x-green); } .ax-multi-agent-run__state > i { width: 8px; height: 8px; border-radius: 2px; background: var(--x-faint); }
.ax-multi-agent-run__ring { animation: ax-spin 1s linear infinite; }
.ax-multi-agent-run__wrap { position: relative; } .ax-multi-agent-run__list { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax .ax-multi-agent-run__list:focus-visible { outline-offset: -2px; } .ax-multi-agent-run__runs { padding: 6px; list-style: none; }
.ax-multi-agent-run__run { display: grid; grid-template: 1fr / minmax(0, 1fr); animation: ax-multi-agent-run-open .28s var(--x-ease) backwards; } .ax-multi-agent-run__run > div { min-height: 0; overflow: hidden; padding-bottom: 6px; } @keyframes ax-multi-agent-run-open { from { grid-template-rows: 0fr; opacity: 0; } to { grid-template-rows: 1fr; } }
.ax-multi-agent-run__lead { display: flex; align-items: center; gap: 10px; width: 100%; padding: 7px 8px; border-radius: 8px; } .ax-multi-agent-run__lead:hover { background: var(--x-subtle); } .ax .ax-multi-agent-run__lead:focus-visible { outline-offset: -2px; } .ax-multi-agent-run__lead > span:nth-child(2) { display: grid; flex: 1; min-width: 0; font-size: 12px; line-height: 17px; color: var(--x-muted); text-align: start; } .ax-multi-agent-run__lead b { font-size: 13px; line-height: 18px; font-weight: 500; color: var(--x-ink); } .ax-multi-agent-run__lead > svg { color: var(--x-faint); transition: rotate .25s var(--x-ease); } .ax-multi-agent-run__lead[aria-expanded="false"] > svg { rotate: -90deg; }
.ax-multi-agent-run__logo { display: grid; flex: none; } .ax-multi-agent-run__logo > * { width: 100%; height: 100%; }
.ax-multi-agent-run__agents { position: relative; list-style: none; padding-inline-start: 19px; } .ax-multi-agent-run__agents li { position: relative; height: 32px; padding-inline-start: 23px; content-visibility: auto; contain-intrinsic-height: 32px; } .ax-multi-agent-run__agents li::before { content: ""; position: absolute; inset-inline-start: 0; top: 0; width: 14px; height: 16px; border: solid var(--x-border2); border-width: 0 0 1px; border-inline-start-width: 1px; border-end-start-radius: 7px; transform-origin: top; animation: ax-multi-agent-run-draw .25s calc(.18s + var(--i) * 45ms) var(--x-ease) backwards; } .ax-multi-agent-run__agents li:not(:last-child)::after { content: ""; position: absolute; inset-inline-start: 0; top: 0; bottom: 0; width: 1px; background: var(--x-border2); transform-origin: top; animation: ax-multi-agent-run-draw .25s calc(.18s + var(--i) * 45ms) var(--x-ease) backwards; } @keyframes ax-multi-agent-run-draw { from { transform: scaleY(0); } }
.ax-multi-agent-run__agent { display: flex; align-items: center; gap: 8px; height: 32px; padding-inline-end: 8px; font-size: 12px; color: var(--x-muted); animation: ax-in .3s calc(.22s + var(--i) * 45ms) var(--x-ease) backwards; } .ax-multi-agent-run__agent > b { flex: none; max-width: 40%; font-weight: 500; color: var(--x-ink); } .ax-multi-agent-run__agent > .ax-cut:nth-child(3) { flex: 1; } [data-state="queued"] > .ax-multi-agent-run__agent > * { opacity: .6; } .ax-multi-agent-run [data-still], .ax-multi-agent-run [data-still]::before, .ax-multi-agent-run [data-still]::after, [data-still] > .ax-multi-agent-run__agent { animation: none; }
.ax-multi-agent-run__mark { display: grid; place-items: center; flex: none; width: 14px; height: 14px; color: var(--x-blue); animation: ax-pop .25s var(--x-ease); } [data-state="done"] .ax-multi-agent-run__mark { color: var(--x-green); } .ax-multi-agent-run__wait { width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--x-faint); } .ax-multi-agent-run__stop { width: 8px; height: 8px; border-radius: 2px; background: currentColor; } .ax-multi-agent-run__mark > .ax-multi-agent-run__stop { color: var(--x-muted); }
.ax-multi-agent-run__empty { padding: 40px 14px; text-align: center; color: var(--x-muted); }
.ax-multi-agent-run__down { position: absolute; bottom: 10px; left: 50%; margin-left: -15px; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--x-overlay); box-shadow: 0 0 0 1px var(--x-border), var(--x-pop); animation: ax-pop .2s var(--x-ease); }
.ax-multi-agent-run__foot { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; min-height: 48px; padding: 8px 10px 8px 14px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); } .ax-multi-agent-run__foot > span { display: flex; align-items: center; gap: 5px; } .ax-multi-agent-run__foot .ax-btn { margin-inline-start: auto; }
@container (max-width: 339.9px) { .ax-multi-agent-run__foot { column-gap: 10px; } } @container (max-width: 299.9px) { .ax-multi-agent-run__foot > span > svg { display: none; } }
`;
