"use client";

import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { clamp, formatDuration, PixelMark, toneColor, useNow } from "../lib/agent";
import { cx, Icon, Live, Styles, useWidth } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, List, Loading, Page, PageHeader, ShellIcon, Skeleton, SkeletonRows, useWorkArea } from "../lib/shell";

/*
 * Agent / Workload – how busy every agent is today: a square per half hour, darker the closer it is to its limit, with
 * the hour running now filling up and what is expected ahead.
 */

export type AgentWorkloadAgent = {
  id: string;
  name: string;
  /** The color of its mark, a tone name or any CSS color */
  color?: string;
  /** How many runs it may do at once */
  limit: number;
  /** Share of the limit per hour, 0 to 1, from 00:00 up to the hour running now. Half hours are read between them */
  load: number[];
  /** The same for the hours ahead, starting with the next one */
  forecast?: number[];
  /** Runs per hour */
  runs?: number[];
  /** The longest wait in each hour, in seconds */
  waits?: number[];
};
export type AgentWorkloadScreenProps = {
  title?: string;
  /** Every agent. Left out, a sample that follows the clock */
  agents?: AgentWorkloadAgent[];
  /** Runs yesterday up to the same time, for the change under Runs today */
  runsYesterday?: number;
  /** Where now stands, epoch ms (default: the clock) */
  now?: number;
  /** An agent opened on the right, null when it folds away */
  onSelect?: (id: string | null) => void;
  loading?: boolean;
  /** No agent ran today */
  empty?: boolean;
  /** Workspace name in the sidebar */
  workspace?: string;
  onNavigate?: (label: string) => void;
  className?: string;
};

