"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Fold, Icon, Live, Styles, cx, useWidth } from "../lib/core";
import { AgentStyles, Tag, clamp, formatCompact, toneColor } from "../lib/agent";

export type ContextPartItem = { id: string; label: string; tokens: number };
export type ContextPart = {
  id: string;
  label: string;
  /** Leave it out with `items`: their sum counts */
  tokens?: number;
  /** Files or tools that can be removed one by one */
  items?: ContextPartItem[];
  /** Always there: a lock, nothing to remove */
  locked?: boolean;
  /** Shows Compact; a number is the share that stays without `onCompact`, else a fifth */
  compact?: boolean | number;
  color?: string;
};
export type ContextWindowProps = {
  /** They fill the field in this order */
  parts: ContextPart[];
  /** The window's size in tokens */
  limit: number;
  title?: string;
  /** A small tag in the head */
  model?: string;
  modelIcon?: ReactNode;
  /** With it the card shows exactly what you pass; without it the removal lives inside the card */
  onRemoveItem?: (partId: string, itemId: string) => void;
  /** The cells shimmer until the promise settles; without it the part shrinks on its own */
  onCompact?: (partId: string) => void | Promise<void>;
  /** A button in the last row */
  action?: { label: string; onClick: () => void };
  /** Share of the limit from which it warns */
  warnAt?: number;
  /** Number of cells */
  cells?: number;
  /** Cells per row */
  columns?: number;
  /** Extra class on the root */
  className?: string;
};

