import type { Demo } from "../demos";
import { RewindBranches } from "../../src/components/rewind-branches";

export default {
  component: RewindBranches,
  props: {
    title: "Migrate billing to Stripe v2", agentId: "migrator", speed: 5, contextLimit: 120_000,
    branches: [
      { id: "main", name: "Attempt 1", base: 9000, tasks: [{ id: "read", label: "Read schema", tool: "Postgres", start: 0, end: 7, tokens: 18000 }, { id: "write", label: "Write migration", start: 7, end: 15, tokens: 12000 }, { id: "drop", label: "Drop old table", start: 15, end: 22, failed: true, tokens: 17000 }], checkpoints: [{ id: "read", at: 7, label: "Schema read" }, { id: "written", at: 15, label: "Migration written" }], result: { ok: false, label: "12 tests fail" } },
      { id: "retry", name: "Attempt 2", parent: "main", checkpoint: "written", tasks: [{ id: "backfill", label: "Add backfill", start: 15, end: 22, tokens: 8000 }, { id: "lock", label: "Lock table", start: 22, end: 27, failed: true, tokens: 9000 }], checkpoints: [{ id: "filled", at: 22, label: "Backfill ready" }], result: { ok: false, label: "Lock timed out" } },
      { id: "last", name: "Attempt 3", parent: "retry", checkpoint: "filled", tasks: [{ id: "batch", label: "Copy in batches", start: 22, end: 30, tokens: 11000 }, { id: "test", label: "Run tests", start: 30, end: 36, tokens: 12000 }], result: { ok: true, label: "Tests pass" } },
    ],
  },
} satisfies Demo;
