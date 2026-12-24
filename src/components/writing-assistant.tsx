"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AxButton, Icon, Live, Styles, cx, prefersReduced } from "../lib/core";

export type WritingAssistantProps = {
  name?: string;
  tagline?: string;
  greeting?: string;
  suggestions?: string[];
  placeholder?: string;
  /** Your answer for a message; a sample writer is used by default */
  respond?: (message: string) => string | Promise<string>;
  /** auto: the browser's speech recognition when available · simulate: a sample take */
  speech?: "auto" | "simulate";
  dictation?: string;
  /** Show the microphone */
  voice?: boolean;
  className?: string;
};

type Message = { id: number; from: "me" | "ai"; text: string; shown?: number; pending?: boolean; failed?: boolean };
type Recognition = { lang: string; interimResults: boolean; onresult: (e: any) => void; onend: () => void; onerror: () => void; start(): void; stop(): void; abort(): void };

const sample = (message: string) => `Here's a tighter take on “${message.slice(0, 60)}”: say the one thing that matters first, back it with a detail people remember, and end on what happens next.`;

export function WritingAssistant({
  name = "Quill", tagline = "Your writing companion.", greeting = "What should we write?", suggestions = ["Rewrite this shorter", "Draft a launch post", "Make it friendlier"],
  placeholder = "Ask anything…", respond = sample, speech = "auto", dictation = "Write a short thank-you note to the design team.", voice = true, className,
}: WritingAssistantProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const nextId = useRef(1);
  const chat = useRef(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const endListening = useRef<((send: boolean) => void) | null>(null);
  const busy = messages.some((m) => m.pending || (m.shown ?? 1e9) < m.text.split(" ").length);

  useLayoutEffect(() => {
    const el = field.current;
    if (el) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 80)}px`; }
  }, [draft]);
  useEffect(() => { scroller.current?.scrollTo?.({ top: scroller.current.scrollHeight }); }, [messages]);
  useEffect(() => () => { chat.current = -1; endListening.current?.(false); }, []);

  // Streams a reply word by word
  const streaming = messages.find((m) => m.shown !== undefined && m.shown < m.text.split(" ").length);
  useEffect(() => {
    if (!streaming) return;
    const timer = setTimeout(() => setMessages((all) => all.map((m) => (m.id === streaming.id ? { ...m, shown: m.shown! + 1 } : m))), 35);
    return () => clearTimeout(timer);
  }, [streaming]);

  const send = async (value: string) => {
    const text = value.trim();
    if (!text || busy) return;
    const reply = nextId.current + 1;
    setMessages((all) => [...all, { id: nextId.current++, from: "me", text }, { id: nextId.current++, from: "ai", text: "", pending: true }]);
    nextId.current = reply + 1;
    setDraft("");
    const current = chat.current;
    let answer: Partial<Message>;
    try {
      const result = await respond(text);
      answer = { text: result, shown: prefersReduced() ? undefined : 0 };
    } catch {
      answer = { text: "Something went wrong. Please try again.", failed: true };
    }
    if (chat.current === current) setMessages((all) => all.map((m) => (m.id === reply ? { ...m, ...answer, pending: false } : m)));
  };
  const latestSend = useRef(send);
  latestSend.current = send;

  const listen = () => {
    if (listening) return endListening.current?.(true);
    setListening(true);
    let heard = "";
    let finished = false;
    let cancel = () => {};
    const finish = (submit: boolean) => {
      if (finished) return;
      finished = true;
      endListening.current = null;
      cancel();
      setListening(false);
      if (submit && heard.trim()) latestSend.current(heard);
    };
    endListening.current = finish;
    const Speech = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (speech === "auto" && Speech) {
      const recognition: Recognition = new Speech();
      recognition.lang = document.documentElement.lang || navigator.language;
      recognition.interimResults = true;
      recognition.onresult = (e) => { heard = Array.from(e.results as ArrayLike<any>).map((r) => r[0].transcript).join(""); setDraft(heard); };
      recognition.onend = () => finish(true);
      recognition.onerror = () => finish(false);
      cancel = () => recognition.abort();
      recognition.start();
      return;
    }
    const words = dictation.split(" ");
    const timer = setInterval(() => {
      const n = heard ? heard.split(" ").length : 0;
      if (n >= words.length) return finish(true);
      heard = words.slice(0, n + 1).join(" ");
      setDraft(heard);
    }, 260);
    cancel = () => clearInterval(timer);
  };

  const last = messages[messages.length - 1];
  return (
    <section className={cx("ax ax-card ax-wa", className)} aria-label={name} data-chat={messages.length > 0 || undefined}>
      <Styles id="wa" css={css} />
      <div className="ax-wa__glow" aria-hidden="true" />
      <header>
        <div><b>{name}</b><span className="ax-muted">{tagline}</span></div>
        {messages.length > 0 && <AxButton className="ax-in" onClick={() => { chat.current++; endListening.current?.(false); setMessages([]); setDraft(""); field.current?.focus(); }}>New chat</AxButton>}
      </header>
      {messages.length === 0 ? (
        <div className="ax-wa__welcome ax-in"><h3>{greeting}</h3><div>{suggestions.map((s) => <button type="button" key={s} onClick={() => send(s)}>{s}</button>)}</div></div>
      ) : (
        <div className="ax-wa__chat" ref={scroller} tabIndex={0} aria-label="Conversation">
          {messages.map((m) => (
            <div key={m.id} className="ax-in" data-from={m.from} data-failed={m.failed || undefined}>
              {m.pending ? <span className="ax-shimmer" aria-label={`${name} is writing`}>Writing…</span> : m.shown === undefined ? m.text : m.text.split(" ").slice(0, m.shown).join(" ")}
            </div>
          ))}
        </div>
      )}
      <form data-listening={listening || undefined} onSubmit={(e) => { e.preventDefault(); send(draft); }}>
        <textarea ref={field} rows={1} value={draft} placeholder={listening ? "Listening…" : placeholder} aria-label="Message" onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(draft); } }} />
        {voice && <button type="button" className="ax-wa__mic ax-btn" data-square aria-pressed={listening} aria-label={listening ? "Stop and send" : "Dictate a message"} onClick={listen}>{listening ? <span className="ax-wa__bars"><i /><i /><i /></span> : <Icon name="mic" />}</button>}
        <AxButton type="submit" square tone="primary" aria-label="Send" disabled={!draft.trim() || busy}><Icon name="up" /></AxButton>
      </form>
      <Live>{last?.from === "ai" && !busy ? last.text : ""}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-wa { position: relative; isolation: isolate; overflow: hidden; display: flex; flex-direction: column; width: 100%; max-width: 380px; height: 420px; }
.ax-wa__glow { position: absolute; z-index: -1; inset: 10% -20% 20%; opacity: .3; filter: blur(48px); background: radial-gradient(circle at 30% 50%, #ff7ac6, transparent 45%), radial-gradient(circle at 55% 35%, #a27bff, transparent 45%), radial-gradient(circle at 75% 60%, #5aa9ff, transparent 45%); transition: opacity .8s; animation: ax-drift 9s ease-in-out infinite alternate; }
.ax-wa[data-chat] .ax-wa__glow { opacity: .08; }
@keyframes ax-drift { to { transform: translate(6%, -5%) rotate(8deg); } }
.ax-wa header { display: flex; justify-content: space-between; align-items: center; padding: 14px 12px 8px 16px; }
.ax-wa header > div { display: grid; line-height: 18px; } .ax-wa header b { font-weight: 600; } .ax-wa header span { font-size: 12px; }
.ax-wa__welcome { flex: 1; display: grid; place-content: center; gap: 16px; padding: 16px; text-align: center; }
.ax-wa__welcome h3 { font-size: 20px; line-height: 26px; font-weight: 600; letter-spacing: -.01em; }
.ax-wa__welcome > div { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.ax-wa__welcome button { height: 28px; padding: 0 11px; border-radius: 99px; background: var(--x-surface); box-shadow: var(--x-shadow); font-size: 12px; font-weight: 500; }
.ax-wa__welcome button:hover { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-wa__chat { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 8px 16px; }
.ax-wa__chat [data-from] { max-width: 88%; white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-wa__chat [data-from="me"] { align-self: flex-end; padding: 7px 12px; border-radius: 14px 14px 4px 14px; background: var(--x-subtle); }
.ax-wa__chat [data-failed] { color: var(--x-danger); }
.ax-wa form { display: flex; align-items: flex-end; gap: 4px; margin: 8px 10px 10px; padding: 5px 5px 5px 12px; border-radius: var(--x-rl); background: var(--x-surface); box-shadow: var(--x-shadow); }
.ax-wa form:focus-within { box-shadow: 0 0 0 1px var(--x-border2); }
.ax-wa textarea { flex: 1; resize: none; padding: 4px 0; max-height: 80px; }
.ax-wa__mic { position: relative; }
.ax .ax-wa__mic[aria-pressed="true"] { background: color-mix(in srgb, var(--x-blue) 14%, transparent); color: var(--x-blue); }
.ax-wa__mic[aria-pressed="true"]::after { content: ""; position: absolute; inset: 0; border-radius: inherit; border: 1.5px solid var(--x-blue); animation: ax-breathe 1.5s ease-out infinite; }
@keyframes ax-breathe { from { opacity: .6; } to { opacity: 0; transform: scale(1.45); } }
.ax-wa__bars { display: flex; gap: 2px; } .ax-wa__bars i { width: 2.5px; height: 12px; border-radius: 2px; background: currentColor; animation: ax-wave .7s ease-in-out infinite alternate; }
.ax-wa__bars i:nth-child(2) { animation-delay: -.3s; } .ax-wa__bars i:nth-child(3) { animation-delay: -.5s; }
@keyframes ax-wave { from { transform: scaleY(.15); opacity: .4; } }
`;
