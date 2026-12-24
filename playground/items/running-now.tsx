import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { RunningNow, type RunningNowProps, type RunningTask } from "../../src/components/running-now";

const tasks: RunningTask[] = [
  { id: "ingest", title: "Ingest pipeline", step: "Embedding chunks", done: 2, total: 4, state: "running" },
  { id: "refund", title: "Refund review", step: "Approve a $240 refund to Acme", done: 1, total: 3, state: "needs-you" },
  { id: "deps", title: "Dependency upgrade", step: "Running 212 tests", done: 1, total: 4, state: "paused" },
  { id: "digest", title: "Weekly digest", step: "Reading 38 threads", done: 3, total: 5, state: "running" },
  { id: "logos", title: "Logo cleanup", step: "Exported 12 files", done: 2, total: 2, state: "done" },
];
const STEPS = ["Reading files", "Splitting pages", "Embedding chunks", "Writing the index"];
function Live({ tasks: initial, ...rest }: RunningNowProps) {
  const [list, setList] = useState(initial);
  const set = (id: string, change: Partial<RunningTask>) => setList((l) => l.map((t) => (t.id === id ? { ...t, ...change } : t)));
  useEffect(() => {
    const timer = setInterval(() => setList((l) => l.map((t) => (t.id === "ingest" && t.state === "running" ? { ...t, done: (t.done + 1) % 4, step: STEPS[(t.done + 1) % 4] } : t))), 2600);
    return () => clearInterval(timer);
  }, []);
  return <div style={{ minHeight: 380, display: "flex", justifyContent: rest.align === "start" ? "flex-start" : "flex-end", alignItems: "flex-start" }}><RunningNow {...rest} tasks={list} onPause={(id) => { set(id, { state: "paused" }); rest.onPause?.(id); }} onResume={(id) => { set(id, { state: "running" }); rest.onResume?.(id); }} onOpen={(id) => { set(id, { state: "done" }); rest.onOpen?.(id); }} /></div>;
}
export default { component: RunningNow, skip: ["onOpenChange"], fill: true, props: { tasks, defaultOpen: true, align: "end" }, render: (p) => <Live {...p} /> } satisfies Demo;
