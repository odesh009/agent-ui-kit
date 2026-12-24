import { useEffect, useState } from "react";
import { AgentRouter, type RouterAgent, type RouterRequest } from "../../src/components/agent-router";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const claude = <Mark name="Claude" size={12} />;
const router: RouterAgent = { id: "router", name: "Router", model: "Haiku 5.5", modelLogo: claude };
const agents: RouterAgent[] = [{ id: "billing", name: "Billing", model: "Sonnet 5.5", modelLogo: claude, status: "active", activity: "Refunding order #4821", load: 0.65, queue: 2 }, { id: "tech", name: "Tech support", model: "Sonnet 5.5", modelLogo: claude, load: 0.3 }, { id: "sales", name: "Sales", model: "GPT-5", load: 0.1 }, { id: "human", name: "Support lead", human: true }];
const requests: RouterRequest[] = [
  { id: "r5", title: "Webhook fails with 401", from: "dev@globex.com", channel: "slack", preview: "Since this morning every webhook…", status: "new", tags: ["API"], to: "tech", confidence: 0.91, scores: { tech: 0.91, billing: 0.05, sales: 0.04 }, reason: "An API error" },
  { id: "r4", title: "Quote for 80 seats", from: "kit@fox.studio", channel: "chat", preview: "We'd like to move the whole team", status: "new", to: "sales", confidence: 0.88, scores: { sales: 0.88, billing: 0.31, tech: 0.02 }, reason: "Asks for a price", tags: [{ label: "Hot lead", color: "orange" }] },
  { id: "r3", title: "I want to cancel and sue", from: "ann@contoso.com", channel: "call", preview: "This is the third time…", status: "escalated", to: "human", confidence: 0.42, scores: { billing: 0.42, tech: 0.2, sales: 0.1 }, reason: "Legal threat, and no agent is sure enough" },
  { id: "r1", title: "Refund for order #4821", from: "maria@northwind.io", channel: "email", preview: "I was charged twice for the same order", status: "routed", to: "billing", confidence: 0.94, scores: { billing: 0.94, tech: 0.12, sales: 0.03 }, reason: "A double charge", tags: ["Refund", { label: "VIP", color: "purple" }] }, { id: "r0", title: "App crashes on login", from: "sam@initech.com", channel: "ticket", status: "routed", to: "tech", confidence: 0.97, scores: { tech: 0.97 } },
];
function Live(p: any) {
  const [list, setList] = useState<RouterRequest[]>(p.requests);
  useEffect(() => { const t = setInterval(() => setList((l) => { const i = l.findIndex((r) => r.status === "routing"), k = i >= 0 ? i : l.map((r) => r.status).lastIndexOf("new"); return k < 0 ? l : l.map((r, n) => (n === k ? { ...r, status: r.status === "new" ? "routing" : "routed" } : r)); }), 2200); return () => clearInterval(t); }, []);
  return <AgentRouter {...p} requests={list.map((r) => (r.status === "new" || r.status === "routing" ? { ...r, confidence: undefined } : r))} onReroute={(r, to) => { p.onReroute?.(r, to); setList((l) => l.map((x) => (x.id === r.id ? { ...x, to, status: to === "human" ? "escalated" : "routed" } : x))); }} />;
}
export default { component: Live, props: { title: "Support inbox", router, agents, requests }, render: (p: any) => <div style={{ display: "grid", gap: 28 }}><Live {...p} /><Live {...p} layout="columns" title={undefined} /></div> } satisfies Demo;
