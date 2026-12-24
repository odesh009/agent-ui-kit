"use client";
import { useEffect, useId, useMemo, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AxButton, Icon, Live, Mark, Styles, cx } from "../lib/core";
import { AgentStyles, Tag, clamp } from "../lib/agent";
import { Checkbox } from "./checkbox";
import { Popover } from "./popover";

export type TagTone = "blue" | "violet" | "pink" | "green" | "amber" | "gray";
export type DataColumn = {
  key: string;
  label: string;
  icon?: ReactNode;
  /** Width in px */
  width?: number;
  type?: "title" | "tag" | "link" | "number" | "text";
  /** false locks one column */
  editable?: boolean;
  /** Tags to pick from – those in the rows when left out */
  options?: string[];
  /** Formats a number */
  format?: (n: number) => string;
};
export type DataRow = { id: string; logo?: ReactNode; [key: string]: unknown };
export type DataTableProps = {
  /** Heading of the card, also the grid's accessible name */
  title?: string;
  /** Icon in front of the heading */
  icon?: ReactNode;
  columns: DataColumn[];
  /** Starting rows */
  rows: DataRow[];
  /** Tag color per tag text */
  tagTones?: Record<string, TagTone>;
  /** false keeps selection and copy, but turns off every change */
  editable?: boolean;
  /** Called with all rows after every change */
  onRowsChange?: (rows: DataRow[]) => void;
  /** Called with the ids of the checked rows */
  onSelectionChange?: (ids: string[]) => void;
  className?: string;
};

export const TextColumnIcon = () => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.750" strokeLinecap="round" aria-hidden="true"><path d="M5 7V5h14v2M12 5v14M9 19h6" /></svg>;
export const TagColumnIcon = () => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.750" strokeLinejoin="round" aria-hidden="true"><path d="M4 5v6l9 9 7-7-9-9H5a1 1 0 00-1 1z" /><circle cx="8.500" cy="8.500" r=".8" fill="currentColor" /></svg>;

