"use client";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, curve } from "../lib/agent";
import { AxButton, Icon, Styles, cx, useControllable, useWidth } from "../lib/core";
import { Popover } from "./popover";

export type OverlapPerson = {
  id: string;
  name: string;
  /** What they work on */
  note?: string;
};
export type OverlapConflict = {
  id: string;
  /** One or two words: Contradicts, Same files */
  label: string;
  /** The full sentence */
  title: string;
  /** high needs a decision, medium is a heads-up, low is minor */
  severity: "high" | "medium" | "low";
  /** Whose agents are involved; harness is a key of `harnesses` */
  sides: { personId: string; agentName: string; harness?: string }[];
};
export type AgentOverlapMapProps = {
  people: OverlapPerson[];
  /** The open conflicts */
  conflicts: OverlapConflict[];
  /** Name and logo per harness key */
  harnesses?: Record<string, { name?: string; logo?: ReactNode }>;
  /** The conflict whose card is open */
  selectedConflictId?: string | null;
  /** The person whose agent's card is open */
  selectedPersonId?: string | null;
  /** The conflict pointed at */
  highlightedConflictId?: string | null;
  onSelectConflict?: (id: string | null) => void;
  onSelectPerson?: (id: string | null) => void;
  onHighlightConflict?: (id: string | null) => void;
  /** Smallest height of the map in px */
  height?: number;
  title?: string;
  className?: string;
};

const RANK = { high: 0, medium: 1, low: 2 }, WORD = { high: "Needs a decision", medium: "Heads-up", low: "Minor" }, TONE = { high: "red", medium: "amber", low: "gray" };
const CHIP = 46, BADGE = 28;
/** The first word with a letter in it */
const first = (name: string) => name.split(/\s+/).find((w) => /\p{L}/u.test(w)) ?? name;
const NONE: Record<string, { name?: string; logo?: ReactNode }> = {};

