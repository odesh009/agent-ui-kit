import { AgentFlameGraph, type FlameNode } from "../../src/components/agent-flame-graph";
import type { Demo } from "../demos";

const llm = (id: string, start: number, end: number | undefined, tokens: number, cost: number, detail: string, children?: FlameNode[]): FlameNode => ({ id, name: "claude-sonnet-4.5", kind: "llm", model: "claude-sonnet-4.5", start, end, tokens, cost, detail, children });
const tool = (id: string, name: string, start: number, end: number, rest: Partial<FlameNode> = {}): FlameNode => ({ id, name, kind: "tool", tool: name.split(".")[0], start, end, ...rest });
const root: FlameNode = {
  id: "orchestrator", name: "Orchestrator", kind: "agent", model: "claude-opus-4.5", start: 0,
  children: [
    llm("o1", 500, 9000, 8200, 0.31, "Plan the release"),
    { id: "research", name: "Researcher", kind: "agent", start: 9500, end: 51_000, children: [
      llm("r1", 10_000, 30_000, 41_000, 0.44, "Find every place that rounds money", [tool("r1a", "github.search_code", 12_000, 19_000), tool("r1b", "github.get_file", 20_000, 26_500)]),
      llm("r2", 31_000, 50_000, 22_000, 0.21, "Summarize the findings", [tool("r2a", "docs.read", 33_000, 37_000)]),
    ] },
    { id: "coder", name: "Coder", kind: "agent", start: 52_500, end: 123_500, children: [
      llm("c1", 53_000, 71_000, 30_900, 0.58, "Write the patch for 9 files", [tool("c1a", "github.get_file", 55_000, 57_400), tool("c1b", "files.write", 60_000, 69_000)]),
      tool("t1", "shell.run", 73_000, 88_000, { status: "failed", error: "3 tests failed", detail: "npm test" }),
      llm("c2", 89_000, 104_000, 18_400, 0.36, "Fix the rounding in tax.ts"),
      tool("t2", "shell.run", 105_000, 122_000, { detail: "npm test" }),
    ] },
    { id: "writer", name: "Writer", kind: "agent", start: 124_000, children: [llm("w1", 125_000, undefined, 5200, 0.06, "Write the release notes")] },
  ],
};
export default { component: AgentFlameGraph, props: { title: "Ship v2.4", root, now: 148_000 } } satisfies Demo;
