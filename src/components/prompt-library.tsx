"use client";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { NumberTicker } from "../motion/number-ticker";
import { AxButton, Icon, Live, Styles, copyText, cx, moveIndex, useControllable } from "../lib/core";

export type PromptTone = "blue" | "purple" | "green" | "amber" | "red" | "gray";
export type PromptTemplate = {
  id: string;
  title: string;
  category?: string;
  tone?: PromptTone;
  /** Variables in curly braces, e.g. {audience} */
  body: string;
  variables?: Record<string, { description?: string; default?: string }>;
};
export type PromptLibraryProps = {
  templates: PromptTemplate[];
  value?: string;
  defaultValue?: string;
  onSelect?: (id: string) => void;
  onUse?: (prompt: string, template: PromptTemplate, values: Record<string, string>) => void;
  onCopy?: (prompt: string) => void;
  title?: string;
  useLabel?: string;
  className?: string;
};

const TONES: PromptTone[] = ["blue", "purple", "green", "amber", "red", "gray"];
const pieces = (body: string) => body.split(/\{([\w-]+)\}/);
const names = (body: string) => [...new Set(pieces(body).filter((_, i) => i % 2))];

export function PromptLibrary({ templates, value, defaultValue, onSelect, onUse, onCopy, title = "Prompts", useLabel = "Use prompt", className }: PromptLibraryProps) {
  const [picked, setPicked] = useControllable(value, defaultValue ?? templates[0]?.id ?? "", onSelect);
  const [typed, setTyped] = useState<Record<string, Record<string, string>>>({});
  const [query, setQuery] = useState("");
  const [lit, setLit] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const id = useId();
  const template = templates.find((t) => t.id === picked) ?? templates[0];
  const categories = [...new Set(templates.map((t) => t.category).filter(Boolean))];
  const tone = (t: PromptTemplate) => t.tone ?? (t.category ? TONES[categories.indexOf(t.category) % TONES.length] : "gray");
  const rows = templates.filter((t) => `${t.title} ${t.category ?? ""} ${t.body}`.toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 1600); return () => clearTimeout(t); }, [copied]);
  const keys = template ? names(template.body) : [];
  const fill = (k: string) => typed[template.id]?.[k] ?? template.variables?.[k]?.default ?? "";
  const missing = keys.filter((k) => !fill(k).trim());
  const ready = !!template && missing.length === 0;
  useEffect(() => { if (ready && keys.length) setNote("All variables filled"); }, [ready]);
  if (!template) return null;
  const parts = pieces(template.body);
  const prompt = parts.map((p, i) => (i % 2 ? fill(p).trim() || `{${p}}` : p)).join("");
  const tokens = Math.ceil(prompt.length / 4);

  const go = (i: number) => { setPicked(rows[i].id); requestAnimationFrame(() => (list.current?.querySelectorAll('[role="option"]')[i] as HTMLElement)?.focus()); };
  const use = () => {
    if (!ready) { setNote(`${missing.length} variable${missing.length === 1 ? "" : "s"} missing`); editor.current?.querySelector<HTMLElement>(`[data-var="${CSS.escape(missing[0])}"]`)?.focus(); return; }
    onUse?.(prompt, template, Object.fromEntries(keys.map((k) => [k, fill(k).trim()])));
    setNote("Prompt used");
  };
  const tabStop = rows.includes(template) ? template.id : rows[0]?.id;
  const seen = new Set<string>();

  return (
    <section className={cx("ax ax-card ax-pl", className)} role="group" aria-labelledby={`${id}-title`}>
      <Styles id="pl" css={css} />
      <div className="ax-pl__side">
        <h3 id={`${id}-title`}>{title}</h3>
        <label className="ax-pl__search"><Icon name="search" size={14} /><input aria-label="Search prompts" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "ArrowDown" && rows.length) { e.preventDefault(); go(Math.max(0, rows.indexOf(template))); } else if (e.key === "Escape" && query) { e.stopPropagation(); setQuery(""); } }} /></label>
        <div ref={list} role="listbox" aria-labelledby={`${id}-title`} onKeyDown={(e) => { const next = moveIndex(e.key, rows.indexOf(template), rows.length); if (next !== null) { e.preventDefault(); go(next); } }}>
          {rows.map((t) => <div role="option" key={t.id} aria-selected={t.id === template.id} tabIndex={t.id === tabStop ? 0 : -1} onClick={() => setPicked(t.id)}><i data-tone={tone(t)} /><span className="ax-cut">{t.title}</span></div>)}
        </div>
        {!rows.length && <p className="ax-pl__none">No prompts found</p>}
      </div>
      <div className="ax-pl__main">
        <div className="ax-pl__view ax-in" key={template.id} ref={editor}>
          <div className="ax-pl__head"><b>{template.title}</b>{template.category && <span data-tone={tone(template)}>{template.category}</span>}</div>
          <p className="ax-pl__body">{parts.map((p, i) => {
            if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
            // The same name used twice is one field; later places mirror it
            if (seen.has(p)) return <span key={i} className="ax-pl__mirror" data-lit={lit === p || undefined}>{fill(p) || p}</span>;
            seen.add(p);
            const about = template.variables?.[p]?.description;
            return (
              <span key={i} className="ax-pl__var" data-text={fill(p) || p} data-filled={!!fill(p).trim() || undefined}>
                <input data-var={p} size={1} value={fill(p)} placeholder={p} aria-label={about ? `${p}: ${about}` : p} title={about} onFocus={() => setLit(p)} onBlur={() => setLit(null)} onChange={(e) => setTyped((all) => ({ ...all, [template.id]: { ...all[template.id], [p]: e.target.value } }))}
                  onKeyDown={(e) => { if (e.key !== "Enter" || e.nativeEvent.isComposing) return; e.preventDefault(); const next = [...keys.slice(keys.indexOf(p) + 1), ...keys.slice(0, keys.indexOf(p))].find((k) => !fill(k).trim()); if (next) editor.current?.querySelector<HTMLElement>(`[data-var="${CSS.escape(next)}"]`)?.focus(); else use(); }} />
              </span>
            );
          })}</p>
          <div className="ax-pl__preview" aria-label="Finished prompt">{parts.map((p, i) => (i % 2 ? <span key={i} data-empty={!fill(p).trim() || undefined} data-lit={lit === p || undefined}>{fill(p) || p}</span> : p))}</div>
        </div>
        <div className="ax-pl__foot"><span className="ax-muted ax-num">{missing.length ? `${missing.length} left to fill` : <>~<NumberTicker value={tokens} /> tokens</>}</span>
          <AxButton className="ax-pl__copy" aria-label="Copy prompt" onClick={async () => { if (await copyText(prompt)) { setCopied(true); setNote("Prompt copied"); onCopy?.(prompt); } else setNote("Couldn't copy"); }}><Icon name={copied ? "check" : "copy"} size={14} /><span>{copied ? "Copied" : "Copy"}</span></AxButton>
          <AxButton tone="primary" aria-disabled={!ready} data-ready={ready || undefined} onClick={use}>{useLabel}</AxButton></div>
      </div>
      <Live>{note}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-pl { position: relative; container-type: inline-size; display: flex; flex-wrap: wrap; width: 100%; max-width: 640px; } .ax-pl__side { flex: 1 1 200px; max-width: 210px; padding: 12px 8px; border-right: 1px solid var(--x-border); } .ax-pl__main { flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; } .ax-pl h3 { padding: 0 8px; font-size: 14px; font-weight: 600; }
