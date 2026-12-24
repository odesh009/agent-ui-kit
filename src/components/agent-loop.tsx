"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, clamp, formatCompact, formatDuration, roveKeys } from "../lib/agent";
import { Icon, Live, Styles, cx, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type LoopStep = {
  id: string;
  /** One word: Plan, Build, QA */
  label: string;
  status: "queued" | "running" | "done" | "failed";
  /** Its pixel mark comes from the id, by default the step's */
  agent?: { id?: string; name?: string; color?: string };
  model?: string;
  /** The model maker's logo */
  logo?: ReactNode;
  /** What it did, in one short line */
  summary?: string;
  /** Ms */
  time?: number;
  tokens?: number;
  /** 0 to 1 while running; the bar sweeps when left out */
  progress?: number;
  tools?: { name: string; logo?: ReactNode }[];
};
export type LoopBack = {
  /** Id of the later step */
  from: string;
  /** Id of the earlier step, or the same one */
  to: string;
  /** 0 draws a possible way back, dashed */
  count: number;
  /** What sends it back, "checks failed" */
  label?: string;
  reasons?: string[];
  id?: string;
};
export type LoopArtifact = {
  id: string;
  title: string;
  kind: "screenshot" | "log";
  /** Id of the step that made it */
  step?: string;
  status?: "pass" | "fail";
  /** Image address of a screenshot */
  src?: string;
  /** Drawn in place of src */
  preview?: ReactNode;
  /** Lines of a log */
  lines?: string[];
  meta?: string;
  logo?: ReactNode;
};
export type AgentLoopProps = {
  /** In order */
  steps: LoopStep[];
  /** The times the run went back */
  loops?: LoopBack[];
  artifacts?: LoopArtifact[];
  title?: string;
  subtitle?: string;
  /** Before the subtitle, e.g. GitHub for the repo */
  logo?: ReactNode;
  /** 1 plus every time the run went back when left out */
  iteration?: number;
  /** A card opened, or null when it closed */
  onSelect?: (selected: { step: LoopStep } | { loop: LoopBack } | { artifact: LoopArtifact } | null) => void;
  /** Under the artifacts */
  children?: ReactNode;
  formatTime?: (ms: number) => string;
  className?: string;
};

const STATUS = { queued: "Queued", running: "Running", done: "Done", failed: "Failed" }, TONE = { queued: "gray", running: "blue", done: "green", failed: "red" };
const TINTS = ["blue", "purple", "teal", "orange", "green", "pink"];
const H = 92, LEVEL = 30;
const Status = ({ status }: { status: LoopStep["status"] }) => <span className="ax-agent-loop__status" data-status={status}>{status === "done" ? <Icon name="check" size={13} strokeWidth={2.2} /> : status === "failed" ? <Icon name="close" size={13} strokeWidth={2.2} /> : <i />}<span className="ax-sr">{STATUS[status]}</span></span>;

export function AgentLoop({ steps: given, loops: givenLoops = [], artifacts: givenArtifacts = [], title = "Agent loop", subtitle, logo, iteration, onSelect, children, formatTime = formatDuration, className }: AgentLoopProps) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null);
  const full = useWidth(root, 760), width = Math.max(200, full - 28);
  const [open, setOpen] = useState<string | null>(null), [keyed, setKeyed] = useState(false), [hot, setHot] = useState<string | null>(null), [tab, setTab] = useState(0);
  const uniq = <T extends { id: string }>(list: T[]) => list.filter((x, i) => list.findIndex((o) => o.id === x.id) === i);
  const steps = uniq(given), artifacts = uniq(givenArtifacts), at = (id: string) => steps.findIndex((s) => s.id === id), n = steps.length;
  const loops = uniq(givenLoops.map((l) => ({ ...l, id: l.id ?? `${l.from}>${l.to}`, raw: l }))).filter((l) => at(l.from) >= 0 && at(l.to) >= 0 && at(l.to) <= at(l.from));
  const count = (l: LoopBack) => (Number.isFinite(l.count) ? Math.max(0, Math.round(l.count)) : 0);
  const rounds = iteration ?? 1 + loops.reduce((sum, l) => sum + count(l), 0);

  // The whole picture is laid out in numbers, so it can shrink as one
  const stacked = full < 560;
  const levels: { a: number; b: number; level: number; id: string }[] = [];
  [...loops].sort((p, q) => at(p.from) - at(p.to) - (at(q.from) - at(q.to))).forEach((l) => { const a = at(l.to), b = at(l.from); levels.push({ a, b, id: l.id, level: 1 + Math.max(-1, ...levels.filter((o) => a <= o.b && b >= o.a).map((o) => o.level)) }); });
  const depth = levels.length ? 26 + LEVEL * (Math.max(...levels.map((l) => l.level)) + 1) : 0;
  const gap = stacked ? 18 : clamp((width - n * 150) / Math.max(1, n - 1), 14, 30), natural = n * 124 + (n - 1) * 14, scale = stacked ? 1 : Math.min(1, width / natural);
  const inner = width / scale, w = stacked ? width - (levels.length ? 24 + 30 * Math.max(...levels.map((l) => l.level)) + 14 : 0) : Math.min(260, (inner - gap * (n - 1)) / Math.max(1, n));
  const start = stacked ? 0 : (inner - (w * n + gap * (n - 1))) / 2, size = stacked ? H : w, pos = (i: number) => start + i * (size + gap);
  const height = stacked ? n * H + (n - 1) * gap : H + depth;
  const outs: Record<string, number> = {}, ins: Record<string, number> = {};
  const arcs = loops.map((l) => {
    const level = levels.find((o) => o.id === l.id)!.level, step = stacked ? 8 : 11;
    const p1 = pos(at(l.from)) + size / 2 + 8 + step * (outs[l.from] = (outs[l.from] ?? -1) + 1), p2 = pos(at(l.to)) + size / 2 - 8 - step * (ins[l.to] = (ins[l.to] ?? -1) + 1);
    const far = stacked ? w + 24 + level * 30 : H + 26 + level * LEVEL, near = (stacked ? w : H) + 5, r = Math.min(12, Math.abs(p1 - p2) / 2);
    const d = stacked ? `M${near} ${p1}H${far - r}Q${far} ${p1} ${far} ${p1 - r}V${p2 + r}Q${far} ${p2} ${far - r} ${p2}H${near}` : `M${p1} ${near}V${far - r}Q${p1} ${far} ${p1 - r} ${far}H${p2 + r}Q${p2} ${far} ${p2} ${far - r}V${near}`;
    return { l, d, tip: stacked ? `M${near + 4} ${p2 - 4}L${near} ${p2}L${near + 4} ${p2 + 4}` : `M${p2 - 4} ${near + 4}L${p2} ${near}L${p2 + 4} ${near + 4}`, x: stacked ? far : (p1 + p2) / 2, y: stacked ? (p1 + p2) / 2 : far, room: Math.abs(p1 - p2) };
  });
  const show = (key: string | null, what: Parameters<NonNullable<typeof onSelect>>[0], byKey = false) => { setKeyed(byKey); setOpen(key); onSelect?.(key ? what : null); };
  const close = () => show(null, null);
  const lit = (kind: "step" | "loop" | "art", id: string, step?: string) => {
    if (!hot) return true;
    const [k, ...rest] = hot.split(":"), h = rest.join(":");
    if (k === "loop") { const l = loops.find((x) => x.id === h); return kind === "loop" ? id === h : kind === "step" ? !!l && (l.from === id || l.to === id) : false; }
    if (kind === "step") return id === h;
    if (kind === "art") return step === h;
    return loops.some((l) => l.id === id && (l.from === h || l.to === h));
  };
  const hover = (key: string) => ({ onPointerEnter: () => setHot(key), onPointerLeave: () => setHot(null) });
  const running = steps.find((s) => s.status === "running"), failed = steps.find((s) => s.status === "failed");
  const state = running ? `Running, ${running.label}` : failed ? `Failed at ${failed.label}` : n > 0 && steps.every((s) => s.status === "done") ? "Done" : "Queued";
  const [said, setSaid] = useState(""), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } setSaid(state); }, [state]);
  const num = (v?: number) => Number.isFinite(v), name = (id: string) => steps[at(id)]?.label ?? id;

  return (
    <div ref={root} className={cx("ax ax-agent-loop", className)}>
      <Styles id="agent-loop" css={css} /><AgentStyles />
      <div className="ax-card ax-agent-loop__card">
        <header><b>{title}</b>{subtitle && <span className="ax-agent-loop__sub">{logo}<span className="ax-cut">{subtitle}</span></span>}<Tag tone={running ? "blue" : failed ? "red" : state === "Done" ? "green" : "gray"}>{running ? "Running" : failed ? "Failed" : state}</Tag><span className="ax-num ax-muted">Round {rounds}</span></header>
        {!n ? <p className="ax-agent-loop__empty">No steps yet</p> :
          <div className="ax-agent-loop__stage" style={{ height: height * scale }}>
            <div ref={row} className="ax-agent-loop__inner" role="group" aria-label={`${title}: steps`} onKeyDown={roveKeys(row, "both")} style={{ width: inner, height, transform: scale < 1 ? `scale(${scale})` : undefined }}>
              <svg className="ax-agent-loop__lines" aria-hidden="true">
                {steps.slice(1).map((s, i) => { const p = pos(i) + size + gap / 2; return <path key={s.id} className="ax-agent-loop__next" d={stacked ? `M${w / 2 - 4} ${p - 2}L${w / 2} ${p + 2}L${w / 2 + 4} ${p - 2}` : `M${p - 2} ${H / 2 - 4}L${p + 2} ${H / 2}L${p - 2} ${H / 2 + 4}`} />; })}
                {arcs.map(({ l, d, tip }, i) => <g key={l.id} data-dim={!lit("loop", l.id) || undefined} data-never={!count(l) || undefined}><path d={d} pathLength={count(l) ? 1 : undefined} className="ax-agent-loop__arc" /><path d={tip} />{count(l) > 0 && [0.05, 0.11, 0.18].map((s) => <path key={`${s}/${count(l)}`} d={d} pathLength={1} strokeDasharray={`${s} 3`} className="ax-agent-loop__spark" style={{ "--l": s, animationDelay: `${i * 1.3}s` } as CSSProperties} />)}</g>)}
              </svg>
              {steps.map((s, i) => { const key = `step:${s.id}`, is = open === key, agent = s.agent ?? {}, runs = 1 + loops.filter((l) => at(l.to) <= i && at(l.from) >= i).reduce((sum, l) => sum + count(l), 0), color = agent.color ?? TINTS[i % TINTS.length], tools = s.tools ?? [];
                return (
                  <div key={s.id} className="ax-agent-loop__step" data-dim={!lit("step", s.id) || undefined} style={{ left: stacked ? 0 : pos(i), top: stacked ? pos(i) : 0, width: w, height: H, "--i": i } as CSSProperties} {...hover(key)}>
                    <button type="button" data-rove tabIndex={i === Math.min(tab, n - 1) ? 0 : -1} onFocus={() => setTab(i)} data-status={s.status} aria-expanded={is} aria-haspopup="dialog" onClick={(e) => (is ? close() : show(key, { step: s }, e.detail === 0))}
                      aria-label={[s.label, `step ${i + 1} of ${n}`, STATUS[s.status], s.model, s.summary, num(s.time) && formatTime(s.time!), num(s.tokens) && `${formatCompact(s.tokens!)} tokens`, runs > 1 && s.status !== "queued" && `ran ${runs} times`].filter(Boolean).join(", ")}>
                      <span className="ax-agent-loop__name"><PixelMark id={agent.id ?? s.id} color={color} size={15} active={s.status === "running"} /><b className="ax-cut">{s.label}</b>{(s.logo || s.model) && <small className="ax-cut" title={s.model}>{s.logo}{(!s.logo || w >= 170) && <span className="ax-cut">{s.model}</span>}</small>}<Status status={s.status} /></span>
                      <span className={cx("ax-agent-loop__summary ax-cut", s.status === "running" && "ax-shimmer")} title={s.summary}>{s.summary ?? (s.status === "queued" ? "Waiting" : STATUS[s.status])}</span>
                      <span className="ax-agent-loop__foot ax-num"><span>{num(s.tokens) ? `${formatCompact(s.tokens!)} tokens` : ""}</span><span className="ax-agent-loop__tools">{tools.slice(0, 3).map((t, k) => <span key={k} title={t.name}>{t.logo ?? t.name[0]}</span>)}{tools.length > 3 && <span>+{tools.length - 3}</span>}</span></span>
                      {s.status === "running" && <span className="ax-agent-loop__bar" data-sweep={!num(s.progress) || undefined}><i style={{ width: num(s.progress) ? `${clamp(s.progress!, 0, 1) * 100}%` : undefined }} /></span>}
                    </button>
                    <Popover open={is} onClose={close} width={250} focusOnOpen={keyed} title={s.label} aria-label={s.label} align={i > n / 2 ? "end" : "start"}>
                      <div className="ax-agent-loop__info">{s.summary && <p>{s.summary}</p>}<dl>{([["Status", STATUS[s.status]], ["Agent", agent.name], ["Model", s.model], ["Time", num(s.time) && formatTime(s.time!)], ["Tokens", num(s.tokens) && s.tokens!.toLocaleString("en-US")], ["Runs", s.status !== "queued" && runs], ["Tools", tools.map((t) => t.name).join(", ")]] as [string, ReactNode][]).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="ax-num">{v}</dd></div>)}</dl></div>
                    </Popover>
                  </div>
                ); })}
              {arcs.map(({ l, x, y, room }) => { const key = `loop:${l.id}`, is = open === key, c = count(l);
                return <div key={l.id} className="ax-agent-loop__count" data-dim={!lit("loop", l.id) || undefined} data-never={!c || undefined} style={{ left: x, top: y }} {...hover(key)}>
                  <button type="button" data-slim={stacked || undefined} aria-expanded={is} aria-haspopup="dialog" aria-label={`${l.label ?? "Went back"}: ${name(l.from)} back to ${name(l.to)}, ${c} ${c === 1 ? "time" : "times"}`} onClick={(e) => (is ? close() : show(key, { loop: l.raw }, e.detail === 0))}><b key={c} className="ax-num">{c}×</b>{!stacked && l.label && room > 90 && <span className="ax-cut" style={{ maxWidth: room - 50 }}>{l.label}</span>}</button>
                  <Popover open={is} onClose={close} width={250} align="center" focusOnOpen={keyed} title={`${name(l.from)} back to ${name(l.to)}, ${c}×`} aria-label={l.label ?? "Loop"}><div className="ax-agent-loop__info">{l.reasons?.length ? <ol>{l.reasons.map((r, k) => <li key={k}>{r}</li>)}</ol> : <p>{c ? l.label ?? "No reason was given" : "Has not happened yet"}</p>}</div></Popover>
                </div>; })}
            </div>
          </div>}
        {artifacts.length > 0 && <ul className="ax-agent-loop__artifacts" aria-label="Artifacts">
          {artifacts.map((a) => { const key = `art:${a.id}`, is = open === key, body = (big: boolean) => a.kind === "log" ? <code>{(a.lines ?? []).slice(big ? 0 : -4).map((l, i) => <span key={i}>{l || " "}</span>)}</code> : a.preview ?? (a.src ? <img src={a.src} alt={big ? a.title : ""} /> : <Icon name="globe" size={20} />);
            return <li key={a.id} data-dim={!lit("art", a.id, a.step) || undefined}>
              <button type="button" aria-expanded={is} aria-haspopup="dialog" aria-controls={`${uid}${a.id}`} aria-label={[a.title, a.kind === "log" ? "log" : "screenshot", a.step && at(a.step) >= 0 && `from ${name(a.step)}`, a.status && (a.status === "pass" ? "passed" : "failed")].filter(Boolean).join(", ")} onClick={(e) => (is ? close() : show(key, { artifact: a }, e.detail === 0))}>
                <span className="ax-agent-loop__shot" data-kind={a.kind}>{body(false)}{a.status && <span data-status={a.status}><Icon name={a.status === "pass" ? "check" : "close"} size={11} strokeWidth={2.4} /></span>}</span>
                <span className="ax-agent-loop__caption">{a.logo}<span className="ax-cut" title={a.title}>{a.title}</span></span></button>
              <Popover open={is} onClose={close} width={320} side="top" focusOnOpen={keyed} title={a.title} aria-label={a.title}><div className="ax-agent-loop__info"><div className="ax-agent-loop__big" data-kind={a.kind}>{body(true)}</div><p>{[a.step && at(a.step) >= 0 && `From ${name(a.step)}`, a.status && (a.status === "pass" ? "Passed" : "Failed"), a.meta].filter(Boolean).join(", ")}</p></div></Popover>
            </li>; })}
        </ul>}
        {children}
      </div>
      <Live>{said}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-loop { width: 100%; container-type: inline-size; }
