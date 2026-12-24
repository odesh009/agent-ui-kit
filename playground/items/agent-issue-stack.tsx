import { AgentIssueStack, type AgentIssue } from "../../src/components/agent-issue-stack";
import { Icon } from "../../src/lib/core";
import type { Demo } from "../demos";

const issues: AgentIssue[] = [
  { id: "auth", ref: { kind: "pr", label: "#412" }, icon: <Icon name="key" size={14} />, color: "var(--x-red)", time: "4 min ago", title: "Fix sign-up after the auth key rotation", text: "New accounts failed to create sessions once the signing key rotated. Triage found the cause and is testing the fix.", priority: "urgent", users: 12400, owner: { id: "triage", name: "Triage", working: true } },
  { id: "csv", ref: { kind: "branch", label: "feat/csv-export-for-the-billing-page" }, icon: <Icon name="file" size={14} />, color: "var(--x-amber)", time: "18 min ago", title: "Add CSV export to the billing page", text: "Finance asked for it twice. The export runs in the background and sends a link.", priority: "medium", diff: { add: 214, del: 12 }, owner: { id: "coder", name: "Coder", color: "purple", working: true } },
  { id: "node", ref: { kind: "merged", label: "#398" }, icon: <Icon name="upload" size={14} />, color: "var(--x-purple)", time: "1 h ago", title: "Upgrade to Node 24", text: "All services run on it now.", priority: "low", diff: { add: 1204, del: 986 }, owner: { id: "keeper", name: "Keeper" } },
  { id: "docs", icon: <Icon name="globe" size={14} />, color: "var(--x-blue)", time: "2 h ago", title: "Document the webhook retries", priority: "high", users: 78 },
];
export default { component: AgentIssueStack, props: { issues, label: "Issues the agents found" }, render: (p: any) => <div style={{ display: "grid", gap: 24 }}><AgentIssueStack {...p} /><AgentIssueStack {...p} variant="cycle" /></div> } satisfies Demo;
