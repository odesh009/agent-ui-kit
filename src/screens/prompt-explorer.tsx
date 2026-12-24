"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../components/button";
import { SegmentedControl } from "../components/segmented-control";
import { Switch } from "../components/switch";
import { hash } from "../lib/agent";
import { cx, Icon, Live, Styles, useLatest, useOutside } from "../lib/core";
import { AppShell, EmptyState, SkeletonRows, Loading, useRove, type ShellNavItem, type ShellUser } from "../lib/shell";

/*
 * AI Search / Prompt Explorer – what people ask AI assistants. One field on a soft gradient, completed with real searches
 * and their volume; results rise in above the popular and the trending keywords.
 */

export type PromptExplorerKeyword = {
  id: string;
  text: string;
  /** Times a month */
  volume: number;
  /** In percent since last month */
  change: number;
  /** Twelve months, oldest first */
  trend?: number[];
};
export type PromptExplorerResult = {
  text: string;
  volume: number;
  /** In percent since last month */
  change: number;
  trend?: number[];
  /** How often answers mention you, 0–1 */
  share?: number;
};
export type PromptExplorerMode = "keyword" | "url";
export type PromptExplorerScreenProps = {
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** The workspace in the sidebar – and the brand the analysis counts mentions of */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** The heading over the field */
  title?: ReactNode;
  /** What the field completes from */
  prompts?: PromptExplorerKeyword[];
  /** Popular keywords, on the left */
  popular?: PromptExplorerKeyword[];
  /** Trending keywords on the way up */
  rising?: PromptExplorerKeyword[];
  /** Trending keywords on the way down */
  falling?: PromptExplorerKeyword[];
  /** How Analyse answers: one prompt, or one per line with Bulk analysis. Left out, the screen makes up steady numbers */
  onAnalyse?: (prompts: string[], mode: PromptExplorerMode) => PromptExplorerResult[] | Promise<PromptExplorerResult[]>;
  /** Gray rows in place of the keywords; the field still works */
  loading?: boolean;
  /** No keyword data yet */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const months = (seed: string, change: number) => Array.from({ length: 12 }, (_, i) => 50 + (change > 0 ? 1 : -1) * Math.min(40, Math.abs(change)) * (i / 11) + (hash(`${seed}${i}`) % 14));
const make = (rows: [string, number, number][]): PromptExplorerKeyword[] => rows.map(([text, volume, change]) => ({ id: text, text, volume, change, trend: months(text, change) }));
const POPULAR = make([["how to write a cover letter", 1_240_000, 4.2], ["best laptop for students", 984_000, 12.6], ["plan a week of dinners", 812_500, 8.1], ["explain this contract clause", 549_400, 21.3], ["what to do in lisbon in three days", 431_200, -3.4], ["compare project management tools", 388_000, 6.7], ["fix my resume", 352_100, -1.2], ["beginner running plan", 297_600, 9.8]]);
const RISING = make([["which ai agent can book travel", 118_300, 214], ["summarize a meeting recording", 246_000, 96.4], ["ai tools for small shops", 87_900, 81.2], ["turn a sketch into a website", 64_200, 73.5], ["best running shoes for flat feet", 171_000, 44.9], ["explain my electricity bill", 92_400, 38.1]]);
const FALLING = make([["write a holiday card", 73_100, -62.8], ["gift ideas for dad", 204_000, -48.3], ["black friday laptop deals", 156_700, -44], ["new year resolution ideas", 38_500, -31.7], ["halloween costume from old clothes", 12_900, -27.6]]);
const PROMPTS = [...POPULAR, ...RISING, ...FALLING, ...make([["best laptop for video editing", 233_000, 5.1], ["best laptop under 800 dollars", 198_400, 7.7], ["best project management tool for small teams", 74_600, 18.9], ["how to write a job description", 167_200, 2.2], ["how to write a business plan", 312_000, 3.6], ["running shoes or trail shoes", 41_800, 11.4], ["plan a birthday party", 129_000, -2.9], ["compare electric cars", 143_500, 15.8]])];
const NAV: ShellNavItem[] = [{ label: "Home", icon: "home" }, { label: "Prompt Explorer", icon: "search" }, { label: "Brand", icon: "target" }, { label: "Competitors", icon: "users" }, { label: "Citations", icon: "link" }, { label: "Reports", icon: "chart" }, { label: "Integrations", icon: "plug" }];

const short = (n: number) => { if (!Number.isFinite(n)) return "–"; for (const [size, unit] of [[1e9, "B"], [1e6, "M"], [1e3, "k"]] as const) if (Math.abs(n) >= size) return `${+(n / size).toFixed(1)}${unit}`; return String(Math.round(n)); };
const moved = (n: number) => (Number.isFinite(n) ? `${n > 0 ? "+" : n < 0 ? "−" : ""}${+Math.abs(n).toFixed(1)}%` : "–");
/** Made-up but steady: the same words always give the same numbers */
const guess = (text: string): PromptExplorerResult => { const known = PROMPTS.find((p) => p.text === text.toLowerCase()), h = hash(text.toLowerCase()); const change = known?.change ?? ((h % 900) - 300) / 10; return { text, volume: known?.volume ?? 900 + (h % 90_000), change, trend: known?.trend ?? months(text, change), share: ((h >>> 5) % 62) / 100 }; };

export function PromptExplorerScreen({ onNavigate, workspace = "affectui", user = { name: "Alex Morgan" }, title = "Explore what people are prompting ChatGPT", prompts = PROMPTS, popular = POPULAR, rising = RISING, falling = FALLING, onAnalyse, loading, empty, className }: PromptExplorerScreenProps) {
  const uid = useId();
  const [mode, setMode] = useState<PromptExplorerMode>("keyword");
  const [bulk, setBulk] = useState(false);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<PromptExplorerResult[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [way, setWay] = useState<"rising" | "falling">("rising");
  const card = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement & HTMLInputElement>(null), run = useRef(0), out = useRef<HTMLElement>(null);
  const analyse = useLatest(onAnalyse);
  useOutside(open, card, () => setOpen(false));
  useEffect(() => () => { run.current = -1; }, []);

  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = mode === "keyword" && !bulk && words.length ? prompts.filter((p) => words.every((w) => p.text.toLowerCase().includes(w))).sort((a, b) => b.volume - a.volume).slice(0, 6) : [];
  const shown = open && hits.length > 0;
  const go = async (raw: string) => {
    const lines = [...new Set((bulk ? raw.split("\n") : [raw]).map((l) => l.trim()).filter(Boolean))].slice(0, 100);
    if (!lines.length) return field.current?.focus();
    const mine = ++run.current;
    setOpen(false); setAt(-1); setBusy(true); setFailed(false);
    try {
      const found = await (analyse.current ? analyse.current(lines, mode) : new Promise<PromptExplorerResult[]>((done) => setTimeout(() => done(lines.map(guess)), 600)));
      if (run.current !== mine) return;
      setResults(Array.isArray(found) ? found : []);
    } catch { if (run.current === mine) { setFailed(true); setResults(null); } }
    if (run.current === mine) { setBusy(false); requestAnimationFrame(() => out.current?.scrollIntoView?.({ block: "nearest" })); }
  };
  const take = (words: string) => { setBulk(false); setMode("keyword"); setText(words); void go(words); };
  const keys = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && hits.length && !bulk) { e.preventDefault(); if (!shown) { setOpen(true); setAt(e.key === "ArrowDown" ? 0 : hits.length - 1); } else setAt((n) => { const next = n + (e.key === "ArrowDown" ? 1 : -1); return next >= hits.length ? -1 : next < -1 ? hits.length - 1 : next; }); }
    else if (e.key === "Escape" && shown) { e.preventDefault(); e.stopPropagation(); setOpen(false); setAt(-1); }
    else if (e.key === "Enter" && (!bulk || e.metaKey || e.ctrlKey)) { e.preventDefault(); const pick = shown ? hits[at] : undefined; if (pick) take(pick.text); else void go(text); }
  };
  const shared = { ref: field, value: text, onKeyDown: keys, className: "ax-prompt-explorer-input", autoComplete: "off", spellCheck: false, onChange: (e: { currentTarget: { value: string } }) => { setText(e.currentTarget.value); setOpen(true); setAt(-1); } };
  const count = bulk ? text.split("\n").filter((l) => l.trim()).length : 0;

  return (
    <AppShell active="Prompt Explorer" nav={NAV} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} className={cx("ax-prompt-explorer", className)}>
      <Styles id="prompt-explorer" css={css} />
      <div className="ax-prompt-explorer-scroll">
        <div className="ax-prompt-explorer-sky" aria-hidden="true"><i /><i /><i /></div>
        <div className="ax-prompt-explorer-hero">
          <h1>{title}</h1>
          <div ref={card} className="ax-prompt-explorer-card" data-open={shown || undefined}>
            <div className="ax-prompt-explorer-field">
              <Icon name={mode === "url" ? "link" : "search"} size={16} />
              {bulk ? <textarea {...shared} rows={5} aria-label={mode === "url" ? "Pages, one per line" : "Prompts, one per line"} placeholder={mode === "url" ? "One address per line" : "One prompt per line"} />
                : <input {...shared} type={mode === "url" ? "url" : "text"} aria-label={mode === "url" ? "Address of a page" : "Prompt"} placeholder={mode === "url" ? "https://example.com/page" : "Type a prompt or a keyword"} {...(mode === "keyword" ? { role: "combobox", "aria-expanded": shown, "aria-controls": `${uid}-list`, "aria-autocomplete": "list" as const, "aria-activedescendant": shown && at >= 0 ? `${uid}-${at}` : undefined } : {})} onFocus={() => setOpen(true)} />}
              {text && <button type="button" className="ax-prompt-explorer-clear" aria-label="Clear" onClick={() => { setText(""); field.current?.focus(); }}><Icon name="close" size={13} /></button>}
            </div>
            <div className="ax-prompt-explorer-tools">
              <SegmentedControl size="sm" variant="tray" aria-label="Look up" value={mode} onChange={(next) => { setMode(next); setOpen(false); }} options={[{ value: "keyword", label: "Prompts" }, { value: "url", label: "Page" }]} />
              <Switch size="sm" label="Bulk analysis" checked={bulk} onChange={(e) => { setBulk(e.currentTarget.checked); setOpen(false); if (!e.currentTarget.checked) setText((t) => t.split("\n")[0]); }} />
              <span />{count > 1 && <span className="ax-num ax-muted">{count} lines</span>}
              <Button size="sm" variant="primary" loading={busy} disabled={!text.trim()} onClick={() => void go(text)}>Analyse</Button>
            </div>
            {shown && <div className="ax-prompt-explorer-drop"><p id={`${uid}-label`}>Relevant searches</p><ul id={`${uid}-list`} role="listbox" aria-labelledby={`${uid}-label`}>
              {hits.map((p, i) => <li key={p.id} id={`${uid}-${i}`} role="option" aria-selected={i === at} onPointerMove={() => i !== at && setAt(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => take(p.text)}><Icon name="search" size={13} /><span className="ax-cut">{p.text}</span><Numbers volume={p.volume} change={p.change} /></li>)}
            </ul></div>}
          </div>
        </div>
        <div className="ax-prompt-explorer-body">
          {(results || failed) && <section ref={out} className="ax-card ax-prompt-explorer-results" aria-labelledby={`${uid}-r`} data-busy={busy || undefined}>
            <header><h2 id={`${uid}-r`}>{failed ? "The analysis didn't work" : results?.length === 1 ? "Result" : `${results?.length ?? 0} results`}</h2><button type="button" className="ax-prompt-explorer-clear" aria-label="Close results" onClick={() => { setResults(null); setFailed(false); }}><Icon name="close" size={13} /></button></header>
            {failed ? <p className="ax-prompt-explorer-note">Nothing was lost. <button type="button" onClick={() => void go(text)}>Try again</button></p> : !results?.length ? <p className="ax-prompt-explorer-note">Nobody asked this often enough to count.</p> : (
              <div className="ax-prompt-explorer-table"><table><thead><tr><th scope="col">{mode === "url" ? "Page" : "Prompt"}</th><th scope="col">A month</th><th scope="col">Change</th><th scope="col" data-wide>Past year</th><th scope="col" data-wide>Mentions {workspace}</th></tr></thead><tbody>
                {results.map((r, i) => <tr key={i}><th scope="row"><span className="ax-cut" title={r.text}>{r.text}</span></th><td className="ax-num" title={Number.isFinite(r.volume) ? r.volume.toLocaleString("en-US") : undefined}>{short(r.volume)}</td><td className="ax-num" data-way={Math.sign(r.change) || undefined}>{moved(r.change)}</td><td data-wide><Spark values={r.trend} way={r.change} /></td><td data-wide><span className="ax-prompt-explorer-share"><i><i style={{ width: `${Math.min(1, Math.max(0, r.share ?? 0)) * 100}%` }} /></i><span className="ax-num">{r.share === undefined ? "–" : `${Math.round(r.share * 100)}%`}</span></span></td></tr>)}
              </tbody></table></div>
            )}
          </section>}
          <div className="ax-prompt-explorer-lists">
            <Keywords title="Popular" rows={empty ? [] : popular} loading={loading} onPick={take} />
            <Keywords title="Trending" rows={empty ? [] : way === "rising" ? rising : falling} loading={loading} onPick={take} end={<SegmentedControl size="sm" variant="tray" aria-label="Trend" value={way} onChange={setWay} options={[{ value: "rising", label: "Rising" }, { value: "falling", label: "Falling" }]} />} />
          </div>
        </div>
      </div>
      <Live>{busy ? "Analysing" : failed ? "The analysis didn't work" : shown ? `${hits.length} relevant searches` : results ? `${results.length} ${results.length === 1 ? "result" : "results"}` : ""}</Live>
    </AppShell>
  );
}

