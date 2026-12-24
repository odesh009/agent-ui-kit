"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AgentStyles, PixelMark, Tag, clamp, formatCompact, toneColor, type Tone } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useReducedMotion, useWidth } from "../lib/core";

export type RewindTask = {
  id: string;
  label: string;
  /** Seconds on the run's clock */
  start: number;
  end: number;
  failed?: boolean;
  tool?: string;
  tokens?: number;
};
/** Where the run was saved */
export type RewindCheckpoint = { id: string; at: number; label: string };
export type RewindBranch = {
  id: string;
  name: string;
  /** The attempt it was rewound from, and the checkpoint it starts at */
  parent?: string;
  checkpoint?: string;
  tasks: RewindTask[];
  checkpoints?: RewindCheckpoint[];
  /** How it ended */
  result?: { ok: boolean; label: string };
  /** A tone or any CSS color */
  tone?: string;
  /** Tokens in the context when it starts; for a retry, what its checkpoint restored by default */
  base?: number;
};
export type RewindBranchesProps = {
  /** The run's name */
  title?: string;
  /** In the order they ran; the first is the run itself, every other one a rewind */
  branches: RewindBranch[];
  /** The agent that runs it */
  agentId?: string;
  /** The context window in tokens */
  contextLimit?: number;
  /** How much faster than real time it plays */
  speed?: number;
  /** Plays the run again and again; off, it shows the end */
  autoPlay?: boolean;
  className?: string;
};

const LANE = 58, TOP = 14, BLOCK = 26, REWIND = 1100, HOLD = 3600, FADE = 400;
const TONES: Tone[] = ["blue", "purple", "teal", "orange", "pink"];
const fin = (n: number | undefined, fallback = 0) => (Number.isFinite(n) ? n! : fallback);

type Lane = RewindBranch & { index: number; from: number; up: number; start: number; end: number; restored: number; color: string; mark?: RewindCheckpoint };
function prepare(branches: RewindBranch[]): Lane[] {
  const lanes: Lane[] = [];
  branches.forEach((b, index) => {
    // Only an earlier attempt can be the parent, so there is no way around in circles
    const up = index === 0 ? -1 : Math.max(0, lanes.findIndex((l) => l.id === b.parent));
    const mark = up >= 0 ? lanes[up].checkpoints?.find((c) => c.id === b.checkpoint) : undefined;
    const tasks = b.tasks.map((t) => ({ ...t, start: fin(t.start), end: Math.max(fin(t.start), fin(t.end)) }));
    const from = mark ? fin(mark.at) : Math.min(...tasks.map((t) => t.start), Infinity);
    const start = Number.isFinite(from) ? from : up >= 0 ? lanes[up].start : 0;
    const restored = b.base ?? (up >= 0 ? lanes[up].restored + used(lanes[up].tasks, start) : 0);
    lanes.push({ ...b, tasks, index, up, mark, from: start, start, end: Math.max(start, ...tasks.map((t) => t.end)), restored, color: toneColor(b.tone ?? TONES[index % TONES.length]) });
  });
  return lanes;
}
/** Tokens the tasks have used up to a time */
const used = (tasks: RewindTask[], at: number) => tasks.reduce((sum, t) => sum + fin(t.tokens) * (t.end > t.start ? clamp((at - t.start) / (t.end - t.start), 0, 1) : +(at >= t.end)), 0);

