import { useState } from "react";
import type { Demo } from "../demos";
import { ToolAccessMap, type ToolAccessMapProps } from "../../src/components/tool-access-map";

/** Answers a replay after a moment, as an agent would */
function Replayable(props: ToolAccessMapProps) {
  const [agents, setAgents] = useState(props.agents);
  const edit = (agent: string, tool: string, change: (calls: NonNullable<(typeof agents)[0]["tools"][0]["calls"]>) => typeof calls) => setAgents((all) => all.map((a) => (a.id !== agent ? a : { ...a, tools: a.tools.map((t) => (t.id !== tool ? t : { ...t, calls: change(t.calls ?? []) })) })));
  return <ToolAccessMap {...props} agents={agents} onReplay={(call, input, tool, agent) => {
    const id = `${call.id}-${Date.now()}`;
    edit(agent.id, tool.id, (calls) => [...calls, { id, status: "running", input, replay: true }]);
    setTimeout(() => edit(agent.id, tool.id, (calls) => calls.map((c) => (c.id === id ? { ...c, status: "done", output: call.output ?? { ok: true }, duration: 900 } : c))), 1200);
  }} />;
}
export default {
  component: ToolAccessMap,
  props: {
    tools: [{ id: "github", name: "GitHub", description: "Code and pull requests" }, { id: "terminal", name: "Terminal", description: "Runs commands" }, { id: "figma", name: "Figma" }, { id: "browser", name: "Browser" }, { id: "linear", name: "Linear" }, { id: "stripe", name: "Stripe" }, { id: "slack", name: "Slack" }, { id: "sentry", name: "Sentry" }],
    agents: [
      { id: "coder", name: "Coder", model: "GPT-5.5", status: "running", task: "Build the pricing page and open a pull request", tools: [
        { id: "github", calls: [{ id: "c1", status: "done", input: { branch: "pricing-page", from: "main" }, output: { ref: "refs/heads/pricing-page" }, at: 4000, duration: 450 }, { id: "c2", status: "done", input: { path: "app/pricing/page.tsx" }, output: { commit: "9f2c1ab" }, at: 31000, duration: 610 }] },
        { id: "terminal", calls: [{ id: "c3", status: "done", input: { cmd: "npm run build" }, output: { exit: 0 }, at: 38000, duration: 12400 }, { id: "c4", status: "running", input: { cmd: "npm test" }, at: 52000 }] },
        { id: "figma", calls: [{ id: "c5", status: "failed", input: { file: "Pricing v3" }, error: "403: this file isn't shared with the agent", at: 12000, duration: 230 }] },
        { id: "browser", calls: [{ id: "c6", status: "done", input: { url: "localhost:3000/pricing" }, output: { title: "Pricing" }, at: 44000, duration: 1800 }] }, { id: "stripe" },
      ] },
      { id: "writer", name: "Writer", model: "Claude Opus 5.5", status: "waiting", task: "Write the plan descriptions", tools: [{ id: "browser", calls: [{ id: "w1", status: "done", input: { q: "pricing page copy" }, output: { results: 8 }, at: 9000, duration: 900 }] }, { id: "linear" }, { id: "slack", calls: [{ id: "w2", status: "done", input: { channel: "#launch", text: "Draft is ready" }, output: { ok: true }, at: 41000, duration: 320 }] }] },
    ],
  },
  render: (p) => <Replayable {...p} />,
} satisfies Demo;
