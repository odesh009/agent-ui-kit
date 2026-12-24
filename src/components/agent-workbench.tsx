"use client";
import { useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Icon, Mark, Styles, cx, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, curve, useBoxes, type Box } from "../lib/agent";
import { Popover } from "./popover";

export type AgentWorkbenchDetail = { label: string; value: ReactNode };
export type WorkbenchTool = {
  id: string;
  name: string;
  logo?: ReactNode;
  /** What it may do and where: "Read & send · ryan@lumen.co" */
  scope?: string;
  /** Its last action, and when */
  last?: string;
  when?: string;
  details?: AgentWorkbenchDetail[];
};
export type WorkbenchFile = { id: string; name: string; logo?: ReactNode; meta?: string; details?: AgentWorkbenchDetail[] };
export type WorkbenchStep = {
  id: string;
  text: string;
  /** Where it reaches: a tool id, "files" or "user" */
  at?: string;
  running?: boolean;
};
export type AgentWorkbenchProps = {
  /** Who asked, and what */
  user: { name: string; message: string; photo?: string; avatar?: ReactNode };
  agent: { id: string; name: string; subtitle?: string; details?: AgentWorkbenchDetail[] };
  tools: WorkbenchTool[];
  files?: WorkbenchFile[];
  /** Oldest first; the last three show, newest on top */
  steps: WorkbenchStep[];
  /** Id of the file it reads right now */
  reading?: string;
  done?: boolean;
  /** The section's accessible name */
  title?: string;
  /** Extra class on the root */
  className?: string;
};

type Open = { kind: "agent" | "tool" | "file"; id: string };

