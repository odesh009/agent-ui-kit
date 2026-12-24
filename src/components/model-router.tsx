"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Live, Mark, Styles, cx, useWidth } from "../lib/core";
import { AgentStyles, Dot, curve, toneColor } from "../lib/agent";
import { DropdownMenu } from "./dropdown-menu";
import { SegmentedControl } from "./segmented-control";
import { Switch } from "./switch";

export type RouterModel = {
  id: string;
  name: string;
  /** Shows on hover */
  provider?: string;
  logo?: ReactNode;
  color?: string;
  /** Latency in seconds */
  p95: number;
  /** Price per 1K tokens in dollars */
  cost: number;
};
export type RouterStrategy = {
  id: string;
  label: string;
  /** Each model's part of the traffic by id – scaled to add up to 100% */
  shares?: Record<string, number>;
};
export type RouterPolicy = { strategy: string; fallback: { enabled: boolean; from: string; to: string } };
export type ModelRouterProps = {
  /** Top to bottom – each a line in the flow and a row in the table */
  models: RouterModel[];
  strategies: RouterStrategy[];
  /** The policy that's live now */
  live: RouterPolicy;
  /** The live policy's version – goes up by one with every deploy */
  version?: number;
  /** Where it runs */
  environment?: string;
  /** While a returned promise runs the button says Deploying */
  onDeploy?: (policy: RouterPolicy) => void | Promise<void>;
  /** Every edit to the strategy or the fallback */
  onChange?: (policy: RouterPolicy) => void;
  title?: string;
  className?: string;
};

const TONES = ["blue", "purple", "green", "amber", "red"], ROW = 46;
const price = (n: number) => (Number.isFinite(n) ? `$${n.toFixed(4)}` : "–");
const same = (a: RouterPolicy, b: RouterPolicy) => a.strategy === b.strategy && a.fallback.enabled === b.fallback.enabled && (!a.fallback.enabled || (a.fallback.from === b.fallback.from && a.fallback.to === b.fallback.to));

function sharesOf(models: RouterModel[], strategy?: RouterStrategy) {
  const raw = models.map((m) => { const n = strategy?.shares?.[m.id]; return n !== undefined && Number.isFinite(n) ? Math.max(0, n) : 0; }), sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((n) => (sum ? (n / sum) * 100 : 100 / Math.max(1, models.length)));
}

/** A number that glides to its new value */
function useGlide(value: number) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current, still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (start === value) return;
    let frame = 0, begin = 0;
    const step = (t: number) => { begin ||= t; const p = still ? 1 : Math.min(1, (t - begin) / 450), v = start + (value - start) * (1 - (1 - p) ** 3); from.current = v; setShown(p === 1 ? value : v); if (p < 1) frame = requestAnimationFrame(step); else from.current = value; };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}
const Glide = ({ value, format }: { value: number; format: (n: number) => string }) => <span className="ax-num">{format(useGlide(value))}</span>;

