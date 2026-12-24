import type { Demo } from "../demos";
import { AgentTimeSplit } from "../../src/components/agent-time-split";

const h = 3_600_000;
export default {
  component: AgentTimeSplit,
  props: { title: "Support agent this week", live: true, slices: [{ id: "work", label: "Working", ms: 21.4 * h }, { id: "tools", label: "Tool calls", ms: 9.2 * h }, { id: "wait", label: "Waiting on you", ms: 6.1 * h }, { id: "idle", label: "Idle", ms: 0.3 * h, color: "gray" }] },
} satisfies Demo;
