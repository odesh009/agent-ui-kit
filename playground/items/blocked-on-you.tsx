import { useState } from "react";
import type { Demo } from "../demos";
import { BlockedOnYou, type BlockedSpan } from "../../src/components/blocked-on-you";

const agents = [{ id: "research", name: "Research agent" }, { id: "deploy", name: "Deploy agent" }, { id: "support", name: "Support agent" }];
const ago = (m: number) => Date.now() - m * 60_000;
const start = (): BlockedSpan[] => [
  { id: "r1", agent: "research", kind: "work", title: "Market scan", start: ago(96), end: ago(58) },
  { id: "r2", agent: "research", kind: "wait", title: "Pick sources", ask: "Which three of the eight sources should the brief rely on?", start: ago(58), end: ago(41) },
  { id: "r3", agent: "research", kind: "work", title: "Write the brief", start: ago(41) },
  { id: "d1", agent: "deploy", kind: "work", title: "Build v2.4", start: ago(80), end: ago(31) },
  { id: "d2", agent: "deploy", kind: "wait", title: "Approve prod deploy", ask: "Deploy v2.4 to production?", start: ago(31) },
  { id: "s1", agent: "support", kind: "work", title: "Refund queue", start: ago(90), end: ago(70) },
  { id: "s2", agent: "support", kind: "wait", title: "Refund over $500", start: ago(70), end: ago(64) },
  { id: "s3", agent: "support", kind: "work", title: "Refund queue", start: ago(64), end: ago(12) },
  { id: "s4", agent: "support", kind: "wait", title: "Refund $812", ask: "Refund $812 to Northwind? It's over your $500 limit.", start: ago(12) },
];
function Run(props: any) {
  const [spans, setSpans] = useState(start);
  return <BlockedOnYou {...props} spans={spans} onResolve={(s) => { props.onResolve?.(s); setSpans((l) => [...l.map((x) => (x.id === s.id ? { ...x, end: Date.now() } : x)), { id: `${s.id}+`, agent: s.agent, kind: "work", title: "Carry on", start: Date.now() }]); }} />;
}
export default { component: BlockedOnYou, props: { agents }, render: (p) => <Run {...p} /> } satisfies Demo;
