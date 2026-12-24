import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ClipboardEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type SVGProps,
} from "react";
import { CodeBlock } from "../components/code-block";
import { ContextMenu, type ContextMenuItem } from "../components/context-menu";
import { DropdownMenu } from "../components/dropdown-menu";
import { EmptyState } from "../components/empty-state";
import { Tooltip } from "../components/tooltip";
import { clamp, formatAgo } from "./agent";
import { copyText, cx, Icon, Live, moveIndex, Styles, useLatest } from "./core";

/* The viewers of the work area: document, sheet, code, image and folder. <ArtifactView> picks one by what the
   artifact holds. The formula engine at the top is plain functions and works without React. */

/* ---------- Types ---------- */

export type SheetFormat = "general" | "number" | "percent" | "currency";
export type SheetCellStyle = { bold?: boolean; format?: SheetFormat };
export type SheetOptions = {
  /** Column widths in px, by column index */
  widths?: Record<number, number>;
  /** Cell styles by "row:col", counted from 0 */
  styles?: Record<string, SheetCellStyle>;
};
export type ArtifactFile = string | {
  name: string;
  /** Bytes */
  size?: number;
  /** ISO date or timestamp */
  modified?: string | number;
  /** e.g. "Spreadsheet" – made from the extension when left out */
  kind?: string;
  /** Makes it a folder */
  files?: ArtifactFile[];
};
export type ArtifactBlock = { x: number; y: number; w: number; h: number; /** 0 (light) to 1 (dark) */ shade?: number };
export type ShellArtifact = {
  /** When it changed last, e.g. "2 min ago" */
  updated?: string;
  /** A page to write in. A bullet that starts with "[ ] " or "[x] " makes a checklist; html is what was written and wins */
  doc?: { title: string; paragraphs?: string[]; bullets?: string[]; html?: string };
  /** Rows of strings, the first the header; a cell that starts with = is a formula */
  table?: string[][];
  /** Widths and styles of the table */
  sheet?: SheetOptions;
  code?: string;
  /** Gray blocks on a 120 × 80 grid, or the address of a picture */
  image?: string | ArtifactBlock[];
  /** A folder: a name without an extension is a subfolder */
  files?: ArtifactFile[];
  /** Your own node */
  preview?: ReactNode;
};

/* ---------- Formula engine ---------- */

export class FormulaError extends Error {
  constructor(public code: string) { super(code); }
}
export type FormulaValue = number | string | boolean | FormulaError;
type Range = { cells: FormulaValue[][] };
type Operand = FormulaValue | Range;
const fail = (code: string): never => { throw new FormulaError(code); };
const isRange = (v: Operand): v is Range => typeof v === "object" && !(v instanceof FormulaError);

/** 0 → A, 26 → AA */
export function columnName(index: number) {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}
const columnIndex = (name: string) => [...name.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const cellName = (row: number, col: number) => `${columnName(col)}${row + 1}`;

/** What a cell without a formula holds: "$1,200", "12%" and "TRUE" become values, the rest stays text */
export function parseCell(text: string): number | string | boolean {
  const t = text.trim();
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === "true";
  if (!/\d/.test(t) || !/^[-+]?[$€£]?(\d{1,3}(,\d{3})+|\d+)?(\.\d*)?(e[+-]?\d+)?%?$/i.test(t)) return text;
  const n = Number(t.replace(/[$€£,%]/g, ""));
  return Number.isNaN(n) ? text : t.endsWith("%") ? n / 100 : n;
}

function toNumber(v: Operand): number {
  if (isRange(v)) return toNumber(single(v));
  if (v instanceof FormulaError) throw v;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return +v;
  if (!v.trim()) return 0;
  const n = parseCell(v);
  return typeof n === "number" ? n : fail("#VALUE!");
}
const toText = (v: Operand): string => {
  const s = single(v);
  if (s instanceof FormulaError) throw s;
  return typeof s === "boolean" ? (s ? "TRUE" : "FALSE") : typeof s === "number" ? plainNumber(s) : s;
};
const toBool = (v: Operand) => { const s = single(v); return typeof s === "boolean" ? s : typeof s === "string" && /^(true|false)$/i.test(s) ? s.toLowerCase() === "true" : toNumber(s) !== 0; };
const single = (v: Operand): FormulaValue => (isRange(v) ? (v.cells.length === 1 && v.cells[0].length === 1 ? v.cells[0][0] : fail("#VALUE!")) : v);
const plainNumber = (n: number) => String(+n.toPrecision(12));

/** The numbers of the arguments: text and blanks inside a range don't count, like in Excel */
function numbers(args: Operand[]) {
  const out: number[] = [];
  for (const a of args) {
    if (!isRange(a)) out.push(toNumber(a));
    else for (const v of a.cells.flat()) { if (v instanceof FormulaError) throw v; if (typeof v === "number") out.push(v); }
  }
  return out;
}
const flat = (args: Operand[]) => args.flatMap((a) => (isRange(a) ? a.cells.flat() : [a]));
const needs = (n: number[]) => (n.length ? n : fail("#DIV/0!"));
const finite = (n: number) => (Number.isFinite(n) ? n : fail("#NUM!"));
const round = (n: number, digits: number, by: (x: number) => number) => {
  const shifted = Number(`${Math.abs(n)}e${digits}`);
  return Number.isNaN(shifted) ? n : Math.sign(n) * (Number(`${by(shifted)}e${-digits}`) || 0);
};
/** ">=10", "<>Done" or a plain value, for SUMIF and COUNTIF */
function criterion(raw: Operand) {
  const v = single(raw);
  const [, op = "=", rest = ""] = typeof v === "string" ? /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(v) ?? [] : [];
  const want = typeof v === "string" ? parseCell(rest) : v;
  return (x: FormulaValue) => !(x instanceof FormulaError) && (typeof x === typeof want ? compare(op, x, want) : op === "<>");
}
function compare(op: string, a: Operand, b: Operand) {
  let x = single(a), y = single(b);
  if (x instanceof FormulaError) throw x;
  if (y instanceof FormulaError) throw y;
  if (x === "" && typeof y === "number") x = 0;
  if (y === "" && typeof x === "number") y = 0;
  const rank = (v: FormulaValue) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2);
  const low = (v: FormulaValue) => (typeof v === "string" ? v.toLowerCase() : v);
  const [p, q] = rank(x) === rank(y) ? [low(x), low(y)] : [rank(x), rank(y)];
  return op === "=" ? p === q : op === "<>" ? p !== q : op === "<" ? p < q : op === ">" ? p > q : op === "<=" ? p <= q : p >= q;
}

const FUNCTIONS: Record<string, (args: Operand[]) => Operand> = {
  SUM: (a) => numbers(a).reduce((s, n) => s + n, 0),
  AVERAGE: (a) => { const n = needs(numbers(a)); return n.reduce((s, x) => s + x, 0) / n.length; },
  MIN: (a) => numbers(a).reduce((m, n) => Math.min(m, n), Infinity),
  MAX: (a) => numbers(a).reduce((m, n) => Math.max(m, n), -Infinity),
  MEDIAN: (a) => { const n = needs(numbers(a)).sort((x, y) => x - y), m = n.length >> 1; return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; },
  COUNT: (a) => flat(a).filter((v) => typeof v === "number").length,
  COUNTA: (a) => flat(a).filter((v) => v !== "").length,
  COUNTIF: ([r, c]) => flat([r]).filter(criterion(c)).length,
  SUMIF: ([r, c, s = r]) => { const ok = criterion(c), sums = flat([s]); return flat([r]).reduce<number>((t, v, i) => { const n = sums[i]; return ok(v) && typeof n === "number" ? t + n : t; }, 0); },
  ROUND: ([n, d = 0]) => round(toNumber(n), toNumber(d), Math.round),
  ROUNDUP: ([n, d = 0]) => round(toNumber(n), toNumber(d), Math.ceil),
  ROUNDDOWN: ([n, d = 0]) => round(toNumber(n), toNumber(d), Math.floor),
  INT: ([n]) => Math.floor(toNumber(n)),
  ABS: ([n]) => Math.abs(toNumber(n)),
  SQRT: ([n]) => finite(Math.sqrt(toNumber(n))),
  POWER: ([a, b]) => finite(toNumber(a) ** toNumber(b)),
  MOD: ([a, b]) => { const n = toNumber(a), d = toNumber(b); return d ? n - d * Math.floor(n / d) : fail("#DIV/0!"); },
  AND: (a) => flat(a).filter((v) => v !== "").every(toBool),
  OR: (a) => flat(a).filter((v) => v !== "").some(toBool),
  NOT: ([v]) => !toBool(v),
  CONCAT: (a) => flat(a).map(toText).join(""),
  LEN: ([v]) => toText(v).length,
  UPPER: ([v]) => toText(v).toUpperCase(),
  LOWER: ([v]) => toText(v).toLowerCase(),
  TRIM: ([v]) => toText(v).trim().replace(/ +/g, " "),
};
const ARGS: Record<string, [number, number]> = { COUNTIF: [2, 2], SUMIF: [2, 3], ROUND: [1, 2], ROUNDUP: [1, 2], ROUNDDOWN: [1, 2], INT: [1, 1], ABS: [1, 1], SQRT: [1, 1], POWER: [2, 2], MOD: [2, 2], NOT: [1, 1], LEN: [1, 1], UPPER: [1, 1], LOWER: [1, 1], TRIM: [1, 1] };
/** The functions a formula may use */
export const formulaFunctions = [...Object.keys(FUNCTIONS), "IF", "IFERROR"].sort();

type Token = { type: "text" | "number" | "ref" | "name" | "op" | "error"; value: string };
function tokenize(source: string) {
  const rule = /\s+|("(?:[^"]|"")*")|((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)|(\$?[a-z]{1,3}\$?\d+)(?![\w(.])|([a-z_][\w.]*)|(<=|>=|<>|[-+*/^&%=<>(),:;])|(#[a-z0-9/]+[!?])/iy;
  const out: Token[] = [];
  while (rule.lastIndex < source.length) {
    const m = rule.exec(source);
    if (!m) return fail("#ERROR!");
    const at = m.slice(1).findIndex((x) => x !== undefined);
    if (at >= 0) out.push({ type: (["text", "number", "ref", "name", "op", "error"] as const)[at], value: m[0] });
  }
  return out;
}

