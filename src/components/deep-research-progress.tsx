"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Live, Styles, cx } from "../lib/core";
import { AgentStyles, PixelMark, Tag, clamp, roveKeys, useBoxes } from "../lib/agent";
import { Popover } from "./popover";

export type ResearchSource = {
  id: string;
  title: string;
  domain: string;
  logo?: ReactNode;
  /** The logo is a whole app icon and fills its tile */
  full?: boolean;
  /** Background of the domain's first letter when there is no logo */
  color?: string;
  status: "queued" | "reading" | "read" | "skipped";
  /** Shown in the source's card, with `mark` highlighted in it */
  quote?: string;
  mark?: string;
  /** The sections it feeds */
  sections?: string[];
};
export type ResearchSection = {
  id: string;
  title: string;
  status: "queued" | "writing" | "done";
  summary?: string;
  words?: number;
  /** Source ids */
  cites?: string[];
  /** Someone asked to dig deeper here */
  deeper?: boolean;
};
export type DeepResearchProgressProps = {
  /** What the agent was asked – names the region for screen readers */
  question: string;
  sources: ResearchSource[];
  sections: ResearchSection[];
  agent: { id: string; name: string; model?: string; logo?: ReactNode };
  /** Seconds since it started */
  elapsed?: number;
  status?: "running" | "done" | "stopped";
  /** Shows Stop while it runs */
  onStop?: () => void;
  /** Shows Dig deeper on every section that isn't done */
  onDeeper?: (sectionId: string) => void;
  /** Shows Open report when it's done */
  onOpen?: () => void;
  /** Fewest source rows the list shows */
  rows?: number;
  className?: string;
};

const ROW = 46;
const clock = (s: number) => { const n = Math.max(0, Math.floor(s) || 0); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; };
const SAY = { queued: "Queued", reading: "Reading", read: "Read", skipped: "Skipped" };

const Tile = ({ source }: { source: ResearchSource }) => (
  <span className="ax-deep-research-progress__tile" data-full={source.full || undefined} data-letter={!source.logo || undefined} aria-hidden="true" style={!source.logo && source.color ? { background: source.color, color: "white" } : undefined}>{source.logo ?? source.domain.charAt(0).toUpperCase()}</span>
);

