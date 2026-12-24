import type { Demo } from "../demos";
import { RepoMap } from "../../src/components/repo-map";

export default {
  component: RepoMap,
  props: {
    title: "acme/web", branch: "feat/token-refresh", depth: 2,
    files: [
      { path: "src/lib/auth.ts", lines: 320, edits: [{ agent: "auth", added: 64, removed: 12 }] },
      { path: "src/lib/session.ts", lines: 240, edits: [{ agent: "auth", added: 18, removed: 4 }] },
      { path: "src/lib/http.ts", lines: 180 },
      { path: "src/lib/cache.ts", lines: 90 },
      { path: "src/components/LoginForm.tsx", lines: 210, edits: [{ agent: "ui", added: 31, removed: 9 }] },
      { path: "src/components/Header.tsx", lines: 140 },
      { path: "src/components/Settings.tsx", lines: 380 },
      { path: "src/components/Avatar.tsx", lines: 60 },
      { path: "src/routes/login.tsx", lines: 120, edits: [{ agent: "ui", added: 8, removed: 2 }] },
      { path: "src/routes/account.tsx", lines: 190 },
      { path: "tests/auth.test.ts", lines: 230, edits: [{ agent: "tests", added: 52 }] },
      { path: "tests/session.test.ts", lines: 160 },
      { path: "docs/auth.md", lines: 130 },
      { path: "package.json", lines: 70 },
    ],
    agents: [
      { id: "auth", name: "Auth agent", file: "src/lib/session.ts", action: "edit", task: "Adding token refresh" },
      { id: "ui", name: "UI agent", file: "src/lib/session.ts", action: "edit", task: "Showing the expiry" },
      { id: "tests", name: "Test agent", file: "tests/session.test.ts", action: "read" },
      { id: "docs", name: "Docs agent", file: "docs/auth.md", task: "Describing the new flow" },
    ],
  },
} satisfies Demo;