/** Works out a formula ("=SUM(A1:A3)"); `cell` gives the value at a row and a column, counted from 0 */
export function evaluateFormula(source: string, cell: (row: number, col: number) => FormulaValue): FormulaValue {
  type Node = () => Operand;
  try {
    const tokens = tokenize(source.replace(/^=/, ""));
    let i = 0;
    const is = (...ops: string[]) => tokens[i]?.type === "op" && ops.includes(tokens[i].value);
    const eat = (op: string) => { if (!is(op)) fail("#ERROR!"); i++; };
    const at = (ref: string) => { const [, c, r] = /^\$?([a-z]+)\$?(\d+)$/i.exec(ref)!; return +r > 0 ? [+r - 1, columnIndex(c)] : fail("#REF!"); };
    const binary = (next: () => Node, ops: string[], run: (op: string, a: Operand, b: Operand) => Operand) => (): Node => {
      let left = next();
      while (is(...ops)) { const op = tokens[i++].value, a = left, b = next(); left = () => run(op, a(), b()); }
      return left;
    };
    const primary = (): Node => {
      const t = tokens[i++];
      if (!t) return fail("#ERROR!");
      if (t.type === "number") return () => Number(t.value);
      if (t.type === "text") return () => t.value.slice(1, -1).replace(/""/g, '"');
      if (t.type === "error") return () => fail(t.value.toUpperCase());
      if (t.type === "ref") {
        const [r, c] = at(t.value);
        if (!is(":")) return () => cell(r, c);
        i++;
        const end = tokens[i++];
        if (end?.type !== "ref") return fail("#ERROR!");
        const [r2, c2] = at(end.value);
        const top = Math.min(r, r2), left = Math.min(c, c2);
        return () => ({ cells: Array.from({ length: Math.abs(r2 - r) + 1 }, (_, y) => Array.from({ length: Math.abs(c2 - c) + 1 }, (_, x) => cell(top + y, left + x))) });
      }
      if (t.type === "name") {
        const name = t.value.toUpperCase();
        if (!is("(")) return name === "TRUE" ? () => true : name === "FALSE" ? () => false : fail("#NAME?");
        i++;
        const args: Node[] = [];
        while (!is(")")) { args.push(expression()); if (is(",", ";")) i++; else if (!is(")")) return fail("#ERROR!"); }
        i++;
        if (name === "IF") return args.length < 2 || args.length > 3 ? fail("#N/A") : () => (toBool(args[0]()) ? args[1]() : args[2] ? args[2]() : false);
        if (name === "IFERROR") return args.length !== 2 ? fail("#N/A") : () => { try { const v = args[0](); return v instanceof FormulaError ? args[1]() : v; } catch { return args[1](); } };
        const run = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : fail("#NAME?");
        const [min, max] = ARGS[name] ?? [1, Infinity];
        if (args.length < min || args.length > max) return fail("#N/A");
        return () => run(args.map((a) => a()));
      }
      if (t.value === "(") { const inner = expression(); eat(")"); return inner; }
      return fail("#ERROR!");
    };
    const percent = (): Node => { let n = primary(); while (is("%")) { i++; const x = n; n = () => toNumber(x()) / 100; } return n; };
    const unary = (): Node => { if (!is("-", "+")) return percent(); const minus = tokens[i++].value === "-", x = unary(); return () => (minus ? -toNumber(x()) : toNumber(x())); };
    const power = binary(unary, ["^"], (_, a, b) => finite(toNumber(a) ** toNumber(b)));
    const product = binary(power, ["*", "/"], (op, a, b) => { const x = toNumber(a), y = toNumber(b); return op === "*" ? x * y : y ? x / y : fail("#DIV/0!"); });
    const sum = binary(product, ["+", "-"], (op, a, b) => (op === "+" ? toNumber(a) + toNumber(b) : toNumber(a) - toNumber(b)));
    const joined = binary(sum, ["&"], (_, a, b) => toText(a) + toText(b));
    const expression: () => Node = binary(joined, ["=", "<>", "<", ">", "<=", ">="], compare);
    const root = expression();
    if (i < tokens.length) fail("#ERROR!");
    const result = single(root());
    return typeof result === "number" ? (Number.isFinite(result) ? result || 0 : 0) : result === "" ? 0 : result;
  } catch (error) {
    return error instanceof FormulaError ? error : new FormulaError("#ERROR!");
  }
}

/** Values of a whole table, worked out when asked for and only once; a cell that needs itself is #CYCLE! */
export function evaluateSheet(table: string[][]) {
  const done = new Map<string, FormulaValue>();
  const busy = new Set<string>();
  const value = (row: number, col: number): FormulaValue => {
    const raw = table[row]?.[col] ?? "";
    if (!raw.startsWith("=") || raw.length < 2) return parseCell(raw);
    const key = `${row}:${col}`;
    const known = done.get(key);
    if (known !== undefined) return known;
    if (busy.has(key)) return new FormulaError("#CYCLE!");
    busy.add(key);
    const result = evaluateFormula(raw, value);
    busy.delete(key);
    done.set(key, result);
    return result;
  };
  return value;
}

