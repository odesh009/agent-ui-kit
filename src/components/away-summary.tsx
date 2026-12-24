"use client";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { AxButton, Fold, Icon, Live, Styles, cx, useControllable } from "../lib/core";
import { AgentStyles, useNow } from "../lib/agent";

export type AwayItem = {
  id: string;
  title: string;
  /** Sets the mark, the order and the default action */
  kind: "needs-you" | "failed" | "done";
  /** One line on what happened */
  detail?: string;
  /** The button's label; false leaves the row without one */
  action?: string | false;
};
export type AwaySummaryLabels = {
  title: string;
  /** Behind the title with timeStyle="clock" */
  since: (time: string) => string;
  needsYou: (n: number) => string;
  failed: (n: number) => string;
  done: (n: number) => string;
  decide: string;
  retry: string;
  open: string;
  working: string;
  more: (n: number) => string;
  less: string;
  dismiss: string;
  empty: string;
};
export type AwaySummaryProps = {
  /** When the person left */
  since: Date | number | string;
  items: AwayItem[];
  /** Return a promise and the button works until it settles */
  onAction?: (id: string, item: AwayItem) => void | Promise<unknown>;
  /** "Got it" was pressed */
  onDismiss?: () => void;
  /** Folded into the divider */
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Rows before "Show N more" */
  limit?: number;
  /** 2h 14m, or since 9:40 */
  timeStyle?: "duration" | "clock";
  /** Now; by default the clock, every half minute */
  now?: Date | number;
  /** Every word on it */
  labels?: Partial<AwaySummaryLabels>;
  /** Extra class on the root */
  className?: string;
};

