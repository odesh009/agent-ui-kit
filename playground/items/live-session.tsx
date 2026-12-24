import { useState } from "react";
import { LiveSession, type LiveSessionProps, type SessionStep } from "../../src/blocks/live-session";
import type { StreamMessage } from "../../src/components/collaboration-stream";
import type { Demo } from "../demos";

const start = Date.now();
const steps: SessionStep[] = [
  { id: "prices", title: "Compare per-seat prices", agent: "research", status: "done", duration: 84_000 },
  { id: "plans", title: "Settle on three plans", agent: "orch", status: "done", duration: 41_000 },
  { id: "copy", title: "Draft the copy for the three plans", agent: "writer", status: "active", startedAt: start - 60_000 },
  { id: "price", title: "Pick the Team price", agent: "you" },
  { id: "check", title: "Check the claims against the sources", agent: "research" },
];
const messages: StreamMessage[] = [
  { id: "m1", from: "you", to: "orch", kind: "ask", text: "Launch the new pricing page by Friday.", at: "14:02" },
  { id: "m2", from: "orch", to: "research", kind: "spawn", text: "Find out what the others charge per seat." },
  { id: "m3", from: "research", to: "orch", kind: "share", text: "Linear $10, Notion $12, Figma $15 per seat.", at: "14:04", details: { facts: [{ label: "Sources", value: "3 pages" }, { label: "Took", value: "1m 24s" }] } },
  { id: "m4", from: "orch", to: "writer", kind: "handoff", text: "@Writer take it from here: three plans, one line each.", at: "14:05" },
  { id: "m5", from: "writer", to: "you", kind: "question", text: "Should the Team plan be $19 or $24 per seat?", at: "14:07" },
  { id: "m6", from: "writer", to: "orch", kind: "reply", text: "", typing: true },
];
function Session(props: LiveSessionProps) {
  const [sent, setSent] = useState<StreamMessage[]>([]), [paused, setPaused] = useState(false);
  return <LiveSession {...props} messages={[...props.messages, ...sent]} status={paused ? "paused" : props.status} onPause={() => { setPaused(true); props.onPause?.(); }} onResume={() => { setPaused(false); props.onResume?.(); }}
    onSend={(m) => { props.onSend?.(m); setSent((l) => [...l, ...m.to.map((to, i) => ({ id: `s${l.length}-${i}`, from: "you", to, kind: "reply" as const, text: m.text, at: "now", replyTo: m.replyTo }))]); }} />;
}
export default {
  component: LiveSession,
  bind: { onFocusAgentChange: "focusAgent" },
  props: {
    agents: [{ id: "orch", name: "Orchestrator", model: "Opus 5.5" }, { id: "research", name: "Researcher", model: "Haiku 5" }, { id: "writer", name: "Writer", model: "Opus 5.5" }],
    messages, steps, task: "Launch the new pricing page", startedAt: start - 5 * 60_000, live: true, focusAgent: null, maxHeight: 420,
    context: { limit: 200_000, model: "Opus 5.5", parts: [{ id: "system", label: "System prompt", tokens: 4200, locked: true }, { id: "files", label: "Files", tokens: 28_600 }, { id: "talk", label: "Conversation", tokens: 42_000 }] },
  },
  render: (p) => <Session {...p} />,
} satisfies Demo;
