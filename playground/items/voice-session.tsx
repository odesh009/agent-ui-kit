import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { VoiceSession, type VoiceSessionProps, type VoiceTurn } from "../../src/components/voice-session";

const script = [
  { person: "Hi, I was charged twice for my October invoice. Can you check that for me?", agent: "Sure, let me look. I see two charges of 49 dollars on October 3. One of them is a duplicate, so I can refund it right away.", wait: 640, latency: { stt: 120, llm: 310, tts: 130, network: 80 } },
  { person: "Yes please, and send me a receipt.", agent: "Done. The refund takes three to five days, and the receipt is on its way to your inbox.", wait: 1150, latency: { stt: 140, llm: 760, tts: 150, network: 100 } },
];
const voice = (t: number, seed: number) => Math.max(0, 0.45 + 0.35 * Math.sin(t / 90 + seed) + 0.25 * Math.sin(t / 37 + seed * 3)) * (Math.sin(t / 420 + seed) > -0.75 ? 1 : 0.05);
/** Plays the two exchanges in a loop */
function Call(props: VoiceSessionProps) {
  const [t, setT] = useState(1500), [paused, setPaused] = useState(false), [cut, setCut] = useState<number | null>(null), [noise, setNoise] = useState(true);
  useEffect(() => { if (paused) return; const timer = setInterval(() => setT((n) => n + 90), 90); return () => clearInterval(timer); }, [paused]);
  const turns: VoiceTurn[] = [];
  let at = t % 27000, status: VoiceSessionProps["status"] = "listening", levels = { person: 0, agent: 0 };
  for (const [i, s] of script.entries()) {
    const ask = s.person.length * 52, answer = s.agent.length * 58, stopped = cut === i;
    if (at < 0) break;
    turns.push({ id: `p${i}`, speaker: "person", text: s.person, spoken: at / ask });
    if (at < ask) levels = { person: voice(at, 1), agent: 0 };
    else if (at < ask + s.wait) status = "thinking";
    else { turns.push({ id: `a${i}`, speaker: "agent", text: s.agent, spoken: stopped ? 0.4 : (at - ask - s.wait) / answer, interrupted: stopped, responseMs: s.wait, latency: s.latency }); if (at < ask + s.wait + answer && !stopped) { status = "speaking"; levels = { person: 0, agent: voice(at, 4) }; } }
    at -= ask + s.wait + answer + 900;
  }
  return <VoiceSession {...props} turns={turns} status={status} levels={levels} paused={paused} onPauseChange={setPaused} onBargeIn={() => setCut(turns.filter((x) => x.speaker === "agent").length - 1)}
    settings={[{ title: "Audio", items: [{ id: "noise", label: "Reduce noise", checked: noise, onSelect: () => setNoise(!noise) }] }]} />;
}
export default {
  component: VoiceSession,
  props: { agent: { id: "atlas", name: "Atlas" }, subtitle: "Billing support", personName: "Maya", status: "listening", turns: [], startedAt: 0, initialLevels: Array.from({ length: 90 }, (_, i) => ({ person: i < 40 || i > 70 ? 0 : voice(i * 90, 1), agent: i < 36 ? voice(i * 90, 4) : 0 })) },
  render: (p) => <Timed {...p} />,
} satisfies Demo;
function Timed(props: VoiceSessionProps) {
  const [startedAt] = useState(() => Date.now() - 48000);
  return <Call {...props} startedAt={startedAt} />;
}
