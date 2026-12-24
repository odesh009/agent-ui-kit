import { useEffect, useState } from "react";
import { MultiAgentRun, type AgentRun, type MultiAgentRunProps } from "../../src/components/multi-agent-run";
import type { Demo } from "../demos";

const plan: AgentRun[] = [
  { id: "pricing", title: "Pricing page", lead: { id: "claude", name: "Claude" }, result: "Live on staging, all tests pass", agents: [{ id: "grok", name: "Grok", task: "Pull competitor prices" }, { id: "cursor", name: "Cursor", task: "Wire the yearly toggle" }, { id: "qa", name: "QA agent", task: "Run the tests" }] },
  { id: "launch", title: "Launch email", lead: { id: "writer", name: "Writer" }, result: "Draft is with Lena", agents: [{ id: "research", name: "Research", task: "Collect three customer quotes" }, { id: "copy", name: "Copy", task: "Write subject lines" }] },
  { id: "docs", title: "Docs and changelog", lead: { id: "scribe", name: "Scribe" }, result: "12 pages updated", agents: [{ id: "diff", name: "Differ", task: "Read the merged changes" }, { id: "pages", name: "Pages", task: "Update the API reference" }, { id: "links", name: "Links", task: "Check every link" }] } ];
/** Plays the run: every tick starts or finishes one subagent */
function Run(props: MultiAgentRunProps) {
  const [tick, setTick] = useState(5);
  const [start, setStart] = useState<number>();
  const [stopped, setStopped] = useState(false);
  const last = 18, over = stopped || tick >= last;
  useEffect(() => setStart(Date.now() - 41000), []);
  useEffect(() => { if (over) return; const timer = setTimeout(() => setTick(tick + 1), 1500); return () => clearTimeout(timer); }, [tick, over]);
  let n = 0;
  const runs = props.runs.map((r) => ({ ...r, first: n * 2, agents: r.agents.map((a) => { const at = n++ * 2; return { ...a, state: tick > at + 2 ? ("done" as const) : tick > at ? ("working" as const) : ("queued" as const) }; }) })).filter((r) => tick > r.first);
  const [end, setEnd] = useState<number>();
  useEffect(() => setEnd(over ? Date.now() : undefined), [over]);
  return <MultiAgentRun {...props} runs={runs} startedAt={start} endedAt={end} state={stopped ? "stopped" : over ? "done" : "running"} onStop={() => { props.onStop?.(); setStopped(true); }} onRestart={() => { props.onRestart?.(); setStopped(false); setTick(1); setStart(Date.now()); }} />;
}
export default { component: MultiAgentRun, props: { title: "Spring launch", runs: plan, height: 300, stats: [{ label: "Tokens", value: "22.5k" }] }, render: (p) => <Run {...p} /> } satisfies Demo;
