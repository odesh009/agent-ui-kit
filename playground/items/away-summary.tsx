import { useState } from "react";
import type { Demo } from "../demos";
import { AwaySummary, type AwayItem } from "../../src/components/away-summary";

const start: AwayItem[] = [
  { id: "auth", title: "Auth refactor", kind: "done", detail: "Opened PR #482" },
  { id: "ingest", title: "Ingest pipeline", kind: "needs-you", detail: "Waiting on: Which queue - Kafka or SQS?" },
  { id: "billing", title: "Billing sync", kind: "failed", detail: "Failed: rate limit on Stripe" },
  { id: "docs", title: "API docs", kind: "done", detail: "Rewrote 14 pages", action: false },
  { id: "deps", title: "Dependency updates", kind: "done", detail: "Merged 9 of 9" },
  { id: "flaky", title: "Flaky checkout test", kind: "done", detail: "Found the race, opened PR #485" },
];
function Run(props: any) {
  const [items, setItems] = useState(start);
  const act = async (id: string, item: AwayItem) => {
    props.onAction?.(id, item);
    if (item.kind === "done") return;
    await new Promise((r) => setTimeout(r, 1200));
    setItems((l) => l.map((x) => (x.id === id ? { ...x, kind: "done", detail: item.kind === "failed" ? "Synced 1,204 invoices" : "SQS, as in the other services" } : x)));
  };
  return <AwaySummary {...props} items={items} onAction={act} />;
}
export default { component: AwaySummary, props: { since: Date.now() - 134 * 60_000 }, skip: ["onCollapsedChange"], render: (p) => <Run {...p} /> } satisfies Demo;
