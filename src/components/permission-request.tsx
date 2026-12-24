"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Fold, Icon, Mark, Styles, cx, useControllable } from "../lib/core";
import { Tag, clamp } from "../lib/agent";
import { SegmentedControl } from "./segmented-control";

export type PermissionScope = "once" | "timed" | "always";
export type PermissionDecision = { allow: boolean; scope: PermissionScope; at: number; until?: number };
export type PermissionPreview = {
  id: string;
  label: string;
  /** On the right, e.g. "+12 −4" */
  meta?: string;
  icon?: ReactNode;
};
export type PermissionRequestProps = {
  /** Who asks */
  agent: { name: string; model?: string; avatar?: ReactNode };
  /** Read after "wants to", e.g. "push to main" */
  action: string;
  /** Where, e.g. "acme/web" */
  target?: string;
  /** The tool's mark next to the target */
  toolIcon?: ReactNode;
  /** Destructive turns Allow red and leaves out Always */
  risk?: "safe" | "risky" | "destructive";
  /** The agent's own words on why it needs this */
  reason?: string;
  /** Exactly what will happen */
  preview?: PermissionPreview[];
  previewTitle?: string;
  /** Rows shown before "N more" */
  previewLimit?: number;
  /** The choices of how long; one choice hides the switch */
  scopes?: PermissionScope[];
  scope?: PermissionScope;
  defaultScope?: PermissionScope;
  onScopeChange?: (scope: PermissionScope) => void;
  /** Minutes a timed grant holds */
  duration?: number;
  /** null while it waits */
  decision?: PermissionDecision | null;
  defaultDecision?: PermissionDecision | null;
  /** Allow, Deny – and null for Revoke, Change or Ask again */
  onDecisionChange?: (decision: PermissionDecision | null) => void;
  /** The clock for the time left – without it the card ticks while a timed grant runs */
  now?: number;
  className?: string;
};

const span = (minutes: number) => (minutes >= 60 && minutes % 60 === 0 ? (minutes === 60 ? "1 hour" : `${minutes / 60} hours`) : minutes === 1 ? "1 minute" : `${minutes} minutes`);
const left = (ms: number) => { const s = Math.ceil(ms / 1000), m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : m ? `${m}m left` : `${s}s left`; };

