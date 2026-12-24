"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Icon, Styles, cx, useControllable, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, Tag, clamp, formatCompact } from "../lib/agent";
import { DropdownMenu } from "./dropdown-menu";
import { Popover } from "./popover";
import { SegmentedControl } from "./segmented-control";

export type ContextBlock = {
  id: string;
  label: string;
  kind: "system" | "tools" | "memory" | "file" | "chat" | "result" | "summary";
  tokens: number;
  /** One line in its card */
  detail?: string;
  icon?: ReactNode;
  /** Listed in its card */
  items?: { label: string; icon?: ReactNode }[];
};
export type ContextAgent = { id: string; name: string; limit?: number; color?: string };
export type ContextMapCompaction = {
  /** The blocks just before the last compaction */
  before: ContextBlock[];
  /** Ids that went into the summary */
  summarized?: string[];
  /** Ids that were dropped; the rest was kept */
  dropped?: string[];
  /** Id of the summary block */
  summary?: string;
};
export type ContextMapProps = {
  /** In the order the tiles should sit: stable parts first */
  blocks: ContextBlock[];
  /** The window's size in tokens */
  limit: number;
  model?: string;
  modelIcon?: ReactNode;
  /** Agents to switch between; an agent's limit replaces `limit` */
  agents?: ContextAgent[];
  agent?: string;
  onAgentChange?: (id: string) => void;
  /** Adds Before | After and a line under the map; null keeps that line as "not compacted yet" */
  compaction?: ContextMapCompaction | null;
  view?: "before" | "after";
  onViewChange?: (view: "before" | "after") => void;
  /** A short status in the bar */
  status?: string;
  /** A tile was clicked; null for the free space */
  onSelect?: (block: ContextBlock | null) => void;
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const KINDS: Record<ContextBlock["kind"], { name: string; color: string }> = {
  system: { name: "System", color: "var(--x-faint)" }, tools: { name: "Tools", color: "var(--x-purple)" }, memory: { name: "Memory", color: "var(--aui-teal, #14a3a3)" }, file: { name: "File", color: "var(--x-green)" },
  chat: { name: "Chat", color: "var(--x-blue)" }, result: { name: "Tool result", color: "var(--x-amber)" }, summary: { name: "Summary", color: "var(--aui-pink, #e0559b)" },
};
const FREE = "\u0000free";
const size = (n: number) => (Number.isFinite(n) ? Math.max(0, n) : 0);
type Rect = { x: number; y: number; w: number; h: number };
/** Halves the list where the weights balance, along the longer side: the order stays, the tiles stay near square */
function tile(list: { id: string; n: number }[], box: Rect, out: Record<string, Rect> = {}) {
  if (list.length === 1) out[list[0].id] = box;
  if (list.length < 2) return out;
  const total = list.reduce((s, x) => s + x.n, 0) || 1;
  let cut = 1, sum = 0, best = Infinity;
  for (let i = 1, run = list[0].n; i < list.length; run += list[i++].n) if (Math.abs(run - total / 2) < best) { best = Math.abs(run - total / 2); cut = i; sum = run; }
  const part = sum / total, wide = box.w >= box.h * 1.1;
  tile(list.slice(0, cut), wide ? { ...box, w: box.w * part } : { ...box, h: box.h * part }, out);
  return tile(list.slice(cut), wide ? { ...box, x: box.x + box.w * part, w: box.w * (1 - part) } : { ...box, y: box.y + box.h * part, h: box.h * (1 - part) }, out);
}

export function ContextMap({ blocks: given, limit: limitProp, model, modelIcon, agents = [], agent: agentProp, onAgentChange, compaction, view: viewProp, onViewChange, status, onSelect, title = "Context", className }: ContextMapProps) {
  const area = useRef<HTMLDivElement>(null), anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(area, 560), height = width < 450 ? 220 : 280;
  const [agentId, setAgent] = useControllable(agentProp, agents[0]?.id ?? "", onAgentChange);
  const [view, setView] = useControllable<"before" | "after">(viewProp, "after", onViewChange);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const agent = agents.find((a) => a.id === agentId) ?? agents[0];
  const back = !!compaction && view === "before";
  const source = back ? compaction!.before : given;
  const blocks = source.filter((b, i) => source.findIndex((o) => o.id === b.id) === i);
  const used = blocks.reduce((n, b) => n + size(b.tokens), 0), limit = size(agent?.limit ?? limitProp) || Math.max(1, used), free = Math.max(0, limit - used), share = used / limit;
  const rects = tile([...blocks.map((b) => ({ id: b.id, n: size(b.tokens) })), { id: FREE, n: free }].filter((x) => x.n > 0), { x: 0, y: 0, w: width, h: height });

  // Parts that left shrink into the middle of where they were
  const last = useRef<{ blocks: ContextBlock[]; rects: Record<string, Rect> }>({ blocks, rects });
  const [ghosts, setGhosts] = useState<{ block: ContextBlock; rect: Rect }[]>([]);
  const ids = blocks.filter((b) => rects[b.id]).map((b) => b.id).join("\n");
  useLayoutEffect(() => {
    const gone = last.current.blocks.filter((b) => last.current.rects[b.id] && !rects[b.id]).map((block) => ({ block, rect: last.current.rects[block.id] }));
    if (!gone.length) return;
    setGhosts(gone);
    const timer = setTimeout(() => setGhosts([]), 450);
    return () => { clearTimeout(timer); setGhosts([]); };
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { last.current = { blocks, rects }; });

  const id = pinned && rects[pinned] ? pinned : hover && rects[hover] ? hover : null;
  const shown = blocks.find((b) => b.id === id);
  const names = (list: string[] = []) => list.map((x) => compaction!.before.find((b) => b.id === x)).filter((b): b is ContextBlock => !!b);
  const gone = compaction ? names(compaction.summarized) : [], dropped = compaction ? names(compaction.dropped) : [], was = compaction?.before.reduce((n, b) => n + size(b.tokens), 0) ?? 0;
  const fate = (b: ContextBlock) => (!compaction ? null : compaction.summarized?.includes(b.id) ? "Summarized" : compaction.dropped?.includes(b.id) ? "Dropped" : compaction.summary === b.id ? "Made by the compaction" : "Kept");
  const line = compaction === undefined ? null : compaction === null ? "Not compacted yet" : `${gone.length} summarized, ${dropped.length} dropped - ${formatCompact(was)} to ${formatCompact(given.reduce((n, b) => n + size(b.tokens), 0))}`;
  const place = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h });

  return (
    <section className={cx("ax ax-card ax-context-map", className)} aria-label={title}>
      <Styles id="context-map" css={css} /><AgentStyles />
      <div className="ax-context-map__head">
        {agents.length > 1 ? <DropdownMenu title="Agents" items={agents.map((a) => ({ label: a.name, checked: a.id === agent?.id, icon: <PixelMark id={a.id} color={a.color} size={16} />, onSelect: () => setAgent(a.id) }))} trigger={({ triggerProps }) => <button type="button" {...triggerProps} aria-label={`Agent: ${agent?.name}`}><PixelMark id={agent!.id} color={agent!.color} size={16} /><b className="ax-cut">{agent!.name}</b><Icon name="chevron" size={13} /></button>} /> : <b className="ax-cut">{agent?.name ?? title}</b>}
        {model && <span className="ax-context-map__model ax-muted">{modelIcon && <i aria-hidden="true">{modelIcon}</i>}<span className="ax-cut">{model}</span></span>}
        <Tag><span className="ax-num">{formatCompact(limit)}</span></Tag>
        {status && <span className="ax-context-map__status ax-shimmer" role="status">{status}</span>}
        <span className="ax-context-map__used ax-num" data-warn={share >= 0.95 ? "full" : share >= 0.8 ? "high" : undefined}><span className="ax-context-map__shine">{formatCompact(used)}</span> <span className="ax-muted">used</span> <b>{Math.round(share * 100)}%</b></span>
        {compaction && <SegmentedControl size="sm" variant="tray" aria-label="Side of the compaction" value={view} onChange={setView} options={[{ value: "before", label: "Before" }, { value: "after", label: "After" }]} />}
      </div>
      <div ref={area} className="ax-context-map__area" style={{ height }} onPointerLeave={() => setHover(null)}>
        <ul aria-label={title}>
          {blocks.map((b) => {
            const r = rects[b.id];
            if (!r) return null;
            const room = r.w > 62 && r.h > 30;
            return (
              <li key={b.id} style={{ ...place(r), "--tint": (KINDS[b.kind] ?? KINDS.system).color } as CSSProperties}>
                <button type="button" aria-expanded={pinned === b.id} aria-label={`${b.label}, ${(KINDS[b.kind] ?? KINDS.system).name}, ${formatCompact(size(b.tokens))} tokens`} onPointerEnter={(e) => { if (e.pointerType !== "touch") { if (!pinned) anchor.current = e.currentTarget; setHover(b.id); } }} onFocus={(e) => { if (!pinned && e.currentTarget.matches(":focus-visible")) { anchor.current = e.currentTarget; setHover(b.id); } }} onBlur={() => setHover(null)}
                  onClick={(e) => { anchor.current = e.currentTarget; const next = pinned === b.id ? null : b.id; setPinned(next); if (!next) setHover(null); onSelect?.(b); }}>
                  {room && <><span>{b.icon && <i aria-hidden="true">{b.icon}</i>}<span className="ax-cut">{b.label}</span></span>{r.h > 46 && <small className="ax-num">{formatCompact(size(b.tokens))}</small>}</>}
                </button>
              </li>
            );
          })}
          {rects[FREE] && <li className="ax-context-map__free" style={place(rects[FREE])}><button type="button" aria-label={`Free, ${formatCompact(free)} tokens`} onClick={() => { setPinned(null); onSelect?.(null); }}>{rects[FREE].w > 62 && rects[FREE].h > 30 && <><span className="ax-cut">Free</span>{rects[FREE].h > 46 && <small className="ax-num">{formatCompact(free)}</small>}</>}</button></li>}
        </ul>
        {ghosts.filter((g) => !rects[g.block.id]).map((g) => <i key={g.block.id} className="ax-context-map__ghost" style={{ ...place(g.rect), "--tint": (KINDS[g.block.kind] ?? KINDS.system).color } as CSSProperties} />)}
      </div>
      {line !== null && <p className="ax-context-map__line ax-num ax-muted"><span key={line}>{line}</span></p>}
      {shown && (
        <Popover key={`${shown.id}${id === pinned}`} open onClose={() => { setPinned(null); setHover(null); }} anchor={anchor as RefObject<HTMLElement>} side="top" width={236} aria-label={shown.label} style={id === pinned ? undefined : { pointerEvents: "none" }}>
          <div className="ax-context-map__card" style={{ "--tint": (KINDS[shown.kind] ?? KINDS.system).color } as CSSProperties}>
            <p><i /><b className="ax-cut">{shown.label}</b></p>
            <p className="ax-muted">{(KINDS[shown.kind] ?? KINDS.system).name}{fate(shown) && ` · ${fate(shown)}`}</p>
            <p className="ax-num">{formatCompact(size(shown.tokens))} tokens<span className="ax-muted">{((size(shown.tokens) / limit) * 100).toFixed(1)}%</span></p>
            {shown.detail && <p className="ax-muted">{shown.detail}</p>}
            {!!shown.items?.length && <ul>{shown.items.map((x, i) => <li key={i}>{x.icon && <i aria-hidden="true">{x.icon}</i>}<span className="ax-cut">{x.label}</span></li>)}</ul>}
          </div>
        </Popover>
      )}
    </section>
  );
}

