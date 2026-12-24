import type { Demo } from "../demos";
import { ConflictRadar } from "../../src/components/conflict-radar";

export default {
  component: ConflictRadar,
  props: {
    agents: [{ id: "auth", name: "Auth agent", model: "auth-refactor", status: "done" }, { id: "api", name: "API agent", model: "api-v2", status: "done" }, { id: "perf", name: "Perf agent", model: "faster-login", status: "done" }],
    files: [
      { path: "src/auth/session.ts", edits: [{ agentId: "auth", lines: [12, 64], summary: "Moves the session into a signed cookie" }, { agentId: "perf", lines: [40, 58], summary: "Caches the session in memory for a minute" }] },
      { path: "src/api/routes.ts", edits: [{ agentId: "auth", lines: [8, 14], summary: "Adds a guard to every route" }, { agentId: "api", lines: [1, 90], summary: "Splits the routes by version, guards included" }] },
      { path: "src/api/errors.ts", edits: [{ agentId: "api", lines: [1, 32] }] },
      { path: "src/lib/cache.ts", edits: [{ agentId: "api", lines: [2, 9] }, { agentId: "perf", lines: [30, 71] }] },
    ],
  },
  skip: ["resolved"],
} satisfies Demo;
