"use client";
import { useEffect, useMemo, useRef, type CSSProperties, type PointerEvent } from "react";
import { Styles, cx, useInView, useLatest, useReducedMotion } from "../lib/core";
import { clamp } from "../lib/agent";

export type VoiceOrbState = "idle" | "listening" | "thinking" | "speaking";
export type VoiceOrbProps = {
  /** What the assistant is doing – the orb melts from one state into the next */
  state?: VoiceOrbState;
  /** Loudness from 0 to 1 while listening or speaking – without it the orb makes up a natural-looking level */
  level?: number;
  /** Edge length in px */
  size?: number;
  /** Number of dots – raise it for large sizes */
  dots?: number;
  /** Color the moving dots take on; resting dots use the text color */
  accent?: string;
  /** The line under the orb – false hides it, an object replaces single texts */
  label?: boolean | Partial<Record<VoiceOrbState, string>>;
  /** Dots give way to the mouse pointer */
  interactive?: boolean;
  /** Makes the orb a button, e.g. to start and stop listening */
  onPress?: () => void;
  className?: string;
  /** Set color here to change the resting dots */
  style?: CSSProperties;
};

const STATES: VoiceOrbState[] = ["idle", "listening", "thinking", "speaking"];
const TEXT: Record<VoiceOrbState, string> = { idle: "Ready when you are", listening: "Listening…", thinking: "Thinking…", speaking: "Speaking…" };

type Scene = { weights: number[]; level: number; time: number; hover: { x: number; y: number; on: number; want: number }; ink: string; accent: string; age: number };

function sphere(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    // Every dot gets its own temper, the same in every run
    return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, own: ((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1, turn: (i / count) * Math.PI * 2 };
  });
}

function draw(canvas: HTMLCanvasElement, points: ReturnType<typeof sphere>, s: Scene, size: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = window.devicePixelRatio || 1, px = Math.round(size * ratio);
  if (canvas.width !== px) canvas.width = canvas.height = px;
  if (s.age++ % 30 === 0) { const style = getComputedStyle(canvas); s.ink = style.color; s.accent = style.caretColor; }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, size, size);
  const [idle, listen, think, speak] = s.weights, { time: t, level } = s;
  const mid = size / 2, radius = size * 0.35 * (1 + idle * 0.025 * Math.sin(t * 1.5)), dot = Math.max(0.6, (size / 220) * 1.35) * Math.sqrt(520 / points.length);
  const glow = listen * (0.12 + level * 0.3) + speak * (0.06 + level * 0.14) + think * 0.06;
  if (glow > 0.01) {
    const shade = context.createRadialGradient(mid, mid, 0, mid, mid, size * 0.5);
    shade.addColorStop(0, s.accent); shade.addColorStop(1, "transparent");
    context.globalAlpha = glow; context.fillStyle = shade; context.fillRect(0, 0, size, size);
  }
  const yaw = t * 0.32, cy = Math.cos(yaw), sy = Math.sin(yaw), spin = t * 2.9, tilt = 1.08, ct = Math.cos(tilt), st = Math.sin(tilt), lean = -0.32;
  for (const p of points) {
    const jump = listen * level * Math.pow(p.own, 2.2) * 0.42 * (0.55 + 0.45 * Math.sin(t * 7 + p.own * 40));
    const wave = Math.sin(p.y * 7.5 - t * 6.5), swell = speak * (0.05 + level * 0.17) * wave;
    const out = 1 + jump + swell;
    let x = (p.x * cy + p.z * sy) * out, y = p.y * out * (1 - speak * 0.02), z = (p.z * cy - p.x * sy) * out;
    // The ring: the sphere's dots in the order of their index, a thin torus tilted towards the viewer
    const a = p.turn * 7 + spin, thick = 1.06 + (p.own - 0.5) * 0.17, rx = Math.cos(a) * thick, rz = Math.sin(a) * thick, ry = (((p.own * 7) % 1) - 0.5) * 0.13;
    const ty = ry * ct - rz * st * 0.42, tz = rz * ct + ry * st;
    x += (rx * Math.cos(lean) - ty * Math.sin(lean) - x) * think; y += (rx * Math.sin(lean) + ty * Math.cos(lean) - y) * think; z += (tz - z) * think;
    const run = Math.pow(Math.max(0, Math.cos(a - spin * 1.75)), 6) * think;
    const depth = clamp((z + 1.1) / 2.2, 0, 1), near = 0.62 + depth * 0.6;
    let sx = mid + x * radius * (0.94 + depth * 0.08), sy2 = mid + y * radius * (0.94 + depth * 0.08);
    if (s.hover.on > 0.01) {
      const dx = sx - s.hover.x, dy = sy2 - s.hover.y, d = Math.hypot(dx, dy) || 1, reach = size * 0.19;
      if (d < reach) { const push = Math.pow(1 - d / reach, 2) * size * 0.09 * s.hover.on; sx += (dx / d) * push; sy2 += (dy / d) * push; }
    }
    const mix = clamp(listen * (0.18 + jump * 4.5) + speak * (0.3 + 0.5 * Math.max(0, wave)) + think * (0.3 + run), 0, 1), alpha = clamp(0.14 + depth * 0.72 + run * 0.4, 0, 1);
    context.beginPath();
    context.arc(sx, sy2, dot * near * (1 + jump * 1.1 + run * 0.7), 0, 6.2832);
    if (mix < 0.98) { context.globalAlpha = alpha * (1 - mix); context.fillStyle = s.ink; context.fill(); }
    if (mix > 0.02) { context.globalAlpha = alpha * mix; context.fillStyle = s.accent; context.fill(); }
  }
  context.globalAlpha = 1;
}

