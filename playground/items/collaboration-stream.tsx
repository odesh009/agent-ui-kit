import { useState } from "react";
import type { Demo } from "../demos";
import { CollaborationStream, type StreamAgent, type StreamMessage } from "../../src/components/collaboration-stream";

const agents: StreamAgent[] = [{ id: "orch", name: "Orchestrator", model: "Large model" }, { id: "research", name: "Researcher", model: "Fast model" }, { id: "writer", name: "Writer", model: "Large model" }];
const rows = [["Linear", "$10"], ["Notion", "$12"], ["Figma", "$15"]];
const start: StreamMessage[] = [
  { id: "m1", from: "you", to: "orch", kind: "ask", text: "Launch the new pricing page by Friday.", at: "14:02" },
  { id: "m2", from: "orch", to: "research", kind: "spawn", text: "Find out what the others charge per seat." },
  { id: "m3", from: "research", to: "orch", kind: "share", text: "Linear $10, Notion $12, Figma $15 per seat.", at: "14:04", replyTo: "m1", attachments: [{ label: "pricing-table.csv", meta: "3 rows", preview: <table>{<tbody>{rows.map(([n, p]) => <tr key={n}><td style={{ paddingRight: 32 }}>{n}</td><td>{p}</td></tr>)}</tbody>}</table> }, { label: "screenshots/" }], details: { facts: [{ label: "Sources", value: "3 pages" }, { label: "Took", value: "1m 48s" }], items: ["Yearly prices, billed per seat", "Notion's AI add-on left out"] } },
  { id: "m4", from: "orch", to: "writer", kind: "handoff", text: "@Writer take it from here: three plans, one line each.", at: "14:05" },
  { id: "m5", from: "writer", to: "you", kind: "question", text: "Should the yearly discount be 15% or 20%?", at: "14:07" },
  { id: "m6", from: "writer", to: "orch", kind: "reply", text: "", typing: true },
];
function Run(props: any) {
  const [messages, setMessages] = useState(start);
  return <CollaborationStream {...props} messages={messages} onSend={(m) => { props.onSend?.(m); setMessages((l) => [...l, ...m.to.map((to, i) => ({ id: `${Date.now()}${i}`, from: "you", to, kind: "reply" as const, text: m.text, at: "now", replyTo: m.replyTo }))]); }} />;
}
export default { component: CollaborationStream, props: { agents, task: "Launch the new pricing page", live: true, maxHeight: 440 }, skip: ["onSelectedChange", "onFocusAgentChange"], render: (p) => <Run {...p} /> } satisfies Demo;
