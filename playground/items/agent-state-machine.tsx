import type { Demo } from "../demos";
import { AgentStateMachine, type MachineState, type MachineTransition } from "../../src/components/agent-state-machine";
import { Mark } from "../../src/lib/core";

const tool = (name: string) => ({ name, logo: <Mark name={name} size={14} /> });
const states: MachineState[] = [
  { id: "plan", label: "Planning", color: "purple", tools: [tool("Linear")], visits: 3, time: 6_000, description: "Decides what to look up next." },
  { id: "tool", label: "Calling tool", color: "blue", tools: [tool("GitHub"), tool("Sentry"), tool("Slack"), tool("Notion")], visits: 1284, time: 129_000 },
  { id: "ask", label: "Waiting for you", kind: "waiting", col: 1, row: 1, visits: 1, time: 42_000, description: "The migration changes the production schema." },
  { id: "error", label: "Rate limited", kind: "error", col: 2, row: 1 },
  { id: "done", label: "Done", kind: "final" },
];
const transitions: MachineTransition[] = [
  { from: "plan", to: "tool", label: "needs data", count: 2 },
  { from: "tool", to: "tool", label: "timeout, retry", count: 1, detail: "Tried again after 2 s." },
  { from: "tool", to: "plan", label: "not enough", count: 1 },
  { from: "plan", to: "ask", label: "needs approval", count: 1 },
  { from: "ask", to: "tool", label: "approved" },
  { from: "tool", to: "error", label: "too many calls" },
  { from: "tool", to: "done", label: "answered" },
];
export default { component: AgentStateMachine, props: { agent: { id: "atlas", name: "Atlas", model: "Claude Opus" }, states, transitions, current: "ask" } } satisfies Demo;
