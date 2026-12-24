"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, formatMoney, roveKeys } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx } from "../lib/core";

export type PromptTurn = {
  id: string;
  prompt: string;
  /** The turn it follows. A turn whose parent already has a later one is an edit and starts a new version */
  parent?: string;
  status?: "writing" | "done" | "failed" | "stopped";
  /** Files its answer wrote or changed; a name ending in "/" is a folder */
  files?: string[];
  cost?: number;
};
export type PromptHistoryProps = {
  /** Every turn in the order it was asked, versions you left included */
  turns: PromptTurn[];
  /** Id of the turn you're on; the last one by default */
  head?: string;
  /** A prompt was edited: add a turn with the same parent and the new text. Without it there is no Edit */
  onEdit?: (turn: PromptTurn, prompt: string) => void;
  /** A version left behind was opened: move head to its last turn. Without it there is no Open */
  onOpen?: (turn: PromptTurn) => void;
  /** Shows the edit box on a turn with this text, without taking focus */
  draft?: { id: string; text: string } | null;
  /** The agent that answers */
  agent?: { id: string; name: string };
  /** What the chat is about, next to the title */
  chat?: string;
  /** Your own logo for a file; return nothing to keep the built-in one */
  fileIcon?: (name: string) => ReactNode;
  /** Formats each cost and the total */
  formatCost?: (amount: number) => string;
  title?: string;
  className?: string;
};

const ROW = 42;
type Row = { turn: PromptTurn; from: number; lane: number; version: number };

/** Lanes from parent links: the first child keeps its parent's lane, every later one opens a new lane */
function layout(turns: PromptTurn[]) {
  const index = new Map<string, number>();
  const children = new Map<number, number>();
  const rows: Row[] = [];
  let lanes = 0;
  turns.forEach((turn, i) => {
    const from = turn.parent !== undefined ? index.get(turn.parent) ?? -1 : -1;
    const version = (children.get(from) ?? 0) + 1;
    children.set(from, version);
    rows.push({ turn, from, version, lane: version === 1 && from >= 0 ? rows[from].lane : lanes++ });
    if (!index.has(turn.id)) index.set(turn.id, i);
  });
  return { rows, index, lanes: Math.max(1, lanes) };
}