const FULL = 0.95;
const TEAM = [["triage", "Triage", "blue", 8, 13, 5, 1.12], ["support", "Support", "teal", 12, 11, 4.5, 1.05], ["reviewer", "Reviewer", "purple", 4, 15, 3.2, 1.2], ["researcher", "Researcher", "pink", 6, 10, 3, 0.8], ["writer", "Writer", "amber", 3, 16, 2.6, 0.9], ["nightly", "Nightly evals", "orange", 10, 2.5, 1.8, 1.1]] as const;
/** A day that looks like one: each agent has its own busy hours */
function sample(hour: number): AgentWorkloadAgent[] {
  return TEAM.map(([id, name, color, limit, peak, spread, high], k) => {
    const day = Array.from({ length: 24 }, (_, h) => clamp(high * Math.exp(-(((h - peak) / spread) ** 2)) + (((h * 7 + k * 5) % 9) - 3) / 60, 0, 1));
    return { id, name, color, limit, load: day.slice(0, hour + 1), forecast: day.slice(hour + 1), runs: day.slice(0, hour + 1).map((v) => Math.round(v * limit * 4)), waits: day.slice(0, hour + 1).map((v, h) => (v >= FULL ? 60 + ((h * 37 + k * 50) % 240) : v > 0.7 ? 12 : 0)) };
  });
}
const share = (v: number | undefined) => (Number.isFinite(v) ? clamp(v!, 0, 1) : 0);
const total = (l: (number | undefined)[] = []) => l.reduce<number>((a, b) => a + (Number.isFinite(b) ? b! : 0), 0);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const clock = (half: number) => `${String(Math.floor(half / 2) % 24).padStart(2, "0")}:${half % 2 ? "30" : "00"}`;
/** The 48 half hours: past and now from load, the rest from the forecast */
const halves = (a: AgentWorkloadAgent, hour: number) => { const at = (h: number) => (h <= hour ? a.load[h] : a.forecast?.[h - hour - 1]); return Array.from({ length: 48 }, (_, i) => { const h = i >> 1, v = at(h); if (v === undefined) return null; const next = at(h + 1); return i % 2 && next !== undefined && (h < hour || h > hour) ? (share(v) + share(next)) / 2 : share(v); }); };
/** Stretches at the limit, as [first, last + 1] half hours */
function stretches(cells: (number | null)[], until: number) { const out: [number, number][] = []; cells.slice(0, until + 1).forEach((v, i) => { if (v === null || v < FULL) return; const last = out.at(-1); if (last && last[1] === i) last[1] = i + 1; else out.push([i, i + 1]); }); return out; }
const hoursText = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} h`;

export function AgentWorkloadScreen({ title = "Workload", agents, runsYesterday, now: nowProp, onSelect, loading, empty, workspace = "AgentUI", onNavigate, className }: AgentWorkloadScreenProps) {
  const real = useNow(nowProp === undefined, 20_000), now = nowProp ?? real, date = new Date(now), hour = date.getHours(), minute = date.getMinutes(), half = hour * 2 + (minute >= 30 ? 1 : 0);
  const made = useMemo(() => sample(hour), [hour]), list = empty ? [] : agents ?? made, wait = loading || !now;
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = list.map((a) => { const cells = halves(a, hour), full = stretches(cells, half); return { a, cells, full, now: cells[half] ?? 0, atLimit: full.reduce((s, [x, y]) => s + (y - x) / 2, 0), peak: Math.max(0, ...cells.slice(0, half + 1).map((v) => v ?? 0)), runs: total(a.runs) }; });
  const runs = rows.reduce((s, r) => s + r.runs, 0), before = runsYesterday ?? (agents ? undefined : Math.round(runs * 0.88)), by = before ? Math.round(((runs - before) / before) * 100) : null;
  const longest = rows.reduce<{ s: number; name: string; h: number }>((best, r) => (r.a.waits ?? []).reduce((b, s, h) => (Number.isFinite(s) && s > b.s ? { s, name: r.a.name, h } : b), best), { s: 0, name: "", h: 0 });
  const limitHours = rows.reduce((s, r) => s + r.atLimit, 0), busiest = [...rows].sort((x, y) => y.atLimit - x.atLimit)[0];
  const open = rows.find((r) => r.a.id === openId);

  const area = useWorkArea({
    newTab: false, defaultOpen: false,
    tabs: [{ id: "agent", title: "Agent", icon: "agents", content: open ? (
      <Detail key={open.a.id} leading={<PixelMark id={open.a.id} color={open.a.color && toneColor(open.a.color)} size={28} />} title={open.a.name} text={`Up to ${open.a.limit} runs at once`}>
        <DetailSection title="Today"><Facts items={[{ label: "Load now", value: pct(open.now) }, { label: "At its limit", value: hoursText(open.atLimit) }, { label: "Peak", value: pct(open.peak) }, { label: "Runs", value: open.runs.toLocaleString("en-US") }, { label: "Longest wait", value: formatDuration(Math.max(0, ...(open.a.waits ?? []).filter(Number.isFinite)) * 1000) }]} /></DetailSection>
        <DetailSection title="Hour by hour"><div className="ax-agent-workload-day"><div role="img" aria-label={`Load per hour, ${pct(open.peak)} at most`}>{Array.from({ length: 24 }, (_, h) => { const v = open.cells[h * 2]; return <i key={h} data-ahead={h > hour || undefined} data-full={(v ?? 0) >= FULL || undefined} title={v === null ? `${clock(h * 2)}: no data` : `${clock(h * 2)}: ${pct(v)}${h > hour ? " expected" : ""}`} style={{ height: `${Math.max(3, (v ?? 0) * 100)}%` }} />; })}</div><p className="ax-muted ax-num"><span>00:00</span><span>12:00</span><span>24:00</span></p></div></DetailSection>
        <DetailSection title="At its limit">{open.full.length ? <ul className="ax-agent-workload-full">{open.full.map(([x, y]) => <li key={x} className="ax-num"><span>{clock(x)} to {y > half ? "now" : clock(y)}</span><span className="ax-muted">{hoursText((y - x) / 2)}</span></li>)}</ul> : <p className="ax-muted">Not once today</p>}</DetailSection>
      </Detail>
    ) : <EmptyState bare tall icon={null} title="No agent open" text="Pick one to see its day hour by hour." /> }],
  });
  const current = area.isOpen ? openId : null;
  const toggle = (id: string) => { if (current === id) { area.setOpen(false); onSelect?.(null); } else { setOpenId(id); area.show("agent"); onSelect?.(id); } };

  return (
    <AppShell active="Agents" nav={agentNav({ Inbox: 5 })} sideCards={false} workspace={workspace} onNavigate={onNavigate} workArea={area} panelTitle="Agent" className={cx("ax-agent-workload", className)}>
      <Styles id="agent-workload" css={css} />
      <PageHeader title={title}>{!wait && <span className="ax-muted ax-num ax-agent-workload-when">Today, {clock(hour * 2).slice(0, 3)}{String(minute).padStart(2, "0")}</span>}</PageHeader>
      <Page width={980}>
        {wait ? <Loading label="Loading workload"><Skeleton height={230} radius={12} /><div className="ax-agent-workload-stats">{[0, 1, 2].map((i) => <div key={i}><Skeleton width={80} height={11} /><div style={{ height: 10 }} /><Skeleton width={56} height={20} /></div>)}</div><SkeletonRows count={5} text={false} /></Loading>
          : !rows.length ? <EmptyState icon={<ShellIcon name="agents" />} title="No agent ran today" text="As soon as one works, its day shows up here." /> : <>
            <Heat rows={rows} half={half} minute={minute} onOpen={toggle} />
            <dl className="ax-agent-workload-stats">
              <div><dt>Runs today</dt><dd className="ax-num">{runs.toLocaleString("en-US")}</dd><small className="ax-num ax-cut">{by === null ? "" : by === 0 ? "Same as yesterday" : `${by > 0 ? "↑" : "↓"}${Math.abs(by)}% on yesterday`}</small></div>
              <div><dt>At the limit</dt><dd className="ax-num">{hoursText(limitHours)}</dd><small className="ax-cut">{limitHours && busiest ? `Most: ${busiest.a.name}` : "Room everywhere"}</small></div>
              <div><dt>Longest wait</dt><dd className="ax-num">{longest.s ? formatDuration(longest.s * 1000) : "None"}</dd><small className="ax-cut">{longest.s ? `${longest.name}, ${clock(longest.h * 2)}` : "Nothing waited"}</small></div>
            </dl>
            <div className="ax-agent-workload-cols" aria-hidden="true"><span>Agent</span><span>Load now</span><span data-col="limit">At limit</span><span data-col="peak">Peak</span><span data-col="runs">Runs</span></div>
            <List label="Agents">{rows.map((r) => <li key={r.a.id}><button type="button" data-rove aria-expanded={current === r.a.id} aria-current={current === r.a.id ? "true" : undefined} className="ax-agent-workload-row" aria-label={`${r.a.name}, ${pct(r.now)} now, ${hoursText(r.atLimit)} at the limit, peak ${pct(r.peak)}, ${r.runs} runs`} onClick={() => toggle(r.a.id)}>
              <span className="ax-agent-workload-name"><PixelMark id={r.a.id} color={r.a.color && toneColor(r.a.color)} size={20} /><span className="ax-cut" title={r.a.name}>{r.a.name}</span></span>
              <span className="ax-agent-workload-now"><span data-full={r.now >= FULL || undefined}><i style={{ width: pct(r.now) }} /></span><b className="ax-num">{pct(r.now)}</b>{r.now >= FULL && <Icon name="alert" size={13} />}</span>
              <span className="ax-num" data-col="limit">{hoursText(r.atLimit)}</span><span className="ax-num" data-col="peak">{pct(r.peak)}</span><span className="ax-num" data-col="runs">{r.runs.toLocaleString("en-US")}</span>
            </button></li>)}</List>
          </>}
      </Page>
    </AppShell>
  );
}

type HeatRow = { a: AgentWorkloadAgent; cells: (number | null)[] };
function Heat({ rows, half, minute, onOpen }: { rows: HeatRow[]; half: number; minute: number; onOpen: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null), phone = useWidth(box, 800) < 520, size = phone ? 2 : 1, columns = 48 / size;
  const [at, setAt] = useState<{ row: number; col: number } | null>(null), [read, setRead] = useState("");
  const now = Math.floor(half / size), part = phone ? minute / 60 : (minute % 30) / 30, spot = ((now + part) / columns) * 100;
  const cell = (r: HeatRow, c: number) => { const l = r.cells.slice(c * size, (c + 1) * size).flatMap((v) => (v === null ? [] : [v])); return l.length ? l.reduce((x, y) => x + y, 0) / l.length : null; };
  const pick = at && rows[at.row] && at.col < columns ? at : null;
  const words = (p: { row: number; col: number }) => { const r = rows[p.row], v = cell(r, p.col), x = p.col * size; return { name: r.a.name, time: `${clock(x)} to ${clock(x + size)}`, load: v === null ? "No data" : `${pct(v)}${p.col > now ? " expected" : v >= FULL ? ", at its limit" : " of its limit"}` }; };
  const keys = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape" && at) { e.preventDefault(); e.stopPropagation(); return setAt(null); }
    if (e.key === "Enter" && pick) { e.preventDefault(); return onOpen(rows[pick.row].a.id); }
    const p = pick ?? { row: 0, col: now }, to = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0], Home: [0, -99], End: [0, 99] }[e.key];
    if (!to) return;
    e.preventDefault();
    const next = pick ? { row: clamp(p.row + to[0], 0, rows.length - 1), col: clamp(p.col + to[1], 0, columns - 1) } : p, w = words(next);
    setAt(next); setRead(`${w.name}, ${w.time}: ${w.load}`);
  };
  const tip = pick && words(pick);
  return (
    <section ref={box} className="ax-agent-workload-map" data-phone={phone || undefined}>
      <div role="img" tabIndex={0} aria-label={`Load of ${rows.length} ${rows.length === 1 ? "agent" : "agents"} today, ${phone ? "hour by hour" : "by the half hour"}`} className="ax-agent-workload-grid" onKeyDown={keys} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}
        onPointerOver={(e) => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-cell]"); if (el) { const [row, col] = el.dataset.cell!.split(":").map(Number); setAt({ row, col }); } }}>
        {rows.map((r, row) => <div key={r.a.id} className="ax-agent-workload-line"><span className="ax-cut" title={r.a.name}>{r.a.name}</span><div style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>{Array.from({ length: columns }, (_, col) => { const v = cell(r, col), on = pick?.row === row && pick.col === col; return <i key={col} data-cell={`${row}:${col}`} data-on={on || undefined} data-kind={v === null ? "none" : col > now ? "ahead" : col === now ? "now" : undefined} style={{ "--v": `${v === null ? 0 : Math.round(8 + v * 92)}%`, "--part": pct(part), animationDelay: `${(row + col / 2) * 9}ms` } as CSSProperties} />; })}</div></div>)}
        {tip && pick && <span className="ax-agent-workload-tip ax-num" aria-hidden="true" data-under={pick.row === 0 || undefined} style={{ "--x": (pick.col + 0.5) / columns, top: `${((pick.row + (pick.row === 0 ? 1 : 0)) / rows.length) * 100}%` } as CSSProperties}><b>{tip.name}</b> {tip.load}<br />{tip.time}</span>}
      </div>
      <div className="ax-agent-workload-axis ax-num" aria-hidden="true"><div>{[0, 6, 12, 18, 24].map((h) => <span key={h} data-hide={Math.abs(h / 0.24 - spot) < (phone ? 13 : 6) || undefined} style={{ left: `${(h / 24) * 100}%` }}>{String(h).padStart(2, "0")}:00</span>)}<b style={{ left: `${clamp(spot, 3, 97)}%` }}>Now</b></div></div>
      <p className="ax-agent-workload-legend" aria-hidden="true"><span>Free</span>{[8, 31, 54, 77, 100].map((v) => <i key={v} style={{ "--v": `${v}%` } as CSSProperties} />)}<span>At its limit</span><i data-kind="ahead" style={{ "--v": "60%" } as CSSProperties} /><span>Expected</span></p>
      <Live>{read}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-agent-workload-when { margin-left: 8px; font-size: 12px; }
.ax-agent-workload-map { padding: 16px 18px 12px; border-radius: var(--x-rl); box-shadow: var(--x-shadow); } .ax-agent-workload-grid { position: relative; border-radius: 6px; outline-offset: 5px; }
.ax-agent-workload-line { display: flex; align-items: center; height: 28px; } .ax-agent-workload-line > span { flex: none; width: 104px; padding-right: 12px; font-size: 12px; color: var(--x-muted); } .ax-agent-workload-line > div { display: grid; flex: 1; min-width: 0; height: 100%; }
.ax-agent-workload-map i { --c: color-mix(in srgb, var(--x-blue) var(--v), var(--x-surface)); display: block; position: relative; margin: 1.5px 1px; border-radius: 3.5px; background: var(--c); animation: ax-agent-workload-in .3s var(--x-ease) backwards; }
.ax-agent-workload-map i[data-kind="none"] { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-agent-workload-map i[data-kind="ahead"] { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--c) 55%, var(--x-surface)) 0 2px, color-mix(in srgb, var(--c) 18%, var(--x-surface)) 2px 4px); }
.ax-agent-workload-map i[data-kind="now"] { background: linear-gradient(90deg, var(--c) var(--part), color-mix(in srgb, var(--c) 28%, var(--x-surface)) var(--part)); animation: ax-agent-workload-breathe 2.8s ease-in-out infinite alternate; } .ax-agent-workload-map i[data-on] { z-index: 1; box-shadow: 0 0 0 1.5px var(--x-ink); }
.ax-agent-workload-tip { position: absolute; z-index: 3; left: calc(104px + (100% - 104px) * var(--x)); translate: clamp(-88%, calc(var(--x) * -100%), -12%) calc(-100% - 6px); padding: 6px 10px; border-radius: var(--x-r); font-size: 12px; line-height: 17px; white-space: nowrap; pointer-events: none; color: var(--x-muted); background: var(--x-overlay); box-shadow: var(--x-pop); } .ax-agent-workload-tip[data-under] { translate: clamp(-88%, calc(var(--x) * -100%), -12%) 6px; } .ax-agent-workload-tip b { font-weight: 500; color: var(--x-ink); }
.ax-agent-workload-axis { height: 22px; padding-left: 104px; font-size: 11px; color: var(--x-faint); } .ax-agent-workload-axis > div { position: relative; height: 100%; } .ax-agent-workload-axis :is(span, b) { position: absolute; top: 5px; line-height: 16px; translate: -50% 0; } .ax-agent-workload-axis span:first-child { translate: 0; } .ax-agent-workload-axis span:nth-child(5) { translate: -100% 0; } .ax-agent-workload-axis [data-hide] { visibility: hidden; } .ax-agent-workload-axis b { padding: 0 7px; border-radius: 99px; font-weight: 500; color: var(--x-on-primary); background: var(--x-primary); transition: left .4s var(--x-ease); }
.ax-agent-workload-legend { display: flex; white-space: nowrap; align-items: center; gap: 3px; margin-top: 10px; font-size: 12px; color: var(--x-muted); } .ax-agent-workload-legend span { margin: 0 5px; } .ax-agent-workload-legend span:first-child { margin-left: 0; } .ax-agent-workload-legend i { flex: 0 1 14px; width: 14px; height: 12px; margin: 0; } .ax-agent-workload-legend i[data-kind] { margin-left: 12px; }
.ax-agent-workload-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 14px 0 20px; } .ax-agent-workload-stats > div { padding: 12px 16px; border-radius: var(--x-rl); box-shadow: 0 0 0 .5px var(--x-border2); min-width: 0; } .ax-agent-workload-stats dt { font-size: 12px; color: var(--x-muted); } .ax-agent-workload-stats dd { margin: 2px 0; font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.01em; } .ax-agent-workload-stats small { display: block; min-height: 18px; font-size: 12px; color: var(--x-muted); }
.ax-agent-workload-cols, .ax-agent-workload-row { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.6fr) 64px 56px 56px; align-items: center; gap: 14px; padding: 0 10px; } .ax-agent-workload-cols { height: 30px; font-size: 12px; color: var(--x-muted); } .ax-agent-workload :is(.ax-agent-workload-cols, .ax-agent-workload-row) [data-col] { text-align: right; }
.ax-agent-workload-row { width: 100%; min-height: 42px; border-radius: var(--x-r); text-align: left; } .ax-agent-workload-row:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-agent-workload-row[aria-current] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-workload-row:focus-visible { outline-offset: -2px; }
.ax-agent-workload-name, .ax-agent-workload-now { display: flex; align-items: center; gap: 10px; min-width: 0; } .ax-agent-workload-now > span { flex: 1; height: 6px; border-radius: 3px; overflow: hidden; background: color-mix(in srgb, var(--x-ink) 7%, transparent); } .ax-agent-workload-now i { display: block; height: 100%; border-radius: 3px; background: var(--x-blue); transition: width .4s var(--x-ease); } .ax-agent-workload-now [data-full] i { background: var(--x-amber); } .ax-agent-workload-now b { width: 38px; font-weight: 400; text-align: right; } .ax-agent-workload-now svg { flex: none; color: var(--x-amber); margin-right: -23px; }
.ax-agent-workload-now { padding-right: 23px; }
.ax-agent-workload-day > div { display: flex; align-items: flex-end; gap: 2px; height: 76px; } .ax-agent-workload-day i { flex: 1; border-radius: 2px 2px 0 0; background: var(--x-blue); } .ax-agent-workload-day i[data-full] { background: var(--x-amber); } .ax-agent-workload-day i[data-ahead] { opacity: .3; } .ax-agent-workload-day p { display: flex; justify-content: space-between; margin-top: 5px; font-size: 12px; }
.ax-agent-workload-full li { display: flex; justify-content: space-between; min-height: 26px; align-items: center; }
@keyframes ax-agent-workload-in { from { opacity: 0; transform: scale(.6); } }
@keyframes ax-agent-workload-breathe { to { opacity: .68; } }
.ax-agent-workload-map[data-phone] { padding: 12px; } [data-phone] .ax-agent-workload-line { display: block; height: 40px; } [data-phone] .ax-agent-workload-line > span { display: block; width: auto; line-height: 18px; } [data-phone] .ax-agent-workload-line > div { height: 18px; } [data-phone] .ax-agent-workload-axis { padding: 0; } [data-phone] .ax-agent-workload-tip { left: calc(100% * var(--x)); }
@container ax-shell-main (max-width: 640px) { .ax-agent-workload [data-col="runs"] { display: none; } .ax-agent-workload-cols, .ax-agent-workload-row { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.2fr) 56px 44px; } }
@container ax-shell-main (max-width: 480px) { .ax-agent-workload-stats { gap: 6px; } .ax-agent-workload-stats > div { padding: 9px 8px; } .ax-agent-workload-stats dt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ax-agent-workload-stats dd { font-size: 16px; line-height: 22px; } .ax-agent-workload-now > span { display: none; } .ax-agent-workload-now { justify-content: flex-end; } .ax-agent-workload-cols, .ax-agent-workload-row { grid-template-columns: minmax(0, 1fr) 78px 48px; gap: 8px; } .ax-agent-workload [data-col="peak"] { display: none; } .ax-agent-workload-cols > :nth-child(2) { text-align: right; padding-right: 23px; } }
@media (prefers-reduced-motion: reduce) { .ax-agent-workload-map i { animation: none !important; } }
`;
