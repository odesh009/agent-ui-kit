import type { Demo } from "../demos";
import { AgentSwimlaneCard, type LaneAgent, type LaneStep } from "../../src/components/agent-swimlane-card";

const agents: LaneAgent[] = [{ id: "orchestrator", name: "Orchestrator" }, { id: "builder", name: "Builder" }, { id: "reviewer", name: "Reviewer" }];
const steps: LaneStep[] = [
  { id: "plan", agent: "orchestrator", label: "Plan issue", start: 0, end: 6 },
  { id: "build", agent: "builder", label: "Build pricing page", start: 7, end: 18, from: "plan" },
  { id: "review", agent: "reviewer", label: "Compare design", start: 12, end: 21, from: "build" },
  { id: "ship", agent: "orchestrator", label: "Ship preview", start: 23, end: 30, from: ["build", "review"] },
];
const props = { title: "Pricing Page", agents, steps, time: 9, running: true, priority: "urgent", menu: [{ id: "pause", label: "Pause" }, { id: "stop", label: "Stop the run", danger: true }] };
export default {
  component: AgentSwimlaneCard, props, skip: ["onOpenChange"],
  render: (p) => <div style={{ display: "grid", gap: 12 }}><AgentSwimlaneCard {...p} /><AgentSwimlaneCard {...p} defaultOpen /></div>,
} satisfies Demo;
