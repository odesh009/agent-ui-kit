"use client";
import type { CSSProperties, ReactNode } from "react";
import { Icon, Mark, Styles, cx, useControllable } from "../lib/core";
import { clamp, formatDuration, formatMoney } from "../lib/agent";

export type Attempt = {
  id: string;
  /** Usually the model */
  name: string;
  /** What this attempt does differently */
  approach?: string;
  /** Shown on hover, when the name isn't the model */
  model?: string;
  /** The model's logo, on a small tile before the name */
  icon?: ReactNode;
  status: "running" | "done" | "failed";
  /** 0 to 1 – how far it is, or where a failed one stopped */
  progress?: number;
  /** What it does right now */
  step?: string;
  /** 0–100 once done – the highest is the best */
  score?: number;
  /** One line about the outcome, or the error */
  note?: string;
  /** In ms */
  took?: number;
  cost?: number;
};
export type ParallelAttemptsProps = {
  /** In the order the rows should show */
  attempts: Attempt[];
  /** What all of them try to do */
  task?: string;
  /** Controlled pick – leave it out and the best finished attempt is picked on its own */
  picked?: string | null;
  /** Another attempt was picked with "Use this one" */
  onPick?: (attempt: Attempt) => void;
  formatCost?: (amount: number) => string;
  /** "Best of N" by default */
  title?: string;
  className?: string;
};

