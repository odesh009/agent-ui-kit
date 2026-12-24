import { RunInspector } from "../../src/blocks/run-inspector";
import type { Demo } from "../demos";

export default {
  component: RunInspector,
  bind: { onSelectedChange: "selected", onCallChange: "call" },
  props: {
    selected: null,
    call: "tests",
    run: {
      id: "main", name: "Orchestrator", kind: "agent", status: "running", start: 0, model: "Opus 5.5", task: "Launch the new pricing page by Friday",
      children: [
        { id: "plan", name: "Plan the launch", kind: "llm", status: "done", start: 200, end: 7100, model: "Opus 5.5", tokensIn: 6200, tokensOut: 900, cost: 0.03, output: "Research prices, write the copy, build the page, test the checkout." },
        { id: "research", name: "Researcher", kind: "agent", status: "done", start: 7300, end: 24800, model: "Haiku 5", task: "Compare per-seat prices of five rivals", children: [
          { id: "search", name: "Search the web", kind: "tool", status: "done", start: 7600, end: 11200, tool: "web_search", args: { query: "per-seat pricing 2026" }, result: { pages: 24 } },
          { id: "read", name: "Read 5 pages", kind: "tool", status: "done", start: 11300, end: 17400, tool: "fetch" },
          { id: "sum", name: "Write the comparison", kind: "llm", status: "done", start: 17500, end: 24700, tokensIn: 18400, tokensOut: 1200, cost: 0.05 },
        ] },
        { id: "coder", name: "Coder", kind: "agent", status: "running", start: 12400, model: "Sonnet 5.5", task: "Build the page and wire up the checkout", children: [
          { id: "write", name: "Write the plan cards", kind: "llm", status: "done", start: 12600, end: 21000, tokensIn: 9800, tokensOut: 3100, cost: 0.08 },
          { id: "tests", name: "Run checkout tests", kind: "tool", status: "failed", start: 21200, end: 29600, tool: "run_tests", args: { command: "pnpm test checkout" }, error: "2 of 14 checkout tests fail: the yearly total is off by one cent" },
          { id: "fix", name: "Fix the rounding", kind: "llm", status: "running", start: 30000, model: "Sonnet 5.5", tokensIn: 11200, cost: 0.02 },
          { id: "checker", name: "Style checker", kind: "agent", status: "queued", start: 30000, task: "Check colors and spacing" },
        ] },
        { id: "writer", name: "Writer", kind: "agent", status: "running", start: 25000, model: "Opus 5.5", task: "Draft the copy for three plans", children: [{ id: "draft", name: "Draft the headlines", kind: "llm", status: "running", start: 25200, tokensIn: 5100, cost: 0.02 }] },
      ],
    },
    supervisor: { id: "guard", name: "Reviewer", kind: "agent", status: "running", start: 500, model: "Opus 5.5", task: "Stops the run if the budget passes $5", children: [{ id: "budget", name: "Check the budget", kind: "tool", status: "done", start: 20000, end: 20400, tool: "budget" }] },
  },
} satisfies Demo;
