import { useState } from "react";
import type { Demo } from "../demos";
import { CompactBreakdown } from "../../src/components/compact-breakdown";

const data: Record<string, { items: { label: string; value: number }[]; delta: number }> = {
  "7d": { delta: -3, items: [{ label: "Direct", value: 3900 }, { label: "Organic search", value: 4300 }, { label: "Referral", value: 1250 }, { label: "Email", value: 860 }] },
  "30d": { delta: 12.4, items: [{ label: "Direct", value: 16900 }, { label: "Organic search", value: 14200 }, { label: "Paid ads", value: 7300 }, { label: "Referral", value: 4100 }, { label: "Email", value: 5200 }] },
  "90d": { delta: 28.6, items: [{ label: "Direct", value: 41200 }, { label: "Organic search", value: 44800 }, { label: "Paid ads", value: 28100 }, { label: "Referral", value: 15900 }, { label: "Email", value: 12100 }] },
};
function Live(props: any) {
  const [period, setPeriod] = useState("30d");
  return <CompactBreakdown {...props} period={period} onPeriodChange={(p) => { setPeriod(p); props.onPeriodChange?.(p); }} {...data[period]} />;
}
export default {
  component: CompactBreakdown,
  props: { title: "Revenue by channel", totalLabel: "Total revenue", periods: ["7d", "30d", "90d"].map((id) => ({ id, label: id })), format: (n: number) => `$${Math.round(n).toLocaleString("en-US")}` },
  render: (p) => <Live {...p} />,
} satisfies Demo;
