import { useState } from "react";
import { AgentCheckpoints, type Checkpoint } from "../../src/components/agent-checkpoints";
import type { Demo } from "../demos";

const checkpoints: Checkpoint[] = [
  { id: "c1", title: "Read the brief", at: 9_000, cost: 0.04 },
  { id: "c2", parent: "c1", title: "Built the pricing table", files: 3, at: 64_000, cost: 0.21 },
  { id: "c3", parent: "c2", title: "Added a custom card form", files: 5, at: 98_000, cost: 0.3 },
  { id: "c4", parent: "c3", title: "Payment tests, 4 of 12 broken", status: "failed", files: 1, at: 131_000, cost: 0.12 },
  { id: "c5", parent: "c4", title: "Patching the card form", status: "stopped", at: 140_000 },
  { id: "c6", parent: "c2", title: "Switched to Stripe Elements", files: 2, at: 169_000, cost: 0.18 },
  { id: "c7", parent: "c6", title: "Running the payment tests again", status: "running", at: 182_000 },
];
function Live({ checkpoints: initial, onRewind, ...rest }: any) {
  const [list, setList] = useState<Checkpoint[]>(initial);
  const [head, setHead] = useState("c7");
  return <AgentCheckpoints {...rest} checkpoints={list} head={head} onRewind={(c) => {
    const id = `n${list.length}`;
    setList((l) => [...l.map((x) => (x.status === "running" ? { ...x, status: "stopped" as const } : x)), { id, parent: c.id, title: `Trying again after "${c.title}"`, status: "running", at: 190_000 + l.length * 9000 }]);
    setHead(id); onRewind?.(c);
  }} />;
}
export default { component: Live, props: { checkpoints, task: "Ship the pricing page" } } satisfies Demo;
