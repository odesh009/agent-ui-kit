"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Styles, cx, useControllable } from "../lib/core";
import { AgentStyles, PixelMark, Tag, clamp, toneColor } from "../lib/agent";
import { Tooltip } from "./tooltip";

export type RadarAgent = { id: string; name: string; /** Or its branch */ model?: string; avatar?: ReactNode; color?: string; status?: "running" | "done" };
export type ConflictRadarEdit = {
  agentId: string;
  /** First and last line it changes */
  lines: [number, number];
  /** Its way in one sentence, to pick from in a conflict */
  summary?: string;
  /** Still writing */
  active?: boolean;
};
export type RadarFile = { path: string; edits: ConflictRadarEdit[] };
export type ConflictRadarProps = {
  /** One column each */
  agents: RadarAgent[];
  /** One row each. Where the lines of two agents overlap, it is a conflict */
  files: RadarFile[];
  title?: string;
  /** The agent picked per conflicting file */
  resolved?: Record<string, string>;
  onResolve?: (path: string, agentId: string) => void;
  /** Only possible once every conflict is settled and every agent is done */
  onMerge?: () => void;
  /** Extra class on the root */
  className?: string;
};

const PALETTE = ["blue", "purple", "teal", "orange", "green", "gray"];
const NONE: Record<string, string> = {};
const range = ([a, b]: [number, number]) => (a === b ? `line ${a}` : `lines ${a}–${b}`);
const slash = (path: string) => path.lastIndexOf("/") + 1;

