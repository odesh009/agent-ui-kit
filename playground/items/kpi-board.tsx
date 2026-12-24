import { KpiBoard, type KpiBoardData } from "../../src/blocks/kpi-board";
import { Icon } from "../../src/lib/core";
import type { Demo } from "../demos";

const set = (n: number, label: (i: number) => string, scale: number): KpiBoardData => {
  const labels = Array.from({ length: n }, (_, i) => label(i));
  const line = (base: number, seed: number, grow = 0.25) => labels.map((_, i) => Math.round(base * scale * (1 + (grow * i) / n + Math.sin(i * 0.9 + seed) * 0.12 + Math.sin(i * 2.3 + seed) * 0.06)));
  const total = (v: number[]) => v.reduce((a, b) => a + b, 0);
  const sales = line(3100, 1), orders = line(46, 2), churn = line(4, 3, -0.4), seats = line(9, 4, 0.5);
  return {
    stats: [
      { id: "sales", label: "Net sales", labels, values: sales, previous: total(sales) * 0.89, format: "money" },
      { id: "orders", label: "Orders", labels, values: orders, previous: total(orders) * 0.96 },
      { id: "churn", label: "Cancelled plans", labels, values: churn, previous: total(churn) * 1.17, lowerIsBetter: true },
    ],
    overview: { label: "Recurring revenue", labels, format: "money", values: line(5400, 5), previous: line(4700, 6, 0.12), segments: { pro: { values: line(3300, 7), previous: line(3000, 8, 0.1) }, team: { values: line(2100, 9, 0.4), previous: line(1700, 10, 0.1) } } },
    focus: { id: "seats", label: "Team plan", detail: "New licenses", labels, values: seats, previous: total(seats) * 0.78, unit: "licenses" },
  };
};
export default {
  component: KpiBoard,
  bind: { onRangeChange: "range", onSegmentChange: "segment" },
  props: {
    title: "Overview",
    ranges: [{ id: "7d", label: "Last 7 days" }, { id: "30d", label: "Last 30 days" }, { id: "13w", label: "Last 13 weeks" }],
    range: "30d",
    segments: [{ id: "all", label: "All plans" }, { id: "pro", label: "Pro" }, { id: "team", label: "Team" }],
    segment: "all",
    compareLabel: "vs. last period",
    data: { "7d": set(7, (i) => `Dec ${18 + i}`, 1), "30d": set(30, (i) => (i < 6 ? `Nov ${25 + i}` : `Dec ${i - 5}`), 1), "13w": set(13, (i) => `Week ${39 + i}`, 7) },
    icon: <Icon name="user" />,
    setup: { label: "Set up", onClick: () => {} },
    action: { label: "Open plan", onClick: () => {} },
  },
} satisfies Demo;
