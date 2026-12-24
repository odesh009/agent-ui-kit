import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { AgentTiming, type TimingHandoff, type TimingParticipant, type TimingSegment } from "../../src/components/agent-timing";

const participants: TimingParticipant[] = [{ id: "you", name: "You", kind: "person" }, { id: "lead", name: "Lead" }, { id: "research", name: "Researcher" }, { id: "coder", name: "Coder" }];
const segments: TimingSegment[] = [
  { who: "lead", state: "thinking", start: 0.5, end: 5, label: "Planning the fix" },
  { who: "research", state: "thinking", start: 5.4, end: 8, label: "Reading" },
  { who: "research", state: "tool", start: 8, end: 14.5, label: "search_code" },
  { who: "coder", state: "thinking", start: 15, end: 18, label: "Sketching" },
  { who: "coder", state: "tool", start: 18, end: 26, label: "edit_file" },
  { who: "lead", state: "thinking", start: 26.6, end: 30, label: "Checking" },
  { who: "lead", state: "waiting", start: 30, end: 37 },
  { who: "coder", state: "tool", start: 37.5, end: 44, label: "open_pull_request" },
];
const handoffs: TimingHandoff[] = [
  { from: "you", to: "lead", at: 0.3, label: "Fix the cart total bug" }, { from: "lead", to: "research", at: 5.2, label: "Find the cause" },
  { from: "research", to: "coder", at: 14.8, label: "Fix rounding in cart.ts" }, { from: "coder", to: "lead", at: 26.3 }, { from: "lead", to: "you", at: 30, label: "Merge it?" }, { from: "you", to: "coder", at: 37.2 },
];
function Run(props: any) {
  const [now, setNow] = useState(33);
  useEffect(() => { const t = setInterval(() => setNow((n) => (n > 47 ? 0 : n + 0.1)), 100); return () => clearInterval(t); }, []);
  return <AgentTiming {...props} now={now} duration={48} />;
}
export default { component: AgentTiming, props: { title: "Fix the cart total", participants, segments, handoffs }, render: (p) => <Run {...p} /> } satisfies Demo;
