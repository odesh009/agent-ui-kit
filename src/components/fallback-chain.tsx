"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AxButton, Icon, Mark, Styles, cx } from "../lib/core";
import { AgentStyles, curve, formatDuration, formatMoney, useBoxes, useNow } from "../lib/agent";
import { Tooltip } from "./tooltip";

export type FallbackAttempt = {
  id: string;
  model: string;
  provider?: string;
  providerLogo?: ReactNode;
  region?: string;
  logo?: ReactNode;
  status: "waiting" | "trying" | "failed" | "answered" | "skipped";
  /** When it started, in ms on the same clock as `now` */
  startedAt?: number;
  /** Milliseconds */
  duration?: number;
  /** Milliseconds until it gives up */
  timeout?: number;
  /** US dollars */
  cost?: number;
  /** Why it failed, e.g. "Rate limited · 429" */
  reason?: string;
  /** Extra line in the hover card */
  note?: string;
  details?: { label: string; value: string }[];
};
export type ChainEnd = { name: string; logo?: ReactNode; text?: string; details?: { label: string; value: string }[] };
export type FallbackChainProps = {
  /** The models in the order they're tried */
  attempts: FallbackAttempt[];
  /** What was asked */
  title?: string;
  /** The route on the request node, e.g. "openrouter/auto" */
  route?: string;
  /** Where the request came from */
  request?: ChainEnd;
  /** Where the answer goes; its preview shows once a model answered */
  response?: ChainEnd;
  /** A clock you control for the live timer */
  now?: number;
  /** Shows Retry once every model failed */
  onRetry?: () => void;
  className?: string;
};

const WORD = { waiting: "Waiting", trying: "Trying", failed: "Failed", answered: "Answered", skipped: "Not needed" };

