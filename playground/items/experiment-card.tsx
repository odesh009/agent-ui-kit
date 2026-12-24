import type { Demo } from "../demos";
import { ExperimentCard } from "../../src/components/experiment-card";

export default {
  component: ExperimentCard,
  skip: ["onOpenChange"],
  props: {
    title: "Signup button copy", status: { label: "Running", tone: "green" }, note: "Day 9 of 14", defaultOpen: true, defaultWinner: "b",
    metrics: [
      { id: "conversion", label: "Conversion", format: (n: number) => `${n.toFixed(1)}%` },
      { id: "revenue", label: "Revenue", format: (n: number) => `$${n.toFixed(2)}` },
      { id: "bounce", label: "Bounce", format: (n: number) => `${n.toFixed(0)}%`, lowerIsBetter: true },
    ],
    variants: [
      { id: "a", key: "A", name: "Start free trial", control: true, visitors: 4790, values: { conversion: 4.2, revenue: 18.4, bounce: 41 } },
      { id: "b", key: "B", name: "Try it free", visitors: 4812, values: { conversion: 4.7, revenue: 19.1, bounce: 38 }, confidence: { conversion: 96, revenue: 81, bounce: 92 } },
      { id: "c", key: "C", name: "Get started in two minutes", visitors: 4755, values: { conversion: 3.9, revenue: 18.9, bounce: 44 }, confidence: { conversion: 71, revenue: 54, bounce: 77 } },
    ],
    action: { label: (v: any) => `Ship ${v.key}`, onClick: () => {} },
  },
} satisfies Demo;
