"use client";
import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { AgentStyles, Tag, clamp, formatCompact, toneColor, type Tone } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useControllable, useWidth } from "../lib/core";
import { NumberInput } from "./number-input";
import { Popover } from "./popover";
import { SegmentedControl } from "./segmented-control";
import { TextField } from "./text-field";

export type PlannedRun = {
  id: string;
  name: string;
  /** Start, in minutes after midnight */
  at: number;
  /** Tokens per minute at its peak */
  peak: number;
  /** Minutes until it reaches its peak */
  rise?: number;
  /** Minutes until its load has halved again */
  halfLife?: number;
  /** Which days it runs on */
  days?: "daily" | "weekdays" | "weekend";
  /** Any CSS color */
  color?: string;
};
export type RateLimitPlannerProps = {
  /** The runs, controlled; pair with onRunsChange */
  runs?: PlannedRun[];
  defaultRuns?: PlannedRun[];
  /** Called on every drag, Spread out, edit, add and remove */
  onRunsChange?: (runs: PlannedRun[]) => void;
  /** The API's limit in tokens per minute */
  limit: number;
  /** Share of the limit to stay under */
  buffer?: number;
  /** Hour the 24-hour window starts at */
  startHour?: number;
  /** A fixed time to check against, e.g. a nightly batch */
  checkpoint?: { at: number; label: string };
  /** The time now, in minutes after midnight; runs that already started stay put */
  now?: number;
  /** Measured tokens per minute from the window's start up to now, one value per minute */
  actual?: number[];
  /** Runs with days set to the other kind are left out */
  today?: "weekdays" | "weekend";
  /** Id of the run shown in its color, controlled */
  selected?: string;
  onSelectedChange?: (id: string) => void;
  title?: string;
  className?: string;
};

