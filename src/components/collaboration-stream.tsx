"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { AxButton, Fold, Icon, Styles, cx, moveIndex, useControllable, type IconName } from "../lib/core";
import { AgentStyles, Dot, PixelMark, Tag, roveKeys, toneColor } from "../lib/agent";
import { Dialog } from "./dialog";

export type StreamAgent = { id: string; name: string; model?: string; color?: string; /** A logo in place of the pixel mark */ avatar?: ReactNode };
export type StreamAttachment = { label: string; /** Told from the label when left out */ kind?: "file" | "folder" | "table" | "link"; /** What the preview window shows; without it the chip is not a button */ preview?: ReactNode; meta?: string };
export type StreamDetails = { facts?: { label: string; value: ReactNode }[]; items?: string[] };
export type StreamMessage = {
  id: string;
  /** An agent's id, or "you" */
  from: string;
  /** An agent's id, "you" or "all" */
  to: string;
  kind: "ask" | "reply" | "handoff" | "share" | "question" | "spawn";
  text: string;
  at?: string;
  /** Id of the message it answers */
  replyTo?: string;
  /** Still being written */
  typing?: boolean;
  attachments?: StreamAttachment[];
  /** Shown under the message once it is picked */
  details?: StreamDetails;
};
export type CollaborationStreamProps = {
  /** Their order picks their colors */
  agents: StreamAgent[];
  /** In the order they were sent */
  messages: StreamMessage[];
  /** What the run is about */
  task?: string;
  /** Still going: a Live dot, and the stream follows new messages unless you scrolled up */
  live?: boolean;
  /** Id of the picked message */
  selected?: string | null;
  onSelectedChange?: (id: string | null) => void;
  /** Id of the agent whose messages stay */
  focusAgent?: string | null;
  onFocusAgentChange?: (id: string | null) => void;
  /** Shows the composer. `to` holds the agents named with @, or the one answered, else ["all"] */
  onSend?: (message: { text: string; to: string[]; replyTo?: string }) => void;
  placeholder?: string;
  /** Names that get their logo in the text */
  logos?: Record<string, ReactNode>;
  /** px; with a composer it is the fixed height */
  maxHeight?: number;
  title?: string;
  /** Extra class on the root */
  className?: string;
};

