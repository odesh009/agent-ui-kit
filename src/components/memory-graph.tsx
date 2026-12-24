"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Icon, Live, Mark, Styles, cx, useLatest, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, Tag, formatAgo, useNow } from "../lib/agent";
import { Popover } from "./popover";
import { Switch } from "./switch";

export type Memory = {
  id: string;
  /** What it remembers */
  text: string;
  /** Where it came from, e.g. "You asked for it twice" */
  source?: string;
  /** What kind it is */
  tag?: string;
  /** What it came from; href adds Open to its details */
  artifact?: { name: string; kind?: string; logo?: ReactNode; href?: string };
  /** The tool it was learned through – a new memory's light runs in from it */
  via?: string;
  /** Marks that memory outdated and links up with it */
  replaces?: string;
  outdated?: boolean;
  /** Memories it belongs with */
  related?: string[];
  /** When it was learned, in ms */
  learned?: number;
  uses?: number;
  /** Starts switched off */
  disabled?: boolean;
};
export type MemoryTool = {
  id: string;
  name: string;
  logo?: ReactNode;
  /** What it may do, e.g. "Read & write" */
  access?: string;
  /** Where, e.g. "lumen/web" */
  scope?: string;
  /** What it did last */
  note?: string;
  /** When it was last used, in ms */
  used?: number;
  calls?: number;
  disabled?: boolean;
};
export type MemoryGraphProps = {
  agent: { id: string; name: string; subtitle?: string; logo?: ReactNode; color?: string };
  /** On the left half of the ring – six spots, the last one holds the rest */
  memories: Memory[];
  /** On the right half */
  tools?: MemoryTool[];
  /** Ids of the tools the agent uses right now */
  using?: string[];
  /** Ids of the memories it recalls right now */
  recalling?: string[];
  /** Adds a switch to every card's details */
  onToggle?: (kind: "memory" | "tool", id: string, enabled: boolean) => void;
  /** Adds Forget to a memory's details */
  onForget?: (memory: Memory) => void;
  /** Tools to connect, under Add on the agent */
  catalog?: MemoryTool[];
  onAddTool?: (tool: MemoryTool) => void;
  /** A drop area for files under Add on the agent */
  onAddFiles?: (files: File[]) => void;
  onSelect?: (memory: Memory | null) => void;
  title?: string;
  /** What "3h ago" counts from */
  now?: number;
  formatDate?: (ms: number) => string;
  className?: string;
};

// Filled from the middle out, so a new card never moves another
const SPOTS = [2, 3, 1, 4, 0, 5], CARD = 54, STEP = 66, HEIGHT = SPOTS.length * STEP;
const day = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const first = <T extends { id: string }>(list: T[]) => list.filter((m, i) => list.findIndex((o) => o.id === m.id) === i);
type Light = { key: string; card: string; delay: number; inward: boolean; tone: string };

