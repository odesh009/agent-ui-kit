"use client";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AgentStyles, Tag, clamp } from "../lib/agent";
import { AxButton, Icon, Live, Styles, cx, useWidth } from "../lib/core";

export type Cause = {
  id: string;
  title: string;
  /** A small mark before the title, e.g. the logo of the tool it's about */
  icon?: ReactNode;
  /** The files it touches */
  files?: string[];
  /** For its children: "or" – one of them is enough, "and" – they only cause it together */
  gate?: "or" | "and";
  /** A confirmed one without children is a root cause */
  status?: "open" | "checking" | "ruled-out" | "confirmed";
  /** Why it was ruled out or confirmed, in a sentence */
  verdict?: string;
  /** The proof; `kind` is its label, `content` is shown as code */
  evidence?: { kind: string; source?: string; content: string };
  /** When it was checked, in ms since the investigation started */
  at?: number;
  /** The hypotheses under it */
  children?: Cause[];
};
export type RootCauseTreeProps = {
  /** The failure on top; `detail` is a short line next to its badge */
  failure: Cause & { detail?: string };
  /** Fix it or Retry from here was pressed on a root cause; without it the evidence is read only */
  onAction?: (cause: Cause, action: "fix" | "retry") => void;
  /** Formats when a cause was checked */
  formatTime?: (ms: number) => string;
  title?: string;
  className?: string;
};

const H = 54, LEVEL = 100, GAP = 12, MIN = 124, MAX = 216;
type Node = { cause: Cause; key: string; up: number; depth: number; kids: number[]; slot: number };
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const WORDS = { open: "Open", checking: "Checking", "ruled-out": "Ruled out", confirmed: "Confirmed" };

/** Depth first. `slot` is the place in card widths: subtrees move together until they touch on some level, parents sit in the middle */
function flatten(root: Cause) {
  const nodes: Node[] = [];
  const shift = (i: number, by: number) => { nodes[i].slot += by; nodes[i].kids.forEach((k) => shift(k, by)); };
  // Returns the leftmost and rightmost slot per level under a node
  const visit = (cause: Cause, up: number, depth: number): [number, number][] => {
    const at = nodes.length;
    const node: Node = { cause, key: `${at}-${cause.id}`, up, depth, kids: [], slot: 0 };
    nodes.push(node);
    const edge: [number, number][] = [];
    for (const child of cause.children ?? []) {
      const kid = nodes.length, own = visit(child, at, depth + 1);
      node.kids.push(kid);
      const by = edge.length ? Math.max(...own.slice(0, edge.length).map(([l], d) => edge[d][1] - l + 1)) : 0;
      shift(kid, by);
      own.forEach(([l, r], d) => (edge[d] = [edge[d]?.[0] ?? l + by, r + by]));
    }
    if (node.kids.length) node.slot = (nodes[node.kids[0]].slot + nodes[node.kids.at(-1)!].slot) / 2;
    return [[node.slot, node.slot], ...edge];
  };
  const edges = visit(root, -1, 0);
  const min = Math.min(...edges.map(([l]) => l));
  nodes.forEach((n) => (n.slot -= min));
  return { nodes, span: Math.max(...edges.map(([, r]) => r)) - min + 1, depth: edges.length - 1 };
}

