import type { Demo } from "../demos";
import { CriticalPath } from "../../src/components/critical-path";

export default {
  component: CriticalPath,
  props: {
    title: "Ship v2.4",
    lanes: [{ id: "planner", name: "Planner", model: "Large model" }, { id: "coder", name: "Coder", model: "Large model" }, { id: "docs", name: "Writer", model: "Fast model" }, { id: "tests", name: "Test runner", model: "Fast model" }],
    spans: [
      { id: "plan", name: "Plan the release", lane: "planner", kind: "llm", start: 0, duration: 9200 },
      { id: "fix", name: "Write the fix", lane: "coder", kind: "llm", start: 9800, duration: 34500, deps: ["plan"], detail: "Three files in the billing service" },
      { id: "search", name: "Search the changelog", lane: "docs", kind: "tool", start: 10200, duration: 7400, deps: ["plan"] },
      { id: "notes", name: "Draft the notes", lane: "docs", kind: "llm", start: 18000, duration: 21000, deps: ["search"] },
      { id: "lint", name: "Lint", lane: "tests", kind: "tool", start: 12000, duration: 6100, deps: ["plan"], failed: true },
      { id: "tests", name: "Run the tests", lane: "tests", kind: "tool", start: 45000, duration: 24800, deps: ["fix"] },
      { id: "ship", name: "Release", lane: "planner", kind: "agent", start: 70000, duration: 8200, deps: ["tests", "notes"] },
    ],
  },
} satisfies Demo;