const Numbers = ({ volume, change }: { volume: number; change: number }) => <><span className="ax-num ax-prompt-explorer-volume">{short(volume)}</span><span className="ax-num ax-prompt-explorer-change" data-way={Math.sign(change) || undefined}>{moved(change)}</span></>;

function Spark({ values = [], way }: { values?: number[]; way: number }) {
  const v = values.filter(Number.isFinite), low = Math.min(...v), range = Math.max(...v) - low || 1;
  if (v.length < 2) return <span />;
  return <svg className="ax-prompt-explorer-spark" data-way={Math.sign(way) || undefined} viewBox="0 0 64 20" width="64" height="20" aria-hidden="true"><polyline points={v.map((y, i) => `${(1 + (i / (v.length - 1)) * 62).toFixed(1)},${(18 - ((y - low) / range) * 16).toFixed(1)}`).join(" ")} /></svg>;
}

function Keywords({ title, rows, loading, end, onPick }: { title: string; rows: PromptExplorerKeyword[]; loading?: boolean; end?: ReactNode; onPick: (text: string) => void }) {
  const list = useRef<HTMLUListElement>(null), id = useId();
  const rove = useRove(list, "y");
  return (
    <section className="ax-card ax-prompt-explorer-keywords" aria-labelledby={id}>
      <header><h2 id={id}>{title}</h2>{end}</header>
      {loading ? <Loading label={`Loading ${title.toLowerCase()} keywords`}><SkeletonRows count={6} /></Loading> : !rows.length ? <EmptyState bare icon={null} title="No keywords yet" text="They show up once there is a month of data." /> : (
        <ul ref={list} aria-labelledby={id} onKeyDown={rove}>{rows.map((r, i) => <li key={r.id}><button type="button" data-rove tabIndex={i ? -1 : 0} aria-label={`${r.text}, ${short(r.volume)} a month, ${r.change < 0 ? "down" : "up"} ${Math.abs(r.change)}%`} onClick={() => onPick(r.text)}><span className="ax-cut" title={r.text}>{r.text}</span><Spark values={r.trend} way={r.change} /><Numbers volume={r.volume} change={r.change} /></button></li>)}</ul>
      )}
    </section>
  );
}

