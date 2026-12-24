import { useEffect, useState } from "react";
import { AgentMonitor, type AgentMonitorProps, type AgentMonitorStep } from "../../src/components/agent-monitor";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const m = (name: string) => <Mark name={name} size={14} />, t0 = Date.now() - 14_000;
const steps: AgentMonitorStep[] = [
  { id: "issues", label: "Collected 14 issues", icon: m("Linear"), tool: "Linear", detail: "All issues closed since v3.1", output: "project:web state:done", state: "done", took: 1700 },
  { id: "diff", label: "Read the diff since v3.1", icon: m("GitHub"), tool: "GitHub", output: "git log v3.1..main --oneline", state: "done", took: 3100 }, { id: "think", label: "Grouped the changes", kind: "think", state: "done", took: 2400 },
  { id: "img", label: "Export the header image", kind: "web", state: "failed", took: 900, detail: "The image service timed out" }, { id: "notes", label: "Drafting the release notes", icon: m("Notion"), state: "running", since: t0 + 8100 }, { id: "build", label: "Build the preview", kind: "run", state: "queued" },
];
const doneSteps = steps.filter((s) => s.id !== "img").map((s) => ({ ...s, state: "done" as const, took: s.took ?? 4200 }));
const base = { agent: { name: "Claude Opus 5.5", role: "Release agent", mark: m("Claude") }, since: t0, cost: 0.42 };
function Live(p: AgentMonitorProps) {
  const [state, setState] = useState<AgentMonitorProps["state"]>("running");
  useEffect(() => setState(p.state), [p.state]);
  return <AgentMonitor {...p} state={state} until={state === "cancelled" ? t0 + 15000 : undefined} onPause={() => setState("paused")} onResume={() => setState("running")} onCancel={() => setState("cancelled")} />;
}
export default { component: Live, props: { ...base, state: "running", steps }, render: (p: any) => <div style={{ display: "grid", gap: 14 }}><Live {...p} />
  <AgentMonitor {...base} state="waiting" steps={steps.slice(0, 3)} ask={{ title: "Ready to ship", command: "gh release create v3.2.0 --latest", icon: m("GitHub") }} onAllow={() => {}} onDecline={() => {}} />
  <AgentMonitor {...base} state="finished" until={t0 + 19000} steps={doneSteps} outcome={{ added: 48, removed: 6, note: "v3.2.0 is live" }} onOpenLog={() => {}} /><AgentMonitor {...base} state="failed" until={t0 + 9000} error="The deploy key expired" onRetry={() => {}} />
  <AgentMonitor {...base} state="running" steps={steps} defaultFolded /><AgentMonitor {...base} state="waiting" steps={steps} defaultFolded /></div> } satisfies Demo;
