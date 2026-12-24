"use client";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Skeleton } from "../components/skeleton";
import { TrendChart, chartColor } from "../components/trend-chart";
import { AgentStyles, PixelMark, Tag, clamp } from "../lib/agent";
import { AxButton, Icon, Live, Styles, copyText, cx, moveIndex, prefersReduced, useLatest } from "../lib/core";

export type RevenueChatChart =
  /** This year against the last, in thousands of dollars; `mark` highlights a point */
  | { kind: "trend"; labels: string[]; current: number[]; previous: number[]; mark?: number }
  /** What happened, then a dashed forecast and the target, in thousands of dollars */
  | { kind: "forecast"; labels: string[]; actual: number[]; forecast: number[]; target?: number }
  /** One bar per group with a segment per part, in dollars; `previous` are the group totals to compare with, `since` how to say it */
  | { kind: "split"; title: string; previous?: number[]; since?: string; groups: { name: string; parts: { name: string; value: number }[] }[] };
/** The part of a chart a question is about */
export type ChartFocus = { chart: RevenueChatChart; from: number; to: number; label: string; detail: string };
export type RevenueChatAnswer = {
  role: "assistant";
  text: string;
  kpis?: { label: string; value: string | number; /** In percent */ change?: number }[];
  chart?: RevenueChatChart;
  /** Names the chart */
  caption?: string;
  sources?: string[];
  /** Questions to go on with */
  next?: string[];
};
export type RevenueChatTurn = { role: "user"; text: string; quote?: { label: string; detail: string } } | RevenueChatAnswer;
export type RevenueChatProps = {
  /** Answers a question; without it the chat answers from its sample */
  onAsk?: (question: string, focus?: ChartFocus) => RevenueChatAnswer | Promise<RevenueChatAnswer>;
  /** The conversation so far */
  turns?: RevenueChatTurn[];
  /** Gray lines, cards and chart in place of the conversation */
  loading?: boolean;
  /** A new chat: a short note and questions to start with */
  empty?: boolean;
  className?: string;
};