const css = /* css */ `
.ax-prompt-explorer-scroll { position: relative; flex: 1; min-height: 0; overflow-y: auto; isolation: isolate; }
.ax-prompt-explorer-sky { position: absolute; inset: 0 0 auto; z-index: -1; height: 400px; overflow: hidden; mask-image: linear-gradient(#000 35%, transparent 96%); -webkit-mask-image: linear-gradient(#000 35%, transparent 96%); }
.ax-prompt-explorer-sky i { position: absolute; width: 75%; height: 130%; border-radius: 50%; filter: blur(50px); opacity: .5; } .ax-prompt-explorer-sky i:nth-child(1) { left: -14%; top: -60%; background: color-mix(in srgb, var(--x-blue) 62%, transparent); animation: ax-prompt-explorer-a 19s ease-in-out infinite alternate; } .ax-prompt-explorer-sky i:nth-child(2) { right: -12%; top: -70%; background: color-mix(in srgb, #35c8e6 60%, transparent); animation: ax-prompt-explorer-b 24s ease-in-out infinite alternate; } .ax-prompt-explorer-sky i:nth-child(3) { left: 24%; top: -34%; background: color-mix(in srgb, #b6a2f8 62%, transparent); animation: ax-prompt-explorer-c 29s ease-in-out infinite alternate; }
.ax[data-theme="dark"] .ax-prompt-explorer-sky i, .dark .ax-prompt-explorer-sky i, [data-theme="dark"] .ax-prompt-explorer-sky i { opacity: .27; }
@keyframes ax-prompt-explorer-a { to { transform: translate(22%, 14%) scale(1.15); } } @keyframes ax-prompt-explorer-b { to { transform: translate(-24%, 18%) scale(.9); } } @keyframes ax-prompt-explorer-c { to { transform: translate(18%, -16%) scale(1.2); } }
.ax-prompt-explorer-hero { position: relative; z-index: 3; max-width: 680px; margin: 0 auto; padding: 72px 20px 44px; } .ax-prompt-explorer-hero h1 { margin: 0 0 24px; font-size: 26px; line-height: 34px; font-weight: 600; letter-spacing: -.022em; text-align: center; text-wrap: balance; }
.ax-prompt-explorer-card { position: relative; border-radius: var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-shadow), 0 8px 28px -12px color-mix(in srgb, var(--x-blue) 26%, transparent); transition: box-shadow .2s; } .ax-prompt-explorer-card:focus-within { box-shadow: 0 0 0 1px var(--x-border2), 0 10px 32px -12px color-mix(in srgb, var(--x-blue) 34%, transparent); }
.ax-prompt-explorer-field { display: flex; align-items: flex-start; gap: 10px; padding: 14px 14px 6px 16px; } .ax-prompt-explorer-field > svg { flex: none; margin-top: 4px; color: var(--x-muted); } .ax-prompt-explorer .ax-prompt-explorer-input { flex: 1; min-width: 0; min-height: 24px; padding: 0; border: 0; outline: 0; box-shadow: none; background: none; color: inherit; font: inherit; font-size: 15px; line-height: 24px; resize: none; } .ax-prompt-explorer-input::placeholder { color: var(--x-muted); }
.ax-prompt-explorer-clear { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: var(--x-rs); color: var(--x-muted); } .ax-prompt-explorer-clear:hover { background: var(--x-subtle); color: var(--x-ink); }
.ax-prompt-explorer-tools { display: flex; align-items: center; gap: 12px; padding: 8px 10px 10px 12px; font-size: 12px; } .ax-prompt-explorer-tools > span:not([class]) { flex: 1; }
.ax-prompt-explorer-drop { position: absolute; inset: calc(100% - 2px) 0 auto; padding: 8px 6px 6px; border-top: .5px solid var(--x-border); border-radius: 0 0 var(--x-rl) var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-pop); clip-path: inset(0 -40px -60px); animation: ax-prompt-explorer-drop .22s var(--x-ease); } .ax-prompt-explorer-drop p { padding: 2px 10px 6px; font-size: 12px; color: var(--x-muted); }
.ax-prompt-explorer-drop li { display: flex; align-items: center; gap: 10px; height: 34px; padding: 0 10px; border-radius: var(--x-r); cursor: pointer; } .ax-prompt-explorer-drop li > svg { flex: none; color: var(--x-muted); } .ax-prompt-explorer-drop li[aria-selected="true"] { background: var(--x-subtle); } .ax-prompt-explorer-drop .ax-cut { flex: 1; }
.ax-prompt-explorer-volume { flex: none; width: 54px; text-align: right; } .ax-prompt-explorer-change { flex: none; width: 58px; text-align: right; } .ax-prompt-explorer [data-way="1"] { color: var(--x-green); } .ax-prompt-explorer [data-way="-1"] { color: var(--x-red); }
.ax-prompt-explorer-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; max-width: 1040px; margin: 0 auto; padding: 0 20px 28px; } .ax-prompt-explorer-lists { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
.ax-prompt-explorer-body header { display: flex; align-items: center; justify-content: space-between; min-height: 28px; padding: 0 10px; } .ax-prompt-explorer-body h2 { font-size: 13px; font-weight: 600; } .ax-prompt-explorer-keywords { padding: 10px 6px 6px; background: var(--x-surface); } .ax-prompt-explorer-keywords header { margin-bottom: 4px; }
.ax-prompt-explorer-keywords li button { display: flex; align-items: center; gap: 10px; width: 100%; height: 38px; padding: 0 10px; border-radius: var(--x-r); } .ax-prompt-explorer-keywords li button:hover { background: var(--x-subtle); } .ax-prompt-explorer-keywords li .ax-cut { flex: 1; }
.ax-prompt-explorer-spark { flex: none; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.ax-prompt-explorer-results { padding: 10px 6px 8px; background: var(--x-surface); animation: ax-prompt-explorer-rise .35s var(--x-ease); transition: opacity .2s; } .ax-prompt-explorer-results[data-busy] { opacity: .5; } .ax-prompt-explorer-note { padding: 6px 10px 8px; color: var(--x-muted); } .ax-prompt-explorer-note button { color: var(--x-ink); text-decoration: underline; text-underline-offset: 3px; }
.ax-prompt-explorer-table { max-height: 380px; overflow: auto; } .ax-prompt-explorer-table table { width: 100%; border-collapse: collapse; table-layout: fixed; } .ax-prompt-explorer-table :is(th, td) { height: 38px; padding: 0 10px; text-align: right; font-weight: 400; } .ax-prompt-explorer-table :is(th, td):nth-child(2) { width: 84px; } .ax-prompt-explorer-table :is(th, td):nth-child(3) { width: 82px; } .ax-prompt-explorer-table :is(th, td):nth-child(4) { width: 100px; } .ax-prompt-explorer-table :is(th, td):nth-child(5) { width: 176px; } .ax-prompt-explorer-table th:first-child { text-align: left; } .ax-prompt-explorer-table thead th { height: 30px; font-size: 12px; color: var(--x-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ax-prompt-explorer-table tbody tr { border-top: .5px solid var(--x-border); } .ax-prompt-explorer-table tbody th span { display: block; } .ax-prompt-explorer-table svg { margin-left: auto; }
.ax-prompt-explorer-share { display: flex; align-items: center; justify-content: flex-end; gap: 10px; } .ax-prompt-explorer-share > span { width: 32px; } .ax-prompt-explorer-share > i { width: 76px; height: 4px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-prompt-explorer-share i i { display: block; height: 100%; background: var(--x-blue); }
@keyframes ax-prompt-explorer-drop { from { opacity: 0; transform: translateY(-6px); } } @keyframes ax-prompt-explorer-rise { from { opacity: 0; transform: translateY(10px); } }
@container ax-shell-main (max-width: 760px) { .ax-prompt-explorer-lists { grid-template-columns: minmax(0, 1fr); } .ax-prompt-explorer-table [data-wide] { display: none; } }
@container ax-shell-main (max-width: 460px) { .ax-prompt-explorer-hero { padding: 56px 12px 28px; } .ax-prompt-explorer-hero h1 { margin-bottom: 18px; font-size: 21px; line-height: 28px; } .ax-prompt-explorer .ax-prompt-explorer-input { font-size: 16px; } .ax-prompt-explorer-sky { height: 320px; } .ax-prompt-explorer-keywords .ax-prompt-explorer-spark { display: none; } .ax-prompt-explorer-body { padding: 0 12px 20px; } .ax-prompt-explorer-tools { flex-wrap: wrap; gap: 8px 12px; } }
@media (prefers-reduced-motion: reduce) { .ax-prompt-explorer-sky i, .ax-prompt-explorer-drop, .ax-prompt-explorer-results { animation: none !important; } }
@media (pointer: coarse) { .ax-prompt-explorer-keywords li button, .ax-prompt-explorer-drop li { height: 44px; } }
`;
