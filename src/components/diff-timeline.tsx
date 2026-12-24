"use client";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Styles, cx, moveIndex } from "../lib/core";
import { AgentStyles, PixelMark, clamp } from "../lib/agent";

export type DiffEdit = {
  /** Seconds since the run started */
  at: number;
  file: string;
  added: number;
  removed: number;
  /** Changed lines: "+ …", "- …" or unchanged ones */
  diff?: string[];
};
export type DiffTimelineProps = {
  agent: { id: string; name: string };
  /** Quiet text after the name, e.g. the pull request */
  context?: string;
  /** Every edit of the run – the scales come from all of them, so nothing rescales while it plays */
  edits: DiffEdit[];
  /** Seconds since the run started; later edits stay hidden */
  elapsed?: number;
  /** Still writing */
  live?: boolean;
  /** Length of the time axis in seconds */
  duration?: number;
  /** File rows before the list scrolls */
  maxRows?: number;
  className?: string;
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const num = (n: number) => (Number.isFinite(n) ? Math.max(0, n) : 0);
const long = (n: number) => n.toLocaleString("en-US"), short = (n: number) => (n < 1000 ? `${n}` : `${(n / 1000).toFixed(1)}k`);
const Count = ({ n }: { n: number }) => <><span className="ax-diff-timeline__long">{long(n)}</span><span className="ax-diff-timeline__short" aria-hidden="true">{short(n)}</span></>;

export function DiffTimeline({ agent, context, edits: given, elapsed, live = false, duration, maxRows = 7, className }: DiffTimelineProps) {
  const chart = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [file, setFile] = useState<string | null>(null);

  const all = given.map((e) => ({ ...e, at: num(e.at), added: num(e.added), removed: num(e.removed) })).sort((a, b) => a.at - b.at);
  const end = elapsed ?? all.at(-1)?.at ?? 0;
  const span = Math.max(1, duration ?? Math.max(60, Math.ceil(Math.max(all.at(-1)?.at ?? 0, 1) / 60) * 60));
  const edits = all.filter((e) => e.at <= end);
  const sum = (list: DiffEdit[], key: "added" | "removed") => list.reduce((n, e) => n + e[key], 0);
  const top = Math.max(1, sum(all, "added"), sum(all, "removed"));
  const added = sum(edits, "added"), removed = sum(edits, "removed");
  const perFile = (list: DiffEdit[]) => { const map = new Map<string, DiffEdit[]>(); list.forEach((e) => map.set(e.file, [...(map.get(e.file) ?? []), e])); return map; };
  const files = [...perFile(edits)], widest = Math.max(1, ...[...perFile(all).values()].map((list) => sum(list, "added") + sum(list, "removed")));
  const last = edits.at(-1), current = open !== null ? edits[open] : undefined;
  const x = (at: number) => clamp((at / span) * 100, 0, 100), y = (n: number) => 100 - (n / top) * 92;

  // Lines hold their level and step up in a short slope at each edit
  const line = (key: "added" | "removed") => {
    let total = 0, d = "M0 100";
    for (const e of edits) { const before = total; total += e[key]; d += `L${Math.max(0, x(e.at) - 1.4)} ${y(before)}L${x(e.at)} ${y(total)}`; }
    return `${d}L${x(end)} ${y(total)}`;
  };
  const upTo = (i: number, key: "added" | "removed") => sum(edits.slice(0, i + 1), key);

  const nearest = (event: PointerEvent) => {
    const r = chart.current!.getBoundingClientRect(), at = ((event.clientX - r.left) / (r.width || 1)) * span;
    if (edits.length) setOpen(edits.reduce((best, e, i) => (Math.abs(e.at - at) < Math.abs(edits[best].at - at) ? i : best), 0));
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape" && open !== null) { event.stopPropagation(); return setOpen(null); }
    if (/Up|Down/.test(event.key)) return;
    const next = open === null && /Left|Right/.test(event.key) ? (event.key === "ArrowRight" ? 0 : edits.length - 1) : moveIndex(event.key, open ?? 0, edits.length);
    if (next !== null && edits.length) { event.preventDefault(); setOpen(next); }
  };
  const name = (path: string) => { const cut = path.lastIndexOf("/") + 1; return <span className="ax-cut" title={path}><span className="ax-diff-timeline__dir">{path.slice(0, cut)}</span>{path.slice(cut)}</span>; };
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <section className={cx("ax ax-card ax-diff-timeline", className)} aria-label={`Edits by ${agent.name}`}>
      <Styles id="diff-timeline" css={css} /><AgentStyles />
      <header className="ax-diff-timeline__head">
        <PixelMark id={agent.id} size={20} active={live} />
        <h3 className="ax-cut">{agent.name}{context && <span> {context}</span>}</h3>
        <p className="ax-diff-timeline__total ax-num"><span data-add>+<Count n={added} /></span><span data-del>−<Count n={removed} /></span></p>
        <p className="ax-cut ax-diff-timeline__status" role="status">{live && last ? `Editing ${last.file.split("/").pop()}` : `${files.length} file${files.length === 1 ? "" : "s"} in ${edits.length} edit${edits.length === 1 ? "" : "s"}`}</p>
      </header>
      <div className="ax-diff-timeline__plot">
        <div ref={chart} className="ax-diff-timeline__chart" tabIndex={0} role="group" aria-label={`Lines added and removed over time, ${edits.length} edits. Step through them with the arrow keys`} onKeyDown={keys} onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={(e) => { if (e.pointerType === "mouse") setOpen(null); }} onBlur={() => setOpen(null)}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {ticks.slice(1, -1).map((t) => <path key={t} className="ax-diff-timeline__grid" d={`M${t * 100} 0V100`} />)}
            <path className="ax-diff-timeline__fill" d={`${line("added")}V100Z`} />
            <path className="ax-diff-timeline__line" data-add d={line("added")} /><path className="ax-diff-timeline__line" data-del d={line("removed")} />
          </svg>
          {edits.length > 0 && (["added", "removed"] as const).map((key) => <i key={key} className="ax-diff-timeline__tip" data-add={key === "added" || undefined} data-del={key === "removed" || undefined} data-live={live || undefined} style={{ left: `${x(end)}%`, top: `${y(key === "added" ? added : removed)}%` }} />)}
          {edits.map((e, i) => <i key={i} className="ax-diff-timeline__tick" data-on={file === e.file || open === i || undefined} style={{ left: `${x(e.at)}%` }} />)}
          {current && <>
            <i className="ax-diff-timeline__cursor" style={{ left: `${x(current.at)}%` }} />
            <i className="ax-diff-timeline__tip" data-add style={{ left: `${x(current.at)}%`, top: `${y(upTo(open!, "added"))}%` }} /><i className="ax-diff-timeline__tip" data-del style={{ left: `${x(current.at)}%`, top: `${y(upTo(open!, "removed"))}%` }} />
          </>}
          <div aria-live="polite" className="ax-diff-timeline__live">
            {current && (
              <div className="ax-diff-timeline__card" style={{ "--x": x(current.at) } as CSSProperties}>
                <p>{name(current.file)}<span className="ax-num">{clock(current.at)}</span><span className="ax-num ax-diff-timeline__sums"><span data-add>+{long(current.added)}</span> <span data-del>−{long(current.removed)}</span></span></p>
                {!!current.diff?.length && <pre>{current.diff.slice(0, 6).map((l, i) => <code key={i} data-add={l.startsWith("+") || undefined} data-del={l.startsWith("-") || undefined}>{l || " "}</code>)}{current.diff.length > 6 && <code className="ax-muted">{current.diff.length - 6} more lines</code>}</pre>}
              </div>
            )}
          </div>
        </div>
        <div className="ax-diff-timeline__axis ax-num" aria-hidden="true">{ticks.map((t) => <span key={t}>{clock(t * span)}</span>)}</div>
      </div>
      <ul className="ax-diff-timeline__files" aria-label="Files" tabIndex={files.length > maxRows ? 0 : undefined} style={{ height: Math.max(1, Math.min(maxRows, perFile(all).size)) * 28 + 8 }}>
        {!edits.length && <li className="ax-diff-timeline__empty">No edits yet</li>}
        {files.map(([path, list]) => (
          <li key={path} data-now={(live && last?.file === path) || undefined} data-on={current?.file === path || undefined} onPointerEnter={() => setFile(path)} onPointerLeave={() => setFile(null)}>
            {name(path)}
            <span className="ax-diff-timeline__bar" aria-hidden="true">{list.flatMap((e, i) => [e.added > 0 && <i key={`a${i}`} data-add style={{ width: `${(e.added / widest) * 100}%` }} />, e.removed > 0 && <i key={`d${i}`} data-del style={{ width: `${(e.removed / widest) * 100}%` }} />])}</span>
            <span className="ax-num ax-diff-timeline__sums"><span data-add>+<Count n={sum(list, "added")} /></span> <span data-del>−<Count n={sum(list, "removed")} /></span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const css = /* css */ `
.ax-diff-timeline { width: 100%; container-type: inline-size; }
.ax-diff-timeline [data-add] { --c: var(--x-green); } .ax-diff-timeline [data-del] { --c: var(--x-red); }
.ax-diff-timeline__head { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; align-items: center; gap: 0 10px; padding: 12px 14px 8px; }
.ax-diff-timeline__head h3 { font-size: 13px; font-weight: 600; } .ax-diff-timeline__head h3 span { font-weight: 400; color: var(--x-muted); }
.ax-diff-timeline__total { display: flex; gap: 10px; font-size: 14px; font-weight: 500; } .ax-diff-timeline__total span, .ax-diff-timeline__sums span { color: var(--c); }
.ax-diff-timeline__status { grid-column: 2 / -1; font-size: 12px; color: var(--x-muted); }
.ax-diff-timeline__short { display: none; }
.ax-diff-timeline__plot { padding: 0 14px; }
.ax-diff-timeline__chart { position: relative; height: 128px; border-bottom: 1px solid var(--x-border2); border-radius: 4px 4px 0 0; cursor: crosshair; touch-action: pan-y; }
.ax-diff-timeline__chart svg { display: block; width: 100%; height: 100%; overflow: visible; }
.ax-diff-timeline__chart path { fill: none; vector-effect: non-scaling-stroke; }
.ax-diff-timeline__grid { stroke: var(--x-border); } .ax-diff-timeline__line { stroke: var(--c); stroke-width: 1.75; stroke-linejoin: round; stroke-linecap: round; }
.ax-diff-timeline__chart .ax-diff-timeline__fill { fill: color-mix(in srgb, var(--x-green) 9%, transparent); }
.ax-diff-timeline__tip { position: absolute; width: 7px; height: 7px; margin: -3.5px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 2px var(--x-surface); }
.ax-diff-timeline__tip[data-live]::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: var(--c); animation: ax-pulse 2s ease-out infinite; }
.ax-diff-timeline__tick { position: absolute; bottom: -1px; width: 2px; height: 4px; margin-left: -1px; border-radius: 1px; background: var(--x-border2); transition: height .2s var(--x-ease), background-color .2s; }
.ax-diff-timeline__tick[data-on] { height: 10px; background: var(--x-blue); }
.ax-diff-timeline__cursor { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--x-border2); }
.ax-diff-timeline__card { position: absolute; z-index: 5; top: 8px; left: calc(var(--x) * 1%); transform: translateX(calc(var(--x) * -1%)); width: min(320px, 100%); padding: 8px 10px; border-radius: 8px; background: var(--x-overlay); box-shadow: var(--x-pop); pointer-events: none; font-size: 12px; animation: ax-diff-timeline-in .16s ease; }
@keyframes ax-diff-timeline-in { from { opacity: 0; } }
.ax-diff-timeline__card p { display: flex; gap: 8px; } .ax-diff-timeline__card p > :first-child { flex: 1; font-weight: 500; } .ax-diff-timeline__card p > :nth-child(2) { color: var(--x-muted); }
.ax-diff-timeline__card pre { margin: 6px -10px -8px; padding: 5px 0; border-top: 1px solid var(--x-border); overflow: hidden; font: 11px/17px var(--x-mono); }
.ax-diff-timeline__card code { display: block; padding: 0 10px; overflow: hidden; text-overflow: ellipsis; font: inherit; white-space: pre; } .ax-diff-timeline__card code:is([data-add], [data-del]) { background: color-mix(in srgb, var(--c) 12%, transparent); }
.ax-diff-timeline__axis { display: flex; justify-content: space-between; font-size: 11px; color: var(--x-faint); padding: 3px 0 6px; }
.ax-diff-timeline__files { overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; border-top: 1px solid var(--x-border); padding: 4px 6px; }
.ax-diff-timeline__files li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(60px, .9fr) 92px; align-items: center; gap: 12px; height: 28px; padding: 0 8px; border-radius: var(--x-r); font-size: 12px; transition: background-color .35s var(--x-ease); animation: ax-in .4s var(--x-ease); }
.ax-diff-timeline__files li:is(:hover, [data-on]) { background: var(--x-subtle); } .ax-diff-timeline__files li[data-now] { background: color-mix(in srgb, var(--x-blue) 8%, transparent); }
.ax-diff-timeline__files .ax-diff-timeline__empty { display: block; padding: 4px 8px; color: var(--x-muted); }
.ax-diff-timeline__dir { color: var(--x-muted); }
.ax-diff-timeline__bar { display: flex; height: 6px; gap: 1px; } .ax-diff-timeline__bar i { background: var(--c); min-width: 1px; border-radius: 1px; animation: ax-diff-timeline-grow .5s var(--x-ease); } @keyframes ax-diff-timeline-grow { from { width: 0; } }
.ax-diff-timeline__sums { text-align: right; white-space: nowrap; }
@container (max-width: 439.9px) {
  .ax-diff-timeline__total { grid-row: 2; grid-column: 2; font-size: 13px; } .ax-diff-timeline__status { grid-row: 3; } .ax-diff-timeline__dir, .ax-diff-timeline__long { display: none; } .ax-diff-timeline__short { display: inline; }
  .ax-diff-timeline__files li { grid-template-columns: minmax(0, 1fr) minmax(50px, .7fr) 78px; gap: 8px; }
}
`;
