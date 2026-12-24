import { useEffect, useState } from "react";
import { AgentGroup, type GroupAgent, type GroupMessage } from "../../src/components/agent-group";
import type { Demo } from "../demos";

const agents: GroupAgent[] = [
  { id: "prices", name: "Price watcher", task: "Pull competitor prices", state: "done" },
  { id: "names", name: "Name checker", task: "Check the plan names", state: "working" },
  { id: "toggle", name: "Frontend", task: "Wire the yearly toggle", state: "queued" },
  { id: "copy", name: "Copywriter", task: "Shorten the plan copy", state: "queued" },
];
const message: GroupMessage = { from: "prices", to: "lead", text: "Done, 14 prices, 3 changed this week" };
function Live(props: any) {
  const [step, setStep] = useState(0);
  useEffect(() => { const t = setInterval(() => setStep((s) => (s + 1) % 4), 3000); return () => clearInterval(t); }, []);
  const list = agents.map((a, i): GroupAgent => ({ ...a, state: i <= step ? "done" : i === step + 1 ? "working" : "queued" }));
  const last: GroupMessage = step ? { from: agents[step].id, to: "lead", text: ["", "All names are free to use", "The toggle works, tests pass", "Copy is 40% shorter"][step] } : message;
  return <div style={{ display: "grid", gap: 16, justifyItems: "start" }}><AgentGroup {...props} agents={list} message={last} /><AgentGroup {...props} agents={list} message={last} defaultOpen={false} /></div>;
}
export default { component: Live, props: { title: "Pricing launch", lead: { id: "lead", name: "Launch lead", color: "blue" }, defaultOpen: true } } satisfies Demo;
