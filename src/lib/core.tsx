import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
  type RefObject,
  type SVGProps,
} from "react";

/*
 * Shared foundation of the components written for this library: design tokens, small building blocks and hooks.
 * Every value reads an --aui-* token first, so one theme covers these and the affectUI originals.
 */

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

/** Shared tokens plus a component's own styles. React hoists each into <head> once */
export function Styles({ id, css }: { id: string; css: string }) {
  return (
    <>
      <style href="agentui-core" precedence="default">{coreCss}</style>
      <style href={`agentui-${id}`} precedence="default">{css}</style>
    </>
  );
}

/* ---------- Hooks ---------- */

/** Controlled when `value` is given, otherwise keeps its own state */
export function useControllable<T>(value: T | undefined, initial: T, onChange?: (value: T) => void) {
  const [own, setOwn] = useState(initial);
  const current = value !== undefined ? value : own;
  const callback = useRef(onChange);
  callback.current = onChange;
  const controlled = value !== undefined;
  const set = useCallback(
    (next: T) => {
      if (!controlled) setOwn(next);
      callback.current?.(next);
    },
    [controlled],
  );
  return [current, set] as const;
}

const QUERY = "(prefers-reduced-motion: reduce)";
export const prefersReduced = () => typeof window !== "undefined" && !!window.matchMedia?.(QUERY).matches;
export function useReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia?.(QUERY);
      media?.addEventListener("change", notify);
      return () => media?.removeEventListener("change", notify);
    },
    prefersReduced,
    () => false,
  );
}

/** The latest value for use in timers and listeners */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

/** Closes on a press outside */
export function useOutside(active: boolean, ref: RefObject<HTMLElement | null>, close: () => void) {
  const latest = useLatest(close);
  useEffect(() => {
    if (!active) return;
    const down = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) latest.current();
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [active, ref, latest]);
}

/** Width of an element, for layouts that depend on the container and not the screen */
export function useWidth(ref: RefObject<HTMLElement | null>, initial = 640) {
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

export function useInView(ref: RefObject<HTMLElement | null>, threshold = 0) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return setInView(true);
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, threshold]);
  return inView;
}

/** Copies text and reports whether it worked */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Next index for the arrow keys, Home and End – null for any other key */
export function moveIndex(key: string, index: number, count: number, wrap = false) {
  if (!count) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const step = key === "ArrowDown" || key === "ArrowRight" ? 1 : key === "ArrowUp" || key === "ArrowLeft" ? -1 : 0;
  if (!step) return null;
  if (wrap) return (index + step + count) % count;
  return Math.min(count - 1, Math.max(0, index + step));
}

/* ---------- Building blocks ---------- */

/** Unfolds to the height of its content; closed content can't be focused or read */
export function Fold({ open, id, className, children }: { open: boolean; id?: string; className?: string; children: ReactNode }) {
  return (
    <div className={cx("ax-fold", className)} data-open={open || undefined} id={id} inert={!open}>
      <div>{children}</div>
    </div>
  );
}

/** Text for screen readers only, read out politely when it changes */
export const Live = ({ children }: { children: ReactNode }) => (
  <span className="ax-sr" role="status" aria-live="polite">{children}</span>
);

export type AxButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
  tone?: "ghost" | "secondary" | "primary";
  /** Only an icon: needs an aria-label */
  square?: boolean;
};
export const AxButton = ({ tone = "ghost", square, className, ...rest }: AxButtonProps) => (
  <button type="button" className={cx("ax-btn", className)} data-tone={tone} data-square={square || undefined} {...rest} />
);

