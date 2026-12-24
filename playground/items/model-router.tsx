import { ModelRouter } from "../../src/components/model-router";
import type { Demo } from "../demos";

export default { component: ModelRouter, props: { version: 14, environment: "chat-prod", onDeploy: () => new Promise<void>((done) => setTimeout(done, 1200)), live: { strategy: "balanced", fallback: { enabled: true, from: "opus", to: "gpt" } },
  models: [{ id: "opus", name: "Claude Opus", provider: "Anthropic", p95: 2.16, cost: 0.0126 }, { id: "gpt", name: "GPT-5.5", provider: "OpenAI", p95: 1.34, cost: 0.0048 }, { id: "flash", name: "Gemini 3 Flash", provider: "Google", p95: 0.64, cost: 0.0007 }],
  strategies: [{ id: "cost", label: "Cost", shares: { opus: 6, gpt: 30, flash: 64 } }, { id: "balanced", label: "Balanced", shares: { opus: 20, gpt: 50, flash: 30 } }, { id: "quality", label: "Quality", shares: { opus: 60, gpt: 32, flash: 8 } }] } } satisfies Demo;
