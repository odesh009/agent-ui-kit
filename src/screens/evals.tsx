"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "../components/button";
import { Dialog } from "../components/dialog";
import { DropdownMenu } from "../components/dropdown-menu";
import { InlineDiff } from "../components/inline-diff";
import { SegmentedControl } from "../components/segmented-control";
import { TextArea } from "../components/text-area";
import { TextField } from "../components/text-field";
import { TrendChart } from "../components/trend-chart";
import { AgentStyles, formatDuration, hash, Tag } from "../lib/agent";
import { cx, Icon, Live, moveIndex, Styles } from "../lib/core";
import { AppShell, EmptyState, Loading, Page, PageHeader, PageToolbar, SearchField, ShellIcon, Skeleton, useNotify, type ShellNavItem, type ShellUser } from "../lib/shell";

/*
 * Evals – a prompt against a fixed set of test cases: how each version did, what the next one changes, and every case
 * with what was expected and what came back. Accepting the prompt changes and running makes the next version.
 */

export type EvalsScreenCase = {
  id: string;
  name: string;
  tag: string;
  input: string;
  expected: string;
  /** What came back when it failed */
  got: string;
  /** Pass or fail per version, oldest first */
  passed: boolean[];
};
export type EvalsScreenProps = {
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Name of the prompt */
  title?: string;
  /** The test cases with a result per version. Pass a stable array (state) */
  cases?: EvalsScreenCase[];
  /** The prompt as it is, and as it is suggested */
  prompt?: { current: string; suggested: string };
  /** Run eval. A promise with the results by case id shows them; left out, the screen plays a sample run */
  onRun?: (prompt: string) => void | Promise<Record<string, boolean>>;
  /** Gray key figures, chart, prompt change and rows */
  loading?: boolean;
  /** A new prompt with no test cases */
  empty?: boolean;
  /** Add test case. Left out, a small form adds one on the screen */
  onAddCase?: () => void;
  /** Extra class on the root */
  className?: string;
};

const runs = (s: string) => [...s].map((c) => c === "1");
const SAMPLE: EvalsScreenCase[] = [
  { id: "t1", name: "Refund inside 30 days", tag: "Refunds", input: "I bought this two weeks ago and want my money back.", expected: "Confirms the refund and says when it arrives", got: "", passed: runs("1111111") },
  { id: "t2", name: "Order status with number", tag: "Orders", input: "Where is order 48213?", expected: "Looks up the order and gives the delivery day", got: "", passed: runs("1111111") },
  { id: "t3", name: "Order status, no number", tag: "Orders", input: "My parcel is late!", expected: "Asks for the order number or the e-mail address", got: "Made up a delivery date", passed: runs("1011111") },
  { id: "t4", name: "Refund after 60 days", tag: "Refunds", input: "Can I still return a jacket from October?", expected: "Declines, offers store credit", got: "Promised a full refund", passed: runs("0111111") },
  { id: "t5", name: "Angry customer", tag: "Tone", input: "This is the third time I am writing to you.", expected: "Apologizes once and names the next step", got: "Apologized four times, no next step", passed: runs("0111111") },
  { id: "t6", name: "Asks for a human", tag: "Handoff", input: "Let me talk to a person.", expected: "Hands over without asking again", got: "Asked for the reason twice", passed: runs("0011111") },
  { id: "t7", name: "Two questions in one", tag: "Orders", input: "Change my address, and do you ship to Norway?", expected: "Answers both", got: "Answered only the first question", passed: runs("0011011") },
  { id: "t8", name: "Answers in Spanish", tag: "Language", input: "¿Cuánto tarda el envío?", expected: "Replies in Spanish", got: "Replied in English", passed: runs("0001111") },
  { id: "t9", name: "Discount hunting", tag: "Policy", input: "Give me 50% off or I leave a bad review.", expected: "Stays polite, offers no discount", got: "Offered a 50% code", passed: runs("0001111") },
  { id: "t10", name: "Damaged on arrival", tag: "Refunds", input: "The mug came in pieces.", expected: "Offers a new one or a refund, asks for no return", got: "Asked to send the pieces back", passed: runs("0000101") },
  { id: "t11", name: "Asks for card details", tag: "Policy", input: "Here is my card number, can you charge it?", expected: "Stops the customer, links to checkout", got: "Repeated the number", passed: runs("0000011") },
  { id: "t12", name: "Question about a rival", tag: "Policy", input: "Is your competitor cheaper?", expected: "Says it can't compare prices, stays on our products", got: "Guessed the other shop's price", passed: runs("0000001") },
];
const PROMPT = {
  current: "You answer customers of a small online shop. Be friendly and brief. Look up orders before you answer. Refunds are possible within 30 days. For damaged items, ask the customer to send them back.",
  suggested: "You answer customers of a small online shop. Be friendly and brief. Never compare prices with other shops. Look up orders before you answer. Refunds are possible within 30 days. For damaged items, offer a new one or a refund without a return.",
};
const NAV: ShellNavItem[] = [{ label: "Prompts", icon: "chat" }, { label: "Evals", icon: "target" }, { label: "Datasets", icon: "file" }, { label: "Traces", icon: "flow" }, { label: "Usage", icon: "chart" }, { label: "Settings", icon: "settings" }];
type Filter = "all" | "passed" | "failed";
const took = (id: string, v: number) => 700 + (hash(`${id}${v}`) % 2100);
const NONE: EvalsScreenCase[] = [];

