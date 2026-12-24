"use client";
import { useId, type CSSProperties, type ReactNode } from "react";
import { Icon, Mark, Styles, cx } from "../lib/core";
import { AgentStyles, Tag, formatDuration } from "../lib/agent";
import { Spinner } from "./spinner";

export type TraceKind = "load" | "tokenize" | "prefill" | "cache" | "decode" | "stream" | "other";
export type TraceStep = {
  id: string;
  label: string;
  detail?: string;
  kind?: TraceKind;
  /** Ms from the start of the request */
  start: number;
  /** Left out while the step runs */
  end?: number;
};
export type InferenceTraceProps = {
  /** Name, a detail line (quantization, machine) and the maker's logo */
  model: { name: string; detail?: string; icon?: ReactNode };
  steps: TraceStep[];
  /** Ms since the request started – running steps reach up to it */
  now?: number;
  /** Length of the time axis in ms, to keep the scale still while the request runs */
  span?: number;
  /** When the first token came, in ms */
  firstToken?: number;
  /** Tokens generated so far */
  tokens?: number;
  /** Tokens per second */
  speed?: number;
  /** Read to screen readers as the section's name */
  title?: string;
  className?: string;
};

const COLORS: Record<TraceKind, string> = {
  load: "var(--x-amber)", tokenize: "var(--x-faint)", prefill: "var(--x-blue)", cache: "color-mix(in srgb, var(--x-blue) 50%, var(--x-surface))",
  decode: "var(--x-green)", stream: "color-mix(in srgb, var(--x-green) 50%, var(--x-surface))", other: "var(--x-faint)",
};
const good = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const SECOND = 1000, MINUTE = 60_000, HOUR = 3_600_000;
const STEPS = [...[1, 2, 5, 10, 20, 50, 100, 200, 500], ...[1, 2, 5, 10, 15, 30].map((n) => n * SECOND), ...[1, 2, 5, 10, 15, 30].map((n) => n * MINUTE), ...[1, 2, 6, 12, 24].map((n) => n * HOUR)];
const axisText = (t: number, step: number) => (t === 0 ? "0" : step >= HOUR ? `${t / HOUR} h` : step >= MINUTE ? `${t / MINUTE} min` : t >= SECOND ? `${+(t / SECOND).toFixed(2)} s` : `${t} ms`);

