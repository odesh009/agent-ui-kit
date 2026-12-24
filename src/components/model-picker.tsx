"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Switch } from "./switch";
import { NumberTicker } from "../motion/number-ticker";
import { Fold, Icon, Live, Mark, Styles, cx, moveIndex, useControllable, useOutside } from "../lib/core";

export type PickerModel = {
  id: string;
  name: string;
  description?: string;
  icon?: ReactNode;
  /** 1–5 */
  speed?: number;
  quality?: number;
  /** 5 is the most expensive */
  cost?: number;
  /** Time to the first token without thinking */
  latencyMs?: number;
  /** Price per million output tokens */
  pricePerM?: number;
};
export type Effort = "low" | "medium" | "high";
export type ModelPickerProps = {
  models: PickerModel[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  thinking?: boolean;
  defaultThinking?: boolean;
  onThinkingChange?: (on: boolean) => void;
  webSearch?: boolean;
  defaultWebSearch?: boolean;
  onWebSearchChange?: (on: boolean) => void;
  effort?: Effort;
  defaultEffort?: Effort;
  onEffortChange?: (effort: Effort) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
  side?: "bottom" | "top";
  className?: string;
};

const EFFORTS: Effort[] = ["low", "medium", "high"];
const FACTOR = { low: 1.6, medium: 2.5, high: 4 };
const ONE = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

export function ModelPicker(props: ModelPickerProps) {
  const { models, align = "start", side = "bottom", className } = props;
  const [value, setValue] = useControllable(props.value, props.defaultValue ?? models[0]?.id ?? "", props.onChange);
  const [thinking, setThinking] = useControllable(props.thinking, props.defaultThinking ?? false, props.onThinkingChange);
  const [web, setWeb] = useControllable(props.webSearch, props.defaultWebSearch ?? false, props.onWebSearchChange);
  const [effort, setEffort] = useControllable(props.effort, props.defaultEffort ?? "medium", props.onEffortChange);
  const [open, setOpen] = useControllable(props.open, props.defaultOpen ?? false, props.onOpenChange);
  const chosen = Math.max(0, models.findIndex((m) => m.id === value));
  const [active, setActive] = useState(chosen);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const focusList = useRef(false);
  const id = useId();
  const model = models[chosen];
  const lit = models[active] ?? model;
  const factor = thinking ? FACTOR[effort] : 1;

  useOutside(open, root, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    setActive(chosen);
    if (focusList.current) list.current?.focus();
    focusList.current = false;
  }, [open]);

  const show = () => { focusList.current = true; setOpen(true); };
  const hide = () => { setOpen(false); trigger.current?.focus(); };
  const pick = (i: number) => { if (models[i]) setValue(models[i].id); hide(); };
  const onList = (e: KeyboardEvent) => {
    const next = moveIndex(e.key, active, models.length);
    if (next !== null) { e.preventDefault(); setActive(next); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(active); }
  };
  if (!model) return null;

  return (
    <div ref={root} className={cx("ax ax-mp", className)} onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); hide(); } }}>
      <Styles id="mp" css={css} />
      <button ref={trigger} type="button" className="ax-btn ax-mp__trigger" aria-haspopup="listbox" aria-expanded={open} aria-controls={id} aria-label={`Model: ${model.name}${thinking ? ", extended thinking on" : ""}`}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); show(); } }}>
        <span key={model.id} className="ax-in">{model.name}</span>
        <span className="ax-mp__bulb" data-on={thinking || undefined}><Icon name="bulb" size={14} /></span>
        <Icon name="chevron" size={14} />
      </button>
      <div id={id} className="ax-mp__menu" data-open={open || undefined} data-align={align} data-side={side} inert={!open}>
        <div ref={list} role="listbox" aria-label="Models" tabIndex={0} aria-activedescendant={`${id}-${active}`} onKeyDown={onList}>
          {models.map((m, i) => (
            <div key={m.id} id={`${id}-${i}`} role="option" aria-selected={i === chosen} className="ax-mp__row" data-lit={i === active || undefined} onPointerMove={() => i !== active && setActive(i)} onClick={() => pick(i)}>
              <Mark name={m.name} size={24}>{m.icon}</Mark>
              <span className="ax-mp__name"><span className="ax-cut">{m.name}</span>{m.description && <small className="ax-cut">{m.description}</small>}</span>
              {m.speed || m.quality || m.cost ? (
                <span className="ax-mp__bars" role="img" aria-label={`Speed ${m.speed ?? 0} of 5, quality ${m.quality ?? 0} of 5, cost ${m.cost ?? 0} of 5`}>
                  {([["Speed", m.speed], ["Quality", m.quality], ["Cost", m.cost]] as const).map(([name, n = 0]) => (
                    <span key={name} title={name}>{[1, 2, 3, 4, 5].map((s) => <i key={s} data-on={s <= n || undefined} style={{ transitionDelay: `${s * 25}ms` }} />)}</span>
                  ))}
                </span>
              ) : <small>Varies</small>}
              <span className="ax-mp__check">{i === chosen && <Icon name="check" size={14} strokeWidth={2.25} />}</span>
            </div>
          ))}
        </div>
        <div className="ax-mp__legend" aria-hidden="true"><span>Speed</span><span>Quality</span><span>Cost</span></div>
        <div className="ax-mp__set">
          <Switch size="sm" placement="end" label="Extended thinking" checked={thinking} onChange={(e) => setThinking(e.target.checked)} />
          <Fold open={thinking}>
            <div role="radiogroup" aria-label="Effort" className="ax-mp__effort" onKeyDown={(e) => {
              const next = moveIndex(e.key, EFFORTS.indexOf(effort), 3, true);
              if (next !== null) { e.preventDefault(); setEffort(EFFORTS[next]); (e.currentTarget.children[next] as HTMLElement).focus(); }
            }}>
              {EFFORTS.map((level) => <button type="button" key={level} role="radio" aria-checked={effort === level} tabIndex={effort === level ? 0 : -1} onClick={() => setEffort(level)}>{level[0].toUpperCase() + level.slice(1)}</button>)}
              <i aria-hidden="true" style={{ transform: `translateX(${EFFORTS.indexOf(effort) * 100}%)` }} />
            </div>
          </Fold>
          <Switch size="sm" placement="end" label="Web search" checked={web} onChange={(e) => setWeb(e.target.checked)} />
        </div>
        <div className="ax-mp__foot ax-num" aria-hidden="true">
          <span>{lit.latencyMs ? <>First token ~<NumberTicker value={(lit.latencyMs * factor) / 1000} format={ONE} />s</> : "First token varies"}</span>
          <span>{lit.pricePerM !== undefined ? <>$<NumberTicker value={lit.pricePerM} />/M tokens</> : "Price varies"}</span>
        </div>
      </div>
      <Live>{open ? `${lit.name}${lit.latencyMs ? `, first token about ${((lit.latencyMs * factor) / 1000).toFixed(1)} seconds` : ""}${lit.pricePerM !== undefined ? `, $${lit.pricePerM} per million tokens` : ""}` : ""}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-mp { position: relative; display: inline-block; }
