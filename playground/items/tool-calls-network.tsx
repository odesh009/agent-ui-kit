import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { ToolCallsNetwork, type NetworkCall, type ToolCallsNetworkProps } from "../../src/components/tool-calls-network";

const agents = [{ id: "planner", name: "Planner" }, { id: "researcher", name: "Researcher" }, { id: "coder", name: "Coder" }, { id: "tester", name: "Test Runner" }];
const plan: [string, string, string, number, number, Partial<NetworkCall>?][] = [
  ["planner", "claude-opus-5.5", "plan the release", 0, 7400, { phases: { queued: 120, waiting: 1400 }, tokensIn: 4210, tokensOut: 1850, request: { model: "claude-opus-5.5", messages: [{ role: "user", content: "Ship v2.4" }] }, response: { stop_reason: "end_turn", usage: { output_tokens: 1850 } } }],
  ["researcher", "github.search_code", "round( in billing/", 7600, 900, { bytes: 18400, request: { q: "round( path:billing/" }, response: { total: 12 } }],
  ["researcher", "linear.get_issue", "ACME-812", 7700, 600, { bytes: 4200, request: { id: "ACME-812" }, response: { title: "Totals are off by a cent" } }],
  ["researcher", "gemini-3-flash", "summarize the findings", 8700, 3100, { phases: { waiting: 600 }, tokensIn: 12800, tokensOut: 620 }],
  ["coder", "claude-sonnet-5.5", "fix the rounding", 12000, 8200, { phases: { queued: 60, waiting: 1100 }, tokensIn: 22400, tokensOut: 3100 }],
  ["coder", "fs.write_file", "billing/round.ts", 20300, 140, { bytes: 2100, request: { path: "billing/round.ts" }, response: { ok: true } }],
  ["tester", "shell.run", "npm test billing", 20600, 6900, { bytes: 9100, request: { cmd: "npm test billing" }, response: "42 passed" }],
  ["tester", "browser.open", "staging.acme.example", 24600, 1400, { status: "failed", code: 401, error: "The staging site asked for a login.", request: { url: "https://staging.acme.example" } }],
  ["tester", "sentry.list_issues", "release v2.4", 27800, 800, { bytes: 31000, retries: [{ start: 26200, duration: 500, code: 503, error: "Service unavailable" }, { start: 27000, duration: 450, code: 503, error: "Service unavailable" }] }],
  ["coder", "claude-sonnet-5.5", "write the changelog", 28900, 5200, { phases: { waiting: 900 }, tokensIn: 9400, tokensOut: 900 }],
  ["planner", "claude-opus-5.5", "review the release", 34600, 6100, { phases: { queued: 200, waiting: 1700 }, tokensIn: 15800, tokensOut: 1200 }],
  ["planner", "github.create_release", "v2.4.0", 41200, 1100, { bytes: 1800, request: { tag: "v2.4.0" }, response: { id: 4812 } }],
];
const calls: NetworkCall[] = plan.map(([agent, name, detail, start, took, rest], i) => ({ id: `c${i + 1}`, agent, name, detail, kind: /^(claude|gemini)/.test(name) ? "llm" : "tool", status: "done", start, end: start + took, code: 200, ...rest }));

/** Plays the run from its last third, at twice the speed */
function Run({ calls: all, ...rest }: ToolCallsNetworkProps) {
  const [now, setNow] = useState(26e3), end = Math.max(...all.map((c) => c.end ?? 0));
  const over = now >= end;
  useEffect(() => { if (over) return; const timer = setInterval(() => setNow((n) => n + 200), 100); return () => clearInterval(timer); }, [over]);
  const seen = all.filter((c) => c.start <= now).map((c): NetworkCall => ((c.end ?? 0) > now ? { ...c, status: "running", end: undefined, code: undefined, response: undefined, error: undefined, retries: undefined } : c));
  return <ToolCallsNetwork {...rest} calls={seen} now={now} live={!over} />;
}
export default { component: ToolCallsNetwork, props: { title: "Ship v2.4: tool calls", calls, agents, rows: 10 }, render: (p) => <Run {...p} /> } satisfies Demo;
