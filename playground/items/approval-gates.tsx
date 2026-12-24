import { useState } from "react";
import type { Demo } from "../demos";
import { ApprovalGates, type ApprovalGate } from "../../src/components/approval-gates";

const start: ApprovalGate[] = [
  { id: "migrate", agent: "Coder", kind: "tool", action: "Run the database migration", reason: "Changes the production schema", status: "approved", at: "6m ago", input: "npm run db:migrate -- --env production" },
  { id: "tone", agent: "Writer", kind: "message", action: "Reply to the pricing thread", reason: "Goes out in your name", status: "edited", at: "4m ago", note: "Leave the discount out" },
  { id: "prices", agent: "Coder", kind: "file", action: "Change prices in pricing.ts", reason: "Changes what customers pay from Monday", status: "open", at: "1m ago", context: ["Compared five competitors", "Checked the contract terms"], diff: [{ file: "src/billing/pricing.ts", lines: [{ type: "same", text: "export const plans = {" }, { type: "del", text: "  pro: { seat: 8 }," }, { type: "add", text: "  pro: { seat: 10 }," }, { type: "same", text: "};" }] }], holds: ["Deploy to production", "Post to #launch"] },
  { id: "mail", agent: "Writer", kind: "message", action: "Email 1,284 trial users", reason: "Reaches people outside the company", status: "open", at: "now", input: "Hi {name}, from Monday Pro is $10 a seat. Your trial keeps the old price until the end of the year.", holds: ["Close the launch checklist"] },
  { id: "agent", agent: "Lead", kind: "agent", action: "Start a QA agent", reason: "Costs about $2 an hour", status: "open", at: "now", input: "Click through checkout in three browsers and report what breaks." },
];
function Run(props: any) {
  const [gates, setGates] = useState(start);
  return <ApprovalGates {...props} gates={gates} onDecide={(id, status, value) => { props.onDecide?.(id, status, value); setGates((g) => g.map((x) => (x.id === id ? { ...x, status, note: value } : x))); }} />;
}
export default { component: ApprovalGates, props: { task: "Launch the new pricing page", live: true }, render: (p) => <Run {...p} /> } satisfies Demo;
