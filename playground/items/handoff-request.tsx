import { HandoffRequest } from "../../src/components/handoff-request";
import type { Demo } from "../demos";

const wait = () => new Promise((r) => setTimeout(r, 1100));
export default { component: HandoffRequest, props: { customer: "Tyler Brooks", topic: "Billing", ticket: 2846, channel: "Live chat", waitingSince: Date.now() - 187_000, agents: [{ id: "claude", name: "Claude" }, { id: "triage", name: "Triage" }, { id: "refunds", name: "Refund agent" }, { id: "kb", name: "Help center" }, { id: "qa", name: "Reviewer" }] },
  render: (p) => <HandoffRequest {...p} onTakeOver={() => { p.onTakeOver?.(); return wait(); }} onHandBack={() => { p.onHandBack?.(); return wait(); }} /> } satisfies Demo;
