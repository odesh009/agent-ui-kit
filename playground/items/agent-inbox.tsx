import { AgentInbox, type AgentTask } from "../../src/components/agent-inbox";
import type { Demo } from "../demos";

const now = Date.now();
const tasks: AgentTask[] = [
  { id: "migrate", title: "Migrate users table", description: "Split users into accounts and profiles. The dry run on staging passed.", agent: "Opus 5.5", status: "waiting", startedAt: now - 6 * 60_000, tools: 14, sources: 9, steps: [{ label: "Dry run on staging, no errors", time: "2m ago" }, { label: "Wants to run it on production", time: "1m ago" }] },
  { id: "invoices", title: "Match September invoices", description: "Stopped at 212 of 340, the bank export has a new column.", agent: "Haiku 5.5", status: "failed", elapsed: 95_000, tools: 6, steps: [{ label: "Read the bank export", time: "9m ago" }, { label: "Column amount_eur not found", time: "8m ago" }] },
  { id: "notes", title: "Release notes v2.4", description: "Collects merged pull requests and writes a draft.", agent: "Sonnet 5.5", status: "running", startedAt: now - 80_000, tools: 8, steps: [{ label: "Read 31 pull requests" }, { label: "Writing the draft" }] },
  { id: "rivals", title: "Compare onboarding flows", agent: "Opus 5.5", status: "running", startedAt: now - 640_000, sources: 22 },
  { id: "digest", title: "Weekly metrics digest", description: "Sent to the team channel at 9:00.", agent: "Haiku 5.5", status: "done", elapsed: 252_000, sources: 4 },
];
export default { component: AgentInbox, props: { tasks }, skip: ["onApprove", "onReject", "onRetry"] } satisfies Demo;