export function RootCauseTree({ failure, onAction, formatTime = clock, title = "Root cause", className }: RootCauseTreeProps) {
  const { nodes, span, depth } = useMemo(() => flatten(failure), [failure]);
  const box = useRef<HTMLDivElement>(null);
  const tree = useRef<HTMLDivElement>(null);
  const width = useWidth(box, 640);
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState(0);
  const uid = useId();

  const isRoot = (n: Node) => n.up >= 0 && n.cause.status === "confirmed" && !n.cause.children?.length;
  const roots = nodes.filter(isRoot);
  // Steps from the cause up, so the way draws itself upwards
  const way = new Map<number, number>();
  for (const r of roots) for (let i = nodes.indexOf(r), step = 0; i >= 0; i = nodes[i].up, step++) way.set(i, Math.min(step, way.get(i) ?? step));
  const settled = roots.length > 0;
  const active = nodes.findLast((n) => n.cause.status === "checking") ?? roots[0] ?? nodes[0];
  const at = Math.max(0, nodes.findIndex((n) => n.cause.id === picked));
  const shown = picked !== null && nodes.some((n) => n.cause.id === picked) ? nodes[at] : active;
  const stop = Math.min(focus, nodes.length - 1);

  const wide = width / span - GAP >= MIN || span === 1;
  const longest = Math.max(...nodes.slice(1).map((n) => n.cause.title.length * 7 + (n.cause.icon ? 58 : 38)), MIN);
  const w = clamp(Math.max(Math.min(longest, MAX), 0), MIN, width / span - GAP);
  const pitch = Math.min((width - w) / Math.max(1, span - 1), w + 40);
  const left = (width - (pitch * (span - 1) + w)) / 2;
  const cx0 = (n: Node) => left + n.slot * pitch + w / 2;
  const top = (n: Node) => n.depth * LEVEL;
  const topW = Math.min(width, Math.max(w, failure.title.length * 7.2 + 40, 170));
  const xOf = (n: Node) => (n.up < 0 ? clamp(cx0(n), topW / 2, width - topW / 2) : cx0(n));

  const go = (i: number | undefined) => { if (i !== undefined && nodes[i]) tree.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.focus(); };
  const keys = (e: KeyboardEvent, i: number) => {
    const n = nodes[i];
    const row = nodes.map((_, j) => j).filter((j) => nodes[j].depth === n.depth).sort((a, b) => nodes[a].slot - nodes[b].slot);
    const beside = (step: number) => row[row.indexOf(i) + step];
    const to: Record<string, number | undefined> = wide
      ? { ArrowUp: n.up, ArrowDown: n.kids[0], ArrowLeft: beside(-1), ArrowRight: beside(1), Home: 0, End: nodes.length - 1 }
      : { ArrowUp: i - 1, ArrowDown: i + 1, ArrowLeft: n.up, ArrowRight: n.kids[0], Home: 0, End: nodes.length - 1 };
    if (!(e.key in to)) return;
    e.preventDefault();
    go(to[e.key]);
  };

  const word = (n: Node) => (n.up < 0 ? "Failed" : isRoot(n) ? "Root cause" : WORDS[n.cause.status ?? "open"]);
  const glyph = (n: Node) => (n.up < 0 ? <Icon name="alert" size={14} /> : isRoot(n) ? <Icon name="target" size={14} /> : n.cause.status === "confirmed" ? <Icon name="check" size={14} strokeWidth={2.4} /> : n.cause.status === "ruled-out" ? <Icon name="close" size={14} /> : <i className="ax-root-cause-tree__ring" />);
  const gate = (n: Node) => (n.kids.length > 1 ? (n.cause.gate === "and" ? "and" : "or") : null);
  const height = depth * LEVEL + H;

  return (
    <section className={cx("ax ax-card ax-root-cause-tree", className)} aria-label={title} onKeyDown={(e) => {
      if (e.key !== "Escape" || picked === null) return;
      e.stopPropagation();
      if (!tree.current?.contains(document.activeElement)) go(at);
      setPicked(null);
    }}>
      <Styles id="root-cause-tree" css={css} /><AgentStyles />
      <header><b>{title}</b><span className="ax-muted ax-num">{settled ? `${roots.length} found` : "Looking"} · {nodes.slice(1).filter((n) => n.cause.status === "ruled-out" || n.cause.status === "confirmed").length} of {nodes.length - 1} checked</span></header>
      <div ref={box} className="ax-root-cause-tree__box">
        <div ref={tree} role="tree" aria-label={`Causes of ${failure.title}`} data-wide={wide || undefined} data-settled={settled || undefined} style={wide ? { height } : undefined}>
          {wide && <svg width={width} height={height} aria-hidden="true">
            {nodes.map((n, i) => {
              if (n.up < 0) return null;
              const p = nodes[n.up], [x1, y1, x2, y2] = [xOf(p), top(p) + H, xOf(n), top(n)], mid = y1 + 23, r = Math.min(8, Math.abs(x2 - x1) / 2), s = Math.sign(x2 - x1);
              const d = Math.abs(x2 - x1) < 1 ? `M${x2} ${y2}V${y1}` : `M${x2} ${y2}V${mid + r}Q${x2} ${mid} ${x2 - s * r} ${mid}H${x1 + s * r}Q${x1} ${mid} ${x1} ${mid - r}V${y1}`;
              return <g key={n.key}><path d={d} data-out={n.cause.status === "ruled-out" || undefined} />{way.has(i) && <path className="ax-root-cause-tree__way" d={d} pathLength={1} style={{ animationDelay: `${way.get(i)! * 0.35}s` }} />}</g>;
            })}
          </svg>}
          {nodes.map((n, i) => {
            const files = n.cause.files ?? [], g = gate(n), out = n.cause.status === "ruled-out", on = shown === n;
            const place: CSSProperties = wide ? { left: xOf(n) - (n.up < 0 ? topW : w) / 2, top: top(n), width: n.up < 0 ? topW : w, height: H } : { marginLeft: n.depth * 16 };
            return (
              <div key={n.key} role="treeitem" data-i={i} tabIndex={i === stop ? 0 : -1} aria-level={n.depth + 1} aria-selected={on} aria-expanded={n.kids.length ? true : undefined} aria-controls={`${uid}e`}
                aria-label={[n.cause.title, n.up < 0 && failure.detail, word(n), g && (g === "and" ? "caused by all of the ones below together" : "caused by any of the ones below")].filter(Boolean).join(", ")}
                className="ax-root-cause-tree__card" data-status={n.up < 0 ? "failed" : isRoot(n) ? "root" : n.cause.status ?? "open"} data-way={way.has(i) || undefined} data-dim={(settled && !way.has(i)) || undefined} data-on={on || undefined} style={{ ...place, "--step": way.get(i) } as CSSProperties}
                onClick={(e) => { e.currentTarget.focus(); setPicked(picked === n.cause.id ? null : n.cause.id); }} onFocus={() => setFocus(i)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPicked(picked === n.cause.id ? null : n.cause.id); } else keys(e, i); }}>
                <span className="ax-root-cause-tree__title">{n.cause.icon && <span className="ax-root-cause-tree__icon" data-out={out || undefined}>{n.cause.icon}</span>}<span className={cx("ax-cut", n.cause.status === "checking" && "ax-shimmer")} title={n.cause.title}>{n.cause.title}</span></span>
                <span className="ax-root-cause-tree__state">{glyph(n)}<span>{word(n)}</span>{n.up < 0 && failure.detail && <span className="ax-muted ax-cut">{failure.detail}</span>}
                  {!wide && g && <em>{g === "and" ? "All of" : "Any of"}</em>}
                  {files.length > 0 && <code className="ax-cut" title={files.join("\n")}>{files[0].split("/").pop()}</code>}{files.length > 1 && <span className="ax-num ax-muted">+{files.length - 1}</span>}
                </span>
              </div>
            );
          })}
          {wide && nodes.map((n, i) => gate(n) && <span key={`g${n.key}`} className="ax-root-cause-tree__gate" aria-hidden="true" data-way={(way.has(i) && settled) || undefined} title={gate(n) === "and" ? "They only cause it together" : "One of them is enough"} style={{ left: xOf(n), top: top(n) + H + 23 }}>{gate(n)}</span>)}
        </div>
      </div>
      <Evidence id={`${uid}e`} cause={shown.cause} word={word(shown)} tone={shown.up < 0 ? "red" : shown.cause.status === "confirmed" ? "blue" : "gray"} root={isRoot(shown)} onAction={onAction} formatTime={formatTime} />
      <Live>{`${shown.cause.title}: ${word(shown)}. ${shown.cause.verdict ?? ""}`}</Live>
    </section>
  );
}

