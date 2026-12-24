import { Component, StrictMode, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { controlFor, docs, plain, type Control, type Doc, type PropDoc } from "./docs";
import { Preview, demos, exportName, isLoaded, loadDemo } from "./demos";
import "./playground.css";
import "../src/theme.css";

const GROUPS = [["components", "Components"], ["motion", "Motion"], ["blocks", "Blocks"], ["illustrations", "Illustrations"], ["screens", "Screens"]] as const;
const FONTS: Record<string, string> = { Default: "", System: "system-ui, sans-serif", Serif: "Georgia, serif", Mono: "ui-monospace, Menlo, monospace" };
type Theme = { dark: boolean; primary: string; radius: number | null; font: string };
const useHash = () => { const read = () => location.hash.slice(2); const [hash, set] = useState(read); useEffect(() => { const f = () => set(read()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []); return hash; };

function App() {
  const slug = useHash();
  const doc = docs.find((d) => d.slug === slug) ?? docs.find((d) => d.slug === "ai-answer")!;
  const [, loaded] = useState("");
  const ready = isLoaded(doc.slug);
  useEffect(() => { if (!ready) loadDemo(doc.slug).then(() => loaded(doc.slug)); }, [doc.slug, ready]);
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<Theme>(() => ({ dark: matchMedia("(prefers-color-scheme: dark)").matches, primary: "", radius: null, font: "Default", ...JSON.parse(localStorage.getItem("agentui-theme") ?? "{}") }));
  useEffect(() => {
    localStorage.setItem("agentui-theme", JSON.stringify(theme));
    const root = document.documentElement;
    root.classList.toggle("dark", theme.dark);
    const light = theme.primary && parseInt(theme.primary.slice(1, 3), 16) * 0.3 + parseInt(theme.primary.slice(3, 5), 16) * 0.59 + parseInt(theme.primary.slice(5, 7), 16) * 0.11 > 150;
    const vars: Record<string, string> = { "--aui-primary": theme.primary, "--aui-on-primary": theme.primary && (light ? "#111" : "#fff"), "--aui-radius": theme.radius === null ? "" : `${theme.radius}px`, "--aui-radius-lg": theme.radius === null ? "" : `${theme.radius * 2}px`, "--aui-font": FONTS[theme.font] ?? "" };
    for (const [k, v] of Object.entries(vars)) if (v) root.style.setProperty(k, v); else root.style.removeProperty(k);
  }, [theme]);
  const found = docs.filter((d) => `${d.title} ${d.section} ${d.summary}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="pg">
      <nav aria-label="Components">
        <div className="pg-brand"><b>AgentUI</b><span>{docs.length} components</span></div>
        <input type="search" placeholder="Search components" aria-label="Search components" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="pg-nav">
          {GROUPS.map(([id, label]) => {
            const items = found.filter((d) => d.group === id);
            const sections = id === "components" ? [...new Set(items.map((d) => d.section))].sort() : [label];
            return sections.map((s) => { const list = id === "components" ? items.filter((d) => d.section === s) : items; return list.length > 0 && <section key={id + s}><h2>{s}</h2>{list.map((d) => <a key={d.slug} href={`#/${d.slug}`} aria-current={d === doc ? "page" : undefined}>{d.title}</a>)}</section>; });
          })}
          {!found.length && <p>No components match.</p>}
        </div>
      </nav>
      <main>
        <header>
          <div><h1>{doc.title}</h1><p>{doc.summary}</p></div>
          <div className="pg-theme">
            <label>Primary <input type="color" value={theme.primary || (theme.dark ? "#e6e6e6" : "#1f1f1f")} onChange={(e) => setTheme({ ...theme, primary: e.target.value })} /></label>
            <label>Radius <input type="range" min={0} max={16} value={theme.radius ?? 6} onChange={(e) => setTheme({ ...theme, radius: +e.target.value })} /></label>
            <label>Font <select value={theme.font} onChange={(e) => setTheme({ ...theme, font: e.target.value })}>{Object.keys(FONTS).map((f) => <option key={f}>{f}</option>)}</select></label>
            <label><input type="checkbox" checked={theme.dark} onChange={(e) => setTheme({ ...theme, dark: e.target.checked })} /> Dark</label>
            <button type="button" onClick={() => setTheme({ dark: theme.dark, primary: "", radius: null, font: "Default" })}>Reset theme</button>
          </div>
        </header>
        {ready ? <Workbench key={doc.slug} doc={doc} /> : <div className="pg-bench" aria-busy="true" />}
      </main>
    </div>
  );
}

