"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Avatar } from "./avatar";
import { Icon, Live, Styles, cx, useControllable, useOutside, useWidth } from "../lib/core";

export type ComboboxOption = {
  value: string;
  label: string;
  hint?: string;
  /** An image URL, or true for initials */
  avatar?: string | true;
  /** A colored dot */
  color?: string;
  icon?: ReactNode;
  group?: string;
  keywords?: string;
};
export type ComboboxProps = {
  options: ComboboxOption[];
  /** Many as chips, or one – which closes the list */
  multiple?: boolean;
  value?: string[];
  defaultValue?: string[];
  onChange?: (value: string[], options: ComboboxOption[]) => void;
  placeholder?: string;
  creatable?: boolean;
  onCreate?: (text: string) => ComboboxOption | void;
  createLabel?: (text: string) => string;
  maxVisibleTags?: number;
  label?: string;
  defaultOpen?: boolean;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
};
type Row = { option: ComboboxOption; create?: boolean };

export function Combobox({ options, multiple = true, value: valueProp, defaultValue = [], onChange, placeholder = "Search…", creatable = false, onCreate, createLabel = (t) => `Create “${t}”`, maxVisibleTags = Infinity, label, defaultOpen = false, emptyText = "No results", disabled = false, className }: ComboboxProps) {
  const [created, setCreated] = useState<ComboboxOption[]>([]);
  const all = [...options, ...created.filter((c) => !options.some((o) => o.value === c.value))];
  const [value, setValue] = useControllable<string[]>(valueProp, multiple ? defaultValue : defaultValue.slice(0, 1));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(defaultOpen);
  const [active, setActive] = useState(0);
  const [armed, setArmed] = useState(false);
  const [note, setNote] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const width = useWidth(field, 400);
  const id = useId();
  const chosen = value.map((v) => all.find((o) => o.value === v) ?? { value: v, label: v });
  const q = query.trim().toLowerCase();

  const found = q ? all.filter((o) => `${o.label} ${o.hint ?? ""} ${o.keywords ?? ""}`.toLowerCase().includes(q)) : all;
  const names = [...new Set(found.map((o) => o.group ?? ""))];
  const rows: Row[] = names.flatMap((n) => found.filter((o) => (o.group ?? "") === n).map((option) => ({ option })));
  if (creatable && q && !all.some((o) => o.label.toLowerCase() === q)) rows.push({ option: { value: query.trim(), label: query.trim() }, create: true });
  const current = Math.min(active, rows.length - 1);

  useOutside(open, root, () => setOpen(false));
  useEffect(() => { if (open) root.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: "nearest" }); }, [current, open]);

  // The field stays one line: chips that don't fit are counted in "+N"
  let room = width - 110;
  let fit = 0;
  while (fit < chosen.length && fit < maxVisibleTags && (room -= Math.min(150, chosen[fit].label.length * 6.8 + (chosen[fit].avatar ? 52 : chosen[fit].color || chosen[fit].icon ? 46 : 32)) + 4) > 0) fit++;
  const chips = multiple ? chosen.slice(0, Math.max(fit, Math.min(1, chosen.length, maxVisibleTags))) : [];
  const rest = multiple ? chosen.length - chips.length : 0;

  const commit = (next: string[], extra?: ComboboxOption) => { setValue(next); onChange?.(next, next.map((v) => [...all, ...(extra ? [extra] : [])].find((o) => o.value === v) ?? { value: v, label: v })); };
  const remove = (o: ComboboxOption) => { const next = value.filter((v) => v !== o.value); commit(next); setNote(`${o.label} removed, ${next.length} selected`); };
  const pick = (row?: Row) => {
    if (!row) return;
    let option = row.option;
    if (row.create) { option = onCreate?.(option.label) ?? option; setCreated((c) => [...c, option]); }
    setQuery("");
    if (value.includes(option.value)) { if (multiple) remove(option); else setOpen(false); return; }
    const next = multiple ? [...value, option.value] : [option.value];
    commit(next, option);
    setNote(`${option.label} ${row.create ? "created and " : ""}selected${multiple ? `, ${next.length} in total` : ""}`);
    if (!multiple) setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key !== "Backspace") setArmed(false);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else if (rows.length) setActive((current + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
    } else if (e.key === "Enter") { if (open) { e.preventDefault(); pick(rows[current]); } }
    else if (e.key === "Escape") { if (open || query) { e.preventDefault(); e.stopPropagation(); } if (open) setOpen(false); else setQuery(""); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key === "Backspace" && !query && chosen.length) { if (!multiple || armed) { remove(chosen[chosen.length - 1]); setArmed(false); } else { setArmed(true); setNote(`${chosen[chosen.length - 1].label} – press Backspace again to remove`); } }
  };
  const glyph = (o: ComboboxOption, size: 20 | 24) => o.avatar ? <Avatar name={o.label} src={o.avatar === true ? undefined : o.avatar} size={size} aria-hidden="true" /> : o.icon ? <span className="ax-cb__icon">{o.icon}</span> : o.color ? <i className="ax-cb__dot" style={{ background: o.color }} /> : null;
  const single = !multiple ? chosen[0] : undefined;

  return (
    <div ref={root} className={cx("ax ax-cb", className)} data-disabled={disabled || undefined}>
      <Styles id="cb" css={css} />
      {label && <label htmlFor={`${id}-input`}>{label}</label>}
      <div ref={field} className="ax-cb__field" onMouseDown={(e) => { if (e.target === input.current || disabled) return; e.preventDefault(); input.current?.focus(); setOpen(true); }}>
        {chips.map((o, i) => <span className="ax-cb__chip" key={o.value} data-armed={(armed && !rest && i === chips.length - 1) || undefined}>{glyph(o, 20)}<span className="ax-cut">{o.label}</span><button type="button" tabIndex={-1} aria-label={`Remove ${o.label}`} disabled={disabled} onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }} onClick={() => remove(o)}><Icon name="close" size={11} strokeWidth={2.25} /></button></span>)}
        {rest > 0 && <span className="ax-cb__chip ax-cb__rest ax-num" key={`+${rest}`} data-armed={armed || undefined} title={chosen.slice(chips.length).map((o) => o.label).join(", ")}>+{rest}</span>}
        {single && !query && glyph(single, 20)}
        <input ref={input} id={`${id}-input`} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-label={label ?? placeholder} aria-activedescendant={open && rows.length ? `${id}-${current}` : undefined} disabled={disabled} autoComplete="off" spellCheck={false}
          placeholder={single ? single.label : chosen.length ? "" : placeholder} data-picked={!!single || undefined} value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }} onKeyDown={onKey} onClick={() => setOpen(true)} />
        <Icon name="chevron" size={14} />
      </div>
      {open && !disabled && (
        <div className="ax-pop ax-cb__pop">
          <div role="listbox" id={`${id}-list`} aria-label={label ?? "Options"} aria-multiselectable={multiple || undefined} onMouseDown={(e) => e.preventDefault()}>
            {rows.map(({ option, create }, i) => {
              const picked = value.includes(option.value);
              const title = !create && option.group && rows[i - 1]?.option.group !== option.group;
              return (
                <div role="presentation" key={create ? "create" : option.value}>
                  {title && <div className="ax-cb__group">{option.group}</div>}
                  <div role="option" id={`${id}-${i}`} aria-selected={picked} data-active={i === current} className="ax-cb__row" onPointerMove={() => i !== current && setActive(i)} onClick={() => pick({ option, create })}>
                    {create ? <><Icon name="plus" /><span className="ax-cut">{createLabel(option.label)}</span></> : <>{glyph(option, 24)}<span className="ax-cut">{match(option.label, q)}</span>{option.hint && <span className="ax-cut ax-cb__hint">{option.hint}</span>}{picked && <Icon name="check" className="ax-cb__check" strokeWidth={2.25} />}</>}
                  </div>
                </div>
              );
            })}
            {!rows.length && <div className="ax-cb__none">{emptyText}</div>}
          </div>
          {multiple && <div className="ax-cb__count"><span className="ax-num">{value.length} selected</span>{value.length > 0 && <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => { commit([]); setNote("Selection cleared"); }}>Clear</button>}</div>}
        </div>
      )}
      <Live>{note}</Live>
    </div>
  );
}

