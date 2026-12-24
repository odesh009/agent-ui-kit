"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../components/button";
import { clamp, Dot, formatDuration, PixelMark, type Tone } from "../lib/agent";
import { cx, Icon, Live, prefersReduced, Styles } from "../lib/core";
import { AppShell, agentNav, EmptyState, Loading, PageHeader, ShellResizer, Skeleton, SkeletonLines, SkeletonRows, useNotify, useRove } from "../lib/shell";

/*
 * Agent / Step inspector – a run step by step, and each step item by item: what went in, what the agent did with it on
 * one time axis, and what came out. An item that needs a fix says why, and can be asked about or run again.
 */

export type AgentStepInspectorField = { label: string; /** Shows Empty when missing */ value?: string; /** The earlier value, for Compare */ before?: string };
export type AgentStepInspectorAction = { kind: "tool" | "think" | "write"; label: string; detail?: string; /** In ms */ ms: number; /** Ms after the step began for this item; after the action before when left out */ at?: number; /** The one that went wrong */ fix?: boolean };
export type AgentStepInspectorItem = { id: string; name: string; /** Why it needs a fix */ fix?: string; input?: AgentStepInspectorField[]; actions?: AgentStepInspectorAction[]; output?: AgentStepInspectorField[] };
export type AgentStepInspectorStep = { id: string; title: string; /** One line on what it does */ text?: string; items: AgentStepInspectorItem[] };
export type AgentStepInspectorScreenProps = {
  /** The run's name in the head */
  title?: string;
  /** The run, step by step. Pass a stable array (state) */
  steps?: AgentStepInspectorStep[];
  /** The step open at the start */
  defaultStep?: string;
  /** A step runs again: item is null for every item, note is what to do differently. A returned item, or a promise of one, takes the old one's place */
  onRerun?: (step: string, item: string | null, note?: string) => void | AgentStepInspectorItem | Promise<void | AgentStepInspectorItem>;
  /** A question about an item. A returned text, or a promise of one, is shown as the answer */
  onAsk?: (step: string, item: string, question: string) => void | string | Promise<void | string>;
  loading?: boolean;
  /** The run hasn't happened yet */
  empty?: boolean;
  /** Workspace name in the sidebar */
  workspace?: string;
  onNavigate?: (label: string) => void;
  className?: string;
};

