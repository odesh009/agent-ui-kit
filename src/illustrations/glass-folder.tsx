"use client";
import { Styles, cx } from "../lib/core";

export type GlassFolderProps = {
  /** Accessible description of the illustration */
  label?: string;
  className?: string;
};

export function GlassFolder({ label = "Blue folder holding three documents behind a frosted glass pocket", className }: GlassFolderProps) {
  return (
    <div className={cx("ax ax-glass-folder", className)} role="img" aria-label={label}>
      <Styles id="glass-folder" css={css} />
      <div className="ax-glass-folder__scene" aria-hidden="true">
        <span className="ax-glass-folder__shadow" />
        <svg className="ax-glass-folder__back" viewBox="0 0 200 150"><defs><linearGradient id="ax-glass-folder-back" x2="0" y2="1"><stop stopColor="#5aa7ff" /><stop offset="1" stopColor="#1f6ff0" /></linearGradient></defs><path d="M0 22C0 10 7 3 19 3h42c8 0 12 3 17 8l5 5c4 4 7 5 13 5h85c12 0 19 7 19 19v91c0 12-7 19-19 19H19c-12 0-19-7-19-19z" fill="url(#ax-glass-folder-back)" /><path d="M1 24C1 11 8 4 19 4h42c8 0 12 3 17 8l5 5c4 4 7 5 13 5h85c11 0 18 6 18 17" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.200" /></svg>
        {[1, 2, 3].map((n) => <span key={n} className="ax-glass-folder__doc" data-n={n}><b /><i /><i /><i /><i /></span>)}
        <span className="ax-glass-folder__pocket"><i /></span>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-glass-folder { width: 100%; aspect-ratio: 3 / 2; container-type: size; display: grid; place-items: center; } .ax-glass-folder__scene { position: relative; width: 52cqw; height: 39cqw; margin-top: 5cqw; perspective: 120cqw; }
.ax-glass-folder__shadow { position: absolute; left: 6%; right: 6%; bottom: -5cqw; height: 7cqw; border-radius: 50%; background: rgba(28, 92, 210, .34); filter: blur(3.200cqw); }
.ax-glass-folder__back { position: absolute; inset: 0; width: 100%; height: 100%; }
.ax-glass-folder__doc { position: absolute; left: 50%; bottom: 7cqw; display: flex; flex-direction: column; gap: 1.700cqw; width: 24cqw; height: 31cqw; margin-left: -12cqw; padding: 3cqw 2.800cqw; border-radius: 1.800cqw; background: linear-gradient(#fff, #f3f7ff); box-shadow: 0 0 0 .15cqw rgba(30, 70, 150, .1), 0 .8cqw 2.400cqw -.6cqw rgba(16, 52, 130, .32); transform-origin: 50% 100%; transition: transform .55s cubic-bezier(.3, 1.300, .5, 1); }
.ax-glass-folder__doc b { width: 46%; height: 1.700cqw; border-radius: 1cqw; background: #7eb3ff; } .ax-glass-folder__doc i { height: 1.050cqw; border-radius: 1cqw; background: #dbe5f5; } .ax-glass-folder__doc i:nth-of-type(2) { width: 84%; } .ax-glass-folder__doc i:nth-of-type(3) { width: 92%; } .ax-glass-folder__doc i:nth-of-type(4) { width: 58%; } .ax-glass-folder__doc[data-n="1"] b { background: #b9a8ff; } .ax-glass-folder__doc[data-n="2"] b { background: #8fd9c0; }
.ax-glass-folder__doc[data-n="1"] { transform: translate(-8.500cqw, 1.500cqw) rotate(-9deg); } .ax-glass-folder__doc[data-n="2"] { transform: translate(8.500cqw, .5cqw) rotate(8deg); } .ax-glass-folder__doc[data-n="3"] { transform: translateY(-1cqw) rotate(-1deg); }
.ax-glass-folder__pocket { position: absolute; left: -1cqw; right: -1cqw; bottom: -.4cqw; height: 25.500cqw; border-radius: 3.600cqw 3.600cqw 4.800cqw 4.800cqw; background: linear-gradient(165deg, rgba(176, 212, 255, .58), rgba(64, 140, 255, .62) 70%); -webkit-backdrop-filter: blur(1.700cqw) saturate(1.300); backdrop-filter: blur(1.700cqw) saturate(1.300); box-shadow: inset 0 .22cqw 0 rgba(255, 255, 255, .85), inset 0 0 0 .16cqw rgba(255, 255, 255, .34), 0 -.8cqw 2.600cqw -.8cqw rgba(16, 60, 160, .26); transform-origin: 50% 100%; transition: transform .6s cubic-bezier(.25, 1.200, .45, 1); }
.ax-glass-folder__pocket i { position: absolute; left: 4cqw; bottom: 4cqw; width: 11cqw; height: 1.500cqw; border-radius: 1cqw; background: rgba(255, 255, 255, .72); }
.ax-glass-folder:hover .ax-glass-folder__pocket { transform: rotateX(-26deg); } .ax-glass-folder:hover [data-n="1"] { transform: translate(-11.500cqw, -1.500cqw) rotate(-14deg); } .ax-glass-folder:hover [data-n="2"] { transform: translate(11.500cqw, -2.800cqw) rotate(12deg); transition-delay: .04s; } .ax-glass-folder:hover [data-n="3"] { transform: translateY(-5cqw) rotate(2deg); transition-delay: .02s; }
`;
