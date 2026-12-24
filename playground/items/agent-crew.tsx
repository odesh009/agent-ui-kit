import { useEffect, useState } from "react";
import { AgentCrew, type CrewAgent, type CrewHandoff } from "../../src/components/agent-crew";
import type { Demo } from "../demos";

const now = Date.now();
const root: CrewAgent = {
  id: "lead", name: "Lead", model: "Claude Opus", status: "active", activity: "Assigning the patch", context: 0.29, contextLimit: 200_000, task: "Fix the checkout crash on empty carts", started: now - 312_000, cost: 0.52, tools: [{ name: "GitHub" }, { name: "Linear" }],
  children: [
    { id: "research", name: "Researcher", model: "Claude Sonnet", status: "done", activity: "Found the cause", context: 0.52, contextLimit: 200_000, started: now - 300_000, ended: now - 140_000, cost: 0.31, tools: [{ name: "Search" }, { name: "Sentry" }, { name: "GitHub" }, { name: "Docs" }, { name: "Slack" }], last: { from: "Lead", text: "Why does an empty cart crash?" }, children: [{ id: "logs", name: "Log reader", status: "idle", activity: "Idle" }] },
    { id: "coder", name: "Coder", model: "Claude Opus", status: "active", activity: "Editing cart.ts", context: 0.84, contextLimit: 200_000, started: now - 120_000, cost: 0.004, tools: [{ name: "Files" }, { name: "Shell" }], last: { from: "Lead", text: "Guard empty carts" }, children: [{ id: "lint", name: "Linter", status: "active", activity: "Checking cart.ts" }, { id: "types", name: "Type checker", status: "failed", activity: "2 errors in total.ts" }] },
    { id: "review", name: "Reviewer", model: "Claude Sonnet", status: "waiting", activity: "May I merge the pull request?", context: 0.97, contextLimit: 200_000, last: { from: "Coder", text: "The patch is ready" } },
  ],
};
const pairs = [["lead", "coder", "Guard empty carts"], ["coder", "lint", "Check cart.ts"], ["logs", "review", "The stack trace"], ["coder", "lead", "Patch is ready"]];
const patch = (n: CrewAgent, id: string, change: Partial<CrewAgent>): CrewAgent => ({ ...n, ...(n.id === id ? change : {}), children: n.children?.map((c) => patch(c, id, change)) });
function Live({ onSteer, ...rest }: any) {
  const [crew, setCrew] = useState(root);
  const [project, setProject] = useState("checkout");
  const [handoffs, setHandoffs] = useState<CrewHandoff[]>([]);
  useEffect(() => { const t = setInterval(() => setHandoffs((h) => { const [from, to, label] = pairs[h.length % 4]; return [...h, { id: `h${h.length}`, from, to, label }]; }), 2600); return () => clearInterval(t); }, []);
  return <AgentCrew {...rest} root={project === "checkout" ? crew : { ...root, children: root.children!.slice(0, 2) }} handoffs={handoffs} project={project} onProjectChange={setProject}
    onSteer={(a, action, message) => { onSteer?.(a, action, message); const to = ({ pause: "paused", stop: "idle", resume: "active", approve: "active", decline: "idle", retry: "active" } as Record<string, CrewAgent["status"]>)[action]; if (to) setCrew((c) => patch(c, a.id, { status: to })); }} />;
}
export default { component: Live, props: { projects: [{ id: "checkout", name: "Fix the checkout crash", working: 3, needsYou: 1 }, { id: "docs", name: "Docs refresh", working: 1 }] } } satisfies Demo;
