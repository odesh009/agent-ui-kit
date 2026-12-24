"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AgentStyles, PixelMark, toneColor, type Tone } from "../lib/agent";
import { Live, Styles, cx, moveIndex } from "../lib/core";

export type RepoFile = {
  path: string;
  /** Its size on the map */
  lines: number;
  /** Who changed it and how much, oldest first; the last one's agent tints it */
  edits?: { agent: string; added?: number; removed?: number }[];
};
export type RepoAgent = {
  id: string;
  name: string;
  /** A tone or any CSS color */
  color?: string;
  /** Path of the file it is at */
  file?: string;
  /** "edit" (default) fills the file, "read" gives it a dashed edge */
  action?: "edit" | "read";
  task?: string;
};
export type RepoMapProps = {
  /** Every file; its folder groups it, its lines are its area */
  files: RepoFile[];
  /** The agents, each sitting on the file it is at */
  agents?: RepoAgent[];
  /** Name of the repo */
  title?: string;
  branch?: string;
  /** How many folder levels group the files */
  depth?: number;
  className?: string;
};

type Rect = { x: number; y: number; w: number; h: number };
/** Halves the list by weight along the longer side; keeps the order, so neighbours stay neighbours */
function split<T>(items: T[], weight: (item: T) => number, r: Rect, out: [T, Rect][] = []) {
  if (items.length <= 1) { if (items[0]) out.push([items[0], r]); return out; }
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let cut = 1, sum = weight(items[0]);
  while (cut < items.length - 1 && sum + weight(items[cut]) / 2 < total / 2) sum += weight(items[cut++]);
  const share = sum / total;
  const [a, b] = r.w >= r.h
    ? [{ ...r, w: r.w * share }, { ...r, x: r.x + r.w * share, w: r.w * (1 - share) }]
    : [{ ...r, h: r.h * share }, { ...r, y: r.y + r.h * share, h: r.h * (1 - share) }];
  split(items.slice(0, cut), weight, a, out);
  return split(items.slice(cut), weight, b, out);
}
const PALETTE: Tone[] = ["blue", "purple", "teal", "pink", "green", "amber"];
const size = (f: RepoFile) => (Number.isFinite(f.lines) && f.lines > 0 ? f.lines : 1);
const base = (path: string) => path.split("/").pop() || path;
const changes = (f: RepoFile) => (f.edits ?? []).reduce((sum, e) => ({ added: sum.added + (e.added || 0), removed: sum.removed + (e.removed || 0) }), { added: 0, removed: 0 });

