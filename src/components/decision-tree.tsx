"use client";
import { Fragment, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { AxButton, Icon, Live, Styles, cx, useLatest } from "../lib/core";
import { AgentStyles, PixelMark, Tag, curve, useBoxes, type Box } from "../lib/agent";
import { Tooltip } from "./tooltip";

/** A line of text, or parts of one – a flagged part is marked and explains itself */
export type DecisionText = string | (string | { text: string; note: string; source?: string })[];
export type DecisionOption = {
  label: string;
  /** Logo of the tool it runs with */
  icon?: ReactNode;
  /** What the branch leads to, one line each */
  effects?: DecisionText[];
  /** Logos of the systems it touches */
  apps?: ReactNode[];
  /** The agent's own preference */
  pick?: boolean;
  /** A follow-up question, one level deep */
  next?: { question: string; options: DecisionOption[] };
};
export type Decision = {
  id: string;
  question: string;
  context?: string;
  agent: string;
  model?: string;
  icon?: ReactNode;
  risk?: "high" | "medium" | "low";
  /** Two to four */
  options: DecisionOption[];
};
export type DecisionChoice = { index: number; option: DecisionOption; then?: { index: number; option: DecisionOption } } | { other: string };
export type DecisionTreeHandle = {
  /** Lights a branch's path; null lets go */
  hover: (index: number | null) => void;
  choose: (index: number) => void;
  /** Opens "Other…" with a text */
  setOther: (text: string) => void;
  send: () => void;
  next: () => void;
  previous: () => void;
  /** Shows the note of the next flagged consequence */
  peek: () => void;
};
export type DecisionTreeProps = {
  /** Everything waiting for a call; decided ones leave, new ids join at the end */
  decisions: Decision[];
  /** A path was picked or an instruction written – return the agent's short answer to an instruction */
  onChoose?: (decision: Decision, choice: DecisionChoice) => string | void | Promise<string | void>;
  /** Shows the "Other…" branch */
  allowOther?: boolean;
  /** Heading of the bar */
  title?: string;
  className?: string;
  ref?: Ref<DecisionTreeHandle>;
};

type Picked = { index?: number; then?: number; other?: string; state: "open" | "sending" | "done" | "failed"; answer?: string };
const OPEN: Picked = { state: "open" };

export function DecisionTree({ decisions, onChoose, allowOther = true, title = "Decisions", className, ref }: DecisionTreeProps) {
  const [gone, setGone] = useState<string[]>([]);
  const [at, setAt] = useState<string>();
  const [picks, setPicks] = useState<Record<string, Picked>>({});
  const [lit, setLit] = useState<number | null>(null);
  const [other, setOther] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const tree = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const inside = useRef(false);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const open = decisions.filter((d) => !gone.includes(d.id));
  const index = Math.max(0, open.findIndex((d) => d.id === at));
  const now = open[index];
  const pick = (now && picks[now.id]) ?? OPEN;
  const chosen = pick.index !== undefined ? now?.options[pick.index] : undefined;
  const busy = pick.state === "sending" || pick.state === "done";
  const follow = chosen?.next && pick.then === undefined ? chosen.next : undefined;
  const latest = useLatest({ open, index, now, pick, follow, other });
  const boxes = useBoxes(tree, [now?.id, now?.options.length, other === null, pick.state, pick.index]);

  useLayoutEffect(() => {
    setLit(null); setOther(null);
    if (inside.current && !root.current?.contains(document.activeElement)) root.current?.querySelector<HTMLElement>("[data-branch]")?.focus();
  }, [now?.id]);
  useEffect(() => { if (other !== null) field.current?.focus(); }, [other === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (id: string, next: Picked) => setPicks((old) => ({ ...old, [id]: next }));
  const finish = async (decision: Decision, picked: Picked, choice: DecisionChoice) => {
    patch(decision.id, { ...picked, state: "sending" });
    let answer: string | void;
    try { answer = await onChoose?.(decision, choice); } catch {
      patch(decision.id, { ...OPEN, state: "failed" });
      return setSaid("That didn't go through. Try again.");
    }
    patch(decision.id, { ...picked, state: "done", answer: answer || undefined });
    setSaid("other" in choice ? answer || "Instruction sent" : `${choice.then?.option.label ?? choice.option.label}: approved, running`);
    timers.current.push(setTimeout(() => {
      const { open, index, now } = latest.current;
      if (now?.id === decision.id) setAt(open[index + 1]?.id ?? open[0]?.id);
      setGone((old) => [...old, decision.id]);
    }, answer ? 3200 : 1700));
  };
  const choose = (i: number) => {
    const { now, pick, follow } = latest.current;
    if (!now || pick.state === "sending" || pick.state === "done") return;
    if (follow) {
      const option = follow.options[i];
      if (option) void finish(now, { ...pick, then: i }, { index: pick.index!, option: now.options[pick.index!], then: { index: i, option } });
      return;
    }
    const option = now.options[i];
    if (!option) return allowOther && i === now.options.length ? setOther((old) => old ?? "") : undefined;
    setOther(null);
    if (option.next?.options.length) { patch(now.id, { index: i, state: "open" }); setSaid(`${option.label}. ${option.next.question}`); }
    else void finish(now, { index: i, state: "open" }, { index: i, option });
  };
  const send = () => { const { now, other, pick } = latest.current, text = other?.trim(); if (now && text && pick.state !== "sending") void finish(now, { other: text, state: "open" }, { other: text }); };
  const page = (by: number) => { const { open, index } = latest.current; if (open.length > 1) setAt(open[(index + by + open.length) % open.length].id); };
  const peek = () => {
    const flags = [...(root.current?.querySelectorAll<HTMLElement>("[data-flag]") ?? [])];
    flags[(flags.indexOf(document.activeElement as HTMLElement) + 1) % flags.length]?.focus();
  };
  useImperativeHandle(ref, () => ({ hover: setLit, choose, setOther, send, next: () => page(1), previous: () => page(-1), peek }));

  const keys = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.nativeEvent.isComposing) return;
    const typing = event.target === field.current, k = event.key;
    if (k === "Escape") {
      if (other !== null && !busy) { event.stopPropagation(); setOther(null); requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-other]")?.focus()); }
      else if ((event.target as HTMLElement).dataset.flag !== undefined) (event.target as HTMLElement).blur();
      else if (pick.index !== undefined && !busy && now) patch(now.id, OPEN);
      return;
    }
    if (typing) { if (k === "Enter" && !event.shiftKey) { event.preventDefault(); send(); } return; }
    const done = /^[1-5]$/.test(k) ? choose(+k - 1) : k === "ArrowRight" || k === "j" ? page(1) : k === "ArrowLeft" || k === "k" ? page(-1) : k === "f" || k === "F" ? peek() : null;
    if (done !== null) event.preventDefault();
  };

  const text = (value: DecisionText) => (typeof value === "string" ? value : value.map((part, i) => (typeof part === "string" ? <Fragment key={i}>{part}</Fragment> : (
    <Tooltip key={i} content={<>{part.note}{part.source && <span className="ax-decision-tree__source">{part.source}</span>}</>} className="ax-decision-tree__tip"><span data-flag tabIndex={0} className="ax-decision-tree__flag">{part.text}</span></Tooltip>
  ))));
  const effects = (o: DecisionOption) => (
    <>{o.effects?.map((e, i) => <li key={i}>{text(e)}</li>)}{!!o.apps?.length && <li className="ax-decision-tree__apps" aria-hidden="true">{o.apps.map((a, i) => <span key={i}>{a}</span>)}</li>}</>
  );
  const outcome = (label = "Approved · running") => <p className="ax-decision-tree__outcome ax-in" data-state={pick.state}>{pick.state === "sending" ? <span className="ax-shimmer">Sending…</span> : <><Icon name="check" size={14} strokeWidth={2.4} />{label}</>}</p>;

  // Side by side the lines curve across; stacked they hang off a rail under the question
  const path = (a?: Box, b?: Box) => {
    if (!a || !b) return null;
    if (b.x > a.x + a.w) return curve(a.x + a.w, a.y + a.h / 2, b.x, b.y + Math.min(b.h, 34) / 2, "x");
    const x = a.x + 10, y = b.y + Math.min(b.h, 34) / 2, r = Math.min(8, b.x - x);
    return r > 0 ? `M${x} ${a.y + a.h + 4}V${y - r}Q${x} ${y} ${x + r} ${y}H${b.x}` : null;
  };
  const branches = now ? now.options.length + (allowOther ? 1 : 0) : 0;
  const active = pick.index ?? (pick.other !== undefined ? now?.options.length : undefined) ?? lit;
  const faded = (i: number) => (pick.index !== undefined || pick.other !== undefined ? i !== active : undefined);
  const lines = Array.from({ length: branches }, (_, i) => [path(boxes.q, boxes[`o${i}`]), boxes[`e${i}`] && boxes[`o${i}`] && boxes[`e${i}`].x > boxes[`o${i}`].x + boxes[`o${i}`].w ? path(boxes[`o${i}`], boxes[`e${i}`]) : null]);

  return (
    <div ref={root} className={cx("ax ax-decision-tree", className)} role="group" aria-label={title} onKeyDown={keys} onFocus={() => (inside.current = true)} onBlur={(e) => (inside.current = !!root.current?.contains(e.relatedTarget))}>
      <Styles id="decision-tree" css={css} /><AgentStyles />
      <Live>{said}</Live>
      <div className="ax-decision-tree__bar">
        <h3>{title}</h3>{open.length > 0 && <span className="ax-num ax-muted">{index + 1} of {open.length}</span>}
        {open.length > 1 && <span className="ax-decision-tree__pager"><AxButton square aria-label="Previous decision" aria-keyshortcuts="ArrowLeft K" onClick={() => page(-1)}><Icon name="left" size={14} /></AxButton><AxButton square aria-label="Next decision" aria-keyshortcuts="ArrowRight J" onClick={() => page(1)}><Icon name="right" size={14} /></AxButton></span>}
      </div>
      {!now ? <p className="ax-decision-tree__empty ax-in">Nothing to decide. Your agents are on it.</p> : (
        <div key={now.id} ref={tree} className="ax-decision-tree__tree" data-leaving={pick.state === "done" || undefined}>
          <svg className="ax-decision-tree__lines" aria-hidden="true">{lines.map((pair, i) => pair.map((d, k) => d && <path key={`${i}${k}`} d={d} pathLength={1} data-lit={active === i || undefined} data-faded={faded(i) || (active !== null && active !== undefined && active !== i) || undefined} style={{ "--d": `${200 + i * 70 + k * 220}ms` } as CSSProperties} />))}</svg>
          <div className="ax-decision-tree__question" data-node="q">
            <p className="ax-decision-tree__by">{now.icon ?? <PixelMark id={now.agent} size={14} />}<span className="ax-cut">{now.agent}{now.model && ` · ${now.model}`}</span>{(now.risk === "high" || now.risk === "medium") && <Tag tone={now.risk === "high" ? "red" : "amber"}>{now.risk === "high" ? "High risk" : "Medium risk"}</Tag>}</p>
            <p className="ax-decision-tree__ask">{now.question}</p>
            {now.context && <p className="ax-decision-tree__context">{now.context}</p>}
            {pick.state === "failed" && <p className="ax-decision-tree__failed">That didn't go through. Try again.</p>}
          </div>
          <ol className="ax-decision-tree__branches">
            {now.options.map((o, i) => (
              <li key={i} className="ax-decision-tree__branch" data-faded={faded(i)} data-dim={(lit !== null && lit !== i && pick.index === undefined) || undefined} inert={faded(i)} style={{ "--d": `${260 + i * 70}ms` } as CSSProperties} onPointerEnter={() => setLit(i)} onPointerLeave={() => setLit(null)}>
                <button type="button" data-branch data-node={`o${i}`} className="ax-decision-tree__option" data-picked={pick.index === i || undefined} aria-pressed={pick.index === i} aria-disabled={busy || undefined} aria-keyshortcuts={follow ? undefined : `${i + 1}`} aria-label={o.pick ? `${o.label}, the agent's pick` : o.label} onFocus={() => setLit(i)} onBlur={() => setLit(null)} onClick={() => (pick.index === i && !busy ? patch(now.id, OPEN) : choose(i))}>
                  {o.icon ? <span className="ax-decision-tree__logo">{o.icon}</span> : <kbd className="ax-kbd">{i + 1}</kbd>}<span>{o.label}</span>{o.pick && <span className="ax-decision-tree__pick">Agent's pick</span>}
                </button>
                <div className="ax-decision-tree__leaf" data-node={`e${i}`}>
                  <ul>{effects(o)}</ul>
                  {pick.index === i && busy && !o.next && outcome()}
                  {o.next && (
                    <div className="ax-decision-tree__next" data-awake={(pick.index === i) || undefined} role="group" aria-label={o.next.question}>
                      <p>{o.next.question}</p>
                      {o.next.options.map((n, k) => (
                        <div key={k} data-faded={(pick.index === i && pick.then !== undefined && pick.then !== k) || undefined}>
                          <button type="button" className="ax-decision-tree__option" disabled={pick.index !== i} data-picked={(pick.index === i && pick.then === k) || undefined} aria-keyshortcuts={`${k + 1}`} aria-label={n.pick ? `${n.label}, the agent's pick` : n.label} onClick={() => choose(k)}><kbd className="ax-kbd">{k + 1}</kbd><span>{n.label}</span>{n.pick && <span className="ax-decision-tree__pick">Agent's pick</span>}</button>
                          <ul>{effects(n)}</ul>
                          {pick.index === i && pick.then === k && busy && outcome()}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
            {allowOther && (
              <li className="ax-decision-tree__branch" data-faded={faded(now.options.length)} inert={faded(now.options.length)} data-dim={(lit !== null && lit !== now.options.length && pick.index === undefined && other === null) || undefined} style={{ "--d": `${260 + now.options.length * 70}ms` } as CSSProperties}>
                {other === null && pick.other === undefined ? (
                  <button type="button" data-other data-node={`o${now.options.length}`} className="ax-decision-tree__option" aria-expanded={false} aria-keyshortcuts={follow ? undefined : `${now.options.length + 1}`} onClick={() => setOther("")}><kbd className="ax-kbd">{now.options.length + 1}</kbd><span>Other…</span></button>
                ) : (
                  <div className="ax-decision-tree__field" data-node={`o${now.options.length}`}>
                    <div data-text={`${other ?? pick.other} `}><textarea ref={field} rows={1} value={other ?? pick.other} readOnly={busy} placeholder="Tell the agent what to do" aria-label="Your own instruction" onChange={(e) => setOther(e.target.value)} /></div>
                    {!busy && <AxButton square tone="primary" aria-label="Send" disabled={!other?.trim()} onClick={send}><Icon name="up" size={14} /></AxButton>}
                  </div>
                )}
                {pick.other !== undefined && busy && <div className="ax-decision-tree__leaf" data-node={`e${now.options.length}`}>{outcome(pick.answer ?? "Instruction sent")}</div>}
              </li>
            )}
          </ol>
        </div>
      )}
    </div>
  );
}

const css = /* css */ `
.ax-decision-tree { width: 100%; container-type: inline-size; }
.ax-decision-tree__bar { display: flex; align-items: center; gap: 8px; min-height: 28px; margin-bottom: 10px; }
.ax-decision-tree__bar h3 { font-size: 13px; font-weight: 600; } .ax-decision-tree__bar .ax-num { font-size: 12px; }
.ax-decision-tree__pager { margin-left: auto; display: flex; }
.ax-decision-tree__empty { padding: 28px; text-align: center; color: var(--x-muted); }
.ax-decision-tree__tree { position: relative; transition: opacity .4s 1.2s; }
.ax-decision-tree__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
.ax-decision-tree__lines path { fill: none; stroke: var(--x-border2); stroke-width: 1.25; stroke-dasharray: 1; animation: ax-decision-tree-draw .45s var(--d) var(--x-ease) backwards; transition: stroke .2s, opacity .3s; }
@keyframes ax-decision-tree-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.ax-decision-tree__lines path[data-faded] { opacity: .35; } .ax-decision-tree__lines path[data-lit] { stroke: var(--x-blue); }
.ax-decision-tree__question { padding: 2px 0; animation: ax-decision-tree-in .4s var(--x-ease); }
.ax-decision-tree__by { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--x-muted); }
.ax-decision-tree__by > svg, .ax-decision-tree__by > img { width: 14px; height: 14px; flex: none; }
.ax-decision-tree__ask { font-size: 14px; line-height: 20px; font-weight: 500; margin-top: 4px; text-wrap: pretty; }
.ax-decision-tree__context { font-size: 12px; line-height: 18px; color: var(--x-muted); margin-top: 4px; }
.ax-decision-tree__failed { font-size: 12px; color: var(--x-red); margin-top: 4px; }
.ax-decision-tree__branches { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; margin: 14px 0 0 26px; }
.ax-decision-tree__branch { min-width: 0; animation: ax-decision-tree-in .4s var(--d) var(--x-ease) backwards; transition: opacity .25s; }
@keyframes ax-decision-tree-in { from { opacity: 0; filter: blur(3px); } }
.ax-decision-tree__branch[data-dim] { opacity: .5; } .ax-decision-tree__branch[data-faded="true"] { opacity: .15; }
.ax-decision-tree__option { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 34px; padding: 6px 10px 6px 8px; border-radius: 8px; background: var(--x-surface); box-shadow: var(--x-shadow); font-weight: 500; line-height: 18px; transition: box-shadow .2s, background-color .2s; }
.ax-decision-tree__option:not(:disabled):hover { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-decision-tree__option > span:not([class]) { flex: 1; min-width: 0; }
.ax-decision-tree__option[data-picked] { box-shadow: 0 0 0 1.5px var(--x-blue); }
.ax-decision-tree__option:disabled { cursor: default; color: var(--x-muted); }
.ax-decision-tree__logo { display: grid; width: 18px; height: 18px; flex: none; } .ax-decision-tree__logo > * { width: 100%; height: 100%; }
.ax-decision-tree__pick { font-size: 12px; font-weight: 400; color: var(--x-blue); flex: none; }
.ax-decision-tree__leaf { min-width: 0; padding: 7px 0 0 10px; font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-decision-tree__flag { color: var(--x-ink); text-decoration: underline dotted var(--x-amber) 1.5px; text-underline-offset: 3px; cursor: help; border-radius: 3px; }
.ax-decision-tree__source { display: block; opacity: .65; }
.ax-decision-tree__apps { display: flex; gap: 4px; margin-top: 4px; } .ax-decision-tree__apps span { width: 16px; height: 16px; } .ax-decision-tree__apps span > * { width: 100%; height: 100%; }
.ax-decision-tree__outcome { display: flex; align-items: center; gap: 6px; color: var(--x-green); font-weight: 500; }
.ax-decision-tree__next { display: grid; gap: 8px; margin-top: 8px; padding-left: 12px; border-left: 1px solid var(--x-border2); opacity: .6; transition: opacity .3s, border-color .3s; }
.ax-decision-tree__next[data-awake] { opacity: 1; border-color: var(--x-blue); } .ax-decision-tree__next[data-awake] > p { color: var(--x-ink); font-weight: 500; }
.ax-decision-tree__next > div { transition: opacity .3s; } .ax-decision-tree__next [data-faded] { opacity: .2; }
.ax-decision-tree__next .ax-decision-tree__option { min-height: 28px; padding: 4px 8px 4px 5px; font-size: 12px; } .ax-decision-tree__next ul { padding: 3px 0 0 8px; }
.ax-decision-tree__field { display: flex; align-items: flex-end; gap: 6px; padding: 5px 5px 5px 10px; border-radius: 8px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); transition: box-shadow .2s; }
.ax-decision-tree__field:focus-within { box-shadow: 0 0 0 1px var(--x-faint); }
.ax-decision-tree__field > div { display: grid; flex: 1; min-width: 0; min-height: 40px; max-height: 60px; overflow: auto; line-height: 20px; scrollbar-width: none; }
.ax-decision-tree__field > div::after { content: attr(data-text); visibility: hidden; white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-decision-tree__field > div > *, .ax-decision-tree__field > div::after { grid-area: 1 / 1; } .ax-decision-tree__field textarea { resize: none; overflow: hidden; }
@container (min-width: 640px) {
  .ax-decision-tree__tree { display: grid; grid-template-columns: minmax(0, .85fr) minmax(0, 2fr); gap: 40px; align-items: center; }
  .ax-decision-tree__branches { margin: 0; gap: 12px; }
  .ax-decision-tree__branch { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 34px; align-items: start; }
  .ax-decision-tree__leaf { padding: 8px 0 0 8px; }
}
@media (pointer: coarse) { .ax-decision-tree__option { min-height: 44px; } }
`;
