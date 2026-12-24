import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { AgentTaskQueue, type QueueJob } from "../../src/components/agent-task-queue";
import { Icon } from "../../src/lib/core";

const jobs: QueueJob[] = [
  { id: "refund", title: "Refund order #4821", text: "The parcel came back damaged. Check the return photos, refund $84.20 to the card and tell Arjun when it lands.", icon: <Icon name="refresh" />, eta: 12, tools: 4 },
  { id: "late", title: "Reply about a late delivery", text: "Maya's order is three days late. Look up the carrier scan and answer with a new date and a 10% code.", icon: <Icon name="pencil" />, eta: 9, tools: 2 },
  { id: "address", title: "Update a shipping address", text: "Move order #4830 to the office before the label prints at 4 PM.", icon: <Icon name="home" />, eta: 8, tools: 1 },
  { id: "invoice", title: "Send the VAT invoice", text: "Northwind needs the September invoice with their VAT number on it.", icon: <Icon name="file" />, eta: 14, tools: 3 },
];
/** Works through the jobs and starts over */
function Run(props: any) {
  const [queue, setQueue] = useState(jobs);
  const [elapsed, setElapsed] = useState(4);
  const [done, setDone] = useState(9);
  const [held, setHeld] = useState(false);
  const eta = queue[0]?.eta ?? 1;
  useEffect(() => {
    if (held || !queue.length) return;
    const timer = setTimeout(() => {
      if (elapsed < eta) return setElapsed(elapsed + 1);
      setQueue((q) => [...q.slice(1), { ...q[0], id: `${q[0].id.split("~")[0]}~${done}` }]); setDone(done + 1); setElapsed(0);
    }, 1000);
    return () => clearTimeout(timer);
  }, [held, elapsed, eta, queue, done]);
  return <AgentTaskQueue {...props} jobs={queue} elapsed={elapsed} progress={elapsed / eta} done={done} onJobsChange={(j) => { props.onJobsChange?.(j); setQueue(j); }} onHoldChange={(h) => { props.onHoldChange?.(h); setHeld(h); }} />;
}
export default { component: AgentTaskQueue, props: { agent: { id: "lumen", name: "Lumen" } }, render: (p) => <Run {...p} /> } satisfies Demo;
