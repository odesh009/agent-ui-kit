import { AgentLanes, type LaneTask } from "../../src/components/agent-lanes";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const now = Date.now(), m = (n: number) => now - n * 60_000;
const agents = [{ id: "research", name: "Researcher", model: "Opus 5.5" }, { id: "writer", name: "Writer", model: "Sonnet 5.5" }, { id: "design", name: "Designer", model: "Gemini 3" }, { id: "review", name: "Reviewer", model: "GPT-5" }, { id: "ops", name: "Ops", model: "Haiku 5.5" }];
const tasks: LaneTask[] = [
  { id: "old", agentId: "research", title: "Read the brief", status: "done", start: m(34), end: m(26), handoffTo: "facts" },
  { id: "facts", agentId: "research", title: "Collect 12 sources", status: "done", start: m(25), end: m(15), handoffTo: "draft", tools: [<Mark key="n" name="Notion" size={13} />, <Mark key="g" name="Google" size={13} />], summary: ["12 sources, 3 of them primary", "Two claims could not be confirmed"] },
  { id: "more", agentId: "research", title: "Check the market size", status: "running", start: m(6) },
  { id: "draft", agentId: "writer", title: "Write the launch post", status: "running", start: m(13), tools: [<Mark key="n" name="Notion" size={13} />] },
  { id: "img", agentId: "design", title: "Hero image", status: "failed", start: m(22), end: m(18), summary: ["The image service timed out"] },
  { id: "img2", agentId: "design", title: "Hero image, again", status: "waiting", start: m(10), ask: "Two versions fit the brief. Publish the lighter one?" },
  { id: "rev", agentId: "review", title: "Review the FAQ", status: "done", start: m(20), end: m(8), handoffTo: "dep" }, { id: "rev2", agentId: "review", title: "Check links", status: "done", start: m(12), end: m(9.5) },
  { id: "dep", agentId: "ops", title: "Publish the FAQ", status: "done", start: m(7), end: m(3) },
];
export default { component: AgentLanes, props: { agents, tasks, onOpen: () => {} }, skip: ["onApprove", "onReject"] } satisfies Demo;
