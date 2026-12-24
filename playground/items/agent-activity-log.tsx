import { useEffect, useState } from "react";
import { AgentActivityLog, type ActivityEntry } from "../../src/components/agent-activity-log";
import type { Demo } from "../demos";

const start = Date.UTC(2026, 4, 12, 9, 12);
const at = (minutes: number) => start + minutes * 60_000;
const agents = [{ id: "builder", name: "Builder", color: "blue" }, { id: "checkout", name: "Checkout agent", color: "purple" }, { id: "docs", name: "Docs agent", color: "teal" }, { id: "maya", name: "Maya", person: true }];
const entries: ActivityEntry[] = [
  { id: "1", group: "Plan", kind: "read", agent: "builder", action: "read the brief in", chip: { label: "#pricing-launch", href: "https://example.com" }, at: at(0) },
  { id: "2", group: "Plan", kind: "message", agent: "maya", action: "added a note", quote: "Keep the yearly toggle on by default, sales asked for it twice.", at: at(2) },
  { id: "3", group: "Build", kind: "tool", agent: "builder", action: "handed checkout and docs to sub-agents", at: at(3) },
  { id: "4", group: "Build", thread: "checkout", kind: "edit", agent: "checkout", action: "added Stripe checkout to", chip: { label: "checkout.ts" }, after: "+62 −8", at: at(6) },
  { id: "5", group: "Build", thread: "docs", kind: "edit", agent: "docs", action: "wrote", chip: { label: "pricing.mdx" }, after: "+40", at: at(7) },
  { id: "6", group: "Build", thread: "checkout", kind: "test", agent: "checkout", action: "ran the payment tests", status: "failed", badge: "2 failed", at: at(9) },
  { id: "7", group: "Build", thread: "checkout", kind: "edit", agent: "checkout", action: "fixed the currency rounding in", chip: { label: "money.ts" }, after: "+4 −4", at: at(12) },
  { id: "8", group: "Build", kind: "tool", agent: "builder", action: "merged checkout into", chip: { label: "PR #482", href: "https://example.com" }, merges: ["checkout"], at: at(14) },
  { id: "9", group: "Ship", kind: "ask", agent: "builder", action: "wants to deploy to", chip: { label: "staging" }, at: at(15) },
  { id: "10", group: "Ship", kind: "edit", agent: "builder", action: "is writing", chip: { label: "PricingTable.tsx" }, status: "running", at: at(16) },
];
function Live({ entries: initial, onAnswer, ...rest }: any) {
  const [list, setList] = useState<ActivityEntry[]>(initial);
  useEffect(() => { const t = setTimeout(() => setList((l) => [...l.map((e) => (e.id === "10" ? { ...e, status: "done" as const, action: "wrote" } : e)), { id: "11", group: "Ship", kind: "tool", agent: "builder", action: "merged the docs and is running the build", merges: ["docs"], status: "running", at: at(18) }]), 2500); return () => clearTimeout(t); }, []);
  return <AgentActivityLog {...rest} entries={list} onAnswer={(e, answer) => { setList((l) => l.map((x) => (x.id === e.id ? { ...x, answer } : x))); onAnswer?.(e, answer); }} />;
}
export default { component: Live, props: { entries, agents, task: "Ship the pricing page" } } satisfies Demo;
