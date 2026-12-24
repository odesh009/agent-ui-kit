"use client";
import type { CSSProperties, ReactNode } from "react";
import { Live, Mark, Styles, cx } from "../lib/core";
import { AgentStyles, PixelMark, clamp } from "../lib/agent";

export type BeliefSource = {
  id: string;
  title: string;
  domain?: string;
  /** The source's logo, about 14px */
  icon?: ReactNode;
  /** Makes it a link */
  href?: string;
  /** 0–100: how sure the agent is afterwards that the answer is yes. Leave it out while it reads */
  belief?: number;
  /** Why it moved */
  note?: string;
};
export type BeliefTrailProps = {
  /** In reading order */
  sources: BeliefSource[];
  /** How many sources it plans to read; the ones to come wait as loading rows */
  expected?: number;
  /** How sure it was before it read anything */
  prior?: number;
  /** The two ends of the scale */
  labels?: { no: string; yes: string };
  agent?: { id: string; name: string; color?: string };
  /** What the agent answers */
  question?: string;
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const ROW = 46, HEAD = 26;
const real = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function BeliefTrail({ sources: given, expected, prior = 50, labels = { no: "No", yes: "Yes" }, agent = { id: "researcher", name: "Researcher" }, question, title = "Belief trail", className }: BeliefTrailProps) {
  const sources = given.filter((s, i) => given.findIndex((o) => o.id === s.id) === i);
  let at = real(prior) ? clamp(prior, 0, 100) : 50;
  const rows = sources.map((s, i) => {
    const reading = s.belief === undefined, from = at;
    if (real(s.belief)) at = clamp(s.belief, 0, 100);
    return { s, i, reading, from, to: at, move: Math.round(at) - Math.round(from) };
  });
  const read = rows.filter((r) => !r.reading).length, plan = Math.max(sources.length, real(expected) ? Math.floor(expected) : 0);
  const done = read > 0 && read === plan;
  const waiting = Math.min(12, plan - sources.length), last = rows[rows.length - 1];
  const yes = at > 50, sure = Math.round(yes ? at : 100 - at), verdict = Math.round(at) === 50 ? "Undecided" : yes ? labels.yes : labels.no;
  const total = (rows.length + waiting + 1) * ROW;
  const tone = (move: number) => (move > 0 ? "var(--yes)" : move < 0 ? "var(--no)" : "var(--flat)");
  const y = (i: number) => i * ROW + ROW / 2;
  const piece = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`;
  const status = done ? `${verdict} · ${sure}%` : `Reading ${Math.min(plan, read + 1)}/${plan}`;

  return (
    <section className={cx("ax ax-card ax-belief-trail", className)} aria-label={title}>
      <Styles id="belief-trail" css={css} /><AgentStyles />
      <div className="ax-belief-trail__head">
        <PixelMark id={agent.id} color={agent.color ?? "blue"} size={18} active={!done && plan > 0} /><span className="ax-sr">{agent.name}</span>
        <b>{title}</b>{question && <span className="ax-cut ax-muted" title={question}>{question}</span>}
        <span className="ax-belief-trail__status ax-num" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="6" /><circle cx="8" cy="8" r="6" pathLength={1} style={{ strokeDashoffset: 1 - (plan ? read / plan : 0) }} /></svg>{plan ? status : "No sources yet"}</span>
      </div>
      <div className="ax-belief-trail__body">
        <div className="ax-belief-trail__scale" aria-hidden="true">
          <div className="ax-belief-trail__ends"><span className="ax-cut">{labels.no}</span><span className="ax-cut">{labels.yes}</span></div>
          <div className="ax-belief-trail__plot" style={{ height: total }}>
            <svg viewBox={`0 0 100 ${total}`} preserveAspectRatio="none">
              <path className="ax-belief-trail__mid" d={`M50 0V${total}`} />
              {rows.map((r) => {
                const y1 = r.i ? y(r.i - 1) : 0, d = piece(r.from, y1, r.to, y(r.i));
                return r.reading ? <path key={r.s.id} className="ax-belief-trail__lead" d={piece(r.from, y1, r.from, y(r.i))} /> : <path key={`${r.s.id}-done`} className="ax-belief-trail__piece" d={d} pathLength={1} style={{ stroke: tone(r.move) }} />;
              })}
              {done && <path className="ax-belief-trail__piece" d={`M${at} ${y(last.i)}V${y(last.i + 1) - 8}`} pathLength={1} style={{ stroke: tone(yes ? 1 : Math.round(at) === 50 ? 0 : -1), animationDelay: ".45s" }} />}
            </svg>
            <i className="ax-belief-trail__start" style={{ left: `${rows[0]?.from ?? at}%` }} />
            {rows.map((r) => <span key={`${r.s.id}-${r.reading}`} className="ax-belief-trail__point" data-reading={r.reading || undefined} style={{ left: `${r.to}%`, top: y(r.i), "--tint": r.reading ? "var(--x-blue)" : tone(r.move), "--rung": `${100 - r.to}cqw` } as CSSProperties}><i /></span>)}
            {done && <span className="ax-belief-trail__verdict ax-num" style={{ left: `clamp(38px, ${at}%, 100% - 38px)`, top: y(last.i + 1), "--tint": tone(yes ? 1 : Math.round(at) === 50 ? 0 : -1) } as CSSProperties}>{verdict} · {sure}%</span>}
          </div>
        </div>
        <ol>
          {rows.map((r) => {
            const chip = <><i aria-hidden="true">{r.s.icon ?? <Mark name={r.s.domain ?? r.s.title} size={16} />}</i><span className="ax-cut">{r.s.title}</span></>;
            const hint = [r.s.domain, r.s.note].filter(Boolean).join(" · ") || undefined;
            return (
              <li key={r.s.id} data-reading={r.reading || undefined} title={hint}>
                <div>{r.s.href ? <a href={r.s.href} target="_blank" rel="noreferrer">{chip}</a> : <span>{chip}</span>}{(r.s.note || r.s.domain) && <small className="ax-cut ax-muted">{r.reading ? "Reading…" : hint}</small>}</div>
                {r.reading ? <span className="ax-sr">, reading it now</span> : <><span className="ax-belief-trail__move ax-num" aria-hidden="true" style={{ "--tint": tone(r.move) } as CSSProperties}>{r.move > 0 ? `+${r.move}` : r.move < 0 ? `−${-r.move}` : "±0"}</span><span className="ax-sr">, {Math.round(r.to)}% {labels.yes} after it, {r.move ? `moved ${Math.abs(r.move)} toward ${r.move > 0 ? labels.yes : labels.no}` : "not moved"}</span></>}
              </li>
            );
          })}
          {Array.from({ length: waiting }, (_, i) => <li key={`wait-${i}`} className="ax-belief-trail__wait" aria-hidden="true"><div><i /><i /></div></li>)}
          <li className="ax-belief-trail__end" aria-hidden={!done || undefined}>{done && <><b>Verdict</b><span className="ax-sr">: {status}</span></>}</li>
        </ol>
      </div>
      <Live>{plan ? status : ""}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-belief-trail { width: 100%; container-type: inline-size; --yes: var(--x-blue); --no: var(--aui-pink, #e0559b); --flat: var(--x-faint); }
.ax-belief-trail__head { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--x-border); }
.ax-belief-trail__head b { font-weight: 600; white-space: nowrap; }
.ax-belief-trail__status { display: inline-flex; align-items: center; gap: 6px; flex: none; margin-inline-start: auto; font-size: 12px; font-weight: 500; }
.ax-belief-trail__status circle { fill: none; stroke: var(--x-border2); stroke-width: 2.5; }
.ax-belief-trail__status circle + circle { stroke: var(--x-blue); stroke-dasharray: 1 2; transform: rotate(-90deg); transform-origin: center; transition: stroke-dashoffset .4s var(--x-ease); }
.ax-belief-trail__body { display: flex; direction: ltr; padding: 6px 14px 8px; }
.ax-belief-trail__scale { width: 210px; flex: none; padding-right: 18px; }
.ax-belief-trail__ends { display: flex; justify-content: space-between; gap: 8px; height: ${HEAD}px; align-items: center; font-size: 12px; font-weight: 500; color: var(--no); }
.ax-belief-trail__ends span:last-child { color: var(--yes); }
.ax-belief-trail__plot { position: relative; container-type: inline-size; }
.ax-belief-trail__plot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.ax-belief-trail__plot path { fill: none; vector-effect: non-scaling-stroke; stroke-width: 2; stroke-linecap: round; }
.ax-belief-trail__plot .ax-belief-trail__mid { stroke: var(--x-border2); stroke-width: 1; stroke-dasharray: 2 4; }
.ax-belief-trail__piece { animation: ax-belief-trail-draw .5s var(--x-ease) both; }
.ax-belief-trail__plot .ax-belief-trail__lead { stroke: var(--x-border2); stroke-width: 1.5; stroke-dasharray: 3 4; animation: ax-belief-trail-draw .5s var(--x-ease); }
.ax-belief-trail__start { position: absolute; top: -3px; width: 6px; height: 6px; margin-left: -3px; border-radius: 50%; background: var(--x-border2); }
.ax-belief-trail__point { position: absolute; width: 0; height: 0; }
.ax-belief-trail__point i { position: absolute; left: -4.5px; top: -4.5px; width: 9px; height: 9px; border-radius: 50%; background: var(--tint); box-shadow: 0 0 0 3px var(--x-surface); animation: ax-belief-trail-pop .35s .35s var(--x-ease) both; }
.ax-belief-trail__point:not([data-reading])::before { content: ""; position: absolute; left: 8px; top: -.5px; width: calc(var(--rung) + 6px); border-top: 1px dashed color-mix(in srgb, var(--tint) 45%, transparent); transform-origin: 0 0; animation: ax-belief-trail-rung .4s .5s var(--x-ease) both; }
.ax-belief-trail__point:not([data-reading])::after { content: ""; position: absolute; left: -9px; top: -9px; width: 18px; height: 18px; border-radius: 50%; background: radial-gradient(var(--tint), transparent 70%); opacity: 0; animation: ax-belief-trail-spark .7s .1s ease-out; }
.ax-belief-trail__point[data-reading] i { animation: ax-belief-trail-pulse 1s ease-in-out infinite alternate; }
.ax-belief-trail__verdict { position: absolute; transform: translate(-50%, -50%); padding: 0 9px; border-radius: 99px; background: color-mix(in srgb, var(--tint) 15%, var(--x-surface)); color: color-mix(in srgb, var(--tint) 70%, var(--x-ink)); font-size: 12px; line-height: 22px; font-weight: 600; white-space: nowrap; animation: ax-belief-trail-land .4s .75s var(--x-ease) both; }
.ax-belief-trail ol { flex: 1; min-width: 0; padding-top: ${HEAD}px; }
.ax-belief-trail li { display: flex; align-items: center; gap: 10px; height: ${ROW}px; border-radius: 6px; animation: ax-in .4s var(--x-ease); }
.ax-belief-trail li > div { flex: 1; min-width: 0; display: grid; }
.ax-belief-trail li :is(a, div > span) { display: flex; align-items: center; gap: 7px; min-width: 0; font-weight: 500; }
.ax-belief-trail li a { border-radius: 4px; }
.ax-belief-trail li a:hover .ax-cut { text-decoration: underline; text-underline-offset: 3px; }
.ax-belief-trail li a i, .ax-belief-trail li span > i { display: grid; place-items: center; width: 16px; height: 16px; flex: none; }
.ax-belief-trail small { padding-left: 23px; font-size: 12px; line-height: 16px; }
.ax-belief-trail li[data-reading] { background: linear-gradient(90deg, transparent 30%, color-mix(in srgb, var(--x-blue) 9%, transparent) 50%, transparent 70%) 150% 0 / 220% 100%; animation: ax-belief-trail-sweep 1.9s linear infinite; }
.ax-belief-trail__move { flex: none; min-width: 34px; text-align: right; font-size: 12px; font-weight: 500; color: color-mix(in srgb, var(--tint) 75%, var(--x-ink)); }
.ax-belief-trail__wait i { height: 8px; border-radius: 4px; background: var(--x-subtle); width: 58%; }
.ax-belief-trail__wait i + i { width: 34%; margin-top: 7px; }
.ax-belief-trail__end b { font-weight: 600; animation: ax-in .4s .7s var(--x-ease) both; }
@keyframes ax-belief-trail-draw { from { clip-path: inset(0 -20px 100%); } to { clip-path: inset(-10px -20px); } }
@keyframes ax-belief-trail-pop { from { transform: scale(0); } }
@keyframes ax-belief-trail-rung { from { transform: scaleX(0); } }
@keyframes ax-belief-trail-spark { from { transform: scale(.4); opacity: .9; } to { transform: scale(2); opacity: 0; } }
@keyframes ax-belief-trail-pulse { from { transform: scale(.75); opacity: .6; } to { transform: scale(1.1); } }
@keyframes ax-belief-trail-land { from { opacity: 0; transform: translate(-50%, -90%) scale(.8); } }
@keyframes ax-belief-trail-sweep { from { background-position: 150% 0; } to { background-position: -60% 0; } }
@container (max-width: 480px) { .ax-belief-trail__head > .ax-muted, .ax-belief-trail__move { display: none; } .ax-belief-trail__scale { width: 112px; padding-right: 12px; } }
`;
