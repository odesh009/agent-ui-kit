"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Icon, Styles, cx, useLatest } from "../lib/core";

export type ToastId = string | number;
export type ToastKind = "default" | "success" | "error" | "info" | "loading";
export type ToastOptions = {
  /** An existing id updates that toast in place */
  id?: ToastId;
  description?: ReactNode;
  /** Closes the toast unless onClick calls event.preventDefault() */
  action?: { label: string; onClick: (event: MouseEvent) => void };
  /** ms; Infinity keeps it open */
  duration?: number;
  icon?: ReactNode;
  /** Only for the Toaster with this id */
  toaster?: string;
  onDismiss?: () => void;
};
type Item = ToastOptions & { id: ToastId; title: ReactNode; kind: ToastKind; version: number; leaving?: boolean };
type Message<A> = ReactNode | { title: ReactNode; description?: ReactNode } | ((value: A) => ReactNode | { title: ReactNode; description?: ReactNode });

/* ---------- Store: works from anywhere, no context needed ---------- */

let items: Item[] = [];
let counter = 0;
const EMPTY: Item[] = [];
const listeners = new Set<() => void>();
const publish = (next: Item[]) => { items = next; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

function show(kind: ToastKind, title: ReactNode, options: ToastOptions = {}): ToastId {
  const id = options.id ?? `toast-${++counter}`;
  const old = items.find((t) => t.id === id);
  const item: Item = { ...old, ...options, id, title, kind, version: (old?.version ?? 0) + 1, leaving: false };
  publish(old ? items.map((t) => (t.id === id ? item : t)) : [...items, item]);
  return id;
}
function dismiss(id?: ToastId) {
  const gone = items.filter((t) => !t.leaving && (id === undefined || t.id === id));
  if (!gone.length) return;
  publish(items.map((t) => (gone.includes(t) ? { ...t, leaving: true } : t)));
  gone.forEach((t) => t.onDismiss?.());
  setTimeout(() => publish(items.filter((t) => !(t.leaving && gone.some((g) => g.id === t.id)))), 220);
}
const read = <A,>(message: Message<A>, value: A) => {
  const m = typeof message === "function" ? message(value) : message;
  return m && typeof m === "object" && "title" in m ? m : { title: m as ReactNode, description: undefined };
};
function promise<T>(work: Promise<T> | (() => Promise<T>), messages: { loading: Message<void>; success: Message<T>; error: Message<unknown> }, options: ToastOptions = {}) {
  const first = read(messages.loading, undefined);
  const id = show("loading", first.title, { ...options, description: first.description });
  const finish = (kind: ToastKind, m: { title: ReactNode; description?: ReactNode }) => {
    // Closed while it ran: the result still matters, but don't bring back what someone dismissed
    if (items.some((t) => t.id === id && !t.leaving)) show(kind, m.title, { ...options, id, description: m.description });
  };
  const running = typeof work === "function" ? work() : work;
  running.then((value) => finish("success", read(messages.success, value)), (error) => finish("error", read(messages.error, error)));
  return running;
}
type Show = (title: ReactNode, options?: ToastOptions) => ToastId;
export const toast: Show & { success: Show; error: Show; info: Show; loading: Show; promise: typeof promise; dismiss: typeof dismiss } = Object.assign(
  ((title, options) => show("default", title, options)) as Show,
  { success: ((t, o) => show("success", t, o)) as Show, error: ((t, o) => show("error", t, o)) as Show, info: ((t, o) => show("info", t, o)) as Show, loading: ((t, o) => show("loading", t, o)) as Show, promise, dismiss },
);

/* ---------- Toaster ---------- */

export type ToasterProps = {
  position?: "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
  /** Inside the nearest positioned ancestor instead of the viewport */
  inline?: boolean;
  id?: string;
  duration?: number;
  visibleToasts?: number;
  expand?: boolean;
  offset?: number;
  gap?: number;
  hotkey?: string | null;
  hairline?: boolean;
  closeButton?: boolean;
  label?: string;
  className?: string;
};

export function Toaster({ position = "bottom-right", inline = false, id, duration = 4000, visibleToasts = 3, expand = false, offset = inline ? 20 : 24, gap = 10, hotkey = "F8", hairline = true, closeButton = true, label = "Notifications", className }: ToasterProps) {
  const store = useSyncExternalStore(subscribe, () => items, () => EMPTY);
  const mine = store.filter((t) => t.toaster === id);
  const live = mine.filter((t) => !t.leaving);
  // The oldest come first; the rest wait until there is room
  const shown = new Set(live.slice(0, Math.max(1, visibleToasts)).map((t) => t.id));
  const stack = mine.filter((t) => t.leaving || shown.has(t.id)).reverse();
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const root = useRef<HTMLElement>(null);
  const before = useRef<HTMLElement | null>(null);
  const fanned = expand || hover || focus;
  const newest = [...live].reverse().find((t) => shown.has(t.id));

  useEffect(() => {
    const change = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
  const latest = useLatest(newest?.id);
  useEffect(() => {
    if (!hotkey) return;
    const key = (e: KeyboardEvent) => { if ((e.key === hotkey || e.code === hotkey) && latest.current !== undefined) { e.preventDefault(); focusToast(latest.current); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [hotkey]);
  useEffect(() => { if (!live.length) { setHover(false); setFocus(false); } }, [live.length]);
  const focusToast = (toastId: ToastId) => root.current?.querySelector<HTMLElement>(`[data-toast="${CSS.escape(String(toastId))}"]`)?.focus();
  const measure = useCallback((toastId: ToastId, height: number) => setHeights((h) => (h[toastId] === height ? h : { ...h, [toastId]: height })), []);

  const close = (toastId: ToastId) => {
    const inside = root.current?.contains(document.activeElement);
    const next = stack.find((t) => t.id !== toastId && !t.leaving);
    dismiss(toastId);
    if (!inside) return;
    if (next) focusToast(next.id); else before.current?.focus();
  };

  let y = 0;
  let depth = 0;
  const front = stack.find((t) => !t.leaving);
  const placed = stack.map((t) => {
    const place = { depth, y };
    if (!t.leaving) { depth++; y += (heights[t.id] ?? 56) + gap; }
    return [t, place] as const;
  });
  const last = store.filter((t) => t.toaster === id && !t.leaving).at(-1);

  return (
    <section ref={root} tabIndex={-1} aria-label={hotkey ? `${label} (${hotkey})` : label} className={cx("ax ax-toaster", className)} data-position={position} data-inline={inline || undefined} data-fanned={fanned || undefined}
      style={{ "--offset": `${offset}px`, "--front": `${(front && heights[front.id]) ?? 56}px`, height: live.length ? (fanned ? y - gap : (front && heights[front.id]) ?? 56) : 0 } as CSSProperties}
      onPointerEnter={() => setHover(true)} onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
      onFocus={(e) => { if (!focus) { before.current = e.relatedTarget as HTMLElement | null; setFocus(true); } }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false); }}
      onKeyDown={(e) => { if (e.key !== "Escape") return; e.stopPropagation(); const el = (e.target as HTMLElement).closest<HTMLElement>("[data-toast]"); const t = stack.find((x) => String(x.id) === el?.dataset.toast) ?? newest; if (t) close(t.id); }}>
      <Styles id="toaster" css={css} />
      {placed.map(([t, place]) => (
        <Toast key={t.id} item={t} {...place} fanned={fanned} paused={fanned && !expand || hover || focus || hidden} duration={t.duration ?? (t.kind === "loading" ? Infinity : duration)} hairline={hairline} closeButton={closeButton} top={position.startsWith("top")} measure={measure} close={close} />
      ))}
      <span className="ax-sr" role="status">{last && last.kind !== "error" && <>{last.title} {last.description}</>}</span>
      <span className="ax-sr" role="alert">{last?.kind === "error" && <>{last.title} {last.description}</>}</span>
    </section>
  );
}

type ToastProps = { item: Item; depth: number; y: number; fanned: boolean; paused: boolean; duration: number; hairline: boolean; closeButton: boolean; top: boolean; measure: (id: ToastId, h: number) => void; close: (id: ToastId) => void };
function Toast({ item, depth, y, fanned, paused, duration, hairline, closeButton, top, measure, close }: ToastProps) {
  const [entered, setEntered] = useState(false);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const left = useRef(duration);
  const closing = useLatest(close);
  const timed = Number.isFinite(duration);

  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const report = () => measure(item.id, el.offsetHeight);
    report();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [item.id, measure]);
  useEffect(() => { const f = requestAnimationFrame(() => setEntered(true)); return () => cancelAnimationFrame(f); }, []);

  // An update restarts the timer; a pause keeps what is left
  useEffect(() => { left.current = duration; }, [item.version, duration]);
  useEffect(() => {
    if (paused || item.leaving || !timed) return;
    const start = Date.now();
    const timer = setTimeout(() => closing.current(item.id), left.current);
    return () => { clearTimeout(timer); left.current = Math.max(0, left.current - (Date.now() - start)); };
  }, [paused, item.leaving, item.version, item.id, timed, duration]);

  const move = (e: PointerEvent) => {
    if (!from.current) return;
    const dx = e.clientX - from.current.x;
    const dy = (e.clientY - from.current.y) * (top ? -1 : 1);
    // Sideways or toward the edge dismisses; away from it only gives a little
    setDrag(Math.abs(dx) > Math.abs(dy) ? { x: dx, y: 0 } : { x: 0, y: (dy > 0 ? dy : dy / 8) * (top ? -1 : 1) });
  };
  const end = () => {
    from.current = null;
    if (drag && (Math.abs(drag.x) > 90 || (top ? -drag.y : drag.y) > 45)) close(item.id);
    else setDrag(null);
  };
  const dir = top ? 1 : -1;
  const behind = !fanned && depth > 0;
  const lift = fanned ? dir * y : dir * depth * 9;
  const style = {
    zIndex: 100 - depth,
    transform: !entered ? `translateY(${-dir * 70}%)` : `translate(${drag?.x ?? 0}px, ${lift + (drag?.y ?? 0)}px) scale(${behind ? 1 - depth * 0.045 : 1})`,
    opacity: !entered || item.leaving ? 0 : 1,
    height: behind ? "var(--front)" : undefined,
    transition: from.current ? "none" : undefined,
    transformOrigin: top ? "top" : "bottom",
  } as CSSProperties;

  return (
    <div className="ax-toast" data-toast={item.id} data-kind={item.kind} data-behind={behind || undefined} data-leaving={item.leaving || undefined} tabIndex={behind || item.leaving ? -1 : 0} role="group" aria-label={typeof item.title === "string" ? item.title : "Notification"} inert={item.leaving}
      style={style}
      onPointerDown={(e) => { if (e.button || (e.target as HTMLElement).closest("button, a")) return; from.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture?.(e.pointerId); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <div ref={body} className="ax-toast__body">
        {(item.icon ?? item.kind !== "default") && <span className="ax-toast__icon" aria-hidden="true">{item.icon ?? <Status kind={item.kind} />}</span>}
        <div className="ax-toast__text" key={item.version}><b>{item.title}</b>{item.description && <span>{item.description}</span>}</div>
        {item.action && <button type="button" className="ax-btn" data-tone="secondary" onClick={(e) => { item.action!.onClick(e); if (!e.defaultPrevented) close(item.id); }}>{item.action.label}</button>}
        {closeButton && <button type="button" className="ax-toast__close" aria-label={`Close${typeof item.title === "string" ? `: ${item.title}` : ""}`} onClick={() => close(item.id)}><Icon name="close" size={12} /></button>}
      </div>
      {hairline && timed && !item.leaving && <i key={item.version} className="ax-toast__line" style={{ animationDuration: `${duration}ms`, animationPlayState: paused ? "paused" : "running" }} />}
    </div>
  );
}

const Status = ({ kind }: { kind: ToastKind }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="10" cy="10" r="8" pathLength="100" strokeDasharray={kind === "loading" ? "28 100" : "100 0"} />
    {kind === "success" && <path className="ax-toast__draw" pathLength="1" d="M6.500 10.300l2.400 2.400 4.700-5" />}
    {kind === "error" && <path className="ax-toast__draw" pathLength="1" d="M7.300 7.300l5.400 5.400M12.700 7.300l-5.400 5.400" />}
    {kind === "info" && <path d="M10 9v4.500M10 6.500v.01" />}
  </svg>
);

const css = /* css */ `
.ax-toaster { position: fixed; z-index: 1000; width: 356px; outline: 0; } .ax-toaster[data-inline] { position: absolute; max-width: calc(100% - 2 * var(--offset)); }
.ax-toaster[data-position^="bottom"] { bottom: var(--offset); } .ax-toaster[data-position^="top"] { top: var(--offset); }
.ax-toaster[data-position$="right"] { right: var(--offset); } .ax-toaster[data-position$="left"] { left: var(--offset); } .ax-toaster[data-position$="center"] { left: 50%; translate: -50% 0; }
.ax-toast { position: absolute; left: 0; right: 0; overflow: hidden; border-radius: var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-pop); touch-action: none; user-select: none; transition: transform .4s var(--x-ease), opacity .25s, height .3s var(--x-ease); }
[data-position^="bottom"] > .ax-toast { bottom: 0; } [data-position^="top"] > .ax-toast { top: 0; }
.ax-toast[data-leaving] { transition-duration: .2s; }
.ax-toast__body { position: relative; display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 11px 14px; } .ax-toast[data-behind] .ax-toast__body { opacity: 0; }
.ax-toast__icon { display: grid; color: var(--x-muted); flex: none; } [data-kind="success"] .ax-toast__icon { color: var(--x-green); } [data-kind="error"] .ax-toast__icon { color: var(--x-red); } [data-kind="info"] .ax-toast__icon { color: var(--x-blue); }
[data-kind="loading"] .ax-toast__icon svg { animation: ax-turn .9s linear infinite; } @keyframes ax-turn { to { transform: rotate(1turn); } }
.ax-toast__icon circle { transition: stroke-dasharray .4s var(--x-ease); } .ax-toast__draw { stroke-dasharray: 1; animation: ax-draw .4s .15s var(--x-ease) both; } @keyframes ax-draw { from { stroke-dashoffset: 1; opacity: 0; } }
.ax-toast__text { flex: 1; min-width: 0; display: grid; line-height: 18px; overflow-wrap: anywhere; animation: ax-fade .3s ease; } @keyframes ax-fade { from { opacity: 0; filter: blur(2px); } }
.ax-toast__text b { font-weight: 500; } .ax-toast__text span { color: var(--x-muted); font-size: 12px; }
.ax-toast__close { position: relative; display: grid; place-items: center; width: 20px; height: 20px; flex: none; margin-right: -4px; border-radius: 50%; color: var(--x-faint); opacity: 0; transition: opacity .15s; } .ax-toast__close::after { content: ""; position: absolute; inset: -8px; } .ax-toast__close:hover { background: var(--x-subtle); color: var(--x-ink); } .ax-toast:is(:hover, :focus-within, :focus) .ax-toast__close { opacity: 1; }
.ax-toast__line { position: absolute; left: 0; right: 0; bottom: 0; height: 1px; background: var(--x-border2); transform-origin: left; animation: ax-run linear forwards; } @keyframes ax-run { to { transform: scaleX(0); } }
@media (max-width: 600px) { .ax-toaster:not([data-inline]) { left: 12px; right: 12px; width: auto; translate: none; } .ax-toaster:not([data-inline])[data-position^="bottom"] { bottom: calc(12px + env(safe-area-inset-bottom)); } }
@media (pointer: coarse) { .ax-toast__close { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .ax-toast__line { display: none; } .ax [data-kind="loading"] .ax-toast__icon svg { animation: ax-turn .9s linear infinite !important; } }
`;
