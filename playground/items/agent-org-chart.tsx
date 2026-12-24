import { useEffect, useState } from "react";
import { AgentOrgChart, type OrgEscalation, type OrgNode } from "../../src/components/agent-org-chart";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const m = (name: string) => <Mark name={name} size={12} />, t = (...names: string[]) => names.map((name) => ({ name, logo: m(name) }));
const nodes: OrgNode[] = [
  { id: "lena", kind: "person", name: "Lena Hoffmann", role: "Head of Operations" }, { id: "noah", kind: "person", name: "Noah Bennett", role: "Support lead", parent: "lena" }, { id: "ines", kind: "person", name: "Inês Costa", role: "Finance lead", parent: "lena" },
  { id: "triage", kind: "agent", name: "Triage", model: "Haiku 5.5", logo: m("Claude"), status: "working", parent: "noah", tools: t("Linear", "Slack"), task: "Sorting 38 new tickets", color: "blue" }, { id: "refunds", kind: "agent", name: "Refunds", model: "Sonnet 5.5", logo: m("Claude"), status: "idle", parent: "noah", tools: t("Stripe"), color: "purple" },
  { id: "books", kind: "agent", name: "Bookkeeper", model: "GPT-5", logo: m("OpenAI"), status: "working", parent: "ines", tools: t("Xero", "Stripe", "Gmail", "Drive", "Slack"), color: "green" }, { id: "recon", kind: "agent", name: "Reconciler", model: "Haiku 5.5", logo: m("Claude"), status: "working", parent: "books", color: "orange" },
];
function Live(p: any) {
  const [list, setList] = useState<OrgEscalation[]>(p.escalations);
  useEffect(() => { const x = setTimeout(() => setList((l) => [...l, { id: "e2", from: "recon", label: "Two payments share one invoice" }]), 2000); return () => clearTimeout(x); }, []);
  return <AgentOrgChart {...p} escalations={list} onApprove={(e) => { p.onApprove?.(e); setList((l) => l.filter((o) => o.id !== e.id)); }} />;
}
export default { component: Live, props: { title: "Operations", nodes, escalations: [{ id: "e1", from: "refunds", label: "Refund $240 to Acme" }], onReply: () => {} } } satisfies Demo;
