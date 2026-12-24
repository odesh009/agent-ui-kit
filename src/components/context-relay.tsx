"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon, Live, Styles, cx, useReducedMotion, type IconName } from "../lib/core";
import { AgentStyles, Dot, PixelMark, Tag, clamp, formatCompact, toneColor } from "../lib/agent";

export type RelayInstance = {
  id: string;
  name: string;
  model?: string;
  modelLogo?: ReactNode;
  status?: "working" | "handing-off" | "retired" | "idle" | "done";
  /** What it does right now */
  activity?: string;
  /** Tokens in its context */
  used: number;
  /** The window's size */
  limit: number;
  color?: string;
};
export type RelayTask = {
  id: string;
  title: string;
  source?: string;
  /** The icon before the source */
  kind?: "web" | "file" | "reviews" | "table";
  /** Your own in its place */
  icon?: ReactNode;
  tokens?: number;
  /** Up to two */
  tags?: (string | { label: string; color?: string })[];
  /** Id of the instance; change it and the task slides across */
  owner: string;
  status: "queued" | "working" | "done";
};
export type RelayHandoff = { from: string; to: string; summary: string; tokens?: number };
export type ContextRelayProps = {
  /** One lane each, left to right; keep the old one in as retired */
  instances: RelayInstance[];
  tasks: RelayTask[];
  handoffs?: RelayHandoff[];
  /** Lanes to keep room for */
  slots?: number;
  /** Share of the window from which the bar turns orange */
  warnAt?: number;
  /** Read out as the section's name */
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const PALETTE = ["blue", "purple", "teal", "orange", "pink", "green"];
const ICONS: Record<string, IconName> = { web: "globe", file: "file", reviews: "user", table: "list" };
const WORDS = { working: "Working", "handing-off": "Handing off", retired: "Retired", idle: "Idle", done: "Done" };
const size = (n?: number) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, n) : 0);

