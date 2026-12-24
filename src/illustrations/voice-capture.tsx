"use client";
import { useEffect, useRef, useState } from "react";
import { Icon, Styles, cx, useInView, useReducedMotion } from "../lib/core";

export type VoiceCaptureProps = {
  /** Runs the voice, the glow and the time – false holds a still frame */
  playing?: boolean;
  /** The time it starts from, in seconds */
  start?: number;
  className?: string;
};

/** The loudness of one sentence, bar by bar: words, and pauses at 0 */
const VOICE = [0, 0, 2, 5, 8, 6, 9, 7, 4, 2, 0, 0, 3, 7, 10, 8, 9, 6, 7, 4, 2, 0, 3, 6, 5, 8, 4, 2, 0, 0, 0, 2, 4, 8, 7, 10, 9, 7, 8, 5, 6, 3, 1, 0, 0, 4, 6, 9, 6, 7, 5, 2, 0, 2, 5, 7, 9, 8, 6, 7, 4, 3, 1, 0, 0, 3, 6, 8, 5, 6, 3, 2, 0, 0];

function draw(canvas: HTMLCanvasElement, time: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  // Whole device pixels, so every bar is equally thick at any zoom
  const box = canvas.getBoundingClientRect(), ratio = (window.devicePixelRatio || 1) * (box.width / (canvas.offsetWidth || 1) || 1);
  const w = Math.round(canvas.offsetWidth * ratio), h = Math.round(canvas.offsetHeight * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const bar = Math.max(1, Math.round(2.5 * ratio)), step = Math.max(bar + 1, Math.round(5 * ratio)), count = Math.floor(w / step), mid = Math.round(h / 2);
  context.clearRect(0, 0, w, h);
  context.fillStyle = getComputedStyle(canvas).color;
  for (let i = 0; i < count; i++) {
    const voice = VOICE[i % VOICE.length] / 10;
    // Neighbours follow the same loudness a little out of step
    const t = time - i * 0.045, level = 0.52 + 0.3 * Math.sin(t * 5.1) * Math.sin(t * 1.7 + 1) + 0.18 * Math.sin(t * 9.3 + i * 0.9);
    const size = Math.max(bar, Math.round((voice * level * h * 0.94) / 2) * 2);
    context.beginPath();
    context.roundRect(i * step, mid - Math.floor(size / 2), bar, size, bar / 2);
    context.fill();
  }
}

export function VoiceCapture({ playing = true, start = 7, className }: VoiceCaptureProps) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const seen = useInView(root), reduced = useReducedMotion();
  const run = playing && !reduced;
  const [seconds, setSeconds] = useState(0);
  const clock = useRef(0.62);

  useEffect(() => {
    if (!run || !seen) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [run, seen]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    if (!run || !seen) {
      draw(el, clock.current);
      // The color follows the theme also while it stands still
      const watch = new MutationObserver(() => draw(el, clock.current));
      watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
      return () => watch.disconnect();
    }
    let frame = 0, last = performance.now();
    const tick = (now: number) => { clock.current += Math.min(0.05, (now - last) / 1000); last = now; draw(el, clock.current); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, seen]);

  const time = Math.max(0, Math.floor(Number.isFinite(start) ? start : 0)) + seconds;
  return (
    <div ref={root} className={cx("ax ax-voice-capture", className)} aria-hidden="true" data-still={!run || undefined}>
      <Styles id="voice-capture" css={css} />
      <div className="ax-voice-capture__glow"><i /><i /><i /></div>
      <div className="ax-voice-capture__panel">
        <div className="ax-voice-capture__head"><i /><strong>Listening</strong><span className="ax-num">{Math.floor(time / 60)}:{String(time % 60).padStart(2, "0")}</span></div>
        <div className="ax-voice-capture__well"><canvas ref={canvas} /></div>
        <div className="ax-voice-capture__foot"><Icon name="mic" size={15} />Speak freely, it’s cleaned up after<kbd>esc</kbd></div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-voice-capture { --ui-vcp-bar: var(--x-ink); --ui-vcp-rec: var(--x-red); --ui-vcp-blue: #5b8cff; --ui-vcp-purple: #a58bff; --ui-vcp-pink: #ff9ac6; position: relative; width: 420px; max-width: 100%; height: 230px; overflow: hidden; pointer-events: none; user-select: none; -webkit-mask: linear-gradient(90deg, #000 70%, transparent 97%); mask: linear-gradient(90deg, #000 70%, transparent 97%); }
.ax-voice-capture__panel { position: absolute; left: 24px; top: 24px; width: 460px; padding: 14px 14px 12px; border-radius: 22px; background: var(--x-surface); box-shadow: 0 0 0 .5px var(--x-border), 0 1px 2px rgba(0, 0, 0, .05), 0 14px 30px -14px rgba(30, 40, 90, .22); }
.ax-voice-capture__head { display: flex; align-items: center; gap: 8px; padding: 0 4px; } .ax-voice-capture__head i { width: 8px; height: 8px; border-radius: 50%; background: var(--ui-vcp-rec); animation: ax-voice-capture-breathe 1.500s ease-in-out infinite alternate; } .ax-voice-capture__head strong { font-weight: 600; } .ax-voice-capture__head span { color: var(--x-muted); }
.ax-voice-capture__well { height: 78px; margin: 10px 0 9px; padding: 8px 14px; border-radius: 14px; background: var(--x-subtle); } .ax-voice-capture canvas { display: block; width: 100%; height: 100%; color: var(--ui-vcp-bar); }
.ax-voice-capture__foot { display: flex; align-items: center; gap: 7px; padding: 0 4px; font-size: 12px; color: var(--x-muted); } .ax-voice-capture__foot kbd { margin-left: 6px; padding: 0 5px; border-radius: 4px; font: inherit; font-size: 11px; line-height: 17px; background: var(--x-subtle); color: var(--x-faint); }
.ax-voice-capture__glow { position: absolute; left: 48px; top: 146px; width: 330px; height: 48px; filter: blur(20px); opacity: .62; } .ax-voice-capture__glow i { position: absolute; top: 0; width: 46%; height: 100%; border-radius: 50%; animation: ax-voice-capture-drift 7s ease-in-out infinite alternate; } .ax-voice-capture__glow i:nth-child(1) { left: 0; background: var(--ui-vcp-blue); } .ax-voice-capture__glow i:nth-child(2) { left: 28%; background: var(--ui-vcp-purple); animation-duration: 9s; animation-direction: alternate-reverse; } .ax-voice-capture__glow i:nth-child(3) { left: 56%; background: var(--ui-vcp-pink); animation-duration: 8s; } .ax-voice-capture[data-still] i { animation: none; } :where(.dark, [data-theme="dark"]) .ax-voice-capture__glow { opacity: .4; }
@keyframes ax-voice-capture-breathe { to { opacity: .35; transform: scale(.82); } }
@keyframes ax-voice-capture-drift { from { transform: translateX(-12%) scale(.92, 1); } to { transform: translateX(16%) scale(1.120, .85); } }
`;
