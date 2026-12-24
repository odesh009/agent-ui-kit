import type { Demo } from "../demos";
import { BreakdownChart } from "../../src/components/breakdown-chart";

const status = ["Backlog", "Todo", "In progress", "In review", "Done"], priority = ["High", "Medium", "Low"], team = ["Growth", "Platform", "Design"];
export default {
  component: BreakdownChart,
  props: {
    title: "Sprint 24",
    records: Array.from({ length: 64 }, (_, i) => ({ id: i, status: status[(i * 7 + (i % 3)) % 5], priority: priority[(i * i + 1) % 3], team: team[(i * 5) % 7 % 3], points: 1 + (i * 3) % 8 })),
    dimensions: [
      { key: "status", label: "Status", values: status },
      { key: "priority", label: "Priority", values: priority, colors: { High: "red", Medium: "amber", Low: "gray" } },
      { key: "team", label: "Team", values: team },
    ],
    measures: [{ key: "count", label: "Task count", unit: "tasks" }, { key: "points", label: "Story points", unit: "points", field: "points" }],
    defaultSegment: "team",
  },
} satisfies Demo;
