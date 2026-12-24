"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Button } from "../components/button";
import { DropdownMenu } from "../components/dropdown-menu";
import { SegmentedControl } from "../components/segmented-control";
import { clamp, hash } from "../lib/agent";
import { cx, Icon, Live, moveIndex, Styles } from "../lib/core";
import { AppShell, EmptyState, Loading, Page, PageHeader, PageTabs, PageToolbar, ShellIcon, Skeleton, type ShellNavItem, type ShellUser } from "../lib/shell";

/*
 * AI Search / Regions – a world map of dots, one color per country by how strong the brand is there, and the same
 * numbers as a ranked list. Pointing at one lights up the other.
 */

export type BrandRegionsTab = "Visibility" | "Sentiment" | "Topics" | "Platforms" | "Regions" | "Shopping" | "Citations";
export type BrandRegionsMeasure = "visibility" | "sov" | "sentiment";
export type BrandRegionsRegion = {
  /** ISO 3166 numeric code – "840" is the United States. It finds the country on the map */
  id: string;
  name: string;
  /** Two-letter code for the flag */
  flag?: string;
  /** In percent */
  visibility: number;
  /** Share of voice in percent */
  sov: number;
  /** In percent */
  sentiment: number;
  /** In points against the period before */
  change: Record<BrandRegionsMeasure, number>;
};
export type BrandRegionsScreenProps = {
  /** The page's heading */
  brand?: string;
  /** Every country with data */
  regions?: BrandRegionsRegion[];
  /** How many answers the numbers come from */
  answers?: number;
  /** The last day of the period, shown in the tooltip */
  date?: Date;
  /** The tab the screen opens on */
  defaultTab?: BrandRegionsTab;
  /** Another tab was picked – route to its page */
  onTab?: (tab: BrandRegionsTab) => void;
  /** The answers button */
  onAnswers?: () => void;
  /** Another period or assistant was picked – pass the regions for it */
  onFilter?: (filter: { period: string; platform: string }) => void;
  /** A gray map that breathes and gray rows */
  loading?: boolean;
  /** No answers yet */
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

const SAMPLE: BrandRegionsRegion[] = ([
  ["840", "United States", "us", 52.1, 44.9, 72.3, 2.4, 1.1, 0.6], ["826", "United Kingdom", "gb", 48.6, 39.2, 70.1, 3.8, 2.2, 1.4], ["276", "Germany", "de", 44.3, 35.8, 66.4, 5.1, 3.7, -0.8], ["124", "Canada", "ca", 41.7, 33.1, 74.9, 0.9, -0.4, 1.9], ["36", "Australia", "au", 38.2, 31.5, 73.2, 1.6, 0.8, 0.2],
  ["250", "France", "fr", 33.9, 24.6, 61.8, -1.2, -0.9, -2.1], ["752", "Sweden", "se", 31.4, 27.3, 69.5, 2.9, 1.8, 0.4], ["528", "Netherlands", "nl", 30.8, 25.9, 68.2, 1.1, 0.5, 0.9], ["724", "Spain", "es", 24.5, 18.7, 64.4, 3.3, 2.6, 1.2], ["76", "Brazil", "br", 21.9, 15.2, 71.6, 4.7, 3.1, 2.8],
  ["392", "Japan", "jp", 18.4, 12.8, 58.3, 0.3, 0.1, -0.5], ["356", "India", "in", 16.7, 11.4, 67.9, 6.2, 4.4, 1.7], ["380", "Italy", "it", 15.8, 12.1, 62.7, -0.6, -0.2, 0], ["484", "Mexico", "mx", 12.6, 9.3, 70.8, 1.9, 1.2, 0.7], ["710", "South Africa", "za", 9.1, 7.7, 65.2, 0.8, 0.6, -1.3], ["410", "South Korea", "kr", 7.4, 5.2, 55.9, -0.9, -0.7, -1.6],
] as const).map(([id, name, flag, visibility, sov, sentiment, a, b, c]) => ({ id, name, flag, visibility, sov, sentiment, change: { visibility: a, sov: b, sentiment: c } }));

const TABS: BrandRegionsTab[] = ["Visibility", "Sentiment", "Topics", "Platforms", "Regions", "Shopping", "Citations"];
const MEASURES: Record<BrandRegionsMeasure, { label: string; short: string }> = { visibility: { label: "Visibility", short: "Visibility" }, sov: { label: "Share of voice", short: "Share" }, sentiment: { label: "Sentiment", short: "Sentiment" } };
const MEASURE_IDS = Object.keys(MEASURES) as BrandRegionsMeasure[];
const PERIODS = ["7 days", "30 days", "90 days"], PLATFORMS = ["All assistants", "ChatGPT", "Claude", "Gemini", "Perplexity"];
const NAV: ShellNavItem[] = [{ label: "Home", icon: "home" }, { label: "Prompt Explorer", icon: "search" }, { label: "Brand", icon: "target" }, { label: "Competitors", icon: "users" }, { label: "Citations", icon: "link" }, { label: "Reports", icon: "chart" }, { label: "Integrations", icon: "plug" }];
const VIEWS = { world: { label: "Whole world", box: [0, 0, 140, 54] }, americas: { label: "Americas", box: [0, 0, 62, 54] }, europe: { label: "Europe", box: [56, 1, 34, 19] }, africa: { label: "Africa", box: [54, 15, 46, 32] }, asia: { label: "Asia", box: [76, 4, 64, 48] } } as const;
type View = keyof typeof VIEWS;

/* Land as dots, 2.5 degrees apart from 168° W, 79° N. A row per line: "column.country.length", the column in base 36.
   Every dot belongs to the country nearest to it, so borders are rough by design. */
const MAP = "w.124.7 14.304.20 20.578.5 2z.643.2 / w.124.4 14.124.3 17.304.17 2l.643 2y.643.6 / 19.304.15 2i.643.2 2t.643.12 3h.643 / l.124.5 x.124.5 1a.304.13 2h.643.2 2n.643 2q.643.21 3d.643.6 / 2.840.13 f.124.5 t.124.3 10.124.5 1a.304.11 23.578.4 27.246 28.643.2 2i.643.7 2q.643.41 / 1.840.12 d.124.21 13.124.4 1a.304.8 21.578.2 23.752.2 25.246.3 28.643 2d.643.55 / 3.840.9 c.124.20 14.124.2 1b.304.5 1n.352.2 20.578 21.752.3 25.246.4 29.643.57 3v.643 / 2.840.9 b.124.19 11.124.2 1c.304.3 1y.578.3 21.752.2 24.246.3 27.643.53 3p.643.4 / 3.840.4 d.124.17 11.124.3 15.124 1y.578.2 20.752.3 25.233.2 27.643.46 3o.643 / 3.840 f.124.17 11.124.6 1t.826.2 1z.208 21.752 24.440 25.428.3 28.643.43 3m.643.3 / g.124.19 10.124.8 1s.372 1u.826.2 1z.208 21.276 22.616.3 25.440 26.112.3 29.643.11 2k.398.4 2o.643.27 3m.643.2 / g.124.29 1u.826.2 1x.56 1y.528 1z.276.3 22.616.4 26.112.2 28.804.2 2a.643.6 2g.398.14 2u.643.15 39.156.2 3b.643.5 3m.643 / i.840.3 l.124.5 q.840.2 s.124.13 19.124 1v.250.2 1x.56 1y.756 1z.276.2 21.203.2 23.703.2 25.804.6 2b.643.4 2f.398.16 2v.496.11 36.643.2 38.156.3 3b.643.6 / i.840.16 y.124.4 12.840.2 14.124.2 1v.250.3 1y.756.2 20.40.2 22.191 23.348.2 25.642 26.498.2 28.804.2 2b.804 2c.643.3 2f.398 2h.398.13 2u.156 2v.496.12 37.156.4 3b.643.3 3e.392 / i.840.17 z.124 10.840.4 15.124 1v.250.4 1z.380.2 22.70.2 24.688 25.100.2 2b.643.4 2g.398.4 2k.860.3 2n.398.6 2t.156.4 2x.496.9 36.156.6 3c.643.2 3g.392 / i.840.21 1s.724.5 21.380 23.8.2 25.100.2 28.792.4 2c.268.2 2e.31 2h.795.3 2k.860.4 2o.417.4 2s.156.7 2z.496.2 31.156.8 39.408.3 / i.840.20 1s.620 1t.724.3 24.300 26.792.7 2d.51 2e.31 2h.795.3 2k.860.3 2n.762.2 2p.417.2 2r.156.16 3a.408 / j.840.18 1t.724 1y.788.2 28.792 2a.760.2 2c.792 2d.364.5 2i.795 2j.364.2 2l.4.2 2n.762.3 2q.156.18 3a.410 3e.392.2 / k.840 l.484 m.840.15 1t.504.2 1v.12.4 1z.788 2a.422 2b.760 2c.368.2 2e.364.6 2k.4.3 2n.586.2 2p.356.2 2r.156.17 3c.392.2 / l.484.5 q.840.9 1s.504.2 1u.12.5 1z.434.4 24.434.2 26.818 29.376 2a.400.2 2c.368.2 2e.414.2 2g.364.4 2k.4.2 2m.586.3 2p.356.3 2s.156.4 2w.356 2x.156.11 / n.484.4 r.840.3 y.840.2 1r.504.3 1u.12.5 1z.434.7 26.818.3 2a.400 2b.682.2 2d.414.2 2g.634 2h.364.3 2k.586.5 2p.356.3 2s.524.3 2v.356.3 2y.156.10 / m.484 o.484.5 z.840 1q.732.2 1s.504.2 1u.12.6 20.434.6 26.818.3 2a.682.4 2e.414 2f.634 2i.784 2j.364 2k.586.4 2o.356.4 2s.524.2 2u.356 2v.50 2w.356.3 2z.156.8 37.158 / n.484 p.484.4 1q.732.2 1s.478 1t.466.3 1w.12.5 21.434.5 26.818.4 2b.682.5 2g.634 2h.784 2n.356.8 2v.50.2 2x.356 2y.104 2z.156 30.704.2 32.156.4 36.158 / p.484.4 z.192.2 1p.732.2 1r.478.2 1t.466.4 1x.12.3 20.562 21.148.3 24.434.3 27.818.3 2b.682.6 2h.512.2 2o.356.7 2x.104.3 30.418 31.704.2 33.156 / q.484.3 v.484.2 10.388 12.332 13.214 1p.478.4 1t.466.4 1x.562.5 22.148.3 25.729.6 2c.682.2 2e.887 2f.682.2 2h.512 2p.356.5 2x.104.2 2z.418.3 / s.484.3 v.320 1p.686 1q.478.2 1s.466.4 1w.562.6 22.148.2 24.729.6 2a.232 2d.887.4 2p.356.3 2x.104.2 2z.764.2 31.704.2 / w.340 x.558 1p.686.2 1r.478 1s.466.2 1u.854.2 1w.562.4 20.566 21.562 22.148.2 24.729.5 29.231.3 2d.887.2 2p.356.3 2z.104 30.764 31.116 32.704 38.608 / x.558 12.862.2 1q.324.2 1s.466.2 1u.854.2 1w.204.2 1y.566.4 22.148.3 25.729.4 29.231.4 2q.356.2 2z.764 31.116 32.704 39.608 / y.188 z.591 11.170.2 13.862.4 17.328 1q.694.2 1s.384.2 1u.288.2 1w.204 1x.566.3 20.120.2 22.148 23.140.3 26.729 27.728.2 29.231.5 2e.706.2 2z.764 / 11.170.2 13.862.4 17.328.2 1s.430 1t.384 1u.288.2 1w.768 1x.566.3 20.120.2 22.140.5 27.728.3 2a.231.4 2e.706 2r.144 2z.764 36.458 / 11.170.3 14.862.3 17.328.2 19.740.2 1z.120.3 22.140.4 26.180.2 28.800.2 2a.404.2 2c.706.2 2y.360 30.458 35.458.2 / 10.218 11.170.4 15.862.2 17.76 18.740.2 1a.76 1z.266.2 21.178.2 23.180.5 28.800.2 2a.404.2 2c.706 2z.360 31.702 33.458.4 / 10.218.2 12.170.3 15.76.8 1z.266.2 21.178.2 23.180.4 27.800 28.834.2 2a.404.2 2c.706 30.360 34.360.5 3c.360 / z.218 10.604.3 13.170 14.76.12 20.266 21.178.2 23.180.4 27.834.4 2b.404 31.360 35.360 37.360 3d.360.3 3g.598 / z.604.4 13.76.14 21.178 22.180.5 27.834.4 3f.360 3g.598.2 / 10.604.3 13.76.15 21.24.4 25.180.2 27.894.2 29.834.2 3i.598 / 11.604.3 14.68.3 17.76.10 21.24.4 25.180 26.894.3 29.508.3 / 11.604.3 14.68.4 18.76.8 21.24.3 24.894.5 29.508.3 2f.450 3c.36.2 3g.36 / 12.604.2 14.68.4 18.76.8 21.24.2 23.894.4 27.716.2 29.508.2 2e.450.2 39.36.6 3g.36.2 / 14.68.4 18.76.8 21.516.3 24.894.2 26.716.3 29.508 2d.450.2 38.36.10 / 14.152 15.68.2 17.600.2 19.76.6 21.516.3 24.72.3 27.716 28.508.2 2d.450.2 36.36.13 3p.36 / 14.152 15.32.3 18.600.2 1a.76.4 21.516.3 24.72.3 27.710 28.508.2 2d.450.2 35.36.15 / 14.32.4 18.600 19.76.3 22.516.2 24.710.5 35.36.16 / 13.152 14.32.5 19.76.3 22.516 23.710.6 36.36.15 / 13.152.2 15.32.4 19.858 1a.76 23.710.5 36.36.15 / 13.152 14.32.4 18.858.2 23.710.3 36.36.3 3d.36.7 / 12.152.3 15.32.4 3f.36.5 3t.554 / 12.152.3 15.32.3 3h.36.2 3t.554.2 / 12.152.2 14.32.3 3i.36 / 12.152 13.32.3 3i.36 3r.554.2 / 12.152.2 14.32 / 12.152 13.32.2 / 12.152 13.32 / 13.152.2";
type Dot = { x: number; y: number };
const LAND = (() => {
  const all = new Map<string, Dot[]>();
  MAP.split(" / ").forEach((row, y) => { for (const run of row.split(" ").filter(Boolean)) { const [c, id, n = "1"] = run.split("."); const list = all.get(id) ?? []; for (let i = 0; i < +n; i++) list.push({ x: parseInt(c, 36) + i, y }); all.set(id, list); } });
  return [...all].map(([id, dots]) => ({ id, dots, d: dots.map((p) => `M${p.x + 0.5} ${p.y + 0.5}h.01`).join(""), cx: dots.reduce((n, p) => n + p.x + 0.5, 0) / dots.length, cy: dots.reduce((n, p) => n + p.y + 0.5, 0) / dots.length }));
})();
const PLACE = new Map(LAND.map((l) => [l.id, l]));
const codeOf = (id: string) => String(id).replace(/^0+/, "");
const viewOf = (id: string): View => { const p = PLACE.get(codeOf(id)); return !p ? "world" : p.cx < 58 ? "americas" : p.cy < 18.5 && p.cx < 84 ? "europe" : p.cx < 88 && p.cy > 17 ? "africa" : "asia"; };
const flagOf = (code?: string) => (code && /^[a-z]{2}$/i.test(code) ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : "");
const num = (n: number) => (Number.isFinite(n) ? n : 0);
const pct = (n: number) => (Number.isFinite(n) ? `${n.toFixed(1)}%` : "–");
const moved = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(num(n)).toFixed(1)}`;

export function BrandRegionsScreen({ brand = "Brand", regions, answers = 5600, date, defaultTab = "Regions", onTab, onAnswers, onFilter, loading, empty, workspace = "affectui", user = { name: "Alex Morgan" }, onNavigate, className }: BrandRegionsScreenProps) {
  const uid = useId();
  const [tab, setTab] = useState<BrandRegionsTab>(defaultTab);
  const [measure, setMeasure] = useState<BrandRegionsMeasure>("visibility");
  const [period, setPeriod] = useState(PERIODS[1]);
  const [platform, setPlatform] = useState(PLATFORMS[0]);
  const [view, setView] = useState<View>("world");
  const [shade, setShade] = useState(true);
  const [hot, setHot] = useState<string | null>(null);
  const [stop, setStop] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  // The sample moves a little with the filters; your own regions come with onFilter
  const data = useMemo(() => {
    if (empty) return [];
    if (regions) return regions;
    if (period === PERIODS[1] && platform === PLATFORMS[0]) return SAMPLE;
    return SAMPLE.map((r) => { const by = (m: string) => ((hash(`${r.id}${m}${period}${platform}`) % 100) / 100 - 0.5) * 9; const up = (m: BrandRegionsMeasure) => clamp(r[m] + by(m), 1, 98); return { ...r, visibility: up("visibility"), sov: up("sov"), sentiment: up("sentiment"), change: { visibility: by("a") / 2, sov: by("b") / 2, sentiment: by("c") / 3 } }; });
  }, [regions, empty, period, platform]);
  const ranked = [...data].sort((a, b) => num(b[measure]) - num(a[measure]));
  const byId = new Map(ranked.map((r) => [codeOf(r.id), r]));
  const top = Math.max(1, ...ranked.map((r) => num(r[measure]))), low = Math.min(top, ...ranked.map((r) => num(r[measure])));
  const strength = (r: BrandRegionsRegion) => (shade ? 24 + ((num(r[measure]) - low * 0.6) / (top - low * 0.6 || 1)) * 76 : 78);
  const at = ranked.findIndex((r) => codeOf(r.id) === hot), on = ranked[at], spot = on && PLACE.get(codeOf(on.id));
  // The part of the map that fits: the view's box, widened to the map's shape and centered
  const [x0, y0, w0, h0] = VIEWS[view].box, zoom = Math.min(140 / w0, 54 / h0), bw = 140 / zoom, bh = 54 / zoom, bx = x0 - (bw - w0) / 2, by = y0 - (bh - h0) / 2;
  const filter = (next: { period?: string; platform?: string }) => { const f = { period, platform, ...next }; setPeriod(f.period); setPlatform(f.platform); onFilter?.(f); };
  const pickTab = (next: BrandRegionsTab) => { setTab(next); if (next === "Visibility") setMeasure("visibility"); if (next === "Sentiment") setMeasure("sentiment"); onTab?.(next); };
  const key = (e: KeyboardEvent) => {
    if (/Left|Right/.test(e.key)) return;
    const next = moveIndex(e.key, Math.min(stop, ranked.length - 1), ranked.length);
    if (next === null) return;
    e.preventDefault(); setStop(next);
    list.current?.querySelectorAll<HTMLElement>("button")[next]?.focus();
  };
  useEffect(() => { setStop(0); }, [measure]);
  const mapped = tab === "Regions" || tab === "Visibility" || tab === "Sentiment";
  const day = date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date) : `Last ${period}`;
  // The card sits beside the country and stays inside the map
  const cardX = spot ? ((spot.cx - bx) / bw) * 100 : 0, cardY = spot ? ((spot.cy - by) / bh) * 100 : 0;

  return (
    <AppShell active="Brand" nav={NAV} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} className={cx("ax-brand-regions", className)}>
      <Styles id="brand-regions" css={css} />
      <PageHeader title={brand} />
      <div className="ax-brand-regions-tabs"><div><PageTabs label="Report" value={tab} onChange={pickTab} tabs={TABS.map((t) => ({ id: t, label: t }))} /></div><Button size="sm" variant="ghost" disabled={loading} onClick={onAnswers} icon={<ShellIcon name="chat" size={14} />}><span className="ax-num">{(empty ? 0 : num(answers)).toLocaleString("en-US")}</span> answers</Button></div>
      {mapped && <PageToolbar label="Filters" end={<>
        <DropdownMenu align="end" aria-label="Chart config" items={[...(Object.keys(VIEWS) as View[]).map((v) => ({ label: VIEWS[v].label, checked: v === view, onSelect: () => setView(v) })), { label: "Shade by value", type: "checkbox" as const, checked: shade, divider: true, keepOpen: true, onSelect: () => setShade(!shade) }]} trigger={({ triggerProps }) => <Button size="sm" variant="secondary" aria-label="Chart config" icon={<Icon name="settings" size={14} />} {...triggerProps}><span className="ax-brand-regions-wide">Chart config</span></Button>} />
      </>}>
        <SegmentedControl size="sm" variant="tray" aria-label="Measure" value={measure} onChange={setMeasure} options={MEASURE_IDS.map((m) => ({ value: m, label: MEASURES[m].short }))} />
        <SegmentedControl size="sm" variant="tray" aria-label="Period" value={period} onChange={(next) => filter({ period: next })} options={PERIODS.map((p) => ({ value: p, label: <>{parseInt(p)}<span className="ax-brand-regions-wide"> days</span><span className="ax-brand-regions-slim">d</span></>, ariaLabel: p }))} />
        <DropdownMenu aria-label="Assistant" items={PLATFORMS.map((p) => ({ label: p, checked: p === platform, onSelect: () => filter({ platform: p }) }))} trigger={({ triggerProps }) => <Button size="sm" variant="secondary" iconRight={<Icon name="chevron" size={12} />} {...triggerProps}>{platform}</Button>} />
      </PageToolbar>}
      <Page>
        {!mapped ? <EmptyState bare tall icon={null} title={`${tab} has its own page`} text="The map and the ranking are under Regions." action={<Button size="sm" variant="secondary" onClick={() => pickTab("Regions")}>Back to regions</Button>} /> : (
          <div className="ax-brand-regions-page">
            <section className="ax-brand-regions-map" data-busy={loading || undefined} aria-label="Map" onPointerLeave={() => setHot(null)}>
              <div>
                <svg viewBox="0 0 140 54" role="img" aria-label={loading ? "World map, loading" : `World map shaded by ${MEASURES[measure].label.toLowerCase()} of ${brand}, ${ranked.length} countries`}>
                  <g style={{ transform: `scale(${zoom}) translate(${-bx}px, ${-by}px)` }}>
                    {LAND.map((l) => { const r = loading ? undefined : byId.get(l.id); return <path key={l.id} d={l.d} data-on={(r && hot === l.id) || undefined} data-dim={(on && hot !== l.id) || undefined} style={r ? { stroke: `color-mix(in srgb, var(--x-blue) ${Math.round(strength(r))}%, var(--r-land))` } : undefined} onPointerEnter={() => setHot(r ? l.id : null)} onClick={() => r && setView(view === viewOf(l.id) ? "world" : viewOf(l.id))} />; })}
                  </g>
                </svg>
                {on && spot && !loading && cardX >= 0 && cardX <= 100 && cardY >= 0 && cardY <= 100 && (
                  <div className="ax-brand-regions-tip" id={`${uid}-tip`} data-left={cardX > 60 || undefined} data-up={cardY > 55 || undefined} style={{ left: `${cardX}%`, top: `${cardY}%` } as CSSProperties}>
                    <b><span aria-hidden="true">{flagOf(on.flag)}</span>{on.name}</b><small>{day}</small>
                    {MEASURE_IDS.map((m) => <span key={m} data-on={m === measure || undefined}>{MEASURES[m].label}<em className="ax-num">{pct(on[m])}</em></span>)}
                  </div>
                )}
                {!loading && !ranked.length && <div className="ax-brand-regions-none"><b>No answers yet</b><span>Countries fill in once assistants mention {brand}.</span></div>}
              </div>
              {!loading && ranked.length > 0 && shade && <p className="ax-brand-regions-scale" aria-hidden="true"><span className="ax-num">{pct(low)}</span><i /><span className="ax-num">{pct(top)}</span></p>}
            </section>
            <section className="ax-brand-regions-side" aria-labelledby={`${uid}-h`}>
              <header><h2 id={`${uid}-h`}>Regions</h2><span className="ax-muted">{MEASURES[measure].label}</span></header>
              {loading ? <Loading label="Loading regions">{Array.from({ length: 12 }, (_, i) => <div key={i} className="ax-brand-regions-gray"><Skeleton width={18} height={12} radius={3} /><Skeleton width={`${34 + ((i * 13) % 26)}%`} height={9} /><span /><Skeleton width={36} height={9} /></div>)}</Loading>
                : !ranked.length ? <EmptyState bare icon={null} title="No regions yet" text="They are ranked here once there are answers." /> : (
                <ul ref={list} aria-label={`Regions by ${MEASURES[measure].label.toLowerCase()}`} onKeyDown={key} onPointerLeave={() => setHot(null)}>
                  {ranked.map((r, i) => { const id = codeOf(r.id), change = num(r.change?.[measure]); return (
                    <li key={`${r.id}${i}`}><button type="button" tabIndex={i === Math.min(stop, ranked.length - 1) ? 0 : -1} data-on={hot === id || undefined} aria-label={`${r.name}, ${MEASURES[measure].label} ${pct(r[measure])}, ${change ? `${change > 0 ? "up" : "down"} ${Math.abs(change).toFixed(1)} points` : "no change"}`} onFocus={() => { setStop(i); setHot(id); }} onBlur={() => setHot(null)} onPointerEnter={() => setHot(id)} onClick={() => setView(view === viewOf(id) ? "world" : viewOf(id))}>
                      <span className="ax-num ax-muted">{i + 1}</span><span className="ax-brand-regions-flag">{flagOf(r.flag) || r.name.charAt(0)}</span><span className="ax-cut">{r.name}</span><b className="ax-num">{pct(r[measure])}</b><small className="ax-num" data-way={change > 0 ? "up" : change < 0 ? "down" : undefined}>{moved(change)}</small>
                      <i style={{ width: `${(num(r[measure]) / top) * 100}%` }} />
                    </button></li>
                  ); })}
                </ul>
              )}
            </section>
          </div>
        )}
      </Page>
      <Live>{loading || !mapped ? "" : `${VIEWS[view].label}, ${MEASURES[measure].label}`}</Live>
    </AppShell>
  );
}

const css = /* css */ `
.ax-brand-regions { --r-land: color-mix(in srgb, var(--x-ink) 13%, var(--x-surface)); }
.ax-brand-regions-tabs { display: flex; align-items: center; gap: 8px; flex: none; padding: 0 12px 8px 18px; margin-bottom: 8px; border-bottom: .5px solid var(--x-border); } .ax-brand-regions-tabs > div { flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 2px; margin: -2px; } .ax-brand-regions-tabs > div > * { width: max-content; } .ax-brand-regions-slim { display: none; }
.ax-brand-regions-page { display: grid; grid-template-columns: minmax(0, 1fr) 284px; gap: 28px; align-items: start; }
.ax-brand-regions-map { position: sticky; top: 0; padding-top: 12px; } .ax-brand-regions-map > div { position: relative; } .ax-brand-regions-map svg { display: block; width: 100%; overflow: hidden; }
.ax-brand-regions-map g { transition: transform .5s var(--x-ease); } .ax-brand-regions-map path { fill: none; stroke: var(--r-land); stroke-width: .74; stroke-linecap: round; transition: opacity .18s, stroke .3s; } .ax-brand-regions-map path[style] { cursor: pointer; pointer-events: stroke; } .ax-brand-regions-map path[data-dim] { opacity: .5; } .ax-brand-regions-map path[data-on] { stroke-width: .94; }
.ax-brand-regions-map[data-busy] g { animation: ax-brand-regions-breathe 1.8s ease-in-out infinite alternate; }
.ax-brand-regions-tip { position: absolute; z-index: 3; width: 178px; padding: 9px 12px 10px; border-radius: var(--x-r); background: var(--x-overlay); box-shadow: var(--x-pop); font-size: 12px; pointer-events: none; transform: translate(16px, 10px); animation: ax-brand-regions-in .18s; } .ax-brand-regions-tip[data-left] { transform: translate(calc(-100% - 16px), 10px); } .ax-brand-regions-tip[data-up] { transform: translate(16px, calc(-100% - 10px)); } .ax-brand-regions-tip[data-left][data-up] { transform: translate(calc(-100% - 16px), calc(-100% - 10px)); }
.ax-brand-regions-tip > b { display: flex; gap: 6px; font-size: 13px; font-weight: 600; } .ax-brand-regions-tip > small { display: block; margin-bottom: 4px; font-size: 12px; color: var(--x-muted); } .ax-brand-regions-tip > span { display: flex; justify-content: space-between; color: var(--x-muted); } .ax-brand-regions-tip em { font-style: normal; } .ax-brand-regions-tip [data-on] { color: var(--x-ink); font-weight: 500; }
.ax-brand-regions-none { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; text-align: center; } .ax-brand-regions-none > * { padding: 0 10px; background: var(--x-surface); } .ax-brand-regions-none b { font-weight: 600; } .ax-brand-regions-none span { color: var(--x-muted); }
.ax-brand-regions-scale { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 14px; font-size: 12px; color: var(--x-muted); } .ax-brand-regions-scale i { width: 120px; height: 6px; border-radius: 3px; background: linear-gradient(90deg, color-mix(in srgb, var(--x-blue) 24%, var(--r-land)), var(--x-blue)); }
.ax-brand-regions-side header { display: flex; justify-content: space-between; padding: 6px 8px; font-size: 12px; } .ax-brand-regions-side h2 { font-size: 13px; font-weight: 600; }
.ax-brand-regions-side li button { position: relative; display: flex; align-items: center; gap: 8px; width: 100%; height: 36px; padding: 0 8px; border-radius: var(--x-r); } .ax-brand-regions-side li button[data-on] { background: color-mix(in srgb, var(--x-ink) 5%, transparent); } .ax-brand-regions-side li button:focus-visible { outline-offset: -2px; }
.ax-brand-regions-side li button > .ax-muted { width: 16px; font-size: 12px; } .ax-brand-regions-flag { width: 20px; font-size: 15px; text-align: center; } .ax-brand-regions-side li .ax-cut { flex: 1; } .ax-brand-regions-side li b { font-weight: 500; } .ax-brand-regions-side small { width: 34px; font-size: 12px; text-align: right; color: var(--x-muted); } .ax-brand-regions-side [data-way="up"] { color: var(--x-green); } .ax-brand-regions-side [data-way="down"] { color: var(--x-red); }
.ax-brand-regions-side li i { position: absolute; left: 0; bottom: 0; height: 1.5px; border-radius: 1px; background: color-mix(in srgb, var(--x-blue) 45%, transparent); transition: width .4s var(--x-ease); }
.ax-brand-regions-gray { display: flex; align-items: center; gap: 12px; height: 36px; padding: 0 8px; } .ax-brand-regions-gray > span:not([class]) { flex: 1; }
@keyframes ax-brand-regions-breathe { from { opacity: 1; } to { opacity: .45; } } @keyframes ax-brand-regions-in { from { opacity: 0; } }
@container ax-shell-main (max-width: 820px) { .ax-brand-regions-page { grid-template-columns: minmax(0, 1fr); gap: 16px; } .ax-brand-regions-map { position: static; } }
@container ax-shell-main (max-width: 620px) { .ax-brand-regions-wide { display: none; } .ax-brand-regions-slim { display: inline; } .ax-brand-regions .ax-shell-toolbar { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; } .ax-brand-regions .ax-shell-toolbar > * { flex: none; } }
@media (pointer: coarse) { .ax-brand-regions-side li button { height: 44px; } }
`;
