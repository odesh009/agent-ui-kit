import type { Demo } from "../demos";
import { ApprovalCard } from "../../src/components/approval-card";

const props = {
  title: "Send campaign email", description: "October product update · Newsletter", risk: "medium", label: "Step 4 · gmail.send", expiresIn: 60, actions: "card",
  details: [{ label: "To", value: "Customers - EU (42)" }, { label: "Subject", value: "What's new in October" }, { label: "Send", value: "Today, 9:00 AM" }],
};
const later = () => new Promise((done) => setTimeout(done, 1200));
export default {
  component: ApprovalCard, props,
  render: (p) => (
    <div style={{ display: "grid", gap: 12 }}>
      <ApprovalCard {...p} onApprove={(o) => { p.onApprove?.(o); return later(); }} />
      <ApprovalCard {...p} label={undefined} title="Delete the staging database" description="postgres · eu-west-1" risk="high" actions="tray" details={undefined} expiresIn={undefined} onEdit={undefined}><code style={{ fontSize: 12 }}>drop database shop_staging;</code></ApprovalCard>
      <ApprovalCard title="Post to #launch" defaultStatus="approved" />
    </div>
  ),
} satisfies Demo;
