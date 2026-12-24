"use client";
import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, formatAgo, useNow } from "../lib/agent";
import { AxButton, Live, Mark, Styles, cx, useControllable } from "../lib/core";

export type LedgerEntry = {
  id: string;
  /** "Changed price" */
  action: string;
  /** What it changed, "Pro plan" */
  target?: string;
  /** Where, "Stripe" */
  system: string;
  /** The system's logo; its first letter when left out */
  icon?: ReactNode;
  /** Epoch ms */
  at: number;
  /** Before and after */
  change?: [string, string];
  /** One line in place of change */
  detail?: string;
  /** false for what can't be taken back */
  reversible?: boolean;
  /** Ids of the changes it builds on */
  dependsOn?: string[];
};
export type AgentLedgerProps = {
  /** Every change in any order; the newest shows first */
  entries: LedgerEntry[];
  /** Who made the changes */
  agent?: string;
  /** The clock for "2m ago", in epoch ms */
  now?: number;
  /** Ids of undone changes */
  undone?: string[];
  defaultUndone?: string[];
  /** The change and its reversible dependents: revert them */
  onUndo?: (ids: string[]) => void;
  /** The change, what it needs and what went with it: apply them again */
  onRedo?: (ids: string[]) => void;
  /** Lights up a change and what builds on it, as if its Undo were pointed at */
  pointAt?: string | null;
  title?: string;
  className?: string;
};

const ICONS = { undo: "M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3", redo: "M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3", lock: "M7 11V8a5 5 0 0110 0v3M6 11h12v9H6z" };
const Glyph = ({ name }: { name: keyof typeof ICONS }) => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;

