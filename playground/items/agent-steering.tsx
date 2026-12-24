import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { AgentSteering, type SteerNote, type SteerStep } from "../../src/components/agent-steering";

const plan = ["Read the schema and its indexes", "Write the migration", "Backfill 1.2M rows in batches", "Verify row counts"];
/** A small run: every few seconds the next step starts and takes the queued notes in */
function Run(props: any) {
  const [at, setAt] = useState(1);
  const [start] = useState(() => Date.now() - 24_000);
  const [began, setBegan] = useState(() => Date.now() - 6_000);
  const [queue, setQueue] = useState<SteerNote[]>([{ id: "q1", text: "Keep the old column for a week" }]);
  const [notes, setNotes] = useState<Record<number, SteerNote[]>>({ 0: [{ id: "n0", text: "Ignore the legacy_ tables", picked: "now" }] });
  const [status, setStatus] = useState<"running" | "paused" | "done">("running");
  useEffect(() => {
    if (status !== "running") return;
    const timer = setTimeout(() => {
      if (at + 1 >= plan.length) return setStatus("done");
      setAt(at + 1); setBegan(Date.now());
      setNotes((n) => ({ ...n, [at + 1]: queue.map((q) => ({ ...q, picked: "next" as const })) }));
      setQueue([]);
    }, 9000);
    return () => clearTimeout(timer);
  }, [at, status, queue]);
  const steps: SteerStep[] = plan.map((title, i) => ({ id: `s${i}`, title, status: i < at || status === "done" ? "done" : i === at ? "active" : "pending", duration: i < at ? 18_000 : undefined, startedAt: i === at ? began : undefined, notes: notes[i] }));
  const now = (text: string, id: string = crypto.randomUUID()) => { setQueue((q) => q.filter((n) => n.id !== id)); setNotes((n) => ({ ...n, [at]: [...(n[at] ?? []), { id, text, picked: "now" }] })); };
  return (
    <AgentSteering {...props} steps={steps} queue={queue} status={status} startedAt={start} onQueue={(text) => { props.onQueue?.(text); setQueue((q) => [...q, { id: crypto.randomUUID(), text }]); }}
      onInterrupt={(text, id) => { props.onInterrupt?.(text, id); now(text, id); }} onRemove={(id) => setQueue((q) => q.filter((n) => n.id !== id))} onPause={() => setStatus("paused")} onResume={() => setStatus("running")} />
  );
}
export default { component: AgentSteering, props: { title: "Migrate users table", agent: "Opus 5.5" }, skip: ["onDraftChange"], render: (p) => <Run {...p} /> } satisfies Demo;