export function ConflictRadar({ agents: givenAgents, files: givenFiles, title = "Parallel work", resolved: resolvedProp, onResolve, onMerge, className }: ConflictRadarProps) {
  const [resolved, setResolved] = useControllable(resolvedProp, NONE);
  const [picked, setPicked] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null), moved = useRef(false);
  const agents = givenAgents.filter((a, i) => givenAgents.findIndex((o) => o.id === a.id) === i).map((a, i) => ({ ...a, tint: toneColor(a.color ?? PALETTE[i % PALETTE.length]) }));
  const files = givenFiles.filter((f, i) => givenFiles.findIndex((o) => o.path === f.path) === i).map((f) => {
    const edits = f.edits.filter((e, i) => agents.some((a) => a.id === e.agentId) && f.edits.findIndex((o) => o.agentId === e.agentId) === i).map((e) => ({ ...e, lines: [Math.min(...e.lines), Math.max(...e.lines)] as [number, number] }));
    const clash = edits.filter((e) => edits.some((o) => o !== e && o.lines[0] <= e.lines[1] && e.lines[0] <= o.lines[1]));
    const own = Object.hasOwn(resolved, f.path) ? resolved[f.path] : undefined;
    return { path: f.path, edits, clash, kept: clash.some((e) => e.agentId === own) ? own : undefined };
  });
  const conflicts = files.filter((f) => f.clash.length), openOnes = conflicts.filter((f) => !f.kept), running = agents.filter((a) => a.status === "running" || files.some((f) => f.edits.some((e) => e.active && e.agentId === a.id)));
  const focus = conflicts.find((f) => f.path === picked) ?? openOnes[0] ?? conflicts[conflicts.length - 1];
  const ready = !openOnes.length && !running.length && files.length > 0;
  const longest = Math.max(1, ...files.flatMap((f) => f.edits.map((e) => e.lines[1] - e.lines[0] + 1)).filter(Number.isFinite));
  const name = (id?: string) => agents.find((a) => a.id === id)?.name;
  const face = (a: (typeof agents)[number], size: number) => (a.avatar ? <i className="ax-conflict-radar__face" style={{ width: size, height: size }} aria-hidden="true">{a.avatar}</i> : <PixelMark id={a.id} color={a.tint} size={size} active={running.includes(a)} />);

  const resolve = (path: string, agentId: string) => {
    setResolved({ ...resolved, [path]: agentId });
    onResolve?.(path, agentId);
    const next = openOnes.find((f) => f.path !== path);
    setPicked(next?.path ?? path);
    moved.current = !!next;
  };
  useEffect(() => { if (moved.current) root.current?.querySelector<HTMLElement>("[role=radio]")?.focus(); moved.current = false; }, [focus?.path]);

  return (
    <section ref={root} className={cx("ax ax-card ax-conflict-radar", className)} aria-label={title}>
      <Styles id="conflict-radar" css={css} /><AgentStyles />
      <div className="ax-conflict-radar__head"><b className="ax-cut">{title}</b>
        <span className="ax-num ax-muted" role="status">{openOnes.length ? <span data-open="">{openOnes.length} open conflict{openOnes.length > 1 && "s"}</span> : running.length ? `${running.length} still working` : conflicts.length ? "All settled" : "No conflicts"}</span>
        {onMerge && <AxButton tone="primary" disabled={!ready} title={ready ? undefined : openOnes.length ? "Settle every conflict first" : "Agents are still working"} onClick={onMerge}>Merge</AxButton>}
      </div>
      <div className="ax-conflict-radar__scroll">
        <table>
          <thead><tr><th scope="col"><span className="ax-sr">File</span></th>{agents.map((a) => {
            const mine = files.filter((f) => f.edits.some((e) => e.agentId === a.id)), hot = openOnes.filter((f) => f.clash.some((e) => e.agentId === a.id)).length, kept = conflicts.filter((f) => f.kept === a.id).length;
            return <th key={a.id} scope="col"><Tooltip content={`${a.name}${a.model ? ` · ${a.model}` : ""}: ${mine.length} file${mine.length === 1 ? "" : "s"}, ${hot} open, ${kept} kept`}><span className="ax-conflict-radar__agent">{face(a, 18)}<span className="ax-cut">{a.name}</span><small className="ax-cut ax-muted">{running.includes(a) ? <span className="ax-shimmer">Working</span> : a.model ?? "Done"}</small></span></Tooltip></th>;
          })}</tr></thead>
          <tbody>
            {files.map((f) => {
              const at = slash(f.path), cols = f.clash.map((e) => agents.findIndex((a) => a.id === e.agentId)), first = Math.min(...cols), last = Math.max(...cols), hot = f.clash.length > 0;
              const label = <><Icon name="file" size={13} /><bdi className="ax-cut" title={f.path}>{at > 0 && <span className="ax-conflict-radar__folder">{f.path.slice(0, at)}</span>}{f.path.slice(at)}</bdi>{hot && (f.kept ? <span className="ax-conflict-radar__ok"><Icon name="check" size={13} strokeWidth={2.400} /><span className="ax-sr">, settled, {name(f.kept)} kept</span></span> : <span className="ax-conflict-radar__bad"><Icon name="alert" size={13} /><span className="ax-sr">, conflict</span></span>)}</>;
              return (
                <tr key={f.path} data-conflict={hot ? (f.kept ? "settled" : "open") : undefined} data-focus={(focus?.path === f.path) || undefined}>
                  <th scope="row">{hot ? <button type="button" aria-pressed={focus?.path === f.path} onClick={() => setPicked(f.path)}>{label}</button> : <span>{label}</span>}</th>
                  {agents.map((a, i) => {
                    const e = f.edits.find((x) => x.agentId === a.id), clash = !!e && f.clash.includes(e), lost = clash && !!f.kept && f.kept !== a.id;
                    const words = e && `${a.name} ${e.active ? "is changing" : "changed"} ${range(e.lines)}${clash ? (f.kept ? (lost ? ", set aside" : ", kept") : ", in conflict") : ""}`;
                    return (
                      <td key={a.id} data-link={hot && i >= first && i <= last ? (i === first ? "start" : i === last ? "end" : "mid") : undefined}>
                        {e && <Tooltip content={words}><span className="ax-conflict-radar__bar" data-lost={lost || undefined} data-active={e.active || undefined} style={{ "--tint": a.tint, width: `${clamp(30 + 70 * Math.sqrt((e.lines[1] - e.lines[0] + 1) / longest), 30, 100)}%` } as CSSProperties}>{clash && f.kept === a.id && <Icon name="check" size={11} strokeWidth={3} />}<span className="ax-sr">{words}</span></span></Tooltip>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!files.length && <p className="ax-muted">No files changed yet</p>}
      </div>
      <div aria-live="polite">
        {focus && (
          <div key={focus.path} className="ax-conflict-radar__ways">
            <div><b className="ax-cut" title={focus.path}>{focus.path.slice(slash(focus.path))}</b><Tag tone={focus.kept ? "green" : "red"}>{focus.kept ? "Settled" : "Conflict"}</Tag></div>
            <div role="radiogroup" aria-label={`Which way to keep in ${focus.path}`}>
              {focus.clash.map((e) => { const a = agents.find((x) => x.id === e.agentId)!, on = focus.kept === a.id; return (
                <button key={a.id} type="button" role="radio" aria-checked={on} onClick={() => resolve(focus.path, a.id)}>{face(a, 18)}<span><b className="ax-cut">{a.name}</b><span>{e.summary ?? `Changes ${range(e.lines)}`}</span></span><small className="ax-num ax-muted">{range(e.lines).replace(/lines? /, "")}</small><i>{on && <Icon name="check" size={11} strokeWidth={3} />}</i></button>
              ); })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-conflict-radar { width: 100%; max-width: 760px; container-type: inline-size; }
.ax-conflict-radar__head { display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 14px; border-bottom: 1px solid var(--x-border); }
.ax-conflict-radar b { font-weight: 600; }
.ax-conflict-radar__head [role="status"] { margin-inline-start: auto; font-size: 12px; white-space: nowrap; }
.ax-conflict-radar__head [data-open] { color: var(--x-danger); font-weight: 500; }
.ax-conflict-radar__scroll { overflow-x: auto; padding: 4px 14px 8px; scrollbar-width: thin; }
.ax-conflict-radar table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.ax-conflict-radar thead th { padding: 8px 6px; font-weight: 500; text-align: start; }
.ax-conflict-radar thead th:first-child { width: 38%; }
.ax-conflict-radar__agent { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 0 7px; width: fit-content; max-width: 100%; }
.ax-conflict-radar__agent small { grid-column: 2; font-size: 11.5px; font-weight: 400; line-height: 15px; }
.ax-conflict-radar__agent > :first-child { grid-row: span 2; }
.ax-conflict-radar__face { display: grid; place-items: center; flex: none; }
.ax-conflict-radar__face > * { max-width: 100%; max-height: 100%; }
.ax-conflict-radar tbody th { padding: 0; font-weight: 400; text-align: start; }
.ax-conflict-radar tbody th > * { display: flex; align-items: center; gap: 7px; width: calc(100% - 6px); height: 32px; padding: 0 7px; margin-inline-start: -7px; border-radius: 7px; }
.ax-conflict-radar tbody th svg { flex: none; color: var(--x-muted); }
.ax-conflict-radar tbody th button:hover { background: var(--x-subtle); }
.ax-conflict-radar tr[data-focus] th button { background: var(--x-subtle); font-weight: 500; }
.ax-conflict-radar__folder { color: var(--x-muted); font-weight: 400; }
.ax-conflict-radar__ok, .ax-conflict-radar__bad { display: grid; margin-inline-start: auto; }
.ax-conflict-radar tbody .ax-conflict-radar__ok svg { color: var(--x-green); }
.ax-conflict-radar tbody .ax-conflict-radar__bad svg { color: var(--x-red); }
.ax-conflict-radar td { position: relative; height: 34px; padding: 0 6px; }
.ax-conflict-radar td[data-link]::before { content: ""; position: absolute; top: calc(50% - .75px); height: 1.5px; inset-inline: 0; background: color-mix(in srgb, var(--x-red) 55%, var(--x-surface)); }
.ax-conflict-radar td[data-link="start"]::before { inset-inline-start: 14px; }
.ax-conflict-radar td[data-link="end"]::before { inset-inline-end: calc(100% - 14px); }
.ax-conflict-radar tr[data-conflict="open"] td[data-link]::after { content: ""; position: absolute; top: calc(50% - 1.500px); height: 3px; inset-inline: 0; border-radius: 3px; background: linear-gradient(90deg, transparent, var(--x-red), transparent) no-repeat 0 0 / 40px 100%; filter: blur(.6px); animation: ax-conflict-radar-glow 2s linear infinite; }
.ax-conflict-radar tr[data-conflict="open"] td[data-link="start"]::after { inset-inline-start: 14px; }
.ax-conflict-radar tr[data-conflict="open"] td[data-link="end"]::after { inset-inline-end: calc(100% - 14px); }
.ax-conflict-radar tr[data-conflict="settled"] td[data-link]::before { background: var(--x-border2); }
.ax-conflict-radar__bar { position: relative; z-index: 1; display: grid; place-items: center; height: 16px; min-width: 14px; border-radius: 5px; overflow: hidden; background: color-mix(in srgb, var(--tint) 45%, var(--x-surface)); color: var(--x-ink); transform-origin: left; animation: ax-conflict-radar-grow .5s var(--x-ease) backwards; transition: width .4s var(--x-ease), background-color .3s; }
tr[data-conflict="open"] td[data-link] .ax-conflict-radar__bar { box-shadow: 0 0 0 2px var(--x-surface); }
.ax-conflict-radar__bar[data-lost] { background: repeating-linear-gradient(135deg, var(--x-border2) 0 2px, var(--x-surface) 2px 5px); }
.ax-conflict-radar__bar[data-active]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 65%, transparent), transparent) no-repeat 0 0 / 60% 100%; animation: ax-conflict-radar-sheen 1.5s linear infinite; }
.ax-conflict-radar__scroll > p { padding: 8px 0 10px; }
.ax-conflict-radar__ways { padding: 11px 14px 14px; border-top: 1px solid var(--x-border); animation: ax-in .35s var(--x-ease); }
.ax-conflict-radar__ways > div:first-child { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.ax-conflict-radar__ways [role="radiogroup"] { display: grid; gap: 6px; }
.ax-conflict-radar__ways button { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 40px; padding: 6px 11px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--x-border2); text-align: start; transition: box-shadow .15s; }
.ax-conflict-radar__ways button:hover { background: var(--x-subtle); }
.ax-conflict-radar__ways button[aria-checked="true"] { box-shadow: inset 0 0 0 1.5px var(--x-ink); }
.ax-conflict-radar__ways button > span { flex: 1; display: flex; gap: 0 10px; min-width: 0; }
.ax-conflict-radar__ways button b { flex: 0 0 auto; max-width: 40%; font-weight: 500; }
.ax-conflict-radar__ways button b + span { color: var(--x-muted); overflow-wrap: anywhere; }
.ax-conflict-radar__ways small { font-size: 12px; flex: none; }
.ax-conflict-radar__ways button > i:last-child { display: grid; place-items: center; width: 16px; height: 16px; flex: none; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--x-border2); }
.ax-conflict-radar__ways button[aria-checked="true"] > i:last-child { background: var(--x-primary); color: var(--x-on-primary); box-shadow: none; }
@keyframes ax-conflict-radar-grow { from { transform: scaleX(0); } }
@keyframes ax-conflict-radar-glow { from { background-position: -40px 0; } to { background-position: calc(100% + 40px) 0; } }
@keyframes ax-conflict-radar-sheen { from { background-position: -160% 0; } to { background-position: 260% 0; } }
@container (max-width: 439px) { .ax-conflict-radar thead th:first-child { width: 46%; } .ax-conflict-radar__agent > :not(:first-child), .ax-conflict-radar__folder, .ax-conflict-radar__ways small { display: none; } .ax-conflict-radar__agent { padding-inline-start: 2px; } .ax-conflict-radar__ways button > span { display: grid; } .ax-conflict-radar__ways button b { max-width: 100%; } }
@media (pointer: coarse) { .ax-conflict-radar tbody th > * { height: 40px; } }
`;
