"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ModelUsage } from "../components/model-usage";
import { Skeleton } from "../components/skeleton";
import { Switch } from "../components/switch";
import { TrendChart, useGlide } from "../components/trend-chart";
import { AgentStyles, clamp, PixelMark, Tag } from "../lib/agent";
import { AxButton, copyText, cx, Icon, Live, prefersReduced, Styles, useLatest } from "../lib/core";
import { AppShell, appNav, type ShellChat, type ShellUser } from "../lib/shell";

/*
 * AI Chat / Spend Planner – a chat about what AI costs: a bar per provider, the weekly trend, and a plan with levers whose
 * savings and forecast follow while they move. Part of a chart can be picked and asked about.
 */

export type SpendChatScreenLever = {
  id: string;
  label: string;
  detail: string;
  /** range: a slider from 0 to max percent · switch: on (1) or off (0) */
  kind: "range" | "switch";
  /** What it touches a month, in dollars */
  base: number;
  /** The share of base it saves at full, 0–1 */
  save: number;
  /** Where the slider ends, in percent. Default 100 */
  max?: number;
  value: number;
};
export type SpendChatScreenChart =
  /** One bar per provider or team with a segment per model, in dollars */
  | { kind: "split"; title: string; previous?: number[]; since?: string; groups: { name: string; logo?: ReactNode; color?: string; parts: { name: string; value: number }[] }[] }
  /** This period against the one before, in thousands of dollars */
  | { kind: "trend"; labels: string[]; current: number[]; previous: number[]; mark?: number }
  /** What was spent, then a dashed forecast, in thousands of dollars */
  | { kind: "forecast"; labels: string[]; actual: number[]; forecast: number[]; target?: number }
  /** `now` in dollars a month, growing by `growth` percent a month, and the levers that bring it down */
  | { kind: "plan"; now: number; months: string[]; growth: number; levers: SpendChatScreenLever[] };
/** The part of a chart a question is about */
export type ChartFocus = { chart: SpendChatScreenChart; from: number; to: number; label: string; detail: string };
export type SpendChatScreenAnswer = {
  role: "assistant";
  text: string;
  kpis?: { label: string; value: string | number; /** In percent */ change?: number; /** What change compares with */ since?: string; /** Less is better */ goodWhenDown?: boolean }[];
  chart?: SpendChatScreenChart;
  /** Names the chart */
  caption?: string;
  sources?: string[];
  /** Questions to go on with */
  next?: string[];
};
export type SpendChatScreenTurn = { role: "user"; text: string; quote?: { label: string; detail: string } } | SpendChatScreenAnswer;
export type SpendChatScreenProps = {
  /** How the screen answers. `focus` is set when the question is about part of a chart or a plan. Without it the screen answers from its sample */
  onAsk?: (question: string, focus?: ChartFocus) => SpendChatScreenAnswer | Promise<SpendChatScreenAnswer>;
  /** The conversation so far */
  turns?: SpendChatScreenTurn[];
  /** The chats in the sidebar */
  chats?: ShellChat[];
  /** Gray lines, cards and chart in place of the conversation */
  loading?: boolean;
  /** A new chat: a short note and questions to start with */
  empty?: boolean;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};
type Ask = (question: string, focus?: ChartFocus) => boolean;
type Plan = Extract<SpendChatScreenChart, { kind: "plan" }>;
type Split = Extract<SpendChatScreenChart, { kind: "split" }>;
type Line = Exclude<SpendChatScreenChart, Plan | Split>;