const PALETTE = ["gray", "purple", "green", "blue", "orange", "pink"];
const size = (n?: number) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, n) : 0);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function ContextWindow({ parts: given, limit: limitProp, title = "Context window", model, modelIcon, onRemoveItem, onCompact, action, warnAt = 0.8, cells: cellsProp = 216, columns: columnsProp = 36, className }: ContextWindowProps) {
  const root = useRef<HTMLDivElement>(null);
  const width = useWidth(root, 360), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [removed, setRemoved] = useState<string[]>([]);
  const [shrunk, setShrunk] = useState<Record<string, { of: number; to: number }>>({});
  const [open, setOpen] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string[]>([]);
  const [busy, setBusy] = useState<string[]>([]);
  const [compacted, setCompacted] = useState<Record<string, number>>({});
  const [check, setCheck] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ part: string; before: number } | null>(null);

  const parts = given.filter((p, i) => given.findIndex((o) => o.id === p.id) === i).map((p, i) => {
    const items = p.items?.filter((x, k) => p.items!.findIndex((o) => o.id === x.id) === k && (onRemoveItem || !removed.includes(`${p.id}\n${x.id}`)));
    const raw = items ? items.filter((x) => !leaving.includes(`${p.id}\n${x.id}`)).reduce((n, x) => n + size(x.tokens), 0) : size(p.tokens);
    const own = shrunk[p.id];
    return { ...p, items, tint: toneColor(p.color ?? PALETTE[i % PALETTE.length]), tokens: own && !onCompact ? own.to + Math.max(0, raw - own.of) : raw };
  });
  const used = parts.reduce((n, p) => n + p.tokens, 0), limit = size(limitProp) || Math.max(1, used), share = used / limit;
  const count = clamp(Math.floor(cellsProp) || 216, 12, 2000), columns = clamp(width < 310 ? Math.min(24, columnsProp) : Math.floor(columnsProp) || 36, 4, 100);
  const field = useMemo(() => {
    const out: number[] = [];
    parts.forEach((p, i) => { const n = p.tokens ? Math.max(1, Math.round((p.tokens / Math.max(limit, used)) * count)) : 0; for (let k = 0; k < n && out.length < count; k++) out.push(i); });
    return Array.from({ length: count }, (_, i) => out[i] ?? -1);
  }, [parts.map((p) => p.tokens).join(), limit, used, count]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = (part: string, item: string, row: HTMLElement | null) => {
    const key = `${part}\n${item}`;
    if (leaving.includes(key)) return;
    const next = row?.nextElementSibling ?? row?.previousElementSibling;
    (next?.querySelector<HTMLElement>("button") ?? root.current?.querySelector<HTMLElement>(`[data-part="${CSS.escape(part)}"]`))?.focus();
    setLeaving((l) => [...l, key]);
    void wait(260).then(() => { if (!alive.current) return; if (onRemoveItem) onRemoveItem(part, item); else setRemoved((r) => [...r, key]); setLeaving((l) => l.filter((x) => x !== key)); });
  };
  const now = useRef(parts);
  now.current = parts;
  const compact = async (p: (typeof parts)[number]) => {
    if (busy.includes(p.id)) return;
    const before = p.tokens;
    setBusy((b) => [...b, p.id]); setSaved(null);
    try {
      if (onCompact) await onCompact(p.id);
      else { await wait(1500); if (alive.current) setShrunk((s) => ({ ...s, [p.id]: { of: size(given.find((x) => x.id === p.id)?.tokens), to: before * clamp(typeof p.compact === "number" ? p.compact : 0.2, 0, 1) } })); }
    } catch { if (alive.current) setBusy((b) => b.filter((x) => x !== p.id)); return; }
    // New numbers from the parent arrive with the next render
    await wait(30);
    if (!alive.current) return;
    setBusy((b) => b.filter((x) => x !== p.id));
    setCompacted((c) => ({ ...c, [p.id]: now.current.find((x) => x.id === p.id)?.tokens ?? 0 }));
    setSaved({ part: p.id, before }); setCheck(p.id);
    await wait(1800);
    if (alive.current) setCheck((c) => (c === p.id ? null : c));
  };
  const canCompact = (p: (typeof parts)[number]) => !!p.compact && p.tokens > 0 && (busy.includes(p.id) || check === p.id || compacted[p.id] === undefined || p.tokens > compacted[p.id] * 1.02);

  const lit = parts.find((p) => p.id === hover), left = Math.max(0, limit - used);
  const less = saved && saved.before - (parts.find((p) => p.id === saved.part)?.tokens ?? 0);
  const caption = busy.length ? "Compacting…" : check && less && less > 0 ? `Saved ${formatCompact(less)} tokens` : share >= 0.95 ? `Full - ${formatCompact(left)} left` : share >= warnAt ? `${formatCompact(left)} left` : "";
  const big = formatCompact(Math.round(lit ? lit.tokens : used));

  return (
    <div ref={root} role="group" aria-label={title} className={cx("ax ax-card ax-context-window", className)} data-narrow={width < 310 || undefined}>
      <Styles id="context-window" css={css} /><AgentStyles />
      <div className="ax-context-window__head"><b className="ax-cut">{title}</b>{model && <Tag className="ax-context-window__model">{modelIcon && <i aria-hidden="true">{modelIcon}</i>}<span className="ax-cut">{model}</span></Tag>}</div>
      <div className="ax-context-window__big"><span aria-hidden="true"><span className="ax-context-window__roll ax-num">{[...big].map((c, i) => <span key={`${big.length - i}${c}`}>{c}</span>)}</span> <span className="ax-muted">{lit ? lit.label : `of ${formatCompact(limit)}`}</span></span><span className="ax-sr">{formatCompact(used)} of {formatCompact(limit)} tokens used</span><Tag tone={share >= 0.95 ? "red" : share >= warnAt ? "amber" : "gray"}><span className="ax-num">{Math.round((lit ? lit.tokens / limit : share) * 100)}%</span></Tag></div>
      <div className="ax-context-window__field" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }} onPointerLeave={() => setHover(null)}>
        {field.map((p, i) => { const part = parts[p]; return <i key={i} data-dim={(lit && part !== lit) || undefined} data-busy={(part && busy.includes(part.id)) || undefined} onPointerEnter={() => setHover(part?.id ?? null)} style={{ background: part?.tint, transitionDelay: `${lit ? 0 : Math.round((i / count) * 420)}ms`, "--i": `${-((i % columns) + Math.floor(i / columns)) * 0.05}s` } as CSSProperties} />; })}
      </div>
      <ul onPointerLeave={() => setHover(null)}>
        {parts.map((p) => {
          const many = !!p.items?.length, shown = many && open.includes(p.id), working = busy.includes(p.id);
          const inner = <><i style={{ background: p.tint }} /><span className="ax-cut" title={p.label}>{p.label}</span>{many && <Icon name="chevron" size={13} />}</>;
          return (
            <li key={p.id} data-dim={(lit && lit !== p) || undefined} onPointerEnter={() => setHover(p.id)}>
              <div className="ax-context-window__row">
                {many ? <button type="button" data-part={p.id} aria-expanded={shown} onClick={() => setOpen(shown ? open.filter((x) => x !== p.id) : [...open, p.id])}>{inner}</button> : <span>{inner}</span>}
                {canCompact(p) && <AxButton className="ax-context-window__compact" data-done={check === p.id || undefined} aria-label={`${check === p.id ? "Compacted" : working ? "Compacting" : "Compact"} ${p.label}`} aria-disabled={working || check === p.id || undefined} onClick={() => { if (check !== p.id) void compact(p); }}>{check === p.id ? <Icon name="check" size={12} strokeWidth={2.600} /> : <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v6M9 6.500l3 3 3-3M12 21v-6M9 17.500l3-3 3 3M4 12h16" /></svg>}<span>{check === p.id ? "Compacted" : "Compact"}</span></AxButton>}
                {p.locked && <svg className="ax-context-window__lock" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" role="img" aria-label="Always there"><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3" /></svg>}
                <span className="ax-num ax-muted">{formatCompact(p.tokens)}</span>
              </div>
              {many && <Fold open={shown}><ul>{p.items!.map((x) => <li key={x.id}><Fold open={!leaving.includes(`${p.id}\n${x.id}`)}><div className="ax-context-window__item"><span className="ax-cut" title={x.label}>{x.label}</span><span className="ax-num ax-muted">{formatCompact(size(x.tokens))}</span>{!p.locked && <AxButton square aria-label={`Remove ${x.label}`} onClick={(e) => remove(p.id, x.id, e.currentTarget.closest("li"))}><Icon name="close" size={12} /></AxButton>}</div></Fold></li>)}</ul></Fold>}
            </li>
          );
        })}
      </ul>
      {!parts.length && <p className="ax-context-window__none ax-muted">Nothing in the context yet</p>}
      {(caption || action) && <div className="ax-context-window__foot"><span key={caption} data-tone={busy.length || check ? undefined : share >= 0.95 ? "full" : "high"} className={cx("ax-num", busy.length > 0 && "ax-shimmer")}>{caption}</span>{action && <AxButton tone="secondary" onClick={action.onClick}>{action.label}</AxButton>}</div>}
      <Live>{caption}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-context-window { width: 100%; max-width: 360px; padding: 13px 14px 10px; }
.ax-context-window b { font-weight: 600; flex: 1; }
.ax-context-window__head, .ax-context-window__big { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ax-context-window .ax-context-window__model { flex: 0 1 auto; min-width: 0; max-width: 60%; }
.ax-context-window[data-narrow] .ax-context-window__model { max-width: 40%; }
.ax-context-window__model i { display: grid; width: 12px; height: 12px; flex: none; }
.ax-context-window__model i > * { max-width: 100%; max-height: 100%; }
.ax-context-window__big { margin: 6px 0 10px; }
.ax-context-window__roll { display: inline-flex; overflow: hidden; vertical-align: bottom; font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; }
.ax-context-window__roll > span { animation: ax-context-window-roll .35s var(--x-ease); }
.ax-context-window__field { display: grid; gap: 2px; margin-bottom: 8px; direction: ltr; }
.ax-context-window__field i { aspect-ratio: 1; border-radius: 22%; background: var(--x-subtle); transition: background-color .25s, opacity .2s; }
.ax-context-window__field i[data-dim] { opacity: .22; }
.ax-context-window__field i[data-busy] { animation: ax-context-window-wave .8s var(--i) ease-in-out infinite alternate; }
.ax-context-window > ul > li { transition: opacity .2s; }
.ax-context-window > ul > li[data-dim] { opacity: .5; }
.ax-context-window__row { display: flex; align-items: center; gap: 8px; height: 30px; }
.ax-context-window__row > :first-child { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; height: 26px; border-radius: 5px; text-align: start; font-weight: 500; }
.ax-context-window__row > :first-child > i { width: 9px; height: 9px; flex: none; border-radius: 3px; }
.ax-context-window__row > button:first-child > svg { flex: none; color: var(--x-muted); transition: transform .25s var(--x-ease); }
.ax-context-window__row > button[aria-expanded="true"] > svg { transform: rotate(180deg); }
.ax-context-window__row > .ax-num, .ax-context-window__item > .ax-num { min-width: 42px; text-align: end; font-size: 12px; }
.ax-context-window__lock { flex: none; color: var(--x-faint); }
.ax .ax-context-window__compact { height: 22px; padding: 0 7px; gap: 4px; border-radius: 6px; background: var(--x-subtle); font-size: 12px; transition: background-color .25s, color .25s; }
.ax .ax-context-window__compact[aria-disabled] { cursor: default; }
.ax .ax-context-window__compact[data-done] { color: color-mix(in srgb, var(--x-green) 75%, var(--x-ink)); background: color-mix(in srgb, var(--x-green) 14%, transparent); animation: ax-context-window-done 1.8s ease forwards; }
.ax-context-window[data-narrow] .ax-context-window__compact > span { display: none; }
.ax-context-window__item { display: flex; align-items: center; gap: 6px; height: 26px; padding-inline-start: 17px; font-size: 12px; }
.ax-context-window__item > .ax-cut { flex: 1; }
.ax .ax-context-window__item .ax-btn { width: 22px; height: 22px; }
.ax-context-window__foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 30px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--x-border); font-size: 12px; font-weight: 500; }
.ax-context-window__foot > span { animation: ax-in .3s var(--x-ease); }
.ax-context-window__foot > .ax-shimmer { animation: ax-shimmer 2s linear infinite; }
.ax-context-window__foot [data-tone="high"] { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
.ax-context-window__foot [data-tone="full"] { color: var(--x-danger); }
@keyframes ax-context-window-roll { from { transform: translateY(70%); opacity: 0; } }
@keyframes ax-context-window-wave { from { opacity: .3; } }
@keyframes ax-context-window-done { 85% { opacity: 1; } to { opacity: 0; } }
@media (pointer: coarse) { .ax-context-window__row { height: 40px; } .ax-context-window__item { height: 38px; } .ax .ax-context-window__compact { height: 32px; } .ax .ax-context-window__item .ax-btn { width: 34px; height: 34px; } }
`;
