"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, curve, toneColor, useBoxes } from "../lib/agent";
import { Fold, Icon, Live, Styles, cx } from "../lib/core";

export type ConsensusAgent = {
  id: string;
  name: string;
  /** Blue, purple, pink, orange and teal in turn when left out */
  color?: string;
};
export type ConsensusOption = {
  id: string;
  label: string;
  /** A few words under the label */
  detail?: string;
  /** A 14px icon before the label */
  icon?: ReactNode;
};
export type ConsensusVote = {
  /** Id of the agent */
  agent: string;
  /** Id of its pick; leave it out while the agent is still thinking */
  option?: string;
  /** Shown when it disagrees with the consensus */
  reason?: string;
};
export type AgentConsensusProps = {
  agents: ConsensusAgent[];
  options: ConsensusOption[];
  /** One per agent, its latest pick */
  votes: ConsensusVote[];
  /** More than this share of the agents makes a consensus */
  quorum?: number;
  /** The round of the debate, shown in the status while it runs */
  round?: number;
  /** What the agents answer, next to the title */
  question?: string;
  title?: string;
  className?: string;
};

const COLORS = ["blue", "purple", "pink", "orange", "teal"];

export function AgentConsensus({ agents, options, votes, quorum = 0.5, round, question, title = "Consensus", className }: AgentConsensusProps) {
  const heading = useId();
  const board = useRef<HTMLDivElement>(null);
  const boxes = useBoxes(board, [agents, options]);
  const color = new Map(agents.map((a, i) => [a.id, toneColor(a.color ?? COLORS[i % 5])]));
  const known = new Map(options.map((o) => [o.id, o]));
  const vote = new Map(votes.filter((v) => color.has(v.agent)).map((v) => [v.agent, v]));
  const pick = (id: string) => { const o = vote.get(id)?.option; return o !== undefined && known.has(o) ? o : undefined; };

  // Who moved: the line an agent leaves pulls back while the new one draws out
  const picks = agents.map((a) => `${a.id}>${pick(a.id) ?? ""}`), key = picks.join("|");
  const [seen, setSeen] = useState({ key, picks });
  const [leaving, setLeaving] = useState<string[]>([]);
  if (seen.key !== key) {
    setSeen({ key, picks });
    setLeaving((old) => [...new Set([...old, ...seen.picks])].filter((p) => !p.endsWith(">") && !picks.includes(p)));
  }
  useEffect(() => { if (!leaving.length) return; const timer = setTimeout(() => setLeaving([]), 450); return () => clearTimeout(timer); }, [leaving]);

  const answered = agents.filter((a) => pick(a.id)).length;
  const count = (id: string) => agents.filter((a) => pick(a.id) === id).length;
  const best = options.reduce<ConsensusOption | undefined>((top, o) => (!top || count(o.id) > count(top.id) ? o : top), undefined);
  const winner = best && agents.length && count(best.id) > 0 && count(best.id) / agents.length > quorum && !options.some((o) => o !== best && count(o.id) === count(best.id)) ? best : undefined;
  const n = agents.length;
  const status = winner ? `${count(winner.id)} of ${n} agree` : n > 0 && answered === n ? "No consensus" : `${round !== undefined ? `Round ${round} · ` : ""}${answered} of ${n} answered`;
  const dissent = winner ? agents.filter((a) => pick(a.id) && pick(a.id) !== winner.id && vote.get(a.id)?.reason) : [];
  const last = useRef(dissent);
  if (dissent.length) last.current = dissent;

  const line = (id: string, gone?: boolean) => {
    const at = id.lastIndexOf(">"), agent = agents.find((a) => id === `${a.id}>${id.slice(at + 1)}`), option = id.slice(at + 1);
    const a = agent && boxes[`a:${agent.id}`], b = boxes[`o:${option}`];
    if (!agent || !a || !b) return null;
    const voters = agents.filter((x) => pick(x.id) === option), spread = gone ? 0 : (voters.indexOf(agent) - (voters.length - 1) / 2) * 5;
    const d = curve(a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2 + spread, "x"), against = !gone && winner && option !== winner.id;
    return (
      <g key={id} style={{ color: color.get(agent.id) }}>
        {/* The mask draws the line, so a dashed line can draw itself too */}
        <mask id={`${heading}-${id}`} maskUnits="userSpaceOnUse" x="-20" y="-20" width="4000" height="4000"><path d={d} pathLength={1} stroke="#fff" strokeWidth={6} className="ax-agent-consensus__draw" data-gone={gone || undefined} /></mask>
        <path d={d} mask={`url(#${heading}-${id})`} className="ax-agent-consensus__line" data-against={against || undefined} />
        {!gone && [0.05, 0.1, 0.16].map((l) => <path key={l} d={d} pathLength={1} strokeDasharray={`${l} 3`} className="ax-agent-consensus__spark" style={{ "--l": l } as CSSProperties} />)}
      </g>
    );
  };

  return (
    <section className={cx("ax ax-card ax-agent-consensus", className)} aria-labelledby={heading}>
      <Styles id="agent-consensus" css={css} /><AgentStyles />
      <div className="ax-agent-consensus__head">
        <b id={heading}>{title}</b>{question && <span className="ax-cut ax-muted" title={question}>{question}</span>}
        <span className="ax-agent-consensus__status ax-num" data-won={!!winner || undefined} aria-hidden="true">
          <svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="6" /><circle cx="8" cy="8" r="6" pathLength={1} strokeDasharray={`${n ? answered / n : 0} 1`} data-fill={answered > 0 || undefined} /></svg>{status}
        </span>
        <Live>{status}</Live>
      </div>
      <div ref={board} className="ax-agent-consensus__board" data-won={!!winner || undefined}>
        <svg className="ax-agent-consensus__lines" aria-hidden="true">{leaving.map((id) => line(id, true))}{picks.filter((p) => !p.endsWith(">")).map((id) => line(id))}</svg>
        <ul aria-label="Agents">
          {agents.map((a) => {
            const o = known.get(pick(a.id) ?? "");
            return (
              <li key={a.id} data-node={`a:${a.id}`} className="ax-agent-consensus__agent" style={{ "--c": color.get(a.id) } as CSSProperties}>
                <PixelMark id={a.id} color={color.get(a.id)} size={16} active={!o} /><span className="ax-cut" title={a.name}>{a.name}</span>
                <span className="ax-agent-consensus__pick ax-cut">{o ? <><span className="ax-sr">picks </span>{o.label}</> : "Thinking"}</span>
                <i className="ax-agent-consensus__port" data-on={!!o || undefined} aria-hidden="true" />
              </li>
            );
          })}
          {!agents.length && <li className="ax-muted">No agents yet</li>}
        </ul>
        <ul aria-label="Answers">
          {options.map((o) => {
            const c = count(o.id), won = winner?.id === o.id;
            return (
              <li key={o.id} data-node={`o:${o.id}`} className="ax-agent-consensus__option" data-won={won || undefined} data-lost={(winner && !won) || undefined}>
                <div className="ax-agent-consensus__label">{o.icon && <span className="ax-agent-consensus__icon">{o.icon}</span>}<b className="ax-cut" title={o.label}>{o.label}</b>
                  <span className="ax-agent-consensus__badge" data-on={won || undefined} aria-hidden={!won}><span><Icon name="check" size={12} />Consensus</span></span></div>
                <div className="ax-agent-consensus__detail"><span className="ax-agent-consensus__bars" aria-hidden="true">{agents.filter((a) => pick(a.id) === o.id).map((a) => <i key={a.id} style={{ background: color.get(a.id) }} />)}</span>
                  <span className="ax-num" key={c}>{c} {c === 1 ? "vote" : "votes"}</span>{o.detail && <span className="ax-cut" title={o.detail}>{o.detail}</span>}</div>
              </li>
            );
          })}
        </ul>
      </div>
      <Fold open={dissent.length > 0}>
        <ul className="ax-agent-consensus__dissent" aria-label="Who disagrees">
          {(dissent.length ? dissent : last.current).map((a) => <li key={a.id}><PixelMark id={a.id} color={color.get(a.id)} size={14} /><span><b style={{ color: `color-mix(in srgb, ${color.get(a.id)} 75%, var(--x-ink))` }}>{a.name}</b> disagrees: {vote.get(a.id)?.reason}</span></li>)}
        </ul>
      </Fold>
    </section>
  );
}

