import { useEffect, useState } from "react";
import { AgentGraph, type GraphCall, type GraphNode } from "../../src/components/agent-graph";
import type { Demo } from "../demos";

const nodes: GraphNode[] = [
  { id: "lead", kind: "agent", name: "Orchestrator", detail: "Opus 5.5", status: "working", lead: true, doing: "Splitting the research", cost: 0.42 },
  { id: "research", kind: "agent", name: "Researcher", detail: "Sonnet 5.5", status: "working", doing: "Comparing pricing pages", cost: 0.12 },
  { id: "coder", kind: "agent", name: "Coder", detail: "Opus 5.5", status: "waiting", doing: "May I push to main?", cost: 0.31 },
  { id: "tester", kind: "agent", name: "Tester", detail: "Haiku 5.5", status: "error", doing: "The browser did not start", cost: 0.02 },
  { id: "you", kind: "user", name: "You" }, { id: "web", kind: "tool", name: "Web search", short: "Search" }, { id: "notion", kind: "tool", name: "Notion" }, { id: "github", kind: "tool", name: "GitHub" }, { id: "shell", kind: "tool", name: "Shell" }, { id: "browser", kind: "tool", name: "Browser" }, { id: "db", kind: "tool", name: "Warehouse", short: "Data" },
];
const edges: [string, string][] = [["you", "lead"], ["lead", "research"], ["lead", "coder"], ["lead", "tester"], ["research", "web"], ["research", "notion"], ["research", "db"], ["coder", "github"], ["coder", "shell"], ["tester", "browser"]];
const script: [string, string, string][] = [["research", "web", "pricing linear.app"], ["lead", "coder", "Fix the build"], ["coder", "github", "Open a pull request"], ["tester", "browser", "Open the page"], ["you", "lead", "Any news?"], ["research", "db", "Weekly signups"]];
function Live(props: any) {
  const [calls, setCalls] = useState<GraphCall[]>([]);
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => { const [from, to, label] = script[n % 6], id = `c${n++}`; setCalls((l) => [...l.slice(-30), { id, from, to, label, at: Date.now(), status: "pending" }]); setTimeout(() => setCalls((l) => l.map((c) => (c.id === id ? { ...c, status: to === "browser" ? "error" : "ok", ms: 820 } : c))), 1200); }, 1500);
    return () => clearInterval(t);
  }, []);
  return <AgentGraph {...props} calls={calls} />;
}
export default { component: Live, props: { nodes, edges } } satisfies Demo;