/** How a cell shows its value */
export function formatCell(value: FormulaValue, format: SheetFormat = "general", raw = "") {
  if (value instanceof FormulaError) return value.code;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "string") return value;
  if (format === "general") return raw && !raw.startsWith("=") ? raw : plainNumber(value);
  return new Intl.NumberFormat("en-US", format === "currency" ? { style: "currency", currency: "USD" } : format === "percent" ? { style: "percent", maximumFractionDigits: 1 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

const REFS = /(?<![\w$.])(\$?)([a-z]{1,3})(\$?)(\d+)(?::(\$?)([a-z]{1,3})(\$?)(\d+))?(?![\w(.])/gi;
const outsideText = (formula: string, change: (part: string) => string) => formula.split(/("(?:[^"]|"")*")/).map((p, i) => (i % 2 ? p : change(p))).join("");

/** The formula as it reads after a copy to another place: references move along, $ holds them */
export function shiftFormula(formula: string, rows: number, cols: number) {
  if (!formula.startsWith("=")) return formula;
  const move = (dc: string, c: string, dr: string, r: string) => {
    const col = dc ? columnIndex(c) : columnIndex(c) + cols, row = dr ? +r : +r + rows;
    return col < 0 || row < 1 ? null : `${dc}${columnName(col)}${dr}${row}`;
  };
  return outsideText(formula, (part) => part.replace(REFS, (_, a, b, c, d, e, f, g, h) => {
    const from = move(a, b, c, d), to = f ? move(e, f, g, h) : undefined;
    return from === null || to === null ? "#REF!" : to ? `${from}:${to}` : from;
  }));
}
/** The formula after a row or a column was put in (`by` 1) or taken out (`by` -1) at `at` */
export function adjustFormula(formula: string, axis: "row" | "col", at: number, by: 1 | -1) {
  if (!formula.startsWith("=")) return formula;
  return outsideText(formula, (part) => part.replace(REFS, (_, a, b, c, d, e, f, g, h) => {
    const start = axis === "row" ? +d - 1 : columnIndex(b);
    const write = (dc: string, col: string, dr: string, row: string, n: number) => (axis === "row" ? `${dc}${col}${dr}${n + 1}` : `${dc}${columnName(n)}${dr}${row}`);
    if (!f) return by < 0 && start === at ? "#REF!" : write(a, b, c, d, start >= at ? start + by : start);
    const end = axis === "row" ? +h - 1 : columnIndex(f);
    const from = by > 0 ? (start >= at ? start + 1 : start) : start > at ? start - 1 : start;
    const to = end >= at ? end + by : end;
    return to < from ? "#REF!" : `${write(a, b, c, d, from)}:${write(e, f, g, h, to)}`;
  }));
}

export const toTsv = (rows: string[][]) => rows.map((r) => r.map((c) => (/[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join("\t")).join("\n");
/** Tab-separated text from a spreadsheet, quoted cells included */
export function fromTsv(text: string) {
  const rows: string[][] = [[]];
  const rule = /(?:"((?:[^"]|"")*)"|([^\t\n]*))(\t|\n|$)/y;
  const source = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  for (let m = rule.exec(source); m; m = rule.exec(source)) {
    rows.at(-1)!.push(m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2]);
    if (!m[3]) break;
    if (m[3] === "\n") rows.push([]);
  }
  return rows;
}

/* ---------- One Tab stop per list ---------- */

/** Keeps exactly one `[data-rove]` element inside `root` in the Tab order and moves the focus with the arrows,
    Home and End. The items need no tabIndex of their own. Mark the item to start on with aria-current or aria-selected */
export function useRove(root: RefObject<HTMLElement | null>, axis: "x" | "y" | "both" = "both") {
  const last = useRef<HTMLElement | null>(null);
  const items = useCallback(() => [...(root.current?.querySelectorAll<HTMLElement>("[data-rove]") ?? [])].filter((el) => !(el as HTMLButtonElement).disabled), [root]);
  const mark = useCallback((to?: HTMLElement) => {
    const all = items();
    const stop = to ?? (last.current && all.includes(last.current) ? last.current : all.find((el) => el.matches('[aria-current]:not([aria-current="false"]), [aria-selected="true"], [aria-checked="true"]')) ?? all[0]);
    if (to) last.current = to;
    for (const el of all) el.tabIndex = el === stop ? 0 : -1;
  }, [items]);
  useLayoutEffect(() => mark());
  // The list may show up later than the hook, e.g. after loading or in a dialog
  const heard = useRef<HTMLElement | null>(null);
  const focus = useCallback((e: FocusEvent) => { const item = (e.target as HTMLElement).closest<HTMLElement>("[data-rove]"); if (item && root.current?.contains(item)) mark(item); }, [root, mark]);
  useEffect(() => {
    if (heard.current === root.current) return;
    heard.current?.removeEventListener("focusin", focus);
    heard.current = root.current;
    heard.current?.addEventListener("focusin", focus);
  });
  useEffect(() => () => { heard.current?.removeEventListener("focusin", focus); heard.current = null; }, [focus]);
  return useCallback((event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || (axis === "x" && /Up|Down/.test(event.key)) || (axis === "y" && /Left|Right/.test(event.key))) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return;
    const all = items();
    const next = moveIndex(event.key, all.indexOf(target.closest<HTMLElement>("[data-rove]")!), all.length);
    if (next === null) return;
    event.preventDefault();
    all[next].focus();
    all[next].scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [axis, items]);
}

/* ---------- Glyphs and toolbar ---------- */

const GLYPHS = {
  undo: "M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-2", redo: "M15 7l5 5-5 5M20 12H10a5 5 0 000 10h2",
  bold: "M7 5h6a3.500 3.500 0 010 7H7zM7 12h7a3.500 3.500 0 010 7H7z", italic: "M10 5h7M7 19h7M14 5l-4 14", underline: "M7 5v6a5 5 0 0010 0V5M6 20h12", strike: "M5 12h14M16 7c-1-2-7-3-8 .5M8 16.500c1 3 8 3 8-1",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5", bullets: "M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01", numbers: "M10 6h10M10 12h10M10 18h10M4 5l1.500-1v5M4 15.500c2-1.500 3 0 1.500 1.500L4 19h3", checks: "M4 6l1.500 1.500L8 4.500M4 15l1.500 1.500L8 13.500M12 6h8M12 15h8",
  sigma: "M17 6V4H6l6 8-6 8h11v-2", grid: "M4 4h16v16H4zM4 10h16M10 4v16", picture: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9.500v.01", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
  sortUp: "M8 19V5M4 9l4-4 4 4M14 7h3M14 12h5M14 17h7", sortDown: "M8 5v14M4 15l4 4 4-4M14 7h7M14 12h5M14 17h3", minus: "M5 12h14", clear: "M7 19h13M5 14l8-9 6 5-8 9H8z", paste: "M9 4h6v3H9zM15 5h3v15H6V5h3", cut: "M7 9a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM7 20a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM9 8l11 9M9 16L20 7", more: "M5 12h.01M12 12h.01M19 12h.01",
} as const;
export const Glyph = ({ name, size = 16, ...rest }: { name: keyof typeof GLYPHS; size?: number } & SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}><path d={GLYPHS[name]} /></svg>
);

function Toolbar({ label, children }: { label: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  return <div className="ax-art-tools" role="toolbar" aria-label={label} ref={root} onKeyDown={useRove(root, "x")}>{children}</div>;
}
function Tool({ label, keys, pressed, disabled, onClick, children }: { label: string; keys?: string; pressed?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip content={label} shortcut={keys} side="bottom">
      {/* The press must not take the focus (and the selection) from the text or the grid */}
      <button type="button" className="ax-art-tool" data-rove aria-label={label} aria-pressed={pressed} disabled={disabled} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>
    </Tooltip>
  );
}
const Gap = () => <span className="ax-art-gap" aria-hidden="true" />;
const isMod = (e: { metaKey: boolean; ctrlKey: boolean }) => e.metaKey || e.ctrlKey;

/* ---------- Kinds ---------- */

export type ArtifactKind = "doc" | "sheet" | "code" | "image" | "folder" | "file";
const EXT: [RegExp, ArtifactKind, string][] = [
  [/\.(md|docx?|txt|pdf|rtf|pages)$/i, "doc", "Document"], [/\.(csv|xlsx?|tsv|numbers)$/i, "sheet", "Spreadsheet"],
  [/\.(png|jpe?g|gif|webp|svg|avif|heic|fig)$/i, "image", "Image"], [/\.(tsx?|jsx?|json|css|html|py|sh|ya?ml|go|rs|rb|sql|toml|swift|java)$/i, "code", "Code"],
];
/** The kind of an artifact, from its content first and then from its name */
export function artifactKind(name: string, artifact?: ShellArtifact): ArtifactKind {
  if (artifact?.files) return "folder";
  if (artifact?.doc) return "doc";
  if (artifact?.table) return "sheet";
  if (artifact?.image) return "image";
  if (artifact?.code !== undefined) return "code";
  return EXT.find(([rule]) => rule.test(name))?.[1] ?? (/\.\w+$/.test(name) ? "file" : "folder");
}
const TINT: Record<ArtifactKind, string> = { doc: "var(--x-blue)", sheet: "var(--x-green)", code: "var(--x-purple)", image: "var(--x-amber)", folder: "var(--x-muted)", file: "var(--x-muted)" };
/** The glyph of a file, by its kind */
export const FileGlyph = ({ name, artifact, size = 16 }: { name: string; artifact?: ShellArtifact; size?: number }) => {
  const kind = artifactKind(name, artifact);
  const style = { color: TINT[kind], flex: "none" };
  return kind === "sheet" ? <Glyph name="grid" size={size} style={style} /> : kind === "code" ? <Glyph name="code" size={size} style={style} /> : kind === "image" ? <Glyph name="picture" size={size} style={style} /> : <Icon name={kind === "folder" ? "folder" : "file"} size={size} style={style} />;
};

/* ---------- Document ---------- */

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const TAGS = /^(P|H1|H2|H3|UL|OL|LI|B|STRONG|I|EM|U|S|STRIKE|DEL|CODE|PRE|BLOCKQUOTE|A|BR|DIV)$/;
/** Keeps text formatting and drops everything that could run or load something. Browser only */
export function cleanHtml(html: string) {
  const page = new DOMParser().parseFromString(html, "text/html");
  const walk = (node: Node): string => {
    if (node.nodeType === 3) return escapeHtml(node.textContent ?? "");
    if (node.nodeType !== 1) return "";
    const el = node as HTMLElement, tag = el.tagName;
    if (/^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|EMBED|SVG|MATH|HEAD|NOSCRIPT)$/i.test(tag)) return "";
    const inner = [...el.childNodes].map(walk).join("");
    if (!TAGS.test(tag)) return inner;
    if (tag === "BR") return "<br>";
    const href = tag === "A" ? el.getAttribute("href") ?? "" : "";
    const attrs = tag === "A" && /^(https?:|mailto:|#|\/)/i.test(href) ? ` href="${escapeHtml(href)}"` : tag === "UL" && el.hasAttribute("data-check") ? " data-check" : tag === "LI" && el.hasAttribute("data-done") ? " data-done" : "";
    return `<${tag.toLowerCase()}${attrs}>${inner}</${tag.toLowerCase()}>`;
  };
  return [...page.body.childNodes].map(walk).join("");
}
export function docToHtml(doc: NonNullable<ShellArtifact["doc"]>) {
  const bullets = doc.bullets ?? [];
  const check = bullets.some((b) => /^\[[ x]\] /i.test(b));
  const items = bullets.map((b) => { const m = /^\[([ x])\] ([\s\S]*)$/i.exec(b); return `<li${m && m[1] !== " " ? " data-done" : ""}>${escapeHtml(m ? m[2] : b)}</li>`; });
  return (doc.paragraphs ?? []).map((p) => `<p>${escapeHtml(p)}</p>`).join("") + (items.length ? `<ul${check ? " data-check" : ""}>${items.join("")}</ul>` : "") || "<p><br></p>";
}

const STYLES = [["p", "Text"], ["h1", "Heading 1"], ["h2", "Heading 2"], ["h3", "Heading 3"], ["blockquote", "Quote"]] as const;
type Marks = { bold?: boolean; italic?: boolean; underline?: boolean; strikeThrough?: boolean; code?: boolean; link?: boolean; ul?: boolean; ol?: boolean; check?: boolean; block: string };

function DocumentView({ name, artifact, onChange }: ViewProps) {
  const doc = artifact.doc!;
  const body = useRef<HTMLDivElement>(null);
  const written = useRef<string | undefined>(undefined);
  // The first markup: made from plain text on the server, written HTML is cleaned in the browser. React never touches it again
  const [first] = useState(() => ({ __html: doc.html === undefined ? docToHtml(doc) : "" }));
  const [marks, setMarks] = useState<Marks>({ block: "p" });
  const [words, setWords] = useState(0);
  const [link, setLink] = useState<{ range: Range | null; url: string } | null>(null);
  const [said, setSaid] = useState("");
  type Range = globalThis.Range;
  const latest = useLatest({ artifact, onChange });
  const count = () => setWords((body.current?.innerHTML ?? "").replace(/<\/?(b|strong|i|em|u|s|strike|del|code|a)\b[^>]*>/gi, "").replace(/<[^>]+>|&nbsp;/g, " ").split(/\s+/).filter(Boolean).length);

  useEffect(() => {
    if (body.current && doc.html !== undefined && doc.html !== written.current) { body.current.innerHTML = cleanHtml(doc.html) || "<p><br></p>"; written.current = doc.html; }
    count();
  }, [doc.html]);

  const save = () => {
    const html = body.current!.innerHTML;
    written.current = html;
    count();
    latest.current.onChange({ ...latest.current.artifact, doc: { ...latest.current.artifact.doc!, html } });
  };
  const here = (selector: string) => {
    const node = document.getSelection()?.anchorNode;
    const el = node && (node.nodeType === 1 ? (node as HTMLElement) : node.parentElement);
    const hit = el?.closest<HTMLElement>(selector);
    return hit && body.current?.contains(hit) && hit !== body.current ? hit : null;
  };
  const read = useCallback(() => {
    const at = document.getSelection()?.anchorNode;
    if (!at || !body.current?.contains(at)) return;
    const state = (command: string) => { try { return document.queryCommandState(command); } catch { return false; } };
    const list = here("ul, ol");
    setMarks({ bold: state("bold"), italic: state("italic"), underline: state("underline"), strikeThrough: state("strikeThrough"), code: !!here("code"), link: !!here("a"), ul: list?.tagName === "UL" && !list.hasAttribute("data-check"), ol: list?.tagName === "OL", check: !!list?.hasAttribute("data-check"), block: here("h1, h2, h3, blockquote")?.tagName.toLowerCase() ?? "p" });
  }, []);
  useEffect(() => { document.addEventListener("selectionchange", read); return () => document.removeEventListener("selectionchange", read); }, [read]);

  const run = (command: string, value?: string) => {
    body.current?.focus({ preventScroll: true });
    document.execCommand?.("defaultParagraphSeparator", false, "p");
    document.execCommand?.(command, false, value);
    save(); read();
  };
  const block = (tag: string) => run("formatBlock", marks.block === tag ? "p" : tag);
  const list = (kind: "ul" | "ol" | "check") => {
    const now = here("ul, ol");
    if (kind === "check" && now?.tagName === "UL") now.toggleAttribute("data-check");
    else if (kind === "ul" && now?.hasAttribute("data-check")) now.removeAttribute("data-check");
    else { run(kind === "ol" ? "insertOrderedList" : "insertUnorderedList"); if (kind === "check") here("ul")?.setAttribute("data-check", ""); }
    // Browsers put the list inside the paragraph it came from, which isn't valid HTML
    const selection = document.getSelection(), node = selection?.anchorNode, offset = selection?.anchorOffset ?? 0;
    for (let p = here("p"); p?.querySelector("ul, ol"); p = here("p")) { p.replaceWith(...p.childNodes); if (node?.isConnected) selection?.collapse(node, offset); }
    save(); read();
  };
  const inlineCode = () => {
    const now = here("code"), selection = document.getSelection();
    if (now) { selection?.selectAllChildren(now); const text = now.textContent ?? ""; const range = document.createRange(); range.selectNode(now); selection?.removeAllRanges(); selection?.addRange(range); run("insertHTML", escapeHtml(text)); }
    else if (selection && !selection.isCollapsed) run("insertHTML", `<code>${escapeHtml(selection.toString())}</code>`);
  };
  const tick = (item: HTMLElement) => { const done = item.toggleAttribute("data-done"); setSaid(`${item.textContent} – ${done ? "done" : "not done"}`); save(); };
  const askLink = () => {
    const selection = document.getSelection();
    const inside = selection?.rangeCount && body.current?.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
    setLink({ range: inside, url: here("a")?.getAttribute("href") ?? "" });
  };
  const setHref = (url: string) => {
    const range = link?.range;
    setLink(null);
    body.current?.focus({ preventScroll: true });
    if (!range) return;
    const selection = document.getSelection()!;
    selection.removeAllRanges(); selection.addRange(range);
    const old = here("a");
    if (old) selection.selectAllChildren(old);
    if (!url.trim()) return run("unlink");
    const href = /^(https?:|mailto:|#|\/)/i.test(url.trim()) ? url.trim() : `https://${url.trim().replace(/^[a-z]+:/i, "")}`;
    if (selection.isCollapsed) run("insertHTML", `<a href="${escapeHtml(href)}">${escapeHtml(url.trim())}</a>`);
    else run("createLink", href);
  };

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const act = (fn: () => void) => { e.preventDefault(); e.stopPropagation(); fn(); };
    if (isMod(e)) {
      const k = e.key.toLowerCase();
      if (e.shiftKey) { if (k === "x") act(() => run("strikeThrough")); else if (e.code === "Digit7") act(() => list("ol")); else if (e.code === "Digit8") act(() => list("ul")); else if (e.code === "Digit9") act(() => list("check")); return; }
      if (k === "b") act(() => run("bold")); else if (k === "i") act(() => run("italic")); else if (k === "u") act(() => run("underline"));
      else if (k === "e") act(inlineCode); else if (k === "k") act(askLink);
      else if (k === "enter") { const item = here("ul[data-check] li"); if (item) act(() => tick(item)); }
      return;
    }
    if (e.key === "Tab" && here("li")) return act(() => run(e.shiftKey ? "outdent" : "indent"));
  };
  /** "# ", "- ", "1. ", "[ ] " or "> " at the start of a line, right after its space came in (from any keyboard) */
  const markdown = () => {
    const selection = document.getSelection();
    if (!selection?.isCollapsed || !selection.anchorNode) return false;
    const holder = here("p, div, li, h1, h2, h3, blockquote") ?? body.current!;
    const range = document.createRange();
    range.setStart(holder, 0); range.setEnd(selection.anchorNode, selection.anchorOffset);
    const mark = /^(#{1,3}|[-*]|1\.|\[[ x\u00a0]?\]|>)[ \u00a0]$/i.exec(range.toString())?.[1];
    if (!mark) return false;
    selection.removeAllRanges(); selection.addRange(range); document.execCommand?.("delete");
    if (mark[0] === "#") run("formatBlock", `h${mark.length}`); else if (mark === ">") run("formatBlock", "blockquote");
    else if (mark[0] === "[") { list("check"); if (/x/i.test(mark)) here("li")?.setAttribute("data-done", ""); save(); } else list(mark === "1." ? "ol" : "ul");
    return true;
  };
  const paste = (e: ClipboardEvent) => {
    const html = e.clipboardData.getData("text/html");
    if (!html) return;
    e.preventDefault();
    run("insertHTML", cleanHtml(html));
  };

  return (
    <div className="ax-art-view">
      <Toolbar label="Document tools">
        <DropdownMenu aria-label="Text style" items={STYLES.map(([tag, label]) => ({ label, checked: marks.block === tag, onSelect: () => run("formatBlock", tag) }))}
          trigger={({ triggerProps }) => <button type="button" className="ax-art-tool" data-wide data-rove aria-label="Text style" onMouseDown={(e) => e.preventDefault()} {...triggerProps}>{STYLES.find(([t]) => t === marks.block)?.[1]}<Icon name="chevron" size={12} /></button>} />
        <Gap />
        <Tool label="Bold" keys="⌘B" pressed={!!marks.bold} onClick={() => run("bold")}><Glyph name="bold" /></Tool>
        <Tool label="Italic" keys="⌘I" pressed={!!marks.italic} onClick={() => run("italic")}><Glyph name="italic" /></Tool>
        <Tool label="Underline" keys="⌘U" pressed={!!marks.underline} onClick={() => run("underline")}><Glyph name="underline" /></Tool>
        <Tool label="Strikethrough" keys="⇧⌘X" pressed={!!marks.strikeThrough} onClick={() => run("strikeThrough")}><Glyph name="strike" /></Tool>
        <Tool label="Inline code" keys="⌘E" pressed={!!marks.code} onClick={inlineCode}><Glyph name="code" /></Tool>
        <Tool label="Link" keys="⌘K" pressed={!!marks.link} onClick={askLink}><Icon name="link" /></Tool>
        <Gap />
        <Tool label="Bulleted list" keys="⇧⌘8" pressed={!!marks.ul} onClick={() => list("ul")}><Glyph name="bullets" /></Tool>
        <Tool label="Numbered list" keys="⇧⌘7" pressed={!!marks.ol} onClick={() => list("ol")}><Glyph name="numbers" /></Tool>
        <Tool label="Checklist" keys="⇧⌘9" pressed={!!marks.check} onClick={() => list("check")}><Glyph name="checks" /></Tool>
        <Gap />
        <Tool label="Undo" keys="⌘Z" onClick={() => run("undo")}><Glyph name="undo" /></Tool>
        <Tool label="Redo" keys="⇧⌘Z" onClick={() => run("redo")}><Glyph name="redo" /></Tool>
      </Toolbar>
      {link && (
        <form className="ax-art-link" onSubmit={(e) => { e.preventDefault(); setHref(link.url); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setLink(null); body.current?.focus(); } }}>
          <Icon name="link" size={14} />
          <input autoFocus aria-label="Link address" placeholder="Paste or type a link" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} />
          <button type="submit" className="ax-art-text">Apply</button>
          <button type="button" className="ax-art-text" onClick={() => setHref("")}>Remove</button>
        </form>
      )}
      <div className="ax-art-scroll">
        <div className="ax-art-page">
          <input className="ax-art-title" aria-label="Title" placeholder="Untitled" value={doc.title ?? ""} onChange={(e) => onChange({ ...artifact, doc: { ...doc, title: e.target.value } })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); body.current?.focus(); } }} />
          <div ref={body} className="ax-art-doc" role="textbox" aria-multiline="true" aria-label={name} tabIndex={0} contentEditable suppressContentEditableWarning dangerouslySetInnerHTML={first}
            onFocus={() => document.execCommand?.("defaultParagraphSeparator", false, "p")} onInput={(e) => { const typed = e.nativeEvent as InputEvent; if (typed.inputType === "insertParagraph") { const item = here("li[data-done]"); if (item && !item.textContent) item.removeAttribute("data-done"); } if (!(typed.inputType === "insertText" && typed.data === " " && !typed.isComposing && markdown())) save(); }} onKeyDown={keys} onPaste={paste} onClick={(e) => {
              const target = e.target as HTMLElement;
              const item = target.closest<HTMLElement>("ul[data-check] > li");
              if (item && e.clientX < item.getBoundingClientRect().left) tick(item);
              const a = target.closest("a");
              if (a && isMod(e)) window.open(a.href, "_blank", "noopener");
            }} />
        </div>
      </div>
      <div className="ax-art-foot"><span className="ax-num">{words} {words === 1 ? "word" : "words"}</span>{artifact.updated && <span>{artifact.updated}</span>}</div>
      <Live>{said}</Live>
    </div>
  );
}

