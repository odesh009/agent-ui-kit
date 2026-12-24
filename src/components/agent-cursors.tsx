"use client";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, clamp, formatMoney, roveKeys, toneColor } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useControllable, useLatest, useWidth } from "../lib/core";
import { Popover } from "./popover";
import { SegmentedControl } from "./segmented-control";

export type CursorAgent = {
  id: string;
  name: string;
  /** One shared ink for all when left out */
  color?: string;
  avatar?: ReactNode;
  /** The fill of its face while you follow it */
  tint?: string;
  /** What it has cost so far */
  cost?: number;
};
export type AgentCursor = {
  /** Id of a block, a table cell or a comment */
  block: string;
  /** Character of the block's text */
  at?: number;
  /** Id of a suggestion; at then counts in its insert text */
  in?: string;
  /** Characters selected from at on; on an image, any number holds it */
  select?: number;
  /** Where on an image it is */
  point?: "tl" | "tr" | "bl" | "br" | "center";
  /** On its flag */
  doing?: string;
  typing?: boolean;
};
export type DocBlock = {
  id: string;
  kind?: "title" | "heading" | "paragraph" | "item" | "code" | "image" | "table";
  /** An image's text is its caption */
  text?: string;
  /** Images: share of the page's width, 0-1 */
  width?: number;
  /** Images: width / height */
  ratio?: number;
  float?: "left" | "right";
  loading?: boolean;
  src?: string;
  alt?: string;
  /** Tables: rows of cells, the first one is the header */
  rows?: DocBlock[][];
  /** Cells: shows as a status pill */
  tone?: string;
};
export type DocComment = {
  id: string;
  agent: string;
  block: string;
  /** On a character of the block */
  at?: number;
  /** Along the page, 0-1, when there is no at */
  x?: number;
  /** Moves it down, in px */
  y?: number;
  text: string;
  /** Keeps the window open */
  open?: boolean;
};
export type DocSuggestion = {
  id: string;
  agent: string;
  block: string;
  at: number;
  /** The text it takes out, from at on */
  remove?: string;
  insert?: string;
  note?: string;
};
export type AgentCursorsProps = {
  /** Everyone who can be in the document */
  agents: CursorAgent[];
  /** The document; consecutive items form one list */
  blocks: DocBlock[];
  /** Per agent id, where it is; null or missing means it left */
  cursors?: Record<string, AgentCursor | null | undefined>;
  /** Changes waiting for you */
  suggestions?: DocSuggestion[];
  /** Comment pins on the page */
  comments?: DocComment[];
  onAccept?: (suggestion: DocSuggestion) => void;
  onReject?: (suggestion: DocSuggestion) => void;
  /** Shows "Accept all" when there is more than one suggestion */
  onAcceptAll?: () => void;
  /** The check in a comment's window; remove it from your list */
  onResolveComment?: (comment: DocComment) => void;
  /** Shows a reply field in the window */
  onReply?: (comment: DocComment, text: string) => void;
  /** A fixed page height in px; the rest fades out */
  height?: number;
  /** Tabs above the page; you switch the blocks and agents */
  tabs?: { id: string; label: string }[];
  tab?: string;
  onTabChange?: (id: string) => void;
  /** The agent you follow; the others fade back */
  following?: string | null;
  onFollowingChange?: (id: string | null) => void;
  formatCost?: (amount: number) => string;
  title?: string;
  className?: string;
};

/** Writes a suggestion into its block and moves the others there along; ones that overlapped it are dropped */
export function acceptSuggestion(blocks: DocBlock[], suggestions: DocSuggestion[], id: string) {
  const s = suggestions.find((x) => x.id === id);
  if (!s) return { blocks, suggestions };
  const cut = s.remove?.length ?? 0, end = s.at + cut, shift = (s.insert?.length ?? 0) - cut;
  const write = (b: DocBlock): DocBlock => b.id === s.block ? { ...b, text: (b.text ?? "").slice(0, s.at) + (s.insert ?? "") + (b.text ?? "").slice(end) } : b.rows ? { ...b, rows: b.rows.map((r) => r.map(write)) } : b;
  return {
    blocks: blocks.map(write),
    suggestions: suggestions.filter((x) => x.id !== id && (x.block !== s.block || x.at >= end || x.at + (x.remove?.length ?? 0) <= s.at)).map((x) => (x.block === s.block && x.at >= end ? { ...x, at: x.at + shift } : x)),
  };
}

