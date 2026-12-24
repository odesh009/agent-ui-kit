import type { Demo } from "../demos";
import { TokenFlow } from "../../src/components/token-flow";

export default {
  component: TokenFlow,
  props: {
    title: "Answer a refund question",
    sources: [
      { id: "system", label: "System prompt", kind: "system" }, { id: "you", label: "Your messages", kind: "user" },
      { id: "tools", label: "Tool results", kind: "tool", apps: [{ name: "GitHub" }, { name: "Slack" }, { name: "Linear" }], total: 6 },
      { id: "policy", label: "Refund policy", kind: "file", file: "pdf" }, { id: "memory", label: "Memory", kind: "memory" },
    ],
    models: [{ id: "sonnet", label: "Claude Sonnet 5.5", price: 6 }, { id: "gpt", label: "GPT-5.5", price: 5 }, { id: "flash", label: "Gemini 3 Flash", price: 0.6 }],
    outcomes: [{ id: "done", label: "Answer delivered", tone: "delivered" }, { id: "retry", label: "Retried", tone: "retried" }, { id: "cancel", label: "Cancelled", tone: "wasted" }],
    links: [
      { from: "system", to: "sonnet", tokens: 18000 }, { from: "system", to: "gpt", tokens: 9000 }, { from: "you", to: "sonnet", tokens: 11000 }, { from: "tools", to: "sonnet", tokens: 104000 }, { from: "tools", to: "gpt", tokens: 46000 }, { from: "tools", to: "flash", tokens: 32000 },
      { from: "policy", to: "sonnet", tokens: 38000 }, { from: "memory", to: "flash", tokens: 21000 },
      { from: "sonnet", to: "done", tokens: 141000 }, { from: "sonnet", to: "retry", tokens: 30000 }, { from: "gpt", to: "done", tokens: 37000 }, { from: "gpt", to: "cancel", tokens: 18000 }, { from: "flash", to: "done", tokens: 53000 },
    ],
    previous: { tokens: 318000, cost: 1.62 },
  },
} satisfies Demo;
