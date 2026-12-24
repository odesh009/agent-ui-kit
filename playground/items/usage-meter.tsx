import { useState } from "react";
import type { Demo } from "../demos";
import { UsageMeter } from "../../src/components/usage-meter";

const days = (seed: number, count: number, until: number) => Array.from({ length: count }, (_, i) => ({ label: `Oct ${i + 1}`, value: i < until ? 180 + ((i * seed) % 11) * 34 : null }));
const data: Record<string, any> = {
  month: { used: [{ label: "Chat", value: 3980 }, { label: "Search", value: 1640 }, { label: "Images", value: 1120 }, { label: "API", value: 680 }], daily: days(7, 31, 22) },
  last: { used: [{ label: "Chat", value: 5210 }, { label: "Search", value: 2380 }, { label: "Images", value: 1690 }, { label: "API", value: 720 }], daily: days(5, 30, 30) },
  "7d": { used: [{ label: "Chat", value: 4900 }, { label: "Search", value: 2410 }, { label: "API", value: 1330 }], daily: days(3, 7, 7) },
};
function Live(props: any) {
  const [period, setPeriod] = useState("month");
  return <UsageMeter {...props} {...data[period]} period={period} onPeriodChange={(p) => { setPeriod(p); props.onPeriodChange?.(p); }} />;
}
export default {
  component: UsageMeter,
  props: {
    title: "Acme AI", plan: "Pro plan", total: 10000, resetAt: new Date(Date.now() + 9 * 86_400_000),
    limits: [{ label: "Seats", used: 8, total: 10 }, { label: "Storage", used: 3.2, total: 5, unit: "GB" }, { label: "Projects", used: 12, total: null }],
    periods: [{ id: "month", label: "This month" }, { id: "last", label: "Last month" }, { id: "7d", label: "7 days" }],
  },
  render: (p) => <Live {...p} />,
} satisfies Demo;
