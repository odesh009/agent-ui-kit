import { AgentRecap, type RecapEvent } from "../../src/components/agent-recap";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const m = (name: string) => <Mark name={name} size={14} />;
const events: RecapEvent[] = [
  { id: "tickets", kind: "done", at: "2026-10-29T19:05", title: "Answered support tickets", count: 38, logo: m("Intercom"), detail: "36 closed, 2 waiting on the customer" }, { id: "blog", kind: "done", at: "2026-10-29T21:40", title: "Drafted the launch post", logo: m("Notion"), detail: "1,140 words" },
  { id: "contract", kind: "needs", at: "2026-10-29T23:20", title: "Send the contract to Globex", detail: "Two clauses changed", action: "Send", doneLabel: "Sent", logo: m("Gmail") }, { id: "refund", kind: "needs", at: "2026-10-30T02:14", title: "Refund $240 to Acme Corp", detail: "Over the $200 auto-approve limit", action: "Approve", doneLabel: "Approved", logo: m("Stripe") },
  { id: "sync", kind: "failed", at: "2026-10-30T03:02", title: "Contact sync to the CRM", detail: "Token expired after 1,284 of 3,900 contacts", logo: m("HubSpot") }, { id: "deps", kind: "done", at: "2026-10-30T04:30", title: "Merged dependency updates", count: 6, logo: m("GitHub") }, { id: "report", kind: "done", at: "2026-10-30T06:10", title: "Built the weekly report" },
];
export default { component: AgentRecap, props: { events, since: "2026-10-29T18:30", until: "2026-10-30T08:00", onAction: () => new Promise((r) => setTimeout(r, 900)), onUndo: () => {}, onRedo: () => {} }, skip: ["onAction"] } satisfies Demo;