const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
const total = (list: number[]) => list.reduce((a, b) => a + num(b), 0);
/** $940, $18.6K, $1.24M */
const dollars = (n: number) => (Math.abs(n) < 1000 ? `$${Math.round(n)}` : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: Math.abs(n) < 1e6 ? 1 : 2 }).format(n));
const exact = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(1)}%`;
const savedBy = (l: SpendChatScreenLever, value: number) => num(l.base) * num(l.save) * (l.kind === "switch" ? (value ? 1 : 0) : clamp(value, 0, l.max ?? 100) / 100);
/** The forecast starts where the actual line ends */
const lineOf = (c: Line) => (c.kind === "trend" ? c.current : c.labels.map((_, i) => c.actual[i] ?? c.forecast[i - c.actual.length] ?? 0));
function focusOn(chart: Line | Split, a: number, b: number): ChartFocus {
  const from = Math.min(a, b), to = Math.max(a, b);
  if (chart.kind === "split") { const g = chart.groups[from], sum = total(g.parts.map((p) => p.value)), before = num(chart.previous?.[from]); return { chart, from, to: from, label: g.name, detail: `${dollars(sum)}${before ? ` · ${signed((sum / before - 1) * 100)} ${chart.since ?? "on the period before"}` : ""}` }; }
  const now = total(lineOf(chart).slice(from, to + 1)), before = chart.kind === "trend" ? total(chart.previous.slice(from, to + 1)) : 0;
  return { chart, from, to, label: from === to ? chart.labels[from] : `${chart.labels[from]} – ${chart.labels[to]}`, detail: `${dollars(now * 1000)}${before ? ` · ${signed((now / before - 1) * 100)} on the weeks before` : chart.kind === "forecast" && to >= chart.actual.length ? " · forecast" : ""}` };
}

/* ---------- Sample ---------- */
const PLAN: Plan = { kind: "plan", now: 18_640, growth: 6, months: ["Now", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr"], levers: [
  { id: "route", label: "Send easy tasks to a small model", detail: "Sorting, tagging and short replies", kind: "range", base: 7200, save: 0.82, value: 40 },
  { id: "cache", label: "Reuse cached context", detail: "Long instructions that never change", kind: "range", base: 5400, save: 0.75, max: 90, value: 50 },
  { id: "batch", label: "Run nightly jobs in batches", detail: "Answers come within a day, at half the price", kind: "switch", base: 2600, save: 0.5, value: 1 },
] };
const SAMPLE: Record<string, Omit<SpendChatScreenAnswer, "role">> = {
  "Where does the money go?": { text: "You spent $18,640 on AI in October. Anthropic is the largest bill, and most of it is one model: Claude Opus answers support tickets that a smaller model could handle.", kpis: [{ label: "October", value: 18_640, change: 11.4, since: "on September", goodWhenDown: true }, { label: "Per ticket", value: "$0.21", change: -3.8, since: "on September", goodWhenDown: true }, { label: "Requests", value: "88.2K", change: 15.7, since: "on September" }],
    chart: { kind: "split", title: "October", since: "on September", previous: [9100, 4700, 2150, 780], groups: [{ name: "Anthropic", color: "orange", parts: [{ name: "Claude Opus", value: 7480 }, { name: "Claude Sonnet", value: 2260 }, { name: "Claude Haiku", value: 540 }] }, { name: "OpenAI", color: "teal", parts: [{ name: "GPT-5", value: 3920 }, { name: "Embeddings", value: 910 }] }, { name: "Google", color: "blue", parts: [{ name: "Gemini Pro", value: 1880 }, { name: "Gemini Flash", value: 460 }] }, { name: "Mistral", color: "amber", parts: [{ name: "Mistral Large", value: 1190 }] }] }, caption: "Spend by provider and model", sources: ["the provider invoices"], next: ["How fast is it growing?", "How can we spend less?"] },
  "How fast is it growing?": { text: "Spend grows about 6% a month. The step in week 38 is the launch of the support agent; since then each week costs around $4.3K.", chart: { kind: "trend", labels: ["W32", "W33", "W34", "W35", "W36", "W37", "W38", "W39", "W40", "W41", "W42", "W43"], current: [2.9, 3, 2.9, 3.1, 3.2, 3.1, 3.9, 4.1, 4.2, 4.3, 4.3, 4.5], previous: [2.4, 2.4, 2.5, 2.6, 2.5, 2.7, 2.7, 2.8, 2.7, 2.8, 2.9, 2.9], mark: 6 }, caption: "Weekly spend against the weeks before", sources: ["your gateway logs"], next: ["How can we spend less?", "What will we spend by April?"] },
  "What will we spend by April?": { text: "If nothing changes, April costs about $26.4K. That is over the budget of $22K from January on.", chart: { kind: "forecast", labels: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr"], actual: [13.1, 14, 14.9, 16.7, 18.6], forecast: [19.8, 20.9, 22.2, 23.5, 24.9, 26.4], target: 22 }, caption: "Monthly spend, forecast and budget", sources: ["your gateway logs"], next: ["How can we spend less?"] },
  "How can we spend less?": { text: "Three changes bring most of it. Move the levers to see what each one saves; the quality checks for easy tasks passed at 60% on the small model.", chart: PLAN, caption: "Plan for the next six months", sources: ["your gateway logs"], next: ["Where does the money go?"] },
};
const QUESTIONS = Object.keys(SAMPLE);
const RULES = "Turn this plan into rules";
const CHATS: ShellChat[] = [{ id: "spend", title: "AI spend in October" }, { id: "limits", title: "Limits for the support agent" }, { id: "invoice", title: "Check the OpenAI invoice" }];
const START: SpendChatScreenTurn[] = [QUESTIONS[0], QUESTIONS[3]].flatMap((q): SpendChatScreenTurn[] => [{ role: "user", text: q }, { role: "assistant", ...SAMPLE[q] }]);

function sampleAnswer(question: string, focus?: ChartFocus): SpendChatScreenAnswer {
  if (focus?.chart.kind === "plan") {
    const on = focus.chart.levers.filter((l) => l.value > 0);
    return { role: "assistant", text: on.length ? `Here ${on.length === 1 ? "is the rule" : `are the ${on.length} rules`}, ready to switch on:\n${on.map((l, i) => `${i + 1}. ${l.label}${l.kind === "range" ? ` for ${l.value}% of the traffic` : ""}. Saves about ${exact(savedBy(l, l.value))} a month.`).join("\n")}\nI would start with the first and watch the quality for a week.` : "Every lever is at zero, so there is nothing to turn into a rule yet.", next: ["Where does the money go?"] };
  }
  if (focus?.chart.kind === "split") { const parts = [...focus.chart.groups[focus.from].parts].sort((a, b) => b.value - a.value), sum = total(parts.map((p) => p.value)), all = total(focus.chart.groups.flatMap((g) => g.parts.map((p) => p.value))); return { role: "assistant", text: `${focus.label} cost ${focus.detail.replace(" · ", ", ")}. That is ${Math.round((sum / (all || 1)) * 100)}% of the bill, and ${parts[0]?.name} made up ${Math.round((num(parts[0]?.value) / (sum || 1)) * 100)}% of it.`, next: [QUESTIONS[3]] }; }
  if (focus) { const c = focus.chart as Line, part = lineOf(c).slice(focus.from, focus.to + 1), most = Math.max(...part); return { role: "assistant", text: `${focus.label}: ${focus.detail.replace(" · ", ", ")}. That is ${dollars((total(part) / part.length) * 1000)} on average, with ${c.labels[focus.from + part.indexOf(most)]} the most expensive at ${dollars(most * 1000)}.`, next: [QUESTIONS[3]] }; }
  const known = SAMPLE[question] ?? SAMPLE[QUESTIONS.find((q, i) => [/where|provider|model/i, /grow|trend|week/i, /april|forecast|will/i, /less|save|plan|cheap/i][i].test(question)) ?? ""];
  return known ? { role: "assistant", ...known } : { role: "assistant", text: "The sample data covers October's bill, the weekly trend and a plan to spend less. Pick one of these, or ask about a part of a chart.", next: QUESTIONS };
}

/* ---------- Screen ---------- */
export function SpendChatScreen({ onAsk, turns: given, chats = CHATS, loading = false, empty = false, workspace = "Acme", user = { name: "Alex Morgan" }, onNavigate, className }: SpendChatScreenProps) {
  const [cleared, setCleared] = useState(false);
  const start = cleared || empty ? [] : given ?? (onAsk ? [] : START);
  const [added, setAdded] = useState<SpendChatScreenTurn[]>([]);
  const [size, setSize] = useState(start.length);
  // A longer conversation from outside replaces what was added here
  if (size !== start.length) { setSize(start.length); setAdded([]); }
  const turns = [...start, ...(size === start.length ? added : [])];
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ question: string; focus?: ChartFocus } | null>(null);
  const [fresh, setFresh] = useState(-1);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const scroll = useRef<HTMLDivElement>(null), run = useRef(0), count = useLatest(turns.length);
  useEffect(() => () => { run.current = -1; }, []);
  const down = () => { const el = scroll.current; el?.scrollTo?.({ top: el.scrollHeight, behavior: prefersReduced() ? "auto" : "smooth" }); };
  useEffect(() => { if (busy || failed || added.length) down(); }, [busy, failed, added.length]);

  const answer = async (question: string, focus?: ChartFocus) => {
    const mine = ++run.current;
    setBusy(true); setFailed(null); setNote("Working on an answer");
    try {
      const next = onAsk ? await onAsk(question, focus) : await new Promise<SpendChatScreenAnswer>((done) => setTimeout(() => done(sampleAnswer(question, focus)), 1000));
      if (run.current !== mine) return;
      setFresh(count.current); setAdded((old) => [...old, { ...next, role: "assistant" }]); setNote("Answer ready");
    } catch { if (run.current === mine) { setFailed({ question, focus }); setNote("The answer didn't arrive"); } }
    if (run.current === mine) setBusy(false);
  };
  const ask: Ask = (text, focus) => {
    const question = text.trim();
    if (!question || busy || loading) return false;
    setAdded((old) => [...old, { role: "user", text: question, quote: focus && { label: focus.label, detail: focus.detail } }]);
    void answer(question, focus);
    return true;
  };
  const send = () => { if (ask(draft)) setDraft(""); };
  const fromNew = () => { run.current++; setCleared(true); setAdded([]); setBusy(false); setFailed(null); setFresh(-1); };
  const chips = (list: string[]) => <div className="ax-ai-chat-spend-next">{list.map((q) => <button key={q} type="button" disabled={busy} onClick={() => ask(q)}>{q}</button>)}</div>;

  return (
    <AppShell active={turns.length && !given ? "spend" : "New chat"} nav={appNav} chats={chats} sideCards={false} defaultSidebarOpen={false} workspace={workspace} user={user} onNavigate={(label) => { if (label === "New chat") fromNew(); onNavigate?.(label); }} onOpenChat={(chat) => { if (chat.id === "spend") { setCleared(false); setAdded([]); } onNavigate?.(chat.title); }}
      header={{ title: turns.length ? (given ? turns.find((t) => t.role === "user")?.text ?? "Chat" : cleared ? "New chat" : "AI spend in October") : "New chat", actions: <AxButton square aria-label="New chat" onClick={fromNew}><Icon name="plus" size={15} /></AxButton> }} className={cx("ax-ai-chat-spend", className)}>
      <Styles id="ai-chat-spend" css={css} />
      <AgentStyles />
      <div ref={scroll} className="ax-ai-chat-spend-scroll"><div className="ax-ai-chat-spend-column" aria-busy={loading || undefined}>
        {loading ? <div className="ax-ai-chat-spend-gray" role="status" aria-label="Loading the conversation"><Skeleton width="42%" height={34} /><Skeleton width="94%" height={12} /><Skeleton width="68%" height={12} /><div>{[0, 1, 2].map((i) => <Skeleton key={i} height={84} />)}</div><Skeleton height={250} /></div>
          : !turns.length ? <div className="ax-ai-chat-spend-hello"><PixelMark id="spend" color="orange" size={28} /><h2>Ask what AI costs you</h2><p>Answers come with charts and plans you can play with.</p>{chips(QUESTIONS)}</div>
          : turns.map((t, i) => t.role === "user" ? <div key={i} className="ax-ai-chat-spend-user">{t.quote && <span className="ax-num"><b>{t.quote.label}</b> {t.quote.detail}</span>}<p>{t.text}</p></div>
            : <Answer key={i} turn={t} stream={i === fresh} onAsk={ask} onGrow={() => { const el = scroll.current; if (el && i === turns.length - 1) el.scrollTop = el.scrollHeight; }} onCopy={async () => { setNote(""); setNote((await copyText(t.text)) ? "Answer copied" : "Couldn't copy the answer"); }}>{i === turns.length - 1 && !busy && t.next?.length ? chips(t.next) : null}</Answer>)}
        {busy && <div className="ax-ai-chat-spend-work"><PixelMark id="spend" color="orange" size={20} active /><span className="ax-shimmer">Reading your usage…</span></div>}
        {failed && <div className="ax-ai-chat-spend-work" role="alert"><Icon name="alert" /><span>The answer didn't arrive.</span><AxButton tone="secondary" onClick={() => void answer(failed.question, failed.focus)}>Try again</AxButton></div>}
      </div></div>
      <form className="ax-ai-chat-spend-composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea rows={1} value={draft} placeholder="Ask about spend, models or a plan" aria-label="Ask a question" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <AxButton square tone="primary" type="submit" aria-label="Ask" disabled={!draft.trim() || busy || loading}><Icon name="up" size={15} /></AxButton>
      </form>
      <Live>{note}</Live>
    </AppShell>
  );
}

function Answer({ turn, stream, onAsk, onCopy, onGrow, children }: { turn: SpendChatScreenAnswer; stream: boolean; onAsk: Ask; onCopy: () => void; onGrow: () => void; children: ReactNode }) {
  const words = (turn.text ?? "").split(/(?<=\s)/), [shown, setShown] = useState(stream ? 0 : Infinity), done = shown >= words.length, grow = useLatest(onGrow);
  useEffect(() => {
    if (done) return;
    if (prefersReduced()) return setShown(Infinity);
    const timer = setInterval(() => setShown((n) => n + 1), 36);
    return () => clearInterval(timer);
  }, [done]);
  useEffect(() => { if (stream) grow.current(); }, [shown, stream, grow]);
  const c = turn.chart, name = turn.caption ?? (c?.kind === "split" ? c.title : "Chart");
  return (
    <article className="ax-ai-chat-spend-answer" aria-label="Answer" aria-busy={!done || undefined}>
      <PixelMark id="spend" color="orange" size={20} active={!done} />
      <div><p>{done ? turn.text : words.slice(0, shown).join("")}</p>
        {done && <div className={cx("ax-ai-chat-spend-rest", stream && "ax-in")}>
          {!!turn.kpis?.length && <dl className="ax-ai-chat-spend-kpis">{turn.kpis.map((k, i) => <div key={i} className="ax-card"><dt className="ax-cut" title={k.label}>{k.label}</dt><dd className="ax-num ax-cut" title={typeof k.value === "number" ? exact(k.value) : k.value}>{typeof k.value === "number" ? dollars(k.value) : k.value}</dd>{k.change !== undefined && Number.isFinite(k.change) && <dd><Tag tone={!k.change ? "gray" : k.change > 0 === !k.goodWhenDown ? "green" : "red"}><span className="ax-num">{signed(k.change)}</span></Tag>{k.since && <span className="ax-cut">{k.since}</span>}</dd>}</div>)}</dl>}
          {c?.kind === "plan" ? <Planner plan={c} name={name} onAsk={onAsk} /> : c && <Pick chart={c} name={name} onAsk={onAsk} />}
          <div className="ax-ai-chat-spend-foot">{!!turn.sources?.length && <span className="ax-cut">From {turn.sources.join(" and ")}</span>}<AxButton square aria-label="Copy the answer" onClick={onCopy}><Icon name="copy" size={14} /></AxButton></div>
          {children}
        </div>}
      </div>
    </article>
  );
}

/** Levers, what they save, and the forecast that follows them */
function Planner({ plan, name, onAsk }: { plan: Plan; name: string; onAsk: Ask }) {
  const id = useId();
  const [values, setValues] = useState<Record<string, number>>(() => Object.fromEntries(plan.levers.map((l) => [l.id, num(l.value)])));
  const of = (l: SpendChatScreenLever) => values[l.id] ?? num(l.value);
  const now = Math.max(0, num(plan.now)), saved = Math.min(now, total(plan.levers.map((l) => savedBy(l, of(l)))));
  const roll = useGlide({ n: [saved, now - saved, saved * 12] }, { ms: 380 }).n;
  const before = plan.months.map((_, i) => (now * (1 + num(plan.growth) / 100) ** i) / 1000), after = before.map((v, i) => (i ? v * (1 - saved / (now || 1)) : v));
  const toRules = () => onAsk(RULES, { chart: { ...plan, levers: plan.levers.map((l) => ({ ...l, value: of(l) })) }, from: 0, to: plan.months.length - 1, label: "Plan", detail: `saves ${exact(saved)} a month · ${plan.levers.filter((l) => of(l) > 0).map((l) => (l.kind === "range" ? `${l.label}, ${of(l)}%` : l.label)).join(" · ") || "no lever used"}` });
  return (
    <section className="ax-card ax-ai-chat-spend-plan" aria-label={name}>
      <dl>{[["Saved a month", roll[0], saved], ["New bill", roll[1], now - saved], ["Saved a year", roll[2], saved * 12]].map(([label, shown, real]) => <div key={label}><dt>{label}</dt><dd className="ax-num"><span aria-hidden="true">{exact(shown as number)}</span><span className="ax-sr">{exact(real as number)}</span></dd></div>)}</dl>
      <ul>{plan.levers.map((l) => { const value = of(l), max = l.max ?? 100, set = (n: number) => setValues((v) => ({ ...v, [l.id]: n })), gain = exact(savedBy(l, value)); return (
        <li key={l.id}>
          <div><label id={`${id}-${l.id}`} htmlFor={`${id}-${l.id}-in`}>{l.label}</label><small>{l.detail}</small></div>
          {l.kind === "range" ? <span className="ax-ai-chat-spend-slide"><input id={`${id}-${l.id}-in`} type="range" min={0} max={max} step={5} value={Math.min(max, value)} aria-valuetext={`${value}%, saves ${gain} a month`} style={{ "--p": `${(Math.min(max, value) / (max || 1)) * 100}%` } as CSSProperties} onChange={(e) => set(Number(e.currentTarget.value))} /><span className="ax-num" aria-hidden="true">{value}%</span></span>
            : <span className="ax-ai-chat-spend-slide"><Switch id={`${id}-${l.id}-in`} size="sm" checked={!!value} onChange={(e) => set(e.currentTarget.checked ? 1 : 0)} /></span>}
          <b className="ax-num" data-none={savedBy(l, value) ? undefined : true}>−{gain}</b>
        </li>
      ); })}</ul>
      <TrendChart height={150} label={`${name}, thousands of dollars a month`} labels={plan.months} series={[{ label: "If nothing changes", values: before, previous: true, color: "gray" }, { label: "With the plan", values: after, color: "green" }]} format={(n) => dollars(n * 1000)} zero />
      <footer><span className="ax-muted">Grows {num(plan.growth)}% a month without the plan</span><AxButton tone="secondary" onClick={toRules}>Turn into rules</AxButton></footer>
      <Live>{`Saves ${exact(saved)} a month`}</Live>
    </section>
  );
}

/** A chart to take a part of: drag across the line or click a bar, then ask about it */
function Pick({ chart, name, onAsk }: { chart: Line | Split; name: string; onAsk: Ask }) {
  const [pick, setPick] = useState<{ a: number; b: number; stage: "drag" | "keys" | "ask" } | null>(null);
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), point = useRef<number | null>(null);
  const split = chart.kind === "split", n = split ? chart.groups.length : chart.labels.length, asking = pick?.stage === "ask";
  useEffect(() => { if (asking) field.current?.focus({ preventScroll: true }); }, [asking]);
  const bars = () => [...(box.current?.querySelectorAll<HTMLElement>(".ax-model-usage__bars > button") ?? [])];
  const close = (back = true) => { const at = pick?.a ?? 0; setPick(null); setText(""); if (back) (split ? bars()[at] : box.current?.querySelector<HTMLElement>('[role="group"]'))?.focus({ preventScroll: true }); };
  // With a date axis only, the plot of a Trend Chart is 1px in on the left and 5px on the right
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return clamp(Math.round(((e.clientX - r.left - 1) / (r.width - 6 || 1)) * (n - 1)), 0, n - 1); };
  const drag = split ? {} : {
    onPointerDown: (e: PointerEvent) => { if (e.button || (e.target as HTMLElement).closest("form")) return; const i = at(e); setText(""); setPick({ a: i, b: i, stage: "drag" }); try { box.current!.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } },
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
  const focus = pick && focusOn(chart, pick.a, pick.b), share = (i: number) => (split ? (i + 0.5) / n : n > 1 ? i / (n - 1) : 0.5);
  const left = pick ? share(Math.min(pick.a, pick.b)) : 0, right = pick ? share(Math.max(pick.a, pick.b)) : 0;
  const lines = chart.kind === "trend" ? [{ label: "Before", values: chart.previous, previous: true }, { label: "Now", values: chart.current, color: "orange" }]
    : chart.kind === "forecast" ? [...(chart.target ? [{ label: "Budget", values: chart.labels.map(() => chart.target!), color: "gray" }] : []), { label: "Forecast", values: chart.labels.map((_, i) => (i === chart.actual.length - 1 ? chart.actual[i] : i < chart.actual.length ? null : lineOf(chart)[i])), previous: true, color: "orange" }, { label: "Spent", values: chart.actual, color: "orange" }] : [];
  return (
    <figure className={cx("ax-ai-chat-spend-chart", !split && "ax-card")} aria-label={name}>
      {!split && <figcaption><b className="ax-cut">{name}</b><span>{lines.map((l) => <span key={l.label}><i data-dash={("previous" in l && l.previous) || undefined} style={{ color: l.color === "orange" ? "var(--x-amber)" : "var(--x-faint)" }} />{l.label}</span>)}</span></figcaption>}
      <div ref={box} className="ax-ai-chat-spend-plot" data-line={!split || undefined} onKeyDown={key} onClick={split ? (e) => { const i = bars().findIndex((b) => b.contains(e.target as Node)); if (i >= 0) { setText(""); setPick({ a: i, b: i, stage: "ask" }); } } : undefined} {...drag}>
        {split ? <ModelUsage metrics={["cost"]} title={chart.title} companies={chart.groups.map((g, i) => ({ id: `${i}`, name: g.name, logo: g.logo, color: g.color, models: g.parts.map((p) => ({ id: p.name, name: p.name, usage: { cost: p.value } })) }))} />
          : <TrendChart variant="area" axis="x" height={170} label={name} labels={chart.labels} series={lines} format={(v) => dollars(v * 1000)} tooltip={!pick} defaultIndex={chart.kind === "trend" ? chart.mark : undefined} onIndexChange={(i) => { if (i === null) return; point.current = i; setPick((p) => (p?.stage === "keys" ? { ...p, b: i } : p)); }} />}
        {pick && !split && <span className="ax-ai-chat-spend-band" aria-hidden="true" style={{ left: `calc(1px + ${left} * (100% - 6px))`, width: `calc(${right - left} * (100% - 6px))` }} />}
        {asking && focus && <form aria-label={`${focus.label}, ${focus.detail}`} style={{ "--at": `${((left + right) / 2) * 100}%` } as CSSProperties} onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (onAsk(text, focus)) close(false); }}>
          <span className="ax-cut ax-num"><b>{focus.label}</b> {focus.detail}</span>
          <div><input ref={field} value={text} aria-label={`Ask about ${focus.label}, ${focus.detail}`} placeholder="Ask about this part" onChange={(e) => setText(e.target.value)} /><AxButton square tone="primary" type="submit" aria-label="Ask about it" disabled={!text.trim()}><Icon name="up" size={14} /></AxButton><AxButton square aria-label="Close" onClick={() => close()}><Icon name="close" size={13} /></AxButton></div>
        </form>}
      </div>
      <p className="ax-ai-chat-spend-hint" aria-hidden="true">{split ? "Pick a bar to ask about it" : "Drag across the chart to ask about a part. With the keyboard: Enter, arrows, Enter"}</p>
      <Live>{pick?.stage === "keys" && focus ? `Picked ${focus.label}, ${focus.detail}` : ""}</Live>
    </figure>
  );
}

const css = /* css */ `
.ax-ai-chat-spend-scroll { flex: 1; min-height: 0; overflow: hidden auto; padding: 16px 16px 20px; } .ax-ai-chat-spend-column { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; max-width: 760px; margin: 0 auto; font-size: 14px; line-height: 22px; }
.ax-ai-chat-spend-hello { display: grid; justify-items: center; padding-top: 48px; text-align: center; color: var(--x-muted); } .ax-ai-chat-spend-hello h2 { margin-top: 14px; font-size: 18px; line-height: 26px; font-weight: 600; color: var(--x-ink); } .ax-ai-chat-spend-hello .ax-ai-chat-spend-next { justify-content: center; margin-top: 18px; }
.ax-ai-chat-spend-next { display: flex; flex-wrap: wrap; gap: 6px; } .ax-ai-chat-spend-next button { min-height: 30px; padding: 3px 12px; border-radius: 15px; box-shadow: var(--x-shadow); font-size: 13px; transition: background .15s; } .ax-ai-chat-spend-next button:hover { background: var(--x-subtle); }
.ax-ai-chat-spend-user { display: grid; justify-items: end; gap: 4px; animation: ax-in .3s var(--x-ease); } .ax-ai-chat-spend-user p { max-width: 82%; padding: 7px 13px; border-radius: 16px; background: var(--x-subtle); overflow-wrap: anywhere; white-space: pre-wrap; } .ax-ai-chat-spend-user > span { max-width: 82%; padding-inline-start: 9px; border-inline-start: 2px solid var(--x-amber); font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-ai-chat-spend-user b { font-weight: 500; color: var(--x-ink); }
.ax-ai-chat-spend-answer, .ax-ai-chat-spend-work { display: flex; gap: 12px; } .ax-ai-chat-spend-work { align-items: center; color: var(--x-muted); } .ax-ai-chat-spend-answer > div { flex: 1; min-width: 0; } .ax-ai-chat-spend-answer > div > p { overflow-wrap: anywhere; white-space: pre-wrap; text-wrap: pretty; }
.ax-ai-chat-spend-rest { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin-top: 12px; }
.ax-ai-chat-spend-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; } .ax-ai-chat-spend-kpis > div { min-width: 0; padding: 10px 14px 12px; } .ax-ai-chat-spend-kpis dt { font-size: 12px; color: var(--x-muted); } .ax-ai-chat-spend-kpis dt + dd { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.02em; } .ax-ai-chat-spend-kpis dd + dd { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--x-muted); }
.ax-ai-chat-spend-chart.ax-card { padding: 12px 14px 10px; } .ax-ai-chat-spend-chart figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 14px; margin-bottom: 12px; font-size: 12px; line-height: 18px; } .ax-ai-chat-spend-chart figcaption b { font-weight: 500; } .ax-ai-chat-spend-chart figcaption > span { display: flex; flex-wrap: wrap; gap: 0 12px; color: var(--x-muted); } .ax-ai-chat-spend-chart figcaption span span { display: inline-flex; align-items: center; gap: 5px; } .ax-ai-chat-spend-chart figcaption i { width: 10px; border-top: 2px solid; } .ax-ai-chat-spend-chart figcaption i[data-dash] { border-top-style: dashed; }
.ax-ai-chat-spend-plot { position: relative; } .ax-ai-chat-spend-plot[data-line] { cursor: crosshair; touch-action: pan-y; user-select: none; -webkit-user-select: none; } .ax-ai-chat-spend-plot:not([data-line]) .ax-model-usage__bars > button { cursor: pointer; } .ax-ai-chat-spend-plot:has(form) .ax-model-usage__card { display: none; }
.ax-ai-chat-spend-band { position: absolute; top: 0; height: 170px; min-width: 2px; background: color-mix(in srgb, var(--x-blue) 13%, transparent); box-shadow: -1px 0 0 var(--x-blue), 1px 0 0 var(--x-blue); pointer-events: none; }
.ax-ai-chat-spend-plot > form { position: absolute; z-index: 10; bottom: calc(100% - 4px); left: clamp(0px, calc(var(--at) - 140px), calc(100% - 280px)); width: min(280px, 100%); padding: 8px; border-radius: var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; cursor: auto; animation: ax-in .2s var(--x-ease); } .ax-ai-chat-spend-plot:not([data-line]) > form { bottom: auto; top: 12px; } .ax-ai-chat-spend-plot form > span { display: block; padding: 0 4px 6px; line-height: 18px; color: var(--x-muted); } .ax-ai-chat-spend-plot form b { font-weight: 600; color: var(--x-ink); } .ax-ai-chat-spend-plot form div { display: flex; gap: 4px; } .ax-ai-chat-spend-plot form input { flex: 1; min-width: 0; height: 28px; padding: 0 8px; border-radius: var(--x-r); background: var(--x-subtle); font-size: 13px; }
.ax-ai-chat-spend-hint { margin-top: 8px; font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-ai-chat-spend-plan { padding: 14px 16px 12px; } .ax-ai-chat-spend-plan dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; } .ax-ai-chat-spend-plan dt { font-size: 12px; color: var(--x-muted); } .ax-ai-chat-spend-plan dd { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.02em; } .ax-ai-chat-spend-plan dl > div:first-child dd { color: var(--x-green); }
.ax-ai-chat-spend-plan ul { margin: 12px 0 18px; } .ax-ai-chat-spend-plan li { display: grid; grid-template-columns: minmax(0, 1fr) 210px 64px; align-items: center; gap: 4px 16px; min-height: 56px; border-top: .5px solid var(--x-border); } .ax-ai-chat-spend-plan label { display: block; font-size: 13px; font-weight: 500; line-height: 18px; } .ax-ai-chat-spend-plan small { font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-ai-chat-spend-plan li > b { font-size: 13px; font-weight: 500; text-align: right; color: var(--x-green); } .ax-ai-chat-spend-plan li > b[data-none] { color: var(--x-muted); font-weight: 400; }
.ax-ai-chat-spend-slide { display: flex; align-items: center; gap: 10px; font-size: 12px; } .ax-ai-chat-spend-slide > .ax-num { width: 34px; text-align: right; }
.ax-ai-chat-spend-slide input[type="range"] { flex: 1; min-width: 0; height: 20px; margin: 0; appearance: none; -webkit-appearance: none; background: linear-gradient(90deg, var(--x-ink) var(--p), var(--x-border2) var(--p)) center / 100% 4px no-repeat; border-radius: 4px; cursor: pointer; } .ax-ai-chat-spend-slide input::-webkit-slider-thumb { appearance: none; -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 .5px rgb(0 0 0 / .18), 0 1px 3px rgb(0 0 0 / .28); } .ax-ai-chat-spend-slide input::-moz-range-thumb { width: 16px; height: 16px; border: 0; border-radius: 50%; background: #fff; box-shadow: 0 0 0 .5px rgb(0 0 0 / .18), 0 1px 3px rgb(0 0 0 / .28); }
.ax-ai-chat-spend-plan footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-top: 12px; font-size: 12px; }
.ax-ai-chat-spend-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; font-size: 12px; color: var(--x-muted); } .ax-ai-chat-spend-foot > :last-child { margin-inline-start: auto; }
.ax-ai-chat-spend-composer { display: flex; align-items: flex-end; gap: 8px; flex: none; width: calc(100% - 32px); max-width: 760px; margin: 0 auto 16px; padding: 8px 8px 8px 14px; border-radius: 18px; background: var(--x-overlay); box-shadow: var(--x-shadow); } .ax-ai-chat-spend-composer textarea { flex: 1; min-width: 0; max-height: 140px; padding: 4px 0; border: 0; outline: 0 !important; background: none; font-size: 14px; line-height: 20px; resize: none; field-sizing: content; }
.ax-ai-chat-spend-gray { display: grid; gap: 14px; } .ax-ai-chat-spend-gray > :first-child { justify-self: end; } .ax-ai-chat-spend-gray > div { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
@container ax-shell-main (max-width: 560px) { .ax-ai-chat-spend-answer > .ax-pix { display: none; } .ax-ai-chat-spend-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ax-ai-chat-spend-plan dl { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ax-ai-chat-spend-plan li { grid-template-columns: minmax(0, 1fr) auto; padding: 10px 0; } .ax-ai-chat-spend-slide { grid-area: 2 / 1 / 3 / 3; } .ax-ai-chat-spend-plot form input, .ax-ai-chat-spend-composer textarea { font-size: 16px; } }
@media (pointer: coarse) { .ax-ai-chat-spend-slide input[type="range"] { height: 44px; } .ax-ai-chat-spend-next button { min-height: 40px; border-radius: 20px; } }
`;