const NAMES = ["Harbor Bakery", "Studio Lumen", "Northline Cycles", "Café Merle", "Brightwell Dental", "Oak & Sons", "Fernweh Travel", "Tideline Surf", "Papier Haus", "Kite Robotics", "Moss Garden Supply", "Atelier Voss"];
const lead = (i: number, title: string): AgentStepInspectorItem => ({ id: `${title}-${i}`, name: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ""}`, input: [{ label: "Website", value: `site-${i + 1}.example` }], actions: [{ kind: "tool", label: "Open website", ms: 420 + ((i * 137) % 900) }, { kind: "think", label: "Decide if it fits", ms: 300 + ((i * 71) % 500) }], output: [{ label: "Fits", value: i % 3 ? "No, too small" : "Yes" }] });
const mail = (id: string, name: string, about: string, subject: string, body: string, more: Partial<AgentStepInspectorItem> = {}): AgentStepInspectorItem => ({
  id, name, input: [{ label: "Company", value: name }, { label: "What they do", value: about }, { label: "Contact" }],
  actions: [{ kind: "tool", label: "Read website", detail: "4 pages", ms: 1240 }, { kind: "tool", label: "Search news", detail: "No results this year", ms: 860 }, { kind: "think", label: "Pick an angle", ms: 1900 }, { kind: "write", label: "Write the email", detail: "92 words", ms: 3100 }],
  output: [{ label: "Subject", value: subject }, { label: "Email", value: body }], ...more,
});
const SAMPLE: AgentStepInspectorStep[] = [
  { id: "find", title: "Find companies", text: "Collects companies from the list and looks at their websites", items: Array.from({ length: 1284 }, (_, i) => lead(i, "find")) },
  { id: "pick", title: "Pick the best", text: "Keeps the ones that fit", items: Array.from({ length: 12 }, (_, i) => ({ ...lead(i * 3, "pick"), name: NAMES[i] })) },
  { id: "write", title: "Write emails", text: "One short email for each company", items: [
    mail("harbor", "Harbor Bakery", "Two bakeries by the port, bread subscriptions", "Bread boxes without the spreadsheet", "Hi, your Friday bread box sells out by noon. We can take the sign-ups and the pick-up list off your hands. Would a short call next week help?", { output: [{ label: "Subject", value: "Bread boxes without the spreadsheet", before: "Improve your bakery business" }, { label: "Email", value: "Hi, your Friday bread box sells out by noon. We can take the sign-ups and the pick-up list off your hands. Would a short call next week help?", before: "Hello, we offer software for bakeries. Are you interested?" }] }),
    mail("lumen", "Studio Lumen", "Lighting design for theaters", "Congratulations on the award", "Hi, congratulations on the award for the opera house last month.", { fix: "It mentions an award that none of its sources name.", actions: [{ kind: "tool", label: "Read website", detail: "2 pages", ms: 980 }, { kind: "tool", label: "Search news", detail: "Timed out, went on without it", ms: 4200, fix: true }, { kind: "think", label: "Pick an angle", ms: 1100 }, { kind: "write", label: "Write the email", detail: "38 words", ms: 1700 }] }),
    mail("northline", "Northline Cycles", "Bike repair with four shops", "Four shops, one calendar", "Hi, booking a repair works differently in each of your four shops. One calendar for all of them takes a day to set up."),
    mail("merle", "Café Merle", "Coffee roaster with a small café", "Your roast dates, on every bag", "Hi, your customers ask for the roast date. We print it on the label when an order is packed."),
  ] },
  { id: "check", title: "Check facts", text: "Compares each claim with its source", items: ["Harbor Bakery", "Northline Cycles", "Café Merle"].map((name, i) => ({ id: `check-${i}`, name, input: [{ label: "Claims", value: `${2 + i}` }], actions: [{ kind: "tool" as const, label: "Open sources", ms: 700 + i * 260 }, { kind: "think" as const, label: "Compare", ms: 900 }], output: [{ label: "Result", value: "Every claim has a source" }] })) },
  { id: "send", title: "Prepare drafts", text: "Saves the emails as drafts", items: ["Harbor Bakery", "Northline Cycles", "Café Merle"].map((name, i) => ({ id: `send-${i}`, name, input: [{ label: "To", value: `hello@site-${i + 1}.example` }], actions: [{ kind: "tool" as const, label: "Save draft", ms: 340 }], output: [{ label: "Draft", value: "Saved, not sent" }] })) },
];
/** What the sample's faulty item becomes when it runs again */
const REPAIRED: Record<string, AgentStepInspectorItem> = { lumen: mail("lumen", "Studio Lumen", "Lighting design for theaters", "Your light plan for the next premiere", "Hi, I read how you plan light for three stages at once. We keep the cue sheets of all of them in one place. Would you like to see it?") };
const KIND: Record<AgentStepInspectorAction["kind"], { label: string; tone: Tone }> = { tool: { label: "Tool call", tone: "teal" }, think: { label: "Thinking", tone: "purple" }, write: { label: "Writing", tone: "purple" } };
const ROW = 36, REPLAY = 420;
const n = (x: number) => x.toLocaleString("en-US");
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function AgentStepInspectorScreen({ title = "Outreach to local shops", steps = SAMPLE, defaultStep = "write", onRerun, onAsk, loading, empty, workspace = "AgentUI", onNavigate, className }: AgentStepInspectorScreenProps) {
  const notify = useNotify();
  const [seen, setSeen] = useState(steps);
  const [list, setList] = useState(steps);
  if (seen !== steps) { setSeen(steps); setList(steps); }
  const [stepId, setStepId] = useState(defaultStep);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [width, setWidth] = useState(280);
  const [compare, setCompare] = useState(false);
  const [reading, setReading] = useState(false);
  // The item, or the whole step (item null), that runs again: `at` counts the actions done so far
  const [run, setRun] = useState<{ step: string; item: string | null; at: number } | null>(null);
  const [landed, setLanded] = useState<string | null>(null);
  const [ran, setRan] = useState(false);
  const [answers, setAnswers] = useState<Record<string, { q: string; a: string | null }[]>>({});
  const [said, setSaid] = useState("");
  const turn = useRef(0), tabs = useRef<HTMLDivElement>(null), rove = useRove(tabs, "x"), back = useRef<HTMLButtonElement>(null), rows = useRef<HTMLDivElement>(null);
  useEffect(() => { turn.current = 0; return () => { turn.current = -1; }; }, []);
  useLayoutEffect(() => { const row = tabs.current, on = row?.querySelector<HTMLElement>('[aria-selected="true"]'); if (row && on) row.scrollLeft = on.offsetLeft - row.offsetLeft - 12; }, [loading]);

  const none = empty && !ran;
  const step = list.find((s) => s.id === stepId) ?? list[0];
  const items = step?.items ?? [];
  const item = items.find((i) => i.id === picked[step?.id ?? ""]) ?? items.find((i) => i.fix) ?? items[0];
  const busy = !!run && !!step && run.step === step.id && (run.item === null || run.item === item?.id);
  const changed = !!item?.output?.some((f) => f.before !== undefined);
  const key = `${step?.id}/${item?.id}`;

  const pick = (id: string, read?: boolean) => { if (!step) return; setPicked((p) => ({ ...p, [step.id]: id })); if (read) { setReading(true); requestAnimationFrame(() => { if (back.current?.offsetParent) back.current.focus(); }); } };
  const put = (stepId: string, next: AgentStepInspectorItem[]) => setList((l) => l.map((s) => (s.id !== stepId ? s : { ...s, items: s.items.map((old) => {
    const fresh = next.find((x) => x.id === old.id);
    return fresh ? { ...fresh, output: fresh.output?.map((f) => { const was = old.output?.find((o) => o.label === f.label)?.value; return was !== undefined && was !== f.value ? { ...f, before: f.before ?? was } : f; }) } : old;
  }) })));
  const rerun = async (which: AgentStepInspectorItem | null, note?: string) => {
    if (!step || run) return;
    if (which) pick(which.id);
    const me = ++turn.current, id = step.id, count = which ? which.actions?.length ?? 0 : 1, quick = prefersReduced();
    setRun({ step: id, item: which?.id ?? null, at: 0 }); setLanded(null); setSaid(which ? `Running ${which.name} again` : `Running ${step.title} for ${n(items.length)} items`);
    let result: void | AgentStepInspectorItem;
    try {
      const answer = Promise.resolve().then(() => onRerun?.(id, which?.id ?? null, note)); answer.catch(() => {});
      for (let i = 0; i < count && !quick; i++) { await pause(which ? REPLAY : 1400); if (turn.current !== me) return; setRun((r) => r && { ...r, at: i + 1 }); }
      result = await answer;
    } catch { if (turn.current === me) { setRun(null); setSaid(""); notify("The run did not finish. Try again"); } return; }
    if (turn.current !== me) return;
    if (result) put(id, [result]);
    else if (steps === SAMPLE) put(id, (which ? [which] : items).flatMap((x) => (x.fix && REPAIRED[x.id] ? [REPAIRED[x.id]] : [])));
    setRun(null); setRan(true); setLanded(which?.id ?? "all"); setSaid(which ? `${which.name} is done` : `${step.title} is done`);
  };
  const ask = async (q: string) => {
    if (!item || !step) return;
    const spot = key, at = answers[spot]?.length ?? 0, fix = item.fix;
    const set = (a: string) => setAnswers((all) => ({ ...all, [spot]: (all[spot] ?? []).map((x, i) => (i === at ? { ...x, a } : x)) }));
    setAnswers((all) => ({ ...all, [spot]: [...(all[spot] ?? []), { q, a: null }] }));
    let text: string;
    try { text = (await onAsk?.(step.id, item.id, q)) || (steps === SAMPLE ? (fix ? "The news search timed out after four seconds. I went on without it and filled the gap with a guess about an award. I should have left it out." : `I chose this because it was the most concrete thing on ${item.name}’s website.`) : "Sent to your agent."); }
    catch { text = "No answer came back. Ask again in a moment."; }
    if (turn.current < 0) return;
    const words = text.split(" ");
    if (!prefersReduced()) for (let i = 4; i < words.length; i += 4) { await pause(70); if (turn.current < 0) return; set(`${words.slice(0, i).join(" ")} `); }
    set(text); setSaid(text);
  };

  return (
    <AppShell active="Activity" nav={agentNav({ Inbox: 5 })} sideCards={false} defaultSidebarOpen={false} workspace={workspace} onNavigate={onNavigate} notify={notify} className={cx("ax-agent-step-inspector", className)}>
      <Styles id="agent-step-inspector" css={css} />
      <PageHeader title={title} actions={!none && !loading && <>
        <Button size="sm" variant="ghost" aria-pressed={compare && changed} disabled={!changed} icon={<Icon name="swap" size={14} />} aria-label="Compare" onClick={() => setCompare(!compare)}><span className="ax-agent-step-inspector-word">Compare</span></Button>
        <Button size="sm" variant="secondary" disabled={!!run || !items.length} icon={<Icon name="refresh" size={14} />} aria-label="Re-run step" onClick={() => rerun(null)}><span className="ax-agent-step-inspector-word">Re-run step</span></Button>
      </>} />
      <div ref={tabs} role="tablist" aria-label="Steps" className="ax-agent-step-inspector-steps" onKeyDown={rove}>
        {loading ? [90, 74, 96, 80].map((w, i) => <Skeleton key={i} width={w} height={14} />) : list.map((s, i) => {
          const bad = none ? 0 : s.items.filter((x) => x.fix).length, on = s === step;
          const go = () => { if (on) return; setStepId(s.id); setReading(false); };
          return <button key={s.id} type="button" role="tab" data-rove aria-selected={on} aria-label={`${i + 1}, ${s.title}${none ? "" : `, ${n(s.items.length)} items${bad ? `, ${bad} ${bad === 1 ? "needs" : "need"} a fix` : ""}`}`} onFocus={(e) => { go(); e.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" }); }} onClick={go}><i className="ax-num">{i + 1}</i>{s.title}{bad ? <Dot tone="amber" size={7} /> : !none && <span className="ax-num">{n(s.items.length)}</span>}</button>;
        })}
      </div>
      {loading ? <Loading label="Loading run" className="ax-agent-step-inspector-body"><div className="ax-agent-step-inspector-list" style={{ width }}><SkeletonRows count={7} text={false} /></div><div className="ax-agent-step-inspector-item"><div><SkeletonLines count={7} /></div></div></Loading>
        : none || !step ? <div className="ax-agent-step-inspector-none"><EmptyState bare icon={<Icon name="list" />} title="This run hasn’t happened yet" text={step?.text ? `${step.text}.` : "Its steps show up here."} action={step && <Button size="sm" loading={!!run} onClick={() => rerun(null)}>Run step</Button>} /></div>
        : !items.length ? <div className="ax-agent-step-inspector-none"><EmptyState bare icon={null} title="No items" text="Nothing reached this step." /></div>
        : <div className="ax-agent-step-inspector-body" role="tabpanel" aria-label={step.title} data-reading={reading || undefined}>
          <div className="ax-agent-step-inspector-list" style={{ width }}>
            <ItemList key={step.id} ref={rows} items={items} selected={item?.id} label={`${step.title}, items`} running={run?.step === step.id ? run.item ?? "all" : null} onPick={pick} />
            <ShellResizer value={width} min={220} max={400} initial={280} onChange={setWidth} label="Resize the list" />
          </div>
          {item && <section className="ax-agent-step-inspector-item" aria-label={item.name} key={key}>
            <div>
              <header><button ref={back} type="button" className="ax-shell-icon" aria-label="Back to the list" onClick={() => { setReading(false); requestAnimationFrame(() => rows.current?.focus()); }}><Icon name="left" /></button><h2 dir="auto">{item.name}</h2><Button size="sm" variant="ghost" disabled={!!run} icon={<Icon name="refresh" size={14} />} onClick={() => rerun(item)}>Re-run</Button></header>
              <h3>What went in</h3>
              <Fields fields={item.input} />
              <h3>What the agent did</h3>
              <Actions actions={item.actions ?? []} at={busy ? (run!.item === null ? 0 : run!.at) : null} />
              <h3>What came out</h3>
              {busy ? <div className="ax-agent-step-inspector-wait" aria-hidden="true"><SkeletonLines count={3} /></div> : <div className="ax-agent-step-inspector-out" data-landed={(landed === item.id || landed === "all") || undefined}><Fields fields={item.output} compare={compare && changed} /></div>}
              {item.fix && !busy && <div className="ax-agent-step-inspector-fix"><Icon name="alert" size={15} /><p><b>Needs a fix.</b> {item.fix}</p></div>}
              <Ask answers={answers[key] ?? []} fix={!!item.fix} busy={!!run} onAsk={ask} onRerun={(note) => rerun(item, note)} />
            </div>
          </section>}
        </div>}
      <Live>{said}</Live>
    </AppShell>
  );
}

/** One Tab stop that names its active row; over 80 rows only those in view exist */
function ItemList({ ref, items, selected, label, running, onPick }: { ref: React.RefObject<HTMLDivElement | null>; items: AgentStepInspectorItem[]; selected?: string; label: string; running: string | null; onPick: (id: string, read?: boolean) => void }) {
  const [view, setView] = useState({ top: 0, height: 560 });
  const base = useId();
  const long = items.length > 80, at = Math.max(0, items.findIndex((i) => i.id === selected));
  const from = long ? Math.max(0, Math.floor(view.top / ROW) - 6) : 0, to = long ? Math.min(items.length, Math.ceil((view.top + view.height) / ROW) + 6) : items.length;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const size = () => { if (el.clientHeight) setView((v) => (v.height === el.clientHeight ? v : { ...v, height: el.clientHeight })); };
    size();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(size); watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  // The picked row stays in view, however it was picked
  useLayoutEffect(() => { const el = ref.current; if (!el || !el.clientHeight) return; const top = at * ROW + 6; if (top < el.scrollTop) el.scrollTop = top - 6; else if (top + ROW > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW + 6 - el.clientHeight; }, [at, ref]);
  const keys = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); return onPick(items[at].id, true); }
    const page = Math.max(1, Math.floor(view.height / ROW) - 1), to = { ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + page, PageUp: at - page, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); onPick(items[clamp(to, 0, items.length - 1)].id);
  };
  const shown = useMemo(() => items.slice(from, to), [items, from, to]), digits = `${items.length}`.length;
  return (
    <div ref={ref} role="listbox" tabIndex={0} aria-label={label} aria-activedescendant={at >= from && at < to ? `${base}${at}` : undefined} className="ax-agent-step-inspector-rows" onKeyDown={keys} onScroll={(e) => { const top = e.currentTarget.scrollTop; if (long) setView((v) => ({ ...v, top })); }}>
      <div role="presentation" style={{ height: items.length * ROW, paddingTop: from * ROW }}>{shown.map((x, k) => { const i = from + k, on = i === at; return (
        <div key={`${i}`} id={`${base}${i}`} role="option" aria-selected={on} aria-posinset={i + 1} aria-setsize={items.length} aria-label={`${x.name}${x.fix ? ", needs a fix" : ""}${long ? `, ${n(i + 1)} of ${n(items.length)}` : ""}`} onClick={() => onPick(x.id, true)}><span className="ax-num" style={{ width: `${Math.max(2, digits) + (items.length > 999 ? 0.6 : 0)}ch` }}>{n(i + 1)}</span><span className="ax-cut" dir="auto" title={x.name}>{x.name}</span>{running === "all" || running === x.id ? <PixelMark id="writer" active size={13} /> : x.fix ? <Icon name="alert" size={14} /> : null}</div>
      ); })}</div>
    </div>
  );
}

function Fields({ fields = [], compare }: { fields?: AgentStepInspectorField[]; compare?: boolean }) {
  if (!fields.length) return <p className="ax-muted">Nothing</p>;
  return <dl className="ax-agent-step-inspector-fields">{fields.map((f, i) => { const diff = compare && f.before !== undefined && f.before !== f.value; return <div key={i} data-diff={diff || undefined}><dt>{f.label}</dt>{diff && <dd data-before><small>Before</small><span dir="auto">{f.before || <em>Empty</em>}</span></dd>}<dd>{diff && <small>Now</small>}<span dir="auto">{f.value || <em>Empty</em>}</span></dd></div>; })}</dl>;
}

/** Every action as a bar on one axis. `at` is how many are done while the item runs again, null when it stands */
function Actions({ actions, at }: { actions: AgentStepInspectorAction[]; at: number | null }) {
  let clock = 0;
  const bars = actions.map((a) => { const ms = Number.isFinite(a.ms) ? Math.max(0, a.ms) : 0, start = a.at ?? clock; clock = start + ms; return { ...a, ms, start }; });
  const total = Math.max(1, ...bars.map((b) => b.start + b.ms));
  if (!bars.length) return <p className="ax-muted">Nothing recorded</p>;
  return <ol className="ax-agent-step-inspector-did">{bars.map((b, i) => {
    const state = at === null || i < at ? "done" : i === at ? "live" : "next", kind = KIND[b.kind] ?? KIND.tool;
    return <li key={i} data-state={state} data-kind={b.fix && at === null ? "fix" : b.kind}><span className="ax-agent-step-inspector-name"><b className="ax-cut" title={b.label}>{b.label}</b>{b.detail && at === null && <small className="ax-cut" title={b.detail}>{b.detail}</small>}<span className="ax-sr">, {kind.label}{b.fix ? ", needs a fix" : ""}</span></span><span className="ax-agent-step-inspector-axis" aria-hidden="true">{state !== "next" && <i style={{ left: `${(b.start / total) * 100}%`, width: `max(4px, ${(b.ms / total) * 100}%)` }} />}</span><span className="ax-num">{state === "done" ? formatDuration(b.ms) : ""}</span></li>;
  })}</ol>;
}

function Ask({ answers, fix, busy, onAsk, onRerun }: { answers: { q: string; a: string | null }[]; fix: boolean; busy: boolean; onAsk: (q: string) => void; onRerun: (note: string) => void }) {
  const [text, setText] = useState("");
  const waiting = answers.some((a) => a.a === null), words = text.trim();
  return (
    <div className="ax-agent-step-inspector-ask">
      {answers.map((x, i) => <div key={i} className="ax-agent-step-inspector-answer"><p dir="auto"><b>{x.q}</b></p><div><PixelMark id="writer" active={x.a === null || x.a.endsWith(" ")} size={18} /><p dir="auto">{x.a ?? <span className="ax-muted">Looking at what it did</span>}</p></div></div>)}
      <form onSubmit={(e) => { e.preventDefault(); if (words && !waiting) { onAsk(words); setText(""); } }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask why, or say what to change" aria-label="Ask about this item" dir="auto" />
        {words ? <><Button size="sm" variant="ghost" type="button" disabled={busy} onClick={() => { onRerun(words); setText(""); }}>Re-run with this</Button><Button size="sm" type="submit" disabled={waiting}>Ask</Button></> : <Button size="sm" variant="ghost" type="button" disabled={waiting} onClick={() => onAsk(fix ? "Why did this go wrong?" : "Why did you do it this way?")}>Ask why</Button>}
      </form>
    </div>
  );
}

const css = /* css */ `
.ax-agent-step-inspector-steps { display: flex; align-items: center; flex: none; gap: 2px; height: 44px; padding: 0 12px; overflow-x: auto; scrollbar-width: none; border-bottom: .5px solid var(--x-border); } .ax-agent-step-inspector-steps > .ax-skel { margin: 0 10px; }
.ax-agent-step-inspector-steps button { display: flex; align-items: center; gap: 7px; flex: none; height: 30px; padding: 0 10px 0 7px; border-radius: var(--x-r); color: var(--x-muted); white-space: nowrap; } .ax-agent-step-inspector-steps button:hover { color: var(--x-ink); } .ax-agent-step-inspector-steps button[aria-selected="true"] { color: var(--x-ink); font-weight: 500; background: color-mix(in srgb, var(--x-ink) 6%, transparent); } .ax-agent-step-inspector-steps button:focus-visible { outline-offset: -2px; } .ax-agent-step-inspector-steps button > span { font-weight: 400; font-size: 12px; color: var(--x-faint); }
.ax-agent-step-inspector-steps i { display: grid; place-items: center; min-width: 18px; height: 18px; border-radius: 50%; font-size: 11px; font-style: normal; font-weight: 500; background: color-mix(in srgb, var(--x-ink) 7%, transparent); }
.ax-agent-step-inspector-body { display: flex; flex: 1; min-height: 0; } .ax-agent-step-inspector-none { display: grid; place-items: center; flex: 1; min-height: 0; padding: 20px; }
.ax-agent-step-inspector-list { position: relative; flex: none; max-width: calc(100% - 380px); border-right: .5px solid var(--x-border); }
.ax-agent-step-inspector-rows { height: 100%; overflow-y: auto; padding: 6px; outline: none; } .ax-agent-step-inspector-rows > div { box-sizing: border-box; } .ax-agent-step-inspector-rows [role="option"] { display: flex; align-items: center; gap: 9px; height: ${ROW}px; padding: 0 10px; border-radius: var(--x-r); cursor: pointer; } .ax-agent-step-inspector-rows [role="option"]:hover { background: color-mix(in srgb, var(--x-ink) 3.5%, transparent); } .ax-agent-step-inspector-rows [role="option"][aria-selected="true"] { background: color-mix(in srgb, var(--x-ink) 7%, transparent); } .ax-agent-step-inspector-rows:focus-visible [aria-selected="true"] { outline: 2px solid var(--x-focus); outline-offset: -2px; } .ax-agent-step-inspector-rows .ax-num { flex: none; text-align: right; font-size: 12px; color: var(--x-faint); } .ax-agent-step-inspector-rows .ax-cut { flex: 1; } .ax-agent-step-inspector-rows svg { flex: none; } .ax-agent-step-inspector-rows .ax-num ~ svg:not(.ax-pix) { color: var(--x-amber); }
.ax-agent-step-inspector-item { flex: 1; min-width: 0; overflow-y: auto; } .ax-agent-step-inspector-item > div { max-width: 680px; margin: 0 auto; padding: 18px 24px 28px; }
.ax-agent-step-inspector-item header { display: flex; align-items: flex-start; gap: 8px; } .ax-agent-step-inspector-item header > .ax-shell-icon { display: none; } .ax-agent-step-inspector-item h2 { flex: 1; min-width: 0; padding-top: 3px; font-size: 16px; line-height: 22px; font-weight: 500; overflow-wrap: anywhere; } .ax-agent-step-inspector-item h3 { margin: 22px 0 8px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-agent-step-inspector-fields > div { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 2px 14px; padding: 5px 0; } .ax-agent-step-inspector-fields dt { color: var(--x-muted); } .ax-agent-step-inspector-fields dd { grid-column: 2; min-width: 0; margin: 0; overflow-wrap: anywhere; white-space: pre-line; } .ax-agent-step-inspector-fields em { color: var(--x-faint); font-style: normal; }
.ax-agent-step-inspector-fields [data-diff] dd { padding: 6px 10px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-green) 11%, transparent); } .ax-agent-step-inspector-fields [data-diff] dd[data-before] { background: color-mix(in srgb, var(--x-red) 9%, transparent); } .ax-agent-step-inspector-fields dd small { display: block; font-size: 12px; color: var(--x-muted); }
.ax-agent-step-inspector-out[data-landed] { border-radius: var(--x-r); animation: ax-agent-step-inspector-lit 1.4s ease-out; } .ax-agent-step-inspector-wait { padding: 6px 0; }
.ax-agent-step-inspector-did li { display: grid; grid-template-columns: minmax(0, 200px) minmax(60px, 1fr) 46px; align-items: center; gap: 12px; min-height: 32px; } .ax-agent-step-inspector-name { display: flex; align-items: baseline; gap: 8px; min-width: 0; } .ax-agent-step-inspector-name b { flex: 0 0 auto; max-width: 100%; font-weight: 400; } .ax-agent-step-inspector-name small { flex: 1; font-size: 12px; color: var(--x-faint); } .ax-agent-step-inspector-did .ax-num { text-align: right; font-size: 12px; color: var(--x-muted); } .ax-agent-step-inspector-did li[data-state="next"] { opacity: .45; }
.ax-agent-step-inspector-axis { position: relative; height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--x-ink) 4%, transparent); } .ax-agent-step-inspector-axis i { --c: var(--x-purple); position: absolute; inset-block: 0; border-radius: 4px; background: var(--c); transform-origin: left; } [data-kind="tool"] > .ax-agent-step-inspector-axis i { --c: var(--aui-cyan, #1aa7c4); } [data-kind="fix"] > .ax-agent-step-inspector-axis i { --c: var(--x-amber); }
.ax-agent-step-inspector-did li[data-state="live"] i { animation: ax-agent-step-inspector-grow ${REPLAY}ms linear both; box-shadow: 0 0 10px color-mix(in srgb, var(--c) 60%, transparent); }
.ax-agent-step-inspector-fix { display: flex; gap: 10px; margin-top: 12px; padding: 10px 12px; border-radius: var(--x-r); background: color-mix(in srgb, var(--x-amber) 12%, transparent); } .ax-agent-step-inspector-fix svg { flex: none; margin-top: 2px; color: var(--x-amber); } .ax-agent-step-inspector-fix b { font-weight: 500; }
.ax-agent-step-inspector-ask { margin-top: 22px; } .ax-agent-step-inspector-ask form { display: flex; align-items: center; gap: 4px; min-height: 40px; padding: 5px 5px 5px 14px; border-radius: var(--x-rl); box-shadow: 0 0 0 .5px var(--x-border2); } .ax-agent-step-inspector-ask form:focus-within { box-shadow: 0 0 0 1px var(--x-border2), 0 2px 8px rgba(0,0,0,.05); } .ax-agent-step-inspector-ask input { flex: 1; min-width: 0; } .ax-agent-step-inspector-ask form button { flex: none; }
.ax-agent-step-inspector-answer { margin-bottom: 14px; } .ax-agent-step-inspector-answer b { font-weight: 500; } .ax-agent-step-inspector-answer > div { display: flex; gap: 10px; margin-top: 6px; } .ax-agent-step-inspector-answer svg { margin-top: 1px; }
@keyframes ax-agent-step-inspector-grow { from { transform: scaleX(0); } }
@keyframes ax-agent-step-inspector-lit { 0%, 30% { background: color-mix(in srgb, var(--x-blue) 12%, transparent); box-shadow: 0 0 0 6px color-mix(in srgb, var(--x-blue) 12%, transparent); } }
@container ax-shell-main (max-width: 760px) { .ax-agent-step-inspector-list { width: 100% !important; max-width: none; border: 0; } .ax-agent-step-inspector-list > :not(.ax-agent-step-inspector-rows) { display: none; } .ax-agent-step-inspector-item, .ax-agent-step-inspector-body[data-reading] > .ax-agent-step-inspector-list { display: none; } .ax-agent-step-inspector-body[data-reading] > .ax-agent-step-inspector-item { display: block; } .ax-agent-step-inspector-item header > .ax-shell-icon { display: grid; margin-left: -6px; } }
@container ax-shell-main (max-width: 560px) { .ax-agent-step-inspector-word { display: none; } .ax-agent-step-inspector-item > div { padding: 14px 16px 24px; } .ax-agent-step-inspector-fields > div { display: block; } .ax-agent-step-inspector-did li { grid-template-columns: minmax(0, 1fr) 80px 40px; } .ax-agent-step-inspector-name { display: block; line-height: 17px; padding: 4px 0; } .ax-agent-step-inspector-name > * { display: block; } }
`;
