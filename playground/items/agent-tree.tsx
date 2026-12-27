import { useState, useEffect } from "react";
import type { Demo } from "../demos";
import { AgentTree, type TreeAgent } from "../../src/components/agent-tree";
import { Mark, useReducedMotion } from "../../src/lib/core";

const tool = (name: string) => <Mark name={name} size={13} />;
const make = (): TreeAgent => {
  const ago = (s: number) => Date.now() - s * 1000;
  return {
    id: "lead", name: "Orchestrator", model: "Opus 5.5", task: "Launch the new pricing page", status: "running", cost: 0.42, started: ago(80),
    children: [
      { id: "research", name: "Researcher", model: "Sonnet", task: "Compare five competitors", tools: [tool("Notion"), tool("Web")], status: "done", cost: 0.29, started: ago(70), ended: ago(25), children: [{ id: "r1", name: "Reader", task: "Read 14 pricing pages", status: "done", cost: 0.11, started: ago(66), ended: ago(40) }, { id: "r2", name: "Checker", task: "Verify the numbers", status: "stopped", cost: 0.02 }] },
      { id: "build", name: "Coder", model: "Sonnet", task: "Build the page", tools: [tool("GitHub")], status: "running", cost: 0.18, started: ago(60), children: [{ id: "b1", name: "Tester", task: "Run the suite", status: "failed", error: "3 of 214 tests failed in checkout.spec.ts", cost: 0.04, started: ago(30), ended: ago(12) }, { id: "b2", name: "Tester 2", task: "Run it again with the fix", status: "queued" }] },
      { id: "copy", name: "Writer", task: "Write the launch post", status: "waiting", ask: "Publish the post on Monday at 9:00?", cost: 0.07, started: ago(45) },
    ],
  };
};
const change = (a: TreeAgent, id: string, status: TreeAgent["status"]): TreeAgent => (a.id === id ? { ...a, status } : { ...a, children: a.children?.map((c) => change(c, id, status)) });
function Run(props: any) {
  const [root, setRoot] = useState(make);
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const timers = [500, 1050, 1750, 2550, 3350, 4100, 4850].map((ms, i) =>
      setTimeout(() => setStep(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [reduced]);
  const phase = reduced ? 7 : step;
  const [research, coder, writer] = root.children!;
  const visible = { ...root, children: [
    ...(phase >= 1 ? [{ ...research, children: research.children?.slice(0, Math.max(0, phase - 2)) }] : []),
    ...(phase >= 2 ? [writer] : []),
    ...(phase >= 5 ? [{ ...coder, children: coder.children?.slice(0, phase - 5) }] : []),
  ] };
  return <AgentTree {...props} root={visible} onResolve={(a, action) => { props.onResolve?.(a, action); setRoot((r) => change(r, a.id, action === "approve" ? "done" : action === "retry" ? "running" : "stopped")); }} />;
}
export default { component: AgentTree, props: { title: "Agents" }, skip: ["onCollapsedChange"], render: (p) => <Run {...p} /> } satisfies Demo;