const PATHS = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6L6 18",
  chevron: "M6 9l6 6 6-6",
  right: "M9 6l6 6-6 6",
  left: "M15 6l-6 6 6 6",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4",
  plus: "M12 5v14M5 12h14",
  up: "M12 19V5M6 11l6-6 6 6",
  mic: "M12 15a3.5 3.5 0 003.5-3.5v-5a3.5 3.5 0 00-7 0v5A3.5 3.5 0 0012 15zM5.5 11.5a6.5 6.5 0 0013 0M12 18v3",
  stop: "M8 8h8v8H8z",
  file: "M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8zM14 3v5h5",
  folder: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z",
  link: "M10 14a4 4 0 005.7 0l3-3A4 4 0 0013 5.300l-1 1M14 10a4 4 0 00-5.700 0l-3 3A4 4 0 0011 18.700l1-1",
  globe: "M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.6.5 1 1.200 1 2.100h5c0-.9.4-1.600 1-2.100A6 6 0 0012 3z",
  shield: "M12 3l7 3v5c0 4.500-3 8-7 10-4-2-7-5.500-7-10V6z",
  bolt: "M13 3L5 14h6l-1 7 8-11h-6z",
  target: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8z",
  list: "M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01",
  pencil: "M4 20l1-4L16 5l3 3L8 19z",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  copy: "M9 9h10v11H9zM15 9V4H5v11h4",
  external: "M14 4h6v6M20 4l-9 9M18 14v5H5V6h5",
  refresh: "M20 11a8 8 0 10-2 6M20 5v6h-6",
  upload: "M12 16V5M7 10l5-5 5 5M5 19h14",
  calendar: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4",
  alert: "M12 8v5M12 16.500v.01M12 21a9 9 0 100-18 9 9 0 000 18z",
  info: "M12 11v5M12 8v.01M12 21a9 9 0 100-18 9 9 0 000 18z",
  key: "M14.500 13a4.500 4.500 0 10-4.300-3.200L4 16v4h4v-2.500h2.500V15l1.200-1.200c.8.1 1.800.2 2.800-.8z",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 100-4 2 2 0 000 4zM8 19a2 2 0 100-4 2 2 0 000 4z",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM5 20c.5-3.500 3.500-5 7-5s6.500 1.500 7 5",
  spark: "M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800z",
  swap: "M4 9h15l-4-4M20 15H5l4 4",
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 16, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
    <path d={PATHS[name]} />
  </svg>
);