export function PermissionRequest({ agent, action, target, toolIcon, risk = "risky", reason, preview = [], previewTitle = "What will happen", previewLimit = 3, scopes = ["once", "timed", "always"], scope, defaultScope = "once", onScopeChange, duration = 60, decision, defaultDecision = null, onDecisionChange, now, className }: PermissionRequestProps) {
  const uid = useId();
  const root = useRef<HTMLElement>(null);
  const [wanted, setScope] = useControllable<PermissionScope>(scope, defaultScope, onScopeChange);
  const [answer, setAnswer] = useControllable<PermissionDecision | null>(decision, defaultDecision, onDecisionChange);
  const [all, setAll] = useState(false);
  const [clock, setClock] = useState(0);
  const moved = useRef(false);
  const choices = [...new Set(scopes)].filter((s) => !(risk === "destructive" && s === "always"));
  const how = choices.includes(wanted) ? wanted : choices[0] ?? "once", minutes = Number.isFinite(duration) && duration > 0 ? duration : 60;

  const time = now ?? clock, until = answer?.allow ? answer.until : undefined, expired = until !== undefined && time > 0 && time >= until;
  const ticking = until !== undefined && now === undefined;
  useEffect(() => {
    if (!ticking) return;
    const tick = () => { setClock(Date.now()); if (Date.now() >= until!) clearInterval(timer); };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [ticking, until]);
  // The focus goes along when the card folds or opens again
  useEffect(() => { if (moved.current) { moved.current = false; root.current?.querySelector<HTMLElement>(answer ? "[data-after]" : "[data-allow]")?.focus({ preventScroll: true }); } }, [answer]);

  const decide = (allow: boolean) => { moved.current = true; const at = now ?? Date.now(); setAnswer({ allow, scope: how, at, ...(allow && how === "timed" ? { until: at + minutes * 60000 } : {}) }); };
  const keys = (event: KeyboardEvent) => {
    if (answer || event.defaultPrevented || event.nativeEvent.isComposing) return;
    const button = (event.target as HTMLElement).closest("button, a, [role=button]");
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); decide(false); }
    else if (event.key === "Enter" && !event.repeat && (!button || button.getAttribute("role") === "radio")) { event.preventDefault(); decide(true); }
  };
  const label = { once: "Once", timed: `For ${span(minutes)}`, always: "Always" }, allowText = { once: "Allow once", timed: `Allow for ${span(minutes)}`, always: "Always allow" }[how];
  const said = !answer ? "" : !answer.allow ? "Denied" : expired ? "Permission ran out" : { once: "Allowed once", timed: `Allowed for ${span(until !== undefined ? Math.max(1, Math.round((until - answer.at) / 60000)) : minutes)}`, always: "Always allowed" }[answer.scope];
  const share = until !== undefined && time ? clamp((until - time) / Math.max(1, until - answer!.at), 0, 1) : 1;
  const face = <span className="ax-permission-request__face">{agent.avatar ?? <Mark name={agent.name} size={24} />}</span>;
  const limit = Math.max(1, previewLimit), rows = preview.filter((p, i) => preview.findIndex((o) => o.id === p.id) === i);
  const row = (p: PermissionPreview, i: number) => <li key={p.id} style={{ "--i": i } as CSSProperties}><span className="ax-permission-request__glyph">{p.icon ?? <i />}</span><span className="ax-cut" title={p.label}>{p.label}</span>{p.meta && <span className="ax-num ax-permission-request__meta">{p.meta}</span>}</li>;

  return (
    <section ref={root} className={cx("ax ax-card ax-permission-request", className)} role={answer ? "group" : "dialog"} aria-labelledby={`${uid}t`} aria-describedby={!answer && reason ? `${uid}r` : undefined} data-risk={risk} onKeyDown={keys}>
      <Styles id="permission-request" css={css} />
      <Fold open={!answer}><div className="ax-permission-request__ask">
        <header className="ax-permission-request__head">{face}<div><h3 id={`${uid}t`}><b>{agent.name}</b> wants to {action}</h3>{(target || agent.model) && <p>{target && <span className="ax-permission-request__target">{toolIcon && <span className="ax-permission-request__tool">{toolIcon}</span>}<span className="ax-cut" title={target}>{target}</span></span>}{agent.model && <span className="ax-cut">{agent.model}</span>}</p>}</div>{risk !== "safe" && <Tag tone={risk === "destructive" ? "red" : "amber"}>{risk === "destructive" ? "Destructive" : "Risky"}</Tag>}</header>
        {reason && <p id={`${uid}r`} className="ax-permission-request__reason" dir="auto">{reason}</p>}
        {rows.length > 0 && <div className="ax-permission-request__preview"><h4>{previewTitle}</h4><ul>{rows.slice(0, limit).map(row)}</ul>
          {rows.length > limit && <><Fold open={all} id={`${uid}m`}><ul>{rows.slice(limit).map((p) => row(p, 0))}</ul></Fold><button type="button" className="ax-permission-request__more" aria-expanded={all} aria-controls={`${uid}m`} onClick={() => setAll(!all)}><Icon name="chevron" size={13} />{all ? "Show less" : `${rows.length - limit} more`}</button></>}</div>}
        {choices.length > 1 && <SegmentedControl className="ax-permission-request__scope" variant="tray" size="sm" fullWidth aria-label="How long" value={how} onChange={setScope} options={choices.map((s) => ({ value: s, label: label[s] }))} />}
        <footer className="ax-permission-request__foot"><AxButton onClick={() => decide(false)}>Deny<kbd className="ax-kbd" aria-hidden="true">Esc</kbd></AxButton><AxButton tone="primary" data-allow="" className="ax-permission-request__allow" onClick={() => decide(true)}><span key={allowText} className="ax-permission-request__swap">{allowText}</span><kbd className="ax-kbd" aria-hidden="true">↵</kbd></AxButton></footer>
      </div></Fold>
      <Fold open={!!answer}><div className="ax-permission-request__line" data-allow-state={answer?.allow && !expired ? "yes" : "no"}>
        {answer && <span className="ax-permission-request__check" key={said}><Icon name={expired ? "alert" : answer.allow ? "check" : "close"} size={12} strokeWidth={2.6} /></span>}
        <span className="ax-permission-request__said"><span role="status">{said}</span><span className="ax-cut" title={`${agent.name}: ${action}`}>{agent.name} · {action}{target ? ` · ${target}` : ""}</span></span>
        {until !== undefined && !expired && time > 0 && <span className="ax-num ax-permission-request__left">{left(until - time)}</span>}
        {answer && <AxButton data-after="" onClick={() => { moved.current = true; setAnswer(null); }}>{!answer.allow ? "Change" : expired ? "Ask again" : answer.scope === "once" ? "Change" : "Revoke"}</AxButton>}
        {until !== undefined && !expired && <i className="ax-permission-request__drain" aria-hidden="true" style={{ transform: `scaleX(${share})` }} />}
      </div></Fold>
    </section>
  );
}

