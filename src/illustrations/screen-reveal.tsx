"use client";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Styles, cx, prefersReduced, useInView, useLatest } from "../lib/core";

export type ScreenRevealProps = {
  /** The screen. Mark its parts with data-reveal: rail, title, rise or after */
  children?: ReactNode;
  /** The point the camera zooms on, in px from the screen's top left – the default corner keeps the side menu's left edge in view */
  focus?: { x: number; y: number };
  /** How close the camera starts – 1 is the whole screen */
  zoom?: number;
  /** Length of the whole film in ms; every part's timing scales with it */
  duration?: number;
  /** Play when the screen first scrolls into view, or right away */
  trigger?: "view" | "mount";
  /** Change it to play the film again */
  replayKey?: string | number;
  /** Called once the film has ended – at once with reduced motion, where there is no film */
  onDone?: () => void;
  className?: string;
};

type Part = { frames: Keyframe[]; at: number; length: number; stagger: number; easing: string };
const OUT = "cubic-bezier(.2, .8, .2, 1)";
/** Times are parts of the whole film; a slot clips its own icon, so the icon never shows beside the menu */
const PARTS: Record<string, Part> = {
  rail: { at: 0.1, length: 0.22, stagger: 0.035, easing: "linear", frames: [
    { transform: "translateX(-105%)", clipPath: "inset(0 0 0 105%)", easing: "cubic-bezier(.2, .7, .3, 1)" },
    { transform: "translateX(11%)", clipPath: "inset(0 11% 0 0)", offset: 0.62, easing: "ease-in-out" },
    { transform: "translateX(0%)", clipPath: "inset(0 0% 0 0)" }] },
  title: { at: 0.27, length: 0.26, stagger: 0.05, easing: OUT, frames: [{ clipPath: "inset(-20% 100% -20% 0)", filter: "blur(9px)", opacity: 0.2 }, { clipPath: "inset(-20% -5% -20% 0)", filter: "blur(0)", opacity: 1 }] },
  rise: { at: 0.4, length: 0.28, stagger: 0.075, easing: OUT, frames: [{ transform: "translateY(38px)", filter: "blur(8px)", opacity: 0 }, { transform: "none", filter: "blur(0)", opacity: 1 }] },
  after: { at: 0.74, length: 0.24, stagger: 0.04, easing: OUT, frames: [{ transform: "translateY(26px)", opacity: 0 }, { transform: "none", opacity: 1 }] },
};
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function ScreenReveal({ children, focus, zoom = 1.75, duration = 2800, trigger = "view", replayKey, onDone, className }: ScreenRevealProps) {
  const root = useRef<HTMLDivElement>(null), screen = useRef<HTMLDivElement>(null), film = useRef<Animation[]>([]);
  const seen = useInView(root, 0.25);
  const latest = useLatest({ focus, zoom, duration, trigger, seen, onDone });

  // Before the first paint every part stands on its first frame; the film starts once it's allowed to
  useBeforePaint(() => {
    const el = screen.current!, { focus, zoom, duration, trigger, seen } = latest.current;
    if (prefersReduced() || typeof el.animate !== "function") {
      const timer = setTimeout(() => latest.current.onDone?.());
      return () => clearTimeout(timer);
    }
    const total = Math.max(200, Number.isFinite(duration) ? duration : 2800), close = Number.isFinite(zoom) ? Math.max(0.2, zoom) : 1.75;
    const scale = (k: number) => `scale(${1 + (close - 1) * k})`;
    el.style.transformOrigin = `${focus?.x ?? 0}px ${focus?.y ?? 0}px`;
    const camera = el.animate([
      { transform: scale(1.08), filter: "blur(16px)", opacity: 0, easing: "ease-out" },
      { transform: scale(1), filter: "blur(0)", opacity: 1, offset: 0.16, easing: "linear" },
      { transform: scale(0.88), filter: "blur(0)", offset: 0.5, easing: "cubic-bezier(.6, 0, .15, 1)" },
      { transform: scale(0), filter: "blur(0)", opacity: 1 },
    ], { duration: total, fill: "backwards" });
    const count: Record<string, number> = {};
    const list = [camera];
    const parts = [...el.querySelectorAll<HTMLElement>("[data-reveal]")];
    for (const node of parts) {
      const kind = node.dataset.reveal!, part = PARTS[kind];
      if (!part) continue;
      const i = (count[kind] = (count[kind] ?? -1) + 1), all = parts.filter((n) => n.dataset.reveal === kind).length;
      // Long lists stagger closer together, so everything arrives before the film ends
      const step = Math.min(part.stagger, (1 - part.at - part.length) / Math.max(1, all - 1));
      list.push(node.animate(part.frames, { duration: total * part.length, delay: total * (part.at + i * step), easing: part.easing, fill: "backwards" }));
    }
    camera.onfinish = () => latest.current.onDone?.();
    film.current = list;
    if (trigger !== "mount" && !seen) list.forEach((a) => a.pause());
    return () => { camera.onfinish = null; list.forEach((a) => a.cancel()); film.current = []; };
  }, [replayKey, latest]);
  useEffect(() => { if (seen) film.current.forEach((a) => a.playState === "paused" && a.play()); }, [seen]);

  return (
    <div ref={root} className={cx("ax ax-screen-reveal", className)}>
      <Styles id="screen-reveal" css={css} />
      <div ref={screen} className="ax-screen-reveal__screen">{children}</div>
    </div>
  );
}

const css = /* css */ `
.ax-screen-reveal { position: relative; width: 100%; overflow: hidden; overflow: clip; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); }
.ax-screen-reveal__screen { height: 100%; transform-origin: 0 0; }
`;
