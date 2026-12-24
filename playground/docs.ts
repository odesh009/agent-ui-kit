/* Reads the component docs in docs/items, so controls and prop tables never drift from them */

export type PropDoc = { name: string; type: string; fallback: string; description: string };
export type Doc = { slug: string; title: string; summary: string; group: string; section: string; own: boolean; props: PropDoc[]; notes: { title: string; items: string[] }[] };

const files = import.meta.glob("../docs/items/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const sources = Object.keys(import.meta.glob("../src/{components,motion,blocks,illustrations,screens}/*.tsx"));

/** Splits a table row at pipes that are neither escaped nor inside code */
function cells(line: string) {
  const out = [""];
  let code = false;
  for (let i = 1; i < line.length; i++) {
    const c = line[i];
    if (c === "\\" && line[i + 1] === "|") { out[out.length - 1] += "|"; i++; }
    else if (c === "`") { code = !code; out[out.length - 1] += c; }
    else if (c === "|" && !code) out.push("");
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim());
}
const bare = (s: string) => s.replace(/^`|`$/g, "");

function parse(slug: string, text: string): Doc {
  const folder = sources.find((s) => s.endsWith(`/${slug}.tsx`))!.split("/").at(-2)!;
  const own = text.includes("**Live Reference:**");
  const section = /(?:Section:|\*\*Category:\*\*) *(.+)/.exec(text)?.[1].split(/ [·/] /)[1] ?? folder;
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^\| Name /.test(l));
  const props: PropDoc[] = [];
  for (let i = start + 2; start >= 0 && lines[i]?.startsWith("|"); i++) {
    const [name, type, fallback, ...rest] = cells(lines[i]);
    props.push({ name: bare(name), type: bare(type), fallback: bare(fallback), description: rest.filter(Boolean).join(" | ") });
  }
  const notes = ["When to use", "When not to use", "Keyboard", "Accessibility", "Motion", "Responsive", "Notes for AI"].flatMap((title) => {
    const at = lines.findIndex((l) => new RegExp(`^#+ ${title}$`).test(l));
    if (at < 0) return [];
    const items: string[] = [];
    for (let i = at + 1; i < lines.length && !lines[i].startsWith("#"); i++) if (lines[i].startsWith("- ")) items.push(lines[i].slice(2));
    return items.length ? [{ title, items }] : [];
  });
  const summary = (lines.find((l) => l.startsWith("> "))?.slice(2) ?? lines.slice(1).find((l) => l.trim() && !/^[-#]/.test(l)) ?? "").trim();
  return { slug, title: lines[0].replace(/^# /, "").replace(/,? (clean|classic) style.*| \((Free|Pro)\).*/i, ""), summary, group: folder, section, own, props, notes };
}

const slugOf = (path: string) => path.split("/").pop()!.replace(/\.\w+$/, "");
const built = new Set(sources.map(slugOf));
export const docs = Object.entries(files).filter(([path]) => built.has(slugOf(path))).map(([path, text]) => parse(path.split("/").pop()!.replace(".md", ""), text)).sort((a, b) => a.title.localeCompare(b.title));

export type Control = { kind: "boolean" | "number" | "text" | "date" | "json" } | { kind: "enum"; options: (string | number)[] } | null;
/** Which control edits a prop */
export function controlFor(prop: PropDoc, value: unknown): Control {
  const { name, type } = prop;
  if (/^(className|style|ref|children)$/.test(name) && typeof value !== "string") return null;
  if (/=>|Ref<|^\.\.\./.test(type) || /[ ,(.]/.test(name)) return null;
  const parts = type.split("|").map((s) => s.trim()).filter((s) => !/^(null|undefined)$/.test(s));
  if (parts.every((p) => /^"[^"]*"$/.test(p))) return { kind: "enum", options: parts.map((p) => p.slice(1, -1)) };
  if (parts.every((p) => /^\d+$/.test(p))) return { kind: "enum", options: parts.map(Number) };
  if (type === "boolean") return { kind: "boolean" };
  if (parts.every((p) => p === "Date")) return { kind: "date" };
  if (parts[0] === "number") return { kind: "number" };
  if (value !== undefined && typeof value === "object") return plain(value) ? { kind: "json" } : null;
  if (/^(string|ReactNode)$/.test(parts[0])) return { kind: "text" };
  return /\[\]|^\[|^\{|Record|Partial/.test(type) ? { kind: "json" } : null;
}
/** Only data that survives JSON – no elements, functions or dates */
export function plain(value: unknown): boolean {
  if (value === null || ["string", "number", "boolean", "undefined"].includes(typeof value)) return true;
  if (typeof value !== "object" || value instanceof Date || "$$typeof" in value) return false;
  return Object.values(value).every(plain);
}
