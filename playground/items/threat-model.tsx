import type { Demo } from "../demos";
import { ThreatModel } from "../../src/components/threat-model";

export default {
  component: ThreatModel,
  props: {
    name: "Support agent", pace: 1300,
    nodes: [
      { id: "customer", name: "Maya Chen", detail: "Customer", kind: "person", col: 0, row: 0.5 },
      { id: "support-agent", name: "Support agent", detail: "Answers tickets", kind: "agent", col: 1, row: 0.5, tags: ["eu-west-1"] },
      { id: "orders", name: "Customers", detail: "Postgres", kind: "store", col: 1, row: 1.6, tags: ["eu-west-1"] },
      { id: "model", name: "Claude", detail: "Model provider", kind: "service", col: 2, row: 0, tags: ["Zero retention"] },
      { id: "payments", name: "Stripe", detail: "Payments", kind: "service", col: 2, row: 1, tags: ["PCI DSS"] },
    ],
    boundaries: [{ id: "cloud", label: "Your cloud", nodes: ["support-agent", "orders"] }, { id: "vendor", label: "Outside services", nodes: ["model", "payments"] }],
    flows: [
      { id: "chat", from: "customer", to: "support-agent", label: "Chat message", data: "pii", encrypted: true },
      { id: "lookup", from: "support-agent", to: "orders", label: "Order lookup", data: "internal", encrypted: true },
      { id: "order", from: "orders", to: "support-agent", label: "Order and address", data: "pii", encrypted: true },
      { id: "prompt", from: "support-agent", to: "model", label: "Prompt with order", data: "pii", encrypted: true, risk: { level: "high", title: "Customer data sent to the model unredacted", fix: "Redact emails and addresses first" } },
      { id: "answer", from: "model", to: "support-agent", label: "Draft answer", data: "internal", encrypted: true },
      { id: "refund", from: "support-agent", to: "payments", label: "Refund request", data: "secret", encrypted: true, risk: { level: "medium", title: "One key for every agent", fix: "Give this agent its own restricted key" } },
      { id: "reply", from: "support-agent", to: "customer", label: "Reply", data: "internal" },
    ],
  },
} satisfies Demo;