const DAY = 1440, STEP = 5, SNAP = 15, N = DAY / STEP + 1, HEIGHT = 132;
const PALETTE: Tone[] = ["blue", "purple", "teal", "orange", "pink", "green", "amber"];
const num = (n: number | undefined, fallback: number, min = 0) => (Number.isFinite(n) && n! >= min ? n! : fallback);
const wrap = (n: number) => ((num(n, 0, -Infinity) % DAY) + DAY) % DAY;
const clock = (n: number) => `${String(Math.floor(wrap(n) / 60)).padStart(2, "0")}:${String(Math.floor(wrap(n) % 60)).padStart(2, "0")}`;
const span = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`);

type Load = { peak: number; rise: number; half: number };
const shape = (r: PlannedRun): Load => ({ peak: num(r.peak, 0), rise: num(r.rise, 30, 1), half: num(r.halfLife, 45, 1) });
/** An S-shaped climb to the peak, then a tail that halves every half-life; 0 once it is below 4% */
function load(s: Load, t: number) {
  if (t <= 0) return 0;
  if (t < s.rise) { const x = t / s.rise; return s.peak * x * x * (3 - 2 * x); }
  const share = 0.5 ** ((t - s.rise) / s.half);
  return share < 0.04 ? 0 : s.peak * share;
}
const add = (base: number[], s: Load, pos: number) => base.map((v, i) => v + load(s, i * STEP - pos));
/** The nearest start where the day stays under `target`, or the one with the lowest peak */
function findSpot(base: number[], s: Load, from: number, last: number, near: number, target: number) {
  let best = near, score = Infinity;
  for (let pos = Math.ceil(from / SNAP) * SNAP; pos <= last; pos += SNAP) {
    let top = 0;
    for (let i = Math.floor(pos / STEP); i < N; i++) { const own = load(s, i * STEP - pos); if (own > 0) top = Math.max(top, base[i] + own); }
    const value = top <= target ? Math.abs(pos - near) / DAY - 2 : top / (target || 1);
    if (value < score) { score = value; best = pos; }
  }
  return best;
}

export function RateLimitPlanner({ runs, defaultRuns = [], onRunsChange, limit, buffer = 0.8, startHour = 6, checkpoint, now, actual, today = "weekdays", selected, onSelectedChange, title = "Rate limit", className }: RateLimitPlannerProps) {
  const [all, setAll] = useControllable(runs, defaultRuns, onRunsChange);
  const [picked, setPicked] = useControllable<string | undefined>(selected, undefined, (id) => id !== undefined && onSelectedChange?.(id));
  const [settings, setSettings] = useState<string | null>(null);
  const [ghosts, setGhosts] = useState<{ run: PlannedRun; index: number }[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const known = useRef(new Set(all.map((r) => r.id)));
  const root = useRef<HTMLElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 520);
  const uid = useId();

  const start = wrap(num(startHour, 6) * 60);
  const pos = (at: number) => wrap(at - start);
  const nowPos = Number.isFinite(now) ? pos(now!) : 0;
  const max = num(limit, 0) || 1, target = max * clamp(num(buffer, 0.8), 0, 1);
  const list = all.filter((r) => !r.days || r.days === "daily" || r.days === today);
  const last = (s: Load) => Math.max(0, Math.floor((DAY - s.rise - s.half) / SNAP) * SNAP);
  const started = (r: PlannedRun) => Number.isFinite(now) && pos(r.at) < nowPos;
  const color = (r: PlannedRun) => r.color ?? toneColor(PALETTE[Math.max(0, all.indexOf(r)) % PALETTE.length]);
  const sum = (some: PlannedRun[]) => some.reduce((base, r) => add(base, shape(r), pos(r.at)), Array<number>(N).fill(0));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const total = useMemo(() => sum(list), [all, start, today]);
  const measured = actual && Number.isFinite(now) ? Array.from({ length: Math.min(N, Math.floor(nowPos / STEP) + 1) }, (_, i) => num(actual[i * STEP], num(actual[actual.length - 1], 0))) : null;

  const top = Math.max(0, ...total), topAt = total.indexOf(top);
  const over = total.filter((v) => v > max).length * STEP;
  const status = top > max ? { tone: "red", text: "Over the limit" } : top > target ? { tone: "amber", text: "Close to limit" } : { tone: "green", text: "Under the limit" };
  const active = list.find((r) => r.id === picked) ?? list[0];

  const update = (id: string, change: Partial<PlannedRun>) => setAll(all.map((r) => (r.id === id ? { ...r, ...change } : r)));
  const move = (r: PlannedRun, to: number) => {
    if (started(r)) return;
    const snapped = clamp(Math.round(to / SNAP) * SNAP, Math.ceil(nowPos / SNAP) * SNAP, Math.max(last(shape(r)), Math.ceil(nowPos / SNAP) * SNAP));
    if (snapped !== pos(r.at)) update(r.id, { at: wrap(start + snapped) });
  };
  const spread = () => {
    let base = sum(list.filter(started));
    const to = new Map<string, number>();
    for (const r of list.filter((r) => !started(r)).sort((a, b) => shape(b).peak - shape(a).peak)) {
      const s = shape(r), at = findSpot(base, s, nowPos, last(s), pos(r.at), target);
      base = add(base, s, at);
      to.set(r.id, wrap(start + at));
    }
    if (Math.max(...base) < top || top <= target) setAll(all.map((r) => (to.has(r.id) ? { ...r, at: to.get(r.id)! } : r)));
  };
  const addRun = () => {
    let n = all.length + 1;
    while (all.some((r) => r.id === `run-${n}`)) n++;
    const run = { id: `run-${n}`, name: "New run", at: 0, peak: Math.round(max * 0.2), rise: 30, halfLife: 45 };
    const s = shape(run);
    run.at = wrap(start + findSpot(total, s, nowPos, last(s), Math.max(nowPos, 240), target));
    setAll([...all, run]);
    setPicked(run.id);
    setSettings(run.id);
  };
  const remove = (r: PlannedRun) => {
    const i = list.indexOf(r), next = list[i + 1] ?? list[i - 1];
    setGhosts((g) => [...g, { run: r, index: i }]);
    setTimeout(() => setGhosts((g) => g.filter((x) => x.run !== r)), 260);
    setAll(all.filter((x) => x !== r));
    setSettings(null);
    requestAnimationFrame(() => (root.current?.querySelector<HTMLElement>(next ? `[data-bar="${CSS.escape(next.id)}"]` : "[data-add]"))?.focus());
  };
  const keys = (e: KeyboardEvent, r: PlannedRun) => {
    const at = pos(r.at), far = e.shiftKey ? 60 : SNAP;
    const to = ({ ArrowLeft: at - far, ArrowDown: at - far, ArrowRight: at + far, ArrowUp: at + far, PageUp: at + 60, PageDown: at - 60, Home: nowPos, End: DAY } as Record<string, number>)[e.key];
    if (to !== undefined) { e.preventDefault(); move(r, to); }
    else if (e.key === "Enter") { e.preventDefault(); setSettings(r.id); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(r); }
  };
  const grab = (e: PointerEvent<HTMLElement>, r: PlannedRun) => {
    setPicked(r.id);
    if (e.button !== 0 || started(r)) return;
    const el = e.currentTarget, x = e.clientX, from = pos(r.at), scale = DAY / (el.parentElement!.clientWidth || 1);
    el.setPointerCapture?.(e.pointerId);
    setDragging(r.id);
    const drag = (ev: globalThis.PointerEvent) => latest.current(r.id, from + (ev.clientX - x) * scale);
    const end = () => { el.removeEventListener("pointermove", drag); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); setDragging(null); };
    el.addEventListener("pointermove", drag); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  };
  const latest = useRef((_id: string, _to: number) => {});
  latest.current = (id, to) => { const r = all.find((x) => x.id === id); if (r) move(r, to); };

  /* What the footer says about the picked run */
  const facts = active && (() => {
    const s = shape(active), at = pos(active.at);
    let high = 0, highAt = 0, minutes = 0;
    total.forEach((v, i) => { if (load(s, i * STEP - at) > 0) { if (v > high) { high = v; highAt = i * STEP; } if (v > max) minutes += STEP; } });
    const mates = list.filter((r) => r !== active && load(shape(r), highAt - pos(r.at)) > shape(r).peak * 0.05).map((r) => r.name);
    const together = mates.length ? `Together with ${mates.join(" and ")} it ` : "It ";
    const text = [`${active.name} ${started(active) ? "started" : "starts"} at ${clock(active.at)} and peaks at ${formatCompact(s.peak)} at ${clock(active.at + s.rise)}.`,
      high > max ? `${together}is over the limit for ${span(minutes)}.` : high > target ? `${together}comes close to the limit.` : "It fits."];
    if (checkpoint) { const rest = load(s, pos(checkpoint.at) - at); text.push(rest > 0 ? `Still running at ${clock(checkpoint.at)} (${checkpoint.label}).` : ""); }
    const better = !started(active) && high > target ? findSpot(sum(list.filter((r) => r !== active)), s, nowPos, last(s), at, target) : at;
    return { text: text.filter(Boolean).join(" "), better };
  })();
  const used = measured?.reduce((a, b) => a + b, 0) ?? 0;
  const planned = measured ? total.slice(0, measured.length).reduce((a, b) => a + b, 0) : 0;
  const drift = measured && planned > 0 ? Math.round((used / planned - 1) * 100) : null;
  const pending = checkpoint ? list.filter((r) => load(shape(r), pos(checkpoint.at) - pos(r.at)) > 0) : [];

  /* Chart */
  const high = Math.max(max * 1.12, top * 1.08, ...(measured ?? []));
  const px = (i: number) => ((i * STEP) / DAY) * width;
  const py = (v: number) => HEIGHT - (v / high) * (HEIGHT - 8);
  const lineOf = (values: number[]) => values.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join("");
  const area = (values: number[]) => `${lineOf(values)}L${px(values.length - 1).toFixed(1)} ${HEIGHT}L0 ${HEIGHT}Z`;
  const own = active ? add(Array<number>(N).fill(0), shape(active), pos(active.at)) : null;
  const tip = hover !== null ? { i: hover, at: start + hover * STEP } : null;
  const hours = Array.from({ length: 24 / (width < 420 ? 6 : 3) }, (_, i) => i * (width < 420 ? 6 : 3) * 60);
  const pct = (minutes: number) => `${(minutes / DAY) * 100}%`;

  const rows: { run: PlannedRun; ghost?: boolean }[] = list.map((run) => ({ run }));
  ghosts.forEach((g) => rows.splice(g.index, 0, { run: g.run, ghost: true }));

  return (
    <section ref={root} className={cx("ax ax-card ax-rate-limit-planner", className)} aria-label={title}>
      <Styles id="rate-limit-planner" css={css} /><AgentStyles />
      <header>
        <b>{title}</b><Tag tone={status.tone}>{status.text}</Tag>
        <span className="ax-num ax-muted">Peak {formatCompact(top)} of {formatCompact(max)}/min{list.length > 0 && ` at ${clock(start + topAt * STEP)}`}{over > 0 && `, ${span(over)} over`}</span>
        <AxButton tone="secondary" disabled={!list.some((r) => !started(r))} onClick={spread}>Spread out</AxButton>
      </header>
      <div className="ax-rate-limit-planner__line ax-rate-limit-planner__chart" aria-hidden="true">
        <div className="ax-rate-limit-planner__scale ax-num"><span style={{ top: py(max) }}>{formatCompact(max)}</span><span style={{ top: py(target) }} data-soft>{Math.round((target / max) * 100)}%</span></div>
        <div ref={plot} className="ax-rate-limit-planner__plot" onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(clamp(Math.round(((e.clientX - r.left) / (r.width || 1)) * (N - 1)), 0, N - 1)); }} onPointerLeave={() => setHover(null)}>
          <svg width={width} height={HEIGHT} style={{ overflow: "visible" }}>
            <defs>
              <pattern id={`${uid}h`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--x-red)" opacity=".12" /><rect width="2" height="6" fill="var(--x-red)" opacity=".7" /></pattern>
              <clipPath id={`${uid}o`}><rect width={width} height={Math.max(0, py(max))} /></clipPath>
              <clipPath id={`${uid}n`}><rect x={measured ? px(nowPos / STEP) : 0} width={width} y={-10} height={HEIGHT + 20} /></clipPath>
            </defs>
            <path className="ax-rate-limit-planner__area" d={area(total)} />
            {own && active && <path d={area(own)} fill={color(active)} opacity=".2" />}
            <path d={area(total)} fill={`url(#${uid}h)`} clipPath={`url(#${uid}o)`} />
            <path className="ax-rate-limit-planner__limit" d={`M0 ${py(max)}H${width}`} /><path className="ax-rate-limit-planner__limit" data-soft d={`M0 ${py(target)}H${width}`} />
            <path className="ax-rate-limit-planner__total" data-dashed={measured ? "" : undefined} d={lineOf(total)} clipPath={`url(#${uid}n)`} />
            {measured && <path className="ax-rate-limit-planner__total" d={lineOf(measured)} />}
            {checkpoint && <path className="ax-rate-limit-planner__mark" d={`M${px(pos(checkpoint.at) / STEP)} 0V${HEIGHT}`} />}
            {Number.isFinite(now) && <path className="ax-rate-limit-planner__now" d={`M${px(nowPos / STEP)} 0V${HEIGHT}`} />}
            {top > 0 && <circle className="ax-rate-limit-planner__peak" r="3.5" style={{ transform: `translate(${px(topAt)}px, ${py(top)}px)`, fill: toneColor(status.tone) }} />}
          </svg>
          {checkpoint && <span className="ax-rate-limit-planner__flag" data-end={pos(checkpoint.at) > DAY * 0.7 || undefined} style={{ left: pct(pos(checkpoint.at)) }}>{checkpoint.label}</span>}
          {tip && <><i className="ax-rate-limit-planner__cursor" style={{ left: px(tip.i) }} />
            <div className="ax-rate-limit-planner__tip ax-num" style={{ transform: `translate(${clamp(px(tip.i) + 10, 0, Math.max(0, width - 160))}px, 0)` }}>
              <b>{clock(tip.at)} · {formatCompact(measured && tip.i < measured.length ? measured[tip.i] : total[tip.i])}/min</b>
              {list.filter((r) => load(shape(r), tip.i * STEP - pos(r.at)) > 0).map((r) => <span key={r.id}><i style={{ background: color(r) }} /><span className="ax-cut">{r.name}</span>{formatCompact(load(shape(r), tip.i * STEP - pos(r.at)))}</span>)}
            </div></>}
          <div className="ax-rate-limit-planner__hours ax-num">{hours.map((h) => <span key={h} style={{ left: pct(h) }}>{clock(start + h)}</span>)}</div>
        </div>
      </div>

      <ul>
        {!rows.length && <li className="ax-rate-limit-planner__empty">No runs planned{all.length ? " for these days" : ""}.</li>}
        {rows.map(({ run: r, ghost }, i) => {
          const s = shape(r), at = pos(r.at), lock = started(r), running = lock && nowPos - at < s.rise + s.half * 3;
          const length = Math.min(DAY - at, s.rise + s.half * 3);
          return (
            <li key={`${r.id}${ghost ? "-gone" : ""}-${ghost ? "" : list.findIndex((x) => x.id === r.id) === i ? "" : i}`} data-gone={ghost || undefined} data-new={(!ghost && !known.current.has(r.id)) || undefined} aria-hidden={ghost} inert={ghost}
              className="ax-rate-limit-planner__line" data-on={r === active || undefined} style={{ "--tone": color(r) } as CSSProperties} onClick={() => setPicked(r.id)}>
              <span className="ax-rate-limit-planner__name"><i /><span className="ax-cut" title={r.name}>{r.name}</span></span>
              <div className="ax-rate-limit-planner__track">
                <div role="slider" tabIndex={0} data-bar={r.id} aria-label={r.name} aria-valuemin={0} aria-valuemax={DAY} aria-valuenow={at} aria-valuetext={`starts ${clock(r.at)}, peaks at ${formatCompact(s.peak)} tokens per minute`} aria-disabled={lock || undefined} aria-describedby={r === active ? `${uid}f` : undefined}
                  data-drag={dragging === r.id || undefined} data-running={running || undefined} style={{ left: pct(at), width: pct(length), "--rise": `${(s.rise / length) * 100}%` } as CSSProperties}
                  onPointerDown={(e) => grab(e, r)} onFocus={() => setPicked(r.id)} onKeyDown={(e) => keys(e, r)}><span className="ax-num">{clock(r.at)}</span></div>
              </div>
              <span className="ax-rate-limit-planner__tools">
                <AxButton square aria-label={`Remove ${r.name}`} onClick={() => remove(r)}><Icon name="trash" size={14} /></AxButton>
                <span style={{ position: "relative", display: "inline-flex" }}>
                  <AxButton square aria-label={`Settings of ${r.name}`} aria-haspopup="dialog" aria-expanded={settings === r.id} data-settings={r.id} onClick={() => setSettings(settings === r.id ? null : r.id)}>⋯</AxButton>
                  <Popover open={settings === r.id && !ghost} title="Run settings" width={264} align="end" focusOnOpen onClose={() => setSettings(null)}>
                    <div className="ax-rate-limit-planner__form">
                      <TextField label="Name" size="sm" value={r.name} onChange={(e) => update(r.id, { name: e.target.value })} />
                      <TextField label="Start" size="sm" type="time" step={SNAP * 60} disabled={lock} value={clock(r.at)} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (Number.isFinite(h + m) && (!Number.isFinite(now) || pos(h * 60 + m) >= nowPos)) update(r.id, { at: h * 60 + m }); }} />
                      <NumberInput label="Peak tokens/min" size="sm" min={0} step={1000} value={s.peak} onValueChange={(v) => update(r.id, { peak: v ?? 0 })} />
                      <NumberInput label="Rise" unit="min" size="sm" min={5} step={5} value={s.rise} onValueChange={(v) => update(r.id, { rise: v ?? 30 })} />
                      <NumberInput label="Halves every" unit="min" size="sm" min={5} step={5} value={s.half} onValueChange={(v) => update(r.id, { halfLife: v ?? 45 })} />
                      <SegmentedControl aria-label="Days" size="sm" fullWidth variant="tray" value={r.days ?? "daily"} onChange={(days) => update(r.id, { days })} options={[{ value: "daily", label: "Daily" }, { value: "weekdays", label: "Weekdays" }, { value: "weekend", label: "Weekend" }]} />
                    </div>
                  </Popover>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <AxButton data-add onClick={addRun}><Icon name="plus" size={14} /> Add run</AxButton>
      <footer>
        <p id={`${uid}f`} className="ax-num">{facts?.text ?? "Add a run to plan the day."}
          {checkpoint && <span className="ax-muted"> {clock(checkpoint.at)} {checkpoint.label}: {pending.length ? `${pending.map((r) => r.name).join(", ")} still running` : "nothing else running"}.</span>}
          {drift !== null && <span className="ax-muted"> Measured so far: {drift === 0 ? "as planned" : `${Math.abs(drift)}% ${drift > 0 ? "above" : "below"} plan`}.</span>}
        </p>
        {facts && active && facts.better !== pos(active.at) && <AxButton tone="secondary" className="ax-num" onClick={() => move(active, facts.better)}>Move to {clock(start + facts.better)}</AxButton>}
      </footer>
      <Live>{dragging ? "" : facts?.text}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-rate-limit-planner { width: 100%; container-type: inline-size; padding: 12px 14px; }
.ax-rate-limit-planner header { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; margin-bottom: 14px; }
.ax-rate-limit-planner header b { font-weight: 600; } .ax-rate-limit-planner header .ax-muted { font-size: 12px; } .ax-rate-limit-planner header .ax-btn { margin-left: auto; }
.ax-rate-limit-planner__line { display: grid; grid-template-columns: 112px minmax(0, 1fr) 60px; gap: 0 10px; align-items: center; }
.ax-rate-limit-planner__chart { margin-bottom: 28px; }
.ax-rate-limit-planner__scale { position: relative; height: ${HEIGHT}px; font-size: 11px; color: var(--x-red); text-align: right; }
.ax-rate-limit-planner__scale span { position: absolute; right: 0; line-height: 12px; margin-top: -6px; transition: top .35s var(--x-ease); } .ax-rate-limit-planner__scale [data-soft] { color: var(--x-faint); }
.ax-rate-limit-planner__plot { position: relative; height: ${HEIGHT}px; border-bottom: 1px solid var(--x-border2); }
.ax-rate-limit-planner__plot svg { display: block; } .ax-rate-limit-planner__plot path { transition: d .35s var(--x-ease); }
.ax-rate-limit-planner:has([data-drag]) .ax-rate-limit-planner__plot path { transition: none; }
.ax-rate-limit-planner__area { fill: var(--x-subtle); }
.ax-rate-limit-planner__total { fill: none; stroke: var(--x-ink); stroke-width: 1.5; stroke-linejoin: round; } .ax-rate-limit-planner__total[data-dashed] { stroke-dasharray: 4 3; opacity: .7; }
.ax-rate-limit-planner__limit { stroke: var(--x-red); stroke-width: 1; } .ax-rate-limit-planner__limit[data-soft] { stroke: var(--x-border2); stroke-dasharray: 2 3; }
.ax-rate-limit-planner__mark { stroke: var(--x-purple); stroke-dasharray: 3 3; } .ax-rate-limit-planner__now { stroke: var(--x-blue); stroke-width: 1.5; }
.ax-rate-limit-planner__peak { stroke: var(--x-surface); stroke-width: 1.5; transition: transform .35s var(--x-ease), fill .3s; }
.ax-rate-limit-planner__flag { position: absolute; top: -12px; padding-left: 5px; font-size: 11px; line-height: 12px; color: var(--x-purple); white-space: nowrap; } .ax-rate-limit-planner__flag[data-end] { transform: translateX(-100%); padding: 0 5px 0 0; }
.ax-rate-limit-planner__cursor { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--x-border2); }
.ax-rate-limit-planner__tip { position: absolute; left: 0; top: 0; z-index: 3; display: grid; gap: 2px; width: 156px; padding: 7px 9px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; line-height: 16px; pointer-events: none; transition: transform .12s ease-out; }
.ax-rate-limit-planner__tip b { font-weight: 600; } .ax-rate-limit-planner__tip > span { display: flex; align-items: center; gap: 6px; } .ax-rate-limit-planner__tip > span > .ax-cut { flex: 1; color: var(--x-muted); }
.ax-rate-limit-planner__tip i, .ax-rate-limit-planner__name i { width: 7px; height: 7px; border-radius: 2px; flex: none; }
.ax-rate-limit-planner__hours span { position: absolute; top: calc(100% + 5px); font-size: 11px; line-height: 14px; color: var(--x-faint); transform: translateX(-50%); } .ax-rate-limit-planner__hours span:first-child { transform: none; }
.ax-rate-limit-planner li.ax-rate-limit-planner__line { min-height: 36px; }
.ax-rate-limit-planner li[data-new] { animation: ax-rate-limit-planner-row .3s var(--x-ease); }
.ax-rate-limit-planner li[data-gone] { min-height: 0; height: 0; opacity: 0; overflow: hidden; animation: ax-rate-limit-planner-gone .25s var(--x-ease); }
.ax-rate-limit-planner__empty { padding: 14px 0; text-align: center; color: var(--x-muted); }
.ax-rate-limit-planner__name { display: flex; align-items: center; gap: 7px; min-width: 0; color: var(--x-muted); } .ax-rate-limit-planner__name i { background: var(--tone); }
.ax-rate-limit-planner li[data-on] .ax-rate-limit-planner__name { color: var(--x-ink); font-weight: 500; }
.ax-rate-limit-planner__track { position: relative; height: 26px; border-radius: 6px; background: var(--x-subtle); }
.ax-rate-limit-planner__track > div { position: absolute; top: 2px; bottom: 2px; min-width: 44px; display: flex; align-items: center; padding: 0 7px; overflow: hidden; border-radius: 5px; font-size: 11.5px; font-weight: 500; cursor: grab; touch-action: pan-y; user-select: none; -webkit-user-select: none;
  background: linear-gradient(90deg, color-mix(in srgb, var(--tone) 22%, var(--x-surface)), color-mix(in srgb, var(--tone) 52%, var(--x-surface)) var(--rise), color-mix(in srgb, var(--tone) 8%, var(--x-surface))); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 35%, transparent); transition: left .4s var(--x-ease), width .4s var(--x-ease), box-shadow .15s; }
.ax-rate-limit-planner li[data-on] .ax-rate-limit-planner__track > div { box-shadow: inset 0 0 0 1.5px var(--tone); }
.ax-rate-limit-planner__track > div[data-drag] { cursor: grabbing; transition: none; }
.ax-rate-limit-planner__track > div[aria-disabled] { cursor: default; opacity: .65; }
.ax-rate-limit-planner__track > div[data-running]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 35%, color-mix(in srgb, var(--x-surface) 65%, transparent) 50%, transparent 65%); animation: ax-rate-limit-planner-sheen 2.4s ease-in-out infinite; }
.ax-rate-limit-planner__tools { display: flex; justify-content: flex-end; opacity: 0; transition: opacity .15s; } .ax-rate-limit-planner li:is(:hover, :focus-within) .ax-rate-limit-planner__tools { opacity: 1; }
.ax-rate-limit-planner__form { display: grid; gap: 10px; }
.ax-rate-limit-planner > .ax-btn { margin: 4px 0 0 -10px; }
.ax-rate-limit-planner footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 40px; margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--x-border); font-size: 12px; line-height: 18px; }
@keyframes ax-rate-limit-planner-row { from { min-height: 0; height: 0; opacity: 0; } }
@keyframes ax-rate-limit-planner-gone { from { height: 36px; opacity: 1; } }
@keyframes ax-rate-limit-planner-sheen { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@container (max-width: 560px) {
  .ax-rate-limit-planner header .ax-muted { order: 1; width: 100%; }
  .ax-rate-limit-planner__chart { display: block; } .ax-rate-limit-planner__scale { display: none; }
  .ax-rate-limit-planner li.ax-rate-limit-planner__line { grid-template-columns: minmax(0, 1fr) 60px; padding: 4px 0; } .ax-rate-limit-planner__track { grid-area: 2 / 1 / 3 / 3; } .ax-rate-limit-planner__tools { grid-area: 1 / 2; }
}
@container (max-width: 420px) { .ax-rate-limit-planner footer { flex-direction: column; align-items: flex-start; } }
@media (hover: none) { .ax-rate-limit-planner li[data-on] .ax-rate-limit-planner__tools { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .ax-rate-limit-planner__track > div[data-running]::after { display: none; } }
`;