/** A letter on a soft color – stands in when no logo or picture is given */
export function Mark({ name, color, children, size = 20 }: { name: string; color?: string; children?: ReactNode; size?: number }) {
  const hue = [...name].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7);
  const tint = color ?? `hsl(${hue} 60% 45%)`;
  return (
    <span className="ax-mark" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.52, ["--tint" as string]: tint }}>
      {children ?? name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

const coreCss = /* css */ `
.ax {
  --x-ink: var(--aui-ink, rgba(0,0,0,.88));
  --x-muted: var(--aui-muted, rgba(0,0,0,.61));
  --x-faint: var(--aui-placeholder, rgba(0,0,0,.52));
  --x-surface: var(--aui-surface, #fff);
  --x-subtle: var(--aui-subtle, #f5f5f6);
  --x-overlay: var(--aui-overlay, #fff);
  --x-border: var(--aui-border, rgba(0,0,0,.09));
  --x-border2: var(--aui-border-strong, rgba(0,0,0,.18));
  --x-primary: var(--aui-primary, rgba(0,0,0,.88));
  --x-on-primary: var(--aui-on-primary, #fcfcfc);
  --x-focus: var(--aui-focus, rgba(0,96,226,.7));
  --x-blue: var(--aui-blue, #1a6dff);
  --x-green: var(--aui-green, #16a34a);
  --x-amber: var(--aui-amber, #d98200);
  --x-red: var(--aui-red, #e5372a);
  --x-purple: var(--aui-purple, #7c5cff);
  --x-danger: var(--aui-danger, #c4320a);
  --x-rs: var(--aui-radius-sm, 5px);
  --x-r: var(--aui-radius, 6px);
  --x-rl: var(--aui-radius-lg, 12px);
  --x-shadow: var(--aui-shadow-card, 0 0 0 .5px rgba(0,0,0,.09), 0 1px 2px rgba(0,0,0,.06));
  --x-pop: var(--aui-shadow-popover, 0 0 0 .5px rgba(0,0,0,.1), 0 8px 28px -6px rgba(0,0,0,.18));
  --x-ease: var(--aui-ease, cubic-bezier(.22,1,.36,1));
  --x-mono: var(--aui-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
  box-sizing: border-box;
  min-width: 0;
  scrollbar-color: var(--x-border2) transparent;
  color: var(--x-ink);
  font: 400 13px/20px var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif);
  -webkit-font-smoothing: antialiased;
}
:where(.dark, [data-theme="dark"]) .ax {
  --x-ink: var(--aui-ink, rgba(255,255,255,.92));
  --x-muted: var(--aui-muted, rgba(255,255,255,.64));
  --x-faint: var(--aui-placeholder, rgba(255,255,255,.5));
  --x-surface: var(--aui-surface, #1c1c1e);
  --x-subtle: var(--aui-subtle, #28282b);
  --x-overlay: var(--aui-overlay, #232326);
  --x-border: var(--aui-border, rgba(255,255,255,.11));
  --x-border2: var(--aui-border-strong, rgba(255,255,255,.22));
  --x-primary: var(--aui-primary, rgba(255,255,255,.9));
  --x-on-primary: var(--aui-on-primary, #161618);
  --x-focus: var(--aui-focus, rgba(77,141,255,.8));
  --x-blue: var(--aui-blue, #5b9bff);
  --x-green: var(--aui-green, #3ecf74);
  --x-amber: var(--aui-amber, #f5ae3d);
  --x-red: var(--aui-red, #ff6b5f);
  --x-purple: var(--aui-purple, #a18bff);
  --x-danger: var(--aui-danger, #ff8a7a);
  --x-shadow: var(--aui-shadow-card, 0 0 0 .5px rgba(255,255,255,.12), 0 1px 2px rgba(0,0,0,.4));
  --x-pop: var(--aui-shadow-popover, 0 0 0 .5px rgba(255,255,255,.14), 0 10px 30px -6px rgba(0,0,0,.6));
}
.ax *, .ax *::before, .ax *::after { box-sizing: border-box; }
.ax :where(p, ul, ol, h2, h3, h4, dl, dd, figure) { margin: 0; padding: 0; }
.ax :where(ul, ol) { list-style: none; }
.ax :where(button, input, textarea) { font: inherit; color: inherit; letter-spacing: inherit; }
.ax :where(button) { background: none; border: 0; padding: 0; cursor: pointer; text-align: inherit; }
.ax :where(input, textarea) { background: none; border: 0; padding: 0; outline: 0; min-width: 0; }
.ax :where(input, textarea)::placeholder { color: var(--x-faint); opacity: 1; }
.ax :where(a) { color: inherit; text-decoration: none; }
.ax :where(button, a, [tabindex]):focus-visible { outline: 2px solid var(--x-focus); outline-offset: 1px; }
.ax-card { background: var(--x-surface); border-radius: var(--x-rl); box-shadow: var(--x-shadow); }
.ax-num { font-variant-numeric: tabular-nums; }
.ax-muted { color: var(--x-muted); }
.ax-cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ax-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.ax-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: var(--x-r); font-weight: 500; white-space: nowrap; flex: none; color: var(--x-muted); transition: background-color .14s, color .14s, opacity .14s, transform .16s var(--x-ease); }
.ax .ax-btn { color: var(--x-muted); padding: 0 10px; }
.ax .ax-btn[data-square] { width: 28px; padding: 0; }
.ax .ax-btn:hover { background: var(--x-subtle); color: var(--x-ink); }
.ax .ax-btn[data-tone="secondary"] { background: var(--x-surface); color: var(--x-ink); box-shadow: var(--x-shadow); }
.ax .ax-btn[data-tone="secondary"]:hover { background: var(--x-subtle); }
.ax .ax-btn[data-tone="primary"] { background: var(--x-primary); color: var(--x-on-primary); }
.ax .ax-btn[data-tone="primary"]:hover { opacity: .88; }
.ax .ax-btn:active { transform: scale(.97); }
.ax .ax-btn:disabled, .ax .ax-btn[aria-disabled="true"] { opacity: .4; cursor: default; }
.ax-mark { display: inline-grid; place-items: center; flex: none; border-radius: 28%; font-weight: 600; line-height: 1; color: color-mix(in srgb, var(--tint) 68%, var(--x-ink)); background: color-mix(in srgb, var(--tint) 14%, transparent); overflow: hidden; }
.ax-mark > :is(svg, img) { width: 70%; height: 70%; }
.ax-kbd { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 4px; background: var(--x-subtle); color: var(--x-muted); font-size: 11px; line-height: 1; }
.ax-fold { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows .32s var(--x-ease), opacity .2s; }
.ax-fold > div { min-height: 0; overflow: hidden; }
.ax-fold[data-open] { grid-template-rows: 1fr; opacity: 1; }
.ax-shimmer { color: transparent; background: linear-gradient(90deg, var(--x-muted) 35%, var(--x-border2) 50%, var(--x-muted) 65%) 100% 0 / 300% 100%; -webkit-background-clip: text; background-clip: text; animation: ax-shimmer 1.8s linear infinite; }
.ax-pop { position: absolute; z-index: 40; background: var(--x-overlay); border-radius: var(--x-rl); box-shadow: var(--x-pop); animation: ax-pop .18s var(--x-ease); }
.ax-in { animation: ax-in .36s var(--x-ease) both; }
@keyframes ax-shimmer { to { background-position: 0 0; } }
@keyframes ax-pop { from { opacity: 0; transform: scale(.97) translateY(-3px); } }
@keyframes ax-in { from { opacity: 0; transform: translateY(6px); filter: blur(2px); } }
@keyframes ax-spin { to { transform: rotate(1turn); } }
@media (pointer: coarse) { .ax .ax-btn { height: 34px; } .ax .ax-btn[data-square] { width: 34px; } .ax :where(input, textarea) { font-size: 16px; } }
@media (prefers-reduced-motion: reduce) {
  .ax, .ax *, .ax *::before, .ax *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
  .ax-shimmer { color: var(--x-muted); background: none; }
}
`;