type Range = { r: number; c: number; r2: number; c2: number };
const WIDTHS = { title: 200, tag: 140, link: 190, number: 110, text: 180 };
const grouped = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 }).format(n).replace("-", "−");
const raw = (v: unknown) => (v == null ? "" : String(v));
const parse = (column: DataColumn, text: string): unknown => {
  const plain = text.trim();
  if (!plain) return null;
  if (column.type !== "number") return plain;
  const n = Number(plain.replace(/−/g, "-").replace(/[\s,$€£%]/g, ""));
  return Number.isFinite(n) ? n : plain;
};
const href = (text: string) => (/^https?:\/\//i.test(text) ? text : /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(text) ? `https://${text}` : undefined);
/** Tab-separated text like Excel and Google Sheets: cells with tabs, breaks or quotes are quoted */
const toText = (cells: string[][]) => cells.map((row) => row.map((c) => (/[\t\n\r"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join("\t")).join("\n");
function fromText(text: string) {
  const rows: string[][] = [[""]];
  let quoted = false;
  const body = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  for (let i = 0; i < body.length; i++) {
    const c = body[i], row = rows[rows.length - 1], at = row.length - 1;
    if (quoted) { if (c !== '"') row[at] += c; else if (body[i + 1] === '"') { row[at] += c; i++; } else quoted = false; }
    else if (c === '"' && row[at] === "") quoted = true;
    else if (c === "\t") row.push("");
    else if (c === "\n") rows.push([""]);
    else row[at] += c;
  }
  return rows;
}

export function DataTable({ title, icon, columns, rows: initial, tagTones = {}, editable = true, onRowsChange, onSelectionChange, className }: DataTableProps) {
  const id = useId();
  const grid = useRef<HTMLTableElement>(null), editor = useRef<HTMLTableCellElement>(null), dragging = useRef(false), added = useRef(0);
  const [rows, setRows] = useState(initial);
  const [past, setPast] = useState<DataRow[][]>([]);
  const [future, setFuture] = useState<DataRow[][]>([]);
  const [order, setOrder] = useState<{ key: string; dir: 1 | -1; ids: string[] } | null>(null);
  const [range, setRange] = useState<Range>({ r: 0, c: 0, r2: 0, c2: 0 });
  const [touched, setTouched] = useState(false);
  const [edit, setEdit] = useState<{ value: string; option: number } | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [note, setNote] = useState("");

  // The order is taken when sorting, so a row doesn't jump away while it is edited
  const shown = useMemo(() => {
    if (!order) return rows;
    const at = new Map(order.ids.map((k, i) => [k, i]));
    return rows.map((row, i) => ({ row, at: at.get(row.id) ?? order.ids.length + i })).sort((a, b) => a.at - b.at).map((x) => x.row);
  }, [rows, order]);
  const R = shown.length, C = columns.length;
  const active = { r: clamp(range.r, 0, Math.max(0, R - 1)), c: clamp(range.c, 0, Math.max(0, C - 1)) };
  const box = { top: Math.min(active.r, range.r2), bottom: Math.min(R - 1, Math.max(active.r, range.r2)), left: Math.min(active.c, range.c2), right: Math.min(C - 1, Math.max(active.c, range.c2)) };
  const column = columns[active.c], cell = shown[active.r]?.[column?.key];
  const can = (c: DataColumn | undefined) => editable && !!c && c.editable !== false;

  const focus = (r: number, c: number) => grid.current?.querySelector<HTMLElement>(`[data-cell="${r}:${c}"]`)?.focus();
  const wantFocus = useRef(false);
  useEffect(() => { if (wantFocus.current && !edit) { wantFocus.current = false; focus(active.r, active.c); } });
  const select = (next: Range) => { wantFocus.current = true; setTouched(true); setRange(next); const n = (Math.abs(next.r2 - next.r) + 1) * (Math.abs(next.c2 - next.c) + 1); setNote(n > 1 ? `${n} cells selected` : ""); };
  const move = (r: number, c: number) => select({ r: clamp(r, 0, R - 1), c: clamp(c, 0, C - 1), r2: clamp(r, 0, R - 1), c2: clamp(c, 0, C - 1) });

  const commit = (next: DataRow[]) => { setPast((p) => [...p.slice(-99), rows]); setFuture([]); setRows(next); onRowsChange?.(next); };
  const travel = (from: DataRow[][], setFrom: typeof setPast, setTo: typeof setPast, name: string) => {
    const next = from[from.length - 1];
    if (!editable || !next) return;
    setFrom(from.slice(0, -1)); setTo((t) => [...t, rows]); setRows(next); onRowsChange?.(next); setNote(name);
  };
  /** Writes texts by row id and column */
  const write = (changes: Map<string, Record<string, unknown>>, extra: DataRow[] = []) => {
    const same = !extra.length && rows.every((row) => { const c = changes.get(row.id); return !c || Object.entries(c).every(([k, v]) => (row[k] ?? null) === v); });
    if (!same) commit([...rows.map((row) => (changes.has(row.id) ? { ...row, ...changes.get(row.id) } : row)), ...extra]);
  };
  const fresh = (): DataRow => { let next: string; do next = `row-${++added.current}`; while (rows.some((row) => row.id === next)); return { id: next }; };
  const clear = () => write(new Map(shown.slice(box.top, box.bottom + 1).map((row) => [row.id, Object.fromEntries(columns.slice(box.left, box.right + 1).filter(can).map((c) => [c.key, null]))])));
  const check = (ids: string[]) => { setChecked(ids); onSelectionChange?.(ids); };
  const toggle = (row: DataRow) => check(checked.includes(row.id) ? checked.filter((k) => k !== row.id) : [...checked, row.id]);
  const removeChecked = () => { commit(rows.filter((row) => !checked.includes(row.id))); setNote(`${checked.length} rows deleted`); setOrder((o) => o && { ...o, ids: o.ids.filter((k) => !checked.includes(k)) }); check([]); };
  const addRow = () => { const row = fresh(); commit([...rows, row]); wantFocus.current = true; setTouched(true); setRange({ r: R, c: 0, r2: R, c2: 0 }); };

  const sort = (key: string) => {
    const dir = order?.key !== key ? 1 : order.dir === 1 ? -1 : 0;
    if (!dir) { setOrder(null); return setNote("Sorting off"); }
    const value = (row: DataRow) => row[key];
    const ids = [...rows].sort((a, b) => {
      const x = value(a), y = value(b);
      if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1; // empty cells stay last
      return dir * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en", { numeric: true, sensitivity: "base" }));
    }).map((row) => row.id);
    setOrder({ key, dir, ids });
    setNote(`Sorted by ${columns.find((c) => c.key === key)?.label}, ${dir === 1 ? "ascending" : "descending"}`);
  };

  /* Editing */
  const tags = column?.type === "tag" ? [...new Set([...(column.options ?? []), ...rows.map((row) => raw(row[column.key])).filter(Boolean)])] : [];
  const typed = edit?.value.trim() ?? "";
  const matches = edit && column?.type === "tag" ? tags.filter((t) => !typed || typed === raw(cell) || t.toLowerCase().includes(typed.toLowerCase())) : [];
  const start = (value = raw(cell)) => { if (can(column) && shown[active.r]) { setRange({ ...active, r2: active.r, c2: active.c }); setEdit({ value, option: -1 }); } };
  const finish = (value: string | null, dr = 0, dc = 0) => {
    if (!edit) return;
    setEdit(null);
    if (value !== null && value !== raw(cell)) write(new Map([[shown[active.r].id, { [column.key]: parse(column, value) }]]));
    if (dr || dc) tab(dr, dc); else { wantFocus.current = true; }
  };
  const tab = (dr: number, dc: number) => { let r = active.r + dr, c = active.c + dc; if (c >= C) { c = 0; r++; } if (c < 0) { c = C - 1; r--; } move(r, c); };
  const editKeys = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.nativeEvent.isComposing) return;
    const option = matches[edit!.option];
    if (e.key === "Escape") { e.preventDefault(); finish(null); }
    else if (e.key === "Enter") { e.preventDefault(); finish(option ?? edit!.value, 1); }
    else if (e.key === "Tab") { e.preventDefault(); finish(option ?? edit!.value, 0, e.shiftKey ? -1 : 1); }
    else if (matches.length && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); setEdit({ ...edit!, option: (edit!.option + (e.key === "ArrowDown" ? 1 : -1) + matches.length + (edit!.option < 0 && e.key === "ArrowUp" ? 1 : 0)) % matches.length }); }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!(e.target as HTMLElement).dataset.cell || !R || !C) return;
    const key = e.key, mod = e.metaKey || e.ctrlKey;
    const step = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, [number, number]>)[key];
    if (step) {
      e.preventDefault();
      const from = e.shiftKey ? { r: range.r2, c: range.c2 } : active, far = mod ? 1e6 : 1;
      const r = clamp(from.r + step[0] * far, 0, R - 1), c = clamp(from.c + step[1] * far, 0, C - 1);
      return e.shiftKey ? select({ ...active, r2: r, c2: c }) : move(r, c);
    }
    if (mod) {
      const letter = key.toLowerCase();
      if (letter === "a") { e.preventDefault(); select({ r: 0, c: 0, r2: R - 1, c2: C - 1 }); }
      else if (letter === "z") { e.preventDefault(); if (e.shiftKey) travel(future, setFuture, setPast, "Redone"); else travel(past, setPast, setFuture, "Undone"); }
      else if (letter === "y") { e.preventDefault(); travel(future, setFuture, setPast, "Redone"); }
      return;
    }
    if (key === "Tab") {
      const last = e.shiftKey ? !active.r && !active.c : active.r === R - 1 && active.c === C - 1;
      if (!last) { e.preventDefault(); tab(0, e.shiftKey ? -1 : 1); } // at the ends Tab leaves the grid
    } else if (key === "Enter" || key === "F2") { e.preventDefault(); if (can(column)) start(); else if (key === "Enter") move(active.r + 1, active.c); }
    else if (key === "Escape") move(active.r, active.c);
    else if (key === "Delete" || key === "Backspace") { e.preventDefault(); if (editable) clear(); }
    else if (key === " " && e.shiftKey) { e.preventDefault(); toggle(shown[active.r]); }
    else if (key.length === 1 && !e.altKey) { e.preventDefault(); start(key); }
  };
  const copy = (cut: boolean) => (e: ClipboardEvent) => {
    if (edit || !R || !C) return;
    e.preventDefault();
    e.clipboardData.setData("text/plain", toText(shown.slice(box.top, box.bottom + 1).map((row) => columns.slice(box.left, box.right + 1).map((c) => raw(row[c.key])))));
    if (cut && editable) clear();
    setNote(cut && editable ? "Cut" : "Copied");
  };
  const paste = (e: ClipboardEvent) => {
    if (edit || !editable || !C) return;
    e.preventDefault();
    const cells = fromText(e.clipboardData.getData("text/plain"));
    // One cell fills the whole range; a block goes in from its top left corner and adds rows when it is longer
    const fill = cells.length === 1 && cells[0].length === 1, high = fill ? box.bottom - box.top + 1 : cells.length, wide = fill ? box.right - box.left + 1 : Math.min(C - box.left, Math.max(...cells.map((row) => row.length)));
    const changes = new Map<string, Record<string, unknown>>(), extra: DataRow[] = [];
    for (let i = 0; i < high; i++) {
      const values = Object.fromEntries(columns.slice(box.left, box.left + wide).flatMap((c, k) => { const text = fill ? cells[0][0] : cells[i][k]; return can(c) && text !== undefined ? [[c.key, parse(c, text)]] : []; }));
      const row = shown[box.top + i];
      if (row) changes.set(row.id, values); else extra.push({ ...fresh(), ...values });
    }
    write(changes, extra);
    select({ r: box.top, c: box.left, r2: box.top + high - 1, c2: box.left + wide - 1 });
    setNote("Pasted");
  };

  const press = (r: number, c: number) => (e: PointerEvent) => {
    if (e.button || (edit && r === active.r && c === active.c)) return;
    if (e.shiftKey) { e.preventDefault(); return select({ ...active, r2: r, c2: c }); }
    if (e.pointerType === "mouse") dragging.current = true;
    move(r, c);
  };
  useEffect(() => { const up = () => { dragging.current = false; }; window.addEventListener("pointerup", up); return () => window.removeEventListener("pointerup", up); }, []);

  const tag = (text: string) => <Tag tone={tagTones[text] === "violet" ? "purple" : tagTones[text] ?? "gray"}>{text}</Tag>;
  const view = (row: DataRow, c: DataColumn) => {
    const v = row[c.key], text = raw(v), url = c.type === "link" ? href(text) : undefined;
    if (c.type === "title") return <>{!!(row.logo || text) && <Mark name={text || "?"} size={18}>{row.logo as ReactNode}</Mark>}<span className="ax-cut" title={text}>{text}</span></>;
    if (!text) return null;
    if (c.type === "tag") return tag(text);
    if (url) return <a href={url} target="_blank" rel="noreferrer" tabIndex={-1} className="ax-cut" title={text}>{text.replace(/^https?:\/\/(www\.)?|\/$/g, "")}</a>;
    return <span className="ax-cut" title={text}>{typeof v === "number" ? (Number.isFinite(v) ? (c.format ?? grouped)(v) : "–") : text}</span>;
  };
  const some = checked.filter((k) => rows.some((row) => row.id === k)).length;

  return (
    <section className={cx("ax ax-card ax-data-table", className)} aria-label={title}>
      <Styles id="data-table" css={css} />
      <AgentStyles />
      <header>{icon && <span className="ax-data-table__icon" aria-hidden="true">{icon}</span>}<h3 id={`${id}-title`} className="ax-cut">{title ?? "Table"}</h3>
        {some > 0 ? <div className="ax-data-table__picked"><span className="ax-num">{some} selected</span>{editable && <AxButton onClick={removeChecked}><Icon name="trash" size={14} />Delete</AxButton>}</div> : <span className="ax-data-table__count ax-num">{R} {R === 1 ? "row" : "rows"}</span>}</header>
      <div className="ax-data-table__scroll">
        <table ref={grid} role="grid" aria-labelledby={`${id}-title`} aria-multiselectable="true" aria-readonly={!editable || undefined} aria-rowcount={R + 1} onKeyDown={onKeyDown} onCopy={copy(false)} onCut={copy(true)} onPaste={paste} style={{ minWidth: 40 + columns.reduce((n, c) => n + (c.width ?? WIDTHS[c.type ?? "text"]), 0) }}>
          <colgroup><col style={{ width: 40 }} />{columns.map((c) => <col key={c.key} style={{ width: c.width ?? WIDTHS[c.type ?? "text"] }} />)}</colgroup>
          <thead><tr>
            <th scope="col" className="ax-data-table__check"><Checkbox aria-label="Select all rows" checked={R > 0 && some === R} indeterminate={some > 0 && some < R} disabled={!R} onChange={() => check(some === R ? [] : rows.map((row) => row.id))} /></th>
            {columns.map((c) => { const dir = order?.key === c.key ? order.dir : 0; return <th key={c.key} scope="col" aria-sort={dir ? (dir === 1 ? "ascending" : "descending") : "none"}><button type="button" onClick={() => sort(c.key)} data-end={c.type === "number" || undefined}>{c.icon}<span className="ax-cut">{c.label}</span><Icon name="up" size={12} className="ax-data-table__arrow" data-dir={dir || undefined} /></button></th>; })}
          </tr></thead>
          <tbody>{shown.map((row, r) => (
            <tr key={row.id} data-checked={checked.includes(row.id) || undefined} aria-rowindex={r + 2}>
              <td className="ax-data-table__check"><Checkbox tabIndex={-1} aria-label={`Select ${raw(row[(columns.find((c) => c.type === "title") ?? columns[0])?.key]) || `row ${r + 1}`}`} checked={checked.includes(row.id)} onChange={() => toggle(row)} /></td>
              {columns.map((c, k) => {
                const here = r === active.r && k === active.c, inside = touched && r >= box.top && r <= box.bottom && k >= box.left && k <= box.right, open = here && !!edit;
                return (
                  <td key={c.key} ref={open ? editor : undefined} data-cell={`${r}:${k}`} tabIndex={here ? 0 : -1} aria-selected={inside} data-active={(touched && here) || undefined} data-in={(inside && (box.top !== box.bottom || box.left !== box.right)) || undefined} data-type={c.type} data-editing={open || undefined} onPointerDown={press(r, k)} onPointerEnter={() => { if (dragging.current && (r !== range.r2 || k !== range.c2)) select({ ...active, r2: r, c2: k }); }} onFocus={(e) => { if (e.target === e.currentTarget && !touched) setTouched(true); }} onDoubleClick={() => start()}>
                    {open ? <>
                      <input autoFocus aria-label={`${c.label}, row ${r + 1}`} value={edit.value} inputMode={c.type === "number" ? "decimal" : undefined} onChange={(e) => setEdit({ value: e.target.value, option: -1 })} onKeyDown={editKeys} onBlur={() => finish(edit.value)} {...(c.type === "tag" && { role: "combobox", "aria-expanded": true, "aria-controls": `${id}-tags`, "aria-activedescendant": edit.option >= 0 ? `${id}-tag-${edit.option}` : undefined })} />
                      {c.type === "tag" && (matches.length > 0 || !!typed) && <Popover open anchor={editor} align="start" offset={4} width={190} onClose={() => {}} className="ax-data-table__pop"><div className="ax" role="listbox" id={`${id}-tags`} aria-label={c.label} onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}>
                        {matches.map((t, i) => <div key={t} id={`${id}-tag-${i}`} role="option" aria-selected={t === raw(cell)} data-on={i === edit.option || undefined} onPointerMove={() => i !== edit.option && setEdit({ ...edit, option: i })} onClick={() => finish(t)}>{tag(t)}{t === raw(cell) && <Icon name="check" size={14} />}</div>)}
                        {!!typed && !tags.some((t) => t.toLowerCase() === typed.toLowerCase()) && <div role="option" aria-selected={false} data-on={edit.option < 0 || undefined} onClick={() => finish(typed)}><Icon name="plus" size={13} /><span className="ax-cut">Add “{typed}”</span></div>}
                      </div></Popover>}
                    </> : <div>{view(row, c)}</div>}
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
        {!R && <p className="ax-data-table__none">No rows yet</p>}
      </div>
      {editable && <footer><AxButton onClick={addRow}><Icon name="plus" size={14} />Add row</AxButton></footer>}
      <Live>{note}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-data-table { width: 100%; overflow: hidden; } .ax-data-table header { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 8px 0 14px; } .ax-data-table h3 { font-size: 13px; font-weight: 600; } .ax-data-table__icon { display: grid; color: var(--x-muted); } .ax-data-table__icon > svg { width: 16px; height: 16px; } .ax-data-table__count, .ax-data-table__picked { margin-left: auto; padding-right: 6px; font-size: 12px; color: var(--x-faint); } .ax-data-table__picked { display: flex; align-items: center; gap: 6px; padding: 0; color: var(--x-muted); animation: ax-in .2s var(--x-ease); }
.ax-data-table__scroll { overflow-x: auto; scrollbar-width: thin; border-block: 1px solid var(--x-border); } .ax-data-table table { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; user-select: none; }
.ax-data-table :is(th, td) { height: 34px; padding: 0; text-align: left; font-weight: 400; border-right: 1px solid var(--x-border); border-bottom: 1px solid var(--x-border); } .ax-data-table :is(th, td):last-child { border-right: 0; } .ax-data-table tbody tr:last-child td { border-bottom: 0; }
.ax-data-table th { font-size: 12px; color: var(--x-muted); } .ax-data-table th button { display: flex; align-items: center; gap: 6px; width: 100%; height: 100%; padding: 0 10px; min-height: 33px; } .ax-data-table th button:hover { background: var(--x-subtle); color: var(--x-ink); } .ax-data-table th button:focus-visible { outline-offset: -2px; } .ax-data-table th button > svg { flex: none; color: var(--x-faint); }
.ax-data-table__arrow { opacity: 0; margin-left: auto; transition: transform .22s var(--x-ease), opacity .14s; } .ax-data-table th button:is(:hover, :focus-visible) .ax-data-table__arrow { opacity: .5; } .ax-data-table__arrow[data-dir] { opacity: 1 !important; color: var(--x-ink) !important; } .ax-data-table__arrow[data-dir="-1"] { transform: rotate(180deg); }
.ax-data-table .ax-data-table__check { padding: 0 0 0 12px; border-right: 0; } .ax-data-table tr[data-checked] td { background: color-mix(in srgb, var(--x-blue) 5%, transparent); } .ax-data-table tbody tr:hover td { background: color-mix(in srgb, var(--x-subtle) 60%, transparent); }
.ax-data-table td { position: relative; cursor: cell; } .ax-data-table [data-cell] > div:first-child { display: flex; align-items: center; gap: 8px; height: 33px; padding: 0 10px; overflow: hidden; } .ax-data-table [data-type="number"] > div:first-child { justify-content: flex-end; font-variant-numeric: tabular-nums; } .ax-data-table [data-type="title"] { font-weight: 500; } .ax-data-table td a { color: var(--x-muted); text-decoration: underline; text-decoration-color: var(--x-border2); text-underline-offset: 3px; } .ax-data-table td a:hover { color: var(--x-ink); }
.ax-data-table tbody td[data-in] { background: color-mix(in srgb, var(--x-blue) 10%, transparent); } .ax-data-table td[data-cell]:focus { outline: none; } .ax-data-table td[data-active]::after { content: ""; position: absolute; inset: -1px; border: 1.500px solid var(--x-border2); border-radius: 2px; pointer-events: none; } .ax-data-table table:focus-within td[data-active]::after { border-color: var(--x-blue); }
.ax-data-table td input:not([type="checkbox"]) { position: absolute; inset: 0; width: 100%; padding: 0 10px; background: var(--x-surface); cursor: text; user-select: text; } .ax-data-table [data-type="number"] input { text-align: right; }
.ax-data-table__pop [role="listbox"] { max-height: 220px; overflow-y: auto; } .ax-data-table__pop [role="option"] { display: flex; align-items: center; gap: 6px; min-height: 30px; padding: 0 7px; border-radius: var(--x-rs); font-size: 12px; cursor: pointer; } .ax-data-table__pop [data-on] { background: var(--x-subtle); } .ax-data-table__pop [role="option"] > svg:last-child { margin-left: auto; }
.ax-data-table__none { padding: 28px 0; text-align: center; font-size: 12px; color: var(--x-faint); } .ax-data-table footer { padding: 6px 8px; }
@media (pointer: coarse) { .ax-data-table__check input { width: 18px !important; height: 18px !important; } .ax-data-table__check label { min-width: 36px; min-height: 36px; margin: -2px -9px; padding: 9px; } }
`;