/* ---------- Sheet ---------- */

const ROW = 26, HEAD = 40, WIDTH = 104;
type Sel = { r: number; c: number; r2: number; c2: number };
type Grid = { table: string[][]; sheet: SheetOptions };
const FORMATS: [SheetFormat, string][] = [["general", "General"], ["number", "Number"], ["percent", "Percent"], ["currency", "Currency"]];

/** Same styles after a row or a column was put in or taken out */
function moveStyles(styles: SheetOptions["styles"], axis: "row" | "col", at: number, by: 1 | -1) {
  const out: Record<string, SheetCellStyle> = {};
  for (const [key, style] of Object.entries(styles ?? {})) {
    const p = key.split(":").map(Number), i = axis === "row" ? 0 : 1;
    if (by < 0 && p[i] === at) continue;
    if (p[i] >= at) p[i] += by;
    out[p.join(":")] = style;
  }
  return out;
}

function SheetView({ name, artifact, onChange }: ViewProps) {
  const uid = useId();
  const table = useMemo(() => (artifact.table ?? []).map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? "")) : [])), [artifact.table]);
  const sheet = artifact.sheet ?? {};
  const value = useMemo(() => evaluateSheet(table), [table]);
  const used = table.reduce((n, row) => Math.max(n, row.length), 0);
  const [sel, setSel] = useState<Sel>({ r: 0, c: 0, r2: 0, c2: 0 });
  const rows = Math.max(table.length + 20, 40, sel.r2 + 2), cols = Math.max(used + 2, 8);
  const [edit, setEdit] = useState<{ text: string; typed: boolean } | null>(null);
  const [said, setSaid] = useState("");
  const [view, setView] = useState({ top: 0, height: 600 });
  const past = useRef<Grid[]>([]), future = useRef<Grid[]>([]);
  const clip = useRef<{ text: string; r: number; c: number; cells: string[][] } | null>(null);
  const scroller = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const widthOf = (c: number) => clamp(Number(sheet.widths?.[c]) || WIDTH, 40, 600);
  const raw = (r: number, c: number) => table[r]?.[c] ?? "";
  const styleOf = (r: number, c: number): SheetCellStyle => sheet.styles?.[`${r}:${c}`] ?? {};
  const show = (r: number, c: number) => formatCell(value(r, c), styleOf(r, c).format, raw(r, c));
  const box = { top: Math.min(sel.r, sel.r2), bottom: Math.max(sel.r, sel.r2), left: Math.min(sel.c, sel.c2), right: Math.max(sel.c, sel.c2) };
  const selected = (r: number, c: number) => r >= box.top && r <= box.bottom && c >= box.left && c <= box.right;
  const many = box.top !== box.bottom || box.left !== box.right;

  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => entry.contentRect.height && setView((v) => ({ ...v, height: entry.contentRect.height })));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const write = (next: Partial<Grid>, message?: string, keep = true) => {
    if (keep) { past.current = [...past.current.slice(-99), { table, sheet }]; future.current = []; }
    onChange({ ...artifact, table: next.table ?? table, sheet: next.sheet ?? sheet });
    if (message) setSaid(message);
  };
  const travel = (from: typeof past, to: typeof past, message: string) => {
    const step = from.current.at(-1);
    if (!step) return setSaid(message === "Undone" ? "Nothing to undo" : "Nothing to redo");
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, { table, sheet }];
    write(step, message, false);
  };
  const undo = () => travel(past, future, "Undone"), redo = () => travel(future, past, "Redone");
  /** The table with some cells changed; rows and columns grow as needed */
  const put = (changes: [number, number, string][]) => {
    const next = table.map((row) => [...row]);
    for (const [r, c, text] of changes) {
      while (next.length <= r) next.push([]);
      while (next[r].length <= c) next[r].push("");
      next[r][c] = text;
    }
    return next;
  };
  const area = () => {
    const out: [number, number][] = [];
    for (let r = box.top; r <= Math.min(box.bottom, Math.max(table.length - 1, box.top)); r++) for (let c = box.left; c <= box.right; c++) out.push([r, c]);
    return out;
  };

  const reveal = (r: number, c: number) => {
    const el = scroller.current;
    if (!el) return;
    let left = 0;
    for (let i = 0; i < c; i++) left += widthOf(i);
    const top = r * ROW, w = widthOf(c);
    if (top < el.scrollTop) el.scrollTop = top; else if (top + ROW * 2 > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW * 2 - el.clientHeight;
    if (left < el.scrollLeft) el.scrollLeft = left; else if (left + w + HEAD > el.scrollLeft + el.clientWidth) el.scrollLeft = left + w + HEAD - el.clientWidth;
  };
  const go = (r: number, c: number, extend = false) => {
    const row = clamp(r, 0, extend ? rows - 1 : 9999), col = clamp(c, 0, cols - 1);
    setSel(extend ? { ...sel, r2: row, c2: col } : { r: row, c: col, r2: row, c2: col });
    reveal(row, col);
  };
  /** ⌘ + arrow: to the end of the filled run, or to the next filled cell */
  const jump = (r: number, c: number, dr: number, dc: number) => {
    const full = (y: number, x: number) => raw(y, x) !== "";
    const inside = (y: number, x: number) => y >= 0 && x >= 0 && y < Math.max(table.length, 1) && x < Math.max(used, 1);
    const run = full(r, c) && inside(r + dr, c + dc) && full(r + dr, c + dc);
    while (inside(r + dr, c + dc)) { if (run && !full(r + dr, c + dc)) break; r += dr; c += dc; if (!run && full(r, c)) break; }
    return [Math.max(0, r), Math.max(0, c)] as const;
  };
  const commit = (move?: [number, number]) => {
    const text = edit?.text;
    setEdit(null);
    if (text !== undefined && text !== raw(sel.r, sel.c)) {
      const next = put([[sel.r, sel.c, text]]);
      write({ table: next }, `${cellName(sel.r, sel.c)}: ${formatCell(evaluateSheet(next)(sel.r, sel.c), styleOf(sel.r, sel.c).format, text) || "empty"}`);
    }
    grid.current?.focus({ preventScroll: true });
    if (move) go(sel.r + move[0], sel.c + move[1]);
  };
  const start = (text = raw(sel.r, sel.c), typed = false) => { setSel({ ...sel, r2: sel.r, c2: sel.c }); setEdit({ text, typed }); };
  const clear = () => { write({ table: put(area().filter(([r, c]) => raw(r, c)).map(([r, c]) => [r, c, ""])) }, "Cleared"); };
  const restyle = (change: SheetCellStyle, message: string) => {
    const styles = { ...sheet.styles };
    for (const [r, c] of area()) styles[`${r}:${c}`] = { ...styles[`${r}:${c}`], ...change };
    write({ sheet: { ...sheet, styles } }, message);
  };
  const bold = () => { const on = !styleOf(sel.r, sel.c).bold; restyle({ bold: on }, on ? "Bold" : "Not bold"); };

  const copy = () => {
    const cells: string[][] = [], texts: string[][] = [];
    for (let r = box.top; r <= Math.min(box.bottom, Math.max(table.length - 1, box.top)); r++) {
      const cs = Array.from({ length: box.right - box.left + 1 }, (_, i) => box.left + i);
      cells.push(cs.map((c) => raw(r, c))); texts.push(cs.map((c) => show(r, c)));
    }
    const text = toTsv(texts);
    clip.current = { text, r: box.top, c: box.left, cells };
    setSaid("Copied");
    return text;
  };
  const paste = (text: string) => {
    // What was copied here keeps its formulas, moved to the new place; anything else is plain text
    const own = clip.current && clip.current.text === text.replace(/\r\n/g, "\n") ? clip.current : null;
    const cells = own?.cells ?? fromTsv(text);
    const h = cells.length, w = Math.max(...cells.map((row) => row.length), 1);
    // One cell fills the whole selection
    const fill = h === 1 && w === 1 && many;
    const [rh, rw] = fill ? [box.bottom - box.top + 1, box.right - box.left + 1] : [h, w];
    const changes: [number, number, string][] = [];
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
      const text = cells[y % h][x % w] ?? "", r = box.top + y, c = box.left + x;
      changes.push([r, c, own ? shiftFormula(text, r - own.r - (y % h), c - own.c - (x % w)) : text]);
    }
    write({ table: put(changes) }, `Pasted ${changes.length} ${changes.length === 1 ? "cell" : "cells"}`);
    setSel({ r: box.top, c: box.left, r2: box.top + rh - 1, c2: box.left + rw - 1 });
  };
  const line = (axis: "row" | "col", at: number, by: 1 | -1) => {
    let next = table.map((row) => [...row]);
    if (axis === "row") { if (by > 0) { while (next.length < at) next.push([]); next.splice(at, 0, []); } else next.splice(at, 1); }
    else for (const row of next) { if (by > 0) { if (row.length > at) row.splice(at, 0, ""); } else row.splice(at, 1); }
    next = next.map((row) => row.map((cell) => adjustFormula(cell, axis, at, by)));
    let widths = sheet.widths;
    if (axis === "col" && widths) widths = Object.fromEntries(Object.entries(widths).filter(([c]) => by > 0 || +c !== at).map(([c, w]) => [+c >= at ? +c + by : +c, w]));
    write({ table: next, sheet: { ...sheet, widths, styles: moveStyles(sheet.styles, axis, at, by) } }, `${axis === "row" ? "Row" : "Column"} ${by > 0 ? "added" : "deleted"}`);
  };
  /** Sorts the rows under the header by the active column */
  const sort = (down: boolean) => {
    const c = sel.c, order = table.map((_, r) => r).slice(1);
    const key = (r: number) => value(r, c);
    order.sort((a, b) => {
      const x = key(a), y = key(b);
      if (x === "" || y === "") return x === y ? 0 : x === "" ? 1 : -1;
      const n = typeof x === "number" && typeof y === "number" ? x - y : String(x instanceof FormulaError ? x.code : x).localeCompare(String(y instanceof FormulaError ? y.code : y), "en", { numeric: true });
      return down ? -n : n;
    });
    const from = [0, ...order];
    const styles: Record<string, SheetCellStyle> = {};
    for (const [k, s] of Object.entries(sheet.styles ?? {})) { const [r, col] = k.split(":").map(Number); const to = from.indexOf(r); styles[`${to < 0 ? r : to}:${col}`] = s; }
    write({ table: from.map((old, now) => (table[old] ?? []).map((cell) => shiftFormula(cell, now - old, 0))), sheet: { ...sheet, styles } }, `Sorted by ${show(0, c) || columnName(c)}, ${down ? "descending" : "ascending"}`);
  };
  const total = () => {
    // Under the numbers above the active cell
    let top = sel.r;
    while (top > 0 && typeof value(top - 1, sel.c) === "number") top--;
    setEdit({ text: top < sel.r ? `=SUM(${cellName(top, sel.c)}:${cellName(sel.r - 1, sel.c)})` : "=SUM(", typed: false });
  };

  const onKey = (e: KeyboardEvent) => {
    if (edit) return;
    const mod = isMod(e), k = e.key;
    const act = (fn: () => void) => { e.preventDefault(); e.stopPropagation(); fn(); };
    const arrow = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, [number, number]>)[k];
    if (arrow) return act(() => {
      const [r, c] = e.shiftKey ? [sel.r2, sel.c2] : [sel.r, sel.c];
      const [y, x] = mod ? jump(r, c, ...arrow) : [r + arrow[0], c + arrow[1]];
      go(y, x, e.shiftKey);
    });
    if (mod) {
      const l = k.toLowerCase();
      if (l === "a") act(() => setSel({ r: 0, c: 0, r2: Math.max(0, table.length - 1), c2: Math.max(0, used - 1) }));
      else if (l === "z") act(e.shiftKey ? redo : undo); else if (l === "y") act(redo); else if (l === "b") act(bold);
      else if (k === "Home") act(() => go(0, 0)); else if (k === "End") act(() => go(Math.max(0, table.length - 1), Math.max(0, used - 1)));
      return;
    }
    if (k === "Tab") { const to = sel.c + (e.shiftKey ? -1 : 1); if (to >= 0 && to < cols) act(() => go(sel.r, to)); return; }
    if (k === "Enter") return act(() => go(sel.r + (e.shiftKey ? -1 : 1), sel.c));
    if (k === "F2") return act(() => start());
    if (k === "Home") return act(() => go(sel.r, 0, e.shiftKey));
    if (k === "End") return act(() => go(sel.r, Math.max(0, used - 1), e.shiftKey));
    if (k === "PageDown" || k === "PageUp") return act(() => go(sel.r + (k === "PageDown" ? 1 : -1) * Math.max(1, Math.floor(view.height / ROW) - 2), sel.c, e.shiftKey));
    if (k === "Delete" || k === "Backspace") return act(clear);
    if (k.length === 1 && !e.altKey && !e.nativeEvent.isComposing && !(e.shiftKey && k === "F10")) act(() => start(k, true));
  };
  const onEditKey = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.nativeEvent.isComposing) return;
    const act = (fn: () => void) => { e.preventDefault(); fn(); };
    if (e.key === "Enter") act(() => commit([e.shiftKey ? -1 : 1, 0]));
    else if (e.key === "Tab") act(() => commit([0, e.shiftKey ? -1 : 1]));
    else if (e.key === "Escape") act(() => { setEdit(null); grid.current?.focus({ preventScroll: true }); });
    else if (edit?.typed && !edit.text.startsWith("=") && /^Arrow/.test(e.key)) act(() => commit(e.key === "ArrowUp" ? [-1, 0] : e.key === "ArrowDown" ? [1, 0] : e.key === "ArrowLeft" ? [0, -1] : [0, 1]));
  };
  const pointing = !!edit && /^=/.test(edit.text) && /[=(,;:+\-*/^&<>]\s*$/.test(edit.text);
  const press = (e: PointerEvent, r: number, c: number) => {
    if (e.button !== 0) { if (!selected(r, c)) { if (edit) commit(); setSel({ r, c, r2: r, c2: c }); } return; }
    if (edit && r === sel.r && c === sel.c) return;
    if (pointing) { e.preventDefault(); const text = edit!.text + cellName(r, c); setEdit({ ...edit!, text }); return; }
    if (edit) commit();
    setSel(e.shiftKey ? { ...sel, r2: r, c2: c } : { r, c, r2: r, c2: c });
  };
  const dragWidth = (e: PointerEvent<HTMLElement>, c: number) => {
    e.preventDefault(); e.stopPropagation();
    const el = e.currentTarget, x = e.clientX, from = widthOf(c), head = el.parentElement!;
    let to = from;
    el.setPointerCapture?.(e.pointerId);
    const col = grid.current?.querySelectorAll("col")[c + 1];
    const move = (ev: globalThis.PointerEvent) => { to = clamp(Math.round(from + ev.clientX - x), 40, 600); if (col) col.style.width = `${to}px`; };
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); if (to !== from) write({ sheet: { ...sheet, widths: { ...sheet.widths, [c]: to } } }, `Column ${head.textContent} is ${to} pixels wide`); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  };

  const menu = (): ContextMenuItem[] => [
    { label: "Cut", icon: <Glyph name="cut" />, shortcut: "⌘X", onSelect: () => { void copyText(copy()); clear(); } },
    { label: "Copy", icon: <Icon name="copy" />, shortcut: "⌘C", onSelect: () => void copyText(copy()) },
    { label: "Paste", icon: <Glyph name="paste" />, shortcut: "⌘V", onSelect: () => { navigator.clipboard?.readText?.().then(paste, () => setSaid("Press ⌘V to paste")); } },
    { label: "Clear", icon: <Glyph name="clear" />, shortcut: "⌫", onSelect: clear },
    { label: "Insert", icon: <Icon name="plus" />, divider: true, submenu: [
      { label: "Row above", icon: <Icon name="plus" />, onSelect: () => line("row", box.top, 1) }, { label: "Row below", icon: <Icon name="plus" />, onSelect: () => line("row", box.bottom + 1, 1) },
      { label: "Column left", icon: <Icon name="plus" />, onSelect: () => line("col", box.left, 1) }, { label: "Column right", icon: <Icon name="plus" />, onSelect: () => line("col", box.right + 1, 1) } ] },
    { label: "Delete row", icon: <Icon name="trash" />, disabled: sel.r >= table.length, onSelect: () => line("row", sel.r, -1) },
    { label: "Delete column", icon: <Icon name="trash" />, disabled: sel.c >= used, onSelect: () => line("col", sel.c, -1) },
    { label: "Sort ascending", icon: <Glyph name="sortUp" />, divider: true, disabled: table.length < 3, onSelect: () => sort(false) },
    { label: "Sort descending", icon: <Glyph name="sortDown" />, disabled: table.length < 3, onSelect: () => sort(true) },
  ];

  const first = Math.max(0, Math.floor(view.top / ROW) - 8), last = Math.min(rows, first + Math.ceil(view.height / ROW) + 18);
  const columns = Array.from({ length: cols }, (_, c) => c);
  const picked = many ? area().map(([r, c]) => value(r, c)).filter((v): v is number => typeof v === "number") : [];
  const sum = picked.reduce((a, b) => a + b, 0);
  const format = styleOf(sel.r, sel.c).format ?? "general";
  const activeShown = sel.r >= first && sel.r < last;

  return (
    <div className="ax-art-view">
      <Toolbar label="Sheet tools">
        <Tool label="Undo" keys="⌘Z" onClick={undo}><Glyph name="undo" /></Tool>
        <Tool label="Redo" keys="⇧⌘Z" onClick={redo}><Glyph name="redo" /></Tool>
        <Gap />
        <Tool label="Bold" keys="⌘B" pressed={!!styleOf(sel.r, sel.c).bold} onClick={bold}><Glyph name="bold" /></Tool>
        <DropdownMenu aria-label="Number format" items={FORMATS.map(([id, label]) => ({ label, checked: format === id, onSelect: () => restyle({ format: id }, label) }))}
          trigger={({ triggerProps }) => <button type="button" className="ax-art-tool" data-wide data-rove aria-label="Number format" {...triggerProps}>{FORMATS.find(([id]) => id === format)?.[1]}<Icon name="chevron" size={12} /></button>} />
        <Gap />
        <Tool label="Sum" onClick={total}><Glyph name="sigma" /></Tool>
        <Tool label="Sort ascending" onClick={() => sort(false)}><Glyph name="sortUp" /></Tool>
        <Tool label="Sort descending" onClick={() => sort(true)}><Glyph name="sortDown" /></Tool>
      </Toolbar>
      <div className="ax-art-bar">
        <span className="ax-art-name ax-num">{cellName(sel.r, sel.c)}</span>
        <input aria-label={`Content of ${cellName(sel.r, sel.c)}`} spellCheck={false} value={edit?.text ?? raw(sel.r, sel.c)} onFocus={() => !edit && start()} onChange={(e) => setEdit({ text: e.target.value, typed: false })} onKeyDown={onEditKey} onBlur={(e) => { if (!grid.current?.contains(e.relatedTarget)) commitQuietly(); }} />
      </div>
      <ContextMenu aria-label="Cell actions" items={menu}>
        <div className="ax-art-scroll ax-art-sheet" ref={scroller} onScroll={(e) => { const top = e.currentTarget.scrollTop; if (Math.abs(top - view.top) > ROW * 4) setView((v) => ({ ...v, top })); }}>
          <div ref={grid} role="grid" className="ax-art-grid" tabIndex={0} aria-label={name} aria-multiselectable="true" aria-rowcount={rows + 1} aria-colcount={cols + 1} aria-activedescendant={activeShown ? `${uid}-${sel.r}-${sel.c}` : undefined}
            onKeyDown={onKey} onCopy={(e) => { if (!edit) { e.preventDefault(); e.clipboardData.setData("text/plain", copy()); } }} onCut={(e) => { if (!edit) { e.preventDefault(); e.clipboardData.setData("text/plain", copy()); clear(); } }} onPaste={(e) => { if (!edit) { e.preventDefault(); paste(e.clipboardData.getData("text/plain")); } }}>
            <table role="presentation" style={{ width: HEAD + columns.reduce((n, c) => n + widthOf(c), 0) }}>
              <colgroup><col style={{ width: HEAD }} />{columns.map((c) => <col key={c} style={{ width: widthOf(c) }} />)}</colgroup>
              <thead role="rowgroup">
                <tr role="row" aria-rowindex={1}>
                  <th role="columnheader" aria-label="Select all" onPointerDown={() => setSel({ r: 0, c: 0, r2: Math.max(0, table.length - 1), c2: Math.max(0, used - 1) })} />
                  {columns.map((c) => <th key={c} role="columnheader" data-on={c >= box.left && c <= box.right || undefined} onPointerDown={() => { if (edit) commit(); setSel({ r: 0, c, r2: Math.max(0, table.length - 1), c2: c }); }}>{columnName(c)}<i onPointerDown={(e) => dragWidth(e, c)} onDoubleClick={() => write({ sheet: { ...sheet, widths: { ...sheet.widths, [c]: WIDTH } } })} /></th>)}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {first > 0 && <tr aria-hidden="true" style={{ height: first * ROW }}><td colSpan={cols + 1} /></tr>}
                {Array.from({ length: last - first }, (_, i) => first + i).map((r) => (
                  <tr key={r} role="row" aria-rowindex={r + 2}>
                    <th role="rowheader" data-on={r >= box.top && r <= box.bottom || undefined} onPointerDown={() => { if (edit) commit(); setSel({ r, c: 0, r2: r, c2: Math.max(0, used - 1) }); }}>{r + 1}</th>
                    {columns.map((c) => {
                      const active = r === sel.r && c === sel.c, v = value(r, c), style = styleOf(r, c);
                      return (
                        <td key={c} id={`${uid}-${r}-${c}`} role="gridcell" aria-selected={selected(r, c)} data-active={active || undefined} data-num={typeof v === "number" || undefined} data-error={v instanceof FormulaError || undefined} data-bold={style.bold || (r === 0 && style.bold === undefined) || undefined}
                          onPointerDown={(e) => press(e, r, c)} onPointerEnter={(e) => { if (e.buttons === 1 && !edit) setSel((s) => ({ ...s, r2: r, c2: c })); }} onDoubleClick={() => !edit && start()}>
                          {active && edit ? <input ref={input} autoFocus={document.activeElement?.closest(".ax-art-bar") === null} aria-label={cellName(r, c)} spellCheck={false} value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} onKeyDown={onEditKey} onBlur={(e) => { if (e.relatedTarget && !grid.current?.contains(e.relatedTarget) && !e.relatedTarget.closest(".ax-art-bar")) commitQuietly(); }} /> : <span>{show(r, c)}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {last < rows && <tr aria-hidden="true" style={{ height: (rows - last) * ROW }}><td colSpan={cols + 1} /></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </ContextMenu>
      <div className="ax-art-foot ax-num">
        <span>{table.length} {table.length === 1 ? "row" : "rows"}</span>
        {picked.length > 0 && <span>Average {formatCell(sum / picked.length, "number")} · Count {picked.length} · Sum {formatCell(sum, "number")}</span>}
      </div>
      <Live>{said}</Live>
    </div>
  );

  /** Writes what was typed when the focus goes elsewhere, without taking it back */
  function commitQuietly() {
    if (!edit) return;
    setEdit(null);
    if (edit.text !== raw(sel.r, sel.c)) write({ table: put([[sel.r, sel.c, edit.text]]) });
  }
}

/* ---------- Code and image ---------- */

function CodeView({ name, artifact }: ViewProps) {
  const code = artifact.code ?? "";
  return (
    <ContextMenu aria-label="Code actions" items={[{ label: "Copy all", icon: <Icon name="copy" />, onSelect: () => void copyText(code) }]}>
      <div className="ax-art-view"><div className="ax-art-scroll ax-art-code"><CodeBlock code={code} filename={name} language={/\.(\w+)$/.exec(name)?.[1]} showLineNumbers /></div></div>
    </ContextMenu>
  );
}

const Picture = ({ image, name }: { image: NonNullable<ShellArtifact["image"]>; name: string }) =>
  typeof image === "string" ? <img src={image} alt={name} /> : (
    <svg viewBox="0 0 120 80" role="img" aria-label={name}><rect width="120" height="80" fill="var(--x-subtle)" />{image.map((b, i) => <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="1.500" fill="var(--x-ink)" opacity={0.08 + 0.4 * clamp(b.shade ?? 0.2, 0, 1)} />)}</svg>
  );
function ImageView({ name, artifact }: ViewProps) {
  const [zoom, setZoom] = useState(1);
  const by = (f: number) => setZoom((z) => clamp(Math.round(z * f * 100) / 100, 0.25, 4));
  return (
    <div className="ax-art-view" onKeyDown={(e) => { if (isMod(e)) return; if (e.key === "+" || e.key === "=") by(1.25); if (e.key === "-") by(0.8); if (e.key === "0") setZoom(1); }}>
      <Toolbar label="Image tools">
        <Tool label="Zoom out" keys="-" onClick={() => by(0.8)}><Glyph name="minus" /></Tool>
        <Tool label="Fit" keys="0" onClick={() => setZoom(1)}><span className="ax-num">{Math.round(zoom * 100)}%</span></Tool>
        <Tool label="Zoom in" keys="+" onClick={() => by(1.25)}><Icon name="plus" /></Tool>
      </Toolbar>
      <ContextMenu aria-label="Image actions" items={[
        { label: "Zoom in", icon: <Icon name="plus" />, onSelect: () => by(1.25) }, { label: "Zoom out", icon: <Glyph name="minus" />, onSelect: () => by(0.8) }, { label: "Fit", icon: <Icon name="target" />, onSelect: () => setZoom(1) },
        { label: "Copy name", icon: <Icon name="copy" />, divider: true, onSelect: () => void copyText(name) }]}>
        <div className="ax-art-scroll ax-art-image" tabIndex={0} aria-label={`${name}, ${Math.round(zoom * 100)}%`} role="group"><div style={{ width: `${zoom * 100}%` }}><Picture image={artifact.image!} name={name} /></div></div>
      </ContextMenu>
    </div>
  );
}

/* ---------- Folder ---------- */

type Entry = { name: string; size?: number; modified?: string | number; kind: string; files?: ArtifactFile[]; source: ArtifactFile };
function toEntry(file: ArtifactFile): Entry {
  const f = typeof file === "string" ? { name: file } : file;
  const folder = !!f.files || !/\.\w+$/.test(f.name);
  return { ...f, files: folder ? f.files ?? [] : undefined, kind: f.kind ?? (folder ? "Folder" : EXT.find(([rule]) => rule.test(f.name))?.[2] ?? "File"), source: file };
}
const nameOf = (file: ArtifactFile) => (typeof file === "string" ? file : file.name);
export function formatBytes(bytes?: number) {
  if (bytes === undefined || !Number.isFinite(bytes)) return "–";
  if (bytes < 1000) return `${bytes} B`;
  const power = Math.min(3, Math.floor(Math.log10(bytes) / 3));
  return `${+(bytes / 1000 ** power).toFixed(1)} ${["B", "KB", "MB", "GB"][power]}`;
}
/** The files at a path of folder names; an unknown step gives an empty list */
function filesAt(files: ArtifactFile[], path: string[]): ArtifactFile[] {
  return path.reduce<ArtifactFile[]>((list, step) => { const f = list.find((x) => nameOf(x) === step); return typeof f === "object" ? f.files ?? [] : []; }, files);
}
function changeAt(files: ArtifactFile[], path: string[], change: (files: ArtifactFile[]) => ArtifactFile[]): ArtifactFile[] {
  if (!path.length) return change(files);
  return files.map((f) => (nameOf(f) !== path[0] ? f : { ...(typeof f === "string" ? { name: f } : f), files: changeAt(typeof f === "string" ? [] : f.files ?? [], path.slice(1), change) }));
}
/** "Notes.md" → "Notes copy.md", then "Notes copy 2.md" */
function freeName(name: string, taken: string[], suffix = " copy") {
  const [, stem, ext] = /^(.*?)(\.\w+)?$/.exec(name)!;
  let next = `${stem}${suffix}${ext ?? ""}`;
  for (let n = 2; taken.includes(next); n++) next = `${stem}${suffix} ${n}${ext ?? ""}`;
  return next;
}

function FolderView({ name, artifact, onChange, onOpen, lookup }: ViewProps) {
  const uid = useId();
  const [trail, setTrail] = useState<{ paths: string[][]; at: number }>({ paths: [[]], at: 0 });
  const path = trail.paths[trail.at];
  const [query, setQuery] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  const [icons, setIcons] = useState(false);
  const [look, setLook] = useState(false);
  const [rename, setRename] = useState<{ name: string; text: string } | null>(null);
  const [said, setSaid] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const anchor = useRef(0), typed = useRef({ text: "", at: 0 });
  const all = filesAt(artifact.files ?? [], path).map(toEntry);
  const entries = query ? all.filter((f) => f.name.toLowerCase().includes(query.toLowerCase())) : all;
  const index = clamp(active, 0, Math.max(0, entries.length - 1));
  const current = entries[index];

  const visit = (next: string[]) => { setTrail((t) => ({ paths: [...t.paths.slice(0, t.at + 1), next], at: t.at + 1 })); reset(); };
  const step = (by: number) => { if (trail.paths[trail.at + by]) { setTrail({ ...trail, at: trail.at + by }); reset(); } };
  const reset = () => { setPicked([]); setActive(0); anchor.current = 0; setQuery(null); };
  const pick = (i: number, extend = false, toggle = false) => {
    const to = clamp(i, 0, entries.length - 1);
    if (!entries[to]) return;
    setActive(to);
    if (extend) { const [a, b] = [Math.min(anchor.current, to), Math.max(anchor.current, to)]; setPicked(entries.slice(a, b + 1).map((f) => f.name)); }
    else { anchor.current = to; setPicked((now) => (toggle ? (now.includes(entries[to].name) ? now.filter((n) => n !== entries[to].name) : [...now, entries[to].name]) : [entries[to].name])); }
    document.getElementById(`${uid}-${to}`)?.scrollIntoView?.({ block: "nearest" });
  };
  const open = (f = current) => { if (!f) return; setLook(false); if (f.files) visit([...path, f.name]); else onOpen(f.name, [name, ...path].join(" / ")); };
  const change = (fn: (files: ArtifactFile[]) => ArtifactFile[], message: string) => { onChange({ ...artifact, files: changeAt(artifact.files ?? [], path, fn) }); setSaid(message); };
  const targets = picked.length ? picked : current ? [current.name] : [];
  const trash = () => { if (targets.length) { change((l) => l.filter((f) => !targets.includes(nameOf(f))), `${targets.length === 1 ? targets[0] : `${targets.length} items`} moved to trash`); setPicked([]); } };
  const duplicate = () => change((l) => { const taken = l.map(nameOf); return l.flatMap((f) => { if (!targets.includes(nameOf(f))) return [f]; const copy = freeName(nameOf(f), taken); taken.push(copy); return [f, typeof f === "string" ? copy : { ...f, name: copy }]; }); }, "Duplicated");
  const create = () => { const taken = all.map((f) => f.name); const fresh = taken.includes("New folder") ? freeName("New folder", taken, "") : "New folder"; change((l) => [{ name: fresh, files: [] }, ...l], "Folder added"); setPicked([fresh]); setActive(0); setRename({ name: fresh, text: fresh }); };
  const finish = (keep: boolean) => {
    const to = rename?.text.trim();
    if (keep && rename && to && to !== rename.name) { if (all.some((f) => f.name === to)) setSaid(`${to} is already here`); else { change((l) => l.map((f) => (nameOf(f) !== rename.name ? f : typeof f === "string" ? (toEntry(f).files ? { name: to, files: [] } : to) : { ...f, name: to })), `Renamed to ${to}`); setPicked([to]); } }
    setRename(null);
    list.current?.focus({ preventScroll: true });
  };

  const keys = (e: KeyboardEvent) => {
    const act = (fn: () => void) => { e.preventDefault(); e.stopPropagation(); fn(); };
    const k = e.key, l = k.toLowerCase();
    if (isMod(e)) {
      if (l === "a") act(() => setPicked(entries.map((f) => f.name))); else if (k === "[") act(() => step(-1)); else if (k === "]") act(() => step(1));
      else if (k === "ArrowUp") act(() => path.length && visit(path.slice(0, -1))); else if (k === "ArrowDown") act(() => open());
      else if (l === "d") act(duplicate); else if (k === "Backspace") act(trash); else if (l === "n" && e.shiftKey) act(create);
      else if (k === "1") act(() => setIcons(false)); else if (k === "2") act(() => setIcons(true)); else if (l === "f") act(() => setQuery(query ?? ""));
      return;
    }
    if (k === "Escape" && look) return act(() => setLook(false));
    if (k === "Escape" && query !== null) return act(() => setQuery(null));
    if (k === " ") return act(() => { if (current) setLook(!look); });
    if (k === "Enter") return act(() => open());
    if (k === "F2" && current) return act(() => setRename({ name: current.name, text: current.name }));
    if (/^(Arrow|Home|End)/.test(k)) {
      const columns = icons && list.current ? Math.max(1, Math.floor(list.current.clientWidth / 104)) : 1;
      if (!icons && /Left|Right/.test(k)) return;
      const to = icons && /Up|Down/.test(k) ? index + (k === "ArrowDown" ? columns : -columns) : moveIndex(k, picked.length || k !== "ArrowDown" ? index : -1, entries.length);
      return act(() => { if (to !== null && to >= 0 && to < entries.length) pick(to, e.shiftKey); });
    }
    if (k.length === 1 && !e.altKey) {
      const now = Date.now(), text = (now - typed.current.at < 700 ? typed.current.text : "") + l;
      typed.current = { text, at: now };
      const hit = entries.findIndex((f) => f.name.toLowerCase().startsWith(text));
      if (hit >= 0) act(() => pick(hit));
    }
  };
  const menu = (target: HTMLElement): ContextMenuItem[] => {
    const on = target.closest("[role=option]") || target === list.current;
    return [
      ...(on && current ? [
        { label: "Open", icon: <Icon name="external" />, shortcut: "↵", onSelect: () => open() }, { label: "Quick Look", icon: <Glyph name="eye" />, shortcut: "Space", onSelect: () => setLook(true) },
        { label: "Rename", icon: <Icon name="pencil" />, shortcut: "F2", divider: true, onSelect: () => setRename({ name: current.name, text: current.name }) }, { label: "Duplicate", icon: <Icon name="copy" />, shortcut: "⌘D", onSelect: duplicate },
        { label: "Move to trash", icon: <Icon name="trash" />, shortcut: "⌘⌫", danger: true, onSelect: trash } ] : []),
      { label: "New folder", icon: <Icon name="folder" />, shortcut: "⇧⌘N", divider: true, onSelect: create },
    ];
  };
  const seen = look && current ? lookup(current.name) : undefined;

  return (
    <div className="ax-art-view">
      <Toolbar label="Folder tools">
        <Tool label="Back" keys="⌘[" disabled={!trail.at} onClick={() => step(-1)}><Icon name="left" /></Tool>
        <Tool label="Forward" keys="⌘]" disabled={trail.at >= trail.paths.length - 1} onClick={() => step(1)}><Icon name="right" /></Tool>
        <span className="ax-art-path ax-cut">{path.at(-1) ?? name}</span>
        <Tool label="List" keys="⌘1" pressed={!icons} onClick={() => setIcons(false)}><Icon name="list" /></Tool>
        <Tool label="Icons" keys="⌘2" pressed={icons} onClick={() => setIcons(true)}><Glyph name="grid" /></Tool>
        <Tool label="Search" keys="⌘F" pressed={query !== null} onClick={() => setQuery(query === null ? "" : null)}><Icon name="search" /></Tool>
        <Tool label="New folder" onClick={create}><Icon name="plus" /></Tool>
      </Toolbar>
      {query !== null && <div className="ax-art-link"><Icon name="search" size={14} /><input autoFocus aria-label="Search this folder" placeholder="Search this folder" value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setQuery(null); list.current?.focus(); } if (e.key === "ArrowDown" || e.key === "Enter") { e.preventDefault(); list.current?.focus(); pick(0); } }} /></div>}
      <ContextMenu aria-label="Folder actions" items={menu}>
        <div ref={list} className="ax-art-scroll ax-art-files" data-icons={icons || undefined} role="listbox" aria-multiselectable="true" aria-label={path.at(-1) ?? name} tabIndex={0} aria-activedescendant={current && !rename ? `${uid}-${index}` : undefined} onKeyDown={keys}>
          {entries.map((f, i) => (
            <div key={`${f.name}${i}`} id={`${uid}-${i}`} className="ax-art-file" role="option" aria-selected={picked.includes(f.name)} data-active={i === index || undefined}
              onPointerDown={(e) => { if (rename) return; if (e.button === 2 && picked.includes(f.name)) return setActive(i); pick(i, e.shiftKey, isMod(e)); }} onDoubleClick={() => !rename && open(f)}>
              <FileGlyph name={f.name} artifact={f.files ? { files: [] } : undefined} size={icons ? 34 : 16} />
              {rename?.name === f.name ? <input autoFocus aria-label={`New name for ${f.name}`} value={rename.text} onFocus={(e) => e.target.setSelectionRange(0, f.name.replace(/\.\w+$/, "").length)} onChange={(e) => setRename({ ...rename, text: e.target.value })} onBlur={() => finish(true)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); }} />
                : <span className="ax-cut">{f.name}</span>}
              {!icons && <><span className="ax-art-kind ax-cut">{f.kind}</span><span className="ax-art-size ax-num">{f.files ? `${f.files.length} items` : formatBytes(f.size)}</span></>}
            </div>
          ))}
          {!entries.length && <div className="ax-art-none" role="presentation">{query ? `Nothing named “${query}”` : "This folder is empty"}</div>}
        </div>
      </ContextMenu>
      {look && current && (
        <div className="ax-art-look" role="dialog" aria-label={`Quick Look: ${current.name}`}>
          <header><span className="ax-cut">{current.name}</span><button type="button" className="ax-art-tool" aria-label="Close Quick Look" onClick={() => { setLook(false); list.current?.focus(); }}><Icon name="close" size={14} /></button></header>
          <div className="ax-art-peek">
            {seen?.image ? <Picture image={seen.image} name={current.name} /> : seen?.code !== undefined ? <pre>{seen.code.slice(0, 600)}</pre>
              : seen?.table ? <table><tbody>{seen.table.slice(0, 8).map((row, r) => <tr key={r}>{row.slice(0, 4).map((_, c) => <td key={c}>{formatCell(evaluateSheet(seen.table!)(r, c), seen.sheet?.styles?.[`${r}:${c}`]?.format, seen.table![r][c])}</td>)}</tr>)}</tbody></table>
              : seen?.doc ? <><strong>{seen.doc.title}</strong>{(seen.doc.paragraphs ?? []).slice(0, 3).map((p, i) => <p key={i}>{p}</p>)}</>
              : <FileGlyph name={current.name} artifact={current.files ? { files: [] } : undefined} size={48} />}
          </div>
          <p className="ax-muted ax-num" suppressHydrationWarning>{current.kind} · {current.files ? `${current.files.length} items` : formatBytes(current.size)}{current.modified !== undefined && ` · ${formatAgo(current.modified)}`}</p>
          <button type="button" className="ax-art-text" onClick={() => open()}>Open</button>
        </div>
      )}
      <div className="ax-art-foot ax-num"><span>{entries.length} {entries.length === 1 ? "item" : "items"}{picked.length > 1 && `, ${picked.length} selected`}</span></div>
      <Live>{said}</Live>
    </div>
  );
}

/* ---------- The switch ---------- */

type ViewProps = Required<Pick<ArtifactViewProps, "name" | "artifact" | "onChange" | "onOpen" | "lookup">>;
export type ArtifactViewProps = {
  /** File name – picks the glyph and the code's language */
  name: string;
  artifact?: ShellArtifact;
  /** Called with the whole artifact on every change */
  onChange?: (artifact: ShellArtifact) => void;
  /** A file of a folder was opened */
  onOpen?: (name: string, from: string) => void;
  /** Content of another artifact, for Quick Look */
  lookup?: (name: string) => ShellArtifact | undefined;
  className?: string;
  style?: CSSProperties;
};
/** Shows an artifact in the viewer for its kind; it fills its parent's height */
export function ArtifactView({ name, artifact, onChange = () => {}, onOpen = () => {}, lookup = () => undefined, className, style }: ArtifactViewProps) {
  const props: ViewProps | null = artifact ? { name, artifact, onChange, onOpen, lookup } : null;
  return (
    <div className={cx("ax ax-art", className)} style={style}>
      <Styles id="artifacts" css={css} />
      {!props || !artifact ? <EmptyState bare tall title="No preview" text={`${name} can't be shown here.`} />
        : artifact.preview !== undefined ? <div className="ax-art-scroll">{artifact.preview}</div>
        : artifact.files ? <FolderView {...props} /> : artifact.doc ? <DocumentView {...props} /> : artifact.table ? <SheetView {...props} />
        : artifact.image ? <ImageView {...props} /> : artifact.code !== undefined ? <CodeView {...props} />
        : <EmptyState bare tall title="No preview" text={`${name} can't be shown here.`} />}
    </div>
  );
}

const css = /* css */ `
.ax-art { height: 100%; min-height: 0; container-type: inline-size; background: var(--x-surface); }
.ax-art-view { position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; }
.ax-art-scroll { flex: 1; min-height: 0; overflow: auto; }
.ax-art-tools { display: flex; align-items: center; gap: 1px; min-height: 37px; padding: 4px 8px; border-bottom: .5px solid var(--x-border); overflow-x: auto; scrollbar-width: none; flex: none; }
.ax-art-tools > :not(.ax-art-path) { flex: none; }
.ax-art-tool { display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex: none; min-width: 28px; height: 28px; border-radius: var(--x-r); color: var(--x-muted); font-size: 12px; transition: background-color .14s, color .14s; }
.ax-art-tool[data-wide] { padding: 0 8px; }
.ax-art-tool:hover { background: var(--x-subtle); color: var(--x-ink); }
.ax-art-tool[aria-pressed="true"] { background: color-mix(in srgb, var(--x-ink) 9%, transparent); color: var(--x-ink); }
.ax-art-tool:disabled { opacity: .35; cursor: default; background: none; }
.ax-art-tool:focus-visible { outline-offset: -2px; }
.ax-art-gap { flex: none; width: .5px; height: 16px; margin: 0 6px; background: var(--x-border2); }
.ax-art-path { flex: 1; padding: 0 8px; font-weight: 500; }
.ax-art-link { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 8px 0 14px; border-bottom: .5px solid var(--x-border); color: var(--x-muted); flex: none; }
.ax-art-link input { flex: 1; color: var(--x-ink); }
.ax-art-text { height: 24px; padding: 0 8px; border-radius: var(--x-rs); font-size: 12px; font-weight: 500; }
.ax-art-text:hover { background: var(--x-subtle); }
.ax-art-foot { display: flex; justify-content: space-between; gap: 12px; flex: none; min-height: 28px; padding: 4px 14px; border-top: .5px solid var(--x-border); font-size: 12px; color: var(--x-muted); white-space: nowrap; overflow: hidden; }
.ax-art-page { max-width: 680px; margin: 0 auto; padding: 28px 32px 64px; }
.ax-art-title { width: 100%; margin-bottom: 12px; font-size: 20px !important; line-height: 28px; font-weight: 600; letter-spacing: -.01em; }
.ax-art-doc { min-height: 200px; outline: 0; font-size: 14px; line-height: 23px; overflow-wrap: anywhere; }
.ax-art .ax-art-doc:focus-visible { outline: 0; }
.ax-art-doc :is(p, div) { margin: 0 0 10px; }
.ax-art-doc h1 { margin: 20px 0 8px; font-size: 18px; line-height: 26px; font-weight: 600; }
.ax-art-doc h2 { margin: 18px 0 6px; font-size: 16px; line-height: 24px; font-weight: 600; }
.ax-art-doc h3 { margin: 14px 0 4px; font-size: 14px; font-weight: 600; }
.ax-art-doc :is(ul, ol) { margin: 0 0 10px; padding-left: 22px; list-style: disc; }
.ax-art-doc ol { list-style: decimal; }
.ax-art-doc :is(ul, ol) :is(ul, ol) { margin: 0; }
.ax-art-doc li { margin: 2px 0; }
.ax-art-doc li::marker { color: var(--x-faint); }
.ax-art-doc ul[data-check] { list-style: none; padding-left: 24px; }
.ax-art-doc ul[data-check] > li { position: relative; }
.ax-art-doc ul[data-check] > li::before { content: ""; position: absolute; left: -23px; top: 4px; width: 14px; height: 14px; border-radius: 4px; box-shadow: inset 0 0 0 1px var(--x-border2); cursor: pointer; }
.ax-art-doc ul[data-check] > li[data-done] { color: var(--x-muted); text-decoration: line-through; }
.ax-art-doc ul[data-check] > li[data-done]::before { background: var(--x-primary); box-shadow: none; }
.ax-art-doc ul[data-check] > li[data-done]::after { content: ""; position: absolute; left: -18px; top: 6px; width: 4px; height: 7px; border: solid var(--x-on-primary); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); pointer-events: none; }
.ax-art-doc blockquote { margin: 0 0 10px; padding-left: 12px; border-left: 2px solid var(--x-border2); color: var(--x-muted); }
.ax-art-doc code { padding: 1px 5px; border-radius: 4px; background: var(--x-subtle); font: 12.5px var(--x-mono); }
.ax-art-doc a { color: var(--x-blue); text-decoration: underline; text-underline-offset: 2px; }
.ax-art-bar { display: flex; align-items: center; height: 30px; border-bottom: .5px solid var(--x-border); flex: none; }
.ax-art-bar input { flex: 1; height: 100%; padding: 0 10px; font-family: var(--x-mono); font-size: 12px; }
.ax-art-name { width: 56px; text-align: center; font-size: 12px; color: var(--x-muted); border-right: .5px solid var(--x-border); }
.ax-art-sheet { overscroll-behavior: contain; }
.ax-art-grid { outline: 0 !important; width: max-content; user-select: none; -webkit-user-select: none; }
.ax-art-grid table { table-layout: fixed; border-collapse: separate; border-spacing: 0; }
.ax-art-grid :is(td, th) { position: relative; height: ${ROW}px; padding: 0 7px; border: solid var(--x-border); border-width: 0 .5px .5px 0; font-size: 12.5px; line-height: 18px; font-weight: 400; text-align: left; cursor: default; }
.ax-art-grid td > span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: pre; }
.ax-art-grid td[data-num] { text-align: right; font-variant-numeric: tabular-nums; }
.ax-art-grid td[data-bold] { font-weight: 600; }
.ax-art-grid td[data-error] { color: var(--x-danger); }
.ax-art-grid td[aria-selected="true"] { background: color-mix(in srgb, var(--x-ink) 6%, transparent); }
.ax-art-grid td[data-active] { background: none; box-shadow: inset 0 0 0 1.5px var(--x-border2); }
.ax-art-grid:focus-within td[aria-selected="true"]:not([data-active]) { background: color-mix(in srgb, var(--x-blue) 10%, transparent); }
.ax-art-grid:focus-within td[data-active] { box-shadow: inset 0 0 0 2px var(--x-blue); }
.ax-art-grid th { background: var(--x-subtle); color: var(--x-muted); font-size: 11px; text-align: center; padding: 0; }
.ax-art-grid th[data-on] { color: var(--x-ink); font-weight: 600; }
.ax-art-grid thead th { position: sticky; top: 0; z-index: 2; }
.ax-art-grid tbody th { position: sticky; left: 0; z-index: 1; }
.ax-art-grid thead th:first-child { left: 0; z-index: 3; }
.ax-art-grid th > i { position: absolute; top: 0; right: -4px; z-index: 1; width: 8px; height: 100%; cursor: col-resize; touch-action: none; }
.ax-art-grid th > i:hover { background: linear-gradient(90deg, transparent 3px, var(--x-blue) 3px, var(--x-blue) 5px, transparent 5px); }
.ax-art-grid td > input { position: absolute; inset: 2px; padding: 0 5px; background: var(--x-surface); font-size: 12.5px; user-select: text; -webkit-user-select: text; }
.ax-art-code { padding: 12px; }
.ax-art-image { display: grid; place-items: safe center; padding: 24px; background: var(--x-surface); }
.ax-art-image > div { transition: width .2s var(--x-ease); max-width: none; }
.ax-art-image :is(img, svg), .ax-art-peek :is(img, svg[role="img"]) { display: block; width: 100%; height: auto; border-radius: var(--x-r); }
.ax-art-files { padding: 6px; outline: 0; }
.ax-art-file { display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 10px; border-radius: var(--x-r); cursor: default; user-select: none; -webkit-user-select: none; }
.ax-art-file > .ax-cut:nth-of-type(1) { flex: 1; }
.ax-art-file input { flex: 1; height: 22px; padding: 0 4px; border-radius: 4px; box-shadow: 0 0 0 1.5px var(--x-focus); background: var(--x-surface); }
.ax-art-file:hover { background: var(--x-subtle); }
.ax-art-file[aria-selected="true"] { background: color-mix(in srgb, var(--x-ink) 8%, transparent); }
.ax-art-files:focus-visible .ax-art-file[data-active] { box-shadow: inset 0 0 0 1.5px var(--x-focus); }
.ax-art-kind { width: 92px; font-size: 12px; color: var(--x-muted); }
.ax-art-size { width: 64px; text-align: right; font-size: 12px; color: var(--x-muted); white-space: nowrap; }
.ax-art-files[data-icons] { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); align-content: start; gap: 8px; }
.ax-art-files[data-icons] .ax-art-file { flex-direction: column; justify-content: center; height: 88px; text-align: center; }
.ax-art-files[data-icons] .ax-art-file > .ax-cut { flex: none; max-width: 100%; font-size: 12px; }
.ax-art-none { padding: 48px 12px; text-align: center; color: var(--x-muted); grid-column: 1 / -1; }
.ax-art-look { position: absolute; left: 50%; bottom: 40px; z-index: 5; width: min(320px, calc(100% - 24px)); padding: 12px; border-radius: var(--x-rl); background: var(--x-overlay); box-shadow: var(--x-pop); translate: -50% 0; animation: ax-pop .18s var(--x-ease); }
.ax-art-look header { display: flex; align-items: center; justify-content: space-between; font-weight: 600; }
.ax-art-look > p { margin-bottom: 6px; font-size: 12px; }
.ax-art-look > .ax-art-text { margin-left: -8px; }
.ax-art-peek { display: grid; place-content: center; min-height: 110px; max-height: 200px; margin: 8px 0; padding: 10px; overflow: hidden; border-radius: var(--x-r); background: var(--x-subtle); font-size: 12px; line-height: 18px; }
.ax-art-peek:has(img, svg[role="img"], pre, p, table) { place-content: start stretch; }
.ax-art-peek pre { margin: 0; font: 11px/16px var(--x-mono); overflow: hidden; }
.ax-art-peek td { padding: 1px 8px 1px 0; }
@container (max-width: 340px) { .ax-art-kind { display: none; } .ax-art-page { padding: 20px 18px 48px; } }
@media (pointer: coarse) { .ax-art-tool { min-width: 34px; height: 34px; } .ax-art-file { height: 36px; } }
`;