.ax-mp__trigger { gap: 4px !important; color: var(--x-ink) !important; }
.ax-mp__bulb { display: inline-flex; width: 0; opacity: 0; overflow: hidden; color: var(--x-amber); transition: .25s var(--x-ease); }
.ax-mp__bulb[data-on] { width: 14px; opacity: 1; }
.ax-mp__menu { position: absolute; z-index: 40; width: min(320px, calc(100vw - 32px)); padding: 5px; background: var(--x-overlay); border-radius: var(--x-rl); box-shadow: var(--x-pop); opacity: 0; visibility: hidden; transform: scale(.96); transition: opacity .16s, transform .2s var(--x-ease), visibility 0s .2s; }
.ax-mp__menu[data-open] { opacity: 1; visibility: visible; transform: none; transition-delay: 0s; }
.ax-mp__menu[data-side="bottom"] { top: calc(100% + 6px); transform-origin: top; }
.ax-mp__menu[data-side="top"] { bottom: calc(100% + 6px); transform-origin: bottom; }
.ax-mp__menu[data-align="start"] { left: 0; } .ax-mp__menu[data-align="end"] { right: 0; }
.ax-mp__menu [role="listbox"] { outline-offset: 0 !important; border-radius: calc(var(--x-rl) - 5px); }
.ax-mp__row { display: flex; align-items: center; gap: 9px; padding: 6px 7px; border-radius: calc(var(--x-rl) - 5px); cursor: pointer; transition: background-color .12s; }
.ax-mp__row[data-lit] { background: var(--x-subtle); }
.ax-mp__name { flex: 1; display: grid; line-height: 17px; font-weight: 500; }
.ax-mp small { font-size: 11.5px; font-weight: 400; color: var(--x-muted); }
.ax-mp__bars { display: flex; gap: 8px; }
.ax-mp__bars > span { display: flex; gap: 1.5px; }
.ax-mp__bars i { width: 4px; height: 10px; border-radius: 1px; background: var(--x-border); transition: background-color .15s; }
.ax-mp__bars i[data-on] { background: var(--x-faint); }
.ax-mp__row[data-lit] .ax-mp__bars i[data-on] { background: var(--x-blue); }
.ax-mp__check { width: 14px; display: grid; }
.ax-mp__legend { display: flex; justify-content: flex-end; gap: 8px; padding: 3px 30px 4px 0; font-size: 9px; line-height: 12px; color: var(--x-faint); }
.ax-mp__legend span { width: 26px; text-align: center; } .ax-mp__legend span:nth-child(2) { width: 30px; }
.ax-mp__set { display: grid; gap: 8px; margin: 0 7px; padding: 9px 0; border-top: 1px solid var(--x-border); }
.ax-mp__effort { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); padding: 2px; border-radius: var(--x-r); background: var(--x-subtle); }
.ax-mp__effort button { position: relative; z-index: 1; height: 24px; text-align: center; font-size: 12px; color: var(--x-muted); }
.ax-mp__effort button[aria-checked="true"] { color: var(--x-ink); font-weight: 500; }
.ax-mp__effort > i { position: absolute; inset: 2px auto 2px 2px; width: calc((100% - 4px) / 3); border-radius: calc(var(--x-r) - 1px); background: var(--x-surface); box-shadow: var(--x-shadow); transition: transform .25s var(--x-ease); }
.ax-mp__foot { display: flex; justify-content: space-between; margin: 0 7px; padding: 8px 0 5px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
@media (pointer: coarse) { .ax-mp__row { padding-block: 10px; } .ax-mp__effort button { height: 34px; } }
`;
