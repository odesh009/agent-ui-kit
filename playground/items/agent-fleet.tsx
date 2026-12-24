import { useState } from "react";
import { AgentFleet, type FleetAgent } from "../../src/components/agent-fleet";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const now = Date.now(), ago = (m: number) => now - m * 60_000;
const agents: FleetAgent[] = [
  { id: "launch", name: "Launch lead", model: "Opus 5.5", task: "Launch the new pricing page", status: "running", cost: 0.42, started: ago(14), children: [
    { id: "research", name: "Researcher", task: "Compare five competitors", status: "done", cost: 0.31, started: ago(13), ended: ago(6), tools: [<Mark key="s" name="Search" size={16} />, <Mark key="n" name="Notion" size={16} />], steps: [{ title: "Collect pricing pages", took: 84_000 }, { title: "Compare the plans", took: 192_000 }] },
    { id: "copy", name: "Writer", task: "Write the plan copy", status: "waiting", cost: 0.18, started: ago(12), ask: "Two tones fit the brand. Go with the shorter one?", steps: [{ title: "Read the brand guide", took: 12_000 }, { title: "Pick a tone", status: "waiting" }, { title: "Write three plans", status: "queued" }] },
    { id: "build", name: "Builder", task: "Build the page", status: "running", cost: 0.27, started: ago(5), steps: [{ title: "Pricing table", took: "2m" }, { title: "Checkout link", status: "running" }], children: [{ id: "a11y", name: "Accessibility check", task: "Check contrast and focus", status: "queued" }] },
  ] },
  { id: "support", name: "Support lead", model: "Sonnet 5.5", task: "Answer the open tickets", status: "running", cost: 0.12, started: ago(26), children: [
    { id: "triage", name: "Triage", task: "Sort 42 new tickets", status: "running", cost: 0.09, started: ago(20) },
    { id: "refunds", name: "Refunds", task: "Check three refund requests", status: "failed", cost: 0.04, started: ago(18), ended: ago(15), error: "Stripe refused the key. It may have expired." },
  ] },
  { id: "release", name: "Release lead", model: "Opus 5.5", task: "Ship v2.4", status: "done", cost: 0.66, started: ago(80), ended: ago(32), children: [{ id: "notes", name: "Notes", task: "Write the changelog", status: "done", cost: 0.05 }] },
];
const patch = (list: FleetAgent[], id: string, status: FleetAgent["status"]): FleetAgent[] => list.map((a) => ({ ...a, status: a.id === id ? status : a.status, children: a.children && patch(a.children, id, status) }));
function Live({ agents: initial, onResolve, ...rest }: any) {
  const [list, setList] = useState<FleetAgent[]>(initial);
  return <AgentFleet {...rest} agents={list} onResolve={(a, action) => { onResolve?.(a, action); setList((l) => patch(l, a.id, action === "approve" || action === "retry" ? "running" : "stopped")); }} />;
}
export default { component: Live, props: { agents }, skip: ["onOpenChange"] } satisfies Demo;