export function AgentWorkbench({ user, agent, tools, files = [], steps, reading, done, title = "Agent workbench", className }: AgentWorkbenchProps) {
  const root = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const wide = useWidth(root, 760) >= 720;
  const shownTools = tools.length > 4 ? tools.slice(0, 3) : tools, shownFiles = files.length > 4 ? files.slice(0, 4) : files;
  const boxes = useBoxes(plane, [wide, shownTools.length, files.length > 0]);
  const active = done ? undefined : [...steps].reverse().find((s) => s.running);
  const hidden = active && tools.slice(3).some((t) => t.id === active.at) && tools.length > 4;
  const target = hidden ? "more" : active?.at;
  const words = (s: WorkbenchStep) => s.text?.trim() || (s.running && !done ? "Working…" : "Done");
  const recent = steps.slice(-3).reverse();
  const status = done ? "Done" : active ? "Working" : steps.length ? "Ready" : "Waiting";
  const state = (t: WorkbenchTool) => (active?.at === t.id ? "Calling" : steps.some((s) => s.at === t.id) ? "Used" : "Ready");

  const press = (next: Open) => (e: MouseEvent<HTMLElement>) => { anchor.current = e.currentTarget; setOpen(open?.kind === next.kind && open.id === next.id ? null : next); };
  const isOpen = (kind: Open["kind"], id: string) => open?.kind === kind && open.id === id;

  const a = boxes["agent"], lines: { id: string; d: string; from: [number, number]; to: [number, number] }[] = [];
  const link = (id: string, box: Box | undefined, axis: "x" | "y", x1: number, y1: number, x2: number, y2: number) => { if (box) lines.push({ id, d: curve(x1, y1, x2, y2, axis), from: [x1, y1], to: [x2, y2] }); };
  if (wide && a) {
    const u = boxes["user"], f = boxes["files"], ids = [...shownTools.map((t) => t.id), ...(tools.length > 4 ? ["more"] : [])];
    if (u) link("user", u, "x", u.x + u.w, u.y + u.h / 2, a.x, a.y + a.h / 2);
    if (f) link("files", f, "x", a.x + a.w, a.y + a.h / 2, f.x, f.y + f.h / 2);
    ids.forEach((id, i) => { const t = boxes[`tool-${id}`]; if (t) link(id, t, "y", a.x + (a.w * (i + 1)) / (ids.length + 1), a.y + a.h, t.x + t.w / 2, t.y); });
  }

  const tool = open?.kind === "tool" ? tools.find((t) => t.id === open.id) : undefined, file = open?.kind === "file" ? files.find((f) => f.id === open.id) : undefined;
  const info = tool ? { name: tool.name, sub: tool.scope, details: tool.details, list: steps.filter((s) => s.at === tool.id), empty: "Not used for this request", heading: "For this request" }
    : file ? { name: file.name, sub: file.meta, details: file.details, list: [], empty: file.id === reading && !done ? "Reading it now" : "", heading: "" }
    : open?.kind === "agent" ? { name: agent.name, sub: active ? words(active) : status, details: [...(agent.details ?? []), { label: "Steps", value: steps.length }, { label: "Tools used", value: tools.filter((t) => steps.some((s) => s.at === t.id)).map((t) => t.name).join(", ") || "None yet" }], list: [], empty: "", heading: "" } : null;

  return (
    <section ref={root} className={cx("ax ax-agent-workbench", className)} aria-label={title} data-wide={wide || undefined}>
      <Styles id="agent-workbench" css={css} /><AgentStyles />
      <div ref={plane} className="ax-agent-workbench__plane">
        <svg className="ax-agent-workbench__lines" aria-hidden="true">
          {lines.map((l) => (
            <g key={l.id} data-on={target === l.id || undefined}>
              <path d={l.d} />
              {/* In from the person, out to files and tools */}
              {target === l.id && [0.34, 0.2, 0.08].map((size) => <path key={size} className="ax-agent-workbench__light" d={l.d} pathLength={1} style={{ "--size": size } as CSSProperties} />)}
              <circle cx={l.from[0]} cy={l.from[1]} r="3" /><circle cx={l.to[0]} cy={l.to[1]} r="3" />
            </g>
          ))}
        </svg>
        <div className="ax-agent-workbench__row">
          <div className="ax-card ax-agent-workbench__user" data-node="user">
            <div className="ax-agent-workbench__name"><Face user={user} /><b className="ax-cut" title={user.name}>{user.name}</b></div>
            <p title={user.message}>{user.message}</p>
          </div>
          <div className="ax-card ax-agent-workbench__agent" data-node="agent">
            <button type="button" className="ax-agent-workbench__name" aria-label={`${agent.name}, details`} aria-expanded={isOpen("agent", agent.id)} onClick={press({ kind: "agent", id: agent.id })}>
              <PixelMark id={agent.id} color="blue" size={26} active={!!active} />
              <span><b className="ax-cut" title={agent.name}>{agent.name}</b>{agent.subtitle && <small className="ax-cut ax-muted">{agent.subtitle}</small>}</span>
              <span className="ax-agent-workbench__status" data-state={status}>{status === "Working" ? <i /> : status === "Done" ? <Icon name="check" size={13} strokeWidth={2.400} /> : null}{status}</span>
            </button>
            <ol aria-live="polite" aria-label="Work">
              {!steps.length && <li className="ax-muted">Waiting for a request</li>}
              {recent.map((s, i) => <li key={s.id} data-old={i || undefined}><span className={cx("ax-cut", s === active && "ax-shimmer")} title={words(s)}>{words(s)}</span>{s !== active && <Icon name="check" size={12} />}</li>)}
            </ol>
          </div>
          {files.length > 0 && (
            <div className="ax-card ax-agent-workbench__files" data-node="files">
              <div className="ax-agent-workbench__name"><svg viewBox="0 0 24 20" width="22" height="18" aria-hidden="true"><path d="M1 4a2.500 2.500 0 012.500-2.500h5l2.500 2.500h9.500A2.500 2.500 0 0123 6.500V9H1z" fill="var(--x-blue)" opacity=".55" /><path d="M1 7.500h22V16a2.500 2.500 0 01-2.500 2.500h-17A2.500 2.500 0 011 16z" fill="var(--x-blue)" opacity=".85" /></svg><b>Files</b><span className="ax-muted ax-num">{files.length}</span></div>
              <ul>
                {shownFiles.map((f) => <li key={f.id}><button type="button" data-on={(!done && reading === f.id) || undefined} aria-label={`${f.name}, details`} aria-expanded={isOpen("file", f.id)} title={f.name} onClick={press({ kind: "file", id: f.id })}><i aria-hidden="true">{f.logo ?? <Icon name="file" size={14} />}</i><span className="ax-cut">{f.name}</span><span className="ax-muted ax-num">{!done && reading === f.id ? "Reading" : f.meta}</span></button></li>)}
                {files.length > 4 && <li className="ax-muted ax-num">+{files.length - 4} more</li>}
              </ul>
            </div>
          )}
        </div>
        {tools.length > 0 && (
          <ul className="ax-agent-workbench__tools" aria-label="Tools">
            {shownTools.map((t) => {
              const now = state(t);
              return (
                <li key={t.id} className="ax-card" data-node={`tool-${t.id}`} data-on={now === "Calling" || undefined}>
                  <button type="button" aria-label={`${t.name}, details`} aria-expanded={isOpen("tool", t.id)} onClick={press({ kind: "tool", id: t.id })}>
                    <span className="ax-agent-workbench__name"><i aria-hidden="true">{t.logo ?? <Mark name={t.name} size={18} />}</i><b className="ax-cut" title={t.name}>{t.name}</b><small className="ax-muted" data-state={now}>{now}</small></span>
                    <small className="ax-cut ax-muted" title={t.scope}>{t.scope || "\u00a0"}</small>
                    {now === "Calling" ? <small className="ax-cut ax-shimmer" title={words(active!)}>{words(active!)}</small> : <small className="ax-cut" title={t.last}>{t.last ? <>{t.last}{t.when && <span className="ax-muted"> · {t.when}</span>}</> : <span className="ax-muted">Nothing yet</span>}</small>}
                  </button>
                </li>
              );
            })}
            {tools.length > 4 && <li className="ax-card ax-agent-workbench__more" data-node="tool-more" data-on={hidden || undefined}><b className="ax-num">+{tools.length - 3} more tools</b><small className="ax-cut ax-muted">{tools.slice(3).map((t) => t.name).join(", ")}</small>{hidden && <small className="ax-cut ax-shimmer">{words(active!)}</small>}</li>}
          </ul>
        )}
      </div>
      {info && (
        <Popover key={`${open!.kind}-${open!.id}`} open onClose={() => setOpen(null)} anchor={anchor} width={260} title={info.name} description={info.sub}>
          <div className="ax-agent-workbench__info">
            {!!info.details?.length && <dl>{info.details.map((d, i) => <div key={i}><dt>{d.label}</dt><dd className="ax-num">{d.value}</dd></div>)}</dl>}
            {info.heading && <p className="ax-muted">{info.list.length ? info.heading : info.empty}</p>}
            {info.list.length > 0 && <ul>{info.list.map((s) => <li key={s.id}><Icon name={s === active ? "bolt" : "check"} size={12} /><span>{words(s)}</span></li>)}</ul>}
            {!info.heading && info.empty && <p className="ax-muted">{info.empty}</p>}
          </div>
        </Popover>
      )}
    </section>
  );
}