function Workbench({ doc }: { doc: Doc }) {
  const start = demos[doc.slug]?.props ?? {};
  const [props, setProps] = useState<Record<string, any>>(start);
  const [width, setWidth] = useState(100);
  const [run, setRun] = useState(0);
  const [events, setEvents] = useState<{ id: number; text: string }[]>([]);
  const [copied, setCopied] = useState(false);
  const callbacks = doc.props.map((p) => p.name).filter((n) => /^on[A-Z]\w*$/.test(n));
  const change = (next: Record<string, any>) => setProps((p) => ({ ...p, ...next }));
  // A control remounts the preview when it sets a starting value, which is only read once
  const edit = (name: string, value: any) => { setProps((p) => { const n = { ...p }; if (value === undefined) delete n[name]; else n[name] = value; return n; }); if (/^(default|initial|auto)/.test(name)) setRun((r) => r + 1); };
  const log = (name: string, args: unknown[]) => setEvents((all) => [{ id: (all[0]?.id ?? 0) + 1, text: `${name}(${args.map(brief).join(", ")})` }, ...all].slice(0, 30));
  const code = useMemo(() => snippet(doc.slug, props), [doc.slug, props]);
  const controls = doc.props.map((p) => [p, controlFor(p, props[p.name] ?? start[p.name])] as const).filter((c): c is readonly [PropDoc, NonNullable<Control>] => c[1] !== null);
  // Props the demo sets but the docs leave out, e.g. children
  for (const name of Object.keys(start)) if (typeof start[name] === "string" && !doc.props.some((p) => p.name === name)) controls.unshift([{ name, type: "string", fallback: "", description: "" }, { kind: "text" }]);

  return (
    <>
      <div className="pg-bench">
        <div className="pg-stage" data-fill={demos[doc.slug]?.fill || undefined}>
          <div className="pg-tools"><label>Width <input type="range" min={25} max={100} value={width} onChange={(e) => setWidth(+e.target.value)} /></label><button type="button" onClick={() => setRun(run + 1)}>Replay</button></div>
          <div className="pg-canvas"><div className="pg-frame" style={{ width: `${width}%` } as CSSProperties}><Boundary key={run} reset={props}><Preview slug={doc.slug} props={props} callbacks={callbacks} onEvent={log} onProps={change} /></Boundary></div></div>
          {callbacks.length > 0 && <div className="pg-events" aria-label="Events"><b>Events</b>{events.length ? events.map((e) => <code key={e.id}>{e.text}</code>) : <span>Interact with the preview to see its callbacks</span>}</div>}
        </div>
        <aside aria-label="Props">
          <div className="pg-aside-head"><h2>Props</h2><button type="button" onClick={() => { setProps(start); setRun(run + 1); }}>Reset</button></div>
          {controls.length ? controls.map(([p, c]) => <Field key={p.name} prop={p} control={c} value={props[p.name]} onChange={(v) => edit(p.name, v)} />) : <p>This component has no editable props.</p>}
        </aside>
      </div>
      <section className="pg-code"><div className="pg-aside-head"><h2>Code</h2><button type="button" onClick={async () => { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy"}</button></div><pre>{code}</pre></section>
      <section className="pg-table"><h2>All props</h2><div><table><thead><tr><th>Name</th><th>Type</th><th>Default</th><th>Description</th></tr></thead><tbody>{doc.props.map((p) => <tr key={p.name}><td><code>{p.name}</code></td><td><code>{p.type}</code></td><td>{p.fallback && <code>{p.fallback}</code>}</td><td>{p.description}</td></tr>)}</tbody></table></div></section>
      <section className="pg-notes">{doc.notes.map((n) => <div key={n.title}><h2>{n.title}</h2><ul>{n.items.map((i) => <li key={i}>{i.replace(/[`*]{1,2}/g, "")}</li>)}</ul></div>)}</section>
    </>
  );
}

function Field({ prop, control, value, onChange }: { prop: PropDoc; control: NonNullable<Control>; value: any; onChange: (v: any) => void }) {
  const id = `prop-${prop.name}`;
  const [text, setText] = useState(() => (control.kind === "json" && value !== undefined ? JSON.stringify(value, null, 2) : ""));
  const [bad, setBad] = useState(false);
  // Follows changes from outside (a reset, or the component itself) but not the text being typed
  useEffect(() => { if (control.kind !== "json") return; const now = value === undefined ? "" : JSON.stringify(value); try { if ((text.trim() ? JSON.stringify(JSON.parse(text)) : "") === now) return; } catch { if (bad) return; } setText(value === undefined ? "" : JSON.stringify(value, null, 2)); setBad(false); }, [value]);
  let input: ReactNode;
  if (control.kind === "boolean") input = <input id={id} type="checkbox" checked={value ?? prop.fallback === "true"} onChange={(e) => onChange(e.target.checked)} />;
  else if (control.kind === "enum") input = <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : control.options.find((o) => String(o) === e.target.value))}><option value="">Default</option>{control.options.map((o) => <option key={o} value={o}>{o}</option>)}</select>;
  else if (control.kind === "number") input = <input id={id} type="number" step="any" value={value ?? ""} placeholder={prop.fallback} onChange={(e) => onChange(e.target.value === "" ? undefined : +e.target.value)} />;
  else if (control.kind === "date") input = <input id={id} type="date" onChange={(e) => onChange(e.target.value ? new Date(`${e.target.value}T00:00`) : undefined)} />;
  else if (control.kind === "text") input = <input id={id} type="text" value={typeof value === "string" ? value : ""} placeholder={prop.fallback.replace(/^"|"$/g, "")} disabled={value !== undefined && typeof value !== "string"} onChange={(e) => onChange(e.target.value === "" && prop.fallback ? undefined : e.target.value)} />;
  else input = <textarea id={id} spellCheck={false} rows={Math.min(10, Math.max(2, text.split("\n").length))} value={text} aria-invalid={bad} placeholder={prop.type} onChange={(e) => { setText(e.target.value); if (!e.target.value.trim()) { setBad(false); return onChange(undefined); } try { const v = JSON.parse(e.target.value); setBad(false); onChange(v); } catch { setBad(true); } }} />;
  return <div className="pg-field" data-kind={control.kind}><label htmlFor={id} title={prop.description}>{prop.name}</label>{input}{bad && <span role="alert">Not valid JSON yet – the preview keeps the last valid value</span>}</div>;
}

/** Bad data typed into a control shows a message instead of taking the page down */
class Boundary extends Component<{ children: ReactNode; reset: unknown }, { error: Error | null; reset: unknown }> {
  state = { error: null as Error | null, reset: this.props.reset };
  static getDerivedStateFromError = (error: Error) => ({ error });
  static getDerivedStateFromProps = (p: { reset: unknown }, s: { reset: unknown }) => (p.reset !== s.reset ? { error: null, reset: p.reset } : null);
  render() { return this.state.error ? <p role="alert" className="pg-error">These props don't work: {this.state.error.message}</p> : this.props.children; }
}

function brief(value: unknown): string {
  if (value && typeof value === "object" && "nativeEvent" in value) return "event";
  if (typeof value === "function") return "fn";
  if (value instanceof File) return value.name;
  try { const s = JSON.stringify(value) ?? "undefined"; return s.length > 140 ? `${s.slice(0, 140)}…` : s; } catch { return "…"; }
}
function snippet(slug: string, props: Record<string, any>) {
  const name = exportName(slug);
  const { children, ...rest } = props;
  const lines = Object.entries(rest).filter(([, v]) => v !== undefined).map(([k, v]) => {
    if (typeof v === "string") return /["\n\\]/.test(v) ? `${k}={${JSON.stringify(v)}}` : `${k}="${v}"`;
    if (v === true) return k;
    if (!plain(v)) return `${k}={/* your ${k} */}`;
    return `${k}={${JSON.stringify(v, null, 2).replace(/"([A-Za-z_]\w*)":/g, "$1:").replace(/\n/g, "\n  ")}}`;
  });
  const open = lines.length ? `<${name}\n  ${lines.join("\n  ")}\n` : `<${name} `;
  const close = children === undefined ? "/>" : `>${typeof children === "string" ? children : "{/* content */}"}</${name}>`;
  return `import { ${name} } from "agent-ui";\n\n${open}${close}`;
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
