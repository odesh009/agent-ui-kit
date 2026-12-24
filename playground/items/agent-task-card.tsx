import type { Demo } from "../demos";
import { AgentTaskCard, type TaskAgent, type TaskSubtask } from "../../src/components/agent-task-card";

const agents: TaskAgent[] = [{ id: "scout", name: "Scout", color: "orange" }, { id: "forge", name: "Forge", color: "teal" }, { id: "lens", name: "Lens", color: "purple" }];
const subtasks: TaskSubtask[] = [
  { id: "research", label: "Research competitor pricing", done: true, agent: "scout" },
  { id: "copy", label: "Write the plan copy", done: true, agent: "scout", retry: "Tone check" },
  { id: "types", label: "Generate the price types", done: true, agent: "forge", retry: "2 type errors", retries: 3 },
  { id: "build", label: "Build the pricing page", agent: "forge", working: true, progress: 0.4, activity: ["Scaffolding the plan cards", "Wiring the monthly / yearly toggle", "Running the type check"] },
  { id: "qa", label: "Run the QA pass", agent: "lens" },
  { id: "ship", label: "Ship the preview" },
];
const props = { title: "Pricing Page", agents, subtasks, priority: "urgent", status: "in-progress", runtime: 2207, menu: [{ id: "pause", label: "Pause" }, { id: "stop", label: "Stop the task", danger: true }] };
export default {
  component: AgentTaskCard, props, skip: ["onOpenChange"],
  render: (p) => <div style={{ display: "grid", gap: 12 }}><AgentTaskCard {...p} /><AgentTaskCard {...p} defaultOpen /></div>,
} satisfies Demo;
