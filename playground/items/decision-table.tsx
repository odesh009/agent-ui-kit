import { DecisionTable, type DecisionRequest } from "../../src/components/decision-table";
import type { Demo } from "../demos";
import { useState } from "react";

const requests: DecisionRequest[] = [
  { id: "q1", name: "Maya Chen", source: "Intercom", detail: "Order 4812", values: { amount: 129, tier: "Gold", days: 45 } },
  { id: "q2", name: "Jonas Weber", source: "Email", detail: "Order 4790", values: { amount: 640, tier: "Silver", days: 12 } },
  { id: "q3", name: "Lena Hart", source: "Chat", detail: "Order 4655", values: { amount: 80, tier: "Silver" } },
];
export default { component: DecisionTable, props: { name: "Refund approval", version: "v3", hitPolicy: "F", agent: { id: "refunds", name: "Refund agent" }, pace: 420,
  inputs: [{ id: "amount", label: "Amount", type: "number", format: (v: unknown) => `$${v}` }, { id: "tier", label: "Tier", type: "string", width: 1.5 }, { id: "days", label: "Days", type: "number", width: 0.8 }],
  outputs: [{ id: "decision", label: "Decision" }],
  rules: [
    { id: "r1", when: { amount: "> 500" }, then: { decision: { text: "Review", tone: "warn" } }, note: "Large refunds need a person" },
    { id: "r2", when: { tier: '"Silver"', days: "<= 14" }, then: { decision: { text: "Approve", tone: "ok" } }, note: "Two weeks for everyone" },
    { id: "r3", when: { tier: '"Gold", "Platinum"', days: "[0..60]" }, then: { decision: { text: "Approve", tone: "ok" } }, note: "Longer window for loyal customers" },
    { id: "r4", when: {}, then: { decision: { text: "Reject", tone: "bad" } }, note: "Anything else" } ],
  history: requests },
  render: function Refunds(p) { const [id, setId] = useState("q1"); return <DecisionTable {...p} request={requests.find((r) => r.id === id)} onPick={(next) => { setId(next); p.onPick?.(next); }} />; },
} satisfies Demo;
