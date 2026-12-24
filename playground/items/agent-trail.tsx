import { useState } from "react";
import type { Demo } from "../demos";
import { AgentTrail, type TrailStep } from "../../src/components/agent-trail";
import { Mark } from "../../src/lib/core";

const start: TrailStep[] = [
  { id: "read", title: "Read the bug report", state: "done", duration: 8000, tool: { name: "Linear", logo: <Mark name="Linear" size={14} /> } },
  { id: "repro", title: "Reproduce the crash", state: "done", duration: 64000, substeps: [{ title: "Opened an empty cart" }, { title: "Caught the stack trace", detail: "src/components/checkout/CartWrapper.tsx:1284" }] },
  { id: "blog", title: "Post it on the blog", state: "declined" },
  {
    id: "patch", title: "Patch the checkout form", state: "running", status: "Testing", startedAt: Date.now() - 42_000,
    substeps: ["Found the empty-cart case", "Added a guard", "Wrote 2 tests", "Ran the linter", "Fixed a type"].map((title, i): NonNullable<TrailStep["substeps"]>[number] => ({ title, detail: ["cart.ts:142", "+18 −3", "+64", "0 issues", ""][i] }))
      .concat([{ title: "Running the test suite", detail: "182/214", state: "running" }, { title: "Clean up", state: "pending" }, { title: "Commit", state: "pending" }]),
  },
  { id: "deploy", title: "Deploy the preview", state: "failed" },
  { id: "pr", title: "Open a pull request", state: "waiting", gate: true, ask: "Open PR #482 against main - 3 files, 214 tests passing" },
  { id: "merge", title: "Merge and release", state: "pending", gate: true, tool: { name: "GitHub", logo: <Mark name="GitHub" size={14} /> } },
  { id: "notes", title: "Write the release note", state: "pending" },
];
function Run(props: any) {
  const [steps, setSteps] = useState(start);
  const set = (id: string, change: Partial<TrailStep>) => setSteps((list) => list.map((s) => (s.id === id ? { ...s, ...change } : s)));
  return <AgentTrail {...props} steps={steps} onApprove={(s) => { props.onApprove?.(s); set(s.id, { state: "done", duration: 2000 }); }} onDecline={(s) => { props.onDecline?.(s); set(s.id, { state: "declined" }); }} />;
}
export default { component: AgentTrail, props: { title: "Fix the checkout crash", agent: { name: "Opus 5.5" } }, skip: ["onExpandedChange"], render: (p) => <Run {...p} /> } satisfies Demo;