export function RewindBranches({ title, branches, agentId = "agent", contextLimit = 200_000, speed = 5, autoPlay = true, className }: RewindBranchesProps) {
  const lanes = useMemo(() => prepare(branches), [branches]);
  const reduced = useReducedMotion();
  const plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 460);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [lit, setLit] = useState<number | null>(null);

  /* The film: every attempt runs, then the playhead sweeps back to the next one's checkpoint */
  const film = useMemo(() => {
    let at = 0;
    const scenes: { lane: number; kind: "run" | "rewind"; at: number; ms: number }[] = [];
    lanes.forEach((l, i) => {
      if (i) { scenes.push({ lane: i, kind: "rewind", at, ms: REWIND }); at += REWIND; }
      const ms = Math.max(300, ((l.end - l.start) * 1000) / Math.max(0.1, fin(speed, 5)));
      scenes.push({ lane: i, kind: "run", at, ms });
      at += ms;
    });
    return { scenes, end: at };
  }, [lanes, speed]);
  const plays = autoPlay && !reduced && lanes.length > 0;

  useEffect(() => {
    if (!plays) return setElapsed(null);
    if (paused) return;
    let last = performance.now(), frame = requestAnimationFrame(function tick(now) {
      const step = Math.min(100, now - last);
      last = now;
      setElapsed((e) => { const next = (e ?? 0) + step; return next > film.end + HOLD + FADE ? 0 : next; });
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [plays, paused, film]);

  const t = elapsed ?? film.end;
  const over = t >= film.end;
  const scene = film.scenes.findLast((s) => t >= s.at) ?? film.scenes[0];
  const p = scene ? clamp((t - scene.at) / scene.ms, 0, 1) : 1;
  const rewinding = scene?.kind === "rewind" && !over;
  const current = scene?.lane ?? 0;
  // How far each attempt got on the clock
  const head = (l: Lane) => (l.index < current ? l.end : l.index > current || rewinding ? l.start : l.start + (l.end - l.start) * (over ? 1 : p));
  // Everything the current attempt builds on; what lies outside is a dropped future
  const chain = (index: number) => { const map = new Map<number, number>(); for (let i = index, to = Infinity; i >= 0; to = lanes[i].from, i = lanes[i].up) map.set(i, to); return map; };
  const alive = chain(current);
  const bright = lit !== null ? chain(lit) : null;

  const last = Math.max(1, ...lanes.map((l) => l.end)), first = Math.min(...lanes.map((l) => l.start), last);
  const x = (s: number) => ((s - first) / (last - first || 1)) * Math.max(0, width - 8) + 1;
  const y = (i: number) => TOP + i * LANE;
  const from = scene && rewinding ? lanes[current - 1].end : 0;
  const ease = p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2;
  const playhead = lanes[current] && (rewinding ? { x: x(from + (lanes[current].from - from) * ease), y: y(current - 1) + (y(Math.max(0, lanes[current].up)) - y(current - 1)) * ease } : { x: x(head(lanes[current])), y: y(current) });
  const result = lanes[current]?.result;
  const said = rewinding ? `Rewound to ${lanes[current].mark?.label ?? "the start"}. ${lanes[current].name} starts.` : over && lanes.length ? `Run ended: ${lanes[current].name}${result ? `, ${result.label}` : ""}` : "";

  return (
    <section className={cx("ax ax-card ax-rewind-branches", className)} aria-label={title ?? "Run with rewinds"}>
      <Styles id="rewind-branches" css={css} /><AgentStyles />
      <header>
        <PixelMark id={agentId} color="blue" size={16} active={plays && !paused && !over} /><b className="ax-cut" title={title}>{title ?? "Run"}</b>
        <span className="ax-muted ax-num">{lanes.length} attempt{lanes.length === 1 ? "" : "s"}</span>
        {plays && <AxButton square aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused(!paused)}><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d={paused ? "M8 5l11 7-11 7z" : "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"} /></svg></AxButton>}
      </header>
      {!lanes.length ? <p className="ax-rewind-branches__empty">No attempts yet.</p> : (
        <div className="ax-rewind-branches__body" data-fade={(plays && t > film.end + HOLD) || undefined} style={{ height: lanes.length * LANE + 4 }}>
          <div className="ax-rewind-branches__names">
            {lanes.map((l) => {
              const shown = l.index <= current && !(rewinding && l.index === current);
              const cut = alive.get(l.index) ?? -Infinity;
              const own = used(l.tasks, head(l)), kept = used(l.tasks, Math.min(head(l), cut)), dropped = own - kept;
              const restored = l.restored, total = restored + own, max = Math.max(1, fin(contextLimit, 200_000));
              const share = (n: number) => `${clamp((n / max) * 100, 0, 100)}%`;
              return (
                <div key={`${l.id}-${l.index}`} data-hidden={!shown || undefined} inert={!shown} data-dim={(bright && !bright.has(l.index)) || undefined} style={{ top: y(l.index) - 4, "--tone": l.color } as CSSProperties}>
                  <button type="button" title={l.name} onFocus={() => setLit(l.index)} onBlur={() => setLit(null)} onPointerEnter={() => setLit(l.index)} onPointerLeave={() => setLit(null)}
                    aria-label={`${l.name}${l.up >= 0 ? `, from ${l.mark ? `checkpoint ${l.mark.label} of ` : ""}${lanes[l.up].name}` : ""}${l.result && head(l) >= l.end ? `, ${l.result.ok ? "succeeded" : "failed"}: ${l.result.label}` : ""}`}>
                    <PixelMark id={`${agentId}-${l.id}`} color={l.color} size={14} active={plays && !over && l.index === current && !rewinding} /><span className="ax-cut">{l.name}</span>
                  </button>
                  <span className="ax-rewind-branches__context" role="img" aria-label={`Context ${formatCompact(total)} of ${formatCompact(max)} tokens${restored ? `, ${formatCompact(restored)} restored` : ""}${dropped > 0 ? `, ${formatCompact(dropped)} dropped by a rewind` : ""}`}>
                    <span><i style={{ width: share(restored) }} data-restored /><i style={{ width: share(kept) }} /><i style={{ width: share(dropped) }} data-dropped /></span><em className="ax-num">{formatCompact(total).toLowerCase()}</em>
                  </span>
                </div>
              );
            })}
          </div>
          <div ref={plot} className="ax-rewind-branches__plot" dir="ltr">
            <svg width={width} height={lanes.length * LANE} aria-hidden="true">
              {lanes.map((l) => {
                if (l.up < 0 || l.index > current || (rewinding && l.index === current)) return null;
                const [x1, y1, y2] = [x(l.from), y(l.up) + BLOCK / 2, y(l.index) + BLOCK / 2];
                return <path key={l.index} d={`M${x1 - 6} ${y1}V${y2 - 8}Q${x1 - 6} ${y2} ${x1 + 2} ${y2}`} pathLength={1} style={{ stroke: alive.has(l.index) ? l.color : "var(--x-border2)" }} data-dim={(bright && !bright.has(l.index)) || undefined} />;
              })}
            </svg>
            {lanes.map((l) => l.index <= current && l.tasks.map((task, i) => {
              const now = head(l);
              if (now < task.start || (rewinding && l.index === current) || (l.index === current && !over && now <= task.start)) return null;
              const dead = task.start >= (alive.get(l.index) ?? -Infinity) - 1e-6;
              const end = Math.min(task.end, now), live = !over && l.index === current && now < task.end;
              return (
                <span key={`${l.index}-${task.id}-${i}`} className="ax-rewind-branches__task" title={`${task.label}${task.tool ? ` · ${task.tool}` : ""}${task.tokens ? ` · ${formatCompact(task.tokens)} tokens` : ""}`} data-dead={dead || undefined} data-live={live || undefined} data-failed={(task.failed && now >= task.end) || undefined}
                  data-dim={(bright && !(task.start < (bright.get(l.index) ?? -Infinity))) || undefined}
                  style={{ left: x(task.start) + 1, top: y(l.index), width: Math.max(4, x(end) - x(task.start) - 2), "--tone": l.color } as CSSProperties}>
                  {task.failed && now >= task.end && <Icon name="close" size={12} strokeWidth={2.4} />}<bdi className="ax-cut">{task.label}</bdi>
                </span>
              );
            }))}
            {lanes.map((l) => l.checkpoints?.map((c) => {
              if (head(l) < c.at || l.index > current || (rewinding && l.index === current)) return null;
              const target = rewinding && lanes[current].up === l.index && lanes[current].mark?.id === c.id;
              const reached = lanes.some((o) => o.up === l.index && o.mark?.id === c.id && o.index <= current);
              return <span key={`${l.index}-${c.id}`} className="ax-rewind-branches__point" title={`Checkpoint: ${c.label}`} data-target={target || undefined} data-end={x(fin(c.at)) > width * 0.6 || undefined} style={{ left: x(fin(c.at)), top: y(l.index) + BLOCK / 2, "--tone": l.color } as CSSProperties}><i />{(target || (over && reached)) && <bdi>{c.label}</bdi>}</span>;
            }))}
            {lanes.map((l) => {
              if (!l.result || head(l) < l.end || l.index > current || (rewinding && l.index === current)) return null;
              const right = x(l.end) > width - 110;
              return <span key={l.index} className="ax-rewind-branches__result" data-dim={(bright && !bright.has(l.index)) || undefined} style={right ? { right: 0, top: y(l.index) + BLOCK + 3 } : { left: x(l.end) + 6, top: y(l.index) + 3 }}><Tag tone={l.result.ok ? "green" : "red"}><Icon name={l.result.ok ? "check" : "close"} size={11} strokeWidth={2.4} /><bdi className="ax-cut" title={l.result.label}>{l.result.label}</bdi></Tag></span>;
            })}
            {playhead && !over && <span className="ax-rewind-branches__head" data-back={rewinding || undefined} style={{ transform: `translate(${playhead.x}px, ${playhead.y - 5}px)` }} />}
            {!over && scene?.kind === "run" && current > 0 && t - scene.at < 500 && <span key={current} className="ax-rewind-branches__spark" style={{ left: x(lanes[current].start) - 4, top: y(current) + BLOCK / 2, "--tone": lanes[current].color } as CSSProperties} />}
          </div>
        </div>
      )}
      <Live>{said}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-rewind-branches { width: 100%; container-type: inline-size; padding: 10px 14px 12px; overflow: hidden; }
.ax-rewind-branches header { display: flex; align-items: center; gap: 8px; min-height: 28px; margin-bottom: 6px; }
.ax-rewind-branches header b { font-weight: 600; } .ax-rewind-branches header .ax-muted { margin-left: auto; font-size: 12px; white-space: nowrap; }
.ax-rewind-branches__empty { padding: 24px; text-align: center; color: var(--x-muted); }
.ax-rewind-branches__body { display: grid; grid-template-columns: 128px minmax(0, 1fr); gap: 14px; transition: opacity ${FADE}ms; } .ax-rewind-branches__body[data-fade] { opacity: 0; }
.ax-rewind-branches [data-dim] { opacity: .25; }
.ax-rewind-branches__names { position: relative; }
.ax-rewind-branches__names > div { position: absolute; left: -6px; right: 0; transition: opacity .25s; } .ax-rewind-branches__names > [data-hidden] { opacity: 0; }
.ax-rewind-branches__names button { display: flex; align-items: center; gap: 7px; max-width: 100%; height: 22px; padding: 0 6px; border-radius: var(--x-rs); font-weight: 500; }
.ax-rewind-branches__names button:hover { background: var(--x-subtle); }
.ax-rewind-branches__context { display: flex; align-items: center; gap: 7px; padding: 0 6px; font-size: 11px; line-height: 14px; color: var(--x-muted); }
.ax-rewind-branches__context > span { display: flex; flex: 1; height: 4px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; }
.ax-rewind-branches__context i { background: var(--tone); } .ax-rewind-branches__context [data-restored] { opacity: .45; } .ax-rewind-branches__context [data-dropped] { background: var(--x-border2); }
.ax-rewind-branches__context em { font-style: normal; min-width: 28px; text-align: right; }
.ax-rewind-branches__plot { position: relative; }
.ax-rewind-branches__plot svg:not(.ax-tag svg, .ax-rewind-branches__task svg) { position: absolute; inset: 0; overflow: visible; }
.ax-rewind-branches__plot > svg path { fill: none; stroke-width: 1.5; stroke-dasharray: 1; animation: ax-rewind-branches-draw .45s var(--x-ease); transition: stroke .3s, opacity .2s; }
.ax-rewind-branches__task { position: absolute; display: flex; align-items: center; gap: 4px; height: ${BLOCK}px; padding: 0 7px; overflow: hidden; border-radius: 6px; font-size: 12px; color: color-mix(in srgb, var(--tone) 70%, var(--x-ink)); background: color-mix(in srgb, var(--tone) 16%, var(--x-surface)); transition: background-color .3s, color .3s, opacity .2s; }
.ax-rewind-branches__task svg { flex: none; }
.ax-rewind-branches__task[data-failed] { color: var(--x-danger); background: color-mix(in srgb, var(--x-red) 14%, var(--x-surface)); }
.ax-rewind-branches__task[data-dead] { color: var(--x-faint); background: transparent; outline: 1px dashed var(--x-border2); outline-offset: -1px; }
.ax-rewind-branches__task[data-live]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 60%, transparent), transparent); animation: ax-rewind-branches-sheen 1.2s linear infinite; }
.ax-rewind-branches__point { position: absolute; z-index: 2; width: 0; height: 0; }
.ax-rewind-branches__point i { position: absolute; left: -5px; top: -5px; width: 10px; height: 10px; border-radius: 3px; rotate: 45deg; background: var(--x-surface); border: 2px solid var(--tone); animation: ax-rewind-branches-pop .3s var(--x-ease); }
.ax-rewind-branches__point[data-target] i { border-color: var(--x-amber); animation: ax-rewind-branches-glow .5s ease-in-out infinite alternate; }
.ax-rewind-branches__point bdi { position: absolute; left: -2px; top: 15px; padding-left: 6px; font-size: 11px; line-height: 14px; color: var(--x-muted); white-space: nowrap; animation: ax-in .3s var(--x-ease); } .ax-rewind-branches__point[data-end] bdi { left: auto; right: 11px; padding: 0; }
.ax-rewind-branches__result { position: absolute; z-index: 1; max-width: 160px; display: flex; animation: ax-in .3s var(--x-ease); } .ax-rewind-branches__result .ax-tag { flex-shrink: 1; min-width: 0; }
.ax-rewind-branches__result svg { flex: none; }
.ax-rewind-branches__head { position: absolute; z-index: 3; left: 0; top: 0; width: 2px; height: ${BLOCK + 10}px; border-radius: 1px; background: var(--x-ink); } .ax-rewind-branches__head[data-back] { background: var(--x-amber); box-shadow: 12px 0 16px 2px color-mix(in srgb, var(--x-amber) 40%, transparent); }
.ax-rewind-branches__spark { position: absolute; width: 10px; height: 10px; margin: -5px; border-radius: 50%; background: var(--tone); opacity: 0; animation: ax-rewind-branches-spark .5s ease-out; }
@keyframes ax-rewind-branches-draw { from { stroke-dashoffset: 1; } }
@keyframes ax-rewind-branches-sheen { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes ax-rewind-branches-pop { from { transform: scale(0); } }
@keyframes ax-rewind-branches-glow { to { box-shadow: 0 0 0 5px color-mix(in srgb, var(--x-amber) 35%, transparent); } }
@keyframes ax-rewind-branches-spark { from { opacity: 1; transform: scale(.4); } to { opacity: 0; transform: scale(3); } }
@container (max-width: 560px) {
  .ax-rewind-branches__body { grid-template-columns: 44px minmax(0, 1fr); gap: 8px; }
  .ax-rewind-branches__names button .ax-cut, .ax-rewind-branches__task bdi, .ax-rewind-branches__context > span { display: none; }
}
`;
