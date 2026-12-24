"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx, prefersReduced } from "../lib/core";

export type BlurCrossfadeProps = {
  /** Changing it starts the swap */
  id: string | number;
  children: ReactNode;
  duration?: number;
  blur?: number;
  /** Which sides glide to the new size */
  morph?: "height" | "both" | "none";
  as?: "div" | "span";
  className?: string;
};

export function BlurCrossfade({ id, children, duration = 420, blur = 10, morph = "height", as: Tag = "div", className }: BlurCrossfadeProps) {
  const box = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState<{ id: string | number; node: ReactNode } | null>(null);
  const [now, setNow] = useState(id);
  const before = useRef(children);
  const size = useRef<{ width: number; height: number } | null>(null);
  if (now !== id) { setNow(id); setLeaving(prefersReduced() ? null : { id: now, node: before.current }); }
  const shown = useRef(id);

  useLayoutEffect(() => {
    before.current = children;
    const el = box.current!;
    const from = size.current;
    const { width, height } = current.current!.getBoundingClientRect();
    size.current = { width, height };
    if (shown.current === id) return;
    shown.current = id;
    if (!from || morph === "none" || prefersReduced() || !el.animate) return;
    const frame = (s: { width: number; height: number }) => ({ height: `${s.height}px`, overflow: "clip", ...(morph === "both" ? { width: `${s.width}px` } : {}) });
    el.animate([frame(from), frame({ width, height })], { duration, easing: "cubic-bezier(.22,1,.36,1)" });
  });
  useLayoutEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), duration);
    return () => clearTimeout(timer);
  }, [leaving, duration]);

  return (
    <Tag ref={box as never} className={cx("ax-bc", className)} data-morph={morph} style={{ "--ms": `${duration}ms`, "--blur": `${blur}px` } as CSSProperties}>
      <style href="agentui-bc" precedence="default">{css}</style>
      {leaving && <Tag key={`out-${leaving.id}`} className="ax-bc__out" aria-hidden="true" inert>{leaving.node}</Tag>}
      <Tag key={`in-${id}`} ref={current as never} className={leaving ? "ax-bc__in" : undefined} data-item>{children}</Tag>
    </Tag>
  );
}
const css = `.ax-bc{position:relative;display:block}span.ax-bc{display:inline-block;vertical-align:bottom}.ax-bc[data-morph="both"]{display:inline-block}.ax-bc>*{display:block}.ax-bc[data-morph="both"]>[data-item]{width:max-content;max-width:100%}.ax-bc__out{position:absolute;inset:0 auto auto 0;width:100%;pointer-events:none;animation:ax-bc-out calc(var(--ms)*.7) ease both}.ax-bc[data-morph="both"]>.ax-bc__out{width:max-content}.ax-bc__in{animation:ax-bc-in var(--ms) ease both}@keyframes ax-bc-out{to{opacity:0;filter:blur(var(--blur));transform:scale(1.02)}}@keyframes ax-bc-in{from{opacity:0;filter:blur(var(--blur));transform:scale(.98)}}@media(prefers-reduced-motion:reduce){.ax-bc__in{animation:none}}`;
