import type { Demo } from "../demos";
import { ModelUsage } from "../../src/components/model-usage";

const mix = { code: 0.34, analyze: 0.2, search: 0.16, write: 0.12, test: 0.1, read: 0.08 };
const model = (id: string, name: string, tokens: number, price: number, skew = 0) => ({
  id, name, usage: { tokens, cost: (tokens / 1e6) * price, requests: Math.round(tokens / 2600) },
  tasks: Object.fromEntries(Object.entries(mix).map(([k, p], i) => { const part = p * (1 + ((i + skew) % 3) * 0.3); return [k, { tokens: tokens * part, cost: (tokens / 1e6) * price * part, requests: Math.round((tokens / 2600) * part) }]; })),
});
export default {
  component: ModelUsage,
  props: {
    companies: [
      { id: "anthropic", name: "Anthropic", color: "orange", models: [model("sonnet", "Claude Sonnet 5.5", 2_180_000, 3), model("opus", "Claude Opus 5.5", 1_240_000, 15), model("haiku", "Claude Haiku 5", 420_000, 0.8)] },
      { id: "openai", name: "OpenAI", color: "teal", models: [model("gpt", "GPT-5.5", 1_520_000, 10, 1), model("mini", "GPT-5.5 mini", 610_000, 0.6, 1)] },
      { id: "google", name: "Google", color: "blue", models: [model("pro", "Gemini 3 Pro", 1_110_000, 7, 2), model("flash", "Gemini 3 Flash", 830_000, 0.3, 2)] },
      { id: "mistral", name: "Mistral", color: "amber", models: [model("large", "Mistral Large", 390_000, 4, 1)] },
    ],
    previous: { tokens: 6_000_000, cost: 58, requests: 3600 },
  },
} satisfies Demo;