export function RepoMap({ files, agents = [], title, branch, depth = 2, className }: RepoMapProps) {
  const map = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 640, h: 340 });
  const [at, setAt] = useState(0);
  const [card, setCard] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [said, setSaid] = useState("");

  useEffect(() => {
    const el = map.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const spots = agents.map((a) => `${a.id}\n${a.name}\n${a.file ?? ""}`).join("\t");
  const before = useRef(spots);
  useEffect(() => {
    const old = new Set(before.current.split("\t"));
    before.current = spots;
    const moved = spots.split("\t").filter((s) => s && !old.has(s)).map((s) => s.split("\n")).filter((s) => s[2]);
    if (moved.length) setSaid(moved.map(([, name, file]) => `${name} is now in ${base(file)}`).join(". "));
  }, [spots]);

  const { tiles, folders } = useMemo(() => {
    const groups = new Map<string, RepoFile[]>();
    const seen = new Set<string>();
    for (const f of files) {
      if (seen.has(f.path)) continue;
      seen.add(f.path);
      const folder = f.path.split("/").slice(0, -1).slice(0, Math.max(0, depth)).join("/");
      groups.set(folder, [...(groups.get(folder) ?? []), f]);
    }
    const folders = split([...groups], ([, list]) => list.reduce((sum, f) => sum + size(f), 0), { x: 0, y: 0, ...box });
    const tiles = folders.flatMap(([[, list], r]) => split(list, size, { x: r.x + 2, y: r.y + 18, w: Math.max(0, r.w - 4), h: Math.max(0, r.h - 20) }));
    return { tiles, folders: folders.map(([[name], r]) => [name, r] as const) };
  }, [files, depth, box]);

  const color = (id: string) => {
    const i = agents.findIndex((a) => a.id === id);
    return toneColor(i < 0 ? undefined : agents[i].color ?? PALETTE[i % PALETTE.length], id);
  };
  const name = (id: string) => agents.find((a) => a.id === id)?.name ?? id;
  const state = (f: RepoFile) => {
    const here = agents.filter((a) => a.file === f.path);
    const editing = here.filter((a) => a.action !== "read");
    return { here, editing, reading: here.filter((a) => a.action === "read"), conflict: editing.length > 1, last: f.edits?.at(-1)?.agent };
  };
  const touches = (f: RepoFile, id: string) => f.edits?.some((e) => e.agent === id) || agents.some((a) => a.id === id && a.file === f.path);
  const changed = tiles.filter(([f]) => f.edits?.length).length;
  const stop = Math.min(at, tiles.length - 1);
  const shown = tiles.find(([f]) => f.path === card);
  const describe = (f: RepoFile) => {
    const s = state(f);
    const names = (list: RepoAgent[]) => list.map((a) => a.name).join(" and ");
    const { added, removed } = changes(f);
    return [f.path, `${size(f)} lines`, s.conflict && "conflict", s.editing.length && `${names(s.editing)} editing`, s.reading.length && `${names(s.reading)} reading`, f.edits?.length && `changed by ${[...new Set(f.edits.map((e) => name(e.agent)))].join(" and ")}, ${added} added, ${removed} removed`].filter(Boolean).join(", ");
  };

  return (
    <section className={cx("ax ax-card ax-repo-map", className)} aria-label={title ? `Files of ${title}` : "Repository map"} onKeyDown={(e) => { if (e.key === "Escape") { if (card) setCard(null); else setPicked(null); } }}>
      <Styles id="repo-map" css={css} /><AgentStyles />
      <header>
        <div className="ax-repo-map__title">{title && <b className="ax-cut" title={title}>{title}</b>}{branch && <code className="ax-cut" title={branch}>{branch}</code>}</div>
        {agents.length > 0 && <div className="ax-repo-map__agents" role="group" aria-label="Agents">
          {agents.map((a) => {
            const n = tiles.filter(([f]) => touches(f, a.id)).length;
            return <button type="button" key={a.id} aria-pressed={picked === a.id} aria-label={`${a.name}, ${n} file${n === 1 ? "" : "s"}`} title={a.task ?? a.name} onClick={() => setPicked(picked === a.id ? null : a.id)}>
              <PixelMark id={a.id} color={color(a.id)} size={14} active={!!a.file && a.action !== "read"} /><span className="ax-cut">{a.name}</span><span className="ax-num ax-muted">{n}</span>
            </button>;
          })}
        </div>}
        <span className="ax-num ax-muted ax-repo-map__count">{changed} of {tiles.length} files changed</span>
      </header>
      <div ref={map} className="ax-repo-map__map" role="group" aria-label="Files" onPointerLeave={() => setCard(null)}
        onKeyDown={(e) => {
          const next = moveIndex(e.key, stop, tiles.length);
          if (next === null) return;
          e.preventDefault();
          map.current?.querySelectorAll<HTMLElement>("button")[next]?.focus();
        }}>
        {!tiles.length && <p className="ax-repo-map__empty">No files to show yet.</p>}
        {folders.map(([folder, r]) => <span key={folder} className="ax-repo-map__folder ax-cut" title={folder || "root"} style={{ left: r.x + 5, top: r.y, width: Math.max(0, r.w - 8) }}>{folder || "/"}</span>)}
        {tiles.map(([f, r], i) => {
          const s = state(f);
          const { added, removed } = changes(f);
          const who = s.editing[0]?.id ?? s.last;
          const [w, h] = [Math.max(0, r.w - 2), Math.max(0, r.h - 2)];
          return (
            <button type="button" key={f.path} className="ax-repo-map__file" tabIndex={i === stop ? 0 : -1} aria-label={describe(f)}
              data-edit={s.editing.length > 0 || undefined} data-read={(!s.editing.length && s.reading.length > 0) || undefined} data-conflict={s.conflict || undefined} data-dim={(picked && !touches(f, picked)) || undefined}
              style={{ left: r.x + 1, top: r.y + 1, width: w, height: h, "--tone": who ? color(who) : s.reading[0] ? color(s.reading[0].id) : "transparent" } as CSSProperties}
              onFocus={() => { setAt(i); setCard(f.path); }} onBlur={() => setCard(null)} onPointerEnter={() => setCard(f.path)}>
              {who && <i key={who} />}
              {w > 44 && h > 20 && <span className="ax-cut">{base(f.path)}</span>}
              {w > 64 && h > 38 && <span className="ax-num ax-cut ax-repo-map__lines">{added || removed ? <>+{added} −{removed}</> : size(f)}</span>}
            </button>
          );
        })}
        {agents.map((a) => {
          const tile = tiles.find(([f]) => f.path === a.file);
          if (!tile) return null;
          const [f, r] = tile;
          const mates = state(f).here;
          const x = r.x + r.w - 10 - 18 * (mates.length - mates.indexOf(a));
          return <span key={a.id} className="ax-repo-map__mark" data-dim={(picked && picked !== a.id) || undefined} style={{ transform: `translate(${Math.max(r.x + 2, x)}px, ${Math.max(r.y + 2, r.y + r.h - 25)}px)`, "--tone": color(a.id) } as CSSProperties}><PixelMark id={a.id} color={color(a.id)} size={12} active={a.action !== "read"} /></span>;
        })}
        {shown && (() => {
          const [f, r] = shown;
          const s = state(f);
          const { added, removed } = changes(f);
          const below = r.y + r.h / 2 < box.h / 2;
          return (
            <div className="ax-pop ax-repo-map__card" aria-hidden="true" style={{ left: Math.max(4, Math.min(r.x, box.w - 244)), ...(below ? { top: Math.min(r.y + r.h + 4, box.h - 60) } : { bottom: Math.min(box.h - r.y + 4, box.h - 60) }) }}>
              <b>{f.path}</b>
              <span className="ax-num ax-muted">{size(f).toLocaleString("en-US")} lines{(added > 0 || removed > 0) && <> · <em>+{added}</em> <del>−{removed}</del></>}</span>
              {s.conflict && <strong>Conflict: {s.editing.length} agents edit this file</strong>}
              {s.here.map((a) => <span key={a.id}><PixelMark id={a.id} color={color(a.id)} size={12} /> {a.name} {a.action === "read" ? "is reading" : "is editing"}{a.task && <span className="ax-muted"> · {a.task}</span>}</span>)}
              {[...new Set(f.edits?.map((e) => e.agent))].filter((id) => !s.here.some((a) => a.id === id)).map((id) => <span key={id}><PixelMark id={id} color={color(id)} size={12} /> {name(id)} changed it</span>)}
            </div>
          );
        })()}
      </div>
      <Live>{said}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-repo-map { width: 100%; container-type: inline-size; }
.ax-repo-map header { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; padding: 10px 12px 6px; }
.ax-repo-map__title { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ax-repo-map__title b { font-weight: 600; }
.ax-repo-map__title code { padding: 0 6px; border-radius: 4px; background: var(--x-subtle); color: var(--x-muted); font: 11.5px/18px var(--x-mono); }
.ax-repo-map__agents { display: flex; flex-wrap: wrap; gap: 2px; min-width: 0; }
.ax-repo-map__agents button { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 8px; max-width: 170px; border-radius: var(--x-r); font-size: 12px; transition: background-color .15s, box-shadow .15s; }
.ax-repo-map__agents button:hover { background: var(--x-subtle); }
.ax-repo-map__agents button[aria-pressed="true"] { background: var(--x-subtle); box-shadow: inset 0 0 0 1px var(--x-border2); }
.ax-repo-map__count { margin-left: auto; font-size: 12px; white-space: nowrap; }
.ax-repo-map__map { position: relative; height: var(--ui-rpmc-height, 340px); margin: 0 8px 10px; }
.ax-repo-map__empty { display: grid; place-items: center; height: 100%; color: var(--x-muted); }
.ax-repo-map__folder { position: absolute; height: 18px; font-size: 11px; line-height: 18px; color: var(--x-faint); }
.ax-repo-map__file { position: absolute; display: flex; flex-direction: column; padding: 4px 6px; overflow: hidden; border-radius: 4px; background: var(--x-subtle); font-size: 11.5px; line-height: 15px; transition: opacity .25s, box-shadow .2s; }
.ax-repo-map__file > span { position: relative; }
.ax-repo-map .ax-repo-map__file:focus-visible { outline-offset: -2px; }
.ax-repo-map__file:hover { box-shadow: inset 0 0 0 1px var(--x-border2); }
.ax-repo-map__file > i { position: absolute; inset: 0; background: color-mix(in srgb, var(--tone) 20%, transparent); animation: ax-repo-map-fill .7s var(--x-ease); }
.ax-repo-map__file[data-edit] > i { background: color-mix(in srgb, var(--tone) 34%, transparent); }
.ax-repo-map__file[data-edit]::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 35%, color-mix(in srgb, var(--tone) 32%, transparent) 50%, transparent 65%); transform: translateX(-100%); animation: ax-repo-map-sheen 2.2s ease-in-out infinite; }
.ax-repo-map__file[data-read] { box-shadow: none; outline: 1.5px dashed var(--tone); outline-offset: -2px; }
.ax-repo-map__file[data-conflict] { --tone: var(--x-amber) !important; box-shadow: inset 0 0 0 1.5px var(--x-amber); }
.ax-repo-map__file[data-conflict] > i { animation: ax-repo-map-blink .8s ease-in-out infinite alternate; }
.ax-repo-map__lines { color: var(--x-muted); font-size: 11px; }
.ax-repo-map [data-dim] { opacity: .25; }
.ax-repo-map__mark { position: absolute; left: 0; top: 0; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--tone), 0 2px 6px color-mix(in srgb, var(--tone) 30%, transparent); pointer-events: none; transition: transform .6s var(--x-ease), opacity .25s; }
.ax-repo-map__card { display: grid; gap: 3px; width: 240px; max-width: calc(100% - 8px); padding: 9px 11px; font-size: 12px; line-height: 17px; pointer-events: none; }
.ax-repo-map__card b { font-weight: 600; overflow-wrap: anywhere; }
.ax-repo-map__card > span > svg { display: inline-block; vertical-align: -2px; margin-right: 3px; }
.ax-repo-map__card strong { color: var(--x-amber); font-weight: 600; }
.ax-repo-map__card em { font-style: normal; color: var(--x-green); } .ax-repo-map__card del { text-decoration: none; color: var(--x-red); }
@keyframes ax-repo-map-fill { from { clip-path: inset(100% 0 0); } to { clip-path: inset(0); } }
@keyframes ax-repo-map-sheen { 60%, to { transform: translateX(100%); } }
@keyframes ax-repo-map-blink { from { opacity: .25; } }
@container (max-width: 520px) { .ax-repo-map__map { height: var(--ui-rpmc-height, 460px); } .ax-repo-map__count { width: 100%; margin: 0; } }
@media (prefers-reduced-motion: reduce) { .ax-repo-map__file[data-edit]::after { display: none; } }
`;
