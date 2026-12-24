import { MissionControl, type MissionAgent, type MissionEvent } from "../../src/blocks/mission-control";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const now = Date.now(), min = (n: number) => now - n * 60_000, m = (name: string) => <Mark key={name} name={name} size={16} />;
const agents: MissionAgent[] = [
  { id: "support", name: "Support lead", model: "Sonnet 5.5", status: "running", task: "Answer the open tickets", started: min(29), cost: 0.21, tools: [m("Intercom")], children: [
    { id: "triage", name: "Triage", status: "running", task: "Sort 42 new tickets", started: min(20), cost: 0.09 },
    { id: "billing", name: "Billing", status: "failed", task: "Refund $240 to Acme Corp", error: "The card on file expired", started: min(24), ended: min(21), cost: 0.04, tools: [m("Stripe")] },
  ] },
  { id: "launch", name: "Launch lead", model: "Opus 5.5", status: "running", task: "Ship the pricing page", started: min(64), cost: 0.48, children: [
    { id: "writer", name: "Writer", status: "waiting", task: "Publish the plan copy", ask: "Two tones fit the brand. Go with the shorter one?", started: min(12), cost: 0.18 },
    { id: "builder", name: "Builder", status: "running", task: "Build the page", started: min(9), cost: 0.27, tools: [m("GitHub")] },
    { id: "checker", name: "Checker", status: "queued", task: "Check contrast and focus" },
  ] },
  { id: "data", name: "Data lead", model: "Haiku 5.5", status: "done", task: "Build the weekly report", started: min(190), ended: min(150), cost: 0.12, children: [{ id: "crm", name: "CRM sync", status: "waiting", task: "Merge 14 duplicate contacts", ask: "Merging can't be undone. Go ahead?", started: min(170), cost: 0.05, tools: [m("HubSpot")] }] },
];
const events: MissionEvent[] = [
  { id: "e1", agent: "support", at: min(440), kind: "done", title: "Answered 38 tickets", count: 38 }, { id: "e2", agent: "launch", at: min(360), kind: "done", title: "Drafted the launch post" },
  { id: "e3", agent: "crm", at: min(168), kind: "needs", title: "Merge 14 duplicate contacts", count: 14 }, { id: "e4", agent: "data", at: min(150), kind: "done", title: "Built the weekly report" },
  { id: "e5", agent: "billing", at: min(21), kind: "failed", title: "Refund to Acme Corp" }, { id: "e6", agent: "triage", at: min(66), kind: "done", title: "Sorted 120 tickets", count: 120 }, { id: "e7", agent: "writer", at: min(6), kind: "needs", title: "Publish the plan copy" },
];
export default { component: MissionControl, bind: { onFilterChange: "filter" }, props: { agents, events, since: min(480), filter: "all" } } satisfies Demo;