export function ParallelAttempts({ attempts, task, picked, onPick, formatCost = formatMoney, title, className }: ParallelAttemptsProps) {
  const list = attempts.filter((a, i) => attempts.findIndex((o) => o.id === a.id) === i);
  const [own, setOwn] = useControllable<string | null | undefined>(picked, undefined);
  const scored = list.filter((a) => a.status === "done"), value = (a: Attempt) => (a.score !== undefined && Number.isFinite(a.score) ? a.score : -1);
  const best = scored.reduce<Attempt | undefined>((top, a) => (value(a) > (top ? value(top) : -1) ? a : top), undefined);
  const running = list.filter((a) => a.status === "running").length;
  const wanted = own === null ? undefined : scored.find((a) => a.id === own) ?? (picked === undefined ? best : undefined);
  const heading = title ?? `Best of ${list.length}`;

  return (
    <section className={cx("ax ax-card ax-parallel-attempts", className)} aria-label={heading}>
      <Styles id="parallel-attempts" css={css} />
      <header className="ax-parallel-attempts__head"><h3>{heading}</h3>{task && <span className="ax-cut ax-muted" title={task}>{task}</span>}<span className="ax-parallel-attempts__sum" role="status">{!list.length ? "" : running ? `${running} running` : scored.length ? `${scored.length} of ${list.length} finished` : "All failed"}</span></header>
      <div role="radiogroup" aria-label={heading} className="ax-parallel-attempts__list" data-picked={!!wanted || undefined}>
        {list.map((a, i) => {
          const used = a === wanted, share = a.status === "done" ? 1 : clamp(Number.isFinite(a.progress) ? a.progress! : 0, 0, 1), top = a === best;
          const facts = [a.took !== undefined && Number.isFinite(a.took) && formatDuration(a.took), a.cost !== undefined && Number.isFinite(a.cost) && formatCost(a.cost)].filter(Boolean).join(" · ");
          const outcome = a.status === "running" ? a.approach : a.note ?? a.approach ?? (a.status === "failed" ? "Failed" : "Finished");
          return (
            <div key={a.id} className="ax-parallel-attempts__row" data-status={a.status} data-used={used || undefined} style={{ "--i": i } as CSSProperties}>
              <span className="ax-parallel-attempts__icon">{a.icon ?? <Mark name={a.name} size={24} />}</span>
              <div className="ax-parallel-attempts__words"><p><b className="ax-cut" title={a.model ? `${a.name} · ${a.model}` : a.name}>{a.name}</b>{top && <span className="ax-parallel-attempts__best">Best</span>}{a.status !== "running" && a.approach && <span className="ax-parallel-attempts__approach ax-cut" title={a.approach}>{a.approach}</span>}</p>
                <p key={a.status} className={cx("ax-parallel-attempts__note ax-cut", a.status === "running" && "ax-parallel-attempts__plan")} title={outcome}>{a.status === "failed" && <span className="ax-sr">Failed: </span>}{outcome}</p></div>
              <span className="ax-parallel-attempts__bar" aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></span>
              <div className="ax-parallel-attempts__end">{a.status === "running" ? <span className="ax-parallel-attempts__step ax-cut" title={a.step}><span className="ax-shimmer">{a.step ?? "Working"}</span></span>
                : a.status === "failed" ? <span className="ax-parallel-attempts__failed"><Icon name="close" size={12} strokeWidth={2.4} />Failed</span>
                  : <b className="ax-num" title="Score out of 100">{value(a) >= 0 ? Math.round(value(a)) : "–"}</b>}
                {facts && <small className="ax-num">{facts}</small>}</div>
              <span className="ax-parallel-attempts__act">{a.status === "done" && <button type="button" role="radio" aria-checked={used} aria-label={`Use ${a.name}${value(a) >= 0 ? `, score ${Math.round(value(a))}` : ""}${top ? ", best" : ""}`} onClick={() => { if (!used) { setOwn(a.id); onPick?.(attempts.find((o) => o.id === a.id)!); } }}>{used ? <><Icon name="check" size={13} strokeWidth={2.4} />In use</> : "Use this one"}</button>}</span>
            </div>
          );
        })}
        {!list.length && <p className="ax-parallel-attempts__empty">No attempts yet</p>}
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-parallel-attempts { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-parallel-attempts__head { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 8px 14px; border-bottom: 1px solid var(--x-border); font-size: 12px; } .ax-parallel-attempts__head h3 { flex: none; font-size: 13px; font-weight: 600; } .ax-parallel-attempts__sum { flex: none; margin-left: auto; color: var(--x-muted); }
.ax-parallel-attempts__list { display: grid; grid-template-columns: minmax(0, 1fr); padding: 6px; gap: 2px; } .ax-parallel-attempts__empty { padding: 28px; text-align: center; color: var(--x-muted); }
.ax-parallel-attempts__row { display: grid; grid-template: "icon words bar end act" 52px / 24px minmax(0, 1.5fr) minmax(60px, 1fr) 118px 96px; align-items: center; column-gap: 12px; padding: 0 8px; border-radius: 9px; animation: ax-in .4s calc(var(--i) * 70ms) var(--x-ease) backwards; transition: background-color .3s; }
.ax-parallel-attempts__row > * { transition: opacity .25s; } [data-picked] > .ax-parallel-attempts__row:not([data-used], [data-status="running"], :hover, :focus-within) > * { opacity: .62; } .ax-parallel-attempts__row:hover { background: var(--x-subtle); } .ax-parallel-attempts__row[data-used] { background: color-mix(in srgb, var(--x-green) 9%, transparent); }
.ax-parallel-attempts__icon { grid-area: icon; display: grid; width: 24px; height: 24px; } .ax-parallel-attempts__icon > * { width: 100%; height: 100%; } .ax-parallel-attempts__words { grid-area: words; min-width: 0; line-height: 18px; } .ax-parallel-attempts__words p { display: flex; align-items: center; gap: 7px; min-width: 0; } .ax-parallel-attempts__words b { font-size: 13px; font-weight: 500; flex: 0 1 auto; } .ax-parallel-attempts__words .ax-parallel-attempts__approach { flex: 1 1 0; font-size: 12px; color: var(--x-faint); } .ax-parallel-attempts__words p.ax-parallel-attempts__note { display: block; font-size: 12px; color: var(--x-muted); animation: ax-parallel-attempts-in .3s ease; } [data-status="failed"] .ax-parallel-attempts__note { color: var(--x-red); } @keyframes ax-parallel-attempts-in { from { opacity: 0; } }
.ax-parallel-attempts__best { flex: none; padding: 0 6px; border-radius: 5px; font-size: 12px; line-height: 17px; color: var(--x-green); background: color-mix(in srgb, var(--x-green) 13%, transparent); animation: ax-pop .3s var(--x-ease); }
.ax-parallel-attempts__bar { grid-area: bar; height: 5px; border-radius: 3px; background: color-mix(in srgb, var(--x-ink) 8%, transparent); } .ax-parallel-attempts__bar i { position: relative; display: block; height: 100%; min-width: 5px; border-radius: 3px; background: var(--x-green); transition: width .6s var(--x-ease), background-color .3s; } [data-status="failed"] .ax-parallel-attempts__bar i { background: var(--x-red); } [data-status="running"] .ax-parallel-attempts__bar i { background: var(--x-blue); box-shadow: 5px 0 9px -2px var(--x-blue); }
[data-status="running"] .ax-parallel-attempts__bar i::after { content: ""; position: absolute; inset: 0; border-radius: 3px; background: linear-gradient(90deg, transparent, rgba(255,255,255,.65), transparent) 0 0 / 60% 100% no-repeat; animation: ax-parallel-attempts-shine 1.7s ease-in-out infinite; } @keyframes ax-parallel-attempts-shine { from { background-position: -160% 0; } to { background-position: 260% 0; } }
.ax-parallel-attempts__end { grid-area: end; display: grid; justify-items: end; min-width: 0; line-height: 17px; text-align: right; } .ax-parallel-attempts__end b { font-size: 15px; font-weight: 600; } .ax-parallel-attempts__end small, .ax-parallel-attempts__step { font-size: 12px; color: var(--x-muted); white-space: nowrap; } .ax-parallel-attempts__step { max-width: 100%; } .ax-parallel-attempts__failed { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--x-red); }
.ax-parallel-attempts__act { grid-area: act; justify-self: end; } .ax-parallel-attempts__act button { display: flex; align-items: center; gap: 5px; height: 28px; padding: 0 10px; border-radius: 7px; font-size: 12px; font-weight: 500; white-space: nowrap; box-shadow: inset 0 0 0 1px var(--x-border2); } .ax-parallel-attempts__act button:hover { background: var(--x-surface); } .ax-parallel-attempts__act button[aria-checked="true"] { padding: 0 4px; color: var(--x-green); box-shadow: none; background: none; cursor: default; }
@container (max-width: 559.9px) { .ax-parallel-attempts__row { grid-template: "icon words end" 44px "icon bar act" 32px / 24px minmax(0, 1fr) auto; padding-bottom: 5px; } .ax-parallel-attempts__icon { align-self: start; margin-top: 10px; } .ax-parallel-attempts__approach { display: none; } .ax-parallel-attempts__end { max-width: 118px; } .ax-parallel-attempts__act { min-width: 90px; display: grid; justify-items: end; } .ax-parallel-attempts__row:not([data-status="done"]) { grid-template: "icon words end" 44px "icon bar bar" 32px / 24px minmax(0, 1fr) auto; } .ax-parallel-attempts__row:not([data-status="done"]) > .ax-parallel-attempts__act { display: none; } }
@container (max-width: 379.9px) { .ax-parallel-attempts__head > .ax-muted { display: none; } }
@media (hover: none) { .ax-parallel-attempts__act button { height: 34px; } }
`;