const css = /* css */ `
.ax-context-map { width: 100%; container-type: inline-size; padding: 10px 12px 12px; }
.ax-context-map b { font-weight: 600; }
.ax-context-map__head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 9px; min-height: 30px; margin-bottom: 9px; padding-inline-start: 2px; }
.ax-context-map__head button[aria-haspopup] { display: flex; align-items: center; gap: 7px; max-width: 200px; height: 28px; padding: 0 7px; margin-inline-start: -7px; border-radius: 7px; }
.ax-context-map__head button[aria-haspopup]:is(:hover, [aria-expanded="true"]) { background: var(--x-subtle); }
.ax-context-map__model { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: 12px; }
.ax-context-map__model i { display: grid; width: 14px; height: 14px; }
.ax-context-map__model i > * { max-width: 100%; max-height: 100%; }
.ax-context-map__status { font-size: 12px; }
.ax-context-map__used { margin-inline-start: auto; font-size: 12px; white-space: nowrap; }
.ax-context-map__used[data-warn="high"] b { color: color-mix(in srgb, var(--x-amber) 80%, var(--x-ink)); }
.ax-context-map__used[data-warn="full"] b { color: var(--x-danger); }
.ax-context-map__shine { font-weight: 600; color: transparent; background: linear-gradient(90deg, var(--x-ink) 40%, var(--x-faint) 50%, var(--x-ink) 60%) 100% 0 / 250% 100%; background-clip: text; -webkit-background-clip: text; animation: ax-context-map-shine 3.2s linear infinite; }
.ax-context-map__area { position: relative; direction: ltr; overflow: hidden; margin: -1.5px; }
.ax-context-map__area li, .ax-context-map__ghost { position: absolute; padding: 1.5px; transition: left .5s var(--x-ease), top .5s var(--x-ease), width .5s var(--x-ease), height .5s var(--x-ease); animation: ax-context-map-in .45s ease backwards; }
.ax-context-map__area button { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; width: 100%; height: 100%; padding: 6px 8px; border-radius: min(7px, 20%); overflow: hidden; background: color-mix(in srgb, var(--tint) 17%, var(--x-surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tint) 28%, transparent); color: color-mix(in srgb, var(--tint) 45%, var(--x-ink)); font-size: 12px; line-height: 17px; text-align: start; transition: background-color .15s; outline-offset: -2px; }
.ax-context-map__area button:not(:has(*)) { padding: 0; }
.ax-context-map__area button:is(:hover, [aria-expanded="true"]) { background: color-mix(in srgb, var(--tint) 28%, var(--x-surface)); }
.ax-context-map__area button[aria-expanded="true"] { box-shadow: inset 0 0 0 1.5px var(--tint); }
.ax-context-map__area button > span { display: flex; align-items: center; gap: 5px; max-width: 100%; font-weight: 500; }
.ax-context-map__area button > span > i { width: 14px; height: 14px; flex: none; }
.ax-context-map__area button small { font-size: 11.5px; opacity: .8; }
.ax-context-map__area .ax-context-map__free button { --tint: transparent; background: none; box-shadow: none; border: 1px dashed var(--x-border2); color: var(--x-muted); }
.ax-context-map__area .ax-context-map__free button:hover { background: var(--x-subtle); }
.ax-context-map__ghost { border-radius: 7px; background: color-mix(in srgb, var(--tint) 22%, var(--x-surface)); background-clip: content-box; pointer-events: none; animation: ax-context-map-out .45s var(--x-ease) forwards; }
.ax-context-map__line { height: 17px; margin-top: 10px; padding-inline-start: 2px; overflow: hidden; font-size: 12px; line-height: 17px; }
.ax-context-map__line span { display: block; animation: ax-context-map-roll .4s var(--x-ease); }
.ax-context-map__card { display: grid; gap: 4px; font-size: 12px; }
.ax-context-map__card p { display: flex; align-items: center; gap: 7px; }
.ax-context-map__card b { font-size: 13px; font-weight: 600; }
.ax-context-map__card p > i { width: 9px; height: 9px; flex: none; border-radius: 3px; background: var(--tint); }
.ax-context-map__card .ax-num { justify-content: space-between; font-weight: 500; }
.ax-context-map__card .ax-num span { font-weight: 400; }
.ax-context-map__card ul { margin-top: 3px; padding-top: 5px; border-top: 1px solid var(--x-border); max-height: 160px; overflow-y: auto; }
.ax-context-map__card li { display: flex; align-items: center; gap: 6px; line-height: 21px; }
.ax-context-map__card li i { width: 14px; height: 14px; flex: none; }
@keyframes ax-context-map-in { from { opacity: 0; } }
@keyframes ax-context-map-out { to { opacity: 0; transform: scale(0); } }
@keyframes ax-context-map-roll { from { transform: translateY(100%); } }
@keyframes ax-context-map-shine { from { background-position: 100% 0; } to { background-position: -65% 0; } }
@container (max-width: 480px) { .ax-context-map__used { order: 9; flex: 1 0 100%; margin: 0; } .ax-context-map__head > :last-child:not(.ax-context-map__used) { margin-inline-start: auto; } }
@media (prefers-reduced-motion: reduce) { .ax-context-map__area li { transition: none; } .ax-context-map__shine { color: inherit; } }
`;
