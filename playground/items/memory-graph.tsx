import { useEffect, useState } from "react";
import { MemoryGraph, type Memory, type MemoryGraphProps } from "../../src/components/memory-graph";
import type { Demo } from "../demos";

const now = Date.UTC(2026, 10, 14, 12), h = 3600000;
const extra: Memory = { id: "m5", text: "Redesign ships Dec 11", source: "Lea moved it in today's standup", artifact: { name: "standup-nov-14.md" }, via: "notion", replaces: "m3", learned: now };
/** A new memory comes in through Notion after a moment, then the agent moves on to GitHub */
function Live(props: MemoryGraphProps) {
  const [memories, setMemories] = useState(props.memories);
  const [tools, setTools] = useState(props.tools ?? []);
  const [using, setUsing] = useState(["notion"]);
  useEffect(() => { const a = setTimeout(() => setMemories((m) => [...m, extra]), 2500), b = setTimeout(() => setUsing(["github"]), 6000); return () => { clearTimeout(a); clearTimeout(b); }; }, []);
  return <MemoryGraph {...props} memories={memories} tools={tools} using={using} onForget={(m) => { props.onForget?.(m); setMemories((old) => old.filter((o) => o.id !== m.id)); }} onAddTool={(t) => { props.onAddTool?.(t); setTools((old) => [...old, t]); }} />;
}
export default { component: MemoryGraph, props: { title: "What Assistant knows", now, agent: { id: "assistant", name: "Assistant", subtitle: "Personal assistant" }, recalling: ["m2"],
  memories: [ { id: "m1", text: "Prefers short answers", source: "You asked for it twice", tag: "Preference", artifact: { name: "Feedback", kind: "chat" }, learned: now - 400 * h, uses: 41 }, { id: "m2", text: "Q4 design budget €48k", source: "From the budget sheet", artifact: { name: "budget-q4.xlsx" }, related: ["m4"], learned: now - 90 * h, uses: 6 }, { id: "m3", text: "Redesign ships Dec 4", source: "From the kickoff notes", artifact: { name: "kickoff.md" }, learned: now - 300 * h }, { id: "m4", text: "Lea approves design spend", source: "From an email thread", artifact: { name: "Re: Q4 budget" }, uses: 3 } ],
  tools: [ { id: "notion", name: "Notion", access: "Read", scope: "Design wiki", note: "Read the standup notes", used: now - 3 * h, calls: 128 }, { id: "github", name: "GitHub", access: "Read & write", scope: "lumen/web", used: now - 30 * h, calls: 64 }, { id: "calendar", name: "Calendar", access: "Read", scope: "Work", disabled: true } ],
  catalog: [{ id: "figma", name: "Figma", access: "Read" }, { id: "linear", name: "Linear", access: "Read & write" }] }, render: (p) => <Live {...p} /> } satisfies Demo;
