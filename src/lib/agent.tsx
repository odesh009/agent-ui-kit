import { useEffect, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { cx, moveIndex } from "./core";

/* Shared by the agent, data, block and screen components. Styles that belong to it are in `agentCss`,
   which <AgentStyles /> hoists into <head> once. */

/* ---------- Color ---------- */

export type Tone = "gray" | "blue" | "green" | "amber" | "red" | "purple" | "orange" | "pink" | "teal";
const TONES: Record<Tone, string> = {
  gray: "var(--x-faint)", blue: "var(--x-blue)", green: "var(--x-green)", amber: "var(--x-amber)", red: "var(--x-red)", purple: "var(--x-purple)",
  orange: "var(--aui-orange, #e8703a)", pink: "var(--aui-pink, #e0559b)", teal: "var(--aui-teal, #14a3a3)",
};
/** A tone name, or any CSS color as it is; falls back to a steady color made from `seed` */
export const toneColor = (tone?: string, seed = "") => (tone ? TONES[tone as Tone] ?? tone : Object.values(TONES)[1 + (hash(seed) % 8)]);

/** A steady number from a text, for colors and patterns that must not change between renders */
export function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return h >>> 0;
}

/* ---------- Marks and status ---------- */

/** An agent's own 3×3 pixel pattern, made from its id. `active` makes it twinkle */
export function PixelMark({ id, color, size = 20, active, className }: { id: string; color?: string; size?: number; active?: boolean; className?: string }) {
  const bits = hash(`${id}#`);
  const level = (i: number) => [0.18, 0.45, 1, 1][(bits >> (i * 2)) & 3];
  return (
    <svg className={cx("ax-pix", className)} data-active={active || undefined} viewBox="0 0 12 12" width={size} height={size} aria-hidden="true" style={{ color: toneColor(color, id) }}>
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={0.4 + (i % 3) * 3.9} y={0.4 + Math.floor(i / 3) * 3.9} width="3.4" height="3.4" rx=".8" fill="currentColor" opacity={i === 4 ? 1 : level(i)} style={{ "--i": (bits >> i) % 9 } as CSSProperties} />
      ))}
    </svg>
  );
}

/** A colored dot; `pulse` for something that works right now. Always put the status next to it as text */
export const Dot = ({ tone = "gray", pulse, size = 7 }: { tone?: string; pulse?: boolean; size?: number }) => (
  <span className="ax-dot" data-pulse={pulse || undefined} aria-hidden="true" style={{ width: size, height: size, background: toneColor(tone) }} />
);

/** Small label on a soft wash of its tone */
export const Tag = ({ tone = "gray", children, className }: { tone?: string; children: ReactNode; className?: string }) => (
  <span className={cx("ax-tag", className)} data-gray={tone === "gray" || undefined} style={{ "--tone": toneColor(tone) } as CSSProperties}>{children}</span>
);

/* ---------- Numbers and time ---------- */

/** 840 ms, 4.2s, 3m 12s, 2h 05m */
export function formatDuration(ms: number) {
  if (!Number.isFinite(ms) || ms < 0) return "–";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 9950) return `${(ms / 1000).toFixed(1)}s`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  const m = Math.floor(s / 60);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}
/** 950, 12.4K, 1.2M */
export const formatCompact = (n: number) => (Number.isFinite(n) ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n) : "–");
/** $0.004 below a cent, $1,240.50 otherwise */
export const formatMoney = (n: number, currency = "USD") =>
  Number.isFinite(n) ? new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: n !== 0 && Math.abs(n) < 0.01 ? 4 : 2 }).format(n) : "–";
/** now, 5m, 3h, 2d, then the date */
export function formatAgo(at: Date | number | string, now: number = Date.now()) {
  const time = new Date(at).getTime();
  if (Number.isNaN(time)) return "–";
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 10_080) return `${Math.floor(minutes / 1440)}d`;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(time);
}
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const noStore = () => () => {};
/** The current time, ticking only while `running`. On the server and while hydrating it is 0, because the two clocks
    never agree: elapsed times then read 0 and turn right with the first paint in the browser */
export function useNow(running: boolean, every = 1000) {
  const live = useSyncExternalStore(noStore, () => true, () => false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [running, every]);
  return live ? now : 0;
}

/* ---------- Keyboard ---------- */

/** One Tab stop for a list. Give each item `data-rove`, `tabIndex={i === index ? 0 : -1}` and `onFocus={() => setIndex(i)}`,
    and the returned handler to the container: arrows, Home and End move the focus */
export function roveKeys(root: RefObject<HTMLElement | null>, axis: "x" | "y" | "both" = "both", onMove?: (index: number) => void) {
  return (event: KeyboardEvent) => {
    if ((axis === "x" && /Up|Down/.test(event.key)) || (axis === "y" && /Left|Right/.test(event.key)) || event.altKey || event.metaKey || event.ctrlKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((event.target as HTMLElement).tagName)) return;
    const items = [...(root.current?.querySelectorAll<HTMLElement>("[data-rove]") ?? [])];
    const next = moveIndex(event.key, items.indexOf((event.target as HTMLElement).closest<HTMLElement>("[data-rove]")!), items.length);
    if (next === null) return;
    event.preventDefault();
    items[next].focus();
    onMove?.(next);
  };
}

/* ---------- Lines between elements ---------- */

export type Box = { x: number; y: number; w: number; h: number };
/** Where the elements with `data-node="<id>"` sit inside root, measured again when it resizes or `deps` change */
export function useBoxes(root: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const from = el.getBoundingClientRect();
      const scale = from.width / (el.offsetWidth || from.width || 1) || 1;
      const next: Record<string, Box> = {};
      el.querySelectorAll<HTMLElement>("[data-node]").forEach((node) => {
        const r = node.getBoundingClientRect();
        next[node.dataset.node!] = { x: (r.left - from.left) / scale + el.scrollLeft, y: (r.top - from.top) / scale + el.scrollTop, w: r.width / scale, h: r.height / scale };
      });
      setBoxes((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.querySelectorAll("[data-node]").forEach((node) => observer.observe(node));
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return boxes;
}
/** A smooth connector: leaves and arrives straight along `axis` */
export function curve(x1: number, y1: number, x2: number, y2: number, axis: "x" | "y" = "y") {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return axis === "y" ? `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}` : `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
}

/** Hoists the styles of this file; render it once per component that uses them */
export const AgentStyles = () => <style href="agentui-agent" precedence="default">{agentCss}</style>;
const agentCss = /* css */ `
.ax-pix { flex: none; display: block; }
.ax-pix[data-active] rect { animation: ax-pix 1.6s ease-in-out calc(var(--i) * -.18s) infinite alternate; }
.ax-dot { display: inline-block; flex: none; border-radius: 50%; position: relative; }
.ax-dot[data-pulse]::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: inherit; animation: ax-pulse 1.8s ease-out infinite; }
.ax-tag { display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 7px; border-radius: var(--x-rs); font-size: 12px; line-height: 20px; font-weight: 500; white-space: nowrap; flex: none; color: color-mix(in srgb, var(--tone) 78%, var(--x-ink)); background: color-mix(in srgb, var(--tone) 13%, transparent); }
.ax-tag[data-gray] { color: var(--x-muted); background: var(--x-subtle); }
@keyframes ax-pix { from { opacity: .15; } to { opacity: 1; } }
@keyframes ax-pulse { to { transform: scale(2.6); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ax-pix rect, .ax-dot::after { animation: none !important; } }
`;