.ax-pl__search { display: flex; align-items: center; gap: 7px; height: 30px; margin: 8px 0; padding: 0 8px; border-radius: var(--x-r); background: var(--x-subtle); color: var(--x-faint); } .ax-pl__search input { flex: 1; color: var(--x-ink); } .ax-pl__search:focus-within { box-shadow: 0 0 0 2px var(--x-focus); }
.ax-pl [role="listbox"] { max-height: 240px; overflow-y: auto; padding: 2px; } .ax-pl [role="option"] { display: flex; align-items: center; gap: 8px; height: 32px; padding: 0 7px; border-radius: var(--x-r); cursor: pointer; transition: background-color .15s; } .ax-pl [role="option"]:hover { background: color-mix(in srgb, var(--x-subtle) 60%, transparent); } .ax-pl [aria-selected="true"] { background: var(--x-subtle); font-weight: 500; } .ax-pl__none { padding: 14px 8px; color: var(--x-faint); }
.ax-pl [data-tone] { --t: var(--x-faint); } .ax-pl [data-tone="blue"] { --t: var(--x-blue); } .ax-pl [data-tone="purple"] { --t: var(--x-purple); } .ax-pl [data-tone="green"] { --t: var(--x-green); } .ax-pl [data-tone="amber"] { --t: var(--x-amber); } .ax-pl [data-tone="red"] { --t: var(--x-red); } .ax-pl i[data-tone] { width: 7px; height: 7px; flex: none; border-radius: 2px; background: var(--t); }
.ax-pl__view { flex: 1; padding: 14px 16px; } .ax-pl__head { display: flex; align-items: center; gap: 8px; } .ax-pl__head b { font-weight: 600; } .ax-pl__head span { padding: 0 7px; border-radius: 99px; font-size: 11px; line-height: 18px; color: var(--t); background: color-mix(in srgb, var(--t) 12%, transparent); } .ax-pl__body { margin: 10px 0 14px; font-size: 15px; line-height: 30px; white-space: pre-wrap; }
.ax-pl__var { position: relative; display: inline-grid; max-width: 100%; vertical-align: baseline; } .ax-pl__var::after { content: attr(data-text); visibility: hidden; white-space: pre; padding: 0 8px; overflow: hidden; min-width: 40px; height: 26px; line-height: 26px; } .ax-pl__var input { position: absolute; inset: 1px 0; height: 24px; width: 100%; padding: 0 7px; border-radius: var(--x-rs); line-height: 24px; background: color-mix(in srgb, var(--x-blue) 8%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--x-blue) 30%, transparent); transition: .15s; } .ax-pl__var[data-filled] input { box-shadow: none; } .ax-pl__var input:focus { box-shadow: 0 0 0 2px var(--x-focus); } .ax-pl__mirror { color: var(--x-blue); }
.ax-pl__preview { padding: 10px 12px; border-radius: calc(var(--x-rl) - 4px); background: var(--x-subtle); color: var(--x-muted); white-space: pre-wrap; overflow-wrap: anywhere; } .ax-pl__preview span { color: var(--x-ink); font-weight: 500; border-radius: 3px; transition: background-color .4s; } .ax-pl__preview [data-empty] { color: var(--x-faint); font-weight: 400; border-bottom: 1px dashed var(--x-border2); } .ax-pl [data-lit] { background: color-mix(in srgb, var(--x-blue) 16%, transparent); }
.ax-pl__foot { display: flex; align-items: center; gap: 6px; padding: 10px 12px 10px 16px; border-top: 1px solid var(--x-border); } .ax-pl__foot > :first-child { flex: 1; font-size: 12px; } .ax-pl__foot [data-ready] { animation: ax-pulse .5s var(--x-ease); } @keyframes ax-pulse { 40% { transform: scale(1.05); } }
@container (max-width: 540px) { .ax-pl__side { flex-basis: 100%; max-width: none; border-right: 0; border-bottom: 1px solid var(--x-border); } .ax-pl [role="listbox"] { max-height: 140px; } }
@container (max-width: 360px) { .ax-pl__copy > span { display: none; } }
@media (pointer: coarse) { .ax-pl [role="option"] { height: 42px; } }
`;
