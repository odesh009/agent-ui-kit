import type { Demo } from "../demos";
import { AgentStateMachine, type MachineState, type MachineTransition } from "../../src/components/agent-state-machine";
import { Mark } from "../../src/lib/core";

const tool = (name: string) => ({ name, logo: <Mark name={name} size={14} /> });
const states: MachineState[] = [
  { id: "plan", label: "Planning", color: "purple", col: 0, row: 0, tools: [tool("Linear"), tool("Notion")], visits: 3, time: 6_000 },
  { id: "memory", label: "Recalling memory", color: "blue", col: 0, row: 1, tools: [tool("Notion")], visits: 1, time: 3_000 },
  { id: "tool", label: "Calling tool", color: "cyan", col: 1, row: 0, tools: [tool("GitHub"), tool("Notion"), tool("Slack")], visits: 2, time: 9_000 },
  { id: "ask", label: "Waiting for you", kind: "waiting", col: 1, row: 1, tools: [tool("Slack")] },
  { id: "delegate", label: "Delegating", color: "orange", col: 1, row: 2, tools: [tool("Slack")] },
  { id: "results", label: "Reading results", color: "teal", col: 2, row: 0, tools: [tool("GitHub"), tool("Notion")] },
  { id: "tests", label: "Running tests", color: "green", col: 2, row: 1, tools: [tool("GitHub")] },
  { id: "error", label: "Fixing error", kind: "error", col: 2, row: 2, tools: [tool("GitHub")] },
  { id: "write", label: "Writing answer", color: "pink", col: 3, row: 0, tools: [tool("GitHub"), tool("Slack")] },
  { id: "done", label: "Done", kind: "final", col: 3, row: 1 },
];
const transitions: MachineTransition[] = [
  { from: "plan", to: "memory", label: "recall", count: 1 },
  { from: "memory", to: "plan", label: "found notes" },
  { from: "plan", to: "tool", label: "needs data", count: 2 },
  { from: "tool", to: "tool", label: "timeout, retry" },
  { from: "tool", to: "results", label: "tool result" },
  { from: "results", to: "plan", label: "not enough" },
  { from: "plan", to: "ask", label: "needs approval" },
  { from: "ask", to: "tool", label: "approved" },
  { from: "plan", to: "delegate", label: "too big alone" },
  { from: "delegate", to: "results", label: "Scout reported" },
  { from: "results", to: "tests", label: "code changed" },
  { from: "tests", to: "error", label: "failing" },
  { from: "error", to: "tests", label: "patched" },
  { from: "tests", to: "write", label: "all green" },
  { from: "results", to: "write", label: "has the answer" },
  { from: "write", to: "done", label: "sent" },
];
export default { component: AgentStateMachine, props: { agent: { id: "atlas", name: "Atlas", model: "Claude Opus 5.5", logo: <Mark name="Claude" size={14} /> }, states, transitions, current: "memory" } } satisfies Demo;
