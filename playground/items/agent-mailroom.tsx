import { useEffect, useState } from "react";
import { AgentMailroom, type MailroomMail, type MailroomTeam } from "../../src/components/agent-mailroom";
import type { Demo } from "../demos";

const teams: MailroomTeam[] = [
  { id: "billing", name: "Billing", count: 9, agents: [{ id: "refunds", name: "Refunds" }, { id: "invoices", name: "Invoices" }] },
  { id: "support", name: "Support", count: 14, agents: [{ id: "access", name: "Account access" }, { id: "bugs", name: "Bug triage" }] }, { id: "sales", name: "Sales", agents: [{ id: "quotes", name: "Quotes" }] },
];
const mail: MailroomMail[] = [
  { id: "m0", from: "Ben Ito", subject: "Invoice has the wrong VAT number", source: { label: "Gmail" }, at: "6m", state: "routed", to: "invoices", why: "invoice data" },
  { id: "m1", from: "Lena Park", subject: "Charged twice for March", source: { label: "Stripe" }, at: "4m", state: "routed", to: "refunds", why: "double charge", body: "My card was charged twice on March 3rd.\nCan you send one of the two back?" },
  { id: "m4", from: "Aisha Khan", subject: "Legal review of the new terms", source: { label: "Gmail" }, at: "3m", state: "routed", to: "you", why: "no team handles contracts" },
  { id: "m2", from: "Tomás Ruiz", subject: "Reset link never arrives", source: { label: "Intercom" }, at: "1m", state: "reading", to: "access", why: "can't sign in" },
  { id: "m3", from: "Dana Okafor", subject: "Can we pause instead of cancel?", source: { label: "Intercom" }, at: "now", state: "new", to: "refunds" }, { id: "m5", from: "Kit Fox", subject: "Quote for 80 seats", source: { label: "Slack" }, at: "now", to: "quotes" }, { id: "m6", from: "Mia Lund", subject: "Export stuck at 99%", at: "now", to: "bugs" }, { id: "m7", from: "Raj Patel", subject: "App crashes on launch", at: "now", to: "bugs" },
];
const NEXT = { new: "reading", reading: "routing", routing: "routed" } as const;
function Live(p: any) {
  const [list, setList] = useState<MailroomMail[]>(p.mail);
  useEffect(() => { const t = setInterval(() => setList((l) => { const i = Math.max(l.findIndex((m) => m.state === "reading" || m.state === "routing"), l.some((m) => m.state === "reading" || m.state === "routing") ? 0 : l.findIndex((m) => !m.state || m.state === "new")); return i < 0 ? l : l.map((m, k) => (k === i ? { ...m, state: NEXT[(m.state ?? "new") as keyof typeof NEXT] } : m)); }), 1500); return () => clearInterval(t); }, []);
  return <AgentMailroom {...p} mail={list} />;
}
export default { component: Live, props: { mail, teams } } satisfies Demo;
