"use client";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { Icon, Styles, cx, useInView } from "../lib/core";

export type ProjectFlowProps = {
  /** Light or dark cards */
  theme?: "light" | "dark";
  /** Accessible description of the scene */
  label?: string;
  className?: string;
};

/** A card on the 2312 × 1644 artboard, with the second it arrives at */
function Card({ x, y, w, at, drag, children }: { x: number; y: number; w: number; at: number; drag?: boolean; children: ReactNode }) {
  const u = (n: number) => `calc(var(--u) * ${n})`;
  return (
    <div className="ax-project-flow__card" data-drag={drag || undefined} style={{ left: u(x), top: u(y), width: u(w), "--at": `${at}s` } as CSSProperties}>
      {children}
      {drag && <svg className="ax-project-flow__hand" viewBox="0 0 32 32"><path d="M11.200 15.500V8.800a1.900 1.900 0 013.800 0v-1.500a1.900 1.900 0 013.800 0v1.600a1.900 1.900 0 013.800 0v2a1.850 1.850 0 013.700 0v7.700c0 5.200-3 8.900-8.200 8.900-4.200 0-6.200-1.900-8.300-5.200l-3.300-5.100c-.7-1.100-.4-2.300.5-2.900 1-.6 2.100-.3 2.900.6z" fill="#fff" stroke="#17181c" strokeWidth="1.700" strokeLinejoin="round" /><path d="M15 8.500v5.500M18.800 8.900V14M22.600 11v3.500" stroke="#17181c" strokeWidth="1.700" strokeLinecap="round" /></svg>}
    </div>
  );
}
const Face = ({ name, tone }: { name: string; tone: string }) => <span className="ax-project-flow__face" style={{ "--tone": tone } as CSSProperties}>{name}</span>;

const LINES: [d: string, at: number][] = [
  ["M560 330C700 330 640 560 800 560", 0.55], // client → task
  ["M1500 500C1610 500 1560 300 1680 300", 1.3], // task → notes
  ["M1500 640C1630 640 1560 980 1690 980", 2], // task → roles
  ["M980 760C980 980 520 900 520 1120", 2.85], // task → first subtask
  ["M1240 760V1180", 3.75], // task → second subtask
];