export function MemoryGraph({ agent, memories: givenMemories, tools: givenTools = [], using = [], recalling = [], onToggle, onForget, catalog, onAddTool, onAddFiles, onSelect, title = "Memory", now: fixedNow, formatDate = day, className }: MemoryGraphProps) {
  const root = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const width = useWidth(root, 760);
  const clock = useNow(fixedNow === undefined, 60000), now = fixedNow ?? clock;
  const memories = first(givenMemories), tools = first(givenTools);
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [near, setNear] = useState<string | null>(null);
  const [lights, setLights] = useState<Light[]>([]);
  const [said, setSaid] = useState("");
  const [learning, setLearning] = useState(false);
  const [over, setOver] = useState(false);
  const [stops, setStops] = useState({ m: 0, t: 0 });
  const seen = useRef<{ m: string[]; t: string[]; u: string[] } | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const latest = useLatest({ memories, tools });

  const isOff = (kind: "m" | "t", item: { id: string; disabled?: boolean }) => off[`${kind}:${item.id}`] ?? !!item.disabled;
  const inUse = tools.filter((t) => using.includes(t.id) && !isOff("t", t)), recalled = memories.filter((m) => recalling.includes(m.id) && !isOff("m", m));
  const outdated = (m: Memory) => !!m.outdated || memories.some((o) => o.replaces === m.id && o.id !== m.id);
  const spot = <T,>(list: T[]) => (list.length > 6 ? list.slice(0, 5) : list);

  // What is new since the last render sends a light to (or in from) its card
  const usedKey = inUse.map((t) => t.id).join("|"), memoryKey = memories.map((m) => m.id).join("|"), toolKey = tools.map((t) => t.id).join("|");
  useEffect(() => {
    const { memories: ms, tools: ts } = latest.current, next = { m: ms.map((m) => m.id), t: ts.map((t) => t.id), u: usedKey ? usedKey.split("|") : [] }, was = seen.current;
    seen.current = next;
    if (!was) return;
    const card = (kind: "m" | "t", list: { id: string }[], id: string) => { const i = list.findIndex((o) => o.id === id); return list.length > 6 && i > 4 ? `${kind}:+` : `${kind}:${id}`; };
    const add: Light[] = [], words: string[] = [], stamp = `${next.m.length}.${next.t.length}.${next.u.join()}.${performance.now()}`;
    ms.filter((m) => !was.m.includes(m.id)).forEach((m) => {
      const via = ts.some((t) => t.id === m.via);
      if (via) add.push({ key: `${stamp}i${m.id}`, card: card("t", ts, m.via!), delay: 0, inward: true, tone: "blue" });
      add.push({ key: `${stamp}m${m.id}`, card: card("m", ms, m.id), delay: via ? 700 : 0, inward: false, tone: "purple" });
      words.push(`Learned: ${m.text}`);
    });
    const learned = words.length > 0;
    ts.filter((t) => !was.t.includes(t.id)).forEach((t) => { add.push({ key: `${stamp}t${t.id}`, card: card("t", ts, t.id), delay: 0, inward: false, tone: "green" }); words.push(`${t.name} connected`); });
    ts.filter((t) => next.u.includes(t.id) && !was.u.includes(t.id) && was.t.includes(t.id)).forEach((t) => { add.push({ key: `${stamp}u${t.id}`, card: card("t", ts, t.id), delay: 0, inward: false, tone: "blue" }); words.push(`Using ${t.name}`); });
    if (!add.length) return;
    setSaid(words.join(". ")); setLights((old) => [...old, ...add]);
    if (learned) setLearning(true);
    const timer = setTimeout(() => { timers.current.delete(timer); setLights((old) => old.filter((l) => !add.includes(l))); if (learned) setLearning(false); }, 2600);
    timers.current.add(timer);
  }, [usedKey, memoryKey, toolKey, latest]);
  useEffect(() => { const all = timers.current; return () => { all.forEach(clearTimeout); seen.current = null; }; }, []);

  const stacked = width < 640, H = HEIGHT, hub = 176, cardW = Math.min(236, (width - 32 - 20 - hub - 2 * 68) / 2), hubX = (width - hub) / 2, hubH = 104;
  const cards = (["m", "t"] as const).flatMap((side) => {
    const list = side === "m" ? memories : tools, shown = spot(list as { id: string }[]);
    return [...shown.map((o) => o.id), ...(list.length > 6 ? ["+"] : [])].map((id, i) => {
      const row = SPOTS[i], bend = ((Math.abs(row - 2.5) - 0.5) / 2) ** 2 * 34, x = side === "m" ? 24 + bend : width - 24 - cardW - bend, y = row * STEP + (STEP - CARD) / 2;
      const hy = (H - hubH) / 2 + 12 + (row / 5) * (hubH - 24), hx = side === "m" ? hubX : hubX + hub, cx1 = side === "m" ? x + cardW : x, cy = y + CARD / 2, mid = (hx + cx1) / 2;
      return { key: `${side}:${id}`, side, id, row, x, y, d: `M${hx} ${hy}C${mid} ${hy} ${mid} ${cy} ${cx1} ${cy}` };
    });
  });
  const at = (id: string) => cards.find((c) => c.key === `m:${id}`);
  // Around the outside: what replaces what always, relatives while one is pointed at
  const focusOn = near?.startsWith("m:") ? near.slice(2) : open?.startsWith("m:") ? open.slice(2) : null;
  const pairs = memories.flatMap((m) => [...(m.replaces ? [{ a: m.id, b: m.replaces, kind: "old" }] : []), ...(m.related ?? []).filter((id) => m.id === focusOn || id === focusOn).map((id) => ({ a: m.id, b: id, kind: "rel" }))]).filter((p, i, all) => p.a !== p.b && all.findIndex((o) => o.kind === p.kind && [o.a, o.b].sort().join() === [p.a, p.b].sort().join()) === i);

  const show = (key: string | null, el?: HTMLElement) => {
    const was = open;
    if (el) anchor.current = el;
    setOpen(key);
    const m = key?.startsWith("m:") ? memories.find((o) => o.id === key.slice(2)) : undefined;
    if (m) onSelect?.(m); else if (was?.startsWith("m:")) onSelect?.(null);
  };
  const canAdd = !!(catalog || onAddTool || onAddFiles);
  const status = learning ? "Learning…" : inUse.length ? `Using ${inUse.map((t) => t.name).join(", ")}` : recalled.length ? `Recalling ${recalled.length} ${recalled.length === 1 ? "memory" : "memories"}` : "";
  const order = (side: "m" | "t") => cards.filter((c) => c.side === side).sort((a, b) => (stacked ? 0 : a.row - b.row));
  const focus = (key?: string) => key && root.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(key)}"]`)?.focus();
  const keys = (event: KeyboardEvent) => {
    const key = (event.target as HTMLElement).dataset.card;
    if (!key || event.metaKey || event.altKey || event.ctrlKey) return;
    const side = key === "hub" ? null : (key[0] as "m" | "t"), list = side ? order(side) : [], i = list.findIndex((c) => c.key === key);
    const cross = (s: "m" | "t") => order(s)[Math.min(stops[s], order(s).length - 1)]?.key;
    const to = { ArrowDown: list[i + 1]?.key, ArrowUp: list[i - 1]?.key, Home: list[0]?.key, End: list.at(-1)?.key, ArrowRight: side === "m" ? "hub" : side ? undefined : cross("t"), ArrowLeft: side === "t" ? "hub" : side ? undefined : cross("m") };
    if (event.key in to) { event.preventDefault(); focus(to[event.key as keyof typeof to]); }
  };
  const logo = (o: { name: string; logo?: ReactNode }, size = 18) => (o.logo ? <span className="ax-memory-graph__logo" style={{ width: size, height: size }}>{o.logo}</span> : <Mark name={o.name} size={size} />);
  const names = { m: "Memories", t: "Tools" };

  const side = (kind: "m" | "t") => {
    const list = order(kind), all: (Memory | MemoryTool)[] = kind === "m" ? memories : tools;
    return (
      <ul className="ax-memory-graph__side" aria-label={names[kind]}>
        {list.map((c, i) => {
          const item = all.find((o) => o.id === c.id), light = lights.findLast((l) => l.card === c.key && !l.inward), style = (stacked ? {} : { left: c.x, top: c.y, width: cardW }) as CSSProperties, tab = Math.min(stops[kind], list.length - 1) === i ? 0 : -1;
          const common = { type: "button" as const, tabIndex: tab, "data-card": c.key, "aria-haspopup": "dialog" as const, "aria-expanded": open === c.key, onFocus: () => { setStops((s) => ({ ...s, [kind]: i })); setNear(c.key); }, onBlur: () => setNear(null), onPointerEnter: () => setNear(c.key), onPointerLeave: () => setNear(null), onClick: (e: { currentTarget: HTMLElement }) => show(open === c.key ? null : c.key, e.currentTarget) };
          const glow = light && <i key={light.key} className="ax-memory-graph__glow" data-side={kind} style={{ "--c": `var(--x-${light.tone})`, animationDelay: `${light.delay + 500}ms` } as CSSProperties} />;
          if (!item) return <li key="+" style={style}><button {...common} className="ax-memory-graph__card ax-memory-graph__more">{glow}+{all.length - 5} more</button></li>;
          const m = kind === "m" ? (item as Memory) : null, t = m ? null : (item as MemoryTool), dead = isOff(kind, item), old = !!m && outdated(m), busy = !dead && (m ? recalling : using).includes(item.id), name = m ? m.text : t!.name, line = m ? m.source : t!.note ?? [t!.access, t!.scope].filter(Boolean).join(" · ");
          return (
            <li key={item.id} style={style}>
              <button {...common} className="ax-memory-graph__card" data-off={dead || undefined} data-old={old || undefined} data-busy={busy || undefined} aria-label={[name, line, old && "outdated", dead && "switched off", busy && (m ? "recalled" : "in use")].filter(Boolean).join(", ")}>
                {glow}{m ? m.artifact ? m.artifact.logo ? logo(m.artifact) : <Icon name={m.artifact.kind === "chat" ? "user" : "file"} size={15} /> : <Icon name="bulb" size={15} /> : logo(t!)}
                <span><b className="ax-cut" dir="auto" title={name}>{name}</b>{(line || old || dead) && <span className="ax-cut" title={line}>{[old && "Outdated", dead && "Off", line].filter(Boolean).join(" · ")}</span>}</span>
              </button>
            </li>
          );
        })}
        {!list.length && !stacked && <li className="ax-memory-graph__none" style={{ left: kind === "m" ? 24 : width - 24 - cardW, width: cardW, top: H / 2 - 9 }}>{kind === "m" ? "Nothing remembered yet" : "No tools connected"}</li>}
      </ul>
    );
  };

  const details = (kind: "m" | "t", id: string) => {
    const all: (Memory | MemoryTool)[] = kind === "m" ? memories : tools;
    if (id === "+") return <div className="ax-memory-graph__rest"><b>{names[kind]}</b><ul>{all.slice(5).map((o) => <li key={o.id}><button type="button" onClick={() => show(`${kind}:${o.id}`)}><span className="ax-cut">{"text" in o ? o.text : o.name}</span></button></li>)}</ul></div>;
    const item = all.find((o) => o.id === id);
    if (!item) return null;
    const m = kind === "m" ? (item as Memory) : null, t = m ? null : (item as MemoryTool), dead = isOff(kind, item), num = (n?: number) => (n !== undefined && Number.isFinite(n) ? n : undefined);
    const byId = (x?: string) => memories.find((o) => o.id === x)?.text, newer = m && memories.find((o) => o.replaces === m.id && o.id !== m.id);
    const facts: [string, ReactNode][] = m ? [["Source", m.source], ["Via", tools.find((o) => o.id === m.via)?.name], ["From", m.artifact && <>{m.artifact.name}{m.artifact.href && <> · <a href={m.artifact.href} target="_blank" rel="noreferrer">Open</a></>}</>], ["Learned", num(m.learned) !== undefined && formatDate(m.learned!)], ["Used", num(m.uses) !== undefined && `${m.uses} ${m.uses === 1 ? "time" : "times"}`], ["Replaces", byId(m.replaces)], ["Now", newer && newer.text]]
      : [["Access", t!.access], ["Scope", t!.scope], ["Last", t!.note], ["Used", num(t!.used) !== undefined && !!now && formatAgo(Math.max(0, now - t!.used!))], ["Calls", num(t!.calls) !== undefined && t!.calls!.toLocaleString("en-US")]];
    return (
      <div className="ax-memory-graph__details">
        <p>{t && logo(t)}<b dir="auto">{m ? m.text : t!.name}</b>{m?.tag && <Tag>{m.tag}</Tag>}{m && outdated(m) && <Tag tone="amber">Outdated</Tag>}</p>
        <dl>{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {(onToggle || (m && onForget)) && <footer className="ax">{onToggle && <Switch size="sm" label={dead ? "Off" : "On"} aria-label={`Use ${m ? m.text : t!.name}`} checked={!dead} onChange={(e) => { const on = e.target.checked; setOff((o) => ({ ...o, [`${kind}:${id}`]: !on })); onToggle(m ? "memory" : "tool", id, on); }} />}{m && onForget && <AxButton tone="secondary" onClick={() => { show(null); onForget(m); requestAnimationFrame(() => focus("hub")); }}>Forget</AxButton>}</footer>}
      </div>
    );
  };
  const free = (catalog ?? []).filter((c) => !tools.some((t) => t.id === c.id));

  return (
    <section className={cx("ax ax-card ax-memory-graph", className)} aria-label={title}>
      <Styles id="memory-graph" css={css} /><AgentStyles /><Live>{said}</Live>
      <header className="ax-memory-graph__head"><h3 className="ax-cut">{title}</h3><span>{memories.length} {memories.length === 1 ? "memory" : "memories"} · {tools.length} {tools.length === 1 ? "tool" : "tools"}</span></header>
      <div ref={root} className="ax-memory-graph__ring" data-stacked={stacked || undefined} style={stacked ? undefined : { height: H }} onKeyDown={keys}>
        {!stacked && <svg className="ax-memory-graph__lines" width={width} height={H} aria-hidden="true">
          {pairs.map((p) => { const a = at(p.a), b = at(p.b); if (!a || !b) return null; const y1 = a.y + CARD / 2, y2 = b.y + CARD / 2, out = Math.min(a.x, b.x) - 16; return <path key={`${p.kind}${p.a}${p.b}`} className="ax-memory-graph__pair" data-kind={p.kind} d={`M${a.x} ${y1}C${out} ${y1} ${out} ${y2} ${b.x} ${y2}`} />; })}
          {cards.map((c) => { const item = (c.side === "m" ? memories : tools).find((o) => o.id === c.id), dead = !!item && isOff(c.side, item), busy = !dead && (c.side === "m" ? recalling : using).includes(c.id); return <g key={c.key}><path d={c.d} className="ax-memory-graph__line" data-off={dead || undefined} />{busy && <path d={c.d} pathLength={1} className="ax-memory-graph__busy" />}</g>; })}
          {lights.map((l) => { const c = cards.find((o) => o.key === l.card); return c && <path key={l.key} d={c.d} pathLength={1} className="ax-memory-graph__light" data-in={l.inward || undefined} style={{ "--c": `var(--x-${l.tone})`, animationDelay: `${l.delay}ms` } as CSSProperties} />; })}
        </svg>}
        <span className="ax-memory-graph__order">{side("m")}</span>
        <button type="button" className="ax-memory-graph__hub" data-card="hub" style={stacked ? undefined : { left: hubX, top: (H - hubH) / 2, width: hub, height: hubH }} aria-haspopup={canAdd ? "dialog" : undefined} aria-expanded={canAdd ? open === "hub" : undefined} aria-label={`${agent.name}${status ? `, ${status}` : agent.subtitle ? `, ${agent.subtitle}` : ""}${canAdd ? ". Add tools or files" : ""}`} onClick={(e) => canAdd && show(open === "hub" ? null : "hub", e.currentTarget)}>
          <span className="ax-memory-graph__who">{agent.logo ? <span className="ax-memory-graph__logo" style={{ width: 26, height: 26 }}>{agent.logo}</span> : <PixelMark id={agent.id} color={agent.color} size={26} active={!!status} />}<span><b className="ax-cut">{agent.name}</b><span key={status} className={cx("ax-cut ax-memory-graph__status", status && "ax-shimmer")}>{status || agent.subtitle}</span></span></span>
          {tools.length > 0 && <span className="ax-memory-graph__tools">{tools.slice(0, 6).map((t) => <span key={t.id} data-on={inUse.includes(t) || undefined}>{logo(t, 14)}</span>)}{canAdd && <Icon name="plus" size={13} />}</span>}
        </button>
        <span className="ax-memory-graph__order">{side("t")}</span>
      </div>
      <Popover key={open ?? "none"} open={open !== null} onClose={() => show(null)} anchor={anchor} align="center" width={270} aria-label={open === "hub" ? `Add to ${agent.name}` : "Details"}>
        {open === "hub" ? (
          <div className="ax-memory-graph__addbox"><b>Add</b>
            {onAddFiles && <><button type="button" className="ax-memory-graph__drop" data-over={over || undefined} onClick={() => picker.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const list = [...e.dataTransfer.files]; if (list.length) { onAddFiles(list); show(null); } }}><Icon name="upload" size={15} />Drop files or choose them</button><input ref={picker} type="file" multiple hidden onChange={(e) => { const list = [...(e.target.files ?? [])]; if (list.length) { onAddFiles(list); show(null); } }} /></>}
            {free.length > 0 && <ul>{free.map((t) => <li key={t.id}>{logo(t)}<span><span className="ax-cut">{t.name}</span>{t.access && <small className="ax-cut">{t.access}</small>}</span><span className="ax"><AxButton tone="secondary" aria-label={`Connect ${t.name}`} onClick={() => { onAddTool?.(t); show(null); }}>Connect</AxButton></span></li>)}</ul>}
            {!free.length && catalog && <small>Every tool is connected</small>}
          </div>
        ) : open && details(open[0] as "m" | "t", open.slice(2))}
      </Popover>
    </section>
  );
}