export function InferenceTrace({ model, steps, now, span, firstToken, tokens, speed, title = "Inference trace", className }: InferenceTraceProps) {
  const id = useId();
  const seen = new Set<string>();
  const list = steps.filter((s) => !seen.has(s.id) && seen.add(s.id)).map((s) => {
    const start = Math.max(0, good(s.start) ? s.start : 0), running = !good(s.end);
    const waiting = running && good(now) && start > now;
    const end = waiting ? start : running ? Math.max(start, good(now) ? now : start) : Math.max(start, s.end!);
    return { ...s, start, end, waiting, running: running && !waiting, tint: COLORS[s.kind ?? "other"] ?? COLORS.other };
  });
  const busy = list.some((s) => s.running || s.waiting);
  const last = Math.max(0, ...list.filter((s) => !s.waiting).map((s) => s.end));
  const elapsed = busy && good(now) ? now : last;
  const length = Math.max(good(span) ? span : 0, last, 1);
  const step = STEPS.find((s) => length / s <= 4.5) ?? Math.ceil(length / 4 / HOUR) * HOUR;
  const ticks = Array.from({ length: Math.floor(length / step) + 1 }, (_, i) => i * step);
  const at = (t: number) => `${Math.min(100, (t / length) * 100)}%`;
  const facts = [good(firstToken) && ["First token", formatDuration(firstToken)], good(speed) && ["Speed", `${speed.toFixed(1)} tok/s`], good(tokens) && ["Tokens", tokens.toLocaleString("en-US")]].filter(Boolean) as [string, string][];

  return (
    <section className={cx("ax ax-inference-trace", className)} aria-labelledby={id}>
      <Styles id="inference-trace" css={css} />
      <AgentStyles />
      <h3 id={id} className="ax-sr">{title}</h3>
      <div className="ax-card ax-inference-trace__card">
        <header>
          <Mark name={model.name} size={28}>{model.icon}</Mark>
          <div className="ax-inference-trace__model"><strong className="ax-cut" title={model.name}>{model.name}</strong>{model.detail && <span className="ax-cut" title={model.detail}>{model.detail}</span>}</div>
          {list.length > 0 && <div className="ax-inference-trace__badge"><Tag tone={busy ? "blue" : "green"}>{busy ? <Spinner size={11} /> : <Icon name="check" size={12} strokeWidth={2.5} className="ax-inference-trace__check" />}<span role="status">{busy ? "Generating" : "Done"}</span><span className="ax-num" aria-hidden={busy || undefined}>{formatDuration(elapsed)}</span></Tag></div>}
        </header>
        {!list.length ? <p className="ax-inference-trace__empty">No steps yet</p> : (
          <div className="ax-inference-trace__chart">
            <div className="ax-inference-trace__grid" aria-hidden="true">
              {ticks.map((t) => <span key={t} style={{ left: at(t) }}><em className="ax-num" data-end={t / length > 0.94 || undefined}>{axisText(t, step)}</em></span>)}
              {good(firstToken) && firstToken >= 0 && firstToken <= length && <b style={{ left: at(firstToken) }} />}
            </div>
            <ol>{list.map((s, i) => (
              <li key={s.id} data-waiting={s.waiting || undefined} style={{ "--tint": s.tint, animationDelay: `${i * 50}ms` } as CSSProperties}>
                <span className="ax-inference-trace__name"><span className="ax-cut" title={s.label}>{s.label}</span>{s.detail && <span className="ax-inference-trace__detail ax-cut">{s.detail}</span>}</span>
                <span className="ax-inference-trace__track" aria-hidden="true">{!s.waiting && <i data-kind={s.kind} data-running={s.running || undefined} style={{ left: at(s.start), width: `max(3px, ${((s.end - s.start) / length) * 100}%)`, animationDelay: `${i * 50}ms` }} />}</span>
                <span className="ax-inference-trace__time ax-num">{s.waiting ? "Waiting" : <><span aria-hidden={s.running || undefined}>{formatDuration(s.end - s.start)}</span>{s.running && <span className="ax-sr">still running</span>}</>}</span>
              </li>
            ))}</ol>
          </div>
        )}
        {facts.length > 0 && <dl>{facts.map(([name, text], i) => <div key={name}><dt>{i === 0 && good(firstToken) && <i />}{name}</dt><dd className="ax-num">{text}</dd></div>)}</dl>}
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-inference-trace { --label: 210px; width: 100%; container-type: inline-size; } .ax-inference-trace__card { padding: 14px 16px; }
.ax-inference-trace header { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; } .ax-inference-trace__model { display: grid; flex: 1 1 120px; min-width: 0; } .ax-inference-trace__model strong { font-weight: 600; line-height: 18px; } .ax-inference-trace__model span { font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-inference-trace__check { animation: ax-pop .3s var(--x-ease); } .ax-inference-trace__empty { padding: 24px 0; text-align: center; font-size: 12px; color: var(--x-faint); }
.ax-inference-trace__chart { position: relative; margin-top: 14px; padding-top: 22px; }
.ax-inference-trace__grid { position: absolute; inset: 0 66px 0 calc(var(--label) + 12px); font-size: 11px; line-height: 16px; color: var(--x-faint); } .ax-inference-trace__grid > span { position: absolute; top: 20px; bottom: 0; border-left: 1px solid var(--x-border); } .ax-inference-trace__grid em { position: absolute; top: -20px; left: 0; font-style: normal; white-space: nowrap; transform: translateX(-50%); } .ax-inference-trace__grid > span:first-child em { transform: none; } .ax-inference-trace__grid em[data-end] { transform: translateX(-100%); } .ax-inference-trace__grid b { position: absolute; top: 20px; bottom: 0; border-left: 1.500px dashed var(--x-purple); }
.ax-inference-trace li { position: relative; display: grid; grid-template-columns: var(--label) minmax(0, 1fr) 54px; align-items: center; gap: 12px; height: 32px; animation: ax-in .36s var(--x-ease) backwards; } .ax-inference-trace li[data-waiting] { opacity: .5; }
.ax-inference-trace__name { display: flex; align-items: baseline; gap: 8px; min-width: 0; } .ax-inference-trace__name > :first-child { flex: none; max-width: 100%; } .ax-inference-trace__detail { font-size: 12px; color: var(--x-faint); }
.ax-inference-trace__track { position: relative; height: 12px; } .ax-inference-trace__track i { position: absolute; inset-block: 0; border-radius: 3px; background: var(--tint); transform-origin: left; animation: ax-inference-trace-grow .5s var(--x-ease) backwards; overflow: hidden; } .ax-inference-trace__track i[data-kind="decode"] { background: repeating-linear-gradient(90deg, var(--tint) 0 3px, color-mix(in srgb, var(--tint) 35%, var(--x-surface)) 3px 4.500px); }
.ax-inference-trace__track i[data-running]::before { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 55%, transparent), transparent); animation: ax-inference-trace-sheen 1.8s linear infinite; } .ax-inference-trace__track i[data-running]::after { content: ""; position: absolute; inset: 0 0 0 auto; width: 2px; background: var(--x-ink); animation: ax-inference-trace-blink 1s ease-in-out infinite alternate; }
.ax-inference-trace__time { font-size: 12px; color: var(--x-muted); text-align: right; white-space: nowrap; }
.ax-inference-trace dl { display: flex; flex-wrap: wrap; gap: 8px 32px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--x-border); } .ax-inference-trace dt { display: flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-inference-trace dt i { height: 11px; border-left: 1.500px dashed var(--x-purple); } .ax-inference-trace dd { font-size: 16px; line-height: 24px; font-weight: 600; }
@container (max-width: 519px) { .ax-inference-trace__card { --label: 96px; } .ax-inference-trace__detail { display: none; } }
@container (max-width: 419px) {
  .ax-inference-trace__grid { left: 0; right: 0; } .ax-inference-trace__detail { display: block; } .ax-inference-trace li { grid-template-columns: minmax(0, 1fr) auto; gap: 2px 10px; height: 46px; align-content: center; } .ax-inference-trace__track { grid-row: 2; grid-column: 1 / -1; } .ax-inference-trace__name, .ax-inference-trace__time { width: fit-content; max-width: 100%; background: var(--x-surface); padding-right: 6px; } .ax-inference-trace__time { padding: 0 0 0 6px; }
  .ax-inference-trace dl { gap: 8px 22px; }
}
@container (max-width: 340px) { .ax-inference-trace__badge { flex-basis: 100%; } }
@keyframes ax-inference-trace-grow { from { transform: scaleX(0); } }
@keyframes ax-inference-trace-sheen { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes ax-inference-trace-blink { from { opacity: .15; } to { opacity: .8; } }
@media (prefers-reduced-motion: reduce) { .ax-inference-trace__track i[data-running]::before, .ax-inference-trace__track i[data-running]::after { display: none; } }
`;