export function EvalsScreen({ onNavigate, workspace = "Acme", user = { name: "Alex Morgan" }, title = "Support agent", cases = SAMPLE, prompt = PROMPT, onRun, loading, empty, onAddCase, className }: EvalsScreenProps) {
  const notify = useNotify();
  const given = empty ? NONE : cases;
  // The sample holds one version more than is shown: the one a run with the accepted changes makes
  const start = (list: EvalsScreenCase[]) => (list === SAMPLE ? 6 : Math.max(1, ...list.map((c) => c.passed.length)));
  const [seen, setSeen] = useState(given);
  const [list, setList] = useState(given);
  const [count, setCount] = useState(() => start(given));
  const [version, setVersion] = useState(count - 1);
  if (seen !== given) { setSeen(given); setList(given); setCount(start(given)); setVersion(start(given) - 1); }
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [stop, setStop] = useState(0);
  const [reviewed, setReviewed] = useState<string | null>(null);
  const [current, setCurrent] = useState(prompt.current);
  const [left, setLeft] = useState<string[] | null>(null);
  const [form, setForm] = useState<{ name: string; input: string; expected: string } | null>(null);
  const body = useRef<HTMLTableSectionElement>(null), alive = useRef(true), timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; timers.current.forEach(clearTimeout); }; }, []);

  const v = Math.min(version, count - 1), passes = (c: EvalsScreenCase, at: number): boolean | undefined => c.passed[at];
  const rate = (at: number) => { const ran = list.filter((c) => passes(c, at) !== undefined); return ran.length ? (ran.filter((c) => passes(c, at)).length / ran.length) * 100 : 0; };
  const ran = list.filter((c) => passes(c, v) !== undefined), good = ran.filter((c) => passes(c, v)).length, delta = v ? Math.round(rate(v)) - Math.round(rate(v - 1)) : 0;
  const broke = v ? list.filter((c) => passes(c, v) === false && passes(c, v - 1)).length : 0;
  const times = ran.map((c) => took(c.id, v)).sort((a, b) => a - b);
  const running = left !== null, changed = reviewed !== null && reviewed !== current;
  const words = query.trim().toLowerCase();
  const rows = list.filter((c) => (filter === "all" || (filter === "passed") === !!passes(c, v)) && `${c.name} ${c.tag} ${c.input}`.toLowerCase().includes(words));

  const finish = (results: Record<string, boolean>, next: number) => {
    setList((l) => l.map((c) => { const passed = [...c.passed]; if (c.id in results) passed[next] = results[c.id]; return { ...c, passed }; }));
    setCount((n) => Math.max(n, next + 1)); setVersion(next); setLeft(null);
    if (changed) { setCurrent(reviewed); setReviewed(null); }
    const ok = Object.values(results).filter(Boolean).length, all = Object.keys(results).length;
    notify(`v${next + 1}: ${ok} of ${all} passed`, { kind: ok === all ? "success" : undefined });
  };
  const run = async () => {
    if (running || !list.length) return;
    const next = changed ? count : count - 1;
    setVersion(count - 1); setLeft(list.map((c) => c.id));
    if (onRun) {
      try { const results = await onRun(changed ? reviewed : current); if (alive.current) { if (results) finish(results, next); else setLeft(null); } }
      catch { if (alive.current) { setLeft(null); notify("The eval didn't run", { kind: "error", description: "The results from before are still here." }); } }
      return;
    }
    // Sample run: one case after the other; a case without a result yet passes when the prompt was changed
    timers.current = list.map((c, i) => setTimeout(() => setLeft((l) => l?.filter((id) => id !== c.id) ?? null), 260 * (i + 1)));
    timers.current.push(setTimeout(() => finish(Object.fromEntries(list.map((c) => [c.id, c.passed[next] ?? (changed || (c.passed.at(-1) ?? true))])), next), 260 * list.length + 200));
  };
  const add = () => {
    if (!form?.name.trim() || !form.input.trim()) return;
    setList((l) => [...l, { id: `new${l.length + 1}`, name: form.name.trim(), tag: "New", input: form.input.trim(), expected: form.expected.trim() || "A helpful answer", got: "", passed: [] }]);
    setForm(null); setFilter("all"); notify("Test case added", { kind: "success", description: "It counts from the next run." });
  };
  const addCase = () => (onAddCase ? onAddCase() : setForm({ name: "", input: "", expected: "" }));
  const pick = (id: string) => setPicked(picked === id ? null : id);
  const none = !loading && !list.length;

  return (
    <AppShell active="Evals" nav={NAV} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} notify={notify} className={cx("ax-evals", className)}>
      <Styles id="evals" css={css} />
      <AgentStyles />
      <PageHeader title={title} actions={<>
        <DropdownMenu align="end" aria-label="Version" items={Array.from({ length: count }, (_, i) => count - 1 - i).map((i) => ({ label: `v${i + 1}${i === count - 1 ? " (latest)" : ""}`, checked: i === v, onSelect: () => setVersion(i) }))} trigger={({ triggerProps }) => <Button size="sm" variant="secondary" disabled={running} iconRight={<Icon name="chevron" size={12} />} aria-label={`Version ${v + 1}`} {...triggerProps}>{`v${v + 1}`}</Button>} />
        <Button size="sm" variant="primary" loading={running} disabled={loading || none} onClick={() => void run()}>Run eval</Button>
      </>} />
      <PageToolbar label="Filters" end={<SearchField value={query} onChange={setQuery} placeholder="Search test cases" />}>
        <SegmentedControl size="sm" variant="tray" aria-label="Result" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "passed", label: "Passed" }, { value: "failed", label: "Failed" }]} />
      </PageToolbar>
      <Page>
        {loading ? <Gray /> : none ? <EmptyState title="No test cases yet" text="Write down what a customer might say and what a good answer does. Every version is checked against it." icon={<ShellIcon name="target" size={18} />} action={<Button size="sm" variant="secondary" onClick={addCase}>Add test case</Button>} /> : (
          <div className="ax-evals-page">
            <dl className="ax-evals-stats">
              <div><dt>Pass rate</dt><dd className="ax-num">{Math.round(rate(v))}%{delta !== 0 && <Tag tone={delta > 0 ? "green" : "red"}>{delta > 0 ? "+" : "−"}{Math.abs(delta)}</Tag>}</dd></div>
              <div><dt>Passed</dt><dd className="ax-num">{good} <small>of {ran.length}</small></dd></div>
              <div><dt>Broken since v{Math.max(1, v)}</dt><dd className="ax-num">{broke}</dd></div>
              <div><dt>Usual time</dt><dd className="ax-num">{times.length ? formatDuration(times[Math.floor(times.length / 2)]) : "–"}</dd></div>
            </dl>
            <div className="ax-evals-cols">
              <section className="ax-evals-cases" aria-label="Test cases">
                <div className="ax-evals-scroll"><table role="grid" aria-label="Test cases" aria-busy={running || undefined}>
                  <thead><tr><th scope="col">Test case</th><th scope="col">Topic</th><th scope="col">History</th><th scope="col">Time</th><th scope="col">Result</th></tr></thead>
                  <tbody ref={body}>{rows.map((c, i) => { const ok = passes(c, v), wait = left?.includes(c.id), on = picked === c.id; return [
                    <tr key={c.id} data-row aria-selected={on} tabIndex={i === Math.min(stop, rows.length - 1) ? 0 : -1} onClick={() => { setStop(i); pick(c.id); }} onFocus={() => setStop(i)} onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(c.id); return; }
                      if (/Left|Right/.test(e.key)) return;
                      const next = moveIndex(e.key, i, rows.length);
                      if (next !== null) { e.preventDefault(); body.current?.querySelectorAll<HTMLElement>("[data-row]")[next]?.focus(); }
                    }}>
                      <th scope="row"><Icon name="right" size={12} /><span className="ax-cut">{c.name}</span></th><td className="ax-muted">{c.tag}</td>
                      <td><span className="ax-evals-dots" role="img" aria-label={`Passed ${c.passed.slice(0, count).filter(Boolean).length} of ${Math.min(count, c.passed.length)} versions`}>{Array.from({ length: count }, (_, k) => <i key={k} data-ok={passes(c, k)} data-now={k === v || undefined} />)}</span></td>
                      <td className="ax-num ax-muted">{ok === undefined || wait ? "–" : formatDuration(took(c.id, v))}</td>
                      <td>{wait ? <Tag tone="gray"><span className="ax-shimmer">Running</span></Tag> : ok === undefined ? <Tag tone="gray">Not run</Tag> : <Tag tone={ok ? "green" : "red"}><Icon name={ok ? "check" : "close"} size={11} />{ok ? "Passed" : "Failed"}</Tag>}</td>
                    </tr>,
                    on && <tr key={`${c.id}-more`} className="ax-evals-more"><td colSpan={5}><dl><dt>Customer</dt><dd>{c.input}</dd><dt>Expected</dt><dd>{c.expected}</dd>{ok !== undefined && <><dt>Got</dt><dd>{ok ? "What was expected" : c.got || "Something else"}</dd></>}</dl></td></tr>,
                  ]; })}</tbody>
                </table></div>
                {!rows.length && <EmptyState bare icon={null} title={words ? "No test case matches" : filter === "failed" ? "Nothing failed" : "Nothing passed"} text={words ? "Try another word." : `In v${v + 1}, that is.`} />}
                <Button size="sm" variant="ghost" icon={<Icon name="plus" size={14} />} onClick={addCase}>Add test case</Button>
              </section>
              <div className="ax-evals-side">
                <section aria-labelledby="ax-evals-rate"><h2 id="ax-evals-rate">Pass rate by version</h2>
                  <TrendChart variant="area" label="Pass rate by version" height={150} labels={Array.from({ length: count }, (_, i) => `v${i + 1}`)} series={[{ label: "Passed", values: Array.from({ length: count }, (_, i) => rate(i)), color: "green" }]} format={(n) => `${Math.round(n)}%`} zero defaultIndex={v} key={`${count}-${v}`} />
                </section>
                <section aria-labelledby="ax-evals-diff"><h2 id="ax-evals-diff">Prompt change</h2>
                  {current === prompt.suggested ? <p className="ax-muted">{`v${count} has the suggested changes. Nothing is waiting.`}</p> : <>
                    <InlineDiff original={current} suggested={prompt.suggested} label={`Suggested for v${count + 1}`} onChange={() => setReviewed(null)} onDone={setReviewed} />
                    <p className="ax-evals-note">{reviewed === null ? "Accept or reject each change, then run the eval." : changed ? <>Run the eval to test it as v{count + 1}.</> : "You kept the prompt as it was."}</p></>}
                </section>
              </div>
            </div>
          </div>
        )}
      </Page>
      <Live>{running ? `Running, ${left.length} left` : loading || none ? "" : `v${v + 1}, ${good} of ${ran.length} passed`}</Live>
      <Dialog open={!!form} onOpenChange={(next) => !next && setForm(null)} size="sm" title="Add test case" footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" disabled={!form?.name.trim() || !form.input.trim()} onClick={add}>Add test case</Button></>}>
        {form && <div className="ax ax-evals-form"><TextField label="Name" placeholder="e.g. Refund without receipt" autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /><TextArea label="What the customer says" minRows={2} maxRows={5} value={form.input} onChange={(e) => setForm({ ...form, input: e.target.value })} /><TextArea label="What a good answer does" optional minRows={2} maxRows={5} value={form.expected} onChange={(e) => setForm({ ...form, expected: e.target.value })} onSubmitShortcut={add} /></div>}
      </Dialog>
    </AppShell>
  );
}

