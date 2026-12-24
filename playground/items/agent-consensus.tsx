import { useEffect, useState } from "react";
import { AgentConsensus, type ConsensusVote } from "../../src/components/agent-consensus";
import type { Demo } from "../demos";

const agents = [{ id: "architect", name: "Architect" }, { id: "cost", name: "Cost agent" }, { id: "ops", name: "Ops agent" }, { id: "data", name: "Data agent" }, { id: "security", name: "Security agent" }];
const options = [{ id: "clickhouse", label: "ClickHouse", detail: "column store" }, { id: "postgres", label: "Postgres + Timescale", detail: "self-hosted" }, { id: "bigquery", label: "BigQuery", detail: "managed" }];
const v = (agent: string, option?: string, reason?: string): ConsensusVote => ({ agent, option, reason });
const steps: [number, ConsensusVote[]][] = [
  [1, [v("architect", "clickhouse"), v("cost", "postgres"), v("ops"), v("data", "bigquery"), v("security")]],
  [1, [v("architect", "clickhouse"), v("cost", "postgres"), v("ops", "bigquery"), v("data", "bigquery"), v("security", "postgres")]],
  [2, [v("architect", "clickhouse"), v("cost", "clickhouse"), v("ops", "clickhouse"), v("data", "clickhouse"), v("security", "postgres", "keeps customer events inside our own VPC")]],
];
function Live(props: any) {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setTimeout(() => setI((n) => (n + 1) % 3), i === 2 ? 6000 : 1800); return () => clearTimeout(t); }, [i]);
  return <AgentConsensus {...props} round={steps[i][0]} votes={steps[i][1]} />;
}
export default { component: Live, props: { agents, options, question: "Which database for the analytics events?" } } satisfies Demo;