const css = /* css */ `
.ax-agent-consensus { --green: var(--ui-cnsc-green, var(--x-green)); width: 100%; container-type: inline-size; overflow: hidden; }
.ax-agent-consensus__head { display: flex; align-items: center; gap: 8px; min-height: 42px; padding: 0 14px; }
.ax-agent-consensus__head b { font-weight: 600; flex: none; }
.ax-agent-consensus__status { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; font-size: 12px; color: var(--x-muted); flex: none; transition: color .3s; }
.ax-agent-consensus__status[data-won] { color: color-mix(in srgb, var(--green) 75%, var(--x-ink)); }
.ax-agent-consensus__status svg { transform: rotate(-90deg); }
.ax-agent-consensus__status circle { fill: none; stroke: var(--x-border2); stroke-width: 2.5; }
.ax-agent-consensus__status circle + circle { stroke: none; transition: stroke-dasharray .5s var(--x-ease); }
.ax-agent-consensus__status circle[data-fill] { stroke: var(--x-blue); }
.ax-agent-consensus__status[data-won] circle[data-fill] { stroke: var(--green); }
.ax-agent-consensus__board { position: relative; display: grid; grid-template-columns: minmax(0, 5fr) minmax(60px, 3fr) minmax(0, 7fr); align-items: center; padding: 16px 14px; background: var(--ui-cnsc-layer, var(--x-subtle)); border-top: 1px solid var(--x-border); }
.ax-agent-consensus__board > ul { display: grid; gap: 8px; grid-column: 1; }
.ax-agent-consensus__board > ul + ul { grid-column: 3; }
.ax-agent-consensus__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ax-agent-consensus__lines path { fill: none; }
.ax-agent-consensus__line { stroke: currentColor; stroke-width: 1.75; transition: opacity .3s; }
.ax-agent-consensus__line[data-against] { stroke-dasharray: 4 4; opacity: .75; }
.ax-agent-consensus__draw { stroke-dasharray: 1 2; animation: ax-agent-consensus-draw .55s var(--x-ease) both; }
.ax-agent-consensus__draw[data-gone] { stroke-dashoffset: 1; animation: ax-agent-consensus-back .4s ease-in both; }
.ax-agent-consensus__spark { stroke: currentColor; stroke-width: 3.5; opacity: .3; stroke-dashoffset: calc(var(--l) - 1.25); animation: ax-agent-consensus-spark .6s ease-out backwards; }
.ax-agent-consensus__agent { position: relative; display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px 0 10px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: var(--x-shadow); font-weight: 500; }
.ax-agent-consensus__pick { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
.ax-agent-consensus__port { position: absolute; right: -4px; top: 50%; width: 8px; height: 8px; margin-top: -4px; border-radius: 50%; background: var(--x-border2); border: 2px solid var(--x-surface); transition: background-color .3s; }
.ax-agent-consensus__port[data-on] { background: var(--c); }
.ax-agent-consensus__option { height: 54px; padding: 7px 12px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-surface) 60%, transparent); box-shadow: 0 0 0 1px var(--x-border); transition: background-color .35s, box-shadow .35s, transform .35s var(--x-ease); }
.ax-agent-consensus__option > div { transition: opacity .35s; }
.ax-agent-consensus__option[data-won] { background: var(--x-surface); box-shadow: 0 0 0 1.5px var(--green), 0 6px 16px -8px color-mix(in srgb, var(--green) 50%, transparent); transform: translateY(-1px); }
.ax-agent-consensus__option[data-lost] > div { opacity: .6; }
.ax-agent-consensus__label { display: flex; align-items: center; gap: 6px; }
.ax-agent-consensus__label b { font-weight: 550; }
.ax-agent-consensus__icon { display: grid; width: 14px; height: 14px; flex: none; }
.ax-agent-consensus__badge { display: grid; grid-template-columns: 0fr; opacity: 0; margin-left: auto; flex: none; transition: grid-template-columns .4s var(--x-ease), opacity .3s; font-size: 12px; font-weight: 500; color: color-mix(in srgb, var(--green) 75%, var(--x-ink)); }
.ax-agent-consensus__badge[data-on] { grid-template-columns: 1fr; opacity: 1; }
.ax-agent-consensus__badge > span { min-width: 0; overflow: hidden; display: flex; align-items: center; gap: 3px; white-space: nowrap; }
.ax-agent-consensus__detail { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-agent-consensus__detail > :last-child:not(.ax-num) { margin-left: auto; }
.ax-agent-consensus__bars { display: flex; }
.ax-agent-consensus__bars:empty { display: none; }
.ax-agent-consensus__bars i { width: 4px; height: 11px; margin-right: 2px; border-radius: 1.5px; animation: ax-agent-consensus-land .35s var(--x-ease) .42s backwards; }
.ax-agent-consensus__detail .ax-num { animation: ax-in .3s var(--x-ease) backwards; }
.ax-agent-consensus__dissent { padding: 10px 14px 12px; display: grid; gap: 6px; border-top: 1px solid var(--x-border); }
.ax-agent-consensus__dissent li { display: flex; gap: 8px; color: var(--x-muted); }
.ax-agent-consensus__dissent svg { margin-top: 3px; }
.ax-agent-consensus__dissent b { font-weight: 550; }
@keyframes ax-agent-consensus-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-agent-consensus-back { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 1; } }
@keyframes ax-agent-consensus-spark { from { stroke-dashoffset: var(--l); } to { stroke-dashoffset: calc(var(--l) - 1.25); } }
@keyframes ax-agent-consensus-land { from { width: 0; margin: 0; transform: scaleY(0); } }
@container (max-width: 539px) {
  .ax-agent-consensus__board { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .ax-agent-consensus__board > ul + ul { grid-column: 1; }
  .ax-agent-consensus__lines, .ax-agent-consensus__port { display: none; }
  .ax-agent-consensus__pick { position: static; width: auto; height: auto; clip-path: none; margin-left: auto; font-size: 12px; font-weight: 400; color: var(--x-muted); }
  .ax-agent-consensus__head { flex-wrap: wrap; gap: 0 8px; padding: 9px 14px; }
  .ax-agent-consensus__head .ax-muted { order: 3; width: 100%; font-size: 12px; }
}
`;