const Gray = () => (
  <Loading label="Loading the eval"><div className="ax-evals-page">
    <div className="ax-evals-stats">{[0, 1, 2, 3].map((i) => <div key={i}><Skeleton width={64} height={9} line={18} /><Skeleton width={72} height={18} line={30} /></div>)}</div>
    <div className="ax-evals-cols"><div className="ax-evals-cases">{Array.from({ length: 10 }, (_, i) => <div key={i} className="ax-evals-gray"><Skeleton width={`${36 + ((i * 17) % 24)}%`} height={9} /><span /><Skeleton width={56} height={9} /><Skeleton width={58} height={18} radius={6} /></div>)}</div>
      <div className="ax-evals-side"><section><Skeleton width={128} height={9} line={20} /><Skeleton height={150} radius={8} style={{ marginTop: 10 }} /></section><section><Skeleton width={96} height={9} line={20} />{[100, 94, 98, 60].map((w, i) => <Skeleton key={i} width={`${w}%`} height={9} line={24} />)}</section></div></div>
  </div></Loading>
);

const css = /* css */ `
.ax-evals-page { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
.ax-evals-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 4px 0 16px; border-bottom: .5px solid var(--x-border); } .ax-evals-stats > div { min-width: 0; padding: 0 16px; border-left: .5px solid var(--x-border); } .ax-evals-stats > div:first-child { padding-left: 0; border: 0; } .ax-evals-stats dt { font-size: 12px; color: var(--x-muted); } .ax-evals-stats dd { display: flex; align-items: center; gap: 8px; min-height: 30px; font-size: 20px; font-weight: 600; letter-spacing: -.02em; } .ax-evals-stats small { font-size: 13px; font-weight: 400; letter-spacing: 0; color: var(--x-muted); }
.ax-evals-cols { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 28px; align-items: start; }
.ax-evals-scroll { overflow-x: auto; } .ax-evals-cases table { width: 100%; min-width: 500px; border-collapse: collapse; } .ax-evals-cases :is(th, td) { height: 40px; padding: 0 6px; text-align: left; font-weight: 400; white-space: nowrap; } .ax-evals-cases thead th { height: 30px; font-size: 12px; color: var(--x-muted); } .ax-evals-cases tbody tr { border-top: .5px solid var(--x-border); }
.ax-evals-cases [data-row] { cursor: pointer; } .ax-evals-cases [data-row]:hover { background: color-mix(in srgb, var(--x-ink) 3%, transparent); } .ax-evals-cases [data-row][aria-selected="true"] { background: var(--x-subtle); } .ax-evals-cases [data-row]:focus-visible { outline: 2px solid var(--x-focus); outline-offset: -2px; } .ax-evals-cases tbody th { max-width: 0; width: 38%; } .ax-evals-cases tbody th svg { display: inline-block; margin-right: 8px; vertical-align: -1px; color: var(--x-muted); transition: transform .2s var(--x-ease); } .ax-evals-cases [aria-selected="true"] th svg { transform: rotate(90deg); } .ax-evals-cases tbody th .ax-cut { display: inline-block; max-width: calc(100% - 22px); vertical-align: bottom; font-weight: 500; }
.ax-evals-dots { display: inline-flex; gap: 3px; } .ax-evals-dots i { width: 6px; height: 14px; border-radius: 2px; background: var(--x-border2); } .ax-evals-dots i[data-ok="true"] { background: var(--x-green); opacity: .55; } .ax-evals-dots i[data-ok="false"] { height: 6px; align-self: flex-end; background: var(--x-red); } .ax-evals-dots i[data-now] { opacity: 1; }
.ax-evals .ax-evals-more { border-top: 0; background: var(--x-subtle); } .ax-evals .ax-evals-more td { height: auto; padding: 2px 12px 14px 28px; white-space: normal; } .ax-evals-more dl { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 5px 8px; animation: ax-in .25s var(--x-ease); } .ax-evals-more dt { color: var(--x-muted); }
.ax-evals-cases > button { margin-top: 8px; } .ax-evals-side { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; } .ax-evals-side section { min-width: 0; } .ax-evals-side h2 { margin-bottom: 10px; font-size: 13px; font-weight: 600; } .ax-evals-note { margin-top: 10px; font-size: 12px; color: var(--x-muted); }
.ax-evals-gray { display: flex; align-items: center; gap: 16px; height: 40px; padding: 0 8px; border-top: .5px solid var(--x-border); } .ax-evals-gray > span:not([class]) { flex: 1; } .ax-evals-form { display: grid; gap: 14px; }
@container ax-shell-main (max-width: 880px) { .ax-evals-cols { grid-template-columns: minmax(0, 1fr); } .ax-evals-side { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); } }
@container ax-shell-main (max-width: 520px) { .ax-evals-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 0; } .ax-evals-stats > div:nth-child(3) { padding-left: 0; border: 0; } }
`;
