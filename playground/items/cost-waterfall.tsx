import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { CostWaterfall, type CostStep } from "../../src/components/cost-waterfall";

const steps = (t: number): CostStep[] => [
  { id: "plan", name: "Plan the report", kind: "llm", status: "done", model: "Large model", tokensIn: 4120, tokensOut: 960, cost: 0.044, duration: 3000, input: "Write a report on LLM API prices…", output: "1. Research  2. Write  3. Review" },
  { id: "research", name: "Researcher", kind: "agent", status: "done", model: "Fast model", duration: 18500, input: "Find current prices per million tokens", children: [
    { id: "s1", name: "web_search", kind: "tool", status: "done", detail: "API prices 2026", cost: 0.01, duration: 1300, input: '{ "query": "LLM API pricing 2026" }', output: "10 results" },
    { id: "s2", name: "read_page", kind: "tool", status: "failed", detail: "pricing.html", cost: 0.002, duration: 5000, input: '{ "url": "pricing.html" }', error: "Timed out after 5 s" },
    { id: "s3", name: "Compare the prices", kind: "llm", status: "done", model: "Fast model", tokensIn: 38200, tokensOut: 2100, cost: 0.031, duration: 9200, output: "Three groups by price" },
  ] },
  { id: "credit", name: "Prompt cache credit", kind: "tool", status: "done", cost: -0.012, duration: 0 },
  { id: "write", name: "Write the report", kind: "llm", status: "running", model: "Large model", tokensIn: 21400, tokensOut: 400 + t * 180, cost: 0.06 + t * 0.004, duration: 4000 + t * 1000 },
];
function Run(props: any) {
  const [t, setT] = useState(0);
  useEffect(() => { const timer = setInterval(() => setT((x) => (x + 1) % 24), 1000); return () => clearInterval(timer); }, []);
  return <CostWaterfall {...props} steps={steps(t)} />;
}
export default { component: CostWaterfall, props: { task: "Report on LLM API prices in 2026", defaultOpenId: "s2" }, skip: ["mode", "collapsed", "openId"], render: (p) => <Run {...p} /> } satisfies Demo;