export function AgentLedger({ entries, agent, now: nowProp, undone: undoneProp, defaultUndone = [], onUndo, onRedo, pointAt, title = "Ledger", className }: AgentLedgerProps) {
  const uid = useId();
  const [undone, setUndone] = useControllable<string[]>(undoneProp, defaultUndone);
  const [point, setPoint] = useState<string | null>(null), [said, setSaid] = useState("");
  const [old, setOld] = useState(() => new Set(entries.map((e) => e.id))), [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => { if (entries.every((e) => old.has(e.id))) return; const timer = setTimeout(() => setOld(new Set(entries.map((e) => e.id))), 700); return () => clearTimeout(timer); }, [entries, old]);
  const clock = useNow(nowProp === undefined, 20_000);
  const rows = entries.filter((e, i) => entries.findIndex((o) => o.id === e.id) === i).sort((a, b) => (b.at || 0) - (a.at || 0));
  const now = nowProp ?? (mounted ? clock : rows[0]?.at ?? 0);
  const off = new Set(undone), get = (id: string) => rows.find((e) => e.id === id);

  /** Everything that builds on a change, directly or through others */
  const above = (id: string) => { const out: string[] = [], seen = new Set([id]), walk = (at: string) => rows.forEach((e) => { if (seen.has(e.id) || !e.dependsOn?.includes(at)) return; seen.add(e.id); out.push(e.id); walk(e.id); }); walk(id); return out; };
  const below = (id: string, seen = new Set<string>()): string[] => { for (const d of get(id)?.dependsOn ?? []) if (!seen.has(d) && get(d)) { seen.add(d); below(d, seen); } return [...seen]; };
  const takes = (id: string) => [id, ...above(id).filter((d) => get(d)?.reversible !== false && !off.has(d))];
  const undo = (e: LedgerEntry) => { const ids = takes(e.id); setUndone([...undone, ...ids]); setPoint(null); onUndo?.(ids); setSaid(`Undid ${e.action}${ids.length > 1 ? ` and ${ids.length - 1} more` : ""}`); };
  const redo = (e: LedgerEntry) => { const ids = [...below(e.id), e.id, ...above(e.id)].filter((d, i, all) => off.has(d) && all.indexOf(d) === i); setUndone(undone.filter((d) => !ids.includes(d))); onRedo?.(ids); setSaid(`Redid ${e.action}${ids.length > 1 ? ` and ${ids.length - 1} more` : ""}`); };
  const lit = pointAt ?? point, chain = lit && get(lit) && !off.has(lit) ? above(lit) : [];

  return (
    <div className={cx("ax ax-agent-ledger", className)}>
      <Styles id="agent-ledger" css={css} /><AgentStyles />
      <div className="ax-card ax-agent-ledger__card">
        <header><b id={`${uid}t`}>{title}</b>{agent && <span className="ax-muted ax-cut">{agent}</span>}<span className="ax-num ax-muted">{rows.length} {rows.length === 1 ? "change" : "changes"}{rows.some((e) => off.has(e.id)) ? `, ${rows.filter((e) => off.has(e.id)).length} undone` : ""}</span></header>
        {!rows.length && <p className="ax-agent-ledger__empty">Nothing changed yet</p>}
        <ol aria-labelledby={`${uid}t`} data-lit={chain.length > 0 || undefined}>
          {rows.map((e) => {
            const gone = off.has(e.id), fixed = e.reversible === false, on = lit === e.id && !gone, also = chain.includes(e.id) && !gone, kept = fixed && !gone && below(e.id).some((d) => off.has(d));
            const flag = also ? (fixed ? "Can't undo" : "Also undone") : kept ? "Can't undo" : null, builds = above(e.id).filter((d) => !off.has(d)).length, what = `${e.action}${e.target ? `, ${e.target}` : ""}`;
            return (
              <li key={e.id} data-new={!old.has(e.id) || undefined} data-gone={gone || undefined} data-on={on || undefined} data-also={also || undefined} data-flag={flag ? (fixed ? "kept" : "also") : undefined} style={{ "--d": `${Math.max(0, chain.indexOf(e.id) + 1, gone ? below(e.id).filter((d) => off.has(d)).length : 0) * 70}ms` } as CSSProperties}>
                <div>
                  <span className="ax-agent-ledger__logo">{e.icon ?? <Mark name={e.system} size={22} />}</span>
                  <span className="ax-agent-ledger__main">
                    <span className="ax-agent-ledger__what ax-cut" title={what}><span className="ax-agent-ledger__strike">{e.action}{e.target && <> <b>{e.target}</b></>}</span></span>
                    {(e.change || e.detail) && <span className="ax-agent-ledger__change ax-num ax-cut">{e.change ? <><s>{e.change[0]}</s><i aria-hidden="true">→</i><span className="ax-sr"> to </span><span>{e.change[1]}</span></> : e.detail}</span>}
                  </span>
                  <span className="ax-agent-ledger__slot" data-act={!fixed || undefined}>
                    {flag ? <span className="ax-agent-ledger__flag">{fixed && <Glyph name="lock" />}{flag}</span> : <span className="ax-agent-ledger__time ax-num" suppressHydrationWarning>{fixed && <span title="Can't be undone"><Glyph name="lock" /><span className="ax-sr">Can't be undone</span></span>}<span className="ax-agent-ledger__system">{e.system}, </span>{formatAgo(e.at, now)}{/^\d+[mhd]$/.test(formatAgo(e.at, now)) ? " ago" : ""}</span>}
                    {!fixed && (gone ? <AxButton tone="secondary" aria-label={`Redo ${what}`} onClick={() => redo(e)}><Glyph name="redo" /><span>Redo</span></AxButton>
                      : <AxButton tone="secondary" aria-label={`Undo ${what}${builds ? `, ${builds} ${builds === 1 ? "change builds" : "changes build"} on it` : ""}`} onPointerEnter={() => setPoint(e.id)} onPointerLeave={() => setPoint(null)} onFocus={() => setPoint(e.id)} onBlur={() => setPoint(null)} onClick={() => undo(e)}><Glyph name="undo" /><span>Undo</span></AxButton>)}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <Live>{said}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-agent-ledger { width: 100%; container-type: inline-size; }
.ax-agent-ledger__card { overflow: hidden; }
.ax-agent-ledger__card > header { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 14px; border-bottom: 1px solid var(--x-border); }
.ax-agent-ledger__card > header b { font-weight: 550; flex: none; }
.ax-agent-ledger__card > header .ax-num { margin-left: auto; flex: none; font-size: 12px; }
.ax-agent-ledger .ax-agent-ledger__empty { padding: 28px; text-align: center; color: var(--x-muted); }
.ax-agent-ledger__card li { display: grid; grid-template-rows: 1fr; border-top: 1px solid var(--x-border); transition: background .2s var(--d), opacity .25s; }
.ax-agent-ledger__card li:first-child { border-top: 0; }
.ax-agent-ledger__card li[data-new] { animation: ax-agent-ledger-open .4s var(--x-ease); overflow: hidden; }
.ax-agent-ledger__card li[data-new] > div { animation: ax-in .3s var(--x-ease) .28s backwards; }
.ax-agent-ledger__card li > div { min-height: 0; display: flex; align-items: center; gap: 11px; height: 54px; padding: 0 10px 0 14px; }
.ax-agent-ledger__card li:hover, .ax-agent-ledger__card li[data-on] { background: var(--x-hover); }
.ax-agent-ledger__card li[data-flag="also"] { background: var(--ui-ldgc-also-bg, color-mix(in srgb, var(--x-blue) 8%, transparent)); }
.ax-agent-ledger__card li[data-flag="kept"] { background: var(--ui-ldgc-kept-bg, color-mix(in srgb, var(--x-amber) 9%, transparent)); }
.ax-agent-ledger__card ol[data-lit] li:not([data-on]):not([data-also]) { opacity: .5; }
.ax-agent-ledger__logo { display: grid; place-items: center; width: 22px; height: 22px; flex: none; transition: filter .3s var(--d), opacity .3s var(--d); }
.ax-agent-ledger__main { display: grid; flex: 1; min-width: 0; line-height: 18px; }
.ax-agent-ledger__what b { font-weight: 550; }
.ax-agent-ledger__strike { background: linear-gradient(currentColor, currentColor) 0 55% / 0 1px no-repeat; transition: background-size .35s var(--x-ease) var(--d), color .3s var(--d); }
.ax-agent-ledger__change { font-size: 12px; color: var(--x-muted); }
.ax-agent-ledger__change i { font-style: normal; margin: 0 6px; }
.ax-agent-ledger__change s { opacity: .8; }
.ax-agent-ledger__card li[data-gone] :is(.ax-agent-ledger__what, .ax-agent-ledger__change) { color: var(--x-faint); }
.ax-agent-ledger__card li[data-gone] .ax-agent-ledger__strike { background-size: 100% 1px; }
.ax-agent-ledger__card li[data-gone] .ax-agent-ledger__logo { filter: grayscale(1); opacity: .5; }
.ax-agent-ledger__slot { position: relative; display: flex; justify-content: flex-end; align-items: center; flex: none; min-width: 82px; height: 28px; font-size: 12px; color: var(--x-muted); }
.ax-agent-ledger__time, .ax-agent-ledger__time > span:first-child:not(.ax-agent-ledger__system) { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; padding-right: 4px; transition: opacity .15s; }
.ax-agent-ledger__system { flex: none; }
.ax-agent-ledger__flag { display: inline-flex; align-items: center; gap: 4px; padding-right: 4px; font-weight: 500; color: color-mix(in srgb, var(--x-blue) 85%, var(--x-ink)); animation: ax-in .2s var(--x-ease) var(--d) backwards; }
[data-flag="kept"] .ax-agent-ledger__flag { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
.ax-agent-ledger .ax-agent-ledger__slot .ax-btn { position: absolute; right: 0; height: 28px; font-size: 12px; opacity: 0; transition: opacity .15s; }
.ax-agent-ledger__card li:is(:hover, [data-on]) .ax-btn, .ax-agent-ledger .ax-agent-ledger__slot .ax-btn:focus-visible { opacity: 1; }
.ax-agent-ledger__card li:is(:hover, [data-on]) [data-act] .ax-agent-ledger__time, .ax-agent-ledger__slot:has(.ax-btn:focus-visible) .ax-agent-ledger__time { opacity: 0; }
@media (hover: none) { .ax-agent-ledger .ax-agent-ledger__slot .ax-btn { opacity: 1; } .ax-agent-ledger__slot[data-act] .ax-agent-ledger__time { opacity: 0; } }
@keyframes ax-agent-ledger-open { from { grid-template-rows: 0fr; } }
@container (max-width: 479px) {
  .ax-agent-ledger__system { display: none; }
  .ax-agent-ledger__slot { min-width: 48px; }
  .ax-agent-ledger .ax-agent-ledger__slot .ax-btn { width: 28px; padding: 0; border-radius: 50%; justify-content: center; }
  .ax-agent-ledger__slot .ax-btn span { display: none; }
}
`;
