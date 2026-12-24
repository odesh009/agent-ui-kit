import { FallbackChain } from "../../src/components/fallback-chain";
import type { Demo } from "../demos";

export default { component: FallbackChain, props: { title: "Summarize support ticket", route: "openrouter/auto", now: 9200,
  request: { name: "HubSpot · Ticket #4821", text: "Summarize this ticket in two sentences and name the product it is about." }, response: { name: "Slack · #support", text: "A customer was charged twice for the Pro plan and wants one charge back." },
  attempts: [
    { id: "a", model: "Opus 5.5", provider: "Anthropic", region: "us-east-1", status: "failed", duration: 1240, reason: "Rate limited · 429", note: "The team's limit resets in 40 s" },
    { id: "b", model: "Sonnet 5.5", provider: "Bedrock", region: "eu-west-1", status: "failed", duration: 5000, timeout: 5000, reason: "Timed out" },
    { id: "c", model: "Haiku 5.5", provider: "Vertex", status: "answered", duration: 2260, cost: 0.0031 },
    { id: "d", model: "Llama 4", provider: "Groq", status: "skipped" } ] } } satisfies Demo;