function Face({ user }: { user: AgentWorkbenchProps["user"] }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (user.avatar) return <span className="ax-agent-workbench__face" aria-hidden="true">{user.avatar}</span>;
  if (user.photo && broken !== user.photo) return <img className="ax-agent-workbench__face" src={user.photo} alt="" onError={() => setBroken(user.photo!)} />;
  return <svg viewBox="0 0 12 12" width="20" height="20" aria-hidden="true"><path d="M2 .4v11.200M6 .4v11.200M10 .4v11.200" stroke="currentColor" strokeWidth="3.400" strokeDasharray="3.400 .5" /></svg>;
}

const css = /* css */ `
.ax-agent-workbench { width: 100%; }
.ax-agent-workbench__plane { position: relative; display: grid; gap: 10px; }
.ax-agent-workbench__row { display: grid; gap: 10px; }
.ax-agent-workbench[data-wide] .ax-agent-workbench__plane { gap: 44px; }
.ax-agent-workbench[data-wide] .ax-agent-workbench__row { grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, 1fr); gap: 44px; align-items: center; }
.ax-agent-workbench__lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; z-index: 1; }
.ax-agent-workbench__lines path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; }
.ax-agent-workbench__lines circle { fill: var(--x-surface); stroke: var(--x-border2); stroke-width: 1.5; transition: stroke .2s; }
.ax-agent-workbench__lines [data-on] :is(circle) { stroke: var(--x-blue); }
.ax-agent-workbench__lines .ax-agent-workbench__light { stroke: var(--x-blue); stroke-width: 2; stroke-linecap: round; opacity: .45; stroke-dasharray: var(--size) 2; animation: ax-agent-workbench-run 1.7s linear infinite; }
.ax-agent-workbench b { font-weight: 600; }
.ax-agent-workbench small { font-size: 12px; line-height: 17px; }
.ax-agent-workbench__name { display: flex; align-items: center; gap: 8px; min-width: 0; width: 100%; }
.ax-agent-workbench__face { width: 22px; height: 22px; flex: none; border-radius: 50%; object-fit: cover; overflow: hidden; }
.ax-agent-workbench__user { padding: 12px 14px; }
.ax-agent-workbench__user p { margin-top: 8px; color: var(--x-muted); display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.ax-agent-workbench__agent { padding: 6px; }
.ax-agent-workbench__agent > button { padding: 7px 8px; border-radius: 8px; }
.ax-agent-workbench__agent > button > span:not([data-state]) { display: grid; flex: 1; min-width: 0; }
.ax-agent-workbench button:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); }
.ax-agent-workbench__status { display: inline-flex; align-items: center; gap: 5px; flex: none; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-agent-workbench__status[data-state="Done"] svg { color: var(--x-green); }
.ax-agent-workbench__status i { width: 11px; height: 11px; border-radius: 50%; border: 1.75px solid color-mix(in srgb, var(--x-blue) 22%, transparent); border-top-color: var(--x-blue); animation: ax-spin .9s linear infinite; }
.ax-agent-workbench__agent ol { height: 88px; margin-top: 4px; padding: 5px 10px; border-radius: 8px; background: var(--x-subtle); overflow: hidden; }
.ax-agent-workbench__agent li { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 26px; font-size: 12px; animation: ax-agent-workbench-step .35s var(--x-ease); }
.ax-agent-workbench__agent li[data-old] { color: var(--x-muted); }
.ax-agent-workbench__agent li svg { flex: none; color: var(--x-green); }
.ax-agent-workbench__files { padding: 12px 6px 6px; }
.ax-agent-workbench__files > .ax-agent-workbench__name { padding: 0 8px 6px; }
.ax-agent-workbench__files li { font-size: 12px; }
.ax-agent-workbench__files li:not(:has(button)) { padding: 4px 8px; }
.ax-agent-workbench__files button { display: flex; align-items: center; gap: 7px; width: 100%; height: 28px; padding: 0 8px; border-radius: 6px; transition: background-color .2s; }
.ax-agent-workbench__files button > .ax-cut { flex: 1; }
.ax-agent-workbench__files button[data-on] { background: color-mix(in srgb, var(--x-blue) 11%, transparent); }
.ax-agent-workbench__files button[data-on] .ax-num { color: var(--x-blue); }
.ax-agent-workbench__files i { display: grid; place-items: center; width: 16px; height: 16px; flex: none; color: var(--x-muted); }
.ax-agent-workbench__files i > *, .ax-agent-workbench__tools i > * { max-width: 100%; max-height: 100%; }
.ax-agent-workbench__tools { display: grid; gap: 10px; }
.ax-agent-workbench[data-wide] .ax-agent-workbench__tools { grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); justify-content: center; }
.ax-agent-workbench[data-wide] .ax-agent-workbench__tools:not(:has(li:nth-child(3))) { grid-template-columns: repeat(auto-fit, 230px); }
.ax-agent-workbench__tools li { min-width: 0; transition: box-shadow .25s; }
.ax-agent-workbench__tools li[data-on] { box-shadow: 0 0 0 1.5px var(--x-blue), 0 0 0 5px color-mix(in srgb, var(--x-blue) 13%, transparent); }
.ax-agent-workbench__tools button { display: grid; gap: 3px; width: 100%; padding: 11px 12px; border-radius: inherit; }
.ax-agent-workbench__tools i { display: grid; place-items: center; width: 18px; height: 18px; flex: none; }
.ax-agent-workbench__tools b { flex: 1; }
.ax-agent-workbench__tools [data-state="Calling"] { color: var(--x-blue); font-weight: 500; }
.ax-agent-workbench__more { display: grid; align-content: center; gap: 3px; padding: 11px 12px; }
.ax-agent-workbench__info { display: grid; gap: 8px; font-size: 12px; line-height: 17px; }
.ax-agent-workbench__info dl { display: grid; gap: 4px; }
.ax-agent-workbench__info dl div { display: flex; justify-content: space-between; gap: 16px; }
.ax-agent-workbench__info dt { color: var(--x-muted); flex: none; }
.ax-agent-workbench__info dd { text-align: end; overflow-wrap: anywhere; min-width: 0; }
.ax-agent-workbench__info li { display: flex; gap: 6px; }
.ax-agent-workbench__info li svg { flex: none; margin-top: 3px; color: var(--x-muted); }
@keyframes ax-agent-workbench-run { from { stroke-dashoffset: var(--size); } 80%, to { stroke-dashoffset: -1; } }
@keyframes ax-agent-workbench-step { from { opacity: 0; transform: translateY(-10px); } }
@media (pointer: coarse) { .ax-agent-workbench__files button { height: 36px; } }
@media (prefers-reduced-motion: reduce) { .ax-agent-workbench__light { display: none; } }
`;
