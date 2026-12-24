"use client";
import { memo, useEffect, useId, useMemo, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { AxButton, Icon, Live, Mark, Styles, cx, moveIndex, useLatest, useReducedMotion, useWidth } from "../lib/core";
import { AgentStyles, PixelMark, toneColor } from "../lib/agent";
import { DropdownMenu } from "./dropdown-menu";
import { Popover } from "./popover";

export type MailSegment =
  | string
  /** A placeholder to fill per person, as a tinted pill */
  | { variable: string; tone?: string }
  /** A link with its logo */
  | { chip: string; icon?: ReactNode; href?: string };
export type MailPerson = { id: string; name: string; avatar?: string; email?: string };
export type MailModel = { name: string; logo?: ReactNode };
export type Mail = { subject: string; text: string; to: MailPerson[]; model?: MailModel; files: File[] };
export type MailComposeProps = {
  /** The message, one array per line; [] is an empty line */
  lines: MailSegment[][];
  subject?: string;
  from?: MailPerson;
  /** Who it goes to at first */
  to?: MailPerson[];
  /** People to pick from under Add */
  contacts?: MailPerson[];
  /** The agent writes the subject and the lines in; turning it on again starts over */
  writing?: boolean;
  /** Milliseconds per letter */
  speed?: number;
  /** Every line is written */
  onWritten?: () => void;
  /** The agent that writes – its pixel mark comes from the id */
  agent?: { id: string; name: string; color?: string };
  /** What the agent does while it writes */
  activity?: string;
  /** The model it writes with */
  model?: MailModel;
  /** The models to pick from */
  models?: MailModel[];
  onModelChange?: (model: MailModel) => void;
  /** Draft with AI was clicked – usually sets writing again */
  onDraft?: () => void;
  /** Draft with AI asks first: Enter hands over what was typed. Takes the place of onDraft */
  onPrompt?: (prompt: string) => void;
  promptPlaceholder?: string;
  /** Every edit of the subject or the text; pills come back as {name} */
  onChange?: (mail: { subject: string; text: string }) => void;
  /** Someone was added or removed */
  onRecipientsChange?: (to: MailPerson[]) => void;
  /** Files picked with the paperclip */
  onAttach?: (files: File[]) => void;
  onSend?: (mail: Mail) => void;
  /** The subject, the text and the files are emptied */
  onDiscard?: () => void;
  className?: string;
};

const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;
const sizeOf = (s: MailSegment) => (typeof s === "string" ? s.length : 1);
const plain = (s: MailSegment) => (typeof s === "string" ? s : "variable" in s ? `{${s.variable}}` : s.chip);
const linesText = (lines: MailSegment[][]) => lines.map((l) => l.map(plain).join("")).join("\n");

function Piece({ segment, editable }: { segment: Exclude<MailSegment, string>; editable?: boolean }) {
  const lock = editable ? { contentEditable: false, suppressContentEditableWarning: true } : {};
  if ("variable" in segment) return <span className="ax-mail-compose__pill" data-text={plain(segment)} style={{ "--c": toneColor(segment.tone, segment.variable) } as CSSProperties} {...lock}>{segment.variable}</span>;
  const inside = <>{segment.icon ? <span className="ax-mail-compose__logo">{segment.icon}</span> : <Icon name="link" size={12} />}{segment.chip}</>;
  return segment.href ? <a className="ax-mail-compose__chip" data-text={segment.chip} href={segment.href} target="_blank" rel="noreferrer" {...lock}>{inside}</a> : <span className="ax-mail-compose__chip" data-text={segment.chip} {...lock}>{inside}</span>;
}

/** What is in the editor as text: one line per block, pills by their name */
function readText(root: HTMLElement) {
  let out = "";
  const walk = (node: Node) => {
    if (node.nodeType === 3) { out += node.textContent ?? ""; return; }
    if (!(node instanceof HTMLElement)) return;
    if (node.dataset.text !== undefined) { out += node.dataset.text; return; }
    if (node.tagName === "BR") { if (node.nextSibling) out += "\n"; return; }
    if (node.tagName === "DIV" && node.previousSibling) out += "\n";
    node.childNodes.forEach(walk);
  };
  root.childNodes.forEach(walk);
  return out.replace(/\u200b/g, "");
}

/** Yours to edit once the agent is done: React draws it once and leaves it to the browser after that */
const Editor = memo(function Editor({ lines, field, onEdit }: { lines: MailSegment[][]; field: RefObject<HTMLDivElement | null>; onEdit: () => void }) {
  const paste = (event: ClipboardEvent) => { event.preventDefault(); document.execCommand?.("insertText", false, event.clipboardData.getData("text/plain")); };
  return (
    <div ref={field} className="ax-mail-compose__text" role="textbox" aria-multiline="true" aria-label="Message" tabIndex={0} contentEditable suppressContentEditableWarning onInput={onEdit} onPaste={paste} data-placeholder="Write your message">
      {lines.map((line, i) => <div key={i}>{line.length ? line.map((s, k) => (typeof s === "string" ? <span key={k}>{s}</span> : <Piece key={k} segment={s} editable />)) : <br />}</div>)}
    </div>
  );
}, (a, b) => a.lines === b.lines);

export function MailCompose({ lines, subject = "", from, to = [], contacts = [], writing = false, speed = 26, onWritten, agent = { id: "writer", name: "Assistant" }, activity = "Writing…", model, models, onModelChange, onDraft, onPrompt, promptPlaceholder = "What should it say?", onChange, onRecipientsChange, onAttach, onSend, onDiscard, className }: MailComposeProps) {
  const uid = useId();
  const reduced = useReducedMotion();
  const field = useRef<HTMLDivElement>(null);
  const files$ = useRef<HTMLInputElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const width = useWidth(row, 520);
  const [people, setPeople] = useState(to);
  const [files, setFiles] = useState<File[]>([]);
  const [run, setRun] = useState({ on: writing, n: 0 });
  const [at, setAt] = useState(writing ? 0 : Infinity);
  const [edit, setEdit] = useState<{ key: string; subject: string } | null>(null);
  const [dropped, setDropped] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [asking, setAsking] = useState(false);
  const [picked, setPicked] = useState(model);
  const [seenModel, setSeenModel] = useState(model?.name);
  const latest = useLatest({ onWritten });
  if (model?.name !== seenModel) { setSeenModel(model?.name); setPicked(model); }

  // Turned on: from the top, after the old text faded
  if (writing !== run.on) { setRun({ on: writing, n: run.n + (writing ? 1 : 0) }); setAt(writing ? (run.n || at === Infinity ? -1 : 0) : Infinity); }
  const signature = JSON.stringify([subject, lines.map((l) => l.map((s) => (typeof s === "string" ? s : [plain(s), "chip" in s && s.href])))]);
  const version = `${run.n}|${signature}`, empty = dropped === version;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const body = useMemo(() => (empty ? [] : lines), [version, empty]);
  const total = subject.length + body.reduce((n, l) => n + l.reduce((m, s) => m + sizeOf(s), 1), 0);
  const busy = writing && !reduced && !empty && at < total;
  const own = edit?.key === version ? edit.subject : empty ? "" : subject;

  useEffect(() => {
    if (!busy) return;
    let pause = speed;
    if (at < 0) pause = 260;
    else {
      let n = subject.length;
      if (at === n) pause = speed * 9;
      for (const line of body) { for (const s of line) { n += sizeOf(s); if (typeof s !== "string" && n === at) pause = speed * 8; } n += 1; if (n === at) pause = speed * 7; }
    }
    const timer = setTimeout(() => setAt((v) => v + 1), Math.max(1, pause));
    return () => clearTimeout(timer);
  }, [busy, at, speed, subject.length, body]);
  const finished = writing && !busy && !empty;
  useEffect(() => { if (finished) latest.current.onWritten?.(); }, [finished, version, latest]);

  const text = () => (field.current ? readText(field.current) : linesText(body));
  const changed = (next = own) => onChange?.({ subject: next, text: text() });
  const recipients = (next: MailPerson[]) => { setPeople(next); onRecipientsChange?.(next); };
  const canSend = !busy && people.length > 0;
  const send = () => canSend && onSend?.({ subject: own, text: text(), to: people, model: picked, files });
  const discard = () => { setDropped(version); setEdit(null); setFiles([]); onDiscard?.(); };
  const draft = () => (onPrompt ? setAsking(!asking) : onDraft?.());

  const found = contacts.filter((c) => !people.some((p) => p.id === c.id) && `${c.name} ${c.email ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6);
  const typed = query.split(/[,;\s]+/).filter((t) => EMAIL.test(t));
  const addPeople = (list: MailPerson[]) => { recipients([...people, ...list.filter((p, i) => !people.some((o) => o.id === p.id || (o.email && o.email === p.email)) && list.findIndex((o) => o.id === p.id) === i)]); closeAdd(); };
  const closeAdd = () => { setOpen(null); setQuery(""); setActive(0); };
  const addKeys = (event: KeyboardEvent) => {
    const next = /^Arrow(Up|Down)$/.test(event.key) ? moveIndex(event.key, active, found.length, true) : null;
    if (next !== null) { event.preventDefault(); setActive(next); }
    if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); if (typed.length) addPeople(typed.map((email) => contacts.find((c) => c.email === email) ?? { id: email, name: email, email })); else if (found[active]) addPeople([found[active]]); }
  };

  // One line of people: who doesn't fit goes into the +N chip
  const wide = (p: MailPerson) => Math.min(170, p.name.length * 6.8 + 38);
  let room = width - 118, fit = 0;
  while (fit < people.length && room - wide(people[fit]) - (fit < people.length - 1 ? 54 : 0) >= 0) room -= wide(people[fit++]) + 4;
  fit = Math.max(people.length ? 1 : 0, fit);
  const rest = people.slice(fit);
  const face = (p: MailPerson, size = 18) => (p.avatar ? <img src={p.avatar} alt="" width={size} height={size} className="ax-mail-compose__face" /> : <span className="ax-mail-compose__face"><Mark name={p.name} size={size} /></span>);
  const card = (p: MailPerson) => <Popover open={open === p.id} onClose={() => setOpen(null)} aria-label={p.name}><div className="ax-mail-compose__person">{face(p, 32)}<div><b>{p.name}</b><span>{p.email ?? "No email known"}</span></div></div></Popover>;
  const chip = (p: MailPerson, removable = true) => (
    <span key={p.id} className="ax-mail-compose__who">
      <button type="button" aria-haspopup="dialog" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>{face(p)}<span className="ax-cut" dir="auto">{p.name}</span></button>
      {removable && <button type="button" className="ax-mail-compose__x" aria-label={`Remove ${p.name}`} onClick={() => { recipients(people.filter((o) => o.id !== p.id)); add.current?.focus(); }}><Icon name="close" size={11} strokeWidth={2.2} /></button>}
      {card(p)}
    </span>
  );

  // While it writes the rest is already there, unseen, so no line ever moves
  const drawn = () => {
    let n = Math.max(0, at) - subject.length, caret = at >= subject.length;
    return body.map((line, i) => {
      const parts = line.map((s, k) => {
        const size = sizeOf(s), seen = Math.max(0, Math.min(size, n)), here = caret && n >= 0 && n < size;
        n -= size; if (here) caret = false;
        if (typeof s !== "string") return <span key={k}>{here && <i className="ax-mail-compose__caret" />}<span className={seen ? "ax-mail-compose__fade" : "ax-mail-compose__later"}><Piece segment={s} /></span></span>;
        return <span key={k}>{s.slice(0, seen)}{here && <i className="ax-mail-compose__caret" />}<span className="ax-mail-compose__later">{s.slice(seen)}</span></span>;
      });
      const end = caret && n >= 0 && n < 1; n -= 1; if (end) caret = false;
      return <div key={i}>{parts}{end && <i className="ax-mail-compose__caret" />}{!line.length && <br />}</div>;
    });
  };

  return (
    <section className={cx("ax ax-card ax-mail-compose", className)} aria-label="Compose email" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}>
      <Styles id="mail-compose" css={css} /><AgentStyles />
      {from && <div className="ax-mail-compose__row"><span className="ax-mail-compose__label">From</span>{chip(from, false)}</div>}
      <div className="ax-mail-compose__row" ref={row}>
        <span className="ax-mail-compose__label">To</span>
        <div className="ax-mail-compose__people" role="group" aria-label="Recipients">
          {people.slice(0, fit).map((p) => chip(p))}
          {rest.length > 0 && <span className="ax-mail-compose__who"><button type="button" aria-haspopup="dialog" aria-expanded={open === "+"} aria-label={`${rest.length} more recipients`} onClick={() => setOpen(open === "+" ? null : "+")}><span className="ax-mail-compose__faces">{rest.slice(0, 2).map((p) => <span key={p.id}>{face(p, 16)}</span>)}</span>+{rest.length}</button>
            <Popover open={open === "+"} onClose={() => setOpen(null)} title="Also to" width={240}><ul className="ax-mail-compose__rest">{rest.map((p) => <li key={p.id}>{face(p)}<span className="ax-cut" title={p.email}>{p.name}</span><button type="button" aria-label={`Remove ${p.name}`} onClick={() => recipients(people.filter((o) => o.id !== p.id))}><Icon name="close" size={12} /></button></li>)}</ul></Popover></span>}
          <span className="ax-mail-compose__who ax-mail-compose__add"><button ref={add} type="button" aria-haspopup="dialog" aria-expanded={open === "add"} onClick={() => (open === "add" ? closeAdd() : setOpen("add"))}><Icon name="plus" size={13} />Add</button>
            <Popover open={open === "add"} onClose={closeAdd} aria-label="Add recipients" width={248}>
              <input className="ax-mail-compose__find" role="combobox" aria-expanded={found.length > 0} aria-controls={`${uid}l`} aria-activedescendant={found[active] ? `${uid}o${active}` : undefined} aria-autocomplete="list" aria-label="Name or email" placeholder="Name or email" value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={addKeys} />
              <ul id={`${uid}l`} role="listbox" aria-label="Contacts" className="ax-mail-compose__found">{found.map((p, i) => <li key={p.id} id={`${uid}o${i}`} role="option" aria-selected={i === active} onPointerMove={() => setActive(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => addPeople([p])}>{face(p)}<span><span className="ax-cut">{p.name}</span>{p.email && <small className="ax-cut">{p.email}</small>}</span></li>)}</ul>
              {!found.length && <p className="ax-mail-compose__hint">{typed.length ? `Enter adds ${typed.join(", ")}` : query ? "Type a full email to add it" : "Everyone is on it already"}</p>}
            </Popover></span>
        </div>
      </div>
      <div className="ax-mail-compose__row"><label className="ax-mail-compose__label" htmlFor={`${uid}s`}>Subject</label>
        {busy ? <span className="ax-mail-compose__subject ax-cut" data-out={at < 0 || undefined}>{subject.slice(0, Math.max(0, at))}{at >= 0 && at < subject.length && <i className="ax-mail-compose__caret" />}</span> : <input id={`${uid}s`} className="ax-mail-compose__subject" value={own} placeholder="What is it about?" onChange={(e) => { setEdit({ key: version, subject: e.target.value }); changed(e.target.value); }} />}</div>
      <div className="ax-mail-compose__body">{busy ? <div className="ax-mail-compose__text" role="textbox" aria-multiline="true" aria-readonly="true" aria-label="Message" aria-busy="true" tabIndex={0}>{drawn()}</div> : <Editor key={`${version}${empty}`} lines={body} field={field} onEdit={() => changed()} />}</div>
      {files.length > 0 && <ul className="ax-mail-compose__files" aria-label="Attachments">{files.map((f, i) => <li key={`${f.name}${i}`}><Icon name="file" size={13} /><span className="ax-cut" title={f.name}>{f.name}</span><button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, k) => k !== i))}><Icon name="close" size={11} /></button></li>)}</ul>}
      {asking && onPrompt && <div className="ax-mail-compose__ask"><Icon name="spark" size={14} /><input autoFocus aria-label="Prompt" placeholder={promptPlaceholder} onKeyDown={(e) => { const value = e.currentTarget.value.trim(); if (e.key === "Escape") { e.stopPropagation(); setAsking(false); } else if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && value && !e.nativeEvent.isComposing) { e.preventDefault(); setAsking(false); onPrompt(value); } }} /></div>}
      <footer className="ax-mail-compose__foot">
        <span className="ax-mail-compose__agent"><PixelMark id={agent.id} color={toneColor(agent.color ?? "blue")} size={18} active={busy} /><span className={cx("ax-cut", busy && "ax-shimmer")} title={agent.name}>{busy ? activity : agent.name}</span></span>
        {picked && (models && models.length > 1 ? <DropdownMenu title="Model" side="top" items={models.map((m) => ({ label: m.name, logo: m.logo, checked: m.name === picked.name, onSelect: () => { setPicked(m); onModelChange?.(m); } }))} trigger={({ triggerProps }) => <button type="button" className="ax-mail-compose__model" {...triggerProps}>{picked.logo && <span className="ax-mail-compose__logo">{picked.logo}</span>}<span className="ax-cut">{picked.name}</span><Icon name="chevron" size={12} /></button>} /> : <span className="ax-mail-compose__model">{picked.logo && <span className="ax-mail-compose__logo">{picked.logo}</span>}<span className="ax-cut">{picked.name}</span></span>)}
        <span className="ax-mail-compose__gap" />
        {onDiscard && <AxButton className="ax-mail-compose__discard" onClick={discard}>Discard</AxButton>}
        <AxButton square aria-label="Attach files" title="Attach files" onClick={() => files$.current?.click()}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11.5l-8.2 8.2a5 5 0 01-7-7L13 4.5a3.4 3.4 0 014.8 4.8l-8.2 8.2a1.7 1.7 0 01-2.4-2.4l7.5-7.5" /></svg></AxButton>
        <input ref={files$} type="file" multiple hidden onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ""; if (list.length) { setFiles((old) => [...old, ...list]); onAttach?.(list); } }} />
        {(onDraft || onPrompt) && <AxButton square disabled={busy} aria-label="Draft with AI" title="Draft with AI" aria-expanded={onPrompt ? asking : undefined} onClick={draft}><Icon name="spark" size={15} /></AxButton>}
        <AxButton tone="primary" className="ax-mail-compose__send" disabled={!canSend} aria-label="Send" title="Send (⌘ Enter)" onClick={send}><span>Send</span><Icon name="up" size={14} /></AxButton>
      </footer>
      <Live>{busy ? activity : finished ? "The draft is written" : ""}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-mail-compose { width: 100%; container-type: inline-size; }
.ax-mail-compose__row { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border-bottom: 1px solid var(--x-border); } .ax-mail-compose__label { flex: none; width: 48px; font-size: 12px; color: var(--x-muted); }
.ax-mail-compose__people { display: flex; align-items: center; gap: 4px; flex: 1; min-width: 0; }
.ax-mail-compose__who { position: relative; display: inline-flex; min-width: 0; max-width: 170px; } .ax-mail-compose__who > button:first-child { display: flex; align-items: center; gap: 6px; min-width: 0; height: 26px; padding: 0 9px 0 4px; border-radius: 13px; font-size: 12px; background: var(--x-subtle); } .ax-mail-compose__who > button:first-child:hover { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-mail-compose__face { display: grid; flex: none; border-radius: 50%; object-fit: cover; overflow: hidden; } .ax-mail-compose__faces { display: flex; } .ax-mail-compose__faces > * { display: grid; border-radius: 50%; box-shadow: 0 0 0 1.5px var(--x-surface); } .ax-mail-compose__faces > * + * { margin-left: -5px; }
.ax-mail-compose__x { position: absolute; right: 3px; top: 3px; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--x-surface); color: var(--x-muted); opacity: 0; transition: opacity .15s; } .ax-mail-compose__who:hover > .ax-mail-compose__x, .ax-mail-compose__x:focus-visible { opacity: 1; } .ax-mail-compose__x:hover { color: var(--x-ink); } @media (hover: none) { .ax-mail-compose__x { opacity: 1; } .ax-mail-compose__who:has(> .ax-mail-compose__x) > button:first-child { padding-right: 26px; } }
.ax-mail-compose__add { flex: none; } .ax-mail-compose__add > button:first-child { padding: 0 9px 0 7px; gap: 3px; background: none; color: var(--x-muted); }
.ax-mail-compose__person { display: flex; align-items: center; gap: 10px; font-size: 13px; line-height: 18px; } .ax-mail-compose__person div { display: grid; } .ax-mail-compose__person b { font-weight: 500; } .ax-mail-compose__person div span { font-size: 12px; opacity: .7; user-select: all; }
.ax-mail-compose__rest, .ax-mail-compose__found { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; margin: 0; padding: 0; list-style: none; font-size: 13px; } .ax-mail-compose__rest li, .ax-mail-compose__found li { display: flex; align-items: center; gap: 8px; min-height: 30px; } .ax-mail-compose__rest li > .ax-cut { flex: 1; } .ax-mail-compose__rest button { display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; background: none; color: inherit; opacity: .6; cursor: pointer; }
.ax-mail-compose__find { width: 100%; height: 32px; padding: 0 10px; border: 0; border-radius: 7px; outline: none; font: inherit; font-size: 13px; color: inherit; background: color-mix(in srgb, currentColor 7%, transparent); } .ax-mail-compose__found { margin-top: 6px; } .ax-mail-compose__found:empty { display: none; } .ax-mail-compose__found li { padding: 4px 8px; border-radius: 7px; cursor: pointer; } .ax-mail-compose__found li[aria-selected="true"] { background: color-mix(in srgb, currentColor 7%, transparent); } .ax-mail-compose__found li > span:last-child { display: grid; min-width: 0; line-height: 17px; } .ax-mail-compose__found small { font-size: 12px; opacity: .65; } .ax-mail-compose__hint { margin: 8px 8px 2px; font-size: 12px; opacity: .7; overflow-wrap: anywhere; }
.ax-mail-compose__subject { flex: 1; min-width: 0; height: 22px; line-height: 22px; padding: 0; font-weight: 500; background: none; border: 0; outline: none; color: var(--x-ink); font-size: 13px; } .ax-mail-compose__subject::placeholder { color: var(--x-faint); font-weight: 400; }
.ax-mail-compose__body { padding: 14px; } .ax-mail-compose__text { min-height: 176px; outline: none; font-size: 13px; line-height: 24px; overflow-wrap: anywhere; white-space: pre-wrap; } .ax-mail-compose__text > div { min-height: 24px; }
.ax-mail-compose__text[contenteditable]:not(:has(*))::before, .ax-mail-compose__text[contenteditable]:empty::before { content: attr(data-placeholder); color: var(--x-faint); pointer-events: none; }
.ax-mail-compose__pill, .ax-mail-compose__chip { display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 7px; border-radius: 6px; vertical-align: middle; font-size: 12px; line-height: 20px; white-space: nowrap; max-width: 100%; } .ax-mail-compose__pill { color: color-mix(in srgb, var(--c) 82%, var(--x-ink)); background: color-mix(in srgb, var(--c) 13%, transparent); } .ax-mail-compose__chip { color: var(--x-ink); text-decoration: none; box-shadow: inset 0 0 0 1px var(--x-border); background: var(--x-subtle); } a.ax-mail-compose__chip:hover { box-shadow: inset 0 0 0 1px var(--x-border2); } .ax-mail-compose__logo { display: grid; width: 14px; height: 14px; flex: none; } .ax-mail-compose__logo > * { width: 100%; height: 100%; }
.ax-mail-compose__later { visibility: hidden; } .ax-mail-compose__fade { animation: ax-mail-compose-in .35s ease; } @keyframes ax-mail-compose-in { from { opacity: 0; } } .ax-mail-compose__caret { display: inline-block; width: 1.5px; height: 15px; margin-right: -1.5px; vertical-align: -3px; background: var(--x-blue); }
.ax-mail-compose__files { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 12px; list-style: none; } .ax-mail-compose__files li { display: flex; align-items: center; gap: 6px; max-width: 100%; height: 26px; padding: 0 4px 0 8px; border-radius: 7px; background: var(--x-subtle); font-size: 12px; } .ax-mail-compose__files svg { flex: none; } .ax-mail-compose__files button { display: grid; place-items: center; width: 20px; height: 20px; color: var(--x-muted); }
.ax-mail-compose__ask { display: flex; align-items: center; gap: 8px; margin: 0 10px 10px; height: 36px; padding: 0 12px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--x-border2); color: var(--x-muted); animation: ax-in .25s var(--x-ease); } .ax-mail-compose__ask input { flex: 1; min-width: 0; border: 0; outline: none; background: none; color: var(--x-ink); font-size: 13px; }
.ax-mail-compose__foot { display: flex; align-items: center; gap: 4px; min-height: 48px; padding: 8px 10px 8px 14px; border-top: 1px solid var(--x-border); } .ax-mail-compose__agent { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 12px; color: var(--x-muted); } .ax-mail-compose__model { display: flex; align-items: center; gap: 5px; min-width: 0; height: 28px; padding: 0 8px; margin-left: 4px; border-radius: 7px; font-size: 12px; color: var(--x-muted); white-space: nowrap; } button.ax-mail-compose__model:hover { background: var(--x-subtle); color: var(--x-ink); } .ax-mail-compose__gap { flex: 1; } .ax-mail-compose__foot .ax-btn { flex: none; }
@container (max-width: 419.9px) { .ax-mail-compose__foot .ax-mail-compose__discard { display: none; } .ax-mail-compose__foot { padding-left: 10px; } } @container (max-width: 339.9px) { .ax-mail-compose__send > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .ax-mail-compose__model > .ax-cut { max-width: 56px; } }
`;
