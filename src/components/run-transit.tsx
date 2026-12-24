"use client";
import { useId, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, clamp, formatDuration } from "../lib/agent";
import { AxButton, Live, Styles, cx } from "../lib/core";

export type RunTransitPlace = { code: string; label?: string };
export type RunTransitProps = {
  /** Where the job comes from: a large name and a muted line under it */
  from: RunTransitPlace;
  to: RunTransitPlace;
  /** How far it is, 0 to 1 */
  progress: number;
  /** Time left in ms */
  eta?: number;
  /** How long it took in ms, once it's done */
  took?: number;
  status?: "running" | "paused" | "done" | "failed";
  /** The agent doing it; its pixel mark rides at the head of the bar */
  agent?: { id: string; name: string };
  title?: string;
  /** A small mark before the title; a route by default */
  icon?: ReactNode;
  actionLabel?: string;
  /** Shows the button on the top right */
  onAction?: () => void;
  className?: string;
};

export function RunTransit({ from, to, progress, eta, took, status = "running", agent = { id: "agent", name: "Agent" }, title = "Run Transit", icon, actionLabel = "Open", onAction, className }: RunTransitProps) {
  const heading = useId();
  const share = status === "done" ? 1 : clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  const percent = Math.round(share * 100);
  const time = (ms?: number) => (ms !== undefined && Number.isFinite(ms) && ms >= 0 ? formatDuration(ms).replace(/m 00s$/, "m") : null);
  const left = time(eta), spent = time(took);
  const pill = { running: left ? `${left} left` : `${percent}%`, paused: "Paused", done: spent ? `Took ${spent}` : "Arrived", failed: `Failed at ${percent}%` }[status];
  return (
    <section className={cx("ax ax-card ax-run-transit", className)} aria-labelledby={heading} data-status={status}>
      <Styles id="run-transit" css={css} /><AgentStyles />
      <header>
        <span className="ax-run-transit__icon" aria-hidden="true">{icon ?? <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="6" r="2.5" /><path d="M8.5 18H15a3 3 0 000-6H9a3 3 0 010-6h6.5" /></svg>}</span>
        <b id={heading} className="ax-cut" title={title}>{title}</b>
        {onAction && <AxButton onClick={onAction}>{actionLabel}</AxButton>}
      </header>
      <div className="ax-run-transit__places">
        <Place {...from} />
        <span className="ax-num ax-run-transit__pill"><span key={`${status}${status === "running" ? "" : pill}`}>{pill}</span></span>
        <Place {...to} end />
      </div>
      <div className="ax-run-transit__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${percent}%, ${pill}`}
        aria-label={`${agent.name} carries ${title} from ${from.code} to ${to.code}${status === "running" && left ? `, ${left} left` : ""}`} style={{ "--share": share } as CSSProperties}>
        <div className="ax-run-transit__fill"><i /></div>
        <span className="ax-run-transit__rider" title={agent.name}><PixelMark id={agent.id} color="blue" size={16} active={status === "running"} /></span>
      </div>
      <Live>{status === "running" ? "" : `${title}: ${pill}`}</Live>
    </section>
  );
}
const Place = ({ code, label, end }: RunTransitPlace & { end?: boolean }) => (
  <div className="ax-run-transit__place" data-end={end || undefined}><div className="ax-cut" title={code}>{code}</div><div className="ax-cut ax-muted" title={label}>{label || " "}</div></div>
);

const css = /* css */ `
.ax-run-transit { width: 100%; container-type: inline-size; padding: 10px 14px 18px; --from: var(--ui-rtrc-from, color-mix(in srgb, var(--x-blue) 30%, var(--x-surface))); --to: var(--ui-rtrc-to, var(--x-blue)); --end: var(--ui-rtrc-end, var(--x-green)); --pink: var(--ui-rtrc-pink, var(--aui-pink, #e0559b)); }
.ax-run-transit header { display: flex; align-items: center; gap: 8px; height: 28px; } .ax-run-transit header b { font-weight: 500; } .ax-run-transit header .ax-btn { margin-left: auto; margin-right: -6px; }
.ax-run-transit__icon { display: inline-grid; color: var(--ui-rtrc-icon, var(--aui-teal, #14a3a3)); }
.ax-run-transit__places { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 12px; margin: 16px 0 18px; }
.ax-run-transit__place > :first-child { font-size: 22px; line-height: 28px; font-weight: 600; letter-spacing: -.015em; } .ax-run-transit__place > :last-child { font-size: 12px; line-height: 17px; } .ax-run-transit__place[data-end] { text-align: right; }
.ax-run-transit__pill { padding: 0 10px; height: 24px; border-radius: 99px; background: var(--x-subtle); font-size: 12px; line-height: 24px; font-weight: 500; white-space: nowrap; overflow: hidden; } .ax-run-transit__pill > span { display: block; animation: ax-run-transit-rise .3s var(--x-ease); }
[data-status="done"] .ax-run-transit__pill { color: var(--end); } [data-status="failed"] .ax-run-transit__pill { color: var(--pink); }
.ax-run-transit__track { position: relative; height: 10px; border-radius: 5px; background: var(--x-subtle); --at: calc(14px + (100% - 28px) * var(--share)); }
.ax-run-transit__fill { position: relative; width: var(--at); height: 100%; border-radius: 5px; overflow: hidden; background: linear-gradient(90deg, var(--from), var(--to)); transition: width .8s var(--x-ease), background-color .3s, opacity .3s; }
[data-status="done"] .ax-run-transit__fill { width: 100%; background: linear-gradient(90deg, var(--from), var(--end)); } [data-status="failed"] .ax-run-transit__fill { background: linear-gradient(90deg, color-mix(in srgb, var(--pink) 25%, var(--x-surface)), var(--pink)); } [data-status="paused"] .ax-run-transit__fill { opacity: .5; }
.ax-run-transit__fill i { position: absolute; inset: 0; opacity: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 65%, transparent), transparent); } [data-status="running"] .ax-run-transit__fill i { opacity: 1; animation: ax-run-transit-sweep 2.2s ease-in-out infinite; }
.ax-run-transit__rider { position: absolute; left: var(--at); top: 50%; display: grid; place-items: center; width: 28px; height: 28px; margin: -14px; border-radius: 9px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2), 0 2px 6px color-mix(in srgb, var(--x-ink) 12%, transparent); transition: left .8s var(--x-ease), box-shadow .3s; }
[data-status="running"] .ax-run-transit__rider { box-shadow: 0 0 0 1px color-mix(in srgb, var(--to) 55%, transparent), 0 0 14px color-mix(in srgb, var(--to) 45%, transparent); } [data-status="failed"] .ax-run-transit__rider svg { color: var(--pink) !important; }
@keyframes ax-run-transit-sweep { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes ax-run-transit-rise { from { opacity: 0; transform: translateY(8px); } }
@container (max-width: 360px) { .ax-run-transit__place > :first-child { font-size: 17px; line-height: 23px; } .ax-run-transit__places { gap: 8px; margin: 10px 0 16px; } .ax-run-transit__pill { padding: 0 8px; } }
@media (prefers-reduced-motion: reduce) { [data-status="running"] .ax-run-transit__fill i { display: none; } }
`;
