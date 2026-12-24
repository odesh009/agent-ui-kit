"use client";
import { type ReactNode } from "react";
import { Styles, cx } from "../lib/core";

export type OutreachBranchesProps = {
  /** Accessible description of the illustration */
  label?: string;
  className?: string;
};

/* Brand marks on a 24 × 24 grid; Notion from Simple Icons (CC0) */
const Gmail = <><path d="M2 7v11.200c0 .7.600 1.300 1.300 1.300h3.200V11z" fill="#4285f4" /><path d="M17.500 11v8.500h3.200c.7 0 1.300-.6 1.300-1.300V7z" fill="#34a853" /><path d="M6.500 11V5.300L12 9.400l5.500-4.100V11L12 15.100z" fill="#ea4335" /><path d="M2 6.700V7l4.500 4V5.300l-.9-.7C4.100 3.500 2 4.600 2 6.700z" fill="#c5221f" /><path d="M22 6.700V7l-4.500 4V5.300l.9-.7c1.500-1.100 3.600 0 3.600 2.100z" fill="#fbbc04" /></>;
const Slack = <>{([["#36c5f0", 1, 7], ["#2eb67d", 13, 1], ["#ecb22e", 13, 13], ["#e01e5a", 7, 13]] as const).map(([fill, x, y], i) => <rect key={fill} x={x} y={y} width={i % 2 ? 4 : 10} height={i % 2 ? 10 : 4} rx="2" fill={fill} />)}<path d="M9 1a2 2 0 100 4h2V3a2 2 0 00-2-2z" fill="#36c5f0" /><path d="M23 9a2 2 0 10-4 0v2h2a2 2 0 002-2z" fill="#2eb67d" /><path d="M15 23a2 2 0 100-4h-2v2c0 1.100.900 2 2 2z" fill="#ecb22e" /><path d="M1 15a2 2 0 104 0v-2H3a2 2 0 00-2 2z" fill="#e01e5a" /></>;
const Notion = <path fill="currentColor" d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />;

const CHANNELS: { x: number; color: string; logo: ReactNode }[] = [{ x: 62, color: "#ea4335", logo: Gmail }, { x: 160, color: "#36b37e", logo: Slack }, { x: 258, color: "#6b7cff", logo: Notion }];
const branch = (x: number) => (x === 160 ? "M160 0V150" : `M160 0V56C160 ${x < 160 ? "96 62 76 62" : "96 258 76 258"} 120V150`);

export function OutreachBranches({ label = "Lines branching out to Gmail, Slack and Notion with colored pulses flowing down", className }: OutreachBranchesProps) {
  return (
    <div className={cx("ax ax-outreach-branches", className)} role="img" aria-label={label}>
      <Styles id="outreach-branches" css={css} />
      <svg viewBox="0 0 320 240" aria-hidden="true">
        {CHANNELS.map((c) => <path key={c.x} d={branch(c.x)} className="ax-outreach-branches__line" />)}
        {CHANNELS.map((c, i) => <path key={c.x} d={branch(c.x)} pathLength={100} stroke={c.color} className="ax-outreach-branches__pulse" style={{ animationDelay: `${i}s` }} />)}
        {CHANNELS.map((c) => (
          <g key={c.x} transform={`translate(${c.x - 30} 150)`}>
            <rect className="ax-outreach-branches__tile" width="60" height="60" rx="16" />
            <g transform="translate(16 16) scale(1.166)">{c.logo}</g>
          </g>
        ))}
      </svg>
    </div>
  );
}

const css = /* css */ `
.ax-outreach-branches { width: 100%; aspect-ratio: 3 / 2; } .ax-outreach-branches svg { display: block; width: 100%; height: 100%; overflow: visible; }
.ax-outreach-branches path[class] { fill: none; stroke-width: 1.500; stroke-linecap: round; } .ax-outreach-branches__line { stroke: var(--x-border2); }
.ax-outreach-branches .ax-outreach-branches__pulse { stroke-width: 2.500; stroke-dasharray: 14 200; stroke-dashoffset: 15; opacity: 0; animation: ax-outreach-branches-flow 3s cubic-bezier(.45, .1, .6, 1) infinite; }
.ax-outreach-branches__tile { fill: var(--x-surface); stroke: var(--x-border); filter: drop-shadow(0 5px 10px rgba(20, 24, 60, .1)); }
@keyframes ax-outreach-branches-flow { 0% { stroke-dashoffset: 15; opacity: 1; } 48% { opacity: 1; } 55%, to { stroke-dashoffset: -100; opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ax-outreach-branches .ax-outreach-branches__pulse { display: none; } }
`;
