"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Icon, Mark, Styles, cx, useControllable, useInView } from "../lib/core";
import { SegmentedControl } from "./segmented-control";
import { useGlide } from "./trend-chart";

export type FitQuant = {
  id: string;
  label: string;
  /** Bits per weight */
  bits: number;
};
export type FitModel = {
  id: string;
  name: string;
  /** In billions */
  params: number;
  context?: string;
  icon?: ReactNode;
  /** Real sizes in GB by quantization id */
  sizes?: Record<string, number>;
};
export type FitMachine = {
  name: string;
  detail?: string;
  /** Total memory in GB */
  total: number;
  /** What is left for models, in GB */
  free: number;
  icon?: ReactNode;
};
export type ModelFitProps = {
  models: FitModel[];
  machine: FitMachine;
  /** The quantizations to switch between */
  quants?: FitQuant[];
  /** The quantization shown (controlled) */
  quant?: string;
  onQuantChange?: (quant: string) => void;
  /** Read to screen readers as the section's name */
  title?: string;
  className?: string;
};

const QUANTS: FitQuant[] = [{ id: "q4", label: "Q4", bits: 4 }, { id: "q5", label: "Q5", bits: 5 }, { id: "q8", label: "Q8", bits: 8 }, { id: "f16", label: "F16", bits: 16 }];
const FITS = {
  fast: { label: "Runs fast", tint: "var(--x-green)", level: 3 }, well: { label: "Runs well", tint: "var(--x-blue)", level: 2 },
  tight: { label: "Tight", tint: "var(--x-amber)", level: 1 }, no: { label: "Won't fit", tint: "var(--x-red)", level: 0 },
};
const MARK = 70; // where the free memory sits in every bar, in percent
const gb = (n: number) => (n >= 99.95 ? Math.round(n) : n.toFixed(1));

