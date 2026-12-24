"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Fold, Icon, Live, Styles, cx, type IconName } from "../lib/core";
import { AgentStyles, Dot, PixelMark, Tag } from "../lib/agent";

export type ApprovalGate = {
  id: string;
  agent: string;
  avatar?: ReactNode;
  kind: "tool" | "file" | "agent" | "message";
  /** What exactly happens */
  action: string;
  /** Why it needs a person, in one line */
  reason: string;
  status: "open" | "approved" | "edited" | "rejected";
  at?: string;
  /** The arguments, prompt or message */
  input?: string;
  diff?: { file: string; lines: { type: "add" | "del" | "same"; text: string }[] }[];
  files?: string[];
  /** The steps before it */
  context?: string[];
  /** The steps that wait for it */
  holds?: string[];
  /** What the person changed or said */
  note?: string;
};
export type ApprovalGatesProps = {
  /** Every gate of the run in the order they came up: open ones form the stack, the rest the Decided list */
  gates: ApprovalGate[];
  /** What the run is about */
  task?: string;
  /** The run is still going */
  live?: boolean;
  /** With "edited", value is the changed input, or what should change in a file */
  onDecide?: (id: string, decision: "approved" | "edited" | "rejected", value?: string) => void;
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const KIND: Record<ApprovalGate["kind"], [IconName, string]> = { tool: ["bolt", "Tool call"], file: ["file", "File change"], agent: ["user", "New agent"], message: ["pencil", "Message"] };
const WORD = { open: "Blocking", approved: "Approved", edited: "Approved with changes", rejected: "Stopped the run" };
const TONE = { open: "amber", approved: "green", edited: "blue", rejected: "red" };

export function ApprovalGates({ gates: given, task, live = false, onDecide, title = "Approvals", className }: ApprovalGatesProps) {
  const uid = useId();
  const gates = given.filter((g, i) => given.findIndex((o) => o.id === g.id) === i);
  const open = gates.filter((g) => g.status === "open"), decided = gates.filter((g) => g.status !== "open");
  const [top, setTop] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [shown, setShown] = useState<string[]>([]);
  const [gone, setGone] = useState<{ gate: ApprovalGate; how: string; run: number }[]>([]);
  const [news, setNews] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const run = useRef(0);
  const refocus = useRef<"approve" | "edit" | null>(null);
  const at = Math.max(0, open.findIndex((g) => g.id === top)), current = open[at];

  // The next card's Approve takes the focus once it is on top
  useEffect(() => {
    if (!refocus.current) return;
    root.current?.querySelector<HTMLElement>(`[data-top] [data-act="${refocus.current}"], [data-idle]`)?.focus({ preventScroll: true });
    refocus.current = null;
  });
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => { const all = timers.current; return () => all.forEach(clearTimeout); }, []);

  const decide = (gate: ApprovalGate, decision: "approved" | "edited" | "rejected", value?: string) => {
    if (!onDecide) return;
    const ghost = { gate, how: decision, run: ++run.current }, left = open.length - 1;
    setGone((old) => [...old, ghost]);
    const timer = setTimeout(() => { timers.current.delete(timer); setGone((old) => old.filter((g) => g !== ghost)); }, decision === "rejected" ? 640 : 380);
    timers.current.add(timer);
    setTop(open[at + 1]?.id ?? open[0]?.id ?? null);
    setEditing(null);
    setNews(`${WORD[decision]}: ${gate.action}. ${left ? `${left} request${left === 1 ? "" : "s"} left` : "Nothing left to decide"}`);
    refocus.current = "approve";
    onDecide(gate.id, decision, value);
  };
  const move = (dir: number) => { if (open.length < 2) return; setTop(open[(at + dir + open.length) % open.length].id); setEditing(null); refocus.current = "approve"; };
  const keys = (e: KeyboardEvent) => {
    if (editing) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setEditing(null); refocus.current = "edit"; }
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && draft.trim()) { e.preventDefault(); decide(current, "edited", draft); }
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); move(e.key === "ArrowLeft" ? -1 : 1); }
  };

  const head = (g: ApprovalGate) => {
    const [icon, kind] = KIND[g.kind] ?? KIND.tool;
    return (
      <>
        <div className="ax-approval-gates__who">{g.avatar ? <span className="ax-approval-gates__avatar" aria-hidden="true">{g.avatar}</span> : <PixelMark id={g.agent} size={16} />}<b className="ax-cut">{g.agent}</b><span className="ax-muted ax-cut"><Icon name={icon} size={12} />{kind}{g.at && ` · ${g.at}`}</span><Tag tone="amber">Blocking</Tag></div>
        <h3>{g.action}</h3><p className="ax-muted">{g.reason}</p>
      </>
    );
  };
  const data = (g: ApprovalGate) => (
    <>
      {g.diff?.map((d, i) => (
        <div key={i} className="ax-approval-gates__diff"><span className="ax-cut" title={d.file}>{d.file}</span>
          {d.lines.map((l, j) => <code key={j} data-type={l.type}><i aria-hidden="true">{l.type === "add" ? "+" : l.type === "del" ? "−" : " "}</i>{l.type !== "same" && <span className="ax-sr">{l.type === "add" ? "Added: " : "Removed: "}</span>}{l.text}</code>)}
        </div>
      ))}
      {g.input && <pre>{g.input}</pre>}
      {!!g.files?.length && <p className="ax-approval-gates__files">{g.files.map((f) => <span key={f} className="ax-cut" title={f}><Icon name="file" size={12} />{f}</span>)}</p>}
      {!!g.context?.length && <ol className="ax-approval-gates__context" aria-label="Before this">{g.context.map((c, i) => <li key={i} className="ax-muted"><Icon name="check" size={11} />{c}</li>)}</ol>}
    </>
  );
  const card = (g: ApprovalGate, depth: number, ghost?: string) => {
    const now = depth === 0 && !ghost, edit = now && editing === g.id;
    return (
      <div key={ghost ?? g.id} className="ax-card ax-approval-gates__card" data-top={now || undefined} data-gone={ghost?.split(":")[0]} inert={!now} style={{ "--d": Math.min(depth, 3), zIndex: ghost ? 40 : 30 - Math.min(depth, 20), opacity: depth > 2 ? 0 : undefined } as CSSProperties}>
        {head(g)}
        {edit ? (
          <label className="ax-approval-gates__edit"><span className="ax-muted">{g.input !== undefined ? "Change it, then approve" : "What should change?"}</span><textarea autoFocus rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)} /></label>
        ) : <div className="ax-approval-gates__data" tabIndex={now ? 0 : undefined} role="group" aria-label="What it wants to do">{data(g)}</div>}
        <div className="ax-approval-gates__acts">
          {open.length > 1 && now && !edit && <span className="ax-num ax-muted"><AxButton square aria-label="Previous request" onClick={() => move(-1)}><Icon name="left" size={14} /></AxButton>{at + 1} of {open.length}<AxButton square aria-label="Next request" onClick={() => move(1)}><Icon name="right" size={14} /></AxButton></span>}
          {edit ? <><AxButton onClick={() => { setEditing(null); refocus.current = "edit"; }}>Back</AxButton><AxButton tone="primary" aria-disabled={!draft.trim()} onClick={() => draft.trim() && decide(g, "edited", draft)}>Approve with changes</AxButton></>
            : onDecide && <><AxButton data-act="edit" onClick={() => { setDraft(g.input ?? ""); setEditing(g.id); }}>Edit</AxButton><AxButton tone="secondary" data-act="reject" onClick={() => decide(g, "rejected")}>Reject</AxButton><AxButton tone="primary" data-act="approve" onClick={() => decide(g, "approved")}>Approve</AxButton></>}
        </div>
      </div>
    );
  };
  // From the one on top on, the others behind it in order
  const stack = open.map((g, i) => ({ g, depth: (i - at + open.length) % open.length }));
  const stopped = gates.some((g) => g.status === "rejected");
  const count = (s: ApprovalGate["status"]) => gates.filter((g) => g.status === s).length;

  return (
    <section ref={root} className={cx("ax ax-approval-gates", className)} aria-label={title}>
      <Styles id="approval-gates" css={css} /><AgentStyles />
      <div className="ax-card ax-approval-gates__top">
        <div><b>{title}</b>{task && <span className="ax-cut ax-muted" title={task}>{task}</span>}
          <span className="ax-approval-gates__state">{open.length ? <><Dot tone="amber" />Blocking</> : live && !stopped ? <><Dot tone="blue" pulse />Running</> : stopped ? <><Dot tone="red" />Stopped</> : <><Dot tone="green" />All decided</>}</span></div>
        <dl className="ax-num">{([["Open", open.length], ["Approved", count("approved")], ["Edited", count("edited")], ["Rejected", count("rejected")]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd key={v}>{v}</dd></div>)}</dl>
      </div>
      <div className="ax-approval-gates__stack" role="group" aria-label={current ? `${open.length} request${open.length === 1 ? " waits" : "s wait"} for you. On top: ${current.action}` : "No open requests"} onKeyDown={current && keys} style={{ "--n": Math.min(2, Math.max(0, open.length - 1)) } as CSSProperties}>
        {!current && <p className="ax-approval-gates__none ax-muted" data-idle="" tabIndex={-1}>{live && !stopped ? <span className="ax-shimmer">Running, nothing needs you</span> : stopped ? "The run stopped here" : "Nothing to decide"}</p>}
        {stack.map(({ g, depth }) => card(g, depth))}
        {gone.map((o) => card(o.gate, 0, `${o.how}:${o.run}`))}
      </div>
      {!!current?.holds?.length && <div className="ax-approval-gates__holds"><span className="ax-muted">Holds</span><ul>{current.holds.map((h, i) => <li key={i}><Tag>{h}</Tag></li>)}</ul></div>}
      {decided.length > 0 && (
        <div className="ax-approval-gates__decided"><h3 className="ax-muted">Decided</h3>
          <ul>{decided.map((g, i) => {
            const on = shown.includes(g.id);
            return (
              <li key={g.id} data-status={g.status}>
                <button type="button" aria-expanded={on} aria-controls={`${uid}-${i}`} onClick={() => setShown(on ? shown.filter((x) => x !== g.id) : [...shown, g.id])}>
                  <Icon name={g.status === "rejected" ? "close" : g.status === "edited" ? "pencil" : "check"} size={13} strokeWidth={2.200} style={{ color: `var(--x-${TONE[g.status]})` }} />
                  <span className="ax-cut" title={g.action}>{g.action}</span><span className="ax-approval-gates__agent ax-cut ax-muted">{g.agent}</span><span className="ax-muted">{WORD[g.status]}</span><Icon name="chevron" size={13} />
                </button>
                <Fold open={on} id={`${uid}-${i}`}><div className="ax-approval-gates__more"><p className="ax-muted">{g.reason}{g.at && ` · ${g.at}`}</p>{g.note && <p>“{g.note}”</p>}{data(g)}</div></Fold>
              </li>
            );
          })}</ul>
        </div>
      )}
      <Live>{news}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-approval-gates { width: 100%; max-width: 560px; container-type: inline-size; --peek: 9px; --shrink: .035; }
.ax-approval-gates h3 { font-size: 13px; font-weight: 600; line-height: 20px; }
.ax-approval-gates__top { padding: 12px 14px; }
.ax-approval-gates__top > div { display: flex; align-items: center; gap: 8px; }
.ax-approval-gates__top b, .ax-approval-gates__who b { font-weight: 600; flex: none; max-width: 50%; }
.ax-approval-gates__state { display: inline-flex; align-items: center; gap: 7px; flex: none; margin-inline-start: auto; font-size: 12px; font-weight: 500; }
.ax-approval-gates__top dl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 12px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--x-border); }
.ax-approval-gates__top dt { font-size: 12px; color: var(--x-muted); }
.ax-approval-gates__top dd { font-size: 16px; font-weight: 600; animation: ax-in .3s var(--x-ease); }
.ax-approval-gates__stack { display: grid; margin-top: 10px; padding-bottom: calc(var(--n) * var(--peek)); }
.ax-approval-gates__card { grid-area: 1 / 1; min-width: 0; display: flex; flex-direction: column; padding: 12px 14px; transform-origin: 50% 100%; transform: translateY(calc(var(--d) * var(--peek))) scale(calc(1 - var(--d) * var(--shrink))); transition: transform .4s var(--x-ease), opacity .3s; animation: ax-approval-gates-new .4s var(--x-ease); }
.ax-approval-gates__card:not([data-top], [data-gone]) > * { opacity: 0; }
.ax-approval-gates__card > * { transition: opacity .25s; }
.ax-approval-gates__card[data-gone] { animation: ax-approval-gates-drop .36s ease-in both; pointer-events: none; }
.ax-approval-gates__card[data-gone="rejected"] { animation: ax-approval-gates-shake .26s linear, ax-approval-gates-drop .36s .26s ease-in forwards; }
.ax-approval-gates__who { display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 8px; }
.ax-approval-gates__who > .ax-muted { flex: 1; }
.ax-approval-gates__who svg:not(.ax-pix) { vertical-align: -2px; margin-inline-end: 4px; }
.ax-approval-gates__avatar { width: 16px; height: 16px; border-radius: 4px; overflow: hidden; flex: none; }
.ax-approval-gates__data { display: grid; align-content: start; gap: 8px; margin: 10px 0 2px; max-height: 190px; overflow: auto; border-radius: 8px; }
.ax-approval-gates__data:empty { display: none; }
.ax-approval-gates__diff { border-radius: 8px; box-shadow: inset 0 0 0 1px var(--x-border); overflow: auto; padding-bottom: 4px; }
.ax-approval-gates__diff > span { display: block; padding: 5px 10px; font-size: 12px; color: var(--x-muted); }
.ax-approval-gates code { display: block; width: max-content; min-width: 100%; padding: 0 10px; font: 12px/19px var(--x-mono); white-space: pre; }
.ax-approval-gates code i { display: inline-block; width: 14px; font-style: normal; color: var(--x-muted); }
.ax-approval-gates code[data-type="add"] { background: color-mix(in srgb, var(--x-green) 13%, transparent); }
.ax-approval-gates code[data-type="del"] { background: color-mix(in srgb, var(--x-red) 11%, transparent); }
.ax-approval-gates pre { margin: 0; padding: 8px 10px; border-radius: 8px; background: var(--x-subtle); font: 12px/18px var(--x-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-approval-gates__files { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; }
.ax-approval-gates__files svg, .ax-approval-gates__context svg { vertical-align: -2px; margin-inline-end: 5px; color: var(--x-muted); }
.ax-approval-gates__context { font-size: 12px; }
.ax-approval-gates__edit { display: grid; gap: 6px; margin: 10px 0 2px; font-size: 12px; }
.ax-approval-gates__edit textarea { width: 100%; padding: 8px 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--x-border2); font: 12px/18px var(--x-mono); resize: vertical; }
.ax-approval-gates__edit textarea:focus { box-shadow: inset 0 0 0 1.5px var(--x-focus); }
.ax-approval-gates__acts { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 6px; margin-top: auto; padding-top: 10px; }
.ax-approval-gates__acts > span { display: flex; align-items: center; margin-inline: -8px auto; font-size: 12px; }
.ax-approval-gates__none { display: grid; place-items: center; min-height: 72px; border: 1px dashed var(--x-border2); border-radius: var(--x-rl); font-size: 12px; outline: 0; }
.ax-approval-gates__holds { display: flex; gap: 10px; align-items: baseline; margin-top: 12px; padding-inline: 14px; font-size: 12px; }
.ax-approval-gates__holds ul { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; }
.ax-approval-gates__holds .ax-tag { white-space: normal; height: auto; }
.ax-approval-gates__decided { margin-top: 14px; }
.ax-approval-gates__decided h3 { padding: 0 14px 4px; font-size: 12px; font-weight: 500; }
.ax-approval-gates__decided li { border-top: 1px solid var(--x-border); animation: ax-in .4s var(--x-ease); }
.ax-approval-gates__decided button { display: flex; align-items: center; gap: 8px; width: 100%; height: 34px; padding: 0 14px; border-radius: 6px; font-size: 12px; }
.ax-approval-gates__decided button:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); }
.ax-approval-gates__decided button > span:first-of-type { flex: 1; font-size: 13px; }
.ax-approval-gates__decided button > svg, .ax-approval-gates__decided button > span:last-of-type { flex: none; }
.ax-approval-gates__decided button > svg:last-child { color: var(--x-faint); transition: transform .25s var(--x-ease); }
.ax-approval-gates__decided button[aria-expanded="true"] > svg:last-child { transform: rotate(180deg); }
.ax-approval-gates__more { display: grid; gap: 8px; padding: 2px 14px 12px 35px; font-size: 12px; }
@keyframes ax-approval-gates-new { from { opacity: 0; transform: translateY(calc(var(--d) * var(--peek) + 14px)) scale(.9); } }
@keyframes ax-approval-gates-drop { to { opacity: 0; transform: translateY(70px) scale(.94); } }
@keyframes ax-approval-gates-shake { 20%, 60% { transform: translateX(-6px); } 40%, 80% { transform: translateX(6px); } }
@container (max-width: 400px) { .ax-approval-gates__top dl { grid-template-columns: 1fr 1fr; } .ax-approval-gates__agent { display: none; } .ax-approval-gates__acts > span { width: 100%; justify-content: center; margin: 0; } .ax-approval-gates__acts > button { flex: 1; } }
`;
