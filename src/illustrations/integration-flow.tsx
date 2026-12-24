"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Styles, cx, useInView, useReducedMotion } from "../lib/core";

export type IntegrationFlowItem = {
  name: string;
  /** Fills a 64 × 64 box */
  icon: ReactNode;
  /** The text on the pill, when it's not the name */
  title?: string;
  /** A one-color logo: it turns black in the centre */
  mono?: boolean;
};
export type IntegrationFlowProps = {
  /** Integrations that rotate through the pills – 5 or more look best */
  items?: IntegrationFlowItem[];
  /** Accessible description of the scene */
  label?: string;
  className?: string;
};

const logo = (children: ReactNode) => <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none">{children}</svg>;
/* Simplified brand marks on a 24 × 24 grid */
const ITEMS: IntegrationFlowItem[] = [
  { name: "Okta", mono: true, icon: logo(<circle cx="12" cy="12" r="7.500" stroke="currentColor" strokeWidth="6" />) },
  { name: "Snowflake", icon: logo(<g stroke="#29b5e8" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round">{[0, 60, 120, 180, 240, 300].map((a) => <path key={a} transform={`rotate(${a} 12 12)`} d="M12 9.200V2M8.600 3.400L12 6.400l3.400-3" />)}</g>) },
  { name: "Slack", icon: logo([["#36c5f0", 0], ["#2eb67d", 90], ["#ecb22e", 180], ["#e01e5a", 270]].map(([fill, a]) => <g key={a} fill={fill as string} transform={`rotate(${a} 12 12)`}><rect x="1" y="6.700" width="10" height="4.200" rx="2.100" /><path d="M8.900 1.200a2.100 2.100 0 000 4.200H11V3.300a2.100 2.100 0 00-2.100-2.100z" /></g>)) },
  { name: "ClickUp", icon: logo(<g strokeWidth="4" strokeLinecap="butt"><path d="M3.500 16.200c2.300 3 5.200 4.600 8.500 4.600s6.200-1.600 8.500-4.600" stroke="#8930fd" /><path d="M4.200 10.600L12 3.900l7.800 6.700" stroke="#ff02f0" /></g>) },
  { name: "Zendesk", mono: true, icon: logo(<g fill="currentColor"><path d="M11 8v12H1zM11 4a5 5 0 01-10 0zM13 20a5 5 0 0110 0zM13 16V4h10z" /></g>) },
];
const RADIUS = 1250, TURN = 15.5, HOLD = 4600;

export function IntegrationFlow({ items = ITEMS, label = "Integrations like Slack, Okta and Snowflake rotating past and sending their data to an analysis hub", className }: IntegrationFlowProps) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useInView(root), reduced = useReducedMotion();
  const list = items.length ? items : ITEMS, n = list.length;
  const [step, setStep] = useState(2);
  useEffect(() => {
    if (!seen || reduced) return;
    const timer = setInterval(() => setStep((s) => s + 1), HOLD);
    return () => clearInterval(timer);
  }, [seen, reduced]);

  return (
    <div ref={root} className={cx("ax ax-integration-flow", className)} role="img" aria-label={label} data-still={reduced || undefined}>
      <Styles id="integration-flow" css={css} />
      <div className="ax-integration-flow__stage" aria-hidden="true">
        <div className="ax-integration-flow__blobs"><i /><i /><i /><i /></div>
        <svg viewBox="0 0 2400 1490">
          <defs><linearGradient id="ax-integration-flow-beam" gradientUnits="userSpaceOnUse" x1="1080" y1="0" x2="1560" y2="0"><stop stopColor="#fff" stopOpacity=".25" /><stop offset="1" stopColor="#fff" /></linearGradient></defs>
          <circle className="ax-integration-flow__arc" cx="-440" cy="745" r={RADIUS} />
          <g key={step} className="ax-integration-flow__beam">{["M1090 745H1560", "M1090 715C1260 715 1330 610 1560 610", "M1090 775C1260 775 1330 880 1560 880"].map((d, i) => <g key={d}><path d={d} data-track /><path d={d} pathLength={1} data-glow /><path d={d} pathLength={1} style={{ animationDelay: `${1.4 + i * 0.07}s` }} /></g>)}</g>
        </svg>
        {/* Seven places on the arc; the outer two are hidden, that's where pills enter and leave */}
        {[-3, -2, -1, 0, 1, 2, 3].map((slot) => {
          const at = step + slot, item = list[((at % n) + n) % n], angle = slot * TURN;
          return (
            <div key={at} className="ax-integration-flow__slot" data-slot={Math.abs(slot)} data-mono={item.mono || undefined} style={{ transform: `rotate(${angle}deg) translateX(calc(var(--u) * ${RADIUS})) rotate(${-angle}deg)` } as CSSProperties}>
              <div className="ax-integration-flow__pill"><span className="ax-integration-flow__icon">{item.icon}</span><span className="ax-cut">{item.title ?? item.name}</span></div>
            </div>
          );
        })}
        <div key={step} className="ax-integration-flow__hub">
          <div><span className="ax-integration-flow__spark"><i /><i /><i /></span>Data Analysis</div>
          <svg viewBox="0 0 560 260"><path d="M0 214C60 204 84 150 140 158S224 214 280 170 366 60 420 84 510 60 560 18V260H0z" data-area /><path d="M0 214C60 204 84 150 140 158S224 214 280 170 366 60 420 84 510 60 560 18" data-track /><path d="M0 214C60 204 84 150 140 158S224 214 280 170 366 60 420 84 510 60 560 18" pathLength={1} /><circle cx="552" cy="25" r="11" /></svg>
          <div className="ax-integration-flow__rows">{[78, 54, 66].map((w) => <i key={w} style={{ "--w": `${w}%` } as CSSProperties} />)}</div>
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-integration-flow { --ui-if-bg: #f4694c; --ui-if-fade: #fafafa; --hot: #ffb27a; --deep: #e2405a; container-type: inline-size; width: 100%; aspect-ratio: 2400 / 1490; overflow: hidden; background: var(--ui-if-bg); user-select: none; } :where(.dark, [data-theme="dark"]) .ax-integration-flow { --ui-if-bg: #a83a2c; --ui-if-fade: #111113; --hot: #d9743f; --deep: #7e1f3f; }
.ax-integration-flow__stage { --u: calc(100cqw / 2400); position: relative; width: 100%; height: 62.084cqw; color: #fff; isolation: isolate; } .ax-integration-flow__stage::after { content: ""; position: absolute; inset: auto -1px -1px; height: 24%; background: linear-gradient(transparent, var(--ui-if-fade)); }
.ax-integration-flow__blobs { position: absolute; inset: 0; z-index: -1; filter: blur(5cqw); } .ax-integration-flow__blobs i { position: absolute; width: 60%; height: 76%; border-radius: 50%; background: var(--hot); animation: ax-integration-flow-drift 16s ease-in-out infinite alternate; } .ax-integration-flow__blobs i:nth-child(1) { left: -16%; top: -26%; } .ax-integration-flow__blobs i:nth-child(2) { right: -12%; top: -34%; background: var(--deep); animation-direction: alternate-reverse; } .ax-integration-flow__blobs i:nth-child(3) { left: 24%; bottom: -30%; background: var(--deep); opacity: .7; } .ax-integration-flow__blobs i:nth-child(4) { right: -8%; bottom: -14%; animation-direction: alternate-reverse; }
.ax-integration-flow__stage > svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; } .ax-integration-flow__arc { stroke: rgba(255, 255, 255, .5); stroke-width: 3; stroke-dasharray: 12 16; }
.ax-integration-flow__beam path { stroke: url(#ax-integration-flow-beam); stroke-width: 7; stroke-linecap: round; stroke-dasharray: 1 1; stroke-dashoffset: 0; animation: ax-integration-flow-sweep 1.100s cubic-bezier(.5, 0, .2, 1) 1.400s backwards; } .ax-integration-flow__beam [data-track] { stroke: rgba(255, 255, 255, .22); stroke-width: 3; stroke-dasharray: none; animation: none; } .ax-integration-flow__beam [data-glow] { stroke: rgba(255, 255, 255, .28); stroke-width: 26; filter: blur(9px); }
.ax-integration-flow__slot { position: absolute; left: calc(var(--u) * -440); top: 50%; width: 0; height: 0; transition: transform .9s cubic-bezier(.55, 0, .15, 1), opacity .9s; } .ax-integration-flow__slot[data-slot="2"] { opacity: .55; } .ax-integration-flow__slot[data-slot="3"] { opacity: 0; }
.ax-integration-flow__pill { position: absolute; left: calc(var(--u) * -290); top: calc(var(--u) * -88); display: flex; align-items: center; gap: calc(var(--u) * 34); width: calc(var(--u) * 580); height: calc(var(--u) * 176); padding: 0 calc(var(--u) * 50); border-radius: calc(var(--u) * 88); background: rgba(255, 255, 255, .17); box-shadow: inset 0 0 0 calc(var(--u) * 2.500) rgba(255, 255, 255, .34); font-size: calc(var(--u) * 58); line-height: 1.300; font-weight: 500; letter-spacing: -.01em; transform: scale(.86); transition: transform .9s cubic-bezier(.55, 0, .15, 1), background-color .45s .4s, color .45s .4s, box-shadow .45s .4s; }
.ax-integration-flow__slot[data-slot="0"] .ax-integration-flow__pill { background: #fff; color: #17181c; transform: none; box-shadow: 0 calc(var(--u) * 24) calc(var(--u) * 70) calc(var(--u) * -16) rgba(110, 16, 20, .5); }
.ax-integration-flow__pill::before { content: ""; position: absolute; inset: 0; border-radius: inherit; opacity: 0; box-shadow: 0 0 0 calc(var(--u) * 12) rgba(255, 255, 255, .34), 0 0 calc(var(--u) * 90) calc(var(--u) * 14) rgba(255, 236, 200, .85); } .ax-integration-flow__slot[data-slot="0"] .ax-integration-flow__pill::before { animation: ax-integration-flow-charge 1.300s ease-in-out .9s; }
.ax-integration-flow__icon { width: calc(var(--u) * 84); height: calc(var(--u) * 84); flex: none; filter: brightness(0) invert(1); transition: filter .45s .4s; } .ax-integration-flow__icon > * { display: block; width: 100%; height: 100%; } .ax-integration-flow__slot[data-slot="0"] .ax-integration-flow__icon { filter: brightness(1) invert(0); } .ax-integration-flow__slot[data-slot="0"][data-mono] .ax-integration-flow__icon { filter: brightness(0) invert(0); }
.ax-integration-flow__hub { position: absolute; left: calc(var(--u) * 1560); top: calc(var(--u) * 415); width: calc(var(--u) * 660); height: calc(var(--u) * 660); padding: calc(var(--u) * 50); border-radius: calc(var(--u) * 64); background: rgba(255, 255, 255, .94); color: #17181c; font-size: calc(var(--u) * 52); line-height: calc(var(--u) * 64); font-weight: 600; letter-spacing: -.01em; box-shadow: 0 calc(var(--u) * 40) calc(var(--u) * 110) calc(var(--u) * -30) rgba(110, 16, 20, .55), 0 0 0 calc(var(--u) * 14) rgba(255, 255, 255, .26); animation: ax-integration-flow-lit .7s ease 2.350s backwards; }
.ax-integration-flow__hub > div:first-child { display: flex; align-items: center; gap: calc(var(--u) * 24); } .ax-integration-flow__spark { display: flex; align-items: flex-end; gap: calc(var(--u) * 7); width: calc(var(--u) * 48); height: calc(var(--u) * 46); } .ax-integration-flow__spark i { flex: 1; height: 48%; border-radius: calc(var(--u) * 5); background: #f4694c; } .ax-integration-flow__spark i:nth-child(2) { height: 100%; } .ax-integration-flow__spark i:nth-child(3) { height: 72%; }
.ax-integration-flow__hub svg { display: block; width: 100%; height: auto; margin: calc(var(--u) * 34) 0 calc(var(--u) * 40); overflow: visible; fill: none; } .ax-integration-flow__hub path { stroke: #f4694c; stroke-width: 9; stroke-linecap: round; stroke-dasharray: 1 1; animation: ax-integration-flow-sweep 1s ease 2.450s backwards; } .ax-integration-flow__hub [data-track] { stroke: rgba(244, 105, 76, .22); stroke-dasharray: none; animation: none; } .ax-integration-flow__hub [data-area] { fill: rgba(244, 105, 76, .13); stroke: none; animation: ax-integration-flow-show .6s ease 2.900s backwards; } .ax-integration-flow__hub circle { fill: #f4694c; stroke: #fff; stroke-width: 6; animation: ax-integration-flow-show .3s ease 3.350s backwards; }
.ax-integration-flow__rows { display: grid; gap: calc(var(--u) * 26); } .ax-integration-flow__rows i { height: calc(var(--u) * 18); border-radius: calc(var(--u) * 9); background: linear-gradient(90deg, #ffc6b5 var(--w), #f1eceb var(--w)); }
.ax-integration-flow[data-still] .ax-integration-flow__stage * { animation: none; }
@keyframes ax-integration-flow-sweep { from { stroke-dashoffset: 1; opacity: 0; } 8% { opacity: 1; } }
@keyframes ax-integration-flow-show { from { opacity: 0; } }
@keyframes ax-integration-flow-charge { 45% { opacity: 1; } 70% { opacity: 1; } to { opacity: 0; } }
@keyframes ax-integration-flow-lit { from { background: rgba(255, 255, 255, .72); box-shadow: 0 0 0 0 rgba(255, 255, 255, 0); } 45% { background: #fff; box-shadow: 0 0 calc(var(--u) * 160) calc(var(--u) * 24) rgba(255, 240, 210, .9), 0 0 0 calc(var(--u) * 26) rgba(255, 255, 255, .4); } }
@keyframes ax-integration-flow-drift { from { transform: translate(-6%, -4%) scale(.94); } to { transform: translate(10%, 8%) scale(1.120); } }
`;
