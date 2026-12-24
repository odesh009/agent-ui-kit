import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { CommitTrail, type TrailCommit } from "../../src/components/commit-trail";

const claude = { name: "Claude", agent: true }, now = Date.now(), H = 3_600_000;
const commits: TrailCommit[] = [
  { id: "c91d0b3e", message: "Retry failed webhooks in `queue.ts`", author: claude, kind: "feat", files: 3, added: 64, removed: 12, time: now },
  { id: "a41c7e2b", message: "Release 3.1", author: { name: "Mara Lind" }, time: now - 26 * 60_000, tag: "v3.1", kind: "release" },
  { id: "9be20f11", message: "Merge `invoice-pdf` into `main`", author: { name: "Tomás Reyes" }, time: now - 3 * H, commits: [{ id: "d7a90c4e", message: "Render line items as a PDF table", author: claude, added: 286, removed: 22, kind: "feat", time: now - 4 * H }, { id: "53f1b8a0", message: "Embed fonts in invoice exports", author: { name: "Tomás Reyes" }, coAuthor: claude, kind: "fix", time: now - 6 * H, body: "Preview showed boxes in place of ł and ő." }] },
  { id: "e02c6d97", message: "Fix rounding in `proration.ts`", author: { name: "Kai Brandt" }, coAuthor: claude, kind: "fix", files: 2, added: 18, removed: 9, time: now - 50 * H, body: "Half cents now round to even, as the ledger does." },
  { id: "77aa01fd", message: "Split the ledger from the billing service", author: claude, kind: "refactor", time: now - 200 * H },
];
function Run(props: any) {
  const [pending, setPending] = useState(true);
  useEffect(() => { const t = setInterval(() => setPending((p) => !p), 5000); return () => clearInterval(t); }, []);
  return <CommitTrail {...props} commits={commits.map((c, i) => (i ? c : { ...c, pending }))} />;
}
export default { component: CommitTrail, props: { branches: ["main", "invoice-pdf"], defaultExpanded: ["9be20f11"], hasMore: true, refs: { "queue.ts": "src/webhooks/queue.ts", "invoice-pdf": "2 commits, merged by Tomás Reyes" } }, skip: ["branch", "open", "expanded"], render: (p) => <Run {...p} /> } satisfies Demo;
