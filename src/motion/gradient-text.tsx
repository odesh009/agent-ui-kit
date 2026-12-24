"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx, useInView } from "../lib/core";

export type GradientTextProps = {
  children: ReactNode;
  /** Start, end and up to two blob colors; replaces the dark-mode colors too */
  colors?: string[];
  /** Seconds per cycle; 0 stands still */
  speed?: number;
  /** Wipes the color in the first time it is seen */
  sweep?: boolean;
  as?: "span" | "h1" | "h2" | "p";
  className?: string;
};

export function GradientText({ children, colors, speed = 8, sweep = true, as: Tag = "span", className }: GradientTextProps) {
  const root = useRef<HTMLElement>(null);
  const inView = useInView(root, 0.6);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (inView) setSeen(true); }, [inView]);
  const own: Record<string, string> = colors?.length ? { "--g1": colors[0], "--g2": colors[1] ?? colors[0], "--g3": colors[2] ?? colors[0], "--g4": colors[3] ?? colors[1] ?? colors[0] } : {};
  return (
    <Tag ref={root as never} className={cx("ax-gt", className)} data-sweep={sweep || undefined} data-seen={seen || undefined} style={{ ...own, "--s": `${speed || 8}s`, "--play": speed > 0 && inView ? "running" : "paused" } as CSSProperties}>
      <style href="agentui-gt" precedence="default">{css}</style>
      {children}
      <span className="ax-gt__color" aria-hidden="true">{children}</span>
    </Tag>
  );
}
const css = `.ax-gt{--g1:#dd0674;--g2:#5e3ee0;--g3:#ff5fae;--g4:#7c5cff;position:relative;display:inline-block;margin:0}:where(.dark,[data-theme="dark"]) .ax-gt{--g1:#ff5fa8;--g2:#9d86ff;--g3:#ff9ccb;--g4:#b7a6ff}.ax-gt__color{position:absolute;inset:-.12em -.06em;padding:.12em .06em;pointer-events:none;user-select:none;color:transparent;background:radial-gradient(circle at 50% 50%,var(--g3),transparent 60%) 0 50%/70% 200% no-repeat,radial-gradient(circle at 50% 50%,var(--g4),transparent 60%) 100% 50%/70% 200% no-repeat,linear-gradient(95deg,var(--g1),var(--g2));-webkit-background-clip:text;background-clip:text;animation:ax-gt-flow var(--s) ease-in-out infinite alternate;animation-play-state:var(--play)}.ax-gt[data-sweep]>.ax-gt__color{clip-path:inset(0 100% 0 0);transition:clip-path 1.1s cubic-bezier(.22,1,.36,1)}.ax-gt[data-sweep][data-seen]>.ax-gt__color{clip-path:inset(0)}@keyframes ax-gt-flow{to{background-position:120% 20%,-20% 80%,0 0}}@media(prefers-reduced-motion:reduce){.ax-gt>.ax-gt__color{animation:none;transition:none;clip-path:none!important}}`;