export function ProjectFlow({ theme = "light", label = "A client task branching into subtasks, notes and the roles assigned to it", className }: ProjectFlowProps) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useInView(root, 0.2), started = useRef(false);
  if (seen) started.current = true; // plays once, and goes on when it's scrolled away
  return (
    <div ref={root} className={cx("ax ax-project-flow", className)} role="img" aria-label={label} data-tone={theme} data-wait={!started.current || undefined}>
      <Styles id="project-flow" css={css} />
      <div className="ax-project-flow__stage" aria-hidden="true">
        <span className="ax-project-flow__dots" />
        <svg className="ax-project-flow__lines" viewBox="0 0 2312 1644">
          {LINES.map(([d, at]) => { const [, x, y] = /(\d+)[ V](\d+)$/.exec(d)!; return <g key={d} style={{ "--at": `${at}s` } as CSSProperties}><path d={d} pathLength={1} /><circle cx={/M(\d+)/.exec(d)![1]} cy={/M\d+ (\d+)/.exec(d)![1]} r="10" /><circle cx={x} cy={y} r="10" data-end /></g>; })}
        </svg>
        <Card x={90} y={190} w={470} at={0}>
          <small>Client</small>
          <div className="ax-project-flow__row"><span className="ax-project-flow__logo">N</span><span><strong>Northwind</strong><em>3 open projects</em></span></div>
        </Card>
        <Card x={800} y={340} w={700} at={0.9}>
          <div className="ax-project-flow__row"><small>Task</small><span className="ax-project-flow__chip" data-tone="amber">In progress</span></div>
          <h4>Launch the new website</h4>
          <p>New look, faster checkout and a home for the spring campaign.</p>
          <div className="ax-project-flow__bar"><i /></div>
          <div className="ax-project-flow__row"><em><Icon name="calendar" />Due 14 May</em><em><Icon name="check" />5 of 9</em></div>
        </Card>
        <Card x={1680} y={90} w={530} at={1.7}>
          <small>Notes</small>
          <p>“Keep the tone warm, and show real customers.”</p><p>Checkout has to work with one hand.</p>
          <em><Icon name="pencil" />Added after the kickoff</em>
        </Card>
        <Card x={1690} y={730} w={530} at={2.4}>
          <small>Roles</small>
          {[["AL", "Design", "Ada Lind", "#8b6cf6"], ["BK", "Build", "Ben Kaya", "#2b8cf0"], ["CM", "Copy", "Cleo Marsh", "#e0679c"]].map(([a, role, name, tone]) => <div key={a} className="ax-project-flow__row"><Face name={a} tone={tone} /><span><strong>{role}</strong><em>{name}</em></span></div>)}
        </Card>
        <Card x={210} y={1120} w={620} at={2.6} drag>
          <div className="ax-project-flow__row"><span className="ax-project-flow__chip" data-tone="green">Done</span><Face name="AL" tone="#8b6cf6" /></div>
          <h4>Homepage design</h4><em><Icon name="file" />4 files</em>
        </Card>
        <Card x={930} y={1180} w={620} at={3.5} drag>
          <div className="ax-project-flow__row"><span className="ax-project-flow__chip" data-tone="blue">Up next</span><Face name="BK" tone="#2b8cf0" /></div>
          <h4>Checkout flow</h4><em><Icon name="link" />2 linked tasks</em>
        </Card>
        <span className="ax-project-flow__fade" />
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-project-flow { --ui-pf-fade: transparent; --card: #fff; --text: #17181c; --soft: #6d717b; --line: #c9cdd6; --ring: rgba(20, 24, 40, .09); --fill: #f1f2f5; --drop: rgba(24, 30, 60, .2); container-type: inline-size; width: 100%; aspect-ratio: 2312 / 1644; user-select: none; } .ax-project-flow[data-tone="dark"] { --card: #1d1e23; --text: #f4f5f7; --soft: #9ea2ad; --line: #4a4d57; --ring: rgba(255, 255, 255, .11); --fill: #2a2c33; --drop: rgba(0, 0, 0, .5); }
.ax-project-flow__stage { --u: calc(100cqw / 2312); position: relative; width: 100%; height: 71.107cqw; overflow: hidden; color: var(--text); font-size: calc(var(--u) * 34); line-height: 1.400; } .ax-project-flow__dots { position: absolute; inset: 0; opacity: .55; background: radial-gradient(circle, var(--line) 12%, transparent 14%) 0 0 / calc(var(--u) * 46) calc(var(--u) * 46); } .ax-project-flow__fade { position: absolute; inset: 0; box-shadow: inset 0 0 calc(var(--u) * 70) calc(var(--u) * 20) var(--ui-pf-fade); }
.ax-project-flow__dots { -webkit-mask: radial-gradient(closest-side, #000 40%, transparent); mask: radial-gradient(closest-side, #000 40%, transparent); }
.ax-project-flow__lines { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; } .ax-project-flow__lines path { stroke: var(--line); stroke-width: 5; stroke-linecap: round; stroke-dasharray: 1 1; animation: ax-project-flow-draw .6s cubic-bezier(.5, 0, .2, 1) var(--at) backwards; } .ax-project-flow__lines circle { fill: var(--card); stroke: var(--line); stroke-width: 5; animation: ax-project-flow-dot .25s ease var(--at) backwards; } .ax-project-flow__lines [data-end] { animation-delay: calc(var(--at) + .5s); }
.ax-project-flow__card { position: absolute; display: flex; flex-direction: column; gap: calc(var(--u) * 20); padding: calc(var(--u) * 40); border-radius: calc(var(--u) * 44); background: var(--card); box-shadow: 0 0 0 max(.5px, calc(var(--u) * 2)) var(--ring), 0 calc(var(--u) * 30) calc(var(--u) * 70) calc(var(--u) * -28) var(--drop); animation: ax-project-flow-in .55s cubic-bezier(.2, .8, .2, 1) var(--at) backwards; } .ax-project-flow__card[data-drag] { animation: ax-project-flow-drag 1.150s linear var(--at) backwards; }
.ax-project-flow__card small { font-size: calc(var(--u) * 30); font-weight: 500; color: var(--soft); } .ax-project-flow__card h4 { margin: 0; font-size: calc(var(--u) * 48); line-height: 1.200; font-weight: 600; letter-spacing: -.015em; } .ax-project-flow__card p { margin: 0; color: var(--soft); } .ax-project-flow__card strong { font-weight: 600; } .ax-project-flow__card em { display: flex; align-items: center; gap: calc(var(--u) * 12); font-style: normal; font-size: calc(var(--u) * 30); color: var(--soft); } .ax-project-flow__card em svg { width: calc(var(--u) * 32); height: calc(var(--u) * 32); }
.ax-project-flow__row { display: flex; align-items: center; justify-content: space-between; gap: calc(var(--u) * 22); } .ax-project-flow__row > span:nth-child(2):not([class]) { flex: 1; } .ax-project-flow__logo, .ax-project-flow__face { display: grid; place-items: center; flex: none; width: calc(var(--u) * 84); height: calc(var(--u) * 84); border-radius: calc(var(--u) * 24); background: #12805c; color: #fff; font-size: calc(var(--u) * 44); font-weight: 700; } .ax-project-flow__face { width: calc(var(--u) * 68); height: calc(var(--u) * 68); border-radius: 50%; background: var(--tone); font-size: calc(var(--u) * 26); font-weight: 600; }
.ax-project-flow__chip { --c: #b06a00; padding: calc(var(--u) * 7) calc(var(--u) * 20); border-radius: calc(var(--u) * 30); font-size: calc(var(--u) * 28); font-weight: 500; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); } .ax-project-flow__chip[data-tone="green"] { --c: #14804f; } .ax-project-flow__chip[data-tone="blue"] { --c: #1f66e0; } .ax-project-flow[data-tone="dark"] .ax-project-flow__chip { --c: #f0b050; } .ax-project-flow[data-tone="dark"] [data-tone="green"] { --c: #4cc78c; } .ax-project-flow[data-tone="dark"] [data-tone="blue"] { --c: #78a9ff; }
.ax-project-flow__bar { height: calc(var(--u) * 14); border-radius: calc(var(--u) * 7); background: var(--fill); } .ax-project-flow__bar i { display: block; width: 56%; height: 100%; border-radius: inherit; background: #2b8cf0; animation: ax-project-flow-bar .8s ease 1.300s backwards; }
.ax-project-flow__hand { position: absolute; left: 58%; top: 62%; width: calc(var(--u) * 150); height: calc(var(--u) * 150); opacity: 0; filter: drop-shadow(0 calc(var(--u) * 6) calc(var(--u) * 10) rgba(0, 0, 0, .28)); animation: ax-project-flow-hand 1.700s ease var(--at) backwards; }
.ax-project-flow[data-wait] .ax-project-flow__stage * { animation-play-state: paused; }
@keyframes ax-project-flow-in { from { opacity: 0; transform: translateY(calc(var(--u) * 46)) scale(.95); filter: blur(4px); } }
@keyframes ax-project-flow-drag { from { opacity: 0; transform: translate(calc(var(--u) * 420), calc(var(--u) * 420)) rotate(9deg) scale(1.050); animation-timing-function: cubic-bezier(.3, .1, .2, 1); } 14% { opacity: 1; } 68% { opacity: 1; transform: translate(0, calc(var(--u) * -14)) rotate(2deg) scale(1.040); animation-timing-function: ease-in; } 80% { transform: translateY(calc(var(--u) * 12)) scale(.985); animation-timing-function: ease-out; } 91% { transform: translateY(calc(var(--u) * -5)) scale(1.006); animation-timing-function: ease-in-out; } to { transform: none; } }
@keyframes ax-project-flow-hand { from { opacity: 0; } 8%, 52% { opacity: 1; transform: none; } to { opacity: 0; transform: translate(60%, 60%) scale(1.100); } }
@keyframes ax-project-flow-draw { from { stroke-dashoffset: 1; opacity: 0; } 5% { opacity: 1; } }
@keyframes ax-project-flow-dot { from { opacity: 0; } }
@keyframes ax-project-flow-bar { from { width: 0; } }
@media (prefers-reduced-motion: reduce) { .ax-project-flow .ax-project-flow__stage * { animation: none !important; } }
`;
