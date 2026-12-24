"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Icon, Live, Mark, Styles, cx, useWidth } from "../lib/core";
import { AgentStyles, curve, useBoxes } from "../lib/agent";

export type Contender = {
  id: string;
  /** What makes this attempt different */
  name: string;
  icon?: ReactNode;
  /** A quiet line, e.g. "118 words · 2.1s" */
  meta?: string;
  /** What it produced */
  output?: string;
};
export type JudgeVerdict = {
  /** Contender id */
  winner: string;
  reason?: string;
  /** For the upper and the lower contender */
  scores?: [number, number] | number[];
};
export type JudgeBracketProps = {
  /** In seed order – 2, 4, 8 or 16; neighbours meet in the first round */
  contenders: Contender[];
  /** By match "round:match", counted from 0 */
  verdicts?: Record<string, JudgeVerdict>;
  /** The match the judge works on right now, same key */
  judging?: string;
  /** Who judges */
  judge?: string;
  /** What the attempts are for */
  task?: string;
  /** Use the winner – without it the final has no button */
  onPick?: (winner: Contender) => void;
  title?: string;
  className?: string;
};
type Match = { key: string; round: number; index: number; sides: (Contender | undefined)[]; winner?: Contender; verdict?: JudgeVerdict };

export function JudgeBracket({ contenders, verdicts = {}, judging, judge, task, onPick, title = "Judge", className }: JudgeBracketProps) {
  const root = useRef<HTMLElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [height, setHeight] = useState<number>();
  const width = useWidth(root, 720);

  // An odd number leaves empty places; whoever meets one moves on
  const rounds = Math.max(1, Math.ceil(Math.log2(Math.max(2, Math.min(16, contenders.length)))));
  const matches: Match[][] = [];
  for (let r = 0; r < rounds; r++) matches.push(Array.from({ length: 2 ** (rounds - r - 1) }, (_, m) => {
    const sides = r ? [matches[r - 1][m * 2].winner, matches[r - 1][m * 2 + 1].winner] : [contenders[m * 2], contenders[m * 2 + 1]];
    const key = `${r}:${m}`, verdict = verdicts[key], bye = !r && !sides[1] ? sides[0] : undefined;
    return { key, round: r, index: m, sides, verdict, winner: bye ?? sides.find((s) => s && s.id === verdict?.winner) };
  }));
  const all = matches.flat(), final = matches[rounds - 1][0], champion = final.winner;
  const narrow = width < rounds * 168;
  const working = all.find((m) => m.key === judging && !m.winner);
  const current = all.find((m) => m.key === picked) ?? working ?? (champion ? final : all.findLast((m) => m.winner && m.verdict)) ?? all[0];
  const named = (r: number) => (r === rounds - 1 ? "Final" : r === rounds - 2 ? "Semifinals" : r === rounds - 3 ? "Quarterfinals" : `Round ${r + 1}`);
  const boxes = useBoxes(board, [contenders.length, narrow]);
  const played = all.filter((m) => m.winner && m.verdict).length;
  const wins = (id: string) => all.filter((m) => m.winner?.id === id && m.verdict).length;
  const leader = champion ?? contenders.reduce<Contender | undefined>((best, c) => (wins(c.id) > (best ? wins(best.id) : 0) ? c : best), undefined);

  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const measure = () => setHeight(el.offsetHeight || undefined);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const focus = (m?: Match) => m && board.current?.querySelector<HTMLElement>(`[data-match="${m.key}"]`)?.focus();
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape" && picked !== null) { event.stopPropagation(); return setPicked(null); }
    const at = all.find((m) => m.key === (event.target as HTMLElement).dataset.match);
    if (!at || event.metaKey || event.ctrlKey || event.altKey) return;
    const to = { ArrowRight: matches[at.round + 1]?.[at.index >> 1], ArrowLeft: matches[at.round - 1]?.[at.index * 2], ArrowDown: matches[at.round][at.index + 1], ArrowUp: matches[at.round][at.index - 1] }[event.key];
    if (/^Arrow/.test(event.key)) { event.preventDefault(); focus(to); }
  };
  const label = (m: Match) => `${named(m.round)}${matches[m.round].length > 1 ? `, match ${m.index + 1}` : ""}: ${m.sides.map((s) => s?.name ?? "open").join(" against ")}. ${m.winner ? `${m.winner.name} won` : m === working ? "Being judged" : "Not judged yet"}`;
  const slot = (m: Match, i: number) => {
    const c = m.sides[i], won = !!c && m.winner?.id === c.id, lost = !!m.winner && !won, score = m.verdict?.scores?.[i];
    return (
      <span key={`${i}${c?.id ?? ""}`} className="ax-judge-bracket__slot" data-won={won || undefined} data-lost={lost || undefined} data-new={(m.round > 0 && !!c) || undefined}>
        {c ? <><Mark name={c.name} size={16}>{c.icon}</Mark><span className={cx("ax-cut", m === working && "ax-shimmer")} title={c.name}>{c.name}</span></> : <span className="ax-judge-bracket__open">{m.round || !contenders.length ? "Open" : "No opponent"}</span>}
        {score !== undefined && Number.isFinite(score) && <span className="ax-num">{score.toFixed(1)}</span>}{won && (score === undefined || m.round === rounds - 1) && <Icon name="check" size={12} strokeWidth={2.4} />}
      </span>
    );
  };

  return (
    <section ref={root} className={cx("ax ax-card ax-judge-bracket", className)} aria-label={title} data-narrow={narrow || undefined} onKeyDown={keys}>
      <Styles id="judge-bracket" css={css} /><AgentStyles />
      <Live>{working ? label(working) : champion ? `${champion.name} won the final` : ""}</Live>
      <header className="ax-judge-bracket__head"><h3>{title}</h3>{task && <span className="ax-cut ax-muted" title={task}>{task}</span>}<span className="ax-judge-bracket__ahead ax-cut">{champion ? <><b>{champion.name}</b> won</> : leader ? <><b>{leader.name}</b> is ahead</> : `${played} of ${all.length} judged`}</span></header>
      <div ref={board} className="ax-judge-bracket__board" style={{ "--n": 2 ** (rounds - 1) } as CSSProperties}>
        {!narrow && <svg className="ax-judge-bracket__lines" aria-hidden="true">{all.map((m) => {
          const a = boxes[m.key], b = boxes[`${m.round + 1}:${m.index >> 1}`];
          if (!a || !b) return null;
          const d = curve(a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h * (m.index % 2 ? 0.75 : 0.25), "x"), way = champion && m.winner?.id === champion.id;
          return <g key={m.key}><path d={d} data-lost={(!!champion && !way) || undefined} data-done={!!m.winner || undefined} />{way && <path d={d} pathLength={1} className="ax-judge-bracket__way" style={{ "--i": m.round } as CSSProperties} />}</g>;
        })}</svg>}
        {matches.map((list, r) => (
          <div key={r} className="ax-judge-bracket__round" role="group" aria-label={named(r)}>
            <p>{named(r)}{r === rounds - 1 && champion && <svg className="ax-judge-bracket__cup" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4h10v6a5 5 0 01-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 15v4M8 20h8" /></svg>}</p>
            <div>{list.map((m) => <button key={m.key} type="button" data-match={m.key} data-node={m.key} aria-pressed={current === m} aria-label={label(m)} className="ax-judge-bracket__match" data-working={m === working || undefined} data-final={(r === rounds - 1 && !!champion) || undefined} onClick={() => setPicked(picked === m.key ? null : m.key)}>{slot(m, 0)}{slot(m, 1)}</button>)}</div>
          </div>
        ))}
      </div>
      <div className="ax-judge-bracket__panel" style={{ height }}>
        <div ref={body} aria-live="polite" className="ax-judge-bracket__body">
          <p className="ax-judge-bracket__why"><b>{named(current.round)}{matches[current.round].length > 1 && ` · Match ${current.index + 1}`}</b><span>{current.winner && current.verdict ? current.verdict.reason ?? `${current.winner.name} was preferred` : current === working ? <span className="ax-shimmer">{judge ?? "The judge"} is comparing…</span> : current.winner ? "Moves on without an opponent" : "Not judged yet"}</span>{judge && current.verdict && <span className="ax-judge-bracket__judge">{judge}</span>}</p>
          <div className="ax-judge-bracket__answers" key={current.key}>
            {current.sides.map((c, i) => (
              <div key={i} data-won={(!!c && current.winner?.id === c.id) || undefined} data-lost={(!!c && !!current.winner && current.winner.id !== c.id) || undefined}>
                {c ? <><p><Mark name={c.name} size={16}>{c.icon}</Mark><b className="ax-cut">{c.name}</b>{current.winner?.id === c.id && <span className="ax-judge-bracket__won"><Icon name="check" size={12} strokeWidth={2.4} />Preferred</span>}{current.verdict?.scores?.[i] !== undefined && <span className="ax-num">{current.verdict.scores[i].toFixed(1)}</span>}</p><div tabIndex={0} role="group" aria-label={`Answer of ${c.name}`}>{c.output ?? "No output kept"}</div>{c.meta && <small>{c.meta}</small>}</> : <span className="ax-judge-bracket__open">Waiting for the match before</span>}
              </div>
            ))}
          </div>
          {onPick && champion && current === final && <div className="ax-judge-bracket__use"><AxButton tone="primary" onClick={() => onPick(champion)}>Use {champion.name}</AxButton></div>}
        </div>
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-judge-bracket { width: 100%; container-type: inline-size; overflow: hidden; }
.ax-judge-bracket__head { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 8px 14px; font-size: 12px; } .ax-judge-bracket__head h3 { font-size: 13px; font-weight: 600; } .ax-judge-bracket__ahead { margin-left: auto; color: var(--x-muted); flex: none; max-width: 50%; } .ax-judge-bracket__ahead b { font-weight: 500; color: var(--x-ink); }
.ax-judge-bracket__board { position: relative; display: flex; gap: 36px; padding: 4px 14px 16px; }
.ax-judge-bracket__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; } .ax-judge-bracket__lines path { fill: none; stroke: var(--x-border); stroke-width: 1.25; transition: opacity .3s; } .ax-judge-bracket__lines [data-done] { stroke: var(--x-border2); } .ax-judge-bracket__lines [data-lost] { stroke-dasharray: 3 4; opacity: .7; }
.ax-judge-bracket__lines .ax-judge-bracket__way { stroke: var(--x-blue); stroke-width: 1.75; stroke-dasharray: 1; animation: ax-judge-bracket-draw .5s calc(var(--i) * .4s) var(--x-ease) backwards; } @keyframes ax-judge-bracket-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.ax-judge-bracket__round { display: flex; flex-direction: column; flex: 1 1 0; min-width: 0; } .ax-judge-bracket__round > p { display: flex; align-items: center; gap: 6px; height: 24px; font-size: 12px; color: var(--x-muted); } .ax-judge-bracket__cup { color: var(--x-blue); animation: ax-pop .4s .8s var(--x-ease) backwards; }
.ax-judge-bracket__round > div { flex: 1; display: flex; flex-direction: column; justify-content: space-around; gap: 12px; min-height: calc(var(--n) * 74px - 12px); }
.ax-judge-bracket__match { display: block; width: 100%; height: 62px; border-radius: 8px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); transition: box-shadow .2s; } .ax-judge-bracket__match:hover { box-shadow: 0 0 0 1px var(--x-border2); } .ax-judge-bracket__match[aria-pressed="true"] { box-shadow: 0 0 0 1px var(--x-faint); } .ax-judge-bracket__match[data-working] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-blue) 50%, transparent); } .ax-judge-bracket__match[data-final] { box-shadow: 0 0 0 1.5px var(--x-blue); }
.ax-judge-bracket__slot { display: flex; align-items: center; gap: 7px; height: 31px; padding: 0 9px; font-size: 12px; transition: opacity .3s; } .ax-judge-bracket__slot + .ax-judge-bracket__slot { box-shadow: inset 0 1px var(--x-border); } .ax-judge-bracket__slot > .ax-cut { flex: 1; } .ax-judge-bracket__slot .ax-num { color: var(--x-muted); } .ax-judge-bracket__slot > svg { color: var(--x-green); flex: none; }
.ax-judge-bracket__slot[data-won] { font-weight: 500; } .ax-judge-bracket__slot[data-lost] > * { opacity: .5; } .ax-judge-bracket__slot[data-new] > * { animation: ax-judge-bracket-slide .4s var(--x-ease); } @keyframes ax-judge-bracket-slide { from { transform: translateX(-22px); opacity: 0; } } .ax-judge-bracket__open { color: var(--x-faint); font-size: 12px; }
.ax-judge-bracket__panel { border-top: 1px solid var(--x-border); overflow: hidden; transition: height .32s var(--x-ease); } .ax-judge-bracket__body { padding: 12px 14px 14px; }
.ax-judge-bracket__why { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 12px; color: var(--x-muted); margin-bottom: 10px; } .ax-judge-bracket__why b { font-weight: 500; color: var(--x-ink); } .ax-judge-bracket__judge { margin-left: auto; color: var(--x-faint); }
.ax-judge-bracket__answers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; animation: ax-judge-bracket-in .3s ease; } @keyframes ax-judge-bracket-in { from { opacity: 0; } }
.ax-judge-bracket__answers > div { padding: 9px 11px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--x-border); min-width: 0; transition: opacity .3s; } .ax-judge-bracket__answers > [data-won] { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--x-blue) 50%, transparent); } .ax-judge-bracket__answers > [data-lost] { opacity: .65; }
.ax-judge-bracket__answers p { display: flex; align-items: center; gap: 7px; font-size: 12px; } .ax-judge-bracket__answers p b { font-weight: 500; flex: 1; } .ax-judge-bracket__won { display: flex; align-items: center; gap: 3px; color: var(--x-green); } .ax-judge-bracket__answers [tabindex] { margin-top: 6px; max-height: 118px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; line-height: 18px; color: var(--x-muted); scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; } .ax-judge-bracket__answers small { display: block; margin-top: 6px; font-size: 12px; color: var(--x-faint); }
.ax-judge-bracket__use { display: flex; justify-content: flex-end; margin-top: 12px; }
.ax-judge-bracket[data-narrow] .ax-judge-bracket__board { flex-direction: column; gap: 10px; } .ax-judge-bracket[data-narrow] .ax-judge-bracket__round > div { min-height: 0; gap: 6px; } .ax-judge-bracket[data-narrow] .ax-judge-bracket__match { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); height: 34px; } .ax-judge-bracket[data-narrow] .ax-judge-bracket__slot { height: 34px; } .ax-judge-bracket[data-narrow] .ax-judge-bracket__slot + .ax-judge-bracket__slot { box-shadow: inset 1px 0 var(--x-border); }
@container (max-width: 519.9px) { .ax-judge-bracket__answers { grid-template-columns: minmax(0, 1fr); } .ax-judge-bracket__head > .ax-muted { display: none; } }
`;