const real = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const total = (list: number[]) => list.reduce((a, b) => a + (real(b) ? b : 0), 0);
/** $940, $284K, $1.24M, $2.28B */
const dollars = (n: number) => (Math.abs(n) < 1000 ? `$${Math.round(n)}` : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: Math.abs(n) < 1e6 ? 0 : 2 }).format(n));
const thousands = (n: number) => dollars(n * 1000);
const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(1)}%`;

/** The line of a forecast chart: starts where the actual one ends */
function ahead(chart: Extract<RevenueChatChart, { kind: "forecast" }>) {
  const n = chart.actual.length;
  return chart.labels.map((_, i) => (i === n - 1 ? chart.actual[i] : i < n ? null : (chart.forecast.length === chart.labels.length ? chart.forecast[i] : chart.forecast[i - n]) ?? null));
}
function focusOn(chart: RevenueChatChart, a: number, b: number): ChartFocus {
  const from = Math.min(a, b), to = Math.max(a, b);
  if (chart.kind === "split") {
    const group = chart.groups[from], sum = total(group.parts.map((p) => p.value)), before = chart.previous?.[from];
    return { chart, from, to: from, label: group.name, detail: `${dollars(sum)}${real(before) && before ? ` · ${signed((sum / before - 1) * 100)} ${chart.since ?? "on the period before"}` : ""}` };
  }
  const label = from === to ? chart.labels[from] : `${chart.labels[from]} – ${chart.labels[to]}`;
  if (chart.kind === "trend") {
    const now = total(chart.current.slice(from, to + 1)), before = total(chart.previous.slice(from, to + 1));
    return { chart, from, to, label, detail: `${thousands(now)}${before ? ` · ${signed((now / before - 1) * 100)} on last year` : ""}` };
  }
  const line = ahead(chart), sum = total(chart.labels.map((_, i) => (i >= from && i <= to ? chart.actual[i] ?? line[i] ?? 0 : 0)));
  return { chart, from, to, label, detail: `${thousands(sum)}${to >= chart.actual.length ? " · forecast" : ""}` };
}

/* ---------- Sample ---------- */
const WEEKS = Array.from({ length: 14 }, (_, i) => `W${27 + i}`);
const SAMPLE: Record<string, Omit<RevenueChatAnswer, "role">> = {
  "How is revenue doing this quarter?": {
    text: "Revenue is up 14.2% on last year. Most of the gain came after the August price change; week 33 was the best week so far.",
    kpis: [{ label: "Revenue", value: 1_242_000, change: 14.2 }, { label: "New customers", value: "318", change: 6.1 }, { label: "Refunds", value: 18_400, change: -9.3 }],
    chart: { kind: "trend", labels: WEEKS, current: [74, 78, 76, 81, 84, 90, 98, 94, 92, 91, 95, 97, 95, 97], previous: [70, 71, 73, 74, 72, 77, 79, 80, 78, 82, 81, 83, 84, 83], mark: 6 },
    caption: "Weekly revenue against last year", sources: ["Stripe", "HubSpot"], next: ["Which region grew most?", "Where will we end the year?"],
  },
  "Which region grew most?": {
    text: "Europe grew most, by 23.6%, and new business there nearly doubled. North America is still the largest region.",
    chart: { kind: "split", title: "Revenue by region", since: "on last quarter", previous: [512_000, 284_000, 171_000, 88_000], groups: [
      { name: "N. America", parts: [{ name: "Renewals", value: 388_000 }, { name: "New", value: 152_000 }] }, { name: "Europe", parts: [{ name: "Renewals", value: 226_000 }, { name: "New", value: 125_000 }] },
      { name: "Asia Pacific", parts: [{ name: "Renewals", value: 141_000 }, { name: "New", value: 46_000 }] }, { name: "L. America", parts: [{ name: "Renewals", value: 61_000 }, { name: "New", value: 22_000 }] }] },
    caption: "Revenue by region, renewals and new business", sources: ["Stripe"], next: ["Where will we end the year?", "How is revenue doing this quarter?"],
  },
  "Where will we end the year?": {
    text: "At the current pace December closes near $462K, a little above the target of $440K. The forecast is widest in November, when most renewals fall due.",
    kpis: [{ label: "Year so far", value: 3_284_000 }, { label: "Forecast", value: 4_610_000, change: 12.8 }],
    chart: { kind: "forecast", labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], actual: [318, 325, 341, 348, 352, 366, 381, 412, 418], forecast: [431, 444, 462], target: 440 },
    caption: "Monthly revenue, forecast and target", sources: ["Stripe", "HubSpot"], next: ["Which region grew most?"],
  },
};
const QUESTIONS = Object.keys(SAMPLE);
const sampleTurns: RevenueChatTurn[] = [{ role: "user", text: QUESTIONS[0] }, { role: "assistant", ...SAMPLE[QUESTIONS[0]] }];

function sampleAnswer(question: string, focus?: ChartFocus): RevenueChatAnswer {
  if (focus) {
    const { chart, from, to, label } = focus;
    if (chart.kind === "split") {
      const parts = [...chart.groups[from].parts].sort((a, b) => b.value - a.value), sum = total(parts.map((p) => p.value)), all = total(chart.groups.flatMap((g) => g.parts.map((p) => p.value)));
      return { role: "assistant", text: `${label} brought in ${focus.detail.replace(" · ", ", ")}. That is ${Math.round((sum / (all || 1)) * 100)}% of the total, and ${parts[0].name.toLowerCase()} made up ${Math.round((parts[0].value / (sum || 1)) * 100)}% of it.`, next: QUESTIONS.slice(0, 2) };
    }
    const line = chart.kind === "trend" ? chart.current : chart.labels.map((_, i) => chart.actual[i] ?? ahead(chart)[i] ?? 0);
    const part = line.slice(from, to + 1), best = from + part.indexOf(Math.max(...part));
    return { role: "assistant", text: `${label}: ${focus.detail.replace(" · ", ", ")}. That is ${thousands(total(part) / part.length)} on average, with ${chart.labels[best]} the highest at ${thousands(line[best])}.`, kpis: [{ label: "Total", value: total(part) * 1000 }, { label: "Average", value: (total(part) / part.length) * 1000 }], next: QUESTIONS.slice(1) };
  }
  const known = SAMPLE[question] ?? SAMPLE[QUESTIONS.find((q) => { const w = q.toLowerCase().match(/region|quarter|year/)?.[0]; return w && question.toLowerCase().includes(w); }) ?? ""];
  return known ? { role: "assistant", ...known } : { role: "assistant", text: "The sample data covers this quarter's revenue, the regions and the forecast. Pick one of these, or drag across a chart to ask about a part of it.", next: QUESTIONS };
}

/* ---------- Chat ---------- */
type Failed = { question: string; focus?: ChartFocus };

export function RevenueChat({ onAsk, turns: given, loading = false, empty = false, className }: RevenueChatProps) {
  const start = empty ? [] : given ?? (onAsk ? [] : sampleTurns);
  const [added, setAdded] = useState<RevenueChatTurn[]>([]);
  // A longer conversation from outside replaces what was added here
  const [size, setSize] = useState(start.length);
  if (size !== start.length) { setSize(start.length); setAdded([]); }
  const turns = [...start, ...(size === start.length ? added : [])];
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [fresh, setFresh] = useState(-1);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const alive = useRef(true);
  const scroll = useRef<HTMLDivElement>(null);
  const count = useLatest(turns.length);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { const el = scroll.current; if (el && (busy || failed || added.length)) el.scrollTo?.({ top: el.scrollHeight, behavior: prefersReduced() ? "auto" : "smooth" }); }, [busy, failed, added.length]);

  const run = async (question: string, focus?: ChartFocus) => {
    setBusy(true); setFailed(null); setNote("Working on an answer");
    try {
      const answer = onAsk ? await onAsk(question, focus) : await new Promise<RevenueChatAnswer>((done) => setTimeout(() => done(sampleAnswer(question, focus)), 1100));
      if (!alive.current) return;
      setFresh(count.current);
      setAdded((old) => [...old, { ...answer, role: "assistant" }]);
      setNote("Answer ready");
    } catch { if (alive.current) { setFailed({ question, focus }); setNote("The answer didn't arrive"); } }
    if (alive.current) setBusy(false);
  };
  const ask = (text: string, focus?: ChartFocus) => {
    const question = text.trim();
    if (!question || busy || loading) return false;
    setAdded((old) => [...old, { role: "user", text: question, quote: focus && { label: focus.label, detail: focus.detail } }]);
    void run(question, focus);
    return true;
  };
  const send = (e?: FormEvent) => { e?.preventDefault(); if (ask(draft)) setDraft(""); };
  const copy = async (text: string) => { setNote(""); setNote((await copyText(text)) ? "Answer copied" : "Couldn't copy the answer"); };
  const chips = (list: string[]) => <div className="ax-revenue-chat__next">{list.map((q) => <button key={q} type="button" disabled={busy} onClick={() => ask(q)}>{q}</button>)}</div>;
  return (
    <section className={cx("ax ax-revenue-chat", className)} aria-label="Revenue chat">
      <Styles id="revenue-chat" css={css} />
      <AgentStyles />
      <div ref={scroll} className="ax-revenue-chat__scroll">
        <div className="ax-revenue-chat__column" aria-busy={loading || undefined}>
          {loading ? <Waiting /> : !turns.length ? (
            <div className="ax-revenue-chat__hello"><PixelMark id="revenue" color="blue" size={28} /><h2>Ask about your revenue</h2><p>Answers come with charts. Drag across one to ask about just that part.</p>{chips(QUESTIONS)}</div>
          ) : turns.map((turn, i) => turn.role === "user" ? (
            <div key={i} className="ax-revenue-chat__user">{turn.quote && <span className="ax-revenue-chat__quote ax-num"><b>{turn.quote.label}</b> {turn.quote.detail}</span>}<p>{turn.text}</p></div>
          ) : (
            <Answer key={i} turn={turn} stream={i === fresh} onAsk={ask} onCopy={() => copy(turn.text)} onGrow={() => { const el = scroll.current; if (el && i === turns.length - 1) el.scrollTop = el.scrollHeight; }}>{i === turns.length - 1 && !busy && turn.next?.length ? chips(turn.next) : null}</Answer>
          ))}
          {busy && <div className="ax-revenue-chat__work"><PixelMark id="revenue" color="blue" size={20} active /><span className="ax-shimmer">{onAsk ? "Reading your numbers…" : "Reading Stripe and HubSpot…"}</span></div>}
          {failed && <div className="ax-revenue-chat__work" role="alert"><Icon name="alert" /><span>The answer didn't arrive.</span><AxButton tone="secondary" onClick={() => run(failed.question, failed.focus)}>Try again</AxButton></div>}
        </div>
      </div>
      <form className="ax-revenue-chat__composer" onSubmit={send}>
        <textarea rows={1} value={draft} placeholder="Ask about revenue, regions or the forecast" aria-label="Ask a question" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <button type="submit" aria-label="Ask" disabled={!draft.trim() || busy || loading}><Icon name="up" strokeWidth={2.200} /></button>
      </form>
      <Live>{note}</Live>
    </section>
  );
}

function Answer({ turn, stream, onAsk, onCopy, onGrow, children }: { turn: RevenueChatAnswer; stream: boolean; onAsk: (q: string, focus?: ChartFocus) => boolean; onCopy: () => void; onGrow: () => void; children: ReactNode }) {
  const words = (turn.text ?? "").split(/(?<=\s)/);
  const [shown, setShown] = useState(stream ? 0 : Infinity);
  const done = shown >= words.length;
  const grow = useLatest(onGrow);
  useEffect(() => {
    if (done) return;
    if (prefersReduced()) return setShown(Infinity);
    const timer = setInterval(() => setShown((n) => n + 1), 38);
    return () => clearInterval(timer);
  }, [done]);
  useEffect(() => { if (stream) grow.current(); }, [shown, stream, grow]);
  return (
    <article className="ax-revenue-chat__answer" aria-label="Answer" aria-busy={!done || undefined}>
      <PixelMark id="revenue" color="blue" size={20} active={!done} />
      <div className="ax-revenue-chat__body">
        <p>{done ? turn.text : words.slice(0, shown).join("")}{!done && <i className="ax-revenue-chat__caret" />}</p>
        {done && <div className={cx("ax-revenue-chat__rest", stream && "ax-in")}>
          {!!turn.kpis?.length && <dl className="ax-revenue-chat__kpis">{turn.kpis.map((k, i) => { const value = typeof k.value === "number" ? dollars(k.value) : k.value; return (
            <div key={i} className="ax-card"><dt className="ax-cut" title={k.label}>{k.label}</dt><dd className="ax-cut ax-num" title={typeof k.value === "number" ? k.value.toLocaleString("en-US") : k.value}>{value}</dd>{real(k.change) && <dd><Tag tone="gray"><span className="ax-num">{signed(k.change)}</span></Tag></dd>}</div>
          ); })}</dl>}
          {turn.chart && <Pick chart={turn.chart} caption={turn.caption} onAsk={onAsk} />}
          <div className="ax-revenue-chat__foot">{!!turn.sources?.length && <span className="ax-cut">From {turn.sources.join(" and ")}</span>}<AxButton square aria-label="Copy the answer" onClick={onCopy}><Icon name="copy" size={14} /></AxButton></div>
          {children}
        </div>}
      </div>
    </article>
  );
}

/** A chart you can take a part of: drag across the line or click a bar, then ask about it */
function Pick({ chart, caption, onAsk }: { chart: RevenueChatChart; caption?: string; onAsk: (q: string, focus?: ChartFocus) => boolean }) {
  const [pick, setPick] = useState<{ a: number; b: number; stage: "drag" | "keys" | "ask" } | null>(null);
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const point = useRef<number | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const split = chart.kind === "split";
  const n = split ? chart.groups.length : chart.labels.length;
  const asking = pick?.stage === "ask";
  useEffect(() => { if (asking) field.current?.focus({ preventScroll: true }); }, [asking]);
  const name = caption ?? (split ? chart.title : "Chart");
  // The plot of a Trend Chart with a date axis only: 1px on the left, 5px on the right
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return clamp(Math.round(((e.clientX - r.left - 1) / (r.width - 6 || 1)) * (n - 1)), 0, n - 1); };
  const share = (i: number) => (split ? (i + 0.5) / n : n > 1 ? i / (n - 1) : 0.5);
  const close = (back = true) => { setPick(null); setText(""); if (back) box.current?.querySelector<HTMLElement>(split ? '[tabindex="0"]' : '[role="group"]')?.focus({ preventScroll: true }); };
  const drag = {
    onPointerDown: (e: PointerEvent) => { if (split || e.button || (e.target as HTMLElement).closest("form")) return; const i = at(e); setText(""); setPick({ a: i, b: i, stage: "drag" }); try { box.current!.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } },
    onPointerMove: (e: PointerEvent) => { if (pick?.stage === "drag") { const i = at(e); if (i !== pick.b) setPick({ ...pick, b: i }); } },
    onPointerUp: () => { if (pick?.stage === "drag") setPick(pick.a === pick.b ? null : { ...pick, stage: "ask" }); },
    onPointerCancel: () => { if (pick?.stage === "drag") setPick(null); },
  };
  const key = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest("form")) { if (e.key === "Escape") { e.stopPropagation(); close(); } return; }
    if (split) return;
    if (e.key === "Escape" && pick) { e.stopPropagation(); setPick(null); }
    if (e.key === "Enter") { e.preventDefault(); if (pick?.stage === "keys") setPick({ ...pick, stage: "ask" }); else { const i = point.current ?? n - 1; setPick({ a: i, b: i, stage: "keys" }); } }
  };
  const focus = pick && focusOn(chart, pick.a, pick.b);
  const left = pick ? share(Math.min(pick.a, pick.b)) : 0, right = pick ? share(Math.max(pick.a, pick.b)) : 0;
  const lines = chart.kind === "trend" ? [{ label: "Last year", values: chart.previous, previous: true }, { label: "This year", values: chart.current, color: "blue" }]
    : chart.kind === "forecast" ? [...(real(chart.target) ? [{ label: "Target", values: chart.labels.map(() => chart.target!), color: "gray" }] : []), { label: "Forecast", values: ahead(chart), previous: true, color: "blue" }, { label: "Actual", values: chart.actual, color: "blue" }] : [];
  const names = split ? [...new Set(chart.groups.flatMap((g) => g.parts.map((p) => p.name)))] : lines.map((l) => l.label).reverse();
  return (
    <figure className="ax-card ax-revenue-chat__chart" aria-label={name}>
      <figcaption><b className="ax-cut">{name}</b><span className="ax-revenue-chat__legend">{names.map((s, i) => { const line = lines.find((l) => l.label === s); return <span key={s}><i data-dash={line?.previous || undefined} style={{ color: split ? chartColor(i) : line?.color === "blue" ? "var(--x-blue)" : "var(--x-faint)" }} />{s}</span>; })}</span></figcaption>
      <div ref={box} className="ax-revenue-chat__plot" data-line={!split || undefined} onKeyDown={key} {...drag}>
        {split ? <Bars chart={chart} picked={asking ? pick!.a : null} onPick={(i) => { setText(""); setPick({ a: i, b: i, stage: "ask" }); }} name={name} names={names} />
          : <TrendChart variant="area" axis="x" height={176} label={name} labels={chart.labels} series={lines} format={thousands} tooltip={!pick} defaultIndex={chart.kind === "trend" ? chart.mark : undefined}
              onIndexChange={(i) => { if (i === null) return; point.current = i; setPick((p) => (p?.stage === "keys" ? { ...p, b: i } : p)); }} />}
        {pick && !split && <span className="ax-revenue-chat__band" aria-hidden="true" style={{ left: `calc(1px + ${left} * (100% - 6px))`, width: `calc(${right - left} * (100% - 6px))` }} />}
        {asking && focus && (
          <form className="ax-revenue-chat__ask" aria-label={`${focus.label}, ${focus.detail}`} style={{ "--at": `${((left + right) / 2) * 100}%` } as CSSProperties} onSubmit={(e) => { e.preventDefault(); if (onAsk(text, focus)) close(false); }}>
            <span className="ax-cut ax-num"><b>{focus.label}</b> {focus.detail}</span>
            <div><input ref={field} value={text} aria-label={`Ask about ${focus.label}, ${focus.detail}`} placeholder="Ask about this part" onChange={(e) => setText(e.target.value)} /><AxButton square tone="primary" type="submit" aria-label="Ask about it" disabled={!text.trim()}><Icon name="up" size={14} /></AxButton><AxButton square aria-label="Close" onClick={() => close()}><Icon name="close" size={14} /></AxButton></div>
          </form>
        )}
      </div>
      <p className="ax-revenue-chat__hint" aria-hidden="true"><span data-for="mouse">{split ? "Click a bar to ask about it" : "Drag across the chart to ask about a part"}</span><span data-for="touch">{split ? "Tap a bar to ask about it" : "Slide sideways to ask about a part"}</span><span data-for="keys">{split ? "← → to move · Enter to ask" : pick?.stage === "keys" ? "← → to stretch · Enter to ask · Esc to stop" : "← → to move · Enter to start a pick"}</span></p>
      <Live>{pick?.stage === "keys" && focus ? `Picked ${focus.label}, ${focus.detail}` : ""}</Live>
    </figure>
  );
}

function Bars({ chart, picked, onPick, name, names }: { chart: Extract<RevenueChatChart, { kind: "split" }>; picked: number | null; onPick: (i: number) => void; name: string; names: string[] }) {
  const [at, setAt] = useState(0);
  const [hot, setHot] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const sums = chart.groups.map((g) => total(g.parts.map((p) => Math.max(0, p.value)))), max = Math.max(...sums, 1);
  const key = (e: KeyboardEvent) => { const next = moveIndex(e.key, at, sums.length); if (next === null) return; e.preventDefault(); setAt(next); root.current?.querySelectorAll<HTMLElement>("button")[next]?.focus(); };
  if (!sums.length) return <p className="ax-revenue-chat__none">No data yet</p>;
  return (
    <div ref={root} className="ax-revenue-chat__bars" role="group" aria-label={name} onKeyDown={key}>
      {chart.groups.map((g, i) => (
        <button key={i} type="button" tabIndex={i === Math.min(at, sums.length - 1) ? 0 : -1} data-on={picked === i || undefined} aria-label={`${g.name}, ${focusOn(chart, i, i).detail}: ${g.parts.map((p) => `${p.name} ${dollars(p.value)}`).join(", ")}`}
          onClick={() => onPick(i)} onFocus={() => { setAt(i); setHot(i); }} onBlur={() => setHot(null)} onPointerEnter={() => setHot(i)} onPointerLeave={() => setHot(null)}>
          <span className="ax-num">{dollars(sums[i])}</span>
          <span className="ax-revenue-chat__stack" style={{ height: `${(sums[i] / max) * 100}%` }}>{g.parts.map((p, j) => <i key={j} style={{ flexGrow: Math.max(0, real(p.value) ? p.value : 0), background: chartColor(names.indexOf(p.name)) }} />)}</span>
          <span className="ax-cut" title={g.name}>{g.name}</span>
          {hot === i && picked === null && <span className="ax-revenue-chat__tip ax-num" aria-hidden="true">{g.parts.map((p, j) => <span key={j}><i style={{ background: chartColor(names.indexOf(p.name)) }} />{p.name}<b>{dollars(p.value)}</b></span>)}</span>}
        </button>
      ))}
    </div>
  );
}

const Waiting = () => <div className="ax-revenue-chat__waiting" role="status" aria-label="Loading the conversation"><Skeleton width="46%" height={34} /><Skeleton width="92%" height={12} /><Skeleton width="70%" height={12} /><div>{[0, 1, 2].map((i) => <Skeleton key={i} height={78} />)}</div><Skeleton height={230} /></div>;

const css = /* css */ `
.ax-revenue-chat { container-type: inline-size; display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; font-size: 14px; line-height: 22px; }
.ax-revenue-chat__scroll { flex: 1; min-height: 0; overflow: hidden auto; padding: 12px 16px 20px; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; }
.ax-revenue-chat__column { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; max-width: 760px; margin: 0 auto; }
.ax-revenue-chat__hello { display: grid; justify-items: center; padding: 48px 0 0; text-align: center; color: var(--x-muted); }
.ax-revenue-chat__hello h2 { margin-top: 14px; font-size: 18px; line-height: 26px; font-weight: 600; color: var(--x-ink); }
.ax-revenue-chat__hello .ax-revenue-chat__next { justify-content: center; margin-top: 18px; }
.ax-revenue-chat__user { display: grid; justify-items: end; gap: 4px; animation: ax-in .3s var(--x-ease); }
.ax-revenue-chat__user p { max-width: 82%; padding: 7px 13px; border-radius: 16px; background: color-mix(in srgb, var(--x-ink) 7%, transparent); overflow-wrap: anywhere; white-space: pre-wrap; }
.ax-revenue-chat__quote { max-width: 82%; padding-inline-start: 9px; border-inline-start: 2px solid var(--x-blue); font-size: 12px; line-height: 18px; color: var(--x-muted); }
.ax-revenue-chat__quote b { font-weight: 500; color: var(--x-ink); }
.ax-revenue-chat__answer, .ax-revenue-chat__work { display: flex; gap: 12px; }
.ax-revenue-chat__work { align-items: center; color: var(--x-muted); }
.ax-revenue-chat__answer > .ax-pix { margin-top: 1px; }
.ax-revenue-chat__body { flex: 1; min-width: 0; }
.ax-revenue-chat__body > p { overflow-wrap: anywhere; white-space: pre-wrap; text-wrap: pretty; }
.ax-revenue-chat__caret { display: inline-block; width: 2px; height: 15px; margin-inline-start: 2px; vertical-align: -2px; background: var(--x-blue); }
.ax-revenue-chat__rest { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin-top: 12px; }
.ax-revenue-chat__kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
.ax-revenue-chat__kpis > div { min-width: 0; padding: 10px 14px 12px; }
.ax-revenue-chat__kpis dt { font-size: 12px; color: var(--x-muted); }
.ax-revenue-chat__kpis dt + dd { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.02em; }
.ax-revenue-chat__chart { padding: 12px 14px 10px; }
.ax-revenue-chat__chart figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 14px; margin-bottom: 12px; font-size: 12px; line-height: 18px; }
.ax-revenue-chat__chart figcaption b { font-weight: 500; }
.ax-revenue-chat__legend { display: flex; flex-wrap: wrap; gap: 0 12px; color: var(--x-muted); }
.ax-revenue-chat__legend span { display: inline-flex; align-items: center; gap: 5px; }
.ax-revenue-chat__legend i { width: 10px; border-top: 2px solid; }
.ax-revenue-chat__legend i[data-dash] { border-top-style: dashed; }
.ax-revenue-chat__plot { position: relative; }
.ax-revenue-chat__plot[data-line], .ax-revenue-chat__plot[data-line] .ax-trend-chart__plot { cursor: crosshair; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
.ax-revenue-chat__band { position: absolute; top: 0; height: 176px; min-width: 2px; margin-left: -1px; background: color-mix(in srgb, var(--x-blue) 13%, transparent); box-shadow: -1px 0 0 var(--x-blue), 1px 0 0 var(--x-blue); pointer-events: none; }
.ax-revenue-chat__ask { position: absolute; z-index: 10; bottom: calc(100% - 4px); left: clamp(0px, calc(var(--at) - 140px), calc(100% - 280px)); width: min(280px, 100%); padding: 8px; border-radius: var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; cursor: auto; user-select: auto; animation: ax-pop .18s var(--x-ease); }
.ax-revenue-chat__ask > span { display: block; padding: 0 4px 6px; line-height: 18px; color: var(--x-muted); }
.ax-revenue-chat__ask b { font-weight: 600; color: var(--x-ink); }
.ax-revenue-chat__ask div { display: flex; gap: 4px; }
.ax-revenue-chat__ask input { flex: 1; height: 28px; padding: 0 8px; border-radius: var(--x-r); background: var(--x-subtle); font-size: 13px; }
.ax-revenue-chat__hint { margin-top: 8px; font-size: 12px; line-height: 16px; color: var(--x-faint); }
.ax-revenue-chat__hint [data-for]:not([data-for="mouse"]) { display: none; }
.ax-revenue-chat__chart:has(.ax-revenue-chat__plot :focus-visible:not(input)) [data-for="mouse"] { display: none; }
.ax-revenue-chat__chart:has(.ax-revenue-chat__plot :focus-visible:not(input)) [data-for="keys"] { display: inline !important; }
.ax-revenue-chat__bars { display: flex; gap: 6px; height: 196px; }
.ax-revenue-chat__bars button { position: relative; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 5px; flex: 1; min-width: 0; height: 100%; padding: 0 2px; border-radius: 6px; font-size: 12px; line-height: 16px; color: var(--x-muted); text-align: center; }
.ax-revenue-chat__bars button > .ax-cut { max-width: 100%; flex: none; }
.ax-revenue-chat__bars button > .ax-num:first-child { color: var(--x-ink); font-weight: 500; }
.ax-revenue-chat__stack { display: flex; flex-direction: column-reverse; gap: 2px; width: min(44px, 80%); flex: 0 1 auto; min-height: 2px; border-radius: 5px; overflow: hidden; transform-origin: bottom; transition: opacity .15s; animation: ax-revenue-chat-grow .5s var(--x-ease); }
.ax-revenue-chat__stack i { flex-basis: 0; }
.ax-revenue-chat__bars button:hover .ax-revenue-chat__stack { opacity: .85; }
.ax-revenue-chat__bars [data-on] .ax-revenue-chat__stack { overflow: visible; box-shadow: 0 0 0 2px var(--x-surface), 0 0 0 4px var(--x-blue); }
.ax-revenue-chat__tip { position: absolute; z-index: 5; top: 28px; left: 50%; display: grid; gap: 2px; padding: 7px 10px; border-radius: 8px; background: var(--x-overlay); box-shadow: var(--x-pop); transform: translateX(-50%); pointer-events: none; }
.ax-revenue-chat__bars button:first-child .ax-revenue-chat__tip { left: 0; transform: none; }
.ax-revenue-chat__bars button:last-child .ax-revenue-chat__tip { left: auto; right: 0; transform: none; }
.ax-revenue-chat__tip > span { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.ax-revenue-chat__tip i { width: 7px; height: 7px; border-radius: 2px; }
.ax-revenue-chat__tip b { margin-inline-start: auto; padding-inline-start: 10px; font-weight: 600; color: var(--x-ink); }
.ax-revenue-chat__none { padding: 40px; text-align: center; color: var(--x-muted); }
.ax-revenue-chat__foot { display: flex; align-items: center; gap: 6px; min-height: 28px; font-size: 12px; color: var(--x-muted); }
.ax-revenue-chat__next { display: flex; flex-wrap: wrap; gap: 6px; }
.ax-revenue-chat__next button { min-height: 30px; padding: 4px 12px; border-radius: 99px; background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 13px; line-height: 20px; color: var(--x-ink); }
.ax-revenue-chat__next button:hover { background: var(--x-subtle); }
.ax-revenue-chat__next button:disabled { opacity: .5; }
.ax-revenue-chat__composer { display: flex; align-items: flex-end; gap: 8px; width: calc(100% - 32px); max-width: 760px; margin: 0 auto 12px; padding: 8px 8px 8px 16px; border-radius: 22px; background: var(--x-surface); box-shadow: var(--x-shadow), 0 4px 16px -8px rgba(0,0,0,.14); }
.ax-revenue-chat__composer:focus-within { box-shadow: 0 0 0 1px var(--x-border2), 0 4px 16px -8px rgba(0,0,0,.14); }
.ax-revenue-chat__composer textarea { flex: 1; max-height: 132px; padding: 3px 0; resize: none; field-sizing: content; }
.ax-revenue-chat__composer button { display: grid; place-items: center; width: 28px; height: 28px; flex: none; border-radius: 50%; background: var(--x-primary); color: var(--x-on-primary); transition: opacity .15s; }
.ax-revenue-chat__composer button:disabled { opacity: .3; cursor: default; }
.ax-revenue-chat__waiting { display: grid; gap: 14px; }
.ax-revenue-chat__waiting > :first-child { justify-self: end; }
.ax-revenue-chat__waiting > div { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
@container (max-width: 560px) { .ax-revenue-chat__answer > .ax-pix { display: none; } .ax-revenue-chat__kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (pointer: coarse) { .ax-revenue-chat__hint [data-for="mouse"] { display: none; } .ax-revenue-chat__hint [data-for="touch"] { display: inline !important; } .ax-revenue-chat__ask input { font-size: 16px; } }
@keyframes ax-revenue-chat-grow { from { transform: scaleY(0); } }
`;
