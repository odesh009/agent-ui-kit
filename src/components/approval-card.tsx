"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Icon, Live, Styles, cx, useControllable, useLatest, useReducedMotion } from "../lib/core";
import { AgentStyles, Tag } from "../lib/agent";
import { Checkbox } from "./checkbox";
import { Spinner } from "./spinner";

type Status = "pending" | "approved" | "denied";
export type ApprovalCardProps = {
  /** The action, also the card's accessible name */
  title: string;
  /** One line of context */
  description?: ReactNode;
  risk?: "low" | "medium" | "high";
  /** Icon in the header tile, a shield by default */
  icon?: ReactNode;
  details?: { label: string; value: ReactNode }[];
  /** Custom content above the details; children work the same */
  preview?: ReactNode;
  children?: ReactNode;
  /** Controlled; setting it back to "pending" starts a fresh request */
  status?: Status;
  defaultStatus?: Status;
  /** Approve or ⌘/Ctrl+Enter. Return a promise to lock the card meanwhile; a rejection keeps it pending */
  onApprove?: (options: { always: boolean }) => void | Promise<unknown>;
  /** Deny, Escape, or the countdown ran out */
  onDeny?: (options: { reason: "user" | "timeout" }) => void;
  /** Shows an Edit button before Deny */
  onEdit?: () => void;
  /** Seconds until the request expires; pauses while hovered or focused */
  expiresIn?: number;
  /** Called right before onDeny({ reason: "timeout" }) */
  onExpire?: () => void;
  /** Shows the "Always allow this action" checkbox */
  allowAlways?: boolean;
  alwaysLabel?: string;
  approveLabel?: string;
  denyLabel?: string;
  editLabel?: string;
  /** The key hints on the buttons; the shortcuts work either way */
  shortcuts?: boolean;
  /** Small label on the tray above the card */
  label?: ReactNode;
  /** The buttons sit in the card, or on a tray below it */
  actions?: "card" | "tray";
  /** Extra class on the root */
  className?: string;
};

const RISK = { low: "gray", medium: "amber", high: "red" };

