import type { Demo } from "../demos";
import { ReasoningSummary } from "../../src/components/reasoning-summary";

export default {
  component: ReasoningSummary,
  props: {
    running: true, estimate: 16000, sourceCount: 24, agent: { id: "research" },
    steps: [
      { id: "s1", kind: "search", label: "Searched the docs for rate limits", model: "opus", ms: 1800 },
      { id: "s2", kind: "analyze", label: "Compared the limits across three plans", model: "grok", ms: 2200 },
      { id: "s3", kind: "code", label: "Wrote a retry with backoff", model: "gpt", ms: 1600 },
      { id: "s4", kind: "search", label: "Looked up the Retry-After header", model: "opus", ms: 900 },
      { id: "s5", kind: "test", label: "Running it against the sandbox", model: "gpt", running: true },
    ],
    models: [
      { id: "opus", name: "Claude Opus 5.5", effort: "medium", role: "Researching", provider: "Anthropic", tokens: { input: 18400, output: 1200 }, cost: 0.12, note: "Picked for long documents." },
      { id: "grok", name: "Grok 5", effort: "high", role: "Analyzing", provider: "xAI", tokens: { input: 9200, output: 2100 }, cost: 0.05 },
      { id: "gpt", name: "GPT-5.5", effort: "max", role: "Solving", provider: "OpenAI", tokens: { input: 12100, output: 5400 }, cost: 0.19 },
    ],
    sources: [{ name: "Docs", detail: "Rate limits and quotas", href: "https://example.com/limits" }, { name: "Status", detail: "Incidents in the last 30 days", href: "https://example.com/status" }, { name: "Forum", detail: "Retry storms after a deploy" }],
  },
} satisfies Demo;
