import { useEffect, useState } from "react";
import { FlowBuilder, type FlowBuilderProps, type FlowStatus, type FlowStep } from "../../src/components/flow-builder";
import type { Demo } from "../demos";

const steps: FlowStep[] = [
  { id: "signup", kind: "trigger", icon: "webhook", title: "New signup", detail: "Webhook · user.created" },
  { id: "research", kind: "agent", title: "Research the company", detail: "Research agent", note: "Reading their website" },
  { id: "size", kind: "branch", title: "Company size", detail: "employees > 200", paths: [
    { id: "enterprise", label: "Enterprise", steps: [{ id: "notify", kind: "action", icon: "slack", title: "Tell the sales team", detail: "Slack · #sales" }, { id: "call", kind: "action", icon: "schedule", title: "Offer a call", detail: "Calendar · 30 min" }] },
    { id: "self", label: "Self-serve", steps: [{ id: "welcome", kind: "action", icon: "mail", title: "Send welcome email", detail: "Gmail · from Flo", note: "Writing a personal welcome" }] } ] },
  { id: "log", kind: "action", icon: "database", title: "Save to CRM", detail: "HubSpot · contacts" },
];
const order: Record<string, FlowStatus>[] = ["signup", "research", "size", "welcome", "log"].map((id, i, all) => ({ ...Object.fromEntries(all.slice(0, i).map((x) => [x, "done" as const])), ...(i > 2 ? { enterprise: "skipped" as const } : {}), [id]: "running" }));
order.push({ signup: "done", research: "done", size: "done", enterprise: "skipped", welcome: "done", log: "done" });

function Run(props: FlowBuilderProps) {
  const [at, setAt] = useState(-1);
  useEffect(() => { if (at < 0 || at >= order.length - 1) return; const t = setTimeout(() => setAt(at + 1), 1400); return () => clearTimeout(t); }, [at]);
  return <FlowBuilder {...props} status={order[at] ?? {}} onRun={() => { setAt(0); props.onRun?.(); }} onStop={() => { setAt(-1); props.onStop?.(); }} />;
}
export default { component: FlowBuilder, props: { name: "Onboard new signups", defaultSteps: steps, height: 520 }, render: (p) => <Run {...p} /> } satisfies Demo;
