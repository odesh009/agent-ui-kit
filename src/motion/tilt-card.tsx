"use client";
import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { cx, prefersReduced } from "../lib/core";

export type TiltCardProps = {
  children: ReactNode;
  /** Degrees */
  maxTilt?: number;
  glare?: boolean;
  scale?: number;
  /** px – smaller is more dramatic */
  perspective?: number;
  /** Set --ui-tc-radius to match your card's corners */
  className?: string;
};

export function TiltCard({ children, maxTilt = 10, glare = true, scale = 1.02, perspective = 900, className }: TiltCardProps) {
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch" || prefersReduced()) return;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = root.current;
      if (!el) return;
      // The wrapper stays flat, so its box doesn't move under the pointer
      const box = el.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
      const y = Math.min(1, Math.max(0, (clientY - box.top) / box.height));
      el.dataset.on = "";
      for (const [name, value] of [["--rx", `${(0.5 - y) * 2 * maxTilt}deg`], ["--ry", `${(x - 0.5) * 2 * maxTilt}deg`], ["--gx", `${x * 100}%`], ["--gy", `${y * 100}%`]]) el.style.setProperty(name, value);
    });
  };
  const leave = () => {
    cancelAnimationFrame(frame.current);
    const el = root.current;
    if (!el) return;
    delete el.dataset.on;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };
  return (
    <div ref={root} className={cx("ax-tilt", className)} style={{ "--scale": scale, perspective: `${perspective}px` } as CSSProperties} onPointerMove={move} onPointerLeave={leave} onPointerCancel={leave}>
      <style href="agentui-tilt" precedence="default">{css}</style>
      <div className="ax-tilt__card">{children}{glare && <span className="ax-tilt__glare" aria-hidden="true" />}</div>
    </div>
  );
}
const css = `.ax-tilt{--rx:0deg;--ry:0deg;--ui-tc-radius:16px;display:inline-block;max-width:100%}.ax-tilt__card{position:relative;border-radius:var(--ui-tc-radius);transform:rotateX(var(--rx)) rotateY(var(--ry));transition:transform .7s cubic-bezier(.34,1.56,.64,1),box-shadow .3s;box-shadow:0 2px 8px rgba(0,0,0,.08)}.ax-tilt[data-on] .ax-tilt__card{transform:rotateX(var(--rx)) rotateY(var(--ry)) scale(var(--scale));transition:transform .12s ease-out,box-shadow .3s;box-shadow:0 18px 40px -12px rgba(0,0,0,.28)}.ax-tilt:focus-within .ax-tilt__card{box-shadow:0 14px 32px -12px rgba(0,0,0,.25)}.ax-tilt__glare{position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .3s;background:radial-gradient(circle at var(--gx,50%) var(--gy,50%),rgba(255,255,255,.38),transparent 55%)}.ax-tilt[data-on] .ax-tilt__glare{opacity:1}@media(prefers-reduced-motion:reduce){.ax-tilt .ax-tilt__card{transform:none;transition:box-shadow .3s}.ax-tilt__glare{display:none}}`;