const WORDS: AwaySummaryLabels = {
  title: "While you were away", since: (t) => `since ${t}`, needsYou: (n) => `${n} need${n === 1 ? "s" : ""} you`, failed: (n) => `${n} failed`, done: (n) => `${n} done`,
  decide: "Decide", retry: "Retry", open: "Open", working: "Working…", more: (n) => `Show ${n} more`, less: "Show less", dismiss: "Got it", empty: "Nothing happened",
};
const ORDER = { "needs-you": 0, failed: 1, done: 2 };
const span = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)), h = Math.floor(m / 60); return !Number.isFinite(ms) ? "" : h >= 48 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${m % 60}m` : m ? `${m}m` : "a moment"; };

export function AwaySummary({ since, items: given, onAction, onDismiss, collapsed: collapsedProp, defaultCollapsed = false, onCollapsedChange, limit = 5, timeStyle = "duration", now, labels, className }: AwaySummaryProps) {
  const say = { ...WORDS, ...labels };
  const [folded, setFolded] = useControllable(collapsedProp, defaultCollapsed, onCollapsedChange);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<string[]>([]);
  const [news, setNews] = useState("");
  const clock = useNow(now === undefined, 30_000);
  const root = useRef<HTMLElement>(null);
  const last = useRef<string | null>(null);
  const move = useRef<"divider" | "action" | "new" | null>(null);

  const items = given.filter((x, i) => given.findIndex((o) => o.id === x.id) === i);
  // A row keeps the place it came in with, also once it is resolved
  const ranks = useRef(new Map<string, number>());
  items.forEach((x) => { if (!ranks.current.has(x.id)) ranks.current.set(x.id, ORDER[x.kind] ?? 2); });
  const rows = [...items].sort((a, b) => ranks.current.get(a.id)! - ranks.current.get(b.id)!);
  const count = (kind: AwayItem["kind"]) => items.filter((x) => x.kind === kind).length;
  const counts = [["needs-you", say.needsYou(count("needs-you"))], ["failed", say.failed(count("failed"))], ["done", say.done(count("done"))]].filter(([k]) => count(k as AwayItem["kind"]));
  const left = new Date(since), when = Number.isNaN(+left) ? "" : timeStyle === "clock" ? say.since(`${left.getHours()}:${String(left.getMinutes()).padStart(2, "0")}`) : span(+(now ?? clock) - +left);
  const word = (x: AwayItem) => (x.action === false ? null : x.action ?? { "needs-you": say.decide, failed: say.retry, done: say.open }[x.kind]);

  const kinds = useRef(new Map(items.map((x) => [x.id, x.kind])));
  const signature = items.map((x) => `${x.id}:${x.kind}`).join("\n");
  useEffect(() => {
    const changed = items.filter((x) => kinds.current.has(x.id) && kinds.current.get(x.id) !== x.kind);
    kinds.current = new Map(items.map((x) => [x.id, x.kind]));
    const one = { "needs-you": "needs you", failed: "failed", done: "done" };
    if (changed.length) setNews(`${changed.map((x) => `${x.title}: ${one[x.kind]}`).join(". ")}. ${say.needsYou(count("needs-you"))}`);
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps

  const find = (s: string) => root.current?.querySelector<HTMLElement>(s);
  const act = (id: string | null) => (id ? find(`[data-act="${CSS.escape(id)}"]`) : null);
  const reachable = () => [...(root.current?.querySelectorAll<HTMLElement>("[data-act]") ?? [])].filter((el) => !el.closest("[inert]"));
  // The focus never drops to the page: folding hands it to the divider, a lost button to the next action
  useLayoutEffect(() => {
    const at = document.activeElement, lost = last.current !== null && (!at || at === document.body || (folded && !!at.closest("[inert]") && !!root.current?.contains(at)));
    if (move.current === "divider" || (lost && folded)) find("[data-divider]")?.focus();
    else if (move.current === "action") (act(last.current) ?? reachable()[0] ?? find("[data-dismiss]"))?.focus();
    else if (move.current === "new") (act(rows[limit]?.id) ?? find("[data-more]"))?.focus();
    else if (lost) { const from = rows.findIndex((x) => x.id === last.current); (rows.slice(from + 1).map((x) => act(x.id)).find((el) => el && !el.closest("[inert]")) ?? reachable()[0] ?? find("[data-dismiss]"))?.focus(); }
    move.current = null;
  });
  const fold = (next: boolean) => { move.current = next ? "divider" : "action"; setFolded(next); };
  const press = async (x: AwayItem) => {
    if (busy.includes(x.id)) return;
    const result = onAction?.(x.id, x);
    if (!result || typeof result.then !== "function") return;
    setBusy((b) => [...b, x.id]);
    try { await result; } catch { /* The row stays as it is, to try again */ } finally { setBusy((b) => b.filter((id) => id !== x.id)); }
  };
  const keys = (e: KeyboardEvent) => { if (e.key === "Escape" && !folded) { e.stopPropagation(); fold(true); } };
  const extra = Math.max(0, rows.length - limit);

  return (
    <section ref={root} className={cx("ax ax-away-summary", className)} aria-label={say.title} onKeyDown={keys}
      onFocus={(e) => { last.current = (e.target as HTMLElement).closest<HTMLElement>("[data-act]")?.dataset.act ?? (folded ? last.current : ""); }} onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) last.current = null; }}>
      <Styles id="away-summary" css={css} /><AgentStyles />
      <Fold open={folded}>
        <div className="ax-away-summary__divider"><i /><button type="button" data-divider="" aria-expanded={!folded} onClick={() => fold(false)}><span>{say.title}</span>{when && <span className="ax-num ax-muted" suppressHydrationWarning> · {when}</span>}{count("needs-you") > 0 && <span className="ax-away-summary__need ax-num"> · {say.needsYou(count("needs-you"))}</span>}<Icon name="chevron" size={13} /></button><i /></div>
      </Fold>
      <Fold open={!folded}>
        <div className="ax-away-summary__pad"><div className="ax-card ax-away-summary__card">
          <div className="ax-away-summary__head">
            <h3>{say.title} <span className="ax-num ax-muted" suppressHydrationWarning>{when}</span></h3>
            <p className="ax-num">{counts.map(([k, text]) => <span key={`${k}${text}`} data-kind={k}>{text}</span>)}</p>
          </div>
          {!rows.length && <p className="ax-away-summary__empty ax-muted">{say.empty}</p>}
          <ul>
            {rows.map((x, i) => {
              const label = word(x), working = busy.includes(x.id), shown = i < limit || all;
              return (
                <li key={x.id} aria-hidden={!shown || undefined}><Fold open={shown}>
                  <div className="ax-away-summary__row" data-kind={x.kind}>
                    <span key={x.kind} className="ax-away-summary__mark" aria-hidden="true">{x.kind === "needs-you" ? <i /> : <svg viewBox="0 0 24 24" width="11" height="11"><path pathLength={1} d={x.kind === "done" ? "M5 12.500l4.500 4.500L19 7.500" : "M7 7l10 10M17 7L7 17"} /></svg>}</span>
                    <div><bdi className="ax-cut" title={x.title}>{x.title}</bdi><span className="ax-sr">, {{ "needs-you": "needs you", failed: "failed", done: "done" }[x.kind]}</span>{x.detail && <bdi className="ax-cut ax-muted" title={x.detail}>{x.detail}</bdi>}</div>
                    {label && onAction && <AxButton data-act={x.id} tone={x.kind === "needs-you" ? "primary" : "secondary"} aria-disabled={working || undefined} aria-label={`${working ? say.working : label}: ${x.title}`} onClick={() => press(x)}><span className={cx("ax-cut", working && "ax-away-summary__busy")}>{working ? say.working : label}</span></AxButton>}
                  </div>
                </Fold></li>
              );
            })}
          </ul>
          <div className="ax-away-summary__foot">
            {extra > 0 && <AxButton data-more="" aria-expanded={all} onClick={() => { if (!all) move.current = "new"; setAll(!all); }}>{all ? say.less : say.more(extra)}</AxButton>}
            <AxButton data-dismiss="" aria-expanded={!folded} onClick={() => { fold(true); onDismiss?.(); }}>{say.dismiss}</AxButton>
          </div>
        </div></div>
      </Fold>
      <Live>{news}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-away-summary { width: 100%; max-width: 560px; container-type: inline-size; }
.ax-away-summary__divider { display: flex; align-items: center; gap: 10px; height: 36px; font-size: 12px; }
.ax-away-summary__divider i { flex: 1; min-width: 8px; border-top: 1px solid var(--x-border2); }
.ax-away-summary__divider button { display: flex; align-items: center; min-width: 0; white-space: pre; height: 26px; padding: 0 8px; border-radius: 99px; font-weight: 500; outline-offset: -2px; }
.ax-away-summary__divider button:hover { background: var(--x-subtle); }
.ax-away-summary__divider svg { margin-inline-start: 5px; flex: none; color: var(--x-muted); }
.ax-away-summary__divider button > span:first-child { overflow: hidden; text-overflow: ellipsis; }
.ax-away-summary__need, .ax-away-summary__head [data-kind="needs-you"] { color: color-mix(in srgb, var(--x-amber) 75%, var(--x-ink)); }
.ax-away-summary__pad { padding: 2px 1px 4px; }
.ax-away-summary__card { padding: 4px 0; }
.ax-away-summary__head { display: flex; align-items: baseline; justify-content: space-between; gap: 0 12px; padding: 8px 14px 6px; }
.ax-away-summary__head h3 { font-size: 13px; font-weight: 600; }
.ax-away-summary__head h3 span { font-weight: 400; margin-inline-start: 4px; }
.ax-away-summary__head p { display: flex; gap: 10px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-away-summary__head p span { animation: ax-away-summary-roll .3s var(--x-ease); }
.ax-away-summary__head [data-kind="failed"] { color: var(--x-danger); }
.ax-away-summary__row { display: flex; align-items: center; gap: 10px; height: 48px; padding: 0 14px; border-top: 1px solid var(--x-border); }
.ax-away-summary__row > div { flex: 1; min-width: 0; display: grid; }
.ax-away-summary__row bdi:first-child { font-weight: 500; }
.ax-away-summary__row bdi + .ax-sr + bdi { font-size: 12px; line-height: 17px; }
.ax-away-summary__row .ax-btn { max-width: 40%; }
.ax-away-summary__mark { display: grid; place-items: center; width: 18px; height: 18px; flex: none; border-radius: 50%; animation: ax-away-summary-pop .35s var(--x-ease); --tone: var(--x-green); color: var(--tone); background: color-mix(in srgb, var(--tone) 15%, transparent); }
[data-kind="failed"] > .ax-away-summary__mark { --tone: var(--x-red); }
[data-kind="needs-you"] > .ax-away-summary__mark { --tone: var(--x-amber); }
.ax-away-summary__mark i { width: 8px; height: 8px; border-radius: 50%; background: var(--tone); animation: ax-away-summary-breathe 1.8s ease-in-out infinite alternate; }
.ax-away-summary__mark path { fill: none; stroke: currentColor; stroke-width: 2.8; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; animation: ax-away-summary-draw .4s .1s ease-out both; }
.ax-away-summary__busy { animation: ax-away-summary-breathe .8s ease-in-out infinite alternate; }
.ax-away-summary__foot { display: flex; justify-content: flex-end; gap: 6px; padding: 6px 8px 4px; border-top: 1px solid var(--x-border); }
.ax-away-summary__foot [data-more] { margin-inline-end: auto; }
.ax-away-summary__empty { padding: 4px 14px 12px; font-size: 12px; }
@keyframes ax-away-summary-breathe { from { opacity: .4; } }
@keyframes ax-away-summary-pop { from { transform: scale(.4); opacity: 0; } }
@keyframes ax-away-summary-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-away-summary-roll { from { transform: translateY(60%); opacity: 0; } }
@container (max-width: 420px) { .ax-away-summary__head { display: block; } }
@media (pointer: coarse) { .ax .ax-away-summary__card .ax-btn, .ax-away-summary .ax-btn { height: 36px; } }
`;
