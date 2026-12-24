"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon, Styles, cx, useInView, useReducedMotion } from "../lib/core";

export type InspectStageProps = {
  /** Cards marked data-card with rows marked data-row="0", "1", … in the order they are walked, each with a data-tag */
  children: ReactNode;
  playing?: boolean;
  hold?: number;
  delay?: number;
  mirror?: boolean;
  flat?: boolean;
  className?: string;
};
type Selection = { x: number; y: number; w: number; h: number; left: number; right: number; gap: number; tag: string };

/** Where an element sits inside the stage – from offsets, so the tilt doesn't change the numbers */
function place(el: HTMLElement, stage: HTMLElement) {
  let x = 0, y = 0;
  for (let node: HTMLElement | null = el; node && node !== stage; node = node.offsetParent as HTMLElement | null) { x += node.offsetLeft; y += node.offsetTop; }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** The tilted stage of Inspect Composer and Inspect Agent Card: a selection like in a design tool walks through its rows */
export function InspectStage({ children, playing = true, hold = 1600, delay = 600, mirror = false, flat = false, className }: InspectStageProps) {
  const root = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null);
  const seen = useInView(root), reduced = useReducedMotion();
  const run = playing && !reduced;
  const [at, setAt] = useState(0);
  const [on, setOn] = useState(!playing);
  const [box, setBox] = useState<Selection | null>(null);

  useEffect(() => {
    if (!run) { setAt(0); setOn(true); return; }
    if (!seen) return;
    let timer: ReturnType<typeof setTimeout>;
    const show = (i: number) => {
      setAt(i); setOn(true);
      timer = setTimeout(() => { setOn(false); timer = setTimeout(() => show((i + 1) % (stage.current?.querySelectorAll("[data-row]").length || 1)), 260); }, 500 + Math.max(200, hold));
    };
    setOn(false);
    timer = setTimeout(() => show(0), Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [run, seen, hold, delay]);

  useLayoutEffect(() => {
    const host = stage.current;
    if (!host) return;
    const measure = () => {
      const row = host.querySelector<HTMLElement>(`[data-row="${at}"]`), card = row?.closest<HTMLElement>("[data-card]");
      if (!row || !card) return setBox(null);
      const r = place(row, host), c = place(card, host);
      const next = [...card.querySelectorAll<HTMLElement>("[data-row]")].map((el) => place(el, host).y).filter((y) => y >= r.y + r.h).sort((a, b) => a - b)[0];
      const value = { ...r, left: r.x - c.x, right: c.x + c.w - r.x - r.w, gap: Math.round((next ?? c.y + c.h) - r.y - r.h), tag: row.dataset.tag ?? "Row" };
      setBox((old) => (JSON.stringify(old) === JSON.stringify(value) ? old : value));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    host.querySelectorAll("[data-row], [data-card]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  });

  return (
    <div ref={root} className={cx("ax ax-inspect-composer", className)} aria-hidden="true" data-mirror={mirror || undefined} data-flat={flat || undefined}>
      <Styles id="inspect-composer" css={css} />
      <div ref={stage} className="ax-inspect-composer__stage">
        {children}
        <span className="ax-inspect-composer__edge" />
        {box && <div key={at} className="ax-inspect-composer__pick" data-on={on || undefined} style={{ left: box.x, top: box.y, width: box.w, height: box.h } as CSSProperties}>
          <span className="ax-inspect-composer__frame" /><i /><i /><i /><i />
          <span className="ax-inspect-composer__tag">{box.tag}</span>
          <span className="ax-inspect-composer__pad" data-side="left" style={{ width: box.left }}><b>{Math.round(box.left)}</b></span>
          <span className="ax-inspect-composer__pad" data-side="right" style={{ width: box.right }}><b>{Math.round(box.right)}</b></span>
          {box.gap > 0 && <span className="ax-inspect-composer__gap" style={{ height: box.gap }}><b>{box.gap}</b></span>}
          <span className="ax-inspect-composer__size">{Math.round(box.w)} × {Math.round(box.h)}</span>
          <svg className="ax-inspect-composer__cursor" viewBox="0 0 28 30" width="19" height="20"><path d="M5 3.500l17.500 9.300c1 .5.800 1.900-.200 2.200l-7.300 1.800-3.700 6.900c-.5.900-1.900.8-2.200-.2z" fill="#111" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /></svg>
        </div>}
      </div>
    </div>
  );
}

export type InspectComposerProps = Omit<InspectStageProps, "children"> & {
  /** The message in the composer */
  message?: string;
  /** The message in the composer faded out above it – null leaves it out */
  above?: string | null;
  /** The mode on the approval button */
  mode?: string;
  /** Walks the selection through the rows – false holds it on the message */
  playing?: boolean;
  /** How long the selection stays on a row, in ms */
  hold?: number;
  /** Wait before the first selection, in ms */
  delay?: number;
  /** Tilted towards the left and fading out to the left */
  mirror?: boolean;
  /** No tilt */
  flat?: boolean;
  className?: string;
};

export function InspectComposer({ message = "Ask the agents to ship the new pricing page", above = "Summarize the pricing research for the team", mode = "Auto", mirror = true, ...stage }: InspectComposerProps) {
  const toolbar = <><span className="ax-inspect-composer__tool"><Icon name="plus" size={15} /></span><span className="ax-inspect-composer__mode"><Icon name="shield" size={14} />{mode}<Icon name="chevron" size={12} /></span><span className="ax-inspect-composer__tool" data-end><Icon name="mic" size={15} /></span><span className="ax-inspect-composer__send"><Icon name="up" size={15} strokeWidth={2.25} /></span></>;
  return (
    <InspectStage mirror={mirror} {...stage}>
      {above !== null && <div className="ax-inspect-composer__card" data-card data-above><p>{above}</p><div className="ax-inspect-composer__row" data-row="2" data-tag="Footer">{toolbar}</div></div>}
      <div className="ax-inspect-composer__card" data-card style={{ top: above === null ? 70 : 154 }}><p data-row="0" data-tag="Message">{message}</p><div className="ax-inspect-composer__row" data-row="1" data-tag="Toolbar">{toolbar}</div></div>
    </InspectStage>
  );
}

const css = /* css */ `
.ax-inspect-composer { --pick: #1677ff; --guide: #f5455c; --fade: 90deg; position: relative; width: 400px; max-width: 100%; height: 330px; perspective: 1100px; pointer-events: none; user-select: none; -webkit-mask: linear-gradient(var(--fade), #000 66%, transparent 98%), linear-gradient(transparent 2%, #000 34%); -webkit-mask-composite: source-in; mask: linear-gradient(var(--fade), #000 66%, transparent 98%) intersect, linear-gradient(transparent 2%, #000 34%); } .ax-inspect-composer[data-mirror] { --fade: 270deg; }
.ax-inspect-composer__stage { position: absolute; inset: 0 auto 0 0; width: 400px; transform: rotateX(16deg) rotateY(-15deg) rotateZ(3deg); transform-origin: 40% 60%; } .ax-inspect-composer[data-mirror] .ax-inspect-composer__stage { left: auto; right: 0; transform: rotateX(16deg) rotateY(15deg) rotateZ(-3deg); transform-origin: 60% 60%; } .ax-inspect-composer[data-flat] .ax-inspect-composer__stage { transform: none; }
.ax-inspect-composer__card { position: absolute; left: 44px; top: 154px; width: 330px; padding: 16px; border-radius: 18px; background: var(--x-surface); box-shadow: 0 0 0 .5px var(--x-border2), 0 16px 36px -18px rgba(20, 24, 60, .3); } .ax-inspect-composer[data-mirror] .ax-inspect-composer__card { left: 26px; } .ax-inspect-composer__card[data-above] { top: 4px; opacity: .8; } .ax-inspect-composer__card p { font-size: 14px; line-height: 20px; }
.ax-inspect-composer__row { display: flex; align-items: center; gap: 8px; margin-top: 20px; } .ax-inspect-composer__tool, .ax-inspect-composer__mode, .ax-inspect-composer__send { display: inline-flex; align-items: center; justify-content: center; gap: 5px; width: 28px; height: 28px; border-radius: 9px; color: var(--x-muted); box-shadow: inset 0 0 0 1px var(--x-border); } .ax-inspect-composer__mode { width: auto; padding: 0 8px; font-size: 12px; font-weight: 500; } .ax-inspect-composer__tool[data-end] { margin-left: auto; box-shadow: none; } .ax-inspect-composer__send { background: var(--x-primary); color: var(--x-on-primary); box-shadow: none; }
.ax-inspect-composer__edge { position: absolute; top: 40px; bottom: 0; left: 14px; width: 7px; opacity: .8; background: repeating-linear-gradient(var(--x-border2) 0 1px, transparent 1px 10px); } .ax-inspect-composer[data-mirror] .ax-inspect-composer__edge { left: auto; right: 16px; }
.ax-inspect-composer__pick { position: absolute; opacity: 0; transition: opacity .16s; font-size: 10px; line-height: 14px; font-weight: 600; font-variant-numeric: tabular-nums; color: #fff; } .ax-inspect-composer__pick[data-on] { opacity: 1; } .ax-inspect-composer__pick > * { position: absolute; opacity: 0; } .ax-inspect-composer__pick[data-on] > * { opacity: 1; animation: ax-inspect-composer-in .18s ease-out backwards; }
.ax-inspect-composer__frame { inset: -1px; border: 1.500px solid var(--pick); background: color-mix(in srgb, var(--pick) 6%, transparent); animation-delay: .07s !important; } .ax-inspect-composer__pick > i { width: 7px; height: 7px; margin: -4px; background: #fff; border: 1.500px solid var(--pick); animation-delay: .14s !important; } .ax-inspect-composer__pick > i:nth-of-type(1) { left: 0; top: 0; } .ax-inspect-composer__pick > i:nth-of-type(2) { left: 100%; top: 0; } .ax-inspect-composer__pick > i:nth-of-type(3) { left: 0; top: 100%; } .ax-inspect-composer__pick > i:nth-of-type(4) { left: 100%; top: 100%; }
.ax-inspect-composer__tag { left: 6px; bottom: calc(100% + 5px); padding: 0 5px; border-radius: 3px; background: var(--pick); animation-delay: .21s !important; }
.ax-inspect-composer__pad { top: 50%; height: 0; border-top: 1px solid var(--pick); animation-delay: .28s !important; } .ax-inspect-composer__pad[data-side="left"] { right: 100%; } .ax-inspect-composer__pad[data-side="right"] { left: 100%; } .ax-inspect-composer__pad b { position: absolute; left: 50%; top: 3px; color: var(--pick); transform: translateX(-50%); }
.ax-inspect-composer__gap { left: 38%; top: 100%; border-left: 1.500px solid var(--guide); animation-delay: .38s !important; } .ax-inspect-composer__gap b { position: absolute; left: 5px; top: 50%; padding: 0 4px; border-radius: 3px; background: var(--guide); transform: translateY(-50%); }
.ax-inspect-composer__size { right: 6px; top: calc(100% + 5px); padding: 0 5px; border-radius: 3px; background: var(--pick); animation-delay: .46s !important; } .ax-inspect-composer__cursor { left: 72%; top: 58%; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .3)); }
@keyframes ax-inspect-composer-in { from { opacity: 0; } }
`;