export function PromptHistory({ turns, head, onEdit, onOpen, draft, agent = { id: "assistant", name: "Assistant" }, chat, fileIcon, formatCost = formatMoney, title = "Prompt history", className }: PromptHistoryProps) {
  const { rows, index, lanes } = useMemo(() => layout(turns), [turns]);
  const [focus, setFocus] = useState<number | null>(null);
  const [editing, setEditing] = useState<{ i: number; text: string } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  // Only turns that arrive later animate in
  const known = useRef(new Set(turns.map((t) => t.id)));
  const sent = useRef(0);

  const at = (head !== undefined ? index.get(head) : undefined) ?? rows.length - 1;
  const path = new Set<number>();
  for (let i = at; i >= 0; i = rows[i].from) path.add(i);
  const stop = Math.min(focus ?? at, rows.length - 1);
  const drafted = draft ? index.get(draft.id) : undefined;
  const gap = Math.min(16, 80 / lanes);
  const x = (lane: number) => 14 + lane * gap;
  const y = (i: number) => i * ROW + ROW / 2;
  const button = (i: number) => list.current?.querySelector<HTMLElement>(`[data-row="${i}"]`);
  const versions = rows.filter((r) => r.version > 1).length + 1;
  const total = turns.reduce((sum, t) => sum + (Number.isFinite(t.cost) ? t.cost! : 0), 0);
  const count = `${turns.length} prompt${turns.length === 1 ? "" : "s"}`;

  useEffect(() => {
    const el = list.current;
    if (!el || el.scrollHeight <= el.clientHeight) return;
    const top = at * ROW;
    if (top < el.scrollTop || top + ROW > el.scrollTop + el.clientHeight) el.scrollTo({ top: top - el.clientHeight / 2, behavior: "smooth" });
  }, [at, rows.length]);
  // The new version takes the focus once it is there
  useEffect(() => {
    if (!sent.current || turns.length <= sent.current) return;
    sent.current = 0;
    button(turns.length - 1)?.focus();
  }, [turns.length]);

  const close = (i: number) => { setEditing(null); requestAnimationFrame(() => button(i)?.focus()); };
  const send = (row: Row, text: string) => {
    if (!text.trim() || text.trim() === row.turn.prompt.trim()) return;
    sent.current = turns.length;
    onEdit?.(row.turn, text.trim());
    setEditing(null);
  };

  return (
    <section className={cx("ax ax-card ax-prompt-history", className)} aria-label={chat ? `${title}: ${chat}` : title}>
      <Styles id="prompt-history" css={css} /><AgentStyles />
      <header>
        <b>{title}</b>{chat && <span className="ax-muted ax-cut ax-prompt-history__chat" title={chat}>{chat}</span>}
        <span className="ax-num ax-muted ax-prompt-history__count">{count}{versions > 1 && <span className="ax-prompt-history__versions"> · {versions} versions</span>}</span>
        {total > 0 && <span className="ax-num">{formatCost(total)}</span>}
        <Live>{`${count}${versions > 1 ? `, ${versions} versions` : ""}`}</Live>
      </header>
      {!rows.length && <p className="ax-prompt-history__empty">Prompts show up here once you ask something.</p>}
      <ol ref={list} style={{ "--rail": `${x(lanes - 1) + 16}px` } as CSSProperties} onKeyDown={roveKeys(list, "y")} aria-label="Prompts">
        <svg className="ax-prompt-history__rail" width={x(lanes - 1) + 16} height={rows.length * ROW} aria-hidden="true">
          {/* The way to where you are goes on top */}
          {rows.map((r, i) => ({ r, i })).filter(({ r }) => r.from >= 0).sort((a, b) => +path.has(a.i) - +path.has(b.i)).map(({ r, i }) => {
            const [x1, y1, x2] = [x(rows[r.from].lane), y(r.from), x(r.lane)];
            const d = x1 === x2 ? `M${x1} ${y1}V${y(i)}` : `M${x1} ${y1}C${x1} ${y1 + ROW * 0.6} ${x2} ${y1 + ROW * 0.4} ${x2} ${y1 + ROW}V${y(i)}`;
            return <path key={`${r.turn.id}-${i}`} d={d} pathLength={1} data-on={path.has(i) || undefined} data-new={!known.current.has(r.turn.id) || undefined} />;
          })}
          {rows.map((r, i) => <circle key={`${r.turn.id}-${i}`} cx={x(r.lane)} cy={y(i)} r={i === at ? 5 : 3.5} data-on={path.has(i) || undefined} data-head={i === at || undefined} data-new={!known.current.has(r.turn.id) || undefined} />)}
        </svg>
        {rows.map((row, i) => {
          const { turn, version } = row;
          const left = !path.has(i);
          const act = left ? onOpen && (() => onOpen(turn)) : onEdit && (() => setEditing({ i, text: turn.prompt }));
          const box = editing?.i === i ? editing.text : drafted === i ? draft!.text : null;
          const files = turn.files ?? [];
          const status = turn.status ?? "done";
          const text = turn.prompt.trim() || "Empty prompt";
          return (
            <li key={`${turn.id}-${i}`} data-left={left || undefined} data-new={!known.current.has(turn.id) || undefined}>
              {box !== null ? (
                <form className="ax-prompt-history__edit" onSubmit={(e) => { e.preventDefault(); send(row, box); }}>
                  <input aria-label={`Edit prompt ${i + 1}`} value={box} autoFocus={editing?.i === i} onChange={(e) => setEditing({ i, text: e.target.value })}
                    onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(i); } }} />
                  {editing?.i === i && <AxButton square aria-label="Cancel" onClick={() => close(i)}><Icon name="close" size={14} /></AxButton>}
                  <AxButton type="submit" tone="primary" disabled={!box.trim() || box.trim() === turn.prompt.trim()}>Send</AxButton>
                </form>
              ) : (
                <button type="button" className="ax-prompt-history__row" data-rove data-row={i} tabIndex={i === stop ? 0 : -1} onFocus={() => setFocus(i)} aria-disabled={!act || undefined} aria-current={i === at || undefined} onClick={act}
                  aria-label={[text, version > 1 && `version ${version}`, status === "done" ? "answered" : status, files.length && `files: ${files.join(", ")}`, Number.isFinite(turn.cost) && formatCost(turn.cost!), left ? `a version you left${onOpen ? ", open it" : ""}` : onEdit && "edit"].filter(Boolean).join(", ")}>
                  <span className={cx("ax-cut ax-prompt-history__text", status === "writing" && "ax-shimmer")} data-empty={!turn.prompt.trim() || undefined} title={text}>{text}</span>
                  {act && <span className="ax-prompt-history__act">{left ? "Open" : <Icon name="pencil" size={13} />}</span>}
                  {version > 1 && <span className="ax-prompt-history__v ax-num">v{version}</span>}
                  {status === "failed" && <Tag tone="red">Failed</Tag>}
                  {status === "stopped" && <span className="ax-muted ax-prompt-history__note">Stopped</span>}
                  <span className="ax-prompt-history__answer" title={`${agent.name}${files.length ? `: ${files.join(", ")}` : ""}`}>
                    <PixelMark id={`${agent.id}-${turn.id}`} color="blue" size={14} active={status === "writing"} />
                    {files.length > 0 && <span className="ax-prompt-history__files" data-busy={status === "writing" || undefined}>
                      {fileIcon?.(files[0]) || <FileLogo name={files[0]} />}<FileName name={files[0]} />{files.length > 1 && <span className="ax-num ax-muted">+{files.length - 1}</span>}
                    </span>}
                  </span>
                  <span className="ax-num ax-muted ax-prompt-history__cost">{Number.isFinite(turn.cost) ? formatCost(turn.cost!) : ""}</span>
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Shortens before the extension, so ".docx" stays in view */
function FileName({ name }: { name: string }) {
  const cut = name.endsWith("/") ? name.length : Math.max(0, name.lastIndexOf("."));
  return <span className="ax-prompt-history__name"><span className="ax-cut">{name.slice(0, cut || undefined)}</span>{cut > 0 && name.slice(cut)}</span>;
}
const LOGOS: Record<string, [string, string]> = {
  doc: ["W", "var(--x-blue)"], docx: ["W", "var(--x-blue)"], xls: ["X", "var(--x-green)"], xlsx: ["X", "var(--x-green)"], csv: ["X", "var(--x-green)"],
  ppt: ["P", "var(--x-amber)"], pptx: ["P", "var(--x-amber)"], pdf: ["A", "var(--x-red)"], fig: ["F", "var(--x-purple)"],
};
function FileLogo({ name }: { name: string }) {
  const logo = LOGOS[name.split(".").pop()!.toLowerCase()];
  if (name.endsWith("/")) return <Icon name="folder" size={14} />;
  return logo ? <i style={{ "--tint": logo[1] } as CSSProperties} aria-hidden="true">{logo[0]}</i> : <Icon name="file" size={14} />;
}

const css = /* css */ `
.ax-prompt-history { width: 100%; container-type: inline-size; overflow: hidden; --link: var(--ui-prhc-link, var(--x-blue)); --dim: var(--ui-prhc-dim, .5); }
.ax-prompt-history header { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 14px; border-bottom: 1px solid var(--x-border); white-space: nowrap; }
.ax-prompt-history header b { font-weight: 600; }
.ax-prompt-history__count { margin-left: auto; font-size: 12px; }
.ax-prompt-history__empty { padding: 28px 14px; text-align: center; color: var(--x-muted); }
.ax-prompt-history ol { scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; position: relative; max-height: ${ROW * 14}px; overflow: hidden auto; }
.ax-prompt-history__rail { position: absolute; left: 0; top: 0; z-index: 1; pointer-events: none; }
.ax-prompt-history__rail path { fill: none; stroke: var(--x-border2); stroke-width: 1.5; transition: stroke .3s; }
.ax-prompt-history__rail path[data-on] { stroke: var(--link); }
.ax-prompt-history__rail path[data-new] { stroke-dasharray: 1; animation: ax-prompt-history-draw .4s var(--x-ease) backwards; }
.ax-prompt-history__rail circle { fill: var(--x-surface); stroke: var(--x-border2); stroke-width: 1.5; transition: r .3s var(--x-ease), stroke .3s, fill .3s; transform-box: fill-box; transform-origin: center; }
.ax-prompt-history__rail circle[data-on] { stroke: var(--link); }
.ax-prompt-history__rail circle[data-head] { fill: var(--link); }
.ax-prompt-history__rail circle[data-new] { animation: ax-prompt-history-pop .35s var(--x-ease) .15s backwards; }
.ax-prompt-history li { height: ${ROW}px; padding: 3px 6px 3px var(--rail); }
.ax-prompt-history li[data-new] { animation: ax-prompt-history-row .35s var(--x-ease); }
.ax-prompt-history__row { display: flex; align-items: center; gap: 8px; width: 100%; height: 100%; padding: 0 8px; border-radius: var(--x-r); transition: background-color .15s; }
.ax-prompt-history__row:is(:hover, :focus-visible) { background: var(--x-subtle); }
.ax-prompt-history__row[aria-disabled] { cursor: default; }
.ax-prompt-history li[data-left] .ax-prompt-history__row > * { opacity: var(--dim); transition: opacity .25s; }
.ax-prompt-history li[data-left] .ax-prompt-history__row:is(:hover, :focus-visible) > * { opacity: .9; }
.ax-prompt-history__text { font-weight: 500; }
.ax-prompt-history__text[data-empty] { color: var(--x-faint); font-style: italic; }
.ax-prompt-history__act { display: inline-flex; color: var(--x-muted); font-size: 12px; opacity: 0; transform: translateX(-4px); transition: opacity .15s, transform .2s var(--x-ease); }
.ax-prompt-history .ax-prompt-history__row:not(:hover, :focus-visible) > .ax-prompt-history__act { opacity: 0; }
.ax-prompt-history__row:is(:hover, :focus-visible) > .ax-prompt-history__act { opacity: 1; transform: none; }
.ax-prompt-history__v { font-size: 11px; line-height: 16px; padding: 0 5px; border-radius: 4px; box-shadow: inset 0 0 0 1px var(--x-border2); color: var(--x-muted); flex: none; }
.ax-prompt-history__note { font-size: 12px; }
.ax-prompt-history__answer { display: flex; align-items: center; gap: 7px; margin-left: auto; min-width: 0; flex: 0 1 auto; }
.ax-prompt-history__files { position: relative; display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 7px 0 5px; min-width: 0; border-radius: var(--x-rs); box-shadow: inset 0 0 0 1px var(--x-border); font-size: 12px; overflow: hidden; }
.ax-prompt-history__files > svg { flex: none; color: var(--x-muted); }
.ax-prompt-history__files i { display: grid; place-items: center; flex: none; width: 14px; height: 14px; border-radius: 3px; background: var(--tint); color: var(--x-surface); font: 700 9px/1 var(--aui-font, sans-serif); }
.ax-prompt-history__files[data-busy]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--link) 22%, transparent) 50%, transparent 70%); transform: translateX(-100%); animation: ax-prompt-history-sweep 1.6s ease-in-out infinite; }
.ax-prompt-history__name { display: flex; min-width: 0; max-width: 130px; }
.ax-prompt-history__cost { width: 42px; text-align: right; font-size: 12px; flex: none; }
.ax-prompt-history__edit { display: flex; align-items: center; gap: 4px; height: 100%; padding: 0 4px 0 10px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: 0 0 0 1.5px var(--link); margin-right: 2px; }
.ax-prompt-history__edit input { flex: 1; }
@keyframes ax-prompt-history-draw { from { stroke-dashoffset: 1; } }
@keyframes ax-prompt-history-pop { from { transform: scale(0); } }
@keyframes ax-prompt-history-row { from { height: 0; opacity: 0; transform: translateY(8px); } }
@keyframes ax-prompt-history-sweep { to { transform: translateX(100%); } }
@container (max-width: 520px) {
  .ax-prompt-history__chat, .ax-prompt-history__versions, .ax-prompt-history__name, .ax-prompt-history__cost, .ax-prompt-history__row:not(:hover, :focus-visible) > .ax-prompt-history__act { display: none; }
  .ax-prompt-history__answer { flex: none; } .ax-prompt-history__text { min-width: 40px; }
}
`;