export function ApprovalCard({ title, description, risk, icon, details, preview, children, status: statusProp, defaultStatus = "pending", onApprove, onDeny, onEdit, expiresIn, onExpire, allowAlways = true, alwaysLabel = "Always allow this action", approveLabel = "Approve", denyLabel = "Deny", editLabel = "Edit", shortcuts = true, label, actions = "card", className }: ApprovalCardProps) {
  const [status, setStatus] = useControllable<Status>(statusProp, defaultStatus);
  const [always, setAlways] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [held, setHeld] = useState(false);
  const [left, setLeft] = useState(expiresIn);
  const [at, setAt] = useState("");
  const [timedOut, setTimedOut] = useState(false);
  const reduced = useReducedMotion();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);
  const inside = useRef(false);
  const pending = status === "pending";
  const timed = typeof expiresIn === "number" && Number.isFinite(expiresIn) && expiresIn > 0;
  const latest = useLatest({ onDeny, onExpire });
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  // A fresh request starts over
  useEffect(() => { if (pending) { setLeft(expiresIn); setAlways(false); setBusy(false); setNote(""); setTimedOut(false); } }, [pending, expiresIn]);

  const running = pending && timed && !held && !busy;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setLeft((n) => Math.max(0, (n ?? expiresIn!) - 1)), 1000);
    return () => clearInterval(timer);
  }, [running, expiresIn]);
  useEffect(() => {
    if (!running || left !== 0) return;
    latest.current.onExpire?.();
    setTimedOut(true);
    settle("denied");
    latest.current.onDeny?.({ reason: "timeout" });
  }, [left, running]); // eslint-disable-line react-hooks/exhaustive-deps

  const settle = (next: Status) => {
    inside.current = !!root.current?.contains(document.activeElement);
    setStatus(next);
  };
  // The card glides down to the resolved row, and the focus goes with it
  const height = useRef<{ status: Status; h: number } | null>(null);
  useLayoutEffect(() => {
    const old = height.current, h = inner.current!.offsetHeight;
    height.current = { status, h };
    if (!old || old.status === status) return;
    if (!reduced) root.current!.animate([{ height: `${old.h}px`, overflow: "clip" }, { height: `${h}px`, overflow: "clip" }], { duration: 380, easing: "cubic-bezier(.22,1,.36,1)" });
    if (status === "pending") return;
    setAt(new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date()));
    if (inside.current) done.current?.focus({ preventScroll: true });
    inside.current = false;
  }, [status, reduced]);
  // Its size may have changed since: keep the height it starts from fresh
  useLayoutEffect(() => { if (height.current?.status === status) height.current.h = inner.current!.offsetHeight; });

  const approve = async () => {
    if (!pending || busy) return;
    setNote("");
    let result: void | Promise<unknown>;
    try { result = onApprove?.({ always }); } catch { return setNote("That didn't work. Try again."); }
    if (result && typeof result.then === "function") {
      setBusy(true);
      try { await result; } catch { if (mounted.current) { setBusy(false); setNote("That didn't work. Try again."); } return; }
      if (!mounted.current) return;
      setBusy(false);
    }
    settle("approved");
  };
  const deny = () => {
    if (!pending || busy) return;
    settle("denied");
    onDeny?.({ reason: "user" });
  };
  const keys = (e: KeyboardEvent) => {
    if (!pending || e.defaultPrevented || e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void approve(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); deny(); }
  };

  const clock = left === undefined ? "" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const foot = (
    <div className="ax-approval-card__foot">
      {allowAlways ? <Checkbox label={alwaysLabel} checked={always} disabled={busy} onChange={(e) => setAlways(e.target.checked)} /> : <span />}
      <div>
        {note ? <span className="ax-approval-card__note">{note}</span> : timed && <span className="ax-approval-card__clock ax-num" data-soon={(left ?? 99) <= 10 || undefined} aria-hidden="true">Expires in {clock}</span>}
        <span className="ax-approval-card__buttons">
          {onEdit && <AxButton aria-disabled={busy} onClick={() => !busy && onEdit()}>{editLabel}</AxButton>}
          <AxButton tone="secondary" aria-disabled={busy} aria-keyshortcuts="Escape" onClick={deny}>{denyLabel}{shortcuts && <kbd aria-hidden="true">Esc</kbd>}</AxButton>
          <AxButton tone="primary" aria-disabled={busy} aria-keyshortcuts="Meta+Enter Control+Enter" onClick={approve}>{busy && <Spinner size={14} aria-hidden="true" />}{approveLabel}{shortcuts && !busy && <kbd aria-hidden="true">⌘↵</kbd>}</AxButton>
        </span>
      </div>
    </div>
  );
  const body = preview ?? children;

  return (
    <div ref={root} className={cx("ax ax-approval-card", className)} role="group" aria-labelledby={`${id}-title`} aria-describedby={pending ? `${id}-desc ${id}-time` : undefined} aria-busy={busy || undefined} onKeyDown={keys}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(!!root.current?.contains(document.activeElement))} onFocus={() => setHeld(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHeld(e.currentTarget.matches(":hover"))}>
      <Styles id="approval-card" css={css} /><AgentStyles />
      <div ref={inner} className="ax-approval-card__tray">
        {pending ? (
          <div className="ax-approval-card__pending">
            {label && <div className="ax-approval-card__label ax-muted ax-cut">{label}</div>}
            <div className="ax-card ax-approval-card__card">
              <div className="ax-approval-card__head">
                <span className="ax-approval-card__icon" aria-hidden="true">{icon ?? <Icon name="shield" />}</span>
                <div><b className="ax-cut" id={`${id}-title`} title={title}>{title}</b>{description && <span className="ax-cut ax-muted" id={`${id}-desc`}>{description}</span>}</div>
                {risk && <Tag tone={RISK[risk]}>{risk[0].toUpperCase() + risk.slice(1)}<span className="ax-approval-card__word"> risk</span></Tag>}
              </div>
              {(body || !!details?.length) && (
                <div className="ax-approval-card__preview">{body}
                  {!!details?.length && <dl>{details.map((d, i) => <div key={i}><dt className="ax-cut">{d.label}</dt><dd className="ax-cut" title={typeof d.value === "string" ? d.value : undefined}>{d.value}</dd></div>)}</dl>}
                </div>
              )}
              {actions === "card" && foot}
            </div>
            {actions === "tray" && foot}
            {timed && <span className="ax-sr" id={`${id}-time`}>Expires in {left} seconds unless approved. The countdown pauses while you are here.</span>}
          </div>
        ) : (
          <div ref={done} tabIndex={-1} className="ax-approval-card__done" data-status={status}>
            <span aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13"><path d={status === "approved" ? "M5 12.500l4.500 4.500L19 7.500" : "M7 7l10 10M17 7L7 17"} pathLength={1} /></svg></span>
            <b>{status === "approved" ? "Approved" : timedOut ? "Expired" : "Denied"}</b><span className="ax-cut ax-muted" id={`${id}-title`} title={title}>{title}</span>
            {at && <time className="ax-num ax-muted">{at}</time>}
          </div>
        )}
      </div>
      <Live>{pending ? (busy ? "Working on it" : note) : `${status === "approved" ? "Approved" : timedOut ? "Expired" : "Denied"}: ${title}`}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-approval-card { width: 100%; container-type: inline-size; border-radius: calc(var(--x-rl) + 4px); background: var(--x-subtle); }
.ax-approval-card__tray { padding: 4px; }
.ax-approval-card__pending { animation: ax-approval-card-in .3s var(--x-ease); }
.ax-approval-card__label { padding: 3px 10px 6px; font-size: 12px; }
.ax-approval-card__head { display: flex; align-items: center; gap: 10px; padding: 12px 14px; }
.ax-approval-card__head > div { flex: 1; min-width: 0; display: grid; }
.ax-approval-card__head b, .ax-approval-card__done b { font-weight: 600; }
.ax-approval-card__head .ax-muted { font-size: 12px; line-height: 17px; }
.ax-approval-card__head > .ax-tag { align-self: flex-start; gap: 0; white-space: pre; }
.ax-approval-card__icon { display: grid; place-items: center; width: 32px; height: 32px; flex: none; border-radius: 8px; background: var(--x-subtle); color: var(--x-muted); }
.ax-approval-card__icon svg { width: 16px; height: 16px; }
.ax-approval-card__preview { display: grid; gap: 10px; margin: 0 14px; padding: 10px 0 12px; border-top: 1px solid var(--x-border); }
.ax-approval-card__preview dl { display: grid; gap: 5px; }
.ax-approval-card__preview dl div { display: grid; grid-template-columns: minmax(64px, 22%) minmax(0, 1fr); gap: 12px; }
.ax-approval-card__preview dt { color: var(--x-muted); }
.ax-approval-card__foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; padding: 10px 14px; font-size: 12px; }
.ax-approval-card__card > .ax-approval-card__foot { padding: 10px 12px 10px 14px; border-top: 1px solid var(--x-border); }
.ax-approval-card__card + .ax-approval-card__foot { padding: 9px 8px 5px 10px; }
.ax-approval-card__foot > :last-child { display: flex; align-items: center; gap: 12px; margin-inline-start: auto; }
.ax-approval-card__clock { color: var(--x-muted); white-space: nowrap; }
.ax-approval-card__clock[data-soon] { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); font-weight: 500; }
.ax-approval-card__note { color: var(--x-danger); }
.ax-approval-card__buttons { display: flex; gap: 6px; }
.ax-approval-card__buttons kbd { font: inherit; font-size: 11px; opacity: .6; }
.ax-approval-card__done { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 10px; border-radius: var(--x-rl); animation: ax-approval-card-in .35s .06s var(--x-ease) both; }
.ax-approval-card__done:focus { outline: 0; }
.ax-approval-card__done:focus-visible { outline: 2px solid var(--x-focus); outline-offset: -2px; }
.ax-approval-card__done > .ax-cut { flex: 1; }
.ax-approval-card__done > span:first-child { display: grid; place-items: center; width: 20px; height: 20px; flex: none; border-radius: 50%; background: color-mix(in srgb, var(--x-green) 16%, transparent); color: var(--x-green); }
.ax-approval-card__done[data-status="denied"] > span:first-child { background: color-mix(in srgb, var(--x-red) 14%, transparent); color: var(--x-red); }
.ax-approval-card__done path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; animation: ax-approval-card-draw .4s .15s ease-out both; }
.ax-approval-card__done time { font-size: 12px; white-space: nowrap; }
@keyframes ax-approval-card-in { from { opacity: 0; filter: blur(4px); } }
@keyframes ax-approval-card-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@container (max-width: 560px) { .ax-approval-card__foot > :last-child { width: 100%; justify-content: space-between; } }
@container (max-width: 400px) { .ax-approval-card__foot > :last-child { display: grid; justify-content: stretch; gap: 8px; } .ax-approval-card__buttons { width: 100%; } .ax-approval-card__buttons > button { flex: 1; } .ax-approval-card__buttons kbd { display: none; } }
@container (max-width: 340px) { .ax-approval-card__word, .ax-approval-card__done time { display: none; } }
@media (pointer: coarse) { .ax-approval-card__buttons kbd { display: none; } }
`;
