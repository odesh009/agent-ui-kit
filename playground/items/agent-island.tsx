import { useEffect, useState } from "react";
import { AgentIsland, type IslandStep } from "../../src/components/agent-island";
import type { Demo } from "../demos";

const steps: IslandStep[] = [
  { id: "think", kind: "think", label: "Thinking about the logout bug" }, { id: "search", kind: "search", label: "Searching for “session expired”", detail: "7 hits" }, { id: "read", kind: "read", label: "Reading session.ts", detail: "212 lines" },
  { id: "edit", kind: "edit", label: "Renewing the token before it runs out in auth/session.ts", detail: "+12 −4" }, { id: "run", kind: "run", label: "Running 48 tests" },
];
function Live(p: any) {
  const [t, setT] = useState(6), [paused, setPaused] = useState(false), [stopped, setStopped] = useState(false);
  useEffect(() => { if (paused || stopped) return; const i = setInterval(() => setT((x) => x + 1), 1000); return () => clearInterval(i); }, [paused, stopped]);
  const at = t % 24, n = Math.min(steps.length, 1 + Math.floor(at / 4)), done = at >= 20;
  return <div style={{ display: "grid", gap: 14, paddingBottom: 150 }}><AgentIsland {...p} steps={steps.slice(0, n)} status={stopped ? "idle" : paused ? "paused" : done ? "done" : "working"} progress={at / 20} elapsed={at * 3} onPauseChange={(v) => { p.onPauseChange?.(v); setPaused(v); }} onStop={() => { p.onStop?.(); setStopped(true); }} />
    <AgentIsland agent={{ name: "Scout", color: "purple" }} steps={steps.slice(1, 2)} /><AgentIsland agent={{ name: "Scout" }} steps={steps.slice(0, 3)} defaultOpen elapsed={75} onStop={() => {}} onPauseChange={() => {}} /></div>;
}
export default { component: Live, props: { agent: { id: "lumen", name: "Lumen" }, summary: "Fixed, 48 tests pass", steps } } satisfies Demo;
