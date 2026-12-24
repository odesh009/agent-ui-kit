import { DecisionLoop, type LoopEvent } from "../../src/components/decision-loop";
import type { Demo } from "../demos";

const amount = (e: LoopEvent) => +(e.fields?.find((f) => f.label === "Amount")?.value.replace(/\D/g, "") ?? 0);
export default { component: DecisionLoop, props: {
  model: { id: "triage", name: "Ticket triage", subtitle: "Claude Haiku 5.5", details: [{ label: "Prompt", value: "v14" }, { label: "Median time", value: "310 ms" }] },
  review: { label: "Human review", via: "Support team", count: 12 }, defaultThreshold: 0.85, autoPlay: true,
  rules: [{ id: "amount", code: "amount <= 50", why: "Bigger refunds go to a person", test: (e: LoopEvent) => amount(e) <= 50 }, { id: "lang", code: 'language == "en"', test: () => true }],
  actions: [{ id: "refund", label: "Refund", via: "Stripe", count: 41 }, { id: "reply", label: "Reply", via: "Help center", count: 1284 }, { id: "bug", label: "Bug report", via: "Linear", count: 12400 }],
  events: [
    { id: "e1", source: { name: "Intercom" }, title: "Charged twice for my plan", text: "I see two charges of $38 from this morning. Can you refund one?", fields: [{ label: "Amount", value: "$38" }, { label: "Plan", value: "Pro" }], decision: { choice: "refund", scores: { refund: 0.94, reply: 0.04, bug: 0.02 } }, outcome: "right" },
    { id: "e2", source: { name: "Email" }, title: "Refund for the yearly plan", text: "We moved to another tool last week. Please refund the year.", fields: [{ label: "Amount", value: "$420" }, { label: "Plan", value: "Team" }], decision: { choice: "refund", scores: { refund: 0.91, reply: 0.08, bug: 0.01 } }, outcome: "right" },
    { id: "e3", source: { name: "Intercom" }, title: "Export button does nothing", text: "Clicking export shows a spinner, then nothing happens.", fields: [{ label: "Plan", value: "Free" }], decision: { choice: "bug", scores: { bug: 0.72, reply: 0.27, refund: 0.01 } }, outcome: "wrong" },
  ] } } satisfies Demo;