export function DeepResearchProgress({ question, sources, sections, agent, elapsed, status = "running", onStop, onDeeper, onOpen, rows = 4, className }: DeepResearchProgressProps) {
  const grid = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const [index, setIndex] = useState(0);
  const [card, setCard] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false);
  const [more, setMore] = useState(false);
  const running = status === "running";
  const reading = running ? sources.findIndex((s) => s.status === "reading") : -1;
  const writing = running ? sections.find((s) => s.status === "writing") : undefined;
  const written = sections.filter((s) => s.status === "done").length;
  const read = sources.filter((s) => s.status === "read").length;
  const cites = sections.reduce((n, s) => n + (s.cites?.length ?? 0), 0), words = sections.reduce((n, s) => n + (s.words || 0), 0);
  const feeds = reading >= 0 ? sources[reading].sections?.filter((id) => sections.some((s) => s.id === id)) ?? [] : [];
  const to = writing && feeds.includes(writing.id) ? writing.id : feeds[0];
  const boxes = useBoxes(grid, [reading, to, sources.length, JSON.stringify(sections)]);

  const measure = () => { const el = list.current; if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4); };
  const [scroll, setScroll] = useState(0);
  // Only the list scrolls to the source being read, never the page
  useEffect(() => {
    const el = list.current, row = el?.children[reading] as HTMLElement | undefined;
    if (el && row && (row.offsetTop < el.scrollTop || row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight)) el.scrollTo({ top: row.offsetTop - el.clientHeight / 2 + ROW / 2, behavior: "smooth" });
    measure();
  }, [reading, sources.length, boxes]);

  const open = (i: number | null, el?: HTMLElement, pin = false) => { if (el) anchor.current = el; setCard(i); setPinned(pin); };
  const a = boxes.list, b = to ? boxes[`s-${to}`] : undefined;
  let line = "";
  if (a && b && reading >= 0 && b.x > a.x + a.w) {
    const y1 = a.y + clamp(reading * ROW + ROW / 2 - scroll, 10, a.h - 10), y2 = b.y + 16, x1 = a.x + a.w, x2 = b.x, x = (x1 + x2) / 2, dy = y2 - y1, r = Math.min(8, Math.abs(dy) / 2), s = Math.sign(dy);
    line = r < 1 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${x - r}Q${x} ${y1} ${x} ${y1 + r * s}V${y2 - r * s}Q${x} ${y2} ${x + r} ${y2}H${x2}`;
  }
  const shown = card !== null ? sources[card] : undefined;
  const quote = () => {
    const { quote = "", mark } = shown!, at = mark ? quote.indexOf(mark) : -1;
    return at < 0 ? quote : <>{quote.slice(0, at)}<mark>{mark}</mark>{quote.slice(at + mark!.length)}</>;
  };
  const said = status === "done" ? "The report is ready" : status === "stopped" ? "Research stopped" : [reading >= 0 && `Reading ${sources[reading].title}`, writing && `Writing ${writing.title}`].filter(Boolean).join(". ");
  const ring = sections.length ? written / sections.length : 0;

  return (
    <section className={cx("ax ax-card ax-deep-research-progress", className)} aria-label={`Deep research: ${question}`} data-status={status}>
      <Styles id="deep-research-progress" css={css} /><AgentStyles />
      <Live>{said}</Live>
      <header className="ax-deep-research-progress__head">
        <PixelMark id={agent.id} size={18} active={running} />
        <h3 className="ax-cut">{agent.name}</h3>
        {agent.model && <Tag>{agent.logo && <span className="ax-deep-research-progress__model">{agent.logo}</span>}{agent.model}</Tag>}
        <span className="ax-deep-research-progress__time">{status === "done" ? <><Icon name="check" size={14} strokeWidth={2.4} />Ready</> : status === "stopped" ? "Stopped" : elapsed !== undefined && <span className="ax-num">{clock(elapsed)}</span>}</span>
        {running && onStop && <AxButton tone="secondary" onClick={onStop}>Stop</AxButton>}
      </header>
      <div ref={grid} className="ax-deep-research-progress__grid">
        {line && <svg className="ax-deep-research-progress__line" aria-hidden="true"><path d={line} /><path key={`${reading}${to}`} d={line} pathLength={1} data-light /></svg>}
        <div className="ax-deep-research-progress__sources" data-node="list" style={{ minHeight: Math.max(1, Math.min(rows, sources.length)) * ROW }} data-more={more || undefined}>
          {!sources.length && <p className="ax-deep-research-progress__empty">Looking for sources…</p>}
          <ul ref={list} role="listbox" aria-label="Sources" onScroll={(e) => { measure(); setScroll(e.currentTarget.scrollTop); if (!pinned) setCard(null); }}
            onKeyDown={(e) => {
              roveKeys(list, "y", (i) => open(i, list.current?.children[i] as HTMLElement, pinned))(e);
              if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(index, list.current?.children[index] as HTMLElement, true); }
              if (e.key === "Escape" && card !== null) { e.stopPropagation(); open(null); }
            }}
            onPointerLeave={() => { if (!pinned) setCard(null); }}>
            {sources.map((s, i) => (
              <li key={`${s.id}-${i}`} role="option" data-rove aria-selected={card === i && pinned} tabIndex={i === Math.min(index, sources.length - 1) ? 0 : -1} data-status={s.status} data-now={i === reading || undefined} className="ax-deep-research-progress__source ax-in"
                onFocus={() => setIndex(i)} onPointerEnter={(e) => { if (!pinned && e.pointerType === "mouse") open(i, e.currentTarget); }} onClick={(e) => open(pinned && card === i ? null : i, e.currentTarget, !(pinned && card === i))}>
                <Tile source={s} />
                <span className="ax-deep-research-progress__names"><span className={cx("ax-cut", i === reading && "ax-shimmer")}>{s.title}</span><span className="ax-cut">{s.domain}</span></span>
                <span className="ax-deep-research-progress__state">{s.status === "read" ? <><Icon name="check" size={14} strokeWidth={2.2} /><span className="ax-sr">Read</span></> : SAY[s.status]}</span>
              </li>
            ))}
          </ul>
        </div>
        <ol className="ax-deep-research-progress__sections" aria-label="Report">
          {!sections.length && <li className="ax-deep-research-progress__empty">Planning the report…</li>}
          {sections.map((s, i) => (
            <li key={`${s.id}-${i}`} data-node={`s-${s.id}`} data-status={s.status}>
              <span className="ax-deep-research-progress__mark" aria-hidden="true">{s.status === "done" ? <Icon name="check" size={12} strokeWidth={2.6} /> : <i data-on={(s.status === "writing" && running) || undefined} />}</span>
              <div>
                <div className="ax-deep-research-progress__title"><span className={cx("ax-cut", s.status === "writing" && running && "ax-shimmer")} title={s.title}>{s.title}</span><span className="ax-sr">{s.status}</span>{s.deeper && <Tag tone="blue">Deeper</Tag>}
                  {onDeeper && s.status !== "done" && !s.deeper && status !== "done" && <button type="button" className="ax-deep-research-progress__deeper" aria-label={`Dig deeper: ${s.title}`} onClick={() => onDeeper(s.id)}>Dig deeper</button>}
                </div>
                {(s.summary || !!s.cites?.length || !!s.words) && (
                  <div className="ax-deep-research-progress__sub">
                    {!!s.cites?.length && <span className="ax-deep-research-progress__cites" title={`${s.cites.length} sources`}>{s.cites.slice(0, 4).flatMap((id, k) => { const source = sources.find((x) => x.id === id); return source ? <span key={`${id}-${k}`}><Tile source={source} /></span> : []; })}{s.cites.length > 4 && <small className="ax-num">+{s.cites.length - 4}</small>}<span className="ax-sr">{s.cites.length} citations</span></span>}
                    <span className="ax-cut" title={s.summary}>{s.summary}</span>
                    {!!s.words && <span className="ax-num ax-deep-research-progress__words">{s.words.toLocaleString("en-US")} words</span>}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
      <footer className="ax-deep-research-progress__foot">
        {([["globe", `${read}/${sources.length}`, "sources"], ["link", `${cites}`, "citations"], ["pencil", words.toLocaleString("en-US"), "words"]] as const).map(([icon, n, word]) => <span key={word}><Icon name={icon} size={14} /><b key={n} className="ax-num ax-deep-research-progress__roll">{n}</b><span>{word}</span></span>)}
        {status === "done" && onOpen ? <AxButton tone="primary" onClick={onOpen}>Open report</AxButton> : (
          <span className="ax-deep-research-progress__ring" role="img" aria-label={`${written} of ${sections.length} sections written`}><svg viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="8" /><circle cx="10" cy="10" r="8" pathLength={1} style={{ strokeDashoffset: 1 - ring } as CSSProperties} /></svg><span className="ax-num">{written}/{sections.length}</span></span>
        )}
      </footer>
      <Popover key={card ?? "none"} open={!!shown} onClose={() => open(null)} anchor={anchor} focusOnOpen={false} side="bottom" width={280} role="note" aria-label={shown?.title}>
        {shown && <div className="ax-deep-research-progress__card"><p><Tile source={shown} /><span className="ax-cut">{shown.domain}</span><span>{SAY[shown.status]}</span></p><b>{shown.title}</b>{shown.quote && <blockquote>{quote()}</blockquote>}{!!shown.sections?.length && <small>Feeds {shown.sections.map((id) => sections.find((s) => s.id === id)?.title).filter(Boolean).join(", ")}</small>}</div>}
      </Popover>
    </section>
  );
}

const css = /* css */ `
.ax-deep-research-progress { --ui-rshc-blue: var(--x-blue); width: 100%; container-type: inline-size; overflow: hidden; }
.ax-deep-research-progress__head { display: flex; align-items: center; gap: 8px; padding: 10px 10px 10px 14px; min-height: 48px; }
.ax-deep-research-progress__head h3 { font-size: 13px; font-weight: 600; }
.ax-deep-research-progress__model { display: grid; width: 12px; height: 12px; } .ax-deep-research-progress__model > * { width: 100%; height: 100%; }
.ax-deep-research-progress__time { display: flex; align-items: center; gap: 4px; margin-left: auto; font-size: 12px; color: var(--x-muted); }
[data-status="done"] .ax-deep-research-progress__time { color: var(--x-green); }
.ax-deep-research-progress__grid { position: relative; border-block: 1px solid var(--x-border); }
.ax-deep-research-progress__line { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
.ax-deep-research-progress__line path { fill: none; stroke: color-mix(in srgb, var(--ui-rshc-blue) 45%, transparent); }
.ax-deep-research-progress__line [data-light] { stroke: var(--ui-rshc-blue); stroke-width: 2.5; stroke-linecap: round; stroke-dasharray: .16 1.2; stroke-dashoffset: .16; animation: ax-deep-research-progress-light 1.5s linear infinite; }
@keyframes ax-deep-research-progress-light { to { stroke-dashoffset: -1.04; } }
.ax-deep-research-progress__sources { position: relative; height: ${ROW * 5}px; }
.ax-deep-research-progress__sources ul { position: absolute; inset: 0; overflow-y: auto; scrollbar-width: none; }
.ax-deep-research-progress__sources[data-more] ul { mask-image: linear-gradient(#000 calc(100% - 40px), transparent); }
.ax-deep-research-progress__source { display: flex; align-items: center; gap: 10px; height: ${ROW}px; padding: 0 14px; cursor: pointer; transition: background-color .2s; }
.ax-deep-research-progress__source:hover, .ax-deep-research-progress__source[aria-selected="true"] { background: var(--x-subtle); }
.ax-deep-research-progress__source[data-now] { background: color-mix(in srgb, var(--ui-rshc-blue) 7%, transparent); }
.ax .ax-deep-research-progress__source:focus-visible { outline-offset: -2px; }
.ax-deep-research-progress__source:is([data-status="queued"], [data-status="skipped"]) > :not(.ax-deep-research-progress__state) { opacity: .6; }
.ax-deep-research-progress__source[data-status="skipped"] .ax-deep-research-progress__names > :first-child { text-decoration: line-through; text-decoration-color: var(--x-faint); }
.ax-deep-research-progress__names { display: grid; flex: 1; min-width: 0; line-height: 17px; } .ax-deep-research-progress__names > :last-child { font-size: 12px; color: var(--x-muted); }
.ax-deep-research-progress__state { font-size: 12px; color: var(--x-muted); flex: none; } [data-status="read"] > .ax-deep-research-progress__state { color: var(--x-green); display: grid; }
.ax-deep-research-progress__tile { display: grid; place-items: center; width: 22px; height: 22px; flex: none; border-radius: 6px; background: var(--x-surface); box-shadow: inset 0 0 0 1px var(--x-border); font-size: 11px; font-weight: 600; line-height: 1; overflow: hidden; }
.ax-deep-research-progress__tile > :is(svg, img) { width: 14px; height: 14px; } .ax-deep-research-progress__tile[data-full] > * { width: 100%; height: 100%; }
.ax-deep-research-progress__tile[data-letter] { background: var(--x-subtle); }
.ax-deep-research-progress__sections { padding: 4px 14px; border-top: 1px solid var(--x-border); min-width: 0; }
.ax-deep-research-progress__sections > li { display: flex; gap: 9px; padding: 7px 0; } .ax-deep-research-progress__sections > li > div { flex: 1; min-width: 0; }
.ax-deep-research-progress__sections > .ax-deep-research-progress__empty, .ax-deep-research-progress__empty { padding: 16px 14px; color: var(--x-muted); }
.ax-deep-research-progress__mark { display: grid; place-items: center; width: 16px; height: 16px; margin-top: 2px; flex: none; color: var(--x-green); }
.ax-deep-research-progress__mark svg { animation: ax-pop .3s var(--x-ease); }
.ax-deep-research-progress__mark i { width: 13px; height: 13px; border-radius: 50%; border: 1.5px solid var(--x-border2); } .ax-deep-research-progress__mark i[data-on] { border-top-color: var(--ui-rshc-blue); animation: ax-spin .9s linear infinite; }
.ax-deep-research-progress__title { display: flex; align-items: center; gap: 8px; min-height: 20px; font-weight: 500; } [data-status="queued"] > div > .ax-deep-research-progress__title > .ax-cut { color: var(--x-muted); }
.ax-deep-research-progress__title .ax-tag { height: 18px; line-height: 18px; }
.ax-deep-research-progress__deeper { position: relative; margin-left: auto; flex: none; font-size: 12px; font-weight: 400; color: var(--x-muted); border-radius: 4px; transition: opacity .15s; } .ax-deep-research-progress__deeper::after { content: ""; position: absolute; inset: -6px; } .ax-deep-research-progress__deeper:hover { color: var(--x-ink); }
.ax-deep-research-progress__sub { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--x-muted); min-height: 20px; }
.ax-deep-research-progress__sub > .ax-cut { flex: 1; } .ax-deep-research-progress__words { flex: none; }
.ax-deep-research-progress__cites { display: flex; align-items: center; flex: none; } .ax-deep-research-progress__cites > span:not(.ax-sr) { margin-left: -5px; animation: ax-deep-research-progress-drop .45s var(--x-ease); } .ax-deep-research-progress__cites > :first-child { margin-left: 0 !important; } .ax-deep-research-progress__cites small { margin-left: 3px; }
.ax-deep-research-progress__cites .ax-deep-research-progress__tile { width: 16px; height: 16px; border-radius: 5px; font-size: 9px; box-shadow: 0 0 0 1.5px var(--x-surface), inset 0 0 0 1px var(--x-border); } .ax-deep-research-progress__cites .ax-deep-research-progress__tile > :is(svg, img) { width: 10px; height: 10px; }
@keyframes ax-deep-research-progress-drop { from { opacity: 0; transform: translate(-14px, -8px) scale(1.3); } }
.ax-deep-research-progress__foot { display: flex; align-items: center; gap: 16px; min-height: 44px; padding: 8px 14px; font-size: 12px; color: var(--x-muted); }
.ax-deep-research-progress__foot > span { display: flex; align-items: center; gap: 5px; white-space: nowrap; } .ax-deep-research-progress__foot b { font-weight: 500; color: var(--x-ink); }
.ax-deep-research-progress__roll { animation: ax-deep-research-progress-roll .3s var(--x-ease); } @keyframes ax-deep-research-progress-roll { from { transform: translateY(6px); opacity: 0; } }
.ax-deep-research-progress__foot > .ax-btn, .ax-deep-research-progress__foot > .ax-deep-research-progress__ring { margin-left: auto; }
.ax-deep-research-progress__ring circle { fill: none; stroke: var(--x-border); stroke-width: 2.5; } .ax-deep-research-progress__ring svg { transform: rotate(-90deg); } .ax-deep-research-progress__ring circle + circle { stroke: var(--x-green); stroke-dasharray: 1; transition: stroke-dashoffset .5s var(--x-ease); }
.ax-deep-research-progress__card { font-size: 12px; line-height: 18px; } .ax-deep-research-progress__card p { display: flex; align-items: center; gap: 7px; margin: 0 0 6px; } .ax-deep-research-progress__card p > :last-child { margin-left: auto; opacity: .65; }
.ax-deep-research-progress__card b { font-weight: 500; font-size: 13px; } .ax-deep-research-progress__card blockquote { margin: 6px 0 0; padding-left: 9px; border-left: 2px solid var(--x-border2); } .ax-deep-research-progress__card mark { color: inherit; background: color-mix(in srgb, var(--x-amber) 28%, transparent); border-radius: 2px; } .ax-deep-research-progress__card small { display: block; margin-top: 6px; font-size: 12px; opacity: .65; }
@container (max-width: 459.9px) { .ax-deep-research-progress__foot > span > span:last-child:not(.ax-num) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
@container (min-width: 600px) {
  .ax-deep-research-progress__grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 32px; }
  .ax-deep-research-progress__sources { height: auto; border-right: 1px solid var(--x-border); }
  .ax-deep-research-progress__sections { border-top: 0; padding-left: 4px; }
}
@media (hover: hover) { @container (min-width: 600px) { .ax-deep-research-progress__sections > li:not(:hover, :focus-within) .ax-deep-research-progress__deeper { opacity: 0; } } }
`;