const PALETTE = ["blue", "purple", "teal", "orange", "pink", "green"];
const ICONS: Record<string, IconName> = { file: "file", folder: "folder", table: "list", link: "link" };
const kindOf = (a: StreamAttachment) => a.kind ?? (/\/$/.test(a.label) ? "folder" : /\.(csv|tsv|xlsx?)$/i.test(a.label) ? "table" : /^https?:/.test(a.label) ? "link" : "file");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function CollaborationStream({ agents: given, messages: givenMessages, task, live = false, selected: selectedProp, onSelectedChange, focusAgent, onFocusAgentChange, onSend, placeholder = "Message the agents - @ to name one", logos, maxHeight = 520, title = "Agent chat", className }: CollaborationStreamProps) {
  const agents = useMemo(() => given.filter((a, i) => given.findIndex((o) => o.id === a.id) === i).map((a, i) => ({ ...a, tint: toneColor(a.color ?? PALETTE[i % PALETTE.length]) })), [given]);
  const messages = givenMessages.filter((m, i) => givenMessages.findIndex((o) => o.id === m.id) === i);
  const [selected, setSelected] = useControllable<string | null>(selectedProp, null, onSelectedChange);
  const [agent, setAgent] = useControllable<string | null>(focusAgent, null, onFocusAgentChange);
  const [at, setAt] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [preview, setPreview] = useState<StreamAttachment | null>(null);
  const root = useRef<HTMLElement>(null), tabs = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  const chip = useRef<HTMLElement | null>(null);
  const stuck = useRef(true);

  const name = (id: string) => (id === "you" ? "You" : id === "all" ? "everyone" : agents.find((a) => a.id === id)?.name ?? id);
  const current = messages.some((m) => m.id === at) ? at : messages[messages.length - 1]?.id;
  const answered = (m: StreamMessage) => messages.some((o) => o.from === "you" && o.replyTo === m.id);
  const replying = messages.find((m) => m.id === reply);

  const last = messages[messages.length - 1];
  useLayoutEffect(() => { const el = list.current; if (el && live && stuck.current) el.scrollTop = el.scrollHeight; }, [live, messages.length, last?.typing, last?.text]);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 1400); return () => clearTimeout(t); }, [flash]);

  const jump = (id: string) => {
    const el = list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`), box = list.current;
    if (!el || !box) return;
    setAt(id); setFlash(id); stuck.current = false;
    const top = box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 24;
    if (box.scrollTo) box.scrollTo({ top, behavior: matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el.focus({ preventScroll: true });
  };
  const pattern = useMemo(() => {
    const words = [...agents.flatMap((a) => [`@${a.name}`]), ...Object.keys(logos ?? {})].filter(Boolean).sort((a, b) => b.length - a.length);
    return words.length ? new RegExp(`(${words.map(escape).join("|")})(?![\\p{L}\\d])`, "u") : null;
  }, [agents, logos]);
  const rich = (text: string) => (!pattern ? text : text.split(pattern).map((part, i) => {
    if (i % 2 === 0) return part;
    const who = part[0] === "@" && agents.find((a) => `@${a.name}` === part);
    return who ? <span key={i} className="ax-collaboration-stream__at" style={{ color: `color-mix(in srgb, ${who.tint} 75%, var(--x-ink))` }}>{part}</span> : <span key={i} className="ax-collaboration-stream__logo"><i aria-hidden="true">{logos?.[part]}</i>{part}</span>;
  }));
  const face = (id: string, size: number, active = false) => { const a = agents.find((x) => x.id === id); return id === "you" ? <span className="ax-collaboration-stream__you" style={{ width: size, height: size }}><Icon name="user" size={size * 0.65} /></span> : a?.avatar ? <span className="ax-collaboration-stream__face" style={{ width: size, height: size }}>{a.avatar}</span> : <PixelMark id={id} color={a?.tint} size={size} active={active} />; };
  const pick = (id: string) => setSelected(selected === id ? null : id);
  const rove = roveKeys(list, "y");
  const keys = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement, own = target.dataset.id;
    if (e.key === "Escape" && (selected || agent)) { e.stopPropagation(); if (selected) { setSelected(null); if (!own) target.closest<HTMLElement>("[data-id]")?.focus(); } else setAgent(null); }
    else if (own && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(own); }
    else if (own || !/Arrow|Home|End/.test(e.key)) rove(e);
  };

  return (
    <section ref={root} className={cx("ax ax-card ax-collaboration-stream", className)} aria-label={task ? `${title}: ${task}` : title}>
      <Styles id="collaboration-stream" css={css} /><AgentStyles />
      <div className="ax-collaboration-stream__bar">
        <div ref={tabs} className="ax-collaboration-stream__tabs" role="toolbar" aria-label="Show one agent" onKeyDown={(e) => { if (e.key === "Escape" && agent) { e.stopPropagation(); setAgent(null); } else roveKeys(tabs, "x", setTab)(e); }}>
          {[{ id: null, name: "All", model: undefined as string | undefined }, ...agents].map((a, i) => <button type="button" key={a.id ?? "\u0000all"} data-rove="" tabIndex={Math.min(tab, agents.length) === i ? 0 : -1} aria-pressed={agent === a.id} title={a.model} onFocus={() => setTab(i)} onClick={() => setAgent(a.id === agent ? null : a.id)}>{a.id && face(a.id, 14)}<span className="ax-cut">{a.name}</span></button>)}
        </div>
        {live && <span className="ax-collaboration-stream__live"><Dot tone="green" pulse />Live</span>}
      </div>
      <div ref={list} className="ax-collaboration-stream__list" role="log" aria-live={live ? "polite" : "off"} aria-label="Messages" style={onSend ? { height: maxHeight } : { maxHeight }} onKeyDown={keys} onScroll={(e) => { const el = e.currentTarget; stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
        {!messages.length && <p className="ax-muted">No messages yet</p>}
        {messages.map((m, i) => {
          const quote = m.replyTo && messages[i - 1]?.id !== m.replyTo ? messages.find((o) => o.id === m.replyTo) : undefined;
          const need = m.kind === "question" && m.to === "you" && !answered(m), on = m.id === current, open = selected === m.id;
          const dim = (selected !== null && messages.some((o) => o.id === selected) && !open) || (agent !== null && m.from !== agent && m.to !== agent);
          const grouped = !quote && messages[i - 1]?.from === m.from && messages[i - 1]?.to === m.to && messages[i - 1].kind !== "spawn" && !need && m.kind !== "handoff";
          const label = `${name(m.from)} to ${name(m.to)}${m.at ? `, ${m.at}` : ""}${need ? ", needs you" : m.kind === "handoff" ? ", handoff" : ""}: ${m.typing ? "writing" : m.text}`;
          return (
            <div key={m.id} className="ax-collaboration-stream__msg" role="group" data-rove="" data-id={m.id} data-kind={m.kind} data-you={m.from === "you" || undefined} data-grouped={grouped || undefined} data-dim={dim || undefined} data-flash={flash === m.id || undefined} data-open={open || undefined} aria-label={label} aria-current={open || undefined} tabIndex={on ? 0 : -1} onFocus={(e) => { if (e.target === e.currentTarget) setAt(m.id); }} onClick={(e) => { if (!(e.target as HTMLElement).closest("button, a") && !getSelection()?.toString()) { setAt(m.id); pick(m.id); } }}>
              {m.kind === "spawn" ? (
                <p className="ax-collaboration-stream__spawn"><span>{face(m.from, 14)}<b>{name(m.from)}</b> started {face(m.to, 14)}<b>{name(m.to)}</b></span><span className="ax-cut" title={m.text}>{m.text}</span></p>
              ) : (
                <>
                  {!grouped && <div className="ax-collaboration-stream__who">{face(m.from, 18, m.typing)}<b className="ax-cut">{name(m.from)}</b><Icon name="right" size={11} /><span className="ax-cut">{m.to === "you" ? "you" : name(m.to)}</span>{need && <Tag tone="amber">Needs you</Tag>}{m.kind === "handoff" && <Tag tone="purple">Handoff</Tag>}<time className="ax-num">{m.at}</time></div>}
                  <div className="ax-collaboration-stream__body">
                    {quote && <button type="button" className="ax-collaboration-stream__quote" tabIndex={on ? 0 : -1} onClick={() => jump(quote.id)}><b>{name(quote.from)}</b><span className="ax-cut">{quote.text}</span></button>}
                    <div className="ax-collaboration-stream__bubble">{m.typing ? <span className="ax-shimmer">Writing…</span> : rich(m.text)}</div>
                    {onSend && !m.typing && m.from !== "you" && <AxButton square className="ax-collaboration-stream__reply" tabIndex={on ? 0 : -1} aria-label={`Reply to ${name(m.from)}`} onClick={() => { setReply(m.id); field.current?.focus(); }}><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 7L4 12l5 5M4 12h10a6 6 0 016 6v1" /></svg></AxButton>}
                  </div>
                </>
              )}
              {!!m.attachments?.length && <div className="ax-collaboration-stream__files">{m.attachments.map((f, k) => { const inner = <><Icon name={ICONS[kindOf(f)] ?? "file"} size={13} /><span className="ax-cut">{f.label}</span>{f.meta && <span className="ax-num ax-muted">{f.meta}</span>}</>; return f.preview !== undefined ? <button type="button" key={k} tabIndex={on ? 0 : -1} title={f.label} aria-haspopup="dialog" onClick={(e) => { chip.current = e.currentTarget; setPreview(f); }}>{inner}</button> : <span key={k} title={f.label}>{inner}</span>; })}</div>}
              {m.details && <Fold open={open}><div className="ax-collaboration-stream__details">{!!m.details.facts?.length && <dl>{m.details.facts.map((f, k) => <div key={k}><dt>{f.label}</dt><dd className="ax-num">{f.value}</dd></div>)}</dl>}{!!m.details.items?.length && <ul>{m.details.items.map((x, k) => <li key={k}>{x}</li>)}</ul>}</div></Fold>}
            </div>
          );
        })}
      </div>
      {onSend && <Composer agents={agents} field={field} placeholder={placeholder} face={face} replying={replying && { name: name(replying.from), text: replying.text }} onDrop={() => setReply(null)} onSend={(text) => {
        const named = agents.filter((a) => new RegExp(`@${escape(a.name)}(?![\\p{L}\\d])`, "u").test(text)).map((a) => a.id);
        stuck.current = true;
        onSend({ text, to: named.length ? named : replying ? [replying.from] : ["all"], ...(replying && { replyTo: replying.id }) });
        setReply(null);
      }} />}
      <Dialog contained size="md" open={!!preview} title={preview?.label ?? ""} description={preview?.meta} onOpenChange={(open) => { if (!open) { setPreview(null); requestAnimationFrame(() => chip.current?.focus()); } }}>{preview?.preview}</Dialog>
    </section>
  );
}

type ComposerProps = { agents: StreamAgent[]; field: RefObject<HTMLTextAreaElement | null>; placeholder: string; face: (id: string, size: number) => ReactNode; replying?: { name: string; text: string }; onDrop: () => void; onSend: (text: string) => void };
function Composer({ agents, field, placeholder, face, replying, onDrop, onSend }: ComposerProps) {
  const [text, setText] = useState("");
  // `from` is where the @ stands; null while the button opened the list
  const [menu, setMenu] = useState<{ from: number | null; query: string } | null>(null);
  const [index, setIndex] = useState(0);
  const caret = useRef<number | null>(null);
  const id = `ax-collaboration-stream-${agents.map((a) => a.id).join("-").replace(/[^\w-]/g, "")}`;
  const found = menu ? agents.filter((a) => a.name.toLowerCase().includes(menu.query.toLowerCase())) : [];
  useLayoutEffect(() => { if (caret.current !== null) { field.current?.setSelectionRange(caret.current, caret.current); caret.current = null; } });
  const read = (value: string, pos: number) => { const hit = /(?:^|\s)@([^@\n]{0,24})$/.exec(value.slice(0, pos)); setMenu(hit && agents.some((a) => a.name.toLowerCase().includes(hit[1].toLowerCase())) ? { from: pos - hit[1].length - 1, query: hit[1] } : null); setIndex(0); };
  const add = (a: StreamAgent) => {
    const pos = field.current?.selectionStart ?? text.length, from = menu?.from ?? pos, before = text.slice(0, from), put = `${menu?.from == null && before && !/\s$/.test(before) ? " " : ""}@${a.name} `;
    caret.current = from + put.length;
    setText(before + put + text.slice(pos)); setMenu(null); field.current?.focus();
  };
  const send = () => { if (!text.trim()) return; onSend(text.trim()); setText(""); setMenu(null); };
  const keys = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (menu && found.length) {
      const next = /Up|Down/.test(e.key) ? moveIndex(e.key, index, found.length) : null;
      if (next !== null) { e.preventDefault(); setIndex(next); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); add(found[index]); return; }
    }
    if (e.key === "Escape" && (menu || replying)) { e.stopPropagation(); if (menu) setMenu(null); else onDrop(); }
    else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };
  const open = !!menu && found.length > 0;
  return (
    <div className="ax-collaboration-stream__composer" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(null); }}>
      {open && <ul id={id} role="listbox" aria-label="Agents" className="ax-collaboration-stream__menu">{found.map((a, i) => <li key={a.id} id={`${id}-${i}`} role="option" aria-selected={i === index} onPointerMove={() => setIndex(i)} onMouseDown={(e) => { e.preventDefault(); add(a); }}>{face(a.id, 16)}<span className="ax-cut">{a.name}</span>{a.model && <span className="ax-cut ax-muted">{a.model}</span>}</li>)}</ul>}
      {replying && <div className="ax-collaboration-stream__replying"><span className="ax-cut">Replying to <b>{replying.name}</b> <span className="ax-muted">{replying.text}</span></span><AxButton square aria-label="Drop the reply" onClick={() => { onDrop(); field.current?.focus(); }}><Icon name="close" size={12} /></AxButton></div>}
      <div>
        <AxButton square aria-label="Name an agent" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => { field.current?.focus(); setIndex(0); setMenu(menu ? null : { from: null, query: "" }); }}><span aria-hidden="true">@</span></AxButton>
        <textarea ref={field} rows={1} value={text} placeholder={placeholder} aria-label={placeholder} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open ? id : undefined} aria-activedescendant={open ? `${id}-${index}` : undefined} onChange={(e) => { setText(e.target.value); read(e.target.value, e.target.selectionStart); }} onKeyDown={keys} />
        <AxButton square tone="primary" aria-label="Send" disabled={!text.trim()} onClick={send}><Icon name="up" size={15} /></AxButton>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-collaboration-stream { position: relative; width: 100%; max-width: 640px; container-type: inline-size; overflow: hidden; }
.ax-collaboration-stream__bar { display: flex; align-items: center; gap: 10px; padding: 8px 14px 8px 8px; border-bottom: 1px solid var(--x-border); }
.ax-collaboration-stream__tabs { display: flex; flex: 1; gap: 2px; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 2px; mask-image: linear-gradient(90deg, #000 calc(100% - 20px), transparent); padding-inline-end: 20px; }
.ax-collaboration-stream__tabs button { display: flex; align-items: center; gap: 6px; flex: none; max-width: 160px; height: 26px; padding: 0 9px; border-radius: 7px; font-size: 12px; font-weight: 500; color: var(--x-muted); }
.ax-collaboration-stream__tabs button:hover { color: var(--x-ink); }
.ax-collaboration-stream__tabs button[aria-pressed="true"] { background: var(--x-subtle); color: var(--x-ink); }
.ax-collaboration-stream__live { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 500; }
.ax-collaboration-stream__list { position: relative; overflow-y: auto; overscroll-behavior: contain; padding: 10px 8px 14px; scrollbar-width: thin; }
.ax-collaboration-stream__list > p { padding: 12px 8px; }
.ax-collaboration-stream__msg { padding: 7px 8px; border-radius: 10px; cursor: default; animation: ax-in .4s var(--x-ease); transition: opacity .25s, background-color .5s; outline-offset: -2px; }
.ax-collaboration-stream__msg[data-grouped] { padding-top: 0; }
.ax-collaboration-stream__msg[data-dim] { opacity: .32; }
.ax-collaboration-stream__msg[data-flash] { background: color-mix(in srgb, var(--x-blue) 12%, transparent); }
.ax-collaboration-stream__who { display: flex; align-items: center; gap: 6px; margin-bottom: 5px; font-size: 12px; color: var(--x-muted); }
.ax-collaboration-stream__who b { font-size: 13px; font-weight: 600; color: var(--x-ink); }
.ax-collaboration-stream__who > svg:not(.ax-pix) { flex: none; color: var(--x-faint); }
.ax-collaboration-stream__who time { margin-inline-start: auto; flex: none; }
.ax-collaboration-stream__you, .ax-collaboration-stream__face { display: grid; place-items: center; flex: none; border-radius: 50%; }
.ax-collaboration-stream__you { background: var(--x-primary); color: var(--x-on-primary); }
.ax-collaboration-stream__face > * { max-width: 100%; max-height: 100%; }
.ax-collaboration-stream__body { position: relative; display: grid; justify-items: start; grid-template-columns: fit-content(min(560px, 100% - 34px)) 30px; gap: 0 4px; margin-inline-start: 24px; }
.ax-collaboration-stream__bubble { padding: 7px 11px; border-radius: 4px 12px 12px; background: var(--x-subtle); line-height: 19px; overflow-wrap: anywhere; white-space: pre-wrap; min-width: 0; }
[data-you] .ax-collaboration-stream__bubble { background: color-mix(in srgb, var(--x-blue) 12%, transparent); }
[data-kind="question"] .ax-collaboration-stream__bubble { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--x-amber) 45%, transparent); }
[data-open] .ax-collaboration-stream__bubble { box-shadow: inset 0 0 0 1px var(--x-border2); }
.ax-collaboration-stream__at { font-weight: 500; }
.ax-collaboration-stream__logo { font-weight: 500; white-space: nowrap; }
.ax-collaboration-stream__logo i { display: inline-grid; place-items: center; width: 14px; height: 14px; margin-inline-end: 4px; vertical-align: -2px; }
.ax-collaboration-stream__logo i > * { max-width: 100%; max-height: 100%; }
.ax-collaboration-stream__quote { grid-column: 1 / -1; display: flex; gap: 6px; max-width: 100%; min-width: 0; height: 22px; margin-bottom: 4px; padding: 0 8px; border-inline-start: 2px solid var(--x-border2); border-radius: 0 5px 5px 0; font-size: 12px; line-height: 22px; color: var(--x-muted); }
.ax-collaboration-stream__quote:hover { background: var(--x-subtle); }
.ax-collaboration-stream__quote b { font-weight: 500; flex: none; }
.ax .ax-collaboration-stream__reply { align-self: center; opacity: 0; }
.ax-collaboration-stream__msg:is(:hover, :focus-within, [data-open]) .ax-collaboration-stream__reply { opacity: 1; }
.ax-collaboration-stream__files { display: flex; flex-wrap: wrap; gap: 5px; margin: 6px 0 0 24px; }
.ax-collaboration-stream__files > * { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; height: 26px; padding: 0 9px; border-radius: 7px; background: var(--x-subtle); font-size: 12px; font-weight: 500; }
.ax-collaboration-stream__files > button:hover { box-shadow: inset 0 0 0 1px var(--x-border2); }
.ax-collaboration-stream__files svg { flex: none; color: var(--x-muted); }
.ax-collaboration-stream__spawn { display: flex; flex-wrap: wrap; align-items: center; gap: 0 8px; font-size: 12px; color: var(--x-muted); }
.ax-collaboration-stream__spawn > span:first-child { display: inline-flex; align-items: center; gap: 5px; }
.ax-collaboration-stream__spawn b { font-weight: 500; color: var(--x-ink); }
.ax-collaboration-stream__details { margin: 8px 0 2px 24px; padding: 9px 12px; border: 1px solid var(--x-border); border-radius: 9px; font-size: 12px; }
.ax-collaboration-stream__details dl > div { display: flex; justify-content: space-between; gap: 12px; line-height: 21px; }
.ax-collaboration-stream__details dt { color: var(--x-muted); }
.ax-collaboration-stream__details dd { text-align: end; min-width: 0; overflow-wrap: anywhere; }
.ax-collaboration-stream__details dl + ul { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--x-border); }
.ax-collaboration-stream__details li { position: relative; padding-inline-start: 12px; line-height: 20px; }
.ax-collaboration-stream__details li::before { content: ""; position: absolute; inset-inline-start: 1px; top: 8px; width: 4px; height: 4px; border-radius: 50%; background: var(--x-faint); }
.ax-collaboration-stream__composer { position: relative; padding: 8px; border-top: 1px solid var(--x-border); }
.ax-collaboration-stream__composer > div:last-child { display: flex; align-items: flex-end; gap: 6px; padding: 4px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--x-border2); }
.ax-collaboration-stream__composer > div:last-child:focus-within { box-shadow: inset 0 0 0 1px var(--x-faint); }
.ax-collaboration-stream__composer textarea { flex: 1; min-width: 0; max-height: 120px; padding: 5px 2px; border: 0; outline: 0; resize: none; background: none; color: inherit; font: inherit; line-height: 18px; field-sizing: content; }
.ax-collaboration-stream__composer textarea::placeholder { color: var(--x-muted); opacity: 1; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
.ax-collaboration-stream__replying { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 2px 5px 8px; font-size: 12px; animation: ax-in .25s var(--x-ease); }
.ax-collaboration-stream__replying b { font-weight: 500; }
.ax-collaboration-stream__menu { position: absolute; z-index: 3; bottom: calc(100% - 2px); inset-inline-start: 8px; width: 240px; max-width: calc(100% - 16px); max-height: 200px; overflow-y: auto; padding: 4px; border-radius: 10px; background: var(--x-overlay); box-shadow: var(--x-pop); animation: ax-in .18s var(--x-ease); }
.ax-collaboration-stream__menu li { display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 8px; border-radius: 6px; cursor: default; font-weight: 500; }
.ax-collaboration-stream__menu li[aria-selected="true"] { background: var(--x-subtle); }
.ax-collaboration-stream__menu li .ax-muted { margin-inline-start: auto; font-size: 12px; font-weight: 400; }
@media (pointer: coarse) { .ax .ax-collaboration-stream__reply { opacity: 1; } .ax-collaboration-stream__tabs button, .ax-collaboration-stream__files > * { height: 34px; } .ax-collaboration-stream__menu li { height: 40px; } .ax-collaboration-stream__composer textarea { font-size: 16px; } }
`;
