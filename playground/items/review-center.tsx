import type { Demo } from "../demos";
import { ReviewCenter, type ReviewItem } from "../../src/components/review-center";

const ago = (minutes: number) => Date.now() - minutes * 60_000;
const items: ReviewItem[] = [
  { id: "refund-4821", title: "Refund order #4821 for Maya Chen", agent: "Support agent", model: "Sonnet 5.5", type: "Refund", risk: "high", confidence: 0.62, createdAt: ago(26), reasoning: "Her blender arrived cracked. Damaged items are covered within 30 days.",
    fields: [{ label: "Amount", value: [{ text: "$184.00", note: "Includes $20 express shipping, which the policy leaves open.", source: "Refund policy §4" }] }, { label: "Order", value: "#4821" }, { label: "To", value: "Visa on file" }],
    bodyLabel: "Reply to Maya", body: ["Hi Maya,\n\nI'm so sorry your blender arrived cracked. We've refunded the full amount and it should reach you ", { text: "within 3 days", note: "Visa refunds often take 5 to 10 days." }, ".\n\nNo need to send it back.\n\nBest,\nThe Lumen team"], sources: [{ name: "Refund policy", href: "https://example.com/refunds" }, { name: "Order #4821" }] },
  { id: "migration", title: "Drop the legacy sessions table", agent: "Database agent", model: "Opus 5.5", type: "Migration", risk: "high", confidence: 0.81, createdAt: ago(41), reasoning: "Nothing has read the table for 60 days.",
    files: [{ path: "db/migrations/0042_drop_sessions.sql", added: 3, removed: 0, diff: ["@@ -0,0 +1,3 @@\n+-- Sessions live in Redis now\n+", { text: "DROP TABLE sessions_old;", note: "There is no backup newer than Sunday." }, "\n+DROP INDEX idx_sessions_user;"] }, { path: "src/lib/session.ts", added: 2, removed: 3, diff: "@@ -14,6 +14,5 @@\n export async function getSession(id: string) {\n-  const row = await db.query(\"SELECT * FROM sessions_old\");\n-  if (row) return row;\n-  return redis.get(id);\n+  // Redis is the only store\n+  return redis.get(id);\n }" }] },
  { id: "plan", title: "Move 340 customers to the new plan", agent: "Billing agent", type: "Plan", risk: "medium", confidence: 0.74, createdAt: ago(12), reasoning: "The old plan ends on Friday.",
    steps: [{ title: "Export everyone on Starter 2024", tool: "stripe.list" }, { title: ["Switch them to ", { text: "Starter 2026", note: "This plan costs $2 more per month." }], tool: "stripe.update", detail: "In batches of 50" }, { title: "Send the notice", tool: "email.send", detail: "Template: plan-change" }] },
  { id: "clause", title: "Reword the liability clause", agent: "Contract agent", type: "Contract", risk: "low", confidence: 0.55, createdAt: ago(4), bodyLabel: "Section 9.2", body: "Liability is limited to the fees paid in the twelve months before the claim." },
];
export default { component: ReviewCenter, skip: ["onFilterChange"], props: { items, reviewed: 24 } } satisfies Demo;