const css = /* css */ `
.ax-memory-graph { width: 100%; overflow: hidden; }
.ax-memory-graph__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; padding: 8px 14px; border-bottom: 1px solid var(--x-border); } .ax-memory-graph__head h3 { font-size: 13px; font-weight: 600; } .ax-memory-graph__head > span { flex: none; font-size: 12px; color: var(--x-muted); }
.ax-memory-graph__ring { position: relative; margin: 10px 0; } .ax-memory-graph__lines { position: absolute; inset: 0; pointer-events: none; } .ax-memory-graph__lines path { fill: none; stroke-linecap: round; }
.ax-memory-graph__line { stroke: var(--x-border2); stroke-width: 1.25; transition: opacity .3s; } .ax-memory-graph__line[data-off] { opacity: .45; stroke-dasharray: 2 4; } .ax-memory-graph__pair { stroke: var(--x-faint); stroke-width: 1.25; animation: ax-memory-graph-in .25s ease; } .ax-memory-graph__pair[data-kind="old"] { stroke-dasharray: 2 4; } .ax-memory-graph__pair[data-kind="rel"] { stroke: var(--x-blue); }
.ax-memory-graph__busy { stroke: var(--x-blue); stroke-width: 1.5; stroke-dasharray: .35 .15; opacity: .55; animation: ax-memory-graph-run 1.6s linear infinite; } @keyframes ax-memory-graph-run { from { stroke-dashoffset: .5; } to { stroke-dashoffset: 0; } }
.ax-memory-graph__light { stroke: var(--c); stroke-width: 2.5; stroke-dasharray: .25 2; stroke-dashoffset: .26; opacity: 0; animation: ax-memory-graph-light .75s ease-in-out both; } .ax-memory-graph__light[data-in] { animation-direction: reverse; } @keyframes ax-memory-graph-light { 0% { stroke-dashoffset: .26; opacity: 0; } 25%, 75% { opacity: 1; } 100% { stroke-dashoffset: -1; opacity: 0; } }
.ax-memory-graph__side { list-style: none; } .ax-memory-graph__side li { position: absolute; } .ax-memory-graph__card { position: relative; display: flex; align-items: center; gap: 9px; width: 100%; height: ${CARD}px; padding: 0 11px; overflow: hidden; border-radius: 10px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), var(--x-shadow); animation: ax-in .4s var(--x-ease) backwards; transition: box-shadow .2s, background-color .2s; } .ax-memory-graph__card:hover, .ax-memory-graph__card[aria-expanded="true"] { box-shadow: 0 0 0 1px var(--x-border2), var(--x-shadow); }
.ax-memory-graph__card > svg { flex: none; color: var(--x-muted); } .ax-memory-graph__card > span:last-child { display: grid; min-width: 0; font-size: 12px; line-height: 17px; color: var(--x-muted); transition: opacity .25s; } .ax-memory-graph__card b { font-size: 13px; line-height: 18px; font-weight: 500; color: var(--x-ink); }
.ax-memory-graph__card[data-off] > * { opacity: .45; } .ax-memory-graph__card[data-old] b { color: var(--x-muted); text-decoration: line-through; text-decoration-color: var(--x-faint); } .ax-memory-graph__card[data-busy] { background: color-mix(in srgb, var(--x-blue) 7%, var(--x-surface)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-blue) 45%, transparent); } .ax-memory-graph__more { justify-content: center; font-size: 12px; color: var(--x-muted); }
.ax-memory-graph__glow { position: absolute; inset: 0; opacity: 0; background: radial-gradient(90% 130% at 100% 50%, color-mix(in srgb, var(--c) 38%, transparent), transparent 75%); animation: ax-memory-graph-glow 1.5s ease both; } .ax-memory-graph__glow[data-side="t"] { scale: -1 1; } @keyframes ax-memory-graph-glow { 0%, 100% { opacity: 0; } 30% { opacity: 1; } }
.ax-memory-graph__none { font-size: 12px; text-align: center; color: var(--x-faint); }
.ax-memory-graph__hub { position: absolute; display: flex; flex-direction: column; justify-content: center; gap: 12px; padding: 0 14px; border-radius: 14px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2), var(--x-shadow); } .ax-memory-graph__hub[aria-expanded]:hover { box-shadow: 0 0 0 1px var(--x-faint), var(--x-shadow); } .ax-memory-graph__hub:not([aria-expanded]) { cursor: default; } .ax-memory-graph__who { display: flex; align-items: center; gap: 10px; min-width: 0; max-width: 100%; } .ax-memory-graph__who > span:last-child { display: grid; min-width: 0; text-align: left; font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-memory-graph__who b { font-size: 13px; line-height: 18px; font-weight: 600; color: var(--x-ink); } .ax-memory-graph__status { animation: ax-memory-graph-in .3s ease; } .ax-memory-graph__status.ax-shimmer { animation: none; }
.ax-memory-graph__tools { display: flex; align-items: center; gap: 7px; color: var(--x-muted); } .ax-memory-graph__tools > span { display: grid; opacity: .38; transition: opacity .25s; } .ax-memory-graph__tools > [data-on] { opacity: 1; } .ax-memory-graph__tools > svg { margin-left: auto; } .ax-memory-graph__logo { display: grid; flex: none; } .ax-memory-graph__logo > * { width: 100%; height: 100%; } @keyframes ax-memory-graph-in { from { opacity: 0; } }
.ax-memory-graph__order { display: contents; } .ax-memory-graph__ring[data-stacked] { display: flex; flex-direction: column; gap: 8px; margin: 12px; } [data-stacked] > .ax-memory-graph__hub { position: relative; z-index: 1; order: -1; width: 100%; padding: 13px 14px; align-items: stretch; }
[data-stacked] .ax-memory-graph__side { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding-left: 26px; } [data-stacked] .ax-memory-graph__side li { position: relative; } [data-stacked] .ax-memory-graph__side li::before { content: ""; position: absolute; left: -12px; top: -36px; width: 12px; height: 63px; border: solid var(--x-border2); border-width: 0 0 1px 1px; border-bottom-left-radius: 8px; }
.ax-memory-graph__details, .ax-memory-graph__rest, .ax-memory-graph__addbox { font-size: 12px; line-height: 18px; } .ax-memory-graph__details p { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin: 0; } .ax-memory-graph__details b, .ax-memory-graph__rest > b, .ax-memory-graph__addbox > b { font-size: 13px; font-weight: 500; } .ax-memory-graph__details dl { display: grid; gap: 3px; margin: 8px 0 0; } .ax-memory-graph__details dl > div { display: grid; grid-template-columns: 62px minmax(0, 1fr); } .ax-memory-graph__details dt { opacity: .65; } .ax-memory-graph__details dd { margin: 0; overflow-wrap: anywhere; } .ax-memory-graph__details a { color: var(--x-blue, inherit); } .ax-memory-graph__details footer { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; }
.ax-memory-graph__rest ul, .ax-memory-graph__addbox ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; margin: 6px 0 0; padding: 0; list-style: none; } .ax-memory-graph__rest li button { display: flex; width: 100%; padding: 6px 8px; border: 0; border-radius: 7px; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; } .ax-memory-graph__rest li button:hover { background: color-mix(in srgb, currentColor 7%, transparent); } .ax-memory-graph__addbox li { display: flex; align-items: center; gap: 9px; min-height: 38px; } .ax-memory-graph__addbox li > span:nth-child(2) { display: grid; flex: 1; min-width: 0; line-height: 16px; } .ax-memory-graph__addbox small { font-size: 12px; opacity: .65; }
.ax-memory-graph__drop { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 64px; margin-top: 8px; border: 1px dashed color-mix(in srgb, currentColor 28%, transparent); border-radius: 9px; background: none; font: inherit; color: inherit; cursor: pointer; } .ax-memory-graph__drop:hover, .ax-memory-graph__drop[data-over] { background: color-mix(in srgb, currentColor 5%, transparent); }
@media (hover: none) { .ax-memory-graph__rest li button { padding-block: 11px; } }
`;
