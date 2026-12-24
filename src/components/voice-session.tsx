"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgentStyles, PixelMark, Tag, clamp, formatDuration, toneColor, type Tone } from "../lib/agent";
import { AxButton, Icon, Live, Mark, Styles, cx, useLatest, useReducedMotion, useWidth } from "../lib/core";
import { DropdownMenu } from "./dropdown-menu";

/** Where the time went, in ms */
export type VoiceLatency = { stt?: number; llm?: number; tts?: number; network?: number };
export type VoiceTurn = {
  id: string;
  speaker: "person" | "agent";
  text: string;
  /** How much of it is spoken so far, 0 to 1; all of it by default */
  spoken?: number;
  /** The person cut in */
  interrupted?: boolean;
  /** Voice to voice: from the person's last word to the agent's first */
  responseMs?: number;
  latency?: VoiceLatency;
};
export type VoiceSettingsSection = { title?: string; items: { id: string; label: string; icon?: ReactNode; /** Shows a check and keeps the menu open */ checked?: boolean; onSelect?: () => void }[] };
export type VoiceLevels = { person?: number; agent?: number };
export type VoiceSessionProps = {
  agent: { id: string; name: string; color?: string };
  title?: string;
  /** What the call is about */
  subtitle?: string;
  personName?: string;
  /** A photo; their initial without one */
  personAvatar?: string;
  status: "connecting" | "listening" | "thinking" | "speaking" | "ended";
  /** Oldest first; the last exchange is the transcript */
  turns: VoiceTurn[];
  /** How loud each side is right now, 0 to 1; sampled every 90ms */
  levels?: VoiceLevels;
  /** The seconds before the card opened, one entry per 90ms */
  initialLevels?: VoiceLevels[];
  /** Epoch ms when the call started */
  startedAt?: number;
  /** Voice to voice above this is over budget */
  budgetMs?: number;
  paused?: boolean;
  onPauseChange?: (paused: boolean) => void;
  /** Take over from the agent */
  onBargeIn?: () => void;
  settings?: VoiceSettingsSection[];
  showTranscript?: boolean;
  className?: string;
};

const STATUS: Record<VoiceSessionProps["status"], [string, Tone]> = { connecting: ["Connecting", "gray"], listening: ["Listening", "green"], thinking: ["Thinking", "purple"], speaking: ["Speaking", "blue"], ended: ["Ended", "gray"] };
const PARTS = [["stt", "Hearing", "teal"], ["llm", "Thinking", "purple"], ["tts", "Voice", "blue"], ["network", "Network", "amber"]] as const;
const TICK = 90, STEP = 5, BARS = 220, LANE = 34;
const level = (n?: number) => (n !== undefined && Number.isFinite(n) ? clamp(n, 0, 1) : 0);
const known = (n?: number): n is number => n !== undefined && Number.isFinite(n) && n >= 0;
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
type Bar = { n: number; person: number; agent: number };
/** A pause between the voices: from bar to bar, with the turn that ended it */
type Pause = { from: number; to: number; turn: string };