export function AgentOverlapMap({ people, conflicts, harnesses = NONE, selectedConflictId, selectedPersonId, highlightedConflictId, onSelectConflict, onSelectPerson, onHighlightConflict, height: least = 0, title = "Agent overlaps", className }: AgentOverlapMapProps) {
  const root = useRef<HTMLElement>(null);
  const width = useWidth(root, 720) - 26, narrow = width < 534;
  const [conflictId, setConflict] = useControllable<string | null>(selectedConflictId, null, onSelectConflict), [personId, setPerson] = useControllable<string | null>(selectedPersonId, null, onSelectPerson), [lit, setLit] = useControllable<string | null>(highlightedConflictId, null, onHighlightConflict);
  const [agentKey, setAgentKey] = useState<string | null>(null), [hotAgent, setHotAgent] = useState<string | null>(null);

  type Agent = { key: string; person: OverlapPerson; name: string; harness?: string; conflicts: string[] };
  const agents = new Map<string, Agent>();
  const list = conflicts.filter((c, i) => conflicts.findIndex((o) => o.id === c.id) === i).map((c) => {
    const keys: string[] = [];
    for (const s of c.sides) { const person = people.find((p) => p.id === s.personId), key = `${s.personId}\n${s.agentName}`; if (!person || keys.includes(key)) continue; keys.push(key); const a = agents.get(key) ?? { key, person, name: s.agentName, harness: s.harness, conflicts: [] }; a.conflicts.push(c.id); agents.set(key, a); }
    return { ...c, keys, severity: c.severity in RANK ? c.severity : ("low" as const) };
  }).filter((c) => c.keys.length).sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  const calm = people.filter((p) => ![...agents.values()].some((a) => a.person.id === p.id));

  // Each conflict pulls its agents to opposite sides; a side is then ordered by where its conflicts sit
  const side: Record<string, 0 | 1> = {}, tally = [0, 0];
  const put = (k: string, s: 0 | 1) => { side[k] = narrow ? 0 : s; tally[s]++; };
  list.forEach((c) => c.keys.forEach((k, i) => { if (k in side) return; const near = c.keys.slice(0, i).concat(c.keys.slice(i + 1)).filter((o) => o in side), right = near.filter((o) => side[o] === 1).length; put(k, near.length && right * 2 !== near.length ? (right * 2 > near.length ? 0 : 1) : tally[0] <= tally[1] ? 0 : 1); }));
  const mean = (a: Agent) => a.conflicts.reduce((s, id) => s + list.findIndex((c) => c.id === id), 0) / a.conflicts.length;
  const cols = [0, 1].map((s) => [...agents.values()].filter((a) => side[a.key] === s).sort((a, b) => mean(a) - mean(b)));
  const step = CHIP + 12, bstep = BADGE + 18, H = Math.max(least, cols[0].length * step, cols[1].length * step, list.length * bstep) + 8;
  const chip = narrow ? Math.min(150, width * 0.46) : Math.min(196, width * 0.31), badge = narrow ? Math.min(124, width * 0.4) : 134;
  const at: Record<string, { x: number; y: number; s: number }> = {};
  cols.forEach((col, s) => col.forEach((a, i) => (at[a.key] = { x: s ? width - chip : 0, y: ((i + 0.5) * H) / col.length - CHIP / 2, s })));
  const bx = narrow ? width - badge : (width - badge) / 2, by = (i: number) => ((i + 0.5) * H) / list.length - BADGE / 2;

  const openAgent = agentKey && agents.has(agentKey) && agents.get(agentKey)!.person.id === personId ? agentKey : personId ? [...agents.values()].find((a) => a.person.id === personId)?.key ?? null : null;
  const focusC = lit ?? conflictId, focusA = hotAgent ?? openAgent, any = !!(focusC || focusA);
  const conflictOn = (c: (typeof list)[number]) => (focusC ? c.id === focusC : focusA ? c.keys.includes(focusA) : false);
  const agentOn = (a: Agent) => (focusC ? !!list.find((c) => c.id === focusC)?.keys.includes(a.key) : focusA ? a.key === focusA || list.some((c) => c.keys.includes(focusA) && c.keys.includes(a.key)) : false);
  const showConflict = (id: string | null) => { if (personId !== null) setPerson(null); setConflict(id); };
  const showAgent = (a: Agent | null) => { if (conflictId !== null) setConflict(null); setAgentKey(a?.key ?? null); setPerson(a?.person.id ?? null); };
  const logo = (h?: string) => h && harnesses[h]?.logo;
  const needs = list.filter((c) => c.severity === "high").length;

  return (
    <section ref={root} className={cx("ax ax-agent-overlap-map", className)} aria-label={title}>
      <Styles id="agent-overlap-map" css={css} /><AgentStyles />
      <div className="ax-card ax-agent-overlap-map__card">
        <header><b className="ax-cut">{title}</b>{list.length > 0 && <span className="ax-num ax-muted">{list.length} open{needs ? `, ${needs} to decide` : ""}</span>}</header>
        {!list.length ? <div className="ax-agent-overlap-map__calm"><Icon name="check" size={18} /><b>No overlaps right now</b><p>Everyone's agents are in sync</p></div> : <>
          <div className="ax-agent-overlap-map__map" data-any={any || undefined} style={{ height: H }}>
            <svg aria-hidden="true">{list.flatMap((c, i) => c.keys.map((k) => { const a = at[k], y1 = a.y + CHIP / 2, x1 = a.s ? a.x : chip, x2 = a.s ? bx + badge : bx;
              return <path key={`${c.id}${k}`} d={curve(x1, y1, x2, by(i) + BADGE / 2, "x")} pathLength={c.severity === "low" ? undefined : 1} data-severity={c.severity} data-on={conflictOn(c) || undefined} style={{ "--i": i } as CSSProperties} />; }))}</svg>
            {cols.map((col, s) => <ul key={s} aria-label={s ? "More agents" : "Agents"}>{col.map((a) => { const is = openAgent === a.key, p = at[a.key], count = a.conflicts.length, worst = list.find((c) => c.keys.includes(a.key))!.severity;
              return <li key={a.key} className="ax-agent-overlap-map__agent" data-on={agentOn(a) || undefined} style={{ left: p.x, top: p.y, width: chip, height: CHIP }}>
                <button type="button" aria-expanded={is} aria-haspopup="dialog" aria-label={`${a.person.name}'s ${a.name}, ${count} ${count === 1 ? "overlap" : "overlaps"}`} onClick={() => showAgent(is ? null : a)} onPointerEnter={() => setHotAgent(a.key)} onPointerLeave={() => setHotAgent(null)} onFocus={() => setHotAgent(a.key)} onBlur={() => setHotAgent(null)}>
                  <PixelMark id={a.key} size={20} active={agentOn(a)} /><span><b className="ax-cut" dir="auto">{first(a.person.name)}</b><small className="ax-cut">{logo(a.harness)}{!(narrow && logo(a.harness)) && a.name}</small></span><i className="ax-num" data-severity={worst} aria-hidden="true">{count}</i></button>
                <Popover open={is} onClose={() => showAgent(null)} width={264} align={s ? "end" : "start"} aria-label={`${a.person.name}'s ${a.name}`}><div className="ax-agent-overlap-map__info"><p><b dir="auto">{a.person.name}</b></p><p className="ax-agent-overlap-map__with">{logo(a.harness)}{a.name}{a.harness && harnesses[a.harness]?.name && harnesses[a.harness].name !== a.name ? `, ${harnesses[a.harness].name}` : ""}</p>{a.person.note && <p className="ax-muted">{a.person.note}</p>}
                  <ul>{a.conflicts.map((id) => { const c = list.find((x) => x.id === id)!; return <li key={id}><button type="button" onClick={() => showConflict(id)}><i data-severity={c.severity} /><span className="ax-cut" title={c.title}>{c.label}</span><small>{WORD[c.severity]}</small></button></li>; })}</ul></div></Popover>
              </li>; })}</ul>)}
            <ul aria-label="Overlaps">{list.map((c, i) => { const is = conflictId === c.id;
              return <li key={c.id} className="ax-agent-overlap-map__conflict" data-on={conflictOn(c) || undefined} style={{ left: bx, top: by(i), width: badge, height: BADGE, "--i": i } as CSSProperties}>
                <button type="button" data-severity={c.severity} aria-expanded={is} aria-haspopup="dialog" aria-label={`${c.label}: ${c.title}. ${WORD[c.severity]}`} onClick={() => showConflict(is ? null : c.id)} onPointerEnter={() => setLit(c.id)} onPointerLeave={() => setLit(null)} onFocus={() => setLit(c.id)} onBlur={() => setLit(null)}><i data-severity={c.severity} /><span className="ax-cut">{c.label}</span></button>
                <Popover open={is} onClose={() => showConflict(null)} width={280} align={narrow ? "end" : "center"} aria-label={c.label}><div className="ax-agent-overlap-map__info"><div><Tag tone={TONE[c.severity]}>{WORD[c.severity]}</Tag><AxButton square aria-label="Close" onClick={() => showConflict(null)}><Icon name="close" size={14} /></AxButton></div><p><b>{c.label}</b></p><p>{c.title}</p>
                  <ul>{c.keys.map((k) => { const a = agents.get(k)!; return <li key={k}><button type="button" onClick={() => showAgent(a)}><PixelMark id={k} size={16} /><span className="ax-cut" dir="auto">{a.person.name}</span><small>{logo(a.harness)}{a.name}</small></button></li>; })}</ul></div></Popover>
              </li>; })}</ul>
          </div>
          <footer>{(["high", "medium", "low"] as const).map((s) => <span key={s}><i data-severity={s} />{WORD[s]}</span>)}{calm.length > 0 && <span className="ax-agent-overlap-map__sync ax-cut" title={calm.map((p) => p.name).join(", ")}><Icon name="check" size={13} />In sync: {calm.map((p) => first(p.name)).join(", ")}</span>}</footer>
        </>}
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-agent-overlap-map { display: block; width: 100%; container-type: inline-size; --high: var(--ui-overlap-high, var(--x-red)); --medium: var(--ui-overlap-medium, var(--x-amber)); --low: var(--ui-overlap-low, var(--x-faint)); }
.ax-agent-overlap-map__card { padding: 0 12px; }
.ax-agent-overlap-map__card > header { display: flex; align-items: center; justify-content: space-between; gap: 10px; height: 46px; }
.ax-agent-overlap-map__card > header b { font-weight: 550; }
.ax-agent-overlap-map__card > header span { font-size: 12px; flex: none; }
.ax-agent-overlap-map__calm { display: grid; justify-items: center; gap: 3px; padding: 26px 0 34px; }
.ax-agent-overlap-map__calm svg { color: var(--x-green); }
.ax-agent-overlap-map__calm b { font-weight: 550; }
.ax-agent-overlap-map__calm p { color: var(--x-muted); }
.ax-agent-overlap-map__map { position: relative; }
.ax-agent-overlap-map__map > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-agent-overlap-map [data-severity="high"] { --tone: var(--high); }
.ax-agent-overlap-map [data-severity="medium"] { --tone: var(--medium); }
.ax-agent-overlap-map [data-severity="low"] { --tone: var(--low); }
.ax-agent-overlap-map__map path { fill: none; stroke: var(--tone); stroke-width: 1.5; opacity: .5; transition: opacity .2s; stroke-dasharray: 1; animation: ax-agent-overlap-map-draw .7s var(--x-ease) calc(var(--i) * 70ms) backwards; }
.ax-agent-overlap-map__map path[data-severity="low"] { stroke-dasharray: 3 4; animation: ax-agent-overlap-map-fade .5s ease calc(var(--i) * 70ms) backwards; }
.ax-agent-overlap-map__map[data-any] path { opacity: .12; }
.ax-agent-overlap-map__map[data-any] path[data-on] { opacity: 1; }
.ax-agent-overlap-map__map > ul > li { position: absolute; transition: opacity .2s; }
.ax-agent-overlap-map__map[data-any] > ul > li:not([data-on]) { opacity: .4; }
.ax-agent-overlap-map__agent > button { display: flex; align-items: center; gap: 9px; width: 100%; height: 100%; padding: 0 10px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border), 0 1px 2px rgb(0 0 0 / .04); text-align: left; transition: box-shadow .2s; }
.ax-agent-overlap-map__map button:is(:hover, [aria-expanded="true"]) { box-shadow: 0 0 0 1px var(--x-border2), 0 3px 8px -4px rgb(0 0 0 / .2); }
.ax-agent-overlap-map__agent > button > span { display: grid; flex: 1; min-width: 0; line-height: 16px; }
.ax-agent-overlap-map__agent b { font-weight: 550; }
.ax-agent-overlap-map small { font-size: 12px; color: var(--x-muted); }
.ax-agent-overlap-map small > :first-child { display: inline-grid; vertical-align: middle; margin: -2px 5px 0 0; }
.ax-agent-overlap-map__agent > button > i { font-style: normal; font-size: 12px; min-width: 18px; height: 18px; line-height: 18px; border-radius: 9px; text-align: center; color: color-mix(in srgb, var(--tone) 70%, var(--x-ink)); background: color-mix(in srgb, var(--tone) 14%, transparent); }
.ax-agent-overlap-map__conflict > button { display: flex; align-items: center; justify-content: center; gap: 7px; width: 100%; height: 100%; padding: 0 10px; border-radius: 14px; font-size: 12px; font-weight: 500; background: color-mix(in srgb, var(--tone) 8%, var(--x-surface)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--tone) 38%, transparent); transition: box-shadow .2s; animation: ax-agent-overlap-map-settle .35s var(--x-ease) calc(250ms + var(--i) * 70ms) backwards; }
.ax-agent-overlap-map__map .ax-agent-overlap-map__conflict > button:is(:hover, [aria-expanded="true"]) { box-shadow: 0 0 0 1.5px var(--tone); }
.ax-agent-overlap-map :is(.ax-agent-overlap-map__conflict > button, .ax-agent-overlap-map__info li button, footer span) > i { width: 7px; height: 7px; border-radius: 50%; background: var(--tone); flex: none; }
.ax-agent-overlap-map i[data-severity="low"]:empty { background: none !important; box-shadow: inset 0 0 0 1.5px var(--tone); }
.ax-agent-overlap-map__conflict > button[data-severity="high"] > i { animation: ax-agent-overlap-map-breathe 1.8s ease-in-out infinite; }
.ax-agent-overlap-map__card > footer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; margin-top: 8px; padding: 10px 0 12px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
.ax-agent-overlap-map__card > footer span { display: inline-flex; align-items: center; gap: 6px; }
.ax-agent-overlap-map__card > footer .ax-agent-overlap-map__sync { display: block; margin-left: auto; }
.ax-agent-overlap-map__sync svg { display: inline; vertical-align: -2px; margin-right: 4px; color: var(--x-green); }
.ax-agent-overlap-map__info { font-size: 13px; line-height: 18px; }
.ax-agent-overlap-map__info b { font-weight: 550; }
.ax-agent-overlap-map__info > div { display: flex; align-items: center; justify-content: space-between; margin: -3px -4px 5px 0; }
.ax-agent-overlap-map__info > .ax-agent-overlap-map__with { display: flex; align-items: center; gap: 5px; }
.ax-agent-overlap-map__info ul { margin: 8px -6px -4px !important; padding-top: 6px !important; border-top: 1px solid var(--x-border); }
.ax-agent-overlap-map__info li button { display: flex; align-items: center; gap: 8px; width: 100%; height: 28px; padding: 0 6px; border-radius: var(--x-rs); }
.ax-agent-overlap-map__info li button:hover { background: var(--x-hover); box-shadow: none; }
.ax-agent-overlap-map__info li small { margin-left: auto; flex: none; }
@keyframes ax-agent-overlap-map-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-overlap-map-fade { from { opacity: 0; } }
@keyframes ax-agent-overlap-map-settle { from { opacity: 0; transform: scale(.9); } }
@keyframes ax-agent-overlap-map-breathe { 50% { box-shadow: 0 0 0 4px color-mix(in srgb, var(--tone) 25%, transparent); } }
`;
