import { useState } from "react";
import { HandoffSwimlanes, type HandoffSwimlanesProps, type SwimTask } from "../../src/components/handoff-swimlanes";
import type { Demo } from "../demos";

const tasks: SwimTask[] = [
  { id: "start", lane: "you", title: "Ship the billing fix", kind: "start", after: [], status: "done" }, { id: "plan", lane: "planner", title: "Split into tasks", status: "done", duration: "14s" },
  { id: "fix", lane: "coder", title: "Fix invoice rounding", status: "done", duration: "3m 02s", detail: "Rounds each line, then the total" }, { id: "docs", lane: "planner", title: "Update changelog", after: ["plan"], status: "active" },
  { id: "test", lane: "ci", title: "Run test suite", after: ["fix"], status: "done", duration: "48s" }, { id: "approve", lane: "you", title: "Approve deploy", kind: "gate", after: ["test"], status: "waiting", detail: "14 files changed, all tests pass" },
  { id: "deploy", lane: "ci", title: "Deploy", after: ["approve", "docs"] }, { id: "end", lane: "you", title: "Shipped", kind: "end" } ];
function Run(props: HandoffSwimlanesProps) {
  const [list, setList] = useState(props.tasks);
  const set = (change: Record<string, SwimTask["status"]>) => setList((old) => old.map((t) => (change[t.id] ? { ...t, status: change[t.id] } : t)));
  return <HandoffSwimlanes {...props} tasks={list} onApprove={(t) => { props.onApprove?.(t); set({ approve: "done", docs: "done", deploy: "active" }); }} onReject={(t) => { props.onReject?.(t); set({ approve: "failed" }); }} />;
}
export default { component: HandoffSwimlanes, props: { title: "Ship the billing fix", tasks, lanes: [{ id: "you", name: "You", kind: "person", role: "Owner" }, { id: "planner", name: "Planner", role: "Splits the work", description: "Breaks a goal into tasks and hands them out" }, { id: "coder", name: "Coder", role: "Writes code" }, { id: "ci", name: "Pipeline", kind: "tool", role: "Tests, deploys" }] }, render: (p) => <Run {...p} /> } satisfies Demo;
