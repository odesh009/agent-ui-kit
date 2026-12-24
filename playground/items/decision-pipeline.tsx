import { DecisionPipeline } from "../../src/components/decision-pipeline";
import type { Demo } from "../demos";

export default { component: DecisionPipeline, props: { autoPlay: true,
  steps: [{ id: "extract", label: "Extract", kind: "extract", ask: "Amount and plan" }, { id: "check", label: "Check", kind: "check", ask: "Charged twice?" }, { id: "infer", label: "Infer", kind: "infer", ask: "In refund policy?" }, { id: "route", label: "Route", kind: "route", ask: "Where to send it?" }],
  runs: [
    { id: "r1", source: { name: "Intercom" }, title: "Charged twice for my plan", text: "Hi, I see two charges of $38 on my card from this morning.",
      results: { extract: { value: "$38 · Pro", wire: "amount: 38", ms: 0.42, cost: 0.00002 }, check: { value: "true", score: 0.97, ms: 0.31, cost: 0.00001 }, infer: { value: "true", score: 0.92, ms: 0.38, cost: 0.00002 }, route: { value: "refund", score: 0.94, wire: '"refund"', ms: 0.29, cost: 0.00001 } },
      action: { label: "Refund $38", via: "Stripe", status: "Refunded" } },
    { id: "r2", source: { name: "Email" }, title: "Where is my money?", text: "You said a refund is on the way, but nothing came.",
      results: { extract: { value: "", missing: "amount", ask: "Which charge do you mean?", ms: 0.47, cost: 0.00002 }, route: { value: "person", score: 0.88, wire: '"person"', ms: 0.33, cost: 0.00001 } },
      action: { label: "Billing team", person: true, status: "Waiting for Jonas" } },
  ] } } satisfies Demo;