export function VoiceOrb({ state = "idle", level, size = 220, dots = 520, accent = "var(--x-blue)", label = true, interactive = true, onPress, className, style }: VoiceOrbProps) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const seen = useInView(root), reduced = useReducedMotion();
  const now = STATES.includes(state) ? state : "idle", edge = clamp(Number.isFinite(size) ? size : 220, 16, 1200);
  const points = useMemo(() => sphere(clamp(Math.round(dots) || 520, 20, 4000)), [dots]);
  const latest = useLatest({ now, level });
  const scene = useRef<Scene | null>(null);
  scene.current ??= { weights: STATES.map((s) => (s === now ? 1 : 0)), level: 0, time: 1.2, hover: { x: 0, y: 0, on: 0, want: 0 }, ink: "#888", accent: "#888", age: 0 };

  // One still frame per state
  useEffect(() => {
    const el = canvas.current, s = scene.current!;
    if (!reduced || !el) return;
    const paint = () => { s.age = 0; s.weights = STATES.map((x) => (x === now ? 1 : 0)); s.level = 0.55; s.time = 1.2; s.hover.on = 0; draw(el, points, s, edge); };
    paint();
    const watch = new MutationObserver(paint);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => watch.disconnect();
  }, [reduced, now, points, edge, accent]);

  useEffect(() => {
    const el = canvas.current, s = scene.current!;
    if (reduced || !seen || !el) return;
    let frame = 0, last = performance.now();
    s.age = 0;
    const tick = (at: number) => {
      const dt = Math.min(0.05, Math.max(0, (at - last) / 1000)), ease = 1 - Math.exp(-dt / 0.1);
      last = at; s.time += dt;
      const { now, level } = latest.current, t = s.time;
      s.weights = s.weights.map((w, i) => w + ((STATES[i] === now ? 1 : 0) - w) * ease);
      const made = clamp(0.42 + 0.34 * Math.sin(t * 3.1) * Math.sin(t * 1.3) + 0.22 * Math.sin(t * 8.7) * Math.sin(t * 0.9 + 1), 0, 1);
      const want = now === "listening" || now === "speaking" ? (level !== undefined && Number.isFinite(level) ? clamp(level, 0, 1) : made) : 0;
      s.level += (want - s.level) * ease;
      s.hover.on += (s.hover.want - s.hover.on) * ease;
      draw(el, points, s, edge);
      frame = requestAnimationFrame(tick); // the browser pauses this in a background tab
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced, seen, points, edge, latest]);

  const text = (typeof label === "object" && label[now]) || TEXT[now];
  const follow = interactive ? {
    onPointerMove: (event: PointerEvent) => { if (event.pointerType === "touch") return; const box = event.currentTarget.getBoundingClientRect(), k = edge / (box.width || edge); Object.assign(scene.current!.hover, { x: (event.clientX - box.left) * k, y: (event.clientY - box.top) * k, want: 1 }); },
    onPointerLeave: () => { scene.current!.hover.want = 0; },
  } : {};
  const art = <canvas ref={canvas} aria-hidden="true" style={{ width: edge, height: edge, caretColor: accent }} />;
  return (
    <div ref={root} className={cx("ax ax-voice-orb", className)} data-state={now} style={style}>
      <Styles id="voice-orb" css={css} />
      {onPress ? <button type="button" className="ax-voice-orb__orb" aria-label={text} onClick={onPress} {...follow}>{art}</button> : <div className="ax-voice-orb__orb" role="img" aria-label={text} {...follow}>{art}</div>}
      <div role="status" className={label === false ? "ax-sr" : "ax-voice-orb__label"}><span key={now}>{text}</span></div>
    </div>
  );
}

const css = /* css */ `
.ax-voice-orb { display: inline-flex; flex-direction: column; align-items: center; gap: 10px; max-width: 100%; }
.ax-voice-orb__orb { display: block; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; transition: transform .2s var(--x-ease); } button.ax-voice-orb__orb { cursor: pointer; -webkit-tap-highlight-color: transparent; } button.ax-voice-orb__orb:active { transform: scale(.97); } .ax-voice-orb__orb:focus-visible { outline: 2px solid var(--x-focus); outline-offset: 4px; } .ax-voice-orb canvas { display: block; color: inherit; }
.ax-voice-orb__label { min-height: 20px; text-align: center; color: var(--x-muted); } .ax-voice-orb__label span { display: inline-block; animation: ax-voice-orb-in .3s var(--x-ease); }
@keyframes ax-voice-orb-in { from { opacity: 0; transform: translateY(4px); filter: blur(3px); } }
`;
