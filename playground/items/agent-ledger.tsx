import { useEffect, useState } from "react";
import { AgentLedger, type LedgerEntry } from "../../src/components/agent-ledger";
import type { Demo } from "../demos";

const now = Date.now();
const entries: LedgerEntry[] = [
  { id: "flag", action: "Turned on", target: "new-pricing flag", system: "LaunchDarkly", at: now - 9 * 60_000, detail: "For 100% of visitors" },
  { id: "price", action: "Changed price", target: "Pro plan", system: "Stripe", at: now - 6 * 60_000, change: ["$29 / month", "$34 / month"] },
  { id: "deals", action: "Updated 212 deals", target: "Renewals in Q4", system: "HubSpot", at: now - 4 * 60_000, change: ["$29 per seat", "$34 per seat"], dependsOn: ["price"] },
  { id: "forecast", action: "Rewrote", target: "Q4 forecast", system: "Notion", at: now - 3 * 60_000, change: ["$1.21M", "$1.38M"], dependsOn: ["deals"] },
  { id: "email", action: "Sent email", target: "3,812 customers", system: "HubSpot", at: now - 2 * 60_000, detail: "New price and the code LAUNCH20", dependsOn: ["price"], reversible: false },
];
function Live({ entries: e0, ...p }: any) {
  const [list, setList] = useState<LedgerEntry[]>(e0);
  useEffect(() => { const t = setTimeout(() => setList((l) => [...l, { id: "post", action: "Posted in", target: "#pricing", system: "Slack", at: Date.now(), detail: "The new price is live" }]), 2000); return () => clearTimeout(t); }, []);
  return <AgentLedger {...p} entries={list} />;
}
export default { component: Live, props: { entries, agent: "Launch agent" }, render: (p: any) => <div style={{ display: "grid", gap: 16 }}><Live {...p} /><AgentLedger {...p} pointAt="price" title="Pointed at" /><AgentLedger {...p} defaultUndone={["price", "deals", "forecast"]} title="Undone" /></div> } satisfies Demo;