type Spot = { x: number; y: number; h: number; rects: { x: number; y: number; w: number; h: number }[] };
const INK = "var(--x-ink)";
const NONE: never[] = [];

export function AgentCursors({ agents, blocks, cursors = {}, suggestions = NONE, comments = NONE, onAccept, onReject, onAcceptAll, onResolveComment, onReply, height, tabs, tab, onTabChange, following, onFollowingChange, formatCost = (n) => formatMoney(n), title = "Untitled", className }: AgentCursorsProps) {
  const page = useRef<HTMLDivElement>(null);
  const faces = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const width = useWidth(page);
  const [spots, setSpots] = useState<Record<string, Spot>>({});
  const [face, setFace] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const [follow, setFollow] = useControllable<string | null>(following, null, onFollowingChange);
  const [said, setSaid] = useState("");
  const known = useRef(new Set(suggestions.map((s) => s.id)));
  const leave = useRef<ReturnType<typeof setTimeout>>(undefined);
  const moving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const agent = (id: string) => agents.find((a) => a.id === id);
  const ink = (id: string) => { const c = agent(id)?.color; return c ? toneColor(c) : INK; };
  const total = agents.reduce((sum, a) => sum + (Number.isFinite(a.cost) ? a.cost! : 0), 0);
  const open = suggestions.find((s) => s.id === active);

  // Every position is read from the page itself, so the pointers stay on their letters while the text wraps
  const measure = useLatest(() => {
    const root = page.current;
    if (!root) return;
    const o = root.getBoundingClientRect();
    const rel = (r: DOMRect) => ({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
    const q = (name: string, id: string) => root.querySelector<HTMLElement>(`[data-${name}="${CSS.escape(id)}"]`);
    const letters = (el: HTMLElement, at: number, length: number) => {
      const chunks = el.dataset.off !== undefined ? [el] : [...el.querySelectorAll<HTMLElement>("[data-off]")];
      const rects: ReturnType<typeof rel>[] = [];
      let caret: ReturnType<typeof rel> | undefined;
      for (const c of chunks) {
        const node = c.firstChild, from = +c.dataset.off!, size = node?.textContent?.length ?? 0;
        if (!node || at + length < from || at > from + size) continue;
        const range = document.createRange();
        if (!range.getClientRects) continue;
        const a = clamp(at - from, 0, size), b = clamp(at + length - from, 0, size);
        range.setStart(node, b); range.setEnd(node, b);
        const end = range.getClientRects()[0] ?? range.getBoundingClientRect();
        if (end.height) caret = rel(end as DOMRect);
        if (length && b > a) { range.setStart(node, a); rects.push(...[...range.getClientRects()].map(rel)); }
      }
      return { caret, rects };
    };
    const next: Record<string, Spot> = {};
    const place = (key: string, block: string, at = 0, inside?: string, select = 0, point?: AgentCursor["point"]) => {
      const el = (inside && q("ins", inside)) || q("block", block) || q("comment", block);
      if (!el) return;
      const box = rel((el.querySelector("[data-image]") ?? el).getBoundingClientRect());
      if (el.querySelector("[data-image]")) {
        const x = point === "center" ? 0.5 : point?.endsWith("l") ? 0 : 1, y = point === "center" ? 0.5 : point?.startsWith("t") ? 0 : 1;
        next[key] = { x: box.x + box.w * x, y: box.y + box.h * y, h: 0, rects: [] };
      } else if (el.dataset.comment) next[key] = { x: box.x + box.w - 16, y: box.y + box.h - 14, h: 0, rects: [] };
      else {
        const { caret, rects } = letters(el, at, select);
        next[key] = caret ? { x: caret.x, y: caret.y, h: caret.h, rects } : { x: box.x, y: box.y, h: Math.min(box.h, 20), rects };
      }
    };
    comments.forEach((c) => {
      if (c.at !== undefined) return place(`c:${c.id}`, c.block, c.at);
      const el = q("block", c.block);
      if (el) next[`c:${c.id}`] = { x: clamp(c.x ?? 0.9, 0, 1) * o.width, y: rel(el.getBoundingClientRect()).y, h: 0, rects: [] };
    });
    Object.entries(cursors).forEach(([id, c]) => { if (c && agent(id)) place(`a:${id}`, c.block, c.at, c.in, c.select, c.point); });
    setSpots((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
  });
  useLayoutEffect(() => measure.current(), [blocks, suggestions, cursors, comments, agents, width, measure, spots]);
  useEffect(() => {
    const root = page.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure.current());
    observer.observe(root);
    root.querySelectorAll("[data-image]").forEach((i) => observer.observe(i));
    return () => observer.disconnect();
  }, [measure, blocks]);
  useEffect(() => {
    const fresh = suggestions.filter((s) => !known.current.has(s.id));
    fresh.forEach((s) => known.current.add(s.id));
    const s = fresh[fresh.length - 1];
    if (s) setSaid(`${describe(s)}${s.note ? `. ${s.note}` : ""}`);
  }, [suggestions]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { clearTimeout(leave.current); clearTimeout(moving.current); }, []);

  // An agent that left keeps its last place while it fades out
  const last = useRef<Record<string, { spot: Spot; cursor: AgentCursor }>>({});
  agents.forEach((a) => { const spot = spots[`a:${a.id}`], cursor = cursors[a.id]; if (spot && cursor) last.current[a.id] = { spot, cursor }; });

  const describe = (s: DocSuggestion) => `${agent(s.agent)?.name ?? "Someone"} suggests ${s.remove && s.insert ? `replacing: ${s.remove} with ${s.insert}` : s.remove ? `removing: ${s.remove}` : `adding: ${s.insert ?? ""}`}`;
  const show = (id: string, el: HTMLElement) => { clearTimeout(leave.current); anchor.current = el; setActive(id); };
  const hide = () => { clearTimeout(leave.current); leave.current = setTimeout(() => setActive(null), 220); };
  const jump = useCallback((id: string | undefined) => { clearTimeout(moving.current); moving.current = setTimeout(() => id && page.current?.querySelector<HTMLElement>(`[data-suggestion="${CSS.escape(id)}"]`)?.focus(), 60); }, []);
  const answer = (s: DocSuggestion, act?: (s: DocSuggestion) => void) => {
    const i = suggestions.indexOf(s);
    act?.(s); setActive(null); jump((suggestions[i + 1] ?? suggestions[i - 1])?.id);
  };

  const words = (b: DocBlock): ReactNode => {
    const text = b.text ?? "", out: ReactNode[] = [];
    let from = 0;
    [...suggestions].filter((s) => s.block === b.id).sort((x, y) => x.at - y.at).forEach((s) => {
      const at = clamp(s.at, from, text.length), end = Math.min(text.length, at + (s.remove?.length ?? 0));
      out.push(<span key={`t${from}`} data-off={from}>{text.slice(from, at)}</span>,
        <span key={s.id} role="button" tabIndex={0} aria-haspopup="dialog" aria-expanded={active === s.id} aria-label={describe(s)} data-suggestion={s.id} data-dim={(follow && follow !== s.agent) || undefined} className="ax-agent-cursors__sug" style={{ "--c": ink(s.agent) } as CSSProperties}
          onPointerEnter={(e) => e.pointerType === "mouse" && show(s.id, e.currentTarget)} onPointerLeave={hide} onFocus={(e) => show(s.id, e.currentTarget)} onClick={(e) => show(s.id, e.currentTarget)}
          onKeyDown={(e) => {
            const accept = document.querySelector<HTMLElement>("[data-ax-cursors-window] button");
            if (e.key === "Enter" || e.key === " " ? true : e.key === "Tab" && !e.shiftKey && active === s.id && accept) { e.preventDefault(); show(s.id, e.currentTarget); accept?.focus(); }
          }}>
          {end > at && <del data-off={at}>{text.slice(at, end)}</del>}{s.insert && <ins data-ins={s.id} data-off={0}>{s.insert}</ins>}
        </span>);
      from = end;
    });
    out.push(<span key={`t${from}-end`} data-off={from}>{text.slice(from)}</span>);
    return out;
  };
  const block = (b: DocBlock): ReactNode => {
    const at = { "data-block": b.id };
    if (b.kind === "title") return <h2 key={b.id} {...at}>{words(b)}</h2>;
    if (b.kind === "heading") return <h3 key={b.id} {...at}>{words(b)}</h3>;
    if (b.kind === "code") return <pre key={b.id} {...at}><code>{words(b)}</code></pre>;
    if (b.kind === "table") return (
      <div key={b.id} className="ax-agent-cursors__table"><table><thead><tr>{b.rows?.[0]?.map((c) => <th key={c.id} scope="col" {...{ "data-block": c.id }}>{words(c)}</th>)}</tr></thead>
        <tbody>{b.rows?.slice(1).map((r, i) => <tr key={r[0]?.id ?? i}>{r.map((c) => <td key={c.id} data-block={c.id}>{c.tone ? <Tag tone={c.tone}>{words(c)}</Tag> : words(c)}</td>)}</tr>)}</tbody></table></div>
    );
    if (b.kind === "image") {
      const holder = agents.find((a) => { const c = cursors[a.id]; return c?.block === b.id && c.select; });
      return (
        <figure key={b.id} {...at} data-float={b.float} style={{ width: `${clamp(b.width ?? 1, 0.1, 1) * 100}%` }}>
          <div data-image data-held={!!holder || undefined} data-loading={b.loading || !b.src || undefined} style={{ aspectRatio: b.ratio || 16 / 9, "--c": holder ? ink(holder.id) : undefined } as CSSProperties}>{b.src && !b.loading && <img src={b.src} alt={b.alt ?? b.text ?? ""} />}{holder && [0, 1, 2, 3].map((i) => <i key={i} />)}</div>
          {b.text && <figcaption>{words(b)}</figcaption>}
        </figure>
      );
    }
    return <p key={b.id} {...at}>{words(b)}</p>;
  };
  const groups: DocBlock[][] = [];
  blocks.forEach((b) => { const g = groups[groups.length - 1]; if (b.kind === "item" && g?.[0].kind === "item") g.push(b); else groups.push([b]); });
  const H = height ?? page.current?.offsetHeight ?? 400;

  return (
    <div className={cx("ax ax-card ax-agent-cursors", className)}>
      <Styles id="agent-cursors" css={css} /><AgentStyles />
      <div className="ax-agent-cursors__head">
        <b className="ax-cut" title={title}>{title}</b>
        {suggestions.length > 0 && <span className="ax-num ax-muted ax-agent-cursors__count">{suggestions.length} {suggestions.length === 1 ? "suggestion" : "suggestions"}</span>}
        {total > 0 && <span className="ax-num ax-muted">{formatCost(total)}</span>}
        <div ref={faces} className="ax-agent-cursors__faces" role="group" aria-label="Agents" onKeyDown={roveKeys(faces, "x", setFace)}>
          {agents.map((a, i) => {
            const c = cursors[a.id];
            return (
              <button key={a.id} type="button" data-rove tabIndex={i === Math.min(face, agents.length - 1) ? 0 : -1} onFocus={() => setFace(i)} aria-pressed={follow === a.id} aria-label={`${a.name}${c ? `, ${c.doing ?? "in the document"}` : ", not here"}`} title={`${follow === a.id ? "Stop following" : "Follow"} ${a.name}`} data-in={!!c || undefined}
                style={{ "--c": ink(a.id), "--tint": a.tint } as CSSProperties} onClick={() => setFollow(follow === a.id ? null : a.id)}><span>{a.avatar ?? <PixelMark id={a.id} color={ink(a.id)} size={13} active={!!c} />}</span></button>
            );
          })}
        </div>
        {onAcceptAll && suggestions.length > 1 && <AxButton tone="secondary" onClick={onAcceptAll}>Accept all</AxButton>}
      </div>
      {tabs && tabs.length > 0 && <div className="ax-agent-cursors__tabs"><SegmentedControl kind="tabs" variant="tray" size="sm" aria-label="Documents" options={tabs.map((t) => ({ value: t.id, label: t.label }))} value={tab ?? tabs[0].id} onChange={(id) => onTabChange?.(id)} /></div>}
      <div className="ax-agent-cursors__frame" data-cut={height !== undefined || undefined} style={{ height }}>
        <div ref={page} className="ax-agent-cursors__page">
          <div className="ax-agent-cursors__under" aria-hidden="true">
            {agents.flatMap((a) => (cursors[a.id] && spots[`a:${a.id}`]?.rects || []).map((r, i) => <i key={`${a.id}${i}`} data-dim={(follow && follow !== a.id) || undefined} style={{ left: r.x, top: r.y, width: r.w, height: r.h, background: ink(a.id) }} />))}
          </div>
          <div key={tab} className="ax-agent-cursors__doc">
            {!blocks.length && <p className="ax-muted">This page is still empty</p>}
            {groups.map((g) => (g[0].kind === "item" ? <ul key={g[0].id}>{g.map((b) => <li key={b.id} data-block={b.id}>{words(b)}</li>)}</ul> : <Fragment key={g[0].id}>{block(g[0])}</Fragment>))}
          </div>
          {comments.map((c) => {
            const s = spots[`c:${c.id}`], a = agent(c.agent);
            return s && <Comment key={c.id} comment={c} name={a?.name ?? "Agent"} mark={a?.avatar ?? <PixelMark id={c.agent} color="currentColor" size={12} />} left={s.x + 252 > width} up={s.y + 150 > H && s.y > 130} style={{ left: clamp(s.x, 4, Math.max(4, width - 30)), top: s.y + (s.h ? s.h + 2 : 0) + (c.y ?? 0) }} onResolve={onResolveComment} onReply={onReply} />;
          })}
          <div className="ax-agent-cursors__over" aria-hidden="true">
            {agents.map((a) => {
              const c = cursors[a.id], here = !!c && !!spots[`a:${a.id}`], was = last.current[a.id];
              if (!was) return null;
              const { spot, cursor } = here ? { spot: spots[`a:${a.id}`], cursor: c } : was;
              return (
                <div key={a.id} className="ax-agent-cursors__cursor" data-gone={!here || undefined} data-dim={(follow && follow !== a.id) || undefined} data-typing={cursor.typing || undefined} style={{ transform: `translate(${spot.x}px, ${spot.y}px)`, "--c": ink(a.id) } as CSSProperties}>
                  {spot.h > 0 && <i className="ax-agent-cursors__caret" style={{ height: spot.h }} />}
                  <div className="ax-agent-cursors__pointer" style={{ top: spot.h ? spot.h - 3 : 0 }}>
                    <svg viewBox="0 0 20 20" width="18" height="18"><path d="M3.200 4.600c-.4-1 .5-1.900 1.500-1.500l11.600 4.500c1.100.4 1 2-.1 2.300l-4.600 1.300a1.200 1.200 0 00-.8.800L9.500 16.600c-.3 1.100-1.900 1.200-2.300.1z" /></svg>
                    <span className="ax-agent-cursors__flag"><b>{a.name}</b>{cursor.doing && <span key={cursor.doing}>{cursor.doing}</span>}{Number.isFinite(a.cost) && <em className="ax-num">{formatCost(a.cost!)}</em>}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {open && (
        <Popover open onClose={() => setActive(null)} anchor={anchor} focusOnOpen={false} width={236} unstyled aria-label={describe(open)} className="ax-agent-cursors__window" data-ax-cursors-window="" onPointerEnter={() => clearTimeout(leave.current)} onPointerLeave={hide}>
          <div><span className="ax-agent-cursors__by">{agent(open.agent)?.avatar ?? <PixelMark id={open.agent} color={ink(open.agent)} size={14} />}<b className="ax-cut">{agent(open.agent)?.name ?? "Agent"}</b></span>
            <p>{open.note ?? (open.remove && open.insert ? "Suggests a change" : open.remove ? "Suggests to remove this" : "Suggests to add this")}</p>
            <div className="ax-agent-cursors__acts"><AxButton tone="primary" onClick={() => answer(open, onAccept)}>Accept</AxButton><AxButton tone="secondary" onClick={() => answer(open, onReject)}
              onKeyDown={(e) => { const next = suggestions[suggestions.indexOf(open) + 1]; if (e.key === "Tab" && !e.shiftKey && next) { e.preventDefault(); jump(next.id); } }}>Reject</AxButton></div></div>
        </Popover>
      )}
      <Live>{said}</Live>
    </div>
  );
}

function Comment({ comment, name, mark, left, up, style, onResolve, onReply }: { comment: DocComment; name: string; mark: ReactNode; left: boolean; up: boolean; style: CSSProperties; onResolve?: (c: DocComment) => void; onReply?: (c: DocComment, text: string) => void }) {
  const [text, setText] = useState("");
  return (
    <div className="ax-agent-cursors__comment" role="group" aria-label={`Comment by ${name}: ${comment.text}`} tabIndex={0} data-comment={comment.id} data-open={comment.open || undefined} data-left={left || undefined} data-up={up || undefined} style={style}>
      <div>
        <span className="ax-agent-cursors__mark">{mark}</span>
        <div className="ax-agent-cursors__note">
          <div><b className="ax-cut">{name}</b>{onResolve && <button type="button" aria-label="Resolve comment" onClick={() => onResolve(comment)}><Icon name="check" size={12} strokeWidth={2.5} /></button>}</div>
          <p>{comment.text}</p>
          {onReply && <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) onReply(comment, text.trim()); setText(""); }}><input aria-label={`Reply to ${name}`} placeholder="Reply" value={text} onChange={(e) => setText(e.target.value)} /></form>}
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-agent-cursors { --flag: var(--ui-acu-flag, #1d1d20); --on-flag: #f7f7f8; --edge: var(--ui-acu-edge, linear-gradient(90deg, #f26bb5, #5b8cff)); width: 100%; container-type: inline-size; overflow: hidden; }
:where(.dark, [data-theme="dark"]) .ax-agent-cursors { --flag: var(--ui-acu-flag, #f1f1f3); --on-flag: #1a1a1c; }
.ax-agent-cursors__head { display: flex; align-items: center; gap: 12px; min-height: 46px; padding: 0 10px 0 14px; border-bottom: 1px solid var(--x-border); font-size: 12px; }
.ax-agent-cursors__head > b { flex: 1; font-size: 13px; font-weight: 600; }
.ax-agent-cursors__head > span { white-space: nowrap; }
.ax-agent-cursors__faces { display: flex; gap: 4px; }
.ax-agent-cursors__faces button { position: relative; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--x-subtle); transition: background-color .2s, opacity .2s; }
.ax-agent-cursors__faces button:not([data-in]) { opacity: .5; }
.ax-agent-cursors__faces button[aria-pressed="true"] { background: var(--tint, color-mix(in srgb, var(--c) 18%, var(--x-surface))); box-shadow: 0 0 0 1.5px var(--c); }
.ax-agent-cursors__faces button[data-in]::before { content: ""; position: absolute; inset: 0; border-radius: 50%; padding: 1.5px; background: conic-gradient(transparent 30%, var(--c)); mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); animation: ax-spin 1.6s linear infinite; }
.ax-agent-cursors__faces span { display: grid; width: 14px; height: 14px; place-items: center; }
.ax-agent-cursors__tabs { padding: 8px 12px 0; }
.ax-agent-cursors__frame { position: relative; }
.ax-agent-cursors__frame[data-cut] { overflow: hidden; mask-image: linear-gradient(#000 calc(100% - 56px), transparent); }
.ax-agent-cursors__page { position: relative; padding: 26px 40px 44px; font-size: 14px; line-height: 24px; }
.ax-agent-cursors__doc { position: relative; animation: ax-in .3s var(--x-ease) backwards; }
.ax-agent-cursors__doc::after { content: ""; display: table; clear: both; }
.ax-agent-cursors__doc h2 { font-size: 24px; line-height: 32px; font-weight: 650; letter-spacing: -.015em; margin-bottom: 10px; }
.ax-agent-cursors__doc h3 { font-size: 15px; font-weight: 600; margin: 18px 0 4px; }
.ax-agent-cursors__doc :is(p, ul, pre, .ax-agent-cursors__table) { margin-bottom: 10px; }
.ax-agent-cursors__doc li { position: relative; padding-left: 18px; }
.ax-agent-cursors__doc li::before { content: ""; position: absolute; left: 4px; top: 10px; width: 4px; height: 4px; border-radius: 50%; background: var(--x-muted); }
.ax-agent-cursors__doc pre { padding: 10px 12px; border-radius: var(--x-r); background: var(--x-subtle); font: 12px/20px var(--x-mono); white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 0; }
.ax-agent-cursors__doc pre code { font: inherit; }
.ax-agent-cursors__doc figure { max-width: 100%; margin-bottom: 12px; transition: width .4s var(--x-ease); }
.ax-agent-cursors__doc figure[data-float="right"] { float: right; margin: 4px 0 10px 18px; }
.ax-agent-cursors__doc figure[data-float="left"] { float: left; margin: 4px 18px 10px 0; }
.ax-agent-cursors__doc figcaption { font-size: 12px; line-height: 18px; margin-top: 4px; color: var(--x-muted); }
.ax-agent-cursors__doc [data-image] { position: relative; border-radius: var(--x-r); background: var(--x-subtle); }
.ax-agent-cursors__doc [data-image][data-loading] { background: linear-gradient(100deg, var(--x-subtle) 40%, var(--x-border) 50%, var(--x-subtle) 60%) 0 0 / 300% 100%; animation: ax-agent-cursors-load 1.8s linear infinite; }
.ax-agent-cursors__doc [data-image] img { width: 100%; height: 100%; object-fit: cover; border-radius: inherit; display: block; animation: ax-agent-cursors-fade .5s; }
.ax-agent-cursors__doc [data-held] { box-shadow: 0 0 0 1.5px var(--c); }
.ax-agent-cursors__doc [data-held] > i { position: absolute; width: 8px; height: 8px; background: var(--x-surface); border: 1.5px solid var(--c); border-radius: 2px; left: -4px; top: -4px; }
.ax-agent-cursors__doc [data-held] > i:nth-of-type(even) { left: calc(100% - 4px); }
.ax-agent-cursors__doc [data-held] > i:nth-of-type(n+3) { top: calc(100% - 4px); }
.ax-agent-cursors__table { overflow-x: auto; }
.ax-agent-cursors__table table { width: 100%; border-collapse: collapse; font-size: 13px; }
.ax-agent-cursors__table :is(th, td) { padding: 5px 10px 5px 0; text-align: left; border-bottom: 1px solid var(--x-border); }
.ax-agent-cursors__table th { font-weight: 500; font-size: 12px; color: var(--x-muted); }
.ax-agent-cursors__table tbody tr { animation: ax-in .36s var(--x-ease) backwards; }
.ax-agent-cursors__sug { cursor: pointer; border-radius: 3px; background: color-mix(in srgb, var(--c) 9%, transparent); animation: ax-agent-cursors-fade .4s; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.ax-agent-cursors__sug:is(:hover, [aria-expanded="true"]) { background: color-mix(in srgb, var(--c) 18%, transparent); }
.ax-agent-cursors__sug del { color: color-mix(in srgb, var(--c) 60%, var(--x-muted)); text-decoration-color: var(--c); }
.ax-agent-cursors__sug ins { color: color-mix(in srgb, var(--c) 80%, var(--x-ink)); text-decoration-color: var(--c); text-underline-offset: 3px; }
.ax-agent-cursors [data-dim] { opacity: .25; }
.ax-agent-cursors :is(.ax-agent-cursors__under, .ax-agent-cursors__over) { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.ax-agent-cursors__under i { position: absolute; border-radius: 2px; opacity: .16; animation: ax-agent-cursors-fade .3s; }
.ax-agent-cursors .ax-agent-cursors__under i[data-dim] { opacity: .05; }
.ax-agent-cursors__over { z-index: 3; }
.ax-agent-cursors__cursor { position: absolute; left: 0; top: 0; transition: transform .5s var(--x-ease), opacity .25s; }
.ax-agent-cursors__cursor[data-typing] { transition: transform .08s linear, opacity .25s; }
.ax-agent-cursors .ax-agent-cursors__cursor[data-gone] { opacity: 0; }
.ax-agent-cursors__caret { position: absolute; left: -1px; width: 2px; border-radius: 1px; background: var(--c); animation: ax-agent-cursors-blink 1.1s steps(1) infinite; }
.ax-agent-cursors__cursor[data-typing] .ax-agent-cursors__caret { animation: none; }
.ax-agent-cursors__pointer { position: absolute; left: 1px; animation: ax-agent-cursors-pop .3s var(--x-ease) backwards; }
.ax-agent-cursors__pointer svg { display: block; overflow: visible; fill: var(--c); stroke: var(--x-surface); stroke-width: 1.5; filter: drop-shadow(0 1px 2px rgb(0 0 0 / .25)); }
.ax-agent-cursors__flag { position: absolute; left: 14px; top: 13px; display: flex; align-items: center; gap: 6px; height: 24px; padding: 0 9px; border-radius: 8px; white-space: nowrap; font-size: 12px; line-height: 1; color: var(--on-flag); background: linear-gradient(var(--flag), var(--flag)) padding-box, var(--edge) border-box; background: linear-gradient(var(--flag), var(--flag)) 0 0 / 100% calc(100% - 2px) no-repeat, var(--edge); overflow: hidden; box-shadow: 0 3px 10px -3px rgb(0 0 0 / .3); }
.ax-agent-cursors__flag b { font-weight: 550; }
.ax-agent-cursors__flag > span { opacity: .75; animation: ax-agent-cursors-slide .35s var(--x-ease); }
.ax-agent-cursors__flag em { font-style: normal; font-size: 11px; opacity: .75; }
.ax-agent-cursors__comment { position: absolute; z-index: 2; width: 26px; height: 26px; border-radius: 13px; }
.ax-agent-cursors__comment:is(:hover, :focus-within, [data-open]) { z-index: 4; }
.ax-agent-cursors__comment > div { position: absolute; left: 0; top: 0; width: 26px; height: 26px; overflow: hidden; border-radius: 13px; color: var(--on-flag); background: linear-gradient(var(--flag), var(--flag)) 0 0 / 100% calc(100% - 2px) no-repeat, var(--edge); box-shadow: 0 4px 14px -4px rgb(0 0 0 / .35); interpolate-size: allow-keywords; transition: width .3s var(--x-ease), height .3s var(--x-ease), border-radius .3s; }
.ax-agent-cursors__comment[data-left] > div { left: auto; right: 0; }
.ax-agent-cursors__comment[data-up] > div { top: auto; bottom: 0; }
.ax-agent-cursors__comment:is(:hover, :focus-within, [data-open]) > div { width: 230px; height: auto; border-radius: 12px; }
.ax-agent-cursors__mark { position: absolute; left: 6px; top: 6px; display: grid; place-items: center; width: 14px; height: 14px; }
.ax-agent-cursors__note { width: 230px; padding: 4px 8px 9px 28px; font-size: 12px; line-height: 18px; opacity: 0; visibility: hidden; transition: opacity .2s, visibility .2s; }
.ax-agent-cursors__comment:is(:hover, :focus-within, [data-open]) .ax-agent-cursors__note { opacity: 1; visibility: visible; }
.ax-agent-cursors__note > div { display: flex; align-items: center; justify-content: space-between; height: 20px; }
.ax-agent-cursors__note b { font-weight: 600; }
.ax-agent-cursors__note button { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: color-mix(in srgb, var(--on-flag) 16%, transparent); }
.ax-agent-cursors__note input { width: 100%; margin-top: 6px; padding: 3px 8px; border-radius: 6px; background: color-mix(in srgb, var(--on-flag) 12%, transparent); }
.ax-agent-cursors__note input::placeholder { color: color-mix(in srgb, var(--on-flag) 60%, transparent); }
.ax-agent-cursors__window { padding: 10px; border: 0; border-radius: var(--x-rl); background: var(--x-overlay); color: var(--x-ink); box-shadow: var(--x-pop); font-size: 13px; line-height: 19px; }
.ax-agent-cursors__by { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.ax-agent-cursors__by b { font-weight: 550; }
.ax-agent-cursors__window p { margin: 4px 0 8px !important; }
.ax-agent-cursors__acts { display: flex; gap: 6px; }
@keyframes ax-agent-cursors-load { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes ax-agent-cursors-fade { from { opacity: 0; } }
@keyframes ax-agent-cursors-blink { 50% { opacity: 0; } }
@keyframes ax-agent-cursors-pop { from { transform: scale(.5); opacity: 0; } }
@keyframes ax-agent-cursors-slide { from { opacity: 0; transform: translateX(-6px); } }
@container (max-width: 520px) { .ax-agent-cursors__page { padding: 18px 16px 48px; } .ax-agent-cursors__count { display: none; } }
`;
