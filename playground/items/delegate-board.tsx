import { DelegateBoard } from "../../src/components/delegate-board";
import type { Demo } from "../demos";

export default { component: DelegateBoard, skip: ["onAssign"], props: { title: "Delegate", defaultMode: "manual", now: new Date(2026, 5, 3, 14, 5).getTime(), suggestion: { taskId: "t1", agentId: "writer" },
  agents: [{ id: "coder", name: "Coder", model: "Opus 5.5", current: 18, rate: 0.06 }, { id: "writer", name: "Writer", model: "Sonnet 5.5", rate: 0.02 }, { id: "research", name: "Researcher", model: "Haiku 5.5", current: 6, rate: 0.01 }],
  tasks: [
    { id: "t1", title: "Write release notes", estimate: 12 }, { id: "t2", title: "Fix the flaky login test", estimate: 25 }, { id: "t3", title: "Compare three vendors", estimate: 40 }, { id: "t4", title: "Draft the changelog email", estimate: 8 },
    { id: "a1", title: "Refactor billing", estimate: 30, agentId: "coder" }, { id: "a2", title: "Add retries to sync", estimate: 20, agentId: "coder" }, { id: "a3", title: "Bump dependencies", estimate: 10, agentId: "coder" }, { id: "a4", title: "Remove old flags", estimate: 15, agentId: "coder" },
    { id: "b1", title: "Summarize interviews", estimate: 22, agentId: "research" } ] } } satisfies Demo;
