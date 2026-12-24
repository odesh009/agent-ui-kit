import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { ContextRelay, type RelayInstance, type RelayTask } from "../../src/components/context-relay";

const work: Omit<RelayTask, "owner" | "status">[] = [
  { id: "t1", title: "Read the pricing pages", source: "notion.com/pricing", kind: "web", tokens: 58_000, tags: ["Pricing"] },
  { id: "t2", title: "Summarize 14 reviews", source: "g2.com · 14 pages", kind: "reviews", tokens: 91_000 },
  { id: "t3", title: "Compare seat prices", source: "From the notes", kind: "table", tokens: 22_000, tags: [{ label: "Table", color: "teal" }] },
  { id: "t4", title: "Write the summary for Mia", source: "report.md", kind: "file", tokens: 12_000 },
];
// 0-1 work, 2 hands off, 3-4 the new one works, 5 done
function Run(props: any) {
  const [step, setStep] = useState(0);
  useEffect(() => { const t = setInterval(() => setStep((s) => (s + 1) % 6), 2600); return () => clearInterval(t); }, []);
  const passed = step >= 3, done = step >= 5 ? 4 : step >= 4 ? 3 : Math.min(step, 2);
  const tasks: RelayTask[] = work.map((t, i) => ({ ...t, owner: passed && i > 1 ? "r2" : "r1", status: i < done ? "done" : i === done && step !== 2 ? "working" : "queued" }));
  const instances: RelayInstance[] = [
    { id: "r1", name: "Researcher #1", model: "Fast model", status: passed ? "retired" : step === 2 ? "handing-off" : "working", activity: passed ? "Context full - handed off" : step === 2 ? "Writing the handoff note" : work[step].title, used: [25_000, 83_000, 174_000, 174_000, 174_000, 174_000][step], limit: 200_000 },
    ...(passed ? [{ id: "r2", name: "Researcher #2", model: "Fast model", status: step === 5 ? "done" as const : "working" as const, activity: step === 5 ? "Report sent" : work[step - 1].title, used: [3_100, 25_000, 37_000][step - 3], limit: 200_000 }] : []),
  ];
  return <ContextRelay {...props} instances={instances} tasks={tasks} handoffs={passed ? [{ from: "r1", to: "r2", tokens: 3_100, summary: "Notion $10-15 a seat, reviews: pricing clear, SSO only on top plans. Next: compare seats." }] : []} />;
}
export default { component: ContextRelay, props: { title: "Competitor report", slots: 2 }, render: (p) => <Run {...p} /> } satisfies Demo;
