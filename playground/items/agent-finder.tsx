import { AgentFinder, type FinderAgent } from "../../src/components/agent-finder";
import type { Demo } from "../demos";

const agents: FinderAgent[] = [
  { id: "planner", name: "Planner", status: "running", progress: 0.6, model: "Claude Opus 5.5", task: "Ship v2.4", tokens: 48210, cost: 1.42, updated: "Now",
    children: [
      { id: "researcher", name: "Researcher", status: "done", model: "Claude Sonnet 5.5", tokens: 21400, updated: "09:12", files: [
        { id: "search", name: "search_code.json", tool: "github.search_code", size: "18 KB", duration: "1.2 s", updated: "Today, 09:04", request: '{ "q": "round( path:billing/" }', response: '{\n  "total_count": 14,\n  "items": ["billing/total.ts", "billing/tax.ts"]\n}' },
        { id: "login", name: "staging-login.log", tool: "shell.run", size: "2 KB", duration: "8 s", updated: "Today, 09:07", failed: true, request: '{ "cmd": "npm run login:staging" }', response: "Error: the session expired" },
      ] },
      { id: "writer", name: "Writer", status: "waiting", model: "Claude Sonnet 5.5", tokens: 9100, updated: "09:15", children: [{ id: "proof", name: "Proofreader", status: "idle" }] },
    ],
    files: [{ id: "plan", name: "release-plan.md", tool: "files.write", size: "4 KB", updated: "Today, 08:55", request: '{ "path": "release-plan.md" }', response: "Written" }] },
  { id: "tester", name: "Release tester", status: "failed", model: "Claude Haiku 4.5", task: "Run the full suite", tokens: 240_000, cost: 0.31, updated: "09:10" },
  { id: "deploy", name: "Deploy agent", status: "running", model: "Claude Sonnet 5.5", task: "Roll out to 5%", updated: "Now" },
  { id: "notes", name: "Changelog and announcement", status: "done", model: "Claude Haiku 4.5", tokens: 5200, updated: "08:58" },
  { id: "spare", name: "Spare", status: "idle" },
];
export default { component: AgentFinder, props: { title: "Launch v2.4", subtitle: "Started today, 08:52", agents } } satisfies Demo;
