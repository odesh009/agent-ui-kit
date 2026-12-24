import { AgentRoadmap, type RoadmapLane } from "../../src/components/agent-roadmap";
import type { Demo } from "../demos";

const lanes: RoadmapLane[] = [
  { id: "node22", name: "Migrate 1,284 repos to Node 22", agent: { id: "migrator", name: "Migrator", color: "blue" }, start: "2026-03-02", target: "2026-05-15", projected: "2026-06-26", progress: 0.78, progressLabel: "1,002 of 1,284 repos", history: [0.05, 0.14, 0.22, 0.3, 0.41, 0.5, 0.56, 0.63, 0.7, 0.78], status: "Repo 1,003, fixing 2 failing tests", working: true, milestones: [{ date: "2026-04-01", label: "Services done" }, { date: "2026-05-29", label: "Libraries done" }] },
  { id: "docs", name: "Translate the docs into 6 languages", agent: { id: "lingo", name: "Lingo", color: "purple" }, start: "2026-04-06", target: "2026-06-05", progress: 0.6, working: true, needs: { text: "Pick a tone for Japanese", action: "Choose" } },
  { id: "tests", name: "Remove flaky tests", agent: { id: "tester", name: "Tester", color: "green" }, start: "2026-03-09", target: "2026-04-17", progress: 1 }, { id: "embed", name: "Backfill product embeddings", agent: { id: "indexer", name: "Indexer", color: "orange" }, start: "2026-07-01", target: "2026-07-31", progress: 0, after: "node22" },
];
const sprint: RoadmapLane[] = [{ id: "a", name: "Audit access rights", agent: { id: "guard", name: "Guard" }, start: "2026-05-04", target: "2026-05-13", projected: "2026-05-15", progress: 0.7, working: true }, { id: "b", name: "Rotate all keys", agent: { id: "keys", name: "Keeper" }, start: "2026-05-18", target: "2026-05-27", progress: 0, after: ["a"] }];
export default { component: AgentRoadmap, props: { lanes, today: "2026-05-11", onAction: () => {} }, render: (p: any) => <div style={{ display: "grid", gap: 16 }}><AgentRoadmap {...p} /><AgentRoadmap {...p} lanes={sprint} grid={7} /></div> } satisfies Demo;