export function ContextRelay({ instances: given, tasks: givenTasks, handoffs = [], slots = 0, warnAt = 0.8, title = "Context relay", className }: ContextRelayProps) {
  const root = useRef<HTMLElement>(null);
  const calm = useReducedMotion();
  const instances = given.filter((x, i) => given.findIndex((o) => o.id === x.id) === i);
  const tasks = givenTasks.filter((x, i) => givenTasks.findIndex((o) => o.id === x.id) === i);
  const empty = Math.max(0, Math.min(8, Math.floor(slots) || 0) - instances.length);
  const between = (i: number) => { const a = instances[i], b = instances[i + 1]; return a && b && handoffs.find((h) => h.from === a.id && h.to === b.id); };

  const [moving, setMoving] = useState(false);
  // A task that changed hands lifts, arcs across and lands in its new queue
  const places = useRef(new Map<string, { owner: string; x: number; y: number }>());
  const measure = () => {
    const from = root.current!.getBoundingClientRect();
    return new Map([...root.current!.querySelectorAll<HTMLElement>("[data-task]")].map((el) => { const r = el.getBoundingClientRect(); return [el.dataset.task!, { el, owner: el.dataset.owner!, x: r.left - from.left, y: r.top - from.top }]; }));
  };
  const owners = tasks.map((t) => `${t.id}:${t.owner}`).join("\n");
  useLayoutEffect(() => {
    let turn = 0;
    if (!calm) measure().forEach((now, id) => {
      const old = places.current.get(id);
      if (!old || old.owner === now.owner || !now.el.animate) return;
      const x = old.x - now.x, y = old.y - now.y;
      now.el.animate([{ transform: `translate(${x}px, ${y}px)`, zIndex: 5 }, { transform: `translate(${x * 0.5}px, ${y * 0.5 - 26}px) scale(1.03)`, boxShadow: "0 12px 24px -8px rgb(0 0 0 / .25)", zIndex: 5 }, { transform: "none", zIndex: 5 }], { duration: 620, delay: 350 + turn++ * 90, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "backwards" });
    });
    if (!turn) return;
    // The queues cut off what runs over their end, but not a task on its way
    setMoving(true);
    const timer = setTimeout(() => setMoving(false), 1000 + turn * 90);
    return () => clearTimeout(timer);
  }, [owners, calm]);
  useEffect(() => { if (!moving) places.current = measure(); });

  const [news, setNews] = useState("");
  const known = useRef(handoffs.length);
  useEffect(() => {
    if (handoffs.length > known.current) { const h = handoffs[handoffs.length - 1], name = (id: string) => instances.find((x) => x.id === id)?.name ?? id; setNews(`${name(h.from)} hands off to ${name(h.to)}`); }
    known.current = handoffs.length;
  }, [handoffs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section ref={root} className={cx("ax ax-context-relay", className)} aria-label={title} data-moving={moving || undefined}>
      <Styles id="context-relay" css={css} /><AgentStyles />
      {!instances.length && !empty && <p className="ax-muted">No instances yet</p>}
      <div className="ax-context-relay__lanes" style={{ "--lanes": Math.max(1, instances.length + empty) } as CSSProperties}>
        {instances.map((x, i) => {
          const status = x.status ?? "idle", limit = size(x.limit) || 1, share = clamp(size(x.used) / limit, 0, 1), level = share >= 0.95 ? "full" : share >= warnAt ? "high" : undefined;
          const mine = tasks.filter((t) => t.owner === x.id), note = handoffs.filter((h) => h.to === x.id), next = i < instances.length + empty - 1, passed = between(i), on = !!passed || status === "handing-off";
          return (
            <div key={x.id} className="ax-context-relay__lane" data-status={status}>
              <div className="ax-card ax-context-relay__card">
                <p><PixelMark id={x.id} color={x.color ?? PALETTE[i % PALETTE.length]} size={18} active={status === "working" || status === "handing-off"} /><b className="ax-cut" title={x.name}>{x.name}</b><span className="ax-context-relay__status"><Dot tone={{ working: "blue", "handing-off": "amber", retired: "gray", idle: "gray", done: "green" }[status]} pulse={status === "working"} size={6} />{WORDS[status]}</span></p>
                <p className="ax-muted">{x.modelLogo && <i aria-hidden="true">{x.modelLogo}</i>}<span className="ax-cut">{x.model ?? "\u00a0"}</span></p>
                <p><span key={x.activity} className={cx("ax-cut ax-context-relay__activity", status === "working" && "ax-shimmer")} title={x.activity}>{x.activity ?? "\u00a0"}</span></p>
                <div className="ax-context-relay__bar" data-level={level} aria-hidden="true"><i style={{ width: `${share * 100}%` }} />{warnAt > 0 && warnAt < 1 && <span style={{ left: `${warnAt * 100}%` }} />}</div>
                <p className="ax-num ax-muted ax-context-relay__used"><span aria-hidden="true">{formatCompact(size(x.used))} / {formatCompact(limit)}</span><span aria-hidden="true">{Math.round(share * 100)}%</span><span className="ax-sr">context {formatCompact(size(x.used))} of {formatCompact(limit)}</span></p>
                {next && <div className="ax-context-relay__link" data-on={on || undefined} data-live={status === "handing-off" || undefined} aria-hidden="true"><i /><em />{passed && passed.tokens !== undefined && <span className="ax-num">{formatCompact(passed.tokens)}</span>}</div>}
              </div>
              <ul className="ax-context-relay__queue" aria-label={`${x.name}'s tasks`}>
                {note.map((h, k) => <li key={`n${h.from}${k}`} className="ax-context-relay__note" title={h.summary}><Icon name="swap" size={13} /><span className="ax-sr">Handoff note: </span><span className="ax-cut">{h.summary}</span></li>)}
                {mine.map((t) => (
                  <li key={t.id} data-task={t.id} data-owner={t.owner} data-state={t.status}>
                    <p><span className="ax-context-relay__check" aria-hidden="true">{t.status === "done" ? <Icon name="check" size={11} strokeWidth={3} /> : t.status === "working" && <i />}</span><span className="ax-cut" title={t.title}>{t.title}</span><span className="ax-sr">, {t.status === "working" ? "in progress" : t.status}</span></p>
                    <p className="ax-muted">{(t.icon || t.kind) && <i aria-hidden="true">{t.icon ?? <Icon name={ICONS[t.kind!] ?? "file"} size={12} />}</i>}<span className="ax-cut" title={t.source}>{t.source ?? "\u00a0"}</span>{t.tags?.slice(0, 2).map((g, k) => <Tag key={k} tone={typeof g === "string" ? "gray" : toneColor(g.color)}>{typeof g === "string" ? g : g.label}</Tag>)}{t.tokens !== undefined && <span className="ax-num">{formatCompact(size(t.tokens))}</span>}</p>
                  </li>
                ))}
                {!mine.length && !note.length && <li className="ax-context-relay__none ax-muted">No tasks</li>}
              </ul>
            </div>
          );
        })}
        {Array.from({ length: empty }, (_, i) => <div key={`slot${i}`} className="ax-context-relay__slot ax-muted">Next instance</div>)}
      </div>
      <Live>{news}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-context-relay { width: 100%; container-type: inline-size; --gap: 44px; }
.ax-context-relay__lanes { display: grid; grid-template-columns: repeat(var(--lanes), minmax(0, 1fr)); gap: var(--gap); }
.ax-context-relay__lane { display: flex; flex-direction: column; min-width: 0; animation: ax-in .45s var(--x-ease); }
.ax-context-relay__card { position: relative; display: grid; gap: 4px; padding: 11px 13px; transition: background-color .3s; }
.ax-context-relay__lane[data-status="retired"] .ax-context-relay__card { background: var(--x-subtle); }
.ax-context-relay__lane[data-status="retired"] .ax-context-relay__card > :not(.ax-context-relay__link) { opacity: .6; }
.ax-context-relay p { display: flex; align-items: center; gap: 7px; min-width: 0; }
.ax-context-relay p > i { display: grid; place-items: center; width: 13px; height: 13px; flex: none; }
.ax-context-relay p > i > * { max-width: 100%; max-height: 100%; }
.ax-context-relay b { font-weight: 600; flex: 1; }
.ax-context-relay__card p:nth-child(n + 2) { font-size: 12px; }
.ax-context-relay__status { display: inline-flex; align-items: center; gap: 6px; flex: none; font-size: 12px; color: var(--x-muted); }
.ax-context-relay__activity { animation: ax-in .35s var(--x-ease); }
.ax-context-relay__bar { position: relative; height: 5px; margin-top: 4px; border-radius: 5px; background: var(--x-subtle); box-shadow: inset 0 0 0 1px var(--x-border); }
.ax-context-relay__bar i { display: block; height: 100%; border-radius: inherit; background: var(--x-blue); transition: width .7s var(--x-ease), background-color .3s; }
.ax-context-relay__bar[data-level="high"] i { background: var(--x-amber); }
.ax-context-relay__bar[data-level="full"] i { background: var(--x-red); }
.ax-context-relay__bar span { position: absolute; top: -2px; bottom: -2px; width: 1.5px; background: var(--x-faint); }
.ax-context-relay__used { justify-content: space-between; }
.ax-context-relay__link { position: absolute; z-index: 1; left: calc(100% + 5px); top: calc(50% - 1px); width: calc(var(--gap) - 12px); height: 2px; border-radius: 2px; background: var(--x-border2); }
.ax-context-relay__link i { position: absolute; inset: 0; border-radius: inherit; background: var(--x-blue); transform: scale(0, 1); transform-origin: left; transition: transform .5s var(--x-ease); }
.ax-context-relay__link[data-on] i { transform: none; }
.ax-context-relay__link em { position: absolute; right: -3px; top: -2px; width: 6px; height: 6px; border-radius: 50%; background: var(--x-border2); transition: background-color .2s .4s; }
.ax-context-relay__link[data-on] em { background: var(--x-blue); }
.ax-context-relay__link[data-live]::after { content: ""; position: absolute; top: -1px; left: 0; width: 14px; height: 4px; border-radius: 4px; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-blue) 60%, white)); animation: ax-context-relay-run 1.1s .4s ease-in-out infinite backwards; }
.ax-context-relay__link span { position: absolute; left: 50%; bottom: 6px; transform: translateX(-50%); font-size: 11px; line-height: 14px; font-weight: 500; color: color-mix(in srgb, var(--x-blue) 75%, var(--x-ink)); animation: ax-in .4s .5s var(--x-ease) backwards; }
.ax-context-relay__queue { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 6px; height: 268px; margin-top: 8px; padding: 1px 1px 24px; overflow: clip; mask-image: linear-gradient(#000 calc(100% - 28px), transparent); }
.ax-context-relay[data-moving] .ax-context-relay__queue { overflow: visible; mask-image: none; }
.ax-context-relay__queue li { position: relative; display: grid; gap: 2px; padding: 7px 10px; border-radius: 9px; background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-context-relay__queue li > p:first-child { font-weight: 500; }
.ax-context-relay__queue li > p + p { padding-inline-start: 22px; font-size: 12px; }
.ax-context-relay__queue p > .ax-cut { flex: 1; }
.ax-context-relay__queue .ax-tag { height: 17px; line-height: 17px; padding: 0 5px; font-size: 11px; }
.ax-context-relay__queue li[data-state="done"] { background: transparent; }
.ax-context-relay__queue li[data-state="done"] > p:first-child { color: var(--x-muted); }
.ax-context-relay__check { display: grid; place-items: center; width: 15px; height: 15px; flex: none; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--x-border2); }
[data-state="done"] .ax-context-relay__check { box-shadow: none; background: color-mix(in srgb, var(--x-green) 16%, transparent); color: var(--x-green); }
[data-state="working"] .ax-context-relay__check { box-shadow: none; }
.ax-context-relay__check i { width: 13px; height: 13px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--x-blue) 22%, transparent); border-top-color: var(--x-blue); animation: ax-spin 1s linear infinite; }
.ax-context-relay__queue .ax-context-relay__note { display: flex; align-items: center; gap: 7px; background: color-mix(in srgb, var(--x-blue) 9%, var(--x-surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--x-blue) 22%, transparent); font-size: 12px; animation: ax-context-relay-drop .5s .3s var(--x-ease) backwards; }
.ax-context-relay__note svg { flex: none; color: var(--x-blue); }
.ax-context-relay__queue .ax-context-relay__none { background: none; box-shadow: none; font-size: 12px; }
.ax-context-relay__slot { display: grid; place-items: center; min-height: 110px; border: 1.5px dashed var(--x-border2); border-radius: var(--x-rl); font-size: 12px; }
@keyframes ax-context-relay-run { from { left: 0; opacity: 0; } 20%, 80% { opacity: 1; } to { left: calc(100% - 14px); opacity: 0; } }
@keyframes ax-context-relay-drop { from { opacity: 0; transform: translateY(-16px); } }
@container (max-width: 519px) {
  .ax-context-relay__lanes { grid-template-columns: minmax(0, 1fr); --gap: 34px; }
  .ax-context-relay__queue { height: auto; padding-bottom: 0; mask-image: none; }
  .ax-context-relay__slot { min-height: 56px; }
  .ax-context-relay__card { position: static; }
  .ax-context-relay__lane { position: relative; }
  .ax-context-relay__link { left: 22px; top: calc(100% + 5px); width: 2px; height: calc(var(--gap) - 12px); }
  .ax-context-relay__link i { transform: scale(1, 0); transform-origin: top; }
  .ax-context-relay__link em { right: -2px; top: auto; bottom: -3px; }
  .ax-context-relay__link[data-live]::after { display: none; }
  .ax-context-relay__link span { left: 12px; bottom: 4px; transform: none; }
}
`;