export function FallbackChain({ attempts, title = "Request", route, request, response, now, onRetry, className }: FallbackChainProps) {
  const root = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const trying = attempts.some((a) => a.status === "trying");
  const tick = useNow(trying && now === undefined, 100);
  // The live time is only known in the browser
  const clock = now ?? (mounted ? tick : undefined);
  const time = (a: FallbackAttempt) => (a.duration !== undefined ? a.duration : a.status === "trying" && a.startedAt !== undefined && clock !== undefined ? Math.max(0, clock - a.startedAt) : undefined);

  const started = attempts.filter((a) => a.status === "failed" || a.status === "answered" || a.status === "trying");
  const winner = attempts.find((a) => a.status === "answered");
  const failed = attempts.length > 0 && attempts.every((a) => a.status === "failed");
  const total = started.reduce((sum, a) => sum + (time(a) ?? 0), 0), cost = attempts.reduce((sum, a) => sum + (a.cost ?? 0), 0);
  const summary = winner ? `Answered in ${formatDuration(total)}` : failed ? `All ${attempts.length} models failed` : started.length ? `Attempt ${started.length} of ${attempts.length}` : "Waiting";
  const lastFail = attempts.findLast((a) => a.status === "failed");
  const boxes = useBoxes(root, [attempts.map((a) => a.id + a.status).join(), route]);

  const from = boxes.request, to = boxes.response, tree = !!from && !!boxes.m0 && boxes.m0.y > from.y + from.h - 1;
  const lines = attempts.map((a, i) => {
    const b = boxes[`m${i}`];
    if (!from || !b) return null;
    const x = from.x + 14, y = b.y + b.h / 2;
    const d = tree ? `M${x} ${from.y + from.h}V${y - 8}Q${x} ${y} ${x + 8} ${y}H${b.x}` : curve(from.x + from.w, from.y + from.h / 2, b.x, y, "x");
    return <g key={i} data-status={a.status}><path d={d} pathLength={a.status === "failed" ? 1 : undefined} />{a.status === "trying" && <path d={d} pathLength={1} className="ax-fallback-chain__light" />}{a.status === "failed" && <path className="ax-fallback-chain__break" d={`M${b.x - 10} ${y - 3.5}l7 7m0-7l-7 7`} />}</g>;
  });
  const won = winner ? boxes[`m${attempts.indexOf(winner)}`] : undefined;

  const rows = (list: ({ label: string; value?: ReactNode } | false | undefined)[]) => <dl className="ax-fallback-chain__rows">{list.map((r, i) => r && r.value !== undefined && r.value !== "" && <div key={i}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>;
  const end = (side: "request" | "response", info?: ChainEnd) => {
    const show = side === "request" || !!winner;
    return (
      <Tooltip side="bottom" disabled={!info} className="ax-fallback-chain__tip" content={info && <div className="ax-fallback-chain__hover"><b>{info.name}</b>{info.text && show && <p>{info.text}</p>}{side === "response" && !winner && <p>No answer yet</p>}{rows(info.details ?? [])}</div>}>
        <div tabIndex={0} role="group" aria-label={side === "request" ? `Request${info ? ` from ${info.name}` : ""}` : `Response${info ? ` to ${info.name}` : ""}`} className="ax-card ax-fallback-chain__end" data-node={side} data-side={side} data-on={(side === "response" && !!winner) || undefined}>
          {info ? <Mark name={info.name} size={18}>{info.logo}</Mark> : <Icon name={side === "request" ? "up" : "check"} size={16} />}
          <span><b className="ax-cut">{side === "request" ? "Request" : "Response"}</b><span className="ax-cut">{side === "request" ? route ?? info?.name : winner ? info?.name ?? winner.model : failed ? "No answer" : "Waiting"}</span></span>
        </div>
      </Tooltip>
    );
  };

  return (
    <div className={cx("ax ax-fallback-chain", className)}>
      <Styles id="fallback-chain" css={css} /><AgentStyles />
      <div className="ax-fallback-chain__top">
        <h3 className="ax-cut" title={title}>{title}</h3>
        <span role="status" data-state={winner ? "answered" : failed ? "failed" : undefined}>{summary}<span className="ax-sr">{!winner && lastFail && `. ${lastFail.model}: ${lastFail.reason ?? "failed"}`}</span></span>
        <span className="ax-num ax-fallback-chain__sum">{!winner && total > 0 && formatDuration(total)}{cost > 0 && <span>{formatMoney(cost)}</span>}</span>
        {failed && onRetry && <AxButton tone="secondary" onClick={onRetry}><Icon name="refresh" size={14} />Retry</AxButton>}
      </div>
      <div ref={root} className="ax-fallback-chain__flow">
        <svg className="ax-fallback-chain__lines" aria-hidden="true">{lines}{!tree && to && won && <g key={winner!.id} data-status="answered"><path className="ax-fallback-chain__out" pathLength={1} d={curve(won.x + won.w, won.y + won.h / 2, to.x, to.y + to.h / 2, "x")} /></g>}</svg>
        {end("request", request)}
        <ol className="ax-fallback-chain__models" aria-label="Models in the order they are tried">
          {!attempts.length && <li className="ax-muted">No models on this route</li>}
          {attempts.map((a, i) => {
            const ms = time(a), place = [a.provider, a.region].filter(Boolean).join(" · ");
            return (
              <li key={`${a.id}-${i}`}>
                <Tooltip side="bottom" className="ax-fallback-chain__tip" content={<div className="ax-fallback-chain__hover"><b>{a.model}</b>{a.note && <p>{a.note}</p>}{rows([{ label: "Provider", value: place }, { label: "Status", value: a.reason ?? WORD[a.status] }, { label: "Time", value: ms !== undefined ? formatDuration(ms) : undefined }, { label: "Timeout", value: a.timeout ? formatDuration(a.timeout) : undefined }, { label: "Cost", value: a.cost !== undefined ? formatMoney(a.cost) : undefined }, ...(a.details ?? [])])}</div>}>
                  <div tabIndex={0} role="group" aria-label={`${i + 1}. ${a.model}`} className="ax-card ax-fallback-chain__model" data-node={`m${i}`} data-status={a.status}>
                    <Mark name={a.model} size={18}>{a.logo}</Mark>
                    <b className="ax-cut" title={a.model}>{a.model}</b>
                    {place && <span className="ax-fallback-chain__provider">{a.providerLogo && <span>{a.providerLogo}</span>}<span className="ax-cut">{place}</span></span>}
                    <span className="ax-fallback-chain__state">{a.status === "trying" ? <i /> : a.status === "failed" ? <Icon name="close" size={13} strokeWidth={2.2} /> : a.status === "answered" ? <Icon name="check" size={13} strokeWidth={2.4} /> : null}<span className="ax-cut">{a.status === "failed" ? a.reason ?? WORD.failed : WORD[a.status]}</span></span>
                    <span className="ax-num ax-fallback-chain__time">{ms !== undefined ? formatDuration(ms) : ""}</span>
                    {a.status === "trying" && !!a.timeout && ms !== undefined && <i className="ax-fallback-chain__limit" aria-hidden="true" style={{ transform: `scaleX(${Math.min(1, ms / a.timeout)})` }} />}
                  </div>
                </Tooltip>
              </li>
            );
          })}
        </ol>
        {end("response", response)}
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-fallback-chain { width: 100%; container-type: inline-size; }
.ax-fallback-chain__top { display: flex; align-items: center; gap: 10px; min-height: 28px; margin-bottom: 12px; font-size: 12px; color: var(--x-muted); }
.ax-fallback-chain__top h3 { font-size: 13px; font-weight: 600; color: var(--x-ink); } .ax-fallback-chain__top [role="status"] { white-space: nowrap; margin-left: auto; font-variant-numeric: tabular-nums; }
.ax-fallback-chain__top [data-state="answered"] { color: var(--x-green); } .ax-fallback-chain__top [data-state="failed"] { color: var(--x-red); }
.ax-fallback-chain__sum { display: flex; gap: 10px; }
.ax-fallback-chain__flow { position: relative; display: grid; gap: 14px; }
.ax-fallback-chain__lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ax-fallback-chain__lines path { fill: none; stroke: var(--x-border2); stroke-width: 1.25; transition: stroke .3s; }
.ax-fallback-chain__lines [data-status="waiting"] path, .ax-fallback-chain__lines [data-status="skipped"] path { stroke-dasharray: 3 4; }
.ax-fallback-chain__lines [data-status="failed"] path { stroke: var(--x-red); } .ax-fallback-chain__lines [data-status="failed"] path:first-child { stroke-dasharray: .5 .12 .2 1; opacity: .6; } .ax-fallback-chain__lines .ax-fallback-chain__break { stroke-width: 1.75; stroke-linecap: round; }
.ax-fallback-chain__lines [data-status="trying"] path { stroke: color-mix(in srgb, var(--x-blue) 45%, transparent); } .ax-fallback-chain__lines [data-status="answered"] path { stroke: var(--x-green); stroke-width: 1.5; }
.ax-fallback-chain__lines [data-status] .ax-fallback-chain__light { stroke: var(--x-blue); stroke-width: 2.5; stroke-linecap: round; stroke-dasharray: .18 1.2; stroke-dashoffset: .18; animation: ax-fallback-chain-light 1.3s linear infinite; } @keyframes ax-fallback-chain-light { to { stroke-dashoffset: -1.02; } }
.ax-fallback-chain__out { stroke-dasharray: 1; animation: ax-fallback-chain-draw .5s var(--x-ease); } @keyframes ax-fallback-chain-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.ax-fallback-chain__end, .ax-fallback-chain__model { position: relative; display: flex; align-items: center; gap: 8px; min-width: 0; }
.ax-fallback-chain :is(.ax-fallback-chain__end, .ax-fallback-chain__model):focus-visible { outline: 2px solid var(--x-focus); outline-offset: 1px; }
.ax-fallback-chain__end { padding: 8px 10px; justify-self: start; max-width: 100%; } .ax-fallback-chain__end > span:last-child { display: grid; min-width: 0; font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-fallback-chain__end b { font-size: 13px; line-height: 18px; font-weight: 500; color: var(--x-ink); } .ax-fallback-chain__end > svg { color: var(--x-muted); flex: none; }
.ax-fallback-chain__end[data-side="response"] { opacity: .6; transition: opacity .3s, box-shadow .3s; } .ax-fallback-chain__end[data-on] { opacity: 1; box-shadow: 0 0 0 1px var(--x-green); }
.ax-fallback-chain__models { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; padding-left: 38px; }
.ax-fallback-chain__model { height: 38px; padding: 0 10px; font-size: 12px; overflow: hidden; } .ax-fallback-chain__model b { font-size: 13px; font-weight: 500; flex: none; max-width: 60%; margin-right: auto; }
.ax-fallback-chain__model:is([data-status="waiting"], [data-status="skipped"]) > * { opacity: .6; }
.ax-fallback-chain__provider { display: none; align-items: center; gap: 5px; color: var(--x-muted); min-width: 0; } .ax-fallback-chain__provider > :first-child:not(.ax-cut) { width: 14px; height: 14px; } .ax-fallback-chain__provider svg { width: 100%; height: 100%; }
.ax-fallback-chain__state { display: flex; align-items: center; gap: 4px; color: var(--x-muted); flex: 0 1 auto; min-width: 44px; } .ax-fallback-chain__state svg { flex: none; }
[data-status="failed"] .ax-fallback-chain__state { color: var(--x-red); } [data-status="answered"] .ax-fallback-chain__state { color: var(--x-green); } [data-status="trying"] .ax-fallback-chain__state { color: var(--x-blue); }
.ax-fallback-chain__state i { width: 11px; height: 11px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--x-blue) 25%, transparent); border-top-color: var(--x-blue); animation: ax-spin .8s linear infinite; flex: none; }
.ax-fallback-chain__time { min-width: 34px; text-align: right; color: var(--x-muted); }
.ax-fallback-chain__limit { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--x-blue); opacity: .5; transform-origin: 0 0; }
.ax-fallback-chain__hover { max-width: 260px; padding: 4px 2px; font-size: 12px; line-height: 17px; font-weight: 400; white-space: normal; text-align: left; } .ax-fallback-chain__hover b { font-weight: 500; } .ax-fallback-chain__hover p { margin: 3px 0 0; opacity: .75; display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; }
.ax-fallback-chain__rows { margin: 5px 0 0; display: grid; gap: 2px; } .ax-fallback-chain__rows:empty { display: none; } .ax-fallback-chain__rows div { display: flex; justify-content: space-between; gap: 16px; } .ax-fallback-chain__rows dt { opacity: .65; } .ax-fallback-chain__rows dd { margin: 0; font-variant-numeric: tabular-nums; }
@container (max-width: 519.9px) { .ax-fallback-chain__end[data-side="response"] { display: none; } .ax-fallback-chain__sum { display: none; } }
@container (min-width: 520px) { .ax-fallback-chain__flow { grid-template-columns: minmax(100px, auto) minmax(0, 1fr) minmax(100px, auto); gap: 0 clamp(36px, 7cqw, 64px); align-items: center; } .ax-fallback-chain__models { padding: 0; } .ax-fallback-chain__end { max-width: 150px; } }
@container (min-width: 680px) { .ax-fallback-chain__provider { display: flex; flex: 0 100 auto; min-width: 40px; margin-right: 6px; } }
`;