export function ModelFit({ models, machine, quants = QUANTS, quant, onQuantChange, title = "Model fit", className }: ModelFitProps) {
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const inView = useInView(root);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (inView) setSeen(true); }, [inView]);
  const [current, setCurrent] = useControllable(quant, quants[0]?.id ?? "", onQuantChange);
  const shown = quants.find((q) => q.id === current) ?? quants[0];
  const free = Math.max(0, Number.isFinite(machine.free) ? machine.free : 0);
  const ids = new Set<string>();
  const list = models.filter((m) => !ids.has(m.id) && ids.add(m.id)).map((m) => {
    const own = shown && m.sizes?.[shown.id], known = Number.isFinite(own) || Number.isFinite(m.params);
    const size = Math.max(0, Number.isFinite(own) ? own! : known && shown ? (m.params * shown.bits) / 8 + 0.6 : 0);
    const part = free ? size / free : Infinity;
    return { ...m, size, known, fit: part < 0.5 ? FITS.fast : part < 0.8 ? FITS.well : part <= 1 ? FITS.tight : FITS.no };
  });
  const roll = useGlide({ size: list.map((m) => m.size) }, { ms: 560, from: 0, on: seen });
  const runs = list.filter((m) => m.known && m.fit !== FITS.no).length;

  // The switch reads left to right; in right-to-left pages the arrows are mirrored
  const mirror = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || getComputedStyle(e.currentTarget).direction !== "rtl") return;
    e.preventDefault();
    e.stopPropagation();
    const next = (quants.indexOf(shown) + (e.key === "ArrowLeft" ? 1 : -1) + quants.length) % quants.length;
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
    setCurrent(quants[next].id);
  };

  return (
    <section ref={root} className={cx("ax ax-model-fit", className)} aria-labelledby={id}>
      <Styles id="model-fit" css={css} />
      <h3 id={id} className="ax-sr">{title}</h3>
      <div className="ax-card ax-model-fit__card">
        <header>
          <Mark name={machine.name} size={28}>{machine.icon}</Mark>
          <div className="ax-model-fit__machine"><strong className="ax-cut" title={[machine.name, machine.detail].filter(Boolean).join(" ")}>{machine.name} {machine.detail}</strong><span className="ax-num ax-cut">{gb(free)} GB free of {machine.total} GB</span></div>
          {quants.length > 1 && <div className="ax-model-fit__switch" onKeyDownCapture={mirror}><SegmentedControl size="sm" variant="tray" aria-label="Quantization" options={quants.map((q) => ({ value: q.id, label: q.label }))} value={shown.id} onChange={setCurrent} /></div>}
        </header>
        {!list.length ? <p className="ax-model-fit__empty">No models to check</p> : <ul>{list.map((m, i) => (
          <li key={m.id} style={{ "--tint": m.fit.tint, animationDelay: `${60 + i * 45}ms` } as CSSProperties}>
            <span className="ax-sr">{m.name}, {m.params} billion parameters{m.known ? `, needs ${gb(m.size)} of ${gb(free)} GB free: ${m.fit.label}` : ", size unknown"}</span>
            <div aria-hidden="true" className="ax-model-fit__top"><Mark name={m.name} size={20}>{m.icon}</Mark><strong className="ax-cut" title={m.name}>{m.name}</strong><span className="ax-model-fit__info ax-num">{m.params}B{m.context && ` · ${m.context}`}</span></div>
            <div aria-hidden="true" className="ax-model-fit__bar"><span><i style={{ width: `${Math.min(100, (roll.size[i] / (free || 1)) * MARK)}%` }} /></span><b style={{ left: `${MARK}%` }} /></div>
            <div aria-hidden="true" className="ax-model-fit__row"><span className="ax-model-fit__meter">{[1, 2, 3].map((n) => <i key={n} data-on={(m.known && m.fit.level >= n) || undefined} />)}{m.known && m.fit === FITS.no && <Icon name="close" size={12} strokeWidth={2.25} />}</span><span className="ax-model-fit__label">{m.known ? m.fit.label : "Size unknown"}</span><span className="ax-model-fit__need ax-num">{m.known ? `${gb(roll.size[i])} GB` : "–"}</span></div>
          </li>
        ))}</ul>}
        {list.length > 0 && <footer><span role="status">{runs === list.length ? "All" : runs || "None"} of {list.length} models run on this machine at {shown?.label}</span><span className="ax-model-fit__key" aria-hidden="true"><i />Free memory</span></footer>}
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-model-fit { width: 100%; container-type: inline-size; } .ax-model-fit__card { padding: 14px 16px 12px; }
.ax-model-fit header { display: flex; align-items: center; gap: 10px; animation: ax-in .36s var(--x-ease) backwards; } .ax-model-fit__machine { display: grid; flex: 1; min-width: 0; } .ax-model-fit__machine strong { font-weight: 600; line-height: 18px; } .ax-model-fit__machine span { font-size: 12px; line-height: 16px; color: var(--x-muted); }
.ax-model-fit ul { display: grid; grid-template-columns: 1fr 1fr; gap: 0 24px; margin-top: 8px; } .ax-model-fit li { min-width: 0; padding: 12px 0; border-top: 1px solid var(--x-border); animation: ax-in .36s var(--x-ease) backwards; } .ax-model-fit li:nth-child(-n + 2) { border-top-color: transparent; }
.ax-model-fit__top, .ax-model-fit__row { display: flex; align-items: center; gap: 8px; min-width: 0; } .ax-model-fit__top strong { font-weight: 500; } .ax-model-fit__info { margin-left: auto; white-space: nowrap; font-size: 12px; color: var(--x-faint); }
.ax-model-fit__bar { position: relative; margin: 9px 0 7px; } .ax-model-fit__bar span { display: block; height: 6px; border-radius: 3px; overflow: hidden; background: color-mix(in srgb, var(--tint) 13%, var(--x-surface)); transition: background-color .3s; } .ax-model-fit__bar span i { display: block; height: 100%; border-radius: 3px; background: var(--tint); transition: background-color .3s; } .ax-model-fit__bar b { position: absolute; top: -3px; bottom: -3px; border-left: 1.500px dashed var(--x-ink); opacity: .55; }
.ax-model-fit__row { font-size: 12px; line-height: 16px; } .ax-model-fit__meter { display: flex; align-items: center; gap: 2px; } .ax-model-fit__meter i { width: 4px; height: 10px; border-radius: 1.500px; background: var(--x-border2); transition: background-color .3s; } .ax-model-fit__meter i[data-on] { background: var(--tint); } .ax-model-fit__meter svg { margin-left: 3px; color: var(--tint); } .ax-model-fit__label { color: color-mix(in srgb, var(--tint) 70%, var(--x-ink)); font-weight: 500; white-space: nowrap; } .ax-model-fit__need { margin-left: auto; color: var(--x-muted); white-space: nowrap; }
.ax-model-fit footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; padding-top: 10px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); animation: ax-in .36s var(--x-ease) .3s backwards; } .ax-model-fit__key { display: flex; align-items: center; gap: 6px; color: var(--x-faint); } .ax-model-fit__key i { height: 11px; border-left: 1.500px dashed; }
.ax-model-fit__empty { padding: 24px 0; text-align: center; font-size: 12px; color: var(--x-faint); }
@container (max-width: 419px) { .ax-model-fit ul { grid-template-columns: 1fr; } .ax-model-fit li:nth-child(2) { border-top-color: var(--x-border); } }
@container (max-width: 339px) { .ax-model-fit header { flex-wrap: wrap; } .ax-model-fit__switch { flex-basis: 100%; } .ax-model-fit__switch, .ax-model-fit__switch > * { width: 100%; } .ax-model-fit__switch [role="radio"] { flex: 1; } }
`;