export function VoiceSession({ agent, title, subtitle, personName = "You", personAvatar, status, turns, levels, initialLevels = [], startedAt, budgetMs = 800, paused = false, onPauseChange, onBargeIn, settings, showTranscript = true, className }: VoiceSessionProps) {
  const lanes = useRef<HTMLDivElement>(null);
  const width = useWidth(lanes, 520), reduced = useReducedMotion();
  const running = !paused && status !== "ended" && status !== "connecting";
  const [bars, setBars] = useState<Bar[]>(() => initialLevels.slice(-BARS).map((l, i) => ({ n: i, person: level(l.person), agent: level(l.agent) })));
  const [pauses, setPauses] = useState<Pause[]>([]);
  const [part, setPart] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [time, setTime] = useState<number | null>(null);
  const [waited, setWaited] = useState(0);
  const count = useRef(bars.length), waiting = useRef<number | null>(null);

  const agentTurns = turns.filter((t) => t.speaker === "agent"), last = agentTurns.at(-1);
  const now = useLatest({ levels, status, last });
  // Every 90ms the current levels become a bar; a stretch of thinking becomes a measured pause
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      const { levels: l, status: s, last: turn } = now.current, n = count.current++;
      setBars((old) => [...old.slice(1 - BARS), { n, person: level(l?.person), agent: level(l?.agent) }]);
      if (s === "thinking") waiting.current ??= n;
      else if (waiting.current !== null) {
        const from = waiting.current;
        waiting.current = null;
        if (s === "speaking" && turn) setPauses((p) => [...p.filter((x) => x.to > n - BARS && x.turn !== turn.id), { from, to: n, turn: turn.id }]);
      }
    }, TICK);
    return () => clearInterval(timer);
  }, [running, now]);
  useEffect(() => {
    if (status !== "thinking" || paused) return;
    const began = performance.now();
    setWaited(0);
    const timer = setInterval(() => setWaited(performance.now() - began), 50);
    return () => clearInterval(timer);
  }, [status, paused]);
  useEffect(() => {
    if (startedAt === undefined || status === "ended" || paused) return;
    const tick = () => setTime(Date.now() - startedAt);
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [startedAt, status, paused]);

  const answers = agentTurns.filter((t) => known(t.responseMs));
  const sorted = answers.map((t) => t.responseMs!).sort((a, b) => a - b), p50 = sorted.length ? sorted[Math.ceil(sorted.length / 2) - 1] : null;
  const shown = answers.find((t) => t.id === picked) ?? answers.at(-1);
  const measuring = status === "thinking", big = measuring ? waited : shown?.responseMs, over = big !== undefined && big > budgetMs;
  const parts = !measuring && shown?.latency ? PARTS.map(([id, name, tone]) => ({ id, name, tone, ms: known(shown.latency![id]) ? shown.latency![id]! : 0 })).filter((p) => p.ms > 0) : [];
  const sum = parts.reduce((s, p) => s + p.ms, 0);
  const say = (t: VoiceTurn) => `${agent.name} took ${formatDuration(t.responseMs!)}${t.responseMs! > budgetMs ? ", over budget" : ""}${t.latency ? `: ${PARTS.filter(([id]) => known(t.latency![id])).map(([id, name]) => `${name.toLowerCase()} ${formatDuration(t.latency![id]!)}`).join(", ")}` : ""}`;

  const exchange = (["person", "agent"] as const).map((speaker) => ({ speaker, turn: turns.findLast((t) => t.speaker === speaker) }));
  // An answer from before the person's last words is the previous one
  const stale = turns.length > 0 && turns.at(-1)!.speaker === "person";
  const finished = turns.findLast((t) => (t.spoken ?? 1) >= 1 || t.interrupted);
  const color = toneColor(agent.color ?? "blue"), end = bars.at(-1)?.n ?? 0, visible = bars.slice(-Math.ceil(width / STEP) - 2);
  const x = (n: number) => width - 8 - (end - n) * STEP;
  const marks = pauses.map((p) => ({ ...p, turn: turns.find((t) => t.id === p.turn) })).filter((p) => p.turn && known(p.turn.responseMs) && x(p.to) > 30);

  return (
    <section className={cx("ax ax-card ax-voice-session", className)} aria-label={`Call with ${agent.name}`} data-status={status} data-paused={paused || undefined} style={{ "--agent": color } as CSSProperties}>
      <Styles id="voice-session" css={css} /><AgentStyles />
      <header>
        <PixelMark id={agent.id} color={agent.color ?? "blue"} size={20} active={!paused && (status === "thinking" || status === "speaking")} />
        <b className="ax-cut">{title ?? agent.name}</b>{subtitle && <span className="ax-muted ax-cut ax-voice-session__sub">{subtitle}</span>}
        <span role="status"><Tag tone={paused ? "gray" : STATUS[status][1]}>{paused && status !== "ended" ? "Paused" : STATUS[status][0]}</Tag></span>
        {!!settings?.length && <DropdownMenu title="Call settings" align="end" width={220} trigger={({ triggerProps }) => <AxButton square aria-label="Call settings" {...triggerProps}><Icon name="settings" size={15} /></AxButton>}
          items={settings.flatMap((s, i) => [...(s.title ? [{ label: s.title, disabled: true, divider: i > 0 }] : []), ...s.items.map((item, k) => ({ label: item.label, icon: item.icon, checked: item.checked, type: "checkbox" as const, onSelect: item.onSelect, keepOpen: item.checked !== undefined, divider: i > 0 && !k && !s.title }))])} />}
      </header>
      {showTranscript && <div className="ax-voice-session__words">
        {exchange.map(({ speaker, turn }) => (
          <div key={speaker} data-speaker={speaker} data-stale={(speaker === "agent" && stale) || undefined}><span className="ax-cut">{speaker === "agent" ? agent.name : personName}</span><Words turn={turn} placeholder={speaker === "agent" && measuring ? "…" : ""} /></div>
        ))}
      </div>}
      <div ref={lanes} className="ax-voice-session__lanes">
        {(["person", "agent"] as const).map((side) => (
          <div key={side} className="ax-voice-session__lane" data-side={side} aria-hidden="true">
            <svg width={width} height={LANE}><line x1="0" x2={width} y1={LANE / 2} y2={LANE / 2} />
              {/* Two names for one glide: each new sample restarts it, so the row moves on evenly */}
              <g data-glide={running && !reduced ? (end % 2 ? "a" : "b") : undefined}>{visible.map((b) => { const h = Math.max(2, b[side] * (LANE - 4)); return <rect key={b.n} x={x(b.n)} y={(LANE - h) / 2} width="3" height={h} rx="1.5" data-quiet={b[side] < 0.04 || undefined} style={{ "--in": reduced ? 1 : Math.min(1, (end - b.n + 1) / 3) } as CSSProperties} />; })}</g>
            </svg>
            {side === "agent" && measuring && !paused && <span className="ax-voice-session__glint" />}
            <span className="ax-voice-session__face">{side === "agent" ? <PixelMark id={agent.id} color={agent.color ?? "blue"} size={16} /> : personAvatar ? <img src={personAvatar} alt="" width="18" height="18" /> : <Mark name={personName} size={18} />}</span>
          </div>
        ))}
        {marks.map((p) => { const t = p.turn!, bad = t.responseMs! > budgetMs, a = Math.max(26, x(p.from)); return <button key={t.id} type="button" className="ax-num ax-voice-session__pause" data-bad={bad || undefined} data-on={shown?.id === t.id || undefined} aria-pressed={picked === t.id} aria-label={say(t)} style={{ left: a, width: Math.max(4, x(p.to) - a) }} onClick={() => setPicked(picked === t.id ? null : t.id)}><span>{formatDuration(t.responseMs!)}</span></button>; })}
      </div>
      <div className="ax-voice-session__latency">
        <div><span className="ax-num ax-voice-session__big" data-bad={over || undefined}>{big === undefined ? "–" : big < 1000 ? <>{Math.round(big)}<small>ms</small></> : <>{(big / 1000).toFixed(2)}<small>s</small></>}</span><span className="ax-muted">voice to voice</span>{big !== undefined && <Tag tone={over ? "red" : "green"}>{over ? "Over" : "Within"} {formatDuration(budgetMs)}</Tag>}{p50 !== null && <span className="ax-num ax-muted ax-voice-session__p50">P50 {formatDuration(p50)}</span>}</div>
        <div className="ax-voice-session__bar" role="img" aria-label={parts.length ? parts.map((p) => `${p.name} ${formatDuration(p.ms)}`).join(", ") : "Not measured yet"}>{parts.map((p) => <i key={p.id} data-dim={(part && part !== p.id) || undefined} style={{ flexGrow: p.ms / sum, background: toneColor(p.tone) }} />)}{measuring && <i className="ax-voice-session__counting" style={{ width: `${clamp(waited / budgetMs, 0, 1) * 100}%` }} />}</div>
        <div className="ax-voice-session__legend">{parts.length ? parts.map((p) => <button key={p.id} type="button" className="ax-num" onPointerEnter={() => setPart(p.id)} onPointerLeave={() => setPart(null)} onFocus={() => setPart(p.id)} onBlur={() => setPart(null)}><i style={{ background: toneColor(p.tone) }} />{p.name} <span className="ax-muted">{formatDuration(p.ms)}</span></button>) : <span className="ax-muted">{measuring ? "Measuring" : shown ? "No breakdown for this answer" : "No answer yet"}</span>}</div>
      </div>
      <footer>
        <span className="ax-num ax-muted">{time === null ? "0:00" : clock(time)}</span>
        {onPauseChange && <AxButton aria-pressed={paused} disabled={status === "ended"} onClick={() => onPauseChange(!paused)}><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">{paused ? <path d="M7 4.8v14.4a1 1 0 001.5.85l11.5-7.2a1 1 0 000-1.7L8.5 3.95A1 1 0 007 4.8z" /> : <><rect x="6" y="5" width="4" height="14" rx="1.2" /><rect x="14" y="5" width="4" height="14" rx="1.2" /></>}</svg>{paused ? "Resume" : "Pause"}</AxButton>}
        {onBargeIn && <AxButton tone="secondary" disabled={status !== "speaking" || paused} onClick={onBargeIn}><Icon name="mic" size={14} /> Barge in</AxButton>}
      </footer>
      <Live>{finished ? `${finished.speaker === "agent" ? agent.name : personName}: ${finished.text}${finished.interrupted ? " (interrupted)" : ""}` : ""}</Live>
    </section>
  );
}

/** The words firm up as they are spoken; the newest two rows stay in view */
function Words({ turn, placeholder }: { turn?: VoiceTurn; placeholder: string }) {
  const box = useRef<HTMLParagraphElement>(null);
  const words = useMemo(() => turn?.text.split(/(?<=\s)/) ?? [], [turn?.text]);
  const share = turn?.spoken === undefined || !Number.isFinite(turn.spoken) ? 1 : clamp(turn.spoken, 0, 1), said = Math.round(words.length * share);
  useEffect(() => {
    const el = box.current, word = el?.querySelector<HTMLElement>(`[data-word="${Math.max(0, said - 1)}"]`);
    if (el && word) el.scrollTop = Math.max(0, word.offsetTop - 20);
  }, [said, words]);
  if (!turn) return <p className="ax-muted">{placeholder}</p>;
  return <p ref={box}>{words.map((w, i) => <span key={i} data-word={i} data-said={i < said || undefined}>{w}</span>)}{turn.interrupted && <em>interrupted</em>}</p>;
}

const css = /* css */ `
.ax-voice-session { width: 100%; container-type: inline-size; padding: 10px 16px 12px; --person: var(--x-green); }
.ax-voice-session header { display: flex; align-items: center; gap: 8px; min-height: 32px; } .ax-voice-session header b { font-weight: 600; } .ax-voice-session header [role="status"] { margin-left: auto; }
.ax-voice-session__words { display: grid; gap: 8px; margin: 10px 0 12px; } .ax-voice-session__words > div { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 10px; transition: opacity .25s; } .ax-voice-session__words > div > span { font-size: 12px; line-height: 20px; font-weight: 500; color: color-mix(in srgb, var(--person) 70%, var(--x-ink)); } .ax-voice-session__words > [data-speaker="agent"] > span { color: color-mix(in srgb, var(--agent) 75%, var(--x-ink)); } .ax-voice-session__words > [data-stale] { opacity: .5; }
.ax-voice-session__words p { position: relative; height: 40px; margin: 0; line-height: 20px; overflow: hidden; } .ax-voice-session__words p span { color: var(--x-faint); transition: color .25s; } .ax-voice-session__words p span[data-said] { color: var(--x-ink); } .ax-voice-session__words em { margin-left: 6px; font-size: 12px; font-style: normal; color: var(--x-danger); }
.ax-voice-session__lanes { position: relative; display: grid; gap: 4px; padding: 8px 0; border-block: 1px solid var(--x-border); direction: ltr; } .ax-voice-session__lane { position: relative; height: ${LANE}px; overflow: hidden; --c: var(--person); } .ax-voice-session__lane[data-side="agent"] { --c: var(--agent); }
.ax-voice-session__lane svg:first-child { display: block; } .ax-voice-session__lane line { stroke: var(--x-border); stroke-dasharray: 1 4; } .ax-voice-session__lane g[data-glide="a"] { animation: ax-voice-session-glide-a ${TICK}ms linear; } .ax-voice-session__lane g[data-glide="b"] { animation: ax-voice-session-glide-b ${TICK}ms linear; } .ax-voice-session__lane rect { fill: var(--c); transform: scaleY(var(--in)); transform-box: fill-box; transform-origin: center; transition: transform .25s var(--x-ease); } .ax-voice-session__lane rect[data-quiet] { fill: var(--x-border2); } [data-paused] .ax-voice-session__lane g { opacity: .5; }
.ax-voice-session__face { position: absolute; left: 0; top: 0; bottom: 0; display: grid; place-items: center start; width: 44px; background: linear-gradient(90deg, var(--x-surface) 55%, transparent); } .ax-voice-session__face img { border-radius: 50%; object-fit: cover; }
.ax-voice-session__glint { position: absolute; left: 0; right: 0; top: calc(50% - 1px); height: 2px; background: linear-gradient(90deg, transparent, var(--agent), transparent) 0 / 40% 100% no-repeat; animation: ax-voice-session-glint 1.3s linear infinite; }
.ax-voice-session__pause { position: absolute; top: calc(50% - 9px); height: 18px; border-radius: 4px; background: color-mix(in srgb, var(--x-ink) 7%, transparent); } .ax-voice-session__pause span { position: absolute; left: 50%; top: 0; transform: translateX(-50%); padding: 0 6px; border-radius: 6px; background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border2); font-size: 11px; line-height: 18px; white-space: nowrap; } .ax-voice-session__pause[data-on] span { box-shadow: 0 0 0 1px var(--x-muted); } .ax-voice-session__pause[data-bad] span { color: var(--x-danger); box-shadow: 0 0 0 1px color-mix(in srgb, var(--x-red) 45%, transparent); }
.ax-voice-session__latency { margin: 10px 0; } .ax-voice-session__latency > :first-child { display: flex; align-items: baseline; gap: 8px; font-size: 12px; } .ax-voice-session__latency .ax-tag { align-self: center; } .ax-voice-session__p50 { margin-left: auto; white-space: nowrap; } .ax-voice-session__big { min-width: 72px; font-size: 26px; line-height: 34px; font-weight: 600; letter-spacing: -.02em; } .ax-voice-session__big small { margin-left: 2px; font-size: 13px; font-weight: 500; letter-spacing: 0; color: var(--x-muted); } .ax-voice-session__big[data-bad] { color: var(--x-danger); }
.ax-voice-session__bar { display: flex; gap: 2px; height: 8px; margin: 6px 0 8px; border-radius: 4px; overflow: hidden; background: var(--x-subtle); } .ax-voice-session__bar i { flex: 0 1 0; min-width: 2px; transition: opacity .15s, flex-grow .3s var(--x-ease); } .ax-voice-session__bar i[data-dim] { opacity: .25; } .ax-voice-session__bar .ax-voice-session__counting { flex: none; background: color-mix(in srgb, var(--agent) 50%, transparent); }
.ax-voice-session__legend { display: flex; flex-wrap: wrap; gap: 2px 14px; min-height: 20px; font-size: 12px; line-height: 20px; } .ax-voice-session__legend button { white-space: nowrap; border-radius: 4px; } .ax-voice-session__legend i { display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 2px; }
.ax-voice-session footer { display: flex; align-items: center; gap: 6px; min-height: 30px; font-size: 12px; } .ax-voice-session footer > :first-child { margin-right: auto; }
@keyframes ax-voice-session-glide-a { from { transform: translateX(${STEP}px); } to { transform: none; } }
@keyframes ax-voice-session-glide-b { from { transform: translateX(${STEP}px); } to { transform: none; } }
@keyframes ax-voice-session-glint { from { background-position: -70% 0; } to { background-position: 170% 0; } }
@container (max-width: 380px) { .ax-voice-session__sub { display: none; } .ax-voice-session__words > div { grid-template-columns: minmax(0, 1fr); gap: 0; } .ax-voice-session__legend { min-height: 40px; } .ax-voice-session__latency > :first-child { flex-wrap: wrap; gap: 0 8px; } }
@media (prefers-reduced-motion: reduce) { .ax-voice-session__glint { display: none; } }
`;
