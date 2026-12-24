"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon, Styles, cx, useInView, useReducedMotion } from "../lib/core";
import { clamp } from "../lib/agent";
import { defaultModels } from "./model-wheel";

export type MenuModel = {
  name: string;
  /** Any node, about 16px */
  logo?: ReactNode;
};
export type ModelMenuProps = {
  /** The rows */
  models?: MenuModel[];
  /** The quiet header above the rows – null leaves it out */
  title?: string | null;
  /** The picked row, where the band starts */
  selected?: number;
  /** The band glides on to the next model now and then */
  playing?: boolean;
  /** How long the band stays on a model, in ms */
  hold?: number;
  /** How many rows from the top the band walks through */
  walk?: number;
  className?: string;
};

const mark = (brand: string) => { const m = defaultModels.find((x) => x.name === brand); return m && <svg viewBox={m.viewBox} width="16" height="16" style={{ color: m.color }}><path d={m.d} fill="currentColor" /></svg>; };
const MODELS: MenuModel[] = [["DeepSeek V4", "DeepSeek"], ["GPT-5.5", "ChatGPT"], ["Claude Opus 5.5", "Claude"], ["Gemini 3 Pro", "Gemini"], ["Mistral Large", "Mistral"], ["Qwen 3 Max", "Qwen"], ["Llama 4", "Llama"]].map(([name, brand]) => ({ name, logo: mark(brand) }));

export function ModelMenu({ models = MODELS, title = "Best models", selected = 1, playing = true, hold = 2200, walk = 3, className }: ModelMenuProps) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useInView(root), reduced = useReducedMotion();
  const last = Math.max(0, models.length - 1), first = clamp(Math.floor(selected) || 0, 0, last);
  const [at, setAt] = useState(first);
  useEffect(() => setAt(first), [first]);
  useEffect(() => {
    if (!playing || !seen || reduced) return;
    const rows = clamp(Math.floor(walk) || 1, 1, last + 1);
    const timer = setInterval(() => setAt((i) => (i + 1) % rows), Math.max(300, hold) + 500);
    return () => clearInterval(timer);
  }, [playing, seen, reduced, walk, hold, last]);
  const row = reduced || !playing ? first : Math.min(at, last);

  return (
    <div ref={root} className={cx("ax ax-model-menu", className)} aria-hidden="true">
      <Styles id="model-menu" css={css} />
      <div className="ax-model-menu__card">
        {title !== null && <div className="ax-model-menu__title ax-cut">{title}</div>}
        <div className="ax-model-menu__rows" style={{ "--at": row } as CSSProperties}>
          {models.length > 0 && <span className="ax-model-menu__band"><Icon name="check" size={16} strokeWidth={2.25} /></span>}
          {models.map((m, i) => <div key={i} data-on={i === row || undefined}><span className="ax-model-menu__logo">{m.logo}</span><span className="ax-cut">{m.name}</span></div>)}
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-model-menu { --ui-mmnu-band: color-mix(in srgb, var(--aui-pink, #e0559b) 15%, transparent); --ui-mmnu-check: color-mix(in srgb, var(--aui-pink, #e0559b) 85%, var(--x-ink)); position: relative; width: 340px; max-width: 100%; height: 320px; overflow: hidden; pointer-events: none; user-select: none; -webkit-mask: linear-gradient(90deg, #000 74%, transparent 98%), linear-gradient(#000 62%, transparent 95%); -webkit-mask-composite: source-in; mask: linear-gradient(90deg, #000 74%, transparent 98%) intersect, linear-gradient(#000 62%, transparent 95%); }
.ax-model-menu__card { position: absolute; left: 28px; top: 28px; width: 340px; height: 340px; padding: 8px; border-radius: 16px; background: var(--x-overlay); box-shadow: 0 0 0 .5px var(--x-border2), 0 18px 44px -16px rgba(20, 24, 60, .26), 0 3px 10px -3px rgba(20, 24, 60, .08); }
.ax-model-menu__title { height: 28px; padding: 4px 10px; font-size: 12px; color: var(--x-faint); } .ax-model-menu__rows { position: relative; } .ax-model-menu__rows > div { position: relative; display: flex; align-items: center; gap: 10px; width: 200px; height: 32px; padding: 0 10px; font-size: 14px; color: var(--x-muted); transition: color .3s; } .ax-model-menu__rows > [data-on] { color: var(--x-ink); font-weight: 500; } .ax-model-menu__logo { display: grid; place-items: center; width: 16px; height: 16px; flex: none; color: var(--x-ink); }
.ax-model-menu__band { position: absolute; inset: 0 0 auto; height: 32px; border-radius: 9px; background: var(--ui-mmnu-band); transform: translateY(calc(var(--at) * 32px)); transition: transform .5s cubic-bezier(.5, .05, .15, 1); } .ax-model-menu__band svg { position: absolute; left: 204px; top: 8px; color: var(--ui-mmnu-check); }
`;