/** Eases to the height of what's in it */
function Evidence({ id, cause, word, tone, root, onAction, formatTime }: { id: string; cause: Cause; word: string; tone: string; root: boolean; onAction?: RootCauseTreeProps["onAction"]; formatTime: (ms: number) => string }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const el = inner.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const lines = cause.evidence?.content.split("\n") ?? [];
  return (
    <div className="ax-root-cause-tree__evidence" id={id} role="region" aria-label={`Evidence for ${cause.title}`} style={{ height }}>
      <div ref={inner}>
        <div key={cause.id} className="ax-in">
          <div className="ax-root-cause-tree__head"><b>{cause.title}</b><Tag tone={tone}>{word}</Tag>{Number.isFinite(cause.at) && <span className="ax-num ax-muted">{formatTime(cause.at!)}</span>}</div>
          <p className="ax-muted">{cause.verdict ?? (cause.status === "checking" ? "Checking this now." : cause.evidence || cause.files?.length ? "" : cause.children?.length ? "Look at what's below it." : "Not checked yet.")}</p>
          {cause.evidence && <figure><figcaption><b>{cause.evidence.kind}</b>{cause.evidence.source && <span className="ax-cut" title={cause.evidence.source}>{cause.evidence.source}</span>}</figcaption>
            <pre tabIndex={0} aria-label={`${cause.evidence.kind}, scrolls`}>{lines.map((line, i) => <span key={i} data-line={/^\+(?!\+)/.test(line) ? "+" : /^-(?!-)/.test(line) ? "-" : undefined}>{line || " "}{"\n"}</span>)}</pre></figure>}
          {!!cause.files?.length && <ul>{cause.files.map((f, i) => <li key={i}><Icon name="file" size={13} /><code>{f}</code></li>)}</ul>}
          {root && onAction && <div className="ax-root-cause-tree__actions"><AxButton tone="primary" onClick={() => onAction(cause, "fix")}>Fix it</AxButton><AxButton tone="secondary" onClick={() => onAction(cause, "retry")}><Icon name="refresh" size={14} /> Retry from here</AxButton></div>}
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-root-cause-tree { width: 100%; --way: var(--ui-rctc-path, var(--x-blue)); --dim: var(--ui-rctc-dim, .5); overflow: hidden; }
.ax-root-cause-tree header { display: flex; justify-content: space-between; gap: 10px; padding: 11px 14px 4px; } .ax-root-cause-tree header b { font-weight: 600; } .ax-root-cause-tree header span { font-size: 12px; }
.ax-root-cause-tree__box { margin: 8px 14px 16px; }
.ax-root-cause-tree [role="tree"] { position: relative; display: grid; gap: 6px; } .ax-root-cause-tree [data-wide] { display: block; }
.ax-root-cause-tree__box svg:not([viewBox]) { position: absolute; inset: 0; }
.ax-root-cause-tree__box path { fill: none; } .ax-root-cause-tree g > path { stroke: var(--x-border2); stroke-width: 1.25; } .ax-root-cause-tree g > path[data-out] { stroke-dasharray: 3 3; }
.ax-root-cause-tree g > .ax-root-cause-tree__way { stroke: var(--way); stroke-width: 2; stroke-dasharray: 1; animation: ax-root-cause-tree-draw .4s var(--x-ease) backwards; }
.ax-root-cause-tree__card { display: flex; flex-direction: column; justify-content: center; gap: 2px; height: ${H}px; padding: 0 11px; min-width: 0; border-radius: 9px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 1px 2px color-mix(in srgb, var(--x-ink) 5%, transparent); cursor: pointer; transition: box-shadow .2s, opacity .3s, background-color .2s; }
[data-wide] > .ax-root-cause-tree__card { position: absolute; }
.ax-root-cause-tree__card:hover { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-root-cause-tree__card[data-on] { background: var(--x-subtle); }
.ax-root-cause-tree__card[data-status="ruled-out"] { box-shadow: 0 0 0 1px var(--x-border); color: var(--x-muted); } .ax-root-cause-tree__card[data-dim]:not(:hover, :focus-visible, [data-on]) > * { opacity: var(--dim); }
.ax-root-cause-tree__card[data-way] { box-shadow: 0 0 0 1.5px var(--way); transition-delay: calc(var(--step) * .35s); } .ax-root-cause-tree__card[data-status="failed"] { box-shadow: 0 0 0 1.5px var(--x-red); transition-delay: 0s; }
.ax-root-cause-tree__title { display: flex; align-items: center; gap: 6px; min-width: 0; font-weight: 500; line-height: 18px; }
.ax-root-cause-tree__icon { display: inline-grid; place-items: center; width: 15px; height: 15px; flex: none; } .ax-root-cause-tree__icon[data-out] { filter: grayscale(1); }
.ax-root-cause-tree__state { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: 12px; line-height: 17px; color: var(--x-muted); white-space: nowrap; } .ax-root-cause-tree__state svg { flex: none; }
[data-status="failed"] .ax-root-cause-tree__state { color: var(--x-danger); } :is([data-status="root"], [data-status="confirmed"]) .ax-root-cause-tree__state { color: var(--way); }
.ax-root-cause-tree__state code { margin-left: auto; padding: 0 5px; border-radius: 4px; background: var(--x-subtle); color: var(--x-muted); font: 10.5px/16px var(--x-mono); } [data-on] .ax-root-cause-tree__state code { background: var(--x-surface); }
.ax-root-cause-tree__state em { font-style: normal; font-size: 11px; line-height: 15px; padding: 0 5px; border-radius: 4px; box-shadow: inset 0 0 0 1px var(--x-border2); color: var(--x-muted); }
.ax-root-cause-tree__ring { width: 9px; height: 9px; margin: 0 2px; border-radius: 50%; border: 1.5px solid var(--x-border2); } [data-status="checking"] .ax-root-cause-tree__ring { border-color: var(--way) transparent var(--way) var(--way); animation: ax-spin .9s linear infinite; }
.ax-root-cause-tree__gate { position: absolute; transform: translate(-50%, -50%); padding: 0 7px; border-radius: 99px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); font-size: 11px; font-weight: 600; line-height: 17px; text-transform: uppercase; letter-spacing: .03em; color: var(--x-muted); } .ax-root-cause-tree__gate[data-way] { color: var(--way); box-shadow: 0 0 0 1.5px var(--way); }
.ax-root-cause-tree__evidence { border-top: 1px solid var(--x-border); overflow: hidden; transition: height .3s var(--x-ease); } .ax-root-cause-tree__evidence > div { padding: 12px 14px 14px; }
.ax-root-cause-tree__head { display: flex; align-items: center; gap: 8px; } .ax-root-cause-tree__head b { font-weight: 600; overflow-wrap: anywhere; } .ax-root-cause-tree__head .ax-num { margin-left: auto; font-size: 12px; }
.ax-root-cause-tree__evidence p { margin-top: 3px; }
.ax-root-cause-tree figure { margin-top: 10px; border-radius: 8px; background: var(--x-subtle); overflow: hidden; }
.ax-root-cause-tree figcaption { display: flex; gap: 8px; padding: 6px 10px 0; font-size: 12px; color: var(--x-muted); } .ax-root-cause-tree figcaption b { font-weight: 600; }
.ax-root-cause-tree pre { scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; margin: 0; padding: 6px 0 9px; overflow: auto; font: 12px/18px var(--x-mono); } .ax-root-cause-tree pre:focus-visible { outline: 2px solid var(--x-focus); outline-offset: -2px; border-radius: 8px; }
.ax-root-cause-tree pre span { display: block; min-width: max-content; padding: 0 10px; } .ax-root-cause-tree [data-line="+"] { background: color-mix(in srgb, var(--x-green) 14%, transparent); } .ax-root-cause-tree [data-line="-"] { background: color-mix(in srgb, var(--x-red) 12%, transparent); }
.ax-root-cause-tree__evidence ul { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 9px; } .ax-root-cause-tree__evidence li { display: flex; align-items: center; gap: 5px; color: var(--x-muted); overflow-wrap: anywhere; } .ax-root-cause-tree__evidence li code { font: 12px/16px var(--x-mono); }
.ax-root-cause-tree__actions { display: flex; gap: 6px; margin-top: 12px; }
@keyframes ax-root-cause-tree-draw { from { stroke-dashoffset: 1; } }
`;