const css = /* css */ `
.ax-permission-request { width: 100%; max-width: 400px; container-type: inline-size; overflow: hidden; }
.ax-permission-request__ask { padding: 14px; } .ax-permission-request__head { display: flex; align-items: flex-start; gap: 10px; } .ax-permission-request__head > div { flex: 1; min-width: 0; } .ax-permission-request__head h3 { font-size: 13px; line-height: 19px; font-weight: 400; overflow-wrap: anywhere; } .ax-permission-request__head h3 b { font-weight: 600; } .ax-permission-request__head p { display: flex; gap: 10px; min-width: 0; font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-permission-request__face { display: grid; width: 24px; height: 24px; flex: none; } .ax-permission-request__face > * { width: 100%; height: 100%; } .ax-permission-request__target { display: flex; align-items: center; gap: 5px; min-width: 0; } .ax-permission-request__tool { display: grid; width: 13px; height: 13px; flex: none; } .ax-permission-request__tool > * { width: 100%; height: 100%; }
.ax-permission-request__reason { margin: 10px 0 0 34px; font-size: 13px; line-height: 19px; color: var(--x-muted); overflow-wrap: anywhere; }
.ax-permission-request__preview { margin-top: 12px; padding: 9px 11px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--x-border); font-size: 12px; } .ax-permission-request__preview h4 { font-size: 12px; font-weight: 400; color: var(--x-muted); margin-bottom: 3px; } .ax-permission-request__preview ul { list-style: none; } .ax-permission-request__preview li { display: flex; align-items: center; gap: 8px; height: 26px; animation: ax-in .35s calc(80ms + var(--i) * 60ms) var(--x-ease) backwards; } .ax-permission-request__preview li > .ax-cut { flex: 1; } .ax-permission-request__meta { flex: none; color: var(--x-muted); } .ax-permission-request__glyph { display: grid; place-items: center; width: 14px; height: 14px; flex: none; color: var(--x-muted); } .ax-permission-request__glyph > i { width: 4px; height: 4px; border-radius: 50%; background: var(--x-faint); } .ax-permission-request__glyph > :not(i) { width: 100%; height: 100%; }
.ax-permission-request__more { display: flex; align-items: center; gap: 8px; height: 24px; color: var(--x-muted); } .ax-permission-request__more:hover { color: var(--x-ink); } .ax-permission-request__more svg { transition: rotate .25s var(--x-ease); } .ax-permission-request__more[aria-expanded="true"] svg { rotate: 180deg; }
.ax-permission-request__scope { margin-top: 12px; } .ax-permission-request__foot { display: flex; justify-content: flex-end; gap: 6px; margin-top: 12px; } .ax-permission-request__foot .ax-kbd { margin-left: 2px; } .ax-permission-request__allow .ax-kbd { color: inherit; background: none; box-shadow: none; border-color: transparent; opacity: .6; } .ax-permission-request__swap { animation: ax-permission-request-in .25s ease; } @keyframes ax-permission-request-in { from { opacity: 0; filter: blur(2px); } } .ax-permission-request[data-risk="destructive"] .ax-permission-request__allow { background: var(--x-danger); color: #fff; }
.ax-permission-request__line { position: relative; display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 7px 8px 7px 14px; } .ax-permission-request__check { display: grid; place-items: center; width: 22px; height: 22px; flex: none; border-radius: 50%; color: var(--x-muted); background: var(--x-subtle); animation: ax-pop .3s .1s var(--x-ease) backwards; } [data-allow-state="yes"] > .ax-permission-request__check { color: var(--x-green); background: color-mix(in srgb, var(--x-green) 14%, transparent); } .ax-permission-request__said { display: grid; flex: 1; min-width: 0; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-permission-request__said > [role="status"] { font-size: 13px; line-height: 18px; font-weight: 500; color: var(--x-ink); } .ax-permission-request__left { flex: none; font-size: 12px; color: var(--x-muted); } .ax-permission-request__drain { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--x-green); transform-origin: left; transition: transform 1s linear; }
@container (max-width: 339.9px) { .ax-permission-request__reason { margin-left: 0; } .ax-permission-request__foot > .ax-btn { flex: 1; } .ax-permission-request__foot .ax-kbd { display: none; } } @media (hover: none) { .ax-permission-request__foot .ax-btn { height: 40px; } .ax-permission-request__foot .ax-kbd { display: none; } .ax-permission-request__scope button { min-height: 36px; } }
`;