.ax-agent-loop__card { padding: 0 14px 14px; }
.ax-agent-loop__card > header { display: flex; align-items: center; gap: 9px; height: 46px; min-width: 0; }
.ax-agent-loop__card > header b { font-weight: 550; flex: none; }
.ax-agent-loop__card > header > .ax-num { font-size: 12px; flex: none; }
.ax-agent-loop__sub { display: inline-flex; align-items: center; gap: 6px; min-width: 0; flex: 1; color: var(--x-muted); }
.ax-agent-loop__card > header > b:first-child + .ax-tag { margin-left: auto; }
.ax-agent-loop .ax-agent-loop__empty { padding: 20px 0 14px; text-align: center; color: var(--x-muted); }
.ax-agent-loop__stage { position: relative; }
.ax-agent-loop__inner { position: relative; transform-origin: 0 0; }
.ax-agent-loop__lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-agent-loop__lines path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.ax-agent-loop__lines .ax-agent-loop__next { stroke: var(--x-faint); }
.ax-agent-loop__lines g { transition: opacity .2s; }
.ax-agent-loop :is(g, li, div)[data-dim] { opacity: .3; }
.ax-agent-loop__lines g:not([data-never]) .ax-agent-loop__arc { stroke-dasharray: 1; animation: ax-agent-loop-draw .7s var(--x-ease) .35s backwards; }
.ax-agent-loop__lines [data-never] .ax-agent-loop__arc { stroke-dasharray: 3 4; }
.ax-agent-loop__lines .ax-agent-loop__spark { stroke: var(--x-blue); stroke-width: 2; opacity: .4; stroke-dashoffset: calc(var(--l) - 1.2); animation: ax-agent-loop-spark 6s linear infinite; }
.ax-agent-loop__step { position: absolute; transition: opacity .2s; animation: ax-in .35s var(--x-ease) calc(var(--i) * 60ms) backwards; }
.ax-agent-loop__step > button { position: relative; display: grid; grid-template: 20px 18px 22px / minmax(0, 1fr); align-content: space-between; width: 100%; height: 100%; padding: 10px 11px; overflow: hidden; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 1px 2px rgb(0 0 0 / .04); transition: box-shadow .2s, background .2s; text-align: left; }
.ax-agent-loop__step > button:is(:hover, [aria-expanded="true"]) { box-shadow: 0 0 0 1px var(--x-border2), 0 3px 10px -4px rgb(0 0 0 / .14); }
.ax-agent-loop__step > button[data-status="running"] { background: color-mix(in srgb, var(--x-blue) 6%, var(--x-surface)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-blue) 35%, transparent); }
.ax-agent-loop__step > button[data-status="failed"] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-red) 55%, transparent); }
.ax-agent-loop__step > button[data-status="queued"] :is(b, svg.ax-pix) { opacity: .6; }
.ax-agent-loop__name { display: flex; align-items: center; gap: 7px; min-width: 0; }
.ax-agent-loop__name b { font-weight: 550; flex: 0 0 auto; max-width: 70%; }
.ax-agent-loop__name small { display: inline-flex; align-items: center; gap: 4px; flex: 0 1 auto; font-size: 12px; color: var(--x-muted); }
.ax-agent-loop__status { display: grid; place-items: center; width: 14px; height: 14px; margin-left: auto; flex: none; color: var(--x-faint); }
.ax-agent-loop__status i { width: 10px; height: 10px; border-radius: 50%; border: 1.5px dashed currentColor; }
.ax-agent-loop__status[data-status="running"] { color: var(--x-blue); }
.ax-agent-loop__status[data-status="running"] i { border-style: solid; border-right-color: transparent; animation: ax-spin .9s linear infinite; }
.ax-agent-loop__status[data-status="done"] { color: var(--x-green); }
.ax-agent-loop__status[data-status="failed"] { color: var(--x-red); }
.ax-agent-loop__summary { font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-agent-loop__foot { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-loop__tools { display: flex; overflow: hidden; padding: 1px; }
.ax-agent-loop__tools > span { display: grid; place-items: center; width: 20px; height: 20px; flex: none; border-radius: var(--x-rs); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); font-size: 11px; }
.ax-agent-loop__tools > span + span { margin-left: -5px; }
.ax-agent-loop__bar { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: color-mix(in srgb, var(--x-blue) 15%, transparent); }
.ax-agent-loop__bar i { display: block; height: 100%; background: var(--x-blue); box-shadow: 2px 0 6px var(--x-blue); transition: width .5s var(--x-ease); }
.ax-agent-loop__bar[data-sweep] i { width: 30%; animation: ax-agent-loop-sweep 1.5s ease-in-out infinite; }
.ax-agent-loop__count { position: absolute; transform: translate(-50%, -50%); transition: opacity .2s; }
.ax-agent-loop__count > button { display: flex; align-items: center; gap: 5px; height: 22px; padding: 0 8px; border-radius: 11px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); font-size: 12px; white-space: nowrap; color: var(--x-muted); animation: ax-in .3s var(--x-ease) .8s backwards; }
.ax-agent-loop__count > button[data-slim] { padding: 0 5px; }
.ax-agent-loop__count > button:is(:hover, [aria-expanded="true"]) { box-shadow: 0 0 0 1px var(--x-faint); }
.ax-agent-loop__count > button b { font-weight: 550; color: var(--x-ink); animation: ax-agent-loop-roll .3s var(--x-ease); }
.ax-agent-loop__count[data-never] > button b { color: var(--x-faint); }
.ax-agent-loop__info { font-size: 12px; line-height: 18px; }
.ax-agent-loop__info p { color: var(--x-muted); }
.ax-agent-loop__info dl { margin: 6px 0 0; }
.ax-agent-loop__info dl > div { display: flex; justify-content: space-between; gap: 14px; }
.ax-agent-loop__info dt { color: var(--x-muted); }
.ax-agent-loop__info dd { margin: 0; text-align: right; }
.ax-agent-loop__info ol { padding-left: 16px !important; list-style: decimal !important; }
.ax-agent-loop__artifacts { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; margin-top: 14px !important; padding-top: 14px !important; border-top: 1px solid var(--x-border); }
.ax-agent-loop__artifacts li { min-width: 0; transition: opacity .2s; }
.ax-agent-loop__artifacts li > button { display: grid; gap: 5px; width: 100%; text-align: left; border-radius: var(--x-r); }
.ax-agent-loop__shot { position: relative; display: grid; place-items: center; height: 72px; overflow: hidden; border-radius: var(--x-r); background: var(--x-subtle); color: var(--x-faint); box-shadow: inset 0 0 0 1px var(--x-border); }
.ax-agent-loop__shot[data-kind="log"] { place-items: end stretch; }
.ax-agent-loop :is(.ax-agent-loop__shot, .ax-agent-loop__big) img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
.ax-agent-loop__shot code { padding: 7px 8px; font: 9px/13px var(--x-mono, ui-monospace, monospace); color: var(--x-muted); overflow: hidden; }
.ax-agent-loop :is(.ax-agent-loop__shot, .ax-agent-loop__big) code span { display: block; white-space: pre; }
.ax-agent-loop__shot > span[data-status] { position: absolute; right: 5px; top: 5px; display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; color: var(--x-surface); background: var(--x-green); }
.ax-agent-loop__shot > span[data-status="fail"] { background: var(--x-red); }
.ax-agent-loop__caption { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: 12px; }
.ax-agent-loop__big { overflow: auto; max-height: 240px; margin-bottom: 6px; border-radius: var(--x-rs); background: var(--x-subtle); }
.ax-agent-loop__big code { display: block; padding: 8px 10px; font: 11.5px/17px var(--x-mono, ui-monospace, monospace); }
@keyframes ax-agent-loop-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-loop-spark { from { stroke-dashoffset: var(--l); } 18%, to { stroke-dashoffset: calc(var(--l) - 1.2); } }
@keyframes ax-agent-loop-sweep { from { transform: translateX(-100%); } to { transform: translateX(340%); } }
@keyframes ax-agent-loop-roll { from { opacity: 0; transform: translateY(8px); } }
`;