export function ModelRouter({ models: givenModels, strategies, live, version, environment, onDeploy, onChange, title = "Model router", className }: ModelRouterProps) {
  const flow = useRef<HTMLDivElement>(null);
  const width = useWidth(flow, 620);
  const models = givenModels.filter((m, i) => givenModels.findIndex((o) => o.id === m.id) === i);
  /** Only models and strategies that exist, and never the same model twice */
  const clean = (p: RouterPolicy): RouterPolicy => {
    const has = (id: string) => models.some((m) => m.id === id), from = has(p.fallback.from) ? p.fallback.from : models[0]?.id ?? "", to = has(p.fallback.to) && p.fallback.to !== from ? p.fallback.to : models.find((m) => m.id !== from)?.id ?? "";
    return { strategy: strategies.some((s) => s.id === p.strategy) ? p.strategy : strategies[0]?.id ?? "", fallback: { enabled: p.fallback.enabled && models.length > 1, from, to } };
  };
  const [deployed, setDeployed] = useState<{ policy: RouterPolicy; n: number } | null>(null);
  const [draft, setDraft] = useState<RouterPolicy | null>(null);
  const [near, setNear] = useState<string | null>(null);
  const [state, setState] = useState<"" | "busy" | "failed">("");
  const liveKey = JSON.stringify([live, version]), [seen, setSeen] = useState(liveKey);
  if (liveKey !== seen) { setSeen(liveKey); setDeployed(null); }
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const base = clean(deployed?.policy ?? live), policy = clean(draft ?? base), changed = !same(base, policy);
  const edit = (next: RouterPolicy) => { if (state === "busy") return; setState(""); setDraft(next); onChange?.(next); };
  const strategy = strategies.find((s) => s.id === policy.strategy), shares = sharesOf(models, strategy), liveShares = sharesOf(models, strategies.find((s) => s.id === base.strategy));
  const blend = (list: number[]) => models.reduce((sum, m, i) => sum + (list[i] / 100) * (Number.isFinite(m.cost) ? m.cost : 0), 0);
  const cost = blend(shares), was = blend(liveShares), diff = was > 0 ? Math.round((cost / was - 1) * 100) : 0;
  const number = version === undefined ? undefined : version + (deployed?.n ?? 0);
  const deploy = async () => {
    if (!changed || state === "busy") return;
    setState("busy");
    try { await onDeploy?.(policy); if (mounted.current) { setDeployed({ policy, n: (deployed?.n ?? 0) + 1 }); setDraft(null); setState(""); } } catch { if (mounted.current) setState("failed"); }
  };

  const H = models.length * ROW, color = (i: number) => toneColor(models[i].color ?? TONES[i % TONES.length]);
  const nameW = Math.min(170, Math.max(104, width * 0.3)), end = Math.max(120, width - nameW - 10), start = width < 440 ? 44 : 104;
  const band = (i: number) => Math.max(1.5, (shares[i] / 100) * Math.min(34, H * 0.36)), total = models.reduce((s, _, i) => s + band(i), 0);
  let top = H / 2 - total / 2;
  const lines = models.map((m, i) => { const w = band(i), y = top + w / 2; top += w; return { id: m.id, w, d: curve(start, y, end, i * ROW + ROW / 2, "x") }; });
  const dim = (id: string) => (near && near !== id ? true : undefined);
  const logo = (m: RouterModel, size = 18) => (m.logo ? <span className="ax-model-router__logo" style={{ width: size, height: size }}>{m.logo}</span> : <Mark name={m.name} size={size} />);
  const hover = (id: string) => ({ onPointerEnter: () => setNear(id), onPointerLeave: () => setNear(null) });
  const picker = (side: "from" | "to") => {
    const other = side === "from" ? "to" : "from", now = models.find((m) => m.id === policy.fallback[side])!;
    return <DropdownMenu aria-label={side === "from" ? "Model that may fail" : "Fallback model"} items={models.map((m) => ({ label: m.name, logo: logo(m, 16), checked: m.id === now.id, onSelect: () => edit({ ...policy, fallback: { ...policy.fallback, [side]: m.id, ...(policy.fallback[other] === m.id ? { [other]: now.id } : {}) } }) }))}
      trigger={({ triggerProps }) => <button type="button" className="ax-model-router__pick" {...triggerProps} aria-label={`${side === "from" ? "When this model fails" : "Use instead"}: ${now.name}`}>{logo(now, 16)}<span className="ax-cut">{now.name}</span><Icon name="chevron" size={12} /></button>} />;
  };
  const word = state === "busy" ? "Deploying" : state === "failed" ? "Deploy failed" : changed ? "Unsaved changes" : "Live";

  return (
    <section className={cx("ax ax-card ax-model-router", className)} aria-label={title}>
      <Styles id="model-router" css={css} /><AgentStyles /><Live>{word}</Live>
      <header className="ax-model-router__head"><h3 className="ax-cut">{title}</h3>{environment && <span className="ax-cut ax-muted" title={environment}>{environment}</span>}</header>
      {!models.length ? <p className="ax-model-router__empty">No models to route to</p> : <>
        <div className="ax-model-router__top">
          <div className="ax-model-router__cost"><b><Glide value={cost} format={price} /></b><span>per 1K tokens{diff !== 0 && <em data-more={diff > 0 || undefined}> · {Math.abs(diff)}% {diff > 0 ? "more" : "less"} than live</em>}</span></div>
          {strategies.length > 0 && <SegmentedControl size="sm" variant="tray" aria-label="Strategy" className="ax-model-router__switch" value={policy.strategy} disabled={state === "busy"} onChange={(id) => edit({ ...policy, strategy: id })} options={strategies.map((s) => ({ value: s.id, label: <span className="ax-model-router__strategy ax-cut" title={s.label}>{s.label}</span> }))} />}
        </div>
        <div ref={flow} className="ax-model-router__flow" style={{ height: H }} aria-hidden="true">
          <svg width={width} height={H}>{lines.map((l, i) => {
            const n = shares[i] > 0 ? Math.max(1, Math.round(shares[i] / 14)) : 0, w = Math.max(1.5, Math.min(5, l.w * 0.45));
            return <g key={l.id} data-dim={dim(l.id)} style={{ "--c": color(i) } as CSSProperties} {...hover(l.id)}><path d={l.d} className="ax-model-router__band" style={{ strokeWidth: l.w }} /><path d={l.d} className="ax-model-router__hit" />{Array.from({ length: n }, (_, k) => <path key={k} d={l.d} pathLength={1} className="ax-model-router__streak" style={{ strokeWidth: w, animationDelay: `${-((k + i * 0.37) / n) * 2.8}s` }} />)}</g>;
          })}</svg>
          <span className="ax-model-router__gate" style={{ width: start }}><Icon name="swap" size={15} /><span>Gateway</span></span>
          {models.map((m, i) => <span key={m.id} className="ax-model-router__end" data-dim={dim(m.id)} style={{ top: i * ROW, height: ROW, width: nameW }} title={[m.name, m.provider].filter(Boolean).join(" · ")} {...hover(m.id)}>{logo(m)}<span className="ax-cut">{m.name}</span></span>)}
        </div>
        <table className="ax-model-router__table"><thead><tr><th scope="col">Model</th><th scope="col">Share</th><th scope="col" className="ax-model-router__p95">p95</th><th scope="col">Per 1K</th></tr></thead>
          <tbody>{models.map((m, i) => <tr key={m.id} data-dim={dim(m.id)} title={m.provider} {...hover(m.id)}><th scope="row"><span className="ax-cut" title={m.name}>{m.name}</span></th><td><span className="ax-model-router__share"><i><i style={{ width: `${shares[i]}%`, background: color(i) }} /></i><Glide value={shares[i]} format={(n) => `${Math.round(n)}%`} /></span></td><td className="ax-model-router__p95 ax-num">{Number.isFinite(m.p95) ? `${m.p95.toFixed(2)}s` : "–"}</td><td className="ax-num">{price(m.cost)}</td></tr>)}</tbody></table>
        {models.length > 1 && <div className="ax-model-router__fallback" data-off={!policy.fallback.enabled || undefined}><Switch size="sm" label={<span className="ax-model-router__word">Fallback</span>} aria-label="Fallback" checked={policy.fallback.enabled} disabled={state === "busy"} onChange={(e) => edit({ ...policy, fallback: { ...policy.fallback, enabled: e.target.checked } })} /><div inert={!policy.fallback.enabled}><span>If</span>{picker("from")}<span>fails, use</span>{picker("to")}</div></div>}
        <footer className="ax-model-router__foot"><span className="ax-cut"><Dot tone={state === "failed" ? "red" : state === "busy" ? "blue" : changed ? "amber" : "green"} pulse={state === "busy"} />{word}<span className="ax-muted">{[number !== undefined && `Policy v${number}`, environment].filter(Boolean).join(" · ")}</span></span>
          {changed && state !== "busy" && <AxButton onClick={(e) => { (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus(); setDraft(null); setState(""); onChange?.(base); }}>Revert</AxButton>}
          <AxButton tone="primary" aria-disabled={!changed || state === "busy"} className="ax-model-router__deploy" onClick={deploy}>{state === "busy" ? "Deploying…" : number !== undefined && changed ? `Deploy v${number + 1}` : "Deploy"}</AxButton></footer>
      </>}
    </section>
  );
}

const css = /* css */ `
.ax-model-router { width: 100%; container-type: inline-size; }
.ax-model-router__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; padding: 8px 14px; border-bottom: 1px solid var(--x-border); font-size: 12px; } .ax-model-router__head h3 { font-size: 13px; font-weight: 600; flex: none; max-width: 60%; } .ax-model-router__empty { padding: 32px; text-align: center; color: var(--x-muted); }
.ax-model-router__top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; padding: 14px 14px 6px; } .ax-model-router__cost { display: grid; } .ax-model-router__cost b { font-size: 20px; line-height: 26px; font-weight: 600; letter-spacing: -.01em; } .ax-model-router__cost > span { font-size: 12px; color: var(--x-muted); } .ax-model-router__cost em { font-style: normal; color: var(--x-green); } .ax-model-router__cost [data-more] { color: var(--x-amber); } .ax-model-router__switch { max-width: 100%; flex-wrap: wrap; } .ax-model-router__strategy { display: block; max-width: 130px; }
.ax-model-router__flow { position: relative; margin: 6px 14px; } .ax-model-router__flow > svg { position: absolute; inset: 0; } .ax-model-router__flow path { fill: none; } .ax-model-router__band { stroke: color-mix(in srgb, var(--c) 17%, transparent); transition: stroke-width .5s var(--x-ease), d .5s var(--x-ease); } .ax-model-router__hit { stroke: transparent; stroke-width: 22; } .ax-model-router__flow [data-dim], .ax-model-router__table [data-dim] { opacity: .3; } .ax-model-router__flow g, .ax-model-router__end, .ax-model-router__table tr { transition: opacity .2s; }
.ax-model-router__streak { stroke: var(--c); stroke-linecap: round; stroke-dasharray: .07 2; animation: ax-model-router-run 2.8s linear infinite; } @keyframes ax-model-router-run { 0% { stroke-dashoffset: .07; opacity: 0; } 30%, 70% { opacity: .95; } 100% { stroke-dashoffset: -.95; opacity: 0; } } @media (prefers-reduced-motion: reduce) { .ax-model-router__streak { display: none; } }
.ax-model-router__gate { position: absolute; left: 0; top: 50%; translate: 0 -50%; display: flex; align-items: center; justify-content: center; gap: 7px; height: 40px; border-radius: 10px; font-size: 12px; font-weight: 500; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2), var(--x-shadow); } .ax-model-router__end { position: absolute; right: 0; display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 500; } .ax-model-router__logo { display: grid; flex: none; } .ax-model-router__logo > * { width: 100%; height: 100%; }
.ax-model-router__table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 12px; border-top: 1px solid var(--x-border); margin-top: 10px; } .ax-model-router__table :is(th, td) { height: 32px; padding: 0 8px; text-align: right; font-weight: 400; color: var(--x-muted); } .ax-model-router__table tbody :is(th, td) { border-top: 1px solid var(--x-border); } .ax-model-router__table thead th { height: 28px; } .ax-model-router__table tr > :first-child { width: 34%; padding-left: 14px; text-align: left; } .ax-model-router__table tr > :nth-child(2) { text-align: left; } .ax-model-router__table tr > :nth-child(n + 3) { width: 78px; } .ax-model-router__table tr > :last-child { padding-right: 14px; } .ax-model-router__table tbody th { color: var(--x-ink); font-weight: 500; } .ax-model-router__table th > span { display: block; }
.ax-model-router__share { display: flex; align-items: center; gap: 10px; color: var(--x-ink); } .ax-model-router__share > i { flex: 1; height: 4px; border-radius: 2px; background: var(--x-subtle); overflow: hidden; } .ax-model-router__share > i > i { display: block; height: 100%; border-radius: 2px; transition: width .5s var(--x-ease); } .ax-model-router__share .ax-num { width: 32px; text-align: right; }
.ax-model-router__fallback { display: flex; align-items: center; gap: 12px; min-height: 46px; padding: 6px 14px; border-top: 1px solid var(--x-border); font-size: 12px; } .ax-model-router__word { font-size: 12px; } .ax-model-router__fallback > div:last-child { display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex: 1; min-width: 0; color: var(--x-muted); white-space: nowrap; transition: opacity .2s; } .ax-model-router__fallback[data-off] > div:last-child { opacity: .4; }
.ax-model-router__pick { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px; border-radius: 7px; max-width: 160px; font-size: 12px; color: var(--x-ink); box-shadow: inset 0 0 0 1px var(--x-border); } .ax-model-router__pick:hover { background: var(--x-subtle); } .ax-model-router__pick svg { flex: none; }
.ax-model-router__foot { display: flex; align-items: center; gap: 6px; min-height: 48px; padding: 8px 10px 8px 14px; border-top: 1px solid var(--x-border); font-size: 12px; } .ax-model-router__foot > span { display: flex; align-items: center; gap: 7px; flex: 1; white-space: nowrap; } .ax-model-router__foot .ax-btn { flex: none; } .ax-model-router__deploy[aria-disabled="true"] { opacity: .45; cursor: default; }
@container (max-width: 439.9px) { .ax-model-router__switch { width: 100%; } .ax-model-router__p95 { display: none; } .ax-model-router__gate > span { display: none; } .ax-model-router__foot .ax-muted { display: none; } } @container (max-width: 379.9px) { .ax-model-router__pick > .ax-cut { display: none; } }
`;
