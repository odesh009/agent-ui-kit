"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { cx, useInView, useReducedMotion } from "../lib/core";

export type GradientFloorProps = {
  children?: ReactNode;
  /** From the crest down */
  colors?: [string, string, string];
  /** Seconds per morph loop; 0 keeps the shape still */
  speed?: number;
  className?: string;
};
const COLORS: [string, string, string] = ["#FF7700", "#FF0055", "#0073FF"];
/** A wavy hill; peaks and valleys trade places over one loop */
function hill(phase: number, flip: number) {
  let d = "M-100 400";
  for (let x = -100; x <= 1100; x += 50) d += ` L${x} ${(190 + Math.sin(x / 130 + flip) * 60 * Math.sin(phase + flip) + Math.sin(x / 290 + phase) * 38).toFixed(1)}`;
  return `${d} L1100 400Z`;
}

export function GradientFloor({ children, colors = COLORS, speed = 3, className }: GradientFloorProps) {
  const root = useRef<HTMLDivElement>(null);
  const inView = useInView(root);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!inView || reduced || speed <= 0) return;
    const paths = root.current!.querySelectorAll<SVGPathElement>(":scope > svg path");
    const groups = root.current!.querySelectorAll<SVGGElement>(":scope > svg g");
    let frame = 0;
    const loop = (now: number) => {
      const phase = ((now / 1000 / speed) % 1) * Math.PI * 2;
      paths.forEach((p, i) => p.setAttribute("d", hill(phase, i * Math.PI)));
      groups.forEach((g, i) => g.setAttribute("transform", `translate(${Math.sin(phase) * (i ? 18 : 30)} 0)`));
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [inView, reduced, speed]);
  const id = `ax-gf-${colors.join("").replace(/\W/g, "")}`;
  return (
    <div ref={root} className={cx("ax-gf", className)}>
      <style href="agentui-gf" precedence="default">{css}</style>
      <svg viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1">{colors.map((c, i) => <stop key={i} offset={0.2 + i * 0.35} stopColor={c} />)}</linearGradient></defs><g><path d={hill(1, 0)} fill={`url(#${id})`} /></g></svg>
      <svg viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true" data-light><g transform="translate(0 0)"><path d={hill(1, Math.PI)} fill="#fff" /></g></svg>
      <div className="ax-gf__content">{children}</div>
    </div>
  );
}
const css = `.ax-gf{--ui-gf-bg:#fafafa;position:relative;isolation:isolate;overflow:hidden;background:var(--ui-gf-bg)}:where(.dark,[data-theme="dark"]) .ax-gf{--ui-gf-bg:#111113}.ax-gf>svg{position:absolute;z-index:-1;left:-6%;bottom:-14%;width:112%;aspect-ratio:1000/400;max-height:95%;filter:blur(38px)}.ax-gf>svg[data-light]{bottom:-34%;opacity:.45;mix-blend-mode:plus-lighter}.ax-gf__content{position:relative;height:100%}`;