function match(text: string, q: string) {
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  return at < 0 ? text : <>{text.slice(0, at)}<mark>{text.slice(at, at + q.length)}</mark>{text.slice(at + q.length)}</>;
}

const css = /* css */ `
.ax-cb { position: relative; width: 100%; } .ax-cb[data-disabled] { opacity: .5; } .ax-cb > label { display: block; margin-bottom: 6px; font-weight: 500; }
.ax-cb__field { display: flex; align-items: center; gap: 4px; height: 34px; padding: 0 9px 0 5px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: var(--x-shadow); cursor: text; } .ax-cb__field:focus-within { box-shadow: 0 0 0 2px var(--x-focus); } .ax-cb__field > svg { color: var(--x-faint); flex: none; }
.ax-cb__field input { flex: 1; min-width: 50px; padding-left: 4px; } .ax-cb__field input[data-picked]::placeholder { color: var(--x-ink); }
.ax-cb__chip { display: inline-flex; align-items: center; gap: 5px; max-width: 150px; height: 24px; padding: 0 3px 0 7px; border-radius: var(--x-rs); background: var(--x-subtle); font-size: 12px; flex: none; animation: ax-pop .2s var(--x-ease); transition: box-shadow .15s; } .ax-cb__chip:has(.ax-cb__icon, [class*="ui-"]) { padding-left: 3px; } .ax-cb__rest { padding: 0 7px; color: var(--x-muted); } .ax-cb__chip[data-armed] { box-shadow: 0 0 0 1.5px var(--x-red); }
.ax-cb__chip button { position: relative; display: grid; place-items: center; width: 16px; height: 16px; border-radius: 4px; color: var(--x-faint); } .ax-cb__chip button:hover { color: var(--x-ink); background: var(--x-border); }
.ax-cb__dot { width: 8px; height: 8px; flex: none; border-radius: 50%; } .ax-cb__icon { display: grid; place-items: center; width: 18px; height: 18px; flex: none; }
.ax-cb__pop { left: 0; right: 0; top: calc(100% + 6px); overflow: hidden; } .ax-cb__pop [role="listbox"] { max-height: 260px; overflow-y: auto; padding: 5px; }
.ax-cb__group { padding: 7px 8px 3px; font-size: 12px; line-height: 16px; color: var(--x-faint); }
.ax-cb__row { display: flex; align-items: center; gap: 9px; min-height: 34px; padding: 0 8px; border-radius: calc(var(--x-rl) - 5px); cursor: pointer; } .ax-cb__row[data-active="true"] { background: var(--x-subtle); } .ax-cb__hint { color: var(--x-faint); font-size: 12px; } .ax-cb__check { margin-left: auto; flex: none; color: var(--x-blue); animation: ax-pop .2s var(--x-ease); }
.ax-cb mark { background: none; color: var(--x-blue); font-weight: 500; } .ax-cb__none { padding: 20px; text-align: center; color: var(--x-faint); }
.ax-cb__count { display: flex; justify-content: space-between; padding: 7px 13px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); } .ax-cb__count button:hover { color: var(--x-ink); }
@media (pointer: coarse) { .ax-cb__row { min-height: 44px; } .ax-cb__field { height: 44px; } .ax-cb__chip button::after { content: ""; position: absolute; inset: -9px; } }
`;
