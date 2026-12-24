import { useEffect, useState } from "react";
import { AgentFindings, type Finding, type FindingAgent } from "../../src/components/agent-findings";
import type { Demo } from "../demos";

const now = Date.now(), ago = (m: number) => now - m * 60_000;
const agents: FindingAgent[] = [
  { id: "auth", name: "Auth reviewer", model: "Opus", step: "Reading session.ts", done: 14, total: 32 },
  { id: "deps", name: "Dependency audit", model: "Haiku", done: 48, total: 48 },
  { id: "sql", name: "Query checker", model: "Sonnet", step: "Tracing user input to SQL", done: 9, total: 27 },
  { id: "secrets", name: "Secret scan", model: "Haiku", done: 3, total: 20, status: "failed" },
  { id: "e2e", name: "Test runner", model: "Sonnet", done: 0, total: 12, status: "queued" },
];
const findings: Finding[] = [
  { id: "1", agentId: "deps", title: "lodash 4.17.15 has a known prototype pollution", severity: "warning", location: "package.json:31", at: ago(9) },
  { id: "2", agentId: "auth", title: "Session token never expires", severity: "critical", location: "session.ts:88", at: ago(4) },
  { id: "3", agentId: "deps", title: "Two versions of React types", severity: "note", location: "package-lock.json", at: ago(2) },
];
const more: [string, string, Finding["severity"], string][] = [["sql", "User input reaches a raw query", "critical", "search.ts:41"], ["auth", "Password reset has no rate limit", "warning", "reset.ts:12"], ["sql", "Missing index on orders.user_id", "note", "schema.sql:210"]];
function Live(props: any) {
  const [n, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN((x) => (x < 24 ? x + 1 : x)), 1000); return () => clearInterval(t); }, []);
  return <AgentFindings {...props} agents={props.agents.map((a: FindingAgent) => (a.status || a.done === a.total ? a : { ...a, done: Math.min(a.total, a.done + n) }))} findings={[...props.findings, ...more.slice(0, Math.floor(n / 2)).map(([agentId, title, severity, location], i) => ({ id: `m${i}`, agentId, title, severity, location, at: now + i }))]} />;
}
export default { component: Live, props: { agents, findings } } satisfies Demo;
